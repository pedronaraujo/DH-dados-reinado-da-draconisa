// Críticos: o d12 de Esperança ataca o d12 de Medo (Olhar da Draconisa).
//   Vidente das Estrelas  → uma constelação leva a estrela até o Medo, que vira galáxia e explode em pó
//   Elixir de Seivarina   → a Esperança serve seivarina até encher o Medo, que fica bêbado
//   Surto de Mana         → fogo e água trançados derretem o dado; o olho salta e fica na mesa
//   Corte de Vento        → golpes rápidos e um corte final; as metades caem abertas
//
// O Dice So Nice não expõe o three.js; os objetos do efeito são montados com os
// construtores dos próprios dados (Mesh, BufferGeometry, material) e shaders próprios.

import { ownMaterial, cloneMaterial } from "./shader.mjs";
import { VS_FX, FX_CODE, vsPart, FS_PART, VS_GLOW, FS_GLOW } from "./crit-glsl.mjs";

/** Segundos entre o início da animação e o do som (o som traz o próprio ataque). */
export const SOUND_DELAY = { vidente: 0.5, elixir: 0, mana: 0.5, vento: 0.9 };
/** Quanto tempo cada efeito precisa ser desenhado; depois disso fica só o que permanece na mesa. */
const FX_TIME = { vidente: 5.2, elixir: Infinity, mana: Infinity, vento: 4.4 };
const PARTICLES = { vidente: 7000, elixir: 70, mana: 420, vento: 900 };
const DOUBLE_SIDE = 2;

const u = (value) => ({ value });
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };

/** Peças do three.js tiradas dos próprios dados do Dice So Nice. */
export function kitFrom(mesh) {
  return {
    Mesh: mesh.constructor, Geometry: mesh.geometry.constructor, Attribute: mesh.geometry.attributes.position.constructor,
    Material: mesh.material.constructor, Vec3: mesh.position.constructor, Quat: mesh.quaternion.constructor, Mat4: mesh.matrix.constructor,
  };
}

function attr(K, array, size) {
  const a = new K.Attribute(array, size);
  if (a.itemSize !== size) { a.array = array; a.itemSize = size; a.count = array.length / size; }
  return a;
}

export function planeGeo(K) {
  const g = new K.Geometry();
  g.setAttribute("position", attr(K, new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3));
  g.setAttribute("normal", attr(K, new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  g.setAttribute("uv", attr(K, new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

/** Quadradinhos das partículas; base em raios do dado, no espaço do efeito. */
function dustGeo(K, count, sample) {
  const base = new Float32Array(count * 12), corner = new Float32Array(count * 8), seed = new Float32Array(count * 16), idx = [];
  for (let i = 0; i < count; i++) {
    const { p, w } = sample(i), s = [Math.random(), Math.random(), Math.random(), w ?? Math.random()];
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach((c, v) => {
      const o = i * 4 + v;
      base.set(p, o * 3); corner.set(c, o * 2); seed.set(s, o * 4);
    });
    const q = i * 4; idx.push(q, q + 1, q + 2, q, q + 2, q + 3);
  }
  const g = new K.Geometry();
  g.setAttribute("position", attr(K, base.slice(), 3));
  g.setAttribute("aBase", attr(K, base, 3));
  g.setAttribute("aCorner", attr(K, corner, 2));
  g.setAttribute("aSeed", attr(K, seed, 4));
  g.setIndex(idx);
  return g;
}

/** Material com shader próprio, criado a partir do material dos dados. Saída com alfa pré-multiplicado. */
export function shaderMat(K, key, vs, fs, uniforms, opts = {}) {
  const m = new K.Material();
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, uniforms); sh.vertexShader = vs; sh.fragmentShader = fs; };
  m.customProgramCacheKey = () => `drc-crit2-${key}`;
  m.transparent = true;
  m.premultipliedAlpha = true;
  m.depthWrite = false;
  m.depthTest = !!opts.depthTest;
  m.side = DOUBLE_SIDE;
  m.toneMapped = false;
  m.mixer = { update() {} };
  return m;
}

export const ACTIVE = new Set();
/** Remove os efeitos de crítico que ainda estão na mesa (chamado quando começa uma nova rolagem). */
export function clearCriticals() { for (const c of [...ACTIVE]) c(); }

/** Salto do olho do Surto de Mana: altura do centro, em raios do dado (−0,14 = apoiado na mesa). */
function eyeHop(k) {
  if (k <= 0) return 0;
  let v = 3.0, h = 0.14; const g = 9.2;
  for (let i = 0; i < 4; i++) {
    const T = (v + Math.sqrt(v * v + 2 * g * h)) / g;
    if (k < T) return -0.14 + h + v * k - g * k * k / 2;
    k -= T; h = 0; v = [1.45, .62, .22][i] ?? 0;
  }
  return -0.14;
}

/** Dispara o crítico. hope/fear: meshes dos d12 na cena; fx: efeito do conjunto de Esperança. */
export function runCritical(fx, hope, fear) {
  const scene = game.dice3d?.box?.diceScene?.scene, camera = game.dice3d?.box?.diceScene?.camera;
  if (!scene || !camera || !hope || !fear || !FX_CODE[fx]) return;
  const K = kitFrom(fear), time = () => game.dice3d.uniforms.time.value, t0 = time();
  const fearMat = ownMaterial(fear);
  if (!fearMat) return;
  const crit = fearMat.userData.drcCrit;

  if (!fear.geometry.boundingSphere) fear.geometry.computeBoundingSphere?.();
  const R = (fear.geometry.boundingSphere?.radius ?? 0.03) * fear.getWorldScale(new K.Vec3()).x;
  const HP = hope.getWorldPosition(new K.Vec3()), FP = fear.getWorldPosition(new K.Vec3());
  const HQ = hope.getWorldQuaternion(new K.Quat()), FQ = fear.getWorldQuaternion(new K.Quat());

  // Eixos do efeito: X do ataque, Z para a câmera, Y perpendicular aos dois.
  const camQ = camera.getWorldQuaternion(new K.Quat()), camP = camera.getWorldPosition(new K.Vec3());
  const Z = new K.Vec3(0, 0, 1).applyQuaternion(camQ), camUp = new K.Vec3(0, 1, 0).applyQuaternion(camQ), camRight = new K.Vec3(1, 0, 0).applyQuaternion(camQ);
  const X = FP.clone().sub(HP); X.addScaledVector(Z, -X.dot(Z));
  if (X.length() < R * .5) X.set(1, 0, 0).applyQuaternion(camQ);
  const D = Math.max(X.length() / R, 2.2); X.normalize();
  const Y = Z.clone().cross(X).normalize(), up = new K.Vec3(0, 1, 0);
  const toFx = (v) => new K.Vec3(v.dot(X), v.dot(Y), v.dot(Z));
  const axis = (x, y, z) => u(toFx(new K.Vec3(x, y, z).applyQuaternion(FQ)));

  const U = {
    t: u(0), e: u(0), D: u(D), fR: u(R), fo: u(FP), fx0: u(X), fx1: u(Y), fx2: u(Z),
    uCam: u(toFx(camP.clone().sub(FP)).multiplyScalar(1 / R)), uW: u(toFx(up)), uUp: u(toFx(camUp)),
    uO0: axis(1, 0, 0), uO1: axis(0, 1, 0), uO2: axis(0, 0, 1),
    uDrcPl: fearMat.userData.drcPlanes, uDrcNp: fearMat.userData.drcNp,
    uEx: u(0), uEz: u(0), uMid: u(new K.Vec3()), uHalf: u(new K.Vec3()),
  };

  const objs = [];
  const add = (mesh, order) => { mesh.renderOrder = order; mesh.frustumCulled = false; scene.add(mesh); objs.push(mesh); return mesh; };
  const basis = new K.Quat().setFromRotationMatrix(new K.Mat4().makeBasis(X, Y, Z));

  // Plano do efeito, logo acima dos dados.
  const x0 = -D - 3.2, x1 = 6, hy = 6;
  U.uMid.value.set((x0 + x1) / 2, 0, 0); U.uHalf.value.set((x1 - x0) / 2, hy, 0);
  const plane = add(new K.Mesh(planeGeo(K), shaderMat(K, `fx-${fx}`, VS_FX, FX_CODE[fx], U)), 20);
  plane.quaternion.copy(basis);
  plane.position.copy(FP).addScaledVector(X, U.uMid.value.x * R).addScaledVector(Z, R * 1.35);
  plane.scale.set((x1 - x0) * R, hy * 2 * R, 1);

  // Luz do efeito na mesa, por baixo dos dados.
  const glowU = { col: u(new K.Vec3()) };
  const glow = add(new K.Mesh(planeGeo(K), shaderMat(K, "glow", VS_GLOW, FS_GLOW, glowU, { depthTest: true })), -2);
  glow.quaternion.setFromUnitVectors(new K.Vec3(0, 0, 1), up);
  glow.position.copy(FP).addScaledVector(up, -R * .74); glow.scale.setScalar(R * 11);

  // Partículas.
  const pos = fear.geometry.attributes.position, ix = fear.geometry.index, tris = (ix ? ix.count : pos.count) / 3;
  const vtx = (i) => { const j = ix ? ix.getX(i) : i; return new K.Vec3(pos.getX(j), pos.getY(j), pos.getZ(j)); };
  const areas = []; let area = 0;
  for (let i = 0; i < tris; i++) { const a = vtx(i * 3); area += vtx(i * 3 + 1).sub(a).cross(vtx(i * 3 + 2).sub(a)).length(); areas.push(area); }
  const localR = fear.geometry.boundingSphere?.radius ?? 0.03;
  const surface = () => {
    const r = Math.random() * area; let lo = 0, hi = tris - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; if (areas[m] < r) lo = m + 1; else hi = m; }
    let r1 = Math.random(), r2 = Math.random(); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
    const a = vtx(lo * 3), b = vtx(lo * 3 + 1).sub(a), c = vtx(lo * 3 + 2).sub(a);
    return toFx(a.addScaledVector(b, r1).addScaledVector(c, r2).multiplyScalar(1 / localR).applyQuaternion(FQ));
  };
  const dust = add(new K.Mesh(dustGeo(K, PARTICLES[fx], () => {
    if (fx === "vidente") { const p = surface(); return { p: [p.x, p.y, p.z], w: clamp01(.5 + .5 * p.x + (Math.random() - .5) * .12) }; }
    if (fx === "vento") return { p: [(Math.random() - .5) * 1.8, 0, .4] };
    return { p: [0, 0, 0] };
  }), shaderMat(K, `pt-${fx}`, vsPart(fx), FS_PART, U)), 21);

  // Move um objeto para uma posição e rotação do mundo, qualquer que seja o pai.
  const place = (o, p, q) => {
    const inv = new K.Quat(); o.parent.getWorldQuaternion(inv).invert();
    o.position.copy(o.parent.worldToLocal(p.clone())); o.quaternion.copy(inv.multiply(q));
  };
  const keep = [hope, fear].map((o) => [o, o.position.clone(), o.quaternion.clone()]);
  const side0 = fearMat.side;
  let half = null, finished = false;

  function split() {
    const n = Y.clone().applyQuaternion(FQ.clone().invert());
    half = fear.clone(); half.material = cloneMaterial(fearMat);
    half.material.side = DOUBLE_SIDE; fearMat.side = DOUBLE_SIDE; fearMat.needsUpdate = true;
    crit.clip.value.set(n.x, n.y, n.z, 1);
    half.material.userData.drcCrit.clip.value.set(n.x, n.y, n.z, -1);
    fear.parent.add(half); objs.push(half);
  }

  const shake = (k, f, d) => (k > 0 ? Math.sin(k * f) * Math.exp(-k * d) : 0);
  const tick = () => {
    if (finished) return;
    if (!fear.parent) return cleanup();          // os dados sumiram
    const now = time(), e = now - t0, k = e - 1;
    U.t.value = now; U.e.value = e;
    plane.visible = e < FX_TIME[fx]; dust.visible = e > .9 && e < 5.4;

    // Recuo da Esperança ao atacar e tranco do Medo ao receber o golpe.
    const kick = fx === "vento" ? e - .52 : e - .5;
    if (fx !== "elixir") place(hope, HP.clone().addScaledVector(X, R * (-.20 * (kick > 0 ? Math.exp(-kick * 7) * Math.min(1, kick * 18) : 0) - .05 * ease(e / .45) * (kick > 0 ? 0 : 1))), HQ);

    const light = (r, g, b, a) => glowU.col.value.set(r * a, g * a, b * a);
    if (fx === "vidente") {
      crit.dir.value.set(...X.clone().applyQuaternion(FQ.clone().invert()).toArray(), .72);
      crit.dissolve.value = k > 0 ? Math.min(1.1, .001 + k / .62) : 0;
      fear.visible = k < .70;
      if (fear.visible) place(fear, FP.clone().addScaledVector(X, R * .16 * shake(k, 30, 6)), FQ);
      light(.10, .20, .95, ease(k / .1) * (1 - ease((e - 2.7) / .4)) * .32 + (e > 3.13 ? Math.exp(-(e - 3.13) * 2.2) * .8 : 0) + ease(e / .5) * (e < 1 ? .06 : 0));
    } else if (fx === "elixir") {
      // A Esperança se inclina como uma garrafa e serve.
      const pour = ease((e - .02) / .42) * (1 - ease((e - 2.2) / .55)), drunk = ease((e - 2.35) / .9);
      place(hope, HP.clone().addScaledVector(camUp, R * .42 * pour).addScaledVector(X, R * .12 * pour),
        new K.Quat().setFromAxisAngle(Z, (X.dot(camRight) < 0 ? 1 : -1) * .62 * pour).multiply(HQ));
      // O Medo enche, arregala, amolece e passa a cambalear; de tempos em tempos, um soluço.
      const h = e - 3.25, hk = h > 0 ? h % 2.3 : -1, hic = hk >= 0 ? Math.exp(-hk * 7) * Math.min(1, hk * 22) : 0;
      const gulp = ease((e - 1) / .1) * (1 - ease((e - 2.3) / .3));
      const s1 = now - t0, sway = drunk * (.34 * Math.sin(s1 * 1.75) + .09 * Math.sin(s1 * 3.9 + 1)) + hic * .16 * (Math.floor(h / 2.3) % 2 ? 1 : -1);
      const nod = drunk * .22 * Math.sin(s1 * 1.32 + .7);
      crit.drink.value.set(clamp01((e - 1) / 1.35), drunk, .05 + .30 * gulp + drunk * .16 + hic * .55, .07 * Math.sin(now * 1.9) * clamp01(e - 1.4) + hic * .10);
      crit.labFade.value = .97 * ease((e - 1.3) / .8);
      // Balança apoiado na parte de baixo, como quem não para em pé.
      const lean = new K.Quat().setFromAxisAngle(Z, -sway), arm = camUp.clone().multiplyScalar(R * .82);
      const jump = R * (hic * .26 + gulp * .025 * Math.sin(now * 43));
      place(fear, FP.clone().sub(arm).add(arm.clone().applyQuaternion(lean)).addScaledVector(camRight, R * .16 * drunk * Math.sin(s1 * .87)).addScaledVector(camUp, jump).addScaledVector(X, R * .12 * shake(k, 24, 6)),
        lean.multiply(new K.Quat().setFromAxisAngle(camRight, nod)).multiply(FQ));
      U.uEx.value = Math.sin(sway) * .9 + .16 * drunk * Math.sin(s1 * .87);
      light(1, .42, .04, ease((e - .9) / .5) * .05 + (k > 0 ? Math.exp(-k * 4) * .16 : 0));
    } else if (fx === "mana") {
      crit.fadeOut.value = clamp01((e - 1.10) / .22); crit.labFade.value = clamp01((e - 1.0) / .22);
      fear.visible = e < 1.34;
      U.uEz.value = eyeHop(e - 2.05); U.uEx.value = 1.05 * ease((e - 2.05) / 1.25);
      const on = ease((e - .9) / .15) * (1 - ease((e - 2.1) / .4)), fl = .75 + .25 * Math.sin(now * 37) * Math.sin(now * 23);
      light(.75, .38, .62, on * fl * .42);
    } else if (fx === "vento") {
      const c = e - 1.22;
      const j = shake(e - .86, 70, 9) + shake(e - .95, 70, 9) + shake(e - 1.04, 70, 9);
      if (c >= 0 && !half) split();
      if (!half) { place(fear, FP.clone().addScaledVector(X, R * .05 * j), FQ); }
      else {
        const heat = Math.exp(-c * 1.5); crit.heat.value = heat; half.material.userData.drcCrit.heat.value = heat;
        const s = Math.max(0, c - .10), open = 1 - Math.exp(-s * 4.6) * Math.cos(s * 5.5), tilt = .86 * (1 - Math.exp(-s * 3.9) * Math.cos(s * 9.5));
        [[fear, 1], [half, -1]].forEach(([o, sg]) => {
          const q = new K.Quat().setFromAxisAngle(X, -tilt * sg).multiply(new K.Quat().setFromAxisAngle(Z, .16 * sg * open)).multiply(FQ);
          place(o, FP.clone().addScaledVector(Y, R * .72 * sg * open).addScaledVector(X, R * .16 * sg * open).addScaledVector(up, R * -.10 * open), q);
        });
      }
      light(1, .10, .12, c > 0 ? Math.exp(-c * 2.4) * .45 : 0);
    }
  };

  function cleanup() {
    if (finished) return;
    finished = true;
    ACTIVE.delete(cleanup);
    canvas.app?.ticker?.remove(tick);
    for (const o of objs) {
      o.parent?.remove(o);
      if (o.geometry && o.geometry !== fear.geometry) o.geometry.dispose?.();
      o.material?.dispose?.();
    }
    crit.clip.value.set(0, 0, 0, 0); crit.dir.value.set(0, 0, 0, 0); crit.drink.value.set(0, 0, 0, 0);
    for (const n of ["melt", "coat", "hard", "noEye", "labFade", "dissolve", "fadeOut", "hold", "heat"]) crit[n].value = 0;
    if (fearMat.side !== side0) { fearMat.side = side0; fearMat.needsUpdate = true; }
    for (const [o, p, q] of keep) if (o.parent) { o.position.copy(p); o.quaternion.copy(q); }
    fear.visible = true;
  }

  tick();
  canvas.app?.ticker?.add(tick);
  ACTIVE.add(cleanup);
  return cleanup;
}
