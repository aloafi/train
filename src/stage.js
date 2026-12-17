import * as THREE from 'three';
import { Kid, toon } from './rig.js';
import { evalPose, IDLE, POSE_KEYS } from './exercises.js';

const D = Math.PI / 180;
const CAMS = {
  front: { az: 0, el: 9, dist: 5.6, ty: 1.12 },
  front3q: { az: 30, el: 10, dist: 5.6, ty: 1.1 },
  side: { az: 64, el: 8, dist: 5.7, ty: 1.0 },
  high: { az: 18, el: 28, dist: 5.8, ty: 1.05 },
  close: { az: 14, el: 6, dist: 3.4, ty: 1.55 },
};

const C = {
  bg: '#F1E4C8',
  sand: '#E6D2A8',
  sandDark: '#D9C08F',
  green: '#1E4D3B',
  green2: '#2F7A56',
  green3: '#3F9465',
  beige: '#F3E7D0',
  trunk: '#7A5235',
  cloud: '#FFF9EE',
  mustard: '#E8A93D',
  outline: '#132E22',
};
const outlineMat = new THREE.MeshBasicMaterial({ color: C.outline, side: THREE.BackSide });

function withOutline(mesh, s = 1.05) {
  const o = new THREE.Mesh(mesh.geometry, outlineMat);
  o.scale.setScalar(s);
  mesh.add(o);
  return mesh;
}

const smooth = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));

export class Stage {
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'stage-canvas';

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(C.bg);
    this.scene.fog = new THREE.Fog(C.bg, 14, 34);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 90);

    this.buildWorld(this.scene);
    this.kid = new Kid();
    this.kid.group.position.y = 0.14;
    this.scene.add(this.kid.group);

    this.ex = IDLE;
    this.bpm = 100;
    this.previewStart = performance.now() / 1000;
    this.driver = null;
    this.camOverride = null;
    this.cam = { ...CAMS.front3q };
    this.drag = { az: 0, el: 0, active: false, last: 0 };
    this.shown = {};
    this.snap = {};
    this.tmp = {};
    for (const k of [...POSE_KEYS, 'jump', 'lockW']) this.shown[k] = 0;
    this.lastEx = null;
    this.blendT0 = 0;
    this.lastBeatInt = null;
    this.visible = true;
    this.forceRender = false;
    this.lastT = performance.now();

    this.bindDrag();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  buildWorld(scene) {
    const hemi = new THREE.HemisphereLight('#FFF6E2', '#4E7A5C', 1.55);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight('#FFF0D2', 2.3);
    sun.position.set(3.5, 7, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera;
    sc.left = -3; sc.right = 3; sc.top = 4; sc.bottom = -2; sc.near = 1; sc.far = 20;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 4;
    scene.add(sun);

    // الأرضية
    const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 64), toon(C.sand));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    // مسار دائري
    const track = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.9, 72), toon(C.sandDark));
    track.rotation.x = -Math.PI / 2;
    track.position.y = 0.005;
    scene.add(track);
    for (const r of [4.43, 4.67]) {
      const line = new THREE.Mesh(new THREE.RingGeometry(r - 0.025, r + 0.025, 96), new THREE.MeshBasicMaterial({ color: C.beige }));
      line.rotation.x = -Math.PI / 2;
      line.position.y = 0.01;
      scene.add(line);
    }

    // المنصة
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.6, 0.14, 48), toon(C.green));
    plat.position.y = 0.07;
    plat.castShadow = true;
    plat.receiveShadow = true;
    withOutline(plat, 1.012);
    scene.add(plat);
    const top = new THREE.Mesh(new THREE.CircleGeometry(1.34, 48), toon(C.beige));
    top.rotation.x = -Math.PI / 2;
    top.position.y = 0.142;
    top.receiveShadow = true;
    scene.add(top);
    const inner = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.02, 48), new THREE.MeshBasicMaterial({ color: C.green2 }));
    inner.rotation.x = -Math.PI / 2;
    inner.position.y = 0.145;
    scene.add(inner);
    // علامات القدمين
    for (const s of [1, -1]) {
      const fp = new THREE.Mesh(new THREE.CircleGeometry(0.1, 20), new THREE.MeshBasicMaterial({ color: C.sandDark }));
      fp.scale.set(1, 1.6, 1);
      fp.rotation.x = -Math.PI / 2;
      fp.position.set(s * 0.115, 0.146, 0.07);
      scene.add(fp);
    }

    // نبضات الإيقاع
    this.ripples = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64), new THREE.MeshBasicMaterial({ color: C.green2, transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.16;
      scene.add(m);
      this.ripples.push({ m, t: -10, accent: false });
    }

    // الأشجار
    const trees = [
      [-5.8, -4.5, 1.2], [-7.5, -1.2, 1.0], [6.2, -4, 1.3], [7.8, -0.6, 0.95], [-3.6, -7.6, 1.1], [3.8, -7.8, 1.0],
      [-9.5, -6.5, 1.4], [9.8, -6.8, 1.3], [-11, 1.5, 1.1], [11.5, 2.5, 1.2], [0.8, -13, 1.3], [-6, 6, 1], [6.8, 5.5, 1.05],
    ];
    const folColors = [C.green2, C.green3, C.green];
    this.sway = [];
    trees.forEach(([x, z, s], i) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.scale.setScalar(s);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 1.1, 8), toon(C.trunk));
      trunk.position.y = 0.55;
      trunk.castShadow = true;
      withOutline(trunk, 1.12);
      g.add(trunk);
      const fol = new THREE.Group();
      fol.position.y = 1.3;
      const blobs = [[0, 0.35, 0, 0.75], [-0.42, 0.05, 0.1, 0.5], [0.45, 0.1, -0.05, 0.52], [0.05, 0.85, 0, 0.5]];
      blobs.forEach(([bx, by, bz, r], j) => {
        const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), toon(folColors[(i + j) % 3]));
        b.position.set(bx, by, bz);
        b.castShadow = true;
        withOutline(b, 1.06);
        fol.add(b);
      });
      g.add(fol);
      this.sway.push({ fol, ph: i * 1.7 });
      scene.add(g);
    });

    // مبنى المدرسة
    const school = new THREE.Group();
    school.position.set(0, 0, -15);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(12, 3.2, 1.6), toon('#EAD5A9'));
    wall.position.y = 1.6;
    withOutline(wall, 1.01);
    school.add(wall);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.35, 2), toon(C.green));
    roof.position.y = 3.35;
    withOutline(roof, 1.02);
    school.add(roof);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.3, 1.6), toon('#EAD5A9'));
    tower.position.y = 4.15;
    withOutline(tower, 1.02);
    school.add(tower);
    const tRoof = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.9, 4), toon(C.green));
    tRoof.position.y = 5.25;
    tRoof.rotation.y = Math.PI / 4;
    withOutline(tRoof, 1.03);
    school.add(tRoof);
    const clock = new THREE.Mesh(new THREE.CircleGeometry(0.4, 24), toon(C.beige));
    clock.position.set(0, 4.15, 0.81);
    school.add(clock);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.02), new THREE.MeshBasicMaterial({ color: C.green }));
    hand.position.set(0, 4.25, 0.83);
    school.add(hand);
    const winMat = toon(C.green2);
    for (let row = 0; row < 2; row++) {
      for (let col = -4; col <= 4; col++) {
        if (col === 0 && row === 0) continue;
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.1), winMat);
        w.position.set(col * 1.25, 0.95 + row * 1.35, 0.8);
        school.add(w);
      }
    }
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.6, 0.12), toon(C.green));
    door.position.set(0, 0.8, 0.8);
    school.add(door);
    scene.add(school);

    // أقماع التدريب
    const cones = [[-2.4, 1.2], [2.4, 1.2], [-2.9, -1.4], [2.9, -1.4]];
    cones.forEach(([x, z]) => {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.46, 16), toon(C.mustard));
      cone.position.set(x, 0.23, z);
      cone.castShadow = true;
      withOutline(cone, 1.1);
      scene.add(cone);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.125, 0.07, 16), toon(C.beige));
      band.position.set(x, 0.27, z);
      scene.add(band);
    });

    // الغيوم
    this.clouds = [];
    const cl = [[-6, 6.2, -10, 1.3], [5, 7.2, -12, 1.6], [12, 5.6, -8, 1.1], [-13, 7.5, -13, 1.5], [0, 8.6, -18, 1.8]];
    cl.forEach(([x, y, z, s], i) => {
      const g = new THREE.Group();
      g.position.set(x, y, z);
      g.scale.setScalar(s);
      [[0, 0, 0, 0.6], [0.6, -0.1, 0, 0.45], [-0.6, -0.12, 0, 0.42], [0.2, 0.32, 0, 0.42]].forEach(([a, b, c, r]) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), toon(C.cloud));
        m.position.set(a, b, c);
        m.scale.z = 0.7;
        withOutline(m, 1.05);
        g.add(m);
      });
      scene.add(g);
      this.clouds.push({ g, x0: x, sp: 0.12 + i * 0.03 });
    });

    // قصاصات الاحتفال
    const N = 180;
    const cg = new THREE.PlaneGeometry(0.09, 0.14);
    this.confetti = new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N);
    this.confetti.frustumCulled = false;
    const cols = [C.green2, C.mustard, C.beige, '#E07B5A', C.green3, '#FFFFFF'];
    const col = new THREE.Color();
    this.cParts = [];
    for (let i = 0; i < N; i++) {
      col.set(cols[i % cols.length]);
      this.confetti.setColorAt(i, col);
      this.cParts.push({ p: new THREE.Vector3(0, -50, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3() });
    }
    this.confetti.count = N;
    scene.add(this.confetti);
    this.confettiOn = false;
    this.dummy = new THREE.Object3D();
    this.hideConfetti();
  }

  hideConfetti() {
    const d = this.dummy;
    d.position.set(0, -50, 0);
    d.updateMatrix();
    for (let i = 0; i < this.cParts.length; i++) this.confetti.setMatrixAt(i, d.matrix);
    this.confetti.instanceMatrix.needsUpdate = true;
  }

  celebrate() {
    this.confettiOn = true;
    this.cT0 = performance.now() / 1000;
    for (const c of this.cParts) {
      c.p.set((Math.random() - 0.5) * 1.2, 1.2 + Math.random() * 0.6, (Math.random() - 0.5) * 1.2);
      const a = Math.random() * Math.PI * 2;
      const sp = 1.5 + Math.random() * 2.8;
      c.v.set(Math.cos(a) * sp, 4 + Math.random() * 4, Math.sin(a) * sp);
      c.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      c.w.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
    }
  }

  updateConfetti(dt, t) {
    if (!this.confettiOn) return;
    const d = this.dummy;
    for (let i = 0; i < this.cParts.length; i++) {
      const c = this.cParts[i];
      c.v.y -= 6.5 * dt;
      c.v.multiplyScalar(1 - 1.6 * dt);
      c.v.y = Math.max(c.v.y, -1.6);
      c.p.addScaledVector(c.v, dt);
      c.p.x += Math.sin(t * 3 + i) * 0.004;
      if (c.p.y < 0.02) { c.p.y = 0.02; c.v.set(0, 0, 0); c.w.multiplyScalar(0.9); }
      c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
      d.position.copy(c.p);
      d.rotation.copy(c.r);
      d.updateMatrix();
      this.confetti.setMatrixAt(i, d.matrix);
    }
    this.confetti.instanceMatrix.needsUpdate = true;
    if (t - this.cT0 > 9) { this.confettiOn = false; this.hideConfetti(); }
  }

  bindDrag() {
    const c = this.canvas;
    let sx = 0, sy = 0;
    c.addEventListener('pointerdown', (e) => {
      this.drag.active = true; sx = e.clientX; sy = e.clientY;
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      if (!this.drag.active) return;
      this.drag.az -= (e.clientX - sx) * 0.35;
      this.drag.el = Math.max(-6, Math.min(30, this.drag.el + (e.clientY - sy) * 0.2));
      sx = e.clientX; sy = e.clientY;
      this.drag.last = performance.now();
    });
    const up = () => { this.drag.active = false; this.drag.last = performance.now(); };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
  }

  attach(container) {
    if (this.container === container) return;
    this.container = container;
    container.appendChild(this.canvas);
    this.ro?.disconnect();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(container);
    this.io?.disconnect();
    this.io = new IntersectionObserver((en) => { this.visible = en[0].isIntersecting; }, { threshold: 0 });
    this.io.observe(container);
    this.resize();
  }

  resize() {
    if (!this.container) return;
    const w = this.container.clientWidth || 1;
    const h = this.container.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.camera.aspect = w / h;
    // في الشاشات العمودية نبعد الكاميرا قليلاً
    this.portrait = w / h < 0.9 ? (0.9 / (w / h)) : 1;
    this.camera.updateProjectionMatrix();
  }

  preview(ex, bpm) {
    this.ex = ex;
    if (bpm) this.bpm = bpm;
  }

  setDriver(fn) {
    this.driver = fn;
    this.lastBeatInt = null;
  }

  ripple(accent) {
    const r = this.ripples.find((x) => performance.now() / 1000 - x.t > 0.9) || this.ripples[0];
    r.t = performance.now() / 1000;
    r.accent = accent;
  }

  loop() {
    requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastT) / 1000);
    this.lastT = now;
    if (!this.visible || !this.container) return;
    const t = now / 1000;

    let ex = this.ex, beat, active = true;
    if (this.driver) {
      const d = this.driver();
      ex = d.ex; beat = d.beat; active = d.active;
    } else {
      beat = (t - this.previewStart) * this.bpm / 60;
    }

    const pose = evalPose(ex, beat, this.tmp);
    pose.lockW = ex.lockZ ? 1 : 0;
    if (ex !== this.lastEx) {
      Object.assign(this.snap, this.shown);
      this.blendT0 = t;
      this.lastEx = ex;
    }
    const k = smooth((t - this.blendT0) / 0.45);
    for (const key in this.shown) this.shown[key] = this.snap[key] + ((pose[key] || 0) - this.snap[key]) * k;
    this.kid.apply(this.shown, { lockW: this.shown.lockW });
    this.kid.blink(t);

    // تمطيط كرتوني مع كل عدّة
    const bi = Math.floor(beat);
    const p = beat - bi;
    const e = active ? Math.exp(-p * 9) : 0;
    this.kid.body.scale.set(1 + 0.018 * e, 1 - 0.03 * e, 1 + 0.018 * e);
    if (active && this.lastBeatInt !== null && bi !== this.lastBeatInt && bi >= 0) this.ripple(bi % 4 === 0);
    this.lastBeatInt = active ? bi : null;

    for (const r of this.ripples) {
      const a = t - r.t;
      if (a < 0.9) {
        const s = 1 + a * (r.accent ? 1.6 : 1.1);
        r.m.scale.set(s, s, s);
        r.m.material.opacity = (1 - a / 0.9) * (r.accent ? 0.75 : 0.45);
      } else r.m.material.opacity = 0;
    }

    // الكاميرا
    const target = CAMS[this.camOverride || ex.cam] || CAMS.front3q;
    const f = 1 - Math.exp(-dt * 2.4);
    for (const key of ['az', 'el', 'dist', 'ty']) this.cam[key] += (target[key] - this.cam[key]) * f;
    if (!this.drag.active && performance.now() - this.drag.last > 2500) {
      this.drag.az *= 1 - Math.min(1, dt * 1.2);
      this.drag.el *= 1 - Math.min(1, dt * 1.2);
    }
    const az = (this.cam.az + this.drag.az + Math.sin(t * 0.23) * 4) * D;
    const el = (this.cam.el + this.drag.el) * D;
    const dist = this.cam.dist * (this.portrait > 1 ? this.portrait * 0.92 : this.zoom || 1);
    const ty = this.cam.ty + (this.portrait > 1 ? 0.1 : 0);
    this.camera.position.set(Math.sin(az) * Math.cos(el) * dist, ty + Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
    this.camera.lookAt(0, ty, 0);

    for (const s of this.sway) s.fol.rotation.z = Math.sin(t * 0.8 + s.ph) * 0.04;
    for (const c of this.clouds) c.g.position.x = c.x0 + Math.sin(t * c.sp * 0.3) * 2.5;
    this.updateConfetti(dt, t);

    this.renderer.render(this.scene, this.camera);
  }

  // صور مصغّرة حقيقية من المجسّم لكل تمرين
  async thumbnails(list, size = 220) {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    r.setPixelRatio(1.5);
    r.setSize(size, size, false);
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#FFF6E2', '#4E7A5C', 1.7));
    const sun = new THREE.DirectionalLight('#FFF0D2', 2.2);
    sun.position.set(3, 6, 5);
    scene.add(sun);
    const kid = new Kid();
    scene.add(kid.group);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 40);
    const out = {};
    for (const ex of list) {
      const pose = { ...ex.keys[ex.thumb || 0], jump: 0 };
      kid.apply(pose, { lockW: ex.lockZ ? 1 : 0 });
      const c = CAMS[ex.cam] || CAMS.front3q;
      const az = Math.max(-40, Math.min(55, c.az + 18)) * D;
      const el = 8 * D;
      const dist = 5.6;
      cam.position.set(Math.sin(az) * Math.cos(el) * dist, 1.15 + Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
      cam.lookAt(0, 1.15, 0);
      r.render(scene, cam);
      out[ex.id] = r.domElement.toDataURL('image/webp', 0.86);
      await new Promise((res) => setTimeout(res, 0));
    }
    r.dispose();
    r.forceContextLoss?.();
    return out;
  }
}
