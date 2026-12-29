import { T } from "../core/i18n.js";
import { MODS } from "../core/registro.js";
import { S } from "../core/state.js";
import { esc, norm } from "../core/utils.js";

const CB = { el: null, list: null, opts: [], idx: 0 };

const CB_SRC = {};

function cbOptsFor(input) {
  const wrap = input.closest(".cb");
  if (wrap.dataset.src && CB_SRC[wrap.dataset.src])
    return CB_SRC[wrap.dataset.src]();
  const k = wrap.dataset.cbk;
  const sub = input.closest("[data-sub]");
  const mod = MODS[S._formMod] || {};
  let col = null;
  for (const f of mod.fields || [])
    if (f.t === "list" && f.k === sub.dataset.sub)
      col = f.cols.find((c) => c.k === k);
  if (!col) return [];
  return typeof col.opts === "function" ? col.opts() : col.opts;
}

function cbClose() {
  if (CB.list) CB.list.remove();
  CB.list = null;
  CB.el = null;
}

function cbRender() {
  const input = CB.el;
  if (!input) return;
  const q = norm(input.value).split(/\s+/).filter(Boolean);
  const sel = input.parentNode.querySelector("[data-c]").value;
  const all = CB.opts;
  const cur = all.find((x) => String(x[0]) === String(sel));
  const filtering = q.length && !(cur && input.value === cur[1]);
  const res = filtering
    ? all.filter((x) => {
        const t = norm(x[1] + " " + (x[2] || ""));
        return q.every((w) => t.includes(w));
      })
    : all;
  CB.res = res.slice(0, 200);
  if (CB.idx >= CB.res.length) CB.idx = 0;
  const r = input.getBoundingClientRect();
  if (!CB.list) {
    CB.list = document.createElement("div");
    CB.list.className = "cb-list";
    document.body.appendChild(CB.list);
    CB.list.addEventListener("mousedown", (ev) => ev.preventDefault());
    CB.list.addEventListener("click", (ev) => {
      const it = ev.target.closest("[data-i]");
      if (it) cbPick(+it.dataset.i);
    });
  }
  const below = window.innerHeight - r.bottom;
  const up = below < 240 && r.top > below;
  Object.assign(CB.list.style, {
    left: r.left + "px",
    width: Math.max(r.width, 320) + "px",
    top: up ? "" : r.bottom + 2 + "px",
    bottom: up ? window.innerHeight - r.top + 2 + "px" : "",
    maxHeight: Math.min(280, (up ? r.top : below) - 12) + "px",
  });
  CB.list.innerHTML =
    (CB.res.length
      ? CB.res
          .map(
            (x, i) =>
              `<div class="cb-it ${i === CB.idx ? "on" : ""} ${String(x[0]) === String(sel) ? "sel" : ""} ${x[3] ? "cbc cbc-" + x[3] : ""}" data-i="${i}">${x[3] ? '<i class="cbd"></i>' : ""}${esc(x[1])}</div>`,
          )
          .join("")
      : `<div class="cb-empty">${T("Sin resultados para", "No results for")} “${esc(input.value)}”. ${T("Si el artículo no existe, créalo primero en Inventario general.", "If the item does not exist, create it first in General inventory.")}</div>`) +
    (res.length > 200
      ? `<div class="cb-empty">${T("Mostrando 200 de", "Showing 200 of")} ${res.length}. ${T("Escribe más para afinar.", "Keep typing to narrow down.")}</div>`
      : "");
  const on = CB.list.querySelector(".cb-it.on");
  if (on) on.scrollIntoView({ block: "nearest" });
}

function cbPick(i) {
  const x = CB.res && CB.res[i];
  const input = CB.el;
  if (!x || !input) return;
  input.value = x[1];
  const h = input.parentNode.querySelector("[data-c]");
  h.value = x[0];
  cbClose();
  h.dispatchEvent(new Event("change", { bubbles: true }));
  const q =
    input.closest("tr") && input.closest("tr").querySelector('[data-c="qty"]');
  if (q) {
    q.focus();
    q.select();
  }
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installUiCombo() {
  document.addEventListener("focusin", (e) => {
    const i = e.target.closest && e.target.closest(".cb-in");
    if (!i || i.disabled) return;
    CB.el = i;
    CB.opts = cbOptsFor(i);
    CB.idx = 0;
    cbRender();
    i.select();
  });

  document.addEventListener("click", (e) => {
    const i = e.target.closest && e.target.closest(".cb-in");
    if (!i || i.disabled || (CB.list && CB.el === i)) return;
    CB.el = i;
    CB.opts = cbOptsFor(i);
    CB.idx = 0;
    cbRender();
  });

  document.addEventListener(
    "input",
    (e) => {
      const i = e.target.closest && e.target.closest(".cb-in");
      if (!i) return;
      e.stopPropagation();
      if (CB.el !== i) {
        CB.el = i;
        CB.opts = cbOptsFor(i);
      }
      CB.idx = 0;
      cbRender();
    },
    true,
  );

  document.addEventListener(
    "keydown",
    (e) => {
      const i = e.target.closest && e.target.closest(".cb-in");
      if (!i) return;
      if (!CB.list) {
        if (["ArrowDown", "Enter"].includes(e.key)) {
          e.preventDefault();
          CB.el = i;
          CB.opts = cbOptsFor(i);
          CB.idx = 0;
          cbRender();
        }
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        CB.idx = Math.min(CB.idx + 1, (CB.res || []).length - 1);
        cbRender();
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        CB.idx = Math.max(CB.idx - 1, 0);
        cbRender();
      } else if (e.key === "Enter") {
        e.preventDefault();
        cbPick(CB.idx);
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        cbClose();
      }
    },
    true,
  );

  document.addEventListener("focusout", (e) => {
    const i = e.target.closest && e.target.closest(".cb-in");
    if (!i) return;
    setTimeout(() => {
      if (document.activeElement === i) return;
      const h = i.parentNode.querySelector("[data-c]");
      const o = cbOptsFor(i).find((x) => String(x[0]) === String(h.value));
      if (!i.value.trim()) {
        h.value = "";
        h.dispatchEvent(new Event("change", { bubbles: true }));
      } else if (o) i.value = o[1];
      else {
        const ex = cbOptsFor(i).find(
          (x) => norm(String(x[0])) === norm(i.value.trim().split(/\s|—/)[0]),
        );
        if (ex) {
          h.value = ex[0];
          i.value = ex[1];
          h.dispatchEvent(new Event("change", { bubbles: true }));
        }
      }
      if (CB.el === i) cbClose();
    }, 120);
  });

  window.addEventListener("resize", cbClose);

  document.addEventListener(
    "scroll",
    (ev) => {
      if (
        CB.list &&
        !(ev.target && ev.target.closest && ev.target.closest(".cb-list"))
      )
        cbClose();
    },
    true,
  );
}

export { CB, CB_SRC, cbOptsFor, cbClose, cbRender, cbPick, installUiCombo };
