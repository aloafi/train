// محرك الصوت: إيقاعات مولّدة بالكامل عبر Web Audio (بدون ملفات = تحميل فوري)

export const SOUNDS = [
  { id: 'tick', name: 'تيك تيك' },
  { id: 'drum', name: 'طبل' },
  { id: 'clap', name: 'تصفيق' },
  { id: 'groove', name: 'إيقاع حماسي' },
];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.volume = 0.8;
    this.muted = false;
    this.live = new Set();
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      this.comp = this.ctx.createDynamicsCompressor();
      this.comp.threshold.value = -10;
      this.comp.ratio.value = 4;
      this.master.connect(this.comp).connect(this.ctx.destination);
      this.applyVolume();
      const len = this.ctx.sampleRate * 0.5;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended' && !this.paused) this.ctx.resume();
    return this.ctx;
  }

  get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  applyVolume() {
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
  }
  setVolume(v) { this.volume = v; this.applyVolume(); }
  setMuted(m) { this.muted = m; this.applyVolume(); }

  pause() { this.paused = true; return this.ctx && this.ctx.suspend(); }
  resume() { this.paused = false; return this.ctx && this.ctx.resume(); }

  track(node, t) {
    const rec = { node, t };
    this.live.add(rec);
    node.onended = () => this.live.delete(rec);
  }
  // إيقاف أي صوت مجدول في المستقبل (عند التخطي)
  cancelFuture() {
    const now = this.now;
    for (const rec of this.live) {
      if (rec.t > now - 0.005) { try { rec.node.stop(); } catch (_) { /* */ } }
    }
    this.live.clear();
  }

  env(t, peak, decay, attack = 0.002) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return g;
  }

  osc(type, f, t, dur, dest, f2) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur * 0.8);
    o.connect(dest);
    o.start(t);
    o.stop(t + dur + 0.02);
    this.track(o, t);
  }

  noiseHit(t, dur, filterType, freq, q, peak, dest = this.master) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.env(t, peak, dur, 0.001);
    src.connect(f).connect(g).connect(dest);
    src.start(t, Math.random() * 0.3);
    src.stop(t + dur + 0.03);
    this.track(src, t);
  }

  // صوت «تيك» خشبي
  tick(t, accent, soft = 1) {
    const g = this.env(t, (accent ? 0.9 : 0.6) * soft, 0.055);
    g.connect(this.master);
    this.osc('sine', accent ? 2350 : 1760, t, 0.07, g);
    const g2 = this.env(t, (accent ? 0.35 : 0.22) * soft, 0.03);
    g2.connect(this.master);
    this.osc('triangle', accent ? 4700 : 3520, t, 0.04, g2);
    this.noiseHit(t, 0.012, 'highpass', 5000, 0.7, 0.25 * soft);
  }

  kick(t, peak = 1) {
    const g = this.env(t, peak, 0.32, 0.003);
    g.connect(this.master);
    this.osc('sine', 155, t, 0.34, g, 42);
    this.noiseHit(t, 0.015, 'lowpass', 1500, 0.5, 0.25 * peak);
  }

  clap(t, peak = 0.8) {
    for (let i = 0; i < 3; i++) this.noiseHit(t + i * 0.011, 0.025, 'bandpass', 1350, 1.4, peak * 0.7);
    this.noiseHit(t + 0.033, 0.14, 'bandpass', 1250, 1.1, peak);
  }

  hat(t, peak = 0.25) {
    this.noiseHit(t, 0.04, 'highpass', 8000, 0.8, peak);
  }

  // عدّة واحدة بحسب نوع الإيقاع المختار
  beat(kind, t, idx, spb, soft = 1) {
    const accent = idx % 4 === 0;
    switch (kind) {
      case 'drum':
        this.kick(t, (accent ? 1 : 0.75) * soft);
        if (accent) this.tick(t, true, 0.35 * soft);
        break;
      case 'clap':
        this.clap(t, (accent ? 0.95 : 0.7) * soft);
        break;
      case 'groove':
        if (idx % 2 === 0) this.kick(t, 0.95 * soft);
        else this.clap(t, 0.7 * soft);
        this.hat(t + spb / 2, 0.22 * soft);
        if (accent) this.hat(t, 0.15 * soft);
        break;
      default:
        this.tick(t, accent, soft);
    }
  }

  // نغمة الانطلاق والنهاية
  chime(t, notes = [784, 988, 1175], step = 0.09) {
    notes.forEach((f, i) => {
      const g = this.env(t + i * step, 0.35, 0.5, 0.01);
      g.connect(this.master);
      this.osc('triangle', f, t + i * step, 0.55, g);
      const g2 = this.env(t + i * step, 0.12, 0.35, 0.01);
      g2.connect(this.master);
      this.osc('sine', f * 2, t + i * step, 0.4, g2);
    });
  }

  applause(t) {
    for (let i = 0; i < 46; i++) {
      const dt = Math.random() * 1.8;
      this.noiseHit(t + dt, 0.03 + Math.random() * 0.04, 'bandpass', 900 + Math.random() * 1600, 1.2, 0.12 + Math.random() * 0.15 * (1 - dt / 2));
    }
  }

  preview(kind, bpm = 100) {
    const ctx = this.ensure();
    const spb = 60 / bpm;
    const t0 = ctx.currentTime + 0.05;
    for (let i = 0; i < 4; i++) this.beat(kind, t0 + i * spb, i, spb);
  }
}

export const audio = new AudioEngine();

// التعليق الصوتي
let arVoice = null;
export function initVoices() {
  if (!('speechSynthesis' in window)) return Promise.resolve(false);
  return new Promise((res) => {
    const pick = () => {
      const vs = speechSynthesis.getVoices();
      arVoice = vs.find((v) => /^ar[-_]SA/i.test(v.lang)) || vs.find((v) => /^ar/i.test(v.lang)) || null;
      res(!!arVoice);
    };
    pick();
    if (!arVoice) {
      speechSynthesis.onvoiceschanged = pick;
      setTimeout(() => res(!!arVoice), 1500);
    }
  });
}
export function say(text) {
  if (!arVoice || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = arVoice;
    u.lang = arVoice.lang;
    u.rate = 1.02;
    u.volume = 1;
    speechSynthesis.speak(u);
  } catch (_) { /* */ }
}
export const hasArabicVoice = () => !!arVoice;
