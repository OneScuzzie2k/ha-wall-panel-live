import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDoorbellController,DOORBELL_EVENT} from '../src/doorbell.js';
import {bellChanged} from '../src/model.js';

test('backend test and real ring use the same takeover, repeat extends it, close cancels return',()=>{
  const calls=[],timers=new Map();let sequence=0;
  const controller=createDoorbellController({show:camera=>calls.push(camera),hide:()=>calls.push('return'),schedule:(fn,ms)=>{timers.set(++sequence,{fn,ms});return sequence;},cancel:id=>timers.delete(id)});
  assert.equal(DOORBELL_EVENT,'wall_panel_doorbell');
  controller.ring('camera.door');
  assert.equal(timers.get(1).ms,20000);
  assert.deepEqual(calls,['camera.door']);
  controller.ring('camera.door',45);
  assert.equal(timers.size,1);
  assert.equal(timers.get(2).ms,45000);
  timers.get(2).fn();
  assert.equal(calls.at(-1),'return');
  controller.ring('camera.door');controller.close();
  assert.equal(timers.size,1); // expired fake timer remains; the active timer was cancelled
  assert.equal(calls.at(-1),'return');
  assert.throws(()=>controller.ring(''),/Select a doorbell camera/);
});
test('state trigger ignores initial load, unavailable recovery and repeated events',()=>{
  const state=(value,type='ring')=>({entity_id:'event.doorbell',state:value,attributes:{event_type:type}});
  assert.equal(bellChanged(undefined,state('2026-01-01')),false);
  assert.equal(bellChanged(state('unavailable'),state('2026-01-01')),false);
  assert.equal(bellChanged(state('a'),state('a')),false);
  assert.equal(bellChanged(state('a'),state('b')),true);
  assert.equal(bellChanged(state('a'),state('b','motion')),false);
});
