import { T } from "../../core/i18n.js";
import { S } from "../../core/state.js";

/* ===== Reservas: secciones plegables del panel del día ===== */
const RES_FOLD_K = "csf_res_fold_" + ((S.me && S.me.email) || "");

function resFoldGet() {
  try {
    return JSON.parse(
      localStorage.getItem("csf_res_fold_" + ((S.me && S.me.email) || "")) ||
        "{}",
    );
  } catch (_) {
    return {};
  }
}

function resFoldSet(o) {
  try {
    localStorage.setItem(
      "csf_res_fold_" + ((S.me && S.me.email) || ""),
      JSON.stringify(o),
    );
  } catch (_) {}
}

function resFold(k, title, color, n, body) {
  const st = resFoldGet();
  const open = st[k] !== false;
  return `<details data-fold="${k}" ${open ? "open" : ""} style="margin:4px 0 8px;border-bottom:1px solid #eee;padding-bottom:4px"><summary style="cursor:pointer;list-style:none;display:flex;align-items:center;gap:6px;padding:6px 0;user-select:none"><span class="small b" style="color:${color}">● ${title} (${n})</span><span class="small muted" style="margin-left:auto" data-fl>${open ? T("Ocultar", "Hide") : T("Mostrar", "Show")} ▾</span></summary>${body}</details>`;
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installReservasSeccionesPlegables() {
  document.addEventListener(
    "toggle",
    (e) => {
      const d = e.target;
      if (!d || !d.matches || !d.matches("details[data-fold]")) return;
      const st = resFoldGet();
      st[d.dataset.fold] = d.open;
      resFoldSet(st);
      const l = d.querySelector("[data-fl]");
      if (l)
        l.textContent =
          (d.open ? T("Ocultar", "Hide") : T("Mostrar", "Show")) + " ▾";
    },
    true,
  );

  document.addEventListener(
    "click",
    (e) => {
      const a = e.target.closest && e.target.closest("[data-foldall]");
      if (!a) return;
      e.preventDefault();
      e.stopPropagation();
      const v = a.dataset.foldall === "1";
      const box = a.closest(".card") || document;
      box.querySelectorAll("details[data-fold]").forEach((d) => {
        d.open = v;
      });
    },
    true,
  );
}

export {
  RES_FOLD_K,
  resFoldGet,
  resFoldSet,
  resFold,
  installReservasSeccionesPlegables,
};
