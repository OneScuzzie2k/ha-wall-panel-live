const liveStyle = '__LIVE_STYLE__';
const html = escapeHtml;
class LiveWallPanel extends HTMLElement {
  constructor() {
    super();this.attachShadow({mode:'open'});
    this.registry={areas:[],devices:[],entities:[]};this.rooms=[];this.cameras=new Map();this.modal=null;
    this.bell=createDoorbellController({show:camera=>this.showDoorbell(camera),hide:()=>this.hideDoorbell()});
    this.shadowRoot.addEventListener('click',e=>this.click(e));
    this.shadowRoot.addEventListener('keydown',event=>{
      if(!this.bellCamera)return;
      if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();this.bell.close();return;}
      if(event.key!=='Tab')return;
      const controls=[...this.shadowRoot.querySelectorAll('.doorbell-dialog button:not(:disabled),.doorbell-dialog input')];
      const first=controls[0],last=controls.at(-1),focused=this.shadowRoot.activeElement;
      if(event.shiftKey && focused===first){event.preventDefault();last?.focus();}
      if(!event.shiftKey && focused===last){event.preventDefault();first?.focus();}
    });
    for(const event of ['pointerdown','keydown','wheel'])this.shadowRoot.addEventListener(event,()=>this.resetIdleTimer(),{passive:true});
    this.shadowRoot.addEventListener('change',e=>this.change(e));
    this.shadowRoot.addEventListener('pointerdown',e=>this.pointerDown(e));
    this.shadowRoot.addEventListener('pointerdown',e=>this.startGesture(e));
    this.shadowRoot.addEventListener('input',e=>{const t=e.target;if(t.matches('input[type=range]')){t.style.setProperty('--level',`${t.value}%`);const out=t.closest('label')?.querySelector('output');if(out)out.textContent=t.value+(t.dataset.control==='hue'?'°':'%');if(t.dataset.control==='hue')this.shadowRoot.querySelector('.colour-pad')?.style.setProperty('--hue',t.value);}});
    this.shadowRoot.addEventListener('keydown',e=>{if(e.key==='Escape' && this.modal){this.modal=this.modal.returnTo || null;this.render();}if(e.key==='Enter' && e.shiftKey){const t=e.target.closest('[data-item]'),i=t&&this.item(t.dataset.item);if(i&&(i.type!=='light'||i.fixtures||i.entities.some(id=>supportsLightSettings(this.state(id))))){e.preventDefault();this.openItem(i);}}if(e.target.matches('[data-temperature-dial]') && ['ArrowUp','ArrowRight','ArrowDown','ArrowLeft'].includes(e.key)){e.preventDefault();this.adjustTemperature(['ArrowUp','ArrowRight'].includes(e.key)?1:-1);}});
    this.shadowRoot.addEventListener('pointerup',()=>clearTimeout(this.holdTimer));
    this.shadowRoot.addEventListener('pointercancel',()=>clearTimeout(this.holdTimer));
    this.shadowRoot.addEventListener('pointermove',e=>{if(this.holdStart && Math.hypot(e.clientX-this.holdStart.x,e.clientY-this.holdStart.y)>12)clearTimeout(this.holdTimer);});
    this.shadowRoot.addEventListener('contextmenu',e=>{if(e.target.closest('[data-item],[data-room],[data-shortcut]'))e.preventDefault();});
  }
  setConfig(config) {
    this.config=config;this.key=`wall-panel:preferences:v1:${config.profile || 'default'}`;
    this.style.setProperty('--panel-height',config.fullscreen?'100dvh':'calc(100dvh - 56px)');
    this.prefs=loadPreferences(localStorage,this.key);
    this.prefs.id ||= globalThis.crypto?.randomUUID?.() || `screen-${Date.now()}`;
    this.prefs.shortcuts ??= [...(config.shortcuts || [])];this.prefs.climate ||= {};this.roomId=this.prefs.start_room || config.start_room;
    try{
      const saved=sessionStorage.getItem(this.refreshViewKey());
      if(saved){
        const view=JSON.parse(saved);
        if(view.startRoom===this.roomId){
          this.roomId=view.room || this.roomId;
          this.screen=['rooms','cctv'].includes(view.screen)?view.screen:null;
        }
      }
    }catch{/* Refresh still works without session storage. */}
    this.prefs.climate_targets ||= {};
    if(!this.prefs.design_version){if(!this.prefs.shortcuts.length)this.prefs.shortcuts=[...(config.shortcuts || [])];this.prefs.design_version=1;}
    this.save();this.render();this.resetIdleTimer();
  }
  set hass(value) {
    const previous=this._hass;this._hass=value;
    if(!this.config)return;
    if(!this.loaded && !this.loading)this.discover();
    this.subscribe();
    const doorbell=this.prefs.doorbell_entity || this.config.doorbell_entity;
    if(doorbell && bellChanged(previous?.states[doorbell],value.states[doorbell]))this.ring();
    let climateChanged=false;
    for(const state of Object.values(value.states))if(state.entity_id.startsWith('climate.') && !unavailable(state) && state.state!=='off'){
      if(this.prefs.climate[state.entity_id]!==state.state){this.prefs.climate[state.entity_id]=state.state;climateChanged=true;}
      if(Number.isFinite(state.attributes.temperature) && this.prefs.climate_targets[state.entity_id]!==state.attributes.temperature){this.prefs.climate_targets[state.entity_id]=state.attributes.temperature;climateChanged=true;}
    }
    if(climateChanged)this.save();
    for(const card of this.cameras.values())card.hass=value;
    if(this.heatingCard?.isConnected)this.heatingCard.hass=value;
    this.rooms=roomModel(value,this.registry,this.config);
    const season=this.config.christmas_time_entity;
    if(season && previous?.states[season]?.state!==value.states[season]?.state)this.syncChristmasTime();
    if(this.modal?.kind==='christmas')this.updateChristmasDevices();
    // Camera cards must stay connected while video plays. HA may send hundreds
    // of unrelated entity updates; never remount the doorbell stream for those.
    if(this.bellCamera){
      const lock=this.config.doorbell_lock;
      if(lock && previous?.states[lock]?.state!==value.states[lock]?.state)this.updateDoorbellActions();
      return;
    }
    if(this.screen==='cctv' || this.modal?.kind==='camera')return;
    const visible=this.screen==='rooms'?this.rooms:this.rooms.filter(r=>r.id===this.roomId || r.name===this.roomId);
    const ids=[...visible.flatMap(r=>[...r.controls,...r.sensors]),...this.rooms.flatMap(r=>r.controls.filter(id=>id.startsWith('media_player.'))),...Object.values(this.config.audio_routes || {}).map(r=>r.player),...Object.values(this.config.music_assistant_players || {}),...this.rooms.flatMap(r=>r.controls.map(id=>value.states[id]?.attributes.companion_entity_id).filter(Boolean)),...(this.modal?.kind==='entity'?this.item(this.modal.id)?.entities || []:[])];
    const displayAttributes=['brightness','rgb_color','rgbw_color','color_temp_kelvin','supported_color_modes','current_position','temperature','current_temperature','fan_mode','hvac_action','source','source_list','media_title','media_artist','media_album_name','entity_picture','media_image_url','media_image_url_local','companion_entity_id','group_members','selected_source_kind'];
    const signature=JSON.stringify(ids.map(id=>{const s=value.states[id];return s?[id,s.state,...displayAttributes.map(key=>s.attributes[key])]:[id];}));
    if(this.signature===signature)return;
    this.signature=signature;
    // Keep text edits and sliders intact while HA pushes unrelated updates.
    if(!this.shadowRoot.activeElement?.matches('input,select') && !this.holding){
      if(!this.refreshHallControls())this.render();
    }
  }
  get hass(){return this._hass;}
  connectedCallback(){if(this._hass)this.subscribe();this.resetIdleTimer();}
  disconnectedCallback(){this.unsubscribe?.();this.unsubscribe=null;this.subscription=null;this.stopDashboardUpdates?.();this.stopDashboardUpdates=null;this.dashboardSubscription=null;clearTimeout(this.refreshTimer);this.refreshTimer=null;clearTimeout(this.holdTimer);clearTimeout(this.idleTimer);clearInterval(this.clockTimer);this.idle=false;this.bell.dispose();}
  resetIdleTimer(){
    clearTimeout(this.idleTimer);
    const minutes=Number(this.prefs?.idle_minutes ?? 5);
    if(this.isConnected && !this.idle && minutes>0)this.idleTimer=setTimeout(()=>{
      if(this.bellCamera || this.modal || this.holding){this.resetIdleTimer();return;}
      this.showClock();
    },minutes*60_000);
  }
  showClock(){
    this.modal=null;
    this.held=null;
    this.idle=true;
    clearTimeout(this.idleTimer);
    clearInterval(this.clockTimer);
    this.render();
    this.shadowRoot.querySelector('[data-action="clock-wake"]')?.focus();
    this.clockTimer=setInterval(()=>this.updateClock(),1000);
  }
  updateClock(){
    const clock=this.shadowRoot.querySelector('.idle-clock');
    if(!clock)return;
    const now=new Date();
    const angles=[(now.getHours()%12)*30+now.getMinutes()/2,now.getMinutes()*6+now.getSeconds()/10,now.getSeconds()*6];
    clock.querySelectorAll('[data-clock-hand]').forEach((hand,i)=>hand.setAttribute('transform',`rotate(${angles[i]} 100 100)`));
    const time=now.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});
    clock.setAttribute('aria-label',`${time}. Resume wall panel`);
    clock.querySelector('time').textContent=now.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'});
  }
  wakeClock(){
    this.idle=false;
    clearInterval(this.clockTimer);
    this.resetIdleTimer();
  }
  async subscribe(){
    this.subscribeDashboardUpdates();
    if(this.subscription || this.unsubscribe || !this.isConnected || !this.hass?.connection)return;
    this.subscription=this.hass.connection.subscribeEvents(()=>this.ring(),DOORBELL_EVENT);
    try{const unsubscribe=await this.subscription;if(!this.isConnected)unsubscribe();else this.unsubscribe=unsubscribe;}
    catch(e){this.error=`Doorbell event connection: ${e.message}`;}
    finally{this.subscription=null;}
  }
  refreshViewKey(){return `${this.key}:refresh-view:${location.pathname}`;}
  rememberView(){
    try{
      const startRoom=this.prefs.start_room || this.config.start_room;
      sessionStorage.setItem(this.refreshViewKey(),JSON.stringify({startRoom,room:this.roomId,screen:this.screen}));
    }catch{/* Fall back to the configured start room. */}
  }
  async subscribeDashboardUpdates(){
    const connection=this.hass?.connection;
    if(this.dashboardSubscription || this.stopDashboardUpdates || !this.isConnected || !connection)return;
    const subscription=connection.subscribeEvents(event=>{
      const path=location.pathname.split('/')[1];
      const updated=event.data?.url_path;
      if(updated===path || updated===`${path}/resources` || updated===null && path==='lovelace')this.scheduleDashboardRefresh();
    },'lovelace_updated');
    this.dashboardSubscription=subscription;
    try{
      const stop=await subscription;
      if(this.isConnected && this.dashboardSubscription===subscription)this.stopDashboardUpdates=stop;
      else stop();
    }catch{/* The panel still works where this event is unavailable. */}
  }
  scheduleDashboardRefresh(){
    const query=new URLSearchParams(location.search);
    if(this.refreshTimer || query.has('edit') || query.has('disable_km'))return;
    this.refreshTimer=setTimeout(()=>{
      this.refreshTimer=null;
      if(!this.isConnected)return;
      if(this.bellCamera || this.bellUnlocking || this.modal || this.holding){this.scheduleDashboardRefresh();return;}
      location.reload();
    },1200);
  }
  async discover(){
    this.loading=true;
    try{
      const [areas,devices,entities]=await Promise.all(['config/area_registry/list','config/device_registry/list','config/entity_registry/list'].map(type=>this.hass.callWS({type})));
      this.registry={areas,devices,entities};this.loaded=true;this.rooms=roomModel(this.hass,this.registry,this.config);
    }catch(e){this.error=`Room discovery failed: ${e.message}`;}
    finally{this.loading=false;this.render();}
  }
  save(){try{localStorage.setItem(this.key,JSON.stringify(this.prefs));}catch{this.error='This browser cannot save screen preferences.';}}
  ring(){try{this.bell.ring(this.prefs.doorbell_camera || this.config.doorbell_camera,this.config.doorbell_seconds);}catch(e){this.error=e.message;this.render();}}
  showDoorbell(camera){
    if(this.bellCamera===camera && this.shadowRoot.querySelector('.live-doorbell'))return;
    this.bellFocus=this.shadowRoot.activeElement;
    this.bellCamera=camera;
    this.bellConfirm=false;
    this.bellMessage='';
    if(this.idle){this.wakeClock();this.render();}
    else{
      this.shadowRoot.querySelector('.live-doorbell')?.remove();
      this.shadowRoot.querySelector('.panel')?.setAttribute('inert','');
      const overlay=document.createElement('template');
      overlay.innerHTML=this.doorbellHtml();
      this.shadowRoot.append(overlay.content);
      this.mountCameras();
    }
    this.shadowRoot.querySelector('[data-action="bell-close"]')?.focus();
  }
  hideDoorbell(){
    this.bellCamera=null;
    this.shadowRoot.querySelector('.live-doorbell')?.remove();
    this.shadowRoot.querySelector('.panel')?.removeAttribute('inert');
    this.bellFocus?.focus();
    this.bellFocus=null;
    this.resetIdleTimer();
  }
  updateDoorbellActions(focus){
    const dialog=this.shadowRoot.querySelector('.doorbell-dialog');
    if(!dialog)return;
    dialog.querySelector('.doorbell-unlock-control').innerHTML=this.doorbellUnlockHtml();
    dialog.querySelector('.doorbell-actions').innerHTML=this.doorbellActionsHtml();
    if(focus)dialog.querySelector(focus)?.focus();
  }
  async unlockDoorbellDoor(){
    const lock=this.config.doorbell_lock;
    const state=this.state(lock);
    if(!this.bellCamera || !this.bellConfirm || this.bellUnlocking || !lock?.startsWith('lock.') || state?.state!=='locked')return;
    const overlay=this.shadowRoot.querySelector('.live-doorbell');
    const code=overlay?.querySelector('[data-bell-code]');
    if(code && !code.reportValidity())return;
    const data=code?{code:code.value}:{};
    this.bellUnlocking=true;
    this.bellConfirm=false;
    this.updateDoorbellActions();
    try{
      await this.hass.callService('lock','unlock',{entity_id:lock,...data});
      if(overlay?.isConnected)this.bellMessage='Unlock requested';
    }catch(e){
      if(overlay?.isConnected)this.bellMessage=e.message || 'Could not unlock the door.';
    }finally{
      this.bellUnlocking=false;
      this.updateDoorbellActions();
    }
  }
  async call(domain,service,ids,data={}) {
    if(ids)ids=Array.isArray(ids)?ids.map(id=>this.entity(id)):this.entity(ids);
    if(data.group_members)data={...data,group_members:data.group_members.map(id=>this.entity(id))};
    try{await this.hass.callService(domain,service,{...data,...(ids?{entity_id:ids}:{})});return true;}
    catch(e){this.error=e.message || String(e);this.render();return false;}
  }
  entity(id){if(typeof id==='string' && /^(audio|video):/.test(id)){const [role,...room]=id.split(':');return this.rooms.find(r=>r.id===room.join(':'))?.[role] || id;}return id;}
  state(id){return this.hass?.states[this.entity(id)];}
  items(room){
    const groups=(room.groups || []).map((g,i)=>({...g,id:`group:${room.id}:${i}`,name:g.label || g.name,type:g.type,entities:g.entities || []}));
    const grouped=new Set(groups.flatMap(g=>g.entities));
    const roles=['audio','video'].filter(role=>room[role] && this.state(room[role])).map(role=>({id:`${role}:${room.id}`,role,name:role==='video'?`${room.name} TV`:(this.config.entity_names?.[room[role]] || `${room.name} Audio`),type:'media_player',entities:[room[role]]}));
    return [...groups,...roles,...room.controls.filter(id=>!grouped.has(id) && !roles.some(r=>r.entities.includes(id))).map(id=>({id,name:this.config.entity_names?.[id] || label(this.state(id)),type:entityType(this.state(id)),entities:[id],...(this.config.entity_options?.[id] || {})}))];
  }
  item(id){let item=this.rooms.flatMap(r=>[...this.items(r),...(this.lightingGroup?[this.lightingGroup(r)]:[])]).find(i=>i.id===id);if(!item && this.hass?.states[id] && domains.has(entityType(this.hass.states[id]))){const s=this.hass.states[id];item={id,name:this.config.entity_names?.[id] || label(s),type:entityType(s),entities:[id],...(id.startsWith('media_player.')?{role:s.attributes.selected_source_kind==='watch'?'video':'audio'}:{})};}return item?.type==='climate' && this.modal?.id===id && item.heating_zones?.includes(this.modal.selectedClimate)?{...item,entities:[this.modal.selectedClimate]}:item;}
  itemState(item){
    const states=item.entities.map(id=>this.state(id)).filter(Boolean),first=states.find(s=>!unavailable(s)) || states[0];
    if(!first)return {state:'unavailable',attributes:{}};
    if(states.length===1){let s=mediaRoleState(first,item.role,this.rooms.find(r=>r.id===item.id.split(':').slice(1).join(':')));const route=this.config.audio_routes?.[item.entities[0]];const companion=this.state(s.attributes.companion_entity_id);if(playbackVisible(s) && playbackVisible(companion))s=playbackWithCompanion(s,companion);if(item.role!=='video' && route && s.attributes.source===route.source){const ma=this.state(this.config.music_assistant_players?.[route.player]);s=playbackWithCompanion(s,ma&&playbackVisible(ma)?ma:this.state(route.player));}return s;}
    const active=states.some(s=>['on','open','opening'].includes(s.state));
    const moving=states.find(s=>s.state==='opening' || s.state==='closing')?.state;
    const positions=states.map(s=>s.attributes.current_position).filter(Number.isFinite);
    return {...first,state:item.type==='cover'?(moving || (active?'open':'closed')):(active?'on':'off'),attributes:{...first.attributes,...(positions.length?{current_position:Math.round(positions.reduce((a,b)=>a+b,0)/positions.length)}:{})}};
  }
  readings(room){
    const r=roomReadings(room,this.hass.states);
    return [[r.temperature,'climate',r.temperature&&`${r.temperature.value.toFixed(1)}${r.temperature.unit}`,'Temperature'],[r.humidity,'humidity',r.humidity&&`${r.humidity.value}${r.humidity.unit}`,'Humidity'],[r.illuminance,'sunlight',r.illuminance&&`${Math.round(r.illuminance.value)} ${r.illuminance.unit}`,'Light level'],[r.lights.total,'light',`${r.lights.on}/${r.lights.total}`,'Lights on']].filter(([available])=>available).map(([,glyph,value,name])=>`<span class="sensor-reading" aria-label="${html(name)}: ${html(value)}">${icon(glyph)}<span>${html(value)}</span></span>`).join('');
  }
  button(action,text,extra=''){return `<button data-action="${action}" ${extra}>${text}</button>`;}
  card(item){
    const s=this.itemState(item),a=s.attributes,on=!['off','closed','locked','idle','standby','unavailable','unknown'].includes(s.state);
    const type=item.type,art=['light','cover','lock'].includes(type)?controlArtwork({type:type==='cover'?'blinds':type,label:item.name},s):`<span class="live-symbol">${icon(type==='media_player'?'music':type==='climate'?'climate':type==='camera'?'camera':'power')}</span>`;
    let detail=s.state.replaceAll('_',' ');
    if(type==='cover' && Number.isFinite(a.current_position))detail=`${a.current_position}% open`;
    if(type==='climate')detail=s.state==='off'?'Off':`${a.temperature ?? a.target_temp_low ?? '–'}° · ${s.state.replaceAll('_',' ')}`;
    if(type==='media_player')detail=a.media_title || a.source || detail;
    return `<button class="live-tile ${on?'active':''} ${type} ${html(s.state)}" data-item="${html(item.id)}" ${unavailable(s)?'disabled':''}>${art}<strong>${html(item.name)}</strong><span class="live-detail">${html(detail)}</span></button>`;
  }
  render(){
    if(!this.config)return;
    const room=this.rooms.find(r=>r.id===this.roomId || r.name===this.roomId) || this.rooms[0];
    if(room)this.roomId=room.id;
    const scroll=this.shadowRoot.querySelector('.live-main')?.scrollTop || 0;
    const shortcuts=this.prefs.shortcuts.map(id=>this.rooms.find(r=>r.id===id)).filter(Boolean);
    const playing=Object.values(this.hass?.states || {}).find(s=>s.entity_id.startsWith('media_player.') && s.state==='playing');
    this.shadowRoot.innerHTML=`<style>${liveStyle}</style><div class="live-shell"><header class="live-header"><h1>${html(room?.name || 'Rooms')}</h1><nav>${shortcuts.map(r=>`<button data-shortcut="${html(r.id)}" class="${r.id===this.roomId?'selected':''}">${html(r.name)}</button>`).join('')}</nav><div class="live-tools">${this.button('rooms',icon('rooms')+'<span>Rooms</span>')}${this.button('cctv',icon('camera')+'<span>CCTV</span>')}${this.config.guest_wifi?this.button('wifi',icon('wifi'),'aria-label="Guest Wi-Fi"'):''}${this.button('settings','<span aria-hidden="true">⚙</span>','aria-label="Screen settings"')}</div></header>
      <main class="live-main">${this.error?`<div class="live-error" role="alert">${html(this.error)} ${this.button('dismiss','Dismiss')}</div>`:''}
      ${room?`<div class="live-readings">${this.readings(room)}</div>${room.cameras?.length?`<div class="live-camera-grid room-cameras">${room.cameras.map(id=>`<div class="camera-slot" data-camera="${html(id)}"></div>`).join('')}</div>`:''}<div class="live-grid">${this.items(room).filter(i=>i.type!=='camera' || !room.cameras?.includes(i.id)).map(i=>this.card(i)).join('')}</div>${room.off_entities?.length?this.button('room-off',icon('power')+` ${html(room.name)} Off`):''}`:`<p>${this.loading?'Finding rooms in Home Assistant…':'No room devices found. Assign devices to HA areas, or configure room entities.'}</p>`}</main>
      <footer class="live-footer">${playing?`<button data-item="${html(playing.entity_id)}">${icon('music')}<span><strong>${html(playing.attributes.media_title || playing.attributes.source || label(playing))}</strong><small>${html(playing.attributes.media_artist || label(playing))}</small></span>${icon('chevron')}</button>`:''}</footer></div>
      ${this.modal?this.modalHtml():''}${this.bellCamera?`<div class="live-doorbell" role="dialog" aria-modal="true" aria-label="Front door"><header><h2>Front door</h2>${this.button('bell-close',icon('close')+' Close')}</header><div class="camera-slot" data-camera="${html(this.bellCamera)}"></div></div>`:''}`;
    this.shadowRoot.querySelector('.live-main').scrollTop=scroll;
    this.mountCameras();
  }
  modalHtml(){
    const kind=this.modal.kind;let title='',body='';
    if(kind==='rooms'){title='Rooms';body=`<div class="live-room-grid">${this.rooms.map(r=>`<button data-room="${html(r.id)}"><strong>${html(r.name)}</strong><div class="live-readings">${this.readings(r)}</div></button>`).join('')}</div><p class="live-hint">Hold a room to add it to your shortcuts.</p>`;}
    if(kind==='cctv'){title='CCTV';body=`<div class="live-camera-grid">${Object.values(this.hass.states).filter(s=>s.entity_id.startsWith('camera.') && !unavailable(s)).map(s=>`<section><h3>${html(label(s))}</h3><div class="camera-slot" data-camera="${html(s.entity_id)}"></div></section>`).join('') || '<p>No available cameras in Home Assistant.</p>'}</div>`;}
    if(kind==='settings'){title='Screen settings';body=this.settingsHtml();}
    if(kind==='wifi'){const w=this.config.guest_wifi;title='Guest Wi-Fi';const qr=qrcode(0,'M');qr.addData(`WIFI:T:${w.security || 'nopass'};S:${escapedWifi(w.ssid)};${w.password?`P:${escapedWifi(w.password)};`:''};`);qr.make();body=`<div class="live-wifi">${qr.createSvgTag({scalable:true,margin:4})}<h3>${html(w.ssid)}</h3>${w.portal_password?`<p>After joining, enter this on the sign-in page</p><strong class="portal-password">${html(w.portal_password)}</strong>`:''}</div>`;}
    if(kind==='entity'){
      const item=this.item(this.modal.id);if(!item)return '';const s=this.itemState(item);title=item.name;
      body=this.controlsHtml(item,s);
    }
    return `<div class="live-scrim"><section class="live-dialog ${['rooms','cctv'].includes(kind)?'wide':''}" role="dialog" aria-modal="true" aria-label="${html(title)}"><header><h2>${html(title)}</h2>${this.button('close',icon('close'),'aria-label="Close"')}</header><div class="live-dialog-body">${body}</div></section></div>`;
  }
  select(name,options,current){return `<select data-setting="${name}">${options.map(o=>{const [value,text]=Array.isArray(o)?o:[o,o];return `<option value="${html(value)}" ${value===current?'selected':''}>${html(text)}</option>`;}).join('')}</select>`;}
  get christmasTime(){
    const entity=this.config.christmas_time_entity;
    return entity?this.state(entity)?.state==='on':this.prefs.christmas_time ?? (this.config.christmas_time===true);
  }
  christmasPlug(tree){return this.config.christmas_trees?.[tree]?.entity || this.prefs.christmas_plugs?.[tree] || '';}
  christmasTreeName(tree){return this.config.christmas_trees?.[tree]?.name || `Christmas Tree ${tree}`;}
  christmasSettings(){
    const entity=this.config.christmas_time_entity,state=this.state(entity)?.state;
    const disabled=entity && state!=='on' && state!=='off';
    const toggle=`<label class="christmas-enable">Christmas time${entity?' (all screens)':''}<input type="checkbox" role="switch" data-setting="christmas_time" ${this.christmasTime?'checked':''} ${disabled?'disabled':''}></label>`;
    const assignableTrees=['1','2'].filter(tree=>!this.config.christmas_trees?.[tree]?.entity);
    if(!this.christmasTime || !assignableTrees.length)return `<fieldset class="christmas-settings"><legend>Christmas</legend>${toggle}</fieldset>`;
    const switches=Object.values(this.hass?.states || {}).filter(s=>entityType(s)==='switch')
      .sort((a,b)=>label(a).localeCompare(label(b)));
    const plugs=assignableTrees.map(tree=>{
      const current=this.christmasPlug(tree),other=this.christmasPlug(tree==='1'?'2':'1');
      const choices=switches.filter(s=>s.entity_id!==other)
        .map(s=>[s.entity_id,`${label(s)} · ${s.entity_id}`]);
      if(current && !choices.some(([id])=>id===current))choices.push([current,`${current} · Unavailable`]);
      return `<label>${html(this.christmasTreeName(tree))}${this.select(`christmas_plug_${tree}`,[['','Choose a plug'],...choices],current)}</label>`;
    }).join('');
    return `<fieldset class="christmas-settings"><legend>Christmas</legend>${toggle}${plugs}</fieldset>`;
  }
  christmasDevices(){
    const trees=['1','2'].map(tree=>({key:`tree-${tree}`,tree,id:this.christmasPlug(tree),name:this.christmasTreeName(tree)}));
    const outdoors=['house','garage'].flatMap(key=>{
      const device=this.config.christmas_outdoor_lights?.[key];
      return device?.entity?[{key,id:device.entity,name:device.name || (key==='house'?'Outside House Lights':'Outside Garage Lights')}]:[];
    });
    return [...trees,...outdoors].map(device=>{
      const domain=device.id.split('.')[0],state=this.state(device.id)?.state;
      const enabled=['switch','light'].includes(domain) && ['on','off'].includes(state);
      return {...device,domain,enabled,on:enabled && state==='on',
        text:!device.id?'Assign a plug in Settings':enabled?(state==='on'?'On':'Off'):'Unavailable'};
    });
  }
  updateChristmasDevices(){
    const devices=this.christmasDevices();
    for(const button of this.shadowRoot.querySelectorAll('[data-christmas-device]')){
      const device=devices.find(item=>item.key===button.dataset.christmasDevice);
      if(!device)continue;
      const {on,enabled,text}=device;
      if(button.getAttribute('aria-pressed')!==String(on))button.setAttribute('aria-pressed',String(on));
      button.disabled=!enabled;
      const status=button.querySelector('small');
      if(status.textContent!==text)status.textContent=text;
    }
    const allOff=this.shadowRoot.querySelector('[data-action="christmas-off"]');
    if(allOff)allOff.disabled=this.christmasPoweringOff || !devices.some(device=>device.on);
  }
  async christmasOff(){
    if(this.christmasPoweringOff)return;
    const ids=[...new Set(this.christmasDevices().filter(device=>device.on).map(device=>device.id))];
    if(!ids.length)return;
    this.christmasPoweringOff=true;
    this.updateChristmasDevices();
    try{await this.call('homeassistant','turn_off',ids);}
    finally{this.christmasPoweringOff=false;this.updateChristmasDevices();}
  }
  syncChristmasTime(){
    const shortcut=this.shadowRoot.querySelector('[data-action="christmas"]');
    if(!this.christmasTime){
      shortcut?.remove();
      if(this.modal?.kind==='christmas'){
        this.modal=null;
        this.shadowRoot.querySelector('.christmas-sheet')?.closest('.layer')?.remove();
      }
    }else if(!shortcut){
      this.shadowRoot.querySelector('[data-action="cctv"]')?.insertAdjacentHTML('afterend',this.christmasShortcut());
    }
    const settings=this.shadowRoot.querySelector('.christmas-settings');
    if(settings){
      const focused=settings.contains(this.shadowRoot.activeElement);
      settings.outerHTML=this.christmasSettings();
      if(focused)this.shadowRoot.querySelector('[data-setting="christmas_time"]')?.focus();
    }
  }
  settingsHtml(){
    const choices=domain=>Object.values(this.hass.states).filter(s=>domain.includes(entityType(s))).map(s=>[s.entity_id,label(s)]);
    const inventory=this.rooms.map(r=>({id:r.id,name:r.name,controls:r.controls.map(id=>({id,name:label(this.state(id)),modes:this.state(id).attributes.supported_color_modes,...(id.startsWith('media_player.')?{platform:this.registry.entities.find(e=>e.entity_id===id)?.platform,sources:this.state(id).attributes.source_list,features:this.state(id).attributes.supported_features,group:this.state(id).attributes.group_members}:{})})),sensors:r.sensors}));
    const assigned=new Set(this.rooms.flatMap(r=>r.controls));
    const unassigned=Object.values(this.hass.states).filter(s=>['media_player','climate','cover','lock'].includes(entityType(s)) && !assigned.has(s.entity_id)).map(s=>({id:s.entity_id,name:label(s),platform:this.registry.entities.find(e=>e.entity_id===s.entity_id)?.platform}));
    return `<label>Screen name<input data-pref="name" value="${html(this.prefs.name || '')}" placeholder="e.g. Hall screen"></label><label>Start room${this.select('start_room',this.rooms.map(r=>[r.id,r.name]),this.prefs.start_room || this.roomId)}</label><label>Doorbell signal${this.select('doorbell_entity',[['','Choose entity'],...choices(['event','binary_sensor'])],this.prefs.doorbell_entity || this.config.doorbell_entity || '')}</label><label>Doorbell camera${this.select('doorbell_camera',[['','Choose camera'],...choices(['camera'])],this.prefs.doorbell_camera || this.config.doorbell_camera || '')}</label><label>Idle clock${this.select('idle_minutes',[['0','Off'],['1','After 1 minute'],['5','After 5 minutes'],['10','After 10 minutes'],['30','After 30 minutes']],String(this.prefs.idle_minutes ?? 5))}</label>${this.button('clock-preview','Preview clock','class="pill"')}<label>CCTV grid${this.select('camera_grid_mode',[['live','Live feeds'],['snapshots','Refreshing snapshots']],this.prefs.camera_grid_mode || 'live')}</label><p class="live-hint">Saved on this device. Hold a top shortcut to remove it.</p><details><summary>Room discovery</summary><p>${this.rooms.length} rooms · ${this.registry.entities.length} registered entities</p><p>Missing readings need a temperature, humidity or illuminance sensor assigned to the room in Home Assistant.</p><pre data-inventory>${html(JSON.stringify({rooms:inventory,unassigned},null,2))}</pre></details>`;
  }
  controlsHtml(item,s){
    const a=s.attributes,type=item.type;
    if(type==='light'){
      const modes=a.supported_color_modes || [],color=modes.some(m=>['rgb','rgbw','rgbww','hs','xy'].includes(m));
      const rgb=a.rgb_color || [255,210,150],hex='#'+rgb.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('');
      return `${this.button('toggle',icon('power')+(s.state==='on'?' Turn off':' Turn on'))}<label>Brightness <output>${Math.round((a.brightness || 0)/2.55)}%</output><input type="range" min="1" max="100" value="${Math.round((a.brightness || 255)/2.55)}" data-control="brightness"></label>${color?`<label class="colour-picker">Colour<input type="color" value="${hex}" data-control="colour"></label><div class="live-swatches">${['#ffac58','#ff65a8','#a570ff','#4b9eff','#58e5be'].map(c=>`<button style="--swatch:${c}" data-colour="${c}" aria-label="Colour ${c}"></button>`).join('')}</div>`:''}${modes.some(m=>['color_temp','rgbw','rgbww','white'].includes(m))?`<div class="live-presets">${[['Warm white',2700],['Soft white',3000],['Pure white',4000],['Daylight',6500]].map(([n,k])=>`<button data-white="${k}">${n}</button>`).join('')}</div>`:''}`;
    }
    if(type==='climate')return `<div class="live-dial ${html(s.state)}">${this.button('temp-down','−','aria-label="Lower temperature"')}<strong>${html(a.temperature ?? a.target_temp_low ?? '–')}<small>°</small></strong>${this.button('temp-up','+','aria-label="Raise temperature"')}</div><p class="live-current">${Number.isFinite(a.current_temperature)?`Room ${a.current_temperature}°`:''}</p><label>Mode${this.select('hvac',a.hvac_modes || [],s.state)}</label>${a.fan_modes?.length?`<label>Fan${this.select('fan',a.fan_modes,a.fan_mode)}</label>`:''}`;
    if(type==='cover')return `<div class="live-presets">${this.button('cover-open','Open')}${this.button('cover-stop','Stop')}${this.button('cover-close','Close')}</div>${(a.supported_features & 4)?`<label>Position <output>${a.current_position ?? '–'}% open</output><input type="range" min="0" max="100" value="${a.current_position || 0}" data-control="position"></label>`:''}`;
    if(type==='lock')return `<p>${html(s.state)}</p>${a.code_format?'<label>Lock code<input type="password" data-lock-code autocomplete="off"></label>':''}${this.button('lock-toggle',s.state==='locked'?'Unlock':'Lock')}`;
    if(type==='media_player')return this.mediaHtml(item,s);
    return this.button('toggle',s.state==='on'?'Turn off':'Turn on');
  }
  mediaHtml(item,s){
    const a=s.attributes,entry=this.registry.entities.find(e=>e.entity_id===item.id),family=entry?.platform;
    const compatible=Object.values(this.hass.states).filter(other=>other.entity_id!==item.id && other.entity_id.startsWith('media_player.') && !unavailable(other) && this.registry.entities.find(e=>e.entity_id===other.entity_id)?.platform===family);
    const members=a.group_members || [],grouping=Boolean(a.supported_features & 524288);
    return `<div class="live-now">${safeLink(a.entity_picture)?`<img src="${html(safeLink(a.entity_picture))}" alt="">`:icon('music')}<h3>${html(a.media_title || a.source || 'Choose something to play')}</h3><p>${html(a.media_artist || '')}</p></div><div class="live-presets">${this.button('previous','Previous')}${this.button('play-pause',s.state==='playing'?'Pause':'Play')}${this.button('next','Next')}</div>${a.source_list?.length?`<label>Source${this.select('source',a.source_list,a.source)}</label>`:''}<label>Volume <output>${Math.round((a.volume_level || 0)*100)}%</output><input type="range" min="0" max="100" value="${Math.round((a.volume_level || 0)*100)}" data-control="volume"></label>${this.button('browse','Favourites & library')}${family==='music_assistant'?'<label>Search music<input data-search placeholder="Artist, album or track"></label>'+this.button('search','Search'):''}${this.modal.browse?`<div class="live-library">${this.modal.browse.map((b,i)=>`<button data-browse="${i}">${html(b.title || b.name)}${b.can_expand?' ›':''}</button>`).join('')}</div>`:''}${grouping?`<h3>Play in rooms</h3>${compatible.map(p=>`<div class="live-group-room"><label><input type="checkbox" data-member="${html(p.entity_id)}" ${members.includes(p.entity_id)?'checked':''}>${html(label(p))}</label>${members.includes(p.entity_id)?`<input aria-label="${html(label(p))} volume" type="range" min="0" max="100" value="${Math.round((p.attributes.volume_level || 0)*100)}" data-volume="${html(p.entity_id)}">`:''}</div>`).join('')}`:''}`;
  }
  pointerDown(e){
    this.held=null;
    const target=e.target.closest('[data-item],[data-room],[data-shortcut],[data-room-power]');if(!target || target.disabled)return;
    clearTimeout(this.holdTimer);this.held=null;this.holdStart={x:e.clientX,y:e.clientY};this.holding=true;
    this.holdTimer=setTimeout(()=>{this.held=target;this.holding=false;
      if(target.dataset.roomPower){this.modal={kind:'zones'};this.render();}
      else if(target.dataset.room){const id=target.dataset.room;if(!this.prefs.shortcuts.includes(id))this.prefs.shortcuts.push(id);this.save();this.render();}
      else if(target.dataset.shortcut){this.prefs.shortcuts=this.prefs.shortcuts.filter(id=>id!==target.dataset.shortcut);this.save();this.render();}
      else{const item=this.item(target.dataset.item);if(item && (item.type!=='light' || item.entities.some(id=>supportsLightSettings(this.state(id)))))this.openItem(item);}
    },550);
  }
  openItem(item){const back=this.modal?.kind==='fixtures'?this.modal:null;this.modal=item.fixtures?{kind:'fixtures',item}:{kind:'entity',id:item.id,...(back?{returnTo:back}:{})};this.render();if(item.type==='media_player' && item.role!=='video')this.loadFavourites(item.id);}
  async toggle(item){
    if(item.fixtures)return this.openItem(item);
    const s=this.itemState(item),ids=item.entities;
    if(item.type==='light' || item.type==='switch')return this.call(item.type,s.state==='on'?'turn_off':'turn_on',ids);
    if(item.type==='cover')return this.call('cover',['open','opening'].includes(s.state)?'close_cover':'open_cover',ids);
    if(item.type==='climate')return this.openItem(item);
    if(item.type==='lock'){if(s.attributes.code_format)return this.openItem(item);return this.call('lock',s.state==='locked'?'unlock':'lock',ids);}
    if(item.type==='scene')return this.call('scene','turn_on',ids);
    if(item.type==='camera'){this.modal={kind:'cctv'};return this.render();}
    this.openItem(item);
  }
  async click(e){
    this.holding=false;clearTimeout(this.holdTimer);
    if(this.held){this.held=null;e.preventDefault();return;}
    const t=e.target.closest('button');if(!t)return;
    if(t.dataset.roomPower)return this.roomOff(this.rooms.find(r=>r.id===t.dataset.roomPower));
    if(t.dataset.zoneOff)return this.roomOff(this.rooms.find(r=>r.id===t.dataset.zoneOff));
    if(t.dataset.christmasDevice && this.christmasTime && this.modal?.kind==='christmas'){
      const device=this.christmasDevices().find(item=>item.key===t.dataset.christmasDevice);
      if(device?.enabled)return this.call(device.domain,device.on?'turn_off':'turn_on',device.id);
      return;
    }
    if(t.dataset.zoneRoom || t.dataset.room || t.dataset.shortcut){
      this.roomId=t.dataset.zoneRoom || t.dataset.room || t.dataset.shortcut;this.screen=null;this.modal=null;
      this.rememberView();
      return this.render();
    }
    if(t.dataset.cameraOpen){this.modal={kind:'camera',id:t.dataset.cameraOpen};return this.render();}
    if(t.dataset.audioOpen){const i=this.item(t.dataset.audioOpen);if(i)return this.openItem(i);}
    if(t.dataset.audioBrowse){const i=this.item(t.dataset.audioBrowse);if(this.modal?.id!==i.id)this.openItem(i);this.modal.searchPlayer=null;return this.loadFavourites(i.id);}
    if(t.dataset.audioCommand)return this.audioCommand(t.dataset.audioId,t.dataset.audioCommand);
    if(t.dataset.inlineFavourite!==undefined)return this.playContent(this.favouritesFor(t.dataset.audioId)[Number(t.dataset.inlineFavourite)],t.dataset.audioId);
    if(t.dataset.stopPlayer)return this.stopPlayer(t.dataset.stopPlayer);
    if(t.dataset.item){const item=this.item(t.dataset.item);if(item)return this.toggle(item);}
    if(t.dataset.colour)return this.setColour(t.dataset.colour);
    if(t.dataset.white)return this.setWhite(Number(t.dataset.white));
    if(t.dataset.browse!==undefined)return this.browseChoice(Number(t.dataset.browse));
    const action=t.dataset.action;
    if(action==='clock-preview')return this.showClock();
    if(action==='clock-wake'){this.wakeClock();return this.render();}
    if(['rooms','cctv'].includes(action)){this.screen=action;this.modal=null;this.rememberView();return this.render();}
    if(['settings','wifi','zones'].includes(action)){this.modal={kind:action};return this.render();}
    if(action==='christmas' && this.christmasTime){this.modal={kind:'christmas'};return this.render();}
    if(action==='christmas-off' && this.christmasTime && this.modal?.kind==='christmas')return this.christmasOff();
    if(action==='close'){this.modal=this.modal.returnTo || null;return this.render();}
    if(action==='bell-close')return this.bell.close();
    if(action==='bell-ask-unlock' && this.bellCamera && this.state(this.config.doorbell_lock)?.state==='locked'){
      this.bellConfirm=true;this.bellMessage='';
      return this.updateDoorbellActions('[data-bell-code], [data-action="bell-unlock"]');
    }
    if(action==='bell-cancel-unlock'){this.bellConfirm=false;return this.updateDoorbellActions('[data-action="bell-ask-unlock"]');}
    if(action==='bell-unlock')return this.unlockDoorbellDoor();
    if(action==='dismiss'){this.error=null;return this.render();}
    if(action==='room-off')return this.roomOff(this.rooms.find(r=>r.id===this.roomId));
    if(action==='morning-radio')return this.morningRadio();
    if(action==='favourites'){const room=this.rooms.find(r=>r.id===this.roomId),i=this.item(room.audio);if(i)return this.openItem(i);}
    if(t.dataset.coverSelect){this.modal.cover=t.dataset.coverSelect;return this.render();}
    if(t.dataset.position!==undefined){const i=this.item(this.modal.id);return this.call('cover','set_cover_position',this.modal.cover&&this.modal.cover!=='all'?this.modal.cover:i.entities,{position:Number(t.dataset.position)});}
    if(t.dataset.climateZone){const i=this.item(this.modal.id);if(i.heating_zones?.includes(t.dataset.climateZone)){this.modal.selectedClimate=t.dataset.climateZone;this.render();}return;}
    if(t.dataset.source){const i=this.item(this.modal.id);return this.call('media_player','select_source',i.entities,{source:i.role&&this.state(i.entities[0]).attributes.watch_sources?`${i.role==='video'?'watch':'listen'}::${t.dataset.source}`:t.dataset.source});}
    return this.clickAction(action);
  }
  async clickAction(action){
    const item=this.item(this.modal?.id);if(!item)return;const s=this.itemState(item),ids=item.entities;
    if(action==='toggle')return this.toggle(item);
    if(action==='climate-power'){if(s.state!=='off'){this.prefs.climate[ids[0]]=s.state;if(Number.isFinite(s.attributes.temperature))this.prefs.climate_targets[ids[0]]=s.attributes.temperature;this.save();}const success=await this.call('climate','set_hvac_mode',ids,{hvac_mode:s.state==='off'?lastClimateMode(s,this.prefs.climate[ids[0]]):'off'});if(success && s.state==='off' && Number.isFinite(this.prefs.climate_targets[ids[0]]))return this.call('climate','set_temperature',ids,{temperature:this.prefs.climate_targets[ids[0]]});return;}
    if(action==='lock-toggle')return this.call('lock',s.state==='locked'?'unlock':'lock',ids,{...(this.shadowRoot.querySelector('[data-lock-code]')?.value?{code:this.shadowRoot.querySelector('[data-lock-code]').value}:{})});
    if(action?.startsWith('cover-'))return this.call('cover',{ 'cover-open':'open_cover','cover-stop':'stop_cover','cover-close':'close_cover'}[action],this.modal.cover&&this.modal.cover!=='all'?this.modal.cover:ids);
    if(action==='temp-up' || action==='temp-down'){const a=s.attributes,current=a.temperature;if(!Number.isFinite(current)){this.error='This climate device does not expose a single target temperature.';return this.render();}return this.call('climate','set_temperature',ids,{temperature:Math.max(a.min_temp ?? 5,Math.min(a.max_temp ?? 35,current+(action==='temp-up'?1:-1)*(a.target_temp_step || .5)))});}
    const mediaActions={'play-pause':s.state==='playing'?'media_pause':'media_play',previous:'media_previous_track',next:'media_next_track'};
    if(mediaActions[action]){const route=this.config.audio_routes?.[ids[0]];return this.call('media_player',mediaActions[action],route&&this.state(ids[0])?.attributes.source===route.source?route.player:ids);}
    if(action==='media-off')return this.stopPlayer(item.id);
    if(action==='browse')return this.browse();
    if(action==='search')return this.search();
  }
  async change(e){
    const t=e.target;if(t.dataset.pref){this.prefs[t.dataset.pref]=t.value;return this.save();}
    const setting=t.dataset.setting;
    if(setting==='christmas_time' && this.config.christmas_time_entity){
      return this.call('input_boolean',t.checked?'turn_on':'turn_off',this.config.christmas_time_entity);
    }
    if(setting==='christmas_time' || /^christmas_plug_[12]$/.test(setting)){
      if(setting==='christmas_time')this.prefs.christmas_time=t.checked;
      else {
        const tree=setting.at(-1),other=this.christmasPlug(tree==='1'?'2':'1');
        if(t.value && (!t.value.startsWith('switch.') || t.value===other))return;
        (this.prefs.christmas_plugs ||= {})[tree]=t.value;
      }
      this.save();this.render();
      this.shadowRoot.querySelector(`[data-setting="${setting}"]`)?.focus();
      return;
    }
    if(setting==='idle_minutes' || setting==='camera_grid_mode'){this.prefs[setting]=t.value;this.save();this.resetIdleTimer();return;}
    if(['start_room','doorbell_entity','doorbell_camera'].includes(setting)){this.prefs[setting]=t.value;this.save();return;}
    if(t.dataset.volume)return this.call('media_player','volume_set',t.dataset.volume,{volume_level:Number(t.value)/100});
    const item=this.item(this.modal?.id);if(!item)return;
    if(setting==='hvac')return this.call('climate','set_hvac_mode',item.entities,{hvac_mode:t.value});
    if(setting==='fan')return this.call('climate','set_fan_mode',item.entities,{fan_mode:t.value});
    if(setting==='source')return this.call('media_player','select_source',item.entities,{source:item.role&&this.state(item.entities[0]).attributes.listen_sources?`${item.role==='video'?'watch':'listen'}::${t.value}`:t.value});
    if(t.dataset.control==='brightness')return this.call('light',Number(t.value)===0?'turn_off':'turn_on',item.entities,Number(t.value)===0?{}:{brightness_pct:Number(t.value)});
    if(t.dataset.control==='hue'){const hsv=colourHSV(this.itemState(item).attributes.rgb_color);return this.call('light','turn_on',item.entities,{rgb_color:rgbFromHue(Number(t.value),hsv.s,hsv.v)});}
    if(t.dataset.control==='colour')return this.setColour(t.value);
    if(t.dataset.control==='position')return this.call('cover','set_cover_position',this.modal.cover&&this.modal.cover!=='all'?this.modal.cover:item.entities,{position:Number(t.value)});
    if(t.dataset.control==='volume' || t.dataset.volume)return this.call('media_player','volume_set',t.dataset.volume || item.entities,{volume_level:Number(t.value)/100});
    if(t.dataset.member){if(t.checked)return this.call('media_player','join',item.entities,{group_members:[t.dataset.member]});return this.call('media_player','unjoin',t.dataset.member);}
  }
  async setColour(hex){const item=this.item(this.modal.id);return this.call('light','turn_on',item.entities,{rgb_color:[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))});}
  async setWhite(kelvin){const item=this.item(this.modal.id);for(const id of item.entities){const a=this.state(id).attributes,m=a.supported_color_modes || [];const data=m.includes('color_temp')?{color_temp_kelvin:Math.max(a.min_color_temp_kelvin || 2000,Math.min(a.max_color_temp_kelvin || 6500,kelvin))}:m.includes('rgbww')?{rgbww_color:[0,0,0,Math.round((6500-kelvin)/4500*255),Math.round((kelvin-2000)/4500*255)]}:m.includes('rgbw')?{rgbw_color:kelvin===4000?[0,0,0,255]:[255,kelvin<3500?180:240,kelvin<3500?95:255,255]}:{white:255};await this.call('light','turn_on',id,data);}}
  async browse(content){
    try{const id=this.modal.id;const result=await this.hass.callWS({type:'media_player/browse_media',entity_id:this.entity(id),...(content?{media_content_id:content.media_content_id,media_content_type:content.media_content_type}:{})});if(this.modal?.id!==id)return;this.modal.browse=result.children || [];this.render();}catch(e){this.error=e.message;this.render();}
  }
  async browseChoice(index){const content=(this.modal.browse || this.favouritesFor(this.modal.id))[index];if(content.can_expand)return this.browse(content);return this.playContent(content,this.modal.id,this.modal.searchPlayer);}
  async playContent(content,id,searchPlayer){if(!content)return;const route=this.config.audio_routes?.[this.entity(id)],player=route?.player || this.entity(id),c4=content.media_content_type==='control4_favourite';
    const success=searchPlayer&&content.uri?await this.call('music_assistant','play_media',searchPlayer,{media_id:content.uri,enqueue:'replace'}):content.source?await this.call('media_player','select_source',player,{source:content.source}):await this.call('media_player','play_media',c4?this.entity(id):player,{media_content_id:content.media_content_id || content.uri,media_content_type:content.media_content_type || content.media_type || 'music'});
    if(success && route && !c4 && this.state(id)?.attributes.source!==route.source)await this.call('media_player','select_source',this.entity(id),{source:`listen::${route.source}`});
  }
  async search(){
    const query=this.shadowRoot.querySelector('[data-search]')?.value;if(!query?.trim())return;
    const modal=this.modal,player=this.searchPlayer(modal.id);if(!player)return;
    modal.query=query;modal.searching=true;this.render();
    try{const entry=this.registry.entities.find(e=>e.entity_id===player);const result=await this.hass.callWS({type:'call_service',domain:'music_assistant',service:'search',service_data:{config_entry_id:entry.config_entry_id,name:query,media_type:['track','album','artist','playlist'],limit:8},return_response:true});if(this.modal!==modal)return;modal.searchPlayer=player;modal.browse=Object.values(result.response || {}).flat().filter(i=>i && typeof i==='object' && i.uri).map(i=>({...i,can_play:true}));}catch(e){this.error=e.message;}finally{modal.searching=false;if(this.modal===modal)this.render();}
  }
  searchPlayer(id){const actual=this.entity(id),library=this.config.audio_routes?.[actual]?.player || actual,target=this.config.music_assistant_players?.[library] || library;return this.registry.entities.find(e=>e.entity_id===target)?.platform==='music_assistant'?target:null;}
  async stopPlayer(id){
    const s=this.state(id);if(unavailable(s))return;
    if((s.attributes.group_members || []).length>1 && !await this.call('media_player','unjoin',id))return;
    return this.call('media_player',(s.attributes.supported_features&128)?'turn_off':'media_stop',id);
  }
  async audioCommand(id,action){const item=this.item(id);if(!item)return;if(action==='media-off')return this.stopPlayer(id);const s=this.itemState(item),route=this.config.audio_routes?.[item.entities[0]],target=route&&this.state(item.entities[0])?.attributes.source===route.source?route.player:item.entities;return this.call('media_player',s.state==='playing'?'media_pause':'media_play',target);}
  async roomOff(room){if(!room)return;const targets=[...new Set(room.off_entities || room.controls.filter(id=>id.startsWith('light.') || id.startsWith('media_player.')))];for(const id of targets){const domain=id.split('.')[0];if(domain==='media_player'){await this.stopPlayer(id);continue;}if(['light','switch','climate'].includes(domain))await this.call(domain,'turn_off',id);}}
  async loadFavourites(id){
    const immediate=this.favouritesFor(id);if(immediate.length){this.modal.browse=immediate;this.render();return;}
    const route=this.config.audio_routes?.[this.entity(id)],player=route?.player || this.entity(id),source=this.state(player),platform=this.registry.entities.find(e=>e.entity_id===player)?.platform;
    if(platform==='sonos' && source?.attributes.source_list?.length){const allowed=this.config.favourite_names;this.modal.browse=source.attributes.source_list.filter(name=>name!=='Line-in' && (!allowed || allowed.includes(name))).map(name=>({title:name,source:name,media_content_type:'music',can_play:true}));this.render();return;}
    const favourites=this.state(id)?.attributes.favourites;
    if(favourites?.length){this.modal.browse=favourites.map(f=>({title:f.name || f.title,media_content_id:String(f.id ?? f.favourite_id),media_content_type:'control4_favourite',can_play:true}));this.render();return;}
    try{const root=await this.hass.callWS({type:'media_player/browse_media',entity_id:player});if(this.modal?.id!==id)return;
      const favourite=(root.children || []).find(c=>/favou?rites|radio/i.test(c.title));
      const content=favourite?await this.hass.callWS({type:'media_player/browse_media',entity_id:player,media_content_id:favourite.media_content_id,media_content_type:favourite.media_content_type}):root;
      if(this.modal?.id===id){this.modal.browse=content.children || [];this.render();}
    }catch{/* Browsing is optional on some Control4 sources; keep source selection available. */}
  }
  favouritesFor(id){const favourites=this.state(id)?.attributes.favourites;if(favourites?.length)return favourites.filter(f=>f.availability!=='unavailable').map(f=>({title:f.name || f.title,subtitle:f.subtitle,media_content_id:String(f.id ?? f.favourite_id),media_content_type:'control4_favourite',can_play:true}));const route=this.config.audio_routes?.[this.entity(id)],player=route?.player || this.entity(id),s=this.state(player),platform=this.registry.entities.find(e=>e.entity_id===player)?.platform;if(platform!=='sonos')return [];return (s?.attributes.source_list || []).filter(name=>name!=='Line-in' && (!this.config.favourite_names || this.config.favourite_names.includes(name))).map(name=>({title:name,source:name,media_content_type:'music',can_play:true}));}
  async morningRadio(){
    const room=this.rooms.find(r=>r.id===this.roomId),action=room.morning_radio;
    if(action?.service){const [domain,service]=action.service.split('.');return this.call(domain,service,null,action.data || {});}
    if(action?.sequence){for(const step of action.sequence){const [domain,service]=step.service.split('.');if(!await this.call(domain,service,null,step.data || {}))return;}return;}
    this.error='Morning Radio needs its private playback action configured.';this.render();
  }
  async adjustTemperature(direction){const item=this.item(this.modal?.id);if(!item)return;const a=this.itemState(item).attributes;const target=a.temperature;if(!Number.isFinite(target))return;return this.call('climate','set_temperature',item.entities,{temperature:Math.max(a.min_temp ?? 5,Math.min(a.max_temp ?? 35,target+direction*(a.target_temp_step || .5)))});}
  startGesture(event){
    const t=event.target.closest('[data-temperature-dial],[data-colour-pad]');if(!t || event.button!==0)return;
    const item=this.item(this.modal?.id);if(!item)return;event.preventDefault();this.holding=true;t.setPointerCapture(event.pointerId);
    const rect=t.getBoundingClientRect(),a=this.itemState(item).attributes,dial=t.hasAttribute('data-temperature-dial'),hsv=colourHSV(a.rgb_color);let next;
    const update=e=>{if(dial){const min=a.min_temp ?? 5,max=a.max_temp ?? 35,step=a.target_temp_step || .5,angle=Math.max(-135,Math.min(135,Math.atan2(e.clientX-rect.left-rect.width/2,-(e.clientY-rect.top-rect.height/2))*180/Math.PI));next=Math.round((min+(angle+135)/270*(max-min))/step)*step;t.style.setProperty('--angle',`${angle}deg`);t.setAttribute('aria-valuenow',next);t.querySelector('[data-dial-value]').textContent=next.toFixed(1);}else{const sat=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width)),val=1-Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height));next=rgbFromHue(hsv.h,sat,val);t.style.setProperty('--sat',`${sat*100}%`);t.style.setProperty('--val',`${(1-val)*100}%`);}};
    const cleanup=()=>{t.removeEventListener('pointermove',update);t.removeEventListener('pointerup',finish);t.removeEventListener('pointercancel',cancel);this.holding=false;if(t.hasPointerCapture(event.pointerId))t.releasePointerCapture(event.pointerId);};
    const finish=()=>{cleanup();if(dial)this.call('climate','set_temperature',item.entities,{temperature:next});else this.call('light','turn_on',item.entities,{rgb_color:next});};
    const cancel=()=>{cleanup();this.render();};t.addEventListener('pointermove',update);t.addEventListener('pointerup',finish);t.addEventListener('pointercancel',cancel);update(event);
  }
  async mountHeating(){
    const slot=this.shadowRoot.querySelector('[data-heating-card]');
    if(!slot)return;
    try{
      const helpers=await window.loadCardHelpers();
      if(!slot.isConnected)return;
      const card=helpers.createCardElement(this.config.heating_cards[slot.dataset.heatingCard]);
      this.heatingCard=card;
      card.hass=this.hass;
      slot.replaceChildren(card);
    }catch{
      if(slot.isConnected)slot.textContent='Heating controls are unavailable.';
    }
  }
  async mountCameras(){
    const surface=this.shadowRoot.querySelector('.live-doorbell') || this.shadowRoot.querySelector('.camera-sheet') || this.shadowRoot;
    const slots=[...surface.querySelectorAll('[data-camera]')].filter(slot=>!slot.firstElementChild);
    if(!slots.length)return;
    const doorbell=this.prefs.doorbell_camera || this.config.doorbell_camera;
    const front=slots.find(slot=>slot.dataset.camera===doorbell && slot.dataset.cameraView!=='auto');
    if(front){
      slots.splice(slots.indexOf(front),1);
      slots.unshift(front);
    }
    const grid=surface===this.shadowRoot && this.screen==='cctv';
    for(const [slot] of this.cameras)if(!slot.isConnected)this.cameras.delete(slot);
    try{
      const helpers=await window.loadCardHelpers();
      for(const slot of slots){
        if(!slot.isConnected)break;
        if(slot.firstElementChild)continue;
        const original=slot.dataset.camera;
        const preview=slot.hasAttribute('data-camera-preview') && this.config.camera_previews?.[original];
        const id=preview && !unavailable(this.state(preview))?preview:original;
        const view=slot.dataset.cameraView || 'live';
        const card=helpers.createCardElement({type:'picture-entity',entity:id,camera_view:view,aspect_ratio:'16:9',show_name:false,show_state:false,tap_action:{action:'none'},hold_action:{action:'none'}});
        card.style.cssText='--ha-card-background:#101714;--primary-background-color:#101714;--ha-card-border-width:0;--ha-card-border-radius:0';
        this.cameras.set(slot,card);
        card.hass=this.hass;
        slot.append(card);
        // Give the doorbell a head start before negotiating the remaining streams.
        if(view==='live' && slots.length>1 && (slot===front || grid)){
          await new Promise(resolve=>setTimeout(resolve,slot===front?950:120));
        }
      }
    }catch(e){for(const slot of slots)if(slot.isConnected && !slot.firstElementChild)slot.textContent=`Camera could not load: ${e.message}`;}
  }
  getCardSize(){return 12;}
}
LiveWallPanel.prototype.baseControlsHtml=LiveWallPanel.prototype.controlsHtml;
Object.assign(LiveWallPanel.prototype,approvedDesign);
if(!customElements.get('ha-wall-panel-live'))customElements.define('ha-wall-panel-live',LiveWallPanel);
window.customCards ||= [];
window.customCards.push({type:'ha-wall-panel-live',name:'Wall Panel',description:'Room controls with device preferences and doorbell camera takeover.'});
