import { load } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { lvl } from "../../core/permissions.js";
import { esc, norm, toast } from "../../core/utils.js";
import { CLI_TAG, cliDoc } from "./modulo.js";
import { cliFormEmp, cliOf } from "./por-empresa.js";

/* Autocompletar clientes en cualquier formulario */
const CLI_IN =
  '.ov input[data-k="cliente"],.ov input[data-k="responsable"],.ov input[data-k="comprador"]';

let CLI_UI = { el: null, list: null, res: [] };

function cliClose() {
  if (CLI_UI.list) CLI_UI.list.remove();
  CLI_UI = { el: null, list: null, res: [] };
}

function cliFill(inp, c) {
  const ov = inp.closest(".ov");
  const d = c.data;
  const set = (keys, v) => {
    if (!v) return;
    for (const k of keys) {
      const e = ov.querySelector(`[data-k="${k}"]`);
      if (e && !e.value) {
        e.value = v;
        e.dispatchEvent(new Event("input", { bubbles: true }));
        e.style.background = "#fff8e1";
        break;
      }
    }
  };
  inp.value = d.nombre;
  set(["doc", "docCliente"], d.doc);
  set(["cel", "tel"], d.cel);
  set(["correo"], d.correo);
  set(["pais", "nacionalidad"], d.pais);
  set(["direccion", "dir"], d.direccion);
  set(["ciudad"], d.ciudad);
  inp.dispatchEvent(new Event("change", { bubbles: true }));
  const f = inp.closest("form");
  if (f) f.dispatchEvent(new Event("change", { bubbles: true }));
  if (["No alquilar", "Precaución"].includes(d.etiqueta)) {
    toast(`⚠ ${d.nombre}: ${tr(d.etiqueta)}${d.obs ? " — " + d.obs : ""}`, 1);
    const w = inp.closest(".f");
    if (w && !w.querySelector("[data-cliwarn]"))
      w.insertAdjacentHTML(
        "beforeend",
        `<div class="hint r" data-cliwarn>⚠ ${T("Cliente marcado como", "Customer tagged")} “${esc(tr(d.etiqueta))}”${d.obs ? ": " + esc(d.obs) : ""}</div>`,
      );
  }
}

function cliRender() {
  const i = CLI_UI.el;
  if (!i) return;
  const q = norm(i.value).trim();
  if (q.length < 2) {
    if (CLI_UI.list) CLI_UI.list.style.display = "none";
    return;
  }
  const qd = cliDoc(i.value);
  const res = cliOf(cliFormEmp(i.closest(".ov")))
    .filter((c) => {
      const t = norm(
        c.data.nombre + " " + (c.data.doc || "") + " " + (c.data.cel || ""),
      );
      return (
        q.split(/\s+/).every((w) => t.includes(w)) ||
        (qd.length >= 4 && cliDoc(c.data.doc).includes(qd))
      );
    })
    .slice(0, 8);
  CLI_UI.res = res;
  if (!CLI_UI.list) {
    CLI_UI.list = document.createElement("div");
    CLI_UI.list.className = "cb-list";
    document.body.appendChild(CLI_UI.list);
    CLI_UI.list.addEventListener("mousedown", (e) => e.preventDefault());
    CLI_UI.list.addEventListener("click", (e) => {
      const it = e.target.closest("[data-ci]");
      if (it) {
        cliFill(CLI_UI.el, CLI_UI.res[+it.dataset.ci]);
        cliClose();
      }
    });
  }
  const r = i.getBoundingClientRect();
  Object.assign(CLI_UI.list.style, {
    display: res.length ? "" : "none",
    left: r.left + "px",
    top: r.bottom + 2 + "px",
    width: Math.max(r.width, 340) + "px",
    maxHeight: "280px",
  });
  CLI_UI.list.innerHTML =
    `<div class="cb-empty" style="padding:6px 11px;font-size:11.5px">${T("Clientes registrados", "Registered customers")}</div>` +
    res
      .map(
        (c, k) =>
          `<div class="cb-it" data-ci="${k}"><b>${esc(c.data.nombre)}</b>${c.data.etiqueta ? ` <span class="pill ${CLI_TAG[c.data.etiqueta] || ""}" style="padding:0 6px">${esc(tr(c.data.etiqueta))}</span>` : ""}<div class="small muted">${esc([c.data.tipoDoc && c.data.doc ? c.data.tipoDoc + " " + c.data.doc : c.data.doc, c.data.cel, c.data.correo].filter(Boolean).join(" · "))}</div></div>`,
      )
      .join("");
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installClientesAutocompletar() {
  document.addEventListener("focusin", async (e) => {
    const i = e.target.closest && e.target.closest(CLI_IN);
    if (!i || lvl("clientes") < 1) return;
    await load("clientes");
    CLI_UI.el = i;
    cliRender();
  });

  document.addEventListener("input", (e) => {
    const i = e.target.closest && e.target.closest(CLI_IN);
    if (!i || lvl("clientes") < 1) return;
    CLI_UI.el = i;
    cliRender();
  });

  document.addEventListener("focusout", (e) => {
    const i = e.target.closest && e.target.closest(CLI_IN);
    if (i)
      setTimeout(() => {
        if (document.activeElement !== i) cliClose();
      }, 150);
  });

  document.addEventListener("change", (e) => {
    const i = e.target.closest && e.target.closest('.ov input[data-k="doc"]');
    if (!i || lvl("clientes") < 1) return;
    const dd = cliDoc(i.value);
    if (dd.length < 5) return;
    const ov = i.closest(".ov");
    const c = cliOf(cliFormEmp(ov)).find((x) => cliDoc(x.data.doc) === dd);
    if (!c) return;
    const n = ov.querySelector(
      '[data-k="cliente"],[data-k="responsable"],[data-k="comprador"]',
    );
    if (n && !n.value) cliFill(n, c);
  });
}

export {
  CLI_IN,
  CLI_UI,
  cliClose,
  cliFill,
  cliRender,
  installClientesAutocompletar,
};
