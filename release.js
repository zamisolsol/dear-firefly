'use strict';
// The note lives only in the input and the animated glyphs. Nothing from
// either element goes to storage, a URL, a request, or the photo canvas.
const festival={
 prior:null,style:0,bag:[],last:-1,paused:false,done:false,letters:[],
 words:[
  '오늘 다 해결하지 못해도 괜찮아.\n지금은 잠깐 쉬어 가자.',
  '네가 애쓴 시간은\n결과 하나로 다 설명할 수 없어.',
  '누구에게도 말 못 한 수고까지\n오늘은 네가 알아줬으면 해.',
  '잘하고 싶은 마음이 컸던 만큼\n많이 힘들었겠다.',
  '천천히 가도 돼.\n네 걸음에는 네 속도가 있으니까.',
  '오늘의 실수 하나가\n네가 어떤 사람인지 정하지 않아.',
  '너도 네가 아끼는 사람처럼\n다정한 말을 들을 자격이 있어.',
  '답이 떠오르지 않는 밤엔\n답을 찾는 일도 잠시 쉬어도 돼.',
  '도움을 청해도 괜찮아.\n모든 걸 혼자 해내야 하는 건 아니야.',
  '마음이 무거운 날에도\n여기까지 온 너, 참 애썼어.',
  '잠깐 멈춘다고\n지금까지 온 길이 사라지진 않아.',
  '오늘은 스스로에게\n“이만하면 충분해”라고 말해 주자.',
  '내일의 걱정까지\n오늘 밤에 다 짊어지지 않아도 돼.',
  '힘든 날에는 작은 일도 힘이 들어.\n그걸 해낸 오늘의 너를 잊지 마.',
  '다시 시작할 때는\n아주 작은 한 걸음이면 돼.',
  '지금 느끼는 마음을\n서둘러 고치려 하지 않아도 괜찮아.',
  '마음껏 숨을 고르고 나서\n다시 노를 저어도 늦지 않아.',
  '당장 웃지 않아도 돼.\n네 마음이 쉴 자리를 먼저 내어 주자.',
  '남들이 모르는 작은 용기도\n분명히 네가 해낸 일이야.',
  '어깨에 힘을 조금 풀어 봐.\n이 순간만큼은 아무것도 증명할 필요 없어.',
  '잘 안된 일보다\n끝까지 애쓴 너를 먼저 봐 줘.',
  '긴 하루를 지나온 너에게\n고요한 밤이 찾아오기를.'
 ],
 randomWord(){
  if(!this.bag.length){
   this.bag=this.words.map((_,i)=>i);
   for(let i=this.bag.length-1;i>0;i--){
    const j=Math.floor(rand(0,i+1));[this.bag[i],this.bag[j]]=[this.bag[j],this.bag[i]]
   }
   const end=this.bag.length-1;
   if(this.bag[end]===this.last)[this.bag[0],this.bag[end]]=[this.bag[end],this.bag[0]]
  }
  this.last=this.bag.pop();return this.words[this.last]
 },
 art(id,size){
  const color=['#ffca69','#ff8dae','#80dcff'][id],hue=['#fff3aa','#d49fff','#ab95ff'][id];
  let svg='<svg aria-hidden="true" viewBox="-25 -25 50 50" style="width:'+size+'px;height:'+size+'px" stroke-width="1.1">';
  const n=[17,20,14][id];
  for(let i=0;i<n;i++){
   const a=i*TAU/n,s=sin(a),c=cos(a),r=(i%2?14:20)+2*sin(5*i),x=c*r,y=s*r;
   const ink=i%3?color:hue,curve=id===0?6:id===1?0:2;
   svg+='<path stroke="'+ink+'" d="M'+(x*.15)+' '+(y*.15)+' Q'+x*.76+' '+(y*.6-curve)+' '+x+' '+y+'" opacity="'+(i%2?.74:.94)+'"/><circle fill="'+ink+'" stroke="none" cx="'+(x*1.09)+'" cy="'+(y*1.09+1)+'" r="'+(i%2?.7:1.1)+'"/>'
  }
  return svg+'<circle fill="#ffefd1" stroke="none" r="2.3"/></svg>'
 },
 setup(){
  const q=$('worry'),box=$('worryDialog'),btn=$('launchFire');
  box.querySelector('.releaseArt').innerHTML=this.art(1,43)+this.art(0,70)+this.art(2,42);
  this.options=Array.from($('fireTypes').querySelectorAll('button'));
  this.options.forEach((el,i)=>{
   const tone=['#ffdc8e','#ffabca','#9adfff'][i];
   el.style.setProperty('--tone',tone);el.style.setProperty('--tint',tone+'28');
   el.insertAdjacentHTML('afterbegin',this.art(i,43));el.onclick=()=>this.select(i)
  });
  q.oninput=()=>{
   btn.disabled=!q.value.trim();
   $('letterCount').textContent=q.value.length+' / 120'
  };
  q.onkeydown=e=>{
   if(e.isComposing||e.keyCode===229)return;
   if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();btn.click()}
  };
  box.oncancel=e=>{e.preventDefault();this.close()};
  box.onclick=e=>{if(e.target===box)this.close()};
  $('closeWorry').onclick=()=>this.close();$('sendFire').onclick=()=>this.open();
  btn.onclick=()=>this.send();
  $('sail').onclick=()=>this.returnToBoat(false);
  $('sendAgain').onclick=()=>this.returnToBoat(true);
  $('showSound').onclick=()=>{toggleSound();if(muted)sparkSounds.stop();this.controls()};
  $('showPause').onclick=()=>this.togglePause();
  $('skipFire').onclick=()=>this.skip();
  window.addEventListener('pagehide',()=>{
   q.value='';this.erase();sparkSounds.stop();
   if(tab==='worry')this.close()
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)sparkSounds.stop()})
 },
 select(id){
  this.style=id;this.options.forEach((el,i)=>el.setAttribute('aria-pressed',String(i===id)))
 },
 open(){
  if(!loaded||tab||bloom.active)return;
  closeSky();tab='worry';keys.clear();pointer=null;dragCam=false;
  $('worry').value='';$('worry').oninput();
  $('worryDialog').showModal();$('worry').focus({preventScroll:true})
 },
 close(){
  $('worry').value='';$('worry').oninput();
  $('worryDialog').close();tab='';prev=performance.now()
 },
 erase(){
  this.letters.length=0;$('flightWords').replaceChildren()
 },
 send(){
  const text=$('worry').value.trim().replace(/\s+/gu,' ');
  if(!text||tab!=='worry')return;
  const phrase=$('flightWords');this.erase();phrase.style.opacity='0';
  const letters=typeof Intl.Segmenter==='function'?Array.from(new Intl.Segmenter('ko',{granularity:'grapheme'}).segment(text),x=>x.segment):Array.from(text);
  phrase.classList.toggle('long',letters.length>35);
  for(const char of letters){
   const el=document.createElement('span');el.textContent=char;
   phrase.append(el);
   const angle=rand(0,TAU),r=rand(.3,1);
   this.letters.push({el,x:r*cos(angle),y:r*sin(angle),spin:rand(-110,110)})
  }
  this.close();unlock();save();
  this.prior={scene,b:{...b},orbit,targetOrbit,zoom,targetZoom,T,ripples,bugs,focusBug,sparks,wish,tilt:night.tilt,target:night.target,lastInput};
  this.done=this.paused=false;
  $('kindness').hidden=$('fireActions').hidden=true;
  $('comfort').textContent='';$('skipFire').hidden=$('showPause').hidden=false;
  $('notice').classList.remove('visible');
  $('game').classList.add('inShow');$('festivalUI').hidden=false;
  $('view').animate?.([{opacity:.76},{opacity:1}],{duration:330});
  // Keep the current boat, terrain, sky map, yaw and exposure.
  night.tilt=night.target=0;
  $('goBoat').hidden=true;
  if(!gl)soft.previous=null;
  bloom.start(Math.floor(rand(1,1000000)),this.style);
  this.controls();$('skipFire').focus({preventScroll:true});
  paint();this.spell();prev=performance.now()
 },
 controls(){
  setIcon($('showSound'),muted?'mute':'vol',muted?'소리 켜기':'소리 끄기',' (M)');
  setIcon($('showPause'),this.paused?'play':'pause',this.paused?'계속 보기':'잠시 멈추기',' (Space)')
 },
 togglePause(){
  if(this.done)return;
  this.paused=!this.paused;
  if(this.paused)sparkSounds.stop();this.controls();prev=performance.now()
 },
 skip(){
  if(this.done)return;
  this.paused=false;sparkSounds.stop();this.erase();
  bloom.seek(bloom.finale);this.finish();paint()
 },
 finish(){
  this.done=true;this.erase();
  $('skipFire').hidden=$('showPause').hidden=true;
  $('kindness').hidden=$('fireActions').hidden=false;
  $('comfort').textContent=this.randomWord();
  $('sail').focus({preventScroll:true})
 },
 returnToBoat(again){
  const p=this.prior;if(!p)return;
  this.erase();sparkSounds.stop();bloom.stop();
  $('festivalUI').hidden=true;$('game').classList.remove('inShow');
  scene=p.scene;Object.assign(b,p.b);T=p.T;
  orbit=p.orbit;targetOrbit=p.targetOrbit;zoom=p.zoom;targetZoom=p.targetZoom;
  lastInput=p.lastInput;ripples=p.ripples;bugs=p.bugs;focusBug=p.focusBug;sparks=p.sparks;wish=p.wish;
  night.tilt=p.tilt;night.target=p.target;
  this.prior=null;this.paused=false;
  keys.clear();pointer=null;if(!gl)soft.previous=null;
  syncNight();scoreUI();paint();save();
  prev=performance.now();
  if(again){this.select((this.style+1)%3);this.open()}
  else $('sendFire').blur()
 },
 spell(){
  const t=bloom.time;
  if(!this.letters.length)return;
  if(t>bloom.main+.52){this.erase();return}
  const p=toScreen(bloom.rocketTip||bloom.shells[0].p);
  const words=$('flightWords'),u=fireEase((t-bloom.main)/.49);
  const h=words.offsetHeight;
  words.style.left=clamp(p[0]*W,.425*W,.575*W)+'px';
  words.style.top=clamp(p[1]*H-24,h+22,H-22)+'px';
  words.style.opacity=fireEase(t/.32)*(1-u);
  words.style.transform='scale('+(1-.16*fireEase(t/bloom.main))+')';
  if(u>0)for(const {el,x,y,spin} of this.letters){
   const r=min(W,H)*.36*u;
   el.style.transform='translate('+r*x+'px,'+r*y+'px) rotate('+spin*u+'deg) scale('+(1-.88*u)+')';
   el.style.color='#ffda77'
  }
 },
 tick(dt){
  if(this.paused)return;
  const old=bloom.time,t=old+dt;T+=dt;
  for(const [at,type,power] of bloom.events)if(old<at&&t>=at){
   if(type==='pop')sparkSounds.pop(power);
   else if(type==='lift')sparkSounds.lift();
   else sparkSounds.plip()
  }
  bloom.seek(t);
  if(!this.done&&t>=bloom.finale)this.finish();
  paint();this.spell()
 },
 key(e,k){
  if(e.repeat){if(k===' ')e.preventDefault();return}
  if(k==='Escape'){e.preventDefault();this.done?this.returnToBoat(false):this.skip()}
  if(k==='m')$('showSound').click();
  if(k===' '&&!this.done){e.preventDefault();this.togglePause()}
  if(k==='p'&&bloom.time>=bloom.main){sparkSounds.stop();picture()}
  if(k==='f')toggleFull()
 }
};
