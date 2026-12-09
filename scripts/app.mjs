// Interface do GM: escolhe o conjunto de dados de cada usuário.

import { MODULE_ID, KITS } from "./sets.mjs";

const COLORSET = "drc-transparente";
const DSN = "dice-so-nice";
const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Aplica um conjunto: dados comuns + dados de Esperança e Medo do Daggerheart. */
export async function applyKit(user, kitId) {
  const kit = KITS[kitId];
  if (!kit) throw new Error(`Conjunto desconhecido: ${kitId}`);
  const dup = (v) => (v ? foundry.utils.deepClone(v) : null);

  // Guarda a aparência anterior uma única vez, para poder voltar a ela.
  const backup = user.getFlag(MODULE_ID, "backup") ?? {
    appearance: dup(user.getFlag(DSN, "appearance")),
    roleAppearance: dup(user.getFlag(DSN, "roleAppearance")),
  };

  const appearance = dup(user.getFlag(DSN, "appearance")) ?? {};
  appearance.global = { ...(appearance.global ?? {}), system: kit.global, colorset: COLORSET };

  const roles = dup(user.getFlag(DSN, "roleAppearance")) ?? {};
  for (const role of ["hope", "fear"]) {
    if (!kit[role]) continue;
    roles[role] ??= {};
    roles[role].global = { ...(roles[role].global ?? {}), system: kit[role], colorset: COLORSET };
  }

  await user.update({
    flags: {
      [DSN]: { appearance, roleAppearance: roles },
      [MODULE_ID]: { kit: kitId, backup },
    },
  });
}

/** Devolve a aparência que o usuário tinha antes do conjunto. */
export async function removeKit(user) {
  const backup = user.getFlag(MODULE_ID, "backup");
  const update = { [`flags.${MODULE_ID}.-=kit`]: null, [`flags.${MODULE_ID}.-=backup`]: null };
  if (backup) {
    for (const key of ["appearance", "roleAppearance"]) {
      if (backup[key]) {
        update[`flags.${DSN}.-=${key}`] = null;
      } else {
        update[`flags.${DSN}.-=${key}`] = null;
      }
    }
  }
  await user.update(update);
  if (backup) {
    const restore = {};
    for (const key of ["appearance", "roleAppearance"]) if (backup[key]) restore[key] = backup[key];
    if (Object.keys(restore).length) await user.update({ flags: { [DSN]: restore } });
  }
}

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
    return { users, kits };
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

  static async #onRemove(_event, target) {
    const user = game.users.get(target.dataset.user);
    await removeKit(user);
    ui.notifications.info(game.i18n.format("DRC.notify.removed", { user: user.name }));
    this.render();
  }
}
