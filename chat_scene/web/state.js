"use strict";
function stateRowSpecs() {
 if (scene.inboxRows?.length) return scene.inboxRows;
 const p = scene.people[scene.peer || scene.me];
 const last = messages.get(scene.initial.at(-1));
 return [{id:"current", current:true, title:scene.peer?p.name:scene.group, avatar:p.avatar,
          preview:last?messagePreview(last):"", time:scene.time, muted:scene.muted}];
}
function messagePreview(m) {return m.text||(m.image?"[图片]":m.program?"[小程序]":"")}
function countedUnread(rows) {
 return Object.values(rows).reduce((sum,r)=>sum+(r.muted||r.badgeMode==="dot"?0:r.unread),0);
}
function initialInbox() {
 const rows = Object.fromEntries(stateRowSpecs().map(r=>[r.id,{
  unread:r.unread??0, dot:r.dot??false, muted:r.muted??Boolean(r.current&&scene.muted),
  badgeMode:r.badgeMode??"auto",previewCount:!!r.previewCount,
  pinned:!!r.pinned, preview:r.draft?"":r.preview, time:r.time||"",
  draftText:r.draftText??(r.draft?r.preview:"")
 }]));
 const otherUnread=scene.otherUnread??Math.max(0,(scene.unreadCount||0)-countedUnread(rows));
 return {rows,otherUnread,tabBadges:{...scene.tabBadges}};
}
function unreadTotal(s) { return s.inbox.otherUnread+countedUnread(s.inbox.rows); }
function currentThreadId(){return stateRowSpecs().find(r=>r.current)?.id}
function activeThreadId(s){
 switch(s.stack.at(-1)){
 case "chat":return currentThreadId();
 case "archivedChat":return s.entry.id;
 case "privateChat":return stateRowSpecs().find(r=>r.person===s.recipient)?.id;
 }
}
function readThread(s,id){
 const row=s.inbox.rows[id];
 if(row){row.unread=0;row.dot=false}
}
function recordDraft(s){
 const row=s.inbox.rows[activeThreadId(s)];
 if(row)row.draftText=s.draft;
}
function threadPatch(s,id,patch){
 if(!Object.hasOwn(s.inbox.rows,id))throw new RangeError("Unknown thread: "+id);
 if(!patch||typeof patch!=="object"||Array.isArray(patch)||!Object.keys(patch).length)throw new TypeError("Expected a non-empty thread patch");
 for(const [k,v] of Object.entries(patch)){
  let valid=false;
  if(k==="badgeMode")valid=["auto","dot"].includes(v);
  if(k==="unread")valid=Number.isSafeInteger(v)&&v>=0&&v<=99999;
  if(["muted","pinned","dot","previewCount"].includes(k))valid=typeof v==="boolean";
  if(["preview","draftText","time"].includes(k))valid=typeof v==="string";
  if(!valid)throw new TypeError("Invalid thread field: "+k);
 }
 Object.assign(s.inbox.rows[id],patch);
 if(id===activeThreadId(s)&&Object.hasOwn(patch,"draftText")){s.draft=patch.draftText;s.ime=null}
}
function setTabBadge(s,tab,value){
 if(!["contacts","discover","account"].includes(tab))throw new RangeError("Unknown badge tab");
 if(value!=="dot"&&!(Number.isSafeInteger(value)&&value>=0&&value<=99999))throw new TypeError("Expected dot or integer 0..99999");
 s.inbox.tabBadges[tab]=value;
}
function formatBadge(n){return n>99?"99+":String(n)}
function tabBadge(value){
 if(!value)return "";
 return value==="dot"?'<b class="tab-dot" aria-label="有新动态"></b>':`<b aria-label="${value}条未读">${formatBadge(value)}</b>`;
}

function chatPatch(s,patch){
 if(!patch||typeof patch!=="object"||!Object.keys(patch).length)throw new TypeError("Expected chat counters");
 for(const [k,v] of Object.entries(patch)){
  if(!["memberCount","newMessages"].includes(k)||!Number.isInteger(v)||v<(k==="memberCount"?1:0)||v>99999)
   throw new TypeError("Invalid chat counter: "+k);
 }
 Object.assign(s.chatCounters,patch);
}

function setOtherUnread(s,value){
 if(!Number.isInteger(value)||value<0||value>99999)throw new RangeError("Expected otherUnread in 0..99999");
 s.inbox.otherUnread=value;
}
