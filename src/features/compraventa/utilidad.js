import { T } from "../../core/i18n.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  curYM,
  esc,
  fd,
  fmtN,
  money,
  monthName,
  num,
  plateH,
} from "../../core/utils.js";
import {
  VERDE,
  columnas,
  ejeMes,
  mesesHasta,
  ponerGraficas,
  promedio,
  ranking,
} from "../../ui/graficas.js";

/* ===== Compraventa: utilidad de la moto vendida ===== */
const cvCanFin = () => isSuper() || lvl("motos_priv") >= 1;

async function cvFinLoad(force) {
  if (!cvCanFin()) return {};
  if (S._cvFin && !force) return S._cvFin;
  const { data, error } = await SB.rpc("compraventa_finanzas");
  if (error) {
    console.warn(error);
    return {};
  }
  S._cvFin = {};
  for (const x of data || []) S._cvFin[x.id] = x;
  return S._cvFin;
}

function cvUtil(r, fin) {
  const d = r.data,
    v = d.venta || {},
    f = fin || {},
    s = v.fin || {};
  const am = d.alquilerManual,
    alqManual = am !== undefined && am !== null && am !== "";
  const venta =
      d.origen === "Consignación" && !d.motoId ? num(v.comision) : num(v.valor),
    compra =
      d.origen === "Consignación" && !d.motoId
        ? 0
        : num(s.compra != null ? s.compra : f.compra),
    alquiler = alqManual
      ? num(am)
      : num(s.alquiler != null && s.congelado ? s.alquiler : f.alquiler),
    gastos = num(s.gastos != null && s.congelado ? s.gastos : f.gastos);
  const tr = num(v.gastosTraspaso),
    traspaso =
      v.pagaTraspaso === "CSF"
        ? tr
        : v.pagaTraspaso === "Mitad y mitad"
          ? Math.round(tr / 2)
          : 0;
  const uVenta = venta - compra - traspaso,
    uTotal = uVenta + alquiler - gastos;
  return {
    venta,
    compra,
    traspaso,
    alquiler,
    gastos,
    uVenta,
    uTotal,
    roi: compra ? (uTotal / compra) * 100 : null,
    sinCompra: !compra,
    alqManual,
    alqFuente: d.alquilerFuente || "",
    alqAuto: num(f.alquiler),
  };
}

function cvFinHtml(u, compact) {
  const row = (l, v, sign, cls, hint) =>
    `<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid #f1f1f1"><span>${l}${hint ? ` <span class="muted small">${hint}</span>` : ""}</span><b class="${cls || ""}">${sign || ""}${money(Math.abs(v))}</b></div>`;
  return `<div class="card pad" style="background:#fafafa"><div class="grid g2" style="gap:18px;align-items:start"><div>${row(T("Valor de venta", "Sale price"), u.venta, "")}${row(T("Valor de compra", "Purchase price"), u.compra, "− ", "", u.sinCompra ? `<span class="pill amber">${T("sin registrar", "not recorded")}</span>` : "")}${row(T("Traspaso asumido por CSF", "Transfer paid by CSF"), u.traspaso, "− ")}<div style="display:flex;justify-content:space-between;padding:8px 0;font-weight:700"><span>${T("Resultado de la venta", "Sale result")}</span><span class="${u.uVenta < 0 ? "r" : ""}">${money(u.uVenta)}</span></div></div>
  <div>${row(T("Ingresos por alquiler", "Rental income"), u.alquiler, "+ ", "", u.alqManual ? `(${esc(u.alqFuente || T("registrado manualmente", "entered manually"))})` : T("(ventas e ingresos de la placa)", "(income for this plate)"))}${row(T("Gastos de la hoja de vida", "Service record costs"), u.gastos, "− ")}<div style="display:flex;justify-content:space-between;padding:10px 12px;margin-top:6px;border-radius:8px;background:${u.uTotal < 0 ? "#fdecec" : "#e9f7ef"}"><b>${T("Utilidad total de la moto", "Total bike profit")}</b><b style="font-size:20px;color:${u.uTotal < 0 ? "var(--red)" : "var(--green)"}">${money(u.uTotal)}</b></div>${u.roi != null ? `<div class="small muted" style="text-align:right;margin-top:4px">${T("Rentabilidad sobre la compra", "Return on purchase")}: <b>${fmtN(Math.round(u.roi * 10) / 10)}%</b></div>` : ""}</div></div></div>`;
}

async function cvSoldReport(rows, host) {
  const fin = await cvFinLoad();
  const st = S.params.cv2;
  st.y = st.y || "";
  const all = rows.map((r) => ({
    r,
    u: cvUtil(r, fin[r.id]),
    f: (r.data.venta || {}).fecha || "",
  }));
  const years = [...new Set(all.map((x) => x.f.slice(0, 4)).filter(Boolean))]
    .sort()
    .reverse();
  const list = all
    .filter((x) => !st.y || x.f.startsWith(st.y))
    .sort((a, b) => b.f.localeCompare(a.f));
  const S1 = (f) => list.reduce((s, x) => s + f(x), 0);
  const best = list.slice().sort((a, b) => b.u.uTotal - a.u.uTotal)[0];
  const mk = mesesHasta(st.y ? `${st.y}-12` : curYM(), 12);
  const pts = mk.map((k, i) => {
    const L = list.filter((x) => x.f.startsWith(k)),
      u = L.reduce((s, x) => s + x.u.uTotal, 0);
    return {
      ...ejeMes(k, i),
      futuro: k > curYM(),
      v: [u],
      tip: `${monthName(k)}\n${T("Utilidad", "Profit")}: ${money(u)}\n${L.length} ${T("moto(s) vendida(s)", "bike(s) sold")} · ${money(L.reduce((s, x) => s + x.u.venta, 0))}`,
    };
  });
  const prom = promedio(pts);
  /* Modelos por lo que deja cada moto en promedio: es lo que orienta la próxima compra */
  /* Sin valor de compra la utilidad es todo el precio de venta: no sirve para comparar modelos.
     En consignación es normal que no haya compra. */
  const falta = (x) =>
    x.u.sinCompra && (x.r.data.origen !== "Consignación" || x.r.data.motoId);
  const mod = {};
  for (const x of list.filter((x) => !falta(x))) {
    const k = String(x.r.data.modelo || "").trim() || "—";
    (mod[k] = mod[k] || []).push(x);
  }
  const modelos = Object.entries(mod)
    .map(([k, L]) => {
      const n = L.length,
        roi = L.filter((x) => x.u.roi != null);
      return {
        k,
        t: `${esc(k)} <small>· ${n} ${n === 1 ? T("moto", "bike") : T("motos", "bikes")}${roi.length ? ` · ${T("rentab.", "ROI")} ${fmtN(Math.round(roi.reduce((s, x) => s + x.u.roi, 0) / roi.length) || 0)}%` : ""}</small>`,
        v: Math.round(L.reduce((s, x) => s + x.u.uTotal, 0) / n),
      };
    })
    .sort((a, b) => b.v - a.v);
  const sinC = list.filter(falta).length,
    perd = list.filter((x) => x.u.uTotal < 0).length;
  ponerGraficas();
  let h = `<div class="toolbar" style="margin-bottom:10px"><b style="font:700 15px var(--fd);letter-spacing:.3px">${T("Informe de motos vendidas", "Sold bikes report")}</b><select data-cvy><option value="">${T("Todo el historial", "All time")}</option>${years.map((y) => `<option ${st.y === y ? "selected" : ""}>${y}</option>`).join("")}</select><div class="sp"></div><span class="small muted">${T("Solo visible para super administradores", "Visible to super admins only")}</span></div>
  <div class="grid g4" style="margin-bottom:10px"><div class="card kpi"><div class="l">${T("Motos vendidas", "Bikes sold")}</div><div class="v">${list.length}</div><div class="s">${T("Vendido", "Sold")} ${money(S1((x) => x.u.venta))}</div></div><div class="card kpi"><div class="l">${T("Utilidad total", "Total profit")}</div><div class="v" style="color:${S1((x) => x.u.uTotal) < 0 ? "var(--red)" : "var(--green)"}">${money(S1((x) => x.u.uTotal))}</div><div class="s">${T("Resultado de venta", "Sale result")} ${money(S1((x) => x.u.uVenta))}</div></div><div class="card kpi"><div class="l">${T("Utilidad promedio por moto", "Average profit per bike")}</div><div class="v">${money(list.length ? S1((x) => x.u.uTotal) / list.length : 0)}</div><div class="s">${T("Alquiler generado", "Rental income")} ${money(S1((x) => x.u.alquiler))}</div></div><div class="card kpi"><div class="l">${T("Moto con mayor utilidad", "Most profitable bike")}</div><div class="v" style="font-size:20px">${best ? plateH(best.r.data.placa) : "—"}</div><div class="s">${best ? `${esc(best.r.data.modelo || "")} · <b>${money(best.u.uTotal)}</b>` : ""}</div></div></div>`;
  if (list.length)
    h += `<div class="grid g2" style="margin-bottom:10px;align-items:start"><div class="card pad"><h3>${T("Utilidad por mes", "Profit by month")}</h3><p class="gx-lee">${st.y || T("Últimos 12 meses", "Last 12 months")}. ${perd ? `${T("Vendidas con pérdida", "Sold at a loss")}: <b>${perd} ${T("de", "of")} ${list.length}</b>.` : T("Ninguna moto se vendió con pérdida.", "No bike was sold at a loss.")}${sinC ? ` <b>${sinC}</b> ${T("sin valor de compra registrado: su utilidad real es menor y no entran en la comparación de modelos.", "without purchase price: their real profit is lower and they are not in the model comparison.")}` : ""}</p>${columnas(pts, { series: [{ n: T("Utilidad", "Profit"), c: VERDE }], signo: 1, ref: prom ? { v: prom, n: T("Promedio mensual", "Monthly average") } : null })}</div>
    <div class="card pad"><h3>${T("Qué modelos dejan más", "Most profitable models")}</h3><p class="gx-lee">${T("Utilidad promedio por moto vendida. Con una sola venta, tómalo como indicio.", "Average profit per bike sold. With a single sale, treat it as a hint.")}${modelos.length > 9 ? ` ${T("Se muestran los 6 mejores y los 3 más bajos de", "Showing the best 6 and lowest 3 of")} ${modelos.length}.` : ""}</p>${ranking(modelos.length > 9 ? modelos.slice(0, 6).concat(modelos.slice(-3)) : modelos, { signo: 1, parte: false, max: 9 })}</div></div>`;
  h += list.length
    ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Moto", "Bike")}</th><th>${T("Comprador", "Buyer")}</th><th class="num">${T("Venta", "Sale")}</th><th class="num">${T("Compra", "Purchase")}</th><th class="num">${T("Traspaso", "Transfer")}</th><th class="num">${T("Alquiler", "Rental")}</th><th class="num">${T("Gastos HV", "Costs")}</th><th class="num">${T("Utilidad total", "Total profit")}</th><th class="num">${T("Rentab.", "ROI")}</th></tr></thead><tbody>${list.map((x) => `<tr data-id="${x.r.id}"><td class="nw">${fd(x.f)}</td><td>${plateH(x.r.data.placa)} <span class="small">${esc(x.r.data.modelo || "")}</span></td><td class="small">${esc((x.r.data.venta || {}).comprador || "")}</td><td class="num">${money(x.u.venta)}</td><td class="num">${x.u.sinCompra ? `<span class="pill amber">${T("falta", "missing")}</span>` : money(x.u.compra)}</td><td class="num">${x.u.traspaso ? money(x.u.traspaso) : ""}</td><td class="num" style="color:var(--green)">${money(x.u.alquiler)}</td><td class="num">${money(x.u.gastos)}</td><td class="num"><b style="color:${x.u.uTotal < 0 ? "var(--red)" : "var(--green)"}">${money(x.u.uTotal)}</b></td><td class="num small">${x.u.roi != null ? fmtN(Math.round(x.u.roi)) + "%" : ""}</td></tr>`).join("")}</tbody><tfoot><tr><td colspan="3">${T("Total", "Total")} (${list.length})</td><td class="num">${money(S1((x) => x.u.venta))}</td><td class="num">${money(S1((x) => x.u.compra))}</td><td class="num">${money(S1((x) => x.u.traspaso))}</td><td class="num">${money(S1((x) => x.u.alquiler))}</td><td class="num">${money(S1((x) => x.u.gastos))}</td><td class="num">${money(S1((x) => x.u.uTotal))}</td><td></td></tr></tfoot></table></div>`
    : `<div class="card empty">${T("Sin motos vendidas en este periodo.", "No bikes sold in this period.")}</div>`;
  host.innerHTML = h;
  const sy = $("[data-cvy]", host);
  if (sy)
    sy.onchange = () => {
      st.y = sy.value;
      cvSoldReport(rows, host);
    };
}

export { cvCanFin, cvFinLoad, cvUtil, cvFinHtml, cvSoldReport };
