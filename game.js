function syncNight(){
 const skyPanel=$('skyPanel');
 $('skyTitle').textContent=scene===2?'Night HDRI':'Sky HDRI';
 for(let i=0;i<3;i++)$('sky'+i).setAttribute('aria-pressed',String(scene===i));
 for(const key in fx)$('fx-'+key).setAttribute('aria-checked',String(fx[key]));
 $('skyBtn').setAttribute('aria-expanded',String(!skyPanel.hidden));
 $('skyOn').setAttribute('aria-checked',String(night.on));
 const message=!night.on?'기본 하늘을 사용하고 있어요.':night.failed?'기본 하늘로 표시 중이에요. 스위치를 껐다 켜면 다시 시도해요.':!night.ready?'하늘을 불러오고 있어요.':'';
 $('skyStatus').textContent=message;$('skyStatus').hidden=!message;
 $('skyControls').hidden=!night.active;
 $('skyEv').value=night.ev;$('skyYaw').value=Math.round(night.yaw*180/PI);
 $('skyEvVal').textContent=(night.ev>0?'+':'')+night.ev.toFixed(1)+' EV';
 $('skyYawVal').textContent=$('skyYaw').value+'°';
 $('gazeLabel').textContent=night.target?'배로 돌아가기':scene===2?'별 보기':'하늘 보기';
 $('goBoat').hidden=!night.target||!skyPanel.hidden;
 $('game').classList.toggle('gazing',!!night.target);
 $('game').classList.toggle('settingSky',!skyPanel.hidden)
}
function closeSky(){
 if(!$('skyPanel').hidden){$('skyPanel').hidden=true;syncNight()}
}
function openSky(toNight=false){
 if(!loaded||tab)return;
 if(toNight&&scene!==2)choose(2);
 else if(!$('skyPanel').hidden){closeSky();return}
 $('notice').classList.remove('visible');
 $('skyPanel').hidden=false;keys.clear();pointer=null;
 night.load();syncNight()
}
function gaze(){
 if(!night.active)return;
 night.target=1-night.target;
 keys.clear();pointer=null;closeSky();syncNight();
 if(night.target)notice('드래그해서 하늘을 둘러보세요',2.4);
 else $('notice').classList.remove('visible')
}
function adjustSky(){
 if(!gl)soft.previous=null;
 syncNight();save()
}
$('lowSpec').hidden=!!gl;
$('lighting').open=innerHeight>690&&innerWidth>580;
for(let i=0;i<3;i++)$('sky'+i).onclick=()=>{
 if(scene!==i)choose(i);
 $('notice').classList.remove('visible')
};
for(const opt in fx)$('fx-'+opt).onclick=()=>{fx[opt]=!fx[opt];adjustSky()};
$('skyBtn').onclick=()=>openSky();$('skyClose').onclick=closeSky;
$('skyOn').onclick=()=>{
 night.on=!night.on;
 if(!night.on)night.target=night.tilt=0;
 else night.load();
 adjustSky()
};
$('skyEv').oninput=e=>{night.ev=Number(e.target.value);adjustSky()};
$('skyYaw').oninput=e=>{night.yaw=Number(e.target.value)*PI/180;adjustSky()};
$('skyDefault').onclick=()=>{
 night.ev=night.yaw=night.target=0;
 targetOrbit=TAU*Math.round(orbit/TAU);targetZoom=1;adjustSky()
};
$('starView').onclick=$('goBoat').onclick=gaze;
function closeDialog(){
 const release=tab==='photo';tab='';if(dialog.open)dialog.close();if(release)$('content').replaceChildren();prev=performance.now();
 if(unlocked&&!titleVisible)updateSound();
}
function showPanel(name){
 closeSky();
 tab=name;keys.clear();pointer=null;
 const content=$('content'),n=lights.reduce((a,b)=>a+Math.floor(b/goal),0);
 const actions='<div class="actions"><button data-to="help" class="textbtn">'+icon('help')+'놀이 방법</button><button data-to="places" class="textbtn">'+icon('pin')+'물길 선택</button></div>';
 if(name==='photo'){
  content.innerHTML='<h2>풍경 사진</h2><img class="photo-img" alt="등불배에서 담은 '+places[scene].name+' 풍경"><p class="sub">사진을 길게 누르거나 아래 버튼으로 저장하세요.</p><a class="resume savephoto">사진 저장</a><div class="actions"><button data-to="resume" class="textbtn">계속 떠가기</button></div>';
  const photo=content.querySelector('img'),saveBtn=content.querySelector('a');
  photo.src=view.toDataURL('image/png');
  saveBtn.href=photo.src;saveBtn.download='반디야, 있잖아_'+places[scene].name+'_'+Math.floor(distance)+'m.png';
 }else if(name==='pause'){
  content.innerHTML='<svg class="medal"><use href="#moon"/></svg><h2>잠시 쉬어가기</h2><p>'+places[scene].name+'에서 '+Math.floor(distance).toLocaleString('ko-KR')+' m를 흘러왔어요.</p><button class="resume" data-to="resume">'+icon('play')+'계속 떠가기</button>'+actions+'<button class="textbtn" data-to="home">첫 화면으로</button>';
  water.pause()
 }else if(name==='places'){
  content.innerHTML='<h2>물길 선택</h2><p>어느 풍경 속으로 떠나 볼까요?</p><div class="route">'+places.map((p,i)=>'<button class="scene '+(i===scene?'chosen':'')+'" data-scene="'+i+'" style="background-image:linear-gradient(90deg,#11172be6,transparent),url('+p.file+'.webp)"><span><b>'+p.name+'</b><small>'+p.tag+'</small></span>'+(i===scene?icon('check'):'')+'</button>').join('')+'</div>';
 }else if(name==='journal'){
  $('journal').classList.remove('new');
  content.innerHTML='<h2>여행 수첩</h2><div class="stats"><span><b>'+Math.floor(distance).toLocaleString('ko-KR')+' m</b>떠온 거리</span><span><b>'+n+'</b>띄운 소원등</span><span><b>'+lights.filter(x=>x>=goal).length+' / 3</b>모은 엽서</span></div><p class="sub">물길마다 반딧불이 여섯 마리를 모으면<br>소원등이 떠오르고 엽서 한 장이 도착해요.</p>'+places.map((p,i)=>'<div class="entry '+(lights[i]>=goal?'':'locked')+'"><img src="'+p.file+'.webp" alt=""><div><b>'+p.name+'</b><p>'+(lights[i]>=goal?p.note:'반딧불이 '+lights[i]+' / 6')+'</p></div></div>').join('')+actions;
 }else if(name==='help'){
  content.innerHTML='<h2>놀이 방법</h2><div class="how">'+icon('wave')+'<p>배는 가만히 둬도 흘러가요. 물 위를 누르거나 드래그해서 배를 움직이세요.</p></div><div class="how">'+icon('bug')+'<p>반딧불이를 누르거나 배로 다가가 보세요. 여섯 마리마다 소원등이 떠올라요.</p></div><div class="how">'+icon('book')+'<p>왼쪽 위 물길 이름을 눌러 풍경을 바꾸고, 물길마다 다른 엽서를 모아 보세요.</p></div><div class="how">'+icon('fire')+'<p>고민 날리기에 마음을 적으면 지금 있는 물길 위로 불꽃이 피어나요. 물 위에 별이 떠오를 때, 위로 한마디가 도착해요.</p></div><p class="sub">K 캐릭터 선택 · B 고민 날리기 · 하늘을 드래그해 회전<br>방향키 이동 · 스페이스바 일시 정지<br>C 시점 전환 · Q / E 회전<br>G 하늘과 조명 · N 달빛 나루<br>H 하늘 보기 / 배로 돌아가기<br>휠 확대 · R 기본 시점<br>M 물소리 · P 사진 · J 여행 수첩</p><button class="resume" data-to="resume">계속 떠가기</button>';
  content.querySelector('.how:nth-of-type(2) svg').style.stroke='none';
 }
 dialog.setAttribute('aria-label',content.querySelector('h2')?.textContent||'풍경 사진');
 if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
 $('closeBtn').focus({preventScroll:true});
}
function choose(id){
 if(id!==scene){
  scene=id;scoreUI();resize();init();paint();save();
 }
 closeDialog();night.load();syncNight();notice(places[id].name,2.2)
}
function fullLabel(){let active=!!document.fullscreenElement;setIcon($('full'),active?'collapse':'expand',active?'전체 화면 종료':'전체 화면',' (F)')}
async function toggleFull(){
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{notice('이 브라우저에서는 전체 화면을 사용할 수 없어요.')}
}
function picture(){
 paint();
 $('flash').animate([{opacity:.65},{opacity:0}],{duration:320});
 showPanel('photo');
}
function pause(){if(tab)closeDialog();else showPanel('pause')}
$('dialog').addEventListener('cancel',e=>{e.preventDefault();closeDialog()});
$('dialog').addEventListener('click',e=>{
 if(e.target===dialog){closeDialog();return}
 const btn=e.target.closest('button');if(!btn)return;
 const action=btn.dataset.to;
 if(btn.id==='closeBtn'||action==='resume')closeDialog();else if(action==='home')returnHome();else if(action)showPanel(action);else if(btn.dataset.scene!==undefined)choose(+btn.dataset.scene);
});
$('place').onclick=()=>showPanel('places');$('audio').onclick=toggleSound;$('pauseBtn').onclick=pause;
$('photo').onclick=picture;$('full').onclick=toggleFull;$('journal').onclick=()=>showPanel('journal');$('counter').onclick=()=>showPanel('help');
if(!document.fullscreenEnabled)$('full').style.display='none';
document.addEventListener('fullscreenchange',fullLabel);
window.addEventListener('resize',()=>{resize();paint()});
window.addEventListener('blur',()=>{keys.clear();pointer=null;save()});
document.addEventListener('visibilitychange',()=>{prev=performance.now();if(unlocked&&!titleVisible)updateSound();save()});
window.addEventListener('pagehide',save);
const handleKey=e=>e.key.length===1?e.key.toLowerCase():e.key;
document.addEventListener('keydown',e=>{
 if(!loaded||tab==='crew'||e.isComposing||e.keyCode===229||tab==='worry'||e.metaKey||e.shiftKey||e.ctrlKey||e.altKey)return;
 let k=handleKey(e);
 if(titleVisible){
  if(e.repeat)return;
  if(k==='k'||e.code==='KeyK'){crew.open();return}
  if((k==='Enter'||k===' ')&&e.target.tagName!=='BUTTON'){e.preventDefault();depart()}
  return
 }
 if(bloom.active&&!tab){festival.key(e,k);return}
 if(!tab&&!e.repeat){
  if(k==='Escape'&&!$('skyPanel').hidden){e.preventDefault();closeSky();return}
  if(k==='Escape'&&night.target){e.preventDefault();gaze();return}
  if(k==='k'||e.code==='KeyK'){e.preventDefault();crew.open();return}
  if(k==='b'||e.code==='KeyB'){e.preventDefault();festival.open();return}
  if(k==='n'||k==='g'){openSky(k==='n');return}
  if(k==='h'){gaze();return}
 }
 if(e.target.type==='range'&&k.startsWith('Arrow'))return;
 if(k===' '&&(!tab||tab==='pause')&&!(e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible')&&e.target!==$('closeBtn'))){
  e.preventDefault();if(!e.repeat)pause();return
 }
 if(tab){if(k==='j'&&tab==='journal'&&!e.repeat)closeDialog();return}
 if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','a','d','w','s','q','e'].includes(k)){e.preventDefault();interact();keys.add(k);return}
 if(e.repeat)return;
 if(k==='c')cycleCamera();if(k==='r')resetCamera();if(k==='p')picture();if(k==='m')toggleSound();if(k==='f')toggleFull();if(k==='j')showPanel('journal');if(k==='Escape')pause();
});
document.addEventListener('keyup',e=>keys.delete(handleKey(e)));
function frame(now){
 const dt=min(.18,max(0,(now-prev)*.001));prev=now;
 if(!titleVisible&&!tab&&!document.hidden){
  if(dt>.001&&T>1.4){fpsTime+=dt;fpsFrames++;if(fpsTime>3){let rate=fpsFrames/fpsTime;if(rate<26&&quality>.67){quality=max(.66,quality*.81);setPixels()}fpsTime=0;fpsFrames=0}}
  if(bloom.active)festival.tick(dt);
  else{let n=max(1,Math.ceil(dt*45));for(let i=0;i<n;i++)move(dt/n);paint()}
 }
 if(now>noticeUntil&&$('notice').classList.contains('visible'))$('notice').classList.remove('visible');
 requestAnimationFrame(frame)
}
scoreUI();
if(!muted){muted=true;settingsChosen=false}
$('rotate').onclick=cycleCamera;
festival.setup();
syncNight();
view.addEventListener('webglcontextlost',e=>{e.preventDefault();save();$('loading').inert=false;$('sailStart').disabled=$('chooseCrew').disabled=true;$('loading').classList.remove('ready','started','dismissed');$('loadMsg').textContent='그래픽 연결을 복구하고 있어요.'});
view.addEventListener('webglcontextrestored',()=>location.reload());
// Leave the cover up until a trip is selected.
let titleVisible=true;
function depart(){
 if(!loaded||!titleVisible||tab)return;
 titleVisible=false;
 $('loading').classList.add('ready');$('loading').inert=true;$('hud').inert=false;
 keys.clear();pointer=null;prev=performance.now();
 crew.turnTime=cos(orbit)>.2?T:-10;
 if(unlocked)updateSound();else unlock();paint()
}
function revealRiver(){
 if(typeof photoLab!=='undefined'&&photoLab.loading){
  photoLab.loading.then(revealRiver);return
 }
 crew.use(crew.current);paint();
 $('loading').classList.add('started');
 $('sailStart').disabled=$('chooseCrew').disabled=false;
}
function returnHome(){
 titleVisible=true;closeDialog();keys.clear();pointer=null;closeSky();
 $('loading').inert=false;$('loading').classList.remove('ready');$('hud').inert=true;
 $('sailStart').querySelector('span').textContent='계속 떠가기';
 water.pause()
}
crew.init();
$('sailStart').onclick=depart;
launch().catch(err=>{console.error(err);$('loadMsg').textContent=gl?'3D 풍경을 불러오지 못했어요. 새로고침해 주세요.':'WebGL 2를 지원하는 브라우저에서 하드웨어 가속을 켜 주세요.';$('tryAgain').hidden=false;$('tryAgain').onclick=()=>location.reload()});
