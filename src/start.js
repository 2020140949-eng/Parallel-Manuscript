async function init(){
 try{db=await localDB()}catch{}
 let last=db?await readDB('current'):null;
 if(last?.state){
  docKey=savedKey=last.key;let bytes=await readDB('source');picked=last.picked;lang=last.lang;
  loadDocument(last.state,bytes?(last.state.pdf?await readPDF(bytes):await docxData(bytes)):null,bytes,'',true)
 }else{
  try{loadDocument(...await sample())}catch{loadDocument({title:'未命名稿件',side:'en',rows:[makeRow('en','')]})}
 }
 setPrefs();checkModel(true)
}
init().catch(e=>{loadDocument({title:'未命名稿件',side:'en',rows:[makeRow('en','')]});error(e)});
