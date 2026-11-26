/* ───────── deck engine: scale · navigation · spring entrances · WebGL ───────── */
(() => {
const stage = document.getElementById('stage');
const slides = [...document.querySelectorAll('.slide')];
const N = slides.length;
const EXPO = 'cubic-bezier(.16,1,.3,1)';
let cur = -1, busy = false, overview = false;

/* ── fit 1920×1080 into the window ── */
function fit() {
  if (overview) return layoutOverview();
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  stage.style.transform = `translate(-50%,-50%) scale(${s})`;
}
addEventListener('resize', fit); fit();

/* ── spring physics → CSS linear() easing ── */
let linearOK = true;
try { document.createElement('div').animate([{opacity:0},{opacity:1}], {duration:1, easing:'linear(0, 0.5, 1)'}); } catch(e) { linearOK = false; }
function spring(k, c, m = 1) {
  let x = 0, v = 0, t = 0; const dt = 1/240, pts = [0];
  while (t < 4) {
    const a = (-k * (x - 1) - c * v) / m; v += a * dt; x += v * dt; t += dt;
    pts.push(x);
    if (t > .25 && Math.abs(x - 1) < .001 && Math.abs(v) < .02) break;
  }
  const step = Math.max(1, Math.floor(pts.length / 70));
  const s = pts.filter((_, i) => i % step === 0); s.push(1);
  return { easing: linearOK ? `linear(${s.map(n => n.toFixed(4)).join(',')})` : 'cubic-bezier(.34,1.56,.64,1)', duration: Math.round(t * 1000) };
}
const SP = { pop: spring(260, 15), drop: spring(150, 12), stamp: spring(420, 17), soft: spring(120, 16), baby: spring(90, 11) };

/* ── split text into characters for staggered reveals ── */
document.querySelectorAll('[data-a="chars"]').forEach(el => {
  const walk = node => {
    [...node.childNodes].forEach(n => {
      if (n.nodeType === 3) {
        const frag = document.createDocumentFragment();
        [...n.textContent].forEach(c => { const s = document.createElement('span'); s.className = 'ch'; s.textContent = c; frag.appendChild(s); });
        n.replaceWith(frag);
      } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
    });
  };
  walk(el);
});

/* ── sound: BGM file + sound effects synthesized live with Web Audio ── */
const snd = (() => {
  const bgm = new Audio('assets/bgm.mp3'); bgm.loop = true; bgm.preload = 'auto'; bgm.volume = 0;
  let ctx = null, master = null, on = localStorage.getItem('jy-sound') !== 'off', started = false, last = {};
  const timers = new Set();
  const btn = document.getElementById('sound');
  const paint = () => { btn.classList.toggle('off', !on); btn.querySelector('span').textContent = on ? (started ? '소리 켜짐' : '눌러서 소리 켜기') : '소리 꺼짐'; };
  let fadeId = 0;
  function fadeBgm(to, ms = 1600) {
    const id = ++fadeId, from = bgm.volume, t0 = performance.now();
    const step = () => {
      if (id !== fadeId) return;                       // a newer fade took over
      const p = Math.min(1, (performance.now() - t0) / ms);
      bgm.volume = Math.max(0, Math.min(1, from + (to - from) * p * p * (3 - 2 * p)));
      if (p < 1) setTimeout(step, 30); else if (to === 0) bgm.pause();
    };
    step();
  }
  function unlock() {
    if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = .55; master.connect(ctx.destination); }
    if (ctx.state === 'suspended') ctx.resume();
    if (on && !started) { started = true; bgm.play().then(() => { fadeBgm(.34, 2400); if (cur === 0) setTimeout(() => ok() && S.chime(), 120); }).catch(() => { started = false; paint(); }); }
    paint();
  }
  function toggle() {
    on = !on; localStorage.setItem('jy-sound', on ? 'on' : 'off');
    if (on) { started = false; unlock(); } else { fadeBgm(0, 500); timers.forEach(clearTimeout); timers.clear(); }
    paint();
  }
  const ok = () => on && ctx && ctx.state === 'running';
  const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  let noiseBuf = null;
  const noise = () => { if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } const s = ctx.createBufferSource(); s.buffer = noiseBuf; return s; };
  const tone = (type, f0, f1, t, a, peak, d, out = master) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + a + d * .6); env(g, t, a, peak, d); o.connect(g).connect(out); o.start(t); o.stop(t + a + d + .05); };
  const S = {
    whoosh(dir = 1) { const t = ctx.currentTime, n = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      f.type = 'bandpass'; f.Q.value = 1.1; f.frequency.setValueAtTime(dir > 0 ? 350 : 2600, t); f.frequency.exponentialRampToValueAtTime(dir > 0 ? 2600 : 350, t + .42);
      env(g, t, .16, .32, .38); n.connect(f).connect(g); if (p) { p.pan.setValueAtTime(-.6 * dir, t); p.pan.linearRampToValueAtTime(.6 * dir, t + .5); g.connect(p).connect(master); } else g.connect(master); n.start(t); n.stop(t + .6); },
    pop() { const t = ctx.currentTime, k = .85 + Math.random() * .4; tone('sine', 820 * k, 260 * k, t, .004, .30, .11); tone('triangle', 1640 * k, 900 * k, t, .002, .05, .05); },
    bubble() { const t = ctx.currentTime, k = .9 + Math.random() * .3; tone('sine', 380 * k, 1150 * k, t, .006, .22, .14); },
    drop() { const t = ctx.currentTime, n = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'lowpass'; f.frequency.value = 1700; env(g, t, .003, .26, .09); n.connect(f).connect(g).connect(master); n.start(t); n.stop(t + .15); tone('sine', 190, 70, t, .003, .30, .14); },
    stamp() { const t = ctx.currentTime, n = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      tone('sine', 150, 42, t, .002, .75, .26); f.type = 'lowpass'; f.frequency.value = 900; env(g, t, .001, .4, .07); n.connect(f).connect(g).connect(master); n.start(t); n.stop(t + .12); },
    chime() { const t = ctx.currentTime; [1046.5, 1318.5, 1568, 2093].forEach((fq, i) => { [1, 2.76, 5.4].forEach((m, j) => tone('sine', fq * m, 0, t + i * .085, .003, [.16, .05, .02][j], 1.1 - j * .3)); }); },
    sparkle() { const t = ctx.currentTime; for (let i = 0; i < 5; i++) tone('sine', 2400 + Math.random() * 2200, 0, t + i * .045, .002, .05, .35); },
    rise() { const t = ctx.currentTime; tone('sine', 220, 660, t, .02, .16, .42); tone('triangle', 440, 1320, t + .03, .02, .05, .38); },
    tick() { const t = ctx.currentTime; tone('square', 2200, 0, t, .001, .025, .025); },
    ding() { const t = ctx.currentTime; tone('sine', 1760, 0, t, .002, .14, .7); tone('sine', 2637, 0, t + .002, .002, .05, .5); },
    scratch() { const t = ctx.currentTime, n = noise(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass'; f.frequency.value = 3800; f.Q.value = 2.5; env(g, t, .04, .05, .32); n.connect(f).connect(g).connect(master); n.start(t); n.stop(t + .4); },
  };
  function fx(name, delay = 0, arg) {
    if (!on) return;
    const id = setTimeout(() => { timers.delete(id); if (!ok()) return;
      const now = performance.now(); if (now - (last[name] || 0) < 55) return; last[name] = now;
      S[name](arg); }, delay);
    timers.add(id);
  }
  function cancel() { timers.forEach(clearTimeout); timers.clear(); }
  btn.addEventListener('click', e => { e.stopPropagation(); if (!started && on) unlock(); else toggle(); });
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, e => { if (!(e.target.closest && e.target.closest('#sound'))) unlock(); }, { passive: true }));
  paint();
  window.deckSound = { state: () => ({ on, ctx: ctx && ctx.state, playing: !bgm.paused, volume: +bgm.volume.toFixed(2), time: +bgm.currentTime.toFixed(1) }) };
  return { fx, cancel, toggle };
})();
const SFX_OF = { pop: 'pop', stamp: 'stamp', drop: 'drop', babyrise: 'rise', draw: 'scratch', zoom: null, chars: null };

/* ── entrance presets ── */
function play(el, base = 0) {
  const a = el.dataset.a, d = (+el.dataset.d || 0) + base, list = [];
  const sfxName = el.dataset.sfx || SFX_OF[a];
  if (sfxName && el.dataset.sfx !== 'none') snd.fx(sfxName, d + (a === 'drop' ? 260 : a === 'stamp' ? 120 : 0));
  const dur = +(el.style.getPropertyValue('--dur') || 0);
  const anim = (target, k, o) => list.push(target.animate(k, Object.assign({ fill: 'both', delay: d }, o)));
  switch (a) {
    case 'fade': anim(el, [{opacity:0},{opacity:1}], {duration: 900, easing:'ease-out'}); break;
    case 'rise': anim(el, [{opacity:0, transform:'translateY(64px)', filter:'blur(10px)'},{opacity:1, transform:'none', filter:'blur(0px)'}], {duration:1100, easing:EXPO}); break;
    case 'left': anim(el, [{opacity:0, transform:'translateX(-70px)', filter:'blur(8px)'},{opacity:1, transform:'none', filter:'blur(0px)'}], {duration:1000, easing:EXPO}); break;
    case 'right': anim(el, [{opacity:0, transform:'translateX(70px)', filter:'blur(8px)'},{opacity:1, transform:'none', filter:'blur(0px)'}], {duration:1000, easing:EXPO}); break;
    case 'mask': anim(el, [{opacity:1, clipPath:'inset(0 -20% 100% -5%)', transform:'translateY(50px)'},{opacity:1, clipPath:'inset(-20% -20% -20% -5%)', transform:'none'}], {duration:1200, easing:EXPO}); break;
    case 'zoom': anim(el, [{opacity:0, transform:'scale(1.14)', filter:'blur(8px)'},{opacity:1, transform:'scale(1)', filter:'blur(0px)'}], {duration:1700, easing:EXPO}); break;
    case 'pop': anim(el, [{opacity:0, transform:'scale(.35)'},{opacity:1, transform:'scale(1)'}], SP.pop); break;
    case 'stamp': anim(el, [{opacity:0, transform:'scale(2.6)'},{opacity:1, transform:'scale(1)'}], SP.stamp); break;
    case 'drop': anim(el, [{opacity:1, transform:'translateY(-1100px) rotate(-8deg)'},{opacity:1, transform:'none'}], SP.drop); break;
    case 'babyrise': anim(el, [{opacity:1, transform:'translateY(105%)'},{opacity:1, transform:'none'}], SP.baby); break;
    case 'grow': anim(el, [{opacity:1, transform:'scaleX(0)'},{opacity:1, transform:'scaleX(1)'}], {duration: dur || 900, easing:EXPO}); break;
    case 'draw': {
      const len = el.getTotalLength ? el.getTotalLength() : 1000;
      el.style.strokeDasharray = `${len} ${len}`;
      anim(el, [{opacity:1, strokeDashoffset:len},{opacity:1, strokeDashoffset:0}], {duration: dur || 1100, easing:'cubic-bezier(.65,0,.35,1)'});
      break;
    }
    case 'chars': {
      anim(el, [{opacity:1},{opacity:1}], {duration:1});
      const st = +el.dataset.st || 40;
      el.querySelectorAll('.ch').forEach((c, i) => list.push(c.animate(
        [{opacity:0, transform:'translateY(.45em) scale(.8)', filter:'blur(6px)'},{opacity:1, transform:'none', filter:'blur(0px)'}],
        Object.assign({}, SP.soft, {fill:'both', delay: d + i * st}))));
      break;
    }
  }
  return list;
}
function countUp(el, delay) {
  const to = +el.dataset.count, t0 = performance.now() + delay, dur = 1600;
  const fmt = n => n.toLocaleString('ko-KR');
  el.textContent = '0';
  const tick = now => {
    const p = Math.min(1, Math.max(0, (now - t0) / dur));
    el.textContent = fmt(Math.round(to * (1 - Math.pow(1 - p, 4))));
    if (p < 1 && el.isConnected && el._run) requestAnimationFrame(tick);
    else if (p >= 1 && el._run && el.hasAttribute('data-ding')) snd.fx('ding');
  };
  el._run = true; requestAnimationFrame(tick);
}

const running = new Map();
function enter(slide) {
  const anims = [];
  slide.querySelectorAll('[data-a]').forEach(el => anims.push(...play(el, 350)));
  slide.querySelectorAll('[data-count]').forEach(el => {
    const host = el.closest('[data-a]');
    countUp(el, 350 + (host ? +host.dataset.d || 0 : 0) + 150);
  });
  slide.querySelectorAll('circle[data-seg]').forEach(c => {
    const p = +c.dataset.seg - .6;
    c.style.strokeDashoffset = -(+c.dataset.off);
    anims.push(c.animate([{strokeDasharray:'0 100'},{strokeDasharray:`${p} ${100 - p}`}], {duration:1100, delay: 350 + (+c.dataset.d), easing:EXPO, fill:'both'}));
  });
  slide.querySelectorAll('.kb').forEach(k => { k.style.animation = 'none'; k.offsetWidth; k.style.animation = ''; });
  running.set(slide, anims);
  scenes.forEach(s => s.slide === slide && s.start());
  if (slide.querySelector('#bokeh')) bokeh.start();
}
function leave(slide) {
  (running.get(slide) || []).forEach(a => a.cancel());
  slide.querySelectorAll('[data-count]').forEach(el => el._run = false);
  scenes.forEach(s => s.slide === slide && s.stop());
  if (slide.querySelector('#bokeh')) bokeh.stop();
}

/* ── navigation with zoom-through dissolve ── */
function go(n, instant) {
  n = Math.max(0, Math.min(N - 1, n));
  if (n === cur || busy) return;
  const dir = n > cur ? 1 : -1, from = slides[cur], to = slides[n];
  cur = n;
  history.replaceState(null, '', '#' + (n + 1));
  document.getElementById('progress').style.width = ((n + 1) / N * 100) + '%';
  document.getElementById('counter').innerHTML = `<b>${String(n + 1).padStart(2, '0')}</b>/ ${String(N).padStart(2, '0')}`;
  stage.classList.toggle('on-dark', to.classList.contains('dark'));
  updateNotes();
  snd.cancel();
  to.classList.add('active');
  if (!from || instant) { if (from) { from.classList.remove('active'); leave(from); } enter(to); return; }
  busy = true;
  from.classList.remove('active'); from.classList.add('leaving');
  from.animate([{opacity:1, transform:'scale(1)', filter:'blur(0px)'},{opacity:0, transform:`scale(${dir > 0 ? .93 : 1.07})`, filter:'blur(14px)'}],
    {duration:650, easing:'cubic-bezier(.7,0,.84,0)', fill:'forwards'}).onfinish = e => { from.classList.remove('leaving'); e.target.cancel(); leave(from); };
  to.animate([{opacity:0, transform:`scale(${dir > 0 ? 1.08 : .94})`, filter:'blur(16px)'},{opacity:1, transform:'scale(1)', filter:'blur(0px)'}],
    {duration:1050, delay:180, easing:EXPO, fill:'backwards'});
  enter(to);
  snd.fx('whoosh', 0, dir);
  setTimeout(() => busy = false, 450);
}

addEventListener('keydown', e => {
  if (e.key === 'o' || e.key === 'O' || (e.key === 'Escape' && overview)) return toggleOverview();
  if (overview) return;
  if (['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(e.key)) { e.preventDefault(); go(cur + 1); }
  else if (['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(e.key)) { e.preventDefault(); go(cur - 1); }
  else if (e.key === 'Home') go(0); else if (e.key === 'End') go(N - 1);
  else if (e.key === 'f' || e.key === 'F') { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); }
  else if (e.key === 'n' || e.key === 'N') { notesOn = !notesOn; updateNotes(); }
  else if (e.key === 'm' || e.key === 'M') snd.toggle();
  hideHelp();
});
stage.addEventListener('click', e => {
  if (overview) { const s = e.target.closest('.slide'); if (s) toggleOverview(slides.indexOf(s)); return; }
  if (e.target.closest('a,button,.tile,.hit,circle[data-seg]')) return;
  const r = stage.getBoundingClientRect();
  go(e.clientX < r.left + r.width * .3 ? cur - 1 : cur + 1); hideHelp();
});
let tx = null;
addEventListener('touchstart', e => tx = e.touches[0].clientX, {passive:true});
addEventListener('touchend', e => { if (tx == null) return; const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 50) go(cur + (dx < 0 ? 1 : -1)); tx = null; });

/* ── overview grid ── */
function layoutOverview() {
  const s = Math.min(innerWidth / 1920, innerHeight / 1080);
  stage.style.transform = `translate(-50%,-50%) scale(${s})`;
  const cols = 4, sc = .215, gw = 1920 * sc, gh = 1080 * sc, gap = 28;
  const rows = Math.ceil(N / cols), W = cols * gw + (cols - 1) * gap, H = rows * gh + (rows - 1) * gap;
  slides.forEach((sl, i) => {
    const x = (1920 - W) / 2 + (i % cols) * (gw + gap), y = (1080 - H) / 2 + Math.floor(i / cols) * (gh + gap);
    sl.style.transformOrigin = '0 0'; sl.style.transform = `translate(${x}px,${y}px) scale(${sc})`;
  });
}
function toggleOverview(target) {
  overview = !overview;
  stage.classList.toggle('overview', overview);
  if (overview) { slides.forEach(s => s.getAnimations({subtree:true}).forEach(a => a.cancel())); layoutOverview(); }
  else {
    slides.forEach(s => { s.style.transform = ''; s.style.transformOrigin = ''; });
    fit();
    const n = typeof target === 'number' ? target : cur;
    if (slides[cur]) { slides[cur].classList.remove('active'); leave(slides[cur]); }
    cur = -1; busy = false; go(n, true);
  }
}

/* ── speaker notes / help ── */
let notesOn = false;
const notesEl = document.getElementById('notes');
function updateNotes() { notesEl.classList.toggle('on', notesOn); if (notesOn && slides[cur]) notesEl.innerHTML = `<b>${cur + 1}/${N}</b>${slides[cur].dataset.notes || ''}`; }
const helpEl = document.getElementById('help');
function hideHelp() { helpEl.style.opacity = 0; }
setTimeout(hideHelp, 6000);

/* ── film grain (generated once) ── */
(() => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), im = g.createImageData(256, 256);
  for (let i = 0; i < im.data.length; i += 4) { const v = Math.random() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0);
  document.getElementById('grain').style.backgroundImage = `url(${c.toDataURL()})`;
})();

/* ── cover mouse parallax ── */
const cover = slides[0];
stage.addEventListener('mousemove', e => {
  if (cur !== 0 || overview) return;
  const r = stage.getBoundingClientRect();
  const mx = (e.clientX - r.left) / r.width - .5, my = (e.clientY - r.top) / r.height - .5;
  cover.querySelectorAll('.par').forEach(p => { const d = +p.dataset.depth; p.style.transform = `translate(${mx * d}px,${my * d * .6}px)`; });
});
stage.addEventListener('mousemove', e => {
  const r = stage.getBoundingClientRect();
  const mx = (e.clientX - r.left) / r.width - .5, my = (e.clientY - r.top) / r.height - .5;
  scenes.forEach(s => s.mouse(mx, my));
});

/* ── WebGL helpers ── */
function gl2(canvas) {
  const gl = canvas.getContext('webgl', {premultipliedAlpha:false, antialias:false});
  if (!gl) return null;
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
  return gl;
}
function program(gl, fs) {
  const vs = 'attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;v.y=1.-v.y;gl_Position=vec4(p,0.,1.);}';
  const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(sh)); return sh; };
  const pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, 'precision highp float;' + fs)); gl.linkProgram(pr); gl.useProgram(pr);
  const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  return pr;
}
function texture(gl, img, unit) {
  const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); return t;
}
const loadImg = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; });

/* ── GLSL bokeh for the cover ── */
const bokeh = (() => {
  const cv = document.getElementById('bokeh'), gl = gl2(cv);
  if (!gl) return { start(){}, stop(){} };
  const pr = program(gl, `
    varying vec2 v; uniform float t;
    float h(float n){return fract(sin(n*127.1)*43758.5453);}
    void main(){
      vec2 uv=v; uv.x*=1.7778;
      vec3 top=vec3(.988,.965,.933), bot=vec3(1.,.905,.86);
      vec3 col=mix(top,bot,smoothstep(.15,1.1,v.y+.12*sin(v.x*2.+t*.1)));
      for(int i=0;i<18;i++){
        float fi=float(i);
        vec2 c=vec2(h(fi)*1.7778, h(fi+7.3));
        c+=vec2(sin(t*.07*(.5+h(fi+2.))+fi), cos(t*.05*(.5+h(fi+3.))+fi*1.7))*.09;
        float r=.035+h(fi+11.)*.12;
        float d=length(uv-c);
        float disc=smoothstep(r,r*.9,d);
        float rim=smoothstep(r*.72,r*.98,d)*disc;
        vec3 tint=mix(vec3(1.,.62,.48),mix(vec3(1.,.84,.42),vec3(.62,.79,.96),step(.66,h(fi+5.))),step(.4,h(fi+4.)));
        col=mix(col,tint,(disc*.16+rim*.10)*(.6+.4*sin(t*.4+fi)));
      }
      float leak=smoothstep(.9,0.,length(v-vec2(1.05+.08*sin(t*.12),-.1)));
      col+=vec3(1.,.55,.35)*leak*.10;
      gl_FragColor=vec4(col,1.);
    }`);
  const ut = gl.getUniformLocation(pr, 't');
  let raf = 0, t0 = performance.now();
  const frame = now => { gl.viewport(0, 0, cv.width, cv.height); gl.uniform1f(ut, (now - t0) / 1000); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); raf = requestAnimationFrame(frame); };
  return { start(){ cancelAnimationFrame(raf); raf = requestAnimationFrame(frame); }, stop(){ cancelAnimationFrame(raf); } };
})();

/* ── 2.5D depth parallax (Depth Anything V2 map + iterative offset) ── */
const scenes = [];
document.querySelectorAll('canvas.depth').forEach(cv => {
  const key = cv.dataset.depth, D = window.DEPTH_DATA || {};
  const slide = cv.closest('.slide');
  const sc = { slide, start(){}, stop(){}, mouse(){} };
  scenes.push(sc);
  const gl = gl2(cv); if (!gl || !D[key + '.jpg']) return;
  Promise.all([loadImg(D[key + '.jpg']), loadImg(D[key + '_depth.png'])]).then(([img, dep]) => {
    const pr = program(gl, `
      varying vec2 v; uniform sampler2D im, dp; uniform vec2 off; uniform float zoom, focus, ia;
      void main(){
        vec2 uv=v-.5; float ca=1.7778;
        if(ia>ca) uv.x*=ca/ia; else uv.y*=ia/ca;
        uv=uv/zoom+.5;
        vec2 p=uv;
        for(int i=0;i<8;i++){ float d=texture2D(dp,p).r; p=uv+off*(d-focus); }
        vec3 c=texture2D(im,p).rgb;
        float vig=smoothstep(1.15,.35,length(v-.5)*1.25);
        gl_FragColor=vec4(c*mix(.86,1.,vig),1.);
      }`);
    texture(gl, img, 0); texture(gl, dep, 1);
    gl.uniform1i(gl.getUniformLocation(pr, 'im'), 0); gl.uniform1i(gl.getUniformLocation(pr, 'dp'), 1);
    gl.uniform1f(gl.getUniformLocation(pr, 'focus'), +cv.dataset.focus || .5);
    gl.uniform1f(gl.getUniformLocation(pr, 'ia'), img.width / img.height);
    const uOff = gl.getUniformLocation(pr, 'off'), uZoom = gl.getUniformLocation(pr, 'zoom');
    const amp = +cv.dataset.amp || .02;
    let raf = 0, t0 = 0, mx = 0, my = 0, sx = 0, sy = 0;
    const frame = now => {
      const t = (now - t0) / 1000;
      sx += (mx - sx) * .04; sy += (my - sy) * .04;
      const ox = Math.sin(t * .42) * amp + sx * amp * .9, oy = Math.cos(t * .31) * amp * .45 + sy * amp * .5;
      const z = 1.07 + .05 * (1 - Math.exp(-t / 9));
      gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(uOff, ox, oy); gl.uniform1f(uZoom, z);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); raf = requestAnimationFrame(frame);
    };
    sc.start = () => { cancelAnimationFrame(raf); t0 = performance.now(); raf = requestAnimationFrame(frame); };
    sc.stop = () => cancelAnimationFrame(raf);
    sc.mouse = (x, y) => { mx = x * 2; my = y * 2; };
    if (slides[cur] === slide) sc.start(); else { t0 = performance.now(); frame(t0); cancelAnimationFrame(raf); }
  });
});

/* ── photo waterfall on the closing slide ── */
(() => {
  const pics = ['grin','finger','laugh','bunny_wave','camp','dino','hello','gat','flower','beret','cover','hanbok_jar','bunny','blanket','bear','peek','crown','porch','dad_kiss','family','toss','doljabi','bunny_wide','family_smile'];
  const fall = document.getElementById('fall'); if (!fall) return;
  for (let c = 0; c < 7; c++) {
    const col = document.createElement('div'); col.className = 'col' + (c % 2 ? ' tall' : '');
    const inner = document.createElement('div'); inner.className = c % 2 ? 'dn' : 'up';
    inner.style.cssText = `display:flex;flex-direction:column;gap:26px;animation-duration:${70 + c * 9}s`;
    const set = [];
    for (let i = 0; i < 6; i++) set.push(pics[(c * 5 + i * 3) % pics.length]);
    [...set, ...set].forEach(p => { const im = new Image(); im.src = `assets/th/${p}.jpg`; im.alt = ''; im.loading = 'lazy'; inner.appendChild(im); });
    col.appendChild(inner); fall.appendChild(col);
  }
})();

/* ── chart tooltips ── */
const tip = document.getElementById('tip');
document.querySelectorAll('[data-tip]').forEach(el => {
  el.addEventListener('mousemove', e => {
    const [a, b] = el.dataset.tip.split('|');
    tip.innerHTML = `${b}<small>${a}</small>`;
    const r = stage.getBoundingClientRect(), s = r.width / 1920;
    tip.style.left = (e.clientX - r.left) / s + 'px'; tip.style.top = (e.clientY - r.top) / s - 10 + 'px'; tip.style.opacity = 1;
  });
  el.addEventListener('mouseleave', () => tip.style.opacity = 0);
});

/* ── start ── */
const startAt = Math.max(0, Math.min(N - 1, (parseInt(location.hash.slice(1)) || 1) - 1));
document.fonts.ready.then(() => go(startAt, true));
})();
