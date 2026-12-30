async function testSync(){
 const delay=ms=>new Promise(r=>setTimeout(r,ms));
 const tests=[['en','How tree cover affects temperature'],['zh','树冠覆盖对温度的影响'],['en','The measured temperature increased by 2.4 °C.'],['zh','这种增加没有统计学意义。']];
 Object.assign(prefs,{auto:true,autoProof:true,fastSync:true,terms:'',delay:120});
 loadDocument({title:'同步测速 · 独立示例',side:'en',rows:[makeRow('en','')]},null,null,'',true);
 $('saved').textContent='不写入稿件';$('engineText').textContent='正在连接';checkModel(true);
 let t0=performance.now();
 while(!fastMT?.ready()&&!fastMT?.failed()&&performance.now()-t0<130000)await delay(80);
 if(!fastMT?.ready())throw Error(online?'快速翻译未就绪，请从桌面重新启动译稿。':'本地模型未连接，请从桌面启动译稿。');
 const bootms=Math.round(performance.now()-t0);let results=[];
 for(let [s,t] of tests){
  const q=state.rows[0];
  focusAt(0,s,0,plain(q[s]).length);
  const start=performance.now();
  if(!document.execCommand('insertText',false,t)||plain(q[s])!==t)throw Error('无法在示例中输入测试文本。');
  while(q.pending&&!q.error&&!q.review&&performance.now()-start<30000)await delay(5);
  if(q.pending||q.error||q.review||!plain(q[other(s)]))throw Error('测试未完成，请重新打开测速页。');
  const ms=Math.round(performance.now()-start);
  results.push({ms,source:t,out:plain(q[other(s)])})
 }
 stopJobs();
 let times=results.map(o=>o.ms).sort((a,b)=>a-b);
 document.title='同步测速 · 译稿';
 modal('双向同步测速', '<p class="note">使用内置示例，从最后一次输入到译文更新，含 0.12 秒停笔等待。后台校改另行运行。</p>'+results.map(({ms,source,out})=>'<p style="margin-top:16px"><b style="float:right;color:#136957">'+ms+' 毫秒</b>'+esc(source)+'<br><span style="color:#47625c">'+esc(out)+'</span></p>').join('')+'<p>中位数 '+Math.round((times[1]+times[2])/2)+' 毫秒 · 加载 '+bootms+' 毫秒</p>',[['重新测速',()=>location.reload()],['关闭测速页',()=>window.close(),'primary']]);
}
testSync().catch(e=>modal('同步测速',esc(e.message),[['重试',()=>location.reload()],['关闭测速页',()=>window.close()]]));
