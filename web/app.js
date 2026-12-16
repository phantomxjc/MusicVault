/* 音藏 MusicVault UI — 音乐 App 风格 */
'use strict';
var S = { results: [], selected: new Set(), platform: 'aggregate', tasks: [], sources: [], taskFilter: 'all', taskLimit: 60 };
var PLATS = [['aggregate','全部平台'],['kw','酷我'],['kg','酷狗'],['tx','QQ音乐'],['wy','网易云'],['mg','咪咕'],['local','本地']];
var PLAT_CN = {kw:'酷我',kg:'酷狗',tx:'QQ音乐',wy:'网易云',mg:'咪咕',local:'本地'};
var STATE_CN = {green:'正常',yellow:'警告',red:'异常'};
var STATUS_CN = {ready:'就绪',error:'异常',disabled:'已停用',loading:'加载中'};
var GRADS = [
  ['#5b5bd6','#8b5cf6'],['#2563eb','#06b6d4'],['#e11d48','#f59e0b'],['#0f766e','#312e81'],
  ['#7c3aed','#db2777'],['#be123c','#f97316'],['#4338ca','#6366f1'],['#047857','#0891b2'],
  ['#b45309','#dc2626'],['#0284c7','#4f46e5'],['#9333ea','#e11d48'],['#1d4ed8','#7c3aed']
];
function $(s,r){return (r||document).querySelector(s);}
function $$(s,r){return Array.from((r||document).querySelectorAll(s));}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
function hash(s){var h=0;s=String(s);for(var i=0;i<s.length;i++){h=(h<<5)-h+s.charCodeAt(i);h|=0;}return Math.abs(h);}
function grad(s){var g=GRADS[hash(s)%GRADS.length];return 'background:linear-gradient(135deg,'+g[0]+','+g[1]+')';}
function glyph(s){return (String(s||'?').replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g,'').charAt(0)||'?').toUpperCase();}
function toast(m){var t=$('#toast');t.textContent=m;t.classList.add('show');clearTimeout(toast._t);toast._t=setTimeout(function(){t.classList.remove('show');},2600);}
function rowKey(it){return it.platform+'|'+it.songmid;}
async function api(p,o){var r=await fetch('/api/v1'+p,o),d=await r.json().catch(function(){return{};});if(!r.ok)throw new Error(d.error||d.message||('HTTP '+r.status));return d;}
function post(p,b){return api(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b||{})});}

/* ===== 全局后台轮询：下载角标 + 完成弹窗（所有页面持续运行）===== */
var _knownDone=null; // 已知完成的任务ID集合；null=尚未初始化
var _badgeTimer=null;
function updateDlBadge(n){
  var b=$('#dl-badge');if(!b)return;
  if(n>0){b.textContent=n>99?'99+':String(n);b.hidden=false;}else{b.hidden=true;}
}
function showDonePopup(t){
  var box=$('#dl-popups');if(!box)return;
  var el=document.createElement('div');el.className='dl-popup';
  var g=grad(t.name||'?'),ch=glyph(t.name||'?');
  el.innerHTML='<div class="pic" style="'+g+'">'+esc(ch)+'</div>'
    +'<div class="txt"><div class="t1"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M20 6L9 17l-5-5"/></svg>下载完成</div>'
    +'<div class="t2">'+esc(t.name||'未知歌曲')+'</div>'
    +'<div class="t3">'+esc(t.singer||'')+(t.actualQuality?' · '+esc(t.actualQuality):'')+'</div></div>';
  box.appendChild(el);
  requestAnimationFrame(function(){requestAnimationFrame(function(){el.classList.add('show');});});
  setTimeout(function(){el.classList.remove('show');setTimeout(function(){el.remove();},350);},4200);
  // 最多同时保留 4 个弹窗
  while(box.children.length>4)box.removeChild(box.firstChild);
}
async function pollGlobal(){
  try{
    var [s,d]=await Promise.all([api('/status'),api('/tasks?limit=200')]);
    var st=s.tasks||{},busy=(st.active||0)+(st.pending||0);
    updateDlBadge(busy);
    var ts=d.tasks||[];
    var doneIds=ts.filter(function(t){return /^completed/.test(t.status||'');}).map(function(t){return t.id;});
    if(_knownDone===null){
      // 首次：把当前已完成任务记为已知，不弹历史
      _knownDone={};doneIds.forEach(function(id){_knownDone[id]=1;});
    }else{
      var fresh=ts.filter(function(t){return /^completed/.test(t.status||'')&&!_knownDone[t.id];});
      fresh.forEach(function(t){_knownDone[t.id]=1;showDonePopup(t);});
      // 清理集合里已不存在的ID（任务被删除）
      var cur={};doneIds.forEach(function(id){cur[id]=1;});_knownDone=cur;
    }
  }catch(e){/* 轮询瞬时错误忽略 */}
}
function startGlobalPoll(){
  pollGlobal();
  if(_badgeTimer)clearInterval(_badgeTimer);
  _badgeTimer=setInterval(pollGlobal,4000);
}

/* 导航 */
var _pollTimer=null;
function go(v){
  $$('.page').forEach(function(x){x.classList.remove('active');});
  $('#p-'+v).classList.add('active');
  var _tab=v==='about'?'profile':v;
  $$('#tabbar button').forEach(function(b){b.classList.toggle('on',b.dataset.go===_tab);});
  window.scrollTo({top:0,behavior:'smooth'});
  if(_pollTimer){clearInterval(_pollTimer);_pollTimer=null;}
  if(v==='downloads'){
    loadTasks();
    // 有下载中/排队任务时每 3 秒自动刷新进度，完成后自动停
    _pollTimer=setInterval(function(){
      var busy=S.tasks.some(function(t){return ['active','downloading','pending'].indexOf(t.status)>=0;});
      if(busy)loadTasks();else{clearInterval(_pollTimer);_pollTimer=null;}
    },3000);
  }
  if(v==='sources')loadSources();
  if(v==='profile'){loadSettings();loadHealth();}
}
$$('[data-go]').forEach(function(b){b.addEventListener('click',function(){go(b.dataset.go);});});

/* 首页 */
async function initHome(){
  try{
    var s=await api('/status'),t=s.tasks||{};
    $('#hero-stats').innerHTML='<div><b>'+(t.completed||0)+'</b><span>已下载</span></div><div><b>'+(t.active||0)+'</b><span>下载中</span></div><div><b>'+((s.sources&&s.sources.ready)||0)+'</b><span>可用音源</span></div>';
    $('#status-text').textContent=((s.sources&&s.sources.ready)||0)>0?'音源在线':'检查音源';
  }catch(e){$('#hero-stats').innerHTML='';$('#status-text').textContent='连接中…';}
  try{
    var d=await api('/tasks'),ts=(d.tasks||[]).filter(function(x){return x.status==='completed'||x.status==='completed_with_warnings';}).slice(0,12);
    $('#recent-rail').innerHTML=ts.length?ts.map(function(t,i){
      return '<div class="album" data-i="'+i+'"><div class="cover" style="'+grad(t.name)+'"><span class="glyph">'+esc(glyph(t.name))+'</span><span class="badge">'+(i%3===0?'FLAC':'HIFI')+'</span></div><div class="t">'+esc(t.name)+'</div><div class="s">'+esc(t.singer||'')+'</div></div>';
    }).join(''):'<div class="empty" style="width:100%">还没有入库的歌曲，去搜几首吧</div>';
    $$('#recent-rail .album').forEach(function(el){el.addEventListener('click',function(){var t=ts[+el.dataset.i];toast('已在曲库: '+(t.filePath||t.name));});});
  }catch(e){$('#recent-rail').innerHTML='<div class="empty" style="width:100%">加载失败</div>';}
}

/* 搜索 */
$('#platforms').innerHTML=PLATS.map(function(p){return '<button class="chip '+(p[0]==='aggregate'?'on':'')+'" data-p="'+p[0]+'">'+p[1]+'</button>';}).join('');
$$('#platforms .chip').forEach(function(c){c.addEventListener('click',function(){$$('#platforms .chip').forEach(function(x){x.classList.remove('on');});c.classList.add('on');S.platform=c.dataset.p;});});
$('#btn-search').addEventListener('click',doSearch);
$('#keyword').addEventListener('keydown',function(e){if(e.key==='Enter')doSearch();});
async function doSearch(){
  var kw=$('#keyword').value.trim();if(!kw)return toast('输入歌名或歌手');
  var q=encodeURIComponent(kw),type=$('#search-type').value;
  $('#results').innerHTML='<div class="empty">搜索中…</div>';
  S.results=[];S.selected.clear();updateBatch();
  try{
    var d;
    if(type==='songlist'){
      d=S.platform==='aggregate'?await api('/search/songlist/aggregate?keyword='+q+'&page=1'):await api('/search/songlist?keyword='+q+'&platform='+S.platform+'&page=1');
      var lists=d.results?d.results.reduce(function(a,p){return a.concat((p.list||[]).map(function(x){x.platform=p.platform;return x;}));},[]):(d.list||[]).map(function(x){x.platform=S.platform;return x;});
      if(!lists.length)throw new Error('没有找到歌单');
      $('#results').innerHTML=lists.slice(0,30).map(function(it,i){return '<div class="song"><div class="thumb" style="'+grad(it.name)+'">'+esc(glyph(it.name))+'</div><div class="meta"><div class="name">'+esc(it.name||it.title)+'</div><div class="sub">'+(it.count||it.trackCount||0)+' 首 · '+esc(it.platform)+'</div></div><button class="iconbtn" data-pl="'+i+'"><svg><use href="#i-plus"/></svg></button></div>';}).join('');
      $$('#results [data-pl]').forEach(function(b){b.addEventListener('click',async function(){
        var it=lists[+b.dataset.pl];
        try{var d2=await api('/search/songlist/detail?platform='+encodeURIComponent(it.platform)+'&id='+encodeURIComponent(it.id||it.songlistId||it.playlistId||''));
          S.results=(d2.list||d2.tracks||[]).map(function(x){x.platform=it.platform;return x;});renderSongs();
        }catch(e){toast(e.message);}
      });});
      return;
    }
    d=S.platform==='aggregate'?await api('/search/aggregate?keyword='+q+'&page=1'):await api('/search?keyword='+q+'&platform='+S.platform+'&page=1');
    (d.results||[]).forEach(function(p){if(p.ok&&p.list)p.list.forEach(function(it){it.platform=p.platform;S.results.push(it);});});
    if(!d.results&&d.list)d.list.forEach(function(it){it.platform=S.platform;S.results.push(it);});
    renderSongs();
  }catch(e){$('#results').innerHTML='<div class="empty">搜索失败: '+esc(e.message)+'</div>';}
}
function renderSongs(){
  if(!S.results.length){$('#results').innerHTML='<div class="empty">没有找到歌曲</div>';return;}
  $('#results').innerHTML=S.results.slice(0,60).map(function(it,i){
    var q=(it.types||[]).map(function(t){return t.type;});
    return '<div class="song"><div class="thumb" style="'+grad(it.name)+'">'+esc(glyph(it.name))+'</div><div class="meta"><div class="name">'+esc(it.name)+'</div><div class="sub"><span class="qtag">'+(q.filter(function(x){return x==='flac'||x==='flac24bit';}).length?'HI-RES':'MP3')+'</span><span class="plat">'+esc(it.platform)+'</span> '+esc(it.singer)+' · '+esc(it.albumName||'')+'</div></div><button class="iconbtn '+(S.selected.has(rowKey(it))?'pick':'')+'" data-pick="'+i+'"><svg><use href="#'+(S.selected.has(rowKey(it))?'i-music':'i-plus')+'"/></svg></button></div>';
  }).join('');
  $$('#results [data-pick]').forEach(function(b){b.addEventListener('click',function(){var it=S.results[+b.dataset.pick],k=rowKey(it);if(S.selected.has(k))S.selected.delete(k);else S.selected.add(k);b.classList.toggle('pick');updateBatch();});});
}
function updateBatch(){var n=S.selected.size;$('#batch-count').textContent='已选 '+n+' 首';$('#batchbar').classList.toggle('show',n>0);}
$('#btn-clear').addEventListener('click',function(){S.selected.clear();updateBatch();renderSongs();});
$('#btn-download').addEventListener('click',async function(){
  var items=S.results.filter(function(it){return S.selected.has(rowKey(it));});if(!items.length)return;
  var q=$('#quality').value;$('#btn-download').disabled=true;
  try{var r=await post('/download/batch',{items:items.map(function(it){return{platform:it.platform,musicInfo:it,quality:q};}),quality:q});
    toast('已提交 '+r.acceptedCount+' 首'+(r.rejectedCount?'，'+r.rejectedCount+' 首被拒':''));S.selected.clear();updateBatch();renderSongs();loadTasks();
  }catch(e){toast('失败: '+e.message);}finally{$('#btn-download').disabled=false;}
});

/* 任务 —— 分组 + 状态筛选 + 准确统计 */
var TASK_LABEL={completed:['已完成','g'],completed_with_warnings:['完成','g'],failed:['失败','r'],cancelled:['取消','r'],downloading:['下载中','b'],active:['下载中','b'],pending:['排队','o']};
function taskGroup(st){
  if(st==='active'||st==='downloading')return 'active';
  if(st==='pending'||st==='cancelled')return 'pending';
  if(st==='failed')return 'failed';
  return 'completed';
}
function statCell(key,label,val,cls){
  return '<div class="cell '+cls+(S.taskFilter===key?' on':'')+'" data-f="'+key+'"><b>'+val+'</b><span>'+label+'</span></div>';
}
async function loadTasks(){
  try{
    var [d,s]=await Promise.all([api('/tasks'),api('/status')]);
    var ts=d.tasks||[];S.tasks=ts;
    var st=(s.tasks||{});
    // 统计口径：以 status 为准，completed 已含 completed_with_warnings
    var cActive=(st.active||0)+(st.pending||0),cDone=st.completed||0,cFailed=st.failed||0;
    // 真实总数用后端 status.total（全量统计），不再用被 LIMIT 200 截断的列表长度
    var total=st.total||ts.length||(cActive+cDone+cFailed);
    var pct=total?Math.round(cDone/total*100):0;
    $('#ring-num').textContent=cDone;$('#ring-sub').textContent='共 '+total+' 个任务';
    $('#ring-fg').setAttribute('stroke-dashoffset',String(201-201*pct/100));
    $('#task-statgrid').innerHTML=statCell('all','全部',total,'')
      +statCell('active','下载中/排队',cActive,'c-active')
      +statCell('completed','已完成',cDone,'c-done')
      +statCell('failed','失败',cFailed,'c-failed');
    syncTaskTabs();renderTasks();
  }catch(e){$('#tasks').innerHTML='<div class="empty">加载失败: '+esc(e.message)+'</div>';}
}
function renderTasks(){
  var ts=S.tasks.slice();
  var f=S.taskFilter;
  if(f==='active')ts=ts.filter(function(t){var g=taskGroup(t.status);return g==='active'||g==='pending';});
  else if(f!=='all')ts=ts.filter(function(t){return taskGroup(t.status)===f;});
  // 分组：下载中 → 排队 → 失败 → 已完成；组内按时间倒序
  var order={active:0,pending:1,failed:2,completed:3};
  ts.sort(function(a,b){var g=order[taskGroup(a.status)]-order[taskGroup(b.status)];return g||((b.createdAt||0)-(a.createdAt||0));});
  $('#task-count').textContent='显示 '+ts.length+' / '+S.tasks.length+' 个';
  if(!ts.length){$('#tasks').innerHTML='<div class="empty">'+(f==='all'?'暂无下载任务':'该分类下没有任务')+'</div>';return;}
  var shown=ts.slice(0,S.taskLimit);
  var html='',curGroup=null;
  var gname={active:'正在下载',pending:'排队中',failed:'失败',completed:'已完成'};
  shown.forEach(function(t){
    var g=taskGroup(t.status);
    if(g!==curGroup){curGroup=g;html+='<div class="taskgroup '+g+'"><i></i>'+gname[g]+'</div>';}
    var l=TASK_LABEL[t.status]||['等待','o'];
    var size=t.fileSize?(' · '+(t.fileSize/1048576).toFixed(1)+'MB'):'';
    var sub=esc(t.singer||'')+' · '+esc(t.actualQuality||t.requestedQuality||'')+size;
    var errHtml=(t.status==='failed'&&t.error)?'<div class="err" title="'+esc(t.error)+'">'+esc(t.error)+'</div>':'';
    var bar=(t.progress>0&&t.progress<100)?'<div class="bar"><i style="width:'+t.progress+'%"></i></div>':'';
    var act='';
    if(t.status==='failed')act='<button class="tbtn" data-retry="'+esc(t.id)+'" title="重试">↻</button>';
    else if(t.status==='pending'||t.status==='active'||t.status==='downloading')act='<button class="tbtn" data-cancel="'+esc(t.id)+'" title="取消">✕</button>';
    act+='<button class="tbtn" data-del="'+esc(t.id)+'" title="删除">🗑</button>';
    html+='<div class="task"><div class="thumb" style="'+grad(t.name)+'">'+esc(glyph(t.name))+'</div><div class="meta"><div class="name">'+esc(t.name)+'</div><div class="sub">'+sub+'</div>'+bar+errHtml+'</div><span class="pill '+l[1]+'">'+l[0]+(t.progress>0&&t.progress<100?' '+Math.round(t.progress)+'%':'')+'</span>'+act+'</div>';
  });
  if(ts.length>S.taskLimit)html+='<button class="morebtn" id="btn-more-tasks">显示更多（还有 '+(ts.length-S.taskLimit)+' 个）</button>';
  $('#tasks').innerHTML=html;
  var more=$('#btn-more-tasks');
  if(more)more.addEventListener('click',function(){S.taskLimit+=60;renderTasks();});
  $$('#tasks [data-retry]').forEach(function(b){b.addEventListener('click',async function(){
    try{await post('/tasks/'+encodeURIComponent(b.dataset.retry)+'/retry',{});toast('已重新入队');loadTasks();}catch(e){toast('重试失败: '+e.message);}
  });});
  $$('#tasks [data-cancel]').forEach(function(b){b.addEventListener('click',async function(){
    try{await post('/tasks/'+encodeURIComponent(b.dataset.cancel)+'/cancel',{});toast('已取消');loadTasks();}catch(e){toast('取消失败: '+e.message);}
  });});
  $$('#tasks [data-del]').forEach(function(b){b.addEventListener('click',async function(){
    if(!confirm('确认删除该任务记录？'))return;
    try{await api('/tasks/'+encodeURIComponent(b.dataset.del),{method:'DELETE'});toast('已删除');loadTasks();}catch(e){toast('删除失败: '+e.message);}
  });});
}
function syncTaskTabs(){
  $$('#task-tabs button').forEach(function(x){x.classList.toggle('on',x.dataset.f===S.taskFilter);});
  $$('#task-statgrid .cell').forEach(function(x){x.classList.toggle('on',x.dataset.f===S.taskFilter);});
}
$$('#task-tabs button').forEach(function(b){b.addEventListener('click',function(){
  S.taskFilter=b.dataset.f;S.taskLimit=60;syncTaskTabs();renderTasks();
});});
$('#task-statgrid').addEventListener('click',function(e){
  var c=e.target.closest('.cell');if(!c)return;
  var f=c.dataset.f;S.taskFilter=(f==='active'||f==='completed'||f==='failed')?f:'all';S.taskLimit=60;
  syncTaskTabs();renderTasks();
});
$('#btn-refresh-tasks').addEventListener('click',loadTasks);

/* 音源 */
async function loadSources(){
  try{
    var d=await api('/sources'),ss=d.sources||[];S.sources=ss;
    $('#sources').innerHTML=ss.length?ss.map(function(s,i){
      var st=s.status||'-',stCN=STATUS_CN[st]||st,stCls=(st==='ready'?'g':(st==='error'||st==='disabled'?'r':'o'));
      return '<div class="src"><div class="ic"><svg><use href="#i-layer"/></svg></div><div class="meta"><div class="name">'+esc(s.name)+' <span class="pill '+stCls+'">'+esc(stCN)+'</span></div><div class="sub">'+esc(s.description||'')+' · v'+(s.version||'-')+' · '+(s.platforms||[]).length+' 平台</div></div><div class="toggle '+(s.enabled?'on':'')+'" data-en="'+i+'"></div><button class="mini" data-reload="'+i+'" title="重载">↻</button><button class="mini danger" data-del="'+i+'" title="删除">✕</button></div>';
    }).join(''):'<div class="empty">还没有音源</div>';
    $$('#sources [data-en]').forEach(function(el){el.addEventListener('click',async function(){var s=S.sources[+el.dataset.en];try{await post('/sources/'+s.id+'/enabled',{enabled:!s.enabled});toast('已'+(s.enabled?'停用':'启用'));loadSources();}catch(e){toast(e.message);}});});
    $$('#sources [data-reload]').forEach(function(b){b.addEventListener('click',async function(){try{await post('/sources/'+S.sources[+b.dataset.reload].id+'/reload');toast('已重载');loadSources();}catch(e){toast(e.message);}});});
    $$('#sources [data-del]').forEach(function(b){b.addEventListener('click',async function(){var s=S.sources[+b.dataset.del];if(!confirm('确定删除音源「'+s.name+'」？\n此操作会移除音源文件，不可恢复。'))return;try{await api('/sources/'+s.id,{method:'DELETE'});toast('已删除: '+s.name);loadSources();}catch(e){toast('删除失败: '+e.message);}});});
  }catch(e){$('#sources').innerHTML='<div class="empty">加载失败: '+esc(e.message)+'</div>';}
}
$('#btn-upload-source').addEventListener('click',async function(){
  var f=$('#source-file').files[0];if(!f)return toast('请选择 .js 文件');
  var fd=new FormData();fd.append('file',f);
  try{var r=await fetch('/api/v1/sources/upload',{method:'POST',body:fd}),d=await r.json();if(!r.ok)throw new Error(d.error||'HTTP '+r.status);toast('已导入: '+d.name);loadSources();}catch(e){toast('失败: '+e.message);}
});
$('#btn-import-url').addEventListener('click',async function(){
  var u=$('#source-url').value.trim();if(!u)return toast('请输入链接');
  try{var d=await post('/sources/import/url',{url:u});toast('已导入: '+d.name);$('#source-url').value='';loadSources();}catch(e){toast('失败: '+e.message);}
});
/* 批量导入：逐行 URL，逐个调用单条导入接口 */
$('#btn-bulk-import').addEventListener('click',async function(){
  var txt=$('#bulk-urls').value.trim();
  if(!txt)return toast('请先粘贴音源链接，每行一个');
  var urls=txt.split(/\r?\n/).map(function(x){return x.trim();}).filter(function(x){return x&&!x.startsWith('#');});
  if(!urls.length)return toast('没有有效链接');
  var btn=this;btn.disabled=true;
  var ok=0,fail=0,lines=[];
  for(var i=0;i<urls.length;i++){
    lines.push('导入 '+(i+1)+'/'+urls.length+'：'+urls[i].slice(0,60)+(urls[i].length>60?'…':''));
    $('#bulk-result').innerHTML=lines.join('<br/>');
    try{
      var d=await post('/sources/import/url',{url:urls[i]});
      ok++;lines[lines.length-1]='✅ '+esc(d.name||urls[i]);
    }catch(e){
      fail++;lines[lines.length-1]='❌ '+esc(urls[i].slice(0,50))+' — '+esc(e.message||'失败');
    }
    $('#bulk-result').innerHTML=lines.join('<br/>');
  }
  lines.push('完成：成功 '+ok+' 个，失败 '+fail+' 个');
  $('#bulk-result').innerHTML=lines.join('<br/>');
  btn.disabled=false;toast('批量导入完成：成功 '+ok+' / 失败 '+fail);
  loadSources();
});
$('#btn-bulk-clear').addEventListener('click',function(){$('#bulk-urls').value='';$('#bulk-result').innerHTML='';});

/* 设置 */
async function loadSettings(){
  try{var d=await api('/settings'),s=d.download||{};
    $('#settings').innerHTML='<div class="setrow"><label>并发下载</label><input type="number" id="cfg-con" min="1" max="10" value="'+(s.concurrency||3)+'"></div>'
      +'<div class="setrow"><label>默认音质</label><select id="cfg-q">'+['flac24bit','flac','320k','128k'].map(function(q){return '<option '+(s.defaultQuality===q?'selected':'')+'>'+q+'</option>';}).join('')+'</select></div>'
      +'<div class="setrow"><label>嵌入封面</label><input type="checkbox" id="cfg-cover" '+(s.embedCover?'checked':'')+'></div>'
      +'<div class="setrow"><label>嵌入歌词</label><input type="checkbox" id="cfg-lyric" '+(s.embedLyric?'checked':'')+'></div>';
  }catch(e){$('#settings').innerHTML='<div class="empty">加载失败</div>';}
}
$('#btn-save-settings').addEventListener('click',async function(){
  try{await post('/settings',{download:{concurrency:+$('#cfg-con').value,defaultQuality:$('#cfg-q').value,embedCover:$('#cfg-cover').checked,embedLyric:$('#cfg-lyric').checked}});toast('已保存');}catch(e){toast(e.message);}
});
function _failStep(c){
  // 找出失败步骤，给异常项一句中文原因
  var parts=[];
  Object.keys(c.steps||{}).forEach(function(k){
    var s=c.steps[k];
    if(s&&s.ok===false){
      var e=s.error||'';
      var label={search:'搜索',musicUrl:'取播放链接',head:'链接探测',lyric:'歌词',pic:'封面'}[k]||k;
      var reason=e;
      if(/410|403|404/.test(e))reason='防盗链拦截';
      else if(/try max num|try max/i.test(e))reason='无搜索结果';
      else if(/ENOTFOUND|socket hang|ECONNREFUSED|超时/.test(e))reason='网络/服务不可达';
      else if(/所有音源均失败|所有后端均失败|undefined/.test(e))reason='无可用播放源';
      parts.push(label+'('+reason+')');
    }
  });
  return parts.join('、');
}
async function loadHealth(){
  try{
    // 拉取检测结果 + 当前音源列表，只显示仍存在音源的记录（过滤已删除音源的旧数据）
    var [d,src]=await Promise.all([api('/health/smoke'),api('/sources')]);
    var valid={},nameMap={};(src.sources||[]).forEach(function(x){valid[x.id]=1;nameMap[x.id]=x.name||x.id;});
    var cells=(d.cells||[]).filter(function(c){return valid[c.sourceId];});
    var g=cells.filter(function(c){return c.state==='green';}).length;
    var r=cells.filter(function(c){return c.state==='red';}).length;
    var y=cells.length-g-r;
    // 上次检测时间
    var last=$('#health-last');
    if(d.lastRunAt){var dt=new Date(d.lastRunAt);last.textContent='上次检测：'+dt.toLocaleString('zh-CN');}
    else last.textContent='尚未检测过';
    // 按音源分组：库名用中文名，每个平台名称直接用绿字(正常)/红字(失效)
    var groups={};
    cells.forEach(function(c){(groups[c.sourceId]=groups[c.sourceId]||[]).push(c);});
    var body=Object.keys(groups).map(function(sid){
      var cs=groups[sid],cg=cs.filter(function(c){return c.state==='green';}).length,cr=cs.filter(function(c){return c.state==='red';}).length;
      var title=esc(nameMap[sid]||sid);
      var plats=cs.map(function(c){
        var cls=c.state==='green'?'g':c.state==='red'?'r':'o';
        var plat=PLAT_CN[c.platform]||c.platform;
        var fail=(c.state!=='green')?_failStep(c):'正常';
        return '<span class="ptxt '+cls+'" title="'+esc(plat)+'：'+esc(STATE_CN[c.state]||c.state)+(fail?'（'+esc(fail)+'）':'')+'">'+esc(plat)+'</span>';
      }).join('');
      return '<div class="hrow"><div class="hrow-name"><b>'+title+'</b><span class="hrow-cnt">'+(cr===0?'<span class="tg">全部正常</span>':'正常 <span class="tg">'+cg+'</span> · 失效 <span class="tr">'+cr+'</span>')+'</span></div><div class="hrow-plats">'+plats+'</div></div>';
    }).join('');
    $('#health').innerHTML='<div class="hsummary"><span class="pill g">正常 '+g+'</span><span class="pill o">警告 '+y+'</span><span class="pill r">失效 '+r+'</span><span class="hlegend">绿字=正常 · 红字=失效</span></div>'
      +(body||'<div class="hint">暂无检测记录，点「批量测试」开始</div>');
  }catch(e){$('#health').textContent='加载失败';}
}
var _healthPoll=null;
$('#btn-health').addEventListener('click',async function(){
  var btn=this;
  if(btn.disabled)return;
  btn.disabled=true;
  $('#health-progress').textContent='正在触发批量测试…';
  try{
    await post('/health/smoke/run');
  }catch(e){
    if(!/已在运行/.test(e.message||'')){toast(e.message);btn.disabled=false;$('#health-progress').textContent='';return;}
  }
  toast('已开始批量测试');
  var ticks=0;
  if(_healthPoll)clearInterval(_healthPoll);
  _healthPoll=setInterval(async function(){
    ticks++;
    try{
      var d=await api('/health/smoke');
      if(!d.running){
        clearInterval(_healthPoll);_healthPoll=null;
        btn.disabled=false;
        $('#health-progress').textContent='';
        toast('批量测试完成');
        loadHealth();
      }else{
        $('#health-progress').textContent='批量测试中… 已用时 '+ticks+' 秒（完整检测约 3–5 分钟）';
      }
    }catch(e){/* 忽略轮询瞬时错误 */}
    if(ticks>360){clearInterval(_healthPoll);_healthPoll=null;btn.disabled=false;$('#health-progress').textContent='';loadHealth();}
  },1000);
});

initHome();
startGlobalPoll(); // 启动全局轮询：下载角标 + 完成弹窗（所有页面生效）
/* 支持 URL 直达：?view=downloads 直接打开某页，?demo=关键词 自动搜索 */
(function(){
  var q=new URLSearchParams(location.search),v=q.get('view'),d=q.get('demo');
  if(v&&$('#p-'+v))go(v);
  if(d){if(!v)go('search');$('#keyword').value=d;setTimeout(doSearch,450);}
})();
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(function(){});
