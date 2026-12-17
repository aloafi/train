import '@fontsource/baloo-bhaijaan-2/arabic-500.css';
import '@fontsource/baloo-bhaijaan-2/arabic-700.css';
import '@fontsource/baloo-bhaijaan-2/arabic-800.css';
import '@fontsource/baloo-bhaijaan-2/latin-700.css';
import './style.css';
import { EXERCISES, PRESETS, IDLE, CHEER, byId, exDuration } from './exercises.js';
import { audio, SOUNDS, initVoices, say, hasArabicVoice } from './audio.js';
import { Session } from './session.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const nf = new Intl.NumberFormat('ar-SA-u-nu-arab');
const n = (x) => nf.format(x);
const pad = (x) => n(x).padStart(2, n(0));
const mmss = (s) => `${pad(Math.floor(s / 60))}:${pad(Math.floor(s % 60))}`;
const durText = (s) => {
  if (s < 60) return `${n(Math.round(s))} ث`;
  const m = Math.floor(s / 60), r = Math.round(s % 60);
  return r ? `${n(m)} د ${n(r)} ث` : `${n(m)} د`;
};
const defReps = (ex) => (ex.bpr === 1 ? 16 : ex.bpr === 2 ? 12 : 6);

// ---------- الحالة ----------
const store = {
  get() { try { return JSON.parse(localStorage.getItem('tabour') || 'null'); } catch (_) { return null; } },
  set(v) { try { localStorage.setItem('tabour', JSON.stringify(v)); } catch (_) { /* */ } },
};
const saved = store.get() || {};
const state = {
  routine: saved.routine || PRESETS[0].items.map(([id, reps]) => ({ id, reps })),
  bpm: saved.bpm || 100,
  sound: saved.sound || 'tick',
  rest: saved.rest ?? 8,
  voice: saved.voice ?? true,
  muted: false,
  previewId: 'jacks',
  filter: 'الكل',
};
state.routine = state.routine.filter((r) => byId[r.id]);
const persist = () => store.set({ routine: state.routine, bpm: state.bpm, sound: state.sound, rest: state.rest, voice: state.voice });

// رابط مشاركة
function readHash() {
  const h = new URLSearchParams(location.hash.slice(1));
  if (!h.get('r')) return false;
  const items = h.get('r').split(',').map((s) => s.split('.')).filter(([id]) => byId[id]).map(([id, r]) => ({ id, reps: Math.max(1, Math.min(60, +r || defReps(byId[id]))) }));
  if (!items.length) return false;
  state.routine = items;
  if (+h.get('bpm')) state.bpm = Math.max(60, Math.min(150, +h.get('bpm')));
  if (SOUNDS.some((s) => s.id === h.get('s'))) state.sound = h.get('s');
  if (h.has('rest')) state.rest = Math.max(0, Math.min(30, +h.get('rest') || 0));
  return true;
}
const fromLink = readHash();

let thumbs = {};
let stage = null;

// ---------- المجموعات الجاهزة ----------
function presetDuration(p) {
  return p.items.reduce((a, [id, reps]) => a + exDuration(byId[id], reps, p.bpm), 0) + Math.max(0, p.items.length - 1) * state.rest + (6 * 60) / p.bpm;
}
function renderPresets() {
  $('#presetGrid').innerHTML = PRESETS.map((p, i) => `
    <article class="card preset reveal" style="transition-delay:${i * 80}ms">
      <div class="preset-top ${p.color}">
        <span class="preset-tag">${p.tag}</span>
        ${p.items.slice(0, 3).map(([id]) => `<img data-thumb="${id}" alt="">`).join('')}
      </div>
      <div class="preset-body">
        <h3>${p.name}</h3>
        <div class="preset-meta"><span>⏱ ${durText(presetDuration(p))}</span><span>♩ ${n(p.bpm)} عدّة/د</span></div>
        <div class="preset-list">${p.items.map(([id]) => `<span>${byId[id].name}</span>`).join('')}</div>
        <div class="preset-actions">
          <button class="btn btn-primary btn-sm" data-start="${p.id}">ابدأ</button>
          <button class="btn btn-ghost btn-sm" data-load="${p.id}">خصّص</button>
        </div>
      </div>
    </article>`).join('');
}

// ---------- المكتبة ----------
const LEVELS = ['الكل', 'خفيف', 'متوسط', 'نشيط', 'هادئ'];
function renderFilters() {
  $('#filters').innerHTML = LEVELS.map((l) => `<button class="filter ${l === state.filter ? 'on' : ''}" data-filter="${l}">${l}</button>`).join('');
}
function renderLibrary() {
  $('#exGrid').innerHTML = EXERCISES.map((ex, i) => `
    <article class="card ex-card" data-id="${ex.id}" style="animation-delay:${i * 35}ms" tabindex="0" aria-label="${ex.name}">
      <span class="count-badge"></span>
      <div class="thumb skeleton"><img data-thumb="${ex.id}" alt=""></div>
      <div class="ex-meta">
        <h3>${ex.name}</h3>
        <p>${ex.desc}</p>
        <div class="tags"><span class="lvl-${ex.level}">${ex.level}</span><span>${n(ex.bpr)} ${ex.bpr === 1 ? 'عدّة' : 'عدّات'}/تكرار</span></div>
      </div>
      <button class="ex-add" data-add="${ex.id}"><svg class="ic" viewBox="0 0 24 24" style="width:16px;height:16px"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>أضف</button>
    </article>`).join('');
  applyFilter();
}
function applyFilter() {
  $$('.ex-card').forEach((c) => c.classList.toggle('hide', state.filter !== 'الكل' && byId[c.dataset.id].level !== state.filter));
}
function updateBadges(bumpId) {
  const counts = {};
  state.routine.forEach((r) => (counts[r.id] = (counts[r.id] || 0) + 1));
  $$('.ex-card').forEach((c) => {
    const k = counts[c.dataset.id] || 0;
    c.classList.toggle('added', k > 0);
    const b = $('.count-badge', c);
    b.textContent = k > 1 ? `${n(k)}×` : '✓';
    if (bumpId === c.dataset.id) { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
  });
}

// ---------- المجموعة ----------
const ico = {
  up: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};
function routineDuration() {
  const items = state.routine;
  if (!items.length) return 0;
  return items.reduce((a, r) => a + exDuration(byId[r.id], r.reps, state.bpm), 0) + (items.length - 1) * state.rest + (6 * 60) / state.bpm;
}
function renderRoutine(animIdx = -1) {
  const ol = $('#routine');
  ol.innerHTML = state.routine.map((r, i) => {
    const ex = byId[r.id];
    return `<li class="r-item" style="${i === animIdx || animIdx === -2 ? '' : 'animation:none'}">
      <span class="r-num">${n(i + 1)}</span>
      <img src="${thumbs[r.id] || ''}" alt="">
      <div class="r-name">${ex.name}<small>≈ ${durText(exDuration(ex, r.reps, state.bpm))}</small></div>
      <div class="stepper"><button data-dec="${i}" aria-label="أقل">−</button><output>${n(r.reps)}</output><button data-inc="${i}" aria-label="أكثر">+</button></div>
      <div class="r-tools">
        <button data-up="${i}" aria-label="لأعلى">${ico.up}</button>
        <button data-down="${i}" aria-label="لأسفل">${ico.down}</button>
      </div>
      <button class="r-tools r-del" data-del="${i}" aria-label="حذف" style="border:none;background:none;padding:0;width:24px;height:24px;display:grid;place-items:center">${ico.del}</button>
    </li>`;
  }).join('');
  $('#routineEmpty').classList.toggle('hidden', state.routine.length > 0);
  $('#startRoutine').disabled = state.routine.length === 0;
  $('#routineDur').textContent = state.routine.length ? `≈ ${durText(routineDuration())}` : '—';
  $$('#routine .r-del svg').forEach((s) => { s.style.width = '16px'; s.style.height = '16px'; s.style.fill = 'none'; s.style.stroke = 'currentColor'; s.style.strokeWidth = '3'; s.style.strokeLinecap = 'round'; });
  updateBadges();
  persist();
}

// ---------- الإعدادات ----------
function renderSettings() {
  const r = $('#bpm');
  r.value = state.bpm;
  r.style.setProperty('--p', `${((state.bpm - 60) / 90) * 100}%`);
  $('#bpmOut').textContent = `${n(state.bpm)} عدّة/دقيقة`;
  const bp = [['هادئ', 76], ['متوسط', 100], ['حماسي', 124]];
  $('#bpmChips').innerHTML = bp.map(([l, v]) => `<button data-bpm="${v}" class="${Math.abs(state.bpm - v) < 2 ? 'on' : ''}">${l}</button>`).join('');
  $('#soundChips').innerHTML = SOUNDS.map((s) => `<button data-sound="${s.id}" class="${state.sound === s.id ? 'on' : ''}">${s.name}</button>`).join('');
  $('#restChips').innerHTML = [0, 5, 8, 12, 20].map((v) => `<button data-rest="${v}" class="${state.rest === v ? 'on' : ''}">${v ? `${n(v)} ث` : 'بدون'}</button>`).join('');
  const vb = $('#voice');
  vb.setAttribute('aria-checked', String(state.voice && hasArabicVoice()));
  vb.disabled = !hasArabicVoice();
  $('#voiceHint').textContent = hasArabicVoice() ? 'ينطق اسم كل تمرين قبل بدايته' : 'غير متاح على هذا المتصفح';
  if (stage) stage.bpm = state.bpm;
}

// ---------- الصور المصغّرة ----------
function applyThumbs() {
  $$('img[data-thumb]').forEach((img) => {
    const src = thumbs[img.dataset.thumb];
    if (src && img.src !== src) {
      img.src = src;
      img.closest('.thumb')?.classList.remove('skeleton');
    }
  });
  $$('#routine img').forEach((img, i) => { const r = state.routine[i]; if (r) img.src = thumbs[r.id] || ''; });
}

// ---------- المعاينة ----------
let heroAuto = true;
let heroTimer = null;
function setPreview(id, fromUser = false) {
  state.previewId = id;
  const ex = byId[id];
  $('#heroName').textContent = ex.name;
  $('#builderName').textContent = ex.name;
  $$('.ex-card').forEach((c) => c.classList.toggle('previewing', c.dataset.id === id));
  stage?.preview(ex, state.bpm);
  if (fromUser) {
    heroAuto = false;
    clearTimeout(heroTimer);
    heroTimer = setTimeout(() => (heroAuto = true), 15000);
  }
}
function stepPreview(d) {
  const i = EXERCISES.findIndex((e) => e.id === state.previewId);
  setPreview(EXERCISES[(i + d + EXERCISES.length) % EXERCISES.length].id, true);
}
setInterval(() => {
  if (!heroAuto || playerOpen) return;
  const i = EXERCISES.findIndex((e) => e.id === state.previewId);
  setPreview(EXERCISES[(i + 1) % EXERCISES.length].id);
}, 7000);

// اختيار مكان عرض المجسّم (البطل أو لوحة التصميم)
const slotRatio = new Map();
function pickSlot() {
  if (!stage || playerOpen) return;
  const hero = slotRatio.get('heroSlot') || 0;
  const b = slotRatio.get('builderSlot') || 0;
  const builderVisible = getComputedStyle($('.mini-stage')).display !== 'none';
  stage.attach(b > hero && builderVisible ? $('#builderSlot') : $('#heroSlot'));
}
const slotIO = new IntersectionObserver((en) => {
  en.forEach((e) => slotRatio.set(e.target.id, e.intersectionRatio));
  pickSlot();
}, { threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] });

// ---------- المشغّل ----------
let session = null;
let playerOpen = false;
let rafId = 0;
let lastSeg = -1;
let lastRep = -1;
let lastCount = -1;
let wakeLock = null;
let idleTimer = null;
const player = $('#player');

function itemsFrom(list) {
  return list.map((r) => ({ ex: byId[r.id], reps: r.reps }));
}

async function openPlayer(list, opts = {}) {
  if (!list.length) return;
  audio.ensure();
  audio.setMuted(state.muted);
  const settings = { bpm: opts.bpm || state.bpm, rest: state.rest, sound: state.sound };
  session?.stop();
  session = new Session(itemsFrom(list), settings);
  session.list = list;
  playerOpen = true;
  player.classList.add('open');
  player.classList.remove('paused');
  player.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
  buildSegBar();
  lastSeg = -1; lastRep = -1; lastCount = -1;
  $('#done').classList.remove('show');
  $('#rest').classList.remove('show');
  if (stage) {
    stage.attach($('#playerSlot'));
    stage.setDriver(driver);
    stage.zoom = 1.22;
  }
  session.start();
  if (state.voice) say('استعدّوا');
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (_) { /* */ }
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(tick);
  pokeIdle();
}

function closePlayer() {
  session?.stop();
  session = null;
  playerOpen = false;
  player.classList.remove('open', 'paused', 'idle');
  player.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  cancelAnimationFrame(rafId);
  try { speechSynthesis.cancel(); } catch (_) { /* */ }
  wakeLock?.release?.();
  wakeLock = null;
  if (document.fullscreenElement) document.exitFullscreen?.();
  if (stage) {
    stage.setDriver(null);
    stage.camOverride = null;
    stage.zoom = 1;
    setPreview(state.previewId);
    slotRatio.clear();
    stage.container = null;
    stage.attach($('#heroSlot'));
    requestAnimationFrame(pickSlot);
  }
}

function driver() {
  if (!session) return { ex: IDLE, beat: 0, active: false };
  const st = session.state();
  const s = st.seg;
  if (s.type === 'ex') return { ex: s.ex, beat: st.beat, active: !session.paused };
  if (s.type === 'countin') return { ex: IDLE, beat: st.beat, active: true };
  if (s.type === 'rest') return { ex: IDLE, beat: st.local * 1.2, active: false };
  return { ex: CHEER, beat: st.local * 2.2, active: false };
}

function buildSegBar() {
  const exs = session.exSegs();
  $('#segBar').innerHTML = exs.map((s) => `<i style="--w:${s.dur.toFixed(2)}"><b></b></i>`).join('');
}

function tick() {
  rafId = requestAnimationFrame(tick);
  if (!session) return;
  const st = session.state();
  const s = st.seg;
  // الوقت والتقدم
  $('#pTime').textContent = mmss(Math.min(st.t, st.total));
  const bars = $$('#segBar i');
  session.exSegs().forEach((seg, i) => {
    const f = Math.max(0, Math.min(1, (st.t - seg.start) / seg.dur));
    bars[i].querySelector('b').style.setProperty('--f', `${(f * 100).toFixed(1)}%`);
    bars[i].classList.toggle('cur', s === seg);
  });
  $('#pBpm').textContent = n(session.settings.bpm);

  if (st.i !== lastSeg) onSegment(st);
  lastSeg = st.i;

  // العدّات
  const beatsEl = $('#beats');
  const bi = Math.floor(st.beat);
  if (s.type === 'ex' || (s.type === 'countin' && bi >= 2)) {
    beatsEl.classList.remove('dim');
    const idx = (((s.type === 'countin' ? bi - 2 : bi) % 4) + 4) % 4;
    $$('#beats i').forEach((el, i) => {
      const on = i === idx;
      if (on && !el.classList.contains('on')) { el.classList.remove('on'); void el.offsetWidth; }
      el.classList.toggle('on', on);
      el.classList.toggle('acc', on && idx === 0);
    });
  } else {
    beatsEl.classList.add('dim');
    $$('#beats i').forEach((el) => el.classList.remove('on', 'acc'));
  }

  if (s.type === 'countin') {
    const c = Math.min(3, bi - 2);
    if (c !== lastCount && (c >= 0 || lastCount !== -9)) {
      const sp = $('#countin span');
      sp.textContent = c < 0 ? 'استعدّوا' : c < 3 ? n(3 - c) : 'انطلق!';
      sp.classList.toggle('go', c === 3 || c < 0);
      sp.classList.remove('pop'); void sp.offsetWidth; sp.classList.add('pop');
      lastCount = c < 0 ? -9 : c;
    }
  }
  if (s.type === 'ex') {
    const rep = Math.min(s.reps, Math.floor(st.beat / s.ex.bpr) + 1);
    if (rep !== lastRep) {
      const b = $('#pRep');
      b.textContent = n(rep);
      b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
      lastRep = rep;
    }
  }
  if (s.type === 'rest') {
    const left = Math.max(0, s.dur - st.local);
    $('#restSec').textContent = n(Math.ceil(left));
    $('#restRing').style.strokeDashoffset = String(326.7 * (1 - left / s.dur));
  }
}

function onSegment(st) {
  const s = st.seg;
  $('#countin').classList.toggle('show', s.type === 'countin');
  $('#rest').classList.toggle('show', s.type === 'rest');
  $('#hudInfo').classList.toggle('away', s.type === 'rest' || s.type === 'done');
  $('#beats').classList.toggle('away', s.type === 'done');
  const exs = session.exSegs();
  if (s.type === 'ex') {
    const info = $('#hudInfo');
    info.classList.add('glass');
    info.style.display = '';
    info.classList.remove('swap'); void info.offsetWidth; info.classList.add('swap');
    $('#pIndex').textContent = `التمرين ${n(s.item + 1)} من ${n(exs.length)}`;
    $('#pName').textContent = s.ex.name;
    $('#pDesc').textContent = s.ex.desc;
    $('#pReps').textContent = n(s.reps);
    lastRep = -1;
    const nx = exs[s.item + 1];
    const nextEl = $('#pNext');
    nextEl.classList.toggle('hidden', !nx);
    if (nx) { $('img', nextEl).src = thumbs[nx.ex.id] || ''; $('b', nextEl).textContent = nx.ex.name; }
    if (state.voice) say(s.ex.name);
  } else if (s.type === 'countin') {
    const first = exs[0];
    const info = $('#hudInfo');
    info.classList.add('glass');
    $('#pIndex').textContent = 'استعدّوا…';
    $('#pName').textContent = first.ex.name;
    $('#pDesc').textContent = first.ex.desc;
    $('#pReps').textContent = n(first.reps);
    $('#pRep').textContent = n(0);
    $('#pNext').classList.add('hidden');
    lastCount = -1;
  } else if (s.type === 'rest') {
    $('#restName').textContent = s.next.name;
    $('#restImg').src = thumbs[s.next.id] || '';
    $('#pNext').classList.add('hidden');
    if (state.voice) say(`استراحة. التالي: ${s.next.name}`);
  } else if (s.type === 'done') {
    const total = session.tl.total;
    $('#sTime').textContent = mmss(total);
    $('#sEx').textContent = n(exs.length);
    $('#sReps').textContent = n(exs.reduce((a, e) => a + e.reps, 0));
    $('#done').classList.add('show');
    $('#pNext').classList.add('hidden');
    stage?.celebrate();
    if (state.voice) setTimeout(() => say('أحسنتم يا أبطال'), 300);
  }
  if (s.type !== 'done') $('#done').classList.remove('show');
  if (stage) stage.camOverride = s.type === 'rest' || s.type === 'countin' ? 'front3q' : s.type === 'done' ? 'front' : null;
}

function togglePause() {
  if (!session) return;
  const p = session.togglePause();
  player.classList.toggle('paused', p);
  if (p) try { speechSynthesis.pause(); } catch (_) { /* */ }
  else try { speechSynthesis.resume(); } catch (_) { /* */ }
}
function changeBpm(d) {
  if (!session) return;
  const b = Math.max(60, Math.min(150, session.settings.bpm + d));
  session.setBpm(b);
  lastSeg = -2;
}
function pokeIdle() {
  player.classList.remove('idle');
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { if (playerOpen && !session?.paused) player.classList.add('idle'); }, 4000);
}

// ---------- الأحداث ----------
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 2200);
}

document.addEventListener('click', (e) => {
  const t = e.target.closest('button, [data-id]');
  if (!t) return;
  const d = t.dataset;
  if (d.start) {
    const p = PRESETS.find((x) => x.id === d.start);
    openPlayer(p.items.map(([id, reps]) => ({ id, reps })), { bpm: p.bpm });
  } else if (d.load) {
    const p = PRESETS.find((x) => x.id === d.load);
    state.routine = p.items.map(([id, reps]) => ({ id, reps }));
    state.bpm = p.bpm;
    renderSettings();
    renderRoutine(-2);
    $('#builder').scrollIntoView({ behavior: 'smooth' });
    toast(`تم تحميل «${p.name}» — عدّلها كما تحب`);
  } else if (d.add) {
    e.stopPropagation();
    const ex = byId[d.add];
    state.routine.push({ id: ex.id, reps: defReps(ex) });
    renderRoutine(state.routine.length - 1);
    updateBadges(ex.id);
    setPreview(ex.id, true);
    toast(`أُضيف «${ex.name}»`);
  } else if (d.filter) {
    state.filter = d.filter;
    renderFilters();
    applyFilter();
  } else if (d.inc || d.dec) {
    const i = +(d.inc ?? d.dec);
    const r = state.routine[i];
    r.reps = Math.max(1, Math.min(60, r.reps + (d.inc ? 1 : -1) * (r.reps >= 10 ? 2 : 1)));
    renderRoutine();
  } else if (d.up || d.down) {
    const i = +(d.up ?? d.down);
    const j = d.up ? i - 1 : i + 1;
    if (j < 0 || j >= state.routine.length) return;
    [state.routine[i], state.routine[j]] = [state.routine[j], state.routine[i]];
    renderRoutine(j);
  } else if (d.del) {
    state.routine.splice(+d.del, 1);
    renderRoutine();
  } else if (d.bpm) {
    state.bpm = +d.bpm;
    renderSettings(); renderRoutine(); persist();
  } else if (d.sound) {
    state.sound = d.sound;
    renderSettings(); persist();
    audio.preview(state.sound, state.bpm);
  } else if (d.rest !== undefined && t.matches('[data-rest]')) {
    state.rest = +d.rest;
    renderSettings(); renderRoutine(); persist();
  } else if (t.matches('.ex-card')) {
    setPreview(d.id, true);
  }
});
document.addEventListener('keydown', (e) => {
  const c = e.target.closest?.('.ex-card');
  if (c && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setPreview(c.dataset.id, true); }
});

$('#bpm').addEventListener('input', (e) => { state.bpm = +e.target.value; renderSettings(); renderRoutine(); });
$('#testSound').addEventListener('click', () => audio.preview(state.sound, state.bpm));
$('#voice').addEventListener('click', () => { state.voice = !state.voice; renderSettings(); persist(); if (state.voice) say('قفز الجاك'); });
$('#heroPrev').addEventListener('click', () => stepPreview(-1));
$('#heroNext').addEventListener('click', () => stepPreview(1));
$('#startRoutine').addEventListener('click', () => openPlayer(state.routine));
$('#clearRoutine').addEventListener('click', () => { state.routine = []; renderRoutine(); });
$('#shareRoutine').addEventListener('click', async () => {
  const hash = `r=${state.routine.map((r) => `${r.id}.${r.reps}`).join(',')}&bpm=${state.bpm}&s=${state.sound}&rest=${state.rest}`;
  const url = `${location.origin}${location.pathname}#${hash}`;
  try { await navigator.clipboard.writeText(url); toast('تم نسخ رابط المجموعة ✓'); } catch (_) { prompt('انسخ الرابط:', url); }
});

$('#pClose').addEventListener('click', closePlayer);
$('#back').addEventListener('click', closePlayer);
$('#again').addEventListener('click', () => openPlayer(session.list, { bpm: session.settings.bpm }));
$('#pPlay').addEventListener('click', togglePause);
$('#pNextBtn').addEventListener('click', () => { session?.next(); lastSeg = -2; });
$('#pPrev').addEventListener('click', () => { session?.prev(); lastSeg = -2; });
$('#bpmUp').addEventListener('click', () => changeBpm(4));
$('#bpmDown').addEventListener('click', () => changeBpm(-4));
$('#pMute').addEventListener('click', () => { state.muted = !state.muted; audio.setMuted(state.muted); player.classList.toggle('muted', state.muted); });
$('#pFull').addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen();
  else player.requestFullscreen?.().catch(() => {});
});
player.addEventListener('pointermove', pokeIdle);
player.addEventListener('pointerdown', pokeIdle);
document.addEventListener('keydown', (e) => {
  if (!playerOpen) return;
  pokeIdle();
  if (e.code === 'Space') { e.preventDefault(); togglePause(); }
  else if (e.key === 'Escape' && !document.fullscreenElement) closePlayer();
  else if (e.key === 'ArrowLeft') { session?.next(); lastSeg = -2; }
  else if (e.key === 'ArrowRight') { session?.prev(); lastSeg = -2; }
  else if (e.key === 'ArrowUp') changeBpm(4);
  else if (e.key === 'ArrowDown') changeBpm(-4);
  else if (e.key.toLowerCase() === 'f') $('#pFull').click();
  else if (e.key.toLowerCase() === 'm') $('#pMute').click();
});
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState === 'visible' && playerOpen && !wakeLock) {
    try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (_) { /* */ }
  }
});

// ظهور تدريجي
const revealIO = new IntersectionObserver((en) => en.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); revealIO.unobserve(e.target); } }), { threshold: 0.12 });

// ---------- الإقلاع ----------
function boot() {
  $('#exCount').textContent = n(EXERCISES.length);
  renderPresets();
  renderFilters();
  renderLibrary();
  renderRoutine(-2);
  renderSettings();
  $$('.reveal').forEach((el) => revealIO.observe(el));
  setPreview(state.previewId);
  initVoices().then(renderSettings);
  if (fromLink) setTimeout(() => $('#builder').scrollIntoView({ behavior: 'smooth' }), 400);

  // تحميل المشهد ثلاثي الأبعاد بعد ظهور الصفحة
  const load = () => import('./stage.js').then(async ({ Stage }) => {
    stage = new Stage();
    window.__tabour = { stage, byId, session: () => session };
    stage.bpm = state.bpm;
    $('#heroSlot .stage-loading')?.remove();
    stage.attach($('#heroSlot'));
    setPreview(state.previewId);
    slotIO.observe($('#heroSlot'));
    slotIO.observe($('#builderSlot'));
    if (playerOpen) { stage.attach($('#playerSlot')); stage.setDriver(driver); stage.zoom = 1.22; }
    thumbs = await stage.thumbnails([...EXERCISES]);
    applyThumbs();
  }).catch((err) => {
    console.error(err);
    $('#heroSlot').innerHTML = '<div class="stage-loading" style="flex-direction:column;font-weight:800">تعذّر تشغيل العرض ثلاثي الأبعاد على هذا الجهاز</div>';
  });
  if ('requestIdleCallback' in window) requestIdleCallback(load, { timeout: 300 }); else setTimeout(load, 50);
}
boot();
