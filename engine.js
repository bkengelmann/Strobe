/* Phosphene timing engine: piecewise-linear frequency programs.
   Works in the browser (window.PhosEngine) and in Node (module.exports). */
(function (root) {
  'use strict';

  // A program is a list of segments: { dur: seconds, f0: Hz at start, f1: Hz at end }.
  function totalDur(segs) {
    let d = 0;
    for (const s of segs) d += s.dur;
    return d;
  }

  function freqAt(segs, t) {
    if (t <= 0) return segs[0].f0;
    let acc = 0;
    for (const s of segs) {
      if (t < acc + s.dur) {
        const tau = t - acc;
        return s.f0 + (s.f1 - s.f0) * (tau / s.dur);
      }
      acc += s.dur;
    }
    return segs[segs.length - 1].f1;
  }

  // Cycles elapsed by time t (integral of frequency). Continuous across segments.
  function phaseAt(segs, t) {
    if (t <= 0) return 0;
    let acc = 0, ph = 0;
    for (const s of segs) {
      if (t < acc + s.dur) {
        const tau = t - acc;
        return ph + s.f0 * tau + (s.f1 - s.f0) * tau * tau / (2 * s.dur);
      }
      ph += s.dur * (s.f0 + s.f1) / 2;
      acc += s.dur;
    }
    // past the end: hold last frequency
    const last = segs[segs.length - 1];
    return ph + last.f1 * (t - acc);
  }

  // Time at which phase reaches p (phase is strictly increasing because f > 0).
  function timeAtPhase(segs, p) {
    if (p <= 0) return 0;
    let acc = 0, ph = 0;
    for (const s of segs) {
      const segPh = s.dur * (s.f0 + s.f1) / 2;
      if (p <= ph + segPh) {
        const need = p - ph;
        const a = (s.f1 - s.f0) / (2 * s.dur), b = s.f0;
        let tau;
        if (Math.abs(a) < 1e-12) tau = need / b;
        else tau = (-b + Math.sqrt(b * b + 4 * a * need)) / (2 * a);
        return acc + tau;
      }
      ph += segPh;
      acc += s.dur;
    }
    const last = segs[segs.length - 1];
    return acc + (p - ph) / last.f1;
  }

  // Is the light on at time t for a given duty (fraction of each cycle lit)?
  function isOn(segs, t, duty) {
    const ph = phaseAt(segs, t);
    return ph - Math.floor(ph) < duty;
  }

  function expectedFlashes(segs, t) {
    return Math.ceil(phaseAt(segs, Math.min(t, totalDur(segs))) - 1e-9);
  }

  // Build segments for the built-in journeys and the two custom kinds.
  const PRESETS = [
    { id: 'settle', name: 'Settle', note: 'A short, gentle start', segs: [
      { dur: 60, f0: 12, f1: 12 }, { dur: 240, f0: 12, f1: 10 }, { dur: 60, f0: 10, f1: 10 } ] },
    { id: 'drift', name: 'Drift', note: 'Slows into a calm, dreamy pace', segs: [
      { dur: 60, f0: 12, f1: 12 }, { dur: 300, f0: 12, f1: 8 }, { dur: 300, f0: 8, f1: 8 }, { dur: 60, f0: 8, f1: 10 } ] },
    { id: 'deep', name: 'Deep', note: 'Long and slow, then back up', segs: [
      { dur: 60, f0: 10, f1: 10 }, { dur: 300, f0: 10, f1: 6 }, { dur: 600, f0: 6, f1: 4.5 }, { dur: 240, f0: 4.5, f1: 9 } ] },
    { id: 'lift', name: 'Lift', note: 'Speeds up for a bright, busy field', segs: [
      { dur: 30, f0: 10, f1: 10 }, { dur: 210, f0: 10, f1: 16 }, { dur: 60, f0: 16, f1: 16 } ] }
  ];

  function steady(hz, minutes) {
    return [{ dur: Math.max(10, minutes * 60), f0: hz, f1: hz }];
  }
  function ramp(a, b, minutes) {
    return [{ dur: Math.max(10, minutes * 60), f0: a, f1: b }];
  }

  function range(segs) {
    let lo = Infinity, hi = -Infinity;
    for (const s of segs) { lo = Math.min(lo, s.f0, s.f1); hi = Math.max(hi, s.f0, s.f1); }
    return [lo, hi];
  }

  const api = { totalDur, freqAt, phaseAt, timeAtPhase, isOn, expectedFlashes, PRESETS, steady, ramp, range };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PhosEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
