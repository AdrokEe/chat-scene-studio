// Keep scrubbing silent. Audio starts only after a playback or manual gesture.
function sceneAudio(spec) {
 const voices=new Set();
 let context, buffers, generation=0;
 function unlock(){
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)return;
  context??=new Audio();
  if(context.state==="suspended")context.resume().catch(()=>{});
  buffers??=Promise.all(Object.entries(spec.clips).map(async ([name,data])=>{
   const bytes=Uint8Array.from(atob(data),ch=>ch.charCodeAt(0));
   return [name,await context.decodeAudioData(bytes.buffer)];
  })).then(Object.fromEntries);
  return buffers;
 }
 function play(clips,name,volume,when){
  const voice=context.createBufferSource(),gain=context.createGain();
  voice.buffer=clips[name];gain.gain.value=volume;
  voice.connect(gain).connect(context.destination);
  voices.add(voice);
  voice.onended=()=>{voices.delete(voice);voice.disconnect();gain.disconnect()};
  voice.start(when);
 }
 function stop(){
  generation++;
  for(const voice of voices)voice.stop();
  voices.clear();
 }
 function timeline(offset){
  const token=generation,started=performance.now();
  unlock()?.then(clips=>{
   if(token!==generation)return;
   const elapsed=offset+(performance.now()-started)/1000;
   const origin=context.currentTime-elapsed;
   for(const [at,name,gain] of spec.cues){
    if(at>=offset && at>=elapsed-.06)play(clips,name,gain,Math.max(context.currentTime,origin+at));
   }
  }).catch(()=>{});
 }
 function hit(name,volume=1){
  const token=generation;
  unlock()?.then(clips=>{if(token===generation)play(clips,name,volume,context.currentTime)}).catch(()=>{});
 }
 return {timeline,hit,stop};
}
