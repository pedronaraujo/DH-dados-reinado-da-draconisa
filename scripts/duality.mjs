// Testes com Esperança e com Medo: efeitos curtos (2 s) em volta do dado de Esperança.
//   Esperança            Vidente: constelação em órbita   Elixir: um brinde
//                        Mana: anel de fogo e água        Vento: ciclone e asas de fada
//   Medo (sobre o dado)  Vidente: eclipse                 Elixir: veneno
//                        Mana: abafado, vira cinza        Vento: garras
// No fim tudo volta ao normal: nada fica na mesa.

import { ownMaterial, boostMesh } from "./shader.mjs";
import { kitFrom, planeGeo, shaderMat, ACTIVE } from "./crit.mjs";
import { VS_FX, VS_GLOW, FS_GLOW } from "./crit-glsl.mjs";
import { DUAL_CODE } from "./duality-glsl.mjs";

const DURATION = 2.25;
const u = (value) => ({ value });
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const win = (x, a, b, c, d) => ease((x - a) / (b - a)) * (1 - ease((x - c) / (d - c)));

/** Há efeito próprio para este conjunto? */
export const hasDuality = (kind, fx) => !!DUAL_CODE[kind]?.[fx];

/** kind: "hope" ou "fear"; die: dado de Esperança; fear: dado de Medo (opcional, dá a direção do ataque). */
export function runDuality(kind, die, fear = null) {
  const scene = game.dice3d?.box?.diceScene?.scene, camera = game.dice3d?.box?.diceScene?.camera;
  const fx = die?.material?.userData?.drcFx, code = DUAL_CODE[kind]?.[fx];
  if (!scene || !camera || !code) return;
  const mat = ownMaterial(die);
  if (!mat) return;
  const K = kitFrom(die), time = () => game.dice3d.uniforms.time.value, t0 = time(), crit = mat.userData.drcCrit;
  if (!die.geometry.boundingSphere) die.geometry.computeBoundingSphere?.();
  const R = (die.geometry.boundingSphere?.radius ?? 0.03) * die.getWorldScale(new K.Vec3()).x;
  const P = die.getWorldPosition(new K.Vec3()), Q = die.getWorldQuaternion(new K.Quat());
  const camQ = camera.getWorldQuaternion(new K.Quat()), camP = camera.getWorldPosition(new K.Vec3());
  const X = new K.Vec3(1, 0, 0).applyQuaternion(camQ), Y = new K.Vec3(0, 1, 0).applyQuaternion(camQ), Z = new K.Vec3(0, 0, 1).applyQuaternion(camQ);
  const up = new K.Vec3(0, 1, 0), toFx = (v) => new K.Vec3(v.dot(X), v.dot(Y), v.dot(Z));
  // Direção do dado de Medo, na tela.
  const dir = [1, 0]; let far = 3.4;
  if (fear) { const v = toFx(fear.getWorldPosition(new K.Vec3()).sub(P)), l = Math.hypot(v.x, v.y); if (l > R * .2) { dir[0] = v.x / l; dir[1] = v.y / l; far = l / R; } }
  // As garras descem na diagonal, vindas do lado do Medo.
  const claw = [-dir[0] * .80 + dir[1] * .60, -dir[1] * .80 - dir[0] * .60 * Math.sign(dir[0] || 1)], cl = Math.hypot(...claw); claw[0] /= cl; claw[1] /= cl;

  const U = {
    t: u(0), e: u(0), D: u(far), fR: u(R), fo: u(P), fx0: u(X), fx1: u(Y), fx2: u(Z),
    uCam: u(toFx(camP.clone().sub(P)).multiplyScalar(1 / R)), uW: u(toFx(up)), uUp: u(new K.Vec3(0, 1, 0)),
    uO0: u(new K.Vec3()), uO1: u(new K.Vec3()), uO2: u(new K.Vec3()), uOff: u(new K.Vec3()),
    uDrcPl: mat.userData.drcPlanes, uDrcNp: mat.userData.drcNp, uDir: u(dir),
    uEx: u(claw[0]), uEz: u(claw[1]), uMid: u(new K.Vec3()), uHalf: u(new K.Vec3(5.4, 5.0, 0)),
  };
  const objs = [], add = (mesh, order) => { mesh.renderOrder = order; mesh.frustumCulled = false; scene.add(mesh); objs.push(mesh); return mesh; };
  const plane = add(new K.Mesh(planeGeo(K), shaderMat(K, `dual-${kind}-${fx}`, VS_FX, code, U)), 20);
  plane.quaternion.copy(camQ); plane.position.copy(P).addScaledVector(Z, R * 1.35); plane.scale.set(10.8 * R, 10 * R, 1);
  const glowU = { col: u(new K.Vec3()) };
  const glow = add(new K.Mesh(planeGeo(K), shaderMat(K, "glow", VS_GLOW, FS_GLOW, glowU, { depthTest: true })), -2);
  glow.quaternion.setFromUnitVectors(new K.Vec3(0, 0, 1), up); glow.position.copy(P).addScaledVector(up, -R * .74); glow.scale.setScalar(R * 8);
  const light = (r, g, b, a) => glowU.col.value.set(r * a, g * a, b * a);

  const keep = [die.position.clone(), die.quaternion.clone()];
  let finished = false;
  /** off em raios do dado, nos eixos da tela; rot = rotação em volta de Z (tela) e X. */
  const pose = (ox, oy, oz, rz = 0, rx = 0) => {
    const p = P.clone().addScaledVector(X, ox * R).addScaledVector(Y, oy * R).addScaledVector(Z, oz * R);
    const q = new K.Quat().setFromAxisAngle(Z, rz).multiply(new K.Quat().setFromAxisAngle(X, rx)).multiply(Q);
    const inv = new K.Quat(); die.parent.getWorldQuaternion(inv).invert();
    die.position.copy(die.parent.worldToLocal(p)); die.quaternion.copy(inv.multiply(q));
    U.uOff.value.set(ox, oy, oz);
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((a, i) => U[`uO${i}`].value.copy(toFx(new K.Vec3(...a).applyQuaternion(q))));
  };
  const MOVES = {
    hope: {
      vidente: (e) => { const l = win(e, .05, .5, 1.45, 2.1); pose(0, .10 * l, .28 * l, .10 * Math.sin(e * 4.2) * l, 0); light(.12, .22, 1, .10 * l + .5 * (e > 1.74 ? Math.exp(-(e - 1.74) * 7) : 0)); },
      elixir: (e) => { const k = clamp01(e / .30), hop = e < .30 ? Math.sin(k * Math.PI) * .55 : 0, tl = win(e, 0, .28, .55, 1.3); pose(.05 * tl, hop + .06 * tl, hop * .6, -.30 * tl * Math.cos(e * 7) + (e > .3 ? .10 * Math.sin((e - .3) * 22) * Math.exp(-(e - .3) * 5) : 0), 0); light(1, .44, .05, .22 * win(e, .2, .4, 1.1, 2.1)); },
      mana: (e) => { const s = win(e, .1, .5, 1.0, 1.25), j = e > 1.18 ? Math.exp(-(e - 1.18) * 7) : 0; pose(.03 * s * Math.sin(e * 50), .03 * s * Math.cos(e * 43), .22 * s + .30 * j, 0, 0); light(.62, .38, 1, .16 * s + .75 * j); },
      vento: (e) => { const l = win(e, .02, .55, 1.45, 2.05); pose(.05 * Math.sin(e * 9) * l, .22 * l + .05 * Math.sin(e * 11) * l, 1.15 * l, 2 * Math.PI * ease(e / 1.05), 0); light(.55, .30, .25, .16 * l); },
    },
    fear: {
      vidente: (e) => { const s = win(e, .1, .5, 1.45, 2.0); pose(0, 0, 0); crit.curse.value.set(s, 1, ...dir); light(.05, .8, .22, .05 * s); },
      elixir: (e) => { const s = 1 - ease((e - 1.60) / .55), pr = clamp01((e - .34) / .75), q = win(e, .4, .7, 1.2, 1.7); pose(.035 * q * Math.sin(e * 47), .035 * q * Math.sin(e * 39 + 1), 0, .05 * q * Math.sin(e * 19)); crit.curse.value.set(s, pr, ...dir); light(.10, .8, .12, .07 * win(e, .3, .8, 1.4, 2.1)); },
      mana: (e) => { const s = 1 - ease((e - 1.62) / .55), q = win(e, .1, .3, .5, .62), dn = e > .6 ? Math.exp(-(e - .6) * 6) : 0; pose(.05 * q * Math.sin(e * 55), .05 * q * Math.sin(e * 47 + 1), -.12 * dn); crit.curse.value.set(s, clamp01((e - .32) / .55), ...dir); light(.7, .35, .3, .14 * win(e, 0, .12, .3, .55)); },
      vento: (e) => { const k = e - .36, sh = k > 0 ? Math.exp(-k * 5.5) : 0, s = 1 - ease((e - 1.45) / .65); pose(claw[0] * .34 * sh * Math.min(1, Math.max(0, k) * 14) + .05 * sh * Math.sin(k * 60), claw[1] * .34 * sh * Math.min(1, Math.max(0, k) * 14), 0, .28 * sh * Math.sin(k * 21)); crit.curse.value.set(e > .30 ? s : 0, clamp01((e - .30) / .30), -claw[0], -claw[1]); light(.08, .9, .24, .14 * sh); },
    },
  };
  const tick = () => {
    if (finished) return;
    if (!die.parent) return cleanup();
    const now = time(), e = now - t0;
    if (e > DURATION) return cleanup();
    U.t.value = now; U.e.value = e;
    MOVES[kind][fx](e);
  };
  function cleanup() {
    if (finished) return;
    finished = true;
    ACTIVE.delete(cleanup);
    canvas.app?.ticker?.remove(tick);
    for (const o of objs) { o.parent?.remove(o); o.geometry?.dispose?.(); o.material?.dispose?.(); }
    crit.curse.value.set(0, 0, 0, 0);
    if (die.parent) { die.position.copy(keep[0]); die.quaternion.copy(keep[1]); }
  }
  if (kind === "hope") boostMesh(die);
  tick();
  canvas.app?.ticker?.add(tick);
  ACTIVE.add(cleanup);
  return cleanup;
}
