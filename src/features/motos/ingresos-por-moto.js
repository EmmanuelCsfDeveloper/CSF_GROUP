import { load, staffName } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  addD,
  diffD,
  esc,
  fd,
  fdt,
  fmtN,
  money,
  monthName,
  norm,
  num,
  plateN,
  r2,
  sedeN,
  toast,
} from "../../core/utils.js";
import { cliDoc } from "../clientes/modulo.js";
import { ctEst, ctL2 } from "../contratos/documentos.js";
import { ctFicha } from "../contratos/ficha.js";
import { ctTot } from "../contratos/modulo.js";
import { resEstLbl } from "../reservas/modulo.js";
import { showDetail } from "../../ui/detail.js";
import { modal } from "../../ui/modal.js";

/* ===== Motos: detalle de ingresos por moto (ventas e ingresos + contratos, sin duplicados) ===== */
const shared2 = (a, b) => {
  const A = norm(a || "")
      .split(" ")
      .filter((t) => t.length > 2),
    B = norm(b || "")
      .split(" ")
      .filter((t) => t.length > 2);
  return A.filter((t) => B.includes(t)).length >= 2;
};

const ING_MOTO = ["Alquiler", "Horas extra"];

const ingMotoHas = (d) =>
  ING_MOTO.includes(d.concepto) ||
  (Array.isArray(d.adic) && d.adic.some((a) => ING_MOTO.includes(a.concepto)));

function ingMotoVal(d) {
  const t =
    num(d.total) ||
    r2(num(d.cantidad || 1) * num(d.precio) * (1 + num(d.ivaPct) / 100));
  const A = Array.isArray(d.adic) ? d.adic : [];
  const aT = A.reduce((s, a) => s + num(a.total), 0);
  return r2(
    (ING_MOTO.includes(d.concepto) ? t - aT : 0) +
      A.filter((a) => ING_MOTO.includes(a.concepto)).reduce(
        (s, a) => s + num(a.total),
        0,
      ),
  );
}

async function motoIngresos(placa) {
  const P = String(placa || "").toUpperCase();
  await Promise.all([
    load("ingresos"),
    lvl("contratos") >= 1 ? load("contratos") : null,
    lvl("reservas") >= 1 ? load("reservas") : null,
    load("motos"),
  ]);
  const mrec = (S.cache.motos || []).find(
    (x) => String(x.data.placa).toUpperCase() === P,
  );
  const md = mrec ? mrec.data : {};
  const L = (S.cache.ingresos || [])
    .filter(
      (r) =>
        ingMotoHas(r.data) &&
        String(r.data.placa || r.ref || "").toUpperCase() === P,
    )
    .sort((a, b) => String(b.data.fecha).localeCompare(String(a.data.fecha)));
  const tot = (d) => ingMotoVal(d);
  const ctr = (id) => (S.cache.contratos || []).find((c) => c.id === id);
  const resv = (id) => (S.cache.reservas || []).find((r) => r.id === id);
  const RS = (S.cache.reservas || []).filter(
    (x) =>
      String(x.data.placa || "").toUpperCase() === P &&
      x.data.estado !== "Cancelada",
  );
  const perX = (r) => {
    const d = r.data;
    const c = ctr(d.contratoId);
    if (c) {
      const cd = c.data;
      return {
        a: cd.fSalidaReal || cd.fSalida,
        ha: cd.hSalidaReal || cd.hSalida,
        b: cd.fEntrada || cd.fRetorno,
        hb: cd.fEntrada ? cd.hEntrada : cd.hRetorno,
        src: cd.fEntrada
          ? T("contrato · entrada real", "contract · actual return")
          : T("contrato · regreso pactado", "contract · due back"),
      };
    }
    let o = resv(d.ocupacionId || d.reservaId || d.extiendeId);
    if (d.fSalida && d.fRetorno)
      return {
        a: d.fSalida,
        ha: d.hSalida || (o && o.data.hRec),
        b: o && o.data.fDev > d.fRetorno ? o.data.fDev : d.fRetorno,
        hb: d.hRetorno || (o && o.data.hDev),
        src: T("registro de la venta", "sale record"),
      };
    if (!o) {
      const nn = norm(d.cliente || ""),
        dd = cliDoc(d.doc);
      const cand = RS.filter(
        (x) =>
          x.data.fRec <= addD(d.fecha, 1) && x.data.fDev >= addD(d.fecha, -1),
      ).sort(
        (x, y) =>
          Math.abs(diffD(x.data.fRec, d.fecha)) -
          Math.abs(diffD(y.data.fRec, d.fecha)),
      );
      o =
        cand.find(
          (x) =>
            (dd.length >= 5 && cliDoc(x.data.doc) === dd) ||
            norm(x.data.cliente || "") === nn ||
            shared2(x.data.cliente, d.cliente),
        ) || null;
    }
    if (o)
      return {
        a: o.data.fRec,
        ha: o.data.hRec,
        b: o.data.fDev,
        hb: o.data.hDev,
        src:
          T("reserva", "booking") +
          (o.data.estado === "Finalizada" && o.data.recibidaAt
            ? " · " + T("recibida", "returned")
            : ""),
      };
    if (d.concepto === "Alquiler" && num(d.cantidad) > 0)
      return {
        a: d.fecha,
        ha: "",
        b: addD(d.fecha, Math.round(num(d.cantidad))),
        hb: "",
        src: T("estimado por días cobrados", "estimated from days"),
        est: 1,
      };
    return { a: d.fecha, ha: "", b: "", hb: "", src: "" };
  };
  const per = (r) => {
    const x = perX(r);
    return [x.a, x.b];
  };
  const pfmt = (x) => `${x.a ? fd(x.a) : "—"}${x.ha ? " " + esc(x.ha) : ""}`,
    rfmt = (x) =>
      x.b
        ? `${fd(x.b)}${x.hb ? " " + esc(x.hb) : ""}${x.est ? ` <span class="pill" title="${T("Sin fecha de retorno registrada: calculada con los días cobrados", "No return recorded: estimated")}">${T("estimado", "est.")}</span>` : ""}`
        : '<span class="muted">—</span>';
  const sum = L.reduce((s, r) => s + tot(r.data), 0),
    hist = num(md.ingresoHist);
  const alq = L.filter((r) => r.data.concepto === "Alquiler");
  const dias = alq.reduce((s, r) => {
    const [a, b] = per(r);
    return s + (a && b ? Math.max(1, diffD(a, b)) : num(r.data.cantidad || 0));
  }, 0);
  const months = {};
  for (const r of L) {
    const k = String(r.data.fecha).slice(0, 7);
    (months[k] = months[k] || []).push(r);
  }
  const listH =
    () => `<div class="grid g4" style="margin-bottom:12px"><div class="card kpi"><div class="l">${T("Ingresos totales", "Total revenue")}</div><div class="v" style="color:var(--green)">${money(sum + hist)}</div><div class="s">${hist ? `${T("Sistema", "System")} ${money(sum)} + ${T("histórico", "historical")} ${money(hist)}` : T("Alquiler + horas extra", "Rental + overtime")}</div></div><div class="card kpi"><div class="l">${T("Alquileres registrados", "Rentals")}</div><div class="v">${alq.length}</div><div class="s">${L.length - alq.length} ${T("cobros de horas extra", "overtime charges")}</div></div><div class="card kpi"><div class="l">${T("Días alquilada", "Days rented")}</div><div class="v">${fmtN(dias)}</div><div class="s">${T("Ingreso promedio por alquiler", "Avg per rental")} ${money(alq.length ? alq.reduce((s, r) => s + tot(r.data), 0) / alq.length : 0)}</div></div><div class="card kpi"><div class="l">${T("Último alquiler", "Last rental")}</div><div class="v" style="font-size:19px">${L[0] ? fd(L[0].data.fecha) : "—"}</div><div class="s">${L[0] ? esc(L[0].data.cliente || "") : ""}</div></div></div>
   ${hist ? `<div class="kc" style="margin-bottom:10px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><span><b>${T("Ingresos históricos antes del sistema", "Historical income")}</b> · ${esc(md.ingresoHistFuente || "")}${md.ingresoHistHasta ? " · " + T("corte", "cut-off") + " " + fd(md.ingresoHistHasta) : ""}</span><b>${money(hist)}</b></div>` : ""}
   ${
     L.length
       ? Object.entries(months)
           .map(
             ([ym, rs]) =>
               `<div class="small b" style="margin:12px 0 6px;display:flex;justify-content:space-between"><span>${esc(monthName(ym))} · ${rs.length}</span><span>${money(rs.reduce((s, r) => s + tot(r.data), 0))}</span></div><div class="tbl-wrap"><table class="tbl" style="font-size:13px"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Contrato / ID venta", "Contract / sale ID")}</th><th>${T("Salida", "Out")}</th><th>${T("Retorno", "Return")}</th><th class="num">${T("Días cobr.", "Days")}</th><th>${T("Pago", "Payment")}</th><th class="num">${T("Valor", "Amount")}</th><th></th></tr></thead><tbody>${rs
                 .map((r) => {
                   const d = r.data,
                     c = ctr(d.contratoId),
                     px = perX(r);
                   return `<tr data-mi="${r.id}" style="cursor:pointer"><td class="nw">${fd(d.fecha)}</td><td><b>${esc(d.cliente || "—")}</b><div class="small muted">${esc(d.doc || "")}</div></td><td>${c ? `<span class="pill dark">${esc(c.data.numero)}</span>` : esc(d.idVenta || "—")}${d.concepto === "Horas extra" ? ` <span class="pill amber">${T("Horas extra", "Overtime")}</span>` : ""}</td><td class="nw small">${pfmt(px)}</td><td class="nw small"><b>${rfmt(px)}</b></td><td class="num">${fmtN(d.cantidad || 1)}</td><td class="small">${esc(d.pago || "—")}</td><td class="num b">${money(tot(d))}</td><td class="small muted">›</td></tr>`;
                 })
                 .join("")}</tbody></table></div>`,
           )
           .join("")
       : `<div class="card empty"><h3>${T("Sin ingresos de alquiler registrados para esta moto", "No rental income for this bike")}</h3></div>`
   }
   <div class="small muted" style="margin-top:10px">${T("Cada alquiler se cuenta una sola vez: los pagos de los contratos entran a Ventas e ingresos con su número de contrato y aquí se muestran vinculados, sin sumarse dos veces.", "Each rental counted once.")}</div>`;
  const detH = (r) => {
    const d = r.data,
      c = ctr(d.contratoId),
      px = perX(r),
      [a, b] = [px.a, px.b];
    const o = resv(d.ocupacionId || d.reservaId || d.extiendeId);
    const cd = c && c.data;
    const ct = c ? ctTot(cd) : null;
    const kv = (l, v) =>
      `<div><label>${l}</label><span>${v || "—"}</span></div>`;
    return `<button class="btn sm" data-back>‹ ${T("Volver a los ingresos de", "Back to income of")} ${esc(P)}</button>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:12px 0"><b style="font-size:18px">${money(tot(d))}</b><span class="pill">${esc(tr(d.concepto))}</span>${c ? `<span class="pill dark">${esc(cd.numero)}</span>${typeof ctEst === "function" ? `<span class="pill">${esc(ctL2(ctEst(c).k))}</span>` : ""}` : ""}${d.walkin || (o && o.data.walkin) ? `<span class="pill">${T("Alquiler directo", "Direct rental")}</span>` : ""}</div>
    <div class="sec"><h3>${T("Registro de la venta", "Sale record")}</h3><div class="kv">${kv(T("Fecha", "Date"), fd(d.fecha))}${kv(T("ID venta / contrato", "Sale ID"), esc(d.idVenta || ""))}${kv(T("Cliente", "Customer"), `<b>${esc(d.cliente || "")}</b>`)}${kv(T("Documento", "ID"), esc(d.doc || ""))}${kv(T("Salida", "Out"), pfmt(px))}${kv(T("Retorno", "Return"), rfmt(px) + (px.src ? `<div class="small muted">${T("Fuente", "Source")}: ${esc(px.src)}</div>` : ""))}${kv(T("Días cobrados", "Days charged"), fmtN(d.cantidad || 1))}${kv(T("Precio unitario", "Unit price"), money(d.precio))}${kv(T("IVA", "VAT"), fmtN(d.ivaPct || 0) + "%")}${kv(T("Total", "Total"), "<b>" + money(tot(d)) + "</b>")}${kv(T("Forma de pago", "Payment"), esc(d.pago || ""))}${kv(T("Vendedor", "Seller"), esc(d.vendedor || ""))}${kv(T("Sede", "Location"), esc(sedeN(r.sede)))}${kv(T("Registró", "Recorded by"), esc(staffName(r.created_by)) + " · " + fdt(r.created_at))}</div>${d.obs ? `<div class="small muted" style="margin-top:6px">${esc(d.obs)}</div>` : ""}</div>
    ${c ? `<div class="sec"><h3>${T("Contrato de alquiler", "Rental contract")} ${esc(cd.numero)}</h3><div class="kv">${kv(T("Salida", "Out"), fd(cd.fSalida) + " " + esc(cd.hSalida || ""))}${kv(T("Regreso pactado", "Due"), fd(cd.fRetorno) + " " + esc(cd.hRetorno || ""))}${kv(T("Entrada real", "In"), cd.fEntrada ? fd(cd.fEntrada) + " " + esc(cd.hEntrada || "") : "—")}${kv(T("Km recorridos", "Km driven"), cd.kmEntrada != null && cd.kmSalida != null ? fmtN(num(cd.kmEntrada) - num(cd.kmSalida)) + " km" : "—")}${kv(T("Tarifa", "Rate"), money(cd.tarifa) + " × " + fmtN(cd.dias) + " " + T("días", "days"))}${kv(T("Total del contrato", "Contract total"), money(ct.total))}${kv(T("Pagado / saldo", "Paid / balance"), money(ct.pag) + " / " + money(ct.saldo))}${kv(T("Pagos del contrato", "Contract payments"), (cd.pagos || []).map((p) => `${fd(p.fecha)} ${money(p.valor)}${p.ingresoId === r.id ? " ◀" : ""}`).join(" · "))}</div>${lvl("contratos") >= 1 ? `<button class="btn sm pri" data-oct="${c.id}" style="margin-top:8px">${T("Abrir contrato completo", "Open contract")} ›</button>` : ""}</div>` : ""}
    ${!c && o ? `<div class="sec"><h3>${T("Ocupación de la moto", "Bike occupancy")}</h3><div class="kv">${kv(T("Cliente", "Customer"), esc(o.data.cliente))}${kv(T("Período", "Period"), fd(o.data.fRec) + " → " + fd(o.data.fDev))}${kv(T("Estado", "Status"), esc(resEstLbl(o.data.estado)))}${kv(T("Código", "Code"), esc(o.data.codigo || ""))}</div></div>` : ""}
    <div class="toolbar" style="margin-top:8px">${lvl("ingresos") >= 1 ? `<button class="btn sm" data-oing="${r.id}">${T("Ver o editar el registro en Ventas e ingresos", "Open income record")}</button>` : ""}</div>`;
  };
  const m = modal(
    `${T("Ingresos de la moto", "Bike revenue")} · ${esc(P)} <span class="small muted" style="font-weight:500">${esc(((md.marca || "") + " " + (md.modelo || "")).trim())}</span>`,
    `<div data-miv>${listH()}</div>`,
    { size: "lg" },
  );
  m.querySelector(".modal").style.maxWidth = "1080px";
  const box = $("[data-miv]", m),
    mb = m.querySelector(".mb");
  let scr = 0;
  m.addEventListener("click", (e) => {
    const row = e.target.closest("tr[data-mi]");
    if (row) {
      scr = mb.scrollTop;
      const r = L.find((x) => x.id === row.dataset.mi);
      box.innerHTML = detH(r);
      mb.scrollTop = 0;
      return;
    }
    if (e.target.closest("[data-back]")) {
      box.innerHTML = listH();
      mb.scrollTop = scr;
      return;
    }
    const oc = e.target.closest("[data-oct]");
    if (oc) return ctFicha(oc.dataset.oct);
    const oi = e.target.closest("[data-oing]");
    if (oi) {
      const r = L.find((x) => x.id === oi.dataset.oing);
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
function installMotosIngresosPorMoto() {
  (function () {
    const G = MODS.gastos;
    const ob = G.beforeSave;
    G.beforeSave = async (d, rec, ctx) => {
      const L = (d.inv || []).filter((l) => l.prod && num(l.qty) && !l._lock);
      const gp = plateN(d.placa || "");
      if (L.some((l) => l.placa)) {
        if (d.multi === "Sí") {
          toast(
            T(
              "Si asignas motos por artículo, no uses el reparto entre varias motos en el mismo gasto (se contaría dos veces).",
              "Do not combine per-item bikes with split.",
            ),
            1,
          );
          return false;
        }
        const otras = [
          ...new Set(
            L.filter((l) => l.placa && plateN(l.placa) !== gp).map((l) =>
              plateN(l.placa),
            ),
          ),
        ];
        if (gp && otras.length) {
          toast(
            T(
              `El gasto tiene la placa general ${gp} y hay artículos para otras motos (${otras.join(", ")}). Para repartir artículos entre motos deja vacía la placa general.`,
              "Leave the general plate empty to assign items to different bikes.",
            ),
            1,
          );
          return false;
        }
      }
      return ob ? ob(d, rec, ctx) : d;
    };
  })();
}

export {
  shared2,
  ING_MOTO,
  ingMotoHas,
  ingMotoVal,
  motoIngresos,
  installMotosIngresosPorMoto,
};
