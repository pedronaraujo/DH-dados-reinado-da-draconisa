// Interface do GM: escolhe o conjunto de dados de cada usuário.

import { MODULE_ID, KITS } from "./sets.mjs";

const COLORSET = "drc-transparente";
const DSN = "dice-so-nice";
/** Gatilho de dualidade que o sistema Daggerheart registra no Dice So Nice (resultados hope, fear e critical). */
const DUALITY_TRIGGER = "daggerheart-duality-trigger";
const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Tudo o que o conjunto substitui nas configurações do Dice So Nice do usuário. */
const USER_KEYS = ["appearance", "roleAppearance", "sfxList", "saved"];
const ACTOR_KEYS = ["appearance", "roleAppearance"];
const clone = (v) => (v == null ? null : foundry.utils.deepClone(v));

/** Troca o valor inteiro (gravar por cima só mesclaria com o que já existe). */
async function replaceFlag(doc, scope, key, value) {
  if (doc.getFlag(scope, key) !== undefined) await doc.unsetFlag(scope, key);
  if (value != null) await doc.setFlag(scope, key, value);
}

/** Linhas de Efeitos Especiais do conjunto: Esperança, Medo e crítico (e o 20 natural da Draconisa). */
export function kitEffects(kitId) {
  const kit = KITS[kitId], line = (diceType, result, specialEffect) =>
    ({ diceType, mode: "basic", onResult: [result], specialEffect, options: { isGlobal: false, muteSound: false } });
  const lines = [
    line(DUALITY_TRIGGER, "hope", "DrcGlow"),
    line(DUALITY_TRIGGER, "fear", "DrcGlow"),
    line(DUALITY_TRIGGER, "critical", "DrcCritical"),
  ];
  if (kit.global === "drc-draconisa") lines.push(line("d20", "20", "DrcDragonShadow"));
  return lines;
}

/**
 * Personagens do jogador que têm dados próprios no Dice So Nice (eles valeriam mais que o conjunto).
 * Um personagem dividido com outro jogador só entra se for o personagem principal deste usuário.
 */
function customizedActors(user) {
  if (user.isGM) return [];
  const players = game.users.contents.filter((u) => !u.isGM && u.id !== user.id);
  const owns = (actor, u) => actor.ownership?.[u.id] === 3;
  return game.actors.contents.filter((a) => ACTOR_KEYS.some((k) => a.getFlag(DSN, k) !== undefined)
    && (a.id === user.character?.id || (owns(a, user) && !players.some((u) => owns(a, u)))));
}

/** Avisa os outros navegadores, como o próprio Dice So Nice faz quando alguém salva os dados. */
function refreshDsn(user) {
  try {
    game.socket?.emit(`module.${DSN}`, { type: "update", user: user.id });
    game.dice3d?.DiceFactory?.preloadPresets?.(false, user.id);
  } catch (err) { console.warn(`${MODULE_ID} | aviso ao Dice So Nice`, err); }
}

// Uma troca de cada vez: cada uma grava várias configurações em sequência.
let queue = Promise.resolve();
const inTurn = (fn) => (queue = queue.catch(() => {}).then(fn));

/**
 * Aplica um conjunto, no lugar do que o usuário tinha: dados comuns, dados de Esperança e Medo
 * e os efeitos (com os sons) de Esperança, Medo e crítico.
 */
export const applyKit = (user, kitId) => inTurn(async () => {
  const kit = KITS[kitId];
  if (!kit) throw new Error(`Conjunto desconhecido: ${kitId}`);

  // Guarda o que havia antes, uma única vez, para poder voltar. Conjuntos aplicados por versões
  // antigas não guardaram os efeitos: eles entram agora, sem mexer no que já estava guardado.
  const backup = clone(user.getFlag(MODULE_ID, "backup")) ?? {};
  for (const key of USER_KEYS) if (!(key in backup)) backup[key] = clone(user.getFlag(DSN, key));
  backup.actors ??= {};
  const actors = customizedActors(user);
  for (const actor of actors) {
    backup.actors[actor.id] ??= Object.fromEntries(ACTOR_KEYS.map((k) => [k, clone(actor.getFlag(DSN, k))]));
  }
  await user.setFlag(MODULE_ID, "backup", backup);

  // Dados: some também o que estava configurado por tipo de dado (só o d20, por exemplo).
  const look = (system) => ({ system, colorset: COLORSET, texture: "none", material: "auto", font: "auto" });
  // Vantagem, desvantagem e outros papéis não fazem parte do conjunto e continuam como estavam.
  const roles = clone(user.getFlag(DSN, "roleAppearance")) ?? {};
  for (const role of ["hope", "fear"]) {
    if (kit[role]) roles[role] = { global: look(kit[role]) };
    else if (backup.roleAppearance?.[role]) roles[role] = clone(backup.roleAppearance[role]);
    else delete roles[role];
  }
  // Efeitos: só os do conjunto. As linhas globais do mestre valem para os outros jogadores e ficam.
  const old = user.getFlag(DSN, "sfxList");
  const shared = user.isGM && Array.isArray(old)
    ? clone(old).filter((l) => l?.options?.isGlobal && !String(l.specialEffect).startsWith("Drc")) : [];

  await replaceFlag(user, DSN, "appearance", { global: look(kit.global) });
  await replaceFlag(user, DSN, "roleAppearance", roles);
  await replaceFlag(user, DSN, "sfxList", [...kitEffects(kitId), ...shared]);
  // Sem esta marca o Dice So Nice ignora a lista de efeitos e usa a padrão.
  await replaceFlag(user, DSN, "saved", { appearance: true, sfx: true });
  for (const actor of actors) for (const key of ACTOR_KEYS) await replaceFlag(actor, DSN, key, null);
  await user.setFlag(MODULE_ID, "kit", kitId);
  refreshDsn(user);
});

/** Devolve os dados e os efeitos que o usuário tinha antes do conjunto. */
export const removeKit = (user) => inTurn(async () => {
  const backup = clone(user.getFlag(MODULE_ID, "backup"));
  if (backup) {
    for (const key of USER_KEYS) if (key in backup) await replaceFlag(user, DSN, key, backup[key]);
    for (const [id, flags] of Object.entries(backup.actors ?? {})) {
      const actor = game.actors.get(id);
      if (actor) for (const key of ACTOR_KEYS) await replaceFlag(actor, DSN, key, flags?.[key]);
    }
  }
  await replaceFlag(user, MODULE_ID, "kit", null);
  await replaceFlag(user, MODULE_ID, "backup", null);
  refreshDsn(user);
});

/** Joga um dado de cada tipo do conjunto, só para quem clicou. */
async function previewKit(kitId) {
  const kit = KITS[kitId];
  const roll = await new Roll("1d4 + 1d6 + 1d8 + 1d10 + 1d12 + 1d20").evaluate();
  for (const die of roll.dice) die.options.appearance = { system: kit.global, colorset: COLORSET };
  const parts = [roll];
  if (kit.hope || kit.fear) {
    const duality = await new Roll("1d12 + 1d12").evaluate();
    duality.dice[0].options.appearance = { system: kit.hope ?? kit.global, colorset: COLORSET };
    duality.dice[1].options.appearance = { system: kit.fear, colorset: COLORSET };
    parts.push(duality);
  }
  for (const r of parts) game.dice3d?.showForRoll(r, game.user, false);
}

export class DiceAssignmentApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "drc-dice-assignment",
    classes: ["drc-dice-app"],
    tag: "div",
    window: { title: "DRC.app.title", icon: "fa-solid fa-dice-d20", resizable: true },
    position: { width: 640, height: "auto" },
    actions: {
      preview: DiceAssignmentApp.#onPreview,
      remove: DiceAssignmentApp.#onRemove,
      reapply: DiceAssignmentApp.#onReapply,
    },
  };

  static PARTS = {
    body: { template: `modules/${MODULE_ID}/templates/assignment.hbs` },
  };

  async _prepareContext() {
    const kits = Object.entries(KITS).map(([id, k]) => ({ id, label: k.label, kind: k.kind }));
    const users = game.users.contents
      .sort((a, b) => (a.isGM - b.isGM) || a.name.localeCompare(b.name))
      .map((u) => {
        const current = u.getFlag(MODULE_ID, "kit") ?? "";
        return {
          id: u.id,
          name: u.name,
          avatar: u.avatar,
          color: u.color?.css ?? "#888",
          role: u.isGM ? game.i18n.localize("DRC.app.gm") : game.i18n.localize("DRC.app.player"),
          active: u.active,
          current,
          options: kits.map((k) => ({ ...k, selected: k.id === current })),
        };
      });
    return { users, kits, anyKit: users.some((u) => u.current) };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    for (const select of this.element.querySelectorAll("select[data-user]")) {
      select.addEventListener("change", async (ev) => {
        const user = game.users.get(ev.currentTarget.dataset.user);
        const kitId = ev.currentTarget.value;
        try {
          if (kitId) await applyKit(user, kitId);
          else await removeKit(user);
          ui.notifications.info(game.i18n.format(kitId ? "DRC.notify.applied" : "DRC.notify.removed",
            { user: user.name, kit: KITS[kitId]?.label ?? "" }));
        } catch (err) {
          console.error(err);
          ui.notifications.error(err.message);
        }
        this.render();
      });
    }
  }

  static #onPreview(_event, target) {
    const kitId = target.dataset.kit;
    if (!game.dice3d) return ui.notifications.warn(game.i18n.localize("DRC.notify.noDsn"));
    previewKit(kitId);
  }

  /** Reaplica o conjunto já escolhido (de um usuário ou, sem data-user, de todos). */
  static async #onReapply(_event, target) {
    const chosen = target.dataset.user ? [game.users.get(target.dataset.user)] : game.users.contents;
    const users = chosen.filter((u) => KITS[u?.getFlag(MODULE_ID, "kit")]);
    target.disabled = true;
    try {
      for (const user of users) await applyKit(user, user.getFlag(MODULE_ID, "kit"));
      ui.notifications.info(game.i18n.format("DRC.notify.reapplied", { users: users.map((u) => u.name).join(", ") }));
    } catch (err) {
      console.error(err);
      ui.notifications.error(err.message);
    }
    this.render();
  }

  static async #onRemove(_event, target) {
    const user = game.users.get(target.dataset.user);
    await removeKit(user);
    ui.notifications.info(game.i18n.format("DRC.notify.removed", { user: user.name }));
    this.render();
  }
}
