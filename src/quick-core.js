function quickWorker(){
 const runtime=fastRuntime();
 onmessage=async({data:{op,id,s,t,files}})=>{
  try{
   if(op==='boot')await runtime.init(files.wasm);
   if(op==='load'){runtime.install(s,files);runtime.translate(s,s==='en'?'Research methods':'研究方法')}
   const out=op==='translate'?runtime.translate(s,t):null;
   postMessage({id,out});
  }catch(e){postMessage({id,error:true})}
 }
}
function fastTranslator(api,headers){
 let worker,index=0,boot,loading={},dead=false;const requests=new Map(),loaded=new Set();
 function fail(){
  dead=true;worker?.terminate();loaded.clear();
  for(let r of requests.values()){clearTimeout(r.timer);r.reject(Error('fast-unavailable'))}
  requests.clear()
 }
 function send(op,s,t,files={}){
  return new Promise((resolve,reject)=>{
   if(dead)return reject(Error('unavailable'));
   const id=++index,timer=setTimeout(fail,op==='translate'?6000:35000);
   requests.set(id,{resolve,reject,timer});worker.postMessage({op,id,s,t,files},Object.values(files))
  })
 }
 async function file(name){
  const r=await fetch(api+'/'+name,{headers:{Authorization:headers.Authorization},cache:'no-store',signal:AbortSignal.timeout(45000)});
  if(!r.ok)throw Error('model');
  const buf=await r.arrayBuffer();
  if(buf.byteLength!==sizes[name])throw Error('size');
  return buf
 }
 async function init(){
  const src=[loadBergamot.toString(),fastRuntime.toString(),'('+quickWorker.toString()+')()'].join('\n');
  const url=URL.createObjectURL(new Blob([src],{type:'text/javascript'}));
  try{worker=new Worker(url)}finally{setTimeout(()=>URL.revokeObjectURL(url),10000)}
  worker.onerror=fail;
  worker.onmessage=({data:{id,out,error}})=>{
   let r=requests.get(id);if(!r)return;requests.delete(id);clearTimeout(r.timer);
   if(error){r.reject(Error('worker'));fail()}else r.resolve(out)
  };
  await send('boot',null,null,{wasm:await file('bg3.0.wasm')})
 }
 async function load(s){
  await (boot??=init());
  const names=Object.keys(sizes).filter(k=>k.includes(s==='en'?'.enzh.':'.zhen.'));
  const pairs=[];
  for(const n of names)pairs.push([n.split('.')[0],await file(n)]);
  await send('load',s,null,Object.fromEntries(pairs));loaded.add(s)
 }
 let queue=Promise.resolve();
 const prepare=s=>loading[s]??=(queue=queue.then(()=>{if(!dead)return load(s)}).catch(()=>{fail()}));
 function warm(){
  return dead?Promise.resolve():prepare('en').then(()=>{if(!dead)return prepare('zh')})
 }
 async function run(s,t,signal){
  if(dead)return;
  await prepare(s);if(dead||signal?.aborted)return;
  const result=await send('translate',s,t);
  if(!signal?.aborted)return result.trim()
 }
 return {warm,run,ready:()=>loaded.size===2,failed:()=>dead}
}
const sizes=MODEL_SIZES;
return fastTranslator
})();
