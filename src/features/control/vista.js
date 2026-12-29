import { bySede, load, loadMotos, motoBy } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  diffD,
  esc,
  fd,
  moneyFmt,
  plateH,
  today,
} from "../../core/utils.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { listView } from "../../ui/list.js";

/* ================= CONTROL (kanban) ================= */
async function viewControl(el) {
  await Promise.all([load("control"), loadMotos()]);
  const st = S.params.ctlV || (S.params.ctlV = { mode: "board" });
  el.innerHTML = `<div class="toolbar"><div class="seg"><button data-md="board" class="${st.mode === "board" ? "on" : ""}">${T("Tablero", "Board")}</button><button data-md="list" class="${st.mode === "list" ? "on" : ""}">${T("Lista y base de datos", "List & archive")}</button></div><div class="sp"></div>${st.mode === "board" && lvl("control") >= 2 ? `<button class="btn pri" data-newc>${ic("plus", 16)} ${T("Registrar moto", "Log motorcycle")}</button>` : ""}</div><div data-cb></div>`;
  const cb = $("[data-cb]", el);
  if (st.mode === "list") {
    MODS.control.tabs = [
      {
        k: "act",
        l: ["Abiertas", "Open"],
        fn: (d) => d.estado !== "Culminada",
      },
      {
        k: "done",
        l: ["Culminadas", "Completed"],
        fn: (d) => d.estado === "Culminada",
      },
      { k: "all", l: ["Todas", "All"], fn: () => true },
    ];
    listView("control", cb, {});
  } else {
    const rows = bySede(S.cache.control || []);
    const cols = [
      "Pendiente por enviar",
      "Cita programada",
      "En taller",
      "Lista para recoger",
      "Culminada",
    ];
    let b = '<div class="kanban">';
    for (const c of cols) {
      let items = rows.filter((r) => r.data.estado === c);
      if (c === "Culminada")
        items = items
          .sort((a, b) =>
            String(b.data.fRetorno || b.updated_at).localeCompare(
              String(a.data.fRetorno || a.updated_at),
            ),
          )
          .slice(0, 12);
      b += `<div class="kcol"><h3><span>${esc(tr(c))}</span><span class="muted">${rows.filter((r) => r.data.estado === c).length}</span></h3>${
        items
          .map((r) => {
            const d = r.data;
            const m = motoBy(d.placa);
            return `<div class="kc" data-id="${r.id}"><div style="display:flex;gap:6px;align-items:center;justify-content:space-between">${plateH(d.placa)}<span class="small muted">${fd(d.fRegistro)}</span></div><div class="b" style="margin-top:5px">${esc(tr(d.motivo))} · <span class="small">${esc(m ? m.modelo : "")}</span></div><div class="small">${esc(String(d.detalle || "").slice(0, 90))}</div><div class="small muted" style="margin-top:4px">${d.interno === "Sí" ? T("Taller interno", "Internal shop") : esc(d.taller || "")}${d.citaF ? " · " + T("Cita", "Appt.") + " " + fd(d.citaF) + " " + esc(d.citaH || "") : ""}${d.fEnvio && c !== "Culminada" ? " · " + diffD(d.fEnvio, today()) + " " + T("días", "days") : ""}</div></div>`;
          })
          .join("") || `<p class="small muted" style="margin:4px">—</p>`
      }</div>`;
    }
    b += "</div>";
    cb.innerHTML = b;
  }
  el.onclick = (e) => {
    const md = e.target.closest("[data-md]");
    if (md) {
      st.mode = md.dataset.md;
      viewControl(el);
      return;
    }
    if (e.target.closest("[data-newc]")) {
      openForm("control", null);
      return;
    }
    const k = e.target.closest(".kc[data-id]");
    if (k)
      showDetail(
        "control",
        S.cache.control.find((x) => x.id === k.dataset.id),
      );
  };
}

const moneyInp = (m) =>
  m.addEventListener("input", (e) => {
    if (e.target.matches("[data-money]")) {
      moneyFmt(e.target, e);
    }
  });

export { viewControl, moneyInp };
