// Conjuntos de dados do Reinado da Draconisa.
//
// Cada conjunto vira um "dice system" do Dice So Nice. O visual animado é um
// shader injetado no material dos dados (veja shader.mjs); os números e os
// símbolos especiais são imagens em assets/labels/<pasta>/.

export const MODULE_ID = "dh-dados-reinado-da-draconisa";

/** Faces de cada tipo de dado, na ordem em que o Dice So Nice espera os rótulos. */
export const FACES = {
  d4: ["1", "2", "3", "4"],
  d6: ["1", "2", "3", "4", "5", "6"],
  d8: ["1", "2", "3", "4", "5", "6", "7", "8"],
  d10: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  d100: ["10", "20", "30", "40", "50", "60", "70", "80", "90", "00"],
  d12: Array.from({ length: 12 }, (_, i) => String(i + 1)),
  d20: Array.from({ length: 20 }, (_, i) => String(i + 1)),
};

/**
 * Sistemas registrados no Dice So Nice.
 * fx: efeito (chave em GLSL); labels: pasta dos rótulos;
 * special: { tipo: { face: imagem } } troca o rótulo de uma face.
 */
export const SYSTEMS = [
  { id: "drc-vidente", name: "Vidente das Estrelas", fx: "vidente", labels: "vidente", special: {} },
  { id: "drc-vidente-esperanca", name: "Vidente das Estrelas · Esperança", fx: "vidente", labels: "vidente",
    special: { d12: { 12: "estrela" } } },
  { id: "drc-elixir", name: "Elixir de Seivarina", fx: "elixir", labels: "elixir",
    special: { d12: { 12: "selo" } } },
  { id: "drc-mana", name: "Surto de Mana", fx: "mana", labels: "mana",
    special: { d12: { 12: "simbolo" } } },
  { id: "drc-vento", name: "Corte de Vento", fx: "vento", labels: "vento", special: {} },
  { id: "drc-vento-esperanca", name: "Corte de Vento · Esperança", fx: "vento", labels: "vento",
    special: { d12: { 12: "espadas" } } },
  { id: "drc-draconisa", name: "Olhar da Draconisa", fx: "draconisa", labels: "draconisa",
    special: { d12: { 12: "lua-dragao" }, d20: { 20: "lua-dragao-d20" } } },
];

/**
 * Conjuntos que o GM distribui na interface.
 * global: dados comuns; hope/fear: dados de dualidade (papéis do Daggerheart no Dice So Nice).
 */
export const KITS = {
  vidente: { label: "Vidente das Estrelas", kind: "player", global: "drc-vidente", hope: "drc-vidente-esperanca", fear: "drc-draconisa" },
  elixir: { label: "Elixir de Seivarina", kind: "player", global: "drc-elixir", hope: "drc-elixir", fear: "drc-draconisa" },
  mana: { label: "Surto de Mana", kind: "player", global: "drc-mana", hope: "drc-mana", fear: "drc-draconisa" },
  vento: { label: "Corte de Vento", kind: "player", global: "drc-vento", hope: "drc-vento-esperanca", fear: "drc-draconisa" },
  draconisa: { label: "Olhar da Draconisa (Mestre)", kind: "gm", global: "drc-draconisa", hope: null, fear: "drc-draconisa" },
};

/**
 * Por efeito: cor dos brilhos nos números e acabamento deles
 * (label = metal, luz própria, sombra em volta, altura do relevo).
 */
export const FX_STYLE = {
  vidente: { sparkle: [0, 0, 0], label: [0.6, 0.45, 0.6, 0.9] },
  elixir: { sparkle: [0, 0, 0], label: [0.1, 0.35, 0.6, 1.1] },
  mana: { sparkle: [0.7, 0.9, 1.0], label: [0.1, 0.45, 0.55, 0.8] },
  vento: { sparkle: [1.0, 0.3, 0.3], label: [0.55, 0.3, 0.6, 0.9] },
  draconisa: { sparkle: [1.0, 0.75, 0.25], label: [0.8, 0.6, 0.7, 1.2] },
};

/** Raio da geometria padrão do Dice So Nice por forma (medido; corrigido ao surgir o dado). */
export const SHAPE_RADIUS = { d4: 0.0366, d6: 0.0277, d8: 0.0308, d10: 0.0276, d12: 0.0281, d20: 0.0310 };

/** Constelações abstratas do Vidente das Estrelas (as mesmas da prévia aprovada). */
export function buildConstellations() {
  const pts = [], grp = [], edges = [], order = [], ptOrder = [];
  const V3 = (x, y, z) => ({ x, y, z });
  const norm = (v) => { const l = Math.hypot(v.x, v.y, v.z) || 1; return V3(v.x / l, v.y / l, v.z / l); };
  const cross = (a, b) => V3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
  const add = (a, b, s) => V3(a.x + b.x * s, a.y + b.y * s, a.z + b.z * s);
  function addCons(g, center, p2, e2, sc = 0.3) {
    const c = norm(center);
    let u = cross(V3(0, 1, 0), c);
    if (Math.hypot(u.x, u.y, u.z) < 0.1) u = V3(1, 0, 0);
    u = norm(u);
    const v = norm(cross(c, u));
    const base = pts.length;
    for (const [x, y] of p2) { pts.push(norm(add(add(c, u, x * sc), v, y * sc))); grp.push(g); }
    e2.forEach(([a, b], ei) => { edges.push([base + a, base + b, g]); order.push(ei / e2.length * 0.88); });
    const first = p2.map(() => 1);
    e2.forEach(([a, b], ei) => { const o = ei / e2.length * 0.88; first[a] = Math.min(first[a], o); first[b] = Math.min(first[b], o + 0.1); });
    for (const f of first) ptOrder.push(Math.min(f, 0.95));
  }
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let g = 0; g < 14; g++) {
    const cen = V3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1);
    const np = 5 + Math.floor(rnd() * 4);
    const p = [];
    for (let k = 0; k < np; k++) { let x, y; do { x = rnd() * 2 - 1; y = rnd() * 2 - 1; } while (x * x + y * y > 1); p.push([x, y]); }
    const inT = [0], e = [];
    while (inT.length < np) {
      let best = null, bd = 9;
      for (const a of inT) p.forEach((q, b) => {
        if (inT.includes(b)) return;
        const d = Math.hypot(q[0] - p[a][0], q[1] - p[a][1]);
        if (d < bd) { bd = d; best = [a, b]; }
      });
      e.push(best); inT.push(best[1]);
    }
    if (rnd() < 0.5 && np > 4) e.push([np - 1, Math.floor(rnd() * (np - 2))]);
    addCons(g, cen, p, e);
  }
  return { pts, grp, edges, order, ptOrder };
}
