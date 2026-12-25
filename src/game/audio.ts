import { rand } from './util';
import pistolSfxUrl from '../assets/sfx/pistol.mp3';
import shotgunSfxUrl from '../assets/sfx/shotgun.mp3';
import shotgunPumpSfxUrl from '../assets/sfx/shotgun_pump.mp3';
import rifleSfxUrl from '../assets/sfx/rifle.mp3';
import sniperSfxUrl from '../assets/sfx/sniper.mp3';
import handgunClickSfxUrl from '../assets/sfx/handgun_click.mp3';
import swordSlashSfxUrl from '../assets/sfx/sword_slash.mp3';
import swordSlash2SfxUrl from '../assets/sfx/sword_slash2.mp3';
import swordHitSfxUrl from '../assets/sfx/sword_hit.mp3';
import swordGoreSfxUrl from '../assets/sfx/sword_gore.mp3';
import zombieGroan1Url from '../assets/sfx/zombie_groan1.mp3';
import zombieGroan2Url from '../assets/sfx/zombie_groan2.mp3';
import zombieRoar1Url from '../assets/sfx/zombie_roar1.mp3';
import zombieRoar2Url from '../assets/sfx/zombie_roar2.mp3';
import zombieAttackUrl from '../assets/sfx/zombie_attack.mp3';
import zombieDeathUrl from '../assets/sfx/zombie_death.mp3';
import goreSquishUrl from '../assets/sfx/gore_squish.mp3';
import alarmSfxUrl from '../assets/sfx/alarm.mp3';
import shieldClang1Url from '../assets/sfx/shield_clang1.mp3';
import shieldClang2Url from '../assets/sfx/shield_clang2.mp3';
import alienLaserUrl from '../assets/sfx/alien_laser.mp3';
import trexRoarUrl from '../assets/sfx/trex_roar.mp3';
import wolfGrowlUrl from '../assets/sfx/wolf_growl.mp3';
import magicCastUrl from '../assets/sfx/magic_cast.mp3';
import magicBoltUrl from '../assets/sfx/magic_bolt.mp3';
import fireballUrl from '../assets/sfx/fireball.mp3';
import witchCackleUrl from '../assets/sfx/witch_cackle.mp3';
import demonRoarUrl from '../assets/sfx/demon_roar.mp3';
import demonKingLaughUrl from '../assets/sfx/demon_king_laugh.mp3';
import skeletonRoarUrl from '../assets/sfx/skeleton_roar.mp3';

export type GunSfxKind = 'pistol' | 'shotgun' | 'rifle' | 'sniper' | 'staff' | 'revolver';

type SampleKey =
  | 'pistol'
  | 'shotgun'
  | 'shotgun_pump'
  | 'rifle'
  | 'sniper'
  | 'handgun_click'
  | 'sword_slash'
  | 'sword_slash2'
  | 'sword_hit'
  | 'sword_gore'
  | 'zombie_groan1'
  | 'zombie_groan2'
  | 'zombie_roar1'
  | 'zombie_roar2'
  | 'zombie_attack'
  | 'zombie_death'
  | 'gore_squish'
  | 'alarm'
  | 'shield_clang1'
  | 'shield_clang2'
  | 'alien_laser'
  | 'trex_roar'
  | 'wolf_growl'
  | 'magic_cast'
  | 'magic_bolt'
  | 'fireball'
  | 'witch_cackle'
  | 'demon_roar'
  | 'demon_king_laugh'
  | 'skeleton_roar';

const SAMPLE_URLS: Record<SampleKey, string> = {
  pistol: pistolSfxUrl,
  shotgun: shotgunSfxUrl,
  shotgun_pump: shotgunPumpSfxUrl,
  rifle: rifleSfxUrl,
  sniper: sniperSfxUrl,
  handgun_click: handgunClickSfxUrl,
  sword_slash: swordSlashSfxUrl,
  sword_slash2: swordSlash2SfxUrl,
  sword_hit: swordHitSfxUrl,
  sword_gore: swordGoreSfxUrl,
  zombie_groan1: zombieGroan1Url,
  zombie_groan2: zombieGroan2Url,
  zombie_roar1: zombieRoar1Url,
  zombie_roar2: zombieRoar2Url,
  zombie_attack: zombieAttackUrl,
  zombie_death: zombieDeathUrl,
  gore_squish: goreSquishUrl,
  alarm: alarmSfxUrl,
  shield_clang1: shieldClang1Url,
  shield_clang2: shieldClang2Url,
  alien_laser: alienLaserUrl,
  trex_roar: trexRoarUrl,
  wolf_growl: wolfGrowlUrl,
  magic_cast: magicCastUrl,
  magic_bolt: magicBoltUrl,
  fireball: fireballUrl,
  witch_cackle: witchCackleUrl,
  demon_roar: demonRoarUrl,
  demon_king_laugh: demonKingLaughUrl,
  skeleton_roar: skeletonRoarUrl,
};

interface Opt {
  pan?: number;
  rev?: number;
  delay?: number;
  attack?: number;
  filter?: { type: BiquadFilterType; f0: number; f1?: number; q?: number };
}

/** Fully synthesized sound engine (no assets). */
export class Sfx {
  ctx: AudioContext | null = null;
  volume = 0.7;
  private bus!: GainNode;
  private lp!: BiquadFilterNode;
  private master!: GainNode;
  private comp!: DynamicsCompressorNode;
  private rev!: GainNode;
  private noiseBuf!: AudioBuffer;
  private snapBuf!: AudioBuffer;
  private samples: Partial<Record<SampleKey, AudioBuffer>> = {};
  private last: Record<string, number> = {};
  private muffle = 0;

  init() {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const c = new AC();
    this.ctx = c;
    this.master = c.createGain();
    this.master.gain.value = this.volume;
    this.comp = c.createDynamicsCompressor();
    this.comp.threshold.value = -10;
    this.comp.knee.value = 18;
    this.comp.ratio.value = 6;
    this.comp.attack.value = 0.002;
    this.comp.release.value = 0.14;
    this.lp = c.createBiquadFilter();
    this.lp.type = 'lowpass';
    this.lp.frequency.value = 20000;
    this.bus = c.createGain();
    this.bus.connect(this.lp);
    this.lp.connect(this.comp);
    this.comp.connect(this.master);
    this.master.connect(c.destination);

    // noise buffer (full-spectrum white + subtle pink warmth)
    const len = c.sampleRate * 2;
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // shaped explosive snap impulse buffer for authentic gunfire crack
    const sLen = Math.floor(c.sampleRate * 0.09);
    this.snapBuf = c.createBuffer(1, sLen, c.sampleRate);
    const sd = this.snapBuf.getChannelData(0);
    for (let i = 0; i < sLen; i++) {
      const t = i / sLen;
      const env = Math.exp(-t * 16) * (t < 0.04 ? t / 0.04 : 1);
      sd[i] = Math.tanh((Math.random() * 2 - 1) * 2.6) * env;
    }

    // outdoor street reverb impulse (short tight reflections + fading dusk tail)
    const conv = c.createConvolver();
    const rl = Math.floor(c.sampleRate * 2.1);
    const ir = c.createBuffer(2, rl, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      for (let i = 0; i < rl; i++) {
        const t = i / rl;
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.0);
      }
      // early wall slapbacks
      const slap1 = Math.floor(c.sampleRate * (ch === 0 ? 0.068 : 0.074));
      const slap2 = Math.floor(c.sampleRate * (ch === 0 ? 0.145 : 0.162));
      if (slap1 < rl) data[slap1] += 0.55;
      if (slap2 < rl) data[slap2] += 0.28;
    }
    conv.buffer = ir;
    this.rev = c.createGain();
    this.rev.gain.value = 0.55;
    this.rev.connect(conv);
    conv.connect(this.lp);

    this.startAmbient();
    this.loadRealSamples();
  }

  private loadRealSamples() {
    const c = this.ctx;
    if (!c) return;
    (Object.keys(SAMPLE_URLS) as SampleKey[]).forEach((key) => {
      void fetch(SAMPLE_URLS[key])
        .then((r) => r.arrayBuffer())
        .then((ab) => c.decodeAudioData(ab))
        .then((buf) => {
          this.samples[key] = buf;
        })
        .catch(() => {
          /* fallback to WebAudio synth if decoding unavailable */
        });
    });
  }

  private playSample(key: SampleKey, vol: number, rate = 1, o: Opt = {}): boolean {
    const buf = this.samples[key];
    if (!buf || !this.ctx) return false;
    this.burst(buf, vol, rate, o);
    return true;
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  /** 0 = clear, 1 = very muffled (used for slow-mo / low health) */
  setMuffle(m: number) {
    if (!this.ctx) return;
    if (Math.abs(m - this.muffle) < 0.02) return;
    this.muffle = m;
    const f = 20000 * Math.pow(0.03, m);
    this.lp.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.08);
  }

  private ok(name: string, gap: number) {
    if (!this.ctx) return false;
    const t = performance.now();
    if (t - (this.last[name] ?? 0) < gap) return false;
    this.last[name] = t;
    return true;
  }

  private route(node: AudioNode, pan = 0, rev = 0) {
    const c = this.ctx!;
    let out: AudioNode = node;
    if (pan !== 0) {
      const p = c.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      out.connect(p);
      out = p;
    }
    out.connect(this.bus);
    if (rev > 0) {
      const g = c.createGain();
      g.gain.value = rev;
      out.connect(g);
      g.connect(this.rev);
    }
  }

  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, o: Opt = {}) {
    const c = this.ctx!;
    const t = c.currentTime + (o.delay ?? 0);
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + (o.attack ?? 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = osc;
    if (o.filter) {
      const f = c.createBiquadFilter();
      f.type = o.filter.type;
      f.frequency.setValueAtTime(o.filter.f0, t);
      if (o.filter.f1) f.frequency.exponentialRampToValueAtTime(o.filter.f1, t + dur);
      f.Q.value = o.filter.q ?? 1;
      node.connect(f);
      node = f;
    }
    node.connect(g);
    this.route(g, o.pan, o.rev);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private noise(dur: number, vol: number, o: Opt = {}) {
    const c = this.ctx!;
    const t = c.currentTime + (o.delay ?? 0);
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + (o.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = src;
    if (o.filter) {
      const f = c.createBiquadFilter();
      f.type = o.filter.type;
      f.frequency.setValueAtTime(o.filter.f0, t);
      if (o.filter.f1) f.frequency.exponentialRampToValueAtTime(o.filter.f1, t + dur);
      f.Q.value = o.filter.q ?? 1;
      node.connect(f);
      node = f;
    }
    node.connect(g);
    this.route(g, o.pan, o.rev);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }

  private startAmbient() {
    const c = this.ctx!;
    // wind
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 380;
    bp.Q.value = 0.7;
    const g = c.createGain();
    g.gain.value = 0.05;
    const lfo = c.createOscillator();
    lfo.frequency.value = 0.12;
    const lg = c.createGain();
    lg.gain.value = 0.03;
    lfo.connect(lg);
    lg.connect(g.gain);
    lfo.start();
    src.connect(bp);
    bp.connect(g);
    g.connect(this.bus);
    src.start();
    // low drone
    const o1 = c.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.value = 41;
    const o2 = c.createOscillator();
    o2.type = 'sawtooth';
    o2.frequency.value = 41.6;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 120;
    const dg = c.createGain();
    dg.gain.value = 0.035;
    o1.connect(f);
    o2.connect(f);
    f.connect(dg);
    dg.connect(this.bus);
    o1.start();
    o2.start();
  }

  // ---------- effects ----------
  private burst(buf: AudioBuffer, vol: number, rate = 1, o: Opt = {}) {
    const c = this.ctx!;
    const t = c.currentTime + (o.delay ?? 0);
    const src = c.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = c.createGain();
    g.gain.setValueAtTime(Math.max(0.0002, vol), t);
    let node: AudioNode = src;
    if (o.filter) {
      const f = c.createBiquadFilter();
      f.type = o.filter.type;
      f.frequency.setValueAtTime(o.filter.f0, t);
      if (o.filter.f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.filter.f1), t + buf.duration / Math.max(0.25, rate));
      f.Q.value = o.filter.q ?? 1;
      node.connect(f);
      node = f;
    }
    node.connect(g);
    this.route(g, o.pan, o.rev);
    src.start(t);
  }

  /** Real recorded sword whoosh + metallic blade ring */
  slash(power = 1, pan = 0) {
    if (!this.ok('slash', 55)) return;
    const heavy = power > 1.2;
    const key: SampleKey = heavy || Math.random() < 0.5 ? 'sword_slash2' : 'sword_slash';
    const rate = heavy ? rand(0.76, 0.86) : rand(0.95, 1.12);
    if (this.playSample(key, (heavy ? 0.95 : 0.78) * Math.min(1.2, power), rate, { pan, rev: 0.18 })) {
      return;
    }
    const p = rand(0.92, 1.09);
    this.noise(heavy ? 0.25 : 0.17, 0.48 * power, {
      pan,
      rev: 0.14,
      attack: heavy ? 0.025 : 0.015,
      filter: { type: 'bandpass', f0: (heavy ? 2400 : 3400) * p, f1: (heavy ? 380 : 620) * p, q: 1.5 },
    });
    this.tone('triangle', (heavy ? 1850 : 2650) * p, (heavy ? 620 : 980) * p, 0.13, 0.075 * power, {
      pan,
      rev: 0.22,
      attack: 0.012,
      filter: { type: 'highpass', f0: 900 },
    });
  }

  /** Real recorded sword cutting flesh + visceral sub-punch */
  hitFlesh(power = 1, pan = 0) {
    if (!this.ok('hit', 25)) return;
    const p = rand(0.88, 1.12);
    const played = this.playSample('sword_hit', 0.95 * Math.min(1.3, power), p, { pan, rev: 0.15 });
    // deep visceral cleave punch underneath the real sample
    this.tone('sine', 165 * p, 36, 0.18, (played ? 0.65 : 1.05) * power, { pan });
    if (!played) {
      this.noise(0.055, 0.55 * power, { pan, filter: { type: 'bandpass', f0: 3600 * p, f1: 1100, q: 1.1 }, attack: 0.002 });
      this.noise(0.24, 0.85 * power, { pan, rev: 0.18, filter: { type: 'lowpass', f0: 1900 * p, f1: 200, q: 2.2 }, attack: 0.004 });
    }
  }

  /** Real recorded gore cleave + wet squish + brutal bone-snap & arterial gush for dismemberment */
  sever(kind: 'head' | 'armL' | 'armR' | 'legL' | 'legR' | 'torso', pan = 0) {
    if (!this.ok('sever', 35)) return;
    const heavy = kind === 'head' || kind === 'torso';
    const p = rand(0.9, 1.08);
    this.playSample('sword_gore', heavy ? 1.15 : 0.92, heavy ? rand(0.84, 0.96) : p, { pan, rev: 0.24 });
    this.playSample('gore_squish', heavy ? 0.95 : 0.72, rand(0.88, 1.14), { pan, rev: 0.16 });
    // crisp double bone snap layered on top!
    this.burst(this.snapBuf, heavy ? 0.8 : 0.62, 1.35 * p, { pan, filter: { type: 'bandpass', f0: 2600, q: 1.1 } });
    this.burst(this.snapBuf, heavy ? 0.58 : 0.45, 1.85 * p, { pan, delay: 0.022, filter: { type: 'highpass', f0: 1800 } });
    this.tone('sine', heavy ? 140 : 165, 28, heavy ? 0.28 : 0.22, heavy ? 0.95 : 0.72, { pan });
    this.noise(heavy ? 0.36 : 0.25, heavy ? 0.32 : 0.22, {
      pan,
      delay: 0.03,
      rev: 0.2,
      attack: 0.015,
      filter: { type: 'bandpass', f0: 2100 * p, f1: 520, q: 2.4 },
    });
  }

  /** Soft wet fleshy bounce when a severed head or limb hits pavement */
  gibBounce(vol = 0.5, pan = 0) {
    if (!this.ok('gib', 65)) return;
    const p = rand(0.85, 1.2);
    this.tone('sine', 120 * p, 42, 0.1, 0.38 * vol, { pan });
    this.noise(0.11, 0.28 * vol, { pan, filter: { type: 'lowpass', f0: 950 * p, f1: 180, q: 2.2 } });
  }

  /** Crisp supersonic meat-thwack on bullet impact */
  bulletHit(pan = 0) {
    if (!this.ok('bhit', 25)) return;
    const p = rand(0.88, 1.14);
    this.playSample('sword_hit', 0.45, rand(1.15, 1.35), { pan });
    this.burst(this.snapBuf, 0.45, 1.6 * p, { pan, filter: { type: 'bandpass', f0: 2800, q: 1.0 } });
    this.tone('sine', 125 * p, 34, 0.16, 0.85, { pan });
  }

  /** Real studio-recorded firearm gunshots + magic staff & revolver */
  gun(kind: GunSfxKind = 'pistol') {
    if (kind === 'staff') {
      this.fireballCast(1.05, 0);
      this.magicCast(0.8, 0);
      return;
    }
    if (kind === 'revolver') {
      this.revolverShot(1.2, 0);
      return;
    }
    const gap = kind === 'rifle' ? 40 : 48;
    if (!this.ok('gun', gap)) return;
    const p = rand(0.95, 1.05);
    const vol = kind === 'shotgun' ? 1.25 : kind === 'sniper' ? 1.3 : kind === 'rifle' ? 1.05 : 1.08;
    const rev = kind === 'sniper' ? 0.65 : kind === 'shotgun' ? 0.52 : 0.35;
    const played = this.playSample(kind, vol, p, { rev });

    // Chest-punch sub thump + mechanical follow-up
    const subFreq = kind === 'sniper' ? 140 : kind === 'shotgun' ? 155 : kind === 'rifle' ? 175 : 185;
    this.tone('sine', subFreq * p, 30, kind === 'sniper' ? 0.32 : 0.2, played ? 0.55 : 1.15, { attack: 0.001 });

    if (!played) {
      this.burst(this.snapBuf, 1.2, 0.92 * p, { rev });
      this.noise(0.32, 0.95, { rev, attack: 0.001, filter: { type: 'lowpass', f0: 4400 * p, f1: 160, q: 0.7 } });
    }

    if (kind === 'shotgun') {
      // Real Mossberg pump-action rack right after the blast!
      this.playSample('shotgun_pump', 0.85, rand(0.96, 1.04), { delay: 0.28, rev: 0.12 });
    } else if (kind === 'sniper') {
      // Heavy bolt cycle sound after thunderous crack!
      this.playSample('shotgun_pump', 0.72, rand(1.18, 1.28), { delay: 0.42, rev: 0.14 });
    } else {
      // Tiny brass casing bounce ping!
      const cf = kind === 'rifle' ? rand(4200, 5000) : rand(5200, 6100);
      this.tone('sine', cf, cf * 0.96, 0.04, 0.038, { delay: rand(0.3, 0.42), pan: rand(0.25, 0.65), rev: 0.22 });
    }
  }

  empty() {
    if (!this.ok('empty', 140)) return;
    if (!this.playSample('handgun_click', 0.85, rand(0.95, 1.05))) {
      this.tone('square', 1500, 900, 0.03, 0.12);
    }
  }

  reload(stage: number, kind?: GunSfxKind) {
    if (!this.ctx) return;
    if (stage === 0) {
      if (!this.playSample('handgun_click', 0.75, 0.92)) {
        this.noise(0.04, 0.3, { filter: { type: 'highpass', f0: 2500 } });
      }
    } else {
      const key: SampleKey = kind === 'shotgun' || kind === 'sniper' || kind === 'rifle' ? 'shotgun_pump' : 'handgun_click';
      if (!this.playSample(key, 0.85, kind === 'rifle' ? 1.18 : 1.0)) {
        this.noise(0.05, 0.4, { filter: { type: 'highpass', f0: 1800 } });
      }
    }
  }

  step(vol = 1, surface = 0) {
    if (!this.ok('step', 90)) return;
    const f = surface === 2 ? 1800 : surface === 0 ? 600 : 1100;
    this.noise(0.07, 0.22 * vol, { filter: { type: 'lowpass', f0: f, f1: f * 0.4, q: 0.8 }, pan: rand(-0.1, 0.1) });
    this.tone('sine', 90, 50, 0.06, 0.12 * vol);
  }

  roll() {
    if (!this.ok('roll', 200)) return;
    this.noise(0.32, 0.4, { filter: { type: 'bandpass', f0: 900, f1: 1800, q: 0.6 }, attack: 0.05 });
    this.tone('sine', 110, 55, 0.12, 0.2);
    this.noise(0.12, 0.35, { delay: 0.34, filter: { type: 'lowpass', f0: 500, f1: 150 } });
    this.tone('sine', 85, 40, 0.14, 0.5, { delay: 0.35 });
  }

  perfect() {
    if (!this.ok('perfect', 400)) return;
    this.tone('sine', 660, 1320, 0.5, 0.12, { attack: 0.02, rev: 0.6 });
    this.tone('sine', 990, 1980, 0.6, 0.08, { attack: 0.02, delay: 0.04, rev: 0.6 });
    this.noise(0.5, 0.25, { filter: { type: 'bandpass', f0: 3000, f1: 400, q: 0.8 } });
  }

  denied() {
    if (!this.ok('denied', 200)) return;
    this.tone('sawtooth', 160, 90, 0.12, 0.14, { filter: { type: 'lowpass', f0: 500 } });
  }

  hurt() {
    if (!this.ok('hurt', 250)) return;
    this.tone('sawtooth', 210, 120, 0.3, 0.38, { filter: { type: 'bandpass', f0: 900, f1: 500, q: 1.5 }, rev: 0.2 });
    this.noise(0.25, 0.2, { filter: { type: 'bandpass', f0: 1200, q: 1 } });
    this.tone('sine', 90, 40, 0.2, 0.7);
  }

  groan(pitch = 1, vol = 1, pan = 0) {
    if (!this.ok('groan', 200)) return;
    const key: SampleKey = Math.random() < 0.5 ? 'zombie_groan1' : 'zombie_groan2';
    if (this.playSample(key, 0.52 * vol, pitch * rand(0.88, 1.08), { pan, rev: 0.35 })) return;
    const f = rand(70, 100) * pitch;
    this.tone('sawtooth', f * 1.3, f * 0.7, 1.0, 0.25 * vol, {
      pan,
      rev: 0.4,
      attack: 0.15,
      filter: { type: 'bandpass', f0: 520, f1: 300, q: 2.5 },
    });
    this.noise(0.9, 0.12 * vol, { pan, rev: 0.4, attack: 0.2, filter: { type: 'bandpass', f0: 800, f1: 400, q: 2 } });
  }

  roar(vol = 1, pan = 0) {
    if (!this.ok('roar', 240)) return;
    const key: SampleKey = Math.random() < 0.5 ? 'zombie_roar1' : 'zombie_roar2';
    if (this.playSample(key, 0.65 * vol, rand(0.88, 1.08), { pan, rev: 0.32 })) return;
    const f = rand(95, 140);
    this.tone('sawtooth', f * 1.6, f * 0.8, 0.45, 0.35 * vol, {
      pan,
      rev: 0.3,
      attack: 0.04,
      filter: { type: 'bandpass', f0: 850, f1: 400, q: 1.8 },
    });
    this.noise(0.4, 0.3 * vol, { pan, attack: 0.03, filter: { type: 'bandpass', f0: 1500, f1: 600, q: 1.2 } });
  }

  zombieAttack(vol = 1, pan = 0) {
    if (!this.ok('zatk', 220)) return;
    if (this.playSample('zombie_attack', 0.6 * vol, rand(0.92, 1.15), { pan, rev: 0.22 })) return;
    this.roar(vol * 0.8, pan);
  }

  alarm(vol = 1, pan = 0, isSiren = false) {
    if (!this.ok('alarm', 650)) return;
    if (this.playSample('alarm', (isSiren ? 0.72 : 0.58) * vol, isSiren ? 0.78 : 1.12, { pan, rev: 0.52 })) return;
    this.tone('square', isSiren ? 620 : 880, isSiren ? 960 : 660, 0.45, 0.2 * vol, { pan, rev: 0.4 });
  }

  alienLaser(heavy = false, vol = 1, pan = 0) {
    if (!this.ok('laser', 65)) return;
    if (this.playSample('alien_laser', (heavy ? 0.72 : 0.56) * vol, heavy ? rand(0.75, 0.88) : rand(0.95, 1.18), { pan, rev: 0.25 })) return;
    this.tone('sawtooth', heavy ? 780 : 1240, 180, 0.16, 0.28 * vol, { pan });
  }

  dinoRoar(big = false, vol = 1, pan = 0) {
    if (!this.ok('dino', 420)) return;
    if (this.playSample('trex_roar', (big ? 0.95 : 0.65) * vol, big ? rand(0.78, 0.92) : rand(1.15, 1.38), { pan, rev: 0.48 })) return;
    this.roar(vol, pan);
  }

  wolfGrowl(vol = 1, pan = 0) {
    if (!this.ok('wolf', 360)) return;
    if (this.playSample('wolf_growl', 0.62 * vol, rand(0.92, 1.15), { pan, rev: 0.28 })) return;
    this.groan(1.3, vol, pan);
  }

  magicCast(vol = 1, pan = 0) {
    if (!this.ok('magic', 85)) return;
    const key: SampleKey = Math.random() < 0.5 ? 'magic_cast' : 'magic_bolt';
    if (this.playSample(key, 0.58 * vol, rand(0.92, 1.12), { pan, rev: 0.34 })) return;
    this.tone('sine', 520, 1280, 0.22, 0.24 * vol, { pan, rev: 0.4 });
  }

  fireballCast(vol = 1, pan = 0) {
    if (!this.ok('fireball', 110)) return;
    if (this.playSample('fireball', 0.72 * vol, rand(0.9, 1.1), { pan, rev: 0.38 })) return;
    this.noise(0.28, 0.35 * vol, { pan, filter: { type: 'lowpass', f0: 900, f1: 180 } });
  }

  witchCackle(vol = 1, pan = 0) {
    if (!this.ok('witch', 2400)) return;
    if (this.playSample('witch_cackle', 0.65 * vol, rand(0.94, 1.08), { pan, rev: 0.4 })) return;
    this.groan(1.5, vol * 0.7, pan);
  }

  demonRoar(vol = 1, pan = 0, big = false) {
    if (!this.ok('demon', big ? 900 : 520)) return;
    const key: SampleKey = big ? 'demon_king_laugh' : Math.random() < 0.6 ? 'demon_roar' : 'skeleton_roar';
    if (this.playSample(key, (big ? 0.92 : 0.68) * vol, big ? rand(0.84, 0.96) : rand(0.88, 1.08), { pan, rev: 0.52 })) return;
    this.roar(vol, pan);
  }

  revolverShot(vol = 1, pan = 0) {
    if (!this.ok('revshot', 65)) return;
    if (this.playSample('pistol', 0.9 * vol, rand(0.76, 0.86), { pan, rev: 0.38 })) {
      this.tone('triangle', 140, 48, 0.16, 0.5 * vol, { pan });
      return;
    }
    this.noise(0.2, 0.55 * vol, { pan, filter: { type: 'lowpass', f0: 1900, f1: 260 } });
  }

  shieldClang(vol = 1, pan = 0) {
    if (!this.ok('clang', 70)) return;
    const key: SampleKey = Math.random() < 0.5 ? 'shield_clang1' : 'shield_clang2';
    if (this.playSample(key, 0.7 * vol, rand(0.92, 1.14), { pan, rev: 0.25 })) return;
    this.tone('triangle', 1420, 620, 0.18, 0.35 * vol, { pan, rev: 0.3 });
  }

  bowShot(heavy = false, vol = 1, pan = 0) {
    if (!this.ok('bow', 75)) return;
    const p = rand(0.92, 1.1);
    if (heavy) {
      // Mechanical crossbow snap + heavy string twang
      this.burst(this.snapBuf, 0.55 * vol, 1.5 * p, { pan, filter: { type: 'bandpass', f0: 1900, q: 1.2 } });
      this.tone('triangle', 260 * p, 95, 0.16, 0.48 * vol, { pan, rev: 0.16 });
    } else {
      // Crisp longbow string release + feathered arrow whoosh
      this.tone('triangle', 320 * p, 120, 0.12, 0.34 * vol, { pan, rev: 0.14 });
      this.noise(0.11, 0.22 * vol, { pan, filter: { type: 'bandpass', f0: 3200, f1: 900, q: 1.6 } });
    }
  }

  death(pan = 0, big = false) {
    if (!this.ok('death', 90)) return;
    if (this.playSample('zombie_death', (big ? 0.85 : 0.62), big ? 0.76 : rand(0.92, 1.1), { pan, rev: 0.32 })) {
      this.tone('sine', 70, 30, 0.3, 0.55, { pan, delay: 0.18 });
      return;
    }
    this.tone('sawtooth', 150, 45, big ? 0.9 : 0.6, 0.3, { pan, rev: 0.4, filter: { type: 'lowpass', f0: 700, f1: 120 } });
    this.noise(0.25, 0.4, { pan, delay: 0.25, filter: { type: 'lowpass', f0: 400, f1: 80 } });
    this.tone('sine', 70, 30, 0.3, 0.8, { pan, delay: 0.25 });
  }

  heartbeat(vol = 1) {
    if (!this.ok('heart', 300)) return;
    this.tone('sine', 62, 38, 0.14, 0.9 * vol);
    this.tone('sine', 56, 34, 0.16, 0.6 * vol, { delay: 0.19 });
  }

  pickup() {
    this.tone('sine', 600, 900, 0.1, 0.18);
    this.tone('sine', 900, 1300, 0.14, 0.16, { delay: 0.08 });
  }

  breath(vol = 1) {
    if (!this.ok('breath', 700)) return;
    this.noise(0.5, 0.12 * vol, { attack: 0.18, filter: { type: 'bandpass', f0: 1100, f1: 700, q: 0.8 } });
  }

  thud(vol = 1) {
    this.tone('sine', 90, 35, 0.18, 0.6 * vol);
    this.noise(0.1, 0.2 * vol, { filter: { type: 'lowpass', f0: 400, f1: 100 } });
  }

  drip(pan = 0) {
    if (!this.ok('drip', 90)) return;
    this.tone('sine', 1100 + rand(-150, 150), 380, 0.07, 0.06, { pan, rev: 0.3 });
  }

  win() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.6, 0.15, { delay: i * 0.14, rev: 0.5 }));
  }
}
