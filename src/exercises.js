// تعريف التمارين: كل تمرين = مجموعة وضعيات مفتاحية تتوزع على عدّات الإيقاع
// الزوايا بالدرجات. المفاتيح بدون l/r تنطبق على الجهتين.

const LIMB = ['shA', 'shF', 'shH', 'elb', 'elbIn', 'hipF', 'hipA', 'knee', 'ank'];
const CORE = ['spX', 'spY', 'spZ', 'hdX', 'hdY', 'hdZ', 'rotY', 'zOff', 'lift', 'hop'];
export const POSE_KEYS = [
  ...CORE,
  ...LIMB.map((k) => 'l' + k[0].toUpperCase() + k.slice(1)),
  ...LIMB.map((k) => 'r' + k[0].toUpperCase() + k.slice(1)),
];

const BASE = { shA: 8, elb: 12 };

function cap(k) {
  return k[0].toUpperCase() + k.slice(1);
}

// يحوّل وصفاً مختصراً إلى وضعية كاملة
export function P(o = {}, base = BASE) {
  const out = {};
  for (const k of POSE_KEYS) out[k] = 0;
  const apply = (src) => {
    for (const [k, v] of Object.entries(src)) {
      if (LIMB.includes(k)) {
        out['l' + cap(k)] = v;
        out['r' + cap(k)] = v;
      } else out[k] = v;
    }
  };
  apply(base);
  apply(o);
  return out;
}

// يعكس الوضعية يمين/يسار
export function mirror(p) {
  const out = { ...p };
  for (const k of LIMB) {
    out['l' + cap(k)] = p['r' + cap(k)];
    out['r' + cap(k)] = p['l' + cap(k)];
  }
  for (const k of ['spY', 'spZ', 'hdY', 'hdZ', 'rotY']) out[k] = -p[k];
  return out;
}

const hips = { shA: 44, elb: 0, elbIn: 100 }; // اليدين على الخصر

const highKnee = P({ shA: 10, lHipF: 88, lKnee: 95, rShF: 50, rElb: 85, lShF: -35, lElb: 70, hop: 0.05 });
const run = P({ shA: 8, lHipF: 38, lKnee: 62, rHipF: -12, rKnee: 92, lShF: -42, rShF: 48, elb: 92, hop: 0.09, spX: 6 });
const guard = { shF: 38, shA: 14, elb: 128, hipA: 8, hipF: 6, knee: 12 };
const punch = P({ ...guard, lShF: 88, lElb: 0, lShA: 4, spY: -20, hop: 0.03 });
const lunge = P({ ...hips, lHipF: 80, lKnee: 88, rHipF: -18, rKnee: 62, spX: 4 });
const twist = P({ spY: 48, shA: 88, elb: 0, hdY: 18 });
const stand = (o = {}) => P(o);

export const EXERCISES = [
  {
    id: 'jacks', name: 'قفز الجاك', desc: 'افتح الذراعين والقدمين مع القفز', level: 'نشيط', bpr: 2,
    ease: 'snap', cam: 'front', thumb: 1,
    keys: [P({ shA: 10, elb: 10, hipA: 3, hop: 0.16 }), P({ shA: 168, elb: 6, hipA: 21, hop: 0.16 })],
  },
  {
    id: 'armraise', name: 'رفع الذراعين', desc: 'جانباً ثم للأعلى ثم جانباً', level: 'خفيف', bpr: 4,
    ease: 'snap', cam: 'front', thumb: 2,
    keys: [stand(), P({ shA: 90, elb: 0 }), P({ shA: 172, elb: 0, hdX: -8 }), P({ shA: 90, elb: 0 })],
  },
  {
    id: 'circles', name: 'دوران الذراعين', desc: 'دوائر صغيرة والذراعان ممدودتان', level: 'خفيف', bpr: 1,
    ease: 'smooth', cam: 'front3q', thumb: 0,
    keys: [P({ shA: 106, elb: 0 }), P({ shA: 90, shH: 16, elb: 0 }), P({ shA: 74, elb: 0 }), P({ shA: 90, shH: -16, elb: 0 })],
  },
  {
    id: 'squat', name: 'القرفصاء', desc: 'انزل بالورك للخلف والظهر مستقيم', level: 'متوسط', bpr: 2,
    ease: 'snap', cam: 'side', lockZ: true, thumb: 1,
    keys: [stand(), P({ hipF: 82, knee: 112, spX: 24, shF: 88, shA: 6, elb: 0, hdX: -18 })],
  },
  {
    id: 'highknees', name: 'رفع الركبتين', desc: 'ارفع الركبة لمستوى الخصر بالتبادل', level: 'نشيط', bpr: 2,
    ease: 'snap', cam: 'front3q', thumb: 0,
    keys: [highKnee, mirror(highKnee)],
  },
  {
    id: 'toetouch', name: 'لمس أصابع القدمين', desc: 'مدّ للأعلى ثم انحنِ والمس قدميك', level: 'متوسط', bpr: 2,
    ease: 'snap', cam: 'side', thumb: 1,
    keys: [P({ shF: 170, shA: 10, elb: 0, hdX: -10 }), P({ spX: 80, shF: 96, elb: 0, hdX: 12, zOff: -0.08 })],
  },
  {
    id: 'sidebend', name: 'الميل الجانبي', desc: 'الذراعان للأعلى وميل يميناً ويساراً', level: 'خفيف', bpr: 4,
    ease: 'snap', cam: 'front', thumb: 1,
    keys: [P({ shA: 165, elb: 4, hipA: 6 }), P({ shA: 165, elb: 4, spZ: 27, hipA: 6, hdZ: 6 }), P({ shA: 165, elb: 4, hipA: 6 }), P({ shA: 165, elb: 4, spZ: -27, hipA: 6, hdZ: -6 })],
  },
  {
    id: 'twist', name: 'لف الجذع', desc: 'الذراعان ممدودتان ولف الجذع للجانبين', level: 'خفيف', bpr: 2,
    ease: 'snap', cam: 'high', thumb: 0,
    keys: [{ ...twist, hipA: 8, lHipA: 8, rHipA: 8 }, { ...mirror(twist), lHipA: 8, rHipA: 8 }],
  },
  {
    id: 'lunge', name: 'الطعن الأمامي', desc: 'خطوة للأمام وانزل بالركبة الخلفية', level: 'متوسط', bpr: 4,
    ease: 'snap', cam: 'side', thumb: 1,
    keys: [P(hips), lunge, P(hips), mirror(lunge)],
  },
  {
    id: 'punch', name: 'الملاكمة', desc: 'لكمات أمامية متبادلة بخفة', level: 'نشيط', bpr: 2,
    ease: 'snap', cam: 'front3q', thumb: 0,
    keys: [punch, mirror(punch)],
  },
  {
    id: 'run', name: 'الجري في المكان', desc: 'خطوات سريعة مع حركة الذراعين', level: 'نشيط', bpr: 2,
    ease: 'snap', cam: 'front3q', thumb: 0,
    keys: [run, mirror(run)],
  },
  {
    id: 'jumprope', name: 'نط الحبل', desc: 'قفزات صغيرة وكأنك تمسك حبلاً', level: 'نشيط', bpr: 2,
    ease: 'snap', cam: 'front', thumb: 0,
    keys: [P({ shA: 30, shF: 12, elb: 62, hop: 0.12, knee: 8, hipF: 4 }), P({ shA: 34, shF: 26, elb: 66, hop: 0.12, knee: 8, hipF: 4 })],
  },
  {
    id: 'stretch', name: 'التمدد للأعلى', desc: 'ارفع الذراعين وقف على أطراف أصابعك', level: 'خفيف', bpr: 4,
    ease: 'smooth', cam: 'front3q', thumb: 1,
    keys: [stand(), P({ shF: 176, shA: 6, elb: 0, lift: 0.05, ank: 24, hdX: -14 }), P({ shF: 176, shA: 6, elb: 0, lift: 0.05, ank: 24, hdX: -14 }), stand()],
  },
  {
    id: 'neck', name: 'تمارين الرقبة', desc: 'ميل الرأس بهدوء يميناً وأسفل ويساراً', level: 'هادئ', bpr: 4,
    ease: 'smooth', cam: 'close', thumb: 0,
    keys: [P({ ...hips, hdZ: 28 }), P({ ...hips, hdX: 24 }), P({ ...hips, hdZ: -28 }), P({ ...hips, hdX: -10 })],
  },
];

export const IDLE = {
  id: 'idle', name: 'استعداد', bpr: 4, ease: 'smooth', cam: 'front3q',
  keys: [P({ spX: 2 }), P({ shA: 10, elb: 15, hdZ: 3 }), P({ spX: 1, hdX: 3 }), P({ shA: 9, elb: 13, hdZ: -3 })],
};

export const CHEER = {
  id: 'cheer', name: 'احتفال', bpr: 2, ease: 'snap', cam: 'front',
  keys: [P({ shA: 158, elb: 8, hop: 0.22, hipA: 6 }), P({ shA: 135, elb: 20, hop: 0.22, hipA: 6, hdZ: 8 })],
};

export const byId = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));

export const PRESETS = [
  {
    id: 'morning', name: 'تنشيط الصباح', tag: 'الأكثر استخداماً', bpm: 100, color: 'green',
    items: [['jacks', 12], ['circles', 16], ['squat', 10], ['highknees', 12], ['sidebend', 6], ['toetouch', 8]],
  },
  {
    id: 'gentle', name: 'إحماء خفيف', tag: 'للصفوف الأولية', bpm: 84, color: 'beige',
    items: [['armraise', 6], ['neck', 3], ['circles', 12], ['stretch', 4], ['twist', 10]],
  },
  {
    id: 'power', name: 'طاقة قصوى', tag: 'حماسي', bpm: 120, color: 'mustard',
    items: [['jacks', 16], ['run', 16], ['punch', 16], ['squat', 12], ['lunge', 6], ['jumprope', 16]],
  },
  {
    id: 'calm', name: 'تمدد وهدوء', tag: 'نهاية الطابور', bpm: 72, color: 'sage',
    items: [['stretch', 4], ['sidebend', 4], ['toetouch', 6], ['neck', 3], ['twist', 8]],
  },
];

// ---------- حساب الوضعية عند لحظة معينة ----------
const ease = {
  snap(p) {
    const q = Math.min(1, p / 0.62);
    return 1 - Math.pow(1 - q, 3);
  },
};

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

// beat: موضع العدّة (عدد عشري). تُرجع وضعية + p (التقدم داخل العدّة)
export function evalPose(ex, beat, out = {}) {
  const n = ex.keys.length;
  const per = ex.bpr / n; // عدّات لكل وضعية
  const u = (((beat % ex.bpr) + ex.bpr) % ex.bpr) / per;
  const i = Math.floor(u) % n;
  const p = u - Math.floor(u);
  const a = ex.keys[i];
  const b = ex.keys[(i + 1) % n];
  if (ex.ease === 'smooth') {
    const a0 = ex.keys[(i - 1 + n) % n];
    const b1 = ex.keys[(i + 2) % n];
    for (const k of POSE_KEYS) out[k] = catmull(a0[k], a[k], b[k], b1[k], p);
  } else {
    const e = ease.snap(p);
    for (const k of POSE_KEYS) out[k] = a[k] + (b[k] - a[k]) * e;
  }
  // قفزة: قوس خلال الانتقال نحو وضعية فيها hop
  const hop = b.hop || 0;
  const hp = Math.min(1, p / 0.78);
  out.jump = hop > 0 ? hop * Math.sin(Math.PI * hp) : 0;
  out.p = p;
  return out;
}

export function exDuration(ex, reps, bpm) {
  return (reps * ex.bpr * 60) / bpm;
}
