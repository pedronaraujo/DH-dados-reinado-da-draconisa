// Injeta os efeitos animados no material dos dados do Dice So Nice.
//
// O Dice So Nice desenha os números num atlas com fundo transparente (cor de
// fundo #00000000). O shader calcula o efeito do conjunto no espaço do objeto
// (o dado normalizado para raio ~1) e mistura os rótulos por cima, usando o
// alfa do atlas.

import { GLSL } from "./glsl.mjs";
import { FX_STYLE, SHAPE_RADIUS, buildConstellations } from "./sets.mjs";

const toLinear = (hex) => {
  const c = parseInt(hex.slice(1), 16);
  return [(c >> 16) & 255, (c >> 8) & 255, c & 255].map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
};

/** Vetor mínimo aceito pelos uniforms do three.js (x, y, z e toArray). */
class Vec3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  toArray(a = [], o = 0) { a[o] = this.x; a[o + 1] = this.y; a[o + 2] = this.z; return a; }
}
const V = (...a) => new Vec3(...a);
class Vec4 {
  constructor(x = 0, y = 0, z = 0, w = 0) { this.x = x; this.y = y; this.z = z; this.w = w; }
  set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
  toArray(a = [], o = 0) { a[o] = this.x; a[o + 1] = this.y; a[o + 2] = this.z; a[o + 3] = this.w; return a; }
}
const V4 = (...a) => new Vec4(...a);

let CONS = null;
function constellationUniforms() {
  CONS ??= buildConstellations();
  const v3 = (p) => V(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]);
  return {
    CP: { value: CONS.pts.map(v3) },
    CG: { value: CONS.grp.slice() },
    CE: { value: CONS.edges.map(v3) },
    CO: { value: CONS.order.slice() },
    CPO: { value: CONS.ptOrder.slice() },
  };
}

const VERT_PARS = `
uniform float uDrcScale; uniform float uDrcMelt; uniform float uDrcTime;
varying vec3 drcP; varying vec3 drcD; varying vec3 drcC; varying vec3 drcU; varying vec3 drcWorldUp;
`;
const VERT_MAIN = `
vec3 drcOrig = transformed;
{
  // Derretimento (crítico do Surto de Mana): o topo afunda e a base se espalha.
  vec3 drcUpO = normalize((inverse(modelMatrix) * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
  if (uDrcMelt > 0.0) {
    vec3 q = transformed * uDrcScale;
    float hg = dot(q, drcUpO);
    float sag = uDrcMelt * (hg + 1.1) * 0.62;
    q -= drcUpO * sag;
    vec3 lat = q - drcUpO * dot(q, drcUpO);
    q += lat * uDrcMelt * 0.75 * smoothstep(0.2, -1.2, dot(q, drcUpO));
    q += drcUpO * uDrcMelt * 0.05 * sin(dot(drcOrig * uDrcScale, vec3(9.0, 7.0, 5.0)) + uDrcTime * 3.0);
    transformed = q / uDrcScale;
  }
  drcWorldUp = drcUpO;
}
#include <project_vertex>
{
  mat4 drcIm = inverse(modelMatrix);
  vec3 drcCam = (drcIm * vec4(cameraPosition, 1.0)).xyz;
  drcP = drcOrig * uDrcScale;
  drcD = normalize(drcOrig - drcCam);
  drcC = drcCam * uDrcScale;
  vec3 drcCamUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  drcU = normalize((drcIm * vec4(drcCamUp, 0.0)).xyz);
}
`;

function fragPars(fx) {
  let s = `
uniform float uDrcTime; uniform float uDrcSpawn; uniform float uDrcBoostT; uniform vec3 uDrcSparkle; uniform float uDrcLin;
varying vec3 drcP; varying vec3 drcD; varying vec3 drcC; varying vec3 drcU; varying vec3 drcWorldUp;
uniform vec4 uDrcClip; uniform float uDrcMelt; uniform float uDrcCoat; uniform float uDrcHard; uniform float uDrcNoEye; uniform float uDrcLabFade; uniform float uDrcDissolve; uniform float uDrcFadeOut;
float t; float amp; float boost; float melt; float coat; float hard; float noeye;
`;
  let lib = GLSL.lib;
  if (fx === "vidente") {
    const c = CONS ?? (CONS = buildConstellations());
    s += `uniform vec3 cA; uniform vec3 cB; uniform vec3 cStar; uniform vec3 cRim;
uniform vec3 CP[${c.pts.length}]; uniform float CG[${c.pts.length}]; uniform vec3 CE[${c.edges.length}];
uniform float CO[${c.edges.length}]; uniform float CPO[${c.pts.length}];
`;
    lib = lib.replaceAll("NP", String(c.pts.length)).replaceAll("NE", String(c.edges.length));
  } else {
    // As constelações só existem no Vidente das Estrelas.
    lib = lib.slice(0, lib.indexOf("float gph("));
  }
  return s + lib + `
vec4 drcFx(vec3 vP, vec3 vD, vec3 vC, vec3 vU, vec3 vN, vec3 vV) {
${fx === "vidente" ? "" : "vec3 col = vec3(0.0);"}
${GLSL[fx]}
}
`;
}

const FRAG_LABEL = `
#include <map_fragment>
vec4 drcLab = vec4(0.0);
#ifdef USE_MAP
  drcLab = texture2D(map, vMapUv);
#endif
`;
const FRAG_END = `
{
  if (uDrcClip.w != 0.0 && dot(drcP, uDrcClip.xyz) * uDrcClip.w < 0.0) discard;
  float drcDn = 0.0;
  if (uDrcDissolve > 0.0) { drcDn = n(drcP * 5.0) * 0.7 + n(drcP * 13.0) * 0.3; if (drcDn < uDrcDissolve) discard; }
  t = uDrcTime; melt = uDrcMelt; coat = uDrcCoat; hard = uDrcHard; noeye = uDrcNoEye;
  amp = max(0.0, 1.0 - (uDrcTime - uDrcSpawn) / 3.0) * 0.9 + 0.12;
  float drcBt = uDrcTime - uDrcBoostT;
  boost = (drcBt > 0.0 && drcBt < 4.0) ? smoothstep(0.0, 0.35, drcBt) * (1.0 - smoothstep(2.4, 3.8, drcBt)) : 0.0;
  vec4 drcE = drcFx(drcP, normalize(drcD), drcC, drcU, normalize(normal), normalize(vViewPosition));
  vec3 drcL = drcLab.rgb;
  if (uDrcLin > 0.5) drcL = pow(max(drcL, vec3(0.0)), vec3(1.0 / 2.2));
  float drcA = drcLab.a * (1.0 - uDrcLabFade);
  drcL += uDrcSparkle * stars(drcP, 60.0, 0.6, 8.0) * step(0.5, drcA) * 1.5;
  drcL *= 1.0 + boost * 0.5;
  gl_FragColor = vec4(mix(drcE.rgb, drcL, drcA), mix(drcE.a, 1.0, drcA));
  // As cores do efeito estão em sRGB; o Dice So Nice renderiza em espaço linear e corrige no fim.
  gl_FragColor.rgb = pow(clamp(gl_FragColor.rgb, 0.0, 8.0), vec3(2.2));
  gl_FragColor = linearToOutputTexel(gl_FragColor);
  gl_FragColor.a *= 1.0 - uDrcFadeOut;
  if (uDrcDissolve > 0.0) gl_FragColor.rgb += vec3(0.75, 0.9, 1.0) * smoothstep(0.08, 0.0, drcDn - uDrcDissolve) * 2.5;
}
#include <dithering_fragment>
`;

/** Prepara o material de um dado deste conjunto (chamado pelo Dice So Nice). */
export function prepareMaterial(fx, type, material) {
  const shape = type === "d100" ? "d10" : type;
  material.userData.drcScale ??= { value: 1 / (SHAPE_RADIUS[shape] ?? 0.03) };
  material.userData.drcSpawn ??= { value: -100 };
  material.userData.drcFx = fx;
  material.transparent = true;
  // Faz o Dice So Nice continuar desenhando enquanto o dado está na tela.
  material.mixer ??= { update() {} };
  return material;
}

/** Ajusta a escala do efeito ao tamanho real do dado quando ele surge. */
export function onSpawn(mesh) {
  const mats = Array.isArray(mesh?.material) ? mesh.material : [mesh?.material];
  const geo = mesh?.geometry;
  if (geo && !geo.boundingSphere) geo.computeBoundingSphere();
  const r = geo?.boundingSphere?.radius;
  for (const m of mats) {
    if (!m?.userData?.drcScale) continue;
    if (r) m.userData.drcScale.value = 1 / r;
    m.userData.drcSpawn.value = game.dice3d.uniforms.time.value;
  }
}

/** Reescreve o shader do material (chamado pelo Dice So Nice antes de compilar). */
export function injectShader(shader, material) {
  const fx = material.userData.drcFx;
  if (!fx || !GLSL[fx]) return;
  const U = shader.uniforms;
  U.uDrcTime = game.dice3d.uniforms.time;
  U.uDrcScale = material.userData.drcScale;
  U.uDrcSpawn = material.userData.drcSpawn;
  material.userData.drcBoost ??= { value: -100 };
  U.uDrcBoostT = material.userData.drcBoost;
  const ud = material.userData;
  ud.drcCrit ??= newCrit();
  U.uDrcClip = ud.drcCrit.clip; U.uDrcMelt = ud.drcCrit.melt; U.uDrcCoat = ud.drcCrit.coat;
  U.uDrcHard = ud.drcCrit.hard; U.uDrcNoEye = ud.drcCrit.noEye; U.uDrcLabFade = ud.drcCrit.labFade;
  U.uDrcDissolve = ud.drcCrit.dissolve;
  U.uDrcFadeOut = ud.drcCrit.fadeOut;
  U.uDrcSparkle = { value: V(...FX_STYLE[fx].sparkle) };
  U.uDrcLin = { value: material.map?.colorSpace === "srgb" ? 1 : 0 };
  if (fx === "vidente") {
    U.cA = { value: V(...toLinear("#0d1a55")) };
    U.cB = { value: V(...toLinear("#5a2a9a")) };
    U.cStar = { value: V(1, 1, 1) };
    U.cRim = { value: V(...toLinear("#7fa0ff")) };
    Object.assign(U, constellationUniforms());
  }
  shader.vertexShader = VERT_PARS + shader.vertexShader.replace("#include <project_vertex>", VERT_MAIN);
  shader.fragmentShader = fragPars(fx) + shader.fragmentShader
    .replace("#include <map_fragment>", FRAG_LABEL)
    .replace("#include <dithering_fragment>", FRAG_END);
}

/**
 * Destaca um dado na mesa (vencedor da dualidade ou o Medo do Olhar da Draconisa).
 * O material é compartilhado entre dados iguais; por isso este dado ganha uma cópia própria.
 */
/** Uniforms do crítico (corte, derretimento, âmbar), próprios de cada material. */
export function newCrit() {
  return {
    clip: { value: V4(0, 0, 0, 0) }, melt: { value: 0 }, coat: { value: 0 },
    hard: { value: 0 }, noEye: { value: 0 }, labFade: { value: 0 }, dissolve: { value: 0 }, fadeOut: { value: 0 },
  };
}

export function ownMaterial(mesh) {
  const m = mesh?.material;
  if (!m?.userData?.drcFx || Array.isArray(m)) return null;
  if (!m.userData.drcOwn) {
    const c = m.clone();
    c.userData = { ...m.userData, drcOwn: true, drcBoost: { value: -100 }, drcCrit: newCrit() };
    c.onBeforeCompile = m.onBeforeCompile;
    c.customProgramCacheKey = m.customProgramCacheKey;
    c.mixer = m.mixer;
    mesh.material = c;
  }
  return mesh.material;
}

export function boostMesh(mesh) {
  const m = ownMaterial(mesh);
  if (m) m.userData.drcBoost.value = game.dice3d.uniforms.time.value;
}
