'use strict';
// World-space fireworks, in metres and seconds. Only numbers enter this simulation.
const fireEase=x=>{x=fade(x);return x*x*(3-2*x)};
const fireColors=[
 ['ffae39','ffdc75','fff3bd','ff7b40','ffbcea','ffdf89'],
 ['ff548e','ff93be','ffe7cd','ff6b63','ed94ff','ffc657'],
 ['42e5ff','8faeff','d5ffff','a16bff','83ffca','ffe59a']
].map(p=>p.map(rgb));
const bloom={
 active:false,time:0,main:2.25,finale:9.65,
 lines:[],flares:[],chips:[],lamps:[],rings:[],events:[],
 start(n,palette=0){
  const r=seed(n),pick1=a=>a[Math.floor(r(0,a.length))],colors=this.colors=fireColors[palette];
  this.cachedBank=null;
  this.active=true;this.time=0;this.style=palette;this.shells=[];this.fall=[];this.events=[];
  this.compact=fade((1.48-W/H)/1.03);
  const compact=this.compact,scale=1-.258*compact;
  const y0=b.y,x0=b.x;
  this.tube=[x0+1.06*cos(b.heading)-.4*sin(b.heading),y0-1.06*sin(b.heading)-.4*cos(b.heading),1.58];
  // Stage all shells in the same local frame as the over-the-shoulder camera.
  const bend=(channel(y0+12)-channel(y0-5))/17;
  const yaw=this.axis=clamp(bend*.64,-.19,.19);
  this.world=(x,y,z)=>[x0+cos(yaw)*x+sin(yaw)*y,y0+cos(yaw)*y-sin(yaw)*x,z];
  this.buds=[];
  this.heldShot=0;
  this.gold=rgb('ffca63');this.white=rgb('fff5c9');
  // Outer peony, a soft inner pistil, two offset shells and a final double ring.
  const shell=(t,p,radius,count,tint,shape)=>{
   const sh={t,p:this.world(...p),radius:radius*scale,tint,stars:[],shape};
   this.shells.push(sh);this.events.push([t,'pop',shape===0?1:shape===2?.7:.48]);
   const normal=atan2(p[2]-2.18,p[1]+5.45),tilt=normal*(shape===2?.94:.64);
   for(let i=0;i<count;i++){
    const band=i/count,inner=band>.71&&shape!==2;
    const u=r(-1,1),phi=shape===2?TAU*Math.floor(i/2)/(count/2)+i%2*.054:2.39996*i+r(-.07,.07),ring=shape===2||(!inner&&i%5<2);
    let side=ring?r(-.17,.17):u*.83;
    const a=sqrt(1-side*side),s=shape===2?1:r(.86,1.13)*(inner?r(.21,.71):1);
    let v=[cos(phi)*a,side,sin(phi)*a];
    if(shape===2){
     const d=i%2===0?1:.71;
     v=[cos(phi)*d,.04*sin(phi)*d,sin(phi)*d];
    }
    // Face the ring toward the boat, retaining the depth of the outer peony.
    const forward=v[1]*cos(tilt)-v[2]*sin(tilt);
    v=[v[0]*cos(yaw)+forward*sin(yaw),forward*cos(yaw)-v[0]*sin(yaw),v[2]*cos(tilt)+v[1]*sin(tilt)];
    const thick=i%4===0||shape===2;
    const color=shape===2?pick1([colors[1],colors[5],colors[2]]):inner?pick1([colors[3],colors[4],colors[5],colors[1]]):pick1([colors[1],tint,tint,colors[2]]);
    const life=shape===2?r(.7,1.2):shape===1?r(1.2,2.12):inner?r(1.21,1.96):r(1.72,2.67);
    sh.stars.push({v:mul(v,sh.radius*s),life,color,delay:r(0,.054)+(inner&&shape===0?r(.22,.47):0),k:r(1.48,2.05),
     thick,width:r(.036,.055)*(thick?1.52:1)*(shape===2?.78:1),phase:r(0,TAU),tail:r(.84,1.45)*(palette===0?1.20:1.01),
     drop:shape===2?.38:(palette===0?r(1.9,2.85):r(1.14,2.03))});
   }
   return sh
  };
  const wing=10.12-5.36*compact,lower=compact*3.78;
  const head=shell(this.main,[-.19*scale,18.2,20.76+1.9*compact],10.55,315,colors[0],0);
  shell(2.83,[-wing,8.95,13.31-lower],5.68,128,colors[4],1);
  shell(3.11,[wing,8.87,13.94-lower],5.89,138,colors[3],1);
  shell(3.39,[-.1*scale,16.2,19.21+1.9*compact],5.76,66,colors[2],2);
  // Shorter close-range fans open on the outside, then rush back inwards.
  const edge=8.34-4.32*compact;
  const jewel=[['ff6b96','45dfff'],['ffa639','b680ff'],['ff75aa','65ffd7']][palette].map(rgb);
  shell(3.49,[-edge,2.19,9.81-.18*compact],3.08,85,jewel[0],1);
  shell(3.72,[edge,2.08,9.32-.16*compact],3.14,89,jewel[1],1);
  shell(4.18,[-wing*.76,12.65,17.98-1.65*compact],5.98,122,jewel[1],1);
  shell(4.42,[wing*.78,12.21,17.08-1.65*compact],5.81,112,jewel[0],1);
  shell(4.73,[0,14.85,17.85+1.5*compact],8.55,178,colors[0],0);
  // A second set of small blooms is born at the outer tips of the large shell.
  // Stagger the petals, mirroring their order on either side of the centre.
  for(let i=0;i<16;i++){
   const a=(i+.29)*TAU/16,stars=[];
   const p=this.world(cos(a)*head.radius*.946,18.2-.59*sin(a)*head.radius+r(-.5,.52),19.5+1.9*compact+sin(a)*head.radius*.82);
   const tint=colors[[0,4,3,1,5,4,1,3][i%8]];
   for(let j=0;j<18;j++){
    let theta=j*TAU/18+a*.54+r(-.06,.06);
    const len=scale*r(1.65,2.87);
    stars.push({v:[cos(theta)*len,r(-.66,.66)-sin(theta)*len*.62,sin(theta)*len*.83],c:j%4?tint:colors[2],w:r(.036,.061),phase:r(0,TAU)});
   }
   this.buds.push({t:3.64+abs(i-7.5)*.092+r(0,.092),p,tint,stars})
  }
  // Twin fans arch over the river. Each comet flowers into a small glitter
  // cluster at the end of its parabolic path, just before the falling stars.
  this.comets=[];
  for(const side of [-1,1])for(let i=0;i<11;i++){
   const u=i/10,t=4.32+.45*u+side*.054,h=1.14+r(-.085,.085);
   const base=this.world(side*(2.46-compact*.74),8.4,.34);
   const top=this.world(side*(2.95+7.3*u)*(1-.52*compact),8.2-3.85*u,10.8-3.7*u+1.38*sin(u*PI));
   const color=i%3===0?jewel[+(side>0)]:i%2===0?colors[1]:this.gold;
   const grains=[];
   for(let j=0;j<11;j++){
    const a=(j+u)*2.4,speed=r(.56,2.38);
    grains.push({v:[cos(a)*speed,r(-1.19,1.19),sin(a)*speed],k:r(.52,.8),phase:r(0,TAU)})
   }
   this.comets.push({t,h,base,top,color,grains});
  }
  this.events.push([3.96,'pop',.26],[5.51,'pop',.33],[5.79,'pop',.21]);
  this.events.push([.58,'lift',1]);
  // The long-lived sparks follow a drag trajectory all the way to the river.
  for(let i=0;i<96;i++){
   const id=i<52?i%3:i<81?4+(i%4):8,sh=this.shells[id];
   const impact=r(5.69,8.29)+(sh.t-this.main)*.34;
   let y=r(-2.36,10.45)+y0,x=r(-5.6,5.6)+channel(y);
   if(id&&id!==8)x=mix(x,channel(y)+(sh.p[0]<x0?-1:1)*r(2.6,5.6),.61);
   // Keep the shower close to the boat on narrow screens, even on a bend.
   const center=x0+Math.tan(yaw)*(y-y0);
   const spread=2.25+.23*(y-y0+2.36);
   x=mix(x,center+spread*Math.tanh((x-center)*.17),.86*compact*compact);
   if(abs(x-x0)<1.65&&y-y0<1.9)x+=x>x0?1.9:-1.9;
   x=clamp(x,channel(y)-6.08,channel(y)+6.08);
   const dt=impact-sh.t,p=sh.p,k=r(.23,.42),run=(1-exp(-k*dt))/k;
   // Solve the initial velocity for the designated landing point.
   const g=5.1;
   const v=[(x-p[0])/run,(y-p[1])/run,(g*dt/k-p[2])/run-g/k];
   this.fall.push({sh,impact,x,y,v,k,phase:r(0,TAU),radius:r(.105,.201),turn:r(-2,2),
    drift:r(.24,.48),color:pick1([colors[0],colors[1],colors[5],colors[4],colors[2],this.gold])});
   if(i%6===0)this.events.push([impact,'plip',1])
  }
  this.seek(0)
 },
 obstructs(prop){
  // Only suppress a nearby crossing when the tracking shot would pass
  // straight through its deck. All other river landmarks stay in place.
  const ahead=prop.pos[1]-b.y;
  return prop.type==='bridge'&&ahead>-14&&ahead<5.6
 },
 camera(){
  const t=this.time,aspect=W/H,portrait=fade((1.08-aspect)/.65);
  const up=fireEase((t-.5)/1.78),down=fireEase((t-5.41)/2.77),water=fireEase((t-7.01)/2.24);
  const high=up*(1-down);
  // A continuous dolly and tilt rather than cutting away to a sky-only view.
  // Let the boat stay in the lower third while looking over the rabbit's ears.
  const lift=fireEase((t-.52)/1.31)*(1-down);
  const z=1.74+.31*high+1.93*water+.3*portrait;
  const dist=6.33-1.02*up+1.22*down+1.63*water+portrait*1.85;
  const origin=this.world(0,-dist,z);
  const yaw=this.axis;
  const pitch=-.079+.328*lift-.027*down-.128*water;
  const sy=mix(1.63-.27*portrait,1.0-.164*portrait,high);
  this.heldShot=t>=9.25?2:t>=2.28&&t<=5.41?1:0;
  const f=[sin(yaw)*cos(pitch),cos(yaw)*cos(pitch),sin(pitch)],r=[cos(yaw),-sin(yaw),0];
  cam={eye:origin,f,r,u:cross(r,f),sx:sy/aspect,sy};
 },
 gaze(){
  const t=this.time,pulse=(a,b)=>fireEase((t-a)/(b-a));
  const lift=pulse(.60,2.02)*(1-pulse(5.57,8.31));
  const left=pulse(2.77,3.24)-pulse(3.41,3.94);
  const right=pulse(3.45,3.98)-pulse(4.31,4.96);
  const look=right-left;
  const follow=(this.axis-b.heading)*lift;
  const nod=.062*(pulse(2.25,2.43)-pulse(2.43,2.86))+.045*(pulse(4.73,4.92)-pulse(4.92,5.39));
  return [follow+.29*look+.076*lift*sin(t*3.15),-.092*look+.064*lift*sin(t*2.7),.394*lift+nod-.115*(pulse(7.16,8.4)-pulse(8.49,9.59))]
 },
 flare(p,color,alpha,radius){if(alpha>.002)this.flares.push({p,color,alpha,radius})},
 line(a,b,color,alpha,radius){if(alpha>.006)this.lines.push({a,b,color,alpha,radius})},
 rocket(sh,age){
  const first=sh===this.shells[0],u=1+age/(first?1.67:1.12);
  if(u<0){
   if(first){
    this.rocketTip=this.tube;
    this.flare(this.rocketTip,this.gold,fireEase(this.time/.44),.42)
   }
   return
  }
  const at=v=>{
   const q=1-((1-v)*(1+.088*(1-exp(-v/.088))))**1.39;
   const a=this.tube;
   return [mix(first?a[0]:mix(b.x,sh.p[0],.18),sh.p[0],q)+sin(v*PI*4)*.126,mix(first?a[1]:b.y+4.8,sh.p[1],v),mix(first?a[2]:.25,sh.p[2],first?q*(.65+.35*fireEase(v/.89)):q)]
  };
  const p=at(u);if(first)this.rocketTip=p;
  this.flare(p,this.gold,.78,first?1.08:.61);this.flare(p,this.white,1,.285);
  let a=p;
  for(let j=1;j<=34;j++){
   let v=u-.012*j;if(v<0)break;
   const b=at(v),hot=1-j/35;
   this.line(a,b,this.gold,hot*hot,.071*hot);
   const pos=add(b,[.16*sin(j*29+u*12)*(1-hot),.04,.12*cos(j*11)]);
   this.flare(pos,this.gold,hot*.78,.12+.12*hot);
   a=b
  }
 },
 flower(sh,age){
  const pos=sh.p,center=sh.shape===0;
  if(age<0){if(sh.shape!==2)this.rocket(sh,age);return}
  if(age>3.5)return;
  const f=exp(-age*5.8),glow=(.77*exp(-age*.96)+.94*f)*(center?1:.72);
  if(glow>.016)this.lamps.push({p:pos,color:sh.tint,power:glow});
  this.flare(pos,sh.tint,.39*exp(-age*1.27),sh.radius*(.45+.95*fade(age*2.4)));
  this.flare(pos,this.white,.92*f,sh.radius*.52);
  for(const star of sh.stars){
   let t=age-star.delay;
   if(t<.016||t>star.life+.28)continue;
   const {k,v,phase,color,drop}=star;
   const at=u=>{
    const q=1-exp(-k*u),drift=u*u*.054;
    return [pos[0]+v[0]*q+drift+.031*sin(phase+9*u)*u,
     pos[1]+v[1]*q,pos[2]+v[2]*q-drop*(u-q/k)]
   };
   const life=1-fireEase((t/star.life-.56)/.55);
   const twinkle=.63+.37*cos(phase+t*13)**2;
   let a=at(t);
   let size=(star.thick?.68:.43)*(1+.12*sin(t*24+phase));
   const on=life*twinkle*fireEase(t/(sh.radius<4?.23:.158));
   this.flare(a,color,on,size);
   if(star.thick)this.flare(a,color,on*.2,size*2.44);
   if(star.thick)this.flare(a,this.white,on*.82,size*.33);
   const length=min(star.tail,t*.88),dt=length/10;
   for(let j=1;j<=10;j++){
    const u=t-dt*j,b=at(u),hot=1-j/11;
    const alpha=twinkle*hot*life*(.25+.75*fireEase(t/.34))*(star.thick?1:.86);
    this.line(a,b,color,alpha,star.width*(.37+.7*hot));
    if((j%3===2&&star.thick)||j===3||j===7){
     const flick=sin(phase*9+j*3.37+u*20);
     if(flick>.06)this.flare(add(b,[.095*flick,0,.106*cos(phase+j*4)-.04*j]),this.gold,alpha*flick,.17+.125*flick)
    }
    a=b;
   }
  }
 },
 satellite(s,t){
  if(t<0||t>1.19)return;
  const hot=1-fireEase((t-.42)/.77);
  this.flare(s.p,s.tint,.64*exp(-t*4.2),1.56);
  this.flare(s.p,this.white,.89*exp(-t*12),.7);
  for(const star of s.stars){
   const at=u=>[s.p[0]+star.v[0]*(1-exp(-3.53*u)),s.p[1]+star.v[1]*u,
    s.p[2]+star.v[2]*(1-exp(-3.53*u))-.63*u-1.12*u*u];
   let a=at(t),f=hot*(.66+.34*cos(star.phase+t*20))*fireEase(t/.093);
   this.flare(a,star.c,f,.32);
   this.flare(a,this.white,.76*f,.12);
   for(let i=1;i<=4;i++){
    const p=at(t-i*min(.112,t*.225));
    this.line(a,p,star.c,(1-i*.19)*f*.9,star.w*(1-i*.12));a=p
   }
  }
 },
 fan(s,t){
  if(t<=0||t>s.h+.82)return;
  const at=u=>{
   const v=fade(u/s.h);
   return [mix(s.base[0],s.top[0],v),mix(s.base[1],s.top[1],v),mix(s.base[2],s.top[2],v*(1.8-.8*v))]
  };
  const age=t-s.h,p=at(t),on=fireEase(t/.18)*(1-fireEase(age/.34));
  if(on>.01){
   this.flare(p,s.color,.81*on,.38);
   this.flare(p,this.white,on,.145);
   let prev=p;
   for(let j=1;j<=16;j++){
    const time=min(s.h,t)-j*min(t,.68)/16;
    const q=at(time),hot=on*(1-j/17);
    this.line(prev,q,s.color,hot*.84,.024*hot+.009);
    if(j%2===1)this.flare([q[0]+.068*sin(23*time+j),q[1],q[2]+.055*cos(j+t*4)],this.gold,hot,.106);
    prev=q
   }
  }
  if(age<0)return;
  for(const g of s.grains){
   if(age>g.k)continue;
   const q=add(s.top,mul(g.v,age*(1-.45*age)));
   q[2]-=2.57*age*age;
   const strength=(1-fireEase(age/g.k))*(.52+.44*sin(g.phase+age*15)**2);
   this.flare(q,s.color,strength,.165);
   if(strength>.72)this.flare(q,this.white,strength,.083)
  }
 },
 embers(d,t){
  const u=t-d.sh.t,age=t-d.impact;
  if(u<.1)return;
  const {x,y,v,k,color,phase,radius}=d;
  const g=5.1;
  let p;
  if(age<0){
   const q=(1-exp(-k*u))/k;
   p=add(d.sh.p,[q*v[0],q*v[1],q*v[2]+g*(q-u)/k]);
   const hot=fireEase((t-4.64)/1.11);
   const alpha=(.57+.39*sin(phase+11*u)**2)*(.64+.36*hot);
   this.flare(p,color,alpha,.234+.112*hot);
   this.flare(p,this.white,alpha*.91,.116);
   let tip=p;
   // Trace the same drag solution backwards, so the moving tails converge
   // exactly on the point that emits the splash and the floating foil.
   for(let i=1;i<=6;i++){
    const time=max(0,u-i*(.016+.043*hot)),s=(1-exp(-k*time))/k;
    const a=add(d.sh.p,[s*v[0],s*v[1],s*v[2]+g*(s-time)/k]);
    const energy=(1-i/7)*alpha;
    this.line(tip,a,color,energy,.021+.02*energy);
    if(hot>0&&i%2===0)this.flare(add(a,[.068*sin(phase+i),0,-.02*i]),color,hot*energy,.152);
    tip=a
   }
   if(age<-.1)return
  }else{
   const travel=min(age,15),yaw=phase+age*.9;
   const z=.058+.026*sin(t*2.24+phase)-.19*exp(-age*4.05)*sin(age*9.1);
   p=[x+.17*(sin(yaw)-sin(phase))+.08*sin(.6*age),y-d.drift*travel,z];
   if(age<1.32){
    this.rings.push({x,y,age});
    for(let i=0;i<4;i++){
     const a=i*1.57+phase,dir=.57*age;
     this.flare([x+dir*cos(a),y+dir*sin(a),.048+age*(1.15+.36*sin(a))-3*age*age],color,fade(1-age*1.9),.095)
    }
   }
  }
  const alpha=fade((age+.09)*18);
  if(p[2]<-.008||alpha<=0)return;
  this.chips.push({p,color,alpha,radius,angle:d.turn*age+phase,tilt:.26*sin(age*2.3+phase)});
  this.flare(add(p,[0,0,.016]),color,alpha*(.46+.21*sin(t*3.5+phase)),radius*2.75);
  if(sin(phase+age*2.8)>.87)this.flare(add(p,[.015,0,.051]),this.white,alpha*.93,radius*1.35)
 },
 seek(t){
  // Adapt exposure smoothly for the launch and ease back after impact.
  this.exposure=fireEase((t-.17)/1.06)*(1-fireEase((t-6.08)/2.58));
  this.time=t;this.lines.length=this.flares.length=this.chips.length=this.lamps.length=this.rings.length=0;
  this.rocketTip=null;
  for(const sh of this.shells)this.flower(sh,t-sh.t);
  if(this.lamps.length>4){
   this.lamps.sort((a,b)=>b.power-a.power);this.lamps.length=4
  }
  for(const s of this.buds)this.satellite(s,t-s.t);
  for(const s of this.comets)this.fan(s,t-s.t);
  for(const d of this.fall)this.embers(d,t)
 },
 stop(){this.cachedBank=null;this.active=false;this.time=0;this.lamps.length=this.rings.length=0}
};
