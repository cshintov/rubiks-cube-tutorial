/* cube3d.js — reusable interactive 3D Rubik's cube for the lessons.
 * Needs global THREE (load three.min.js before this).
 * Usage:
 *   const cube = Cube3D(document.getElementById('cube'));
 *   cube.move("R");  cube.move("U'");  cube.sequence(["R","U","R'","U'"]);
 *   cube.scramble(); cube.reset();
 *
 * Coordinate / colour convention (lessons hold white-on-bottom, red-on-left):
 *   +x = Right (orange) -x = Left (red)
 *   +y = Up (white)     -y = Down (yellow)   [lessons override: U=yellow, D=white]
 *   +z = Front (green)  -z = Back (blue)
 * A bare move = 90° CLOCKWISE viewed from outside that face. ' = anticlockwise, 2 = 180°.
 */
(function (global) {
  'use strict';

  var FACE = { U:0xfdfdfd, D:0xffd500, F:0x009b48, B:0x0046ad, R:0xff5800, L:0xc41e3a, inside:0x161616 };

  // move face -> rotation axis, which layer (coord on that axis), and clockwise sign
  var MOVES = {
    R:{axis:'x',layer: 1,dir:-1}, L:{axis:'x',layer:-1,dir: 1},
    U:{axis:'y',layer: 1,dir:-1}, D:{axis:'y',layer:-1,dir: 1},
    F:{axis:'z',layer: 1,dir:-1}, B:{axis:'z',layer:-1,dir: 1},
    // slice moves — the hidden middle layers (layer 0). By convention M follows L's
    // direction, E follows D's, S follows F's. Not in the scramble POOL (faces only).
    M:{axis:'x',layer: 0,dir: 1}, E:{axis:'y',layer: 0,dir: 1}, S:{axis:'z',layer: 0,dir:-1}
  };

  // rotate an integer coordinate {x,y,z} by ±90° about an axis (dir matches three.js sign)
  function rotInt(p, axis, dir) {
    var x=p.x, y=p.y, z=p.z;
    if (axis==='x') return dir<0 ? {x:x, y:z,  z:-y} : {x:x,  y:-z, z:y};
    if (axis==='y') return dir<0 ? {x:-z, y:y, z:x } : {x:z,  y:y,  z:-x};
    return                dir<0 ? {x:y, y:-x, z:z } : {x:-y, y:x,  z:z}; // axis z
  }

  function normalize(token){ return String(token).replace(/[′’]/g, "'").trim(); }

  // a coloured tile texture, optionally stamped with its notation letter (centres only)
  function labelTexture(THREE, color, letter) {
    var s=128, cv=document.createElement('canvas'); cv.width=cv.height=s;
    var g=cv.getContext('2d');
    g.fillStyle = '#'+('000000'+color.toString(16)).slice(-6); g.fillRect(0,0,s,s);
    var cr=(color>>16)&255, cg=(color>>8)&255, cb=color&255;          // luminance → dark text on light faces
    g.fillStyle = (0.299*cr + 0.587*cg + 0.114*cb) > 140 ? '#1a1a1a' : '#ffffff';
    g.font = 'bold 80px -apple-system,Helvetica,Arial,sans-serif';
    g.textAlign='center'; g.textBaseline='middle';
    g.fillText(letter, s/2, s/2+6);
    var t = new THREE.CanvasTexture(cv); if (t.anisotropy!==undefined) t.anisotropy=4;
    return t;
  }

  // ---- premium-cube look: a dark glossy plastic body with rounded, glossy colour tiles inset on each
  // outward face (the authentic stickerless-speedcube look) instead of flat painted box faces. The gaps
  // between tiles read as the black grid; clearcoat gives the wet-plastic sheen. ----
  function roundedRectGeo(THREE, w, r){
    var h=w/2, s=new THREE.Shape();
    s.moveTo(-h+r,-h);
    s.lineTo(h-r,-h);  s.absarc(h-r,-h+r,r,-Math.PI/2,0,false);
    s.lineTo(h,h-r);   s.absarc(h-r,h-r,r,0,Math.PI/2,false);
    s.lineTo(-h+r,h);  s.absarc(-h+r,h-r,r,Math.PI/2,Math.PI,false);
    s.lineTo(-h,-h+r); s.absarc(-h+r,-h+r,r,Math.PI,Math.PI*1.5,false);
    var geo = new THREE.ShapeGeometry(s, 8);
    // ShapeGeometry sets UVs to the raw (x,y) coords (−h..h); remap to 0..1 so the centre-letter texture maps right
    var p=geo.attributes.position, uv=geo.attributes.uv;
    for(var i=0;i<p.count;i++){ uv.setXY(i,(p.getX(i)+h)/w,(p.getY(i)+h)/w); }
    uv.needsUpdate=true;
    return geo;
  }
  var _SHARED=null;                                  // tile geometry + body material shared across all cubies/cubes
  function shared(THREE){
    if(_SHARED) return _SHARED;
    _SHARED={ tile: roundedRectGeo(THREE,0.80,0.115),
              body: new THREE.MeshPhysicalMaterial({color:0x0a0a0a, roughness:0.42, metalness:0.0, clearcoat:0.3, clearcoatRoughness:0.35, envMapIntensity:0.25}) };
    return _SHARED;
  }
  function tileMat(THREE, color, letter){
    // tight glossy glint (low clearcoatRoughness) but LOW broad-spec terms so the saturated colour dominates —
    // otherwise the white specular washes the darkest colours (red→pink, blue→cyan).
    var o={ color: letter?0xffffff:color, roughness:0.32, metalness:0.0, clearcoat:0.35, clearcoatRoughness:0.12, envMapIntensity:0.0 };
    if(letter) o.map = labelTexture(THREE,color,letter);
    return new THREE.MeshPhysicalMaterial(o);
  }
  function makeCubie(THREE, x, y, z, C) {
    var k=shared(THREE), g=new THREE.Group();
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.97,0.97,0.97), k.body));   // glossy black plastic body
    var cX=(y===0&&z===0), cY=(x===0&&z===0), cZ=(x===0&&y===0), off=0.487; // is this the centre of that face?
    function tile(on, color, letter, rx, ry, px, py, pz){
      if(!on) return;                                  // only outward faces get a colour tile
      var m=new THREE.Mesh(k.tile, tileMat(THREE,color,letter));
      m.rotation.set(rx,ry,0); m.position.set(px,py,pz); g.add(m);
    }
    tile(x=== 1, C.R, cX?'R':null, 0,  Math.PI/2,  off,0,0);
    tile(x===-1, C.L, cX?'L':null, 0, -Math.PI/2, -off,0,0);
    tile(y=== 1, C.U, cY?'U':null, -Math.PI/2,0, 0, off,0);
    tile(y===-1, C.D, cY?'D':null,  Math.PI/2,0, 0,-off,0);
    tile(z=== 1, C.F, cZ?'F':null, 0,0,         0,0, off);
    tile(z===-1, C.B, cZ?'B':null, 0,Math.PI,   0,0,-off);
    g.position.set(x,y,z);
    g.userData.p = {x:x,y:y,z:z};
    return g;
  }

  function Cube3D(container, opts) {
    opts = opts || {};
    var THREE = global.THREE;
    if (!THREE) { container.innerHTML = '<p style="padding:1rem;color:#b03a2e">3D engine could not load (no internet?).</p>'; return null; }

    var W = function(){ return container.clientWidth || 320; };
    var H = function(){ return container.clientHeight || 360; };

    var scene = new THREE.Scene();
    var renderer = new THREE.WebGLRenderer({ antialias:true, alpha:true, preserveDrawingBuffer:true });
    renderer.setPixelRatio(Math.min(global.devicePixelRatio||1, 2));
    renderer.setSize(W(), H());
    // NB: keep r128's default linear output (no sRGB encoding, no tone mapping). The lesson palette was
    // authored for it — switching pipelines turns red→pink and blue→cyan, and ACES pastels everything.
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.cursor = 'grab';
    container.appendChild(renderer.domElement);

    var camera = new THREE.PerspectiveCamera(36, W()/H(), 0.1, 100);

    // cinematic 3-point lighting: a bright key, a cool fill, and a rim to pop the silhouette.
    // Kept modest so colour comes from the tiles, not from a flood of white — gloss comes from the key's specular.
    // Restrained: too much total light clamps a saturated colour's bright channel and lifts its dark ones,
    // desaturating it (red→pink, blue→cyan). Keep the sum modest so the tiles stay vivid.
    scene.add(new THREE.AmbientLight(0xffffff, 0.34));
    scene.add(new THREE.HemisphereLight(0xffffff, 0x20202a, 0.18));
    var key = new THREE.DirectionalLight(0xffffff, 0.6);  key.position.set(6,10,8);  scene.add(key);
    var fill = new THREE.DirectionalLight(0xdce6ff, 0.2); fill.position.set(-7,-2,-4); scene.add(fill);
    var rim = new THREE.DirectionalLight(0xffffff, 0.32); rim.position.set(-4,7,-9);  scene.add(rim);

    // a soft DARK procedural environment — just enough for the clearcoat to glint, not a white wash.
    // (A bright env doubles as diffuse IBL and pastels everything; per-material envMapIntensity is kept low too.)
    (function(){
      try {
        var pmrem = new THREE.PMREMGenerator(renderer);
        var cv=document.createElement('canvas'); cv.width=8; cv.height=64;
        var g=cv.getContext('2d'), grd=g.createLinearGradient(0,0,0,64);
        grd.addColorStop(0,'#9aa3ad'); grd.addColorStop(0.5,'#4a4f57'); grd.addColorStop(1,'#15171b');
        g.fillStyle=grd; g.fillRect(0,0,8,64);
        var tex=new THREE.CanvasTexture(cv); tex.mapping=THREE.EquirectangularReflectionMapping;
        if (THREE.sRGBEncoding!==undefined) tex.encoding=THREE.sRGBEncoding;
        var es=new THREE.Scene();
        es.add(new THREE.Mesh(new THREE.SphereGeometry(40,24,16), new THREE.MeshBasicMaterial({map:tex, side:THREE.BackSide})));
        var rt=pmrem.fromScene(es, 0.04);
        scene.environment = rt.texture;
        pmrem.dispose(); tex.dispose();
      } catch(_e){ /* env is a nice-to-have; lights alone still give specular gloss */ }
    })();

    var cubeGroup = new THREE.Group(); scene.add(cubeGroup);
    var pivot = new THREE.Group(); scene.add(pivot);

    var COL = Object.assign({}, FACE, opts.colors || {});   // opts.colors can flip white to the bottom, etc.
    var cubies = [], homes = [];
    for (var x=-1;x<=1;x++) for (var y=-1;y<=1;y++) for (var z=-1;z<=1;z++) {
      if (x===0&&y===0&&z===0) continue;
      var c = makeCubie(THREE, x,y,z, COL);
      cubies.push(c); homes.push({x:x,y:y,z:z}); cubeGroup.add(c);
    }

    // ---- camera TRACKBALL (rotate the view, never the cube — keeps move axes fixed) ----
    // Quaternion arcball: the camera's up-vector follows the rotation, so you can tumble the
    // cube to ANY orientation — including rolling the top face all the way down to the bottom.
    // (A fixed world-up orbit can't do that: world +y always projects to screen-up, so the top
    //  face can never be dragged to the screen-bottom. That was the real bug.)
    var rad = opts.rad || 8.4;
    var viewQ = new THREE.Quaternion();
    var _vd = new THREE.Vector3(), _vu = new THREE.Vector3(), _vr = new THREE.Vector3();
    function initView(){
      var yaw = (opts.az!=null ? opts.az : 0.62);
      var pitch = (opts.pol!=null ? opts.pol : 1.02) - (Math.PI/2);   // camera above the equator (looks down at the top face)
      viewQ.setFromAxisAngle(new THREE.Vector3(0,1,0), yaw)
           .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0), pitch));
    }
    function place(){
      _vd.set(0,0,1).applyQuaternion(viewQ);
      camera.position.copy(_vd).multiplyScalar(rad);
      camera.up.set(0,1,0).applyQuaternion(viewQ);
      camera.lookAt(0,0,0);
      ensureLoop();   // camera moved -> render (drag, resetView)
    }
    initView(); place();
    var DRAG = 0.013;                                  // rad per px — lighter than the old 0.011, so less travel turns the cube
    var dragging=false, lx=0, ly=0, el=renderer.domElement;
    var spinAxis=new THREE.Vector3(0,1,0), spinVel=0;  // inertial fling: world axis + angular speed (rad/ms), decays after release
    var _qd=new THREE.Quaternion(), lastT=0;
    el.addEventListener('pointerdown', function(e){ dragging=true; spinVel=0; lx=e.clientX; ly=e.clientY; lastT=(e.timeStamp||performance.now()); try{el.setPointerCapture(e.pointerId);}catch(_){} el.style.cursor='grabbing'; });
    el.addEventListener('pointermove', function(e){
      if(!dragging) return;
      var dx=(e.clientX-lx), dy=(e.clientY-ly);
      var now=(e.timeStamp||performance.now()), dt=Math.max(8, now-lastT); lastT=now;
      _vu.set(0,1,0).applyQuaternion(viewQ);          // current screen-up axis (world space)
      _vr.set(1,0,0).applyQuaternion(viewQ);          // current screen-right axis (world space)
      var qYaw   = new THREE.Quaternion().setFromAxisAngle(_vu, -dx*DRAG);   // drag L/R spins around
      var qPitch = new THREE.Quaternion().setFromAxisAngle(_vr, -dy*DRAG);   // drag up/down tumbles over the top/bottom
      _qd.copy(qYaw).multiply(qPitch);                // combined world-space delta this move
      viewQ.premultiply(_qd).normalize();
      // remember this delta as an angular velocity so a flick keeps the cube gliding after release
      if(_qd.w<0){ _qd.x=-_qd.x; _qd.y=-_qd.y; _qd.z=-_qd.z; _qd.w=-_qd.w; }
      var s=Math.sqrt(_qd.x*_qd.x+_qd.y*_qd.y+_qd.z*_qd.z);
      if(s>1e-6){ spinAxis.set(_qd.x/s,_qd.y/s,_qd.z/s); spinVel=Math.min(2*Math.atan2(s,_qd.w)/dt, 0.02); }
      lx=e.clientX; ly=e.clientY; place();
    });
    function endDrag(e){
      if(!dragging) return;
      dragging=false; el.style.cursor='grab';
      var idle=((e&&e.timeStamp)||performance.now())-lastT;        // paused before letting go? don't fling
      if(idle>90 || spinVel<0.0007) spinVel=0; else ensureLoop();  // otherwise let inertia coast in the tick loop
    }
    el.addEventListener('pointerup', endDrag); el.addEventListener('pointercancel', endDrag); el.addEventListener('pointerleave', endDrag);

    // ---- turn sound (procedural Web Audio — a short filtered-noise "clack", no files) ----
    var soundOn = (opts.sound !== false), _ctx = null, speed = opts.speed || 320;
    var moveCb = opts.onMove || null, idleCb = opts.onIdle || null;   // progress hooks
    function actx(){
      if (_ctx){ if (_ctx.state==='suspended') _ctx.resume(); return _ctx; }
      try { _ctx = new (global.AudioContext||global.webkitAudioContext)(); } catch(e){ _ctx=null; }
      return _ctx;
    }
    // Mobile unlock: iOS/Android start the AudioContext "suspended" and only let it resume inside a real
    // user gesture; resume() is async, so the very first tap would schedule its clicks against a still-
    // suspended context and drop them (→ "no sound on mobile"). Warm the context on the first interaction
    // anywhere on the page by resuming it and playing one silent sample, so by the time a move plays the
    // context is already running. One-shot: the listeners remove themselves.
    (function installAudioUnlock(){
      var done=false;
      function unlock(){
        if (done) return; done=true;
        var ctx=actx();
        if (ctx){
          if (ctx.state==='suspended') ctx.resume();
          try { var b=ctx.createBufferSource(); b.buffer=ctx.createBuffer(1,1,ctx.sampleRate);
                b.connect(ctx.destination); b.start(0); } catch(_){}
        }
        global.removeEventListener('pointerdown', unlock, true);
        global.removeEventListener('touchend', unlock, true);
        global.removeEventListener('keydown', unlock, true);
      }
      global.addEventListener('pointerdown', unlock, true);
      global.addEventListener('touchend', unlock, true);   // iOS Safari prefers touchend for unlock
      global.addEventListener('keydown', unlock, true);
    })();
    // A real layer turn isn't one tick — it's a quick RATCHET: the cubies in the moving layer click past
    // their alignment points in rapid succession. So emit ~3 bright clicks per quarter-turn (6 for a 180°),
    // tightly spaced so they read as one continuous "brrt", with the last one a touch firmer as the layer
    // seats into the detent. Clicks are short bright noise transients (mechanical-keyboard timbre).
    function playClack(turns){
      if (!soundOn) return;
      var ctx = actx(); if (!ctx) return;
      turns = turns || 1;
      var t0 = ctx.currentTime;
      var clicks = 3*turns, gap = 0.034;                  // ~34ms apart = a continuous ratchet, not a clock tick
      var windowS = (speed*turns)/1000;                   // the actual animation length
      var span = Math.min((clicks-1)*gap, windowS*0.8);   // don't let the ratchet outlast a very fast flick
      var step = clicks>1 ? span/(clicks-1) : 0;
      function clk(when, freq, gain, decay){              // one short bright click
        var dur=0.013, n=Math.max(1,Math.floor(ctx.sampleRate*dur));
        var buf=ctx.createBuffer(1,n,ctx.sampleRate), d=buf.getChannelData(0);
        for (var i=0;i<n;i++){ var t=i/n; d[i]=(Math.random()*2-1)*Math.pow(1-t,decay); }
        var src=ctx.createBufferSource(); src.buffer=buf;
        var f=ctx.createBiquadFilter(); f.type='highpass'; f.frequency.value=freq; f.Q.value=0.7;
        var g=ctx.createGain(); g.gain.value=gain;
        src.connect(f); f.connect(g); g.connect(ctx.destination);
        src.start(Math.max(ctx.currentTime, when));
      }
      for (var i=0;i<clicks;i++){
        var when = t0 + i*step + (Math.random()-0.5)*0.009;          // ±4.5ms jitter so cubies sound distinct
        var last = (i===clicks-1);
        clk(when, 2500+Math.random()*1000, last?0.22:0.15, last?4.5:6.5); // last click = the seat: louder, rounder
      }
    }

    // ---- move queue + animation ----
    // Render-on-demand: the loop runs while a move animates, a drag happens, or the queue is non-empty,
    // then pauses when idle. This stops three idle cubes from pegging the CPU at 60fps each, and lets
    // the page go quiescent so headless screenshot capture gets a stable frame.
    var queue=[], anim=null, running=false;
    function ensureLoop(){ if(!running){ running=true; requestAnimationFrame(tick); } }
    function pump(){ if(anim||!queue.length) return; ensureLoop(); start(queue.shift()); }
    function selectLayer(axis, layer){ return cubies.filter(function(c){ return c.userData.p[axis]===layer; }); }

    function start(token){
      token = normalize(token);
      var f = token.charAt(0), base = MOVES[f];
      if(!base){ pump(); return; }
      var turns = token.indexOf('2')>=0 ? 2 : 1;
      playClack(turns);
      if (moveCb) moveCb(token);
      var sign = (token.indexOf("'")>=0) ? -base.dir : base.dir;
      pivot.rotation.set(0,0,0); pivot.updateMatrixWorld(true);
      var grp = selectLayer(base.axis, base.layer);
      grp.forEach(function(c){ pivot.attach(c); });
      anim = { base:base, grp:grp, sign:sign, turns:turns,
               total: sign*(Math.PI/2)*turns, dur: speed*turns, t0:performance.now() };
    }
    function finish(){
      anim.grp.forEach(function(c){
        cubeGroup.attach(c);
        var p=c.userData.p, i;
        for (i=0;i<anim.turns;i++) p = rotInt(p, anim.base.axis, anim.sign);
        c.userData.p = p; c.position.set(p.x,p.y,p.z);
      });
      pivot.rotation.set(0,0,0); anim=null; pump();
      if (idleCb && !anim && !queue.length) idleCb();   // queue drained
    }
    var tickT=0;
    function tick(now){
      if (anim){
        var t = Math.min(1,(now-anim.t0)/anim.dur);
        // easeOutBack: quick, light start, then a small overshoot that settles like a magnet snapping into the detent
        var b=0.94, e = 1 + (b+1)*Math.pow(t-1,3) + b*Math.pow(t-1,2);
        pivot.rotation[anim.base.axis] = anim.total*e;
        if (t>=1){ pivot.rotation[anim.base.axis] = anim.total; finish(); }   // land exactly on target
      }
      if (spinVel>0 && !dragging){                      // inertial fling — coast and decay after the user lets go
        var sdt = tickT ? Math.min(40, now-tickT) : 16;
        viewQ.premultiply(new THREE.Quaternion().setFromAxisAngle(spinAxis, spinVel*sdt)).normalize();
        place();
        spinVel *= Math.pow(0.9, sdt/16);               // frame-rate-independent friction
        if (spinVel < 0.0006) spinVel = 0;
      }
      tickT = now;
      renderer.render(scene,camera);
      // __forceRender is a frame COUNTDOWN used only by the headless screenshot harness: an isolated idle
      // rAF never fires there, so the harness sets a small count to burst a few frames into the preserved
      // buffer, then the loop auto-stops so the renderer thread is idle when toDataURL reads it. In real
      // browsers it's unset, so idle cubes stop at 0% CPU.
      if (anim || queue.length || (spinVel>0 && !dragging)) requestAnimationFrame(tick);
      else if (global.__forceRender > 0) { global.__forceRender--; requestAnimationFrame(tick); }
      else { running=false; tickT=0; }
    }
    ensureLoop();

    function resize(){ renderer.setSize(W(),H()); camera.aspect=W()/H(); camera.updateProjectionMatrix(); ensureLoop(); }
    if (global.ResizeObserver) new ResizeObserver(resize).observe(container);
    global.addEventListener('resize', resize);

    // instantly apply one move (no animation) — used to SET UP a demo state with no scramble-blur
    function applyInstant(token){
      token = normalize(token);
      var f = token.charAt(0), base = MOVES[f]; if(!base) return;
      var turns = token.indexOf('2')>=0 ? 2 : 1;
      var sign = (token.indexOf("'")>=0) ? -base.dir : base.dir;
      var axisVec = base.axis==='x' ? new THREE.Vector3(1,0,0) : base.axis==='y' ? new THREE.Vector3(0,1,0) : new THREE.Vector3(0,0,1);
      var q = new THREE.Quaternion().setFromAxisAngle(axisVec, sign*(Math.PI/2)*turns);
      selectLayer(base.axis, base.layer).forEach(function(c){
        c.quaternion.premultiply(q);
        var p=c.userData.p, i; for(i=0;i<turns;i++) p=rotInt(p, base.axis, sign);
        c.userData.p=p; c.position.set(p.x,p.y,p.z);
      });
    }
    function doReset(){
      queue=[]; anim=null; pivot.rotation.set(0,0,0);
      cubies.forEach(function(c,i){
        cubeGroup.attach(c);
        c.userData.p={x:homes[i].x,y:homes[i].y,z:homes[i].z};
        c.position.set(homes[i].x,homes[i].y,homes[i].z);
        c.quaternion.identity();
      });
      ensureLoop();
    }

    var POOL=['R','L','U','D','F','B'];
    var api = {
      move: function(t){ queue.push(normalize(t)); pump(); },
      sequence: function(a){ a.forEach(function(t){ queue.push(normalize(t)); }); pump(); },
      reset: function(){ doReset(); },
      // jump instantly to "solved then these moves applied" — no animation, no blur
      snap: function(moves){ doReset(); (moves||[]).forEach(applyInstant); },
      scramble: function(n){
        n=n||18; var seq=[], prev='';
        for(var i=0;i<n;i++){ var f; do{ f=POOL[Math.floor(Math.random()*6)]; }while(f===prev); prev=f;
          seq.push(f+["","'","2"][Math.floor(Math.random()*3)]); }
        this.sequence(seq); return seq;
      },
      bindKeys: function(){
        global.addEventListener('keydown', function(e){
          if (e.metaKey||e.ctrlKey||e.altKey) return;             // leave Cmd+R / Ctrl+R reload alone
          var tag=(e.target&&e.target.tagName)||''; if (tag==='INPUT'||tag==='TEXTAREA') return;
          var k=(e.key||'').toLowerCase();
          if (k.length===1 && 'rludfb'.indexOf(k)>=0){
            queue.push(k.toUpperCase() + (e.shiftKey ? "'" : "")); pump(); e.preventDefault();
          }
        });
      },
      resetView: function(){ initView(); place(); },
      toggleSound: function(){ soundOn=!soundOn; if(soundOn) actx(); return soundOn; },
      setSpeed: function(ms){ speed = Math.max(40, Math.min(1500, ms)); return speed; },
      isBusy: function(){ return !!anim || queue.length>0; },
      // synchronous one-off render — lets the headless screenshot harness populate the preserved buffer
      // without relying on requestAnimationFrame (which doesn't fire when idle in headless Chromium).
      renderOnce: function(){ renderer.render(scene,camera); }
    };
    try { (global.__cube3d = global.__cube3d || {})[container.id || ('cube'+cubies.length)] = api; } catch(_e){}
    return api;
  }

  global.Cube3D = Cube3D;

  // ---- shared ←/→ keyboard navigation for the lessons' guided steppers ----
  // Routes Left/Right arrows to the Back/Next button of whichever demo is most in view, so a learner can
  // step through a demo without the mouse. On multi-demo pages the arrows act on the cube nearest the
  // viewport centre. Lesson scripts opt in with: Cube3DNav.register(host, backBtn, nextBtn).
  var _steppers = null;
  function registerStepperNav(host, backBtn, nextBtn){
    if (nextBtn) nextBtn.title = 'Next turn (→ arrow key)';
    if (backBtn) backBtn.title = 'Back (← arrow key)';
    var trainer = host && host.parentNode;
    if (trainer && !trainer.__navHint){
      trainer.__navHint = true;
      var h = document.createElement('p'); h.className = 'hint'; h.style.marginTop = '.5rem';
      h.innerHTML = 'keyboard: <strong>&larr;</strong> back &nbsp;&middot;&nbsp; <strong>&rarr;</strong> next';
      trainer.appendChild(h);
    }
    if (!_steppers){
      _steppers = [];
      global.addEventListener('keydown', function(e){
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        var tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;  // let the speed slider use arrows
        var vh = global.innerHeight || 0, mid = vh / 2, best = null, bd = Infinity;
        _steppers.forEach(function(s){
          var r = s.host.getBoundingClientRect();
          if (r.bottom < 0 || r.top > vh) return;            // ignore off-screen demos
          var d = Math.abs((r.top + r.bottom) / 2 - mid);
          if (d < bd){ bd = d; best = s; }
        });
        if (!best) return;                                    // no demo on screen -> do nothing
        var btn = e.key === 'ArrowRight' ? best.next : best.back;
        if (btn && !btn.disabled) btn.click();
        e.preventDefault();
      });
    }
    _steppers.push({ host: host, back: backBtn, next: nextBtn });
  }
  global.Cube3DNav = { register: registerStepperNav };

  // ---- shared "test it yourself" playground panel, attachable to any demo cube ----
  // Turns a guided demo into a free-play cube: injects a move keypad (R/R' … B/B') + Scramble + Solved,
  // and routes letter-key moves (r l u d f b, Shift = prime) to whichever attached cube is nearest the
  // viewport centre — so keys work on multi-demo pages without every cube reacting at once.
  var _pg = null;
  function attachPlayground(host, cube){
    var trainer = host && host.parentNode; if (!trainer || !cube || trainer.__pg) return;
    trainer.__pg = true;
    var wrap = document.createElement('div');
    wrap.style.cssText = 'margin:.8rem 0 0;padding:.7rem .6rem .2rem;border-top:1px dashed #d9d4c7;';
    var lab = document.createElement('p');
    lab.style.cssText = 'text-align:center;margin:0 0 .5rem;font:600 .8rem -apple-system,BlinkMacSystemFont,sans-serif;color:#6b6b6b;';
    lab.innerHTML = '🎮 Test it yourself — tap a move, or press <b>R L U D F B</b> (hold Shift for ′)';
    wrap.appendChild(lab);
    var pad = document.createElement('div');
    pad.style.cssText = 'display:flex;flex-wrap:wrap;gap:.3rem;justify-content:center;';
    ['R','L','U','D','F','B'].forEach(function(f){
      [f, f+"'"].forEach(function(tok){
        var b = document.createElement('button'); b.type='button'; b.textContent = tok;
        b.style.cssText = 'font:700 .9rem ui-monospace,Menlo,monospace;min-width:2.4em;padding:.34rem .2rem;cursor:pointer;border-radius:6px;border:1px solid #2a2a2a;color:#fff;'
          + (tok.indexOf("'")>=0 ? 'background:#6b4a45;' : 'background:#1a1a1a;');
        b.addEventListener('click', function(){ cube.move(tok); });
        pad.appendChild(b);
      });
    });
    wrap.appendChild(pad);
    var row = document.createElement('div');
    row.style.cssText = 'display:flex;flex-wrap:wrap;gap:.4rem;justify-content:center;margin:.55rem 0 0;';
    function util(txt, fn){ var b=document.createElement('button'); b.type='button'; b.textContent=txt; b.className='u'; b.addEventListener('click', fn); row.appendChild(b); }
    util('🎲 Scramble', function(){ cube.scramble(12); });
    util('✓ Solved',        function(){ cube.reset(); });
    wrap.appendChild(row);
    trainer.appendChild(wrap);
    if (!_pg){
      _pg = [];
      global.addEventListener('keydown', function(e){
        if (e.metaKey||e.ctrlKey||e.altKey) return;
        var tag=(e.target&&e.target.tagName)||''; if (tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT') return;
        var k=(e.key||'').toLowerCase(); if (k.length!==1 || 'rludfb'.indexOf(k)<0) return;
        var vh=global.innerHeight||0, mid=vh/2, best=null, bd=Infinity;
        _pg.forEach(function(s){ var r=s.host.getBoundingClientRect(); if (r.bottom<0||r.top>vh) return;
          var d=Math.abs((r.top+r.bottom)/2-mid); if (d<bd){ bd=d; best=s; } });
        if (!best) return;
        best.cube.move(k.toUpperCase() + (e.shiftKey ? "'" : ""));
        e.preventDefault();
      });
    }
    _pg.push({ host: host, cube: cube });
  }
  global.Cube3DPlayground = { attach: attachPlayground };
})(window);
