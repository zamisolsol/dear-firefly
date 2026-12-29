'use strict';
// World space is in metres, Z up. UVs are measured before the wind and water displacement passes.
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],mul=(v,s)=>[v[0]*s,v[1]*s,v[2]*s],dot=(v,u)=>v[0]*u[0]+v[1]*u[1]+v[2]*u[2],norm=v=>mul(v,1/(Math.hypot(...v)||1)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const colorCache=new Map();
function rgb(hex){if(Array.isArray(hex))return hex;if(colorCache.has(hex))return colorCache.get(hex);let n=parseInt(hex,16),a=[(n>>16)/255,((n>>8)&255)/255,(n&255)/255];colorCache.set(hex,a);return a}
function seed(n){let i=(n*1975207+7123123)|0;return (a=0,b=1)=>{i=(Math.imul(i,1664525)+1013904223)|0;return a+(b-a)*(i>>>0)/4294967296}}
function channel(y){return 3.9*sin(.037*y)+2.9*cos(.062*y)-2.9}
function width(y){return 9.55+.78*sin(.061*y)+.52*sin(.136*y)}
function bankX(y,side){return channel(y)+side*width(y)}
const fieldColors=[
 {tree:['b54a29','df712d','be3928','e69a36','b23c27','903539','415548','783033','dc5229'],leaf:['ffbb42','ff8642','b82c18'],rock:['4e4f59','817167','716573'],grass:['b66726','887832','8c8537','675e3a'],mount:['764866','935571','cc7777']},
 {tree:['398453','568734','5f9a3e','31815f','4a9429','8eb831','246646','286537'],leaf:['f9f0e8','ffced9','ffbed4'],rock:['55605f','576970','697770'],grass:['61ae37','91c83e','247c52','649b2c'],mount:['1f6d71','349388','68a692']},
 {tree:['1e566a','1f5c66','275876','375b84','30687a','246662','737198','185064'],leaf:['47e8ea','a7d6ff','88cebb'],rock:['535673','546185','5c5973'],grass:['3c8d82','71a69f','5e9294','5d7a97'],mount:['1b2853','1d3260','2e4077']}
];
class Geo{
 constructor(layer=-1){this.v=[];this.i=[];this.uv=[];this.layer=layer;this.pad=null}
 vertex(p,n,col,m=0,e=0){let k=this.v.length/11;this.v.push(...p,...n,m,...rgb(col),e);
  if(this.layer>=0){
   let id=this.layer,u=p[0],v=p[1];
   if(id===13){u=(p[0]+p[1]*.78)/22;v=p[2]/18}
   else if(id===15){u=p[1]*.65;v=p[2]*.35}
   else if(m===-.95&&this.pad){
    const [x,y,r]=this.pad;u=.5+(p[0]-x)*.5/r;v=.5+(p[1]-y)*.5/r;id=12;
   }else if(id===11){
    if(m<-.8)id=-1;
    else if(m<=-.63){id=10;u=(p[0]+.4*p[1])/3.25;v=(p[2]+.4*p[1])/3.25}
    else if(m<-.4){id=8;u/=1.9;v/=1.9}
    else{u/=1.65;v/=1.65}
   }
   this.uv.push(u,v,id)
  }
  return k}
 tri(a,b,d,col,m=0,e=0){
  let n=norm(cross(sub(b,a),sub(d,a)));if(n[2]<0)n=mul(n,-1);
  this.i.push(this.vertex(a,n,col,m,e),this.vertex(b,n,col,m,e),this.vertex(d,n,col,m,e))
 }
 quad(a,b,d,h,col,m=0,e=0){this.tri(a,b,d,col,m,e);this.tri(a,d,h,col,m,e)}
 tube(a,b,w,r,col,n=7){
  let axis=norm(sub(b,a)),u=norm(cross(axis,abs(axis[2])<.84?[0,0,1]:[1,0,0])),v=cross(axis,u),j=this.v.length/11;
  const wrap=this.layer>=0;
  for(let i=0;i<n+(wrap?1:0);i++){
   let f=TAU*i/n,q=add(mul(u,cos(f)),mul(v,sin(f)));
   this.vertex(add(a,mul(q,w)),q,col);this.vertex(add(b,mul(q,r)),q,col);
   if(wrap){
    const t=this.uv.length-6,uTex=i/n*max(1,Math.round(w*TAU/1.55))+a[0]*.34;
    this.uv[t]=this.uv[t+3]=uTex;this.uv[t+1]=a[2]*.32;
    this.uv[t+4]=a[2]*.32+Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])*.32;
    this.uv[t+2]=this.uv[t+5]=9;
    if(i===n)break;
   }
   let k=j+2*i,l=wrap?k+2:j+2*((i+1)%n);this.i.push(k,l,k+1,k+1,l,l+1)
  }
 }
 ball(center,dim,col,n=10,h=6,rough=0,m=0,e=0,seedVal=0){
  if(!gl&&n<=10){n=Math.min(n,6);h=Math.min(h,4)}
  let j=this.v.length/11;
  const wrap=this.layer>=0,cols=n+(wrap?1:0);
  const layer=m<-.8?-1:m<-.61?10:m<-.4?8:7,period=layer===10?3.8:layer===8?2.3:2.6;
  const repeat=max(1,Math.round((dim[0]+dim[1])*PI/period)),rows=max(.36,dim[2]*PI/period);
  if(this.instances){
   // Every rock and crown retains its proportions, procedural deformation,
   // swatch, wind response and original texture repeat. Only topology is shared.
   const key=(n<<8)|h,c=rgb(col);
   let out=this.instances.get(key);
   if(!out){out=[];this.instances.set(key,out)}
   out.push(center[0],center[1],center[2],rough*cos(seedVal),
            dim[0],dim[1],dim[2],rough*sin(seedVal),
            c[0],c[1],c[2],m,
            repeat,rows,layer,e);
   return
  }
  for(let k=0;k<=h;k++){
   let phi=PI*k/h,z=-cos(phi),xy=sin(phi);
   for(let i=0;i<cols;i++){
    let a=TAU*i/n+.29*k,dir=[cos(a)*xy,sin(a)*xy,z],rr=1+rough*(.6*sin(dir[0]*6.5+seedVal+z*2.4)+.4*cos(dir[1]*9.3+z*3));
    let pt=add(center,[dir[0]*dim[0]*rr,dir[1]*dim[1]*rr,dir[2]*dim[2]*rr]);
    this.vertex(pt,norm([dir[0]/dim[0],dir[1]/dim[1],dir[2]/dim[2]]),mul(rgb(col),1+(rr-1)*.7+min(0,z)*.15),m,e);
    if(wrap){
     const o=this.uv.length-3;
     this.uv[o]=a/TAU*repeat+center[0]*.412;
     this.uv[o+1]=k/h*rows+center[1]*.29;this.uv[o+2]=layer;
    }
    if(k>0&&i<n){let f=j+k*cols+i,l=wrap?f+1:j+k*n+((i+1)%n);if(k>1)this.i.push(f-cols,l-cols,f);if(k<h)this.i.push(f,l-cols,l)}
   }
  }
 }
 finish(){return meshFrom(new Float32Array(this.v),new Uint32Array(this.i),false,this.uv.length?new Float32Array(this.uv):null)}
}
// One unit mesh per (longitude, latitude) resolution. The vertex colours
// hold basis functions of the shape noise, evaluated once at creation.
function shoreTemplate(n,h){
 const g=new Geo(11);
 g.ball([0,0,0],[1,1,1],'ffffff',n,h);
 for(let k=0;k<=h;k++)for(let i=0;i<=n;i++){
  const index=k*(n+1)+i,j=index*11;
  const phase=g.v[j]*6.5+g.v[j+2]*2.4;
  g.v[j+7]=.6*sin(phase);g.v[j+8]=.6*cos(phase);
  g.v[j+9]=.4*cos(g.v[j+1]*9.3+g.v[j+2]*3);
  g.uv[index*3]=i/n+.29*k/TAU;g.uv[index*3+1]=k/h
 }
 return g.finish()
}
function mountains(){
 const G=new Geo(13),rs=seed(scene+10);
 const pal=fieldColors[scene].mount;
 for(let l=0;l<3;l++){
  let last=[];
  for(let i=0;i<=260;i++){
   const a=i*TAU/260,d=66+l*27,edge=scene===0?.064:.075;
   const height=(edge+.022*l+.055*(1-cos(2*a))+.033*sin(a*11+l*4)+.017*sin(29*a+l)+rs(-.009,.009))*d+1.6;
   let row=[];
   for(let s=0;s<=5;s++){
    let r=d-(5-s)*4.65+.9*sin(a*23+s);
    const pt=[r*sin(a),r*cos(a),height-(5-s)*4.9+rs(-.6,.6)];row.push(pt);
    if(i&&s)G.quad(last[s-1],last[s],pt,row[s-1],pal[l]);
   }
   last=row;
  }
 }
 return G.finish()
}
function grove(G,x,y,z,h,c,rs,lod){
 let trunk=scene===2?'392d44':'552c29',origin=[x,y,z-.24],node=[x+rs(-.09,.09)*h,y,z+.49*h];
 G.tube(origin,node,.059*h,.033*h,trunk,lod?5:9);
 for(let j=0;j<(lod?4:7);j++){
  let a=j*2.399+rs(-.28,.28),d=j===0?0:h*rs(.19,.32);
  let q=[node[0]+d*cos(a),node[1]+d*sin(a),z+h*(j===0?.97:rs(.57,.92))],r=rs(.228,.318)*h;
  let split=add(mul(node,.56),mul(q,.44));split[2]-=h*.062;
  G.tube(node,split,h*.029,h*.019,trunk,5);G.tube(split,q,h*.019,.03,trunk,5);
  let tone=mul(rgb(c),rs(.71,1.15));
  G.ball(q,[r,r*.87,r*.77],tone,lod?7:(gl?15:9),lod?5:(gl?10:6),.164,-.66,0,rs(0,20));
  if(!lod){
   for(let k=0;k<(gl?27:10);k++){
    let theta=rs(0,TAU),v=rs(-.87,.96),r2=r*sqrt(1-v*v)*rs(.85,1.19);
    let o=add(q,[r2*cos(theta),r2*sin(theta)*.88,v*r*.79]),sz=r*rs(.082,.219);
    let bright=mul(tone,rs(.87,1.21)+v*.14);
    let left=add(o,[sz*cos(theta),sz*sin(theta),rs(-.16,.13)*r]),right=add(o,[-sz*sin(theta),sz*cos(theta),sz*.38]);
    if(gl){
     const n=norm(sub(o,q)),nn=norm(add(n,[.01,.01,.32])),side=mul(sub(right,o),.64);
     const root=add(o,mul(n,-sz*.82)),tip=add(left,[0,0,-sz*.45]);
     const t=G.vertex(tip,n,bright,-.68),mid=G.vertex(add(o,[0,0,sz*.18]),nn,bright,-.68);
     const l=G.vertex(add(o,side),n,tone,-.68),rt=G.vertex(sub(o,side),n,tone,-.68),u=G.vertex(root,n,tone,-.68);
     G.i.push(u,l,mid,u,mid,rt,l,t,mid,mid,t,rt);
    }else{
     G.tri(o,left,right,bright,-.68);
     G.tri(add(o,[-sz*.58,sz*.3,-sz*.67]),left,right,bright,-.68);
    }
   }
  }
 }
}
function lilies(G,x,y,rs){
 let tint=scene===1?'459750':(scene===0?'3f7c57':'286b79');
 for(let i=0;i<8;i++){
  let a=rs(0,TAU),d=i===0?0:rs(.34,1.1),r=i===0?.36:rs(.14,.38),pt=[x+d*cos(a),y+d*sin(a),rs(.049,.075)];
  let q=mul(rgb(tint),rs(.82,1.14));G.pad=[pt[0],pt[1],r];
  for(let k=1;k<15;k++){
   let v=a+k*.418;
   G.tri(pt,add(pt,[r*cos(v),r*sin(v),.028]),add(pt,[r*cos(v+.418),r*sin(v+.418),.028]),q,-.95)
  }
 }
 G.pad=null;
 if(rs()<.7){
  const color=scene===2?'b7d6ff':'ff8b9c';
  for(let i=0;i<12;i++){
   let a=i*2.4,r=i<7?.285:.19,sz=i<7?.16:.25;
   let base=[x,y,.083],tip=add(base,[r*cos(a),r*sin(a),sz]);
   let mid=add(base,[r*cos(a)*.65,r*sin(a)*.65,.033]);
   G.quad(base,add(mid,[-.082*sin(a),.082*cos(a),0]),tip,add(mid,[.082*sin(a),-.082*cos(a),0]),i<7?color:'ffe6d7',-.92,.32)
  }
  G.ball([x,y,.195],[.093,.093,.086],'ffb83b',7,4,0,-.94,.45);
 }
}
function routeAt(y){return (y%118+118)%118}
function chunk(id){
 let G=new Geo(11),waterfall=new Geo(15),props=[],rs=seed(id*13+1005+scene*7),pal=fieldColors[scene],any=a=>a[Math.floor(rs(0,a.length))],start=id*18;
 if(gl)G.instances=new Map();
 function ground(y,l,s){return [bankX(y,s)+l*s,y,-.31+Math.min(1,l)*1.06+l*(.25+.18*sin(y*.29+s)+.07*sin(l*1.6+y*.2))]}
 for(let s of [-1,1]){
  let last=[];
  for(let j=0;j<=18;j++){
   let y=start+j,row=[];
   for(let k=0;k<12;k++){
    let pt=ground(y,k<3?k*.62:(k-2)*2.65,s);row.push(pt);
    if(j&&k)G.quad(last[k-1],last[k],pt,row[k-1],k<=2?'686054':pal.grass[3])
   }
   last=row;
  }
  for(let j=0;j<(gl?27:18);j++){
   let y=start+rs(0,18),r=rs(.32,1.56),x=bankX(y,s)+s*rs(-.47,.75);
   G.ball([x,y,.08],[r*1.04,r,r*rs(.65,1.34)],any(pal.rock),gl?13:8,gl?8:5,.18,0,0,rs(0,60));
   if(rs()>.5)G.ball([x,y,r*.72],[r*.76,r*.85,r*.32],any(pal.grass),8,4,.14,-.51)
  }
  for(let j=0;j<(gl?68:34);j++){
   let y=start+rs(0,18),pt=ground(y,rs(.57,1.4),s),q=any(pal.grass);
   for(let k=0;k<(gl?6:4);k++){
    let x=rs(-.3,.3),h=rs(.2,1.05);
    G.tri(add(pt,[x-.043,0,-.24]),add(pt,[x+.043,0,-.24]),add(pt,[x+rs(-.29,.29),rs(-.25,.25),h]),q,-.71)
   }
   if(j%3===0)G.ball(add(pt,[0,0,.15]),[rs(.59,1.3),.76,.63],any(pal.tree),8,5,.21,-.52)
  }
  // Low riverside shrubs, reeds and wildflowers between the trunks.
  const bush=seed(3731+id*15+s*3+scene*47);
  for(let j=0;j<(gl?17:6);j++){
   let y=start+bush(0,18),off=bush(1.3,8.6),base=ground(y,off,s),sz=bush(.52,1.55);
   const tint=pal.grass[Math.floor(bush(0,3))];
   let tone=mul(rgb(tint),bush(.62,.95));
   for(let k=0;k<(gl?4:2);k++){
    let a=k*2.4+j,r=bush(.37,.72)*sz,pt=add(base,[cos(a)*sz*.55,sin(a)*sz*.65,r*.41]);
    G.ball(pt,[r*1.52,r*1.18,r*.94],mul(tone,bush(.81,1.32)),gl?10:6,gl?6:4,.19,-.52,0,bush(0,50));
   }
   if(gl&&off<5)for(let k=0;k<17;k++){
    let p=ground(y+bush(-.96,.96),bush(.9,1.85),s),h=bush(.34,1.16);
    let tip=add(p,[bush(-.24,.24),bush(-.12,.12),h]);
    G.tri(add(p,[0,.042,-.23]),add(p,[0,-.042,-.23]),tip,tint,-.65);
    if(k%3===1)G.ball(tip,[.066,.069,.115],scene===2?'a39cea':scene===1?'fff1cc':'ffb446',6,4,.13,-.61,.26);
   }
  }
  for(let j=0;j<(gl?14:10);j++){
   let y=start+rs(0,18),off=j<6?rs(1.3,5.6):rs(5.7,18),t=routeAt(y);
   if((s===-1&&abs(t-18)<5&&off<8)||(scene===1&&s===1&&abs(t-15)<6&&off<4))continue;
   let pt=ground(y,off,s),h=rs(4.8,10.3)+max(0,off-4)*.32;
   grove(G,...pt,h,any(pal.tree),rs,off>6);
  }
  for(let j=0;j<3;j++){
   let y=start+rs(0,18),x=bankX(y,s)-s*rs(1.52,4.48);lilies(G,x,y,rs)
  }
 }
 for(let k=Math.floor(start/118);k<=Math.floor((start+18)/118);k++){
  let oy=118*k,Y=oy+18;
  if(Y>=start&&Y<start+18&&scene!==1){
   let pos=[bankX(Y,-1)+.32,Y,.83];props.push({type:'house',pos,yaw:.88});
   G.ball([pos[0],Y,-.38],[4.28,4.16,1.19],'555260',14,7,.066)
  }
  Y=oy+(scene===2?31:73);
  if(Y>=start&&Y<start+18)props.push({type:'bridge',pos:[channel(Y),Y,0],yaw:0});
  Y=oy+15;
  if(scene===1&&Y>=start&&Y<start+18){
   let x=bankX(Y,1);
   for(let i=0;i<20;i++){
    let y=Y+rs(-5.8,5.8);G.ball([x+1.83,y,rs(1,3.2)],[rs(1.75,2.38),2.2,rs(3.3,5.4)],any(pal.rock),10,6,.18)
   }
   for(let k=0;k<34;k++){
    let p=k*.22-3.4,y=p+Y,h=6.6-.24*abs(p),x0=x-.77+.15*sin(k);
    if(k===12||k===4||k===28)continue;
    for(let j=0;j<14;j++){
     let fn=t=>[x0-1.6*t,y,h*(1-t*t)];
     let a=fn(j/14),b=fn((j+1)/14);
     waterfall.quad(a,b,add(b,[0,.235,0]),add(a,[0,.235,0]),'b6f2ff')
    }
    G.ball([x0-1.62,y,.02],[.36,.41,rs(.1,.57)],'cbf7ff',7,4,.17,-.92,.51)
   }
  }
 }
 if(gl)for(const [key,rows] of G.instances)G.instances.set(key,new Float32Array(rows));
 return {id,terrain:G.finish(),falls:waterfall.i.length?waterfall.finish():null,props,instances:G.instances}
}
function grid(){
 const g=new Geo(),n=120,f=136;
 for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
  let u=(i/n-.5)*2,v=(j/n-.5)*2;
  let k=g.vertex([f*u*(.2+u*u),f*v*(.2+v*v),0],[0,0,1],'013058');
  if(i*j)g.i.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
 }
 return g.finish();
}
