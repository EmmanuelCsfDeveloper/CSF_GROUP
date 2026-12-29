import { bySede, delRec, load, loadMotos, loadStaff } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { LS } from "../../core/storage.js";
import {
  $,
  addD,
  curYM,
  debounce,
  esc,
  fd,
  fdl,
  fmtN,
  iso,
  money,
  monthName,
  norm,
  num,
  plateH,
  r2,
  sedeN,
  toast,
  today,
} from "../../core/utils.js";
import { ingMeses, ingWeekCard, ingWeekModal } from "./analisis-semanal.js";
import {
  ingBoldDesc,
  ingBoldOn,
  ingBoldParts,
  ingIsRB,
  ingNeto,
  ingRBStored,
} from "./bold-software.js";
import { adicLines, ingParts } from "./conceptos-multiples.js";
import { ingBoldCert } from "./conciliacion-bold.js";
import { dwCard } from "./damage-waiver.js";
import { ingImport } from "./importador.js";
import { iEmp, iEmpCur, lvlEmpI } from "./por-empresa.js";
import { ingBulk, ingReport } from "./reporte.js";
import { ingSwNetCard } from "./resumen-software.js";
import {
  ingCuenta,
  ingCuentaCard,
  ingIsUS,
  ingUSD,
  usdTxt,
} from "./ventas-usd.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { ponerGraficas, ranking } from "../../ui/graficas.js";
import { csvExport } from "../../ui/list.js";
import { confirmBox } from "../../ui/modal.js";
import { msIs, msOpt } from "../../ui/multi-select.js";
import { activarPaginador, paginar } from "../../ui/paginacion.js";

/* ================= VENTAS E INGRESOS ================= */
/* Las gráficas empujan la lista hacia abajo: se pueden plegar y se recuerda la elección.
   En celular arrancan plegadas. */
const LS_ANALISIS = "csf_ing_analisis";
const analisisAbierto = () => {
  const v = LS.getItem(LS_ANALISIS);
  return v ? v === "1" : window.innerWidth > 640;
};

async function viewIngresos(el) {
  el.innerHTML = '<div class="spin"></div>';
  await Promise.all([load("ingresos"), loadMotos(), loadStaff()]);
  const st =
    S.params.ig ||
    (S.params.ig = {
      ym: curYM(),
      q: "",
      con: "",
      pago: "",
      ven: "",
      sort: "fd",
      sel: [],
    });
  st.sel = st.sel || [];
  const all = bySede(
    (S.cache.ingresos || []).filter(
      (r) => typeof iEmp !== "function" || iEmp(r.data) === iEmpCur(),
    ),
  );
  const SWv =
    typeof iEmpCur === "function" &&
    iEmpCur() === "CSF Software" &&
    typeof ingNeto === "function";
  const NETv = typeof ingNeto === "function";
  const sup = isSuper();
  const can2 = lvl("ingresos") >= 2;
  const tot = (d) =>
    num(d.total) ||
    r2(num(d.cantidad || 1) * num(d.precio) * (1 + num(d.ivaPct) / 100));
  const pre = (d) => num(d.sinIva) || r2(num(d.cantidad || 1) * num(d.precio));
  const months = [
    ...new Set(
      all
        .map((r) => String(r.data.fecha || "").slice(0, 7))
        .filter((x) => /^\d{4}-\d{2}$/.test(x)),
    ),
  ]
    .sort()
    .reverse();
  if (!months.includes(curYM())) months.unshift(curYM());
  const years = [...new Set(months.map((m) => m.slice(0, 4)))];
  const inPer = (r, p) => {
    const f = String(r.data.fecha || "");
    return !p
      ? true
      : p.startsWith("D:")
        ? f === p.slice(2)
        : p.startsWith("Y:")
          ? f.startsWith(p.slice(2))
          : f.startsWith(p);
  };
  const isDay = String(st.ym).startsWith("D:");
  const dDay = isDay ? st.ym.slice(2) : "";
  const per = all.filter((r) => inPer(r, st.ym));
  const prevYM = isDay
    ? "D:" + addD(dDay, -1)
    : st.ym && !st.ym.startsWith("Y:")
      ? (() => {
          const [y, m] = st.ym.split("-").map(Number);
          const d = new Date(y, m - 2, 1);
          return iso(d).slice(0, 7);
        })()
      : "";
  const prev = prevYM ? all.filter((r) => inPer(r, prevYM)) : [];
  const q = norm(st.q);
  const pasa = (r) => {
    const d = r.data;
    if (SWv && st.cta && ingCuenta(d) !== st.cta) return false;
    if (
      st.con &&
      !(
        msIs(st.con, d.concepto) ||
        (d.adic || []).some((a) => msIs(st.con, a.concepto))
      )
    )
      return false;
    if (!msIs(st.pago, d.pago || "—")) return false;
    if (
      st.ven &&
      !String(st.ven)
        .split("||")
        .some((v) => norm(v) === norm(d.vendedor))
    )
      return false;
    if (
      q &&
      !norm(
        [
          d.cliente,
          d.doc,
          d.placa,
          d.ref,
          d.idVenta,
          d.concepto,
          d.vendedor,
          d.obs,
        ].join(" "),
      ).includes(q)
    )
      return false;
    return true;
  };
  let rows = per.filter(pasa);
  const conOn = !!st.con,
    anyF = !!(st.con || st.pago || st.ven || q || (SWv && st.cta));
  const ingPartsSI = (d) => {
    const L = adicLines(d),
      aS = L.reduce((s, x) => s + x.sinIva, 0),
      aT = L.reduce((s, x) => s + x.total, 0);
    return [{ c: d.concepto, si: r2(pre(d) - aS), t: r2(tot(d) - aT) }].concat(
      L.map((x) => ({ c: x.concepto, si: x.sinIva, t: x.total })),
    );
  };
  const fT = (d) =>
      conOn
        ? r2(
            ingPartsSI(d)
              .filter((p) => msIs(st.con, p.c))
              .reduce((s, p) => s + p.t, 0),
          )
        : tot(d),
    fP = (d) =>
      conOn
        ? r2(
            ingPartsSI(d)
              .filter((p) => msIs(st.con, p.c))
              .reduce((s, p) => s + p.si, 0),
          )
        : pre(d);
  if (conOn)
    rows = rows.filter((r) => Math.abs(fT(r.data)) > 0.5 || !tot(r.data));
  const sorts = {
    fd: (a, b) =>
      String(b.data.fecha).localeCompare(String(a.data.fecha)) ||
      String(b.created_at).localeCompare(String(a.created_at)),
    fa: (a, b) => String(a.data.fecha).localeCompare(String(b.data.fecha)),
    td: (a, b) => tot(b.data) - tot(a.data),
    cl: (a, b) =>
      String(a.data.cliente || "").localeCompare(b.data.cliente || ""),
    pl: (a, b) =>
      String(a.data.placa || "~").localeCompare(b.data.placa || "~"),
  };
  rows.sort(sorts[st.sort] || sorts.fd);
  st.sel = st.sel.filter((id) => rows.some((r) => r.id === id));
  const sT = rows.reduce((s, r) => s + fT(r.data), 0),
    sP = rows.reduce((s, r) => s + fP(r.data), 0),
    pT = prev.reduce((s, r) => s + tot(r.data), 0);
  const delta = pT
    ? Math.round(
        ((per.reduce((s, r) => s + tot(r.data), 0) - pT) / pT) * 1000,
      ) / 10
    : null;
  const group = (arr, f) => {
    const m = {};
    for (const r of arr) {
      const k = f(r) || "—";
      m[k] = m[k] || { n: 0, v: 0 };
      m[k].n++;
      m[k].v += tot(r.data);
    }
    return Object.entries(m).sort((a, b) => b[1].v - a[1].v);
  };
  const cons = [
      ...new Set(all.map((r) => r.data.concepto).filter(Boolean)),
    ].sort(),
    pagos = [...new Set(all.map((r) => r.data.pago || "—"))].sort(),
    vens = [
      ...new Set(
        per.map((r) => (r.data.vendedor || "").trim()).filter(Boolean),
      ),
    ].sort();
  const accM = isDay
    ? all
        .filter((r) => {
          const f = String(r.data.fecha || "");
          return f.startsWith(dDay.slice(0, 7)) && f <= dDay;
        })
        .reduce((s, r) => s + tot(r.data), 0)
    : 0;
  const perLabel = isDay
    ? (dDay === today() ? T("Hoy", "Today") + " · " : "") + fdl(dDay)
    : !st.ym
      ? T("Todo el historial", "All time")
      : st.ym.startsWith("Y:")
        ? T("Año ", "Year ") + st.ym.slice(2)
        : monthName(st.ym);
  let h = `<div class="toolbar" style="margin-bottom:10px"><div class="seg"><button data-pv="hoy" class="${isDay && dDay === today() ? "on" : ""}">${T("Hoy", "Today")}</button><button data-pv="dia" class="${isDay && dDay !== today() ? "on" : ""}">${T("Por día", "By day")}</button><button data-pv="mes" class="${!isDay ? "on" : ""}">${T("Por mes (acumulado)", "By month (total)")}</button></div>${isDay ? `<button class="btn sm" data-dshift="-1">‹</button><input type="date" data-dday value="${dDay}" max="${today()}" style="font-weight:700"><button class="btn sm" data-dshift="1" ${dDay >= today() ? "disabled" : ""}>›</button>` : ""}<span data-mtools style="display:${isDay ? "none" : "contents"}"><button class="btn sm" data-pm title="${T("Mes anterior", "Previous month")}" ${!st.ym || st.ym.startsWith("Y:") ? "disabled" : ""}>‹</button><select data-ym style="font-weight:700;min-width:190px"><option value="">${T("Todo el historial", "All time")}</option>${years.map((y) => `<option value="Y:${y}" ${st.ym === "Y:" + y ? "selected" : ""}>${T("Año completo ", "Full year ")}${y}</option>`).join("")}${months.map((m) => `<option value="${m}" ${st.ym === m ? "selected" : ""}>${esc(monthName(m))} (${all.filter((r) => String(r.data.fecha).startsWith(m)).length})</option>`).join("")}</select><button class="btn sm" data-nm title="${T("Mes siguiente", "Next month")}" ${!st.ym || st.ym.startsWith("Y:") || st.ym >= curYM() ? "disabled" : ""}>›</button></span>${SWv && typeof ingCuenta === "function" ? `<div class="seg" title="${T("Cuenta donde se recibe el dinero", "Collection account")}"><button data-cta="" class="${!st.cta ? "on" : ""}">${T("Todas las cuentas", "All accounts")}</button><button data-cta="Colombia" class="${st.cta === "Colombia" ? "on" : ""}">🇨🇴 Colombia · Bold</button><button data-cta="EE. UU." class="${st.cta === "EE. UU." ? "on" : ""}">🇺🇸 EE. UU.</button></div>` : ""}<div class="sp"></div>${can2 ? `<button class="btn" data-print>${ic("file", 15)} ${T("Reporte imprimible", "Printable report")}</button><button class="btn sm" data-csv>${ic("dl", 15)} CSV</button>${typeof ingBoldCert === "function" ? `<button class="btn" data-bcert title="${T("Comparar con el certificado mensual de pagos y retenciones de Bold", "Compare with Bold monthly certificate")}">${ic("check", 15)} ${T("Certificado Bold", "Bold certificate")}</button>` : ""}${typeof ingImport === "function" && lvlEmpI(iEmpCur()) >= 2 ? `<button class="btn" data-ingimp title="${T("Cargar varias ventas desde Excel o CSV", "Load sales from Excel or CSV")}">${ic("upload", 15)} ${T("Importar ventas", "Import sales")}</button>` : ""}<button class="btn pri" data-new>${ic("plus", 16)} ${T("Nueva venta / ingreso", "New sale / income")}</button>` : ""}</div>`;
  h += `<div class="grid g4" style="margin-bottom:10px"><div class="card kpi" ${anyF ? 'style="outline:2px solid var(--red);outline-offset:-2px"' : ""}><div class="l">${anyF ? T("Ventas del filtro", "Filtered sales") : T("Ventas totales", "Total sales")} · ${esc(perLabel)}</div><div class="v">${money(anyF ? sT : per.reduce((s, r) => s + tot(r.data), 0))}</div><div class="s">${anyF ? `${T("Solo lo que corresponde al filtro", "Only the filtered items")}${conOn ? " (" + esc(String(st.con).split("||").map(tr).join(", ")) + ")" : ""} · ${T("total del periodo", "period total")} ${money(per.reduce((s, r) => s + tot(r.data), 0))}` : delta == null ? "" : `<span class="${delta >= 0 ? "" : "r"}" style="${delta >= 0 ? "color:var(--green)" : ""}">${delta >= 0 ? "▲" : "▼"} ${Math.abs(delta)}%</span> ${isDay ? T("vs. día anterior", "vs. previous day") : T("vs. mes anterior", "vs. previous month")} (${money(pT)})`}${isDay ? `<div style="margin-top:3px">${T("Acumulado del mes hasta este día", "Month-to-date")}: <b>${money(accM)}</b></div>` : ""}</div></div><div class="card kpi"><div class="l">${T("Sin IVA / IVA", "Pre-VAT / VAT")}</div><div class="v">${money(anyF ? sP : per.reduce((s, r) => s + pre(r.data), 0))}</div><div class="s">IVA ${money(anyF ? sT - sP : per.reduce((s, r) => s + tot(r.data) - pre(r.data), 0))}</div></div><div class="card kpi"><div class="l">${T("Transacciones", "Transactions")}</div><div class="v">${fmtN(anyF ? rows.length : per.length)}</div><div class="s">${T("Ticket promedio", "Average ticket")} ${money(anyF ? (rows.length ? sT / rows.length : 0) : per.length ? per.reduce((s, r) => s + tot(r.data), 0) / per.length : 0)}</div></div><div class="card kpi"><div class="l">${T("Clientes distintos", "Unique customers")}</div><div class="v">${fmtN(new Set(per.map((r) => norm(r.data.doc || r.data.cliente))).size)}</div><div class="s">${iEmpCur() === "CSF Rentals" ? new Set(per.filter((r) => r.data.placa).map((r) => r.data.placa)).size + " " + T("motos con ingresos", "bikes with income") : T("en el periodo", "in the period")}</div></div></div>`;
  /* El mes en curso se compara con los mismos días del anterior; si no, siempre parecería peor */
  const corte = st.ym === curYM() ? today().slice(8) : "31";
  const ant =
    prevYM && !isDay
      ? prev.filter((r) => String(r.data.fecha).slice(8, 10) <= corte)
      : null;
  const bars = (title, grupo, fmt, key, sel) => {
    const antes = ant && ant.length ? Object.fromEntries(grupo(ant)) : null;
    return `<div class="card pad"><h3 style="margin-bottom:4px">${title}</h3>${ranking(
      grupo(per).map(([k, x]) => ({
        k,
        t: `${fmt ? fmt(k) : esc(tr(k))} <small>· ${x.n}</small>`,
        v: x.v,
        antes: antes ? (antes[k] || { v: 0 }).v : null,
        on: String(sel || "")
          .split("||")
          .includes(k),
      })),
      { attr: key },
    )}</div>`;
  };
  ponerGraficas();
  h += `<details class="pleg" data-analisis ${analisisAbierto() ? "open" : ""}><summary>${T("Análisis del periodo", "Period analysis")}</summary>${isDay ? "" : ingMeses(all.filter(pasa), fT, st.ym, anyF)}${ant && ant.length ? `<p class="gx-lee">${T("Los porcentajes ▲▼ comparan con", "▲▼ percentages compare with")} ${corte === "31" ? "" : `${T("los días 1 a", "days 1 to")} ${+corte} ${T("de", "of")} `}<b>${esc(monthName(prevYM))}</b>.</p>` : ""}<div class="grid g3" style="margin-bottom:10px">${bars(
    T("Por tipo de ingreso", "By income type"),
    (arr) => {
      const m = {};
      for (const r of arr)
        for (const p of ingParts(r.data, tot)) {
          if (Math.abs(p.v) < 0.5 && (r.data.adic || []).length) continue;
          const k = p.c || "—";
          m[k] = m[k] || { n: 0, v: 0 };
          m[k].n++;
          m[k].v += p.v;
        }
      return Object.entries(m).sort((a, b) => b[1].v - a[1].v);
    },
    null,
    "fcon",
    st.con,
  )}${bars(
    T("Por forma de pago", "By payment method"),
    (arr) => group(arr, (r) => r.data.pago),
    null,
    "fpago",
    st.pago,
  )}${
    iEmpCur() === "CSF Rentals"
      ? bars(
          T("Motos que más generan", "Top earning bikes"),
          (arr) =>
            group(
              arr.filter((r) => r.data.placa),
              (r) => r.data.placa,
            ),
          (k) => plateH(k),
          "fpla",
          st.q,
        )
      : bars(
          T("Clientes que más compran", "Top customers"),
          (arr) => group(arr, (r) => r.data.cliente || "—"),
          (k) => esc(k),
          null,
        )
  }</div>`;
  if (iEmpCur() === "CSF Rentals") h += dwCard(per);
  h += ingSwNetCard(
    anyF ? rows : per,
    anyF ? T("Según el filtro", "Filtered") : perLabel,
  );
  if (SWv && typeof ingCuentaCard === "function")
    h += ingCuentaCard(anyF ? rows : per);
  if (!isDay) h += ingWeekCard(rows, anyF ? fT : tot);
  h += "</details>";
  h += `<div class="toolbar"><div class="search">${ic("search")}<input data-q placeholder="${T("Buscar cliente, cédula, placa, ID de venta, vendedor…", "Search customer, ID, plate, sale ID, seller…")}" value="${esc(st.q)}"></div><select data-con><option value="">${T("Todo tipo de ingreso", "All income types")}</option>${msOpt(st.con)}${cons.map((c) => `<option ${st.con === c ? "selected" : ""} value="${esc(c)}">${esc(tr(c))}</option>`).join("")}</select><select data-pago><option value="">${T("Toda forma de pago", "All payments")}</option>${msOpt(st.pago)}${pagos.map((c) => `<option ${st.pago === c ? "selected" : ""} value="${esc(c)}">${esc(c)}</option>`).join("")}</select><select data-ven><option value="">${T("Todos los vendedores", "All sellers")}</option>${msOpt(st.ven)}${vens.map((c) => `<option ${norm(st.ven) === norm(c) ? "selected" : ""} value="${esc(c)}">${esc(c)}</option>`).join("")}</select><select data-sort><option value="fd" ${st.sort === "fd" ? "selected" : ""}>${T("Más recientes", "Newest")}</option><option value="fa" ${st.sort === "fa" ? "selected" : ""}>${T("Más antiguas", "Oldest")}</option><option value="td" ${st.sort === "td" ? "selected" : ""}>${T("Mayor valor", "Highest value")}</option><option value="cl" ${st.sort === "cl" ? "selected" : ""}>${T("Cliente", "Customer")}</option><option value="pl" ${st.sort === "pl" ? "selected" : ""}>${T("Placa", "Plate")}</option></select>${st.q || st.con || st.pago || st.ven ? `<button class="btn sm ghost" data-clr>${T("Quitar filtros", "Clear filters")}</button>` : ""}<div class="sp"></div><span class="small muted">${fmtN(rows.length)} ${T("registros", "records")} · <b>${money(sT)}</b></span></div>`;
  h += "<div data-bbar></div>";
  const pg = paginar("ingresos", rows);
  if (!rows.length)
    h += `<div class="card empty"><h3>${T("Sin registros en este periodo", "No records in this period")}</h3></div>`;
  else {
    h += `<div class="tbl-wrap"><table class="tbl"><thead><tr>${sup ? `<th style="width:34px"><input type="checkbox" data-all style="width:17px;height:17px;accent-color:var(--red)" ${pg.filas.every((r) => st.sel.includes(r.id)) ? "checked" : ""}></th>` : ""}<th>${T("Fecha", "Date")}</th><th>${T("ID venta", "Sale ID")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Tipo de ingreso", "Income type")}</th>${SWv ? "" : `<th>${T("Moto", "Bike")}</th>`}<th class="num">${T("Cant.", "Qty")}</th><th>${T("Pago", "Payment")}</th><th>${T("Vendedor", "Seller")}</th>${S.sede === "ALL" ? `<th>${T("Sede", "Location")}</th>` : ""}<th class="num">${T("Sin IVA", "Pre-VAT")}</th><th class="num">${T("Total", "Total")}</th>${NETv ? `<th class="num">${T("Desc. Bold", "Bold fees")}</th><th class="num">${T("Disponible", "Available")}</th>` : ""}${SWv ? `<th class="num">US$</th>` : ""}</tr></thead><tbody>${pg.filas
      .map((r) => {
        const d = r.data,
          sel = st.sel.includes(r.id);
        return `<tr data-id="${r.id}" style="${sel ? "background:#fff7e6" : ""}">${sup ? `<td><input type="checkbox" data-ck="${r.id}" ${sel ? "checked" : ""} style="width:17px;height:17px;accent-color:var(--red)"></td>` : ""}<td class="nw">${fd(d.fecha)}</td><td class="small">${esc(d.idVenta || "")}</td><td><b>${esc(d.cliente || "")}</b>${d.doc ? `<div class="small muted">${esc(d.doc)}</div>` : ""}</td><td><span class="pill">${esc(tr(d.concepto || ""))}</span>${d.src === "compraventa" ? ` <span class="pill dark" title="${T("Viene de Compraventa", "From dealership")}">CV</span>` : ""}${num(d.dwValor) > 0 ? ` <span class="pill blue" title="Damage Waiver ${money(d.dwValor)} + IVA">DW</span>` : ""}${(d.adic || []).map((a) => ` <span class="pill" title="${money(a.total)}">+${esc(tr(a.concepto))}</span>`).join("")}${d.precioEspecial ? ` <span class="pill amber">${T("Precio especial", "Special price")}</span>` : ""}${d.fSalida && d.fRetorno && d.concepto === "Alquiler" ? `<div class="small muted" title="${T("Ocupación de la moto en Reservas", "Bike occupancy")}">${d.extiendeId ? T("Extiende hasta", "Extends to") : T("Ocupa", "Occupies")} ${fd(d.fSalida)} → ${fd(d.fRetorno)}</div>` : ""}</td>${SWv ? "" : `<td>${d.placa ? plateH(d.placa) : esc(d.ref || "")}</td>`}<td class="num">${fmtN(d.cantidad || 1)}</td><td class="small">${esc(d.pago || "")}</td><td class="small">${esc(d.vendedor || "")}</td>${S.sede === "ALL" ? `<td class="small">${esc(sedeN(r.sede))}</td>` : ""}<td class="num">${money(fP(d))}</td><td class="num"><b>${money(fT(d))}</b>${conOn && Math.abs(fT(d) - tot(d)) > 0.5 ? `<div class="small muted nw" title="${T("Valor total de este pago, con todos sus conceptos", "Full payment total")}">${T("de", "of")} ${money(tot(d))}</div>` : ""}</td>${NETv ? `<td class="num" style="color:${ingBoldDesc(d) ? "var(--red)" : "inherit"}" ${ingIsRB(d) && !ingRBStored(d) ? `title="${T("Calculado con la tarifa vigente de Bold", "Estimated with current Bold fee")}"` : ""}>${ingBoldDesc(d) ? "−" + money(ingBoldDesc(d)) + (ingIsRB(d) && !ingRBStored(d) ? "*" : "") : ingBoldOn(d) ? `<span class="small" style="color:#a15c00" title="${T("Venta por Bold sin descuentos registrados", "Bold sale without deductions")}">${T("Pendiente", "Pending")}</span>` : "—"}</td><td class="num"><b style="color:var(--green)">${money(ingNeto(d))}</b></td>` : ""}${
          SWv
            ? (() => {
                const u = ingUSD(d);
                return `<td class="num nw" title="${u.trm ? "TRM " + money(u.trm) + (u.est ? " · " + T("estimado", "estimated") : "") : ""}">${u.usd ? usdTxt(u.usd) + (u.est ? "*" : "") : "—"}${ingIsUS(d) ? `<div class="small muted">🇺🇸 ${T("sin descuentos", "no fees")}</div>` : ""}</td>`;
              })()
            : ""
        }</tr>`;
      })
      .join(
        "",
      )}</tbody><tfoot><tr>${sup ? "<td></td>" : ""}<td colspan="${(S.sede === "ALL" ? 9 : 8) - (SWv ? 1 : 0)}">${T("Total", "Total")} (${fmtN(rows.length)})</td><td class="num">${money(sP)}</td><td class="num">${money(sT)}</td>${NETv ? `<td class="num">${money(rows.reduce((s, r) => s + ingBoldDesc(r.data), 0))}</td><td class="num"><b>${money(rows.reduce((s, r) => s + ingNeto(r.data), 0))}</b></td>` : ""}${SWv ? `<td class="num nw"><b>${usdTxt(rows.reduce((s, r) => s + ingUSD(r.data).usd, 0))}</b></td>` : ""}</tr></tfoot></table></div>${pg.html}`;
  }
  el.innerHTML = h;
  const rer = () => viewIngresos(el);
  activarPaginador(el, "ingresos", rer);
  $("[data-analisis] > summary", el).onclick = (e) =>
    LS.setItem(LS_ANALISIS, e.target.parentElement.open ? "0" : "1");
  const drawBar = () => {
    const b = $("[data-bbar]", el);
    if (!b) return;
    b.innerHTML =
      sup && st.sel.length
        ? `<div class="card pad" style="position:sticky;top:0;z-index:5;margin-bottom:10px;background:var(--black);color:#fff;display:flex;gap:10px;align-items:center;flex-wrap:wrap;border-color:#000"><b>${st.sel.length} ${T("seleccionado(s)", "selected")}</b><span class="small" style="opacity:.8">${money(rows.filter((r) => st.sel.includes(r.id)).reduce((s, r) => s + tot(r.data), 0))}</span><div style="flex:1"></div><button class="btn sm pri" data-bulk>${ic("edit", 14)} ${T("Edición agrupada", "Bulk edit")}</button><button class="btn sm danger" data-bdel>${ic("trash", 14)} ${T("Eliminar seleccionados", "Delete selected")}</button><button class="btn sm ghost" data-csel style="color:#fff">${T("Quitar selección", "Clear")}</button></div>`
        : "";
    const a = $("[data-all]", el);
    if (a) a.checked = pg.filas.every((r) => st.sel.includes(r.id));
  };
  const markRow = (id, on) => {
    const tr = el.querySelector(`tr[data-id="${id}"]`);
    if (tr) {
      tr.style.background = on ? "#fff7e6" : "";
      const c = tr.querySelector("[data-ck]");
      if (c) c.checked = on;
    }
  };
  drawBar();
  const qi = $("[data-q]", el);
  qi.oninput = debounce(() => {
    st.q = qi.value;
    rer().then(() => {
      const n = $("[data-q]", el);
      n.focus();
      n.setSelectionRange(n.value.length, n.value.length);
    });
  }, 300);
  el.onchange = (e) => {
    const t = e.target;
    if (t.matches("[data-ck]")) {
      if (t.checked) st.sel.push(t.dataset.ck);
      else st.sel = st.sel.filter((x) => x !== t.dataset.ck);
      markRow(t.dataset.ck, t.checked);
      return drawBar();
    }
    if (t.matches("[data-all]")) {
      const ids = pg.filas.map((r) => r.id);
      st.sel = t.checked
        ? [...new Set(st.sel.concat(ids))]
        : st.sel.filter((x) => !ids.includes(x));
      ids.forEach((id) => markRow(id, t.checked));
      return drawBar();
    }
    if (t.matches("[data-dday]")) {
      st.ym = "D:" + (t.value || today());
      st.sel = [];
      return rer();
    }
    for (const k of ["ym", "con", "pago", "ven", "sort"])
      if (t.matches(`[data-${k}]`)) {
        st[k] = t.value;
        st.sel = [];
        return rer();
      }
  };
  el.onclick = async (e) => {
    if (e.target.closest("input[type=checkbox]")) return;
    const pv = e.target.closest("[data-pv]");
    if (pv) {
      const k = pv.dataset.pv;
      st.sel = [];
      st.ym =
        k === "hoy"
          ? "D:" + today()
          : k === "dia"
            ? "D:" + (isDay && dDay !== today() ? dDay : addD(today(), -1))
            : isDay
              ? dDay.slice(0, 7)
              : curYM();
      return rer();
    }
    const dsh = e.target.closest("[data-dshift]");
    if (dsh) {
      const nd = addD(dDay, +dsh.dataset.dshift);
      if (nd > today()) return;
      st.ym = "D:" + nd;
      st.sel = [];
      return rer();
    }
    const shift = (n) => {
      const [y, m] = st.ym.split("-").map(Number);
      st.ym = iso(new Date(y, m - 1 + n, 1)).slice(0, 7);
      st.sel = [];
      rer();
    };
    if (e.target.closest("[data-pm]")) return shift(-1);
    if (e.target.closest("[data-nm]")) return shift(1);
    const fc = e.target.closest("[data-fcon]");
    if (fc) {
      st.con = st.con === fc.dataset.fcon ? "" : fc.dataset.fcon;
      return rer();
    }
    const fp = e.target.closest("[data-fpago]");
    if (fp) {
      st.pago = st.pago === fp.dataset.fpago ? "" : fp.dataset.fpago;
      return rer();
    }
    const fl = e.target.closest("[data-fpla]");
    if (fl) {
      st.q = fl.dataset.fpla;
      return rer();
    }
    if (e.target.closest("[data-clr]")) {
      Object.assign(st, { q: "", con: "", pago: "", ven: "" });
      return rer();
    }
    const gm = e.target.closest("[data-gmes]");
    if (gm) {
      st.ym = gm.dataset.gmes;
      return rer();
    }
    const wkb = e.target.closest("[data-wk]");
    if (wkb) {
      e.stopPropagation();
      return ingWeekModal(rows, tot, wkb.dataset.wk);
    }
    if (e.target.closest("[data-wkall]")) return ingWeekModal(rows, tot, null);
    if (e.target.closest("[data-new]")) return openForm("ingresos", null);
    if (e.target.closest("[data-csel]")) {
      const old = st.sel;
      st.sel = [];
      old.forEach((id) => markRow(id, false));
      return drawBar();
    }
    if (e.target.closest("[data-bulk]"))
      return ingBulk(
        rows.filter((r) => st.sel.includes(r.id)),
        cons,
        () => {
          st.sel = [];
          rer();
        },
      );
    if (e.target.closest("[data-bdel]")) {
      const sel = rows.filter((r) => st.sel.includes(r.id));
      const cv = sel.filter((r) => r.data.src === "compraventa");
      const del = sel.filter((r) => r.data.src !== "compraventa");
      if (!del.length)
        return toast(
          T(
            "Las ventas de Compraventa se anulan desde Compraventa.",
            "Dealership sales are reverted from the Dealership.",
          ),
          1,
        );
      if (
        !(await confirmBox(
          T(
            `¿Eliminar <b>${del.length}</b> registro(s) por <b>${money(del.reduce((s, r) => s + tot(r.data), 0))}</b>? Esta acción no se puede deshacer (queda en la auditoría).${cv.length ? `<br><br>${cv.length} venta(s) de Compraventa no se eliminarán aquí: se anulan desde Compraventa.` : ""}`,
            `Delete ${del.length} record(s)? This cannot be undone.`,
          ),
        ))
      )
        return;
      let ok = 0,
        er = 0;
      for (const r of del) {
        try {
          await delRec("ingresos", r.id);
          ok++;
        } catch (_) {
          er++;
        }
      }
      st.sel = [];
      toast(
        `${ok} ${T("registros eliminados", "records deleted")}${er ? ` · ${er} ${T("con error", "failed")}` : ""}`,
        !!er,
      );
      return rer();
    }
    if (e.target.closest("[data-csv]"))
      return csvExport(
        "ventas_ingresos_" + (st.ym || "todo").replace(":", "_"),
        [
          { k: "fecha", l: ["Fecha", "Date"] },
          { k: "idVenta", l: ["ID venta", "Sale ID"] },
          { k: "cliente", l: ["Cliente", "Customer"] },
          { k: "doc", l: ["Documento", "ID"] },
          { k: "concepto", l: ["Tipo de ingreso", "Income type"] },
          ...(SWv
            ? []
            : [
                { k: "ref", l: ["Referencia", "Model"] },
                { k: "placa", l: ["Placa", "Plate"] },
              ]),
          { k: "cantidad", l: ["Cantidad", "Qty"] },
          { k: "precio", l: ["Precio unitario", "Unit price"] },
          ...(SWv
            ? [
                {
                  k: "aplicaIva",
                  l: ["¿Tiene IVA?", "VAT?"],
                  csv: (r) =>
                    r.data.aplicaIva || (num(r.data.ivaPct) > 0 ? "Sí" : "No"),
                },
              ]
            : []),
          { k: "ivaPct", l: ["IVA %", "VAT %"] },
          {
            k: "sinIva",
            l: ["Sin IVA", "Pre-VAT"],
            csv: (r) => pre(r.data),
          },
          { k: "total", l: ["Total", "Total"], csv: (r) => tot(r.data) },
          ...(SWv
            ? [
                {
                  k: "bComision",
                  l: ["Comisión Bold", "Bold fee"],
                  csv: (r) => num(r.data.bComision),
                },
                {
                  k: "bImpuestos",
                  l: ["Impuestos Bold", "Bold taxes"],
                  csv: (r) => num(r.data.bImpuestos),
                },
                {
                  k: "bDesc",
                  l: ["Total descontado Bold", "Bold deductions"],
                  csv: (r) => ingBoldDesc(r.data),
                },
                {
                  k: "neto",
                  l: ["Valor real disponible", "Net available"],
                  csv: (r) => ingNeto(r.data),
                },
                {
                  k: "_cta",
                  l: ["Cuenta de recaudo", "Collection account"],
                  csv: (r) => ingCuenta(r.data),
                },
                {
                  k: "_usd",
                  l: ["Valor en dólares (US$)", "USD amount"],
                  csv: (r) => Math.round(ingUSD(r.data).usd * 100) / 100,
                },
                {
                  k: "_trm",
                  l: ["TRM", "Exchange rate"],
                  csv: (r) => Math.round(ingUSD(r.data).trm * 100) / 100,
                },
                {
                  k: "_trmF",
                  l: ["Origen del valor en dólares", "USD source"],
                  csv: (r) =>
                    num(r.data.valorUSD) > 0
                      ? r.data.trmFuente || T("Registrado", "Recorded")
                      : ingUSD(r.data).est
                        ? T("Estimado con TRM", "Estimated")
                        : T("Reporte Bold", "Bold report"),
                },
                {
                  k: "_est",
                  l: ["Estado del pago", "Payment status"],
                  csv: (r) => r.data.estadoPago || "",
                },
              ]
            : [
                {
                  k: "_bt",
                  l: ["Tarifa Bold", "Bold fee"],
                  csv: (r) => ingBoldParts(r.data).com,
                },
                {
                  k: "_rr",
                  l: ["ReteRenta", "Income tax w/h"],
                  csv: (r) => ingBoldParts(r.data).rr,
                },
                {
                  k: "_ri",
                  l: ["ReteICA", "ICA w/h"],
                  csv: (r) => ingBoldParts(r.data).ri,
                },
                {
                  k: "_rv",
                  l: ["ReteIVA", "VAT w/h"],
                  csv: (r) => ingBoldParts(r.data).rv,
                },
                {
                  k: "_bd",
                  l: ["Total descontado Bold", "Bold deductions"],
                  csv: (r) => ingBoldDesc(r.data),
                },
                {
                  k: "_be",
                  l: ["Descuento calculado con tarifa vigente", "Estimated"],
                  csv: (r) => (ingBoldParts(r.data).est ? "Sí" : ""),
                },
                {
                  k: "_nt",
                  l: ["Valor real disponible", "Net available"],
                  csv: (r) => ingNeto(r.data),
                },
              ]),
          { k: "pago", l: ["Forma de pago", "Payment"] },
          { k: "vendedor", l: ["Vendedor", "Seller"] },
          {
            k: "sede",
            l: ["Sede", "Location"],
            csv: (r) => sedeN(r.sede),
          },
          { k: "obs", l: ["Observaciones", "Notes"] },
        ],
        st.sel.length ? rows.filter((r) => st.sel.includes(r.id)) : rows,
      );
    if (e.target.closest("[data-print]"))
      return ingReport(rows, perLabel, {
        byCon: group(rows, (r) => r.data.concepto),
        byPago: group(rows, (r) => r.data.pago),
        byPla: group(
          rows.filter((r) => r.data.placa),
          (r) => r.data.placa,
        ),
        tot,
        pre,
        sw: SWv,
        net: NETv,
      });
    const tr2 = e.target.closest("tr[data-id]");
    if (tr2)
      showDetail(
        "ingresos",
        all.find((r) => r.id === tr2.dataset.id),
      );
  };
}

export { viewIngresos };
