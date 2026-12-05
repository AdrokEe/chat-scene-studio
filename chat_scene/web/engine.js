"use strict";
const {scene,assets} = JSON.parse(document.querySelector("#config").textContent);
const byId = items => new Map(items.map(item => [item.id,item]));
const messages = byId(scene.messages), programs = byId(scene.programs);
const $ = sel => document.querySelector(sel);
const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const attr = (op,id="") => `data-op="${op}" data-id="${esc(id)}"`;
const icons={voice:"M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4",back:"m15 4-8 8 8 8", next:"m9 5 7 7-7 7", persons:"M2 20q0-6 6-6t6 6M8 4a4 4 0 1 0 .1 0Zm8 1q6 1 2 7m-2 3q5 0 6 5", chat:"M3 4h18v13h-9l-6 4v-4H3z", face:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 14q5 6 10 0M8 9h.1M16 9h.1",plus:"M12 4v16M4 12h16",trans:"M2 5h12M8 2v3M4 8q2 4 8 7M12 6q-1 5-9 10M13 21l4-11 5 11m-7-3h5",copy:"M8 8h12v13H8zM16 5V3H4v14h1",reply:"M10 5 3 11l7 6v-4q6-1 11 5-1-10-11-9z",pin:"M19 9c0 5-7 12-7 12S5 14 5 9a7 7 0 1 1 14 0Z",heart:"M20 5c-3-3-6-1-8 1C9 2 5 2 3 6s0 7 9 14c9-7 12-11 8-15z", grid:"M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z",check:"m4 12 5 5L20 6"};
const icon=(n,sm=false)=>`<svg aria-hidden="true" class="ico ${sm?"sm":""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[n]}"/></svg>`;
function avatar(id){const p=scene.people[id];return `<span class="avatar ${p.color}">${p.avatar?`<img alt="" src="${assets[p.avatar]}">`:esc([...p.name][0])}</span>`}
function fresh(){return {stack:["chat"],rows:scene.initial.map(id=>messages.get(id)),translated:new Set(),likes:new Set(),confirmed:new Set(),person:null,app:null,post:null,postMenu:null,comments:new Map(),notice:null,held:null,editing:false,draft:"",ime:null,screenAt:-99,noticeAt:-99,insertAt:-99}}
function apply(s,e){
 const id=e.message;const push=p=>{s.stack.push(p);s.screenAt=e.at};
 switch(e.op){
 case "message":case "notify":
   if(!s.rows.some(x=>x.id===id))s.rows.push(messages.get(id));
   s.insertAt=e.at;if(e.op==="notify"){s.notice=id;s.noticeAt=e.at}break;
 case "hold":s.held=id;break;
 case "translate":s.translationAt=e.at;s.lastTranslation=id;s.translated.add(id);s.held=null;break;
 case "compose":s.editing=true;s.composeAt=e.at;s.held=null;break;
 case "type":s.ime=e;break;
 case "emojiTray":s.editing=true;s.emojiOpen=!s.emojiOpen;break;
 case "insertEmoji":s.draft+=e.message;s.emojiOpen=false;s.editing=true;break;
 case "send":{
   s.emojiOpen=false;
   const text=(s.ime?s.ime.parts.map(p=>p.text).join(""):s.draft).trim();
   if(text)s.rows.push({from:scene.me,text});
   s.draft="";s.editing=false;s.ime=null;s.insertAt=e.at;s.sentAt=e.at;break;}
 case "inbox":case "members":s.held=null;s.editing=false;s.emojiOpen=false;push(e.op);break;
 case "profile":s.person=e.person;s.held=null;s.editing=false;push("profile");break;
 case "moments":push("moments");break;
 case "postDetail":s.post=e.post;s.postMenu=null;push("detail");break;
 case "postMenu":s.postMenu=s.postMenu===e.post?null:e.post;break;
 case "comment":s.comments.set(e.post,[...(s.comments.get(e.post)||[]),{from:scene.me,text:e.text}]);s.postMenu=null;break;
 case "like":s.postMenu=null;if(s.likes.has(e.post))s.likes.delete(e.post);else s.likes.add(e.post);break;
 case "openNotice":s.notice=null;s.stack=["chat"];s.screenAt=e.at;break;
 case "mini":s.app=e.program;push("mini");break;
 case "confirm":s.confirmed.add(s.app);break;
 case "back":s.postMenu=null;if(s.stack.length>1){s.stack.pop();s.screenAt=e.at}break;
 }
}
function stateAt(t){
 const s=fresh();
 for(const e of scene.timeline){
  if(e.at>t)break;
  if(e.op!=="swipeBack"){apply(s,e);continue}
  if(t<e.at+e.duration){s.swipe=e;break}
  if(e.outcome==="return")apply(s,{op:"back",at:-99});
 }
 return s;
}
function typeView(s,t){
 if(!s.ime)return {text:s.draft,candidate:"",key:""};
 const e=s.ime;
 const units=e.parts.reduce((n,p)=>n+p.pinyin.length+2,0);
 let pos=Math.floor(Math.max(0,Math.min(1,(t-e.at)/e.duration))*units),done="";
 for(const p of e.parts){
  const span=p.pinyin.length+2;
  if(pos<span-1)return {text:done+p.pinyin.slice(0,pos),candidate:p.text,key:p.pinyin[pos-1]||""};
  done+=p.text;if(pos<span)return {text:done,candidate:"",key:""};pos-=span;
 }
 return {text:done,candidate:"",key:""};
}
function nav(title,sub="",end=""){return `<header class="bar"><button ${attr("back")} aria-label="返回">${icon("back")}</button><div><strong>${esc(title)}</strong>${sub?`<small>${esc(sub)}</small>`:""}</div>${end}</header>`}
function card(m){const a=programs.get(m.program);return `<button class="card" ${attr("mini",a.id)}><small>${icon("grid",true)}　${esc(a.name)}</small><section><strong>${esc(a.title)}</strong><em>${esc(a.subtitle)}　${esc(a.value)}</em></section><footer>小程序</footer></button>`}
function line(s,m,i,t){
 const mine=m.from===scene.me;let body;
 if(m.image)body=`<img class="chat-photo" alt="群聊图片" src="${assets[m.image]}">`;
 else if(m.program)body=card(m);
 else {
  const tr=s.translated.has(m.id)?`<div class="translation" style="opacity:${s.lastTranslation===m.id?ease((t-s.translationAt)/.22):1}"><span>${esc(m.translation)}</span><small>${icon("trans",true)}　剧本译文</small></div>`:"";
  body=m.translation?`<button class="bubble ${s.held===m.id?"focus":""}" ${attr("hold",m.id)}>${esc(m.text)}</button>${tr}`:`<div class="bubble">${esc(m.text)}</div>`;
 }
 const k=i===s.rows.length-1?ease((t-s.insertAt)/.23):1;
 const follows=i>0&&!m.timeLabel&&s.rows[i-1].from===m.from;
 const name=!mine&&!scene.peer?`<div class="by">${esc(scene.people[m.from].name)}</div>`:"";
 return `${m.timeLabel?`<div class="date stamp">${esc(m.timeLabel)}</div>`:""}<div class="line ${mine?"mine":""} ${follows?"continuation":""}" style="opacity:${k};transform:translateY(${(1-k)*7}px)"><button aria-label="查看${esc(scene.people[m.from].name)}的资料" ${attr("profile",m.from)}>${avatar(m.from)}</button><div class="message-body">${name}${body}</div></div>`;
}
function keys(v){
 const rows=["qwertyuiop","asdfghjkl","⇧zxcvbnm⌫"];
 return `<div class="keyboard" style="height:254px"><div class="candidates"><b>${esc(v.candidate||"，")}</b><small>简体拼音</small></div>`+rows.map(r=>`<div class="keyrow">${[...r].map(k=>`<span class="key ${"⇧⌫".includes(k)?"mod":""} ${v.key===k?"hit":""}">${k}</span>`).join("")}</div>`).join("")+`<div class="keyrow"><span class="key mod">123</span><span class="key">，</span><span class="key space">空格</span><span class="key">。</span><span class="key mod">↵</span></div></div>`;
}
function chatHeader(members){
 const group=!scene.peer;
 const name=group?scene.group:scene.people[scene.peer].name;
 const count=group?`<span class="head-count" aria-label="${members.length} 名成员">${members.length} 人</span>`:"";
 return `<header class="bar chat-head"><button class="inbox-link" ${attr("inbox")} aria-label="返回会话列表">${icon("back")}会话</button><div class="head-title"><strong>${esc(name)}</strong>${count}</div><button class="members-link" ${attr("members")} aria-label="查看会话成员">${icon("persons")}</button></header>`;
}
function inbox(s){
 const last=s.rows.at(-1);
 const title=scene.peer?scene.people[scene.peer].name:scene.group;
 const preview=last?(last.text|| (last.image?"[图片]":"[小程序]")):"";
 return nav("会话")+ `<div class="grouped"><button class="conversation-row" ${attr("back")}>${icon("chat")}<span><strong>${esc(title)}</strong><small>${esc(preview)}</small></span>${icon("next",true)}</button></div>`;
}
function members(){
 return nav("会话成员")+ `<div class="scroll"><div class="grouped">${Object.entries(scene.people).map(([id,p])=>`<button class="row" ${attr("profile",id)}>${avatar(id)}<span>${esc(p.name)}</span><small>${id===scene.me?"我":""}</small>${icon("next",true)}</button>`).join("")}</div></div>`;
}
function composer(s,v){
 const field=s.editing
  ? (mode==="manual"?`<input id="draft" class="field" aria-label="输入消息" value="${esc(s.draft)}">`:`<div class="field">${esc(v.text)}<i class="cursor"></i></div>`)
  : `<button class="field empty" ${attr("compose")} aria-label="输入消息"></button>`;
 const send=s.editing?`<button class="send" ${attr("send")} ${v.text.trim()?"":"disabled"}>发送</button>`:"";
 return `<div class="composer ${s.editing?"editing":""}"><span class="sound-mark" aria-hidden="true">${icon("voice")}</span><div class="entry-field">${field}</div><button class="face-tool" ${attr("emojiTray")} aria-label="选择表情">${icon("face")}</button><div class="compose-action">${send}<span class="add-mark" aria-hidden="true">${icon("plus")}</span></div></div>${s.emojiOpen?`<div class="emoji-tray">${["🙂","👋","📷","⛴️","👍"].map(x=>`<button ${attr("insertEmoji",x)}>${x}</button>`).join("")}</div>`:""}`;
}
function chat(s,t){
 const v=typeView(s,t),members=Object.keys(scene.people);
 const opening=ease((t-(s.composeAt??-1))/.24);
 const closing=s.sentAt===undefined?0:1-ease((t-s.sentAt)/.22);
 const fraction=mode==="manual"?Number(s.editing):s.editing?opening:closing;
 const keyboard=fraction>0&&!s.emojiOpen&&(mode!=="manual"||!matchMedia("(pointer:coarse)").matches);
 const keyboardBlock=keyboard?'<div style="height:'+Math.round(254*fraction)+'px;flex:none;overflow:hidden">'+keys(v)+'</div>':"";
 return `${chatHeader(members)}<div class="log">${s.rows[0]?.timeLabel?"":`<div class="date">今天　${esc(scene.time)}</div>`}${s.rows.map((m,i)=>line(s,m,i,t)).join("")}</div>${composer(s,v)}${keyboardBlock}`+(s.held?`<div class="menu"><span>${icon("copy")}复制</span><button ${attr("translate",s.held)}>${icon("trans")}翻译</button><span>${icon("reply")}引用</span></div>`:"");
}
function profile(s){
 const p=scene.people[s.person], posts=scene.posts.filter(post=>post.from===s.person);
 const thumbs=posts.filter(post=>post.image).slice(0,3).map(post=>`<img alt="" src="${assets[post.image]}">`).join("");
 return nav("成员资料")+`<div class="scroll"><div class="identity"><div class="idhead">${avatar(s.person)}<div><h2>${esc(p.name)}</h2><div class="muted">${p.nickname?esc(p.nickname)+" · ":""}@${esc(p.handle)}</div></div></div><p>${esc(p.bio)}</p></div><div class="grouped"><div class="row">所在地区<small>${esc(p.region)}</small></div>${p.tags?.length?`<div class="row">标签<small>${p.tags.map(esc).join("　")}</small></div>`:""}${scene.peer?"":`<div class="row">共同群聊<small>${esc(scene.group)}</small></div>`}</div><div class="grouped"><button class="row album-link" ${attr("moments")}>朋友圈<span class="end">${thumbs}</span>${icon("next",true)}</button></div></div>`;
}
function postActions(s,p){
 const liked=s.likes.has(p.id);
 const menu=s.postMenu===p.id?`<div class="post-actions"><button ${attr("like",p.id)}>${icon("heart",true)} ${liked?"取消赞":"赞"}</button><button ${attr("writeComment",p.id)}>${icon("chat",true)} 评论</button></div>`:"";
 return `<footer><span>${p.location?icon("pin",true)+" "+esc(p.location):""}</span><span class="reaction">${liked?"已赞":""}</span>${menu}<button ${attr("postMenu",p.id)} aria-label="动态操作">•••</button></footer>`;
}
function moments(s){
 const person=scene.people[s.person], posts=scene.posts.filter(p=>p.from===s.person);
 const cover=person.cover?`<img src="${assets[person.cover]}" alt="">`:"";
 const album=[...posts.filter(p=>p.pinned),...posts.filter(p=>!p.pinned)];
 return nav("朋友圈",person.name)+`<div class="scroll"><div class="album-cover">${cover}<div>${avatar(s.person)}<strong>${esc(person.name)}</strong></div></div><p class="album-bio">${esc(person.bio)}</p>${album.map(p=>`<article class="album-row"><button class="entry" ${attr("postDetail",p.id)}><span class="album-date">${p.pinned?"置顶 · ":""}${esc(p.time)}</span><span class="excerpt">${esc(p.text)}</span>${p.image?`<img src="${assets[p.image]}" alt="打开图文动态">`:""}</button>${postActions(s,p)}</article>`).join("")||'<div class="emptyState">暂无动态</div>'}${person.visibility?`<p class="audience">可见范围 · ${esc(person.visibility)}</p>`:""}</div>`;
}
function detail(s){
 const p=scene.posts.find(item=>item.id===s.post);
 const comments=[...(p.comments||[]),...(s.comments.get(p.id)||[])];
 return nav("动态详情")+`<div class="scroll"><article class="post"><header>${avatar(p.from)}<div><h3>${esc(scene.people[p.from].name)}</h3><span class="muted">${esc(p.time)}</span></div></header><p>${esc(p.text)}</p>${p.image?`<img class="wide" src="${assets[p.image]}" alt="动态配图">`:""}${postActions(s,p)}</article><div class="discussion">${s.likes.has(p.id)?`<div class="liked-by">${icon("heart",true)} ${esc(scene.people[scene.me].name)}</div>`:""}${comments.map(c=>`<div class="comment">${avatar(c.from)}<div><b>${esc(scene.people[c.from].name)}</b><p>${esc(c.text)}</p></div></div>`).join("")}</div></div><form class="comment-form" data-post="${esc(p.id)}"><input autocomplete="off" maxlength="4000" placeholder="写评论…" aria-label="评论"><button type="submit">发送</button></form>`;
}
function mini(s){const a=programs.get(s.app),ok=s.confirmed.has(a.id);return nav(a.name,"小程序",'<span class="cap">···　○</span>')+`<div class="scroll"><div class="minihero"><small>${esc(a.subtitle)}</small><h2>${esc(a.title)}</h2><b>${esc(a.value)}</b></div><div class="grouped">${a.fields.map(f=>`<div class="row">${esc(f.label)}<small>${esc(f.value)}</small></div>`).join("")}</div><button class="primary" ${attr("confirm")}>${ok?icon("check",true)+"　"+esc(a.success):esc(a.button)}</button>${ok?`<div class="note">${esc(a.note)}</div>`:""}</div>`}
function notice(s,t){const m=messages.get(s.notice);let label=m.program?"[小程序] "+programs.get(m.program).name:m.image?"[图片]":m.text;return `<button class="notice" ${attr("openNotice")} style="transform:translateY(${-96*(1-ease((t-s.noticeAt)/.3))}px)">${avatar(m.from)}<span><strong>${esc(scene.group)}</strong><small>现在</small><p>${esc(scene.people[m.from].name)}：${esc(label)}</p></span></button>`}
const ease=x=>1-(1-Math.min(1,Math.max(x,0)))**3;
let mode="timeline",now=0,playing=false,stamp=0,manualState=null,notifyTimer;
const format=t=>`${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,"0")}`;
function screen(s,t){
 const view=s.stack.at(-1),el=document.createElement("section");el.className="page";
 el.dataset.key=JSON.stringify([view,...(view==="detail"?[s.post]:view==="moments"||view==="profile"?[s.person]:view==="mini"?[s.app]:[])]);
 el.innerHTML=({chat,profile,moments,detail,mini,inbox,members})[view](s,t)+(s.notice?notice(s,t):"");
 return el;
}
function layout(el,reset){
 if(mode==="manual"){
  const scroller=el.querySelector(".scroll"), form=el.querySelector(".comment-form");
  if(scroller)scroller.scrollTop=scrollMemory.get(el.dataset.key)||0;
  if(form)form.querySelector("input").value=commentDrafts.get(form.dataset.post)||"";
 }
 const log=el.querySelector(".log");
 if(log)log.scrollTop=reset===undefined?log.scrollHeight:reset;
 if(!el.querySelector(".menu"))return;
 const b=el.querySelector(".focus"),m=el.querySelector(".menu");
 if(b){
  const origin=el.getBoundingClientRect(),target=b.getBoundingClientRect(),scale=origin.width/390;
  const top=(target.top-origin.top)/scale-m.offsetHeight-7;
  m.style.top=Math.max(60,top)+"px";
  m.style.left=Math.max(12,Math.min(390-m.offsetWidth-12,(target.left-origin.left)/scale))+"px";
 }
}
const labels={message:"群消息",hold:"长按消息",translate:"查看译文",compose:"输入回复",type:"拼音输入",send:"发送消息",profile:"查看成员资料",moments:"个人相册",postDetail:"动态详情",postMenu:"动态操作",comment:"发表评论",like:"点赞",notify:"消息弹窗",openNotice:"返回群聊",swipeBack:"侧滑返回",mini:"打开小程序",confirm:"确认操作",back:"返回"};
const stage=$("#stage");
const scrollMemory=new Map(), commentDrafts=new Map();
stage.addEventListener("scroll",e=>{
 if(mode==="manual"&&e.target.matches?.(".scroll")&&!e.target.closest("[inert]"))scrollMemory.set(e.target.closest(".page").dataset.key,e.target.scrollTop);
},true);
let drag=null,blockClickUntil=0;
function reveal(under,front,p){
 under.style.transform=`translateX(${-65*(1-p)}px)`;
 under.style.filter=`brightness(${.91+.09*p})`;
 front.style.transform=`translateX(${390*p}px)`;
 front.style.boxShadow="-5px 0 18px #152a451d";
}
function mountPrevious(s,t,front){
 const under=screen({...s,stack:s.stack.slice(0,-1),postMenu:null},t);
 under.inert=true;
 stage.prepend(under);layout(under);
 return under;
}
function showSwipe(s,t,e,front){
 const u=Math.min(1,(t-e.at)/e.duration),release=.66;
 const peak=e.outcome==="cancel"?.23:.55;
 const finish=e.outcome==="cancel"?0:1;
 const p=u<release?peak*(1-Math.cos(Math.PI*u/release))/2:peak+(finish-peak)*ease((u-release)/(1-release));
 reveal(mountPrevious(s,t,front),front,p);
 const mark=$("#touch"),show=u<release;
 Object.assign(mark.style,{display:show?"block":"none",left:(7+p*363)+"px",top:"390px",width:"22px",height:"22px",opacity:".9"});
}
function finishDrag(commit){
 const d=drag;if(!d||d.settling)return;
 if(!d.front){drag=null;return}
 d.settling=true;
 const finish=commit?1:0;
 const duration=matchMedia("(prefers-reduced-motion: reduce)").matches?0:185;
 d.front.style.transition=d.under.style.transition=`transform ${duration}ms ease-out, filter ${duration}ms ease-out`;
 reveal(d.under,d.front,finish);
 blockClickUntil=performance.now()+duration+80;
 setTimeout(()=>{
  if(drag!==d)return;
  drag=null;
  if(mode!=="manual")return;
  if(commit)apply(manualState,{op:"back",at:now-1});
  draw(now,true);
 },duration);
}
stage.addEventListener("pointerdown",e=>{
 if(drag||!e.isPrimary||e.button!==0)return;
 const bounds=$("#phone").getBoundingClientRect(),scale=bounds.width/390;
 if((e.clientX-bounds.left)/scale>26)return;
 const s=mode==="manual"?manualState:stateAt(now);
 if(s.stack.length<2||e.target.closest("input,textarea"))return;
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,scale,lastX:e.clientX,lastAt:e.timeStamp,velocity:0,p:0};
});
stage.addEventListener("pointermove",e=>{
 const d=drag;if(!d||d.id!==e.pointerId||d.settling)return;
 const dx=(e.clientX-d.x)/d.scale,dy=(e.clientY-d.y)/d.scale;
 if(!d.front){
  if(Math.abs(dy)>8&&Math.abs(dy)>dx){drag=null;return}
  if(dx<7)return;
  if(mode!=="manual")beginManual(false);
  clearTimeout(heldTimer);
  stage.setPointerCapture(e.pointerId);
  window.getSelection()?.removeAllRanges();
  d.front=stage.lastElementChild;
  d.under=mountPrevious(manualState,now,d.front);
 }
 const dt=e.timeStamp-d.lastAt;
 if(dt>0)d.velocity=(e.clientX-d.lastX)/(dt*d.scale);
 d.lastX=e.clientX;d.lastAt=e.timeStamp;
 d.p=Math.min(1,Math.max(0,dx/390));
 reveal(d.under,d.front,d.p);
});
stage.addEventListener("pointerup",e=>{
 if(!drag||drag.id!==e.pointerId)return;
 const fling=drag.p>.07&&e.timeStamp-drag.lastAt<90&&drag.velocity>.55;
 finishDrag(drag.p>=.35||fling);
});
stage.addEventListener("pointercancel",()=>finishDrag(false));
stage.addEventListener("lostpointercapture",e=>{if(e.target===stage)finishDrag(false)});
window.addEventListener("blur",()=>finishDrag(false));
stage.addEventListener("click",e=>{if(performance.now()<blockClickUntil){e.preventDefault();e.stopImmediatePropagation()}},true);
function draw(t,manualLayout=false){
 now=t;const s=mode==="manual"?manualState:stateAt(t),stage=$("#stage");
 const oldLog=manualLayout?stage.querySelector(".log"):null;
 const keep=oldLog&&oldLog.scrollHeight-oldLog.scrollTop-oldLog.clientHeight>15?oldLog.scrollTop:undefined;
 const el=screen(s,t);stage.replaceChildren(el);layout(el,keep);
 const age=t-s.screenAt;
 if(!s.swipe&&mode!=="manual"&&age>=0&&age<.26){
  const old=screen(stateAt(s.screenAt-.001),s.screenAt-.001);stage.prepend(old);layout(old);
  const k=ease(age/.26);const back=scene.timeline.find(e=>e.at===s.screenAt)?.op==="back";
  if(back){stage.append(old);old.style.transform=`translateX(${k*390}px)`;el.style.transform=`translateX(${-52*(1-k)}px)`}
  else{el.style.transform=`translateX(${390*(1-k)}px)`;old.style.transform=`translateX(${-52*k}px)`}
 }
 const touch=$("#touch");touch.style.display="none";
 if(s.swipe&&mode!=="manual")showSwipe(s,t,s.swipe,el);
 else if(mode!=="manual"){
  const next=scene.timeline.find(e=>e.at>t);
  if(next){
   const length=next.op==="hold"?.52:.24,u=1-(next.at-t)/length;
   if(u>=0){
    const target=[...el.querySelectorAll("[data-op]")].findLast(n=>n.dataset.op===next.op&&(!n.dataset.id||n.dataset.id===(next.message||next.person||next.post||next.program)));
    if(target){
     const r=target.getBoundingClientRect(),p=$("#phone").getBoundingClientRect(),scale=p.width/390;
     const size=13+16*ease(u);Object.assign(touch.style,{display:"block",left:(r.left+r.width/2-p.left)/scale+"px",top:(r.top+r.height/2-p.top)/scale+"px",width:size+"px",height:size+"px",opacity:String(Math.min(1,u*8))});
    }
   }
  }
 }
 $("#scrub").value=t;$("#counter").textContent=mode==="manual"?"自由操作中":`${format(t)} / ${format(scene.duration)}`;
 const active=[...$("#chapters").children].filter(b=>+b.dataset.time<=t).at(-1);
 for(const b of $("#chapters").children)b.classList.toggle("current",mode!=="manual"&&b===active);
}
function stop(){playing=false;$("#play").textContent="播放"}
function seek(t){stop();clearTimeout(notifyTimer);drag=null;mode="timeline";$("#manual").classList.remove("on");draw(Math.min(scene.duration,Math.max(0,t)))}
function tick(ts){if(!playing)return;const t=Math.min(scene.duration,(ts-stamp)/1000);draw(t);if(t>=scene.duration)stop();else requestAnimationFrame(tick)}
$("#play").onclick=()=>{if(playing){stop();return}seek(mode==="manual"||now>=scene.duration?0:now);playing=true;stamp=performance.now()-now*1000;$("#play").textContent="暂停";requestAnimationFrame(tick)};
$("#scrub").max=scene.duration;$("#scrub").oninput=e=>seek(+e.target.value);
function beginManual(paint=true){
 stop();clearTimeout(notifyTimer);scrollMemory.clear();commentDrafts.clear();manualState=stateAt(now);
 if(manualState.ime){manualState.draft=typeView(manualState,now).text;manualState.ime=null}
 if(now===0){const first=scene.timeline.find(e=>e.op==="message");if(first)apply(manualState,first)}
 mode="manual";$("#manual").classList.add("on");if(paint)draw(now+1);
}
$("#manual").onclick=()=>{if(mode==="manual")seek(0);else beginManual()};
let heldTimer=null,holdUsed=false;
function interact(op,id){
 if(mode!=="manual")beginManual();
 const s=manualState;if(op==="send"&&!s.draft.trim())return;
 if(op==="writeComment"){
  if(s.stack.at(-1)!=="detail")apply(s,{op:"postDetail",post:id,at:now-1});
  s.postMenu=null;draw(now,true);$(".comment-form input")?.focus();return;
 }
 const before=s.stack.at(-1);
 const e={op,at:now-1,message:id,person:id,program:id,post:id};apply(s,e);
 if(op==="moments"){
  const incoming=scene.timeline.find(x=>x.op==="notify"&&!s.rows.some(m=>m.id===x.message));
  if(incoming){clearTimeout(notifyTimer);notifyTimer=setTimeout(()=>{if(mode==="manual"){apply(s,{...incoming,at:now-1});if(!drag?.front)draw(now,true)}},2600)}
 }
 draw(now,true);
 if(before!==s.stack.at(-1)&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
  stage.lastElementChild.animate([{transform:op==="back"?"translateX(-36px)":"translateX(45px)",opacity:.8},{transform:"translateX(0)",opacity:1}],{duration:180,easing:"ease-out"});
 }
 if(op==="compose"||op==="insertEmoji")$("#draft")?.focus();
}
$("#stage").addEventListener("pointerdown",e=>{clearTimeout(heldTimer);holdUsed=false;const b=e.target.closest('[data-op="hold"]');if(b)heldTimer=setTimeout(()=>{holdUsed=true;interact("hold",b.dataset.id)},480)});
for(const ev of ["pointerup","pointercancel","pointerleave"])$("#stage").addEventListener(ev,()=>clearTimeout(heldTimer));
$("#stage").addEventListener("contextmenu",e=>{const b=e.target.closest('[data-op="hold"]');if(b){e.preventDefault();clearTimeout(heldTimer);interact("hold",b.dataset.id)}});
$("#stage").addEventListener("click",e=>{if(holdUsed){holdUsed=false;return}const b=e.target.closest("[data-op]");if(b&&(b.dataset.op!=="hold"||e.detail===0))interact(b.dataset.op,b.dataset.id)});
$("#stage").addEventListener("submit",e=>{
 e.preventDefault();
 const form=e.target.closest(".comment-form");if(!form)return;
 const text=form.querySelector("input").value.trim();if(!text)return;
 if(mode!=="manual")beginManual();
 commentDrafts.delete(form.dataset.post);
 apply(manualState,{op:"comment",post:form.dataset.post,text,at:now-1});draw(now,true);
});
$("#stage").addEventListener("input",e=>{if(e.target.matches(".comment-form input"))commentDrafts.set(e.target.form.dataset.post,e.target.value);if(e.target.id==="draft"){manualState.draft=e.target.value;$(".send").disabled=!e.target.value.trim()}});
$("#stage").addEventListener("keydown",e=>{if(e.target.id==="draft"&&e.key==="Enter"&&!e.isComposing)interact("send","")});
$("#title").textContent=scene.title;document.title=scene.title+" · Chat Scene Studio";$("#clock").textContent=scene.time;
for(const e of scene.timeline.filter(e=>["hold","compose","profile","moments","postDetail","notify","mini","swipeBack"].includes(e.op))){
 const b=document.createElement("button");b.dataset.time=e.at;b.innerHTML=`${e.op==="swipeBack"&&e.outcome==="cancel"?"短滑回弹":labels[e.op]} <time>${format(e.at)}</time>`;b.onclick=()=>seek(e.at+.32);$("#chapters").append(b);
}
const capture=new URLSearchParams(location.search).has("capture");
document.body.classList.toggle("capture",capture);
function resize(){if(capture)return;const mobile=innerWidth<=680,scale=Math.min(1,(innerWidth-(mobile?24:335))/390,(innerHeight-(mobile?120:56))/844);const box=$(".shell");box.style.width=390*scale+"px";box.style.height=844*scale+"px";$("#phone").style.transform=`scale(${scale})`}
addEventListener("resize",resize);resize();seek(0);
window.chatScene={seek,ready:Promise.all(Object.values(assets).map(src=>{const i=new Image();i.src=src;return i.decode()}))};
