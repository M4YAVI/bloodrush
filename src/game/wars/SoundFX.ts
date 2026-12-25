import type { SoundKind } from './units';

// Physically-modeled procedural battlefield audio engine:
// - Master compressor/limiter + soft-clip saturation bus for cinema-grade punch
// - Synthesized outdoor valley/fortress impulse-response convolution reverb
// - Separate white, pink, and brown noise buffers for authentic booms, fire, & cracks
// - Distinct acoustic profiles for pistol, rifle, SMG, black-powder musket, cannon, explosion, & fire roar
// --- Physically-modeled DSP buffer synthesizers (zero cartoon sine sweeps) ---

// One-pole state variable bandpass helper for smooth per-sample sweeps
function makeBiquadBP(sr: number, f0: number, q: number) {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  let b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
  const set = (freq: number, qq: number) => {
    const fc = Math.max(40, Math.min(sr * 0.46, freq));
    const w0 = (2 * Math.PI * fc) / sr;
    const alpha = Math.sin(w0) / (2 * Math.max(0.3, qq));
    const cs = Math.cos(w0);
    const invA0 = 1 / (1 + alpha);
    b0 = alpha * invA0;
    b1 = 0;
    b2 = -alpha * invA0;
    a1 = -2 * cs * invA0;
    a2 = (1 - alpha) * invA0;
  };
  set(f0, q);
  return {
    set,
    tick(x: number) {
      const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      return y;
    },
  };
}

// Normalizes peak to target amp and applies gentle warm soft-clip
function finishBuf(ctx: AudioContext, data: Float32Array, target = 0.92): AudioBuffer {
  let peak = 0;
  for (let i = 0; i < data.length; i++) {
    const v = Math.abs(data[i]);
    if (v > peak) peak = v;
  }
  const g = peak > 0.0001 ? target / peak : 1;
  for (let i = 0; i < data.length; i++) {
    data[i] = Math.tanh(data[i] * g * 1.15);
  }
  const buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
  buf.getChannelData(0).set(data);
  return buf;
}

// True Karplus-Strong plucked bowstring + wooden riser body + leather release snap + feathered arrow rush
function synthBowRelease(ctx: AudioContext, seed: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.34;
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);

  // Real heavy warbow/longbow rest pitch: 98–126 Hz (deep taut cord, NOT a 265 Hz synth beep)
  const fRest = 98 + ((seed * 17) % 28);
  const delayLen = Math.max(64, Math.floor(sr / (fRest * 0.85)));
  const line = new Float32Array(delayLen);
  let rIdx = 0;

  // Initial bowstring excitation: triangular pluck displacement + dampened leather noise
  const excLen = Math.floor(sr / fRest);
  const pluckPos = 0.32 + (seed % 3) * 0.06;
  for (let i = 0; i < excLen; i++) {
    const u = i / excLen;
    const tri = u < pluckPos ? u / pluckPos : (1 - u) / (1 - pluckPos);
    const rough = (Math.random() * 2 - 1) * 0.28;
    line[i] = (tri * 2 - 1) * 0.82 + rough;
  }

  // Wooden bow-riser & limb body modes (damped resonant filters)
  const riser1 = makeBiquadBP(sr, 185 + seed * 11, 3.2);
  const riser2 = makeBiquadBP(sr, 430 + seed * 19, 3.8);
  const snapBP = makeBiquadBP(sr, 2850 + seed * 180, 1.5);
  const airBP = makeBiquadBP(sr, 2400, 1.9);
  const tickBP = makeBiquadBP(sr, 1850 + seed * 140, 4.2);

  let lpPrev = 0;
  let lastString = 0;
  const tickStart = Math.floor((0.009 + (seed % 4) * 0.0018) * sr);
  const arrowStart = Math.floor(0.011 * sr);

  for (let i = 0; i < len; i++) {
    const t = i / sr;

    // 1. Non-linear tension pitch bend: taut bowstring snaps ~18% sharp at release, then settles to fRest
    const fInst = fRest * (1 + 0.19 * Math.exp(-t * 36));
    const dFloat = Math.max(16, Math.min(delayLen - 2, sr / fInst));
    const readPos = (rIdx - dFloat + delayLen) % delayLen;
    const idx0 = Math.floor(readPos);
    const frac = readPos - idx0;
    const idx1 = (idx0 + 1) % delayLen;
    const s = line[idx0] * (1 - frac) + line[idx1] * frac;

    // Stiff damped bowstring lowpass feedback (waxed linen cord decays warmly, not metallic guitar!)
    const filt = s * 0.52 + lpPrev * 0.48;
    lpPrev = s;
    line[rIdx] = filt * 0.964;
    rIdx = (rIdx + 1) % delayLen;
    lastString = s;

    // Wooden bow-riser vibration driven by string release energy
    const body = riser1.tick(lastString) * 0.55 + riser2.tick(lastString) * 0.35;
    const stringEnv = Math.exp(-t * 14.5) * (1 - Math.exp(-t * 950));
    const stringSig = (lastString * 0.52 + body * 0.68) * stringEnv;

    // 2. Crisp leather shooting-glove / finger-tab release SNAP (0–7ms)
    const snapEnv = t < 0.008 ? Math.exp(-t * 480) * (1 - Math.exp(-t * 4200)) : 0;
    const snap = snapBP.tick((Math.random() * 2 - 1)) * snapEnv * 1.15;

    // 3. Wooden arrow-rest / riser brush TIC as fletching clears bow (9–16ms)
    let tick = 0;
    if (i >= tickStart && i < tickStart + Math.floor(0.011 * sr)) {
      const dt = (i - tickStart) / sr;
      tick = tickBP.tick((Math.random() * 2 - 1)) * Math.exp(-dt * 420) * 0.85;
    }

    // 4. Feathered arrow launch rush ("FFWWWT-SHH!") with subtle helical spin flutter
    let air = 0;
    if (i >= arrowStart) {
      const at = (i - arrowStart) / sr;
      const env = Math.sin(Math.min(1, at / 0.032) * Math.PI * 0.5) * Math.exp(-at * 13.5);
      // Fast sweep up as arrow accelerates off string, then Doppler drop away from archer
      const fc = 1550 + 2350 * Math.exp(-at * 19) * Math.sin(Math.min(1, at / 0.016) * Math.PI * 0.5);
      airBP.set(fc, 1.85);
      // Helical feather spin flutter (~27 Hz)
      const flutter = 0.78 + 0.22 * Math.sin(2 * Math.PI * (24 + seed * 2) * at);
      air = airBP.tick((Math.random() * 2 - 1)) * env * flutter * 1.25;
    }

    // 5. Dry brace-height string-slap micro-thud against bow leather wristguard
    const braceEnv = t < 0.045 ? Math.exp(-t * 95) * (1 - Math.exp(-t * 1400)) : 0;
    const brace = (Math.random() * 2 - 1) * 0.28 * braceEnv + Math.sin(2 * Math.PI * (128 + seed * 4) * t) * 0.14 * braceEnv;

    out[i] = stringSig * 0.92 + snap * 0.9 + tick * 0.5 + air * 1.15 + brace * 0.45;
  }
  return finishBuf(ctx, out, 0.94);
}

// Forged steel crossbow: crisp iron nut latch CLACK + stiff steel prod twang + short dense bolt zip
function synthCrossbowRelease(ctx: AudioContext, seed: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.26;
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);

  const fRest = 165 + ((seed * 13) % 24);
  const delayLen = Math.max(48, Math.floor(sr / (fRest * 0.85)));
  const line = new Float32Array(delayLen);
  let rIdx = 0;
  const excLen = Math.floor(sr / fRest);
  for (let i = 0; i < excLen; i++) line[i] = (Math.random() * 2 - 1) * 0.7 + Math.sin((i / excLen) * Math.PI) * 0.4;

  const latchBP = makeBiquadBP(sr, 3600 + seed * 210, 2.2);
  const clackBP = makeBiquadBP(sr, 1180 + seed * 70, 3.0);
  const boltBP = makeBiquadBP(sr, 3800, 1.7);
  let lpPrev = 0;
  const prodStart = Math.floor(0.006 * sr);

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    // Forged steel latch click-clack (0–6ms)
    const latch = t < 0.012
      ? (latchBP.tick(Math.random() * 2 - 1) * Math.exp(-t * 520) + clackBP.tick(Math.random() * 2 - 1) * Math.exp(-Math.max(0, t - 0.002) * 340) * 0.9)
      : 0;

    // Steel prod Karplus-Strong twang (brighter, shorter decay than wood bow)
    let prod = 0;
    let bolt = 0;
    if (i >= prodStart) {
      const pt = (i - prodStart) / sr;
      const fInst = fRest * (1 + 0.14 * Math.exp(-pt * 48));
      const dFloat = Math.max(16, Math.min(delayLen - 2, sr / fInst));
      const readPos = (rIdx - dFloat + delayLen) % delayLen;
      const idx0 = Math.floor(readPos);
      const s = line[idx0] * (1 - (readPos - idx0)) + line[(idx0 + 1) % delayLen] * (readPos - idx0);
      line[rIdx] = (s * 0.68 + lpPrev * 0.32) * 0.955;
      lpPrev = s;
      rIdx = (rIdx + 1) % delayLen;
      prod = s * Math.exp(-pt * 22) * 0.85;

      // Fast dense crossbow bolt zip
      const bEnv = Math.sin(Math.min(1, pt / 0.014) * Math.PI * 0.5) * Math.exp(-pt * 18);
      boltBP.set(4200 * Math.exp(-pt * 11) + 950, 2.0);
      bolt = boltBP.tick(Math.random() * 2 - 1) * bEnv * 1.1;
    }
    out[i] = latch * 0.95 + prod * 0.88 + bolt * 1.05;
  }
  return finishBuf(ctx, out, 0.94);
}

// Doppler helical feathered arrow flying right past the ear ("FFWWWT-ZIP!")
function synthArrowWhiz(ctx: AudioContext, seed: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.21;
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);
  const bp1 = makeBiquadBP(sr, 2800, 2.6);
  const bp2 = makeBiquadBP(sr, 1200, 1.5);
  for (let i = 0; i < len; i++) {
    const u = i / len;
    const t = i / sr;
    // Asymmetric Doppler bell peaking slightly past center
    const env = Math.pow(Math.sin(u * Math.PI), 1.7);
    // Frequency drops rapidly as arrow passes closest point
    const fc = 3600 * Math.pow(1 - u * 0.72, 1.45) + 420 + seed * 60;
    bp1.set(fc, 2.8);
    bp2.set(fc * 0.45, 1.6);
    const flutter = 0.72 + 0.28 * Math.sin(2 * Math.PI * (26 + seed * 3) * t);
    const n = Math.random() * 2 - 1;
    out[i] = (bp1.tick(n) * 0.75 + bp2.tick(n) * 0.45) * env * flutter;
  }
  return finishBuf(ctx, out, 0.86);
}

// Real arrow punching deep into flesh: broadhead puncture + dead meaty thump + wet arterial splatter + wooden shaft rattle
function synthArrowFlesh(ctx: AudioContext, seed: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.28;
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);

  const skinBP = makeBiquadBP(sr, 3100 + seed * 160, 1.6);
  const meatLP = makeBiquadBP(sr, 118 + seed * 9, 1.25);
  const meatMid = makeBiquadBP(sr, 420 + seed * 35, 1.4);
  const wetBP = makeBiquadBP(sr, 1850, 2.8);
  const shaftBP = makeBiquadBP(sr, 340 + seed * 22, 6.5);

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const n = Math.random() * 2 - 1;
    // 1. Crisp broadhead steel slicing skin (0–18ms)
    const slice = t < 0.03 ? skinBP.tick(n) * Math.exp(-t * 170) * (1 - Math.exp(-t * 3200)) * 1.15 : 0;
    // 2. Heavily dampened dead meat THUNK (zero pitch-drop beep! pure filtered noise + low body impulse)
    const thunkEnv = Math.exp(-t * 32) * (1 - Math.exp(-t * 950));
    const thunk = (meatLP.tick(n) * 2.2 + meatMid.tick(n) * 0.9) * thunkEnv;
    // 3. Visceral wet flesh separation + blood mist tail (8–180ms)
    let wet = 0;
    if (t > 0.008) {
      const wt = t - 0.008;
      wetBP.set(2200 * Math.exp(-wt * 12) + 520, 3.1);
      wet = wetBP.tick(n) * Math.exp(-wt * 18) * (1 - Math.exp(-wt * 220)) * 0.85;
    }
    // 4. Subtle trailing wooden arrow shaft wobble/buzz after stopping dead in target
    let rattle = 0;
    if (t > 0.022 && t < 0.14) {
      const rt = t - 0.022;
      rattle = shaftBP.tick(n) * Math.exp(-rt * 28) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 38 * rt)) * 0.55;
    }
    out[i] = slice * 0.9 + thunk * 1.2 + wet * 0.72 + rattle * 0.4;
  }
  return finishBuf(ctx, out, 0.94);
}

// Real arrow/bolt slamming into wooden shield, timber, or turf ("THOCK!" + birch shaft vibrate)
function synthArrowWood(ctx: AudioContext, seed: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.22;
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);
  const m1 = makeBiquadBP(sr, 205 + seed * 14, 4.2);
  const m2 = makeBiquadBP(sr, 495 + seed * 28, 4.8);
  const m3 = makeBiquadBP(sr, 1180 + seed * 65, 3.6);
  const crackBP = makeBiquadBP(sr, 2600 + seed * 180, 1.8);

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const exc = (Math.random() * 2 - 1) * Math.exp(-t * 280);
    const body = (m1.tick(exc) * 1.6 + m2.tick(exc) * 1.15 + m3.tick(exc) * 0.65) * Math.exp(-t * 14);
    const crack = t < 0.025 ? crackBP.tick(Math.random() * 2 - 1) * Math.exp(-t * 220) * 0.85 : 0;
    // Short dry shaft wobble vibration
    const wob = t > 0.018 ? Math.sin(2 * Math.PI * (340 + seed * 16) * t) * Math.exp(-t * 34) * (0.5 + 0.5 * Math.sin(2 * Math.PI * 32 * t)) * 0.14 : 0;
    out[i] = body * 1.25 + crack * 0.8 + wob;
  }
  return finishBuf(ctx, out, 0.9);
}

// Authentic inharmonic steel plate modal synthesis (circular plate mode ratios 1, 1.59, 2.14, 2.75, 3.4)
function synthArrowArmor(ctx: AudioContext, seed: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.3;
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);
  const f0 = 640 + seed * 42;
  const ratios = [1, 1.59, 2.14, 2.75, 3.4, 4.12];
  const amps = [0.22, 0.34, 0.28, 0.2, 0.14, 0.09];
  const decays = [16, 19, 24, 30, 38, 46];
  const scrapeBP = makeBiquadBP(sr, 3800 + seed * 220, 1.6);
  const shaftBP = makeBiquadBP(sr, 1250 + seed * 90, 2.8);

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    let ring = 0;
    for (let m = 0; m < ratios.length; m++) {
      ring += Math.sin(2 * Math.PI * f0 * ratios[m] * t) * amps[m] * Math.exp(-t * decays[m]);
    }
    const scrape = t < 0.045 ? scrapeBP.tick(Math.random() * 2 - 1) * Math.exp(-t * 120) * 0.65 : 0;
    const clatter = t > 0.025 && t < 0.12 ? shaftBP.tick(Math.random() * 2 - 1) * Math.exp(-(t - 0.025) * 42) * 0.32 : 0;
    out[i] = ring * (1 - Math.exp(-t * 2800)) + scrape + clatter;
  }
  return finishBuf(ctx, out, 0.9);
}

// Subtle, realistic dampened leather-chamois wet flesh/blood texture (NO cartoonish high-pitched chirps or squelches!)
// Modeled after real film foley: soaked chamois squeeze + muted low-mid melon/flesh thud, rolled off cleanly above 1.2 kHz.
function synthBloodSquirt(ctx: AudioContext, seed: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.16;
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);
  const bodyLP = makeBiquadBP(sr, 240 + seed * 22, 0.95);
  const clothBP = makeBiquadBP(sr, 640 + seed * 48, 1.15);
  const softAir = makeBiquadBP(sr, 1120 + seed * 70, 0.85);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const n = Math.random() * 2 - 1;
    // Soft muted brownian noise floor (soaked cloth mass)
    lp = (lp + 0.11 * n) / 1.11;
    // Quick rounded wet slap envelope — NO long irritating slurp tail
    const att = Math.min(1, t / 0.008);
    const bodyEnv = att * Math.exp(-t * 24);
    const wetEnv = Math.min(1, t / 0.014) * Math.exp(-t * 29);
    const lowThud = Math.sin(2 * Math.PI * (112 + seed * 8) * Math.exp(-t * 14) * t) * Math.exp(-t * 32) * 0.28;
    const chamois = bodyLP.tick(lp * 2.2) * bodyEnv * 0.95
      + clothBP.tick(n) * wetEnv * 0.28
      + softAir.tick(n) * Math.exp(-t * 48) * 0.11;
    out[i] = chamois + lowThud;
  }
  return finishBuf(ctx, out, 0.68);
}

// Helper to stamp a sharp damped mechanical metallic click/clack into a buffer
function stampClick(out: Float32Array, sr: number, tSec: number, freq: number, amp: number, decay = 360, q = 2.6) {
  const start = Math.floor(tSec * sr);
  const len = Math.min(out.length - start, Math.floor(0.045 * sr));
  if (start < 0 || len <= 0) return;
  const bp = makeBiquadBP(sr, freq, q);
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    out[start + i] += bp.tick(Math.random() * 2 - 1) * Math.exp(-t * decay) * (1 - Math.exp(-t * 3600)) * amp;
  }
}

// Helper to stamp a sliding metal-on-metal scrape into a buffer
function stampSlide(out: Float32Array, sr: number, tSec: number, dur: number, f0: number, f1: number, amp: number, q = 2.2) {
  const start = Math.floor(tSec * sr);
  const len = Math.min(out.length - start, Math.floor(dur * sr));
  if (start < 0 || len <= 0) return;
  const bp = makeBiquadBP(sr, f0, q);
  for (let i = 0; i < len; i++) {
    const u = i / len;
    bp.set(f0 + (f1 - f0) * u, q);
    const env = Math.sin(Math.min(1, u * 5) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - u) * 3.5) * Math.PI * 0.5);
    out[start + i] += bp.tick(Math.random() * 2 - 1) * env * amp;
  }
}

// Real longbow arrow nock TIC + dry yew wood creak + leather glove tension stretch
function synthBowDraw(ctx: AudioContext, seed: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.42;
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);
  // Crisp plastic/wood arrow nock clicking onto waxed string
  stampClick(out, sr, 0.015, 2900 + seed * 150, 0.9, 440, 3.8);
  stampClick(out, sr, 0.032, 1650 + seed * 90, 0.55, 340, 3.2);
  // Dry bow limb creak (intermittent wood stick-slip impulses)
  for (let k = 0; k < 6; k++) {
    const tk = 0.08 + k * 0.048 + ((seed * 7 + k * 13) % 11) * 0.002;
    stampClick(out, sr, tk, 380 + k * 28 + seed * 18, 0.24 + k * 0.03, 190, 5.5);
  }
  // Leather glove & cord tension stretch
  stampSlide(out, sr, 0.055, 0.31, 680 + seed * 35, 1180 + seed * 45, 0.32, 1.8);
  return finishBuf(ctx, out, 0.85);
}

// Real steel crossbow windlass ratchet cranking + heavy nut catch + bolt slot click
function synthCrossbowReload(ctx: AudioContext, seed: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.56;
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);
  // 4 ratcheting iron windlass clicks rising slightly in tension
  const clicks = [0.02, 0.11, 0.21, 0.31];
  clicks.forEach((tc, idx) => {
    const f = 1480 + idx * 140 + seed * 45;
    stampSlide(out, sr, tc - 0.01, 0.04, 900, 1400, 0.22, 2.0);
    stampClick(out, sr, tc, f, 0.82 + idx * 0.06, 380, 3.4);
    stampClick(out, sr, tc + 0.018, f * 1.65, 0.45, 420, 3.0);
  });
  // Heavy steel nut lock THUNK-CLACK
  stampClick(out, sr, 0.41, 420, 0.95, 170, 2.2);
  stampClick(out, sr, 0.414, 2400 + seed * 90, 0.72, 340, 3.4);
  // Wooden bolt sliding into flight groove
  stampSlide(out, sr, 0.46, 0.075, 1150, 720, 0.42, 2.4);
  stampClick(out, sr, 0.525, 1850, 0.45, 380, 3.2);
  return finishBuf(ctx, out, 0.9);
}

// Real heavy ballista torsion-winch cranking + timber groan
function synthBallistaReload(ctx: AudioContext, seed: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.68;
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);
  // Deep rope/timber torsion tension groans + heavy iron pawls
  for (let k = 0; k < 4; k++) {
    const tk = 0.03 + k * 0.145;
    stampSlide(out, sr, tk, 0.11, 210 + k * 25, 340 + k * 35, 0.58, 3.2);
    stampClick(out, sr, tk + 0.09, 540 + k * 55 + seed * 20, 0.95, 150, 2.6);
    stampClick(out, sr, tk + 0.094, 1680 + seed * 60, 0.62, 290, 3.2);
  }
  stampClick(out, sr, 0.61, 290, 1.0, 110, 2.0);
  return finishBuf(ctx, out, 0.92);
}

// Real bolt-action rifle cycle (Lee-Enfield): bolt lift, pull back, shell tink, shove forward, lock down!
function synthRifleReload(ctx: AudioContext, seed: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.52;
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);
  // 1. Bolt handle lift up: metallic click
  stampClick(out, sr, 0.018, 2250 + seed * 90, 0.85, 390, 3.2);
  // 2. Bolt pulled straight back: steel-on-steel slide CHK!
  stampSlide(out, sr, 0.052, 0.095, 1600 + seed * 80, 3100, 0.72, 2.4);
  stampClick(out, sr, 0.14, 1320, 0.7, 290, 2.8);
  // 3. Ejected brass casing subtle ringing tink
  const shellStart = Math.floor(0.18 * sr);
  for (let i = 0; i < Math.floor(0.08 * sr) && shellStart + i < len; i++) {
    const t = i / sr;
    out[shellStart + i] += (
      Math.sin(2 * Math.PI * (4180 + seed * 140) * t) * 0.16 +
      Math.sin(2 * Math.PI * (6320 + seed * 190) * t) * 0.09
    ) * Math.exp(-t * 58);
  }
  // 4. Bolt pushed forward chambering fresh round: solid slide + CLACK!
  stampSlide(out, sr, 0.255, 0.1, 2700, 1450 + seed * 60, 0.78, 2.3);
  stampClick(out, sr, 0.352, 820, 0.96, 220, 2.5);
  // 5. Bolt handle slammed down & locked
  stampClick(out, sr, 0.415, 2550 + seed * 110, 0.9, 340, 3.4);
  stampClick(out, sr, 0.422, 620, 0.65, 240, 2.2);
  return finishBuf(ctx, out, 0.92);
}

// Iconic M1 Garand en-bloc clip PING! + operating rod bolt snap-forward!
function synthGarandPing(ctx: AudioContext, seed: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.68;
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);
  // Ejecting steel en-bloc clip ringing modal harmonics (classic bright metallic "PING!")
  const f1 = 2640 + seed * 42;
  const f2 = 4180 + seed * 68;
  const f3 = 5280 + seed * 84;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const ping = (
      Math.sin(2 * Math.PI * f1 * t) * 0.56 * Math.exp(-t * 5.2) +
      Math.sin(2 * Math.PI * f2 * t) * 0.26 * Math.exp(-t * 7.8) +
      Math.sin(2 * Math.PI * f3 * t) * 0.22 * Math.exp(-t * 9.5)
    ) * (1 - Math.exp(-t * 3200));
    out[i] += ping;
  }
  stampClick(out, sr, 0.002, 3900, 0.55, 420, 2.8);
  // Operating rod snap forward at end ("CHAK!")
  stampSlide(out, sr, 0.36, 0.065, 2400, 1180, 0.52, 2.4);
  stampClick(out, sr, 0.42, 740, 0.72, 210, 2.2);
  return finishBuf(ctx, out, 0.92);
}

// Real MP40 SMG magazine drop, fresh mag rock-in, and heavy bolt handle rack!
function synthSmgReload(ctx: AudioContext, seed: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.64;
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);
  // 1. Mag catch button + hollow stamped-steel mag sliding out
  stampClick(out, sr, 0.02, 2800 + seed * 90, 0.72, 420, 3.4);
  stampSlide(out, sr, 0.04, 0.08, 1950, 1080, 0.48, 2.5);
  // 2. Fresh steel mag inserted + solid latch CLUNK-CLICK!
  stampSlide(out, sr, 0.21, 0.085, 1100, 2250, 0.54, 2.4);
  stampClick(out, sr, 0.295, 580, 0.98, 210, 2.2);
  stampClick(out, sr, 0.30, 3150 + seed * 100, 0.85, 360, 3.6);
  // 3. Heavy charging handle racked back & locked forward ("CHIK-CHAK!")
  stampSlide(out, sr, 0.42, 0.075, 1550, 3200, 0.78, 2.4);
  stampClick(out, sr, 0.495, 2450, 0.88, 360, 3.2);
  stampSlide(out, sr, 0.525, 0.06, 2900, 1400, 0.75, 2.3);
  stampClick(out, sr, 0.585, 680, 0.96, 200, 2.2);
  return finishBuf(ctx, out, 0.92);
}

// Real single-action Six-Shooter revolver hammer 4-click ratchet + cylinder spin!
function synthRevolverReload(ctx: AudioContext, seed: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.48;
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);
  // Subtle brass cylinder spin ticks
  [0.02, 0.065, 0.11, 0.155].forEach((tc, idx) => {
    stampClick(out, sr, tc, 3100 + idx * 140 + seed * 80, 0.48, 520, 4.2);
  });
  // Iconic Colt single-action hammer cocking ratchet ("clik-clik-clik-CLACK!")
  [0.24, 0.295, 0.345].forEach((tc, idx) => {
    stampClick(out, sr, tc, 2450 + idx * 160 + seed * 90, 0.65 + idx * 0.08, 460, 3.8);
  });
  stampClick(out, sr, 0.405, 1850 + seed * 80, 1.0, 290, 3.2);
  stampClick(out, sr, 0.409, 640, 0.72, 230, 2.4);
  return finishBuf(ctx, out, 0.9);
}

// Real black-powder musket/jezail/charleville reload: paper pour, iron ramrod SHING-THK-THK, flintlock half-cock!
function synthMusketReload(ctx: AudioContext, seed: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.78;
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);
  // 1. Paper cartridge rip + black-powder pour sizzle down barrel
  stampSlide(out, sr, 0.02, 0.12, 2900, 1850, 0.45, 1.4);
  // 2. Iron ramrod ringing pull & rhythmic barrel tamps (THK-THK!)
  stampSlide(out, sr, 0.19, 0.14, 1850 + seed * 60, 3600, 0.56, 3.4);
  stampSlide(out, sr, 0.37, 0.08, 3400, 1450, 0.54, 3.0);
  stampClick(out, sr, 0.45, 480, 0.95, 180, 2.4);
  stampClick(out, sr, 0.54, 460, 0.88, 190, 2.4);
  // Subtle hollow barrel metallic ring on ramrod tamp
  const ringStart = Math.floor(0.45 * sr);
  for (let i = 0; i < Math.floor(0.14 * sr) && ringStart + i < len; i++) {
    const t = i / sr;
    out[ringStart + i] += Math.sin(2 * Math.PI * (1420 + seed * 55) * t) * Math.exp(-t * 28) * 0.14;
  }
  // 3. Flintlock frizzen snap + hammer full-cock double click
  stampClick(out, sr, 0.65, 2950, 0.78, 380, 3.6);
  stampClick(out, sr, 0.715, 2150 + seed * 85, 0.95, 320, 3.4);
  stampClick(out, sr, 0.719, 620, 0.65, 240, 2.4);
  return finishBuf(ctx, out, 0.92);
}

// Real heavy siege cannon reload: wooden rammer shove + iron cannonball CLUNK down bronze bore + fuse hiss!
function synthCannonReload(ctx: AudioContext, seed: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.82;
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);
  // Heavy wooden sponge-rammer scraping inside bronze barrel
  stampSlide(out, sr, 0.03, 0.24, 360, 620, 0.72, 1.8);
  // Heavy iron cannonball thumping & rolling down bore
  stampClick(out, sr, 0.34, 210 + seed * 14, 1.0, 75, 2.8);
  stampClick(out, sr, 0.43, 195 + seed * 12, 0.82, 85, 3.2);
  // Bronze bore ring resonance
  const r0 = Math.floor(0.34 * sr);
  for (let i = 0; i < Math.floor(0.26 * sr) && r0 + i < len; i++) {
    const t = i / sr;
    out[r0 + i] += Math.sin(2 * Math.PI * (340 + seed * 14) * t) * Math.exp(-t * 16) * 0.2;
  }
  // Rammer tamp + slow-match fuse sizzle
  stampClick(out, sr, 0.54, 145, 0.92, 95, 1.8);
  stampSlide(out, sr, 0.58, 0.21, 4600, 2800, 0.34, 1.3);
  return finishBuf(ctx, out, 0.92);
}

// Sci-fi plasma blaster / cyber pulse rifle pressurized coolant vent + capacitor lock
function synthPlasmaReload(ctx: AudioContext, seed: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.48;
  const len = Math.floor(sr * dur);
  const out = new Float32Array(len);
  // Pressurized steam/coolant vent hiss
  stampSlide(out, sr, 0.015, 0.21, 4400 + seed * 160, 1400, 0.72, 1.6);
  // Battery cell swap click-lock
  stampClick(out, sr, 0.26, 2900, 0.82, 340, 3.4);
  stampClick(out, sr, 0.285, 720, 0.72, 220, 2.2);
  // Soft rising magnetic coil hum
  const c0 = Math.floor(0.29 * sr);
  for (let i = 0; i < len - c0; i++) {
    const u = i / (len - c0);
    const t = i / sr;
    const f = 220 + u * 640;
    out[c0 + i] += Math.sin(2 * Math.PI * f * t) * Math.sin(u * Math.PI) * 0.14;
  }
  return finishBuf(ctx, out, 0.88);
}

export class SoundFX {
  enabled = true;
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private dryBus: GainNode | null = null;
  private wetBus: GainNode | null = null;
  private whiteBuf: AudioBuffer | null = null;
  private pinkBuf: AudioBuffer | null = null;
  private brownBuf: AudioBuffer | null = null;
  private bowBufs: AudioBuffer[] = [];
  private xbowBufs: AudioBuffer[] = [];
  private whizBufs: AudioBuffer[] = [];
  private arrowFleshBufs: AudioBuffer[] = [];
  private arrowWoodBufs: AudioBuffer[] = [];
  private arrowArmorBufs: AudioBuffer[] = [];
  private bloodBufs: AudioBuffer[] = [];
  private bowDrawBufs: AudioBuffer[] = [];
  private xbowReloadBufs: AudioBuffer[] = [];
  private ballistaReloadBufs: AudioBuffer[] = [];
  private rifleReloadBufs: AudioBuffer[] = [];
  private garandPingBufs: AudioBuffer[] = [];
  private smgReloadBufs: AudioBuffer[] = [];
  private revolverReloadBufs: AudioBuffer[] = [];
  private musketReloadBufs: AudioBuffer[] = [];
  private cannonReloadBufs: AudioBuffer[] = [];
  private plasmaReloadBufs: AudioBuffer[] = [];
  private satCurve: Float32Array<ArrayBuffer> | null = null;
  private last: Record<string, number> = {};

  unlock() {
    if (!this.enabled) return false;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
      } catch {
        return false;
      }
      const sr = this.ctx.sampleRate;

      // Master bus: warm soft saturation -> dynamics compressor -> destination
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 14;
      comp.ratio.value = 5.5;
      comp.attack.value = 0.003;
      comp.release.value = 0.16;

      this.master = this.ctx.createGain();
      this.master.gain.value = 0.85;
      this.master.connect(comp).connect(this.ctx.destination);

      this.dryBus = this.ctx.createGain();
      this.dryBus.gain.value = 1;
      this.dryBus.connect(this.master);

      // Synthesized outdoor battlefield valley impulse response (early reflections + diffuse echo)
      const irLen = Math.floor(sr * 1.55);
      const ir = this.ctx.createBuffer(2, irLen, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < irLen; i++) {
          const t = i / sr;
          const env = Math.pow(1 - i / irLen, 2.9);
          // Warm dark outdoor absorption tail
          const n = (Math.random() * 2 - 1) * env * 0.42;
          lp += (n - lp) * (t < 0.18 ? 0.48 : 0.16);
          d[i] = lp;
        }
        // Distinct hillside / castle wall reflections
        const reflections = ch === 0 ? [0.022, 0.058, 0.125, 0.24, 0.39] : [0.029, 0.071, 0.148, 0.28, 0.44];
        const gains = [0.32, 0.24, 0.18, 0.11, 0.07];
        reflections.forEach((rt, idx) => {
          const pos = Math.floor(rt * sr);
          if (pos + 24 < irLen) {
            for (let k = 0; k < 18; k++) {
              d[pos + k] += (Math.random() * 2 - 1) * gains[idx] * (1 - k / 18);
            }
          }
        });
      }
      const convolver = this.ctx.createConvolver();
      convolver.buffer = ir;
      this.wetBus = this.ctx.createGain();
      this.wetBus.gain.value = 0.48;
      this.wetBus.connect(convolver).connect(this.master);

      // Soft-clip waveshaper curve for realistic gunpowder transient crunch
      const curveLen = 1024;
      const curveBuf = new ArrayBuffer(curveLen * 4);
      this.satCurve = new Float32Array(curveBuf);
      for (let i = 0; i < curveLen; i++) {
        const x = (i / (curveLen - 1)) * 2 - 1;
        this.satCurve[i] = Math.tanh(x * 2.8);
      }

      // Generate 2.2s White, Pink, and Brown noise buffers
      const len = Math.floor(sr * 2.2);
      this.whiteBuf = this.ctx.createBuffer(1, len, sr);
      this.pinkBuf = this.ctx.createBuffer(1, len, sr);
      this.brownBuf = this.ctx.createBuffer(1, len, sr);
      const wd = this.whiteBuf.getChannelData(0);
      const pd = this.pinkBuf.getChannelData(0);
      const bd = this.brownBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        wd[i] = w;
        // Paul Kellet pink noise filter
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.18;
        b6 = w * 0.115926;
        // Brown noise integrator (normalized)
        lastOut = (lastOut + 0.045 * w) / 1.045;
        bd[i] = Math.max(-1, Math.min(1, lastOut * 3.1));
      }

      // Pre-synthesize physically-modeled DSP variations (Karplus-Strong bowstring, riser resonance,
      // Doppler feathered arrow whiz, modal steel armor, oak shield thock, flesh thunk & blood bursts)
      this.bowBufs = [0, 1, 2, 3].map(s => synthBowRelease(this.ctx!, s));
      this.xbowBufs = [0, 1, 2, 3].map(s => synthCrossbowRelease(this.ctx!, s));
      this.whizBufs = [0, 1, 2, 3].map(s => synthArrowWhiz(this.ctx!, s));
      this.arrowFleshBufs = [0, 1, 2, 3].map(s => synthArrowFlesh(this.ctx!, s));
      this.arrowWoodBufs = [0, 1, 2, 3].map(s => synthArrowWood(this.ctx!, s));
      this.arrowArmorBufs = [0, 1, 2, 3].map(s => synthArrowArmor(this.ctx!, s));
      this.bloodBufs = [0, 1, 2, 3].map(s => synthBloodSquirt(this.ctx!, s));
      this.bowDrawBufs = [0, 1, 2].map(s => synthBowDraw(this.ctx!, s));
      this.xbowReloadBufs = [0, 1, 2].map(s => synthCrossbowReload(this.ctx!, s));
      this.ballistaReloadBufs = [0, 1].map(s => synthBallistaReload(this.ctx!, s));
      this.rifleReloadBufs = [0, 1, 2].map(s => synthRifleReload(this.ctx!, s));
      this.garandPingBufs = [0, 1, 2].map(s => synthGarandPing(this.ctx!, s));
      this.smgReloadBufs = [0, 1, 2].map(s => synthSmgReload(this.ctx!, s));
      this.revolverReloadBufs = [0, 1, 2].map(s => synthRevolverReload(this.ctx!, s));
      this.musketReloadBufs = [0, 1, 2].map(s => synthMusketReload(this.ctx!, s));
      this.cannonReloadBufs = [0, 1].map(s => synthCannonReload(this.ctx!, s));
      this.plasmaReloadBufs = [0, 1].map(s => synthPlasmaReload(this.ctx!, s));
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return true;
  }

  private getGap(kind: SoundKind): number {
    switch (kind) {
      case 'smgShot': return 42;
      case 'pistolShot': return 50;
      case 'rifleShot': case 'shot': return 58;
      case 'musketShot': return 68;
      case 'cannon': case 'explosion': return 88;
      case 'fireRoar': return 105;
      case 'clang': case 'shield': case 'shieldMetal': case 'helmetDing': return 44;
      case 'arrowWhiz': return 55;
      case 'arrowFlesh': case 'arrowArmor': case 'arrowWood': return 34;
      case 'bloodSquirt': return 220;
      case 'bloodSlash': case 'axeChop': case 'bluntCrush': return 68;
      case 'sever': case 'boneCrack': return 85;
      case 'swordSlash': case 'heavySlash': case 'stab': case 'clubSwing': return 42;
      case 'bulletFlesh': case 'bulletRicochet': return 38;
      case 'bodyFall': return 70;
      case 'bowDraw': case 'crossbowReload': case 'ballistaReload':
      case 'rifleReload': case 'garandPing': case 'smgReload':
      case 'revolverReload': case 'musketReload': case 'cannonReload': case 'plasmaReload':
        return 140;
      case 'hoof': return 92;
      case 'step': return 80;
      default: return 32;
    }
  }

  play(kind: SoundKind, gainScale = 1, pan = 0) {
    if (!this.enabled || !this.ctx || !this.whiteBuf || !this.pinkBuf || !this.brownBuf || !this.dryBus || !this.wetBus || this.ctx.state !== 'running') return;
    const now = performance.now();
    if (now - (this.last[kind] ?? 0) < this.getGap(kind)) return;
    this.last[kind] = now;

    const ctx = this.ctx;
    const t = ctx.currentTime;
    const jitter = 0.91 + Math.random() * 0.18; // organic pitch/freq variation per shot
    const gScale = Math.max(0.08, Math.min(1.5, gainScale));

    // Per-voice panner feeding both dry and outdoor reverb wet buses
    const voiceOut = ctx.createGain();
    voiceOut.gain.value = gScale;
    const wetSend = ctx.createGain();
    wetSend.gain.value = 0;

    if (typeof ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.01) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-0.9, Math.min(0.9, pan));
      voiceOut.connect(p);
      p.connect(this.dryBus);
      p.connect(wetSend);
    } else {
      voiceOut.connect(this.dryBus);
      voiceOut.connect(wetSend);
    }
    wetSend.connect(this.wetBus);

    const setReverb = (amount: number) => {
      wetSend.gain.value = amount;
    };

    const saturate = (amount = 1) => {
      const ws = ctx.createWaveShaper();
      ws.curve = this.satCurve!;
      ws.oversample = '2x';
      const pre = ctx.createGain();
      pre.gain.value = amount;
      pre.connect(ws);
      ws.connect(voiceOut);
      return pre;
    };

    const noise = (
      buf: AudioBuffer,
      startOffset: number,
      dur: number,
      filterType: BiquadFilterType,
      f0: number,
      f1: number,
      q: number,
      gain: number,
      attack = 0.002,
      dest: AudioNode = voiceOut,
    ) => {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = filterType;
      f.frequency.setValueAtTime(Math.max(25, f0), t + startOffset);
      if (Math.abs(f1 - f0) > 10) {
        f.frequency.exponentialRampToValueAtTime(Math.max(25, f1), t + startOffset + dur);
      }
      f.Q.value = q;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + startOffset);
      g.gain.linearRampToValueAtTime(gain, t + startOffset + attack);
      g.gain.exponentialRampToValueAtTime(0.0008, t + startOffset + Math.max(attack + 0.01, dur));
      src.connect(f).connect(g).connect(dest);
      src.start(t + startOffset, Math.random() * Math.max(0.01, 1.5 - dur), dur + 0.02);
    };

    const tone = (
      type: OscillatorType,
      f0: number,
      f1: number,
      dur: number,
      gain: number,
      startOffset = 0,
      dest: AudioNode = voiceOut,
    ) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(18, f0), t + startOffset);
      o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + startOffset + dur);
      g.gain.setValueAtTime(gain, t + startOffset);
      g.gain.exponentialRampToValueAtTime(0.0008, t + startOffset + dur);
      o.connect(g).connect(dest);
      o.start(t + startOffset);
      o.stop(t + startOffset + dur + 0.02);
    };

    const white = this.whiteBuf;
    const pink = this.pinkBuf;
    const brown = this.brownBuf;
    const vol = 0.14;

    const sample = (bufs: AudioBuffer[], gain: number, rateJitter = 0.08, delay = 0, dest: AudioNode = voiceOut) => {
      if (!bufs.length) return;
      const src = ctx.createBufferSource();
      src.buffer = bufs[Math.floor(Math.random() * bufs.length)];
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * rateJitter;
      const g = ctx.createGain();
      g.gain.value = gain;
      src.connect(g).connect(dest);
      src.start(t + delay);
    };

    switch (kind) {
      // === REAL GUNSHOTS & ARTILLERY ===
      case 'pistolShot': {
        setReverb(0.42);
        const drive = saturate(1.9);
        // Supersonic muzzle whip-crack transient
        noise(white, 0, 0.028, 'highpass', 1900 * jitter, 900, 0.8, 0.56, 0.001, drive);
        // Sharp bark body
        noise(pink, 0, 0.14, 'bandpass', 1250 * jitter, 340, 0.72, 0.62, 0.0015, drive);
        // Chamber sub-thump
        tone('triangle', 225 * jitter, 46, 0.095, 0.44, 0, drive);
        // Tight echoing tail
        noise(brown, 0.012, 0.28, 'lowpass', 780, 140, 0.6, 0.28, 0.006);
        // Subtle hammer/slide metallic click
        noise(white, 0.045, 0.022, 'bandpass', 4200 * jitter, 2800, 3.2, 0.09, 0.001);
        break;
      }

      case 'rifleShot':
      case 'shot': {
        setReverb(0.62);
        const drive = saturate(2.4);
        // Brutal high-pressure supersonic ballistic crack
        noise(white, 0, 0.036, 'highpass', 2400 * jitter, 650, 0.7, 0.74, 0.0008, drive);
        // Mid-high punch blast wave
        noise(pink, 0, 0.19, 'bandpass', 1100 * jitter, 220, 0.65, 0.82, 0.0015, drive);
        // Deep rifle chest punch
        tone('sine', 165 * jitter, 36, 0.16, 0.64, 0, drive);
        // Rolling valley muzzle tail
        noise(brown, 0.018, 0.46, 'lowpass', 920 * jitter, 125, 0.55, 0.42, 0.01);
        // Metallic receiver / brass clink
        tone('square', 2850 * jitter, 1950, 0.026, 0.035, 0.055);
        break;
      }

      case 'smgShot': {
        setReverb(0.32);
        const drive = saturate(2.0);
        // Tight dry automatic crack
        noise(white, 0, 0.024, 'highpass', 2100 * jitter, 900, 0.85, 0.54, 0.0008, drive);
        noise(pink, 0, 0.095, 'bandpass', 1400 * jitter, 380, 0.8, 0.56, 0.0012, drive);
        tone('triangle', 200 * jitter, 52, 0.075, 0.36, 0, drive);
        // Mechanical bolt cycle slap
        noise(white, 0.038, 0.018, 'bandpass', 3600 * jitter, 2200, 2.5, 0.11, 0.001);
        break;
      }

      case 'musketShot': {
        setReverb(0.75);
        const drive = saturate(2.5);
        // Tiny flint/flashpan ignition sizzle right before boom
        noise(white, 0, 0.018, 'highpass', 3400 * jitter, 1800, 1.2, 0.22, 0.002);
        // Massive booming black-powder blast
        noise(white, 0.01, 0.048, 'highpass', 1650 * jitter, 520, 0.65, 0.62, 0.001, drive);
        noise(pink, 0.01, 0.32, 'lowpass', 1800 * jitter, 190, 0.55, 0.88, 0.003, drive);
        noise(brown, 0.014, 0.62, 'lowpass', 580 * jitter, 90, 0.5, 0.62, 0.008);
        tone('sine', 138 * jitter, 28, 0.24, 0.72, 0.01, drive);
        break;
      }

      case 'cannon': {
        setReverb(0.95);
        const drive = saturate(3.0);
        // Initial thunderous shockwave snap
        noise(white, 0, 0.085, 'highpass', 1200 * jitter, 360, 0.6, 0.72, 0.0015, drive);
        // Heavy roaring bronze-barrel discharge
        noise(pink, 0, 0.56, 'lowpass', 1450 * jitter, 110, 0.55, 0.95, 0.004, drive);
        // Earth-shaking sub-bass rumble
        noise(brown, 0, 1.15, 'lowpass', 360 * jitter, 52, 0.5, 0.92, 0.006);
        tone('sine', 88 * jitter, 18, 0.58, 0.95, 0, drive);
        tone('triangle', 54 * jitter, 20, 0.72, 0.58, 0.02);
        break;
      }

      case 'explosion': {
        setReverb(0.92);
        const drive = saturate(2.9);
        // 1. Instant supersonic blast snap
        noise(white, 0, 0.065, 'highpass', 1600 * jitter, 420, 0.65, 0.68, 0.001, drive);
        // 2. Massive fireball ripping roar
        noise(pink, 0, 0.68, 'bandpass', 720 * jitter, 130, 0.5, 0.92, 0.004, drive);
        // 3. Seismic sub-bass shockwave concussion
        noise(brown, 0, 1.08, 'lowpass', 340 * jitter, 48, 0.55, 0.96, 0.006);
        tone('sine', 96 * jitter, 20, 0.56, 0.96, 0, drive);
        // 4. Staggered debris / shrapnel / falling earth crackles
        for (let k = 0; k < 5; k++) {
          const delay = 0.075 + Math.random() * 0.42;
          noise(white, delay, 0.032 + Math.random() * 0.045, 'bandpass', 1400 + Math.random() * 2600, 700, 1.6, 0.14 + Math.random() * 0.14, 0.001);
        }
        break;
      }

      case 'fireRoar': {
        setReverb(0.45);
        // Turbulent furnace dragonfire / flame whoosh
        noise(brown, 0, 0.72, 'bandpass', 320 * jitter, 140, 0.75, 0.68, 0.055);
        noise(pink, 0, 0.58, 'bandpass', 920 * jitter, 420, 0.85, 0.48, 0.04);
        // High-frequency crackling ember pops
        for (let k = 0; k < 4; k++) {
          const d = 0.03 + Math.random() * 0.36;
          noise(white, d, 0.018 + Math.random() * 0.016, 'highpass', 3200 + Math.random() * 2200, 2200, 1.8, 0.15, 0.001);
        }
        break;
      }

      // === MELEE WEAPON SLASHES & SWINGS ===
      case 'swing':
        setReverb(0.18);
        noise(pink, 0, 0.16, 'bandpass', 620 * jitter, 280, 1.25, vol * 0.95, 0.014);
        break;

      case 'swordSlash': {
        // Razor-sharp steel blade slicing through air: crisp edge whistle + metallic ring + whoosh
        setReverb(0.24);
        // Low air displacement whoosh
        noise(pink, 0, 0.18, 'bandpass', 540 * jitter, 210, 0.95, 0.34, 0.018);
        // Fast high-velocity steel edge whistle sweeping downward
        noise(white, 0.008, 0.13, 'bandpass', 3200 * jitter, 980, 2.4, 0.28, 0.012);
        // Subtle metallic satin blade shimmer ("shiiing")
        tone('sine', 2950 * jitter, 1780, 0.12, 0.032, 0.004);
        tone('triangle', 4200 * jitter, 2600, 0.08, 0.018, 0.01);
        break;
      }

      case 'heavySlash': {
        // Massive zweihänder / dane axe / halberd / labrys / scythe air cleave
        setReverb(0.32);
        noise(brown, 0, 0.3, 'bandpass', 380 * jitter, 110, 0.72, 0.62, 0.03);
        noise(pink, 0.015, 0.24, 'bandpass', 960 * jitter, 260, 0.9, 0.44, 0.025);
        noise(white, 0.02, 0.16, 'bandpass', 2200 * jitter, 680, 1.8, 0.2, 0.02);
        tone('triangle', 148 * jitter, 62, 0.22, 0.14, 0.02);
        break;
      }

      case 'stab': {
        // Fast darting spear / rapier / trident / dagger thrust zip
        setReverb(0.18);
        noise(white, 0, 0.09, 'bandpass', 3800 * jitter, 1250, 2.1, 0.32, 0.006);
        noise(pink, 0, 0.1, 'bandpass', 1400 * jitter, 520, 1.3, 0.26, 0.008);
        tone('sine', 1650 * jitter, 620, 0.07, 0.03, 0.002);
        break;
      }

      case 'clubSwing': {
        // Thick blunt warhammer / maul / boulder club / staff heavy whoosh
        setReverb(0.22);
        noise(brown, 0, 0.24, 'lowpass', 520 * jitter, 140, 0.7, 0.56, 0.026);
        noise(pink, 0.01, 0.18, 'bandpass', 420 * jitter, 175, 1.0, 0.32, 0.02);
        break;
      }

      case 'bladeDraw': {
        // Crisp metallic unsheathing ring ("shing!")
        setReverb(0.35);
        noise(white, 0, 0.2, 'bandpass', 4800 * jitter, 2400, 3.8, 0.16, 0.015);
        tone('sine', 2480 * jitter, 3120, 0.24, 0.045, 0.01);
        tone('sine', 3720 * jitter, 4280, 0.2, 0.028, 0.02);
        break;
      }

      // === RANGED LAUNCHES (BOW, CROSSBOW, THROWING, SIEGE) ===
      case 'bow': {
        // Real physically-modeled Karplus-Strong longbow release + riser body + feathered launch rush!
        setReverb(0.32);
        const drive = saturate(1.45);
        sample(this.bowBufs, 0.96, 0.075, 0, drive);
        break;
      }

      case 'crossbow': {
        // Real forged steel crossbow latch CLACK + Karplus-Strong steel prod + bolt zip!
        setReverb(0.36);
        const drive = saturate(1.55);
        sample(this.xbowBufs, 0.95, 0.07, 0, drive);
        break;
      }

      case 'arrowWhiz': {
        // Real Doppler helical feathered arrow screaming past!
        setReverb(0.22);
        sample(this.whizBufs, 0.72, 0.12);
        break;
      }

      // === REAL MECHANICAL RELOADS ===
      case 'bowDraw':
        setReverb(0.18);
        sample(this.bowDrawBufs, 0.72, 0.08);
        break;
      case 'crossbowReload':
        setReverb(0.26);
        sample(this.xbowReloadBufs, 0.85, 0.06);
        break;
      case 'ballistaReload':
        setReverb(0.45);
        sample(this.ballistaReloadBufs, 0.88, 0.06);
        break;
      case 'rifleReload':
        setReverb(0.24);
        sample(this.rifleReloadBufs, 0.86, 0.05);
        break;
      case 'garandPing':
        setReverb(0.48);
        sample(this.garandPingBufs, 0.92, 0.04);
        break;
      case 'smgReload':
        setReverb(0.22);
        sample(this.smgReloadBufs, 0.85, 0.05);
        break;
      case 'revolverReload':
        setReverb(0.24);
        sample(this.revolverReloadBufs, 0.84, 0.06);
        break;
      case 'musketReload':
        setReverb(0.32);
        sample(this.musketReloadBufs, 0.86, 0.06);
        break;
      case 'cannonReload':
        setReverb(0.5);
        sample(this.cannonReloadBufs, 0.9, 0.05);
        break;
      case 'plasmaReload':
        setReverb(0.28);
        sample(this.plasmaReloadBufs, 0.8, 0.06);
        break;

      case 'throwBlade': {
        // Spinning shuriken / pilum / javelin whistling whip throw
        setReverb(0.2);
        noise(white, 0, 0.11, 'bandpass', 3900 * jitter, 1500, 2.8, 0.24, 0.008);
        tone('sine', 1950 * jitter, 1150, 0.09, 0.045, 0.004);
        tone('sine', 2480 * jitter, 1620, 0.07, 0.028, 0.032);
        break;
      }

      case 'grenadeThrow': {
        // Burning black-powder fuse hiss + arm whip whoosh
        setReverb(0.22);
        noise(pink, 0, 0.16, 'bandpass', 720 * jitter, 310, 1.1, 0.28, 0.012);
        // Crackling fuse sizzle
        noise(white, 0.01, 0.36, 'highpass', 3800 * jitter, 2400, 1.4, 0.16, 0.01);
        for (let k = 0; k < 3; k++) {
          noise(white, 0.04 + k * 0.09, 0.018, 'bandpass', 5200, 2800, 2.2, 0.12, 0.001);
        }
        break;
      }

      case 'ballista': {
        // Massive siege torsion arm THWANG-BOOM + spear roar
        setReverb(0.68);
        const drive = saturate(2.1);
        noise(white, 0, 0.045, 'bandpass', 2400 * jitter, 680, 1.4, 0.56, 0.001, drive);
        noise(brown, 0, 0.36, 'lowpass', 560 * jitter, 110, 0.65, 0.72, 0.004, drive);
        tone('triangle', 210 * jitter, 44, 0.28, 0.64, 0, drive);
        tone('sawtooth', 320 * jitter, 78, 0.18, 0.22, 0.006);
        // Heavy harpoon tearing air
        noise(white, 0.02, 0.22, 'bandpass', 3100 * jitter, 820, 1.8, 0.34, 0.01);
        break;
      }

      case 'catapult': {
        // Heavy timber arm creak + colossal counterweight thud + flaming boulder whoosh
        setReverb(0.72);
        // Wooden frame creak
        tone('sawtooth', 112 * jitter, 68, 0.14, 0.16, 0);
        // Timber slam release
        tone('sine', 92 * jitter, 30, 0.28, 0.62, 0.02);
        noise(brown, 0.01, 0.42, 'lowpass', 480 * jitter, 95, 0.6, 0.72, 0.008);
        // Flaming projectile rushing upward
        noise(pink, 0.04, 0.48, 'bandpass', 680 * jitter, 220, 0.8, 0.44, 0.03);
        break;
      }

      // === VISCERAL BLOOD, GORE, FLESH, ARROWS & BULLET IMPACTS ===
      case 'flesh': {
        // Dense muted melon/steak impact thud — subtle & punchy, NOT annoying!
        setReverb(0.16);
        noise(brown, 0, 0.11, 'lowpass', 480 * jitter, 140, 0.8, 0.36, 0.002);
        noise(pink, 0, 0.055, 'bandpass', 780 * jitter, 360, 0.95, 0.14, 0.001);
        tone('sine', 148 * jitter, 46, 0.11, 0.28);
        break;
      }

      case 'bloodSlash': {
        // Real film foley: sharp cabbage/steel slice + muted wet leather chamois thud (NO screeching squelch!)
        setReverb(0.18);
        const drive = saturate(1.4);
        noise(white, 0, 0.055, 'bandpass', 2400 * jitter, 820, 1.3, 0.26, 0.001, drive);
        noise(brown, 0, 0.12, 'lowpass', 520 * jitter, 130, 0.75, 0.44, 0.002, drive);
        tone('sine', 155 * jitter, 42, 0.11, 0.3, 0, drive);
        noise(pink, 0.012, 0.1, 'bandpass', 760 * jitter, 320, 1.05, 0.16, 0.005);
        break;
      }

      case 'bloodSquirt': {
        // Soft, realistic soaked-chamois wet tap (low volume, damped, never shrill!)
        setReverb(0.14);
        sample(this.bloodBufs, 0.32, 0.1);
        break;
      }

      case 'sever': {
        // Brutal realistic dismemberment: heavy cleave + crisp leather-wrapped celery bone snap + deep thud
        setReverb(0.28);
        const drive = saturate(1.85);
        noise(white, 0, 0.075, 'bandpass', 2100 * jitter, 580, 1.2, 0.44, 0.001, drive);
        // Short dry celery-in-leather bone snap
        noise(white, 0.008, 0.028, 'bandpass', 2600 * jitter, 980, 2.2, 0.38, 0.0008, drive);
        tone('triangle', 260 * jitter, 52, 0.085, 0.36, 0.008, drive);
        // Deep visceral body thud
        tone('sine', 124 * jitter, 30, 0.19, 0.5, 0, drive);
        noise(brown, 0, 0.2, 'lowpass', 460 * jitter, 105, 0.72, 0.52, 0.002, drive);
        // Subtle dampened wet chamois texture tail (NO screechy whistle!)
        noise(pink, 0.018, 0.14, 'bandpass', 680 * jitter, 280, 1.1, 0.16, 0.006);
        break;
      }

      case 'arrowFlesh': {
        // Physically-modeled broadhead flesh puncture + dead tissue THUNK + wet arterial tail + shaft buzz!
        setReverb(0.24);
        const drive = saturate(1.55);
        sample(this.arrowFleshBufs, 0.96, 0.09, 0, drive);
        break;
      }

      case 'arrowArmor': {
        // Inharmonic circular steel plate modal synthesis + arrowhead scrape + shaft clatter!
        setReverb(0.38);
        sample(this.arrowArmorBufs, 0.9, 0.085);
        break;
      }

      case 'arrowWood': {
        // Resonant hollow oak shield/plank THOCK + birch shaft rattle!
        setReverb(0.22);
        sample(this.arrowWoodBufs, 0.92, 0.1);
        break;
      }

      case 'bulletFlesh': {
        // Brutal supersonic bullet/musket ball meat impact ("THWACK-SMACK!" + wet mist)
        setReverb(0.24);
        const drive = saturate(2.4);
        noise(white, 0, 0.028, 'bandpass', 3400 * jitter, 950, 1.5, 0.56, 0.0008, drive);
        tone('sine', 190 * jitter, 38, 0.14, 0.62, 0, drive);
        noise(brown, 0, 0.16, 'lowpass', 680 * jitter, 125, 0.75, 0.58, 0.0015, drive);
        // Wet exit spray splatter
        noise(pink, 0.014, 0.18, 'bandpass', 1750 * jitter, 490, 3.2, 0.32, 0.004);
        break;
      }

      case 'bulletRicochet': {
        // Authentic metal bullet ricochet ("PING-ZIIING!")
        setReverb(0.45);
        tone('sine', 3420 * jitter, 1240, 0.24, 0.18);
        tone('triangle', 4880 * jitter, 1960, 0.18, 0.1);
        noise(white, 0, 0.04, 'highpass', 3800 * jitter, 1800, 2.4, 0.28, 0.001);
        break;
      }

      case 'axeChop': {
        // Meaty heavy axe/halberd/dane/zweihänder chop sinking into flesh & bone!
        setReverb(0.24);
        const drive = saturate(2.2);
        noise(white, 0, 0.055, 'bandpass', 2400 * jitter, 700, 1.5, 0.48, 0.001, drive);
        tone('sine', 152 * jitter, 34, 0.18, 0.56, 0, drive);
        noise(brown, 0, 0.22, 'lowpass', 580 * jitter, 115, 0.7, 0.58, 0.002, drive);
        // Wet chopping tear
        noise(pink, 0.012, 0.18, 'bandpass', 1420 * jitter, 460, 2.8, 0.32, 0.004);
        break;
      }

      case 'bluntCrush': {
        // Heavy warhammer / maul / club bone-shattering crush!
        setReverb(0.32);
        const drive = saturate(2.5);
        tone('sine', 112 * jitter, 26, 0.28, 0.68, 0, drive);
        tone('triangle', 220 * jitter, 48, 0.16, 0.4, 0, drive);
        noise(brown, 0, 0.28, 'lowpass', 480 * jitter, 90, 0.65, 0.68, 0.002, drive);
        // Crunch snap
        noise(white, 0.006, 0.042, 'bandpass', 2600 * jitter, 900, 2.4, 0.34, 0.001, drive);
        break;
      }

      case 'boneCrack': {
        // Sharp dry bone snapping crack!
        setReverb(0.2);
        const drive = saturate(2.0);
        noise(white, 0, 0.026, 'bandpass', 3600 * jitter, 1150, 3.0, 0.44, 0.0008, drive);
        noise(white, 0.018, 0.022, 'bandpass', 2800 * jitter, 950, 3.4, 0.28, 0.001, drive);
        tone('triangle', 580 * jitter, 140, 0.048, 0.22, 0, drive);
        break;
      }

      case 'clang': {
        setReverb(0.34);
        const drive = saturate(1.6);
        tone('square', 1320 * jitter, 790, 0.14, 0.1, 0, drive);
        tone('sine', 2420 * jitter, 1960, 0.28, 0.11);
        tone('sine', 3380 * jitter, 2890, 0.2, 0.055, 0.004);
        noise(white, 0, 0.065, 'highpass', 2600 * jitter, 1500, 2.0, 0.28, 0.001, drive);
        break;
      }

      case 'helmetDing': {
        // Resonant hollow steel helmet headshot *PING-DONG*!
        setReverb(0.45);
        tone('sine', 1840 * jitter, 1690, 0.36, 0.22);
        tone('sine', 2760 * jitter, 2580, 0.28, 0.12);
        tone('triangle', 920 * jitter, 780, 0.22, 0.14);
        noise(white, 0, 0.042, 'highpass', 3200 * jitter, 1700, 2.0, 0.32, 0.001);
        break;
      }

      case 'shield': {
        setReverb(0.26);
        tone('triangle', 380 * jitter, 118, 0.22, 0.34);
        tone('sine', 155 * jitter, 52, 0.16, 0.28);
        noise(pink, 0, 0.14, 'bandpass', 980 * jitter, 310, 1.4, 0.38, 0.002);
        noise(white, 0, 0.04, 'bandpass', 2200 * jitter, 900, 1.8, 0.22, 0.001);
        break;
      }

      case 'shieldMetal': {
        // Heavy ringing steel kite/heater shield block
        setReverb(0.36);
        tone('sine', 640 * jitter, 420, 0.28, 0.2);
        tone('sine', 1480 * jitter, 1180, 0.24, 0.14);
        tone('triangle', 260 * jitter, 92, 0.18, 0.24);
        noise(white, 0, 0.055, 'highpass', 2200 * jitter, 1200, 1.6, 0.3, 0.001);
        break;
      }

      case 'woodBreak': {
        // Shattering wooden shield / siege catapult splinters
        setReverb(0.32);
        const drive = saturate(2.1);
        noise(brown, 0, 0.24, 'lowpass', 620 * jitter, 140, 0.75, 0.56, 0.002, drive);
        for (let k = 0; k < 5; k++) {
          const d = k * 0.028 + Math.random() * 0.02;
          noise(white, d, 0.036, 'bandpass', 1400 + Math.random() * 2200, 620, 2.6, 0.26, 0.001, drive);
        }
        tone('triangle', 210 * jitter, 68, 0.15, 0.32, 0, drive);
        break;
      }

      case 'bodyFall': {
        // Heavy dead body slamming into turf/stone
        setReverb(0.24);
        tone('sine', 96 * jitter, 30, 0.22, 0.42);
        noise(brown, 0, 0.2, 'lowpass', 360 * jitter, 95, 0.7, 0.44, 0.004);
        noise(pink, 0.015, 0.12, 'bandpass', 880 * jitter, 360, 1.4, 0.16, 0.006);
        break;
      }

      case 'thud':
        tone('sine', 115 * jitter, 38, 0.18, vol * 1.45);
        noise(brown, 0, 0.11, 'lowpass', 420, 140, 1, vol * 1.35, 0.002);
        break;
      case 'smash':
        setReverb(0.42);
        tone('sine', 88 * jitter, 24, 0.38, vol * 2.3);
        noise(brown, 0, 0.32, 'lowpass', 380, 90, 0.7, vol * 2.4, 0.002);
        noise(pink, 0, 0.14, 'bandpass', 960, 320, 1.1, vol * 1.3, 0.001);
        break;
      case 'spring':
        noise(white, 0, 0.08, 'bandpass', 1680 * jitter, 800, 1.1, vol * 1.65, 0.001);
        tone('triangle', 385 * jitter, 72, 0.13, vol * 1.1);
        break;
      case 'step':
        noise(brown, 0, 0.1, 'bandpass', 290 * jitter, 150, 0.65, vol * 0.45, 0.005);
        tone('sine', 96 * jitter, 46, 0.085, vol * 0.3);
        break;
      case 'hoof':
        noise(pink, 0, 0.09, 'bandpass', 520 * jitter, 260, 1.4, vol * 0.88, 0.002);
        tone('triangle', 148 * jitter, 54, 0.085, vol * 0.75);
        break;
      case 'horn':
        setReverb(0.75);
        tone('triangle', 165, 166, 0.88, vol * 1.55);
        tone('triangle', 247, 249, 0.74, vol * 1.05);
        tone('sawtooth', 328, 330, 0.86, vol * 0.24);
        break;
      case 'magic':
        setReverb(0.55);
        tone('sine', 520 * jitter, 1280, 0.24, vol * 0.95);
        tone('triangle', 840 * jitter, 320, 0.34, vol * 0.72);
        noise(pink, 0, 0.28, 'bandpass', 1800, 620, 1.8, vol * 1.2, 0.015);
        break;
      case 'plasma': {
        setReverb(0.32);
        const drive = saturate(1.8);
        tone('sawtooth', 1650 * jitter, 180, 0.17, vol * 1.15, 0, drive);
        tone('sine', 2250 * jitter, 260, 0.14, vol * 0.85, 0, drive);
        tone('sine', 160 * jitter, 42, 0.12, vol * 1.25, 0, drive);
        noise(white, 0, 0.04, 'highpass', 2600, 900, 1.4, vol * 0.8, 0.001);
        break;
      }
      case 'roar':
        setReverb(0.62);
        tone('sawtooth', 142 * jitter, 64, 0.52, vol * 1.2);
        noise(brown, 0, 0.48, 'bandpass', 420 * jitter, 180, 1.05, vol * 2.1, 0.03);
        noise(pink, 0.02, 0.38, 'bandpass', 950 * jitter, 380, 1.2, vol * 1.1, 0.04);
        break;
      case 'dash':
        noise(pink, 0, 0.16, 'bandpass', 1550, 420, 1.2, vol * 1.2, 0.004);
        tone('sine', 420, 175, 0.14, vol * 0.65);
        break;
      case 'perfectDodge':
        setReverb(0.45);
        tone('sine', 880, 1760, 0.22, vol * 1.25);
        tone('triangle', 1320, 2640, 0.28, vol * 0.85);
        tone('sine', 160, 52, 0.32, vol * 1.45);
        break;
      case 'ult':
        setReverb(0.68);
        tone('sawtooth', 220, 440, 0.38, vol * 1.0);
        tone('triangle', 660, 1320, 0.45, vol * 1.15);
        noise(pink, 0, 0.42, 'bandpass', 950, 320, 0.85, vol * 2.2, 0.01);
        break;
      case 'headshot':
        setReverb(0.28);
        noise(white, 0, 0.1, 'bandpass', 2100, 900, 1.4, vol * 2.1, 0.001);
        tone('sine', 195, 56, 0.12, vol * 1.65);
        tone('triangle', 1580, 2120, 0.16, vol * 1.0);
        tone('sine', 2640, 2320, 0.24, vol * 0.65);
        break;
    }
  }

  dispose() {
    if (this.ctx) void this.ctx.close();
    this.ctx = null;
  }
}
