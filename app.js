/* Phosphene app */
(function () {
  'use strict';
  const VERSION = '1.0.0';
  const E = window.PhosEngine;
  const $ = (id) => document.getElementById(id);
  const KEY = 'phosphene.v1';

  // ---------- settings ----------
  const defaults = {
    accepted: false, mode: 'torch', color: '#ffffff', journey: 'drift',
    steadyHz: 10, steadyMin: 8, rampA: 12, rampB: 7, rampMin: 10,
    sound: 'pulse', vol: 45, duty: 50, count: 5, history: []
  };
  let S;
  try { S = Object.assign({}, defaults, JSON.parse(localStorage.getItem(KEY) || '{}')); }
  catch (e) { S = Object.assign({}, defaults); }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

  // ---------- no zoom on double tap / pinch ----------
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });
  let lastTouch = 0;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastTouch < 350 && !(e.target.closest && e.target.closest('input'))) e.preventDefault();
    lastTouch = now;
  }, { passive: false });

  // ---------- helpers ----------
  const fmtHz = (x) => (Math.round(x * 10) / 10).toFixed(1);
  const fmtTime = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const fmtRange = (lo, hi, segs) => {
    if (lo === hi) return fmtHz(lo).replace(/\.0$/, '') + ' a second';
    if (segs.length === 1) return `${trim(segs[0].f0)} → ${trim(segs[0].f1)} a second`;
    return `${trim(lo)}–${trim(hi)} a second`;
  };
  const trim = (x) => fmtHz(x).replace(/\.0$/, '');

  const JOURNEYS = E.PRESETS.map((p) => ({ id: p.id, name: p.name, note: p.note, segs: () => p.segs }))
    .concat([
      { id: 'steady', name: 'Steady', note: 'One rate you pick', segs: () => E.steady(+S.steadyHz, +S.steadyMin) },
      { id: 'ramp', name: 'Custom', note: 'Glide between two rates', segs: () => E.ramp(+S.rampA, +S.rampB, +S.rampMin) }
    ]);
  const journey = () => JOURNEYS.find((j) => j.id === S.journey) || JOURNEYS[1];

  function graph(segs) {
    const T = E.totalDur(segs), W = 100, H = 30;
    const y = (f) => (H - 3) - ((Math.min(f, 18) - 3) / 15) * (H - 6);
    let d = `M0 ${y(segs[0].f0).toFixed(1)}`, acc = 0;
    for (const s of segs) { acc += s.dur; d += ` L${(acc / T * W).toFixed(1)} ${y(s.f1).toFixed(1)}`; }
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><path d="${d}"/></svg>`;
  }

  // ---------- render home ----------
  function renderJourneys() {
    const box = $('journeys');
    box.innerHTML = JOURNEYS.map((j) => {
      const segs = j.segs(); const [lo, hi] = E.range(segs);
      return `<button class="jr${j.id === S.journey ? ' on' : ''}" data-j="${j.id}"><b>${j.name}</b><span>${Math.round(E.totalDur(segs) / 60)} min · ${fmtRange(lo, hi, segs)}</span>${graph(segs)}</button>`;
    }).join('');
    $('steadyBox').hidden = S.journey !== 'steady';
    $('rampBox').hidden = S.journey !== 'ramp';
    updateNotes();
  }

  function updateNotes() {
    const j = journey(), segs = j.segs(), [lo, hi] = E.range(segs);
    $('beginNote').textContent = `${j.name} · ${Math.round(E.totalDur(segs) / 60)} min · ${fmtRange(lo, hi, segs)} · ${S.mode === 'torch' ? 'flashlight' : 'screen'}`;
    $('fastWarn').hidden = !(S.mode === 'torch' && hi > 15);
  }

  function setSeg(id, attr, val) {
    $(id).querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset[attr] === val));
  }

  const SOUND_NOTES = {
    off: 'No sound.',
    pulse: 'A soft tone that beats in time with the light.',
    binaural: 'Two tones, one in each ear, that beat at the flash rate. Needs headphones.',
    hush: 'Soft, steady noise that covers room sounds.'
  };

  function renderAll() {
    setSeg('modeSeg', 'mode', S.mode);
    $('torchBox').hidden = S.mode !== 'torch';
    $('screenBox').hidden = S.mode !== 'screen';
    setSeg('colorSeg', 'color', S.color);
    setSeg('soundSeg', 'sound', S.sound);
    $('soundNote').textContent = SOUND_NOTES[S.sound];
    for (const k of ['steadyHz', 'steadyMin', 'rampA', 'rampB', 'rampMin', 'vol', 'duty', 'count']) $(k).value = S[k];
    renderSliders();
    renderJourneys();
    renderHistory();
  }

  function renderSliders() {
    $('steadyHzOut').textContent = fmtHz(S.steadyHz) + ' a second';
    $('steadyMinOut').textContent = S.steadyMin + ' min';
    $('rampAOut').textContent = fmtHz(S.rampA) + ' a second';
    $('rampBOut').textContent = fmtHz(S.rampB) + ' a second';
    $('rampMinOut').textContent = S.rampMin + ' min';
    $('volOut').textContent = S.vol + '%';
    $('dutyOut').textContent = S.duty + '%';
    $('countOut').textContent = S.count + ' s';
  }

  function renderHistory() {
    const h = S.history || [];
    if (!h.length) { $('history').innerHTML = '<p class="small dim">None yet.</p>'; return; }
    $('history').innerHTML = h.slice(0, 8).map((x) => {
      const d = new Date(x.at);
      const when = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      return `<div class="h"><span>${when} · ${x.name} · ${x.mode === 'torch' ? 'flashlight' : 'screen'}</span><em>${fmtTime(x.secs)} · ${fmtHz(x.got)}/${fmtHz(x.want)}</em></div>`;
    }).join('');
  }

  // ---------- events on home ----------
  $('modeSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.mode = b.dataset.mode; save(); renderAll(); });
  $('colorSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.color = b.dataset.color; save(); setSeg('colorSeg', 'color', S.color); });
  $('soundSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; S.sound = b.dataset.sound; save(); renderAll(); });
  $('journeys').addEventListener('click', (e) => { const b = e.target.closest('.jr'); if (!b) return; S.journey = b.dataset.j; save(); renderJourneys(); });
  for (const k of ['steadyHz', 'steadyMin', 'rampA', 'rampB', 'rampMin', 'vol', 'duty', 'count']) {
    $(k).addEventListener('input', () => {
      S[k] = +$(k).value; save(); renderSliders();
      if (/^(steady|ramp)/.test(k)) renderJourneys();
    });
  }

  // ---------- gate ----------
  function showGate() { $('gate').hidden = false; $('home').hidden = true; $('gateCheck').checked = false; $('gateGo').disabled = true; }
  $('gateCheck').addEventListener('change', () => { $('gateGo').disabled = !$('gateCheck').checked; });
  $('gateGo').addEventListener('click', () => { S.accepted = true; save(); $('gate').hidden = true; $('home').hidden = false; window.scrollTo(0, 0); });
  $('rereadWarn').addEventListener('click', showGate);

  // ---------- flashlight (torch via camera track) ----------
  const Torch = {
    stream: null, track: null,
    async open() {
      if (this.track && this.track.readyState === 'live') return;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('nocam');
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
      this.stream = stream;
      this.track = stream.getVideoTracks()[0];
      const v = $('camVideo');
      v.srcObject = stream;
      try { await Promise.race([v.play(), new Promise((r) => setTimeout(r, 1200))]); } catch (e) {}
      const caps = this.track.getCapabilities ? this.track.getCapabilities() : {};
      if (!caps.torch) {
        // Some versions don't list it; try once before giving up.
        try { await this.track.applyConstraints({ advanced: [{ torch: true }] }); await this.track.applyConstraints({ advanced: [{ torch: false }] }); }
        catch (e) { this.close(); throw new Error('notorch'); }
      }
    },
    // Calls are queued so an "off" can never land before an earlier "on".
    queue: Promise.resolve(),
    set(on) {
      const tr = this.track;
      const p = this.queue.then(() => tr.applyConstraints({ advanced: [{ torch: on }] }));
      this.queue = p.catch(() => {});
      return p;
    },
    async close() {
      if (this.track) {
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        try { await Promise.race([this.set(false), wait(800)]); } catch (e) {}
        try { this.stream.getTracks().forEach((t) => t.stop()); } catch (e) {}
      }
      $('camVideo').srcObject = null;
      this.stream = null; this.track = null; this.queue = Promise.resolve();
    }
  };

  // ---------- sound ----------
  const Sound = {
    ctx: null, master: null, nodes: [], pulseGain: null, nextPulse: 0, timer: null,
    init() {
      if (S.sound === 'off') return;
      try {
        if (navigator.audioSession) navigator.audioSession.type = 'playback';
        const AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
        this.ctx.resume();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0;
        this.master.connect(this.ctx.destination);
      } catch (e) { this.ctx = null; }
    },
    start(segs, duty, clock) {
      const ctx = this.ctx; if (!ctx) return;
      const vol = (S.vol / 100) * 0.6;
      const now = ctx.currentTime;
      this.master.gain.setValueAtTime(0, now);
      this.master.gain.linearRampToValueAtTime(vol, now + 3);
      const kind = S.sound;
      if (kind === 'pulse') {
        const osc = ctx.createOscillator(); osc.type = 'triangle'; osc.frequency.value = 164.8;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
        const g = ctx.createGain(); g.gain.value = 0;
        osc.connect(lp); lp.connect(g); g.connect(this.master); osc.start();
        this.nodes.push(osc); this.pulseGain = g; this.nextPulse = 0;
        const tick = () => {
          const tNow = clock();
          const ahead = tNow + 0.3;
          for (;;) {
            const tOn = E.timeAtPhase(segs, this.nextPulse);
            if (tOn > ahead || tOn > E.totalDur(segs)) break;
            const len = Math.max(0.03, duty / E.freqAt(segs, tOn));
            this.nextPulse++;
            if (tOn < tNow - 0.005) continue;
            const a = ctx.currentTime + (tOn - tNow);
            const r = Math.min(0.012, len / 4);
            g.gain.setValueAtTime(0, a);
            g.gain.linearRampToValueAtTime(1, a + r);
            g.gain.setValueAtTime(1, a + len - r);
            g.gain.linearRampToValueAtTime(0, a + len);
          }
        };
        tick(); this.timer = setInterval(tick, 60);
      } else if (kind === 'binaural') {
        const base = 180;
        const L = ctx.createOscillator(), R = ctx.createOscillator();
        const pl = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        const pr = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        L.frequency.value = base;
        const t0 = ctx.currentTime;
        R.frequency.setValueAtTime(base + segs[0].f0, t0);
        let acc = 0;
        for (const s of segs) { acc += s.dur; R.frequency.linearRampToValueAtTime(base + s.f1, t0 + acc); }
        const gl = ctx.createGain(), gr = ctx.createGain(); gl.gain.value = 0.5; gr.gain.value = 0.5;
        if (pl) { pl.pan.value = -1; pr.pan.value = 1; L.connect(gl); gl.connect(pl); pl.connect(this.master); R.connect(gr); gr.connect(pr); pr.connect(this.master); }
        else { const m = ctx.createChannelMerger(2); L.connect(gl); gl.connect(m, 0, 0); R.connect(gr); gr.connect(m, 0, 1); m.connect(this.master); }
        L.start(); R.start(); this.nodes.push(L, R);
      } else if (kind === 'hush') {
        const len = ctx.sampleRate * 4, buf = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let c = 0; c < 2; c++) {
          const d = buf.getChannelData(c); let last = 0;
          for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.2; }
        }
        const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
        const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1200;
        src.connect(lp); lp.connect(this.master); src.start(); this.nodes.push(src);
      }
    },
    chime() {
      const ctx = this.ctx; if (!ctx) return;
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
      o.type = 'sine'; o.frequency.value = 528;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.18 * S.vol / 100, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 1.7);
    },
    stop() {
      clearInterval(this.timer); this.timer = null;
      const ctx = this.ctx; if (!ctx) return;
      try {
        const t = ctx.currentTime;
        this.master.gain.cancelScheduledValues(t);
        this.master.gain.setValueAtTime(this.master.gain.value, t);
        this.master.gain.linearRampToValueAtTime(0, t + 1.2);
        if (this.pulseGain) this.pulseGain.gain.cancelScheduledValues(t + 1.3);
      } catch (e) {}
      const nodes = this.nodes; this.nodes = []; this.pulseGain = null; this.ctx = null;
      setTimeout(() => { nodes.forEach((n) => { try { n.stop(); } catch (e) {} }); try { ctx.close(); } catch (e) {} }, 1400);
    }
  };

  // ---------- wake lock ----------
  let wake = null;
  async function keepAwake() { try { if (navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); } catch (e) { wake = null; } }
  function releaseAwake() { try { if (wake) wake.release(); } catch (e) {} wake = null; }

  // ---------- runner (drives the light, measures what it achieved) ----------
  function makeRunner(segs, duty, mode, color) {
    const R = {
      segs, duty, mode, color, running: false, t0: 0,
      edges: 0, edgeTimes: [], lat: [], errors: 0, frames: 0, req: false, pending: false,
      clock() { return (performance.now() - R.t0) / 1000; },
      start() {
        R.running = true; R.t0 = performance.now();
        if (mode === 'torch') torchLoop(); else screenLoop();
      },
      stop() { R.running = false; },
      recentHz() {
        const now = performance.now(), w = R.edgeTimes.filter((x) => now - x < 2000);
        R.edgeTimes = w;
        return w.length / 2;
      }
    };
    function noteEdge() { R.edges++; R.edgeTimes.push(performance.now()); }
    function torchLoop() {
      if (!R.running) return;
      const t = R.clock();
      const want = E.isOn(segs, t, duty);
      if (want !== R.req && !R.pending) {
        R.req = want; R.pending = true;
        const a = performance.now();
        Torch.set(want).then(() => {
          R.lat.push(performance.now() - a); R.pending = false;
          if (want) noteEdge();
        }, () => { R.pending = false; R.errors++; });
      }
      setTimeout(torchLoop, 2);
    }
    const flash = $('flash');
    let lastOn = false;
    function screenLoop() {
      if (!R.running) { flash.style.background = '#000'; return; }
      const t = R.clock();
      const on = E.isOn(segs, t, duty);
      R.frames++;
      if (on !== lastOn) {
        flash.style.background = on ? color : '#000';
        if (on) noteEdge();
        lastOn = on;
      }
      flash.style.opacity = Math.min(1, 0.3 + t / 12).toFixed(3);
      requestAnimationFrame(screenLoop);
    }
    return R;
  }

  // ---------- flashlight test ----------
  $('torchTest').addEventListener('click', async () => {
    const btn = $('torchTest'), st = $('torchStatus');
    btn.disabled = true;
    st.textContent = 'Asking for the camera…';
    try { await Torch.open(); }
    catch (e) {
      btn.disabled = false;
      st.textContent = e.message === 'notorch'
        ? "This browser didn't give me control of the flashlight. Use Screen mode instead."
        : "I couldn't open the camera, so the flashlight isn't available. If you said no, allow camera access for this site in Settings, or use Screen mode.";
      return;
    }
    st.textContent = 'Flashing at 10 a second for 4 seconds…';
    const segs = E.steady(10, 1);
    const R = makeRunner(segs, 0.5, 'torch');
    R.start();
    await new Promise((r) => setTimeout(r, 4000));
    R.stop();
    await new Promise((r) => setTimeout(r, 150));
    await Torch.close();
    const got = Math.min(R.edges, 40) / 4;
    const avg = R.lat.length ? R.lat.reduce((a, b) => a + b, 0) / R.lat.length : 0;
    const max = R.lat.length ? Math.max(...R.lat) : 0;
    let verdict;
    if (R.errors && !R.edges) verdict = "The flashlight wouldn't switch. Use Screen mode.";
    else if (got >= 9.3) verdict = 'It kept up. Flashlight mode should work well up to about 12 a second.';
    else if (got >= 7) verdict = "It's a little behind. Flashlight is fine for slower journeys like Drift and Deep; use Screen for faster ones.";
    else verdict = "It can't keep up at this speed. Screen mode will work better.";
    st.textContent = `Got ${fmtHz(got)} of 10 flashes a second. The flashlight took ${Math.round(avg)} ms on average to respond, ${Math.round(max)} ms at worst. ${verdict} If the light looked steady or stuck on, trust your eyes over these numbers.`;
    btn.disabled = false;
  });

  // ---------- session ----------
  let run = null, sess = null, uiTimer = null;

  $('begin').addEventListener('click', begin);
  async function begin() {
    if (!S.accepted) { showGate(); return; }
    const j = journey(), segs = j.segs(), duty = S.duty / 100, mode = S.mode;
    Sound.init(); // must be inside the tap
    const sessEl = $('session');
    sessEl.className = 'session ' + mode;
    $('flash').style.background = '#000';
    $('sessName').textContent = j.name;
    $('sessHz').textContent = fmtHz(segs[0].f0);
    $('sessActual').textContent = '';
    $('sessTime').textContent = fmtTime(E.totalDur(segs));
    $('progRing').style.strokeDashoffset = 552.9;
    $('sessHint').textContent = mode === 'screen' ? 'Tap anywhere to stop' : 'Point the back of the phone at your closed eyes';
    sessEl.hidden = false;
    if (mode === 'torch') {
      $('countdown').hidden = false; $('countdown').innerHTML = '<small>Starting the flashlight…</small>';
      try { await Torch.open(); }
      catch (e) {
        $('countdown').hidden = true; sessEl.hidden = true; Sound.stop();
        alertBox(e.message === 'notorch'
          ? "This browser didn't give me control of the flashlight. Switch to Screen and try again."
          : "I couldn't open the camera, so the flashlight isn't available. Allow camera access for this site, or switch to Screen.");
        return;
      }
    }
    keepAwake();
    sess = { j, segs, duty, mode, startedAt: Date.now(), done: false };
    await countdown(S.count);
    if (!sess || sess.done) return;
    Sound.chime();
    run = makeRunner(segs, duty, mode, S.color);
    run.start();
    Sound.start(segs, duty, run.clock);
    sessEl.classList.add('running');
    uiTimer = setInterval(updateSessUI, 250);
  }

  function countdown(n) {
    return new Promise((res) => {
      const c = $('countdown');
      if (n <= 0) { c.hidden = true; res(); return; }
      c.hidden = false;
      let k = n;
      const show = () => { c.innerHTML = `${k}<small>close your eyes</small>`; };
      show();
      const iv = setInterval(() => {
        if (!sess || sess.done) { clearInterval(iv); c.hidden = true; res(); return; }
        k--;
        if (k <= 0) { clearInterval(iv); c.hidden = true; res(); } else show();
      }, 1000);
    });
  }

  function updateSessUI() {
    if (!run || !sess) return;
    const t = run.clock(), T = E.totalDur(sess.segs);
    if (t >= T) { finish(true); return; }
    $('sessHz').textContent = fmtHz(E.freqAt(sess.segs, t));
    $('sessTime').textContent = fmtTime(T - t);
    $('progRing').style.strokeDashoffset = (552.9 * (1 - t / T)).toFixed(1);
    if (t > 2.5) $('sessActual').textContent = `light is doing ${fmtHz(run.recentHz())}`;
  }

  $('stopBtn').addEventListener('click', (e) => { e.stopPropagation(); finish(false); });
  $('session').addEventListener('click', () => { if (sess && sess.mode === 'screen') finish(false); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && sess && !sess.done) finish(false); });
  window.addEventListener('pagehide', () => { if (sess && !sess.done) finish(false); });

  async function finish(complete) {
    if (!sess || sess.done) return;
    sess.done = true;
    clearInterval(uiTimer);
    const r = run; run = null;
    if (r) r.stop();
    $('flash').style.background = '#000';
    Sound.stop();
    releaseAwake();
    if (sess.mode === 'torch') await Torch.close();
    const s = sess; sess = null;
    $('session').hidden = true;
    $('session').className = 'session';
    $('countdown').hidden = true;
    if (!r) return; // stopped during countdown
    const secs = Math.min(r.clock(), E.totalDur(s.segs));
    if (secs < 3) return;
    const expected = E.expectedFlashes(s.segs, secs);
    const made = Math.min(r.edges, expected);
    const want = expected / secs, got = made / secs;
    const rec = { at: Date.now(), name: s.j.name, mode: s.mode, secs: Math.round(secs), want: +want.toFixed(2), got: +got.toFixed(2) };
    S.history = [rec].concat(S.history || []).slice(0, 30); save(); renderHistory();
    showSummary(s, r, secs, expected, made, complete);
  }

  function showSummary(s, r, secs, expected, made, complete) {
    const rows = [
      ['Time', fmtTime(secs) + (complete ? '' : ' (stopped early)')],
      ['Flashes asked for', String(expected)],
      ['Flashes made', String(made)],
      ['Average rate', `${fmtHz(made / secs)} of ${fmtHz(expected / secs)} a second`]
    ];
    let note = '';
    if (s.mode === 'torch') {
      const avg = r.lat.length ? r.lat.reduce((a, b) => a + b, 0) / r.lat.length : 0;
      const sorted = r.lat.slice().sort((a, b) => a - b);
      const p95 = sorted.length ? sorted[Math.floor(sorted.length * 0.95)] : 0;
      rows.push(['Flashlight response', `${Math.round(avg)} ms average, ${Math.round(p95)} ms slow end`]);
      if (made < expected * 0.9) note = "The flashlight fell behind. Screen mode keeps exact time, or pick a slower journey.";
    } else {
      const fps = r.frames / secs;
      rows.push(['Screen frames', `${Math.round(fps)} a second`]);
      if (fps < 50) note = 'The screen ran at about 30 frames a second. That usually means Low Power Mode is on; turning it off gives cleaner flashes.';
    }
    $('sumTitle').textContent = complete ? 'Session complete' : 'Session stopped';
    $('sumList').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
    $('sumNote').textContent = note;
    $('summary').hidden = false;
  }
  $('sumClose').addEventListener('click', () => { $('summary').hidden = true; });

  function alertBox(msg) {
    $('sumTitle').textContent = 'Flashlight unavailable';
    $('sumList').innerHTML = '';
    $('sumNote').textContent = msg;
    $('summary').hidden = false;
  }

  // ---------- boot ----------
  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  defs.setAttribute('width', '0'); defs.setAttribute('height', '0'); defs.style.position = 'absolute';
  defs.innerHTML = '<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="100" y2="0"><stop offset="0" stop-color="#ff5fa2"/><stop offset=".4" stop-color="#a78bfa"/><stop offset=".7" stop-color="#4fd1c5"/><stop offset="1" stop-color="#f6c177"/></linearGradient></defs>';
  document.body.prepend(defs);
  $('ver').textContent = VERSION;
  renderAll();
  if (S.accepted) $('home').hidden = false; else showGate();

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // for tests
  window.__phos = { S, Torch, Sound, get run() { return run; }, finish, VERSION };
})();
