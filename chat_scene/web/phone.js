(() => {
"use strict";
const {scene, assets, sound, chatHtml} = JSON.parse(document.querySelector("#config").textContent);
const audio = sceneAudio(sound);
const $ = selector => document.querySelector(selector);
const phone = $("#phone"), stage = $("#stage");
const capture = new URLSearchParams(location.search).has("capture");
document.body.classList.add("phone-studio");
document.body.classList.toggle("capture", capture);
$("#title").textContent = document.title = scene.title;
$(".brand").textContent = "Phone Scene Studio";
$("#clock").textContent = scene.time;
const esc = text => String(text).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const glyphs = {
 wifi:"M2 8a16 16 0 0 1 20 0M5.5 12a11 11 0 0 1 13 0M9 16a5 5 0 0 1 6 0M12 20h.01",
 lock:"M6 10h12v11H6zM8 10V7a4 4 0 0 1 8 0v3",check:"m4 12 5 5L20 6",
 menu:"M4 8h16M4 16h16",close:"m5 5 14 14M19 5 5 19",plus:"M12 3v18M3 12h18",more:"M5 12h.01M12 12h.01M19 12h.01",
 edit:"M12 4H8a6 6 0 0 0-6 6v5a6 6 0 0 0 6 6h6a6 6 0 0 0 6-6M10 14l1-4L19 2q2-1 3 2l-8 9z",
 mic:"M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4",
 live:"M5 9v6M12 4v16M19 10v4",send:"M12 20V4m-7 7 7-7 7 7",down:"m7 10 5 5 5-5",
 camera:"M3 6q0-2 2-2h9q2 0 2 2v12q0 2-2 2H5q-2 0-2-2zM21 8v8",
 share:"M4 4h16v15H4zM12 15V8m-3 3 3-3 3 3",captions:"M4 3h16v18H4zM7 13h10m-10 4h6",
 flip:"M3 10a9 9 0 0 1 15-5l3 3m0-5v5h-5M21 14a9 9 0 0 1-15 5l-3-3m0 5v-5h5",
 search:"M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0zm-2 5 6 6",book:"M4 4l12-2v16L4 21zM20 5v16H8",
 spark:"m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3z",grid:"M3 3h6v6H3zm12 0h6v6h-6zM3 15h6v6H3zm12 0h6v6h-6z",
 chat:"M22 11c0 5-5 8-10 8l-6 2 1-4C0 14 1 5 9 4c7-2 13 2 13 7z",
 like:"m4 10 4-1 4-7q4 0 2 7h6q2 1 0 6l-2 5H8l-4-1z",copy:"M8 3h12v14H8zM4 7v14h12",
 volume:"M3 9h4l6-5v16l-6-5H3zM17 8q4 4 0 8m3-11q7 7 0 14",settings:"M12 4v2m0 12v2M4 12h2m12 0h2M6 6l2 2m8 8 2 2m0-12-2 2M8 16l-2 2M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z"
};
function icon(name) {
 const flip = name === "dislike" ? ' style="transform:rotate(180deg)"' : "";
 return '<svg class="p-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+(name==="more"?3.4:1.65)+'" stroke-linecap="round" stroke-linejoin="round"'+flip+'><path d="'+glyphs[name==="dislike"?"like":name]+'"/></svg>';
}
function button(action, label, image, css="") {
 return '<button class="p-button '+css+'" data-do="'+action+'" aria-label="'+esc(label)+'" title="'+esc(label)+'">'+icon(image)+'</button>';
}
function rich(text) {
 const inline = s => esc(s).replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>").replace(/\*([^*]+)\*/g,"<em>$1</em>");
 return text.split(/\n\s*\n/).map(block => block.startsWith("- ") ?
  "<ul>"+block.split(/\n- /).map(line=>"<li>"+inline(line.replace(/^- /,""))+"</li>").join("")+"</ul>" :
  "<p>"+inline(block).replaceAll("\n","<br>")+"</p>").join("");
}
const conversation = () => ({view:scene.startScreen, thread:0, draft:"", latest:"", scroll:0, muted:false, front:false,
 cameraSince:scene.startScreen==="camera"?0:null, turn:null, captions:scene.startScreen==="camera" && !!scene.callTurns?.length, share:false, pop:"", vote:"", search:false, query:"", shift:false, numbers:false, blank:false});
const initial = () => ({...conversation(),network:scene.network??"5G",signalBars:scene.signalBars??4,ssid:scene.wifiSsid??"",offline:false,
 glitch:false,panel:false,networks:null,notice:null});
let state=initial(), time=0, playing=false, manual=false, started=0;
const views={desktop:"手机桌面",juxin:"巨信",welcome:"Gemini 首页",menu:"对话菜单",answer:"阅读回答",keyboard:"输入问题",live:"Live 对话",camera:"视频通话"};
// Camera subtitles use time since camera entry in both scripted and manual calls.
const turns=(scene.callTurns??[]).map(turn=>({...turn,chars:Array.from(turn.text)}));
function updateTurn(s,now){
 s.turn=null;
 if(s.view!=="camera" || !s.captions)return;
 const elapsed=now-s.cameraSince;
 const turn=turns.find(v=>elapsed>=v.at && elapsed<v.end);
 if(!turn)return;
 const length=turn.reveal?Math.min(turn.chars.length,1+Math.floor((elapsed-turn.at)*turn.chars.length/turn.reveal)):turn.chars.length;
 s.turn={speaker:turn.speaker,text:turn.chars.slice(0,length).join("")};
}
let manualOrigin=0,captionFrame=0;
function manualTime(){return (performance.now()-manualOrigin)/1000;}
function navigate(s,view,now=manualTime()){
 if(view==="camera" && s.view!=="camera"){
  s.cameraSince=now;
  if(turns.length)s.captions=true;
 }
 if(view!=="camera"){s.cameraSince=null;s.turn=null;}
 s.view=view;s.pop="";s.search=false;s.query="";
 if(view!=="live" && view!=="camera"){s.muted=false;s.front=false;s.captions=false;s.share=false;}
}
function send(s){if(s.draft.trim())s.latest=s.draft.trim();s.draft="";navigate(s,"answer");s.scroll=1;}
function atTime(t){
 const s=initial();
 let screenAt=0;
 for(const e of scene.timeline){
  if(e.at>t){
   // Ease into the next position on the same answer, arriving exactly at its timestamp.
   if(e.at-t>.35 || e.op==="send")break;
   if(e.op!=="screen")continue;
   if(s.view==="answer" && e.view==="answer" && (e.thread??s.thread)===s.thread && e.scroll!==undefined){
    const start=Math.max(screenAt,e.at-.35),p=(t-start)/(e.at-start);
    s.scroll+=(e.scroll-s.scroll)*p*p*(3-2*p);
   }
   break;
  }
  switch(e.op){
   case "screen":
    navigate(s,e.view,e.at);screenAt=e.at;
    if(e.thread!==undefined){s.thread=e.thread;s.latest="";}
    if(e.offline!==undefined)s.offline=e.offline;
    s.scroll=e.scroll??0;break;
   case "draft": s.draft=Array.from(e.text).slice(0,Math.floor(Array.from(e.text).length*Math.min(1,(t-e.at)/e.duration))).join("");break;
   case "send": send(s);screenAt=e.at;break;
   case "setNetwork": {
    const age=t-e.at;
    s.network=e.network;s.offline=false;
    if(e.signalBars!==undefined)s.signalBars=e.signalBars;
    if(e.ssid!==undefined)s.ssid=e.ssid;
    s.glitch=!!e.glitch && (age<.10 || (age>=.16 && age<.32));
    break;
   }
   case "wifiPanel": s.panel=e.open;if(e.networks!==undefined)s.networks=e.networks;break;
   case "notify": s.notice=e;break;
   case "dismissNotify": s.notice=null;break;
   case "flip": s.front=!s.front;break;
   case "mute": s.muted=!s.muted;break;
   case "captions": s.captions=!s.captions;break;
  }
 }
 updateTurn(s,t);
 return s;
}
const star='<span class="p-star" aria-hidden="true"></span>';
function launch(){
 return '<div class="p-launch p-screen"><time>'+esc(scene.time)+'</time><div class="p-apps"><button data-do="juxin"><span class="p-tile chat">'+icon("chat")+'</span>巨信</button><button data-do="welcome"><span class="p-tile">'+star+'</span>Gemini</button></div></div>';
}
function header(s) {
 const live=s.view==="live"||s.view==="camera";
 return '<div class="p-top">'+(s.view==="camera"?'':button("menu","打开菜单","menu"))+
 (live?'':'<button class="p-button p-model" data-do="model">'+esc(scene.model)+icon("down")+'</button>')+
 (s.view==="camera"?'<span style="margin-left:auto"></span>'+button("flip","翻转镜头","flip"):'')+
 '<span class="p-capsule"'+(s.view==="camera"?' style="margin-left:0"':'')+'>'+
 (live?button("captions","对话字幕","captions",s.captions?"selected":""):button("new","发起新对话","edit"))+
 (s.view==="welcome"?'':button("more","更多选项","more"))+'</span></div>';
}
function row(action,title,image,css=""){
 return '<button class="menu-row '+css+'" data-do="'+action+'">'+(image?icon(image):"")+esc(title)+'</button>';
}
function historyRows(s){
 return scene.threads.map((v,i)=>v.title.toLowerCase().includes(s.query.toLowerCase())?row("thread-"+i,v.title):"").join("");
}
function menu(s){
 const shortcuts=[["new","发起新对话","edit"],["search","搜索对话内容","search"],["info","Spark　ᴮᴱᵀᴬ","spark"],["camera","视频","camera"],["library","内容库","grid"]];
 return '<div class="p-screen p-menu"><div class="p-heading">Gemini'+button("closeMenu","关闭菜单","close")+'</div>'+
 shortcuts.map(([a,t,i])=>row(a,t,i,a==="new"?"chosen":"")).join("")+
 (s.search?'<input id="history-search" type="search" aria-label="搜索历史" placeholder="搜索对话" value="'+esc(s.query)+'">':'')+
 '<h3>笔记本</h3>'+row("notebook","新建笔记本","plus")+scene.notebooks.map((n,i)=>row("book-"+i,n,"book")).join("")+
 '<h3>最近</h3><div id="histories">'+historyRows(s)+'</div></div><div class="p-foot"><div class="p-user"><b>'+esc(scene.account.slice(0,1).toLowerCase())+'</b><span>'+esc(scene.account)+'<small>'+esc(scene.plan)+'</small></span></div>'+button("settings","设置","settings")+'</div>';
}
function article(s){
 const t=scene.threads[s.thread];
 const photo=t.questionImage?'<img class="p-question-image" alt="随问题上传的照片" src="'+assets[t.questionImage]+'">':"";
 return '<div class="p-thread">'+(s.blank?"":'<div class="prompt">'+photo+esc(t.question)+'</div>'+rich(t.answer))+
 (s.latest?'<div class="prompt">'+esc(s.latest)+'</div>'+rich(t.reply||t.answer):'')+
 '<div class="rating">'+button("like","赞","like",s.vote==="like"?"selected":"")+button("dislike","不喜欢","dislike",s.vote==="dislike"?"selected":"")+
 button("copy","复制回答","copy")+button("more","回答选项","more")+button("read","朗读选项","volume")+
 '</div><div class="p-note">Gemini 是一款 AI 工具，其回答未必正确无误。</div></div>';
}
function compose(s) {
 const edit=s.view==="keyboard",has=edit&&s.draft.length>0;
 return '<div class="p-compose '+(has?'filled':'')+'">'+button("attach","添加内容","plus")+
 (edit?'<textarea id="question" rows="1" inputmode="none" aria-label="输入问题" placeholder="问问 Gemini">\n'+esc(s.draft)+'</textarea>':'<button class="p-placeholder" data-do="keyboard">问问 Gemini</button>')+
 button("live","语音对话","mic","mic")+button(has?"send":"live",has?"发送":"进入 Live",has?"send":"live","p-round")+'</div>';
}
function keyboard(s) {
 const rows=(s.numbers?["1234567890","@#$%&*-+","!?()/:⌫"]:["qwertyuiop","asdfghjkl","⇧zxcvbnm⌫"]).map(r=>Array.from(s.shift?r.toUpperCase():r));
 rows.push([s.numbers?"ABC":"123","，","空格","。","↵"]);
 return '<div class="p-keyboard"><div class="p-candidate">'+esc(s.draft.split("\n").at(-1).slice(-21)||"▦　　 ☺　　 简体拼音　　 ﹀")+'</div>'+
 rows.map(r=>'<div class="p-krow">'+r.map(k=>'<button data-key="'+esc(k)+'" class="'+(k==="空格"?"space":k.length>1||"⇧⌫↵".includes(k)?"special":"")+'">'+k+'</button>').join("")+'</div>').join("")+'</div>';
}
function tools(s){
 return '<div class="p-tools">'+button("toggleCam","切换摄像头画面","camera",s.view==="camera"?"on":"")+
 button("share","模拟屏幕共享","share",s.share?"on":"")+'<button class="orb" data-do="captions" aria-label="显示对话字幕"></button>'+
 button("mute",s.muted?"取消静音":"静音","mic",s.muted?"on":"")+button("end","结束通话","close")+'</div>';
}
function callCaption(s){
 if(!s.captions)return "";
 if(s.view==="camera"){
  const cue=s.turn;
  if(!cue)return "";
  return '<div class="p-transcript" data-speaker="'+cue.speaker+'"><span>'+esc(cue.text)+'</span></div>';
 }
 if(s.view==="live")return '<div class="p-pop">对话字幕 · '+esc(scene.threads[s.thread].question)+'</div>';
 return "";
}
function app(s){
 if(s.view==="desktop")return launch();
 if(s.view==="menu")return menu(s);
 const edit=s.view==="keyboard",welcome=s.view==="welcome",camera=s.view==="camera",live=camera||s.view==="live";
 let content;
 if(welcome)content='<div class="p-hello">'+star+'<p>'+esc(scene.displayName)+'，'+esc(scene.greeting)+'</p></div>';
 else if(camera && !scene.cameraImage)content="";
 else if(camera)content='<img class="p-camera '+(s.front&&!scene.frontImage?"flip":"")+'" alt="本地摄像头示例" src="'+assets[s.front&&scene.frontImage?scene.frontImage:scene.cameraImage]+'">';
 else content=edit&&s.blank&&!s.latest?"":article(s);
 const offline=(welcome||s.view==="answer") && (s.network==="none"||s.offline);
 return '<div class="p-screen '+(welcome?'p-welcome':camera?'':'p-read')+(edit?' p-edit':'')+'">'+content+header(s)+
 (offline?'<div class="p-offline" role="status">'+icon("wifi")+esc(scene.offlineText??"无网络连接，无法连接至服务器")+'</div>':'')+
 (live?tools(s):compose(s)+(edit?keyboard(s):""))+
 callCaption(s)+'</div>';
}
function cellularBars(count){
 const bars=[3,6,9,12].map((height,i)=>
  `<rect x="${i*5}" y="${12-height}" width="3.5" height="${height}" rx=".8"${i<count?'':' class="dim"'}/>`);
 return '<svg class="p-cellular" aria-hidden="true" viewBox="0 0 19 12">'+bars.join("")+'</svg>';
}
function paintNetwork(doc,s){
 const signals=doc?.querySelector(".signals");
 if(!signals)return;
 const wifi=s.network==="wifi",cellular=s.network==="5G"||s.network==="LTE";
 const label=wifi?("Wi-Fi"+(s.ssid?" · "+s.ssid:"")):cellular?s.network:"无服务";
 signals.innerHTML='<span class="p-network'+(s.glitch?' glitch':'')+'" aria-label="'+esc(label)+'">'+
  (wifi?icon("wifi"):(cellular?cellularBars(s.signalBars):'')+esc(label))+'</span><em></em>';
}
function wifiPanel(s){
 const networks=s.networks??(s.ssid?[{ssid:s.ssid,connected:s.network==="wifi"}]:[]);
 const rows=networks.map(n=>{
  const current=n.connecting?"正在连接":n.connected?"已连接":"";
  return '<li><span class="p-selection" aria-label="'+current+'">'+
   (n.connecting?'<span class="p-connecting"></span>':n.connected?icon("check"):'')+'</span>'+
   '<span class="p-ssid">'+esc(n.ssid)+(n.connecting?'<small>正在连接…</small>':'')+'</span>'+
   (n.locked?'<span aria-label="加密网络">'+icon("lock")+'</span>':'')+icon("wifi")+'</li>';
 }).join("");
 return '<div class="p-shade"><section class="p-wifi-panel" role="dialog" aria-label="Wi-Fi">'+
  '<header><span>'+icon("wifi")+'</span><h2>Wi-Fi</h2>'+button("closeWifi","关闭 Wi-Fi 面板","close")+
  '</header><ul>'+rows+'</ul></section></div>';
}
function notification(n){
 const app=n.app??"巨信";
 return '<button class="p-notification" data-do="dismissNotify"><span class="p-app-badge">'+
  (app==="巨信"?icon("chat"):esc(Array.from(app)[0]??""))+'</span><span class="p-notice-copy">'+
  '<span class="p-notice-meta">'+esc(app)+'<time>'+esc(n.time??"现在")+'</time></span>'+
  '<strong>'+esc(n.title)+'</strong><span>'+esc(n.body)+'</span>'+
  (n.translation?'<small>'+esc(n.translation)+'</small>':'')+'</span></button>';
}
const frame=document.createElement("iframe");
frame.className="p-chat-frame";frame.title="巨信";frame.hidden=true;
const frameReady=new Promise(resolve=>frame.addEventListener("load",()=>{
 paintNetwork(frame.contentDocument,state);resolve();
},{once:true}));
frame.srcdoc=chatHtml;
const surface=document.createElement("div");
const overlays=document.createElement("div");
stage.append(frame,surface,overlays);
const home=$(".home");
home.setAttribute("role","button");home.setAttribute("aria-label","返回手机桌面");home.tabIndex=0;
home.onclick=()=>act("desktop");
home.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();act("desktop");}};
function sizeField(){
 const field=$("#question");if(!field)return;
 field.closest(".p-compose").classList.toggle("filled",!!field.value);
 field.style.height="0";field.style.height=Math.min(127,Math.max(35,field.scrollHeight))+"px";
 const last=field.closest(".p-compose").lastElementChild;
 last.dataset.do=field.value?"send":"live";last.setAttribute("aria-label",field.value?"发送":"进入 Live");last.innerHTML=icon(field.value?"send":"live");
}
let signature="",lastScroll,menuReturn="welcome",keyboardReturn="welcome";
function paint(s,force=false){
 const {scroll,...display}=s,key=JSON.stringify(display);
 if(!force&&signature===key&&scroll===lastScroll)return;
 if(force||signature!==key){
  signature=key;phone.dataset.screen=s.view;phone.dataset.live=["live","camera"].includes(s.view);
  document.body.classList.toggle("clear-camera",s.view==="camera" && !scene.cameraImage);
  paintNetwork(document,s);
  overlays.innerHTML=(s.panel?wifiPanel(s):"")+(s.notice?notification(s.notice):"");
  frame.hidden=s.view!=="juxin";surface.hidden=!frame.hidden;
  if(frame.hidden){
   surface.innerHTML=app(s);
   if(s.pop){const pop=document.createElement("div");pop.className="p-pop";pop.textContent=s.pop;pop.insertAdjacentHTML("beforeend",button("dismissPop","关闭","close"));surface.append(pop);}
   sizeField();
  }else{
   if(!manual)frame.contentWindow.chatScene?.seek(0);
   paintNetwork(frame.contentDocument,s);
  }
 }
 lastScroll=scroll;
 const reader=surface.querySelector(".p-thread");if(reader)reader.scrollTop=scroll*(reader.scrollHeight-reader.clientHeight);
}
function stop(){playing=false;audio.stop();$("#play").textContent="播放";}
function seek(t){
 stop();manual=false;time=Math.max(0,Math.min(scene.duration,t));state=atTime(time);paint(state,true);progress();
}
function progress(){
 $("#scrub").value=time;$("#counter").textContent=manual?"自由操作中":time.toFixed(1)+" / "+scene.duration+" s";
 $("#manual").classList.toggle("on",manual);
}
function tick(ts){
 if(!playing)return;
 time=Math.min(scene.duration,(ts-started)/1000);state=atTime(time);paint(state);progress();
 if(time>=scene.duration)stop();else requestAnimationFrame(tick);
}
function runManualCaptions(){
 cancelAnimationFrame(captionFrame);
 if(!manual || state.view!=="camera" || !state.captions || !turns.length)return;
 const now=manualTime();
 updateTurn(state,now);
 paint(state);
 if(now-state.cameraSince<turns[turns.length-1].end)captionFrame=requestAnimationFrame(runManualCaptions);
}
function enterManual(){
 if(!manual){stop();manual=true;manualOrigin=performance.now()-time*1000;progress();runManualCaptions();}
}
$("#play").onclick=()=>{if(playing){stop();return;}seek(manual||time>=scene.duration?0:time);playing=true;audio.timeline(time);started=performance.now()-time*1000;$("#play").textContent="暂停";requestAnimationFrame(tick);};
$("#manual").onclick=()=>{if(manual)seek(0);else enterManual();};
$("#scrub").max=scene.duration;$("#scrub").oninput=e=>seek(+e.target.value);
for(const e of scene.timeline.filter(e=>e.op==="screen")){
 const b=document.createElement("button");b.textContent=views[e.view];const stamp=document.createElement("time");stamp.textContent=e.at+" s";b.append(stamp);b.onclick=()=>seek(e.at);$("#chapters").append(b);
}
function act(a){
 enterManual();
 const s=state;
 const reader=$(".p-thread");if(reader)s.scroll=reader.scrollTop/Math.max(1,reader.scrollHeight-reader.clientHeight);
 if(a==="menu"){menuReturn=s.view;navigate(s,"menu");}
 else if(a==="closeMenu")navigate(s,menuReturn);
 else if(a==="new"){Object.assign(s,conversation());navigate(s,"welcome");}
 else if(a==="closeWifi")s.panel=false;
 else if(a==="dismissNotify")s.notice=null;
 else if(a==="keyboard"){keyboardReturn=s.view;if(s.view==="welcome")s.blank=true;navigate(s,"keyboard");}
 else if(a.startsWith("thread-")){s.thread=Number(a.slice(7));s.blank=false;s.latest="";s.draft="";s.scroll=1;navigate(s,"answer");}
 else if(a==="send"){if(!s.draft.trim())return;send(s);}
 else if(a==="toggleCam")navigate(s,s.view==="camera"?"live":"camera");
 else if(a==="end")navigate(s,"answer");
 else if(a==="mute")s.muted=!s.muted;
 else if(a==="flip")s.front=!s.front;
 else if(a==="captions")s.captions=!s.captions;
 else if(a==="share"){s.share=!s.share;s.pop=s.share?"正在模拟屏幕共享":"";}
 else if(a==="dismissPop")s.pop="";
 else if(a==="search")s.search=!s.search;
 else if(a==="like"||a==="dislike")s.vote=s.vote===a?"":a;
 else if(a==="copy"){
  const text=s.latest?(scene.threads[s.thread].reply||scene.threads[s.thread].answer):scene.threads[s.thread].answer;
  const fallback=()=>{const range=document.createRange();range.selectNodeContents($(".p-thread"));const sel=getSelection();sel.removeAllRanges();sel.addRange(range);};
  if(navigator.clipboard)navigator.clipboard.writeText(text).catch(fallback);else fallback();
  return;
 }
 else if(a==="library"){s.search=false;s.pop=scene.threads.map(t=>t.title).join(" · ");}
 else if(a.startsWith("book-"))s.pop=scene.notebooks[Number(a.slice(5))];
 else if(Object.hasOwn(views,a))navigate(s,a);
 else s.pop=({model:scene.model,more:"对话选项",attach:"添加图片或文件",settings:scene.account+" · "+scene.plan,info:"Spark · BETA",notebook:"新建笔记本",read:"朗读回答"})[a]||"";
 updateTurn(s,manualTime());paint(s,true);runManualCaptions();audio.hit("press",.44);
 if(a==="keyboard")$("#question")?.focus();
 if(a==="search")$("#history-search")?.focus();
}
stage.addEventListener("click",e=>{
 const action=e.target.closest("[data-do]");if(action){act(action.dataset.do);return;}
 const key=e.target.closest("[data-key]")?.dataset.key;if(!key)return;
 enterManual();const field=$("#question");if(!field)return;
 if(key==="123"||key==="ABC"){state.numbers=!state.numbers;paint(state,true);$("#question")?.focus();return;}
 if(key==="⇧"){state.shift=!state.shift;paint(state,true);$("#question")?.focus();return;}
 const start=field.selectionStart,end=field.selectionEnd;
 const value=({"⌫":"","↵":"\n","空格":" "})[key]??key;
 field.setRangeText(value,key==="⌫"&&end===start?Math.max(0,start-1):start,end,"end");
 field.dispatchEvent(new Event("input",{bubbles:true}));field.focus();
});
stage.addEventListener("input",e=>{
 enterManual();
 if(e.target.id==="history-search"){state.query=e.target.value;$("#histories").innerHTML=historyRows(state);}
 if(e.target.id==="question"){state.draft=e.target.value;sizeField();$(".p-candidate").textContent=state.draft.split("\n").at(-1).slice(-21);audio.hit("key");}
});
stage.addEventListener("keydown",e=>{
 if(e.target.id==="question"&&e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();act("send");}
});
document.addEventListener("keydown",e=>{
 if(e.key!=="Escape")return;
 if(state.pop)act("dismissPop");else if(state.view==="menu")act("closeMenu");else if(state.view==="keyboard")act(keyboardReturn);
 else if(state.view==="live"||state.view==="camera")act("end");else act("desktop");
});
function resize(){if(capture)return;const mobile=innerWidth<=680;const scale=Math.max(.2,Math.min(1,(innerWidth-(mobile?24:335))/390,(innerHeight-(mobile?120:56))/844));const shell=$(".shell");shell.style.width=390*scale+"px";shell.style.height=844*scale+"px";phone.style.transform="scale("+scale+")";}
addEventListener("resize",resize);resize();seek(0);
window.chatScene={seek,ready:Promise.all([frameReady,...Object.values(assets).map(src=>{const i=new Image();i.src=src;return i.decode();})])};
})();
