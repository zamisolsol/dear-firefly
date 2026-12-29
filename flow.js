'use strict';
const $=id=>document.getElementById(id),view=$('view'),dialog=$('dialog'),water=$('water');
const {sin,cos,PI,exp,abs,max,min,pow,sqrt,atan2}=Math,TAU=2*PI,rand=(a=0,b=1)=>a+(b-a)*Math.random(),pick=a=>a[Math.floor(rand(0,a.length))],clamp=(n,a,b)=>max(a,min(n,b)),mix=(a,b,t)=>a+(b-a)*t,fade=v=>clamp(v,0,1);
const places=[
{name:'노을 여울',file:'river',tag:'단풍 사이로 번지는 저녁빛',note:'오늘 하루도 수고했어. 남은 걱정은 강물에 띄워 보내자.',sky:'#ffcc73',light:.546,shade:'#061e36',bank:.53,petals:['#ffae38','#ef6a35','#ffca63','#b93f24']},
{name:'초록 물안개',file:'forest',tag:'숲과 작은 폭포가 깨어나는 아침',note:'잠깐 멈추니까, 잎사귀에 맺힌 아침이 보였어.',sky:'#f6ffcb',light:.52,shade:'#07373c',bank:.57,petals:['#ffffe5','#ffbace','#ffd6cb','#fff6de']},
{name:'달빛 나루',file:'moon',tag:'달빛과 은하수가 흐르는 밤 · HDRI',note:'작은 불빛 하나가 밤새 네 곁을 지켜 줄 거야.',sky:'#c9edff',light:.565,shade:'#081d46',bank:.52,petals:['#b4ccef','#6dc2cd','#fff0bb','#79a0e3']}
];
const goal=6,saveKey='riverglow:1';
let saved={};
try{saved=JSON.parse(localStorage.getItem(saveKey))||{}}catch{}
let scene=[0,1,2].includes(saved.scene)?saved.scene:0;
const lights=places.map((_,i)=>Math.max(0,Math.floor(Number(saved.lights?.[i])||0)));
let distance=max(0,Number(saved.distance)||0),distShown=-1;
function save(){try{localStorage.setItem(saveKey,JSON.stringify({scene:festival.prior?.scene??scene,lights,distance,muted:settingsChosen?muted:undefined,skies:skyPrefs,fx}))}catch{}}
let muted=saved.muted!==false,unlocked=false,audioCtx;
let tab='',pointer=null,lastInput=-100,lastRing=-1,focusBug=null,noticeUntil=0,hintStep=0,keys=new Set();
const icon=id=>'<svg><use href="#'+id+'"/></svg>';
function setIcon(el,name,label,key=''){el.innerHTML=icon(name);el.title=label+key;el.setAttribute('aria-label',label)}
function updateSound(){
 setIcon($('audio'),muted?'mute':'vol',muted?'물소리 켜기':'물소리 끄기',' (M)');
 water.volume=.55;
 if(muted||document.hidden||tab==='pause'){water.pause();return}
 water.play().catch(()=>{if(!muted&&tab!=='pause'&&!document.hidden){muted=true;updateSound()}});
}
function unlock(){
 if(!unlocked){
  unlocked=true;
  try{audioCtx=new (window.AudioContext||window.webkitAudioContext)()}catch{}
  if(!settingsChosen)muted=false;
  updateSound();
 }
 if(audioCtx?.state==='suspended')audioCtx.resume().catch(()=>{});
}
let settingsChosen=typeof saved.muted==='boolean';
function toggleSound(){let want=!muted;settingsChosen=true;muted=want;unlock();updateSound();save()}
function bubble(big=false){
 if(muted||!audioCtx||audioCtx.state!=='running')return;
 const t=audioCtx.currentTime,osc=audioCtx.createOscillator(),gain=audioCtx.createGain();
 const f=big?rand(740,880):rand(310,470);
 osc.frequency.setValueAtTime(f*.68,t);osc.frequency.exponentialRampToValueAtTime(f*1.45,t+.052);
 gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(big?.042:.027,t+.009);
 gain.gain.exponentialRampToValueAtTime(.0001,t+(big?.28:.115));osc.connect(gain);gain.connect(audioCtx.destination);osc.start(t);osc.stop(t+.32);
}
function notice(str,sec=3){$('notice').textContent=str;$('notice').classList.add('visible');noticeUntil=performance.now()+sec*1000}
function scoreUI(){
 $('score').textContent=lights[scene]%goal;
 document.querySelectorAll('.dots i').forEach((el,i)=>el.classList.toggle('lit',i<lights[scene]%goal));
 $('placeName').textContent=places[scene].name;
}
let W=innerWidth,H=innerHeight,T=0,prev=0,lastSave=0;
const b={x:0,y:0,lane:0,tx:0,vx:0,speed:1.18,targetSpeed:1.18,heading:0,turn:0};
let ripples=[],sparks=[],bugs=[],wish=[],dragCam=false,orbitX=0,orbitY=0,hintExpiry=0;
function resize(){W=innerWidth;H=innerHeight;setPixels()}
function newBug(x,y){
 let z=rand(.38,1.13);
 return {x:channel(y)+x,y,z,pt:[channel(y)+x,y,z],phase:0,seed:rand(1,88)}
}
function init(){
 night.tilt=night.target=0;
 Object.assign(b,{x:0,y:0,lane:0,tx:0,vx:0,speed:1.18,targetSpeed:1.18,heading:0,turn:0});
 orbit=targetOrbit=0;targetZoom=zoom=1;
 wish=[];sparks=[];ripples=[];focusBug=null;pointer=null;lastInput=-100;
 bugs=[newBug(-2.65,1.55),newBug(2.25,4.12),newBug(-1.62,8.8),newBug(1.9,13.65),newBug(-2.55,19.45),newBug(3.46,25.4),newBug(-.26,31.4),newBug(-3.5,36.4)];
 refresh();camera()
}
function ring(x,y,s=1){ripples.unshift({x,y,s,t:0});if(ripples.length>5)ripples.pop()}
function burst(p,n){
 for(let i=0;i<n;i++)sparks.push({p:[...p],v:[rand(-1.8,1.8),rand(-1.8,1.8),rand(.38,2.36)],life:rand(.49,1.44),t:0})
}
function collect(o){
 burst(o.pt,20);bubble(true);ring(b.x+.9,b.y,.72);lights[scene]++;scoreUI();save();
 if(lights[scene]%goal===0){
  wish.push({x:b.x,y:b.y+1.6,t:0});$('journal').classList.add('new');burst([b.x,b.y+.9,2],30);
  notice(lights[scene]===goal?places[scene].name+'의 엽서를 받았어요':'소원등이 하늘로 떠올랐어요',3.5);
 }
 $('counter').animate?.([{transform:'scale(1)'},{transform:'scale(1.08)'},{transform:'scale(1)'}],{duration:440});
 if(focusBug===o)focusBug=null;
 if(hintStep===1){hintStep=2;$('hint').classList.add('hidden')}
}
function move(dt){
 T+=dt;
 night.tilt=mix(night.tilt,night.target,1-exp(-dt*4));
 const ix=Number(keys.has('ArrowRight')||keys.has('d'))-Number(keys.has('ArrowLeft')||keys.has('a'));
 const iy=Number(keys.has('ArrowUp')||keys.has('w'))-Number(keys.has('ArrowDown')||keys.has('s'));
 if(ix||iy){interact(false);focusBug=null;b.tx+=ix*dt*4.2*(cos(orbit)>=0?1:-1);b.targetSpeed=1.2+iy*1.4}
 if(keys.has('q'))targetOrbit-=1.32*dt;if(keys.has('e'))targetOrbit+=1.32*dt;
 if(focusBug){
  const o=focusBug;b.tx=o.x-channel(o.y);b.targetSpeed=clamp((o.y-b.y)*.78,.66,3.45);
 }else if(T-lastInput>5.8&&pointer===null){b.tx=mix(b.tx,.52*sin(T*.29),1-exp(-dt*.53));b.targetSpeed=1.18}
 else if(T-lastInput>.45&&!iy)b.targetSpeed=1.18;
 b.tx=clamp(b.tx,-5.3,5.3);
 b.vx+=dt*(6.6*(b.tx-b.lane)-4.55*b.vx);
 b.vx=clamp(b.vx,-3.8,3.8);b.lane=clamp(b.lane+b.vx*dt,-5.35,5.35);
 b.speed=mix(b.speed,clamp(b.targetSpeed,.25,3.5),1-exp(-dt*3.4));
 const x0=b.x;let chunkOrigin=Math.floor(b.y/18);
 b.y+=b.speed*dt;b.x=channel(b.y)+b.lane;
 let tangent=(channel(b.y+1)-channel(b.y-1))*.5;
 b.turn=mix(b.turn,clamp(b.vx*.27,-.9,.9),1-exp(-dt*5.4));b.heading=tangent+b.turn;
 distance+=Math.hypot(b.x-x0,dt*b.speed);
 if(Math.floor(distance)!==distShown){distShown=Math.floor(distance);$('distance').textContent=distShown.toLocaleString('ko-KR')+' m'}
 if(T-lastSave>4){save();lastSave=T}
 if(chunkOrigin!==Math.floor(b.y/18))streamTerrain();
 zoom=mix(zoom,targetZoom,1-exp(-dt*5));orbit=mix(orbit,targetOrbit,1-exp(-dt*5));
 for(let o of bugs){
  const drift=.21*sin(T*1.33+o.seed);
  if((Math.hypot(b.x-o.x-drift,b.y-o.y)<1.57)||(o===focusBug&&b.y>=o.y-.95&&Math.abs(b.x-o.x)<2.4)||o.phase>0){
   if(!o.phase)o.start=o.pt;
   o.phase+=dt*1.6;let u=fade(o.phase);
   o.pt=add(add(mul(o.start,1-u),mul([b.x+1.05,b.y-.46,1.59],u)),[0,0,.64*sin(u*PI)]);
   if(u>=1){o.done=true;collect(o)}
  }else{
   o.pt=[o.x+drift,o.y+.115*cos(T+o.seed),o.z+.14*sin(T*1.82+o.seed)];
   if(b.y>o.y+5){o.done=true;if(focusBug===o)focusBug=null}
  }
 }
 bugs=bugs.filter(o=>!o.done);
 while(bugs.length<8){let y=max(b.y+3,...bugs.map(o=>o.y))+rand(3.35,5.65);bugs.push(newBug(rand(-4.35,4.35),y))}
 for(let r of ripples)r.t+=dt;ripples=ripples.filter(r=>r.t<2);
 for(let s of sparks){s.t+=dt;s.p=add(s.p,mul(s.v,dt));s.v[2]-=dt*2.62}
 sparks=sparks.filter(s=>s.t<s.life);
 for(let w of wish)w.t+=dt;
 wish=wish.filter(w=>w.t<11);
 if((hintStep===1&&T>hintExpiry)||(hintStep===0&&T>18)){hintStep=2;$('hint').classList.add('hidden')}
}
function interact(sound=true){
 if(sound)unlock();lastInput=T;
 if(!hintStep){
  hintStep=1;hintExpiry=T+5.3;
  $('hint').innerHTML=icon('bug')+'<span>반딧불이를 눌러 따라가 보세요</span>';
  $('hint').querySelector('svg').style.stroke='none'
 }
}
function steer(e,down){
 const x=e.clientX/W,y=e.clientY/H;interact();
 const wp=unproject(x,y);let score=clamp(W*.045,35,63);focusBug=null;
 for(let o of bugs){
  let scr=toScreen(o.pt),d=Math.hypot((scr[0]-x)*W,(scr[1]-y)*H);
  if(scr[2]>0&&d<score&&o.y>b.y-1.1){focusBug=o;score=d}
 }
 b.tx=clamp(wp[0]-channel(wp[1]),-5.3,5.3);b.targetSpeed=clamp((wp[1]-b.y)*.45+1.13,.33,2.88);
 if(down||T-lastRing>.18){ring(wp[0],wp[1],down?1:.48);lastRing=T;if(down)bubble()}
}
function cycleCamera(){
 targetOrbit=(Math.round(targetOrbit/(PI*.5))+1)*PI*.5;
 if(abs(targetOrbit)>TAU*5){let old=TAU*Math.round(targetOrbit/TAU);targetOrbit-=old;orbit-=old}
 const idx=((Math.round(targetOrbit/(PI*.5))%4)+4)%4;
 notice(['뒤에서 보기','옆에서 보기','정면에서 보기','옆에서 보기'][idx],1.35);
}
function resetCamera(){night.target=0;syncNight();targetOrbit=TAU*Math.round(orbit/TAU);targetZoom=1;notice('기본 시점',1.1)}
view.addEventListener('contextmenu',e=>e.preventDefault());
view.addEventListener('wheel',e=>{if(tab||bloom.active)return;e.preventDefault();targetZoom=clamp(targetZoom+e.deltaY*.00071,.59,1.34)},{passive:false});
view.addEventListener('pointerdown',e=>{
 if(!loaded||tab||bloom.active||pointer!==null)return;
 if(!$("skyPanel").hidden){closeSky();return}
 pointer=e.pointerId;view.setPointerCapture(pointer);
 dragCam=night.target>0||e.button===2||e.button===1||e.shiftKey||e.clientY<H*.32;
 if(dragCam){orbitX=e.clientX;orbitY=e.clientY;unlock()}else steer(e,true)
});
view.addEventListener('pointermove',e=>{
 if(e.pointerId!==pointer||tab)return;
 if(dragCam){
  targetOrbit-=(e.clientX-orbitX)*5.5/W;if(!night.target)targetZoom=clamp(targetZoom+(e.clientY-orbitY)*1.4/H,.59,1.34);
  orbitX=e.clientX;orbitY=e.clientY
 }else steer(e,false)
});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])view.addEventListener(ev,e=>{if(pointer===e.pointerId){pointer=null;dragCam=false}});
