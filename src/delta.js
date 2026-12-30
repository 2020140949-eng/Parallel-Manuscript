// Offsets always refer to the last synchronized pair, even after cancelled jobs.
function remember(q,s){
 if(!q.pending&&!q.review&&!q.conflict){q.baseText=plain(q[s]);q.baseSide=s}
}
function forget(q){delete q.baseText;delete q.baseSide}
function sentences(t){
 const list=[];let a=0;
 function push(b){let raw=t.slice(a,b),text=raw.trim();if(text){let start=a+raw.indexOf(text);list.push({start,end:start+text.length,text})}a=b}
 for(let i=0;i<t.length;i++){
  let c=t[i];
  if(c==='\n'){push(i+1);continue}
  if(!'.!?。！？'.includes(c))continue;
  if(c==='.'){
   if(/\d/.test(t[i-1])&&/\d/.test(t[i+1]))continue;
   if(/[a-z]/i.test(t[i+1]||'')&&/[a-z]/i.test(t[i-1]||''))continue;
   if(/(?:^|\s)[A-Z]\.$/.test(t.slice(a,i+1))&&/^\s+[A-Z][a-z]/.test(t.slice(i+1,i+12))&&!/signal\s+[A-Z]\.$/i.test(t.slice(a,i+1)))continue;
   if(/(?:^|\s|\()(?:figs?|eqs?|refs?|sec|vol|no|dr|prof|mr|mrs|vs|e\.g|i\.e|et al|approx|(?:[a-z]\.)+[a-z])\.$/i.test(t.slice(Math.max(a,i-16),i+1))&&t.slice(i+1).trim())continue;
  }
  while(i+1<t.length&&'。！？.!?”’"」』'.includes(t[i+1]))i++;
  push(i+1)
 }
 push(t.length);return list
}
function numeric(t){return [...t.matchAll(/[+−-]?\d+(?:\.\d+)?/g)]}
function normalNum(t){return t.replace('−','-')}
function directEdit(old,now,dest){
 let a=numeric(old),b=numeric(now),d=numeric(dest);
 if(!a.length||a.length!==b.length||now.includes('..'))return;
 let delta=a.filter((x,i)=>x[0]!==b[i][0]);if(delta.length!==1)return;
 let x=delta[0],y=b[a.indexOf(x)],same=k=>normalNum(k[0])===normalNum(x[0]);
 if(old.slice(0,x.index)+y[0]+old.slice(x.index+x[0].length)!==now||a.filter(same).length!==1||d.filter(same).length!==1)return;
 let z=d.find(same);
 function safe(t,m){
  let left=t.slice(0,m.index),right=t.slice(m.index+m[0].length);
  return !/\[[^\]]*$|[A-Za-z\d.]$|\d,$/.test(left)&&!/^([A-Za-z](?!Hz\b|Pa\b|m[m]?\b|s\b|B\b)|,\d|\.\d)/.test(right)
 }
 if(!safe(old,x)||!safe(now,y)||!safe(dest,z))return;
 const value=y[0][0]===x[0][0]&&/^[−-]/.test(x[0])?z[0][0]+y[0].slice(1):y[0];
 return {start:z.index,end:z.index+z[0].length,out:value,direct:true}
}
// Align sentence groups monotonically, accounting for split or merged translations.
// Numbers and figure labels are stronger anchors than relative length.
function alignPairs(a,b){
 const n=a.length,m=b.length;
 if(!n||!m||n*m>12000||n>3*m||m>3*n)return;
 let len=x=>x.reduce((sum,s)=>sum+s.text.replace(/\s/g,'').length,0)||1,scale=len(a)/len(b);
 let keys=t=>new Set(t.replace(/\b(\d+)(?:st|nd|rd|th)\b|\b[23]D\b/gi,'').match(/\d+(?:\.\d+)?[a-z]?(?![a-z])|[A-Z]{2,}/g)||[]);
 function groups(x){
  return x.map((_,i)=>[1,2,3].map(k=>{let seg=x.slice(i,i+k);return {size:len(seg),keys:keys(seg.map(u=>u.text).join(' '))}}))
 }
 const A=groups(a),B=groups(b),dp=Array.from({length:n+1},()=>Array(m+1).fill(Infinity)),back=dp.map(r=>r.slice());dp[0][0]=0;
 for(let i=0;i<n;i++)for(let j=0;j<m;j++)if(isFinite(dp[i][j])){
  for(let [x,y] of [[1,1],[1,2],[2,1],[1,3],[3,1]]){
   if(i+x>n||j+y>m)continue;
   const u=A[i][x-1],v=B[j][y-1];
   let miss=u.keys.size+v.keys.size;
   for(let key of u.keys)if(v.keys.has(key))miss-=2;
   const ratio=Math.abs(Math.log(u.size/(scale*v.size)));
   const cost=dp[i][j]+(x+y-2)*1.35+Math.min(3,miss)*.94+ratio;
   if(cost<dp[i+x][j+y]){
    dp[i+x][j+y]=cost;back[i+x][j+y]={i,j,x,y,unsure:ratio>1.25||miss>=3||miss>=2&&(x+y>2||u.keys.size&&v.keys.size)||((x>1||y>1)&&!u.keys.size&&!v.keys.size&&n!==m&&Math.min(n,m)===1)}
   }
  }
 }
 let list=[];for(let i=n,j=m;i&&j;){const g=back[i][j];if(!g?.x)return;list.unshift(g);i=g.i;j=g.j}return list
}
function plans(q,s){
 const old=q.baseText,t=plain(q[s]),d=plain(q[other(s)]);
 const full=why=>[{start:0,end:d.length,from:0,to:t.length,text:t.trim(),why}];
 if(q.baseSide!==s||typeof old!=='string'||!old.trim()||!d.trim())return full();
 if(old.trim()===t.trim())return [];
 const direct=directEdit(old,t,d);if(direct)return [direct];
 const a=sentences(old),b=sentences(d),c=sentences(t),pairs=alignPairs(a,b);
 if(!pairs)return full('两栏句子无法可靠对应，请核对译文');
 let changes=[];
 if(a.length===c.length){
  for(let g of pairs)if(a.slice(g.i,g.i+g.x).some((v,h)=>v.text!==c[g.i+h].text))changes.push([g,g,g.i,g.i+g.x]);
 }else{
  let i=0,r=0;
  while(a[i]&&a[i].text===c[i]?.text)i++;
  while(r<Math.min(a.length,c.length)-i&&a.at(-1-r).text===c.at(-1-r).text)r++;
  if(i+r===a.length&&!pairs.some(g=>g.i<i&&g.i+g.x>i)){
   const j=pairs.find(g=>g.i===i)?.j??b.length,start=b[j]?.start??d.length;
   let from=c[i].start,to=c[c.length-r-1].end;
   return [{start,end:start,from,to,text:t.slice(from,to),lead:s==='zh'&&j===b.length?' ':'',tail:s==='zh'&&j<b.length?' ':'',index:i}]
  }
  let used=pairs.filter(g=>g.i+g.x>i&&g.i<a.length-r);
  if(!used.length)return full('句子边界已改变，请核对译文');
  const l=used[0],h=used.at(-1);changes.push([l,h,l.i,h.i+h.x+c.length-a.length])
 }
 return changes.map(([g,h,p,k])=>{
  let j=h.j+h.y,start=b[g.j].start,end=b[j-1].end;
  if(p===k){
   if(b[j])end=b[j].start;else if(g.j)start=b[g.j-1].end;
   return {start,end,out:'',direct:true,why:'另一栏对应句将被删除，请确认'}
  }
  let from=c[p].start,to=c[k-1].end,text=t.slice(from,to);
  let why=pairs.some(u=>u.i>=g.i&&u.i<=h.i&&u.unsure)?'两栏对应位置需要确认':'';
  return {start,end,from,to,text,index:p,why}
 })
}
function patched(a,parts){
 let result=[],pos=0;
 for(let p of parts){
  if(p.out===undefined)continue;
  result.push(...sliceRuns(a,pos,p.start),...preserveStyles(sliceRuns(a,p.start,p.end),(p.lead||'')+p.out+(p.tail||'')));
  pos=p.end
 }
 return joinRuns([...result,...sliceRuns(a,pos)])
}
let preview=null;
function clearPreview(){
 if(!preview)return;const {q,o,el}=preview;preview=null;
 const i=state.rows.indexOf(q);
 if(i>=0&&ed(i,o)===el){el.innerHTML=makeHTML(q[o]);layout(i,o)}
}
function showPartial(job,p,text){
 const {q,s}=job,i=state.rows.indexOf(q),o=other(s),el=i>=0&&ed(i,o);
 if(!el||!text||aiBusy!==job||controller.signal.aborted||q.rev!==job.rev||job.epoch!==epoch||el===document.activeElement||job.noPreview||job.parts.some(x=>x.why))return;
 if(preview?.el!==el||preview.p!==p){
  clearHint(q);
  const a=q[o],before=patched(sliceRuns(a,0,p.start),job.parts.slice(0,job.parts.indexOf(p)));
  el.innerHTML=makeHTML(before)+(p.lead||'')+'<span class="live"></span>'+(p.tail||'')+makeHTML(sliceRuns(a,p.end));
  preview={q,o,el,p,span:el.querySelector('.live'),last:0}
 }
 if(performance.now()-preview.last<55&&preview.last)return;
 preview.span.textContent=text;preview.last=performance.now();layout(i,o)
}
function enterTarget(q,s){
 if(q.pending!==s)clearHint(q);
 if(aiBusy?.q===q&&aiBusy.s!==s){aiBusy.noPreview=true;clearPreview()}
}
function flashPatch(el,parts){
 if(!globalThis.CSS?.highlights||typeof Highlight==='undefined'||!el)return;
 let shift=0,hl=new Highlight();
 for(const p of parts){
  let start=p.start+shift+(p.lead||'').length;
  if(p.out)hl.add(rangeAt(el,start,start+p.out.length));
  shift+=p.out.length+(p.lead||'').length+(p.tail||'').length-(p.end-p.start)
 }
 CSS.highlights.set('revised',hl);setTimeout(()=>{if(CSS.highlights.get('revised')===hl)CSS.highlights.delete('revised')},1050)
}
// Locate the target as soon as the input event arrives, before inference.
let indicated=null;
function clearHint(q){
 if(!indicated||(q&&indicated!==q))return;
 indicated=null;globalThis.CSS?.highlights?.delete('syncRange')
}
function hint(q,s,parts){
 clearHint();
 if(!globalThis.CSS?.highlights||typeof Highlight==='undefined'||!parts.length)return;
 const o=other(s),el=ed(state.rows.indexOf(q),o);
 if(!el||el===document.activeElement)return;
 const hl=new Highlight();
 for(let p of parts)if(!p.why&&p.end>p.start)hl.add(rangeAt(el,p.start,p.end));
 if(!hl.size)return;
 indicated=q;CSS.highlights.set('syncRange',hl)
}
