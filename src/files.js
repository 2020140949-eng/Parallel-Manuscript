let pdfLib;
async function pdfFigures(page){
 const {fnArray, argsArray}=await page.getOperatorList(),ops=pdfLib.OPS,found=[],stack=[];
 let m=new DOMMatrix(),view=page.getViewport({scale:1}),pageM=new DOMMatrix(view.transform);
 for(let i=0;i<fnArray.length;i++){
  let f=fnArray[i],a=argsArray[i];
  if(f===ops.save||f===ops.paintFormXObjectBegin){stack.push(m);if(f===ops.paintFormXObjectBegin&&a?.[0])m=m.multiply(new DOMMatrix(a[0]))}
  else if(f===ops.restore||f===ops.paintFormXObjectEnd)m=stack.pop()||new DOMMatrix();
  else if(f===ops.transform)m=m.multiply(new DOMMatrix(a));
  else if(f===ops.paintImageXObject||f===ops.paintInlineImageXObject){
   let box=pageM.multiply(m),corners=[[0,0],[1,0],[0,1],[1,1]].map(([x,y])=>box.transformPoint(new DOMPoint(x,y)));
   const xx=corners.map(k=>k.x),yy=corners.map(k=>k.y),x=Math.max(0,Math.min(...xx)),y=Math.max(0,Math.min(...yy)),w=Math.min(view.width,Math.max(...xx))-x,h=Math.min(view.height,Math.max(...yy))-y;
   if(w<65||h<48||w*h>view.width*view.height*.88||found.length>=10||found.some(v=>Math.abs(v.x-x)<2&&Math.abs(v.y-y)<2))continue;
   found.push({x,y,w,h,mid:m.transformPoint(new DOMPoint(.5,.5)).y})
  }
 }
 for(let a of found){
  const scale=Math.min(3,1650/Math.max(a.w,a.h)),canvas=document.createElement('canvas');
  canvas.width=Math.ceil(a.w*scale);canvas.height=Math.ceil(a.h*scale);
  await page.render({canvas,viewport:page.getViewport({scale}),transform:[1,0,0,1,-a.x*scale,-a.y*scale]}).promise;
  a.picture={url:canvas.toDataURL('image/png'),ext:'png'};canvas.width=canvas.height=0
 }
 return found
}
async function readPDF(data){
 if(!pdfLib){
  await lazy('engine/pdf.js');
  let url=URL.createObjectURL(new Blob([unpack(window.pdfParts[0])],{type:'text/javascript'}));
  pdfLib=await import(url);pdfLib.GlobalWorkerOptions.workerSrc=URL.createObjectURL(new Blob([unpack(window.pdfParts[1])],{type:'text/javascript'}));delete window.pdfParts
 }
 let pdf=await pdfLib.getDocument({data:data.slice(),isEvalSupported:false,useSystemFonts:true,disableFontFace:true}).promise,lines=[],skipped=0,pics={},info={},num=0;
 try{
  for(let pn=1;pn<=pdf.numPages;pn++){
   let page=await pdf.getPage(pn),items=(await page.getTextContent()).items,rows=[];
   for(let it of items){
    if(!it.str?.trim())continue;
    let x=it.transform[4],y=it.transform[5],h=it.height||Math.abs(it.transform[0])||12;
    let row=rows.find(r=>Math.abs(r.y-y)<Math.max(h,r.h)*.46);
    if(!row){row={y,h,parts:[],pn};rows.push(row)}
    row.parts.push({x,w:it.width,t:it.str})
   }
   if(!rows.length){skipped++;continue}
   if(num<60)try{for(let fig of await pdfFigures(page)){
    let src=-(++num);pics[src]=[fig.picture];info[src]={type:'image',a:[]};rows.push({y:fig.mid,image:src,pn})
   }}catch{}
   rows.sort((a,b)=>b.y-a.y);
   for(let r of rows){
    if(r.image){lines.push({...r,t:'',right:0});continue}
    r.parts.sort((a,b)=>a.x-b.x);let v='',last;
    for(let p of r.parts){if(last&&p.x-last.x-last.w>r.h*.13&&!/\s$/.test(v)&&!/^\s/.test(p.t))v+=' ';v+=p.t;last=p}
    r.t=v.trim();r.right=last.x+last.w;lines.push(r)
   }
  }
 }finally{await pdf.destroy()}
 if(!lines.length)throw Error('这份 PDF 中没有可提取的文字。请先做 OCR 文字识别，或打开原始 Word 文件。');
 let seq=0;for(let [i,l] of lines.entries()){let a=/^(\d+)(?:\s|$)/.exec(l.t),b=/^(\d+)(?:\s|$)/.exec(lines[i+1]?.t||'');if(a&&b&&+a[1]+1===+b[1])seq++}
 if(seq>=3&&seq>lines.length*.55)for(let l of lines)l.t=l.t.replace(/^\d+(?:\s+|$)/,'');
 let side=infer(lines.map(r=>r.t).join('')),paras=[],buf='',prev;
 const push=()=>{if(buf.trim())paras.push(buf.trim());buf=''};
 let rights=lines.map(r=>r.right).sort((a,b)=>a-b),max=rights[Math.floor(rights.length*.85)];
 for(let r of lines){
  if(r.image){push();paras.push(r.image);prev=null;continue}if(!r.t){push();prev=r;continue}
  const short=prev&&prev.right<max-35;
  if(prev&&(Math.abs(prev.h-r.h)>r.h*.22||(prev.pn===r.pn&&prev.y-r.y>r.h*3.1)||short&&(/[。！？.!?]$/.test(buf)||buf.length<115)||buf.length>3800||/^(?:Fig(?:ure)?\.?\s*\d+[.:]|图\s*\d+[.：])/.test(r.t)))push();
  if(buf&&side==='en'&&/[a-z]-$/.test(buf)&&/^[a-z]/.test(r.t))buf=buf.slice(0,-1);
  else if(buf&&side==='en'&&!/^([,.)\]]|[;:])/.test(r.t))buf+=' ';
  buf+=r.t;prev=r
 }
 push();return {side,rows:paras.map((t,i)=>typeof t==='number'?makeRow(side,'','image',t):makeRow(side,t,i===0&&t.length<135?'h':/^(?:Figure|Fig[.]|图)\s*\d+[.:：]/i.test(t)?'cap':'p')),skipped,pics,info,extra:{},isPdf:true}
}
function printPDF(side,lines){
 let root=$('print');root.replaceChildren();
 let temp=document.createElement('div');temp.style.cssText='position:fixed;top:0;left:-4000px;width:146.5mm;font:12pt/31.2pt "Times New Roman","Songti SC",SimSun,serif;white-space:pre-wrap;overflow-wrap:anywhere';document.body.appendChild(temp);
 let n=1;for(let q of state.rows){
  for(let p of source?.pics[q.src]||[]){let im=new Image();im.src=p.url;let box=document.createElement('div');box.className='imagebox';box.appendChild(im);if(lines){let l=document.createElement('span');l.textContent=n;box.appendChild(l)}n++;root.appendChild(box)}
  if(q.type==='image')continue;
  if(q.type==='object'){let div=document.createElement('div');div.className='frozen';div.textContent=plain(q[state.side]);root.appendChild(div);continue}
  temp.className='ed '+q.type;temp.style.fontWeight=q.type==='h'?'bold':'normal';temp.innerHTML=makeHTML(q[side]);temp.style.minHeight='31.2pt';
  let count=Math.max(1,Math.round(temp.getBoundingClientRect().height/lead(temp))),start=0;
  for(let j=0;j<count;j++){
   let end=j===count-1?plain(q[side]).length:lineOffset(temp,j+1);
   let div=document.createElement('div');div.className='printline';if(q.type==='h')div.style.fontWeight='bold';if(q.type==='cap')div.style.textAlign='center';
   div.innerHTML=(lines?'<span class="ln">'+n+'</span>':'')+makeHTML(sliceRuns(q[side],start,end)).replace(/\n/g,'');root.appendChild(div);n++;start=end
  }
 }
 temp.remove();return root
}
function download(blob,name){
 let a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name.replace(/[\\/:*?"<>|]/g,'_');document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
async function saveFile(){
 let z=new JSZip();z.file('parallel.json',JSON.stringify({version:1,...state}));if(original)z.file(source?.isPdf?'source.pdf':'source.docx',original);
 let blob=await z.generateAsync({type:'blob',mimeType:'application/octet-stream',compression:'DEFLATE'});download(blob,state.title+'.parallel');toast('双语项目已导出，可在另一台电脑上打开')
}
async function projectData(data){
 let z=await JSZip.loadAsync(data),d=JSON.parse(await z.file('parallel.json').async('string'));
 if(!d||d.version!==1||!sides.includes(d.side)||!Array.isArray(d.rows)||!d.rows.length||typeof d.title!=='string')throw Error('双语项目格式无法识别。');
 let pdf=!!z.file('source.pdf'),bytes=await z.file(pdf?'source.pdf':'source.docx')?.async('uint8array'),src=bytes?(pdf?await readPDF(bytes):await docxData(bytes)):null;d.pdf=pdf;
 for(let q of d.rows){
  if(!['h','p','cap','image','object'].includes(q.type)||q.src!=null&&(!Number.isInteger(q.src)||!src?.info[q.src]))throw Error('项目内容不完整');
  q.id=uid();for(let s of sides){if(!Array.isArray(q[s])||q[s].some(r=>typeof r.t!=='string'))throw Error('段落内容不完整');q[s]=joinRuns(q[s])}
  if(!sides.includes(q.pending))delete q.pending;
  if(typeof q.baseText!=='string'||!sides.includes(q.baseSide))forget(q);
  if(q.suggestion&&(!sides.includes(q.suggestion.s)||typeof q.suggestion.out!=='string'))delete q.suggestion;
  if(q.review&&(!sides.includes(q.review.s)||typeof q.review.out!=='string'))delete q.review
 }
 return [d,src,bytes]
}
async function fileData(f){
 let title=f.name.replace(/\.[^.]+$/,''),ext=f.name.toLowerCase().split('.').at(-1);
 let data=new Uint8Array(await f.arrayBuffer()),src=null,rows=[],side='en',notice='';
 if(ext==='parallel')return projectData(data);
 if(ext==='docx'){src=await docxData(data);side=src.side;rows=src.rows.map(q=>structuredClone(q));if(rows.some(q=>q.type==='object'))notice='表格或嵌入对象以只读方式显示，保留原版导出可保留原对象。'}
 else if(ext==='pdf'){
  let doc=src=await readPDF(data);rows=structuredClone(doc.rows);side=doc.side;
  notice='PDF 文字已重排，提取到 '+Object.keys(doc.pics).length+' 张位图。请对照原 PDF 核对分栏、图表、公式和段落顺序。'+(doc.skipped?'有 '+doc.skipped+' 页没有可提取的文字。':'')
 }else if(ext==='txt'){let t=new TextDecoder().decode(data);side=infer(t);rows=t.replace(/\r/g,'').split('\n').map(k=>makeRow(side,k))}
 else throw Error('支持 .docx、.pdf、.txt 和 .parallel。旧版 .doc 请先用 Word 另存为 .docx。');
 if(!rows.length)throw Error('未找到可编辑的段落。');
 return [{title,side,rows,pdf:!!src?.isPdf},src,src?data:null,notice]
}
async function sample(){
 const demo=[
  ['How tree cover affects street temperature','树冠覆盖对街道温度的影响','h'],
  ['Abstract','摘要','h'],
  ['We measured air temperature along two walking routes. One route passed under a continuous tree canopy. The other crossed an open square.','我们沿两条步行路线测量了气温。第一条路线位于连续的树冠下。第二条路线穿过开阔的广场。'],
  ['Methods','研究方法','h'],
  ['We placed sensors at a height of 1.5 m. Each sensor recorded the air temperature every 10 minutes. We compared readings taken at the same time to account for changes in weather.','我们将传感器安装在 1.5 米的高度。每个传感器每隔 10 分钟记录一次气温。为减小天气变化的影响，我们比较了同一时间的读数。'],
  ['Results','结果','h'],
  ['At noon, the shaded route was 2.4 °C cooler on average. The difference narrowed after sunset.','中午，树荫下的路线平均低 2.4 °C。日落后，温差逐渐缩小。'],
  ['These illustrative data are provided for editing practice only.','本示例数据仅供编辑练习。']
 ];
 return [{title:'双语示例',side:'en',rows:demo.map(([en,zh,type])=>({...makeRow('en',en,type),zh:runs(zh)}))}]
}
function localDB(){return new Promise((ok,bad)=>{
 let req=indexedDB.open('parallel-public-manuscript',1);req.onupgradeneeded=()=>req.result.createObjectStore('files');req.onsuccess=()=>ok(req.result);req.onerror=bad
})}
function readDB(k){return new Promise((ok,bad)=>{let r=db.transaction('files').objectStore('files').get(k);r.onsuccess=()=>ok(r.result);r.onerror=bad})}
function saveSoon(){
 dirty=true;stamp++;if($('saved').textContent!=='保存中…')$('saved').textContent='保存中…';clearTimeout(cache);cache=setTimeout(flush,380)
}
function flush(){
 if(!dirty)return;
 if(!db){$('saved').textContent='请手动保存项目';return}
 const v=stamp,key=docKey;try{
 let tx=db.transaction('files','readwrite'),store=tx.objectStore('files');
 if(key!==savedKey)store.put(original||null,'source');
 store.put({key,state,picked,lang},'current');
 tx.oncomplete=()=>{savedKey=key;if(v===stamp){dirty=false;$('saved').innerHTML='<i i="check-check"></i> 已保存';hydrate($('saved'))}};
 tx.onabort=()=>{$('saved').textContent='保存失败，请保存项目'}
 }catch{$('saved').textContent='请手动保存项目'}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()});
window.addEventListener('beforeunload',e=>{if(dirty){flush();e.preventDefault();e.returnValue=''}});
function loadDocument(d,src,bytes,notice='',restored=false){
 stopJobs();replyCache.clear();undoStack=[];redoStack=[];source=src||null;original=bytes||null;state=d;lastInput='';
 if(!restored){picked=0;lang=d.side;docKey=uid();saveSoon()}
 $('originalPdf').hidden=!source?.isPdf;draw(false);
 if(notice)toast(notice,9000)
}
function replaceWith(fn){
 const go=async()=>{let parts=await fn();loadDocument(...parts)};
 if(state.rows.length&&state.rows.some(q=>plain(q.en)||plain(q.zh))){
 modal('切换稿件','<p>本机会自动恢复最近一份稿件。要保留当前的「'+esc(state.title)+'」，请先保存双语项目。</p>',[['取消'],['直接切换',go],['保存项目并切换',async()=>{await saveFile();await go()},'primary']])
 }else go().catch(error)
}
$('originalPdf').onclick=()=>{let url=URL.createObjectURL(new Blob([original],{type:'application/pdf'}));window.open(url,'_blank','noopener,noreferrer');setTimeout(()=>URL.revokeObjectURL(url),120000)};
$('open').onclick=()=>$('file').click();$('file').onchange=()=>{let f=$('file').files[0];$('file').value='';if(f)replaceWith(()=>fileData(f))};
document.ondragover=e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()};
document.addEventListener('drop',e=>{if(e.dataTransfer.files.length){e.preventDefault();let f=e.dataTransfer.files[0];replaceWith(()=>fileData(f))}},true);
$('create').onclick=()=>replaceWith(async()=>[{title:'未命名稿件',side:'en',rows:[makeRow('en','')]}]);
$('store').onclick=()=>saveFile().catch(error);
$('name').onclick=()=>{modal('稿件名称','<input id="rename" maxlength="100" value="'+esc(state.title)+'">',[['取消'],['确定',()=>{let t=$('rename').value.trim();if(t){before();state.title=t;$('title').textContent=t;document.title=t+' · 译稿';saveSoon()}},'primary']]);$('rename').select();$('rename').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('ma').lastChild.click()}}};
$('export').onclick=()=>{
 modal('导出稿件','<label>导出语言<select id="outLang"><option value="en">英文稿</option><option value="zh">中文稿</option></select></label><label>文件格式<select id="format"><option value="docx">Word 文档 (.docx)</option><option value="pdf">PDF（打印另存为 PDF）</option></select></label><label id="keepLabel"><input type="checkbox" id="keep" checked>保留 Word 原版式、图片和域</label><label><input id="withNumbers" type="checkbox" '+(prefs.lines?'checked':'')+'>连续行号</label><p class="note" id="outInfo"></p><div id="outWarn"></div>',[['取消'],['保存双语项目',saveFile],['导出',async()=>{
  let s=$('outLang').value,fmt=$('format').value,lines=$('withNumbers').checked,keep=original&&!source?.isPdf&&s===state.side&&$('keep').checked;
  if(!state.rows.some(r=>plain(r[s]).trim()))return toast('这一栏没有可导出的正文');
  if(fmt==='pdf'){
   let p=printPDF(s,lines);await Promise.all([...p.querySelectorAll('img')].map(im=>im.decode()));await document.fonts.ready;window.print()
  }else{let blob=await(keep?originalWord(s,lines):freshWord(s,lines));download(blob,state.title+'-'+label(s)+'.docx')}
 },'primary']]);
 $('outLang').value=lang;
 function update(){
  let s=$('outLang').value,fmt=$('format').value,missing=state.rows.filter(q=>!isFixed(q)&&!plain(q[s]).trim()&&plain(q[other(s)]).trim()).length;
  $('keepLabel').hidden=!(original&&!source?.isPdf&&s===state.side&&fmt==='docx');
  $('outInfo').textContent=fmt==='pdf'?'按 A4 重新排版。在打印窗口选择“另存为 PDF”，关闭页眉和页脚。':!$('keepLabel').hidden&&$('keep').checked?'使用原文件的副本。行号由 Word 根据实际分页重新计算。':'按 A4 双倍行距重排，图像随文输出。公式、表格和引文域可能转为普通文字。';
  let pending=state.rows.filter(q=>q.pending||q.review||q.conflict).length;
  $('outWarn').innerHTML=(missing||pending)?'<p class="warning">'+(missing?'有 '+missing+' 段缺少'+label(s)+'内容，导出时会留空。':'')+(pending?'有 '+pending+' 段尚待同步或核对。':'')+'</p>':''
 }
 for(let id of ['outLang','format','keep'])$(id).onchange=update;update()
};
$('settings').onclick=()=>{
 modal('同步与术语','<label>停笔后开始处理<select id="delay"><option value="200">快速 · 0.2 秒</option><option value="750">0.75 秒</option><option value="900">0.9 秒</option><option value="1500">1.5 秒</option><option value="3000">3 秒</option><option value="5000">5 秒</option></select></label><label><input type="checkbox" id="autoProof">自动同步后检查改动句语法，采用前预览</label><p>中英术语表</p><textarea id="terms" rows="6" maxlength="3400" placeholder="每行一组，例如&#10;hinge state = 铰链态&#10;band gap = 带隙">'+esc(prefs.terms)+'</textarea><p class="note">浅绿底标出对应位置，虚线表示生成中。等待时间不包含模型生成时间。数字和引文有变化时，译文将先交给你确认。</p>',[['使用说明',()=>$('help').click()],['保存设置',()=>{prefs.autoProof=$('autoProof').checked;prefs.delay=+$('delay').value;prefs.terms=$('terms').value;setPrefs()},'primary']]);$('delay').value=prefs.delay;$('autoProof').checked=!!prefs.autoProof
};
$('help').onclick=()=>modal('译稿 Parallel · 使用说明','<p><b>工具</b>　点击稿名旁的箭头新建或保存项目，点右上角的“…”手动同步、调整行距或设置术语。选中文字后点 T 设置格式。</p><p><b>双向编辑</b>　左右都可输入。默认识别改动的句子，带下划线的实时译文通过检查后才会保存，自动同步关闭时可用 Ctrl / ⌘ + Enter。导入单语稿后点“补齐中文”或“补齐英文”。</p><p><b>行号与定位</b>　两栏分别按实际换行计数，点击行号可定位。Ctrl / ⌘ + G 跳行，Ctrl / ⌘ + F 查找。中间的链条控制联动滚动。</p><p><b>校改与核对</b>　同步后自动检查改动句的语法。点击底栏或语法校改预览建议，并自行决定是否应用。橙点是待同步，红点表示需核对或重试。选中该段后点击底栏操作。</p><p><b>保存</b>　Ctrl / ⌘ + S 保存 .parallel 项目，包含原 Word 和双语修改。自动保存只保留最近稿件，迁移或换设备请保存项目。</p><p class="note">可编辑 DOCX 正文与文字型 PDF。扫描件需先 OCR。复杂公式、对象和表格请在 Word 中复核。编辑区行号可能因字体、缩放与 Word 不同。</p>',[['打开双语示例',()=>replaceWith(sample)],['知道了',null,'primary']]);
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
