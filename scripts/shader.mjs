// Injeta os efeitos animados no material dos dados do Dice So Nice.
//
// O Dice So Nice desenha os números num atlas com fundo transparente (cor de
// fundo #00000000). O shader calcula o efeito do conjunto no espaço do objeto
// (o dado normalizado para raio ~1) e mistura os rótulos por cima, usando o
// alfa do atlas.

import { GLSL } from "./glsl.mjs";
import { FX_STYLE, SHAPE_RADIUS, buildConstellations } from "./sets.mjs";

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
varying vec3 drcP; varying vec3 drcC; varying vec3 drcU; varying vec3 drcNo; varying mat3 drcM;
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
}
#include <project_vertex>
{
  mat4 drcIm = inverse(modelMatrix);
  vec3 drcCam = (drcIm * vec4(cameraPosition, 1.0)).xyz;
  drcP = drcOrig * uDrcScale;
  drcNo = normal;
  drcM = mat3(normalize(modelMatrix[0].xyz), normalize(modelMatrix[1].xyz), normalize(modelMatrix[2].xyz));
  drcC = drcCam * uDrcScale;
  vec3 drcCamUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  drcU = normalize((drcIm * vec4(drcCamUp, 0.0)).xyz);
}
`;

/** Efeitos que têm funções próprias além da base comum. */
const LIBS = { vidente: "videnteLib", elixir: "elixirLib", vento: "ventoLib", draconisa: "draconisaLib" };

/**
 * Como cada conjunto reage quando o Medo vence: cor do vidro (drcCurse) e dos números (drcCurseLab).
 * q = posição na tela, em raios do dado; m devolve o quanto o ponto foi tomado.
 */
const CURSES = {
  nada: `vec3 drcCurse(vec3 c, vec2 q, vec3 P, out float m) { m = 0.0; return c; } vec3 drcCurseLab(vec3 l, float m) { return l; }`,
  // As estrelas se apagam: resta um vidro quase preto.
  vidente: `vec3 drcCurse(vec3 c, vec2 q, vec3 P, out float m) { m = uDrcCurse.x; return c * mix(vec3(1.0), vec3(0.03, 0.05, 0.10), m); }
vec3 drcCurseLab(vec3 l, float m) { return l * (1.0 - 0.8 * m); }`,
  // O verde entra pelo lado do Medo e azeda a seiva.
  elixir: `vec3 drcCurse(vec3 c, vec2 q, vec3 P, out float m) {
  float fr = uDrcCurse.y * 3.4 - 1.7 + dot(q, uDrcCurse.zw) + (fbm2(P * 2.6 + vec3(0.0, uDrcTime * 0.5, 0.0)) - 0.5) * 1.5; m = smoothstep(-0.10, 0.22, fr) * uDrcCurse.x;
  float l = dot(c, vec3(0.45, 0.45, 0.1)); float sw = fbm2(P * 3.0 + vec3(uDrcTime * 0.4, uDrcTime * 0.9, 0.0));
  vec3 tox = mix(vec3(0.004, 0.030, 0.012), vec3(0.03, 0.62, 0.06), smoothstep(0.42, 0.78, sw)) * (0.14 + l * 1.05) + vec3(0.40, 0.80, 0.05) * pow(l, 2.5) * 0.45;
  return mix(c, tox, m) + vec3(0.25, 1.0, 0.18) * exp(-abs(fr) * 9.0) * uDrcCurse.x * 0.8; }
vec3 drcCurseLab(vec3 l, float m) { return mix(l, vec3(0.10, 0.34, 0.10) * dot(l, vec3(0.4)), m * 0.75); }`,
  // Sem magia: o dado vira cinza, com uma ou outra brasa teimosa.
  mana: `vec3 drcCurse(vec3 c, vec2 q, vec3 P, out float m) {
  float nn = fbm2(P * 2.8); m = smoothstep(nn - 0.10, nn + 0.16, uDrcCurse.y * 1.25) * uDrcCurse.x; float l = dot(c, vec3(0.3, 0.5, 0.2));
  vec3 ash = vec3(0.055, 0.060, 0.068) * (0.35 + 1.3 * n(P * 7.0)) + vec3(l) * 0.16 * vec3(0.9, 0.96, 1.05); float em = smoothstep(0.66, 0.80, n(P * 5.0 + 3.0)) * (0.5 + 0.5 * sin(uDrcTime * 5.0 + P.x * 9.0));
  return mix(c, ash + vec3(0.55, 0.09, 0.01) * em * 0.5, m) + vec3(1.0, 0.5, 0.2) * exp(-abs(uDrcCurse.y * 1.25 - nn) * 26.0) * uDrcCurse.x * step(uDrcCurse.y, 0.98) * 0.5; }
vec3 drcCurseLab(vec3 l, float m) { return mix(l, vec3(0.16, 0.17, 0.19) * (0.5 + dot(l, vec3(0.33))), m * 0.8); }`,
  // Três rasgos de garra que brilham em verde e cicatrizam.
  vento: `vec3 drcCurse(vec3 c, vec2 q, vec3 P, out float m) {
  vec2 d = -uDrcCurse.zw; vec2 z = vec2(dot(q, d), dot(q, vec2(-d.y, d.x))); float g = 0.0, k = 0.0;
  for (int i = 0; i < 3; i++) { float fi = float(i) - 1.0; float y = z.y - fi * 0.36 - z.x * z.x * 0.10 + (n(vec3(z.x * 5.0, fi * 7.0, 1.0)) - 0.5) * 0.05; float hd = uDrcCurse.y * 3.6 - 1.2 - (fi + 1.0) * 0.45; float on = smoothstep(hd, hd - 0.12, z.x);
    float w = 0.095 * max(0.0, 1.0 - z.x * z.x * 1.15) * on; g = max(g, smoothstep(w, w * 0.35, abs(y)) * step(0.004, w)); k = max(k, exp(-max(abs(y) - w, 0.0) * 30.0) * on * smoothstep(1.0, 0.5, abs(z.x))); }
  m = 0.0; vec3 o = c * (1.0 - 0.45 * uDrcCurse.x); return mix(o, vec3(0.002, 0.012, 0.004) + vec3(0.02, 0.30, 0.06) * n(P * 14.0), g * uDrcCurse.x) + vec3(0.06, 0.95, 0.20) * k * (1.0 - g * 0.8) * uDrcCurse.x * 0.85; }
vec3 drcCurseLab(vec3 l, float m) { return l; }`,
};

function fragPars(fx) {
  let s = `
uniform float uDrcTime; uniform float uDrcSpawn; uniform float uDrcBoostT; uniform vec3 uDrcSparkle; uniform float uDrcLin;
uniform vec4 uDrcPl[20]; uniform float uDrcNp; uniform vec4 uDrcLab;
varying vec3 drcP; varying vec3 drcC; varying vec3 drcU; varying vec3 drcNo; varying mat3 drcM;
uniform vec4 uDrcClip; uniform float uDrcMelt; uniform float uDrcCoat; uniform float uDrcHard; uniform float uDrcNoEye; uniform float uDrcLabFade; uniform float uDrcDissolve; uniform float uDrcFadeOut;
uniform vec4 uDrcDir; uniform float uDrcHold; uniform float uDrcHeat; uniform vec4 uDrcDrink; uniform vec4 uDrcCurse; uniform float uDrcLong;
float drunk; float t; float amp; float boost; float melt; float coat; float hard; float noeye;
`;
  let own = GLSL[LIBS[fx]] ?? "";
  if (fx === "vidente") {
    const c = CONS ?? (CONS = buildConstellations());
    s += `
uniform vec3 CP[${c.pts.length}]; uniform float CG[${c.pts.length}]; uniform vec3 CE[${c.edges.length}];
uniform float CO[${c.edges.length}]; uniform float CPO[${c.pts.length}];
#define NP ${c.pts.length}
#define NE ${c.edges.length}
`;
  }
  return s + GLSL.lib + own + (fx === "draconisa" ? GLSL.draconisaDrink + GLSL.draconisaCut : "vec4 drcSection(vec3 X, vec3 D, vec3 N) { return vec4(0.05, 0.05, 0.06, 1.0) + vec4(envO(reflect(D, N)) * 0.1, 0.0); }") + `
${CURSES[fx] ?? CURSES.nada}
vec4 drcFx(vec3 P, vec3 D, vec3 C, vec3 U, vec3 N, vec3 W) {
vec3 col = vec3(0.0);
${GLSL[fx]}
}
`;
}

const FRAG_MAP = `
#include <map_pars_fragment>
#ifdef USE_MAP
float drcH(vec2 uv) { return smoothstep(0.3, 0.95, texture2D(map, uv).a); }
#endif
`;
const FRAG_LABEL = `
#include <map_fragment>
vec4 drcLab = vec4(0.0); vec2 drcG = vec2(0.0); float drcHalo = 0.0;
#ifdef USE_MAP
{
  drcLab = texture2D(map, vMapUv);
  // Relevo dos números: inclinação do contorno, medida em passos de tela (ou de textura, de perto).
  vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv);
  vec2 ts = vec2(textureSize(map, 0));
  float k = clamp(2.6 / max(length(dx * ts), 0.001), 1.0, 8.0);
  dx *= k; dy *= k;
  drcG = vec2(drcH(vMapUv + dx) - drcH(vMapUv - dx), drcH(vMapUv + dy) - drcH(vMapUv - dy));
  drcHalo = (drcH(vMapUv + dx * 2.2) + drcH(vMapUv - dx * 2.2) + drcH(vMapUv + dy * 2.2) + drcH(vMapUv - dy * 2.2)) * 0.25;
}
#endif
`;
const FRAG_END = `
{
  bool drcCap = false; vec3 drcX0 = vec3(0.0);
  if (uDrcClip.w != 0.0) {
    // O three.js inverte gl_FrontFacing no passe das faces de trás: decide pela normal.
    if (dot(drcNo, drcP - drcC) > 0.0) {
      // Interior do dado cortado: o olhar entra pelo lado que falta e encontra o plano do corte.
      vec3 d0 = normalize(drcP - drcC); float s0 = dot(drcC, uDrcClip.xyz) * uDrcClip.w, q0 = dot(d0, uDrcClip.xyz) * uDrcClip.w;
      if (s0 >= 0.0 || q0 <= 0.0) discard;
      float t0, t1; vec3 a0, b0; float tc = -s0 / q0;
      vec3 xc = drcC + d0 * tc;
      if (!slab(xc, d0, 1.0, t0, t1, a0, b0) || t0 > 0.0 || t1 < 0.0) discard;
      drcCap = true; drcX0 = xc;
    } else if (dot(drcP, uDrcClip.xyz) * uDrcClip.w < 0.0) discard;
  }
  drunk = uDrcDrink.y;
  t = uDrcHold > 0.0 ? min(uDrcTime, uDrcHold) : uDrcTime; melt = uDrcMelt; coat = uDrcCoat; hard = uDrcHard; noeye = uDrcNoEye;
  float drcDn = 0.0;
  if (uDrcDissolve > 0.0) { drcDn = n(drcP * 5.0) * 0.7 + n(drcP * 13.0) * 0.3; if (uDrcDir.w > 0.0) drcDn = mix(drcDn, 0.5 + 0.55 * dot(drcP, uDrcDir.xyz), uDrcDir.w); if (drcDn < uDrcDissolve) discard; }
  amp = max(0.0, 1.0 - (uDrcTime - uDrcSpawn) / 3.0) * 0.9 + 0.12;
  float drcBt = uDrcTime - uDrcBoostT;
  boost = (drcBt > 0.0 && drcBt < 2.4 * uDrcLong) ? smoothstep(0.0, 0.25, drcBt) * (1.0 - smoothstep(1.35 * uDrcLong, 2.15 * uDrcLong, drcBt)) : 0.0;
  vec3 drcD = normalize(drcP - drcC), drcN = normalize(drcNo);
  if (dot(drcN, drcD) > 0.0) drcN = -drcN;
  vec3 drcW = normalize(vec3(drcM[0].y, drcM[1].y, drcM[2].y));
  // Nas quinas arredondadas o reflexo é mais fraco, para não riscar o dado de branco.
  if (uDrcNp > 3.5) { float q = 0.0; for (int i = 0; i < 20; i++) { if (float(i) >= uDrcNp) break; q = max(q, dot(uDrcPl[i].xyz, drcN)); } gloss = mix(0.25, 1.0, smoothstep(0.975, 0.9985, q)); }
  vec4 drcE = drcCap ? drcSection(drcX0, drcD, -uDrcClip.xyz * uDrcClip.w) : drcFx(drcP, drcD, drcC, normalize(drcU), drcN, drcW);

  // Contraste: escurece as sombras para as cores ficarem profundas.
  drcE.rgb = max(drcE.rgb, vec3(0.0)); drcE.rgb *= drcE.rgb / (drcE.rgb + 0.045);

  // Efeito do Medo sobre o dado de Esperança (x = força, y = avanço, zw = direção do dado de Medo na tela).
  vec3 drcRy = normalize(drcU - normalize(drcC) * dot(drcU, normalize(drcC))), drcRx = cross(drcRy, normalize(drcC));
  vec2 drcQ = vec2(dot(drcP, drcRx), dot(drcP, drcRy));
  float drcCm = 0.0;
  if (uDrcCurse.x > 0.0 && !drcCap) drcE.rgb = drcCurse(drcE.rgb, drcQ, drcP, drcCm);

  gloss = 1.0;
  // Números em relevo, iluminados pelo mesmo ambiente do dado.
  // uDrcLab = (metal, brilho próprio, sombra em volta, altura do relevo)
  vec3 drcL = uDrcLin > 0.5 ? drcLab.rgb : pow(max(drcLab.rgb, vec3(0.0)), vec3(2.2));
  float drcA = drcCap ? 0.0 : drcLab.a * (1.0 - uDrcLabFade);
  vec3 drcSy = normalize(drcU - drcD * dot(drcU, drcD)), drcSx = cross(drcD, drcSy);
  vec3 drcNb = normalize(drcN - (drcSx * drcG.x + drcSy * drcG.y) * uDrcLab.w);
  float drcDf = 0.5 + 0.75 * max(dot(normalize(drcM * drcNb), normalize(vec3(-0.5, 0.75, -0.45))), 0.0);
  vec3 drcRf = envO(reflect(drcD, drcNb));
  drcL = drcL * (mix(drcDf, drcDf * 0.75, uDrcLab.x) + uDrcLab.y) + mix(vec3(0.04), drcL * 1.1, uDrcLab.x) * drcRf;
  drcL += uDrcSparkle * stars(drcP, 60.0, 0.6, 8.0) * step(0.5, drcA) * 1.3;
  drcL *= 1.0 + boost * 0.6;
  if (drcCm > 0.0) drcL = drcCurseLab(drcL, drcCm);
  if (!drcCap) drcE.rgb *= 1.0 - drcHalo * uDrcLab.z * (1.0 - uDrcLabFade);
  // Borda em brasa do corte.
  if (uDrcHeat > 0.0 && !drcCap) drcE.rgb += (vec3(1.6, 1.4, 1.4) * exp(-abs(dot(drcP, uDrcClip.xyz)) * 60.0) + vec3(1.3, 0.05, 0.05) * exp(-abs(dot(drcP, uDrcClip.xyz)) * 11.0)) * uDrcHeat;
  gl_FragColor = vec4(mix(drcE.rgb, drcL, drcA), mix(drcE.a, 1.0, drcA));
  // Ombro suave nas luzes altas, para não estourar em branco chapado.
  vec3 drcX = max(gl_FragColor.rgb, vec3(0.0));
  gl_FragColor.rgb = mix(drcX, 0.6 + 0.4 * (1.0 - exp(-(drcX - 0.6) / 0.4)), step(0.6, drcX));
  if (uDrcDissolve > 0.0) gl_FragColor.rgb += (vec3(0.75, 0.88, 1.0) * smoothstep(0.05, 0.0, drcDn - uDrcDissolve) * 2.6 + vec3(0.12, 0.25, 1.0) * smoothstep(0.24, 0.0, drcDn - uDrcDissolve));
  // O Dice So Nice renderiza em espaço linear e corrige no fim.
  gl_FragColor = linearToOutputTexel(gl_FragColor);
  gl_FragColor.a *= 1.0 - uDrcFadeOut;
}
#include <dithering_fragment>
`;

/** Número de faces planas por forma (para achar os planos da geometria). */
const FACE_COUNT = { d4: 4, d6: 6, d8: 8, d10: 10, d12: 12, d20: 20 };

/** Planos das faces, tirados da geometria do dado (normalizada para raio 1). */
export function facePlanes(geo, count) {
  const cache = (geo.userData ??= {});
  if (cache.drcPlanes?.count === count) return cache.drcPlanes;
  const p = geo.attributes.position, ix = geo.index, r = geo.boundingSphere?.radius || 1;
  const total = ix ? ix.count : p.count, found = [];
  const at = (i) => { const j = ix ? ix.getX(i) : i; return [p.getX(j) / r, p.getY(j) / r, p.getZ(j) / r]; };
  for (let i = 0; i + 2 < total; i += 3) {
    const a = at(i), b = at(i + 1), c = at(i + 2);
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const l = Math.hypot(...m);
    if (l < 1e-9) continue;
    m = m.map((v) => v / l);
    let w = m[0] * a[0] + m[1] * a[1] + m[2] * a[2];
    if (w < 0) { m = m.map((v) => -v); w = -w; }
    const q = found.find((g) => g.m[0] * m[0] + g.m[1] * m[1] + g.m[2] * m[2] > 0.998);
    if (q) { q.w = (q.w * q.area + w * l) / (q.area + l); q.area += l; } else found.push({ m, w, area: l });
  }
  found.sort((x, y) => y.area - x.area);
  const list = found.length >= count ? found.slice(0, count) : [];
  return (cache.drcPlanes = { count, list });
}

/** Uniform com os planos das faces. Refaz os vetores se o material tiver sido copiado como JSON. */
function planesOf(ud) {
  const old = ud.drcPlanes?.value;
  if (typeof old?.[0]?.toArray !== "function") {
    ud.drcPlanes = { value: Array.from({ length: 20 }, (_, i) => V4(old?.[i]?.x ?? 0, old?.[i]?.y ?? 1, old?.[i]?.z ?? 0, old?.[i]?.w ?? 1)) };
  }
  return ud.drcPlanes;
}

/** Prepara o material de um dado deste conjunto (chamado pelo Dice So Nice). */
export function prepareMaterial(fx, type, material) {
  const shape = type === "d100" ? "d10" : type;
  material.userData.drcScale ??= { value: 1 / (SHAPE_RADIUS[shape] ?? 0.03) };
  material.userData.drcSpawn ??= { value: -100 };
  planesOf(material.userData);
  material.userData.drcNp ??= { value: 0 };
  material.userData.drcFaces = FACE_COUNT[shape] ?? 0;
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
    if (r && m.userData.drcFaces) {
      const { list } = facePlanes(geo, m.userData.drcFaces);
      const planes = planesOf(m.userData).value;
      list.forEach((q, i) => planes[i].set(...q.m, q.w));
      m.userData.drcNp.value = list.length;
    }
    m.userData.drcSpawn.value = game.dice3d.uniforms.time.value;
  }
}

/** Liga ao programa os uniforms deste material. */
function bindUniforms(U, material) {
  const fx = material.userData.drcFx;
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
  U.uDrcFadeOut = ud.drcCrit.fadeOut; U.uDrcDir = ud.drcCrit.dir; U.uDrcHold = ud.drcCrit.hold; U.uDrcHeat = ud.drcCrit.heat; U.uDrcDrink = ud.drcCrit.drink; U.uDrcCurse = ud.drcCrit.curse; U.uDrcLong = ud.drcCrit.long;
  U.uDrcSparkle = { value: V(...FX_STYLE[fx].sparkle) };
  U.uDrcPl = planesOf(ud); U.uDrcNp = ud.drcNp;
  U.uDrcLab = { value: V4(...FX_STYLE[fx].label) };
  U.uDrcLin = { value: material.map?.colorSpace === "srgb" ? 1 : 0 };
  if (fx === "vidente") {
    Object.assign(U, constellationUniforms());
  }
}

/** Reescreve o shader do material (chamado pelo Dice So Nice antes de compilar). */
export function injectShader(shader, material) {
  const fx = material.userData.drcFx;
  if (!fx || !GLSL[fx]) return;
  bindUniforms(shader.uniforms, material);
  shader.vertexShader = VERT_PARS + shader.vertexShader.replace("#include <project_vertex>", VERT_MAIN);
  shader.fragmentShader = fragPars(fx) + shader.fragmentShader
    .replace("#include <map_pars_fragment>", FRAG_MAP)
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
    dir: { value: V4(0, 0, 0, 0) }, hold: { value: 0 }, heat: { value: 0 },
    curse: { value: V4(0, 0, 0, 0) }, long: { value: 1 },   // efeito do Medo; duração do brilho
    drink: { value: V4(0, 0, 0, 0) },          // cheio, bêbado, balanço, boia do olho
  };
}

/** Cópia do material de um dado, com uniforms próprios (corte, derretimento, brilho). */
export function cloneMaterial(m, extra = {}) {
  const c = m.clone();
  c.userData = { ...m.userData, drcCrit: newCrit(), ...extra };
  // O callback original pode estar preso ao material de origem: religa os uniforms ao da cópia.
  c.onBeforeCompile = function (shader, renderer) {
    m.onBeforeCompile.call(c, shader, renderer);
    bindUniforms(shader.uniforms, c);
  };
  c.customProgramCacheKey = () => m.customProgramCacheKey();
  c.mixer = m.mixer;
  return c;
}

export function ownMaterial(mesh) {
  const m = mesh?.material;
  if (!m?.userData?.drcFx || Array.isArray(m)) return null;
  if (!m.userData.drcOwn) mesh.material = cloneMaterial(m, { drcOwn: true, drcBoost: { value: -100 } });
  return mesh.material;
}

export function boostMesh(mesh, long = 1) {
  const m = ownMaterial(mesh);
  if (!m) return;
  m.userData.drcBoost.value = game.dice3d.uniforms.time.value;
  m.userData.drcCrit.long.value = long;
}
