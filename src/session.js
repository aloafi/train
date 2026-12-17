import { audio } from './audio.js';

export function buildTimeline(items, { bpm, rest }) {
  const spb = 60 / bpm;
  const segs = [];
  const events = [];
  let t = 0;
  segs.push({ type: 'countin', start: 0, dur: 6 * spb });
  for (let i = 0; i < 4; i++) events.push({ t: (i + 2) * spb, idx: i, soft: 0.8 });
  t = 6 * spb;
  items.forEach((it, i) => {
    const dur = it.reps * it.ex.bpr * spb;
    segs.push({ type: 'ex', ex: it.ex, reps: it.reps, item: i, start: t, dur });
    const beats = it.reps * it.ex.bpr;
    for (let b = 0; b < beats; b++) events.push({ t: t + b * spb, idx: b, soft: 1 });
    t += dur;
    if (rest > 0 && i < items.length - 1) {
      segs.push({ type: 'rest', start: t, dur: rest, item: i + 1, next: items[i + 1].ex });
      events.push({ t: t + 0.05, chime: 'rest' });
      for (let k = 3; k >= 1; k--) if (rest > k) events.push({ t: t + rest - k, idx: 1, soft: 0.45, kindOverride: 'tick' });
      t += rest;
    }
  });
  events.push({ t, chime: 'finish' });
  segs.push({ type: 'done', start: t, dur: Infinity });
  events.sort((a, b) => a.t - b.t);
  return { segs, events, total: t, spb };
}

export class Session {
  constructor(items, settings) {
    this.items = items;
    this.settings = { ...settings };
    this.tl = buildTimeline(items, this.settings);
    this.ptr = 0;
    this.paused = false;
    this.timer = null;
  }

  start() {
    const ctx = audio.ensure();
    audio.resume();
    this.t0 = ctx.currentTime + 0.2;
    this.ptr = 0;
    this.timer = setInterval(() => this.schedule(), 25);
    this.schedule();
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    audio.cancelFuture();
    if (this.paused) audio.resume();
    this.paused = false;
  }

  elapsed() {
    return Math.max(0, audio.now - this.t0);
  }

  schedule() {
    const look = audio.now - this.t0 + 0.15;
    const ev = this.tl.events;
    while (this.ptr < ev.length && ev[this.ptr].t < look) {
      const e = ev[this.ptr++];
      const at = this.t0 + e.t;
      if (at < audio.now - 0.03) continue;
      if (e.chime === 'rest') audio.chime(at, [659, 523], 0.12);
      else if (e.chime === 'finish') {
        audio.chime(at, [784, 988, 1175, 1568], 0.1);
        audio.applause(at + 0.2);
      } else audio.beat(e.kindOverride || this.settings.sound, at, e.idx, this.tl.spb, e.soft);
    }
  }

  segIndexAt(t) {
    const s = this.tl.segs;
    for (let i = s.length - 1; i >= 0; i--) if (t >= s[i].start) return i;
    return 0;
  }

  state() {
    const t = this.elapsed();
    const i = this.segIndexAt(t);
    const seg = this.tl.segs[i];
    const local = t - seg.start;
    const beat = local / this.tl.spb;
    return { t, i, seg, local, beat, total: this.tl.total, spb: this.tl.spb };
  }

  seek(target) {
    audio.cancelFuture();
    target = Math.max(0, Math.min(this.tl.total, target));
    this.t0 = audio.now - target;
    const ev = this.tl.events;
    this.ptr = ev.findIndex((e) => e.t >= target - 0.001);
    if (this.ptr < 0) this.ptr = ev.length;
    this.schedule();
  }

  exSegs() {
    return this.tl.segs.filter((s) => s.type === 'ex');
  }

  next() {
    const st = this.state();
    const exs = this.exSegs();
    const cur = st.seg.type === 'ex' ? st.seg.item : st.seg.type === 'rest' ? st.seg.item - 1 : -1;
    const nx = exs.find((s) => s.item > cur);
    this.seek(nx ? nx.start : this.tl.total);
  }

  prev() {
    const st = this.state();
    const exs = this.exSegs();
    if (st.seg.type === 'ex') {
      if (st.local > 2 || st.seg.item === 0) return this.seek(st.seg.start);
      return this.seek(exs[st.seg.item - 1].start);
    }
    if (st.seg.type === 'rest') return this.seek(exs[st.seg.item - 1].start);
    if (st.seg.type === 'done') return this.seek(exs[exs.length - 1].start);
    this.seek(0);
  }

  setBpm(bpm) {
    const st = this.state();
    const frac = st.seg.dur === Infinity ? 0 : st.local / st.seg.dur;
    this.settings.bpm = bpm;
    this.tl = buildTimeline(this.items, this.settings);
    const ns = this.tl.segs[st.i];
    this.seek(ns.start + (ns.dur === Infinity ? 0 : frac * ns.dur));
  }

  togglePause() {
    this.paused = !this.paused;
    if (this.paused) audio.pause(); else audio.resume();
    return this.paused;
  }
}
