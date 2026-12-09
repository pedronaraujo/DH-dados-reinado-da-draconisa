// Crítico no d20 do Olhar da Draconisa: a sombra da Draconisa atravessa toda a mesa.
// É uma camada por cima da tela do Foundry (não só da cena dos dados).

let running = null;

/** Mostra a sombra passando. root: pasta do módulo (para achar a imagem). */
export function playDragonShadow(root) {
  if (running) return running;
  const img = new Image();
  img.src = `${root}assets/img/draconisa_sombra.webp`;

  const cv = document.createElement("canvas");
  cv.id = "drc-dragon-shadow";
  Object.assign(cv.style, {
    position: "fixed", inset: "0", width: "100vw", height: "100vh",
    pointerEvents: "none", zIndex: "9999",
  });
  const ctx = cv.getContext("2d");
  const layer = document.createElement("canvas");
  const lctx = layer.getContext("2d");
  document.body.appendChild(cv);

  const DUR = 4.0;            // segundos atravessando a tela
  let t0 = null;

  running = new Promise((resolve) => {
    const frame = (now) => {
      const W = (cv.width = window.innerWidth), H = (cv.height = window.innerHeight);
      layer.width = W; layer.height = H;
      t0 ??= now;
      const t = (now - t0) / 1000, p = t / DUR;
      ctx.clearRect(0, 0, W, H);
      if (p > 1.08) { cv.remove(); running = null; return resolve(); }
      if (img.complete && img.naturalWidth) {
        // Escurece levemente a mesa enquanto a sombra está no meio do caminho.
        const dark = Math.max(0, 1 - Math.abs(p - 0.5) * 1.6);
        ctx.fillStyle = `rgba(20,8,30,${0.18 * dark})`;
        ctx.fillRect(0, 0, W, H);

        const x0 = -W * 0.55, y0 = H * 1.25, x1 = W * 1.55, y1 = -H * 0.35;
        const cx = x0 + (x1 - x0) * p, cy = y0 + (y1 - y0) * p;
        const iw = img.naturalWidth, ih = img.naturalHeight, cyi = ih / 2, bw = 48;
        const S = (H * 1.15) / ih;                       // envergadura ~ altura da tela
        const f = 0.8 + 0.2 * Math.cos(t * 4.6);          // batida das asas
        lctx.setTransform(1, 0, 0, 1, 0, 0);
        lctx.clearRect(0, 0, W, H);
        lctx.translate(cx, cy); lctx.rotate(-0.42); lctx.scale(S, S);
        lctx.drawImage(img, 0, cyi - bw, iw, 2 * bw, -iw / 2, -bw, iw, 2 * bw);
        lctx.drawImage(img, 0, 0, iw, cyi - bw, -iw / 2, -bw - (cyi - bw) * f, iw, (cyi - bw) * f);
        lctx.drawImage(img, 0, cyi + bw, iw, ih - cyi - bw, -iw / 2, bw, iw, (ih - cyi - bw) * f);
        ctx.save();
        ctx.filter = "blur(4px)";
        ctx.globalAlpha = 0.6;
        ctx.drawImage(layer, 0, 0);
        ctx.restore();
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  return running;
}
