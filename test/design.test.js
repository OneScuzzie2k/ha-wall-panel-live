import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {roomModel} from '../src/model.js';
const source=await readFile(new URL('../src/design.js',import.meta.url),'utf8');
const design=vm.runInNewContext(source+'; approvedDesign',{html:value=>String(value ?? ''),icon:()=>''});
test('Garage keeps the approved six cards instead of exposing discovery controls',()=>{
  const room={name:'Workshop',layout:'garage',audio:'media_player.audio',video:'media_player.tv',controls:[]};
  const items=[{id:'climate.ac',type:'climate'},{id:'cover.linked',type:'cover'},{id:room.video,type:'media_player'},{id:'switch.fridge',type:'switch'}];
  const calls=[];
  const panel={items:()=>items,lightingGroup:()=>({id:'lights:workshop'}),state:()=>({state:'off'}),actionCard:(...args)=>{calls.push(args[0]);return '<button></button>';},card:i=>{calls.push(i.id);return '<button></button>';}};
  const result=design.roomContent.call(panel,room);
  assert.deepEqual(calls,['morning-radio','room-off','lights:workshop','climate.ac','cover.linked','media_player.tv']);
  assert.match(result,/garage-grid/);assert.doesNotMatch(result,/fridge/);
});
test('private room allowlist excludes unrelated rooms and explicit controls exclude duplicates',()=>{
  const state=id=>({entity_id:id,state:'off',attributes:{}});
  const states={'light.main':state('light.main'),'light.main_duplicate':state('light.main_duplicate'),'switch.fridge':state('switch.fridge')};
  const registry={areas:[{area_id:'room',name:'Room'},{area_id:'cabinet',name:'Cabinet'}],devices:[],entities:Object.keys(states).map(entity_id=>({entity_id,area_id:entity_id==='switch.fridge'?'cabinet':'room'}))};
  const rooms=roomModel({states},registry,{include_rooms:['Room'],rooms:[{name:'Room',entities:['light.main']}]});
  assert.equal(rooms.length,1);assert.deepEqual(rooms[0].controls,['light.main']);
});
test('an off RGB light with a null colour still opens its brightness and colour overlay',()=>{
  const markup=design.controlsHtml.call({button:()=>'<button>Power</button>'},{id:'light.test',name:'Test',type:'light',entities:['light.test']},{state:'off',attributes:{rgb_color:null,brightness:null,supported_color_modes:['color_temp','rgb']}});
  assert.match(markup,/data-colour-pad/);assert.match(markup,/Brightness/);assert.match(markup,/Warm white/);assert.doesNotMatch(markup,/NaN/);
});
