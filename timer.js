/* timer.js — a lightweight floating solve timer, auto-injected on every lesson page.
 * Speedcuber style: press SPACE to start, press again to stop. Buttons for Start/Stop + Reset.
 * Tracks a personal best in localStorage (shared across all pages). No dependencies. */
(function (global) {
  'use strict';
  if (global.__solveTimer) return;
  var PBKEY = 'rubiks-solve-pb';

  function fmt(ms){
    var cs = Math.floor(ms/10)%100, s = Math.floor(ms/1000)%60, m = Math.floor(ms/60000);
    function p(n){ return (n<10?'0':'')+n; }
    return (m>0 ? m+':'+p(s) : ''+s) + '.' + p(cs);
  }

  function init(){
    if (global.__solveTimer || !document.body) return;

    var st = document.createElement('style');
    st.textContent =
      '#solve-timer{position:fixed;left:14px;bottom:14px;z-index:99999;width:148px;text-align:center;' +
        'background:rgba(20,20,22,.92);color:#fff;border-radius:13px;padding:.55rem .7rem .45rem;' +
        'box-shadow:0 6px 22px rgba(0,0,0,.28);user-select:none;-webkit-user-select:none;' +
        'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;backdrop-filter:blur(5px);' +
        'transition:width .14s ease,padding .14s ease;}' +
      '#solve-timer .st-time{font-family:"SF Mono",ui-monospace,Menlo,monospace;font-size:1.7rem;' +
        'font-weight:700;letter-spacing:.01em;line-height:1.05;font-variant-numeric:tabular-nums;' +
        'cursor:pointer;transition:font-size .14s ease;}' +
      '#solve-timer.run .st-time{color:#7fe08a;}' +
      '#solve-timer.pb  .st-time{color:#ffd54a;}' +
      '#solve-timer .st-row{display:flex;gap:.32rem;margin:.42rem 0 .25rem;}' +
      '#solve-timer button{flex:1;font:600 .76rem -apple-system,BlinkMacSystemFont,sans-serif;border:0;' +
        'border-radius:7px;padding:.34rem 0;cursor:pointer;color:#fff;background:#3a3a40;transition:background .12s;}' +
      '#solve-timer .st-go{background:#2e7d46;} #solve-timer.run .st-go{background:#9a2f2f;}' +
      '#solve-timer button:hover{filter:brightness(1.12);}' +
      '#solve-timer .st-pb{font:600 .7rem ui-monospace,Menlo,monospace;color:#ffd54a;min-height:.95em;letter-spacing:.05em;}' +
      '#solve-timer .st-hint{font:500 .62rem -apple-system,sans-serif;color:#9a9aa2;margin-top:.1rem;}' +
      /* collapsed = small pill: just a clock glyph + the time, everything else hidden */
      '#solve-timer.min{width:auto;padding:.36rem .62rem;}' +
      '#solve-timer.min .st-row,#solve-timer.min .st-pb,#solve-timer.min .st-hint{display:none;}' +
      '#solve-timer.min .st-time{font-size:1.05rem;}' +
      '#solve-timer.min .st-time::before{content:"\\23F1\\FE0F";font-size:.92em;margin-right:.32em;}' +
      '@media print{#solve-timer{display:none;}}';
    document.head.appendChild(st);

    var wrap = document.createElement('div');
    wrap.id = 'solve-timer';
    wrap.innerHTML =
      '<div class="st-time">0.00</div>' +
      '<div class="st-row"><button type="button" class="st-go">Start</button>' +
      '<button type="button" class="st-rst">Reset</button></div>' +
      '<div class="st-pb"></div>' +
      '<div class="st-hint">press <b>space</b> to start / stop</div>';
    document.body.appendChild(wrap);

    var elTime = wrap.querySelector('.st-time'),
        elGo   = wrap.querySelector('.st-go'),
        elRst  = wrap.querySelector('.st-rst'),
        elPB   = wrap.querySelector('.st-pb');

    // Start minimized (a small clock pill); tap the time to expand/collapse. Remember the choice across pages.
    var MINKEY = 'rubiks-timer-min';
    function applyMin(){ wrap.classList.toggle('min', localStorage.getItem(MINKEY)!=='0'); }
    function toggleMin(){ localStorage.setItem(MINKEY, wrap.classList.contains('min') ? '0' : '1'); applyMin(); }
    elTime.addEventListener('click', toggleMin);
    elTime.title = 'tap to expand / collapse';
    applyMin();

    var running=false, t0=0, elapsed=0, raf=0;
    function now(){ return running ? elapsed + (performance.now()-t0) : elapsed; }
    function showPB(){ var pb=+localStorage.getItem(PBKEY)||0; elPB.textContent = pb ? ('best  '+fmt(pb)) : ''; }
    function render(){ elTime.textContent = fmt(now()); if (running) raf=requestAnimationFrame(render); }

    function start(){ if(running) return; running=true; t0=performance.now(); wrap.classList.remove('pb');
      wrap.classList.add('run'); elGo.textContent='Stop'; render(); }
    function stop(){ if(!running) return; running=false; elapsed += performance.now()-t0;
      wrap.classList.remove('run'); elGo.textContent='Start'; cancelAnimationFrame(raf); render();
      var pb=+localStorage.getItem(PBKEY)||0;
      if (elapsed>0 && (!pb || elapsed<pb)){ localStorage.setItem(PBKEY, Math.round(elapsed));
        wrap.classList.add('pb'); }
      showPB();
    }
    function reset(){ running=false; cancelAnimationFrame(raf); elapsed=0; t0=0;
      wrap.classList.remove('run','pb'); elGo.textContent='Start'; render(); }
    function toggle(){ if(running) stop(); else { if(elapsed>0) reset(); start(); } }

    elGo.addEventListener('click', toggle);
    elRst.addEventListener('click', reset);
    global.addEventListener('keydown', function(e){
      if (e.code!=='Space' && e.key!==' ' && e.keyCode!==32) return;
      var t=e.target, tag=(t&&t.tagName)||'';
      if (tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||tag==='BUTTON'||(t&&t.isContentEditable)) return;
      if (e.metaKey||e.ctrlKey||e.altKey) return;
      e.preventDefault();                 // stop the page scrolling on space
      toggle();
    });

    showPB(); render();
    global.__solveTimer = { start:start, stop:stop, reset:reset, toggle:toggle, value:now };
  }

  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
