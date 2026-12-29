'use strict';
const gl=view.getContext('webgl2',{alpha:false,antialias:true,depth:true,powerPreference:'high-performance',preserveDrawingBuffer:false});
let cam={},orbit=0,targetOrbit=0,zoom=1,targetZoom=1,models={},world=new Map(),sky,land,lake,points,mount,surface,quality=1,refW,refH,refFB,refColor,refDepth,randTex,glowing=[];
let pointVao,pointVbo,program=null,loaded=false,fpsFrames=0,fpsTime=0;
const I3=[[1,0,0],[0,1,0],[0,0,1]];
function shader(vs,fs){
 let id=gl.createProgram();
 for(let [s,t] of [[vs,gl.VERTEX_SHADER],[fs,gl.FRAGMENT_SHADER]]){
  let a=gl.createShader(t);gl.shaderSource(a,s);gl.compileShader(a);
  if(!gl.getShaderParameter(a,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(a));gl.attachShader(id,a);
 }
 gl.linkProgram(id);if(!gl.getProgramParameter(id,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(id));
 let p={id};for(let i=0;i<gl.getProgramParameter(id,gl.ACTIVE_UNIFORMS);i++){
  const n=gl.getActiveUniform(id,i).name;p[n.replace('[0]','')]=gl.getUniformLocation(id,n)
 }
 return p;
}
function vertexAttr(loc,size,type,unit,stride,off){gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,type,unit,stride,off)}
function meshFrom(v,idx,packed=false,coords=null){
 const uv=packed?unwrapAsset(v,coords):coords;
 if(!gl){const m=soft.makeMesh(v,idx,packed);m.uv=uv;return m}
 const vao=gl.createVertexArray();gl.bindVertexArray(vao);
 let vbo=gl.createBuffer(),ebo=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,vbo);gl.bufferData(gl.ARRAY_BUFFER,v,gl.STATIC_DRAW);
 if(packed){
  vertexAttr(0,3,gl.SHORT,false,14,0);vertexAttr(1,4,gl.BYTE,true,14,6);vertexAttr(2,4,gl.UNSIGNED_BYTE,true,14,10)
 }else{
  vertexAttr(0,3,gl.FLOAT,false,44,0);vertexAttr(1,4,gl.FLOAT,false,44,12);vertexAttr(2,4,gl.FLOAT,false,44,28)
 }
 let uvbo=null;
 if(uv){
  uvbo=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,uvbo);
  gl.bufferData(gl.ARRAY_BUFFER,uv,gl.STATIC_DRAW);vertexAttr(3,3,gl.FLOAT,false,12,0);
 }
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ebo);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW);gl.bindVertexArray(null);
 return {vao,vbo,ebo,uvbo,count:idx.length,unit:packed?1/1900:1};
}
function freeMesh(m){if(gl&&m){gl.deleteVertexArray(m.vao);gl.deleteBuffer(m.vbo);gl.deleteBuffer(m.ebo);if(m.uvbo)gl.deleteBuffer(m.uvbo)}}
// An instanced mesh owns one VAO. Attribute slots 0–3 describe its shared
// vertices, slots 4–7 advance once per copy. Buffer capacity survives frames.
class InstanceBatch{
 constructor(mesh,columns,reserve){
  this.mesh=mesh;this.stride=4*columns;
  this.data=new Float32Array(this.stride*reserve);
  this.vbo=gl.createBuffer();this.allocated=0;this.used=0;
  gl.bindVertexArray(mesh.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.vbo);
  for(let i=0;i<columns;i++){
   vertexAttr(4+i,4,gl.FLOAT,false,this.stride*4,i*16);
   gl.vertexAttribDivisor(4+i,1)
  }
  gl.bindVertexArray(null)
 }
 reset(){this.used=0}
 room(n){
  let want=this.used+n;
  if(want<=this.data.length)return;
  let length=this.data.length;while(length<want)length*=2;
  const next=new Float32Array(length);next.set(this.data);this.data=next
 }
 append(rows){
  this.room(rows.length);this.data.set(rows,this.used);this.used+=rows.length
 }
 // Same yaw/roll/pitch convention as matrix(). A 3x4 affine transform
 // packed into three vec4s with translation in the three w components.
 pose(x,y,z,yaw,roll=0,pitch=0,scale=1){
  this.room(12);
  const c=cos(yaw),s=sin(yaw),cr=cos(roll),sr=sin(roll),cp=cos(pitch),sp=sin(pitch);
  const a=this.data;let k=this.used;
  a[k++]=c*cr*scale;a[k++]=-s*cr*scale;a[k++]=sr*scale;a[k++]=x;
  a[k++]=(s*cp-c*sr*sp)*scale;a[k++]=(c*cp+s*sr*sp)*scale;a[k++]=cr*sp*scale;a[k++]=y;
  a[k++]=(-c*sr*cp-s*sp)*scale;a[k++]=(s*sr*cp-c*sp)*scale;a[k++]=cr*cp*scale;a[k++]=z;
  this.used=k
 }
 upload(){
  if(!this.used)return;
  gl.bindBuffer(gl.ARRAY_BUFFER,this.vbo);
  if(this.allocated<this.data.byteLength){
   this.allocated=this.data.byteLength;
   gl.bufferData(gl.ARRAY_BUFFER,this.allocated,gl.DYNAMIC_DRAW)
  }
  gl.bufferSubData(gl.ARRAY_BUFFER,0,this.data.subarray(0,this.used))
 }
 draw(){
  if(!this.used)return;
  gl.bindVertexArray(this.mesh.vao);
  gl.drawElementsInstanced(gl.TRIANGLES,this.mesh.count,gl.UNSIGNED_INT,0,this.used/this.stride)
 }
}
let flyers,falling;
const shoreBatches=new Map(),visibleBanks=[];
function prepareBatches(){
 flyers={body:new InstanceBatch(models.bug,3,8),wings:new InstanceBatch(models.wing,3,16),lanterns:new InstanceBatch(models.wish,3,4)};
 falling=[0,1,2].map(id=>new InstanceBatch(models['leaf'+id],3,84));
}
function bankInView(a){
 const dy=a.id*18+9-cam.eye[1],dir=cam.f[1];
 return abs(dy)<=79&&!(dy*dir < -16&&abs(dir)>.78)
}
// The mirror uses the same chunk set. Rebuild only if a chunk enters,
// leaves or gets replaced when switching waterways.
function prepareShore(){
 let changed=false,n=0;
 for(const a of world.values()){
  if(!bankInView(a))continue;
  if(visibleBanks[n]!==a){visibleBanks[n]=a;changed=true}
  n++;
 }
 if(!changed&&n===visibleBanks.length)return;
 visibleBanks.length=n;
 for(const batch of shoreBatches.values())batch.reset();
 for(const a of visibleBanks)for(const [key,rows] of a.instances){
  let batch=shoreBatches.get(key);
  if(!batch){
   const template=shoreTemplate(key>>8,key&255);
   batch=new InstanceBatch(template,4,64);shoreBatches.set(key,batch)
  }
  batch.append(rows)
 }
 for(const batch of shoreBatches.values())batch.upload()
}
// The directional depth atlas covers the nearby water, banks and bridges.
// Shadow, reflection and main views reuse the same instance buffers.
const shadeMap={
 size:1536,fb:null,pass:null,ready:false,centre:[0,0,0],light:[0,1,0],
 create(){
  this.pass=shader(depthVS,depthFS);
  this.size=W<650?1024:1536;
  gl.activeTexture(gl.TEXTURE4);
  this.tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,this.tex);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,this.size,this.size,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
  for(let k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);
  for(let k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
  this.fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,this.fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,this.tex,0);
  gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
  this.ready=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.activeTexture(gl.TEXTURE0);
 },
 uniforms(p){
  if(p.lightDirV)gl.uniform3fv(p.lightDirV,this.light);
  if(p.shadowCentre)gl.uniform3fv(p.shadowCentre,this.centre);
  if(p.occlusionMap)gl.uniform1i(p.occlusionMap,4);
  if(p.effects)gl.uniform3fv(p.effects,[+fx.pbr,+fx.scattering,+fx.noise]);
  if(p.atmosphere)gl.uniform3fv(p.atmosphere,[+(fx.shadows&&this.ready),+(fx.volume&&this.ready),1/this.size]);
 },
 render(){
  const L=this.light=lightDir();
  if(!this.ready||(!fx.shadows&&!fx.volume))return;
  const U=norm([L[1],-L[0],0]),V=cross(U,L),anchor=[b.x,b.y+6,4.5];
  // Snap in light space so the penumbra stays still as the camera glides.
  const snap=(axis,extent)=>Math.round(dot(anchor,axis)*this.size/extent)*extent/this.size;
  this.centre=[snap(U,52),snap(V,26),dot(anchor,L)];
  gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);
  gl.bindFramebuffer(gl.FRAMEBUFFER,this.fb);gl.viewport(0,0,this.size,this.size);
  gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);
  bind(this.pass);
  for(const a of visibleBanks){
   if(abs(a.id*18+9-b.y)>61)continue;
   item(a.terrain);
   for(const prop of a.props)if(!bloom.active||!bloom.obstructs(prop))item(models[prop.type],0,prop.pos,matrix(prop.yaw))
  }
  drawShore();boatGeometry();
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,this.tex);gl.activeTexture(gl.TEXTURE0)
 }
};
function drawShore(){
 gl.uniform1i(program.kind,1);gl.uniform1i(program.instanceMode,2);
 for(const batch of shoreBatches.values())batch.draw();
 gl.uniform1i(program.instanceMode,0)
}
function drawEffects(...batches){
 gl.uniform1i(program.kind,4);gl.uniform1i(program.instanceMode,1);
 for(const batch of batches)batch.draw();
 gl.uniform1i(program.instanceMode,0)
}
function unpack(buf){
 let d=new DataView(buf),at=0;
 while(at<buf.byteLength){
  let key=new TextDecoder().decode(new Uint8Array(buf,at,8)).replace(/\x00/g,'');
  let n=d.getUint32(at+8,true),cnt=d.getUint32(at+12,true);at+=16;
  let src=new Uint8Array(buf,at,n*14);at=(at+n*14+3)&~3;
  const idx=new Uint32Array(buf,at,cnt);
  models[key]=meshFrom(src,idx,true,key);at+=cnt*4;
  if(typeof crew!=='undefined')crew.capture(key,src,idx);
 }
 if(!models.head||!models.body||!models.boat||!models.house||!models.bridge)throw Error('3D 모델이 완전하지 않습니다.')
}
function buildSmall(){
 let fire=new Geo();fire.ball([0,0,0],[.088,.088,.126],'ffce41',14,9,0,0,1);
 fire.ball([0,0,.106],[.065,.065,.052],'55331b',10,6);models.bug=fire.finish();
 let wing=new Geo();wing.ball([.122,0,.03],[.146,.038,.066],'fff6b3',12,6,0,0,.67);models.wing=wing.finish();
 let paper=new Geo();paper.ball([0,0,0],[.36,.36,.465],'ff962a',24,14,0,0,.88);paper.tube([0,0,-.4],[0,0,-.34],.21,.245,'813921',20);paper.tube([0,0,.34],[0,0,.4],.245,.2,'ad3b1b',20);
 for(let i=0;i<7;i++){let z=-.29+i*.096,r=.365*sqrt(1-(z/.465)**2);paper.tube([0,0,z],[0,0,z+.012],r,r,'e1781b',24)}
 models.wish=paper.finish();
 for(let i=0;i<3;i++){
  let lf=new Geo(),p=fieldColors[i].leaf[0];lf.ball([0,0,0],[.104,.052,.014],p,8,4,.12,0,.21);models['leaf'+i]=lf.finish()
 }
}
function matrix(yaw,roll=0,pitch=0,sz=1){
 let X=[cos(yaw),-sin(yaw),0],Y=[sin(yaw),cos(yaw),0],Z=[0,0,1];
 const xx=add(mul(X,cos(roll)),mul(Z,sin(roll))),zz=cross(xx,Y);
 return [mul(xx,sz),mul(add(mul(Y,cos(pitch)),mul(zz,sin(pitch))),sz),mul(add(mul(zz,cos(pitch)),mul(Y,-sin(pitch))),sz)]
}
function apply(mat,v){return add(add(mul(mat[0],v[0]),mul(mat[1],v[1])),mul(mat[2],v[2]))}
function product(a,m){return m.map(v=>apply(a,v))}
function makeTexture(w,h,pixels,repeat=false){
 let tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
 for(let k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
 for(let k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
 return tex;
}
function setPixels(){
 if(!gl)return soft.resize();
 const d=min(devicePixelRatio||1,1.8,sqrt(2000000/(W*H)))*quality;
 let w=Math.round(W*d),h=Math.round(H*d);if(view.width===w&&view.height===h&&refFB)return;
 view.width=w;view.height=h;
 refW=max(32,Math.floor(w*.53));refH=max(32,Math.floor(h*.53));
 if(refFB){gl.deleteFramebuffer(refFB);gl.deleteTexture(refColor);gl.deleteRenderbuffer(refDepth)}
 refFB=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,refFB);gl.activeTexture(gl.TEXTURE1);
 refColor=makeTexture(refW,refH,null);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,refColor,0);
 refDepth=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,refDepth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,refW,refH);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,refDepth);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);
}
function refresh(){
 for(const a of world.values()){freeMesh(a.terrain);freeMesh(a.falls)}world.clear();
 freeMesh(mount);mount=mountains();streamTerrain();
}
function streamTerrain(){
 const here=Math.floor(b.y/18);
 for(const [k,a] of world)if(abs(k-here)>5){freeMesh(a.terrain);freeMesh(a.falls);world.delete(k)}
 for(let i=-5;i<=5;i++)if(!world.has(here+i))world.set(here+i,chunk(here+i));
}
function camera(){
 if(bloom.active){bloom.camera();return}
 let yaw=orbit+.075*sin(b.y*.044+.07),s=sin(yaw),co=cos(yaw);
 let dist=(W/H<.79?10.5:8.25)*zoom;
 const sideView=abs(s);
 const limit=max(2.8,7.35-max(0,b.lane*s)*.72);
 dist=min(dist,limit/max(.001,sideView));
 let x=b.x-s*dist-(1-sideView)*b.lane*(W/H<.84?.08:.26);
 let y=b.y-co*dist;
 const bank=channel(y),span=width(y)-1.82;
 x=clamp(x,bank-span,bank+span);
 if(scene===1&&abs(routeAt(y)-15)<5.2)x=min(x,bankX(y+15-routeAt(y),1)-3.05);
 const eye=[x,y,1.17+dist*.369+.038*sin(T*.79)];
 const bridgeY=scene===2?31:73;
 if(abs(routeAt(y)-bridgeY)<5.8){
  let dx=abs(x-channel(y));
  const clearance=4.93-4.91*(dx/11.8)**2;
  eye[2]=mix(eye[2],min(eye[2],clearance),fade((5.8-abs(routeAt(y)-bridgeY))/3.95));
 }
 if(sideView>.25)yaw=atan2(b.x-eye[0],b.y-eye[1]);
 s=sin(yaw);co=cos(yaw);
 const range=Math.hypot(b.x-eye[0],b.y-eye[1]);
 const widen=clamp(range/5.3,.49,1);
 let pitch=Math.atan2(eye[2]-.87,range)-.152/widen;
 pitch=clamp(pitch,.035,.58);
 const gaze=night.tilt,wide=night.active?1:0;
 pitch=mix(pitch-(scene===1?.117:.057)*wide,-.355,gaze);
 const f=[s*cos(pitch),co*cos(pitch),-sin(pitch)],r=[co,-s,0];
 const sy=(1.94-.18*wide-.12*gaze)*mix(widen,1,gaze)*min(1,(W/H+.85)/1.5);
 cam={eye,f,r,u:cross(r,f),sx:sy*H/W,sy};
}
function toScreen(pt){
 let v=sub(pt,cam.eye),z=dot(v,cam.f);
 if(z<=.08)return [-9,-9,z];
 return [.5+.5*cam.sx*dot(v,cam.r)/z,.5-.5*cam.sy*dot(v,cam.u)/z,z]
}
function unproject(x,y){
 let d=add(cam.f,add(mul(cam.r,(x*2-1)/cam.sx),mul(cam.u,(1-2*y)/cam.sy)));
 return add(cam.eye,mul(d,clamp(cam.eye[2]/max(.12,-d[2]),.15,20)))
}
let boatM,boatOffset,bLamp;
function bind(prog,mirror=1){
 program=prog;gl.useProgram(prog.id);
 for(let [name,k] of [['eye','eye'],['rightV','r'],['upV','u'],['forwardV','f']])if(prog[name])gl.uniform3fv(prog[name],cam[k]);
 if(prog.lamp)gl.uniform3fv(prog.lamp,bLamp);
 if(prog.boatPos)gl.uniform3fv(prog.boatPos,boatOffset);
 if(prog.scaleV)gl.uniform2f(prog.scaleV,cam.sx,cam.sy);
 if(prog.resolution)gl.uniform2f(prog.resolution,view.width,view.height);
 if(prog.season)gl.uniform1i(prog.season,scene);
 if(prog.mirror)gl.uniform1f(prog.mirror,mirror);
 if(prog.time)gl.uniform1f(prog.time,T);
 if(prog.patterns)gl.uniform1i(prog.patterns,2);
 if(prog.randomMap)gl.uniform1i(prog.randomMap,0);
 night.uniforms(prog);shadeMap.uniforms(prog);fireGL.uniform(prog);
}
function item(m,k=1,p=[0,0,0],mat=I3){
 if(!m)return;if(!gl)return soft.draw(m,k,p,mat);
 gl.uniform1i(program.kind,k);gl.uniform3fv(program.offset,p);
 gl.uniform3fv(program.axisX,mul(mat[0],m.unit));gl.uniform3fv(program.axisY,mul(mat[1],m.unit));gl.uniform3fv(program.axisZ,mul(mat[2],m.unit));
 gl.bindVertexArray(m.vao);gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_INT,0)
}
function aura(p,size,a,r=1,g=.64,bl=.19){glowing.push(...p,r,g,bl,size,a)}
// The GL path fills transforms once and reuses them for both passes.
// The software path draws immediately, retaining its own depth buffer.
function animateFlyers(light){
 if(gl){flyers.body.reset();flyers.wings.reset();flyers.lanterns.reset()}
 for(const w of wish){
  const q=[w.x+sin(w.t)*.63,w.y+w.t*.52,1.6+w.t*1.43];
  const yaw=.3*w.t,roll=.13*sin(T*1.25);
  if(gl)flyers.lanterns.pose(q[0],q[1],q[2],yaw,roll);
  else item(models.wish,4,q,matrix(yaw,roll));
  if(light)aura(q,2.3,.91)
 }
 for(const o of bugs){
  const pt=o.pt,sz=clamp(1-abs(o.y-b.y)*.014,.6,1),az=.6*sin(T*2.86+o.seed),flap=.57+.38*sin(T*17+o.seed);
  if(gl){
   flyers.body.pose(pt[0],pt[1],pt[2],az,0,0,sz);
   flyers.wings.pose(pt[0],pt[1],pt[2],az,flap,0,sz);
   flyers.wings.pose(pt[0],pt[1],pt[2],PI+az,flap,0,sz)
  }else{
   item(models.bug,4,pt,matrix(az,0,0,sz));
   item(models.wing,4,pt,matrix(az,flap,0,sz));
   item(models.wing,4,pt,matrix(PI+az,flap,0,sz))
  }
  if(light)aura(pt,1.03,.91+.28*sin(T*3.8+o.seed),1,.74,.11);
 }
 if(gl){flyers.body.upload();flyers.wings.upload();flyers.lanterns.upload()}
}
function landscape(mirror){
 const refl=mirror<0;
 if(!gl)soft.sky(mirror);else{
 gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);
 bind(sky,mirror);gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,3);
 gl.enable(gl.DEPTH_TEST);bind(land,mirror);}
 // The CPU renderer can keep the static banks during the two locked shots.
 // Water, the boat, particles, emissive lighting and their depth tests stay live.
 const hold=!gl&&bloom.active&&!refl&&bloom.heldShot;
 const savedBank=bloom.cachedBank;
 if(hold&&savedBank?.shot===hold&&savedBank.buffer===soft.main&&savedBank.hdr===night.active){
  soft.main.c.set(savedBank.c);soft.main.z.set(savedBank.z);glowing.push(...savedBank.glow)
 }else{
 item(mount,2,[cam.eye[0]*.94,cam.eye[1]-2.75*sin(cam.eye[1]*.022),0]);
 for(const a of gl?visibleBanks:world.values()){
  const dy=a.id*18+9-cam.eye[1];if(!gl&&!bankInView(a))continue;
  if(gl||abs(dy)<(refl?46:59)){item(a.terrain);if(!hold)item(a.falls,5)}
  for(let prop of a.props){
   if(bloom.active&&bloom.obstructs(prop))continue;
   if(prop.type==='house'&&Math.hypot(cam.eye[0]-prop.pos[0],cam.eye[1]-prop.pos[1])<4.55)continue;
   const basis=matrix(prop.yaw);item(models[prop.type],0,prop.pos,basis);
   if(!refl){
    if(prop.type==='house'){
     for(let x of [-2.72,2.72])for(let y of [-1.88,1.88])aura(add(prop.pos,apply(basis,[x,y,3.05])),3,.67)
    }else{
     for(let i=-32;i<=32;i+=16)for(let s of [-1,1])aura(add(prop.pos,[i*.32+.54,1.06*s,7.88-4.85*(i*.32/11.8)**2]),2.7,.73)
    }
   }
  }
 }
 if(gl)drawShore();
 if(hold)bloom.cachedBank={shot:hold,buffer:soft.main,hdr:night.active,c:soft.main.c.slice(),z:soft.main.z.slice(),glow:glowing.slice()};
 }
 if(hold&&scene===1)for(const a of world.values()){
  if(bankInView(a)&&abs(a.id*18+9-cam.eye[1])<59)item(a.falls,5)
 }
 boatGeometry();
 if(gl)drawEffects(flyers.lanterns,flyers.body,flyers.wings);
 else animateFlyers(!refl);
 if(gl&&refl&&bloom.active)fireGL.draw(-1);
}
function boatGeometry(){
 const whole=typeof crew!=='undefined'&&crew.actor?.photo;
 const pivot=[-.085,0,whole?.55:(typeof crew!=='undefined'&&crew.actor?.pivot)||1.005],turn=.19*sin(T*.89)+.08*sin(T*1.34)+b.turn*.4;
 const gaze=bloom.active?bloom.gaze():[0,0,0];
 const idle=bloom.active?1-.91*fireEase(bloom.time/.8)*(1-fireEase((bloom.time-8.8)/.85)):1;
 const hello=typeof crew==='undefined'?0:crew.greeting();
 const actor=hello?product(boatM,matrix(hello)):boatM;
 const seat=hello?add(boatOffset,sub(apply(boatM,pivot),apply(actor,pivot))):boatOffset;
 const nod=whole?.39:1;
 const headMat=product(actor,matrix(turn*idle+gaze[0],nod*(.05*sin(T*1.41)*idle+gaze[1]),nod*(.04*cos(T*1.51)*idle+gaze[2])));
 item(models.boat,3,boatOffset,boatM);item(models.body,3,seat,actor);item(models.head,3,add(boatOffset,sub(apply(boatM,pivot),apply(headMat,pivot))),headMat);
}
function paint(){
 if(!loaded)return;
 camera();glowing.length=0;
 boatOffset=[b.x,b.y,.018+.031*sin(T*1.86)];boatM=matrix(b.heading,-.044*sin(T*1.72)-b.turn*.097,.033*sin(T*2.02));
 bLamp=add(boatOffset,apply(boatM,[1.06,-.4,1.53]));
 if(!gl){
  const old=soft.previous;
  if(!old||old.scene!==scene||T-old.t>.31||Math.hypot(...sub(cam.eye,old.eye))>.43||dot(cam.f,old.f)<.99986){
   landscape(-1);soft.previous={scene,t:T,eye:cam.eye,f:cam.f};
  }
  landscape(1)
 }else{
 if(bloom.active)fireGL.prepare();
 prepareShore();animateFlyers(true);shadeMap.render();
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);
 gl.bindFramebuffer(gl.FRAMEBUFFER,refFB);gl.viewport(0,0,refW,refH);landscape(-1);
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,view.width,view.height);landscape(1);
 gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,refColor);gl.activeTexture(gl.TEXTURE0);
 bind(lake);gl.uniform1i(lake.lake,1);
 let strike=new Float32Array(20);for(let i=0;i<ripples.length;i++){let r=ripples[i];strike.set([r.x,r.y,r.t,fade(1-r.t*.52)*r.s],4*i)}
 gl.uniform4fv(lake.hits,strike);gl.uniform2f(lake.wakeDir,sin(b.heading),cos(b.heading));
 gl.bindVertexArray(surface.vao);gl.drawElements(gl.TRIANGLES,surface.count,gl.UNSIGNED_INT,0);
 bind(land);}
 const leaves=gl?falling[scene]:null;
 if(gl)leaves.reset();
 for(let i=0;i<84;i++){
  const a=i*123.759,dz=(i*4.13-T*(.29+Math.abs(cos(a))*.75))%10;
  let y=Math.floor((b.y+19-i*3.16)/31)*31+i*3.16;
  let x=channel(y)+8.1*sin(a)+.72*cos(a+T*.43),z=max(.038,dz<0?dz+10:dz);
  const leafDepth=(x-cam.eye[0])*cam.f[0]+(y-cam.eye[1])*cam.f[1]+(z-cam.eye[2])*cam.f[2];
  if(leafDepth<=3.4)continue;
  const yaw=a+.7*T,roll=z>.05?sin(a+T*.84):0,pitch=z>.05?sin(a+T*1.5):0,size=.84*fade((leafDepth-3.4)/3.8);
  if(gl)leaves.pose(x,y,z,yaw,roll,pitch,size);
  else item(models['leaf'+scene],4,[x,y,z],matrix(yaw,roll,pitch,size));
 }
 if(gl){leaves.upload();drawEffects(leaves)}
 for(let i=0;i<162;i++){
  const a=i*174.167;
  let y=b.y-9+((i*1.337-b.y*.025)%1+1)%1*40;
  let x=channel(y)+9.1*cos(a)+.24*sin(T*.7+a*.3);
  aura([x,y,.28+4.27*abs(sin(a*.13))+.17*sin(a+T)],.28+.29*sin(i*24.3)**2,.72*(.5+.5*sin(a+T*2.6)),1,.77,.27)
 }
 for(let s of sparks)aura(s.p,.23,fade(1-s.t/s.life),1,.83,.21);
 aura(add(bLamp,mul(norm(sub(cam.eye,bLamp)),.265)),1.73,.93+.08*cos(T*2.2),1,.58,.16);
 if(!gl){soft.water();soft.finish();return}
 if(bloom.active)fireGL.draw(1);
 bind(points);gl.bindVertexArray(pointVao);gl.bindBuffer(gl.ARRAY_BUFFER,pointVbo);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(glowing),gl.DYNAMIC_DRAW);
 gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);gl.depthMask(false);gl.drawArrays(gl.POINTS,0,glowing.length/8);gl.depthMask(true);gl.disable(gl.BLEND);gl.bindVertexArray(null)
}
async function launch(){
 night.create();
 const skyReady=night.load();
 const materialReady=fabric.prepare();
 if(!gl){
   const data=fetch('models_lite.bin').then(r=>r.arrayBuffer());
   resize();buildSmall();init();unpack((await Promise.all([data,materialReady,skyReady]))[0]);
   loaded=true;paint();revealRiver();prev=performance.now();requestAnimationFrame(frame);return
 }
 const response=fetch('models.bin').then(r=>{if(!r.ok)throw Error('3D 모델을 불러올 수 없어요.');return r.arrayBuffer()});
 sky=shader(skyVS,skyFS);land=shader(meshVS,meshFS);lake=shader(waterVS,waterFS);points=shader(dustVS,dustFS);
 gl.activeTexture(gl.TEXTURE0);const data=new Uint8Array(256*256*4),rs=seed(64);for(let i=0;i<data.length;i++)data[i]=rs(0,256);
 randTex=makeTexture(256,256,data,true);
 gl.clearColor(.41,.59,.72,1);gl.depthFunc(gl.LEQUAL);
 pointVao=gl.createVertexArray();gl.bindVertexArray(pointVao);pointVbo=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,pointVbo);
 vertexAttr(0,3,gl.FLOAT,false,32,0);vertexAttr(1,4,gl.FLOAT,false,32,12);vertexAttr(2,1,gl.FLOAT,false,32,28);
 gl.bindVertexArray(null);
 resize();shadeMap.create();buildSmall();prepareBatches();surface=grid();init();unpack((await Promise.all([response,materialReady,skyReady]))[0]);loaded=true;paint();
 revealRiver();prev=performance.now();requestAnimationFrame(frame)
}
