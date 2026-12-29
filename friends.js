'use strict';
// Name → reproducible little travelling companion. There is no network request.
function describeFriend(text){
 const input=String(text??'').trim().normalize('NFKC').toLowerCase().slice(0,160);
 const key=input.replace(/[\s._-]+/gu,'');
 let hash=2166136261;
 for(const c of key)hash=Math.imul(hash^c.codePointAt(0),16777619)>>>0;
 if(/^(치이카와|치이까와|ちいかわ|chiikawa|하얀친구)$/.test(key))return {kind:'whitePlush',label:'치이카와',hash};
 if(/우사기|うさぎ|ウサギ|usagi/.test(key))return {kind:'usagi',label:'우사기',hash};
 const animals=[
  [/토끼|토깽|래빗|rabbit|bunny|hare\b|🐰|🐇/,'bunny','토끼','fff1df'],
  [/판다|팬더|팬다|판더|panda|🐼/,'panda','판다','fff4e2'],
  [/너구리|라쿤|raccoon|tanuki|🦝/,'raccoon','너구리','af9990'],
  [/다람쥐|청설모|chipmunk|squirrel|🐿/,'squirrel','다람쥐','d98d55'],
  [/햄스터|햄찌|hamster|🐹/,'hamster','햄스터','f8ba67'],
  [/수달|해달|otter|🦦/,'otter','수달','b9815e'],
  [/코알라|koala|🐨/,'koala','코알라','a6b8c8'],
  [/곰|베어|bear|teddy|🐻/,'bear','곰','bc7a53'],
  [/여우|fox|🦊/,'fox','여우','f48a38'],
  [/호랑이|범이|호랭|tiger|🐯/,'tiger','호랑이','ffab43'],
  [/고양이|고양|냥|야옹|나비야|치즈태비|cat|kitten|kitty|ねこ|ネコ|猫|🐱|🐈/,'cat','고양이','ffbe7c'],
  [/강아지|멍|댕|시바견|푸들|코기|진돗개|리트리버|말티즈|포메|비숑|^개$|dog|puppy|corgi|shiba|いぬ|犬|🐕|🐶/,'dog','강아지','edb47a'],
  [/펭귄|펭긴|penguin|🐧/,'penguin','펭귄','304468'],
  [/오리|duck|🦆/,'duck','오리','fff2ca'],
  [/병아리|삐약|chick|🐥|🐤/,'chick','병아리','ffdb54'],
  [/개구리|frog|🐸/,'frog','개구리','8cd673'],
  [/사슴|순록|deer|🦌/,'deer','사슴','d99768'],
  [/돼지|꿀꿀|pig|🐷/,'pig','돼지','ffa9ae'],
  [/생쥐|쥐|mouse|🐭/,'mouse','생쥐','b9b1bb'],
  [/양이$|양$|양털|양띠|sheep|lamb|🐑/,'lamb','양','fff5e5'],
  [/공룡|아기용|드래곤|^용$|dino|dragon|🦕|🦖|🐲/,'dino','공룡','63d3af']
 ];
 let [_,kind,label,fur]=animals.find(([r])=>r.test(key))||[null,'spirit','숲의 정령',['90decf','b099e9','ffd976','89c8fe','ff9eb3','a9dc80','ffb683'][hash%7]];
 const colors=[
  [/하늘색?|skyblue/,'8dd4ff'],[/연두|lime/,'b1e167'],[/민트|mint/,'66d9c2'],[/청록|teal/,'25b8ac'],[/네이비|남색|navy/,'365080'],
  [/빨간|빨강|붉은|빨갛|빨|레드|red/,'ed4c45'],[/주황|오렌지|orange/,'ff9444'],[/치즈|노랑|노란|노랗|옐로|yellow/,'ffce51'],
  [/금색|황금|골드|gold/,'ffb94c'],[/초록|풀색|녹색|그린|green/,'60c280'],[/파랑|파란|파랗|푸른|청색|블루|blue/,'539ff2'],
  [/보라|퍼플|purple|violet/,'b289eb'],[/분홍|핑크|벚꽃색|살구핑크|pink/,'ff9fb9'],
  [/하양|하얀|하얗|눈색|흰|화이트|white/,'fffaf4'],[/검정|검은?|까만|까망|깜장|블랙|black/,'3b3545'],
  [/회색|잿빛|회빛|그레이|은색|gr[ae]y|silver/,'9eabbf'],[/갈색|밤색|초코|브라운|brown/,'98644e'],[/크림|베이지|cream|beige/,'f8dbac']
 ];
 const tint=s=>colors.find(([r])=>r.test(s))?.[1];
 const scarf=/목도리|머플러|스카프|scarf/.test(key),flower=/꽃|플라워|flower|🌸/.test(key),bow=/리본|나비넥타이|bow|🎀/.test(key), crown=/왕관|공주|왕자|crown|👑/.test(key), glasses=/안경|glasses|spectacles|👓/.test(key);
 const stripe=/줄무늬|태비|고등어|치즈|stripe|tabby/.test(key)||kind==='tiger';
 const spots=/얼룩|점박|땡땡|spot/.test(key);
 const upright=/시바|코기|포메|shiba|corgi/.test(key);
 // Bind only the colour immediately before an accessory to that accessory.
 const acc=/(목도리|머플러|스카프|scarf|리본|bow|왕관|crown|꽃|flower)/.exec(key);
 let accent=['ef5256','4289d9','ec6988','2cb9a4','f6ac38'][hash%5],coat=tint(key);
 if(acc){
  const before=key.slice(0,acc.index);
  for(const [r,s] of colors){
   const match=new RegExp('(?:'+r.source+')(?:색|빛)?$','u').exec(before);
   if(match){
    coat=tint(before.slice(0,match.index)+key.slice(acc.index+acc[0].length));
    accent=s;
    break
   }
  }
 }
 if(coat)fur=coat;
 if(!coat&&(kind==='dog'&&/말티즈|비숑|포메/.test(key)||kind==='bear'&&/북극곰|polar/.test(key)))fur='fff9ef';
 if(kind==='bunny'&&!coat&&!scarf&&!bow&&!flower&&!glasses&&!crown&&!stripe&&!spots)kind='rabbit';
 return {kind,label,fur,accent,hash,scarf,flower,bow,crown,glasses,stripe,spots,upright};
}
function makeFriend(spec,lite=false){
 const {kind:k,hash,fur:f,accent:a}=spec;
 const head=new Geo(),body=new Geo(),X=-.085;
 const own=(...ks)=>ks.includes(k);
 const ivory='fff3da',ink='301e2a',white='fffdf4',blush='ff8e99',rose='ffb1ac',gold='ffd166';
 const tone=(c,s)=>rgb(c).map(v=>Math.min(1,v*s));
 const dark=own('panda','tiger')?'443142':own('raccoon')?'554857':tone(f,.65);
 const ear=own('panda')?dark:own('dog','pig','deer','otter','hamster')?tone(f,.83):f;
 const birds=own('duck','chick','penguin'),cat=own('cat','tiger','fox');
 const pale=own('raccoon','penguin','otter','squirrel','fox','dog','bear','hamster','tiger','koala','mouse','deer')||spec.stripe;
 const darkFace=rgb(f)[0]+rgb(f)[1]+rgb(f)[2]<1.25;
 const H=1.351,A=own('hamster','frog')?.461:.43,B=.368,D=own('penguin','chick')?.406:.386;
 let g=body;
 // Indexed parametric shells, with analytic ellipsoid normals under shear and taper.
 function oval(c,x,y,z,rx,ry,rz,lean=0,taper=0,metal=0,light=0){
  const large=Math.max(rx,ry,rz);
  const n=large>.27?(lite?24:44):large>.08?(lite?16:28):(lite?10:18),h=Math.floor(n*.59);
  const base=g.v.length/11;
  for(let j=0;j<=h;j++){
   const b=Math.PI*j/h,w=-Math.cos(b),r=Math.sin(b),wide=1-taper*w;
   for(let i=0;i<n;i++){
    const ang=i*2*Math.PI/n,u=r*Math.cos(ang),v=r*Math.sin(ang);
    const nx=u/(rx*wide),ny=v/(ry*wide),nz=(w+taper*r*r/wide)/rz-lean*nx;
    const inv=1/Math.hypot(nx,ny,nz);
    g.vertex([X+x+rx*u*wide+lean*rz*w,y+ry*v*wide,z+rz*w],[nx*inv,ny*inv,nz*inv],c,metal,light);
    if(j){
     const ii=base+j*n+i,jj=base+j*n+(i+1)%n;
     if(j>1)g.i.push(ii-n,jj-n,ii);
     if(j<h)g.i.push(ii,jj-n,jj)
    }
   }
  }
 }
 const ball=(c,x,y,z,r,m=0,e=0)=>oval(c,x,y,z,r,r,r,0,0,m,e);
 // Curved round cords, stems and whiskers made from contiguous capsules.
 function cord(c,points,r){
  const n=lite?6:10;
  for(let j=0;j<points.length;j++){
   const pt=points[j],a=j>0?points[j-1]:null;
   if(a){
    const d=norm(sub(pt,a)),u=norm(cross(d,Math.abs(d[2])<.92?[0,0,1]:[1,0,0])),v=cross(d,u);
    const start=g.v.length/11;
    for(let i=0;i<n;i++){
     const t=i*2*Math.PI/n,l=add(mul(u,Math.cos(t)),mul(v,Math.sin(t)));
     for(const q of [a,pt])g.vertex([X+q[0]+l[0]*r,q[1]+l[1]*r,q[2]+l[2]*r],l,c);
     const ix=start+i*2,iy=start+((i+1)%n)*2;
     g.i.push(ix,iy,ix+1,ix+1,iy,iy+1)
    }
   }
   ball(c,...pt,r)
  }
 }
 const both=fn=>{for(const s of [-1,1])fn(s)};
 // Seated plush body, feet, paws and tail.
 const foot=birds?'ff9833':own('spirit','lamb')?ivory:f;
 oval(f,0,0,.823,.303,.272,.288,0,.11);
 oval(ivory,0,.124,.79,.24,.176,.212);
 both(s=>{
  oval(foot,s*.163,.204,.626,.128,.158,.085,s*.11);
  if(!birds)oval(rose,s*.164,.353,.625,.045,.015,.028);
  oval(own('penguin')?f:ear,s*.26,.127,.837,.09,.125,.145,s*.36);
 });
 if(own('fox','raccoon','squirrel')){
  oval(f,.197,-.303,.844,.133,.126,.299,.57,-.11);
  if(own('squirrel'))oval(f,.318,-.326,1.096,.156,.15,.21,-.15);
  if(own('raccoon','squirrel'))for(let i=0;i<3;i++)oval(dark,.134+i*.066,-.305,.735+.115*i,.131+i*.008,.137,.049,.55);
  oval(ivory,own('squirrel')?.269:.353,-.308,own('squirrel')?1.254:1.092,.107,.106,.117,own('squirrel')?-.48:.41,.22)
 }else if(own('cat','tiger','mouse','pig')){
  const t=own('pig')?.13:.236;
  const pts=Array.from({length:11},(_,i)=>[.025+t*Math.sin(i*.405),-.26-.051*Math.sin(i*.27),.707+t*(1-Math.cos(i*.405))*.63]);
  cord(own('pig','mouse')?rose:f,pts,own('pig','mouse')?.021:.048);
  if(cat)ball(ivory,...pts[10],.058)
 }else if(own('otter','dino'))oval(f,.12,-.302,.711,.081,.116,.17,.73,.08);
 else if(!own('frog'))ball(own('panda')?dark:ivory,0,-.254,.694,own('bunny','lamb','dog')?.132:.084);
 if(spec.scarf||!own('frog','spirit','penguin','dino','lamb')){
  oval(a,0,0,.998,.345,.313,.099);
  oval(tone(a,.86),0,0,.958,.341,.308,.046);
  oval(a,-.225,-.229,.868,.073,.048,.143,.42);
  oval(a,-.286,-.187,.899,.067,.044,.135,.86);
  ball(a,-.182,-.27,.966,.071);
  oval(gold,0,.309,.964,.057,.029,.056,0,0,.37);
  ball('fff1ab',-.015,.332,.983,.013,.22,.14)
 }
 g=head;
 oval(f,0,0,H,A,B,D);
 const front=(x,z)=>B*Math.sqrt(Math.max(.002,1-(x/A)**2-((z-H)/D)**2));
 // Lens-shaped patches project onto the curved cheeks, even in profile.
 function patch(c,x,z,rx,rz,offset=.007,lean=0,side=1){
  const n=lite?18:32,m=lite?4:7;
  const base=g.v.length/11;
  for(let row=0;row<=m;row++)for(let i=0;i<n;i++){
   const t=2*Math.PI*i/n,r=row/m,dz=r*rz*Math.sin(t),u=x+rx*r*Math.cos(t)+lean*dz,w=z+dz;
   const d=front(u,w),p=[X+u,side*(d+offset+.005*(1-r*r)),w];
   const normal=norm([u/(A*A),side*d/(B*B),(w-H)/(D*D)]);
   g.vertex(p,normal,c);
   if(!row)continue;
   let j=base+row*n+i,k=base+row*n+(i+1)%n;
   if(side>0){g.i.push(j-n,k,j);if(row>1)g.i.push(j-n,k-n,k)}
   else{g.i.push(j-n,j,k);if(row>1)g.i.push(j-n,k,k-n)}
  }
 }
 // Floppy or pricked ears, antler tines and plush silhouettes.
 both(s=>{
  if(own('bunny')){
   oval(f,s*.155,-.018,1.885,.108,.09,.35,.17*s);
   oval(rose,s*.156,.045,1.896,.065,.04,.275,.17*s);
  }else if(own('dog','lamb')&&!spec.upright){
   oval(ear,s*.393,-.007,1.365,.126,.163,.256,-s*.138);
   oval(tone(ear,.87),s*.412,.089,1.286,.074,.071,.128,-s*.14);
  }else if(own('cat','fox','pig','squirrel')||spec.upright){
   const high=own('fox')||spec.upright?.235:.18,up=own('pig')?.022:.07;
   oval(ear,s*.279,0,1.54+up,.159,.133,high,.34*s,.42);
   oval(rose,s*.278,.101,1.56+up,.092,.039,high*.72,.34*s,.4);
  }else if(own('deer')){
   oval(ear,.351*s,0,1.587,.111,.101,.122,.74*s);
   oval(ivory,.35*s,.065,1.587,.071,.05,.093,.74*s);
   cord('87513d',[[s*.144,0,1.671],[s*.19,-.02,1.827],[s*.159,-.006,1.96]],.035);
   cord('87513d',[[s*.183,-.018,1.806],[s*.281,-.012,1.888]],.029);
  }else if(own('frog'))ball(f,s*.209,.047,1.626,.174);
  else if(own('lamb','spirit','dino')||birds){}
  else{
   const small=own('otter'),giant=own('koala','mouse');
   const x=s*(giant?.336:small?.341:.285),z=small?1.535:giant?1.573:1.637,r=small?.11:giant?.177:.144;
   oval(ear,x,-.018,z,r,r*.79,r);
   oval(own('tiger','koala','panda')?ivory:rose,x,.055,z,r*.68,r*.42,r*.68)
  }
 });
 if(own('lamb'))for(let i=0;i<14;i++){
  const t=i*Math.PI/7;ball(ivory,.395*Math.cos(t),.031,H+.372*Math.sin(t),.104)
 }
 if(own('dino')){
  for(let i=0;i<6;i++){
   const t=i*.48-.38;oval(gold,0,-.37*Math.sin(t),H+.383*Math.cos(t),.071,.105,.116,0,.28)
  }
 }
 if(own('spirit')){
  const n=hash%3;
  both(s=>{
   const h=.12+((hash>>5)&7)*.013;
   oval(n===0?f:n===1?'80cc74':ivory,.148*s,0,1.746,.102,.078,h,s*(n===0?.49:.91),.26);
   oval(n===0?ivory:a,.148*s,.046,1.746,.065,.044,h*.72,s*(n===0?.49:.91),.26);
   oval(ivory,.27*s,-.221,.856,.089,.086,.163,.95*s);
   oval(ivory,.261*s,-.235,.747,.068,.087,.109,.86*s)
  });
  cord('80be65',[[0,0,1.69],[.003,0,1.824],[.04,0,1.897]],.018);
  ball(gold,.041,0,1.916,.063,.12,.31)
 }
 if(birds&&!own('penguin'))for(let i=-1;i<=1;i++)oval(tone(f,.94),.061*i,-.006,1.745-.028*Math.abs(i),.046,.067,.094,.47*i);
 if(spec.stripe){
  both(side=>{for(let i=-1;i<=1;i++)patch(dark,i*.094,H+.278+.023*Math.abs(i),.027,.083-.024*Math.abs(i),.006,-i*.19,side)});
  both(s=>{for(let i=0;i<2;i++)patch(dark,s*.352,H+.068+i*.071,.058,.018,.006,.31*s)});
 }
 if(spec.spots||own('deer','dino')){
  for(let i=-1;i<=1;i++)patch(ivory,i*.105,H+.211+.044*(1-Math.abs(i)),.026,.029);
  for(let i=0;i<6;i++)patch(own('deer')?ivory:dark,.262*Math.sin(i*Math.PI/3),H+.198*Math.cos(i*Math.PI/3),.057,.062,.007,0,-1)
 }
 const eyeX=own('frog')?.209:own('koala')?.187:own('spirit')?.144+((hash>>>12)%30)*.001:.165;
 const eyeZ=own('frog')?1.634:H+.015;
 if(own('penguin')){
  patch(ivory,0,H-.115,.292,.213);
  both(s=>patch(ivory,s*.132,H+.03,.19,.216))
 }
 if(own('fox','otter','hamster','squirrel','tiger','dog','raccoon','mouse','deer')||spec.stripe){
  patch(ivory,0,H-.171,.254,.143,.008);
  both(s=>patch(ivory,s*.173,H-.133,.158,.099,.009,.43*s));
 }
 if(own('frog')||own('dino'))patch(ivory,0,H-.155,.284,.146);
 both(s=>{
  const x=s*eyeX,z=eyeZ;
  if(own('panda','raccoon'))patch(dark,x,z,.109,.139,.009,-.48*s);
  if(own('panda'))patch('fffaf2',x,z,.061,.069,.017);
  const y=own('frog')?.214:front(x,z)+(own('panda','penguin','raccoon')?.019:.008);
  if(darkFace&&!own('penguin')||own('raccoon'))oval(ivory,x,y,z,.061,.028,.074);
  oval('271629',x,y+.015,z,.052,.04,.065,0,0,.22);
  oval('99534c',x,y+.04,z-.031,.029,.011,.015);
  ball(white,x+.013,y+.051,z+.023,.018,0,.19);
  ball('fff4dc',x-.015,y+.051,z-.014,.008,0,.17);
  patch(blush,s*.262,H-.074,.064,.036,.02);
  if(own('cat','otter','tiger','mouse','hamster'))for(let i=0;i<2;i++){
   const z=H-.105-.04*i;
   cord(own('otter','tiger')?ink:darkFace?white:dark,[[s*.286,front(.286,z)+.016,z],[s*.392,.155,z-.016*i],[s*.464,.11,z-.039*i]],.007)
  }
 });
 if(birds){
  oval('f37b2d',0,.362,H-.102,.099,.084,.042);
  oval('ffb33b',0,.365,H-.071,own('duck')?.137:.092,.101,.042)
 }else if(own('frog','dino')){
  cord(ink,Array.from({length:9},(_,i)=>{const x=(i-4)*.021,z=H-.087+.038*(x/.084)**2;return [x,front(x,z)+.022,z]}),.011);
  both(s=>ball(ink,s*.038,.367,H+.002,.009))
 }else if(own('pig')){
  oval('fb7988',0,.357,H-.078,.109,.068,.078);
  both(s=>oval('843545',s*.044,.419,H-.075,.018,.012,.027))
 }else if(own('koala')){
  oval(ink,0,.36,H-.047,.085,.06,.113,0,.16,.12);
  oval('fff4e3',.025,.414,H-.009,.017,.011,.028)
 }else{
  const muzzle=pale&&!own('penguin')||own('lamb')||darkFace;
  if(muzzle)oval(ivory,0,.336,H-.082,.147,.069,.1);
  const noseY=muzzle?.403:.376;
  if(!own('spirit'))oval(own('cat','mouse','hamster')?'cc6674':ink,0,noseY,H-.048,.036,.023,.025,0,-.27,.1);
  both(s=>cord(ink,Array.from({length:5},(_,i)=>{
   const t=i/4,x=t*.064,z=H-.075-.031*Math.sin(t*Math.PI)+.002*t;
   const y=muzzle?.336+.069*Math.sqrt(1-(x/.147)**2-((z-H+.082)/.1)**2):front(x,z);
   return [s*x,y+.009,z]
  }),.009))
 }
 if(spec.glasses){
  both(s=>cord('74513f',Array.from({length:21},(_,i)=>{
   const t=Math.PI*i/10;
   return [s*eyeX+.106*Math.cos(t),.391,eyeZ+.098*Math.sin(t)]
  }),.009));
  cord('74513f',[[-eyeX+.106,.391,eyeZ],[0,.404,eyeZ+.017],[eyeX-.106,.391,eyeZ]],.011);
  both(s=>cord('74513f',[[s*(eyeX+.106),.391,eyeZ],[s*.416,.124,eyeZ],[s*.426,-.04,eyeZ]],.01))
 }
 if(spec.crown){
  oval(gold,0,0,1.739,.174,.141,.075,0,0,.24);
  for(let i=-1;i<=1;i++){
   oval(gold,.104*i,0,1.8,.057,.076,.108,i*.32,.49,.3);
   ball('ffe9a1',.14*i,0,1.903,.023,.27,.1);
  }
  both(s=>ball(a,0,s*.116,1.765,.036,.25))
 }
 if(spec.bow||spec.flower){
  const x=.291,y=.143,z=1.589;
  if(spec.flower){
   for(let i=0;i<6;i++){
    const t=Math.PI*i/3;ball(a,x+.07*Math.cos(t),y,z+.07*Math.sin(t),.051)
   }
   ball(gold,x,y+.031,z,.055,.14);
  }else{
   both(s=>oval(a,x+.071*s,y,z,.062,.055,.09,s*.36));
   ball(tone(a,.81),x,y+.023,z,.05)
  }
 }
 return {head,body};
}

// Original hand-shaped mesh based on the supplied white character sketch.
// Distances are in drawing pixels. +X points to the viewer's left, +Y out.
function makeWhitePlush(lite=false){
 const head=new Geo(),body=new Geo();
 const {PI,sin,cos,sqrt}=Math,unit=.00338;
 const fur='fffef9',ink='251924',blush='ffa6b8';
 const boat=([x,y,z])=>[-.085+x*unit,y*unit,.532+z*unit];
 // Counter-clockwise slant of the face and ears in the supplied portrait.
 const face=([x,y,z])=>boat([10+.9968*x+.08*z,14+y,287+.9968*z-.08*x]);
 // Use a shared pole at each end. Normals are area-weighted, including
 // the seam, so grazing highlights remain continuous along the ears.
 function lathe(g,fn,col,n,h,m=0,e=0){
  const base=g.v.length/11;
  n=lite?Math.max(6,Math.round(n*.51)):n;
  h=lite?Math.max(4,Math.round(h*.54)):h;
  const index=(i,j)=>i===0?base:i===h?base+1+(h-1)*n:base+1+(i-1)*n+(j%n);
  const paint=typeof col==='function'?col:()=>col;
  for(let i=0;i<=h;i++){
   const t=i/h;
   for(let j=0;j<(i===0||i===h?1:n);j++){
    const a=2*PI*j/n;
    g.vertex(fn(t,a),[0,0,0],paint(t,a),m,e)
   }
  }
  const v=g.v;
  function tri(a,b,c){
   g.i.push(a,b,c);
   a*=11;b*=11;c*=11;
   const x1=v[b]-v[a],y1=v[b+1]-v[a+1],z1=v[b+2]-v[a+2];
   const x2=v[c]-v[a],y2=v[c+1]-v[a+1],z2=v[c+2]-v[a+2];
   const x=y1*z2-y2*z1,y=z1*x2-z2*x1,z=x1*y2-x2*y1;
   for(let k of [a,b,c]){v[k+3]+=x;v[k+4]+=y;v[k+5]+=z}
  }
  for(let i=0;i<h;i++)for(let j=0;j<n;j++){
   const a=index(i,j),b=index(i,j+1),c=index(i+1,j),d=index(i+1,j+1);
   if(i)tri(a,b,c);
   if(i+1<h)tri(c,b,d)
  }
  for(let i=base*11+3;i<v.length;i+=11){
   const size=Math.hypot(v[i],v[i+1],v[i+2])||1;
   v[i]/=size;v[i+1]/=size;v[i+2]/=size
  }
 }
 function oval(g,fn,col,n=26,h=16,m=0,e=0){
  lathe(g,(t,a)=>fn(sin(PI*t)*cos(a),sin(PI*t)*sin(a),-cos(PI*t)),col,n,h,m,e)
 }
 function ball(g,f,p,r,c,n=22,h=14,m=0,e=0){
  oval(g,(x,y,z)=>f([p[0]+r[0]*x,p[1]+r[1]*y,p[2]+r[2]*z]),c,n,h,m,e)
 }
 function ramp(lo,hi,t){
  const a=rgb(lo),b=rgb(hi);
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]
 }
 // Round-ended 3D strokes. The frame follows each curve and the radius
 // varies smoothly across both end caps.
 function stroke(g,path,radius,col,n=12,h=18){
  lathe(g,(t,a)=>{
   const u=Math.max(0,Math.min(1,(t-.16)/.68)),p=path(u);
   const axis=norm(sub(path(u+.0005),path(u-.0005)));
   const x=norm(cross([0,1,0],axis)),y=cross(axis,x);
   const angle=(t-.16-u*.68)*PI/.32;
   const r=(typeof radius==='function'?radius(u):radius)*unit;
   const offset=add(mul(axis,r*sin(angle)),add(mul(x,r*cos(angle)*cos(a)),mul(y,r*cos(angle)*sin(a))));
   return add(p,offset)
  },col,n,h)
 }
 const widthAt=z=>201*(1-.047*z+.071*z*z);
 const surface=(x,z)=>149*sqrt(Math.max(0,1-(z/158)**2-(x/widthAt(z/158))**2))*(1-.013*z/158);
 const mark=(x,z,raise=3)=>face([x,surface(x,z)+raise,z]);
 const furShade=t=>ramp('e9dcda',fur,Math.min(1,t*1.95));
 // A low, plump crown, round cheek pads and very small white ears.
 oval(head,(x,y,z)=>face([x*widthAt(z),149*y*(1-.013*z),158*z]),furShade,92,52);
 for(const d of [-1,1]){
  oval(head,(x,y,z)=>face([d*(98+7*z)+26*x,-9+23*y,143+34*z]),
   t=>ramp('e0d1d2',fur,Math.min(1,t*1.88)),44,26);
  const cx=-1+110*d,cz=-18;
  oval(head,(x,y,z)=>{
   const u=cx+36*x,v=cz+29*z;
   return mark(u,v,1.8+3.8*y)
  },blush,44,24);
  for(let j=-1;j<=1;j++){
   stroke(head,t=>{
    const u=cx+j*19+3-6*t+.83*sin(PI*t),v=cz-6.2+13*t;
    return mark(u,v,6.1)
   },4.6,ink,12,16)
  }
  // Slightly different arches keep the hand-drawn expression.
  stroke(head,t=>{
   const x=d*(55+22*t),z=75+2.6*sin(PI*t)-4*t;
   return mark(x,z,2.8)
  },t=>4.05+.96*sin(PI*t),ink,14,20);
  stroke(head,t=>{
   const x=-1+d*(45+35*t),z=19+5.1*sin(PI*t)-3*t;
   return mark(x,z,2.8)
  },t=>4.5+.74*sin(PI*t),ink,14,22)
 }
 // Curved embroidered smile over the open mouth.
 function arc(a,b,c,r,h=20){
  stroke(head,t=>{
   const u=1-t;
   return mark(u*u*a[0]+2*u*t*b[0]+t*t*c[0],u*u*a[1]+2*u*t*b[1]+t*t*c[1],4.1)
  },r,ink,12,h)
 }
 for(const d of [-1,1]){
  arc([-1+25*d,-24],[-1+13*d,-41],[-1,-23],4.95);
  arc([-1+15*d,-31],[-1+13*d,-59],[-1,-59],4.95)
 }
 ball(head,face,[-1,surface(-1,-19)+4,-19],[9,6,7],ink,24,16);
 arc([-8,-77],[-1,-79],[6,-76],4.25,14);
 // The torso and feet sit on the plank while the face follows the fireworks.
 oval(body,(x,y,z)=>boat([-6+144*x*(1+.063*z),-10+112*y,140+109*z]),furShade,72,44);
 for(const d of [-1,1]){
  stroke(body,t=>boat([-6+d*(113+59*t),20+21*t+7*t*t,159+7*t-14*d]),
    t=>18+2.3*sin(PI*t),fur,26,26);
  // Tiny, rounded feet, one kicked up over the bench.
  const lifted=d===1;
  oval(body,(x,y,z)=>{
   const x0=lifted?-2:-32;
   return boat([x0+18*x-(lifted?9*z:5*z),(lifted?78:37)+32*y-10*z,(lifted?52:27)+27*z])
  },furShade,32,22)
 }
 oval(body,(x,y,z)=>{
  const r=1+.018*cos(9*x-2*y)*sin(9*z+y);
  return boat([-6+33*x*r,-118+32*y*r,127+33*z*r])
 },furShade,36,26);
 return {head,body}
}
