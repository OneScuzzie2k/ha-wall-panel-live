// Run inside an HA app terminal. Uses its existing app credentials in memory.
// No token is written to disk or included in the frontend bundle.
import {readFile,writeFile} from 'node:fs/promises';
const [file,url]=process.argv.slice(2);
const config=JSON.parse(await readFile(file,'utf8'));
const socket=new WebSocket('ws://supervisor/core/websocket');
const pending=new Map();let sequence=0;
let readyResolve,readyReject;
const ready=new Promise((resolve,reject)=>{readyResolve=resolve;readyReject=reject;});
socket.addEventListener('error',()=>readyReject(new Error('HA WebSocket connection failed')));
socket.addEventListener('message',event=>{
  const m=JSON.parse(event.data);
  if(m.type==='auth_required')socket.send(JSON.stringify({type:'auth',access_token:process.env.SUPERVISOR_TOKEN}));
  else if(m.type==='auth_ok')readyResolve();
  else if(m.type==='auth_invalid')readyReject(new Error('HA rejected existing app credentials'));
  else if(pending.has(m.id)){const {resolve,reject}=pending.get(m.id);pending.delete(m.id);m.success?resolve(m.result):reject(new Error(JSON.stringify(m.error)));}
});
const timeout=setTimeout(()=>{readyReject(new Error('HA deployment timed out'));for(const {reject} of pending.values())reject(new Error('HA deployment timed out'));socket.close();},30000);
function request(type,data={}){return new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,type,...data}));});}
try{
  await ready;
  const previous=await request('lovelace/config',{url_path:'wall-panel'});
  await writeFile(file+`.backup-${Date.now()}`,JSON.stringify(previous,null,2));
  await request('lovelace/config/save',{url_path:'wall-panel',config});
  const resources=await request('lovelace/resources');
  const current=resources.find(r=>r.url.split('?')[0]===url.split('?')[0]);
  await request('lovelace/resources/'+(current?'update':'create'),{...(current?{resource_id:current.id}:{}),url,res_type:'module'});
  await request('fire_event',{event_type:'lovelace_updated',event_data:{url_path:'wall-panel/resources'}});
  console.log('Updated Wall Panel dashboard and resource. Previous dashboard backed up privately.');
}finally{clearTimeout(timeout);socket.close();}
