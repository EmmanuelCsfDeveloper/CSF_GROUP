import { load } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  addD,
  diffD,
  esc,
  fd,
  fmtN,
  money,
  num,
  today,
} from "../../core/utils.js";
import { ctFicha } from "../contratos/ficha.js";
import { ingMotoHas, ingMotoVal, motoIngresos } from "./ingresos-por-moto.js";
import { resEstLbl } from "../reservas/modulo.js";
import { showDetail } from "../../ui/detail.js";
import { closeDrawer } from "../../ui/modal.js";

/* ===================== MOTOS · alquileres en la hoja de vida + informe de rotación ===================== */
/* Reservas y ventas de alquiler agrupadas por placa. Quien recorra toda la flota lo crea una vez
   y lo pasa a motoRentals: sin él, cada moto volvería a leer todos los registros. */
function indiceAlquileres() {
  const agrupar = (filas, placaDe) => {
    const m = new Map();
    for (const r of filas) {
      const p = String(placaDe(r) || "").toUpperCase();
      if (m.has(p)) m.get(p).push(r);
      else m.set(p, [r]);
    }
    return m;
  };
  const RS = S.cache.reservas || [];
  return {
    res: agrupar(
      RS.filter(
        (r) => !["Cancelada", "Lista de espera"].includes(r.data.estado),
      ),
      (r) => r.data.placa,
    ),
    ing: agrupar(
      (S.cache.ingresos || []).filter((i) => i.data.concepto === "Alquiler"),
      (i) => i.data.placa || i.ref,
    ),
    linked: new Set(RS.map((r) => r.data.ingresoId).filter(Boolean)),
  };
}

function motoRentals(placa, indice = indiceAlquileres()) {
  const P = String(placa || "").toUpperCase();
  const out = [];
  const RS = indice.res.get(P) || [];
  for (const r of RS) {
    const d = r.data;
    out.push({
      src: "res",
      id: r.id,
      f1: d.fRec,
      h1: d.hRec,
      f2: d.fDev,
      h2: d.hDev,
      cliente: d.cliente,
      doc: d.doc,
      estado: d.estado,
      walkin: !!d.walkin,
      contratoId: d.contratoId || "",
      contrato: d.contrato || "",
      ingresoId: d.ingresoId || "",
      dias: Math.max(1, diffD(d.fRec, d.fDev)),
      total: num(d.total),
      codigo: d.codigo || "",
    });
  }
  for (const i of indice.ing.get(P) || []) {
    const d = i.data;
    if (
      indice.linked.has(i.id) ||
      d.ocupacionId ||
      d.reservaId ||
      d.extiendeId ||
      d.sinOcup === "Sí" ||
      d.contratoId
    )
      continue;
    if (RS.some((r) => r.data.fRec <= d.fecha && r.data.fDev >= d.fecha))
      continue;
    const dd = Math.max(1, Math.round(num(d.cantidad) || 1));
    out.push({
      src: "ing",
      id: i.id,
      f1: d.fecha,
      f2: addD(d.fecha, dd),
      cliente: d.cliente,
      doc: d.doc,
      estado: "Registrado en ventas",
      dias: dd,
      total: num(d.total),
      idVenta: d.idVenta || "",
      est: 1,
    });
  }
  return out.sort((a, b) => String(b.f1).localeCompare(String(a.f1)));
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installMotosAlquileres() {
  (function () {
    const M = MODS.motos;
    const od = M.detail;
    M.detail = async (rec, el, d, top) => {
      if (od) await od(rec, el, d, top);
      await Promise.all([
        lvl("reservas") >= 1 ? load("reservas") : null,
        lvl("ingresos") >= 1 ? load("ingresos") : null,
        lvl("contratos") >= 1 ? load("contratos") : null,
      ]);
      const L = motoRentals(d.placa);
      const td = today();
      const pasados = L.filter((x) => x.f1 <= td);
      const ult = pasados[0];
      const dias = pasados.reduce((s, x) => s + x.dias, 0);
      const ings = (S.cache.ingresos || []).filter(
        (i) =>
          ingMotoHas(i.data) &&
          String(i.data.placa || i.ref || "").toUpperCase() ===
            String(d.placa).toUpperCase(),
      );
      const totI = ings.reduce((s, i) => s + ingMotoVal(i.data), 0);
      const ingOf = (x) =>
        x.src === "ing"
          ? [(S.cache.ingresos || []).find((i) => i.id === x.id)].filter(
              Boolean,
            )
          : ings.filter(
              (i) =>
                i.id === x.ingresoId ||
                i.data.ocupacionId === x.id ||
                i.data.reservaId === x.id ||
                i.data.extiendeId === x.id ||
                (x.contratoId && i.data.contratoId === x.contratoId),
            );
      const ctr = (id) => (S.cache.contratos || []).find((c) => c.id === id);
      const pill = (x) => {
        const c = {
          Entregada: "green",
          Finalizada: "",
          Confirmada: "blue",
        }[x.estado];
        return `<span class="pill ${c || ""}">${esc(x.src === "res" ? resEstLbl(x.estado) : x.estado)}</span>`;
      };
      const box = document.createElement("div");
      box.className = "sec";
      box.innerHTML = `<h3>${T("Alquileres y contratos de esta moto", "Rentals & contracts of this bike")}</h3>
   <div class="grid g4" style="margin-bottom:10px"><div class="card kpi"><div class="l">${T("Alquileres registrados", "Rentals")}</div><div class="v">${pasados.length}</div><div class="s">${L.length - pasados.length} ${T("reservas futuras", "upcoming")}</div></div><div class="card kpi"><div class="l">${T("Días alquilada", "Days rented")}</div><div class="v">${fmtN(dias)}</div></div><div class="card kpi"><div class="l">${T("Ingresos de alquiler", "Rental income")}</div><div class="v" style="color:var(--green)">${lvl("ingresos") >= 1 ? money(totI) : "—"}</div></div><div class="card kpi"><div class="l">${T("Último alquiler", "Last rental")}</div><div class="v" style="font-size:18px">${ult ? fd(ult.f1) : "—"}</div><div class="s">${ult ? esc(ult.cliente || "") : ""}</div></div></div>
   ${
     L.length
       ? `<div class="tbl-wrap"><table class="tbl" style="font-size:12.5px"><thead><tr><th>${T("Salida", "Out")}</th><th>${T("Retorno", "Return")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Contrato / registro", "Contract / record")}</th><th class="num">${T("Días", "Days")}</th>${lvl("ingresos") >= 1 ? `<th class="num">${T("Ingresos", "Income")}</th>` : ""}<th>${T("Estado", "Status")}</th><th>${T("Soporte", "Evidence")}</th></tr></thead><tbody>${L.map(
           (x) => {
             const c = x.contratoId ? ctr(x.contratoId) : null;
             const iL = ingOf(x);
             const iv = iL.reduce((s, i) => s + ingMotoVal(i.data), 0);
             return `<tr><td class="nw">${fd(x.f1)} ${esc(x.h1 || "")}</td><td class="nw">${fd(x.f2)} ${esc(x.h2 || "")}${x.est ? ` <span class="pill" title="${T("Calculado con los días cobrados", "Estimated from days charged")}">${T("est.", "est.")}</span>` : ""}</td><td><b>${esc(x.cliente || "—")}</b><div class="small muted">${esc(x.doc || "")}</div></td><td class="small">${c ? `<button type="button" class="lk" data-mct="${c.id}"><b>${esc(c.data.numero)}</b></button>` : x.contrato ? esc(x.contrato) : ""}${iL.map((i) => (i.data.idVenta ? `<div>${esc(i.data.idVenta)}</div>` : "")).join("")}${x.idVenta ? esc(x.idVenta) : ""}${x.walkin ? `<div class="muted">${T("Alquiler directo", "Direct rental")}</div>` : ""}</td><td class="num">${fmtN(x.dias)}</td>${lvl("ingresos") >= 1 ? `<td class="num">${iv ? money(iv) : "—"}</td>` : ""}<td>${pill(x)}</td><td class="nw">${x.src === "res" && lvl("reservas") >= 1 ? `<button class="btn sm ghost" data-mres="${x.id}">${T("Reserva", "Booking")}</button>` : ""}${iL.length && lvl("ingresos") >= 1 ? `<button class="btn sm ghost" data-ming2="${iL[0].id}">${T("Ingreso", "Income")}</button>` : ""}</td></tr>`;
           },
         ).join("")}</tbody></table></div>`
       : `<p class="muted small">${T("Aún no hay alquileres registrados para esta moto.", "No rentals yet.")}</p>`
   }
   ${lvl("ingresos") >= 1 ? `<button class="btn sm" data-mall style="margin-top:8px">${T("Ver el detalle de todos sus ingresos", "See all income")} ›</button>` : ""}`;
      el.appendChild(box);
      box.addEventListener("click", (e) => {
        const q = (s) => e.target.closest(s);
        const c = q("[data-mct]");
        if (c) return ctFicha(c.dataset.mct);
        const r = q("[data-mres]");
        if (r) {
          const x = (S.cache.reservas || []).find(
            (z) => z.id === r.dataset.mres,
          );
          closeDrawer();
          return setTimeout(() => showDetail("reservas", x), 250);
        }
        const i = q("[data-ming2]");
        if (i) {
          const x = (S.cache.ingresos || []).find(
            (z) => z.id === i.dataset.ming2,
          );
          closeDrawer();
          return setTimeout(() => showDetail("ingresos", x), 250);
        }
        if (q("[data-mall]")) {
          closeDrawer();
          setTimeout(() => motoIngresos(d.placa), 250);
        }
      });
    };
  })();
}

export { indiceAlquileres, motoRentals, installMotosAlquileres };
