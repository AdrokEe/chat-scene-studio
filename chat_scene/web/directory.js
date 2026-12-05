"use strict";
const homeTabs = {inbox:"巨信",contacts:"通讯录",discover:"发现",account:"我"};
const contactTools = [
 ["new","新的朋友","#fa9e3b"],["chatOnly","仅聊天的朋友","#fa9e3b"],["groups","群聊","#07c160"],
 ["tags","标签","#2985d5"],["official","公众号","#168bee"],["services","服务号","#10aeff"],
 ["enterprise","企业巨信联系人","#2985d5"]
];
const shapes = {
 inbox:'<path d="M21.5 11.3c0 5-4.5 8.7-9.8 8.7-1.1 0-2.3-.2-3.4-.5L4.4 21l.8-3.5C3.3 16 2 13.7 2 11.3 2 6.4 6.4 3 11.7 3s9.8 3.4 9.8 8.3Z"/>',
 contacts:'<path d="M2 21v-2c0-1.5 3.8-2.4 5.5-4 .8-.8 1.1-1.4.3-2.2C6.5 11.5 6 9.6 6 7.3 6 4.4 7.4 2.6 9.7 2.6s3.9 1.8 3.9 4.7c0 2.6-.5 4-1.8 5.6-.6.8-.4 1.5.5 2.2 1.6 1.6 5.5 2.8 5.5 4.1V21Z"/><path fill="none" d="M16 8h7m-6 3h5m-4 3h3"/>',
 discover:'<circle cx="12" cy="12" r="9.8" fill="none"/><path d="m16.7 7.2-3.1 6.4-6.2 3.1 3-6.3z"/>',
 account:'<path d="M2.7 21v-2c0-1.4 4.7-3.1 6.4-4.7.5-.6.6-1.1.1-1.8C7.7 11 7.3 9.2 7.3 7c0-2.9 1.8-4.8 4.7-4.8S16.6 4 16.6 7c0 2.2-.4 4-1.9 5.6-.5.7-.4 1.2.2 1.8 1.6 1.5 6.4 3.2 6.4 4.6v2Z"/>',
 search:'<circle cx="10" cy="10" r="7.2"/><path d="m15.5 15.5 5 5"/>',
 add:'<circle cx="12" cy="12" r="9.5"/><path d="M12 6.8v10.4m-5.2-5.2h10.4"/>',
 tags:'<path d="M3 13 13 3h8v8L11 21Z" fill="currentColor"/><circle cx="17.4" cy="6.8" r="1.2" fill="#2985d5" stroke="none"/>',
 official:'<path fill="currentColor" d="M2 4c7 0 10 3 9 15-6 0-9-4-9-8Zm20 0c-7 0-10 3-9 15 6 0 9-4 9-8Z"/>',
 services:'<path fill="currentColor" d="m2 12 5-9 5 8 5-8 5 9-5 9-5-8-5 8Z"/>',
 enterprise:'<path d="M19 12c1-6-3-9-8-9-6 0-9 3-9 7 0 3 2 5 4 6l-1 3 4-1 3 .1"/><path d="m17 13 2 3 3 1-3 1-2 3-1-3-3-1 3-1Z" fill="currentColor"/>'
};
function glyph(key,active=false){
 const shape=shapes[key]||shapes.account;
 return `<svg class="dir-icon" aria-hidden="true" viewBox="0 0 24 24" fill="${active?"currentColor":"none"}" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round">${shape}</svg>`;
}
function tabBar(active){
 return '<nav class="tabbar" aria-label="底部导航">'+Object.entries(homeTabs).map(([key,name])=>
  `<button ${attr(key)} aria-current="${active===key?'page':'false'}"><span>${glyph(key,key===active)}${key==="inbox"&&scene.unreadCount?`<b>${scene.unreadCount>99?"99+":scene.unreadCount}</b>`:""}</span>${name}</button>`).join("")+'</nav>';
}
function directoryHeader(view){
 const count=view==="inbox"&&scene.unreadCount?`(${scene.unreadCount})`:"";
 return `<header class="list-head"><strong>${homeTabs[view]}${count}</strong><div><button ${attr("searchHome")} aria-label="搜索">${glyph("search")}</button><button ${attr("addHome")} aria-label="添加">${glyph("add")}</button></div></header>`;
}
function threads(s){
 if(scene.inboxRows?.length)return scene.inboxRows.map(r=>{
  const draft=s.archivedDrafts?.get(r.id), last=s.archives?.get(r.id)?.at(-1);
  if(draft===undefined&&!last)return r;
  return {...r,draft:!!draft,preview:draft||last?.text||(r.draft?"":r.preview)};
 });
 const m=s.rows.at(-1),p=scene.people[scene.peer||scene.me];
 return [{id:"current",current:true,title:scene.peer?p.name:scene.group,avatar:p.avatar,time:scene.time,preview:m?.text||(m?.image?"[图片]":m?.program?"[小程序]":""),muted:scene.muted}];
}
function directoryEntries(){
 return scene.directory??Object.entries(scene.people).map(([person,p])=>({person,section:/^[a-z]/i.test(p.name)?p.name[0].toUpperCase():"#"}));
}
function threadRow(r){
 const picture=r.avatar?`<img src="${assets[r.avatar]}" alt="">`:`<i>${esc(r.title[0])}</i>`;
 return `<button class="conversation-row thread-row ${r.pinned?"pinned":""}" ${attr(r.current?"openChat":"openThread",r.id)}>
 <span class="thread-picture">${picture}${r.dot?'<b></b>':""}</span><span class="thread-copy"><span class="thread-top"><strong>${esc(r.title)}</strong>${r.business?'<i class="business-mark">'+glyph("enterprise")+'</i>':""}<time>${esc(r.time)}</time></span>
 <span class="thread-bottom"><span>${r.draft?'<em>[草稿] </em>':""}${esc(r.preview)}</span>${r.muted?icon("mute",true):""}</span></span></button>`;
}
function inbox(s){
 return directoryHeader("inbox")+`<div class="scroll thread-list">${threads(s).map(threadRow).join("")}</div>`+tabBar("inbox");
}
function contactShortcut([key,title,color]){
 const img=scene.directoryIcons?.[key];
 const artwork=img?`<img alt="" src="${assets[img]}">`:glyph(({new:"account",chatOnly:"inbox",groups:"contacts"})[key]||key,true);
 return `<button class="contact-row" ${attr("collection",key)}><span class="shortcut-icon" style="background:${color}">${artwork}</span><span>${title}</span></button>`;
}
function contactRow(id){
 return `<button class="contact-row" ${attr("profile",id)}>${avatar(id)}<span>${esc(scene.people[id].name)}</span></button>`;
}
function contacts(){
 const groups=new Map();
 for(const {person,section} of directoryEntries()){if(!groups.has(section))groups.set(section,[]);groups.get(section).push(person)}
 const sections=[...groups].sort(([a],[b])=>("☆ABCDEFGHIJKLMNOPQRSTUVWXYZ#".indexOf(a)-"☆ABCDEFGHIJKLMNOPQRSTUVWXYZ#".indexOf(b)));
 const list=sections.map(([letter,ids])=>`<div class="contact-section" data-letter="${letter}">${letter}</div>${ids.map(contactRow).join("")}`).join("");
 const rail=[..."↑☆ABCDEFGHIJKLMNOPQRSTUVWXYZ#"].map(k=>`<button ${attr("letter",k)} aria-label="定位 ${k}">${k}</button>`).join("");
 return directoryHeader("contacts")+`<div class="scroll directory-list">${contactTools.slice(0,6).map(contactShortcut).join("")}<div class="contact-section">我的企业及企业联系人</div>${contactShortcut(contactTools[6])}${list}</div><div class="letter-rail">${rail}</div>`+tabBar("contacts");
}
function discover(){return directoryHeader("discover")+`<div class="scroll"><button class="contact-row" ${attr("feed")}>${glyph("discover")}<span>朋友圈</span></button></div>`+tabBar("discover")}
function account(){return directoryHeader("account")+`<div class="scroll">${contactRow(scene.me)}</div>`+tabBar("account")}
function collection(s){
 const [key,title]=contactTools.find(([k])=>k===s.collection);
 let items="";
 if(key==="groups")items=threads(s).filter(r=>!r.person).map(threadRow).join("");
 if(key==="tags")items=[...new Set(Object.values(scene.people).flatMap(p=>p.tags||[]))].map(tag=>`<div class="contact-section">${esc(tag)}</div>`+Object.keys(scene.people).filter(id=>scene.people[id].tags?.includes(tag)).map(contactRow).join("")).join("");
 if(key==="official"||key==="services")items=threads(s).filter(r=>r.title===title).map(threadRow).join("");
 return nav(title)+`<div class="scroll directory-list">${items||'<div class="emptyState">暂无记录</div>'}</div>`;
}
function directoryDialog(s,op){
 const d=document.createElement("dialog");
 d.className="directory-dialog";$("#phone").append(d);
 const close=()=>d.close();
 d.innerHTML=op==="addHome"?'<button data-route="contacts">添加朋友</button><button data-route="groups">群聊</button>':
 '<input type="search" placeholder="搜索" aria-label="搜索会话与联系人"><div class="results"></div>';
 d.insertAdjacentHTML("beforeend",'<button class="close-dialog">关闭</button>');
 d.querySelector(".close-dialog").onclick=close;
 if(op==="searchHome"){
  const input=d.querySelector("input");
  input.oninput=()=>{const key=input.value.trim().toLowerCase();d.querySelector(".results").innerHTML=key?
   threads(s).filter(r=>r.title.toLowerCase().includes(key)).map(threadRow).join("")+
   directoryEntries().filter(c=>scene.people[c.person].name.toLowerCase().includes(key)).map(c=>contactRow(c.person)).join(""):""};
 }
 d.onclick=e=>{const b=e.target.closest("button");if(!b||b.classList.contains("close-dialog"))return;close();
  if(b.dataset.route==="groups")interact("collection","groups");else interact(b.dataset.route||b.dataset.op,b.dataset.id||"")};
 d.onclose=()=>d.remove();d.showModal();
}

function archivedChat(s,t){
 const r=s.entry, v=typeView(s,t), pic=r.avatar?`<img class="archive-avatar" alt="" src="${assets[r.avatar]}">`:`<span class="archive-avatar">${esc(r.title[0])}</span>`;
 const latest=r.draft?"":`<div class="line">${pic}<div class="bubble">${esc(r.preview)}</div></div>`;
 const sent=s.archives.get(r.id).map(m=>`<div class="line mine">${avatar(scene.me)}<div class="bubble">${esc(m.text)}</div></div>`).join("");
 return nav(r.title)+`<div class="log"><div class="date stamp">${esc(r.time)}</div>${latest}${sent}</div>`+composer(s,v);
}

function locateContact(letter){
 const list=$(".directory-list");if(!list)return;
 if(letter==="↑"){list.scrollTop=0;return}
 const order="☆ABCDEFGHIJKLMNOPQRSTUVWXYZ#";
 const sections=[...list.querySelectorAll("[data-letter]")];
 const target=sections.find(n=>order.indexOf(n.dataset.letter)>=order.indexOf(letter))||sections.at(-1);
 if(target){const r=list.getBoundingClientRect();list.scrollTop+=(target.getBoundingClientRect().top-r.top)/(r.width/390)}
}
document.addEventListener("pointermove",e=>{
 if(!e.buttons||!e.target.closest(".letter-rail"))return;
 const key=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-op="letter"]');
 if(key)locateContact(key.dataset.id);
});
