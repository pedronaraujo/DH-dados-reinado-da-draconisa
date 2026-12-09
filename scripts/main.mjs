// Dados do Reinado da Draconisa — conjuntos animados para o Dice So Nice.

import { MODULE_ID, SYSTEMS, KITS, FACES } from "./sets.mjs";
import { prepareMaterial, injectShader, onSpawn } from "./shader.mjs";
import { DiceAssignmentApp, applyKit, removeKit } from "./app.mjs";

/** Pasta em que o módulo é servido (funciona qualquer que seja o nome da pasta). */
const ROOT_URL = new URL("../", import.meta.url);
const MODULE_ROOT = ROOT_URL.origin === window.location.origin
  ? ROOT_URL.pathname.replace(/^\//, "")
  : ROOT_URL.href;
export const COLORSET = "drc-transparente";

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
  game.modules.get(MODULE_ID).api = { KITS, applyKit, removeKit, open: () => new DiceAssignmentApp().render(true) };
});

async function loadDiceSystemClass() {
  const url = new URL(foundry.utils.getRoute("modules/dice-so-nice/api.js"), window.location.origin).href;
  return (await import(url)).DiceSystem;
}

Hooks.once("diceSoNiceReady", (dice3d) => registerDice(dice3d));

/** Registra os conjuntos no Dice So Nice (exportado para testes sem reinstalar). */
export async function registerDice(dice3d) {
  let DiceSystem;
  try { DiceSystem = await loadDiceSystemClass(); }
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
    system.on(DiceSystem.DICE_EVENT_TYPE.SPAWN, ({ dice }) => onSpawn(dice));
    dice3d.addSystem(system, "default");
    for (const [type, faces] of Object.entries(FACES)) {
      const special = sys.special[type] ?? {};
      dice3d.addDicePreset({
        type,
        system: sys.id,
        colorset: COLORSET,
        labels: faces.map((f) => labelPath(sys.labels, special[f] ?? f)),
      });
    }
  }
}
