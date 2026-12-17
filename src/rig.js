import * as THREE from 'three';

const D = Math.PI / 180;
export const L1 = 0.42; // الفخذ
export const L2 = 0.4; // الساق
export const FOOT = 0.095;
export const HIP_Y = L1 + L2 + FOOT;

const COLORS = {
  skin: '#E9B98C',
  shirt: '#2F7A56',
  shirtDark: '#245E43',
  shorts: '#EFDDB8',
  shoe: '#FFF8EA',
  sole: '#1E4D3B',
  cap: '#1E4D3B',
  capLight: '#F3E7D0',
  hair: '#3B2418',
  outline: '#132E22',
  mouth: '#6B2E1F',
  sock: '#FFFFFF',
  cheek: '#F29A84',
};

let gradientMap;
function gradient() {
  if (gradientMap) return gradientMap;
  const data = new Uint8Array([128, 128, 128, 255, 200, 200, 200, 255, 255, 255, 255, 255]);
  gradientMap = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  gradientMap.minFilter = THREE.NearestFilter;
  gradientMap.magFilter = THREE.NearestFilter;
  gradientMap.generateMipmaps = false;
  gradientMap.needsUpdate = true;
  return gradientMap;
}

const matCache = new Map();
export function toon(color) {
  if (!matCache.has(color)) {
    matCache.set(color, new THREE.MeshToonMaterial({ color, gradientMap: gradient() }));
  }
  return matCache.get(color);
}
const outlineMat = new THREE.MeshBasicMaterial({ color: COLORS.outline, side: THREE.BackSide });

const W = 0.016; // سماكة الحدود

function part(parent, geo, color, { pos = [0, 0, 0], scale, rot, outline = [1, 1, 1], cast = true } = {}) {
  const m = new THREE.Mesh(geo, toon(color));
  m.position.set(...pos);
  if (scale) m.scale.set(...scale);
  if (rot) m.rotation.set(...rot);
  m.castShadow = cast;
  if (outline) {
    const o = new THREE.Mesh(geo, outlineMat);
    o.scale.set(...outline);
    m.add(o);
  }
  parent.add(m);
  return m;
}

function capsule(r, len, seg = 10) {
  return new THREE.CapsuleGeometry(r, len, 4, seg);
}
function capOutline(r, len) {
  return [1 + W / r, 1 + W / (len / 2 + r), 1 + W / r];
}
function sph(r, w = 20, h = 14) {
  return new THREE.SphereGeometry(r, w, h);
}
function sphOutline(r) {
  const s = 1 + W / r;
  return [s, s, s];
}

export class Kid {
  constructor() {
    this.group = new THREE.Group();
    this.root = new THREE.Group();
    this.body = new THREE.Group(); // للتمطيط الكرتوني
    this.group.add(this.body);
    this.body.add(this.root);
    this.side = {};
    this.build();
  }

  build() {
    const root = this.root;
    // الحوض (شورت)
    part(root, sph(0.2), COLORS.shorts, { pos: [0, 0.02, 0], scale: [1.25, 0.8, 0.9], outline: sphOutline(0.17) });

    // العمود الفقري والجذع
    const spine = new THREE.Group();
    spine.position.y = 0.06;
    root.add(spine);
    this.spine = spine;
    part(spine, capsule(0.21, 0.22, 14), COLORS.shirt, { pos: [0, 0.3, 0], scale: [1, 1, 0.86], outline: capOutline(0.2, 0.22) });
    // حزام القميص السفلي
    part(spine, new THREE.TorusGeometry(0.2, 0.03, 8, 24), COLORS.shirtDark, { pos: [0, 0.09, 0], rot: [Math.PI / 2, 0, 0], scale: [1, 0.86, 1], outline: false });
    // الياقة
    part(spine, new THREE.TorusGeometry(0.095, 0.034, 8, 20), COLORS.capLight, { pos: [0, 0.55, 0], rot: [Math.PI / 2, 0, 0], outline: [1.08, 1.08, 1.3] });
    // شعار على الصدر (نجمة دائرية)
    const badge = part(spine, new THREE.CylinderGeometry(0.06, 0.06, 0.02, 20), COLORS.capLight, { pos: [0.08, 0.38, 0.172], rot: [Math.PI / 2, 0, 0], outline: [1.2, 1.4, 1.2], cast: false });
    part(badge, new THREE.CylinderGeometry(0.028, 0.028, 0.026, 5), COLORS.shirtDark, { outline: false, cast: false });

    // الرقبة والرأس
    const neck = new THREE.Group();
    neck.position.y = 0.58;
    spine.add(neck);
    this.neck = neck;
    part(neck, new THREE.CylinderGeometry(0.065, 0.075, 0.12, 12), COLORS.skin, { pos: [0, 0.03, 0], outline: false });
    const head = new THREE.Group();
    head.position.y = 0.07;
    neck.add(head);
    this.head = head;
    const HC = 0.29;
    part(head, sph(0.3, 28, 20), COLORS.skin, { pos: [0, HC, 0], outline: sphOutline(0.3) });
    // شعر جانبي/خلفي
    part(head, sph(0.3, 24, 16), COLORS.hair, { pos: [0, HC + 0.02, -0.045], scale: [1.03, 0.96, 1.0], outline: false });
    // الأذنان
    for (const s of [1, -1]) part(head, sph(0.065, 12, 10), COLORS.skin, { pos: [s * 0.295, HC - 0.01, 0.01], scale: [0.5, 1, 0.8], outline: sphOutline(0.04) });
    // الكاب
    const dome = new THREE.SphereGeometry(0.318, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.43);
    part(head, dome, COLORS.cap, { pos: [0, HC + 0.01, -0.005], outline: [1.05, 1.05, 1.05] });
    const brim = new THREE.CylinderGeometry(0.2, 0.2, 0.028, 28, 1, false, -Math.PI / 2, Math.PI);
    part(head, brim, COLORS.cap, { pos: [0, HC + 0.075, 0.25], scale: [1.15, 1, 1.05], rot: [0.12, 0, 0], outline: [1.06, 1.6, 1.08] });
    part(head, sph(0.03, 10, 8), COLORS.capLight, { pos: [0, HC + 0.33, 0], outline: sphOutline(0.03) });
    part(head, new THREE.CylinderGeometry(0.055, 0.055, 0.02, 20), COLORS.capLight, { pos: [0, HC + 0.19, 0.25], rot: [1.0, 0, 0], outline: false, cast: false });
    // العينان
    const eyeGeo = sph(0.046, 14, 12);
    const hiGeo = sph(0.016, 8, 6);
    const white = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
    for (const s of [1, -1]) {
      const eye = new THREE.Mesh(eyeGeo, new THREE.MeshBasicMaterial({ color: '#1A1410' }));
      eye.position.set(s * 0.105, HC + 0.02, 0.268);
      eye.scale.set(0.9, 1.25, 0.55);
      head.add(eye);
      const hi = new THREE.Mesh(hiGeo, white);
      hi.position.set(s * 0.105 + 0.016, HC + 0.05, 0.292);
      head.add(hi);
      if (s === 1) this.eyeL = eye; else this.eyeR = eye;
      // الخدود
      const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.042, 16), new THREE.MeshBasicMaterial({ color: COLORS.cheek, transparent: true, opacity: 0.75 }));
      cheek.position.set(s * 0.175, HC - 0.06, 0.245);
      cheek.rotation.y = s * 0.62;
      head.add(cheek);
    }
    // الحواجب
    for (const s of [1, -1]) {
      const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.05, 2, 6), new THREE.MeshBasicMaterial({ color: COLORS.hair }));
      brow.position.set(s * 0.105, HC + 0.1, 0.272);
      brow.rotation.z = Math.PI / 2 + s * 0.15;
      head.add(brow);
    }
    // الابتسامة
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.014, 8, 18, Math.PI), new THREE.MeshBasicMaterial({ color: COLORS.mouth }));
    mouth.position.set(0, HC - 0.075, 0.283);
    mouth.rotation.set(-0.25, 0, Math.PI);
    head.add(mouth);

    // الذراعان
    for (const s of [1, -1]) {
      const sh = new THREE.Group();
      sh.position.set(s * 0.25, 0.47, 0);
      spine.add(sh);
      part(sh, sph(0.1, 14, 10), COLORS.shirt, { pos: [0, -0.01, 0], outline: sphOutline(0.1) });
      part(sh, capsule(0.088, 0.1), COLORS.shirt, { pos: [0, -0.09, 0], outline: capOutline(0.088, 0.1) });
      part(sh, capsule(0.064, 0.2), COLORS.skin, { pos: [0, -0.18, 0], outline: capOutline(0.064, 0.2) });
      const elbow = new THREE.Group();
      elbow.position.y = -0.3;
      sh.add(elbow);
      part(elbow, capsule(0.06, 0.18), COLORS.skin, { pos: [0, -0.12, 0], outline: capOutline(0.06, 0.18) });
      part(elbow, sph(0.078, 14, 10), COLORS.skin, { pos: [0, -0.29, 0.005], scale: [1, 1.05, 0.9], outline: sphOutline(0.07) });
      this.side[s] = { sh, elbow };
    }

    // الساقان
    for (const s of [1, -1]) {
      const hip = new THREE.Group();
      hip.position.set(s * 0.115, 0, 0);
      root.add(hip);
      part(hip, capsule(0.112, 0.12), COLORS.shorts, { pos: [0, -0.1, 0], outline: capOutline(0.112, 0.12) });
      part(hip, capsule(0.08, 0.26), COLORS.skin, { pos: [0, -0.24, 0], outline: capOutline(0.08, 0.26) });
      const knee = new THREE.Group();
      knee.position.y = -L1;
      hip.add(knee);
      part(knee, capsule(0.074, 0.24), COLORS.skin, { pos: [0, -0.18, 0], outline: capOutline(0.074, 0.24) });
      part(knee, new THREE.CylinderGeometry(0.082, 0.078, 0.1, 14), COLORS.sock, { pos: [0, -0.34, 0], outline: [1.18, 1.1, 1.18] });
      part(knee, new THREE.TorusGeometry(0.081, 0.012, 6, 16), COLORS.sole, { pos: [0, -0.305, 0], rot: [Math.PI / 2, 0, 0], outline: false });
      const ankle = new THREE.Group();
      ankle.position.y = -L2;
      knee.add(ankle);
      part(ankle, sph(0.1, 16, 12), COLORS.shoe, { pos: [0, -0.03, 0.06], scale: [0.95, 0.62, 1.55], outline: [1.18, 1.25, 1.1] });
      part(ankle, sph(0.1, 16, 8), COLORS.sole, { pos: [0, -0.068, 0.06], scale: [1.0, 0.26, 1.6], outline: false });
      Object.assign(this.side[s], { hip, knee, ankle });
    }
  }

  // تطبيق وضعية (بالدرجات)
  apply(p, opts = {}) {
    const g = (k) => (p[k] || 0) * D;
    this.spine.rotation.set(g('spX'), g('spY'), g('spZ'));
    this.head.rotation.set(g('hdX'), g('hdY'), g('hdZ'));
    let ext = 0;
    const footZ = [];
    for (const s of [1, -1]) {
      const pre = s === 1 ? 'l' : 'r';
      const v = (k) => g(pre + k);
      const L = this.side[s];
      L.sh.rotation.set(-v('ShF'), -s * v('ShH'), s * v('ShA'));
      L.elbow.rotation.set(-v('Elb'), 0, -s * v('ElbIn'));
      const hf = v('HipF'), ha = v('HipA'), kn = v('Knee');
      L.hip.rotation.set(-hf, 0, s * ha);
      L.knee.rotation.set(kn, 0, 0);
      L.ankle.rotation.set(hf - kn + v('Ank'), 0, -s * ha);
      const toeLift = Math.max(0, v('Ank')) * 0.1;
      const e = Math.cos(ha) * (L1 * Math.cos(hf) + L2 * Math.cos(hf - kn)) + FOOT + toeLift;
      ext = Math.max(ext, e);
      footZ.push(L1 * Math.sin(hf) + L2 * Math.sin(hf - kn));
    }
    const lift = (p.lift || 0) + (p.jump || 0);
    this.root.position.y = ext + lift;
    let z = p.zOff || 0;
    z -= (opts.lockW || 0) * (footZ[0] + footZ[1]) / 2;
    this.root.position.z = z;
    this.root.rotation.y = g('rotY');
  }

  // رمش العينين
  blink(t) {
    const c = t % 3.6;
    const k = c < 0.12 ? 1 - Math.sin((c / 0.12) * Math.PI) * 0.9 : 1;
    this.eyeL.scale.y = 1.25 * k;
    this.eyeR.scale.y = 1.25 * k;
  }
}
