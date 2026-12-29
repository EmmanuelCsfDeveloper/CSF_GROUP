import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  ERRS,
  errMsg,
  esc,
  fmtN,
  num,
  sedeN,
  toast,
  unaVez,
} from "../../core/utils.js";
import { invLoad, invProd, invStock } from "./datos.js";
import { modal } from "../../ui/modal.js";

/* ===== Corrección de existencias por super administradores ===== */
async function invFixStock(p, loc, done) {
  if (!isSuper()) return;
  await invLoad(true);
  p = invProd(p.id) || p;
  const locs = loc ? [loc] : ["MED", "BOG"];
  const h = `<div class="notice blue">${ic("info")}<div>${T("Escribe la cantidad real que hay físicamente. El sistema registra un ajuste por la diferencia, con tu usuario y el motivo, así el historial queda completo.", "Enter the real physical quantity. The system records an adjustment for the difference, with your user and reason, so the history stays complete.")}</div></div>
  <form class="form"><div class="f w6"><label>${T("Artículo", "Item")}</label><input readonly value="${esc(p.desc)}${p.code ? " · " + esc(p.code) : ""}"></div>
  ${locs.map((l) => `<div class="f w3"><label>${sedeN(l)}: ${T("existencia actual", "current stock")} <b>${fmtN(invStock(p, l))}</b></label><input data-nq="${l}" inputmode="decimal" value="${invStock(p, l)}" style="font-size:18px;font-weight:700"><div class="hint" data-df="${l}"></div></div>`).join("")}
  <div class="f w6"><label>${T("Motivo de la corrección", "Reason")} <span class="req">*</span></label><input data-rs placeholder="${T("Ej. Error al registrar la entrada, conteo físico…", "e.g. Entry recorded wrong, physical count…")}"></div></form>`;
  const m = modal(T("Corregir existencia", "Fix stock"), h, {
    size: "sm",
    foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${ic("check", 16)} ${T("Guardar existencia", "Save stock")}</button>`,
  });
  const upd = () =>
    locs.forEach((l) => {
      const d = num($(`[data-nq="${l}"]`, m).value) - invStock(p, l);
      $(`[data-df="${l}"]`, m).innerHTML = d
        ? `${T("Ajuste", "Adjustment")}: <b class="${d < 0 ? "r" : ""}" style="${d > 0 ? "color:var(--green)" : ""}">${d > 0 ? "+" : ""}${fmtN(d)}</b>`
        : "";
    });
  m.addEventListener("input", upd);
  upd();
  setTimeout(() => {
    const i = $("[data-nq]", m);
    if (i) {
      i.focus();
      i.select();
    }
  }, 50);
  $("[data-ok]", m).onclick = unaVez(async () => {
    const rs = $("[data-rs]", m).value.trim();
    if (!rs)
      return toast(
        T("Escribe el motivo de la corrección", "Enter the reason"),
        1,
      );
    const ops = locs
      .map((l) => ({
        l,
        q: num($(`[data-nq="${l}"]`, m).value),
        cur: invStock(p, l),
      }))
      .filter((o) => o.q !== o.cur);
    if (!ops.length) return m.remove();
    if (ops.some((o) => o.q < 0))
      return toast(
        T("La existencia no puede ser negativa", "Stock cannot be negative"),
        1,
      );
    const btn = $("[data-ok]", m);
    btn.disabled = true;
    let ok = 0;
    for (const o of ops) {
      const { error } = await SB.from("movements").insert({
        type: "ajuste",
        product_id: p.id,
        loc: o.l,
        qty: o.q - o.cur,
        data: {
          reason: rs,
          note: `${T("Corrección de existencia", "Stock correction")}: ${fmtN(o.cur)} → ${fmtN(o.q)}`,
          correccion: true,
        },
      });
      if (error) {
        toast(errMsg(error), 1);
        if (ok) {
          /* Una sede ya quedó corregida: repetir desde aquí la ajustaría dos veces */
          S.inv.stale = true;
          m.remove();
          toast(
            T(
              "Solo se corrigió una de las sedes. Revisa la existencia antes de repetir.",
              "Only one location was corrected. Check stock before retrying.",
            ),
            1,
          );
          done && done();
        } else btn.disabled = false;
        return;
      }
      ok++;
    }
    S.inv.stale = true;
    m.remove();
    toast(T("Existencia corregida", "Stock corrected"));
    done && done();
  });
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installInventarioCorreccionExistencias() {
  Object.assign(ERRS, {
    sin_precio: [
      "El artículo no tiene precio de venta. Márcalo como obsequio o asígnale un precio.",
      "The item has no sale price.",
    ],
    placa_no_registrada: [
      "La placa debe ser de una moto registrada en el sistema. Solo los super administradores pueden registrar consumos con placas externas o sin placa.",
      "The plate must belong to a registered bike. Only super admins can record consumptions with external plates or without plate.",
    ],
  });
}

export { invFixStock, installInventarioCorreccionExistencias };
