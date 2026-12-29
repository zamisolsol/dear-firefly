'use strict';
// Short, cached stereo waveforms. Bursts cost one source and gain each.
const sparkSounds=(()=>{
 const hz=24000,turn=2*Math.PI,random=Math.random,exp=Math.exp,sine=Math.sin;
 const bank=new Map(),voices=new Set();
 let context,lastDrop=-1,lastBoom=-1;
 function stop(){
  for(const source of voices){source.stop();source.disconnect()}
  voices.clear();lastDrop=lastBoom=-1
 }
 function make(kind){
  const count=Math.floor(hz*[1.3,1.82,.34][kind]);
  const clip=context.createBuffer(2,count,hz),l=clip.getChannelData(0),r=clip.getChannelData(1);
  let bass=0,soft=0,air=0,phase=0,wander=0;
  for(let i=0;i<count;i++){
   const t=i/hz,n=random()*2-1;
   bass+=.043*(n-bass);soft+=.32*(n-soft);air+=.74*(n-air);
   let v;
   if(kind===0){
    // A moving band of air and a breathy upward whistle.
    wander+=.013*(n-wander);
    phase+=turn/hz*(360+505*t+265*t*t+310*wander);
    const puff=(1-exp(-t*65))*exp(-t*6.8);
    const rush=(1-exp(-t*12))*exp(-t*1.9)*Math.min(1,(1.24-t)*4);
    v=puff*(.62*bass+.16*soft)+Math.max(0,rush)*(.16*(soft-bass)+(.014+.2*wander)*sine(phase)+.035*t*(air-soft));
   }else if(kind===1){
    // An expanding pressure wave, followed by diffuse, low thunder.
    phase+=turn/hz*(44+94*exp(-t*22));
    const body=.139*sine(phase)+.056*sine(1.78*phase);
    v=(1-exp(-t*139))*(body*exp(-t*5.6)+.81*bass*exp(-t*4.1)+.31*(soft-bass)*exp(-t*18));
   }else{
    phase+=turn/hz*(1090-685*exp(-t*31));
    v=(1-exp(-t*265))*(.054*sine(phase)*exp(-t*24)+.062*soft*exp(-t*66));
   }
   l[i]=r[i]=v
  }
  if(kind===1){
   // Small grains spread sideways and thin out as embers descend.
   for(let j=0;j<65;j++){
    const t=.064+1.16*random()**1.56,k=Math.floor(t*hz),pan=random();
    const volume=(.046+.12*random())*exp(-1.33*t),decay=67+random()*122;
    const gL=Math.sqrt(1-pan),gR=Math.sqrt(pan),fade=exp(-decay/hz);
    let a=0,b=0,envelope=volume;
    for(let i=0;i<.075*hz;i++){
     a+=.68*(2*random()-1-a);b+=.17*(a-b);
     const v=(a-b)*envelope*Math.min(1,i*1800/hz);envelope*=fade;
     l[k+i]+=v*gL;r[k+i]+=v*gR
    }
   }
  }
  // Damped early reflections from opposite banks.
  for(let side=0;side<2;side++){
   const out=side?r:l,delay=Math.floor(hz*(kind===2?.049:.153)*(side?1.32:1));
   let echo=0;
   for(let i=delay;i<count;i++){
    echo+=.37*(out[i-delay]-echo);
    out[i]+=echo*(kind===1?.255:.154);
    if(i>count-480)out[i]*=(count-i)/480
   }
  }
  return clip
 }
 function play(kind,level,rate){
  if(muted||document.hidden||tab==='pause'||!audioCtx||audioCtx.state!=='running'||!audioCtx.createBufferSource)return;
  if(context!==audioCtx){stop();context=audioCtx;bank.clear()}
  const t=context.currentTime;
  if(kind===2){if(t-lastDrop<.115)return;lastDrop=t}
  if(kind===1){if(t-lastBoom<.065)return;if(t-lastBoom<.23)level*=.59;lastBoom=t}
  if(!bank.has(kind))bank.set(kind,make(kind));
  const source=context.createBufferSource(),gain=context.createGain();
  source.buffer=bank.get(kind);source.playbackRate.value=rate;
  gain.gain.value=level;source.connect(gain);gain.connect(context.destination);
  voices.add(source);
  source.onended=()=>{voices.delete(source);source.disconnect();gain.disconnect()};
  source.start()
 }
 return {
  lift:(seconds=1.6)=>play(0,.9,Math.max(.68,Math.min(1.72,1.3/seconds))),
  pop:(strength=1)=>play(1,Math.min(1.1,Math.max(0,strength)),.92+.16*random()),
  plip:()=>play(2,.54+.34*random(),.69+.64*random()),
  stop
 }
})();
