const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',R='http://schemas.openxmlformats.org/officeDocument/2006/relationships',M='http://schemas.openxmlformats.org/officeDocument/2006/math',A='http://schemas.openxmlformats.org/drawingml/2006/main';
const xml=s=>{const x=new DOMParser().parseFromString(s,'application/xml');if(x.querySelector('parsererror'))throw Error('文档 XML 无法解析');return x};
const serial=x=>new XMLSerializer().serializeToString(x);
const all=(e,n,ns=W)=>Array.from(e?.getElementsByTagNameNS(ns,n)||[]),one=(e,n,ns=W)=>e?.getElementsByTagNameNS(ns,n)[0],child=(e,n)=>Array.from(e?.children||[]).find(c=>c.localName===n&&c.namespaceURI===W);
const attr=(e,n='val')=>e?.getAttributeNS(W,n), flag=(pr,n)=>!!child(pr,n)&&!['0','false','none','off'].includes(attr(child(pr,n)));
function wx(node,k,v){let x=node.ownerDocument.createElementNS(W,'w:'+k);if(v!=null)x.setAttributeNS(W,'w:val',v);return x}
function setProp(pr,k,v){let o=child(pr,k);if(o)o.remove();if(v!=null)pr.appendChild(wx(pr,k,v))}
const dmp=new diff_match_patch();dmp.Diff_Timeout=1;
function runStyle(r){
 const pr=child(r,'rPr'),s={},c=attr(child(pr,'color')),v=attr(child(pr,'vertAlign'));
 for(let k of ['b','i','u'])if(flag(pr,k))s[k]=true;
 if(c&&/^[0-9a-f]{6}$/i.test(c))s.c=c.toUpperCase();
 if(['superscript','subscript'].includes(v))s.v=v;
 return s
}
function collect(p){
 let a=[],depth=0;
 function walk(x,r){
  let n=x.localName;
  if(x.namespaceURI===M&&n==='oMath'){a.push({t:all(x,'t',M).map(k=>k.textContent).join('')||'〔公式〕',lock:true,node:x});return}
  if(x.namespaceURI===W){
   if(['pPr','rPr','del','moveFrom','drawing','pict','object','instrText','lastRenderedPageBreak','txbxContent'].includes(n))return;
   if(n==='r')r=x;
   if(n==='fldChar'){let f=attr(x,'fldCharType');if(f==='begin')depth++;else if(f==='end')depth=Math.max(0,depth-1);return}
   if(['t','br','cr','tab','noBreakHyphen'].includes(n)){
    let t=n==='t'?x.textContent:n==='tab'?'\t':n==='noBreakHyphen'?'\u2011':'\n';
    if(t)a.push({t,fmt:runStyle(r),node:x,r,lock:depth>0||n!=='t'||!!x.closest('fldSimple')});return
   }
  }
  for(let c of x.children)walk(c,r)
 }
 walk(p);return a
}
function formatted(t,s={}){return {t,...(s.b?{b:true}:{}),...(s.i?{i:true}:{}),...(s.u?{u:true}:{}),...(/^[a-f0-9]{6}$/i.test(s.c)?{c:s.c}:{}),...(['superscript','subscript'].includes(s.v)?{v:s.v}:{})}}
function joinRuns(parts){
 let out=[],prev;
 for(let s of parts){if(!s.t)continue;let o=formatted('',s),k=JSON.stringify(o);if(k===prev)out.at(-1).t+=s.t;else{out.push({...o,t:s.t});prev=k}}
 return out
}
const plain=a=>(a||[]).map(k=>k.t).join(''),runs=t=>t?[{t}]:[];
function makeRow(side,t,type='p',src=null){return {id:uid(),en:[],zh:[],type,src,[side]:typeof t==='string'?runs(t):t}}
function infer(t){return (t.match(/[\u3400-\u9fff]/g)||[]).length>Math.max(0,(t.match(/[A-Za-z]/g)||[]).length/5)?'zh':'en'}
function base64(blob){return new Promise((ok,bad)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=bad;r.readAsDataURL(blob)})}
function unpack(b){let raw=atob(b.split(',').at(-1));return Uint8Array.from(raw,c=>c.charCodeAt(0))}
async function docxData(data){
 const z=await JSZip.loadAsync(data);if(!z.file('word/document.xml'))throw Error('需要有效的 .docx 文档');
 let dom=xml(await z.file('word/document.xml').async('string')),body=one(dom,'body'),rel=xml(await z.file('word/_rels/document.xml.rels')?.async('string')||'<Relationships/>');
 const nodes=Array.from(body.children),rows=[],pics={},info={},texts=[],extra={};
 let id=0;
 for(let p of nodes){
  let src=id++,key=p.localName,t='',type='p',a=[];
  if(key==='sectPr')continue;
  if(key!=='p'){
   t=all(p,'p').map(q=>collect(q).map(k=>k.t).join('')).join(key==='tbl'?'　│　':'\n');
   type='object';a=runs(t||'〔嵌入对象〕')
  }else{
   const arr=collect(p);a=joinRuns(arr.map(k=>({t:k.t,...k.fmt})));t=plain(a);
   let style=attr(one(child(p,'pPr'),'pStyle'))||'';
   if(/heading|title|标题/i.test(style)||(/^(a9)$/.test(style)&&t.length<70&&one(p,'numPr'))||(t.trim()&&t.length<160&&a.filter(x=>x.t.trim()).every(x=>x.b)))type='h';
   if(/caption|题注/i.test(style)||/^\s*(Figure|Fig\.|图)\s*\d+[.:：。]/i.test(t))type='cap';
   if(arr.some(v=>v.lock))extra[src]=arr.filter(v=>v.lock).map(v=>v.t);
   if(!t.trim()&&(one(p,'fldChar')||one(p,'sectPr')))type='hidden';
   if(!t.trim()&&one(p,'object')){type='object';a=runs('〔嵌入对象〕')}
  }
  for(let blip of all(p,'blip',A)){
    let rid=blip.getAttributeNS(R,'embed'),rl=Array.from(rel.documentElement.children).find(e=>e.getAttribute('Id')===rid),target=rl?.getAttribute('Target')||'';
    let path=target.startsWith('/')?target.slice(1):'word/'+target;
    if(!z.file(path)||!/\.(png|jpe?g|gif|webp|bmp)$/i.test(path))continue;
    let ext=path.split('.').at(-1).toLowerCase().replace('jpeg','jpg');
    let bb=await z.file(path).async('uint8array');
    (pics[src]??=[]).push({ext,url:await base64(new Blob([bb],{type:'image/'+(ext==='jpg'?'jpeg':ext)}))})
  }
  if(pics[src]&&!t.trim()){type='image';a=[]}
  if(!t.trim()&&one(p,'drawing')&&!pics[src]){type='object';a=runs('〔图形对象，请在 Word 中查看〕')}
  texts.push(t);rows.push({a,type,src});info[src]={type,a};
 }
 let side=infer(texts.join(''));
 while(rows.length>1&&rows.at(-1).type==='p'&&!plain(rows.at(-1).a).trim())rows.pop();
 return {rows:rows.filter(q=>q.type!=='hidden').map(({a,type,src})=>makeRow(side,a,type,src)),side,pics,info,extra,dom,body,nodes,z}
}
const styleAt=(a,i)=>{for(let o of a){if(i<o.t.length)return o;i-=o.t.length}return a.at(-1)||{}};
function sliceRuns(a,start,end=1e9){
 let out=[],i=0;for(let r of a){let t=r.t.slice(Math.max(0,start-i),Math.max(0,end-i));if(t)out.push({...r,t});i+=r.t.length;if(i>=end)break}return out
}
function preserveStyles(a,t){
 const old=plain(a);if(old===t)return a;
 let pos=0,out=[];for(let [kind,s] of dmp.diff_main(old,t)){if(!kind)out.push(...sliceRuns(a,pos,pos+s.length));else if(kind>0)out.push(formatted(s,styleAt(a,Math.max(0,pos-1))));if(kind!==1)pos+=s.length}return joinRuns(out)
}
function writeStyle(run,newS,oldS={}){
 let pr=child(run,'rPr');if(!pr){pr=wx(run,'rPr');run.prepend(pr)}
 for(let k of ['b','i','u','c','v']){
  if(oldS[k]===newS[k])continue;
  let key=({v:'vertAlign',c:'color'})[k]||k;
  let v=k==='v'||k==='c'?newS[k]:(k==='u'?(newS.u?'single':'none'):(newS[k]?'1':'0'));
  setProp(pr,key,v)
 }
}
function patchParagraph(p,a,index){
 let slots=collect(p),old=slots.map(v=>v.t).join(''),now=plain(a),pos=0,seq=[],owners=[],dest=0;
 slots.forEach((s,i)=>{s.output=[];for(let j=0;j<s.t.length;j++)owners.push(i)});
 if(!slots.length){if(now)for(let r of a)p.appendChild(newRun(p,r));return}
 let changes=dmp.diff_main(old,now);
 for(let [kind,t] of changes){
  if(kind===0){for(let j=0;j<t.length;j++)seq.push(owners[pos++])}
  if(kind<0)pos+=t.length;
  if(kind>0){
   let before=owners[pos-1],after=owners[pos],k=before;
   if(before==null||slots[before]?.lock)k=after;
   if(k==null||slots[k]?.lock){
    if(after!=null&&before!=null&&slots[before]?.lock&&slots[after]?.lock)throw Error('第 '+index+' 段的引文或公式内部有改动，请恢复后再保留原版导出，或选用重排版。');
    let run=wx(p,'r'),node=wx(p,'t');run.appendChild(node);
    if(before==null)p.insertBefore(run,Array.from(p.children).find(c=>c.localName!=='pPr')||null);else p.appendChild(run);
    k=slots.push({t:'',fmt:{},r:run,node,output:[]})-1
   }
   for(let j=0;j<t.length;j++)seq.push(k)
  }
 }
 for(let r of a){
   for(let j=0;j<r.t.length;){let k=seq[dest],start=j;while(j<r.t.length&&seq[dest]===k){j++;dest++}slots[k].output.push({...r,t:r.t.slice(start,j)})}
 }
 for(let s of slots){
  let out=joinRuns(s.output),t=plain(out);
  if(s.lock){if(t!==s.t)throw Error('第 '+index+' 段修改了域、公式或换行。请恢复这些内容，或切换到重排版。');continue}
  if(t===s.t&&out.length===1&&JSON.stringify(formatted('',out[0]))===JSON.stringify(formatted('',s.fmt)))continue;
  const r=s.r;
  if(r&&Array.from(r.children).every(c=>['t','rPr'].includes(c.localName))&&all(r,'t').length===1&&out.length){
    let fragment=p.ownerDocument.createDocumentFragment();
    for(let q of out){let copy=r.cloneNode(true),node=one(copy,'t');writeStyle(copy,q,s.fmt);node.textContent=q.t;node.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');fragment.appendChild(copy)}
    r.replaceWith(fragment)
  }else{s.node.textContent=t;s.node.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve')}
 }
}
function newRun(p,r){
 let run=wx(p,'r');writeStyle(run,r);let pr=child(run,'rPr'),fonts=wx(run,'rFonts');for(let [k,v] of Object.entries({ascii:'Times New Roman',hAnsi:'Times New Roman',eastAsia:'宋体'}))fonts.setAttributeNS(W,'w:'+k,v);
 pr.prepend(fonts);setProp(pr,'sz','24');
 for(let s of r.t.split(/(\n|\t)/)){if(!s)continue;let t=wx(p,s==='\n'?'br':s==='\t'?'tab':'t');if(t.localName==='t'){t.textContent=s;t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve')}run.appendChild(t)}return run
}
function makeParagraph(body,row,side){
 let p=wx(body,'p'),pr=wx(body,'pPr'),spacing=wx(p,'spacing');p.appendChild(pr);
 for(let [k,v] of Object.entries({after:0,line:480,lineRule:'auto'}))spacing.setAttributeNS(W,'w:'+k,v);
 pr.appendChild(spacing);setProp(pr,'jc',row.type==='cap'?'center':row.type==='h'?'left':'both');
 for(let o of row[side])p.appendChild(newRun(p,row.type==='h'?{...o,b:true}:o));return p
}
function lineSetting(sec,on){
 let old=child(sec,'lnNumType');if(!on){old?.remove();return}
 const x=old||wx(sec,'lnNumType');
 x.setAttributeNS(W,'w:countBy','1');x.setAttributeNS(W,'w:restart','continuous');
 if(!old)sec.insertBefore(x,Array.from(sec.children).find(c=>['pgNumType','cols','docGrid','titlePg','sectPrChange'].includes(c.localName))||null)
}
const mimeWord='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
async function originalWord(side,lines){
 const {nodes,z,dom,body,info}=await docxData(original);
 let kept=new Set(state.rows.map(q=>q.src));for(let r of source.rows)if(!kept.has(r.src))nodes[r.src].remove();
 for(let [i,row] of state.rows.entries()){
  if(row.src==null){
   let next=state.rows.slice(i+1).find(q=>q.src!=null),after=next?nodes[next.src]:nodes.find(x=>x.parentNode===body&&info[nodes.indexOf(x)]?.type==='hidden')||child(body,'sectPr')||null;
   body.insertBefore(makeParagraph(body,row,side),after);continue
  }
  if(isFixed(row))continue;
  let p=nodes[row.src],prev=info[row.src];
  if(JSON.stringify(row[side])!==JSON.stringify(prev.a)||row.type!==prev.type){
   let a=row[side];if(row.type==='h'&&prev.type!=='h')a=a.map(r=>({...r,b:true}));if(prev.type==='h'&&row.type!=='h')a=a.map(r=>({...r,b:false}));
   patchParagraph(p,a,i+1);
   if(row.type!==prev.type){let pr=child(p,'pPr');if(!pr){pr=wx(p,'pPr');p.prepend(pr)}setProp(pr,'jc',row.type==='cap'?'center':row.type==='h'?'left':'both')}
  }
 }
 for(let sec of all(dom,'sectPr')){if(one(sec,'lnNumType')||sec===all(dom,'sectPr')[0]||!original)lineSetting(sec,lines)}
 z.file('word/document.xml',serial(dom));return z.generateAsync({type:'blob',mimeType:mimeWord,compression:'DEFLATE'})
}
async function freshWord(side,lines){
 let z=new JSZip(),types='http://schemas.openxmlformats.org/package/2006/content-types',rels='http://schemas.openxmlformats.org/package/2006/relationships';
 const dom=xml('<w:document xmlns:w="'+W+'" xmlns:r="'+R+'"><w:body><w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1800" w:bottom="1440" w:left="1800" w:header="720" w:footer="720" w:gutter="0"/><w:docGrid w:type="lines" w:linePitch="312"/></w:sectPr></w:body></w:document>');
 const body=one(dom,'body'),sec=one(dom,'sectPr');lineSetting(sec,lines);
 let ct='',rs='',n=0,seen=new Set();
 for(let row of state.rows){
  for(let pic of source?.pics[row.src]||[]){
   let ext=pic.ext,ref='media/pic'+(++n)+'.'+ext;z.file('word/'+ref,unpack(pic.url));
   if(!seen.has(ext)){ct+='<Default Extension="'+ext+'" ContentType="image/'+(ext==='jpg'?'jpeg':ext)+'"/>';seen.add(ext)}
   rs+='<Relationship Id="rId'+n+'" Type="'+R+'/image" Target="'+ref+'"/>';
   let im=new Image();im.src=pic.url;await im.decode();
   let cx=Math.round(Math.min(5273000,7600000*im.width/im.height)),cy=Math.round(cx*im.height/im.width);
   let pd=xml('<w:p xmlns:w="'+W+'" xmlns:a="'+A+'" xmlns:r="'+R+'" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:r><w:drawing><wp:inline><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+n+'" name="Figure '+n+'"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="Image"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId'+n+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>');
   body.insertBefore(dom.importNode(pd.documentElement,true),sec)
  }
  if(row.type==='image')continue;
  body.insertBefore(makeParagraph(body,row.type==='object'?{...row,[side]:row[state.side]}:row,side),sec)
 }
 z.file('[Content_Types].xml','<Types xmlns="'+types+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+ct+'<Override PartName="/word/document.xml" ContentType="'+mimeWord+'.main+xml"/></Types>');
 z.file('_rels/.rels','<Relationships xmlns="'+rels+'"><Relationship Id="rId1" Type="'+R+'/officeDocument" Target="word/document.xml"/></Relationships>');
 z.file('word/_rels/document.xml.rels','<Relationships xmlns="'+rels+'">'+rs+'</Relationships>');
 z.file('word/document.xml',serial(dom));return z.generateAsync({type:'blob',mimeType:mimeWord,compression:'DEFLATE'})
}
