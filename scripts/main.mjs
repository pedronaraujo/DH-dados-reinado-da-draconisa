// Dados do Reinado da Draconisa — conjuntos animados para o Dice So Nice.

import { MODULE_ID, SYSTEMS, KITS, FACES } from "./sets.mjs";
import { prepareMaterial, injectShader, onSpawn, boostMesh } from "./shader.mjs";
import { DiceAssignmentApp, applyKit, removeKit } from "./app.mjs";
import { runCritical, clearCriticals, SOUND_DELAY } from "./crit.mjs";
import { playDragonShadow } from "./shadow.mjs";
import { runDuality, hasDuality } from "./duality.mjs";

/** Pasta em que o módulo é servido (funciona qualquer que seja o nome da pasta). */
const ROOT_URL = new URL("../", import.meta.url);
const MODULE_ROOT = ROOT_URL.origin === window.location.origin
  ? ROOT_URL.pathname.replace(/^\//, "")
  : ROOT_URL.href;
export const COLORSET = "drc-transparente";

/**
 * Pasta dos números de cada dado. d4, d10, d100 e d20 têm versões próprias, ajustadas à face real:
 * no d4 o Dice So Nice desenha a imagem com 60/largura da célula, então imagens MAIORES saem MENORES
 * (por isso 320 px, com o algarismo ocupando quase tudo); nos outros o número vai no centro da face.
 */
const LABEL_FOLDER = { d4: "d4", d10: "d10", d100: "d10", d20: "d20" };
const labelFolder = (sys, type) => (LABEL_FOLDER[type] ? `${sys.labels}/${LABEL_FOLDER[type]}` : sys.labels);
const labelPath = (folder, name) => `${MODULE_ROOT}assets/labels/${folder}/${name}.webp`;

Hooks.once("init", () => {
  game.settings.registerMenu(MODULE_ID, "assign", {
    name: "DRC.menu.name",
    label: "DRC.menu.label",
    hint: "DRC.menu.hint",
    icon: "fa-solid fa-dice-d20",
    type: DiceAssignmentApp,
    restricted: true,
  });
  game.settings.register(MODULE_ID, "effectsMode", {
    name: "DRC.settings.mode.name",
    hint: "DRC.settings.mode.hint",
    scope: "world", config: true, type: String, default: "auto",
    choices: { auto: "DRC.settings.mode.auto", dsn: "DRC.settings.mode.dsn" },
  });
  game.settings.register(MODULE_ID, "sounds", {
    name: "DRC.settings.sounds.name",
    hint: "DRC.settings.sounds.hint",
    scope: "client", config: true, type: Boolean, default: true,
  });
  game.settings.register(MODULE_ID, "soundVolume", {
    name: "DRC.settings.volume.name",
    scope: "client", config: true, type: Number, default: 0.8,
    range: { min: 0, max: 1, step: 0.05 },
  });
  game.modules.get(MODULE_ID).api = { KITS, applyKit, removeKit, open: () => new DiceAssignmentApp().render(true) };
});

async function loadDsnApi() {
  const url = new URL(foundry.utils.getRoute("modules/dice-so-nice/api.js"), window.location.origin).href;
  return import(url);
}

Hooks.once("diceSoNiceReady", (dice3d) => registerDice(dice3d));

/** Registra os conjuntos no Dice So Nice (exportado para testes sem reinstalar). */
export async function registerDice(dice3d) {
  let DiceSystem, DiceSFX;
  try { ({ DiceSystem, DiceSFX } = await loadDsnApi()); }
  catch (err) {
    console.error(`${MODULE_ID} | Dice So Nice sem api.js`, err);
    ui.notifications?.error(game.i18n.localize("DRC.notify.updateDsn"), { permanent: true });
    return;
  }

  dice3d.addColorset({
    name: COLORSET,
    description: "DRC.colorset",
    category: "Reinado da Draconisa",
    foreground: "#00000000",
    background: "#00000000",
    outline: "none",
    edge: "#00000000",
    texture: "none",
    material: "plastic",
    font: "Arial",
    visibility: "hidden",
  }, "default");

  for (const sys of SYSTEMS) {
    const system = new DiceSystem(sys.id, sys.name, "default", "Reinado da Draconisa");
    system.registerProcessMaterialCallback((type, material) => prepareMaterial(sys.fx, type, material));
    system.registerBeforeShaderCompileCallback((shader, material) => injectShader(shader, material));
    system.on(DiceSystem.DICE_EVENT_TYPE.SPAWN, ({ dice }) => { onSpawn(dice); dropGlobalEffects(dice); });
    dice3d.addSystem(system, "default");
    for (const [type, faces] of Object.entries(FACES)) {
      const special = sys.special[type] ?? {};
      dice3d.addDicePreset({
        type,
        system: sys.id,
        colorset: COLORSET,
        labels: faces.map((f) => labelPath(special[f] ? sys.labels : labelFolder(sys, type), special[f] ?? f)),
      });
    }
  }
  if (DiceSFX) registerSfx(dice3d, DiceSFX);
}

/**
 * Os efeitos "para todos" do mestre se somam aos de cada jogador no Dice So Nice.
 * Nos dados dos conjuntos valem só os efeitos do próprio conjunto.
 */
function dropGlobalEffects(mesh) {
  if (!Array.isArray(mesh?.specialEffects)) return;
  mesh.specialEffects = mesh.specialEffects.filter((e) => !e?.options?.isGlobal || String(e.specialEffect).startsWith("Drc"));
}
/** No modo automático quem dispara é o fim da rolagem; a lista do Dice So Nice não pode repetir o efeito. */
const firedByHook = () => game.settings.get(MODULE_ID, "effectsMode") === "auto";

/**
 * Efeitos na lista de Efeitos Especiais do Dice So Nice, para quem prefere
 * configurar ali (gatilhos "Duality · Com Esperança / Com Medo / Crítico").
 */
function registerSfx(dice3d, DiceSFX) {
  class DrcGlow extends DiceSFX {
    static id = "DrcGlow";
    static specialEffectName = "DRC.sfx.glow";
    static PLAY_ONLY_ONCE_PER_MESH = true;
    async play() {
      if (firedByHook()) return false;
      const m = this.dicemesh;
      const fx = m?.material?.userData?.drcFx;
      if (!fx) return false;
      // O gatilho vale para os dois d12 da dualidade: brilha só o que venceu.
      const roll = game.messages.get(this.options?._messageId)?.rolls?.find(isDuality);
      if (roll) {
        const isFear = m.material.userData.system === FEAR_SYSTEM;
        if (roll.isCritical || (isFear ? !roll.withFear : !roll.withHope)) return false;
      }
      if (fx === "draconisa") fearWins(m, dualityMeshes().find((o) => HOPE_SYSTEMS.has(o.material.userData.system) && o.material.userData.system !== FEAR_SYSTEM));
      else hopeWins(m);
    }
  }
  class DrcCritical extends DiceSFX {
    static id = "DrcCritical";
    static specialEffectName = "DRC.sfx.critical";
    static PLAY_ONLY_ONCE_PER_MESH = true;
    async play() {
      if (firedByHook()) return false;
      const pair = criticalPair(this.dicemesh);
      if (!pair) return false;
      runCritical(pair.fx, pair.hope, pair.fear);
      playCriticalSound(pair.fx);
    }
  }
  class DrcDragonShadow extends DiceSFX {
    static id = "DrcDragonShadow";
    static specialEffectName = "DRC.sfx.shadow";
    static PLAY_ONLY_ONCE_PER_MESH = true;
    async play() {
      if (firedByHook()) return false;
      if (!isDraconisaD20(this.dicemesh)) return false;
      dragonCritical(this.dicemesh);
    }
  }
  dice3d.addSFXMode(DrcDragonShadow);
  dice3d.addSFXMode(DrcGlow);
  dice3d.addSFXMode(DrcCritical);
}

/** Acha o par Esperança/Medo na mesa a partir de um dos dois dados (uma vez por par). */
const CRIT_DONE = new WeakSet();
function criticalPair(mesh) {
  const meshes = dualityMeshes();
  const sys = (m) => m.material.userData.system;
  const fear = sys(mesh) === FEAR_SYSTEM ? mesh : meshes.find((m) => m !== mesh && sys(m) === FEAR_SYSTEM);
  const hope = sys(mesh) !== FEAR_SYSTEM ? mesh : meshes.find((m) => m !== mesh && HOPE_SYSTEMS.has(sys(m)) && sys(m) !== FEAR_SYSTEM);
  const fx = hope?.material?.userData?.drcFx;
  if (!hope || !fear || !fx || fx === "draconisa" || CRIT_DONE.has(fear)) return null;
  CRIT_DONE.add(fear);
  return { hope, fear, fx };
}

// ---------------------------------------------------------------------------
// Efeito da dualidade: com Esperança, o dado faz o efeito do conjunto; com Medo,
// o Olhar da Draconisa acende e as garras rasgam o dado de Esperança.
// Roda em todos os clientes que veem a rolagem.

const HOPE_SYSTEMS = new Set(Object.values(KITS).map((k) => k.hope).filter(Boolean));
const FEAR_SYSTEM = "drc-draconisa";

function isDuality(roll) {
  const Duality = game.system?.api?.dice?.DualityRoll;
  return Duality ? roll instanceof Duality : !!roll?.dHope;
}

/** Valor que a face de cima do dado mostra. */
function meshValue(mesh) {
  const v = mesh.result ?? mesh.userData?.result ?? mesh.notation?.result;
  if (typeof v === "number") return v;
  if (v && typeof v === "object") return v.result ?? v.value ?? null;
  return null;
}

function dualityMeshes() {
  const out = [];
  game.dice3d?.box?.diceScene?.scene?.traverse((o) => {
    if (o.isMesh && o.material?.userData?.drcFx && o.shape === "d12") out.push(o);
  });
  return out;
}

function highlightDuality(roll) {
  const hopeV = roll.dHope?.total, fearV = roll.dFear?.total;
  if (hopeV == null || fearV == null) return;
  const meshes = dualityMeshes();
  const sys = (m) => m.material.userData.system;
  const pick = (test, value) => meshes.find((m) => test(sys(m)) && meshValue(m) === value)
    ?? meshes.find((m) => test(sys(m)));
  // Crítico: o dado de Esperança ataca o de Medo, no estilo do conjunto.
  if (roll.isCritical) {
    const hope = pick((s) => HOPE_SYSTEMS.has(s) && s !== FEAR_SYSTEM, hopeV);
    const fear = meshes.find((m) => m !== hope && sys(m) === FEAR_SYSTEM && meshValue(m) === fearV)
      ?? meshes.find((m) => m !== hope && sys(m) === FEAR_SYSTEM);
    const fx = hope?.material.userData.drcFx;
    if (hope && fear && fx && fx !== "draconisa") {
      runCritical(fx, hope, fear);
      playCriticalSound(fx);
    }
    return;
  }
  // Com Esperança brilha o dado de Esperança; com Medo, o de Medo.
  if (roll.withHope) {
    const m = pick((s) => HOPE_SYSTEMS.has(s) && s !== FEAR_SYSTEM, hopeV);
    if (m) hopeWins(m);
  }
  if (roll.withFear) {
    const m = pick((s) => s === FEAR_SYSTEM, fearV);
    if (m) fearWins(m, pick((s) => HOPE_SYSTEMS.has(s) && s !== FEAR_SYSTEM, hopeV));
  }
}

/** Com Esperança: o dado faz o efeito do conjunto. */
function hopeWins(hope) {
  const fx = hope.material.userData.drcFx;
  if (hope.shape === "d12" && hasDuality("hope", fx)) runDuality("hope", hope); else boostMesh(hope);
  playSound(fx);
}
/** Com Medo: o olho da Draconisa se abre e as garras rasgam o dado de Esperança (se for de um dos conjuntos). */
function fearWins(fear, hope) {
  boostMesh(fear);
  if (hope && hope !== fear && hasDuality("fear", hope.material.userData.drcFx)) runDuality("fear", hope, fear);
  playSound("medo");
}

/** O golpe só acerta depois da preparação: o som espera para cair junto com ele. */
function playCriticalSound(fx) { setTimeout(() => playSound(`crit_${fx}`), (SOUND_DELAY[fx] ?? 0) * 1000); }

/** Som do efeito, se o usuário deixou ligado. */
function playSound(name) {
  if (!name || !game.settings.get(MODULE_ID, "sounds")) return;
  const file = name === "draconisa" ? "medo" : name;
  foundry.audio.AudioHelper.play({
    src: `${MODULE_ROOT}assets/sounds/${file}.ogg`,
    volume: game.settings.get(MODULE_ID, "soundVolume"),
    autoplay: true, loop: false,
  }, false);
}

// Uma nova rolagem limpa os críticos da anterior (âmbar, metades, olho, pó).
Hooks.on("diceSoNiceRollStart", () => clearCriticals());

// --- 20 natural no d20 do Olhar da Draconisa: a sombra da Draconisa passa pela mesa ---
function isDraconisaD20(m) {
  return m?.isMesh && m.shape === "d20" && m.material?.userData?.system === FEAR_SYSTEM;
}
/** Lugar do dado na tela, em alturas de tela a partir do centro (o fogo se abre em volta dele). */
function screenSpot(mesh) {
  const camera = game.dice3d?.box?.diceScene?.camera, rect = game.dice3d?.box?.renderer?.domElement?.getBoundingClientRect?.();
  if (!mesh?.getWorldPosition || !camera) return null;
  try {
    const W = rect?.width || window.innerWidth, H = rect?.height || window.innerHeight, L = rect?.left ?? 0, T = rect?.top ?? 0;
    const c = mesh.getWorldPosition(mesh.position.clone()), R = (mesh.geometry.boundingSphere?.radius ?? 0.03) * mesh.getWorldScale(mesh.position.clone()).x;
    const right = mesh.position.clone().set(1, 0, 0).applyQuaternion(camera.getWorldQuaternion(mesh.quaternion.clone()));
    const e = c.clone().addScaledVector(right, R).project(camera); c.project(camera);
    const at = (p) => [(L + (p.x * .5 + .5) * W - window.innerWidth / 2) / window.innerHeight, (window.innerHeight / 2 - (T + (.5 - p.y * .5) * H)) / window.innerHeight];
    const [x, y] = at(c), [x2, y2] = at(e), r = Math.hypot(x2 - x, y2 - y);
    return [x, y, r].every(Number.isFinite) ? { x, y, r } : null;
  } catch { return null; }
}
function dragonCritical(mesh) {
  if (mesh) boostMesh(mesh, 3);
  playDragonShadow(MODULE_ROOT, screenSpot(mesh));
  playSound("d20_draconisa");
}
function naturalTwentyMesh() {
  let found = null, any = null;
  game.dice3d?.box?.diceScene?.scene?.traverse((o) => {
    if (!isDraconisaD20(o)) return;
    any ??= o;
    if (meshValue(o) === 20) found = o;
  });
  return found ?? any;
}

Hooks.on("diceSoNiceRollComplete", (messageId) => {
  if (game.settings.get(MODULE_ID, "effectsMode") !== "auto") return;
  const rolls = game.messages.get(messageId)?.rolls ?? [];
  const nat20 = rolls.some((r) => r.dice?.some((d) => d.faces === 20 && d.results?.some((x) => x.active !== false && x.result === 20)));
  if (nat20) {
    const mesh = naturalTwentyMesh();
    if (mesh) dragonCritical(mesh);
  }
  const roll = game.messages.get(messageId)?.rolls?.find(isDuality);
  if (roll) highlightDuality(roll);
});

export const _test = { highlightDuality, dualityMeshes, meshValue, runCritical, runDuality, dropGlobalEffects };
