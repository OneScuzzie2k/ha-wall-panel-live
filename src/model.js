export const domains=new Set(['light','cover','climate','media_player','camera','lock','switch','scene']);
export const unavailable=s=>!s || ['unavailable','unknown'].includes(s.state);
export const entityType=s=>s.entity_id.split('.')[0];
export const label=s=>s.attributes.friendly_name || s.entity_id.split('.').slice(1).join('.').replaceAll('_',' ');
export function roomModel(hass,registry,config={}) {
  const devices=new Map(registry.devices.map(d=>[d.id,d]));
  const entries=new Map(registry.entities.map(e=>[e.entity_id,e]));
  const rooms=registry.areas.map(a=>({id:a.area_id,name:a.name,controls:[],sensors:[]}));
  const assign=(state,room)=>{
    const type=entityType(state),entry=entries.get(state.entity_id);
    if(entry?.disabled_by || entry?.hidden_by || entry?.entity_category || config.hidden_entities?.includes(state.entity_id))return;
    if(type==='sensor' && ['temperature','humidity','illuminance'].includes(state.attributes.device_class)) room.sensors.push(state.entity_id);
    if(domains.has(type)) room.controls.push(state.entity_id);
  };
  for(const state of Object.values(hass.states)) {
    const entry=entries.get(state.entity_id);
    const override=config.entity_rooms?.[state.entity_id];
    const area=override || entry?.area_id || devices.get(entry?.device_id)?.area_id;
    const room=rooms.find(r=>r.id===area || r.name===area);
    if(room)assign(state,room);
  }
  for(const override of config.rooms || []) {
    let room=rooms.find(r=>r.id===override.area || r.name===override.name);
    if(!room){room={id:override.id || override.name,name:override.name,controls:[],sensors:[]};rooms.push(room);}
    if(override.entities)room.controls=override.entities.filter(id=>hass.states[id] && domains.has(entityType(hass.states[id])));
    if(override.sensors)room.sensors=override.sensors.filter(id=>hass.states[id]);
    room.groups=override.groups || [];
    room.cameras=override.cameras || [];
    room.off_entities=override.off_entities;
    room.temperature_from_climate=override.temperature_from_climate;
    room.layout=override.layout;
    room.audio=override.audio;
    room.video=override.video;
    room.morning_radio=override.morning_radio;
    room.watch_sources=override.watch_sources;
    room.watch_labels=override.watch_labels;
    room.featured_switch=override.featured_switch;
  }
  return rooms.filter(r=>(r.controls.length || r.sensors.length || r.groups?.length || r.cameras?.length) && (!config.include_rooms || config.include_rooms.includes(r.name) || config.include_rooms.includes(r.id))).sort((a,b)=>a.name.localeCompare(b.name));
}
export function roomReadings(room,states) {
  const result={};
  for(const id of room.sensors || []) {
    const s=states[id],kind=s?.attributes?.device_class;
    if(!unavailable(s) && Number.isFinite(Number(s.state)) && result[kind]===undefined)result[kind]={value:Number(s.state),unit:s.attributes.unit_of_measurement || ''};
  }
  if(!result.temperature && room.temperature_from_climate!==false)for(const id of room.controls){const s=states[id];if(s && entityType(s)==='climate' && !unavailable(s) && Number.isFinite(s.attributes.current_temperature)){result.temperature={value:s.attributes.current_temperature,unit:s.attributes.temperature_unit || '°C'};break;}}
  const lights=room.controls.filter(id=>id.startsWith('light.'));
  result.lights={total:lights.length,on:lights.filter(id=>states[id]?.state==='on').length};
  result.playing=room.controls.some(id=>id.startsWith('media_player.') && states[id]?.state==='playing');
  return result;
}
export function supportsLightSettings(state) {
  return !unavailable(state) && (state.attributes.supported_color_modes || []).some(mode=>!['onoff','unknown'].includes(mode));
}
export function lastClimateMode(state,saved) {
  const modes=state.attributes.hvac_modes || [];
  return saved && modes.includes(saved) && saved!=='off'?saved:modes.includes('auto')?'auto':modes.find(m=>m!=='off');
}
export function loadPreferences(storage,key) {
  try {const p=JSON.parse(storage.getItem(key));return p && typeof p==='object' && !Array.isArray(p)?p:{};}catch{return {};}
}
export function bellChanged(before,after) {
  if(unavailable(before) || unavailable(after) || before.state===after.state)return false;
  return after.entity_id.startsWith('event.') ? !after.attributes.event_type || /ring|press|doorbell/i.test(after.attributes.event_type) : ['on','ringing','pressed'].includes(after.state);
}
export function escapedWifi(ssid) {return String(ssid).replace(/[\\;,:\"]/g,'\\$&');}
export function mediaRoleState(state,role,room={}) {
  const attrs=state.attributes || {};
  if(!role || (!attrs.watch_sources && !attrs.listen_sources))return state;
  const kind=role==='video'?'watch':'listen';
  const sources=(attrs[`${kind}_sources`] || []).filter(s=>s.visible_in_home_assistant!==false && (kind!=='watch' || !room.watch_sources || room.watch_sources.includes(s.name)));
  const mode=kind==='watch' && !sources.length?'unavailable':attrs.selected_source_kind && attrs.selected_source_kind!==kind?'off':state.state;
  return {...state,state:mode,attributes:{...attrs,source_list:sources.map(s=>s.name)}};
}
export function playbackVisible(state){
  return !unavailable(state) && (['playing','paused','buffering'].includes(state.state) || state.state==='on' && Boolean(state.attributes.source || state.attributes.active_source_name || state.attributes.media_title));
}
export function playbackWithCompanion(state,companion){
  if(unavailable(state) || ['off','standby'].includes(state.state) || unavailable(companion))return state;
  const attrs={...state.attributes};
  for(const key of ['media_title','media_artist','media_album_name','media_series_title','media_season','media_episode','media_channel','entity_picture','media_image_url','media_image_url_local'])if(companion.attributes[key])attrs[key]=companion.attributes[key];
  return {...state,state:['playing','paused','buffering'].includes(companion.state)?companion.state:state.state,attributes:attrs};
}
