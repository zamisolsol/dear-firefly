'use strict';
const commonShader=`#version 300 es
precision highp float;
precision highp int;
uniform vec3 eye, rightV, upV, forwardV, lamp, boatPos;
uniform vec2 scaleV, resolution;
uniform float time, mirror;
uniform int season;
uniform int fireCount;
uniform vec4 firePos[4],fireHue[4];
uniform float showLevel;
uniform sampler2D randomMap;
uniform highp sampler2DArray patterns;
const float PI=3.14159265;
uniform highp sampler2D nightMap;
uniform vec3 dome; // exposure multiplier (zero disables), cos yaw, sin yaw
uniform vec3 sh0,sh1,sh2,sh3;
vec3 localRay(vec3 d){
 return vec3(d.x*dome.y-d.y*dome.z,d.x*dome.z+d.y*dome.y,d.z);
}
vec3 skyRadiance(vec3 d,float lod){
 vec3 p=localRay(d);
 vec2 uv=vec2(.5+atan(p.x,p.y)/6.2831853,.5-asin(clamp(p.z,-1.,1.))/PI);
 return textureLod(nightMap,uv,lod).rgb*dome.x;
}
vec3 film(vec3 c){return sqrt(c/(1.+c));}
vec3 ambientSky(vec3 n){
 vec3 p=localRay(n);
 return max(vec3(0.),sh0+p.x*sh1+p.y*sh2+p.z*sh3)*dome.x;
}
uniform highp sampler2D occlusionMap;
uniform vec3 effects,atmosphere,lightDirV,shadowCentre;
vec3 sun(){return lightDirV;}
vec3 shadowCoord(vec3 p){
 vec3 s=normalize(vec3(lightDirV.y,-lightDirV.x,0.));
 vec3 t=cross(s,lightDirV);
 return (vec3(dot(p,s),dot(p,t),dot(p,lightDirV))-shadowCentre)*vec3(1./26.,1./13.,-1./72.);
}
// Keep the daylight colour and cloud detail under the luminous trails.
vec3 festivalSky(vec3 col){
 float stop=season==1?.42:season==0?.32:.235;
 return min(col,vec3(mix(4.,1.07,showLevel)))*(1.-stop*showLevel);
}
vec3 haze(){return season==0?vec3(1.,.691,.555):(season==1?vec3(.816,.932,.936):vec3(.249,.427,.677));}
vec3 tint(){return season==0?vec3(1.,.725,.42):(season==1?vec3(1.,.97,.773):vec3(.56,.84,1.));}
vec4 project(vec3 v){
 v.z*=mirror;
 vec3 r=v-eye;
 float d=dot(r,forwardV);
 return vec4(dot(r,rightV)*scaleV.x,dot(r,upV)*scaleV.y,d*1.00114-.2001,d);
}
float noise2(vec2 st){return texture(randomMap,st*(1./256.)).r;}
float fbm(vec2 p){return noise2(p)*.55+noise2(p*2.18)*.26+noise2(p*4.85)*.13+noise2(p*9.74)*.06;}
`;
const skyVS=commonShader+`
out vec3 ray;
void main(){
 vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
 gl_Position=vec4(p,1.,1.);
 ray=forwardV+p.x/scaleV.x*rightV+p.y/scaleV.y*upV;
 ray.z*=mirror;
}
`;
const litShader=commonShader+`
// Distance-dependent PCF. Sample a sunflower disk, smoothing transitions
// with respect to the projected depth instead of blurring the final image.
float visibilityAt(vec3 x,vec3 n){
 if(atmosphere.x<.5)return 1.;
 float ndl=abs(dot(n,lightDirV));
 vec3 p=shadowCoord(x+n*(.018+.027*(1.-ndl)))*.5+.5;
 float edge=max(abs(p.x-.5),abs(p.y-.5));
 if(edge>.498||abs(p.z-.5)>.496)return 1.;
 float dt=atmosphere.z;
 float biased=p.z-(.00027+.00067*(1.-ndl));
 float blocker=textureLod(occlusionMap,p.xy,0.).r;
 float spread=mix(1.6,7.5,smoothstep(.0,.055,biased-blocker));
 // The low sun projects a broad penumbra onto the river.
 if(x.z<.04)spread=mix(3.,10.,smoothstep(.0,.09,biased-blocker));
 float occ=0.;
 vec2 spiral=vec2(1.,0.);
 for(int i=0;i<12;i++){
  spiral=mat2(-.737369,.67549,-.67549,-.737369)*spiral;
  vec2 pos=p.xy+spiral*vec2(.65,1.3)*dt*spread*sqrt((float(i)+.35)/12.);
  float z=textureLod(occlusionMap,pos,0.).r;
  occ+=smoothstep(-.00027,.00022,biased-z);
 }
 return 1.-occ*(1.-smoothstep(.37,.49,edge))/12.;
}
// Smooth lattice noise animated in world space. Each pair of layers
// addresses a different slice of the tileable random texture.
float smoothField(vec3 p){
 vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 vec2 uv=i.xy+f.xy+vec2(37.,17.)*i.z+.5;
 return mix(textureLod(randomMap,uv/256.,0.).r,textureLod(randomMap,(uv+vec2(37.,17.))/256.,0.).r,f.z);
}
float turbulence(vec3 p){
 return .55*smoothField(p)+.29*smoothField(2.13*p+5.7)+.16*smoothField(4.61*p-18.1);
}
// Integrate shadowed, single-scattered light from the eye to the opaque
// surface. Midpoint jitter prevents visible bands when crossing a tree.
vec3 aerial(vec3 c,vec3 ray,float depth){
 if(atmosphere.y<.5||mirror<0.||depth<.35)return c;
 float facing=clamp(dot(ray,lightDirV),0.,1.);
 float lengthM=min(depth,38.);
 vec3 a=.5+.5*shadowCoord(eye);
 vec3 delta=.5+.5*shadowCoord(eye+ray*lengthM)-a;
 float offset=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 float total=0.,volume=0.;
 float variation=1.;
 if(effects.z>.5){
  vec3 drift=vec3(time*.037,-time*.023,time*.012);
  variation=.28+1.35*turbulence((eye+ray*min(17.,lengthM*.52))*vec3(.17,.17,.29)+drift);
 }
 const int steps=12;
 for(int i=0;i<steps;i++){
  float t=(float(i)+.28+.44*offset)/float(steps);
  vec3 p=a+delta*t;
  float border=max(abs(p.x-.5),abs(p.y-.5));
  float hit=textureLod(occlusionMap,p.xy,0.).r;
  float lit=mix(1.-smoothstep(-.0012,.0012,p.z-hit),.44,smoothstep(.40,.5,border));
  float z=max(0.,eye.z+t*ray.z*lengthM);
  float density=1./(1.+.125*z*z+.025*t*lengthM);
  total+=density;
  volume+=lit*density;
 }
 float optical=lengthM/float(steps)*(season==1?.020:season==0?.016:.012)*variation;
 float phase=.125+.42*facing*facing+.93*pow(facing,17.);
 vec3 through=c*exp(-total*optical*.36);
 vec3 scatter=tint()*(.082*total+volume*phase)*optical*(season==2?.74:.90);
 // Analytic line integral of a short-range amber halo centred at the boat lamp.
 vec3 toLamp=lamp-eye;
 float u=dot(ray,toLamp);
 float r2=dot(toLamp-u*ray,toLamp-u*ray);
 float ember=exp(-r2*2.9)*smoothstep(-.48,.63,lengthM-u)*step(0.,u);
 // Each shell lights a moving cloud. Integrate only the visible segment
 // of the ray that crosses the scattering volume, stopping at the first surface.
 for(int k=0;k<4;k++){
  if(k>=fireCount)break;
  vec3 v=firePos[k].xyz-eye;
  float radius=fireHue[k].a;
  float nearest=dot(v,ray);
  float lo=max(0.,nearest-radius);
  float hi=min(depth,nearest+radius);
  if(hi<=lo)continue;
  float energy=0.;
  for(int j=0;j<6;j++){
   vec3 rel=ray*mix(lo,hi,(float(j)+.5)/6.)-v;
   float d2=dot(rel,rel)/(radius*radius);
   float mist=1.;
   if(effects.z>.5)mist=.36+1.1*smoothField(rel*.68+vec3(time*.18,0.,-time*.32));
   energy+=mist*max(0.,1.-d2)/(1.+d2*17.);
  }
  scatter+=fireHue[k].rgb*(energy*(hi-lo)/radius*.17)*firePos[k].w;
 }
 return through+scatter*(dome.x>0.?pow(dome.x,.26):1.)+vec3(.25,.106,.019)*ember*variation;
}
`;
const skyFS=litShader+`
in vec3 ray;
out vec4 frag;
void main(){
 vec3 d=normalize(ray);
 if(dome.x>0.){
  float lod=max(0.,log2((season==2?810.:650.)/(resolution.y*scaleV.y)));
  vec3 radiance=skyRadiance(d,lod);
  frag=vec4(aerial(festivalSky(film(radiance)),d,42.),1.);
  return;
 }
 float h=clamp(d.z,0.,1.);
 vec3 top=season==0?vec3(.201,.231,.519):(season==1?vec3(.045,.49,.793):vec3(.009,.026,.121));
 vec3 middle=season==0?vec3(.989,.477,.465):(season==1?vec3(.275,.761,.939):vec3(.046,.13,.365));
 vec3 low=season==0?vec3(1.,.776,.505):haze();
 vec3 col=mix(low,middle,smoothstep(.012,.207,h));col=mix(col,top,smoothstep(.17,.55,h));
 vec2 uv=d.xy/(.12+h)*vec2(1.75,4.)+vec2(time*.006,0.);
 float cloud=fbm(uv*.93);
 float dist=length(d-sun());
 if(season==2){
  vec2 stars=d.xy/max(.14,h)*125.;
  float s=texelFetch(randomMap,ivec2(mod(floor(stars),256.)),0).g;
  col+=step(.986,s)*.58*max(0.,1.-length(fract(stars)-.5)*4.);
 }
 vec3 cc=season==0?mix(vec3(.79,.348,.398),vec3(1.,.77,.588),smoothstep(.51,.76,cloud)):(season==1?vec3(1.,.99,.94):vec3(.13,.255,.548));
 col=mix(col,cc,smoothstep(.46,.69,cloud)*.79*smoothstep(.04,.17,h));
 float radius=season==2?.042:.034;
 col+=tint()*(.34*exp(-dist*7.)+.26*exp(-dist*21.));
 col=mix(col,season==2?vec3(.91,.994,1.):vec3(1.,1.,.819),1.-smoothstep(radius-.001,radius+.001,dist));
 frag=vec4(showLevel>0.?mix(col,aerial(festivalSky(col),d,42.),showLevel):col,1.);
}`;
const meshVS=commonShader+`
layout(location=0) in vec3 position;
layout(location=1) in vec4 normalMetal;
layout(location=2) in vec4 color;
layout(location=3) in vec3 materialUV;
layout(location=4) in vec4 instanceX;
layout(location=5) in vec4 instanceY;
layout(location=6) in vec4 instanceZ;
layout(location=7) in vec4 instanceSurface;
uniform int instanceMode;
out vec2 uv;
out vec3 modelPoint;
out vec3 modelNormal;
flat out int layer;
uniform vec3 offset,axisX,axisY,axisZ;
uniform int kind;
out vec3 wp;
out vec3 normal;
out vec4 base;
out float metal;
void main(){
 if(instanceMode==2){
  vec3 center=instanceX.xyz,radii=instanceY.xyz;
  vec2 seedWeight=vec2(instanceX.w,instanceY.w);
  float delta=dot(seedWeight,color.xy)+length(seedWeight)*color.z;
  wp=center+position*radii*(1.+delta);
  normal=normalize(position/radii);
  base=vec4(instanceZ.rgb*(1.+.7*delta+.15*min(0.,position.z)),instanceSurface.w);
  metal=instanceZ.w;
  layer=int(instanceSurface.z);
  uv=materialUV.xy*instanceSurface.xy+center.xy*vec2(.412,.29);
  modelNormal=normal;modelPoint=wp;
 }else{
  mat3 model=mat3(axisX,axisY,axisZ);
  vec3 origin=offset;
  if(instanceMode==1){
   model=mat3(instanceX.xyz,instanceY.xyz,instanceZ.xyz);
   origin=vec3(instanceX.w,instanceY.w,instanceZ.w);
  }
  wp=origin+model*position;
  uv=materialUV.xy;layer=kind==4?-1:int(materialUV.z);
  modelPoint=position*length(model[0]);
  modelNormal=normalMetal.xyz;
  normal=normalize(model*normalMetal.xyz);metal=normalMetal.w;
  base=color;
 }
 if(kind==1){
   if(metal<-.4){ // leaves and soft grass in the breeze
     wp.x+=.058*sin(time*1.55+wp.z*1.7+wp.y*.42);
     wp.y+=.032*sin(time*1.91+wp.x*2.53);
   }
   if(metal<-.8)wp.z+=sin(time*1.64+wp.y+wp.x)*.018;
 }
 gl_Position=project(wp);
}
`;
// Use the same deformed vertex positions in the camera and light passes.
const depthVS=meshVS.replace('gl_Position=project(wp);','gl_Position=vec4(shadowCoord(wp),1.);');
const depthFS=`#version 300 es
precision highp float;
void main(){}
`;
const meshFS=litShader+`
in vec3 wp,normal;
in vec2 uv;
in vec3 modelPoint;
in vec3 modelNormal;
flat in int layer;
const float strength[16]=float[16](1.16,.333,1.25,.49,.55,.72,1.1,1.17,.98,1.26,1.23,1.04,1.15,.45,.61,.72);
const float relief[16]=float[16](.23,.062,.265,.08,.125,.19,.31,.38,.24,.36,.26,.32,.16,.05,.0,.14);
// Derivative tangent frame also works on reversed UV islands and mirror geometry.
vec3 textureNormal(vec3 N, vec2 slope){
 vec3 dx=dFdx(wp),dy=dFdy(wp);
 vec2 a=dFdx(uv),b=dFdy(uv);
 vec3 T=cross(dy,N)*a.x+cross(N,dx)*b.x;
 vec3 B=cross(dy,N)*a.y+cross(N,dx)*b.y;
 float inv=inversesqrt(max(1.e-17,max(dot(T,T),dot(B,B))));
 return normalize(N+(T*slope.x+B*slope.y)*inv);
}
vec4 sampleLayer(){
 if(layer==1){
  // Triplanar fur on cheeks, back, round tail and the tips of the ears.
  vec3 w=abs(modelNormal);w=w*w;w*=w;w/=max(.001,w.x+w.y+w.z);
  vec3 p=modelPoint*vec3(1.61,1.61,1.52);
  return texture(patterns,vec3(p.yz,1.))*w.x+
         texture(patterns,vec3(p.xz,1.))*w.y+
         texture(patterns,vec3(p.xy,1.))*w.z;
 }
 return texture(patterns,vec3(uv,float(layer)));
}
in vec4 base;
in float metal;
uniform int kind;
out vec4 frag;
// Surface order follows the atlas in materials.js. The fourth vertex-normal
// component carries metal weight for props and a negative wind tag for plants.
const float surfaceRough[13]=float[13](
 .51,.84,.89,.73,.286,.34,.76,.79,.93,.86,.78,.91,.38
);
vec3 fresnelSchlick(vec3 f0,float cosine){
 float q=clamp(1.-cosine,0.,1.),q2=q*q;
 return f0+(1.-f0)*(q2*q2*q);
}
// Cook-Torrance with Trowbridge-Reitz (GGX) distribution and correlated
// Smith visibility. The visibility term already incorporates 1/(4 NoL NoV).
vec3 directGGX(vec3 n,vec3 v,vec3 l,vec3 diffuse,vec3 f0,float alpha2,float nv){
 float nl=max(dot(n,l),0.);
 if(nl<=0.)return vec3(0.);
 vec3 h=normalize(v+l);
 float nh=clamp(dot(n,h),0.,1.);
 float denom=nh*nh*(alpha2-1.)+1.;
 float D=alpha2/(PI*denom*denom);
 float gv=nl*sqrt(nv*nv*(1.-alpha2)+alpha2);
 float gl=nv*sqrt(nl*nl*(1.-alpha2)+alpha2);
 float vis=.5/max(gv+gl,1.e-5);
 vec3 F=fresnelSchlick(f0,dot(v,h));
 return nl*((1.-F)*diffuse/PI+F*D*vis);
}
// Approximate single scattering through a thin, turbid layer. Use the
// material and local shape to estimate optical thickness. Long wavelengths
// travel farther through the pink ears and blue is absorbed by leaves.
vec3 thinScatter(vec3 n,vec3 v,vec3 l,float grain,float visibility,float exposure){
 bool fur=layer==1,leaf=layer==10||layer==8||layer==12;
 bool petal=kind==1&&metal<-.91&&base.a>.28&&base.a<.47;
 if(!(fur||leaf||petal))return vec3(0.);
 float nv=abs(dot(n,v)),nl=dot(n,l);
 float wrap=clamp((nl+.52)/1.52,0.,1.)-max(nl,0.);
 float back=max(-nl,0.);
 float forward=pow(max(dot(-v,l),0.),4.);
 float ear=fur?smoothstep(1.59,1.74,modelPoint.z)*smoothstep(.067,.145,abs(modelPoint.x+.085)):0.;
 float tip=smoothstep(1.88,2.23,modelPoint.z);
 // Backlit crown edges, individual reeds, flower petals and the rabbit's
 // tapered, recessed ears transmit different amounts of incident light.
 float thickness=fur?mix(3.8,1.02-.55*tip,ear):(petal?.41:layer==10&&metal>-.67?1.35:.72);
 thickness*=mix(.38,1.,nv)*clamp(1.13-.28*grain,.68,1.28);
 vec3 sigma=fur?vec3(.38,1.54,2.14):(petal?vec3(.37,.75,.62):vec3(.61,.48,1.45));
 vec3 tau=exp(-sigma*thickness);
 vec3 dye=fur?mix(vec3(.9,.77,.65),vec3(1.,.51,.38),ear):base.rgb;
 float strength=fur?mix(.15,.41,ear):(petal?.46:layer==8?.23:.47);
 float phase=wrap*.82+back*(.34+.66*forward)+.32*(1.-nv)*forward;
 vec3 source=tint()*(season==2?.64:1.)*exposure*(.24+.76*visibility);
 if(fur){
  vec3 d=lamp-wp;
  source+=vec3(1.,.44,.13)*max(0.,-dot(n,normalize(d)))*.36/(.42+dot(d,d));
 }
 return strength*dye*tau*phase*source;
}
vec3 shadeSurface(vec3 painted,vec3 N,vec3 V,vec4 tile,float value,float visibility){
 if(kind==4||kind==5)return painted;
 bool hdr=dome.x>0.;
 float exposure=hdr?pow(dome.x,.27):1.;
 vec3 env=hdr?ambientSky(N):haze()*haze()*(.39+.21*N.z);
 if(hdr)painted=mix(painted,painted*exposure*.68+base.rgb*film(env)*.95,kind==3?.16:.34);
 if(kind==2)return painted;
 vec3 L=sun();
 // Retain a share of the painted bounce light and contact shading.
 painted*=mix(kind==3?.83:.68,1.,visibility);
 vec3 result=painted;
 if(effects.x>0.&&layer>=0&&layer<=12&&layer!=3){
  vec3 n=dot(N,V)<0.?-N:N;
  float nv=clamp(dot(n,V),.002,1.);
  float wet=layer==7?1.-smoothstep(.02,.66,wp.z):0.;
  float metallic=layer==4?clamp(.45+.84*metal,0.,1.):clamp(metal,0.,1.);
  float r=clamp(mix(surfaceRough[layer],.25,wet)+.21*(.5-tile.r),.235,.96);
  float a=r*r;
  vec3 pigment=clamp(base.rgb*(1.+value)*(1.-.27*wet),0.,1.);
  vec3 albedo=pigment*(pigment*(pigment*.305306+.682171)+.012523);
  vec3 f0=mix(vec3(layer==5?.055:.04),albedo,metallic);
  vec3 diffuse=albedo*(1.-metallic);
  vec3 ambient=env+(season==2?vec3(.028,.048,.145):vec3(.121,.107,.132));
  vec3 F=fresnelSchlick(f0,nv);
  vec3 indirect=(1.-F)*diffuse*ambient;
  if(r<.72||metallic>.05){
   vec3 dir=reflect(-V,n);
   vec3 reflection=hdr?skyRadiance(dir,1.+r*6.6):haze()*haze()*.49;
   indirect+=F*(reflection+ambient*.28)/(1.+2.*a);
  }
  vec3 incident=tint()*tint()*(season==2?1.42:4.35)*exposure;
  vec3 direct=directGGX(n,V,L,diffuse,f0,a*a,nv)*incident*visibility;
  for(int j=0;j<4;j++){
   if(j>=fireCount)break;
   vec3 D=firePos[j].xyz-wp;
   vec3 flash=fireHue[j].rgb*firePos[j].w*7./(.38+dot(D,D)*.005);
   direct+=directGGX(n,V,normalize(D),diffuse,f0,a*a,nv)*flash;
  }
  if(kind==3){
   vec3 d=lamp-wp;
   vec3 warm=vec3(3.8,1.58,.42)/(.17+dot(d,d));
   direct+=directGGX(n,V,normalize(d),diffuse,f0,a*a,nv)*warm;
   indirect+=albedo*vec3(.46,.36,.32);
  }
  vec3 lit=film(max(vec3(0.),indirect*tile.a+direct));
  float coverage=layer==4?.69:layer==5?.53:layer==1?.27:layer==7?.36+.18*wet:kind==3?.4:.33;
  result=mix(painted,lit,effects.x*coverage);
 }
 if(effects.y>0.)result+=effects.y*thinScatter(N,V,L,tile.r,visibility,exposure);
 return result;
}

void main(){
 if(mirror<0.&&wp.z<-.012)discard;
 vec3 N=normalize(normal),V=normalize(eye*vec3(1,1,mirror)-wp);
 vec4 tile=vec4(.502,.502,.502,1.);
 float value=0.;
 if(layer>=0){
  tile=sampleLayer();
  value=(tile.r-.502)*strength[layer];
  N=textureNormal(N,(tile.gb*2.-1.)*relief[layer]);
 }
 vec3 L=normalize(sun()+vec3(.21,-.34,.67));
 float depth=length(eye-wp);
 float sky=N.z*.5+.5;
 float diff=clamp(dot(N,L)*.68+.32,0.,1.);
 vec3 C=base.rgb;
 vec3 shadow=season==0?vec3(.514,.404,.566):(season==1?vec3(.394,.623,.712):vec3(.148,.241,.492));
 vec3 light=season==0?vec3(1.23,.897,.615):(season==1?vec3(1.08,1.04,.867):vec3(.46,.66,.94));
 vec3 result=C*(shadow*(.38+.62*sky)+light*(.12+.6*diff));
 float rim=pow(clamp(1.-abs(dot(V,N)),.0,1.),3.);
 if(kind==1){
  float textureVar=noise2(wp.xy*3.5+wp.z*vec2(2.1,-4.2))-.5;
  float f=noise2(wp.xy*.66+wp.z*.34);
  if(effects.z>.5){
   float mottled=turbulence(wp*vec3(.42,.42,.63))-.5;
   result*=.91+.18*f+.112*textureVar+.28*mottled;
  }
  if(metal<-.39)result+=tint()*(.1+.18*textureVar)*smoothstep(.45,.95,diff)*rim;
  result*=mix(.7,1.,smoothstep(-.1,.38,wp.z));
  if(metal<-.83)result+=C*.19;
 }else if(kind==2){
  // Painted distant mountain layers
  float shade=clamp(dot(N,normalize(vec3(.8,-.3,1.)))*.61+.43,.12,1.);
  result=base.rgb*(.59+.45*shade);
 }else{
  vec3 D=lamp-wp;
  float a=max(0.,dot(N,normalize(D)));
  vec3 local=vec3(1.,.56,.187)*(.28+.72*a)/(.64+dot(D,D)*1.89);
  float gloss=pow(max(dot(N,normalize(V+L)),0.),25.)*max(metal,.0);
  if(kind==3){
   vec3 key=normalize(vec3(-.54,-.51,.9));
   float fill=.5+.5*dot(key,N);
   vec3 dark=season==2?vec3(.37,.46,.68):vec3(.72,.636,.695);
   result=C*(dark*(.55+.42*sky)+light*(.29*diff+.17)+vec3(.39,.348,.29)*fill);
   result+=tint()*(.04+.35*rim)*max(0.,dot(N,L)+.2);
   result+=local*(.32+C*.7);
   result-=max(result-vec3(.74),vec3(0.))*.37;
   if(wp.z<.39)result*=.65+.35*smoothstep(.02,.38,wp.z);
   vec3 b=wp-boatPos;
   if(b.z<.59)result*=.63+.37*smoothstep(.25,.77,length(b.xy));
  }
  result+=tint()*gloss;
  result+=tint()*max(metal,0.)*pow(rim,.85)*.35;
 }
 if(layer>=0){
  float occ=mix(1.,tile.a,layer==1?.23:.61);
  if(layer==0){
   // Umber pores and warmer, burnished grain.
   result*=vec3(.96,.93,.90)+vec3(.81,1.13,1.26)*value;
  }else if(layer==1){
   result=min(result,vec3(1.032,1.018,.985))*(.984+value);
  }else if(layer==2){
   result=min(result,vec3(1.04))*(.95+value);
  }else if(layer==4||layer==5){
   float shine=pow(max(0.,dot(normalize(V+L),N)),layer==4?54.:31.);
   result=result*(1.+value)+tint()*shine*(.28+.32*tile.r);
  }else if(layer==10||layer==8){
   result=result*(.995+value*vec3(1.13,.94,.75))+tint()*.067*max(value,0.);
  }else if(layer==7){
   result*=.98+value;
   float wet=(1.-smoothstep(.03,.57,wp.z))*.4;
   result=mix(result,result*.65+vec3(.022,.06,.08)+.26*rim*tint(),wet);
  }else result*=1.+value;
  result*=occ;
 }
 float visibility=(kind==2||kind==4||kind==5)?1.:visibilityAt(wp,N);
 result=shadeSurface(result,N,V,tile,value,visibility);
 for(int j=0;j<4;j++){
  if(j>=fireCount)break;
  vec3 d=firePos[j].xyz-wp;
  float f=firePos[j].w*(.024+.135*max(0.,dot(N,normalize(d))))/(.67+dot(d,d)*.0042);
  result+=f*fireHue[j].rgb*(.32+base.rgb);
  if(kind==3&&wp.z>.83){
   // Catch the coloured flash on the silhouette of the ears and scarf.
   float rimLight=pow(1.-clamp(abs(dot(N,V)),0.,1.),2.8);
   float backlight=max(0.,dot(normalize(d),N)*.77+.23);
   result+=fireHue[j].rgb*firePos[j].w*rimLight*backlight*.46;
  }
 }
 result=mix(result,base.rgb*1.2+vec3(.17,.09,.011),base.a);
 result+=base.a*vec3(.31,.22,.06);
 if(layer==3)result=min(result,vec3(1.16,1.035,.815))*(.98+value+vec3(.03,.0,-.03));
 if(kind==5){
  float h=fract(wp.z*.43+time*.83);
  float q=noise2(wp.xy*vec2(15.,22.)+vec2(h*.8,h*1.2));
  q=mix(q,texture(patterns,vec3(uv.yx*vec2(.72,.95)+vec2(time*.94,.015*sin(uv.x*7.0+time)),15.)).r,.54);
  result=mix(vec3(.29,.7,.75),vec3(.948,1.,1.),q*.59+.15+.31*(1.-smoothstep(.09,.55,wp.z)));
 }
 float fo=1.-exp(-max(0.,depth-8.)*(season==2?.015:.014));
 vec3 fog=season==0?mix(vec3(.712,.425,.549),haze(),smoothstep(24.,110.,depth)):haze();
 if(dome.x>0.)fog=mix(fog,film(skyRadiance(normalize(-V),5.)),.32);
 if(kind==2)fo*=.67;
 if(kind==3)fo*=.035;
 result=mix(result,fog,fo);
 if(kind!=3)result+=tint()*.17*pow(max(0.,dot(-V,sun())),12.);
 frag=vec4(aerial(result*(1.-showLevel*(season==1?.33:season==0?.235:.096)),-V,depth),1.);
}`;
const waterVS=commonShader+`
layout(location=0) in vec3 position;
out vec3 world;
void main(){
 world=position+vec3(floor(eye.xy),0.);
 world.z=.018*sin(world.y*2.9+time*1.4)+.012*sin(dot(world.xy,vec2(.67,1.4))-time);
 gl_Position=project(world);
}`;
const waterFS=litShader+`
in vec3 world;
uniform sampler2D lake;
uniform vec4 hits[5];
uniform vec2 wakeDir;
out vec4 frag;
void main(){
 vec2 q=world.xy;
 vec3 V=normalize(eye-world);
 float depth=length(world-eye);
 float range=clamp(10./depth,.02,1.5);
 vec2 uv=gl_FragCoord.xy/resolution;
 vec2 w=q+vec2(.17,-.38)*time;
 float swell=sin(1.9*q.y+1.6*time+sin(q.x*.82+time*.28))*.19;
 vec2 s=(texture(randomMap,w*vec2(1.3,4.75)/256.).rg-.5)+.54*(texture(randomMap,(q*vec2(5.,12.)-time*.92)/256.).rg-.5);
 // Two flow directions break the tiling and share normal detail with the reflections.
 vec4 flowA=texture(patterns,vec3(q*vec2(.111,.184)+vec2(.014,-.084)*time,15.));
 vec4 flowB=texture(patterns,vec3(q.yx*vec2(.116,.208)+vec2(-.046,.031)*time,15.));
 vec2 wave=flowA.gb+flowB.bg-1.;
 s=.73*s+vec2(swell*.7,swell)+.37*wave+.18*vec2(flowB.r-.5,flowA.r-.5);
 if(effects.z>.5){
  vec3 p=vec3(q*vec2(.61,.95)+time*vec2(.06,-.38),time*.19);
  s+=vec2(turbulence(p)-.5,smoothField(p.yxz*1.62)-.5)*vec2(.47,.32);
 }
 float spark=0.;
 for(int j=0;j<5;j++){
   if(hits[j].w<=0.)continue;
   vec2 rel=q-hits[j].xy;
   float t=hits[j].z;
   float diff=length(rel)-1.68*t;
   float wave=exp(-abs(diff)*4.)*hits[j].w;
   s+=normalize(rel+.0001)*wave*cos(diff*25.)*1.34;
   spark+=wave*smoothstep(.22,1.,cos(diff*25.))*.61;
 }
 vec2 delta=q-boatPos.xy;
 float behind=-dot(delta,wakeDir),across=abs(dot(delta,vec2(wakeDir.y,-wakeDir.x)));
 float wake=smoothstep(-.9,.3,behind)*exp(-max(behind,0.)*.42);
 float edge=abs(across-.91-.34*behind-.13*s.x);
 float foam=exp(-edge*9.)*wake;
 spark+=foam*(.47+.48*s.y);
 s+=vec2(sin(q.x*25.+time),cos(q.y*14.-time))*foam*.84;
 vec2 dp=vec2(s.x*.024,s.y*.048)*range;
 vec3 reflection=texture(lake,clamp(uv+dp,vec2(.001),vec2(.999))).rgb;
 vec3 under=season==0?vec3(.032,.239,.306):(season==1?vec3(.025,.49,.503):vec3(.011,.091,.24));
 float fresnel=clamp(.83-V.z*.78,.24,.88);
 vec2 bent=q*vec2(.155,.201)+vec2(.023,-.049)*time+.024*s+.039*wave;
 float lightNet=texture(patterns,vec3(bent,14.)).r;
 float caustic=smoothstep(.48,.94,lightNet)*(.13+.76*flowA.r)*(season==2?.4:.75);
 under+=vec3(.078,.157,.119)*caustic*(season==2?.42:1.);
 vec3 col=mix(under,reflection,fresnel);
 col+=tint()*(.057*caustic+.14*max(0.,flowA.r-.63))*range;
 col+=vec3(.116,.215,.24)*(.36+.42*s.y)*.35;
 vec3 reflected=reflect(-V,normalize(vec3(.14*s.x,.187*s.y,1.)));
 float sunPath=pow(max(0.,dot(normalize(V.xy),-normalize(sun().xy))),95.);
 float glitter=pow(max(0.,dot(reflected,sun())),510.);
 if(dome.x>0.){
  vec3 radiance=skyRadiance(reflected,1.2+min(2.,length(s)*1.7));
  vec3 skyLight=film(radiance);
  col=mix(col,under*.36+skyLight*.92,.26*fresnel);
  float moonlit=season==2?smoothstep(.26,3.8,radiance.b):smoothstep(1.12,14.,radiance.r);
  col+=tint()*(.39*moonlit+.61*glitter+.27*sunPath*(.46+s.x)*range)*pow(dome.x,.31);
 }else col+=tint()*(glitter*1.25+.42*sunPath*(.48+s.x)*range);
 col*=.73+.27*visibilityAt(world,vec3(0.,0.,1.));
 col+=vec3(.93,.77,.523)*spark;
 float contact=length(vec2(across*1.06,behind*.72));
 col*=.46+.54*smoothstep(.55,1.34,contact);
 vec2 toward=lamp.xy-q;
 col+=vec3(1.,.48,.095)*exp(-max(0.,length(toward)-.08)*2.48)*(.39+.35*s.y);
 float rip=sin((q.y*10.+time*2.)+2.2*s.x)*.5+.5;
 col+=tint()*.13*rip*rip*max(0.,s.y+.27);
 col+=vec3(.25,.47,.5)*.45*smoothstep(.77,.94,s.y);
 // Project each burst into the normal-distorted reflection lobe.
 for(int j=0;j<4;j++){
  if(j>=fireCount)break;
  vec3 d=firePos[j].xyz-world;
  vec2 along=normalize(firePos[j].xy-eye.xy);
  float lateral=dot(q-eye.xy,vec2(along.y,-along.x));
  float track=exp(-abs(lateral+.46*s.x)*1.64);
  float lobe=pow(max(0.,dot(normalize(d),reflected)),6.);
  float ripples=smoothstep(-.21,.48,s.y+.28*s.x);
  col+=fireHue[j].rgb*firePos[j].w*(track*(.117+.84*ripples)+lobe*.51);
 }
 frag=vec4(aerial(col*(1.-showLevel*(season==1?.207:season==0?.155:.045)),-V,depth),1.);
}`;
const dustVS=commonShader+`
layout(location=0) in vec3 p;
layout(location=1) in vec4 rgbSize;
layout(location=2) in float strength;
out vec4 g;
void main(){
 vec4 pos=project(p);
 gl_Position=pos;
 float pixels=rgbSize.w*resolution.y*scaleV.y*.5/max(.2,pos.w);
 gl_PointSize=clamp(pixels,1.,170.);
 g=vec4(rgbSize.xyz,strength);
}`;
const dustFS=commonShader+`
in vec4 g;
out vec4 frag;
void main(){
 vec2 p=gl_PointCoord*2.-1.;
 float d=length(p);
 if(d>1.)discard;
 float glow=pow(1.-d,2.)*.58+exp(-32.*d*d)*.38+1.-smoothstep(.01,.17,d);
 frag=vec4(g.rgb,glow*g.w);
}`;
