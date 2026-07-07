// Shared "one turn at a time" guided 3D player for the J Perm (Method 2) lessons.
// Extracted verbatim from the verified Lessons 3–8 player. Requires cube3d.js (Cube3D).
// A page calls: makeStepper({ id:'A', setup:[...], intro:"", done:"", steps:[{mv,say},...] })
var FBG={F:'#009b48',B:'#0046ad',R:'#ff5800',L:'#c41e3a',U:'#caa200',D:'#e9e9e9',
         M:'#6d5bd0',E:'#6d5bd0',S:'#6d5bd0'};   // slice moves get their own purple badge
var FFG={F:'#fff',B:'#fff',R:'#fff',L:'#fff',U:'#fff',D:'#1a1a1a',M:'#fff',E:'#fff',S:'#fff'};
var FNAME={F:'front',B:'back',R:'right',L:'left',U:'top',D:'bottom',
           M:'hidden middle slice',E:'hidden middle slice',S:'hidden middle ring'};
function subLabel(tok){
  var amt = tok.indexOf('2')>=0 ? 'half turn — two quarters' : (tok.indexOf("'")>=0 ? 'one quarter, anticlockwise' : 'one quarter turn');
  var f = tok.charAt(0), slice = 'MES'.indexOf(f)>=0;   // slice moves aren't faces
  return FNAME[f]+(slice?'':' face')+' · '+amt;
}
function invToken(tok){ if (tok.indexOf('2')>=0) return tok; return tok.indexOf("'")>=0 ? tok.charAt(0) : tok.charAt(0)+"'"; }
function speedMs(v){ return 1300 - v*110; }

function makeStepper(s){
  if(!window.THREE||!window.Cube3D) return;
  var host=document.getElementById('cube'+s.id); if(!host) return;
  var badge=document.getElementById('badge'+s.id), sub=document.getElementById('sub'+s.id);
  var statusEl=document.getElementById('status'+s.id), countEl=document.getElementById('count'+s.id);
  var nextB=document.getElementById('next'+s.id), backB=document.getElementById('back'+s.id);
  var repB=document.getElementById('repeat'+s.id), resetB=document.getElementById('reset'+s.id);
  var slider=document.getElementById('speed'+s.id);
  var N=s.steps.length, done=0;
  var cube=Cube3D(host,{ colors: s.colors || {U:0xffd500, D:0xfdfdfd}, pol:0.98, speed:speedMs(+slider.value) });
  if(!cube) return;
  if(window.Cube3DNav) Cube3DNav.register(host, backB, nextB);
  if(window.Cube3DPlayground) Cube3DPlayground.attach(host, cube);
  try{ (window.__demo=window.__demo||{})[s.id]={setup:s.setup, moves:s.steps.map(function(x){return x.mv;})}; }catch(e){}
  function setBadge(tok){
    if(!tok){ badge.textContent='—'; badge.style.background='#eceae3'; badge.style.color='#9a9a9a'; sub.textContent='press ▶ to play the turn'; return; }
    badge.textContent=tok; badge.style.background=FBG[tok.charAt(0)]; badge.style.color=FFG[tok.charAt(0)]; sub.textContent=subLabel(tok);
  }
  function count(){ countEl.textContent = done>=N ? ('Done ✓ · '+N+' of '+N+' turns') : ('Turn '+done+' of '+N); }
  function guard(){ backB.disabled=(done<=0); repB.disabled=(done<=0); nextB.disabled=(done>=N); nextB.textContent = done>=N ? '✓ Finished' : '▶ Next turn'; }
  function toStart(){ cube.snap(s.setup); done=0; setBadge(null); statusEl.textContent=s.intro; count(); guard(); }
  nextB.addEventListener('click', function(){
    if(cube.isBusy()||done>=N) return;
    var step=s.steps[done]; setBadge(step.mv); statusEl.textContent=step.say;
    cube.sequence([step.mv]); done++;
    if(done>=N && s.done){ var d=s.done; setTimeout(function(){ if(done>=N) statusEl.textContent=d; }, speedMs(+slider.value)+250); }
    count(); guard();
  });
  backB.addEventListener('click', function(){
    if(cube.isBusy()||done<=0) return;
    cube.sequence([invToken(s.steps[done-1].mv)]); done--;
    setBadge(done>0 ? s.steps[done-1].mv : null);
    statusEl.textContent='Stepped back. Press ▶ to play turn '+(done+1)+' ('+s.steps[done].mv+') again.';
    count(); guard();
  });
  repB.addEventListener('click', function(){
    if(cube.isBusy()||done<=0) return;
    var i=done-1; cube.snap(s.setup.concat(s.steps.slice(0,i).map(function(x){return x.mv;})));
    var step=s.steps[i]; setBadge(step.mv); statusEl.textContent=step.say; cube.sequence([step.mv]);
  });
  resetB.addEventListener('click', function(){ if(cube.isBusy()) return; toStart(); });
  slider.addEventListener('input', function(){ cube.setSpeed(speedMs(+slider.value)); });
  // ▶ Play all — auto-advance through the steps at the slider's pace (pause/resume; restarts if at the end)
  var playing=false, playTimer=null;
  var playB=document.createElement('button'); playB.className='u'; playB.type='button'; playB.textContent='▶ Play all';
  playB.style.cssText='background:#2b6cb0;color:#fff;border-color:#2b6cb0;font-weight:600';
  nextB.parentNode.insertBefore(playB, nextB.nextSibling);
  function stopPlay(){ playing=false; if(playTimer){ clearTimeout(playTimer); playTimer=null; } playB.textContent='▶ Play all'; }
  function tickPlay(){ if(!playing) return;
    if(done>=N){ stopPlay(); return; }
    if(cube.isBusy()){ playTimer=setTimeout(tickPlay, 80); return; }
    nextB.click();
    if(done>=N){ stopPlay(); return; }
    playTimer=setTimeout(tickPlay, speedMs(+slider.value)+200); }
  function startPlay(){ if(done>=N) toStart(); playing=true; playB.textContent='⏸ Pause'; playTimer=setTimeout(tickPlay, 180); }
  playB.addEventListener('click', function(){ playing ? stopPlay() : startPlay(); });
  backB.addEventListener('click', stopPlay); resetB.addEventListener('click', stopPlay); repB.addEventListener('click', stopPlay);
  toStart();
}
