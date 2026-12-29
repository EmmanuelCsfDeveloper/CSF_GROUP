import { saveRec } from "../../core/data.js";
import { L, T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl, myLoc } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  $$,
  ERRS,
  errMsg,
  esc,
  fmtN,
  num,
  sedeN,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { invLoad, invProd, invStock } from "./datos.js";
import { motoProfile } from "../motos/hoja-de-vida.js";
import { CB_SRC } from "../../ui/combo.js";
import { closeDrawer, modal } from "../../ui/modal.js";

/* ===== Consumo de repuestos desde la hoja de vida ===== */
async function invConsumeForMoto(rec) {
  const d = rec.data;
  await invLoad(true);
  const locs = myLoc() === "ALL" ? ["MED", "BOG"] : [myLoc()];
  let loc = locs.includes(rec.sede) ? rec.sede : locs[0];
  CB_SRC.consumoMoto = () =>
    S.inv.prods
      .filter((p) => !p.archived && ["interno", "mixto"].includes(p.kind))
      .sort(
        (a, b) =>
          (invStock(b, loc) > 0) - (invStock(a, loc) > 0) ||
          String(a.desc).localeCompare(String(b.desc), "es"),
      )
      .map((p) => [
        p.id,
        `${p.desc}${p.code ? " · " + p.code : ""} — ${invStock(p, loc) > 0 ? T("disp.", "avail.") + " " + invStock(p, loc) : T("sin existencias", "out of stock")}`,
        [p.cat, p.subcat, p.brand, (p.app || []).join(" ")]
          .filter(Boolean)
          .join(" "),
      ]);
  const lineH = () =>
    `<tr><td><div class="cb" data-src="consumoMoto" data-cbk="p"><input class="cb-in" autocomplete="off" placeholder="${esc(T("Escribe para buscar el repuesto…", "Type to search the part…"))}"><input type="hidden" data-c="p" value=""></div></td><td style="width:90px"><input data-c="qty" inputmode="decimal" value="1" style="text-align:right"></td><td style="width:34px"><button type="button" class="x" data-rm>${ic("x", 14)}</button></td></tr>`;
  const h = `<div class="notice blue">${ic("info")}<div>${T("Cada repuesto se descuenta del inventario de la sede elegida y queda registrado en la hoja de vida de", "Each part is deducted from the selected location inventory and recorded in the service record of")} <b>${esc(d.placa)}</b> ${esc((d.marca || "") + " " + (d.modelo || ""))}.</div></div>
  <form class="form"><div class="f w2"><label>${T("Fecha real del cambio", "Actual replacement date")} <span class="req">*</span></label><input type="date" data-fecha value="${today()}" max="${today()}"><div class="hint">${T("El día en que se cambió la parte", "The day the part was replaced")}</div></div><div class="f w2"><label>${T("Sede del inventario", "Inventory location")}</label><select data-loc>${locs.map((l) => `<option value="${l}" ${l === loc ? "selected" : ""}>${sedeN(l)}</option>`).join("")}</select></div><div class="f w2"><label>${T("Kilometraje (opcional)", "Mileage (optional)")}</label><input data-km inputmode="numeric" placeholder="${d.km ? fmtN(d.km) : ""}"></div>
  <div class="f w6"><label>${T("Repuestos utilizados", "Parts used")} <span class="req">*</span></label><div class="sub"><table><thead><tr><th>${T("Artículo (escribe para buscar)", "Item (type to search)")}</th><th>${T("Cantidad", "Qty")}</th><th></th></tr></thead><tbody data-lines>${lineH()}</tbody></table><div class="addrow"><button type="button" class="btn sm" data-add>${ic("plus", 14)} ${T("Agregar otro repuesto", "Add another part")}</button></div></div></div>
  <div class="f w6"><label>${T("Nota / labor realizada", "Note / work done")}</label><input data-note placeholder="${T("Ej. Cambio de pastillas delanteras", "e.g. Front brake pads replaced")}"></div></form>`;
  const m = modal(
    T("Repuesto del inventario · ", "Inventory part · ") + esc(d.placa),
    h,
    {
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${ic("check", 16)} ${T("Registrar consumo", "Record consumption")}</button>`,
    },
  );
  m.addEventListener("click", (e) => {
    if (e.target.closest("[data-add]")) {
      $("[data-lines]", m).insertAdjacentHTML("beforeend", lineH());
      const last = $$("[data-lines] .cb-in", m).pop();
      if (last) last.focus();
    }
    const rm = e.target.closest("[data-rm]");
    if (rm && $$("[data-lines] tr", m).length > 1) rm.closest("tr").remove();
  });
  $("[data-loc]", m).onchange = (e) => {
    loc = e.target.value;
    const o = CB_SRC.consumoMoto();
    $$("[data-lines] tr", m).forEach((tr) => {
      const v = $('[data-c="p"]', tr).value;
      const x = o.find((y) => y[0] === v);
      if (x) $(".cb-in", tr).value = x[1];
    });
  };
  $("[data-ok]", m).onclick = unaVez(async () => {
    const fecha = $("[data-fecha]", m).value;
    if (!fecha)
      return toast(
        T(
          "Indica la fecha real del cambio",
          "Enter the actual replacement date",
        ),
        1,
      );
    if (fecha > today())
      return toast(
        T("La fecha no puede ser futura", "The date cannot be in the future"),
        1,
      );
    const rows = $$("[data-lines] tr", m).map((tr) => ({
      p: $('[data-c="p"]', tr).value,
      typed: $(".cb-in", tr).value.trim(),
      q: num($('[data-c="qty"]', tr).value),
    }));
    if (rows.some((x) => !x.p && x.typed))
      return toast(
        T(
          "Hay un repuesto escrito pero no elegido de la lista. Búscalo y selecciónalo.",
          "A part was typed but not picked from the list. Search and select it.",
        ),
        1,
      );
    const lines = rows.filter((x) => x.p && x.q > 0);
    if (!lines.length)
      return toast(
        T(
          "Agrega al menos un repuesto con su cantidad",
          "Add at least one part with quantity",
        ),
        1,
      );
    for (const x of lines) {
      const pr = invProd(x.p);
      const tot = lines.filter((y) => y.p === x.p).reduce((a, y) => a + y.q, 0);
      if (tot > invStock(pr, loc))
        return toast(
          `${L(ERRS.stock_insuficiente)}: ${pr.desc} (${T("disp.", "avail.")} ${invStock(pr, loc)})`,
          1,
        );
    }
    const btn = $("[data-ok]", m);
    btn.disabled = true;
    const km = num($("[data-km]", m).value);
    const note = $("[data-note]", m).value.trim();
    let ok = 0;
    for (const x of lines) {
      const { error } = await SB.from("movements").insert({
        type: "consumo",
        product_id: x.p,
        loc,
        qty: x.q,
        data: {
          plate: d.placa,
          bike: ((d.marca || "") + " " + (d.modelo || "")).trim(),
          fecha,
          note:
            note ||
            T(
              "Registrado desde la hoja de vida",
              "Recorded from service record",
            ),
          km: km || undefined,
          source: "hoja_vida",
        },
      });
      if (error) {
        toast(errMsg(error) + " · " + (invProd(x.p)?.desc || ""), 1);
        break;
      }
      ok++;
    }
    if (ok && km && km > num(d.km) && lvl("motos") >= 2) {
      try {
        const nr = await saveRec(
          "motos",
          rec,
          Object.assign({}, rec.data, { km }),
          rec.sede,
          rec.ref,
        );
        rec.data = nr.data;
      } catch (_) {}
    }
    S.inv.stale = true;
    if (ok) {
      m.remove();
      toast(
        `${ok} ${T("repuesto(s) descontado(s) del inventario y cargado(s) a la hoja de vida", "part(s) deducted from inventory and added to the service record")}`,
      );
      closeDrawer();
      motoProfile(rec);
    } else btn.disabled = false;
  });
  setTimeout(() => {
    const f = $("[data-lines] .cb-in", m);
    if (f) f.focus();
  }, 50);
}

export { invConsumeForMoto };
