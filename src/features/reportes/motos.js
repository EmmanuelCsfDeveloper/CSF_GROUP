import { bySede, load, loadMotos } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  addD,
  curYM,
  debounce,
  diffD,
  esc,
  fd,
  fmtN,
  iso,
  money,
  monthName,
  norm,
  num,
  pd,
  plateH,
  r2,
  today,
} from "../../core/utils.js";
import { ingParts } from "../ingresos/conceptos-multiples.js";
import { motoRentals } from "../motos/alquileres.js";
import { motosMatriz } from "../motos/rotacion.js";
import { motoVentas } from "../motos/ventas-por-tipo.js";
import { rmDiasC } from "./motos-calidad.js";
import { showDetail } from "../../ui/detail.js";
import { csvExport } from "../../ui/list.js";
import { msIs, msOpt } from "../../ui/multi-select.js";

/* ===================== REPORTE MOTOS + ventas por tipo + responsable automático de infracciones ===================== */
const RM_TIPOS = [
  ["Alquiler", "#147645"],
  ["Damage Waiver", "#2463ce"],
  ["Horas extra", "#0b7a75"],
  ["Lavada", "#7b3fe4"],
  ["Combustible", "#955b00"],
  ["Daños", "#d3121b"],
  ["Multa", "#b04700"],
  ["Venta accesorio", "#555"],
  ["Otros", "#999"],
];

const rmTipo = (c) =>
  ({ "Depósito afectado": "Daños" })[c] ||
  (RM_TIPOS.some((t) => t[0] === c) ? c : "Otros");

const rmTot = (d) =>
  num(d.total) ||
  r2(num(d.cantidad || 1) * num(d.precio) * (1 + num(d.ivaPct) / 100));

function rmPartes(d) {
  const out = [];
  for (const p of ingParts(d, rmTot)) {
    let v = p.v;
    if (p.main && num(d.dwValor) > 0) {
      const dw = r2(num(d.dwValor) * (1 + num(d.ivaPct) / 100));
      out.push({ t: "Damage Waiver", v: dw });
      v = r2(v - dw);
    }
    out.push({ t: rmTipo(p.c), v });
  }
  return out;
}

let rmIngMoto = (P) =>
  (S.cache.ingresos || []).filter(
    (r) =>
      String(r.data.placa || "").toUpperCase() === P &&
      !["Venta moto", "Comisión venta moto"].includes(r.data.concepto),
  );

function rmStats(m, d1, d2) {
  const P = String(m.data.placa).toUpperCase();
  const td = today();
  const L = motoRentals(P);
  const past = L.filter((x) => x.f1 <= td && x.estado !== "Confirmada");
  const inP = past.filter((x) => x.f1 <= d2 && x.f2 >= d1);
  let occ = 0;
  for (const x of inP) {
    const a = x.f1 > d1 ? x.f1 : d1,
      b = x.f2 < d2 ? x.f2 : d2;
    if (b >= a) occ += Math.max(diffD(a, b), x.f1 === x.f2 ? 1 : 0);
  }
  const pd_ = Math.max(1, diffD(d1, d2) + 1);
  occ = Math.min(occ, pd_);
  const futuras = L.filter(
    (x) => x.estado === "Confirmada" && x.f1 >= td,
  ).length;
  const ings = rmIngMoto(P).filter(
    (r) => r.data.fecha >= d1 && r.data.fecha <= d2,
  );
  const byT = {};
  let tot = 0,
    diasC = 0;
  for (const r of ings) {
    for (const p of rmPartes(r.data)) {
      byT[p.t] = (byT[p.t] || 0) + p.v;
      tot += p.v;
    }
    if (r.data.concepto === "Alquiler")
      diasC +=
        typeof rmDiasC === "function" ? rmDiasC(r.data) : num(r.data.cantidad);
  }
  const last = past[0];
  const enCurso = past.some((x) => x.f2 >= td);
  const idle = enCurso
    ? 0
    : last
      ? Math.max(0, diffD(last.f2 < td ? last.f2 : td, td))
      : null;
  const diasTot = past.reduce((s, x) => s + x.dias, 0);
  return {
    m,
    P,
    alq: inP.length,
    occ,
    pct: Math.round((occ / pd_) * 100),
    diasC: r2(diasC),
    byT,
    tot: r2(tot),
    last,
    idle,
    enCurso,
    futuras,
    diasTot,
    totAlq: past.length,
    nIng: ings.length,
  };
}

function rmPeriodo(st) {
  const td = today();
  if (st.per === "mes") {
    const d1 = (st.ym || curYM()) + "-01";
    const x = pd(d1);
    x.setMonth(x.getMonth() + 1);
    x.setDate(0);
    return [d1, iso(x)];
  }
  if (st.per === "90") return [addD(td, -89), td];
  if (st.per === "ano") {
    const y = st.y || td.slice(0, 4);
    return [y + "-01-01", y + "-12-31"];
  }
  if (st.per === "rango") return [st.d1 || addD(td, -29), st.d2 || td];
  if (st.per === "todo") return ["2000-01-01", td];
  return [addD(td, -29), td];
}

let viewRepMotos = async function (el) {
  el.innerHTML = '<div class="spin"></div>';
  await Promise.all([
    load("motos"),
    loadMotos(),
    load("reservas").catch(() => []),
    load("ingresos").catch(() => []),
    lvl("contratos") >= 1 ? load("contratos").catch(() => []) : null,
  ]);
  const st =
    S.params.rmot ||
    (S.params.rmot = {
      per: "30",
      ord: "idle",
      q: "",
      est: "",
      ym: curYM(),
      y: String(new Date().getFullYear()),
    });
  const [d1, d2] = rmPeriodo(st);
  const td = today();
  const motos = bySede(S.cache.motos || []).filter(
    (m) =>
      !["Vendida", "Uso personal"].includes(m.data.estado) &&
      m.data.uso !== "Uso personal",
  );
  const R = motos.map((m) => rmStats(m, d1, d2));
  const sum = (f) => R.reduce((s, x) => s + f(x), 0);
  const disp = R.filter((x) => x.m.data.estado === "Disponible");
  const best = (arr, f) => arr.slice().sort((a, b) => f(b) - f(a))[0];
  const mAlq = best(R, (x) => x.alq),
    mDias = best(R, (x) => x.occ),
    mIng = best(R, (x) => x.tot),
    mIdle = disp
      .slice()
      .sort(
        (a, b) =>
          (b.idle === null ? 1e9 : b.idle) - (a.idle === null ? 1e9 : a.idle),
      )[0];
  const lbl =
    {
      30: T("Últimos 30 días", "Last 30 days"),
      mes: monthName(st.ym || curYM()),
      90: T("Últimos 90 días", "Last 90 days"),
      ano: st.y,
      rango: `${fd(d1)} – ${fd(d2)}`,
      todo: T("Todo el historial", "All time"),
    }[st.per] || "";
  const hl = (t, x, v, s, c) =>
    `<div class="card pad" style="border-top:4px solid ${c};cursor:${x ? "pointer" : "default"}" ${x ? `data-rmf="${x.P}"` : ""}><div class="small muted">${t}</div>${x ? `<div style="display:flex;align-items:center;gap:8px;margin:6px 0">${plateH(x.P)}<b class="small">${esc(((x.m.data.marca || "") + " " + (x.m.data.modelo || "")).trim())}</b></div><div style="font:800 22px var(--fd);color:${c}">${v}</div><div class="small muted">${s}</div>` : '<div class="muted">—</div>'}</div>`;
  const tipos = RM_TIPOS.filter(([t]) => R.some((x) => x.byT[t]));
  const q = norm(st.q);
  let rows = R.filter(
    (x) =>
      (!q ||
        norm([x.P, x.m.data.marca, x.m.data.modelo].join(" ")).includes(q)) &&
      msIs(st.est, x.m.data.estado || "") &&
      (!st.kf ||
        st.kf === "dias" ||
        st.kf === "diasc" ||
        (st.kf === "alq" && x.alq > 0) ||
        (st.kf === "ing" && x.tot > 0) ||
        (st.kf === "sin" && x.alq === 0)),
  );
  const ords = {
    idle: (a, b) =>
      (b.idle === null ? 1e9 : b.idle) - (a.idle === null ? 1e9 : a.idle),
    alq: (a, b) => b.alq - a.alq || b.occ - a.occ,
    dias: (a, b) => b.occ - a.occ,
    diasc: (a, b) => b.diasC - a.diasC,
    ing: (a, b) => b.tot - a.tot,
    menos: (a, b) => a.alq - b.alq || a.occ - b.occ,
    tot: (a, b) => b.diasTot - a.diasTot,
  };
  rows.sort(ords[st.ord] || ords.idle);
  const now = pd(td);
  const months = [...Array(12)].map((_, i) =>
    iso(new Date(now.getFullYear(), now.getMonth() - 11 + i, 1)).slice(0, 7),
  );
  const cnt = {};
  for (const x of R)
    for (const r of motoRentals(x.P))
      if (r.estado !== "Confirmada") {
        const k = String(r.f1).slice(0, 7);
        cnt[k] = (cnt[k] || 0) + 1;
      }
  const mxM = Math.max(1, ...months.map((k) => cnt[k] || 0));
  const ests = [
    ...new Set(motos.map((m) => m.data.estado).filter(Boolean)),
  ].sort();
  let h = `<div class="ctw"><div class="hero"><h2>${T("Reporte de motos", "Fleet report")}</h2><p>${T("Rotación, tiempo alquilado, días cobrados e ingresos por tipo de cada moto, calculados desde Reservas, contratos y Ventas e ingresos.", "Rotation, rental time and income per bike.")}</p><div class="hact"><span class="small" style="color:#c9c9cf;align-self:center">${T("Periodo", "Period")}: <b style="color:#fff">${esc(lbl)}</b> · ${fd(d1)} – ${fd(d2)}</span></div></div>
   <div class="toolbar" style="flex-wrap:wrap"><div class="seg">${[
     ["30", T("30 días", "30 days")],
     ["mes", T("Mes", "Month")],
     ["90", T("90 días", "90 days")],
     ["ano", T("Año", "Year")],
     ["rango", T("Rango", "Range")],
     ["todo", T("Todo", "All")],
   ]
     .map(
       ([k, l]) =>
         `<button data-rmp="${k}" class="${st.per === k ? "on" : ""}">${l}</button>`,
     )
     .join(
       "",
     )}</div>${st.per === "mes" ? `<input type="month" data-rmym value="${st.ym}">` : ""}${
     st.per === "ano"
       ? `<select data-rmy>${[0, 1, 2, 3]
           .map((i) => String(new Date().getFullYear() - i))
           .map((y) => `<option ${st.y === y ? "selected" : ""}>${y}</option>`)
           .join("")}</select>`
       : ""
   }${st.per === "rango" ? `<input type="date" data-rmd1 value="${st.d1 || d1}"><span class="muted small">→</span><input type="date" data-rmd2 value="${st.d2 || d2}">` : ""}<div class="sp"></div><button class="btn sm" data-rmmat>${T("Matriz mensual", "Monthly matrix")}</button><button class="btn sm" data-rmcsv>${ic("dl", 15)} CSV</button></div>
   <div class="kp">${[
     [T("Motos activas", "Active bikes"), R.length, "#0b0b0b"],
     [
       T("Alquileres en el periodo", "Rentals in period"),
       sum((x) => x.alq),
       "#147645",
     ],
     [T("Días alquilados", "Days rented"), fmtN(sum((x) => x.occ)), "#2463ce"],
     [
       T("Días cobrados", "Days charged"),
       fmtN(r2(sum((x) => x.diasC))),
       "#0b7a75",
     ],
     [
       T("Ingresos de las motos", "Bike income"),
       money(sum((x) => x.tot)),
       "#147645",
     ],
     [
       T("Sin movimiento", "No movement"),
       R.filter((x) => !x.alq).length,
       "#d3121b",
     ],
   ]
     .map(
       ([l, n, c]) =>
         `<div><div class="n" style="color:${c};font-size:${String(n).length > 9 ? "18px" : "24px"}">${n}</div><div class="l"><span class="dot" style="background:${c}"></span>${l}</div></div>`,
     )
     .join("")}</div>
   <div class="grid g4" style="gap:10px;margin-bottom:10px">${hl(T("Más alquilada en el periodo", "Most rented"), mAlq && mAlq.alq ? mAlq : null, mAlq ? `${mAlq.alq} ${T("alquileres", "rentals")}` : "", mAlq ? `${mAlq.pct}% ${T("de ocupación", "occupancy")}` : "", "#147645")}${hl(T("Más días alquilada", "Most days rented"), mDias && mDias.occ ? mDias : null, mDias ? `${fmtN(mDias.occ)} ${T("días", "days")}` : "", mDias ? `${mDias.alq} ${T("alquileres", "rentals")}` : "", "#2463ce")}${hl(T("Mayores ingresos", "Top income"), mIng && mIng.tot ? mIng : null, mIng ? money(mIng.tot) : "", mIng ? `${mIng.nIng} ${T("registros de venta", "sales records")}` : "", "#0b7a75")}${hl(T("Más tiempo sin alquilar (disponible)", "Longest idle (available)"), mIdle || null, mIdle ? (mIdle.idle === null ? T("Nunca alquilada", "Never rented") : `${mIdle.idle} ${T("días", "days")}`) : "", mIdle && mIdle.last ? T("Último alquiler", "Last rental") + " " + fd(mIdle.last.f1) : "", "#d3121b")}</div>
   <div class="card pad" style="margin-bottom:10px"><div class="small b" style="margin-bottom:6px">${T("Alquileres por mes · toda la flota (últimos 12 meses)", "Rentals per month (last 12 months)")}</div><div style="display:flex;align-items:flex-end;gap:5px;height:110px">${months
     .map((k) => {
       const n = cnt[k] || 0;
       return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:2px" title="${esc(monthName(k))}: ${n}"><span class="small">${n || ""}</span><div style="width:100%;background:#0b0b0b;border-radius:3px 3px 0 0;height:${(n / mxM) * 80}px;min-height:${n ? 2 : 0}px"></div><span class="small muted">${esc(monthName(k).slice(0, 3))}</span></div>`;
     })
     .join("")}</div></div>
   <div class="toolbar" style="flex-wrap:wrap"><div class="search">${ic("search")}<input data-rmq placeholder="${T("Placa, marca o modelo…", "Plate, make, model…")}" value="${esc(st.q)}"></div><select data-rmest><option value="">${T("Todos los estados", "All statuses")}</option>${msOpt(st.est)}${ests.map((e) => `<option ${st.est === e ? "selected" : ""} value="${esc(e)}">${esc(tr(e))}</option>`).join("")}</select><select data-rmord>${[
     ["idle", T("Más tiempo sin alquilar", "Longest idle")],
     ["alq", T("Más alquiladas", "Most rented")],
     ["menos", T("Menos alquiladas", "Least rented")],
     ["dias", T("Más días alquiladas", "Most days rented")],
     ["diasc", T("Más días cobrados", "Most days charged")],
     ["ing", T("Mayores ingresos", "Top income")],
     ["tot", T("Más días alquilada (histórico)", "Most days (all time)")],
   ]
     .map(
       ([k, l]) =>
         `<option value="${k}" ${st.ord === k ? "selected" : ""}>${T("Orden", "Sort")}: ${l}</option>`,
     )
     .join(
       "",
     )}</select><div class="sp"></div><span class="small muted">${rows.length} ${T("motos", "bikes")}</span></div>
   <div class="tbl-wrap"><table class="tbl" style="font-size:12.5px"><thead><tr><th>${T("Moto", "Bike")}</th><th>${T("Estado", "Status")}</th><th>${T("Último alquiler", "Last rental")}</th><th class="num">${T("Días sin alquilar", "Idle days")}</th><th class="num">${T("Alquileres", "Rentals")}</th><th class="num">${T("Días alquilada", "Days rented")}</th><th class="num">${T("Ocupación", "Occupancy")}</th><th class="num">${T("Días cobrados", "Days charged")}</th>${tipos.map(([t]) => `<th class="num">${esc(tr(t))}</th>`).join("")}<th class="num">${T("Total ingresos", "Total income")}</th><th class="num" title="${T("Días alquilada en toda su historia", "All-time days rented")}">${T("Días hist.", "All-time days")}</th></tr></thead><tbody>${rows
     .map(
       (x) =>
         `<tr data-rmf="${x.P}" style="cursor:pointer"><td>${plateH(x.P)}<div class="small muted">${esc(((x.m.data.marca || "") + " " + (x.m.data.modelo || "")).trim())}</div></td><td><span class="pill ${x.m.data.estado === "Disponible" ? "green" : ["Accidentada", "Dañada"].includes(x.m.data.estado) ? "red" : ""}">${esc(tr(x.m.data.estado || "—"))}</span>${x.enCurso ? ` <span class="pill blue">${T("En alquiler", "On rent")}</span>` : ""}</td><td class="nw">${
           x.last
             ? `${fd(x.last.f1)}<div class="small muted">${esc(
                 String(x.last.cliente || "")
                   .split(" ")
                   .slice(0, 2)
                   .join(" "),
               )}</div>`
             : `<span class="muted">${T("Nunca", "Never")}</span>`
         }</td><td class="num b ${x.idle !== null && x.idle > 30 ? "r" : ""}">${x.enCurso ? "0" : x.idle === null ? "—" : fmtN(x.idle)}</td><td class="num b">${x.alq}</td><td class="num">${fmtN(x.occ)}</td><td class="num"><div>${x.pct}%</div><div style="height:4px;background:#eee;border-radius:2px;min-width:50px"><div style="height:4px;width:${x.pct}%;background:${x.pct >= 60 ? "#147645" : x.pct >= 30 ? "#955b00" : "#d3121b"};border-radius:2px"></div></div></td><td class="num">${fmtN(x.diasC)}</td>${tipos.map(([t, c]) => `<td class="num">${x.byT[t] ? `<button type="button" class="lk" data-rmv="${x.P}|${esc(t)}" style="color:${c};font-weight:600">${money(x.byT[t])}</button>` : '<span class="muted">—</span>'}</td>`).join("")}<td class="num b">${x.tot ? `<button type="button" class="lk" data-rmv="${x.P}|" style="color:inherit">${money(x.tot)}</button>` : "—"}</td><td class="num">${fmtN(x.diasTot)}</td></tr>`,
     )
     .join(
       "",
     )}</tbody><tfoot><tr><td colspan="4">${T("Totales", "Totals")}</td><td class="num">${rows.reduce((s, x) => s + x.alq, 0)}</td><td class="num">${fmtN(rows.reduce((s, x) => s + x.occ, 0))}</td><td></td><td class="num">${fmtN(r2(rows.reduce((s, x) => s + x.diasC, 0)))}</td>${tipos.map(([t]) => `<td class="num">${money(rows.reduce((s, x) => s + (x.byT[t] || 0), 0))}</td>`).join("")}<td class="num">${money(rows.reduce((s, x) => s + x.tot, 0))}</td><td></td></tr></tfoot></table></div>
   <div class="small muted" style="margin-top:8px">${T("Alquileres y días: Reservas, ocupaciones de alquiler directo y contratos (cada alquiler se cuenta una vez). Ingresos y días cobrados: Ventas e ingresos, separados por tipo (incluye conceptos adicionales y Damage Waiver). Toca un valor para ver las ventas que lo componen, o la moto para abrir su hoja de vida.", "Sources: bookings, contracts and sales.")}</div></div>`;
  el.innerHTML = h;
  const re = () => viewRepMotos(el);
  const qi = $("[data-rmq]", el);
  qi.oninput = debounce(() => {
    st.q = qi.value;
    re().then(() => {
      const n = $("[data-rmq]", el);
      n.focus();
      n.setSelectionRange(n.value.length, n.value.length);
    });
  }, 300);
  el.onchange = (e) => {
    const t = e.target;
    if (t.matches("[data-rmym]")) st.ym = t.value || curYM();
    else if (t.matches("[data-rmy]")) st.y = t.value;
    else if (t.matches("[data-rmd1]")) st.d1 = t.value;
    else if (t.matches("[data-rmd2]")) st.d2 = t.value;
    else if (t.matches("[data-rmest]")) st.est = t.value;
    else if (t.matches("[data-rmord]")) st.ord = t.value;
    else return;
    re();
  };
  el.onclick = (e) => {
    const q2 = (s) => e.target.closest(s);
    const p = q2("[data-rmp]");
    if (p) {
      st.per = p.dataset.rmp;
      return re();
    }
    const v = q2("[data-rmv]");
    if (v) {
      e.stopPropagation();
      const [pl, t] = v.dataset.rmv.split("|");
      return motoVentas(pl, t, d1, d2);
    }
    if (q2("[data-rmmat]")) return motosMatriz(motos);
    if (q2("[data-rmcsv]"))
      return csvExport(
        "reporte_motos",
        [
          { k: "_p", l: ["Placa", "Plate"], csv: (x) => x.P },
          {
            k: "_m",
            l: ["Moto", "Bike"],
            csv: (x) =>
              ((x.m.data.marca || "") + " " + (x.m.data.modelo || "")).trim(),
          },
          {
            k: "_e",
            l: ["Estado", "Status"],
            csv: (x) => x.m.data.estado,
          },
          {
            k: "_u",
            l: ["Último alquiler", "Last rental"],
            csv: (x) => (x.last ? x.last.f1 : ""),
          },
          {
            k: "_i",
            l: ["Días sin alquilar", "Idle days"],
            csv: (x) => (x.enCurso ? 0 : x.idle === null ? "" : x.idle),
          },
          { k: "_a", l: ["Alquileres", "Rentals"], csv: (x) => x.alq },
          {
            k: "_o",
            l: ["Días alquilada", "Days rented"],
            csv: (x) => x.occ,
          },
          {
            k: "_pc",
            l: ["Ocupación %", "Occupancy %"],
            csv: (x) => x.pct,
          },
          {
            k: "_dc",
            l: ["Días cobrados", "Days charged"],
            csv: (x) => x.diasC,
          },
          ...RM_TIPOS.map(([t]) => ({
            k: "_t" + t,
            l: [t, t],
            csv: (x) => x.byT[t] || 0,
          })),
          {
            k: "_tt",
            l: ["Total ingresos", "Total income"],
            csv: (x) => x.tot,
          },
          {
            k: "_h",
            l: ["Días alquilada histórico", "All-time days"],
            csv: (x) => x.diasTot,
          },
        ],
        rows.map((x) => Object.assign({ data: {} }, x)),
      );
    const f = q2("[data-rmf]");
    if (f) {
      const r = (S.cache.motos || []).find(
        (x) => String(x.data.placa).toUpperCase() === f.dataset.rmf,
      );
      if (r) showDetail("motos", r);
    }
  };
};

/* Permite que otro módulo envuelva rmIngMoto; quien lo importa ve siempre la versión vigente. */
function setRmIngMoto(fn) {
  rmIngMoto = fn;
}

/* Permite que otro módulo envuelva viewRepMotos; quien lo importa ve siempre la versión vigente. */
function setViewRepMotos(fn) {
  viewRepMotos = fn;
}

export {
  RM_TIPOS,
  rmTipo,
  rmTot,
  rmPartes,
  rmIngMoto,
  rmStats,
  rmPeriodo,
  viewRepMotos,
  setRmIngMoto,
  setViewRepMotos,
};
