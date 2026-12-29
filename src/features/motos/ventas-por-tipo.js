import { load } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { esc, fd, money, num } from "../../core/utils.js";
import { ctFicha } from "../contratos/ficha.js";
import { RM_TIPOS, rmIngMoto, rmPartes, rmTot } from "../reportes/motos.js";
import { showDetail } from "../../ui/detail.js";
import { closeDrawer, modal } from "../../ui/modal.js";

/* ---- ventas de una moto por tipo (con enlace al registro y al contrato) ---- */
async function motoVentas(placa, tipo, d1, d2) {
  const P = String(placa || "").toUpperCase();
  await Promise.all([
    load("ingresos"),
    lvl("contratos") >= 1 ? load("contratos").catch(() => []) : null,
  ]);
  let L = rmIngMoto(P)
    .filter((r) => (!d1 || r.data.fecha >= d1) && (!d2 || r.data.fecha <= d2))
    .map((r) => {
      const ps = rmPartes(r.data);
      const v = tipo
        ? ps.filter((p) => p.t === tipo).reduce((s, p) => s + p.v, 0)
        : ps.reduce((s, p) => s + p.v, 0);
      return { r, ps, v };
    })
    .filter((x) => x.v > 0)
    .sort((a, b) =>
      String(b.r.data.fecha).localeCompare(String(a.r.data.fecha)),
    );
  const ctr = (id) => (S.cache.contratos || []).find((c) => c.id === id);
  const tot = L.reduce((s, x) => s + x.v, 0);
  const m = modal(
    `${T("Ventas de", "Sales of")} ${esc(P)}${tipo ? " · " + esc(tr(tipo)) : ""}`,
    `<div class="small muted" style="margin-bottom:8px">${d1 ? `${fd(d1)} – ${fd(d2)} · ` : ""}${L.length} ${T("registros", "records")} · ${T("Total", "Total")} <b>${money(tot)}</b>${tipo ? ` (${T("solo la parte de", "only the")} ${esc(tr(tipo))})` : ""}</div>
   ${
     L.length
       ? `<div class="tbl-wrap"><table class="tbl" style="font-size:12.5px"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("ID venta / contrato", "Sale ID / contract")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Tipo y conceptos", "Type & items")}</th><th>${T("Pago", "Payment")}</th><th class="num">${tipo ? esc(tr(tipo)) : T("Valor", "Amount")}</th><th class="num">${T("Total del pago", "Payment total")}</th><th></th></tr></thead><tbody>${L.map(
           (x) => {
             const d = x.r.data,
               c = d.contratoId ? ctr(d.contratoId) : null;
             return `<tr><td class="nw">${fd(d.fecha)}</td><td>${c ? `<button type="button" class="lk" data-vct="${c.id}"><b>${esc(c.data.numero)}</b></button>` : esc(d.idVenta || "—")}</td><td><b>${esc(d.cliente || "—")}</b><div class="small muted">${esc(d.doc || "")}</div></td><td class="small">${x.ps
               .filter((p) => p.v)
               .map(
                 (p) =>
                   `<span class="pill" style="margin:1px">${esc(tr(p.t))} ${money(p.v)}</span>`,
               )
               .join(
                 "",
               )}</td><td class="small">${esc(d.pago || "")}<div class="muted">${esc(d.vendedor || "")}</div></td><td class="num b">${money(x.v)}</td><td class="num">${money(rmTot(d))}</td><td class="nw"><button class="btn sm ghost" data-vin="${x.r.id}">${T("Ver venta", "Open")} ›</button></td></tr>`;
           },
         ).join("")}</tbody></table></div>`
       : `<div class="card empty"><h3>${T("Sin ventas registradas", "No sales")}</h3></div>`
   }`,
    { size: "lg" },
  );
  m.querySelector(".modal").style.maxWidth = "1100px";
  m.addEventListener("click", (e) => {
    const c = e.target.closest("[data-vct]");
    if (c) return ctFicha(c.dataset.vct);
    const i = e.target.closest("[data-vin]");
    if (i) {
      const r = (S.cache.ingresos || []).find((z) => z.id === i.dataset.vin);
      m.style.display = "none";
      showDetail("ingresos", r);
      const iv = setInterval(() => {
        if (!document.querySelector(".drawer")) {
          clearInterval(iv);
          m.style.display = "";
        }
      }, 400);
    }
  });
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installMotosVentasPorTipo() {
  /* ---- hoja de vida: ingresos de la moto por tipo ---- */
  (function () {
    const M = MODS.motos;
    const od = M.detail;
    M.detail = async (rec, el, d, top) => {
      if (od) await od(rec, el, d, top);
      if (lvl("ingresos") < 1) return;
      await load("ingresos").catch(() => []);
      const P = String(d.placa).toUpperCase();
      const byT = {};
      let tot = 0,
        n = 0;
      const cnt = {};
      for (const r of rmIngMoto(P)) {
        n++;
        for (const p of rmPartes(r.data)) {
          if (!p.v) continue;
          byT[p.t] = (byT[p.t] || 0) + p.v;
          cnt[p.t] = (cnt[p.t] || 0) + 1;
          tot += p.v;
        }
      }
      const box = document.createElement("div");
      box.className = "sec";
      const mx = Math.max(1, ...Object.values(byT));
      box.innerHTML = `<h3>${T("Ingresos de la moto por tipo", "Bike income by type")}</h3><div class="small muted" style="margin-bottom:6px">${T("Desde Ventas e ingresos", "From Sales & income")} · ${n} ${T("registros", "records")} · ${T("total", "total")} <b>${money(tot)}</b>${num(d.ingresoHist) ? ` · ${T("más histórico", "plus historical")} ${money(d.ingresoHist)}` : ""}</div>
   ${
     RM_TIPOS.filter(([t]) => byT[t])
       .map(
         ([t, c]) =>
           `<div data-mvt="${esc(t)}" style="margin:7px 0;cursor:pointer"><div style="display:flex;justify-content:space-between;font-size:13px"><span><b>${esc(tr(t))}</b> · ${cnt[t]}</span><span><b>${money(byT[t])}</b> ›</span></div><div style="height:6px;background:#eee;border-radius:3px"><div style="height:6px;border-radius:3px;background:${c};width:${(byT[t] / mx) * 100}%"></div></div></div>`,
       )
       .join("") ||
     `<p class="muted small">${T("Sin ingresos registrados.", "No income yet.")}</p>`
   }
   ${n ? `<button class="btn sm" data-mvt="">${T("Ver todas las ventas de esta moto", "See all sales of this bike")} ›</button>` : ""}`;
      el.appendChild(box);
      box.addEventListener("click", (e) => {
        const t = e.target.closest("[data-mvt]");
        if (t) {
          closeDrawer();
          setTimeout(() => motoVentas(P, t.dataset.mvt), 250);
        }
      });
    };
  })();
}

export { motoVentas, installMotosVentasPorTipo };
