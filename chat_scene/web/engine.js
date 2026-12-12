"use strict";
const {scene,assets,sound} = JSON.parse(document.querySelector("#config").textContent);
const audio=sceneAudio(sound);
const byId = items => new Map(items.map(item => [item.id,item]));
const messages = byId(scene.messages), programs = byId(scene.programs);
const $ = sel => document.querySelector(sel);
const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
const attr = (op,id="") => `data-op="${op}" data-id="${esc(id)}"`;
const icons={upDouble:"m6 13 6-6 6 6m-12 5 6-6 6 6",mute:"M10.5 3.5a1.5 1.5 0 0 1 3 0 6.5 6.5 0 0 1 5 6.5v4m.8 3.5L21 19H4l2-3V10c0-.6.1-1.1.2-1.7M10 21q2 2 4 0M2 2l20 20",mic:"M8.5 5a3.5 3.5 0 0 1 7 0v7a3.5 3.5 0 0 1-7 0ZM5.5 11v1a6.5 6.5 0 0 0 13 0v-1M12 19v3",speaker:"M5.5 12l3-3v6zM12 7q4 5 0 10M15.5 4q6 8 0 16",camera:"M2 7h5l2-3h6l2 3h5v13H2zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z",photo:"M2 3h20v18H2zM2 17l7-7 5 5 3-3 5 5",video:"M2 5h13v14H2zM15 10l7-4v12l-7-4",voice:"M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4",back:"m15 4-8 8 8 8", next:"m9 5 7 7-7 7", persons:"M2 20q0-6 6-6t6 6M8 4a4 4 0 1 0 .1 0Zm8 1q6 1 2 7m-2 3q5 0 6 5", chat:"M3 4h18v13h-9l-6 4v-4H3z", face:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 14q5 6 10 0M8 9h.1M16 9h.1",plus:"M12 4v16M4 12h16",trans:"M2 5h12M8 2v3M4 8q2 4 8 7M12 6q-1 5-9 10M13 21l4-11 5 11m-7-3h5",copy:"M8 8h12v13H8zM16 5V3H4v14h1",reply:"M10 5 3 11l7 6v-4q6-1 11 5-1-10-11-9z",pin:"M19 9c0 5-7 12-7 12S5 14 5 9a7 7 0 1 1 14 0Z",heart:"M20 5c-3-3-6-1-8 1C9 2 5 2 3 6s0 7 9 14c9-7 12-11 8-15z", grid:"M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z",check:"m4 12 5 5L20 6"};
const icon=(n,sm=false)=>`<svg aria-hidden="true" class="ico ${sm?"sm":""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[n]}"/></svg>`;
const dots = '<svg aria-hidden="true" viewBox="0 0 22 12" width="20" height="12" fill="currentColor"><circle cx="3" cy="6" r="1.65"/><circle cx="11" cy="6" r="1.65"/><circle cx="19" cy="6" r="1.65"/></svg>';
function avatar(id){const p=scene.people[id];return `<span class="avatar ${p.color}">${p.avatar?`<img alt="" src="${assets[p.avatar]}">`:esc([...p.name][0])}</span>`}
function fresh(){const s={inbox:initialInbox(),chatCounters:{memberCount:scene.memberCount??chatMembers.length,newMessages:scene.newMessages||0},stack:[scene.startScreen||"chat"],rows:scene.initial.map(id=>messages.get(id)),translated:new Set(),likes:new Set(),confirmed:new Set(),person:null,app:null,post:null,postMenu:null,comments:new Map(),notice:null,held:null,editing:false,draft:"",ime:null,screenAt:-99,noticeAt:-99,insertAt:-99};
 if(s.stack[0]==="chat")enterCurrent(s);return s;
}
function enterCurrent(s){const id=currentThreadId();readThread(s,id);s.draft=s.inbox.rows[id]?.draftText||"";s.editing=false;s.ime=null}
function apply(s,e){
 const previousThread=activeThreadId(s);
 const id=e.thread??e.message;const push=p=>{s.stack.push(p);s.screenAt=e.at};
 switch(e.op){
 case "setOtherUnread":setOtherUnread(s,e.value);break;
 case "setChatState":chatPatch(s,e.patch);break;
 case "setThreadState":threadPatch(s,e.thread,e.patch);break;
 case "readThread":readThread(s,e.thread);break;
 case "setTabBadge":setTabBadge(s,e.tab,e.value);break;
 case "messagePerson":s.editing=false;s.emojiOpen=false;if(scene.peer===e.person){s.stack=["chat"];enterCurrent(s)}else{(s.privateRows??=new Map());if(!s.privateRows.has(e.person))s.privateRows.set(e.person,[]);s.recipient=e.person;push("privateChat");const id=activeThreadId(s);readThread(s,id);s.draft=s.inbox.rows[id]?.draftText||""}break;
 case "message":case "notify":
   s.anchorTranslation=null;
   if(!s.rows.some(x=>x.id===id)){
    const m=messages.get(id), row=s.inbox.rows[currentThreadId()];
    s.rows.push(m);
    if(row){row.preview=messagePreview(m);row.time=scene.time;
     if(s.stack.at(-1)!=="chat"&&m.from!==scene.me)row.unread=Math.min(99999,row.unread+1)}
   }
   s.insertAt=e.at;if(e.op==="notify"){s.notice=id;s.noticeAt=e.at}break;
 case "hold":s.held=id;break;
 case "translate":s.anchorTranslation=id;s.translationAt=e.at;s.lastTranslation=id;s.translated.add(id);s.held=null;break;
 case "compose":s.anchorTranslation=null;s.editing=true;s.composeAt=e.at;s.held=null;break;
 case "type":s.ime=e;break;
 case "emojiTray":s.editing=true;s.emojiOpen=!s.emojiOpen;break;
 case "insertEmoji":s.draft+=e.message;s.emojiOpen=false;s.editing=true;break;
 case "send":{
   s.emojiOpen=false;
   const text=(s.ime?s.ime.parts.map(p=>p.text).join(""):s.draft).trim();
   if(text){
     const view=s.stack.at(-1);
     const rows=view==="archivedChat"?s.archives.get(s.entry.id):view==="privateChat"?s.privateRows.get(s.recipient):s.rows;
     rows.push({from:scene.me,text});
     const row=s.inbox.rows[activeThreadId(s)];
     if(row){row.preview=text;row.time=scene.time;row.draftText=""}
   }
   s.draft="";s.editing=false;s.ime=null;s.insertAt=e.at;s.sentAt=e.at;break;}
 case "jumpNew":s.chatCounters.newMessages=0;break;
 case "inbox":case "contacts":case "discover":case "account":{
   recordDraft(s);s.held=null;s.editing=false;s.emojiOpen=false;
   if(e.op!=="inbox")setTabBadge(s,e.op,0);
   if(s.stack.at(-1)==="chat"&&(s.stack.at(-2) in homeTabs))s.stack.pop();
   if(s.stack.at(-1) in homeTabs){s.stack[s.stack.length-1]=e.op;s.screenAt=-99}else push(e.op);
   break;}
 case "openChat":
   enterCurrent(s);
   if(s.stack.at(-2)==="chat"){s.stack.pop();s.screenAt=e.at}else push("chat");break;
 case "collection":s.collection=id;push("collection");break;
 case "openThread":{
   const row=threads(s).find(r=>r.id===id);
   if(!row)break;
   readThread(s,id);s.archives??=new Map();
   const previous=s.archives.get(id);
   s.entry={...row,historyPreview:previous?.length?s.entryHistory?.get(id):s.inbox.rows[id].preview};
   (s.entryHistory??=new Map()).set(id,s.entry.historyPreview);
   if(!s.archives.has(id))s.archives.set(id,[]);
   s.held=null;s.editing=false;s.emojiOpen=false;s.draft=s.inbox.rows[id].draftText;
   push("archivedChat");break;}
 case "feed":case "members":s.held=null;s.editing=false;s.emojiOpen=false;push(e.op);break;
 case "profile":s.person=e.person;s.held=null;s.editing=false;push("profile");break;
 case "moments":push("moments");break;
 case "postDetail":s.post=e.post;s.postMenu=null;push("detail");break;
 case "postMenu":s.postMenu=s.postMenu===e.post?null:e.post;break;
 case "comment":s.comments.set(e.post,[...(s.comments.get(e.post)||[]),{from:scene.me,text:e.text}]);s.postMenu=null;break;
 case "like":s.postMenu=null;if(s.likes.has(e.post))s.likes.delete(e.post);else s.likes.add(e.post);break;
 case "openNotice":recordDraft(s);enterCurrent(s);s.notice=null;s.stack=["chat"];s.screenAt=e.at;break;
 case "mini":s.app=e.program;push("mini");break;
 case "confirm":s.confirmed.add(s.app);break;
 case "back":
   recordDraft(s);
   if(activeThreadId(s)){s.draft="";s.editing=false;s.emojiOpen=false}
   s.postMenu=null;if(s.stack.length>1){s.stack.pop();s.screenAt=e.at}break;
 }
 const visible=activeThreadId(s);
 if(visible&&visible!==previousThread){readThread(s,visible);s.draft=s.inbox.rows[visible].draftText}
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
const emojiImages=Object.entries(scene.emojiImages||{}).sort((a,b)=>b[0].length-a[0].length);
function messageText(text){
 if(!emojiImages.length)return esc(text);
 let rest=text,html="";
 while(rest){
  const match=emojiImages.find(([key])=>rest.startsWith(key));
  if(match){const [key,file]=match;html+=`<img class="inline-emoji" alt="${esc(key)}" src="${assets[file]}">`;rest=rest.slice(key.length)}
  else{const char=String.fromCodePoint(rest.codePointAt(0));html+=esc(char);rest=rest.slice(char.length)}
 }
 return html;
}
function line(s,m,i,t,peer=scene.peer){
 const mine=m.from===scene.me;let body;
 if(m.image)body=`<img class="chat-photo ${m.sticker?"sticker":""}" alt="群聊图片" src="${assets[m.image]}">`;
 else if(m.program)body=card(m);
 else {
  const tr=s.translated.has(m.id)?`<div class="translation"${s.anchorTranslation===m.id?" data-anchor":""} style="opacity:${s.lastTranslation===m.id?ease((t-s.translationAt)/.22):1}"><span>${esc(m.translation)}</span><small>${icon("check",true)} 由巨信提供翻译支持</small></div>`:"";
  body=m.translation?`<button class="bubble ${s.held===m.id?"focus":""}" ${attr("hold",m.id)}>${messageText(m.text)}</button>${tr}`:`<div class="bubble">${messageText(m.text)}</div>`;
 }
 const k=i===s.rows.length-1?ease((t-s.insertAt)/.23):1;
 const follows=i>0&&!m.timeLabel&&s.rows[i-1].from===m.from;
 const name=!mine&&!peer?`<div class="by">${esc(scene.people[m.from].name)}</div>`:"";
 return `${m.timeLabel?`<div class="date stamp">${esc(m.timeLabel)}</div>`:""}<div class="line ${mine?"mine":""} ${follows?"continuation":""}" style="opacity:${k};transform:translateY(${(1-k)*7}px)"><button aria-label="查看${esc(scene.people[m.from].name)}的资料" ${attr("profile",m.from)}>${avatar(m.from)}</button><div class="message-body">${name}${body}</div></div>`;
}
function keys(v){
 const rows=["qwertyuiop","asdfghjkl","⇧zxcvbnm⌫"];
 return `<div class="keyboard" style="height:291px"><div class="candidates"><b>${esc(v.candidate||"，")}</b><small>简体拼音</small></div>`+rows.map(r=>`<div class="keyrow">${[...r].map(k=>`<span class="key ${"⇧⌫".includes(k)?"mod":""} ${v.key===k?"hit":""}">${k}</span>`).join("")}</div>`).join("")+`<div class="keyrow"><span class="key mod">123</span><span class="key">，</span><span class="key space">空格</span><span class="key">。</span><span class="key mod">↵</span></div></div>`;
}
function chatHeader(s,members,peer=scene.peer){
 const group=!peer;
 const name=group?scene.group:scene.people[peer].name;
 const count=group?`<span class="head-count">(${s.chatCounters.memberCount})</span>`:"";
 const muted=s.inbox.rows[activeThreadId(s)]?.muted??(scene.muted&&(!peer||peer===scene.peer));
 return conversationBar(s,name,count,muted,peer&&peer!==scene.peer?"back":"inbox",true);
}
function conversationBar(s,name,count,muted,back,showMembers){
 const total=unreadTotal(s);
 const badge=total?`<span class="unread">${formatBadge(total)}</span>`:"";
 const silent=muted?`<span class="silent" role="img" aria-label="消息免打扰">${icon("mute",true)}</span>`:"";
 const end=showMembers?`<button class="members-link" ${attr("members")} aria-label="更多聊天信息">${dots}</button>`:"";
 return `<header class="bar chat-head ${count?"group-head":""}"><button class="inbox-link" ${attr(back)} aria-label="返回会话列表">${icon("back")}${badge}</button><div class="head-title"><strong>${esc(name)}</strong>${count}${silent}</div>${end}</header>`;
}
const chatMembers=scene.memberIds??Object.keys(scene.people);
function members(){
 return nav("聊天信息")+ `<div class="scroll"><div class="grouped">${chatMembers.map(id=>`<button class="row" ${attr("profile",id)}>${avatar(id)}<span>${esc(scene.people[id].name)}</span><small>${id===scene.me?"我":""}</small>${icon("next",true)}</button>`).join("")}</div></div>`;
}
function composer(s,v){
 const copy=`<span class="draft-copy">${esc(v.text)}</span>&#8203;`;
 let field;
 if(!s.editing){
  field=`<button class="field empty" ${attr("compose")} aria-label="输入消息">${copy}</button>`;
 }else if(mode==="manual"){
  field=`<div class="draft-editor"><div class="field draft-measure" aria-hidden="true">${copy}</div><textarea rows="1" enterkeyhint="enter" id="draft" class="field" aria-label="输入消息">\n${esc(s.draft)}</textarea></div>`;
 }else{
  field=`<div class="field draft-playback">${copy}<i class="cursor"></i></div>`;
 }
 const send=s.editing?`<button class="send" ${attr("send")} ${v.text.trim()?"":"disabled"}>发送</button>`:"";
 return `<div class="composer ${s.editing?"editing":""}"><span class="sound-mark" aria-hidden="true">${icon("speaker")}</span><div class="entry-field">${field}${s.editing?"":icon("mic",true)}</div><button class="face-tool" ${attr("emojiTray")} aria-label="选择表情">${icon("face")}</button><div class="compose-action">${send}<span class="add-mark" aria-hidden="true">${icon("plus")}</span></div></div>${s.emojiOpen?`<div class="emoji-tray">${["🙂","👋","📷","⛴️","👍"].map(x=>`<button ${attr("insertEmoji",x)}>${x}</button>`).join("")}</div>`:""}`;
}
function chat(s,t,peer=scene.peer){
 const v=typeView(s,t),members=chatMembers;
 const opening=ease((t-(s.composeAt??-1))/.24);
 const closing=s.sentAt===undefined?0:1-ease((t-s.sentAt)/.22);
 const fraction=mode==="manual"?Number(s.editing):s.editing?opening:closing;
 const keyboard=fraction>0&&!s.emojiOpen&&(mode!=="manual"||!matchMedia("(pointer:coarse)").matches);
 const keyboardBlock=keyboard?'<div style="height:'+Math.round(291*fraction)+'px;flex:none;overflow:hidden">'+keys(v)+'</div>':"";
 return `${chatHeader(s,members,peer)}<div class="log">${scene.showOpeningTime!==false&&s.rows.length&&!s.rows[0].timeLabel?`<div class="date stamp">今天 ${esc(scene.time)}</div>`:""}${s.rows.map((m,i)=>line(s,m,i,t,peer)).join("")}</div>${!peer&&s.chatCounters.newMessages?`<button class="new-pill" ${attr("jumpNew")}>${icon("upDouble",true)} ${s.chatCounters.newMessages}条新消息</button>`:""}${composer(s,v)}${keyboardBlock}`+(s.held?`<div class="menu"><span>${icon("copy")}复制</span><button ${attr("translate",s.held)}>${icon("trans")}翻译</button><span>${icon("reply")}引用</span></div>`:"");
}
function profile(s){
 const p=scene.people[s.person], posts=scene.posts.filter(post=>post.from===s.person);
 const previews=p.previewImages??posts.filter(post=>post.image).slice(0,3).map(post=>post.image);
 const thumbs=previews.map(name=>`<img alt="" src="${assets[name]}">`).join("");
 const info=[["昵称",p.nickname],["巨信号",p.handle],["地区",p.region]].filter(([,v])=>v).map(([k,v])=>`<div>${k}：${esc(v)}</div>`).join("");
 return nav("", "", `<button class="cap" ${attr("members")} aria-label="更多资料">${dots}</button>`)+`<div class="scroll"><div class="identity"><div class="idhead">${avatar(s.person)}<div><h2>${esc(p.name)}${p.gender?` <span class="gender">${p.gender==="male"?"♂":"♀"}</span>`:""}</h2><div class="muted">${info}</div></div></div></div><div class="profile-section"><div class="row">朋友资料<span class="end">${icon("next",true)}</span></div>${p.tags?.length?`<div class="row tag-row"><span>标签</span>${p.tags.map(esc).join("　")}</div>`:""}</div><div class="profile-section"><button class="row album-link" ${attr("moments")}>朋友圈<span class="end">${thumbs}</span>${icon("next",true)}</button>${p.channel?`<div class="row"><span>视频号</span>${esc(p.channel)} <span class="end">${icon("next",true)}</span></div>`:""}</div><div class="profile-actions"><button ${attr("messagePerson",s.person)}>${icon("chat")} 发消息</button><button ${attr("callSheet",s.person)}>${icon("video")} 音视频通话</button></div></div>`;
}
function postActions(s,p){
 const liked=(p.likes||[]).includes(scene.me)!==s.likes.has(p.id);
 const menu=s.postMenu===p.id?`<div class="post-actions"><button ${attr("like",p.id)}>${icon("heart",true)} ${liked?"取消赞":"赞"}</button><button ${attr("writeComment",p.id)}>${icon("chat",true)} 评论</button></div>`:"";
 return `<footer><span>${esc(p.time)}</span><span class="reaction">${liked?"已赞":""}</span>${menu}<button ${attr("postMenu",p.id)} aria-label="动态操作">••</button></footer>`;
}
function moments(s){
 const person=scene.people[s.person], posts=scene.posts.filter(p=>p.from===s.person);
 const cover=person.cover?`<img src="${assets[person.cover]}" alt="">`:"";
 const pinned=posts.filter(p=>p.pinned), rest=posts.filter(p=>!p.pinned);
 const tile=p=>`<button class="album-tile" ${attr("postDetail",p.id)} aria-label="打开动态">${p.image?`<img src="${assets[p.image]}" alt="">`:esc(p.text)}</button>`;
 return nav("")+`<div class="scroll album-scroll"><div class="album-cover">${cover}<div><strong>${esc(person.name)}</strong>${avatar(s.person)}</div></div><p class="album-bio">${esc(person.bio)}</p>${pinned.length?`<div class="pin-row"><b>置顶</b><div>${pinned.map(tile).join("")}</div>${icon("next",true)}</div>`:""}${rest.map(p=>`<div class="pin-row"><b>${esc(p.time)}</b><div>${tile(p)}</div></div>`).join("")}${person.visibility?`<p class="audience">朋友仅展示${esc(person.visibility)}的朋友圈</p>`:""}</div>`;
}
function postBody(s,p){
 return `<article class="post"><header>${avatar(p.from)}<h3>${esc(scene.people[p.from].name)}</h3></header><div class="post-body">${p.text?`<p>${esc(p.text)}</p>`:""}${p.image?`<img class="wide" ${s.stack.at(-1)==="feed"?attr("postDetail",p.id):""} src="${assets[p.image]}" alt="动态配图">`:""}${postActions(s,p)}</div></article>`;
}
function feed(s){
 return nav("朋友圈","",`<span class="cap">${icon("camera")}</span>`)+`<div class="scroll feed-list">${scene.posts.filter(p=>p.feed!==false).map(p=>postBody(s,p)).join("")}</div>`;
}
function detail(s){
 const p=scene.posts.find(item=>item.id===s.post), comments=[...(p.comments||[]),...(s.comments.get(p.id)||[])];
 const liked=new Set(p.likes||[]);
 if(s.likes.has(p.id)){if(liked.has(scene.me))liked.delete(scene.me);else liked.add(scene.me)}
 return nav("详情")+`<div class="scroll">${postBody(s,p)}<div class="discussion">${liked.size?`<div class="liked-by">${icon("heart",true)}${[...liked].map(avatar).join("")}</div>`:""}${comments.map((c,i)=>`<div class="comment"><span>${i?"":icon("chat",true)}</span>${avatar(c.from)}<div><b>${esc(scene.people[c.from].name)}</b><time>${esc(c.time||"")}</time><p>${esc(c.text)}</p></div></div>`).join("")}</div></div><form class="comment-form" data-post="${esc(p.id)}"><input autocomplete="off" maxlength="4000" placeholder="评论" aria-label="评论"><span>${icon("face")} ${icon("photo")}</span><button type="submit">发送</button></form>`;
}
function mini(s){const a=programs.get(s.app),ok=s.confirmed.has(a.id);return nav(a.name,"小程序",'<span class="cap">···　○</span>')+`<div class="scroll"><div class="minihero"><small>${esc(a.subtitle)}</small><h2>${esc(a.title)}</h2><b>${esc(a.value)}</b></div><div class="grouped">${a.fields.map(f=>`<div class="row">${esc(f.label)}<small>${esc(f.value)}</small></div>`).join("")}</div><button class="primary" ${attr("confirm")}>${ok?icon("check",true)+"　"+esc(a.success):esc(a.button)}</button>${ok?`<div class="note">${esc(a.note)}</div>`:""}</div>`}
function notice(s,t){const m=messages.get(s.notice);let label=m.program?"[小程序] "+programs.get(m.program).name:m.image?"[图片]":m.text;return `<button class="notice" ${attr("openNotice")} style="transform:translateY(${-96*(1-ease((t-s.noticeAt)/.3))}px)">${avatar(m.from)}<span><strong>${esc(scene.group)}</strong><small>现在</small><p>${esc(scene.people[m.from].name)}：${esc(label)}</p></span></button>`}
const ease=x=>1-(1-Math.min(1,Math.max(x,0)))**3;
let mode="timeline",now=0,playing=false,stamp=0,manualState=null,notifyTimer;
const format=t=>`${Math.floor(t/60)}:${String(Math.floor(t%60)).padStart(2,"0")}`;
function screen(s,t){
 const view=s.stack.at(-1),el=document.createElement("section");el.className="page";el.dataset.view=view;
 el.dataset.key=JSON.stringify([view,...(view==="detail"?[s.post]:view==="moments"||view==="profile"?[s.person]:view==="mini"?[s.app]:[])]);
 el.innerHTML=({chat,privateChat:(state,time)=>chat({...state,rows:state.privateRows.get(state.recipient)},time,state.recipient),profile,moments,detail,mini,inbox,members,feed,contacts,discover,account,collection,archivedChat})[view](s,t)+(s.notice?notice(s,t):"");
 return el;
}
function layout(el,reset,revealTranslation=mode==="timeline"){
 const playback=el.querySelector(".draft-playback");
 if(playback)playback.scrollTop=playback.scrollHeight;

 if(mode==="manual"){
  const scroller=el.querySelector(".scroll"), form=el.querySelector(".comment-form");
  if(scroller)scroller.scrollTop=scrollMemory.get(el.dataset.key)||0;
  if(form)form.querySelector("input").value=commentDrafts.get(form.dataset.post)||"";
 }
 const list=el.querySelector(".thread-list");
 if(list&&!(mode==="manual"&&scrollMemory.has(el.dataset.key)))list.scrollTop=scene.inboxOffset||0;
 const log=el.querySelector(".log");
 if(log){
  log.scrollTop=reset??log.scrollHeight;
  if(revealTranslation)log.querySelector(".translation[data-anchor]")?.scrollIntoView({block:"nearest",container:"nearest",behavior:"instant"});
 }
 const feedList=el.querySelector(".feed-list");
 if(feedList&&!(mode==="manual"&&scrollMemory.has(el.dataset.key)))feedList.scrollTop=scene.feedScrollTop||0;
 if(!el.querySelector(".menu"))return;
 const b=el.querySelector(".focus"),m=el.querySelector(".menu");
 if(b){
  const origin=el.getBoundingClientRect(),target=b.getBoundingClientRect(),scale=origin.width/390;
  const top=(target.top-origin.top)/scale-m.offsetHeight-7;
  m.style.top=Math.max(60,top)+"px";
  m.style.left=Math.max(12,Math.min(390-m.offsetWidth-12,(target.left-origin.left)/scale))+"px";
 }
}
const labels={message:"群消息",hold:"长按消息",translate:"查看译文",compose:"输入回复",type:"拼音输入",send:"发送消息",profile:"查看成员资料",moments:"个人相册",postDetail:"动态详情",postMenu:"动态操作",comment:"发表评论",like:"点赞",feed:"朋友圈",inbox:"会话列表",contacts:"通讯录",discover:"发现",openChat:"进入聊天",members:"聊天信息",notify:"消息弹窗",openNotice:"返回群聊",swipeBack:"侧滑返回",mini:"打开小程序",confirm:"确认操作",back:"返回"};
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
function draw(t,manualLayout=false,revealTranslation){
 now=t;const s=mode==="manual"?manualState:stateAt(t),stage=$("#stage");
 const oldLog=manualLayout?stage.querySelector(".log"):null;
 const keep=oldLog&&oldLog.scrollHeight-oldLog.scrollTop-oldLog.clientHeight>15?oldLog.scrollTop:undefined;
 const el=screen(s,t);stage.replaceChildren(el);layout(el,keep,revealTranslation);
 const cover=el.dataset.view==="moments"&&scene.people[s.person]?.cover;
 const status=$("#status");
 if(status.dataset.cover!==(cover||"")){status.style.backgroundImage=cover?`url("${assets[cover]}")`:"";status.dataset.cover=cover||""}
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
    const target=[...el.querySelectorAll("[data-op]")].findLast(n=>n.dataset.op===next.op&&(!n.dataset.id||next.op==="openChat"||n.dataset.id===(next.thread||next.message||next.person||next.post||next.program)));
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
function stop(){audio.stop();playing=false;$("#play").textContent="播放"}
function seek(t){stop();clearTimeout(notifyTimer);drag=null;mode="timeline";$("#manual").classList.remove("on");draw(Math.min(scene.duration,Math.max(0,t)))}
function tick(ts){if(!playing)return;const t=Math.min(scene.duration,(ts-stamp)/1000);draw(t);if(t>=scene.duration)stop();else requestAnimationFrame(tick)}
$("#play").onclick=()=>{if(playing){stop();return}seek(mode==="manual"||now>=scene.duration?0:now);playing=true;audio.timeline(now);stamp=performance.now()-now*1000;$("#play").textContent="暂停";requestAnimationFrame(tick)};
$("#scrub").max=scene.duration;$("#scrub").oninput=e=>seek(+e.target.value);
function beginManual(paint=true,previewMessage=true){
 stop();clearTimeout(notifyTimer);scrollMemory.clear();commentDrafts.clear();manualState=stateAt(now);
 if(manualState.ime){manualState.draft=typeView(manualState,now).text;manualState.ime=null}
 if(previewMessage&&now===0&&manualState.stack.at(-1)==="chat"){const first=scene.timeline.find(e=>e.op==="message");if(first){apply(manualState,first);audio.hit("incoming")}}
 mode="manual";$("#manual").classList.add("on");if(paint)draw(now+1);
}
$("#manual").onclick=()=>{if(mode==="manual")seek(0);else beginManual()};
let heldTimer=null,holdUsed=false;
function interact(op,id){
 if(mode!=="manual")beginManual();
 const s=manualState;if(op==="send"&&!s.draft.trim())return;
 if(op==="searchHome"||op==="addHome"){directoryDialog(s,op);return}
 if(op==="letter"){
  locateContact(id);
  return;
 }
 if(op==="openChat"||op==="openThread"){
  const row=threads(s).find(r=>r.id===id);
  if(row?.chapter&&window.frameElement?.hasAttribute("data-scene-host")){
   readThread(s,id);
   window.parent.postMessage({type:"chat-scene-chapter",chapter:row.chapter,draft:row.draft?row.preview:""},"*");return;
  }
 }
 if(op==="inbox"&&window.frameElement?.getAttribute("data-return-hub")==="yes"){
  recordDraft(s);window.parent.postMessage({type:"chat-scene-home"},"*");return;
 }
 if(op==="jumpNew"){apply(s,{op,at:now});draw(now,true);$(".log")?.scrollTo({top:0,behavior:"smooth"});return}
 if(op==="callSheet"){const dialog=document.createElement("dialog");dialog.innerHTML="<p>音视频通话演示</p><button>关闭</button>";$("#phone").append(dialog);dialog.querySelector("button").onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();dialog.showModal();return}
 if(op==="writeComment"){
  if(s.stack.at(-1)!=="detail")apply(s,{op:"postDetail",post:id,at:now-1});
  s.postMenu=null;draw(now,true);$(".comment-form input")?.focus();return;
 }
 const before=s.stack.at(-1);
 const e={op,at:now-1,message:id,person:id,program:id,post:id};apply(s,e);
 audio.hit("press",op==="send"||op==="confirm"?1:.35);
 if(op==="moments"||op==="feed"){
  const incoming=scene.timeline.find(x=>x.op==="notify"&&!s.rows.some(m=>m.id===x.message));
  if(incoming){clearTimeout(notifyTimer);notifyTimer=setTimeout(()=>{if(mode==="manual"){apply(s,{...incoming,at:now-1});audio.hit("incoming");if(!drag?.front)draw(now,true)}},2600)}
 }
 draw(now,true,op==="translate");
 if(before!==s.stack.at(-1)&&!(before in homeTabs && op in homeTabs)&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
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
stage.addEventListener("input",e=>{
 const field=e.target;
 if(field.matches(".comment-form input"))commentDrafts.set(field.form.dataset.post,field.value);
 if(field.id!=="draft")return;
 const page=field.closest(".page"),log=page.querySelector(".log");
 const atBottom=log && log.scrollHeight-log.scrollTop-log.clientHeight<2;
 if(e.isTrusted)audio.hit("key");
 manualState.draft=field.value;
 recordDraft(manualState);
 page.querySelector(".send").disabled=!field.value.trim();
 field.parentElement.querySelector(".draft-copy").textContent=field.value;
 if(atBottom)log.scrollTop=log.scrollHeight;
});
stage.addEventListener("keydown",e=>{
 if(e.target.id!=="draft"||e.key!=="Enter"||e.isComposing||e.keyCode===229||e.shiftKey)return;
 if(matchMedia("(pointer:coarse)").matches&&!e.ctrlKey&&!e.metaKey)return;
 e.preventDefault();
 interact("send","");
});
$("#title").textContent=scene.title;document.title=scene.title+" · Chat Scene Studio";$("#clock").textContent=scene.time.replace(/^0/,"");
for(const e of scene.timeline.filter(e=>["hold","compose","profile","moments","postDetail","notify","mini","swipeBack","feed","contacts","openChat"].includes(e.op))){
 const b=document.createElement("button");b.dataset.time=e.at;b.innerHTML=`${e.op==="swipeBack"&&e.outcome==="cancel"?"短滑回弹":labels[e.op]} <time>${format(e.at)}</time>`;b.onclick=()=>seek(e.at+.32);$("#chapters").append(b);
}
const capture=/*EMBED*/new URLSearchParams(location.search).has("capture");
document.body.classList.toggle("capture",capture);
function resize(){if(capture)return;const mobile=innerWidth<=680,scale=Math.min(1,(innerWidth-(mobile?24:335))/390,(innerHeight-(mobile?120:56))/844);const box=$(".shell");box.style.width=390*scale+"px";box.style.height=844*scale+"px";$("#phone").style.transform=`scale(${scale})`}
addEventListener("resize",resize);resize();seek(0);
function editInbox(change){
 const state=mode==="manual"?manualState:stateAt(now);
 change(state);
 if(mode!=="manual"){beginManual(false,false);manualState=state}
 draw(now,true);
}
window.chatScene={
 seek,
 getInboxState(){const state=mode==="manual"?manualState:stateAt(now);return structuredClone({...state.inbox,total:unreadTotal(state)})},
 getChatState(){return {...(mode==="manual"?manualState:stateAt(now)).chatCounters}},
 setChatState(patch){editInbox(s=>chatPatch(s,patch))},
 setOtherUnread(value){editInbox(s=>setOtherUnread(s,value))},
 setThreadState(id,patch){editInbox(s=>threadPatch(s,id,patch))},
 readThread(id){editInbox(s=>threadPatch(s,id,{unread:0,dot:false}))},
 setTabBadge(tab,value){editInbox(s=>setTabBadge(s,tab,value))},
 resumeDraft(text,inbox){
  beginManual(false,false);
  if(inbox){
   for(const [id,row] of Object.entries(inbox.rows))if(Object.hasOwn(manualState.inbox.rows,id))threadPatch(manualState,id,row);
   manualState.inbox.otherUnread=inbox.otherUnread;
   manualState.inbox.tabBadges={...inbox.tabBadges};
  }
  manualState.draft=String(text);draw(now,true);
 },
 ready:Promise.all(Object.values(assets).map(src=>{const i=new Image();i.src=src;return i.decode()}))};
