// The approved preview's layout and visual components. Device IDs and room
// assignments are supplied by private HA configuration, never by this file.
const rgbFromHue=(h,s=1,v=1)=>{
  h=((h%360)+360)%360;const x=1-Math.abs((h/60)%2-1);
  return (h<60?[1,x,0]:h<120?[x,1,0]:h<180?[0,1,x]:h<240?[0,x,1]:h<300?[x,0,1]:[1,0,x]).map(c=>Math.round((1-s+c*s)*v*255));
};
function roomNamePattern(value){return String(value).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');}
function colourHSV(rgb=[255,208,145]){
  if(!Array.isArray(rgb) || rgb.length<3)rgb=[255,208,145];
  const [r,g,b]=rgb.map(n=>n/255),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;
  return {h:d?((max===r?(g-b)/d+(g<b?6:0):max===g?(b-r)/d+2:(r-g)/d+4)*60):0,s:max?d/max:0,v:max};
}
function coverStatus(state,position){
  if(state==='opening')return 'Opening…';
  if(state==='closing')return 'Closing…';
  if(state==='closed' || position===0)return 'Closed';
  return Number.isFinite(position)?`${position}% open`:state;
}
const approvedDesign={
  lightingGroup(room){return {id:`lights:${room.id}`,name:room.layout==='garden'?'Outside Lights':`${room.name} Lights`,type:'light',entities:room.controls.filter(id=>id.startsWith('light.')),fixtures:true};},
  mediaImage(state){return playbackVisible(state)?safeLink(state.attributes.entity_picture || state.attributes.media_image_url || state.attributes.media_image_url_local):'';},
  lightName(name){
    const room=this.rooms.find(room=>room.id===this.roomId)?.name;
    if(!room || !name.toLowerCase().startsWith(`${room.toLowerCase()} `))return name;
    const shortName=name.slice(room.length+1);
    return /^lights?$/i.test(shortName)?name:shortName;
  },
  mediaArt(state){const url=this.mediaImage(state);return url&&playbackVisible(state)?`<img class="tile-media-image" src="${html(url)}" alt=""><span class="tile-media-fade"></span>`:'';},
  card(item,extra='',detailOverride){
    const s=this.itemState(item),a=s.attributes || {},type=item.type,visualType=type==='cover'?'blinds':type==='media_player'?(item.role==='video'?'av':'audio'):type;
    const active=(['light','switch'].includes(type)&&s.state==='on') || (type==='media_player'&&s.state==='playing') || (type==='climate'&&!['off','unknown','unavailable'].includes(s.state)) || (type==='lock'&&s.state==='unlocked');
    const modes=a.supported_color_modes || [],colour=modes.some(m=>['rgb','rgbw','rgbww','hs','xy'].includes(m));
    let detail=s.state.replaceAll('_',' '),status=null;
    if(type==='light'){status=s.state==='on'?(Number.isFinite(a.brightness)?`${Math.round(a.brightness/2.55)}%`:'On'):'Off';detail=item.fixtures?`${item.entities.filter(id=>this.state(id)?.state==='on').length} on · Brightness & colour`:colour?(modes.includes('rgbw')?'Dimming · RGBW':'Dimming · Colour'):supportsLightSettings(s)?'Dimmable':'On / off';}
    if(type==='cover')detail=coverStatus(s.state,a.current_position);
    if(type==='climate'){status=({heat:'Heating',cool:'Cooling',auto:'Auto',heat_cool:'Auto',dry:'Dry',fan_only:'Fan',off:'Off'})[s.state] || s.state;detail=`Room ${a.current_temperature ?? '—'}° · Set ${a.temperature ?? '—'}°`;}
    if(type==='lock' || type==='switch'){status=s.state[0]?.toUpperCase()+s.state.slice(1);detail=type==='lock'?status:'';if(type==='lock')status=null;}
    if(type==='media_player')detail=playbackVisible(s)?a.media_title || a.source || '':visualType==='av' && !a.source_list?.length?'No sources configured':'';
    const glyph=item.icon || (/fountain/i.test(item.name)?'fountain':visualType==='audio'?'music':visualType==='switch'?'power':visualType==='lock'?(s.state==='locked'?'lock':'unlock'):visualType);
    const art=['light','cover','lock'].includes(type)?controlArtwork({type:visualType,label:item.name},s):type==='climate'?`<span class="temperature-art">${html(a.current_temperature ?? '—')}<small>°</small></span>`:item.icon==='dartboard'?`<span class="feature-art dartboard-art">${icon('dartboard')}</span>`:/fountain/i.test(item.name)?'<span class="feature-art water-art"><i></i><i></i><i></i></span>':'';
    if(type==='light'){
      if(item.fixtures){
        const bulbs=item.entities.map(id=>{
          const lamp=this.state(id), name=this.config.entity_names?.[id] || (lamp?label(lamp):id);
          return `<button class="fixture-bulb" data-item="${html(id)}" aria-label="${html(name)}" aria-pressed="${lamp?.state==='on'}" ${unavailable(lamp)?'disabled':''}>${controlArtwork({type:'light'},lamp)}<span class="light-name">${html(this.lightName(name))}</span></button>`;
        }).join('');
        return `<div class="tile type-light icon-light-card fixture-overview ${active?'active':''} ${extra}"><button class="fixture-open" data-item="${html(item.id)}" aria-label="Open ${html(item.name)} controls"></button><div class="fixture-bulbs">${bulbs}</div></div>`;
      }
      return `<button class="tile type-light icon-light-card state-${html(s.state)} ${active?'active':''} ${extra}" data-item="${html(item.id)}" aria-label="${html(item.name)}: ${html(s.state)}" aria-pressed="${active}" ${unavailable(s)?'disabled':''}>${art}<span class="light-name">${html(this.lightName(item.name))}</span></button>`;
    }
    const fixtures=item.fixtures?`<span class="fixture-summary">${item.entities.map(id=>{const light=this.state(id),on=light?.state==='on',name=this.config.entity_names?.[id] || (light?label(light):id);return `<span class="fixture-summary-row ${on?'on':''} ${unavailable(light)?'unavailable':''}"><i></i><span>${html(name.replace(new RegExp('^'+roomNamePattern(this.rooms.find(r=>r.id===this.roomId)?.name || '')+'\\s*','i'),''))}</span><small>${unavailable(light)?'Unavailable':on?Number.isFinite(light.attributes.brightness)?`${Math.round(light.attributes.brightness/2.55)}%`:'On':'Off'}</small></span>`;}).join('')}</span>`:'';
    return `<button class="tile type-${visualType} state-${html(s.state)}${active?' active':''} ${item.fixtures?'fixture-overview':''} ${extra}" data-item="${html(item.id)}" ${unavailable(s)?'disabled':''} ${!item.fixtures&&['light','switch'].includes(type)?`aria-pressed="${active}"`:''}>${type==='media_player'?this.mediaArt(s):''}<span class="tile-top"><span class="glyph">${icon(glyph)}</span>${status?`<span class="card-status">${html(status)}</span>`:type==='cover'?'':'<span class="state-dot"></span>'}</span>${art}${fixtures}<span class="card-copy"><strong>${html(item.name)}</strong><small>${html(item.fixtures?'Tap to choose a light':detailOverride ?? detail)}</small></span></button>`;
  },
  actionCard(action,glyph,title,detail,extra='',active=false){return `<button class="tile action-${action} ${extra} ${active?'active':''}" data-action="${action}"><span class="tile-top"><span class="glyph">${icon(glyph)}</span><span class="state-dot"></span></span><span class="card-copy"><strong>${html(title)}</strong><small>${html(detail)}</small></span></button>`;},
  roomContent(room){
    const items=this.items(room),lights=this.lightingGroup(room),audio=items.find(i=>i.role==='audio' || i.id===room.audio),video=items.find(i=>i.role==='video' || i.id===room.video);
    if(room.layout==='garage')return `<div class="grid garage-grid">${this.actionCard('morning-radio','music','Morning Radio','BBC Radio 1Xtra · Garage · 35%','featured morning',this.state(room.audio)?.state==='playing')}${room.featured_switch&&items.find(i=>i.id===room.featured_switch)?this.card(items.find(i=>i.id===room.featured_switch),'featured dartboard-tile'):this.actionCard('room-off','power',`${room.name} Off`,'AV, aircon & all lights','featured off-action')}${this.card(lights)}${items.filter(i=>i.type==='climate').slice(0,1).map(i=>this.card(i)).join('')}${items.filter(i=>i.type==='cover').slice(0,1).map(i=>this.card(i)).join('')}${video?this.card(video):''}</div>`;
    if(room.layout==='garden'){
      const s=audio&&this.itemState(audio),a=s?.attributes || {},playing=playbackVisible(s);
      const music=audio?`<button class="tile garden-music ${playing?'active':''}" data-item="${html(audio.id)}">${this.mediaArt(s)}<span class="tile-top"><span class="glyph">${icon('music')}</span></span><span class="card-copy"><strong>${html(playing?(a.media_title || a.source || 'Music playing'):'Garden Radio')}</strong>${playing&&Number.isFinite(a.volume_level)?`<small>${Math.round(a.volume_level*100)}% volume</small>`:''}</span></button>`:'';
      const lightTiles=items.filter(item=>item.type==='light').map(item=>this.card(item,'garden-light')).join('');
      return `<div class="grid garden-grid">${lightTiles}${music}${this.actionCard('room-off','power',`${room.name} Off`,'Music, lights & fountain','off-action')}${items.filter(i=>i.type==='switch' || i.type==='cover').map(i=>this.card(i)).join('')}${audio?this.actionCard('favourites','star','Station Favourites','Pick your next station','station-tile'):''}</div>`;
    }
    if(room.layout==='hall')return `<div class="hall-grid">${(room.cameras || []).map(id=>this.cameraTile(id)).join('')}<div class="hall-controls" data-hall-room="${html(room.id)}">${this.hallControls(room)}</div></div>`;
    if(items.length===1 && audio && !video || items.length===1 && items[0].type==='media_player' && items[0].role!=='video')return `<section class="room-audio-card">${this.audioListen(items[0],this.itemState(items[0]),true)}</section>`;
    return `<div class="grid room-control-grid">${items.map(i=>this.card(i)).join('')}</div>`;
  },
  hallControls(room){return this.items(room).filter(item=>item.type!=='camera').map(item=>this.card(item)).join('');},
  refreshHallControls(){
    if(this.screen || this.modal || this.bellCamera || this.idle || this.error)return false;
    const room=this.rooms.find(r=>r.id===this.roomId && r.layout==='hall');
    const controls=this.shadowRoot.querySelector('.hall-controls');
    if(!room || controls?.dataset.hallRoom!==room.id)return false;
    // Keep the camera elements attached while readings and controls update.
    controls.innerHTML=this.hallControls(room);
    this.shadowRoot.querySelector('.design-readings').innerHTML=this.readings(room);
    this.shadowRoot.querySelector('.zone-players').innerHTML=this.playbackBar(room);
    return true;
  },
  cameraTile(id){
    const view=this.screen==='cctv' && this.prefs.camera_grid_mode==='snapshots'?'auto':'live';
    return `<section class="camera-tile"><div class="camera-slot" data-camera="${html(id)}" data-camera-view="${view}" data-camera-preview></div><button class="camera-caption" data-camera-open="${html(id)}"><strong>${html(this.config.entity_names?.[id] || label(this.state(id) || {entity_id:id,attributes:{}}))}</strong></button></section>`;
  },
  clockHtml(){
    const markers=Array.from({length:60},(_,i)=>`<line x1="100" y1="7" x2="100" y2="${i%5===0?15:10}" class="${i%5===0?'hour-mark':'minute-mark'}" transform="rotate(${i*6} 100 100)"/>`).join('');
    return `<button class="idle-clock" data-action="clock-wake" aria-label="Resume wall panel"><svg viewBox="0 0 200 200" aria-hidden="true">${markers}<g class="clock-numbers"><text x="100" y="27">12</text><text x="173" y="100">3</text><text x="100" y="173">6</text><text x="27" y="100">9</text></g><line data-clock-hand x1="100" y1="106" x2="100" y2="59" class="clock-hour"/><line data-clock-hand x1="100" y1="108" x2="100" y2="35" class="clock-minute"/><line data-clock-hand x1="100" y1="114" x2="100" y2="25" class="clock-second"/><circle cx="100" cy="100" r="3" class="clock-pin"/></svg><time></time></button>`;
  },
  doorbellActionsHtml(){
    const lock=this.state(this.config.doorbell_lock);
    const status=lock?({locked:'Locked',unlocked:'Unlocked',unlocking:'Unlocking…',locking:'Locking…'})[lock.state] || 'Lock unavailable':'';
    const message=`<span role="status" class="doorbell-status">${html(this.bellMessage || status)}</span>`;
    if(this.bellConfirm && lock?.state==='locked'){
      const code=lock.attributes.code_format?'<label>Lock code <input type="password" data-bell-code autocomplete="off" required></label>':'';
      return `${message}${code}${this.button('bell-unlock','Confirm unlock','class="pill doorbell-unlock"')}${this.button('bell-cancel-unlock','Cancel','class="pill"')}`;
    }
    return message;
  },
  doorbellUnlockHtml(){
    const id=this.config.doorbell_lock;
    if(!id?.startsWith('lock.'))return '';
    const canUnlock=this.state(id)?.state==='locked' && !this.bellConfirm && !this.bellUnlocking;
    return this.button('bell-ask-unlock',icon('unlock')+(this.bellUnlocking?' Unlocking…':' Unlock door'),`class="pill doorbell-unlock" ${canUnlock?'':'disabled'}`);
  },
  doorbellHtml(){
    return `<div class="live-doorbell"><section class="doorbell-dialog" role="dialog" aria-modal="true" aria-label="Front door"><header><h2>Front door</h2><div class="doorbell-header-actions"><span class="doorbell-unlock-control">${this.doorbellUnlockHtml()}</span>${this.button('bell-close',icon('close'),'class="icon-button" aria-label="Close doorbell"')}</div></header><div class="camera-slot" data-camera="${html(this.bellCamera)}"></div><div class="doorbell-actions">${this.doorbellActionsHtml()}</div></section></div>`;
  },
  roomPlayback(room){
    if(!room)return null;
    const candidates=this.items(room).filter(i=>i.type==='media_player' && playbackVisible(this.itemState(i)));
    const item=candidates.find(i=>i.role==='video') || candidates[0];if(item)return {room,item,state:this.itemState(item)};
    const raw=room.controls.find(id=>id.startsWith('media_player.') && ['on','playing','paused','buffering'].includes(this.state(id)?.state));if(!raw)return null;
    const fallback=this.item(raw);return {room,item:fallback,state:this.itemState(fallback)};
  },
  poweredZones(){return this.rooms.map(r=>this.roomPlayback(r)).filter(Boolean);},
  playbackBar(room){
    const playback=this.roomPlayback(room),hasAV=room?.controls.some(id=>id.startsWith('media_player.'));
    const image=playback && this.mediaImage(playback.state);
    const artwork=playback?`<span class="playback-thumbnail" aria-hidden="true">${icon(playback.item.role==='video'?'av':'music')}${image?`<img src="${html(image)}" alt="">`:''}</span>`:'';
    const info=playback?`<div class="now-playing"><button class="summary" data-item="${html(playback.item.id)}">${artwork}<span><strong>${html(playback.state.attributes.media_title || playback.state.attributes.source || playback.item.name)}</strong><small>${html(room.name)}${playback.state.attributes.source?' · '+html(playback.state.attributes.source):''}${playback.state.state==='paused'?' · Paused':''}</small></span></button>${playback.item.role!=='video'?`<button class="icon-button" data-audio-command="play-pause" data-audio-id="${html(playback.item.id)}" aria-label="${playback.state.state==='playing'?'Pause':'Play'} ${html(room.name)}">${icon(playback.state.state==='playing'?'pause':'play')}</button>`:''}</div>`:'';
    return `${info}<div class="zone-tools">${this.button('zones',icon('zones'),`class="icon-button zones-button ${this.poweredZones().length?'zones-active':''}" aria-label="Sessions"`)}${hasAV?`<button class="icon-button room-power" data-room-power="${html(room.id)}" aria-label="${html(room.name)} Off. Hold for active zones">${icon('power')}</button>`:''}</div>`;
  },
  render(){
    if(!this.config)return;
    if(this.idle && !this.bellCamera){
      if(!this.shadowRoot.querySelector('.idle-clock'))this.shadowRoot.innerHTML=`<style>${liveStyle}</style>${this.clockHtml()}`;
      this.updateClock();
      return;
    }
    const room=this.rooms.find(r=>r.id===this.roomId || r.name===this.roomId) || this.rooms[0];
    if(room && this.loaded)this.roomId=room.id;
    const scroll=this.shadowRoot.querySelector('.content')?.scrollTop || 0;
    const shortcuts=this.prefs.shortcuts.map(id=>this.rooms.find(r=>r.id===id || r.name===id)).filter(Boolean);
    const title=this.screen==='rooms'?'Rooms':this.screen==='cctv'?'CCTV':room?.name || 'Rooms';
    const cameraIds=this.config.cameras || Object.values(this.hass?.states || {}).filter(s=>s.entity_id.startsWith('camera.')&&!unavailable(s)).map(s=>s.entity_id);
    const content=this.screen==='rooms'?`<div class="rooms">${this.rooms.map(r=>`<button class="room" data-room="${html(r.id)}"><span class="room-emblem">${icon('rooms')}</span><span class="room-copy"><strong>${html(r.name)}</strong><span class="room-summary">${this.readings(r)}</span></span>${icon('chevron')}</button>`).join('')}</div>`:this.screen==='cctv'?`<div class="camera-grid">${cameraIds.map(id=>this.cameraTile(id)).join('')}</div>`:room?this.roomContent(room):`<p class="muted">${this.loading?'Loading room devices…':'Room configuration is required.'}</p>`;
    this.shadowRoot.innerHTML=`<style>${liveStyle}</style><article ${this.bellCamera?"inert":""} class="panel workshop ${!this.screen?(room?.layout==='garden'?'garden-theme':room?.layout==='hall'?'hall-theme':room?.layout==='garage'?'garage-theme':'room-theme'):'room-theme'}"><header class="top"><div class="brand"><h1 class="room-title">${html(title)}</h1></div><nav aria-label="Dashboard">${shortcuts.map(r=>`<button class="pill room-shortcut" data-shortcut="${html(r.id)}" ${!this.screen&&r.id===this.roomId?'aria-current="page"':''}>${html(r.name)}</button>`).join('')}${this.button('rooms',icon('rooms')+' Rooms',`class="pill" ${this.screen==='rooms'?'aria-current="page"':''}`)}${this.button('cctv',icon('camera')+' CCTV',`class="pill" ${this.screen==='cctv'?'aria-current="page"':''}`)}${this.christmasTime?this.christmasShortcut():''}${this.config.guest_wifi?this.button('wifi',icon('wifi'),'class="pill guest-wifi-button" aria-label="Guest Wi-Fi"'):''}${this.button('settings','<span aria-hidden="true">⚙</span>','class="pill" aria-label="Screen settings"')}</nav></header>
    ${!this.screen&&room?`<div class="design-readings">${this.readings(room)}</div>`:''}${this.error?`<div class="live-error" role="alert">${html(this.error)} ${this.button('dismiss','Dismiss')}</div>`:''}<main class="content">${content}</main><aside class="zone-players" aria-label="Now playing">${this.playbackBar(this.screen?null:room)}</aside><footer class="footer"><span role="status">${html(this.message || '')}</span></footer>${this.modal?this.modalHtml():''}</article>${this.bellCamera?this.doorbellHtml():''}`;
    this.shadowRoot.querySelector('.content').scrollTop=scroll;this.mountCameras();this.mountHeating();
  },
  christmasShortcut(){
    return this.button('christmas',icon('star')+' Christmas','class="pill christmas-shortcut" aria-haspopup="dialog"');
  },
  christmasCard(devices){
    const treeBulbs=[[49,26],[43,37],[55,40],[37,49],[52,51],[61,53],[31,62],[43,64],[56,65],[67,65],[24,76],[36,78],[49,75],[60,80],[73,77]];
    const houseBulbs=[[15,47],[24,40],[33,33],[42,26],[50,19],[58,26],[67,33],[76,40],[85,47]];
    const garageBulbs=[13,22,31,40,50,60,69,78,87].map(x=>[x,56]);
    return `<div class="christmas-trees ${devices.length>2?'christmas-four':''}">${devices.map(({key,tree,enabled,on,name,text})=>{
      const bulbs=tree?treeBulbs:key==='house'?houseBulbs:garageBulbs;
      const artwork=tree?'<span class="christmas-star"></span><span class="christmas-trunk"></span><span class="christmas-branches"></span>'
        :'<span class="christmas-facade"><i class="christmas-window"></i><i class="christmas-door"></i></span><span class="christmas-roof"></span><span class="christmas-snow"></span>';
      return `<button class="christmas-tree ${key}" data-christmas-device="${key}" aria-label="${html(name)}" aria-pressed="${on}" ${enabled?'':'disabled'}>
        <span class="christmas-illustration" aria-hidden="true">${artwork}
          ${bulbs.map(([x,y],i)=>`<i class="christmas-bulb" style="--x:${x}%;--y:${y}%;--bulb-size:${tree&&i%3===0?6:4}px"></i>`).join('')}
        </span>
        <strong>${html(name)}</strong><small role="status">${html(text)}</small>
      </button>`;
    }).join('')}</div>`;
  },
  modalHtml(){
    const m=this.modal;let title='',body='',extra='',actions='';
    if(m.kind==='fixtures'){title=m.item.name;extra='lighting-sheet';body=`<div class="fixture-grid">${m.item.entities.map(id=>{const i=this.item(id),s=this.state(id);if(!i || !s)return '';return `<button class="fixture-tile icon-light-card ${s.state==='on'?'active':''}" data-item="${html(id)}" aria-label="${html(i.name)}: ${html(s.state)}" aria-pressed="${s.state==='on'}" ${unavailable(s)?'disabled':''}>${controlArtwork({type:'light'},s)}<span class="light-name">${html(this.lightName(i.name))}</span></button>`;}).join('')}</div>`;}
    else if(m.kind==='zones'){title='Sessions';const zones=this.poweredZones();body=`<div class="powered-zones">${zones.map(({room,item,state})=>`<div class="powered-zone"><button class="zone-summary" data-zone-room="${html(room.id)}">${this.mediaImage(state)?`<img class="session-art" src="${html(this.mediaImage(state))}" alt="">`:`<span class="session-art session-fallback">${icon(item.role==='video'?'av':'music')}</span>`}<span><strong>${html(room.name)}</strong><small>${html(state.attributes.media_title || state.attributes.source || item.name)}</small>${state.attributes.media_artist?`<small>${html(state.attributes.media_artist)}</small>`:''}</span><span class="zone-volume">${Number.isFinite(state.attributes.volume_level)?Math.round(state.attributes.volume_level*100)+'%':''}</span></button><button class="icon-button" data-zone-off="${html(room.id)}" aria-label="${html(room.name)} Off">${icon('power')}</button></div>`).join('') || '<p class="muted">All zones are off.</p>'}</div>`;}
    else if(m.kind==='entity'){const item=this.item(m.id);if(!item)return '';title=item.name;body=this.controlsHtml(item,this.itemState(item));extra=item.type==='light'?'lighting-sheet single-control-sheet':item.type==='climate'?'climate-sheet':item.type==='media_player'?'audio-sheet':'';}
    else if(m.kind==='camera'){title=label(this.state(m.id));body=`<div class="camera-expanded"><div class="camera-slot" data-camera="${html(m.id)}"></div></div>`;extra='camera-sheet';}
    else if(m.kind==='settings'){title='Screen settings';body=`<div class="settings-fields">${this.christmasSettings()}${this.settingsHtml()}</div>`;}
    else if(m.kind==='christmas'){
      const devices=this.christmasDevices();
      title='Christmas';extra=`christmas-sheet ${devices.length>2?'christmas-wide':''}`;body=this.christmasCard(devices);
      actions=this.button('christmas-off',icon('power')+' All Off',`class="pill christmas-off" ${this.christmasPoweringOff || !devices.some(device=>device.on)?'disabled':''}`);
    }
    else if(m.kind==='wifi'){const w=this.config.guest_wifi;title='Guest Wi-Fi';const qr=qrcode(0,'M');qr.addData(`WIFI:T:${w.security || 'nopass'};S:${escapedWifi(w.ssid)};${w.password?`P:${escapedWifi(w.password)};`:''};`);qr.make();body=`<div class="guest-wifi"><div class="wifi-qr">${qr.createSvgTag({scalable:true,margin:4})}</div><div class="wifi-details"><p class="wifi-network">${html(w.ssid)}</p><p>Scan to join the guest network.</p>${w.portal_password?`<div class="portal-password"><span>Portal password</span><strong>${html(w.portal_password)}</strong></div><p class="wifi-instructions">After joining, open the Wi-Fi sign-in page and enter this password.</p>`:''}</div></div>`;}
    return `<div class="layer"><section class="sheet ${extra}" role="dialog" aria-modal="true" aria-label="${html(title)}"><header><h2>${html(title)}</h2>${actions}${this.button('close',icon('close'),'class="icon-button" aria-label="Close controls"')}</header>${this.error?`<div class="live-error" role="alert">${html(this.error)} ${this.button('dismiss','Dismiss')}</div>`:''}${body}</section></div>`;
  },
  controlsHtml(item,s){
    const a=s.attributes || {};
    if(item.type==='light'){
      const modes=a.supported_color_modes || [],rgb=modes.some(m=>['rgb','rgbw','rgbww','hs','xy'].includes(m)),hsv=colourHSV(a.rgb_color),level=Math.round((a.brightness ?? 255)/2.55),on=s.state==='on',colour=`rgb(${(a.rgb_color || [255,208,145]).map(n=>Number(n)||0).join(',')})`;
      return `<div class="light-studio single-light"><section class="light-controls" style="--light-colour:${colour}"><div class="light-ident"><div class="light-orb ${on?'lit':''}">${icon('light')}</div><h3>${html(item.name)}</h3>${this.button('toggle',icon('power')+(on?'On':'Off'),`class="pill light-power" aria-pressed="${on}"`)}</div><div class="brightness-area"><label class="range-label">Brightness<output>${on?level:0}%</output><input aria-label="Brightness" type="range" min="0" max="100" value="${on?level:0}" data-control="brightness" style="--level:${on?level:0}%"></label></div><div class="colour-area">${rgb?`<div class="colour-heading"><span>Colour</span><small>Custom colour</small></div><div class="colour-pad" tabindex="0" role="button" aria-label="Colour field. Drag to choose saturation and shade" data-colour-pad style="--hue:${hsv.h};--sat:${hsv.s*100}%;--val:${(1-hsv.v)*100}%"><span class="colour-cursor"></span></div><label class="range-label hue-label">Hue<output>${Math.round(hsv.h)}°</output><input aria-label="Colour spectrum" class="hue-slider" type="range" min="0" max="359" value="${Math.round(hsv.h)}" data-control="hue"></label><div class="swatches">${['#ffd091','#e0efff','#ff973a','#ff5e9e','#a170ff','#4c9cff','#56e5be'].map((c,i)=>`<button class="swatch" data-colour="${c}" style="--swatch:${c}" aria-label="${['Warm white','Daylight','Amber','Rose','Violet','Ocean','Mint'][i]}"></button>`).join('')}</div>`:''}${modes.some(m=>['color_temp','rgbw','rgbww','white'].includes(m))?`<div class="white-presets">${[['Warm white',2700,'#ffcd91'],['Soft white',3000,'#ffe9c9'],['Pure white',4000,'#ffffff'],['Daylight',6500,'#daecff']].map(([name,k,c])=>`<button class="white-preset" data-white="${k}" style="--white:${c}"><i></i>${name}</button>`).join('')}</div>`:''}</div></section></div>`;
    }
    if(item.type==='climate'){
      const target=a.temperature ?? a.target_temp_low,min=a.min_temp ?? 5,max=a.max_temp ?? 35;
      const zones=item.heating_zones?`<div class="climate-zones" role="group" aria-label="Heating zone">${item.heating_zones.map(id=>`<button class="pill" data-climate-zone="${html(id)}" aria-pressed="${item.entities.includes(id)}">${html(this.config.climate_zone_names?.[id] || this.config.entity_names?.[id] || id)}</button>`).join('')}</div>`:'';
      if(this.config.heating_cards?.[item.entities[0]])return `${zones}<div class="heating-mount" data-heating-card="${html(item.entities[0])}"></div>`;
      return `${zones}<div class="simple-climate mode-${html(s.state)}"><div class="climate-selects"><label>Mode${this.select('hvac',(a.hvac_modes || []).map(m=>[m,({off:'Off',heat:'Heat',cool:'Cool',auto:'Auto',heat_cool:'Auto',dry:'Dry',fan_only:'Fan only'})[m] || m]),s.state)}</label>${a.fan_modes?.length?`<label>Fan${this.select('fan',a.fan_modes,a.fan_mode)}</label>`:''}</div><div class="temperature-dial" tabindex="0" role="slider" aria-label="Target temperature" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${target}" data-temperature-dial style="--angle:${-135+((target ?? min)-min)/(max-min)*270}deg"><div class="dial-knob"><span>Set temperature</span><strong><span data-dial-value>${Number.isFinite(target)?target.toFixed(1):'—'}</span><small>°</small></strong><span>Current ${html(a.current_temperature ?? '—')}°</span></div><i class="dial-pointer"></i></div><div class="temperature-stepper">${this.button('temp-down','−','class="pill" aria-label="Lower target"')}<span>Drag dial to adjust</span>${this.button('temp-up','+','class="pill" aria-label="Raise target"')}</div>${this.button('climate-power',icon('power')+(s.state==='off'?' Turn on':' Turn off'),'class="pill climate-power"')}<p class="muted">${html(s.state==='off'?'Off':s.state)+' · Target '+html(target ?? '—')}°</p></div>`;
    }
    if(item.type==='cover'){
      const selected=this.modal.cover || 'all',ids=selected==='all'?item.entities:[selected];
      return `<div class="blinds-studio">${item.entities.length>1?`<div class="blind-select">${[['all','All'],...item.entities.map(id=>[id,label(this.state(id))])].map(([id,name])=>`<button class="pill" data-cover-select="${html(id)}" aria-pressed="${id===selected}">${html(name)}</button>`).join('')}</div>`:''}<div class="blind-windows">${ids.map(id=>{const s=this.state(id),p=s?.attributes.current_position ?? (s?.state==='closed'?0:100);return `<div class="blind-window"><div class="blind-preview" style="--closed:${100-p}%"><div class="blind-fabric"></div></div><small>${html(label(s))} · ${html(coverStatus(s?.state,p))}</small></div>`;}).join('')}</div><div class="blind-commands">${this.button('cover-open','↑ Open','class="pill"')}${this.button('cover-stop','■ Stop','class="pill"')}${this.button('cover-close','↓ Close','class="pill"')}</div>${(a.supported_features&4)?`<label class="range-label">Position<output>${a.current_position ?? '—'}%</output><input aria-label="Blind position" type="range" min="0" max="100" value="${a.current_position || 0}" data-control="position" style="--level:${a.current_position || 0}%"></label><div class="blind-presets">${[0,25,50,75,100].map(p=>`<button class="pill" data-position="${p}">${p}%</button>`).join('')}</div>`:''}</div>`;
    }
    if(item.type==='media_player'){
      const room=this.rooms.find(r=>r.controls.includes(item.entities[0]));
      if(item.role==='video')return `<div class="radio-deck"><div class="radio-art" style="--station-colour:#a4c9e0">${icon('av')}</div><div><p class="eyebrow">${html(item.name)} · WATCH</p><h3>${html(s.state==='playing'?(a.source || 'Now playing'):'What are we watching?')}</h3><p class="muted">${html(s.state==='playing'?(a.media_title || ''):'Choose a source to get started')}</p></div></div><div class="watch-sources">${(a.source_list || []).map(source=>`<button class="station-choice source-card" data-source="${html(source)}" aria-pressed="${source===a.source}">${sourceArtwork(room.watch_labels?.[source] || source)}<strong>${html(room.watch_labels?.[source] || source)}</strong></button>`).join('')}</div><div class="controls">${this.button('media-off','Turn AV off','class="pill"')}${room.audio?`<button class="pill" data-audio-open="audio:${html(room.id)}">${icon('music')} Listen to radio</button>`:''}</div>`;
      const actual=this.entity(item.id),family=this.registry.entities.find(e=>e.entity_id===actual)?.platform,members=[...new Set([actual,...(a.group_members || [])])],grouping=Boolean(a.supported_features&524288);
      const zones=this.rooms.flatMap(r=>r.controls.filter(id=>id.startsWith('media_player.')).map(id=>({id,room:r.name}))).filter((z,i,all)=>all.findIndex(o=>o.id===z.id)===i && this.registry.entities.find(e=>e.entity_id===z.id)?.platform===family && Boolean(this.state(z.id)?.attributes.supported_features&524288));
      return `<div class="audio-studio"><section class="audio-listen">${this.audioListen(item,s)}</section>${grouping?`<section class="audio-group"><header class="audio-group-heading"><h3>Play in rooms</h3><span>${/sonos|music_assistant/.test(family)?'Sonos':'Control4 audio'}</span></header><div class="audio-room-list">${zones.map(z=>{const p=this.state(z.id),selected=members.includes(z.id),v=Math.round((p?.attributes.volume_level || 0)*100);return `<div class="audio-room ${selected?'joined':''}"><label class="audio-room-select"><input type="checkbox" data-member="${html(z.id)}" ${selected?'checked':''} ${z.id===actual || unavailable(p)?'disabled':''}><span><strong>${html(z.room)}</strong><small>${z.id===actual?'This room':selected?'Linked':'Add to this music'}</small></span></label>${selected?`<label class="range-label room-volume"><span>Volume</span><output>${v}%</output><input type="range" min="0" max="100" value="${v}" data-volume="${html(z.id)}" aria-label="${html(z.room)} volume" style="--level:${v}%"></label>`:''}</div>`;}).join('')}</div></section>`:''}</div>`;
    }
    return this.baseControlsHtml(item,s);
  },
  audioListen(item,s,inline=false){
    const a=s.attributes || {},library=this.modal?.id===item.id?(this.modal.browse || this.favouritesFor(item.id)):this.favouritesFor(item.id),v=Math.round((a.volume_level || 0)*100);
    const search=this.searchPlayer(item.id)?inline?`<button class="pill music-search" data-audio-open="${html(item.id)}">Search music</button>`:`<div class="music-search"><label class="range-label">Search music<input data-search value="${html(this.modal?.query || '')}" placeholder="Artist, album or track"></label>${this.button('search',this.modal?.searching?'Searching…':'Search',`class="pill" ${this.modal?.searching?'disabled':''}`)}</div>`:'';
    const choices=library.map((b,i)=>{const name=b.title || b.name,badge=/1xtra/i.test(name)?['1X','#e7ff77']:/kiss.*fresh/i.test(name)?['KISS','#ff78c5']:/kisstory/i.test(name)?['K','#ac9cff']:/r&b/i.test(name)?['R&B','#77dbc8']:['♪','#d5e89d'];return `<button class="station-choice" ${inline?`data-inline-favourite="${i}" data-audio-id="${html(item.id)}"`:`data-browse="${i}"`}><span class="station-logo" style="--station-colour:${badge[1]}">${badge[0]}</span><span><strong>${html(name)}</strong><small>${html(b.artists?.map(a=>a.name).join(', ') || b.subtitle || b.media_type || '')}</small></span>${icon(b.can_expand?'chevron':'play')}</button>`;}).join('');
    return `<div class="radio-deck"><div class="radio-art" style="--station-colour:#d5e89d">${this.mediaImage(s)?`<img src="${html(this.mediaImage(s))}" alt="">`:`<span>${/1xtra/i.test(a.media_title || '')?'1X':'♪'}</span>`}</div><div><p class="eyebrow">${html(item.name)} · LISTEN</p><h3>${html(a.media_title || a.source || 'Choose your station')}</h3><p class="muted">${html(a.media_artist || (s.state==='playing'?'Playing':s.state==='paused'?'Paused':'Choose a favourite'))}</p></div></div><div class="audio-playback"><button class="pill" data-audio-command="play-pause" data-audio-id="${html(item.id)}">${icon(s.state==='playing'?'pause':'play')}${s.state==='playing'?'Pause':'Play'}</button><button class="pill" data-audio-command="media-off" data-audio-id="${html(item.id)}">${icon('power')} Off</button>${inline?`<button class="pill" data-audio-open="${html(item.id)}">${icon('rooms')} Rooms & volumes</button>`:''}</div><label class="range-label">Volume<output>${v}%</output><input type="range" min="0" max="100" value="${v}" data-volume="${html(item.id)}" aria-label="Volume" style="--level:${v}%"></label><h4 class="favourites-title">${this.modal?.searchPlayer?'Search results':'Your favourites'}</h4>${this.modal?.searchPlayer?`<button class="pill" data-audio-browse="${html(item.id)}">${icon('star')} Favourites</button>`:''}<div class="station-list">${choices || '<p class="muted">No favourites available.</p>'}</div>${search}`;
  }
};
