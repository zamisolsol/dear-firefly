'use strict';
// One quad for every tapered fire trail, halo and water ring. The scale is
// in metres with a lower bound for visibility on a low-resolution display.
const cometVS=commonShader+`
layout(location=0) in vec3 corner;
layout(location=4) in vec4 startWidth;
layout(location=5) in vec4 endKind;
layout(location=6) in vec4 colorOpacity;
out vec2 st;
out vec4 paint;
flat out float kind;
void main(){
 vec3 a=startWidth.xyz,b=endKind.xyz;
 float r=startWidth.w;
 kind=endKind.w;
 paint=colorOpacity;
 st=corner.xy;
 vec4 pa=project(a);
 float px=max(.001,2.*pa.w/(resolution.y*scaleV.y));
 if(kind<.5){
  vec4 pb=project(b);
  vec2 dir=(pb.xy*pa.w-pa.xy*pb.w)*resolution;
  dir=normalize(dir+vec2(.0001,0.));
  vec2 side=vec2(dir.y,-dir.x);
  vec4 c=mix(pa,pb,st.x*.5+.5);
  float width=max(1.38,r/px*2.9);
  c.xy+=(side*(st.y*width)+dir*st.x*.51)*2.*c.w/resolution;
  paint.a*=min(1.,(r/px)*1.66+.26);
  gl_Position=c;
 }else if(kind<1.5){
  pa.xy+=st*max(r/px,1.72)*pa.w*2./resolution;
  gl_Position=pa;
 }else{
  gl_Position=project(a+vec3(st*r,0.));
 }
}
`;
const cometFS=commonShader+`
in vec2 st;
in vec4 paint;
flat in float kind;
uniform highp sampler2D emission;
out vec4 frag;
void main(){
 vec4 atlas=texture(emission,.5+.5*st);
 // Premultiplied coverage gives a coloured filament in front of a bright
 // cloud. Its optical halo remains additive and does not erase other stars.
 float daylight=season==1?1.:season==0?.78:.14;
 float opacity=0.;
 vec3 light;
 vec3 dye=paint.rgb*mix(vec3(1.),paint.rgb,daylight*.88);
 if(kind<.5){
  float fiber=atlas.r;
  light=(dye*(1.035+daylight*.29)+vec3(.123,.088,.045)*fiber)*fiber;
  opacity=fiber*daylight*.845;
 }else if(kind<1.5){
  float core=atlas.g;
  light=dye*(core*(1.+.36*daylight)+atlas.b*.38)+vec3(1.,.92,.79)*core*core*.79;
  opacity=daylight*(core*.53+atlas.b*.22);
 }else{
  float ring=1.-smoothstep(.03,.097,abs(length(st)-.87));
  light=ring*paint.rgb*(.49+.39*cos(st.x*3.));
 }
 float intensity=paint.a*(mirror<0.?.69:1.);
 frag=vec4(light*intensity,min(.9,opacity*intensity));
}
`;
// The remains are small, folded four-pointed stars with a bevel and
// an emissive filigree mask. GGX is shared with the hull material.
const starVS=commonShader+`
layout(location=0) in vec3 point;
layout(location=1) in vec4 normMetal;
layout(location=4) in vec4 originR;
layout(location=5) in vec4 oc;
layout(location=6) in vec4 spin;
out vec3 pos,N;
out vec2 st;
out vec4 color;
void main(){
 float s=sin(spin.x),c=cos(spin.x),t=sin(spin.y),b=cos(spin.y);
 mat3 m=mat3(vec3(c,s,0.),vec3(-s*b,c*b,t),vec3(s*t,-c*t,b));
 pos=originR.xyz+m*point*originR.w;
 N=m*normMetal.xyz;
 gl_Position=project(pos);
 st=point.xy*.5+.5;
 color=oc;
}
`;
const starFS=commonShader+meshFS.slice(meshFS.indexOf('vec3 fresnelSchlick('),meshFS.indexOf('// Approximate single scattering'))+`
uniform highp sampler2D emission;
in vec3 pos,N;
in vec2 st;
in vec4 color;
out vec4 frag;
void main(){
 vec3 n=normalize(N);
 vec3 v=normalize(eye*vec3(1.,1.,mirror)-pos);
 if(dot(n,v)<0.)n=-n;
 float nv=max(.002,dot(n,v));
 vec4 tex=texture(emission,st);
 float rough=.23+.29*(1.-tex.a);
 vec3 pigment=mix(vec3(1.,.51,.074),color.rgb,.67);
 float metal=.79;
 vec3 f0=mix(vec3(.042),pigment*pigment,metal);
 vec3 env=dome.x>0.?skyRadiance(reflect(-v,n),rough*6.):haze();
 vec3 fres=fresnelSchlick(f0,nv);
 vec3 albedo=pigment*(1.-metal);
 vec3 light=albedo*.47+env*fres;
 vec3 d=lamp-pos;
 light+=directGGX(n,v,normalize(d),albedo,f0,pow(rough,4.),nv)*vec3(7.,2.73,.76)/(.7+dot(d,d));
 light+=directGGX(n,v,sun(),albedo,f0,pow(rough,4.),nv)*vec3(1.,1.2,1.7);
 for(int k=0;k<4;k++){
  if(k>=fireCount)break;
  vec3 q=firePos[k].xyz-pos;
  light+=directGGX(n,v,normalize(q),albedo,f0,pow(rough,4.),nv)*fireHue[k].rgb*firePos[k].w*3.;
 }
 vec3 glow=color.rgb*(.39+1.26*tex.a)+vec3(.31,.22,.105)*tex.g;
 vec3 shaded=mix(pigment*.68,film(light),effects.x);
 frag=vec4(shaded+glow,color.a);
}
`;
const fireGL={
 ready:false,
 setup(){
  if(this.ready)return;
  this.streak=shader(cometVS,cometFS);this.foil=shader(starVS,starFS);
  // RGBA emissive map: hot filament / radiant core / diffraction / foil veins.
  const size=128,texels=new Uint8Array(size*size*4);
  for(let y=0,k=0;y<size;y++)for(let x=0;x<size;x++){
   const a=(x+.5)/size*2-1,b=(y+.5)/size*2-1,d=Math.hypot(a,b);
   const core=exp(-d*6)*.66+exp(-d*d*112)*.68;
   const star=pow(max(0,1-d),2.75)*exp(-min(abs(a),abs(b))*26);
   const vein=exp(-abs(abs(a)-abs(b))*24)+.56*exp(-abs(d-.25)*34)+.7*star;
   texels[k++]=255*fade( .85*exp(-b*b*15)+.207*exp(-b*b*2.45));
   texels[k++]=255*fade(core);texels[k++]=255*fade(star);texels[k++]=255*fade(vein)
  }
  gl.activeTexture(gl.TEXTURE5);
  this.map=makeTexture(size,size,texels);
  gl.activeTexture(gl.TEXTURE0);
  const tri=new Geo();
  tri.quad([-1,-1,0],[1,-1,0],[1,1,0],[-1,1,0],'ffffff');
  this.quads=new InstanceBatch(tri.finish(),3,16384);
  const gem=new Geo(),tip=i=>{
   const r=i%2?.36:1;
   return [r*cos(i*PI*.25),r*sin(i*PI*.25),i%2?.076:0]
  };
  for(let i=0;i<8;i++){
   gem.tri(tip(i),tip(i+1),[0,0,.42],'ffffff');
   gem.tri(tip(i+1),tip(i),[0,0,-.13],'ffffff')
  }
  this.chips=new InstanceBatch(gem.finish(),3,112);this.ready=true
 },
 uniform(p){
  if(p.showLevel)gl.uniform1f(p.showLevel,bloom.active?bloom.exposure:0);
  if(!p.fireCount)return;
  const n=bloom.active?min(4,bloom.lamps.length):0;
  gl.uniform1i(p.fireCount,n);
  if(!n)return;
  if(p.firePos)gl.uniform4fv(p.firePos,this.positions);
  if(p.fireHue)gl.uniform4fv(p.fireHue,this.colors)
 },
 positions:new Float32Array(16),colors:new Float32Array(16),
 prepare(){
  this.setup();
  const q=this.quads,c=this.chips;
  q.reset();c.reset();
  // Pack the full burst into one preallocated GPU stream. Avoid constructing
  // a second temporary array for each of the thousands of visible streaks.
  const {lines,flares,rings}=bloom;
  q.room((lines.length+flares.length+rings.length)*q.stride);
  const data=q.data;
  let k=0;
  for(let i=0;i<lines.length;i++){
   const e=lines[i],a=e.a,b=e.b,color=e.color;
   data[k++]=a[0];data[k++]=a[1];data[k++]=a[2];data[k++]=e.radius;
   data[k++]=b[0];data[k++]=b[1];data[k++]=b[2];data[k++]=0;
   data[k++]=color[0];data[k++]=color[1];data[k++]=color[2];data[k++]=e.alpha;
  }
  for(let i=0;i<flares.length;i++){
   const e=flares[i],p=e.p,color=e.color;
   data[k++]=p[0];data[k++]=p[1];data[k++]=p[2];data[k++]=e.radius;
   data[k++]=0;data[k++]=0;data[k++]=0;data[k++]=1;
   data[k++]=color[0];data[k++]=color[1];data[k++]=color[2];data[k++]=e.alpha;
  }
  q.used=k;
  for(const e of bloom.rings)q.append([e.x,e.y,.034,.09+e.age*.64,0,0,0,2,.9,.73,.43,.63*fade(1-e.age/1.32)]);
  for(const e of bloom.chips)c.append([...e.p,e.radius,...e.color,e.alpha,e.angle,e.tilt,0,0]);
  for(let i=0;i<bloom.lamps.length;i++){
   const a=bloom.lamps[i];this.positions.set([...a.p,a.power],4*i);this.colors.set([...a.color,8],4*i)
  }
  q.upload();c.upload()
 },
 draw(mirror){
  const {chips,quads,foil,streak}=this;
  gl.enable(gl.BLEND);
  if(chips.used){
   gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
   bind(foil,mirror);gl.uniform1i(foil.emission,5);chips.draw()
  }
  if(quads.used){
   gl.depthMask(false);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   bind(streak,mirror);gl.uniform1i(streak.emission,5);quads.draw();
   gl.depthMask(true)
  }
  gl.disable(gl.BLEND);gl.bindVertexArray(null)
 }
};
