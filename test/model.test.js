import {test} from 'node:test';
import assert from 'node:assert/strict';
import {roomModel,roomReadings,lastClimateMode,loadPreferences,supportsLightSettings,mediaRoleState,playbackVisible,playbackWithCompanion} from '../src/model.js';
const state=(id,value,attributes={})=>({entity_id:id,state:value,attributes});
test('entity area overrides device and readings use assigned real sensors',()=>{
  const states={'light.lamp':state('light.lamp','on'),'sensor.temp':state('sensor.temp','21.4',{device_class:'temperature',unit_of_measurement:'°C'}),'sensor.lux':state('sensor.lux','unavailable',{device_class:'illuminance'})};
  const registry={areas:[{area_id:'a',name:'A'},{area_id:'b',name:'B'}],devices:[{id:'d',area_id:'a'}],entities:[{entity_id:'light.lamp',device_id:'d',area_id:'b'},{entity_id:'sensor.temp',device_id:'d'},{entity_id:'sensor.lux',device_id:'d'}]};
  const rooms=roomModel({states},registry);
  assert.deepEqual(rooms.find(r=>r.id==='b').controls,['light.lamp']);
  const readings=roomReadings(rooms.find(r=>r.id==='a'),states);
  assert.equal(readings.temperature.value,21.4);assert.equal(readings.illuminance,undefined);
  assert.deepEqual(roomReadings(rooms.find(r=>r.id==='b'),states).lights,{total:1,on:1});
});
test('off climate restores a supported last mode; on/off-only lights have no overlay',()=>{
  const climate=state('climate.room','off',{hvac_modes:['off','heat','cool']});
  assert.equal(lastClimateMode(climate,'cool'),'cool');assert.equal(lastClimateMode(climate,'unsupported'),'heat');
  assert.equal(supportsLightSettings(state('light.a','on',{supported_color_modes:['onoff']})),false);
  assert.equal(supportsLightSettings(state('light.a','on',{supported_color_modes:['rgbw']})),true);
});
test('preferences remain isolated by device storage and tolerate invalid data',()=>{
  const a={getItem:()=>'{"start_room":"A"}'},b={getItem:()=>'{"start_room":"B"}'};
  assert.equal(loadPreferences(a,'panel').start_room,'A');assert.equal(loadPreferences(b,'panel').start_room,'B');
  assert.deepEqual(loadPreferences({getItem:()=>'{broken'},'panel'),{});
});
test('one Control4 entity supplies separate Watch and Listen views with private source filtering',()=>{
  const s=state('media_player.room','playing',{selected_source_kind:'listen',watch_sources:[{name:'TV'},{name:'Internal controller'},{name:'Hidden',visible_in_home_assistant:false}],listen_sources:[{name:'Sonos'}]});
  const watch=mediaRoleState(s,'video',{watch_sources:['TV']});
  assert.equal(watch.state,'off');assert.deepEqual(watch.attributes.source_list,['TV']);
  const listen=mediaRoleState(s,'audio');assert.equal(listen.state,'playing');assert.deepEqual(listen.attributes.source_list,['Sonos']);
  assert.equal(mediaRoleState({...s,attributes:{...s.attributes,watch_sources:[]}},'video').state,'unavailable');
});
test('routed Control4 on state remains visible and gets track metadata without losing amp volume or membership',()=>{
  const amp=state('media_player.amp','on',{source:'Sonos',volume_level:.35,group_members:['media_player.amp','media_player.patio']});
  assert.equal(playbackVisible(amp),true);
  const sonos=state('media_player.sonos','playing',{media_title:'Live radio',media_artist:'Artist',volume_level:.9});
  const display=playbackWithCompanion(amp,sonos);
  assert.equal(display.state,'playing');assert.equal(display.attributes.media_title,'Live radio');assert.equal(display.attributes.volume_level,.35);assert.deepEqual(display.attributes.group_members,amp.attributes.group_members);
  assert.equal(playbackVisible({...amp,state:'off'}),false);assert.equal(playbackWithCompanion({...amp,state:'off'},sonos).state,'off');
  assert.equal(playbackVisible(state('media_player.empty','idle')),false);
});
