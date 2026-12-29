import { render } from "../../app/shell.js";
import { listFiles } from "../../core/attachments.js";
import { delRec, load, saveRec } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import { $, errMsg, esc, fd, money, toast, unaVez } from "../../core/utils.js";
import { modal } from "../../ui/modal.js";

/* ===================== DEPÓSITOS: eliminar por completo (solo super) ===================== */
async function depEliminar(r) {
  if (!isSuper()) return;
  const d = r.data;
  await load("ingresos").catch(() => []);
  const ings = (d.aplicaciones || [])
    .map((a) => a.ingresoId)
    .filter(Boolean)
    .concat(
      (S.cache.ingresos || [])
        .filter((i) => i.data.depositoId === r.id)
        .map((i) => i.id),
    );
  const uIng = [...new Set(ings)];
  const m = modal(
    T("Eliminar depósito por completo", "Delete deposit completely"),
    `<div class="notice red" style="margin-bottom:10px">${ic("alert")}<div>${T("Esta acción <b>no se puede deshacer</b>. Se eliminará el depósito de", "This cannot be undone. Deposit of")} <b>${esc(d.cliente)}</b> (${money(d.valor)} · ${fd(d.fecha)})${d.contrato ? " · " + esc(d.contrato) : ""}.</div></div>
   <ul style="margin:0 0 10px 18px;font-size:13.5px"><li>${T("El depósito con sus devoluciones, aplicaciones y devoluciones programadas", "The deposit with its refunds, applications and schedules")}</li>${uIng.length ? `<li>${uIng.length} ${T("ingreso(s) “Depósito afectado” creados desde este depósito", "income record(s) created from it")}</li>` : ""}<li>${T("Sus soportes adjuntos", "Its attached files")}</li></ul>
   <label style="font-size:13px">${T("Para confirmar escribe", "To confirm type")} <b>ELIMINAR</b></label><input data-cf style="margin-top:4px;width:100%">`,
    {
      size: "sm",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn danger" data-go disabled>${ic("trash", 15)} ${T("Eliminar", "Delete")}</button>`,
    },
  );
  const cf = $("[data-cf]", m),
    go = $("[data-go]", m);
  cf.oninput = () => {
    go.disabled = cf.value.trim().toUpperCase() !== "ELIMINAR";
  };
  go.onclick = unaVez(async () => {
    go.disabled = true;
    go.textContent = T("Eliminando…", "Deleting…");
    const errs = [];
    for (const id of uIng) {
      try {
        await delRec("ingresos", id);
      } catch (e) {
        errs.push(errMsg(e));
      }
    }
    try {
      const fs = await listFiles("depositos/" + r.id);
      if (fs.length)
        await SB.storage
          .from("adjuntos")
          .remove(fs.map((f) => "depositos/" + r.id + "/" + f.name));
    } catch (_) {}
    if (d.contratoId && lvl("contratos") >= 2) {
      try {
        await load("contratos");
        const c = (S.cache.contratos || []).find((x) => x.id === d.contratoId);
        if (c && c.data.deposito && c.data.deposito.depositoId === r.id)
          await saveRec(
            "contratos",
            c,
            Object.assign({}, c.data, { deposito: null }),
            c.sede,
            c.ref,
          );
      } catch (_) {}
    }
    try {
      await delRec("depositos", r.id);
    } catch (e) {
      errs.push(errMsg(e));
    }
    if (S.cache.depositos)
      S.cache.depositos = S.cache.depositos.filter((x) => x.id !== r.id);
    document.querySelectorAll(".ov").forEach((o) => o.remove());
    toast(
      errs.length
        ? T("Eliminado con observaciones: ", "Deleted with issues: ") +
            errs.join(" · ")
        : T("Depósito eliminado", "Deposit deleted"),
      errs.length ? 1 : 0,
    );
    render();
  });
}

export { depEliminar };
