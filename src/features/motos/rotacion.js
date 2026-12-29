import { T } from "../../core/i18n.js";
import {
  addD,
  curYM,
  diffD,
  esc,
  fd,
  iso,
  monthName,
  pd,
  plateH,
  today,
} from "../../core/utils.js";
import { indiceAlquileres, motoRentals } from "./alquileres.js";
import { modal } from "../../ui/modal.js";

/* ---- Informe de rotación (cantidades, no valores) ---- */
function motosRotacion(motos, st) {
  const td = today();
  const per = st.rper || "mes";
  let d1, d2;
  if (per === "mes") {
    d1 = (st.rym || curYM()) + "-01";
    const x = pd(d1);
    x.setMonth(x.getMonth() + 1);
    x.setDate(0);
    d2 = iso(x);
  } else if (per === "90") {
    d1 = addD(td, -89);
    d2 = td;
  } else if (per === "ano") {
    d1 = (st.ry || td.slice(0, 4)) + "-01-01";
    d2 = (st.ry || td.slice(0, 4)) + "-12-31";
  } else {
    d1 = addD(td, -29);
    d2 = td;
  }
  const totDias = Math.max(1, diffD(d1, d2) + 1);
  const act = motos.filter(
    (m) =>
      !["Vendida", "Uso personal"].includes(m.data.estado) &&
      m.data.uso !== "Uso personal",
  );
  const indice = indiceAlquileres();
  const rows = act.map((m) => {
    const P = String(m.data.placa).toUpperCase();
    const L = motoRentals(P, indice);
    const inP = L.filter((x) => x.f1 <= d2 && x.f2 >= d1);
    const alq = inP.filter(
        (x) => x.f1 <= td && x.estado !== "Confirmada",
      ).length,
      res = inP.filter((x) => x.estado === "Confirmada").length;
    let occ = 0;
    for (const x of inP) {
      const a = x.f1 > d1 ? x.f1 : d1,
        b = x.f2 < d2 ? x.f2 : d2;
      occ += Math.max(0, diffD(a, b) + (b >= a ? 1 : 0));
    }
    occ = Math.min(occ, totDias);
    const salidas = L.filter((x) => x.f1 <= td && x.estado !== "Confirmada");
    const last = salidas[0];
    const enCurso = L.some(
      (x) => x.f1 <= td && x.f2 >= td && x.estado !== "Confirmada",
    );
    const idle = enCurso
      ? 0
      : last
        ? Math.max(0, diffD(last.f2 < td ? last.f2 : td, td))
        : null;
    return {
      m,
      P,
      alq,
      res,
      n: alq + res,
      occ,
      pct: Math.round((occ / totDias) * 100),
      last,
      idle,
      enCurso,
      total: salidas.length,
    };
  });
  return { rows, d1, d2, totDias };
}

function motosRepHtml(motos, st) {
  if (st.rclose)
    return `<div class="card pad" style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:center"><b>${T("Informe de rotación de la flota", "Fleet rotation report")}</b><button class="btn sm" data-rtog>${T("Mostrar", "Show")}</button></div>`;
  const R = motosRotacion(motos, st);
  const rows = R.rows;
  const disp = rows.filter((x) => x.m.data.estado === "Disponible");
  const top = rows
      .slice()
      .sort((a, b) => b.n - a.n || b.occ - a.occ)
      .slice(0, 8),
    low = disp
      .slice()
      .sort((a, b) => a.n - b.n || a.occ - b.occ)
      .slice(0, 8),
    idle = disp
      .filter((x) => x.idle !== null || x.total === 0)
      .sort(
        (a, b) =>
          (b.idle === null ? 99999 : b.idle) -
          (a.idle === null ? 99999 : a.idle),
      )
      .slice(0, 8);
  const totN = rows.reduce((s, x) => s + x.n, 0),
    sinMov = rows.filter((x) => x.n === 0).length,
    ocP = rows.length
      ? Math.round(rows.reduce((s, x) => s + x.pct, 0) / rows.length)
      : 0,
    enC = rows.filter((x) => x.enCurso).length;
  const mx = Math.max(1, ...top.map((x) => x.n));
  const item = (x, v, sub, c) =>
    `<div style="display:flex;align-items:center;gap:8px;margin:6px 0;cursor:pointer" data-rpl="${x.P}">${plateH(x.P)}<div style="flex:1;min-width:0"><div class="small" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(((x.m.data.marca || "") + " " + (x.m.data.modelo || "")).trim())}</div>${c ? `<div style="height:5px;background:#eee;border-radius:3px"><div style="height:5px;border-radius:3px;background:${c};width:${Math.min(100, v)}%"></div></div>` : ""}</div><b class="small nw">${sub}</b></div>`;
  // tendencia mensual (12 meses)
  const now = pd(today());
  const months = [...Array(12)].map((_, i) => {
    const x = new Date(now.getFullYear(), now.getMonth() - 11 + i, 1);
    return iso(x).slice(0, 7);
  });
  const cnt = {};
  const indice = indiceAlquileres();
  for (const x of rows)
    for (const r of motoRentals(x.P, indice))
      if (r.estado !== "Confirmada") {
        const k = String(r.f1).slice(0, 7);
        cnt[k] = (cnt[k] || 0) + 1;
      }
  const mxM = Math.max(1, ...months.map((k) => cnt[k] || 0));
  const lbl =
    st.rper === "mes"
      ? monthName(st.rym || curYM())
      : st.rper === "90"
        ? T("Últimos 90 días", "Last 90 days")
        : st.rper === "ano"
          ? st.ry || today().slice(0, 4)
          : T("Últimos 30 días", "Last 30 days");
  return `<div class="card pad" style="margin-bottom:10px">
   <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px"><div><h3 style="margin:0">${T("Informe de rotación de la flota", "Fleet rotation report")}</h3><div class="small muted">${T("Cantidad de alquileres y reservas por moto (no valores) · ", "Rentals and bookings count per bike · ")}${esc(lbl)} · ${fd(R.d1)} – ${fd(R.d2)}</div></div>
    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><div class="seg">${[
      ["30", T("30 días", "30 days")],
      ["mes", T("Mes", "Month")],
      ["90", T("90 días", "90 days")],
      ["ano", T("Año", "Year")],
    ]
      .map(
        ([k, l]) =>
          `<button data-rper="${k}" class="${(st.rper || "30") === k ? "on" : ""}">${l}</button>`,
      )
      .join(
        "",
      )}</div>${st.rper === "mes" ? `<input type="month" data-rym value="${st.rym || curYM()}">` : ""}${
      st.rper === "ano"
        ? `<select data-ry>${[0, 1, 2]
            .map((i) => String(new Date().getFullYear() - i))
            .map(
              (y) =>
                `<option ${(st.ry || String(new Date().getFullYear())) === y ? "selected" : ""}>${y}</option>`,
            )
            .join("")}</select>`
        : ""
    }<button class="btn sm" data-rmat>${T("Matriz mensual", "Monthly matrix")}</button><button class="btn sm ghost" data-rtog>${T("Ocultar", "Hide")}</button></div></div><div class="small muted" style="margin:-4px 0 8px">${T("En cada moto: cantidad de alquileres y reservas · % de días ocupada en el periodo", "Per bike: rentals & bookings count · % of days occupied")}</div>
   <div class="grid g4" style="margin-bottom:10px"><div class="card kpi"><div class="l">${T("Alquileres y reservas", "Rentals & bookings")}</div><div class="v">${totN}</div><div class="s">${rows.length} ${T("motos activas", "active bikes")}</div></div><div class="card kpi"><div class="l">${T("Ocupación promedio", "Avg occupancy")}</div><div class="v">${ocP}%</div><div class="s">${T("días ocupada / días del periodo", "days occupied / period days")}</div></div><div class="card kpi"><div class="l">${T("En alquiler hoy", "On rent today")}</div><div class="v" style="color:var(--green)">${enC}</div></div><div class="card kpi ${sinMov ? "hot" : ""}"><div class="l">${T("Sin movimiento en el periodo", "No movement")}</div><div class="v">${sinMov}</div><div class="s">${T("motos sin alquiler ni reserva", "bikes with no rental")}</div></div></div>
   <div class="grid g3" style="gap:10px;align-items:start"><div><div class="small b" style="margin-bottom:4px">${T("Más alquiladas", "Most rented")}</div>${top.map((x) => item(x, (x.n / mx) * 100, `${x.n} · ${x.pct}%`, "#147645")).join("") || '<p class="muted small">—</p>'}</div>
    <div><div class="small b" style="margin-bottom:4px">${T("Menos alquiladas (disponibles)", "Least rented (available)")}</div>${low.map((x) => item(x, x.pct, `${x.n} · ${x.pct}%`, "#955b00")).join("") || '<p class="muted small">—</p>'}</div>
    <div><div class="small b" style="margin-bottom:4px">${T("Más tiempo sin salir", "Longest idle")}</div>${idle.map((x) => item(x, 0, x.idle === null ? T("nunca ha salido", "never rented") : `${x.idle} ${T("días", "days")}`, "")).join("") || '<p class="muted small">—</p>'}</div></div>
   <div style="margin-top:14px"><div class="small b" style="margin-bottom:6px">${T("Alquileres por mes (toda la flota, últimos 12 meses)", "Rentals per month (whole fleet, last 12 months)")}</div><div style="display:flex;align-items:flex-end;gap:5px;height:110px">${months
     .map((k) => {
       const n = cnt[k] || 0;
       return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:2px" title="${esc(monthName(k))}: ${n}"><span class="small">${n || ""}</span><div style="width:100%;background:#0b0b0b;border-radius:3px 3px 0 0;height:${(n / mxM) * 80}px;min-height:${n ? 2 : 0}px"></div><span class="small muted">${esc(monthName(k).slice(0, 3))}</span></div>`;
     })
     .join("")}</div></div></div>`;
}

function motosMatriz(motos) {
  const now = pd(today());
  const months = [...Array(6)].map((_, i) =>
    iso(new Date(now.getFullYear(), now.getMonth() - 5 + i, 1)).slice(0, 7),
  );
  const act = motos.filter((m) => !["Vendida"].includes(m.data.estado));
  const indice = indiceAlquileres();
  const R = act
    .map((m) => {
      const P = String(m.data.placa).toUpperCase();
      const L = motoRentals(P, indice).filter((x) => x.estado !== "Confirmada");
      const c = months.map(
        (k) => L.filter((x) => String(x.f1).startsWith(k)).length,
      );
      return { m, P, c, t: c.reduce((a, b) => a + b, 0) };
    })
    .sort((a, b) => b.t - a.t);
  const mx = Math.max(1, ...R.flatMap((x) => x.c));
  const mo = modal(
    T("Matriz mensual de alquileres por moto", "Monthly rentals per bike"),
    `<p class="small muted" style="margin-top:0">${T("Cantidad de alquileres iniciados cada mes (últimos 6 meses). Más oscuro = más alquileres.", "Rentals started per month.")}</p><div class="tbl-wrap"><table class="tbl" style="font-size:12.5px"><thead><tr><th>${T("Moto", "Bike")}</th>${months.map((k) => `<th class="num">${esc(monthName(k).slice(0, 3))}</th>`).join("")}<th class="num">${T("Total", "Total")}</th></tr></thead><tbody>${R.map((x) => `<tr><td>${plateH(x.P)} <span class="small muted">${esc(x.m.data.modelo || "")}</span></td>${x.c.map((v) => `<td class="num" style="background:rgba(26,155,90,${v ? 0.12 + (0.7 * v) / mx : 0});${v / mx > 0.6 ? "color:#fff;" : ""}font-weight:${v ? 700 : 400}">${v || "·"}</td>`).join("")}<td class="num b">${x.t}</td></tr>`).join("")}</tbody></table></div>`,
    { size: "lg" },
  );
  mo.querySelector(".modal").style.maxWidth = "1000px";
  return mo;
}

export { motosRotacion, motosRepHtml, motosMatriz };
