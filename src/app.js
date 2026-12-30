'use strict';
const $=id=>document.getElementById(id),sides=['en','zh'],other=s=>s==='en'?'zh':'en',label=s=>s==='en'?'英文':'中文',uid=()=>crypto.randomUUID(),isFixed=q=>['object','image'].includes(q.type);
const esc=t=>String(t).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const icons=/*ICONS*/{};
function icon(n){return '<svg viewBox="0 0 24 24">'+icons[n]+'</svg>'}
function hydrate(base=document){base.querySelectorAll('i[i]').forEach(i=>i.innerHTML=icon(i.getAttribute('i')))}
hydrate();
let state={rows:[],title:'未命名稿件',side:'en'},source=null,original=null,db=null,docKey=uid(),savedKey='',cache=0,stamp=0,dirty=false;
let picked=0,lang='en',prefs={lines:true,link:true,auto:true,autoProof:true,zoom:100,terms:'',delay:200,loose:false},undoStack=[],redoStack=[],lastInput='',lastTime=0,composing=false,updateFrame=0;
if(!speedTest)try{Object.assign(prefs,JSON.parse(localStorage.getItem('parallel-settings')||'{}'))}catch{}
if(!prefs.uiVersion){if(prefs.delay===1500)prefs.delay=750;prefs.uiVersion=2}
if((prefs.uiVersion||0)<3){if(prefs.delay===750)prefs.delay=200;prefs.uiVersion=3}
let toastTimer;
function toast(msg,ms=4000){clearTimeout(toastTimer);$('toast').hidden=false;$('toast').textContent=msg;toastTimer=setTimeout(()=>$('toast').hidden=true,ms)}
function modal(title,html,buttons=[]){
 hideMenu();let d=$('modal');$('mt').textContent=title;$('mc').innerHTML=html;$('ma').replaceChildren();
 for(let [txt,fn,cls] of buttons){let b=document.createElement('button');b.type='button';b.textContent=txt;b.className=cls||'';b.onclick=async()=>{d.close();try{await fn?.()}catch(e){error(e)}};$('ma').appendChild(b)}
 if(!d.open)d.showModal();$('mc').scrollTop=0
}
function error(e){modal('未能完成操作','<p>'+esc(e.message||e)+'</p>',[['知道了',null,'primary']])}
$('modal').querySelector('form').onsubmit=e=>{e.preventDefault();$('modal').close()};
const active=()=>state.rows[picked],getRow=id=>state.rows.find(q=>q.id===id),block=(i,s)=>$(s).children[i],ed=(i,s)=>block(i,s)?.querySelector('.ed');
function makeHTML(a){return a.map(o=>{
 let t=esc(o.t);if(o.b)t='<b>'+t+'</b>';if(o.i)t='<i>'+t+'</i>';if(o.u)t='<u>'+t+'</u>';if(o.c)t='<span style="color:#'+o.c+'">'+t+'</span>';
 if(o.v)t=o.v==='superscript'?'<sup>'+t+'</sup>':'<sub>'+t+'</sub>';return t
}).join('')}
function inlineText(el){
 let a=[];function walk(node,style){
  if(node.nodeType===3){a.push(formatted(node.data.replace(/\u00a0/g,' '),style));return}
  if(node.nodeType!==1)return;
  let s={...style},k=node.tagName;
  if(k==='BR'){if(node.previousSibling||node.nextSibling)a.push({t:'\n'});return}
  if(k==='B'||k==='STRONG'||node.style.fontWeight==='bold')s.b=true;
  if(k==='I'||k==='EM'||node.style.fontStyle==='italic')s.i=true;
  if(k==='U'||node.style.textDecoration.includes('underline'))s.u=true;
  if(k==='SUP'||k==='SUB')s.v=k==='SUP'?'superscript':'subscript';
  let color=node.style.color||node.getAttribute('color');
  if(color){let rgb=color.match(/\d+/g);s.c=color.startsWith('#')?color.slice(1):rgb?.slice(0,3).map(x=>(+x).toString(16).padStart(2,'0')).join('');if(s.c==='000000'||s.c==='18211e')delete s.c}
  for(let c of node.childNodes)walk(c,s)
 }for(let node of el.childNodes)walk(node,{});return joinRuns(a)
}
function emptyHint(q,s){return !plain(q[other(s)]).trim()?(state.rows.length===1?'在这里输入或粘贴'+label(s)+'稿…':''):'输入'+label(s)+'，或点击「补齐'+label(s)+'」'}
function makeBlock(q,s,i){
 const wrap=document.createElement('div');wrap.className='block';wrap.dataset.i=i;
 let nums=document.createElement('div');nums.className='nums';nums.contentEditable='false';wrap.appendChild(nums);
 for(let pic of source?.pics[q.src]||[]){let img=new Image();img.alt='原稿插图';img.decoding='async';img.loading='lazy';img.src=pic.url;img.onload=()=>layout(i,s);wrap.appendChild(img)}
 if(isFixed(q)){
  if(q.type==='object'){let div=document.createElement('div');div.className='frozen';div.textContent=plain(q[state.side]);wrap.appendChild(div)}
  wrap.onclick=()=>pick(i,s);return wrap
 }
 let b=document.createElement('div');b.className='ed '+q.type;b.contentEditable='true';b.spellcheck=false;b.setAttribute('role','textbox');b.setAttribute('aria-label',label(s)+'第 '+(i+1)+' 段');b.dataset.placeholder=emptyHint(q,s);
 b.innerHTML=makeHTML(q[s]);
 b.onfocus=b.onpointerdown=()=>{enterTarget(q,s);pick(i,s)};
 b.oncompositionstart=()=>{composing=true;cancelJob(q)};b.oncompositionend=()=>{composing=false;edit(i,s,b)};
 b.oninput=()=>edit(i,s,b);b.onkeydown=e=>onKey(e,i,s,b);
 b.onpaste=e=>{e.preventDefault();let t=e.clipboardData.getData('text/plain').replace(/\r\n?/g,'\n').replace(/\n+$/,'');if(!t.includes('\n'))document.execCommand('insertText',false,t);else splitRow(i,s,b,t)};
 b.ondrop=e=>e.preventDefault();
 b.onbeforeinput=e=>{if(e.inputType==='insertParagraph'&&!composing){e.preventDefault();splitRow(i,s,b,'\n')}};
 nums.onclick=e=>{if(!e.target.dataset.num)return;focusAt(i,s,lineOffset(b,+e.target.dataset.num-(+wrap.dataset.start)))};
 wrap.appendChild(b);return wrap
}
function draw(keep=true){
 $('title').textContent=state.title;document.title=state.title+' · 译稿';
 lastStatuses.clear();let scrolls=sides.map(s=>$('view-'+s).scrollTop);
 for(let [j,s] of sides.entries()){$(s).replaceChildren(...state.rows.map((q,i)=>makeBlock(q,s,i)));$('view-'+s).scrollTop=keep?scrolls[j]:0}
 picked=Math.max(0,Math.min(state.rows.length-1,picked));pick(picked,lang,false);layout();buttons()
}
function pick(i,s,follow=true){
 if(!state.rows[i])return;
 let prev=picked;
 for(let k of sides)block(prev,k)?.classList.remove('selected','current');
 picked=i;lang=s;
 for(let k of sides){let b=block(i,k);b?.classList.add('selected');b?.classList.toggle('current',k===s)}
 $('style').value=active().type;$('style').disabled=isFixed(active());
 for(let id of ['proof','translate'])$(id).disabled=isFixed(active());
 if(follow&&prefs.link&&prev!==i){
  let el=block(i,other(s)),view=$('view-'+other(s)),r=el.getBoundingClientRect(),v=view.getBoundingClientRect();
  if(r.bottom<=v.top||r.top>=v.bottom)align(s)
 }
 report();locationText()
}
function point(el,n){
 let w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),t;
 while(t=w.nextNode()){if(n<=t.length)return [t,Math.max(n,0)];n-=t.length}
 return [el,el.childNodes.length]
}
function rangeAt(el,a,b=a){let r=new Range();r.setStart(...point(el,a));r.setEnd(...point(el,b));return r}
function focusAt(i,s,a=0,b=a,scroll=true){
 let el=ed(i,s);pick(i,s);if(!el)return;
 el.focus({preventScroll:true});let r=rangeAt(el,a,b),sel=getSelection();sel.removeAllRanges();sel.addRange(r);
 if(scroll){const v=$('view-'+s),rc=r.getBoundingClientRect(),vr=v.getBoundingClientRect();if(rc.height)v.scrollTop+=rc.top-vr.top-v.clientHeight*.32;else el.scrollIntoView({block:'center'});if(prefs.link)align(s)}locationText()
}
function offsets(el){
 let sel=getSelection();if(!sel.rangeCount||!el.contains(sel.anchorNode)||!el.contains(sel.focusNode))return [0,0];
 let r=sel.getRangeAt(0),before=new Range();before.selectNodeContents(el);before.setEnd(r.startContainer,r.startOffset);
 return [before.toString().length,before.toString().length+r.toString().length]
}
function lead(el){return parseFloat(getComputedStyle(el).lineHeight)}
function lineOf(el,off){let rect=rangeAt(el,off).getBoundingClientRect();return rect.height?Math.max(0,Math.floor((rect.top+rect.height/2-el.getBoundingClientRect().top)/lead(el))):0}
function lineOffset(el,line){
 if(!line)return 0;
 let lo=0,hi=el.textContent.length;
 while(lo<hi){let mid=Math.floor((lo+hi)/2),r=rangeAt(el,mid,mid+1).getBoundingClientRect(),n=Math.floor((r.top+r.height*.5-el.getBoundingClientRect().top)/lead(el));if(n>=line)hi=mid;else lo=mid+1}
 return lo
}
let visibleMenu=null;
function hideMenu(){
 if(!visibleMenu)return;
 const {trigger,pop}=visibleMenu;
 trigger.setAttribute('aria-expanded','false');pop.hidden=true;visibleMenu=null
}
function showMenu(trigger,pop){
 const toggled=visibleMenu?.trigger===trigger;hideMenu();if(toggled)return;
 const r=trigger.getBoundingClientRect();pop.hidden=false;
 pop.style.top=(r.bottom+7)+'px';pop.style.left=Math.max(9,Math.min(innerWidth-pop.offsetWidth-10,trigger.id==='more'?r.right-pop.offsetWidth:r.left-4))+'px';
 trigger.setAttribute('aria-expanded','true');visibleMenu={trigger,pop}
}
for(let id of ['menuButton','more','formatButton']){
 const b=$(id);b.onclick=()=>showMenu(b,id==='formatButton'?$('tools'):id==='more'?$('moreMenu'):$('fileMenu'));
 b.onmousedown=e=>e.preventDefault()
}
document.addEventListener('pointerdown',e=>{if(visibleMenu&&!visibleMenu.pop.contains(e.target)&&!visibleMenu.trigger.contains(e.target))hideMenu()},true);
for(let menu of [$('fileMenu'),$('moreMenu')])menu.addEventListener('click',e=>{if(e.target.closest('button'))hideMenu()});
$('tools').addEventListener('click',e=>{if(e.target.closest('#add,#remove'))hideMenu()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideMenu()});
$('saved').onclick=()=>$('store').click();
window.addEventListener('resize',hideMenu);
let lastLine;
function locationText(){
 let b=block(picked,lang);if(!b)return;let el=ed(picked,lang),line=+b.dataset.start||1;
 if(el&&el===document.activeElement)line+=lineOf(el,offsets(el)[1]);
 const sp=b.firstChild.children[line-(+b.dataset.start||1)];
 if(lastLine!==sp){lastLine?.classList.remove('active');sp?.classList.add('active');lastLine=sp}
 const value=label(lang)+' '+line+' 行 · '+(picked+1)+' / '+state.rows.length+' 段';
 if($('loc').textContent!==value)$('loc').textContent=value
}
const metrics={en:[],zh:[]},totals={en:0,zh:0},invalid={en:new Set(),zh:new Set()};
let full=true;
function layout(i,s){
 if(Number.isInteger(i)&&s)invalid[s].add(i);else full=true;
 if(updateFrame)return;
 updateFrame=requestAnimationFrame(()=>{
  updateFrame=0;
  const refresh=full;full=false;
  const measured=[];
  for(const side of sides){
   const els=$(side).children;
   if(!refresh&&!invalid[side].size)continue;
   const ids=refresh?Array.from({length:els.length},(_,n)=>n):Array.from(invalid[side]).sort((a,b)=>a-b);
   invalid[side].clear();
   const lh=els.length?lead(els[0]):1;
   for(const n of ids){
    const b=els[n];if(!b)continue;
    const e=b.lastElementChild?.classList.contains('ed')?b.lastElementChild:null;
    const count=e?Math.max(1,Math.round(e.getBoundingClientRect().height/lh)):1;
    const text=plain(state.rows[n][side]),amount=side==='en'?(text.match(/\S+/g)||[]).length:text.replace(/\s/g,'').length;
    measured.push([side,n,b,count,e&&b.children.length>2?e.offsetTop:0,amount])
   }
  }
  const first={en:Infinity,zh:Infinity},changed=new Set();
  if(refresh)for(let s of sides){metrics[s]=[];totals[s]=0}
  for(const [side,n,b,count,top,amount] of measured){
   const old=metrics[side][n],g=b.firstChild;
   totals[side]+=amount-(old?.amount||0);
   if(!old||count!==old.count)first[side]=Math.min(first[side],n);
   if(!old||old.top!==top)g.style.top=top+'px';
   metrics[side][n]={amount,count,top,start:old?.start};changed.add(side)
  }
  for(let s of changed){
   const records=metrics[s],index=first[s];
   if(isFinite(index)){
    let line=index?records[index-1].start+records[index-1].count:1;
    for(let i=index;i<records.length;i++){
     let rec=records[i],b=block(i,s),g=b.firstChild,count=rec.count;
     if(g.childElementCount!==count)g.innerHTML=Array.from({length:count},(_,j)=>'<span data-num="'+(line+j)+'">'+(line+j)+'</span>').join('');
     else if(rec.start!==line)for(let k=0;k<count;k++){let span=g.children[k];span.dataset.num=line+k;span.textContent=line+k}
     if(rec.start!==line||+b.dataset.start!==line)b.dataset.start=line;
     rec.start=line;line+=count
    }
   }
   const last=records.at(-1),lines=last?last.start+last.count-1:0;
   const txt=totals[s].toLocaleString()+(s==='en'?' 词':' 字')+' · '+lines+' 行';
   if($('count-'+s).textContent!==txt)$('count-'+s).textContent=txt
  }
  locationText();report()
 })
}
function firstVisible(s,top){
 const els=$(s).children;let a=0,b=els.length-1;
 while(a<b){let mid=(a+b)>>1;if(els[mid].getBoundingClientRect().bottom<=top)a=mid+1;else b=mid}
 return a
}
let lastStatuses=new Map();
function report(){
 let q=active();if(!q)return;
 let pending=0,waiting=0,missingEn=false,missingZh=false;
 const statuses=new Map();
 for(let i=0;i<state.rows.length;i++){
  const r=state.rows[i],attention=r.review||r.conflict||r.error;
  if(r.pending)pending++;if(attention)waiting++;
  if(!isFixed(r)&&(!r.en.length||!r.zh.length)){if(!r.en.length&&r.zh.some(run=>run.t.trim()))missingEn=true;if(!r.zh.length&&r.en.some(run=>run.t.trim()))missingZh=true}
  let k=attention?'check':aiBusy?.q===r?'busy':r.pending?'wait':'';
  if(k)statuses.set(i,k)
 }
 for(let [i,k] of statuses)if(lastStatuses.get(i)!==k)for(let s of sides){let b=block(i,s);if(b)b.dataset.status=k}
 for(let i of lastStatuses.keys())if(!statuses.has(i))for(let s of sides){let b=block(i,s);if(b)delete b.dataset.status}
 lastStatuses=statuses;
 for(let b of document.querySelectorAll('.fill')){
  const hidden=b.dataset.side==='en'?!missingEn:!missingZh;
  if(b.hidden!==hidden)b.hidden=hidden
 }
 $('proof').classList.toggle('on',!!q.suggestion&&q.suggestion.s===lang);
 const status=aiBusy?'正在'+(aiBusy.proof?'校改':'同步')+'第 '+(state.rows.indexOf(aiBusy.q)+1)+' 段'+(aiBusy.index!=null?' · 第 '+(aiBusy.index+1)+' 句':'')+(jobs.size?' · 另有 '+jobs.size+' 段排队':''):q.review?'第 '+(picked+1)+' 段待核对，点击查看':q.conflict?'两栏均已编辑，请选择同步方向':q.error?'同步未完成，点击重试':pending?pending+' 段待同步'+(online?'':' · 等待模型连接'):waiting?waiting+' 段需要核对':q.suggestion?'本段有语法建议，点击预览':prefs.auto?'':'手动同步';
 if($('status').textContent!==status)$('status').textContent=status
}
const loadedScripts=new Map();
function lazy(name){
 if(!loadedScripts.has(name))loadedScripts.set(name,new Promise((resolve,reject)=>{
  let tag=document.createElement('script');tag.src=name;tag.onload=()=>{resolve();tag.remove()};tag.onerror=()=>{loadedScripts.delete(name);reject(Error('找不到组件 '+name+'，请检查应用文件夹是否完整。'))};document.head.appendChild(tag)
 }));
 return loadedScripts.get(name)
}

let syncing='',syncFrame=0;
function align(s){
 const v=$('view-'+s),o=other(s),to=$('view-'+o);
 if(!prefs.link||!state.rows.length)return;
 let target=0;
 if(v.scrollTop>1){
  if(v.scrollTop+v.clientHeight>=v.scrollHeight-2)target=to.scrollHeight;
  else{
   let top=v.getBoundingClientRect().top+40,i=firstVisible(s,top);
   if(i<0)i=state.rows.length-1;
   let a=block(i,s).getBoundingClientRect(),b=block(i,o).getBoundingClientRect();
   target=to.scrollTop+b.top-to.getBoundingClientRect().top-40+(top-a.top)*b.height/(a.height||1)
  }
 }
 syncing=o;to.scrollTop=target;cancelAnimationFrame(syncFrame);syncFrame=requestAnimationFrame(()=>requestAnimationFrame(()=>syncing=''))
}
for(let s of sides){let v=$('view-'+s);v.onscroll=()=>{if(syncing!==s)align(s)};v.onwheel=()=>syncing='';v.onpointerdown=()=>syncing=''}
let widths=new WeakMap();
 const resizeObserver=new ResizeObserver(entries=>{for(let entry of entries){let w=entry.contentRect.width;if(widths.get(entry.target)!==w){widths.set(entry.target,w);layout()}}});
 for(let s of sides)resizeObserver.observe($(s));window.onresize=layout;document.fonts.ready.then(()=>layout());
document.onselectionchange=()=>{locationText();for(let b of document.querySelectorAll('[data-cmd]'))if(b.dataset.cmd!=='foreColor')b.classList.toggle('on',!!document.queryCommandState(b.dataset.cmd))};
function buttons(){$('undo').disabled=!undoStack.length;$('redo').disabled=!redoStack.length}
// Run arrays are immutable. Each snapshot owns only the row metadata.
function snapshot(){return {state:{...state,rows:state.rows.map(q=>({...q}))},picked,lang}}
function before(tag=''){
 if(tag&&lastInput===tag&&Date.now()-lastTime<850){lastTime=Date.now();return}
 undoStack.push(snapshot());if(undoStack.length>80)undoStack.shift();redoStack.length=0;lastTime=Date.now();lastInput=tag;buttons()
}
function restore(from,to){
 if(!from.length)return;stopJobs();to.push(snapshot());({state,picked,lang}=from.pop());lastInput='';draw();saveSoon();toast('已恢复，可用「同步本段」重新翻译',2300)
}
$('undo').onclick=()=>restore(undoStack,redoStack);$('redo').onclick=()=>restore(redoStack,undoStack);
function edit(i,s,b){
 let q=state.rows[i];if(!q)return;let a=inlineText(b);
 if(JSON.stringify(a)===JSON.stringify(q[s])){if(!composing&&q.pending===s)queue(q,s);return}
 let changed=plain(q[s])!==plain(a);before(q.id+s);if(changed)remember(q,s);q[s]=a;
 if(changed){mark(q,s);if(!composing)queue(q,s)}
 let otherEd=ed(i,other(s));if(otherEd)otherEd.dataset.placeholder=emptyHint(q,other(s));
 layout(i,s);saveSoon()
}
function splitRow(i,s,b,t){
 let [start,end]=offsets(b),q=state.rows[i],a=q[s],tail=sliceRuns(a,end),arr=t.split('\n');
 if(arr.length>500){toast('一次最多粘贴 500 段，可改用打开 TXT 文件');return}
 if(source?.extra[q.src]&&start<plain(a).length&&start!==0){toast('此段含有域或公式，可在段末插入新段');return}
 if(t==='\n'&&start===0&&end===0&&plain(a)){before();state.rows.splice(i,0,makeRow(s,''));draw();focusAt(i+1,s);saveSoon();return}
 before();cancelJob(q);
 const first=joinRuns([...sliceRuns(a,0,start),...runs(arr.shift())]);
 let added=arr.map(x=>makeRow(s,x));added.at(-1)[s]=joinRuns([...added.at(-1)[s],...tail]);
 state.rows.splice(i+1,0,...added);
 let changed=plain(first)!==plain(a);if(changed){forget(q);q[s]=first;mark(q,s);queue(q,s)}
 for(let r of added)if(plain(r[s]).trim()){mark(r,s);queue(r,s)}
 draw();focusAt(i+added.length,s,arr.at(-1).length);saveSoon()
}
function onKey(e,i,s,b){
 if(e.isComposing||composing||!['Enter','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Backspace'].includes(e.key))return;
 let [a,k]=offsets(b),len=b.textContent.length;
 if(e.key==='Enter'){e.preventDefault();if(e.ctrlKey||e.metaKey)manual();else splitRow(i,s,b,'\n');return}
 let dir=(a===0&&k===0&&['ArrowUp','ArrowLeft','Backspace'].includes(e.key))?-1:a===len&&['ArrowRight','ArrowDown'].includes(e.key)?1:0;
 if(!dir||e.shiftKey)return;
 let n=i+dir;while(state.rows[n]&&isFixed(state.rows[n]))n+=dir;
 if(!state.rows[n])return;
 e.preventDefault();
 if(e.key==='Backspace'&&!len&&!plain(state.rows[i][other(s)])&&!source?.extra[state.rows[i].src]&&!source?.pics[state.rows[i].src]){
  before();state.rows.splice(i,1);draw();saveSoon()
 }
 focusAt(n,s,dir<0?plain(state.rows[n][s]).length:0,undefined,false);ed(n,s).scrollIntoView({block:'nearest'})
}
for(let b of document.querySelectorAll('[data-cmd]')){
 b.onmousedown=e=>e.preventDefault();
 b.onclick=()=>{let el=ed(picked,lang);if(!el||el!==document.activeElement){toast('请先选中要修改的文字');return}
 let c=b.dataset.cmd,value=null;if(c==='foreColor')value=document.queryCommandValue('foreColor')==='rgb(238, 0, 0)'?'#000000':'#ee0000';
 document.execCommand(c,false,value);edit(picked,lang,el)}
}
$('style').onchange=()=>{if(!active()||isFixed(active()))return;before();active().type=$('style').value;draw();saveSoon()};
$('add').onclick=()=>{before();state.rows.splice(++picked,0,makeRow(lang,''));draw();focusAt(picked,lang);saveSoon()};
$('remove').onclick=()=>{
 let q=active();if(isFixed(q)||source?.extra[q.src]||source?.pics[q.src])return toast('此段含有受保护的图、域或对象，已保留');
 if(state.rows.length<=1)return toast('需保留至少一段');
 modal('删除第 '+(picked+1)+' 段？','同时删除本段英文和中文，之后可以撤销。',[['取消'],['删除',()=>{before();cancelJob(q);state.rows.splice(picked,1);draw();saveSoon()},'danger']])
};
function setPrefs(){
 if(!speedTest)try{localStorage.setItem('parallel-settings',JSON.stringify(prefs))}catch{}
 for(let k of ['lines','link','auto','loose']){$(k).classList.toggle('on',prefs[k]);$(k).setAttribute('aria-pressed',prefs[k])}
 document.documentElement.style.setProperty('--lead',prefs.loose?'2.6em':'2.13em');document.body.classList.toggle('hideNumbers',!prefs.lines);document.documentElement.style.setProperty('--zoom',prefs.zoom/100);$('scale').textContent=prefs.zoom+'%';layout()
}
for(let k of ['lines','link','auto','loose'])$(k).onclick=()=>{prefs[k]=!prefs[k];if(k==='auto'){if(!prefs.auto)stopJobs();else resume();toast(prefs.auto?'自动双向同步已开启':'已暂停自动同步，修改会保留在本机')}setPrefs()};
for(let k of ['minus','plus','scale'])$(k).onclick=()=>{prefs.zoom=k==='scale'?100:Math.max(75,Math.min(170,prefs.zoom+(k==='plus'?5:-5)));setPrefs()};
$('find').onclick=()=>{hideMenu();$('searchbar').hidden=false;$('jumpLang').value=lang;$('query').focus()};
$('loc').onclick=()=>{$('find').click();$('jumpTo').focus()};
$('closeSearch').onclick=()=>{$('searchbar').hidden=true};
$('jump').onclick=()=>{
 let n=+$('jumpTo').value,s=$('jumpLang').value,sp=$(s).querySelector('[data-num="'+n+'"]');
 if(!sp)return toast('没有找到该行');let b=sp.closest('.block'),i=+b.dataset.i,el=ed(i,s);
 if(el){let a=lineOffset(el,n-(+b.dataset.start));focusAt(i,s,a,lineOffset(el,n-(+b.dataset.start)+1))}else{pick(i,s);b.scrollIntoView({block:'center'})}
};
let searchLast='';
$('next').onclick=()=>{
 let t=$('query').value.toLowerCase(),results=[];if(!t)return;
 for(let [i,q] of state.rows.entries())if(!isFixed(q))for(let s of sides){let v=plain(q[s]).toLowerCase(),p=0;while((p=v.indexOf(t,p))>=0){results.push([i,s,p]);p+=t.length}}
 if(!results.length)return toast('没有匹配的文字');
 let n=(1+results.findIndex(r=>[...r,t].join('|')===searchLast))%results.length,[i,s,p]=results[n];searchLast=[i,s,p,t].join('|');focusAt(i,s,p,p+t.length);toast((n+1)+' / '+results.length,1200)
};
document.addEventListener('keydown',e=>{
 if($('modal').open||e.isComposing)return;
 if(e.key==='Escape')$('closeSearch').click();
 if(e.key==='Enter'&&['jumpTo','query'].includes(e.target.id))$(e.target.id==='jumpTo'?'jump':'next').click();
 if(!e.ctrlKey&&!e.metaKey)return;
 let id=({z:e.shiftKey?'redo':'undo',y:'redo',s:'store',f:'find',o:'open',g:'loc'})[e.key.toLowerCase()];
 if(id){e.preventDefault();$(id).click()}
});
