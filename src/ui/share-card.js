import { documentCss } from "../core/document-css.js";
import { T } from "../core/i18n.js";
import { ic } from "../core/icons.js";
import { S } from "../core/state.js";
import { $, esc, toast } from "../core/utils.js";
import { modal } from "./modal.js";

function shareCard(node) {
  const ld = () =>
    new Promise((res, rej) => {
      if (window.html2canvas) return res();
      const s = document.createElement("script");
      s.src =
        "https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js";
      s.onload = res;
      s.onerror = rej;
      document.head.appendChild(s);
    });
  return ld()
    .then(() =>
      html2canvas(node, {
        scale: 2,
        backgroundColor: "#ffffff",
        useCORS: true,
      }),
    )
    .then((cv) => new Promise((r) => cv.toBlob((b) => r(b), "image/png")));
}

function cardModal(title, htmlFn, fname) {
  let lang = S.lang;
  const wrap = document.createElement("div");
  const draw = () => {
    wrap.innerHTML = `<div style="display:flex;justify-content:center;margin-bottom:12px"><div class="seg"><button data-cl="es" class="${lang === "es" ? "on" : ""}">Español</button><button data-cl="en" class="${lang === "en" ? "on" : ""}">English</button></div></div><div>${htmlFn(lang)}</div><p class="small muted" style="text-align:center;margin:12px 0 0">${T("Toma una captura o descarga la imagen para enviarla al cliente.", "Take a screenshot or download the image to send to the customer.")}</p>`;
  };
  draw();
  const m = modal(title, wrap, {
    size: "sm",
    foot: `<button class="btn" data-pr>${ic("file", 16)} ${T("Imprimir / PDF", "Print / PDF")}</button><button class="btn" data-dl>${ic("dl", 16)} ${T("Descargar imagen", "Download image")}</button>${navigator.share ? `<button class="btn dark" data-sh>${ic("share", 16)} ${T("Compartir", "Share")}</button>` : ""}<button class="btn pri" data-x>${T("Listo", "Done")}</button>`,
  });
  wrap.onclick = (e) => {
    const b = e.target.closest("[data-cl]");
    if (b) {
      lang = b.dataset.cl;
      draw();
    }
  };
  $("[data-pr]", m).onclick = () => {
    const node = $(".rcpt", wrap);
    const css = documentCss();
    const w = window.open("", "_blank", "width=520,height=800");
    if (!w)
      return toast(
        T(
          "Permite las ventanas emergentes para imprimir",
          "Allow pop-ups to print",
        ),
        1,
      );
    w.document.write(
      `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(fname)}</title><link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:ital,wght@0,600;0,700;1,700&family=Barlow:wght@400;600;700&display=swap" rel="stylesheet"><style>${css}body{background:#fff;padding:20px;height:auto}.rcpt{margin:0 auto}@media print{body{padding:0}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body>${node.outerHTML}<script>setTimeout(()=>{window.print()},600)<\/script></body></html>`,
    );
    w.document.close();
  };
  $("[data-dl]", m).onclick = async () => {
    try {
      const b = await shareCard($(".rcpt", wrap));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = fname + ".png";
      a.click();
    } catch (e) {
      toast(
        T(
          "No se pudo generar la imagen; usa una captura de pantalla.",
          "Could not create the image; please take a screenshot.",
        ),
        1,
      );
    }
  };
  const sh = $("[data-sh]", m);
  if (sh)
    sh.onclick = async () => {
      try {
        const b = await shareCard($(".rcpt", wrap));
        const f = new File([b], fname + ".png", { type: "image/png" });
        if (navigator.canShare && navigator.canShare({ files: [f] }))
          await navigator.share({ files: [f], title: fname });
        else await navigator.share({ title: fname, text: wrap.innerText });
      } catch (e) {}
    };
}

export { shareCard, cardModal };
