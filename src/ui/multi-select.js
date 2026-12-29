import { T } from "../core/i18n.js";
import { esc, norm } from "../core/utils.js";

/* ===== Selector con búsqueda (combo) para filas de detalle ===== */
/* ===== Filtros de selección múltiple (todas las secciones) ===== */
const msIs = (sel, val) =>
  !sel || String(sel).split("||").includes(String(val));

const msOpt = (v) =>
  v && String(v).includes("||")
    ? `<option value="${esc(v)}" selected hidden>${esc(v)}</option>`
    : "";

const MS_KEYS = [
  "status",
  "kind",
  "cat",
  "ub",
  "fmar",
  "fref",
  "fcc",
  "est",
  "art",
  "mot",
  "con",
  "pago",
  "ven",
  "tag",
  "g",
  "c",
];

function msEnhance(root) {
  (root || document).querySelectorAll("select").forEach((sel) => {
    if (sel.dataset.msd || sel.closest(".ov,.msp")) return;
    const k = MS_KEYS.find(
      (x) =>
        sel.hasAttribute("data-" + x) && sel.getAttribute("data-" + x) === "",
    );
    if (!k) return;
    const o0 = sel.options[0];
    if (!o0 || o0.value !== "") return;
    sel.dataset.msd = 1;
    const opts = [...sel.options]
      .filter((o) => o.value !== "" && !o.hidden)
      .map((o) => [o.value, o.textContent]);
    if (!opts.length) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "msb";
    sel.style.display = "none";
    sel.after(btn);
    const cur = () => (sel.value ? String(sel.value).split("||") : []);
    const paint = () => {
      const v = cur();
      const lbl = !v.length
        ? o0.textContent
        : v.length === 1
          ? (opts.find((o) => o[0] === v[0]) || [0, v[0]])[1]
          : v
              .map((x) => (opts.find((o) => o[0] === x) || [0, x])[1])
              .join(", ");
      btn.classList.toggle("act", v.length > 0);
      btn.innerHTML = `<span>${esc(lbl)}</span>${v.length > 1 ? `<span class="cnt">${v.length}</span>` : ""}<span style="opacity:.55">▾</span>`;
      btn.title = lbl;
    };
    paint();
    btn.onclick = (e) => {
      e.stopPropagation();
      document.querySelectorAll(".msp").forEach((p) => p.remove());
      const v = new Set(cur());
      const p = document.createElement("div");
      p.className = "msp";
      p.innerHTML = `${opts.length > 8 ? `<div class="ms-s"><input placeholder="${T("Buscar…", "Search…")}"></div>` : ""}<div class="ms-l"><label class="all"><input type="checkbox" data-all> ${T("Seleccionar todos", "Select all")}</label>${opts.map(([val, l]) => `<label data-lbl="${esc(norm(l))}"><input type="checkbox" value="${esc(val)}" ${v.has(val) ? "checked" : ""}> ${esc(l)}</label>`).join("")}</div><div class="ms-f"><button type="button" class="btn sm ghost" data-clr>${T("Limpiar", "Clear")}</button><button type="button" class="btn sm dark" data-ok>${T("Aplicar", "Apply")}</button></div>`;
      document.body.appendChild(p);
      const r = btn.getBoundingClientRect();
      const left = Math.min(r.left, window.innerWidth - p.offsetWidth - 8);
      const below = window.innerHeight - r.bottom;
      Object.assign(p.style, {
        left: Math.max(8, left) + "px",
        top: below < 360 && r.top > below ? "" : r.bottom + 4 + "px",
        bottom:
          below < 360 && r.top > below
            ? window.innerHeight - r.top + 4 + "px"
            : "",
      });
      const boxes = () => [
        ...p.querySelectorAll(".ms-l label:not(.all) input"),
      ];
      const all = p.querySelector("[data-all]");
      const sync = () => {
        const b = boxes().filter(
          (x) => x.closest("label").style.display !== "none",
        );
        all.checked = b.length && b.every((x) => x.checked);
        all.indeterminate = !all.checked && b.some((x) => x.checked);
      };
      sync();
      all.onchange = () => {
        boxes()
          .filter((x) => x.closest("label").style.display !== "none")
          .forEach((x) => (x.checked = all.checked));
        sync();
      };
      p.querySelector(".ms-l").addEventListener("change", (e2) => {
        if (e2.target !== all) sync();
      });
      const s = p.querySelector(".ms-s input");
      if (s) {
        s.oninput = () => {
          const q = norm(s.value);
          p.querySelectorAll(".ms-l label:not(.all)").forEach(
            (l) =>
              (l.style.display = !q || l.dataset.lbl.includes(q) ? "" : "none"),
          );
          sync();
        };
        setTimeout(() => s.focus(), 30);
      }
      const apply = (vals) => {
        p.remove();
        const val =
          vals.length && vals.length < opts.length ? vals.join("||") : "";
        if (val === sel.value) return;
        if (val && ![...sel.options].some((o) => o.value === val)) {
          const o = document.createElement("option");
          o.value = val;
          o.hidden = true;
          o.textContent = val;
          sel.appendChild(o);
        }
        sel.value = val;
        paint();
        sel.dispatchEvent(new Event("change", { bubbles: true }));
      };
      p.querySelector("[data-ok]").onclick = () =>
        apply(
          boxes()
            .filter((x) => x.checked)
            .map((x) => x.value),
        );
      p.querySelector("[data-clr]").onclick = () => apply([]);
      setTimeout(() => {
        const off = (ev) => {
          if (!p.contains(ev.target) && ev.target !== btn) {
            p.remove();
            document.removeEventListener("mousedown", off, true);
          }
        };
        document.addEventListener("mousedown", off, true);
      }, 0);
    };
  });
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installUiMultiSelect() {
  MS_KEYS.push("pmeses");

  (function () {
    const css = document.createElement("style");
    css.textContent = `.msb{display:inline-flex;align-items:center;gap:6px;justify-content:space-between;min-width:170px;max-width:280px;height:38px;padding:0 12px;border:1px solid var(--line);border-radius:10px;background:#fff;font:inherit;font-size:14px;cursor:pointer;color:inherit;text-align:left}
.msb span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.msb.act{border-color:#0b0b0b;box-shadow:0 0 0 1px #0b0b0b inset;font-weight:600}.msb .cnt{margin:0;background:#0b0b0b}
.msp{position:fixed;z-index:9999;background:#fff;border:1px solid #ddd;border-radius:12px;box-shadow:0 12px 32px rgba(0,0,0,.18);width:300px;max-width:92vw;display:flex;flex-direction:column}
.msp .ms-s{padding:8px;border-bottom:1px solid #eee}.msp .ms-s input{width:100%;padding:7px 9px;border:1px solid #ddd;border-radius:8px}
.msp .ms-l{max-height:290px;overflow:auto;padding:4px 0}.msp label{display:flex;gap:9px;align-items:center;padding:7px 12px;cursor:pointer;font-size:13.5px}.msp label:hover{background:#f5f5f7}.msp label.all{font-weight:700;border-bottom:1px solid #eee}
.msp input[type=checkbox]{width:16px;height:16px;accent-color:#0b0b0b}.msp .ms-f{display:flex;justify-content:space-between;gap:8px;padding:8px;border-top:1px solid #eee}`;
    document.head.appendChild(css);
  })();

  new MutationObserver(() => {
    if (msEnhance._t) return;
    msEnhance._t = requestAnimationFrame(() => {
      msEnhance._t = 0;
      msEnhance(document.querySelector("main") || document.body);
    });
  }).observe(document.body, { childList: true, subtree: true });
}

export { msIs, msOpt, MS_KEYS, msEnhance, installUiMultiSelect };
