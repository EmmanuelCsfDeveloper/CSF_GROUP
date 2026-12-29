import { load } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { MODS } from "../../core/registro.js";
import { $, fd, money, toast, unaVez } from "../../core/utils.js";
import { showDetail } from "../../ui/detail.js";
import { closeDrawer } from "../../ui/modal.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installReservasAlquilerDirecto() {
  /* Reservas: identificar alquileres directos y enlazar con su ingreso */
  (function () {
    const R = MODS.reservas;
    const od = R.detail;
    R.detail = async (rec, el, d, top) => {
      if (od) await od(rec, el, d, top);
      if (!d.walkin && !d.ingresoId && !(d.extensiones || []).length) return;
      const box = document.createElement("div");
      box.className = "sec";
      box.innerHTML = `<h3>${T("Origen y pagos", "Origin & payments")}</h3>${d.walkin ? `<p style="margin:0 0 6px"><span class="pill dark">${T("Alquiler directo (sin reserva previa)", "Direct rental (no prior booking)")}</span> ${T("creado automáticamente al registrar el ingreso.", "created automatically from the income record.")}</p>` : ""}${d.ingresoId ? `<button class="btn sm" data-ving="${d.ingresoId}">${T("Ver ingreso del alquiler", "Open rental income")} ›</button>` : ""}${(d.extensiones || []).length ? `<div class="small" style="margin-top:8px"><b>${T("Extensiones", "Extensions")}:</b> ${(d.extensiones || []).map((x) => `${T("hasta", "to")} ${fd(x.hasta)}${x.valor ? " · " + money(x.valor) : ""}`).join(" · ")}</div>` : ""}${d.walkin ? `<div class="small muted" style="margin-top:6px">${T("Para cambiar fechas o moto, edita el ingreso: la ocupación se actualiza sola.", "To change dates or bike, edit the income record.")}</div>` : ""}`;
      el.appendChild(box);
      const b = $("[data-ving]", box);
      if (b)
        b.onclick = unaVez(async () => {
          const rows = await load("ingresos");
          const r = rows.find((x) => x.id === b.dataset.ving);
          if (r) {
            closeDrawer();
            setTimeout(() => showDetail("ingresos", r), 250);
          } else toast(T("No se encontró el ingreso", "Income not found"), 1);
        });
    };
  })();
}

export { installReservasAlquilerDirecto };
