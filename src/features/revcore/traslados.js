import { render } from "../../app/shell.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import {
  $,
  $$,
  errMsg,
  esc,
  num,
  sedeN,
  toast,
  unaVez,
} from "../../core/utils.js";
import { rcArts, rcHist, rcSaveUnit, rcUnits } from "./datos.js";
import { modal } from "../../ui/modal.js";

/* ===== Revcore: inventario por sede y traslados ===== */
const rcLoc = (u) => u.data.loc || "MED";

function rcTransfer(preArt, preLoc, preIds) {
  const arts = rcArts();
  if (!arts.length) return;
  let art = preArt || arts[0].id,
    from = preLoc || "MED";
  const m = modal(
    T("Trasladar unidades entre sedes", "Transfer units between locations"),
    "<div data-tb></div>",
    {
      size: "lg",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${ic("swap", 16)} ${T("Trasladar", "Transfer")}</button>`,
    },
  );
  const draw = () => {
    const to = from === "MED" ? "BOG" : "MED";
    const av = rcUnits()
      .filter(
        (u) =>
          u.ref === art &&
          rcLoc(u) === from &&
          ["Disponible", "Reservada", "Devuelto"].includes(u.data.estado),
      )
      .sort((a, b) =>
        String(a.data.serial).localeCompare(String(b.data.serial), "es", {
          numeric: true,
        }),
      );
    $("[data-tb]", m).innerHTML =
      `<form class="form"><div class="f w3"><label>${T("Artículo", "Item")}</label><select data-ta>${arts.map((a) => `<option value="${a.id}" ${a.id === art ? "selected" : ""}>${esc(a.data.nombre)} — MED ${rcUnits().filter((u) => u.ref === a.id && rcLoc(u) === "MED" && u.data.estado === "Disponible").length} / BOG ${rcUnits().filter((u) => u.ref === a.id && rcLoc(u) === "BOG" && u.data.estado === "Disponible").length}</option>`).join("")}</select></div><div class="f w3"><label>${T("Desde → hacia", "From → to")}</label><div class="seg"><button type="button" data-tf="MED" class="${from === "MED" ? "on" : ""}">Medellín → Bogotá</button><button type="button" data-tf="BOG" class="${from === "BOG" ? "on" : ""}">Bogotá → Medellín</button></div></div>
      <div class="f w2"><label>${T("Cantidad a trasladar", "Quantity")}</label><input data-tn inputmode="numeric" placeholder="${av.length} ${T("disponibles", "available")}"><div class="hint">${T("Marca automáticamente las primeras unidades", "Auto-selects the first units")}</div></div><div class="f w4"><label>${T("Guía de envío / transportadora / nota", "Shipping guide / carrier / note")}</label><input data-tg></div>
      <div class="f w6"><label>${T("Unidades a trasladar", "Units to transfer")} (${av.length} ${T("en", "at")} ${sedeN(from)})</label>${av.length ? `<div style="max-height:260px;overflow:auto;border:1px solid var(--line);border-radius:6px;padding:6px 10px">${av.map((u) => `<label class="chk" style="display:flex;padding:4px 0"><input type="checkbox" data-tu="${u.id}" ${(preIds || []).includes(u.id) ? "checked" : ""}> <b>${esc(u.data.serial)}</b>${u.data.clave ? ` <span class="muted small">· ${T("clave", "key")} ${esc(u.data.clave)}</span>` : ""}${u.data.estado !== "Disponible" ? ` <span class="pill">${esc(tr(u.data.estado))}</span>` : ""}</label>`).join("")}</div>` : `<p class="muted small">${T("No hay unidades disponibles de este artículo en", "No available units of this item at")} ${sedeN(from)}.</p>`}<div class="small b" data-tc style="margin-top:6px"></div></div></form>`;
    const cnt = () => {
      const n = $$("[data-tu]:checked", m).length;
      $("[data-tc]", m).textContent = n
        ? `${n} ${T("unidad(es) pasarán de", "unit(s) will move from")} ${sedeN(from)} ${T("a", "to")} ${sedeN(to)}`
        : "";
    };
    cnt();
    $("[data-ta]", m).onchange = (e) => {
      art = e.target.value;
      preIds = [];
      draw();
    };
    $$("[data-tf]", m).forEach(
      (b) =>
        (b.onclick = () => {
          from = b.dataset.tf;
          preIds = [];
          draw();
        }),
    );
    $("[data-tn]", m).oninput = (e) => {
      const n = num(e.target.value);
      $$("[data-tu]", m).forEach((c, i) => (c.checked = i < n));
      cnt();
    };
    m.querySelector("[data-tb]").onchange = (e) => {
      if (e.target.matches("[data-tu]")) cnt();
    };
  };
  draw();
  $("[data-ok]", m).onclick = unaVez(async () => {
    const to = from === "MED" ? "BOG" : "MED";
    const ids = $$("[data-tu]:checked", m).map((x) => x.dataset.tu);
    if (!ids.length)
      return toast(
        T("Marca las unidades a trasladar", "Select the units to transfer"),
        1,
      );
    const g = $("[data-tg]", m).value.trim();
    const btn = $("[data-ok]", m);
    btn.disabled = true;
    let ok = 0;
    for (const id of ids) {
      const u = rcUnits().find((x) => x.id === id);
      let nd = Object.assign({}, u.data, { loc: to });
      nd = rcHist(
        nd,
        "Traslado",
        `${sedeN(from)} → ${sedeN(to)}${g ? " · " + g : ""}`,
      );
      try {
        await rcSaveUnit(u, nd);
        ok++;
      } catch (e) {
        toast(errMsg(e), 1);
      }
    }
    m.remove();
    toast(
      `${ok} ${T("unidad(es) trasladada(s) a", "unit(s) moved to")} ${sedeN(to)}`,
    );
    render();
  });
}

export { rcLoc, rcTransfer };
