// Críticos: o d12 de Esperança ataca o d12 de Medo (Olhar da Draconisa).
//   Vidente das Estrelas  → cometa estelar que explode o Medo em estilhaços
//   Elixir de Seivarina   → jato de seiva que cobre o Medo com âmbar grosso, que endurece
//   Surto de Mana         → raio elemental que derrete o Medo; o olho cai inteiro no chão
//   Corte de Vento        → lâmina que corta o Medo ao meio
//
// O Dice So Nice não expõe o three.js; os objetos do efeito são montados com os
// construtores dos próprios dados (Mesh, BufferGeometry, material) e shaders próprios.

import { ownMaterial, newCrit } from "./shader.mjs";

const ADDITIVE = 2, DOUBLE_SIDE = 2;

const LIB = `
float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+1.),f.x),f.y),f.z);}
float n2(vec2 p){return n(vec3(p,0.));}
`;

const VS_UV = `varying vec2 vUv;void main(){vUv=position.xy+.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const VS_LIT = `varying vec3 vP;varying vec3 vN;varying vec3 vV;varying vec3 vC;varying vec3 vU;
void main(){vP=position;mat4 im=inverse(modelMatrix);vC=(im*vec4(cameraPosition,1.)).xyz;vU=normalize((im*vec4(0.,1.,0.,0.)).xyz);
vec4 w=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-w.xyz);gl_Position=projectionMatrix*w;}`;

const FS_BEAM = `uniform float t;uniform float pr;uniform float th;uniform float fade;uniform float gain;varying vec2 vUv;
${LIB}
void main(){float x=vUv.x,y=vUv.y-.5;float head=pr;if(x>head)discard;float tail=smoothstep(head-.9,head,x);
float w=.5*(.35+.65*smoothstep(0.,1.,x/max(head,.001)));float core=smoothstep(.09*w,0.,abs(y));float glow=smoothstep(.5*w,0.,abs(y));vec3 c;
if(th<.5){float st=step(.93,h2(floor(vec2(x*160.,y*40.)+floor(t*20.))));c=vec3(.75,.85,1.)*core*2.+vec3(.25,.35,1.)*glow*.8+vec3(1.)*st*glow*2.;}
else if(th<2.5){float ph=x*40.-t*28.;float y1=sin(ph)*.22*w,y2=sin(ph+3.14159)*.22*w;float s1=smoothstep(.09*w,0.,abs(y-y1)),s2=smoothstep(.09*w,0.,abs(y-y2));float tb=n2(vec2(x*30.-t*20.,y*12.));
c=vec3(1.,.35,.03)*(s1*2.6+glow*.9*tb)+vec3(.1,.6,1.)*(s2*2.6+glow*.9*(1.-tb))+vec3(1.,.95,.9)*core*1.5+vec3(.8,.7,1.)*glow*.6;}
else{c=vec3(1.)*core*2.4+vec3(.9,.03,.06)*smoothstep(.25*w,.03*w,abs(y))*1.6+vec3(.6,.0,.0)*glow*.5;}
gl_FragColor=vec4(c*tail*fade*gain,1.);}`;

const FS_HEAD = `uniform float t;uniform vec3 col;varying vec2 vUv;void main(){vec2 p=(vUv-.5)*2.;float r=length(p);float a=atan(p.y,p.x);
float star=smoothstep(.05,0.,abs(p.x)*abs(p.y)*6.)*smoothstep(1.,0.,r);float core=smoothstep(.35,0.,r);float halo=smoothstep(1.,0.,r)*.5;float rays=pow(abs(sin(a*4.+t*6.)),20.)*smoothstep(1.,.1,r);
gl_FragColor=vec4(col*(core*2.5+halo+star*2.+rays*.8),1.);}`;

const FS_FLASH = `uniform float k;varying vec2 vUv;
${LIB}
void main(){vec2 p=vUv-.5;float r=length(p);float a=atan(p.y,p.x);float rays=pow(abs(sin(a*7.+1.)),30.)+pow(abs(sin(a*11.+2.)),40.)*.7;
float core=smoothstep(.12*k+.02,0.,r);float halo=smoothstep(.5,0.,r)*.35;float ray=rays*smoothstep(.5,.0,r)*1.2;
float st=step(.985,h2(floor(p*60.)))*smoothstep(.5*k+.05,0.,abs(r-.38*k));
vec3 c=vec3(.8,.88,1.)*(core*2.+halo+ray)+vec3(1.)*st*3.;float f=smoothstep(0.,.08,k)*(1.-smoothstep(.45,1.,k));gl_FragColor=vec4(c*f,1.);}`;

const FS_GOLD = `varying vec3 vP;varying vec3 vN;varying vec3 vV;varying vec3 vC;varying vec3 vU;void main(){vec3 N=normalize(vN),V=normalize(vV);float fr=pow(1.-max(dot(N,V),0.),1.5);float sp=pow(max(dot(reflect(-normalize(vec3(.4,.8,.6)),N),V),0.),40.);
vec3 c=mix(vec3(.9,.5,.05),vec3(1.,.85,.4),fr)+vec3(1.)*sp*1.5+vec3(1.,.6,.1)*.25;gl_FragColor=vec4(c,1.);}`;

const FS_RESIN = `uniform float t;uniform float cov;uniform float hard;uniform float sc;varying vec3 vP;varying vec3 vN;varying vec3 vV;varying vec3 vC;varying vec3 vU;
${LIB}
void main(){vec3 P=vP*sc;float upv=dot(normalize(P),normalize(vU));float front=1.-2.4*cov;float drip=(n(vec3(atan(P.z,P.x)*3.,0.,t*.6*(1.-hard)))-.5)*.55;
if(upv+drip<front)discard;float edge=smoothstep(front,front+.12,upv+drip);
float fr=pow(1.-abs(dot(normalize(vN),normalize(vV))),1.6);
vec3 deep=mix(vec3(.55,.25,.02),vec3(.95,.6,.1),n(P*2.5+vec3(0.,t*.6*(1.-hard),0.)));
vec3 c=deep*(.55+.45*edge)+vec3(1.,.85,.45)*fr*1.1;
c+=vec3(1.,.8,.35)*(1.-hard)*.35*max(0.,sin(upv*22.-t*8.+n(P*3.)*4.));
c+=vec3(1.,.95,.7)*step(.965,h(floor(P*18.)))*.6;
float sp=pow(max(dot(reflect(-normalize(vec3(.4,.8,.6)),normalize(vN)),normalize(vV)),0.),80.);c+=vec3(1.)*sp*(1.+hard*2.5);
float sp2=pow(max(dot(reflect(-normalize(vec3(-.6,.4,.7)),normalize(vN)),normalize(vV)),0.),25.);c+=vec3(1.,.9,.6)*sp2*.4*(.4+hard);
gl_FragColor=vec4(c,.78+fr*.2);}`;

// Olho solto (Surto de Mana): o mesmo olho do Olhar da Draconisa, desenhado na superfície de uma esfera.
const FS_EYE = `uniform float t;varying vec3 vP;varying vec3 vN;varying vec3 vV;varying vec3 vC;varying vec3 vU;
${LIB}
void main(){vec3 nn=normalize(vP);vec3 g=normalize(normalize(vC)+vec3(.25*sin(t*.7),.18*sin(t*1.1+1.),.15*sin(t*.5)));
vec3 up=normalize(vU);vec3 xa=normalize(cross(up,g));vec3 ya=cross(g,xa);float lx=dot(nn,xa),ly=dot(nn,ya),lz=dot(nn,g);float ang=acos(clamp(lz,-1.,1.));
float dil=.07+.05*smoothstep(.3,1.,sin(t*.8)*.5+.5);float pupil=smoothstep(dil,dil*.6,abs(lx)/(1.-.6*ly*ly+.001))*smoothstep(.95,.7,abs(ly))*step(0.,lz);
vec3 sp=nn*22.;vec3 ci=floor(sp);float md=9.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)for(int k=-1;k<=1;k++){vec3 o=vec3(i,j,k);vec3 r=o+vec3(h(ci+o),h(ci+o+2.),h(ci+o+5.))-fract(sp);md=min(md,dot(r,r));}
float scl=smoothstep(.0,.5,md);float glowTop=smoothstep(.05,.75,ly)*smoothstep(1.5,.3,ang);
vec3 iris=mix(vec3(.0,.05,.03),vec3(.02,.45,.2),smoothstep(1.9,.4,ang));iris=mix(iris,vec3(.35,1.,.55),clamp(glowTop*1.1,0.,1.));
float streak=.5+.5*sin(atan(ly,lx)*60.+n(nn*6.)*4.);iris*=(.25+.75*smoothstep(-.95,.15,ly))*(.35+.65*smoothstep(1.65,.7,ang));iris*=1.-.6*streak*smoothstep(.1,-.8,ly)*smoothstep(.3,1.3,ang);iris+=vec3(.2,.9,.45)*glowTop*.45;
iris*=.88+.22*(1.-scl);vec3 c=iris*(1.-pupil*.95)*1.15;
float fr=pow(1.-max(dot(normalize(vN),normalize(vV)),0.),2.);c+=vec3(.3,1.,.5)*fr*.5;
float spk=pow(max(dot(reflect(-normalize(vec3(.4,.8,.6)),normalize(vN)),normalize(vV)),0.),60.);c+=vec3(1.)*spk*1.2;
gl_FragColor=vec4(c,1.);}`;

/** Peças do three.js tiradas dos próprios dados do Dice So Nice. */
function kitFrom(mesh) {
  const pos = mesh.geometry.attributes.position;
  return {
    Mesh: mesh.constructor,
    Geometry: mesh.geometry.constructor,
    Attribute: pos.constructor,
    Material: mesh.material.constructor,
    Vec3: mesh.position.constructor,
    Quat: mesh.quaternion.constructor,
    Mat4: mesh.matrix.constructor,
  };
}

function attr(K, array, size) {
  const a = new K.Attribute(array, size);
  if (a.itemSize !== size) { a.array = array; a.itemSize = size; a.count = array.length / size; }
  return a;
}

function planeGeo(K) {
  const g = new K.Geometry();
  g.setAttribute("position", attr(K, new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3));
  g.setAttribute("normal", attr(K, new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  g.setAttribute("uv", attr(K, new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

function sphereGeo(K, ws = 32, hs = 20) {
  const p = [], nrm = [], uv = [], idx = [];
  for (let y = 0; y <= hs; y++) for (let x = 0; x <= ws; x++) {
    const u = x / ws, v = y / hs, th = u * Math.PI * 2, ph = v * Math.PI;
    const px = -Math.cos(th) * Math.sin(ph), py = Math.cos(ph), pz = Math.sin(th) * Math.sin(ph);
    p.push(px, py, pz); nrm.push(px, py, pz); uv.push(u, 1 - v);
  }
  for (let y = 0; y < hs; y++) for (let x = 0; x < ws; x++) {
    const a = y * (ws + 1) + x, b = a + ws + 1;
    if (y !== 0) idx.push(a, b, a + 1);
    if (y !== hs - 1) idx.push(a + 1, b, b + 1);
  }
  const g = new K.Geometry();
  g.setAttribute("position", attr(K, new Float32Array(p), 3));
  g.setAttribute("normal", attr(K, new Float32Array(nrm), 3));
  g.setAttribute("uv", attr(K, new Float32Array(uv), 2));
  g.setIndex(idx);
  return g;
}

let KEY = 0;
/** Material com shader próprio, criado a partir do material dos dados. */
function shaderMat(K, vs, fs, uniforms, opts = {}) {
  const m = new K.Material();
  const key = `drc-crit-${++KEY}`;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = vs;
    sh.fragmentShader = fs;
  };
  m.customProgramCacheKey = () => key + fs.length;
  m.transparent = !!opts.transparent;
  m.depthWrite = opts.depthWrite ?? true;
  m.depthTest = opts.depthTest ?? true;
  if (opts.additive) m.blending = ADDITIVE;
  if (opts.double) m.side = DOUBLE_SIDE;
  m.mixer = { update() {} };
  return m;
}

const u = (value) => ({ value });
const ease = (x) => x * x * (3 - 2 * x);
const clamp01 = (x) => Math.min(1, Math.max(0, x));

/** Dispara o crítico. hope/fear: meshes dos d12 na cena; fx: efeito do conjunto de Esperança. */
export function runCritical(fx, hope, fear) {
  const box = game.dice3d?.box;
  const scene = box?.diceScene?.scene, camera = box?.diceScene?.camera;
  if (!scene || !camera || !hope || !fear) return;
  const K = kitFrom(fear);
  const time = () => game.dice3d.uniforms.time.value;
  const t0 = time();

  fear.geometry.computeBoundingSphere?.();
  const R = (fear.geometry.boundingSphere?.radius ?? 0.03) * fear.scale.x;
  const HP = hope.getWorldPosition(new K.Vec3()), FP = fear.getWorldPosition(new K.Vec3());

  // Eixos da tela no mundo (a câmera do Dice So Nice olha a mesa de cima).
  const camQ = camera.getWorldQuaternion(new K.Quat());
  const right = new K.Vec3(1, 0, 0).applyQuaternion(camQ), toCam = new K.Vec3(0, 0, 1).applyQuaternion(camQ);
  const dir = FP.clone().sub(HP).normalize();
  const cutN = toCam.clone().cross(dir).normalize();          // normal do corte, no plano da tela

  const objs = [];
  const add = (o) => { scene.add(o); objs.push(o); return o; };
  const billboard = (mesh, from, to, width) => {
    const x = to.clone().sub(from); const len = x.length(); x.normalize();
    const z = toCam.clone(); const y = z.clone().cross(x).normalize();
    const m = new K.Mat4().makeBasis(x, y, z);
    mesh.quaternion.setFromRotationMatrix(m);
    mesh.position.copy(from).add(to).multiplyScalar(0.5).add(toCam.clone().multiplyScalar(R * 1.5));
    mesh.scale.set(len, width, 1);
  };

  const fearMat = ownMaterial(fear);
  const crit = () => fearMat?.userData?.drcCrit;
  const travel = fx === "vento" ? 0.32 : 0.5;

  // --- projétil -------------------------------------------------------------
  let beam = null, beamU = null, headM = null, headU = null, drops = [];
  if (fx !== "elixir") {
    beamU = { t: u(0), pr: u(0), th: u({ vidente: 0, mana: 2, vento: 3 }[fx] ?? 0), fade: u(1), gain: u({ vidente: 1.8, mana: 1.9, vento: 1.5 }[fx] ?? 1.5) };
    beam = add(new K.Mesh(planeGeo(K), shaderMat(K, VS_UV, FS_BEAM, beamU, { transparent: true, depthWrite: false, depthTest: false, additive: true, double: true })));
    const from = HP.clone().sub(dir.clone().multiplyScalar(R * 1.2));
    const to = FP.clone().add(dir.clone().multiplyScalar(fx === "vento" ? R * 3 : R * 0.4));
    billboard(beam, from, to, R * ({ vidente: 2.8, mana: 2.8, vento: 1.9 }[fx] ?? 2) * 0.9);
    beam.renderOrder = 20;
    if (fx !== "vento") {
      headU = { t: u(0), col: u(fx === "mana" ? { x: 1, y: .7, z: .5 } : { x: .85, y: .9, z: 1 }) };
      headM = add(new K.Mesh(planeGeo(K), shaderMat(K, VS_UV, FS_HEAD, headU, { transparent: true, depthWrite: false, depthTest: false, additive: true })));
      headM.quaternion.copy(camQ); headM.renderOrder = 21;
      headM.userData = { from, to };
    }
  } else {
    const gold = shaderMat(K, VS_LIT, FS_GOLD, {});
    const sg = sphereGeo(K, 16, 10);
    for (let k = 0; k < 34; k++) { const m = add(new K.Mesh(sg, gold)); m.visible = false; drops.push(m); }
  }

  // --- efeito no dado de Medo ---------------------------------------------
  let shards = null, flash = null, flashU = null, coat = null, coatU = null, eye = null, eyeU = null, half = null;
  const upW = new K.Vec3(0, 1, 0);

  function startEffect() {
    if (fx === "vidente") {
      fear.visible = false;
      const g = fear.geometry.index ? fear.geometry.toNonIndexed() : fear.geometry;
      const pos = g.attributes.position.array, nor = g.attributes.normal?.array;
      shards = [];
      for (let i = 0; i < pos.length; i += 9) {
        const c = new K.Vec3((pos[i] + pos[i + 3] + pos[i + 6]) / 3, (pos[i + 1] + pos[i + 4] + pos[i + 7]) / 3, (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3);
        const p = new Float32Array(9);
        for (let k = 0; k < 3; k++) { p[k * 3] = pos[i + k * 3] - c.x; p[k * 3 + 1] = pos[i + k * 3 + 1] - c.y; p[k * 3 + 2] = pos[i + k * 3 + 2] - c.z; }
        const gg = new K.Geometry();
        gg.setAttribute("position", attr(K, p, 3));
        if (nor) gg.setAttribute("normal", attr(K, nor.slice(i, i + 9), 3));
        if (g.attributes.uv) gg.setAttribute("uv", attr(K, g.attributes.uv.array.slice((i / 3) * 2, (i / 3) * 2 + 6), 2));
        const m = add(new K.Mesh(gg, fearMat));
        m.userData = { c, spin: [Math.random() - .5, Math.random() - .5, Math.random() - .5].map((v) => v * 14), sp: .9 + Math.random() * 1.4 };
        shards.push(m);
      }
      fearMat.side = DOUBLE_SIDE;
      flashU = { k: u(0) };
      flash = add(new K.Mesh(planeGeo(K), shaderMat(K, VS_UV, FS_FLASH, flashU, { transparent: true, depthWrite: false, depthTest: false, additive: true })));
      flash.quaternion.copy(camQ); flash.renderOrder = 22;
      flash.position.copy(FP).add(toCam.clone().multiplyScalar(R * 2));
      flash.scale.setScalar(R * 10);
    } else if (fx === "elixir") {
      coatU = { t: u(0), cov: u(0), hard: u(0), sc: u(1 / (R / fear.scale.x * 1.2)) };
      coat = add(new K.Mesh(fear.geometry, shaderMat(K, VS_LIT, FS_RESIN, coatU, { transparent: true, depthWrite: false, double: true })));
      coat.position.copy(FP); coat.quaternion.copy(fear.getWorldQuaternion(new K.Quat()));
      coat.scale.setScalar(fear.scale.x * 1.2);
    } else if (fx === "mana") {
      eyeU = { t: u(0) };
      eye = add(new K.Mesh(sphereGeo(K), shaderMat(K, VS_LIT, FS_EYE, eyeU)));
      eye.visible = false;
      eye.scale.setScalar(R * 0.66);
    } else if (fx === "vento") {
      // Segunda metade: o mesmo dado, com material próprio e o lado oposto do corte.
      half = fear.clone();
      const hm = fearMat.clone();
      hm.userData = { ...fearMat.userData, drcCrit: newCrit() };
      hm.onBeforeCompile = fearMat.onBeforeCompile; hm.customProgramCacheKey = fearMat.customProgramCacheKey; hm.mixer = fearMat.mixer;
      hm.side = DOUBLE_SIDE; fearMat.side = DOUBLE_SIDE;
      half.material = hm;
      fear.parent.add(half); objs.push(half);
    }
  }

  const fearQ0 = fear.quaternion.clone(), fearP0 = fear.position.clone();
  let started = false, finished = false;
  const tick = () => {
    if (finished) return;
    if (!fear.parent && !shards) return cleanup();          // os dados sumiram
    const e = time() - t0;
    if (beamU) { beamU.t.value = time(); const pr = clamp01(e / travel); beamU.pr.value = pr; beamU.fade.value = 1 - clamp01((e - travel - .3) / 1.0) * (fx === "mana" ? .6 : 1); }
    if (headM) {
      const pr = clamp01(e / travel); headU.t.value = time();
      headM.visible = e < travel + .25;
      headM.position.copy(headM.userData.from).lerp(headM.userData.to, pr).add(toCam.clone().multiplyScalar(R * 2));
      headM.scale.setScalar(R * (fx === "mana" ? 2.4 : 1.9) * (1 + .15 * Math.sin(e * 30)));
    }
    if (drops.length) {
      drops.forEach((m, k) => {
        const s0 = e / travel - k * .022;
        if (s0 < 0 || s0 > 1.25) { m.visible = false; return; }
        const s1 = Math.min(1, s0); m.visible = true;
        m.position.copy(HP).lerp(FP, s1).add(upW.clone().multiplyScalar(Math.sin(s1 * Math.PI) * R * 4 + R * .6));
        const r = R * .38 * (1 - k / 60) * (s0 > 1 ? Math.max(0, 1 - (s0 - 1) * 4) : 1);
        m.scale.set(r * 1.3, r, r);
      });
    }
    if (!started && e >= travel) { started = true; startEffect(); }
    if (started) {
      const k = e - travel;
      if (fx === "vidente" && shards) {
        const ee = 1 - Math.exp(-k * 2.2);
        const fq = fear.getWorldQuaternion(new K.Quat());
        shards.forEach((m) => {
          const d = m.userData.c.clone().normalize().applyQuaternion(fq);
          const wp = m.userData.c.clone().applyQuaternion(fq).multiplyScalar(fear.scale.x);
          m.position.copy(FP).add(wp).add(d.multiplyScalar(ee * R * 4.5 * m.userData.sp));
          m.position.y -= k * k * R * .5;
          m.quaternion.copy(fq);
          m.rotateX(m.userData.spin[0] * ee * .3); m.rotateY(m.userData.spin[1] * ee * .3);
          m.scale.setScalar(fear.scale.x * Math.max(0, 1 - Math.max(0, k - 1.6) / 1.4));
        });
        flashU.k.value = clamp01(k / 1.1);
        if (k > 3.2) { shards.forEach((m) => (m.visible = false)); flash.visible = false; }
      } else if (fx === "elixir" && coat) {
        coatU.t.value = time();
        coatU.cov.value = clamp01(k / 1.4);
        coatU.hard.value = clamp01((k - 1.6) / 1.2);
        if (coatU.hard.value >= 1) coatU.t.value = t0 + 10;        // endurecido: para de fluir
        crit().coat.value = clamp01(k / 1.4) * .6;
        crit().labFade.value = .6 * coatU.cov.value;
        coat.position.copy(fear.getWorldPosition(new K.Vec3()));
        coat.quaternion.copy(fear.getWorldQuaternion(new K.Quat()));
      } else if (fx === "mana") {
        const mm = ease(clamp01(k / 2.4));
        crit().melt.value = mm;
        crit().labFade.value = clamp01(mm * 1.6);
        if (mm > .3) {
          crit().noEye.value = 1;
          eye.visible = true; eyeU.t.value = time();
          const kk = Math.max(0, k - .72);
          const floorY = FP.y - R * .9 + R * .66, y0 = FP.y;
          let y = y0 - 4.5 * kk * kk * R * 5;
          if (y < floorY) { const tb = kk - Math.sqrt((y0 - floorY) / (4.5 * R * 5)); y = floorY + Math.abs(Math.sin(tb * 9)) * R * .5 * Math.exp(-tb * 4); }
          eye.position.copy(FP).add(right.clone().multiplyScalar(Math.min(R * .9, kk * R * .7)));
          eye.position.y = y;
        }
      } else if (fx === "vento" && half) {
        const sep = ease(clamp01(k / .6));
        const fq = fear.getWorldQuaternion(new K.Quat());
        const nO = cutN.clone().applyQuaternion(fq.clone().invert());
        crit().clip.value.set(nO.x, nO.y, nO.z, 1);
        const hc = half.material.userData.drcCrit;
        if (hc) hc.clip.value.set(nO.x, nO.y, nO.z, -1);
        const offW = cutN.clone().multiplyScalar(R * .9 * sep).add(dir.clone().multiplyScalar(R * .35 * sep));
        const parentInv = fear.parent.getWorldQuaternion(new K.Quat()).invert();
        fear.position.copy(fearP0).add(offW.clone().applyQuaternion(parentInv));
        half.position.copy(fearP0).sub(offW.clone().applyQuaternion(parentInv).multiplyScalar(1)).add(dir.clone().multiplyScalar(R * .7 * sep).applyQuaternion(parentInv));
        half.quaternion.copy(fearQ0);
        const spin = new K.Quat().setFromAxisAngle(toCam.clone().applyQuaternion(parentInv), -.12 * sep);
        fear.quaternion.copy(spin.clone().multiply(fearQ0));
        half.quaternion.copy(spin.clone().invert().multiply(fearQ0));
      }
    }
    if (e > 30) cleanup();
  };

  function cleanup() {
    if (finished) return;
    finished = true;
    canvas.app?.ticker?.remove(tick);
    for (const o of objs) {
      o.parent?.remove(o);
      if (o.geometry && o.geometry !== fear.geometry) o.geometry.dispose?.();
    }
    if (fearMat?.userData?.drcCrit) {
      const c = fearMat.userData.drcCrit;
      c.clip.value.set(0, 0, 0, 0); c.melt.value = 0; c.coat.value = 0; c.hard.value = 0; c.noEye.value = 0; c.labFade.value = 0;
    }
    fear.visible = true;
  }

  canvas.app?.ticker?.add(tick);
  return cleanup;
}
