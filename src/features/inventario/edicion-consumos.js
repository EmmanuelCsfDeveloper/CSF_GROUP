import { staffName } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { can } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  errMsg,
  esc,
  fdt,
  iso,
  mIn,
  num,
  sedeN,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { moneyInp } from "../control/vista.js";
import { invLoad, invProd, setSnap, voidMv } from "./datos.js";
import { motoProfile } from "../motos/hoja-de-vida.js";
import { closeDrawer, confirmBox, modal } from "../../ui/modal.js";

/* ===== Edición de un consumo de inventario (super administrador) ===== */
async function invMvEdit(id, motoRec) {
  const { data: mv, error } = await SB.from("movements")
    .select("*")
    .eq("id", id)
    .single();
  if (error) return toast(errMsg(error), 1);
  await invLoad();
  const pr = invProd(mv.product_id);
  const d = mv.data || {};
  let sn = null;
  if (can("viewCost")) {
    const { data: x } = await SB.from("records")
      .select("data")
      .eq("module", "consumo_priv")
      .eq("ref", id)
      .maybeSingle();
    sn = x && x.data;
  }
  const unit =
    sn && sn.unitCost != null
      ? num(sn.unitCost)
      : (S.inv.cost[mv.product_id] ?? "");
  const h = `<div class="notice blue">${ic("info")}<div>${T("Como super administrador puedes corregir este consumo. Si cambias la cantidad o la fecha, el movimiento original se anula (el inventario se ajusta solo) y se registra uno nuevo. Todo queda en el historial de auditoría.", "As super admin you can correct this consumption. Changing quantity or date voids the original movement (inventory adjusts automatically) and records a new one. Everything stays in the audit trail.")}</div></div>
  <form class="form"><div class="f w6"><label>${T("Artículo", "Item")}</label><input readonly value="${esc(pr ? pr.desc : mv.product_id)} · ${esc(sedeN(mv.loc))}"></div>
  <div class="f w2"><label>${T("Fecha real del cambio", "Actual date")}</label><input type="date" data-fe value="${esc(d.fecha || iso(new Date(mv.at)))}" max="${today()}"></div><div class="f w2"><label>${T("Cantidad", "Quantity")}</label><input data-q inputmode="decimal" value="${mv.qty}"></div>${can("viewCost") ? `<div class="f w2"><label>${T("Costo unitario", "Unit cost")}</label><input data-c data-money value="${unit !== "" ? mIn(unit) : ""}"></div>` : ""}
  <div class="f w6"><label>${T("Nota", "Note")}</label><input data-n value="${esc(d.note || "")}"></div></form>
  <p class="small muted">${T("Registrado por", "Recorded by")} ${esc(staffName(mv.staff_email))} · ${fdt(mv.at)}</p>`;
  const m = modal(
    T("Consumo de inventario · ", "Inventory consumption · ") +
      esc((motoRec && motoRec.data.placa) || d.plate || ""),
    h,
    {
      foot: `<button class="btn danger" data-void>${ic("trash", 15)} ${T("Anular consumo", "Void consumption")}</button><span style="flex:1"></span><button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${T("Guardar cambios", "Save changes")}</button>`,
    },
  );
  moneyInp(m);
  const fin = () => {
    m.remove();
    S.inv.stale = true;
    if (motoRec) {
      closeDrawer();
      motoProfile(motoRec);
    }
  };
  $("[data-void]", m).onclick = unaVez(async () => {
    if (
      !(await confirmBox(
        T(
          "¿Anular este consumo? La cantidad vuelve al inventario y deja de aparecer en la hoja de vida.",
          "Void this consumption? The quantity returns to inventory and it disappears from the service record.",
        ),
      ))
    )
      return;
    try {
      await voidMv(id, T("Anulado por ", "Voided by ") + S.me.email);
      toast(T("Consumo anulado", "Consumption voided"));
      fin();
    } catch (err) {
      toast(errMsg(err), 1);
    }
  });
  $("[data-ok]", m).onclick = unaVez(async () => {
    const q = num($("[data-q]", m).value),
      fe = $("[data-fe]", m).value,
      note = $("[data-n]", m).value.trim(),
      c = $("[data-c]", m) ? num($("[data-c]", m).value) : null;
    if (q <= 0)
      return toast(
        T(
          "La cantidad debe ser mayor a cero",
          "Quantity must be greater than zero",
        ),
        1,
      );
    if (fe > today())
      return toast(
        T("La fecha no puede ser futura", "Date cannot be in the future"),
        1,
      );
    try {
      if (
        q !== num(mv.qty) ||
        fe !== (d.fecha || iso(new Date(mv.at))) ||
        note !== (d.note || "")
      ) {
        await voidMv(id, T("Corregido por ", "Corrected by ") + S.me.email);
        const nd = Object.assign({}, d, {
          fecha: fe,
          note,
          correccionDe: id,
        });
        const { data: nm, error: e2 } = await SB.from("movements")
          .insert({
            type: "consumo",
            product_id: mv.product_id,
            loc: mv.loc,
            qty: q,
            data: nd,
          })
          .select()
          .single();
        if (e2) {
          S.inv.stale = true;
          throw new Error(
            errMsg(e2) +
              T(
                " — El consumo original ya se anuló: corrige y vuelve a guardar para no perderlo.",
                " — The original was already voided: fix and save again so it is not lost.",
              ),
          );
        }
        if (c != null && c !== "") await setSnap(nm.id, c, q);
      } else if (c != null && num(c) !== num(unit)) await setSnap(id, c, q);
      toast(T("Consumo actualizado", "Consumption updated"));
      fin();
    } catch (err) {
      toast(errMsg(err), 1);
    }
  });
}

export { invMvEdit };
