'use strict';
// The dome is an equirectangular Radiance RGBE image. Its top row is the
// zenith, longitude zero points along +Y and azimuth increases towards +X.
const fx={};
for(const opt of ['pbr','scattering','noise','shadows','volume'])fx[opt]=saved.fx?.[opt]!==false;
// Keep one active texture on the GPU. Switching maps invalidates in-flight work.
const skyFiles=['sunset.hdr','morning.hdr','moonriver.hdr'];
const skyPrefs=skyFiles.map((file,i)=>{
 const v=saved.skies?.[i]||(i===2?{on:saved.hdr,ev:saved.skyEV,yaw:saved.skyYaw}:{});
 return {on:v.on!==false,ev:clamp(Number(v.ev)||0,-1.5,1.5),yaw:clamp(Number(v.yaw)||0,-PI,PI)}
});
function lightDir(){
 const d=scene===0?[.115,1,.16]:scene===1?[-.3,1,.32]:[.1,1,night.active?.198:.177];
 const a=night.active?night.yaw:0;
 return norm([d[0]*cos(a)+d[1]*sin(a),d[1]*cos(a)-d[0]*sin(a),d[2]])
}
const night={
 get on(){return skyPrefs[scene].on},set on(v){skyPrefs[scene].on=v},
 get ev(){return skyPrefs[scene].ev},set ev(v){skyPrefs[scene].ev=v},
 get yaw(){return skyPrefs[scene].yaw},set yaw(v){skyPrefs[scene].yaw=v},
 tilt:0,target:0,requested:-1,cached:-1,serial:0,
 pending:null,failed:false,tex:null,sh:null,source:null,display:null,
 get ready(){return this.cached===scene},
 get active(){return this.on&&this.ready},
 get gain(){return 2**this.ev},
 create(){
  if(!gl)return;
  this.tex=gl.createTexture();
  gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,this.tex);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0,255]));
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0)
 },
 load(){
  if(this.requested!==scene){
   this.requested=scene;this.pending=null;this.failed=false;this.serial++;
  }
  if(this.ready||!this.on)return Promise.resolve();
  if(this.pending)return this.pending;
  const request=++this.serial,id=scene;
  this.failed=false;
  this.pending=(async()=>{
   try{
    const result=await fetch(skyFiles[id]);
    if(!result.ok)throw Error('Sky '+result.status);
    const raw=new Uint8Array(await result.arrayBuffer());
    if(request!==this.serial||id!==scene||!this.on)return;
    this.decode(raw);
    this.cached=id;
    if(!gl)soft.previous=null;
   }catch(err){
    if(request===this.serial){this.failed=true;console.warn('HDRI',err)}
   }finally{
    if(request!==this.serial)return;
    this.pending=null;
    if(typeof syncNight==='function')syncNight();
   }
  })();
  return this.pending
 },
 decode(bytes){
  let pos=0;
  function line(){
   const from=pos;
   while(pos<bytes.length&&bytes[pos]!==10&&pos-from<300)pos++;
   if(bytes[pos]!==10)throw Error('Invalid RGBE header');
   return String.fromCharCode(...bytes.subarray(from,pos++)).trim()
  }
  if(line()!=='#?RADIANCE')throw Error('Invalid RGBE signature');
  let fmt=false,row;
  while((row=line())!==''){if(row==='FORMAT=32-bit_rle_rgbe')fmt=true}
  const size=/^-Y (\d+) \+X (\d+)$/.exec(line());
  if(!fmt||!size||+size[2]!== (scene===2?2560:2048)||+size[1]*2!==+size[2])throw Error('Unexpected sky layout');
  const w=this.w=+size[2],h=this.h=+size[1],scan=new Uint8Array(w*4);
  const raw=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++){
   if(bytes[pos++]!==2||bytes[pos++]!==2||(bytes[pos++]*256+bytes[pos++])!==w)throw Error('Invalid sky row');
   for(let k=0;k<4;k++){
    let p=k*w,end=p+w;
    while(p<end){
     const code=bytes[pos++],n=code>128?code-128:code;
     if(!n||p+n>end||pos+(code>128?1:n)>bytes.length)throw Error('Invalid sky run');
     if(code>128)scan.fill(bytes[pos++],p,p+n);
     else{scan.set(bytes.subarray(pos,pos+n),p);pos+=n}
     p+=n;
    }
   }
   for(let x=0,j=y*w*4;x<w;x++,j+=4){
    raw[j]=scan[x];raw[j+1]=scan[x+w];raw[j+2]=scan[x+w*2];raw[j+3]=scan[x+w*3];
   }
  }
  if(!gl){this.source=raw;this.display=new Uint32Array(w*h);this.updateDisplay();return}
  const maxTexture=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  // Downsampling in linear radiance preserves the energy of small hot stars.
  const expTable=Array.from({length:256},(_,i)=>i?2**(i-136):0);
  let pixels=new Float32Array(raw.length);
  for(let j=0;j<raw.length;j+=4){
   const scale=expTable[raw[j+3]];
   pixels[j]=raw[j]*scale;pixels[j+1]=raw[j+1]*scale;pixels[j+2]=raw[j+2]*scale;pixels[j+3]=1
  }
  gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,this.tex);
  try{
   for(let level=0,gpuLevel=0,width=w,height=h;;level++){
    if(level===4)this.irradiance(pixels,width,height);
    if(width<=maxTexture)gl.texImage2D(gl.TEXTURE_2D,gpuLevel++,gl.RGBA16F,width,height,0,gl.RGBA,gl.FLOAT,pixels);
    if(width===1&&height===1)break;
    let nw=max(1,width>>1),nh=max(1,height>>1),next=new Float32Array(nw*nh*4);
    for(let y=0,j=0;y<nh;y++)for(let x=0;x<nw;x++,j+=4){
     let a=(Math.floor(y*height/nh)*width+Math.floor(x*width/nw))*4;
     let b=a+(width===1?0:4),c=a+(height===1?0:width*4),d=c+(b-a);
     for(let k=0;k<3;k++)next[j+k]=(pixels[a+k]+pixels[b+k]+pixels[c+k]+pixels[d+k])*.25;
     next[j+3]=1
    }
    pixels=next;width=nw;height=nh;
   }
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  }finally{gl.activeTexture(gl.TEXTURE0)}
 },
 irradiance(data,w,h){
  // First two bands of the cosine-convolved environment. Correct the
  // contribution of each texel for the solid angle of its latitude.
  const sh=Array.from({length:4},()=>new Float32Array(3));
  let total=0;
  for(let y=0;y<h;y++){
   const lat=PI*(.5-(y+.5)/h),ring=cos(lat);
   for(let x=0;x<w;x++){
    const lon=TAU*((x+.5)/w-.5),i=(y*w+x)*4;
    total+=ring;
    for(let c=0;c<3;c++){
     const e=data[i+c]*ring;
     sh[0][c]+=e;sh[1][c]+=2*e*sin(lon)*ring;sh[2][c]+=2*e*cos(lon)*ring;sh[3][c]+=2*e*sin(lat)
    }
   }
  }
  for(let k of sh)for(let i=0;i<3;i++)k[i]/=total;
  this.sh=sh
 },
 uniforms(prog){
  if(prog.nightMap)gl.uniform1i(prog.nightMap,3);
  if(!prog.dome)return;
  gl.uniform3fv(prog.dome,[this.active?this.gain:0,cos(this.yaw),sin(this.yaw)]);
  if(this.active&&prog.sh0)for(let k=0;k<4;k++)gl.uniform3fv(prog['sh'+k],this.sh[k])
 },
 updateDisplay(){
  if(!this.source)return;
  // RGBE component LUT keeps exposure adjustments out of the raster loop.
  const lut=new Uint8Array(65536),gain=this.gain;
  for(let i=1;i<256;i++){
   const mul=2**(i-136)*gain;
   for(let x=0;x<256;x++)lut[i*256+x]=Math.round(255*sqrt((x*mul)/(1+x*mul)))
  }
  const src=this.source,out=this.display;
  for(let j=0,i=0;i<out.length;i++,j+=4){
   const b=src[j+3]*256;
   out[i]=0xff000000|(lut[b+src[j+2]]<<16)|(lut[b+src[j+1]]<<8)|lut[b+src[j]]
  }
  this.displayEV=this.ev
 },
 skyCPU(buffer,pass,hor){
  if(this.displayEV!==this.ev)this.updateDisplay();
  const {c,w,h}=buffer,sw=this.w,sh=this.h,sky=this.display;
  const yaw=atan2(cam.f[0],cam.f[1])-this.yaw;
  const start=pass===1?0:clamp(Math.floor(hor),0,h),end=pass===1?clamp(Math.ceil(hor),0,h):h;
  c.fill(0xff24150b);
  const step=2/(w*cam.sx),az=yaw/TAU+.5;
  for(let y=start;y<end;y++){
   const v=(1-(2*y+1)/h)/cam.sy,z=(cam.f[2]+v*cam.u[2])*pass;
   const run=cam.u[2]-v*cam.f[2],left=-1/cam.sx+step*.5;
   let a=sw*(az+atan2(left,run)/TAU),b=sh*(.5-atan2(z,sqrt(run*run+left*left))/PI);
   for(let x=0,idx=y*w;x<w;x+=8){
    let s=left+(x+8)*step;
    const na=sw*(az+atan2(s,run)/TAU),nb=sh*(.5-atan2(z,sqrt(run*run+s*s))/PI);
    let da=(na-a)*.125,db=(nb-b)*.125;
    for(let i=x;i<min(x+8,w);i++,a+=da,b+=db){
     const xx=Math.floor(a),yy=clamp(Math.floor(b),0,sh-1);
     c[idx++]=sky[yy*sw+((xx%sw)+sw)%sw]
    }
    a=na;b=nb;
   }
  }
 }
};
function globalNightLight(){
 const d=lightDir(),k=Math.hypot(d[0],d[1]);
 return [d[0]/k,d[1]/k,night.active?pow(night.gain,.31):1]
}
