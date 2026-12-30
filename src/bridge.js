function fastRuntime(){
 let B,svc,models={},refs={};
 const cfg=['beam-size: 1','normalize: 1.0','word-penalty: 0','max-length-break: 128','mini-batch-words: 512','workspace: 96','max-length-factor: 2.0','skip-cost: true','cpu-threads: 0','quiet: true','quiet-translation: true','gemm-precision: int8shiftAlphaAll','alignment: soft'].join('\n')+'\n';
 async function init(wasmBinary){
  await new Promise((resolve,reject)=>{
   B=loadBergamot({INITIAL_MEMORY:41943040,print:()=>{},printErr:()=>{},onAbort:()=>reject(Error('wasm')),onRuntimeInitialized:resolve,wasmBinary})
  });
  svc=new B.BlockingService({cacheSize:0})
 }
 function install(s,files){
  let data={};
  for(let [k,raw] of Object.entries(files)){
   const m=new B.AlignedMemory(raw.byteLength,k==='model'?256:64);
   m.getByteArrayView().set(new Uint8Array(raw));data[k]=m
  }
  let v=new B.AlignedMemoryList();for(let a of data.vocab?[data.vocab]:[data.srcvocab,data.trgvocab])v.push_back(a);
  refs[s]={v,data};
  models[s]=new B.TranslationModel(s==='zh'?'zh-Hans':'en',s==='zh'?'en':'zh-Hans',cfg,data.model,data.lex,v,null)
 }
 function translate(s,t){
  let src=new B.VectorString(),opt=new B.VectorResponseOptions(),raw,item;
  try{
   src.push_back(t);opt.push_back({qualityScores:false,alignment:true,html:false});
   raw=svc.translate(models[s],src,opt);item=raw.get(0);return item.getTranslatedText()
  }finally{item?.delete();raw?.delete();opt.delete();src.delete()}
 }
 return {init,install,translate}
}
