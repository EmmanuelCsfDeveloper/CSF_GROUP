import { isImg } from "../../core/attachments.js";
import { motosHistImport } from "../contratos/integraciones.js";
import { bySede, fetchAll, load, loadMotos, saveRec } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  curYM,
  debounce,
  diffD,
  errMsg,
  esc,
  fd,
  fmtN,
  mIn,
  money,
  norm,
  num,
  plateH,
  toast,
  today,
} from "../../core/utils.js";
import { EST_COL, MOTO_ESTADOS, MOTO_REQ } from "../../domain/constantes.js";
import { statusPill } from "../../domain/pagos.js";
import { motoProfile } from "./hoja-de-vida.js";
import { motoIngresos } from "./ingresos-por-moto.js";
import { motosMatriz } from "./rotacion.js";
import { motoCmp } from "../reservas/selector-motos.js";
import { rcPrompt } from "../revcore/datos.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { csvExport } from "../../ui/list.js";

/* ================= MOTOS ================= */
function motoCompleteness(d, files) {
  const filled = MOTO_REQ.filter((k) => d[k] !== "" && d[k] != null).length;
  const hasPhoto = files ? files.some((f) => isImg(f.name)) : false,
    hasDoc = files
      ? files.some(
          (f) => !isImg(f.name) || /tarjeta|soat|propiedad/i.test(f.name),
        )
      : false;
  const tot = MOTO_REQ.length + 2;
  const ok = filled + (hasPhoto ? 1 : 0) + (hasDoc ? 1 : 0);
  return {
    pct: Math.round((ok / tot) * 100),
    dataPct: Math.round((filled / MOTO_REQ.length) * 100),
    missing: MOTO_REQ.filter((k) => d[k] === "" || d[k] == null),
    hasPhoto,
    hasDoc,
  };
}

/* Etiquetas de los campos de motos; se llena al instalar, cuando MODS.motos ya existe. */
const MOTO_LBL = {};

function expPill(dt, label) {
  if (!dt) return `<span class="pill">${label}${label ? ": " : ""}—</span>`;
  const k = diffD(today(), dt);
  const c = k < 0 ? "red" : k <= 8 ? "amber" : "green";
  return `<span class="pill ${c}" title="${fd(dt)}">${label} ${k < 0 ? T("vencido", "expired") : fd(dt)}</span>`;
}

async function viewMotos(el) {
  const all = await load("motos");
  await loadMotos();
  await Promise.all([
    lvl("reservas") >= 1 ? load("reservas").catch(() => []) : null,
    lvl("ingresos") >= 1 ? load("ingresos").catch(() => []) : null,
  ]);
  let RS = {};
  try {
    if (!S._mres || Date.now() - S._mresT > 60000) {
      const { data, error } = await SB.rpc("motos_resumen");
      if (error) throw error;
      S._mres = {};
      for (const x of data || []) S._mres[x.placa] = x;
      S._mresT = Date.now();
    }
    RS = S._mres || {};
  } catch (_) {}
  const rI = (d) => {
      const x = RS[String(d.placa || "").toUpperCase()];
      const base = x && x.ingresos != null ? num(x.ingresos) : null;
      return base == null && !num(d.ingresoHist)
        ? null
        : num(base) + num(d.ingresoHist);
    },
    rG = (d) => {
      const x = RS[String(d.placa || "").toUpperCase()];
      return x && x.gastos != null ? num(x.gastos) : null;
    };
  const showI = Object.values(RS).some((x) => x.ingresos != null),
    showG = Object.values(RS).some((x) => x.gastos != null);
  const yr = new Date().getFullYear();
  const canP = lvl("motos_priv") >= 1,
    canPW = lvl("motos_priv") >= 2;
  let PV = {};
  if (canP) {
    try {
      if (!S._mpriv || Date.now() - S._mprivT > 60000) {
        const rws = await fetchAll(() =>
          SB.from("records")
            .select("id,ref,data")
            .eq("module", "motos_priv")
            .order("id"),
        );
        S._mpriv = {};
        for (const x of rws || []) S._mpriv[x.ref] = x;
        S._mprivT = Date.now();
      }
      PV = S._mpriv || {};
    } catch (_) {}
  }
  const rC = (r) => {
    const p = PV[r.id];
    const v = p ? num(p.data.precioCompra) : 0;
    return v > 0 ? v : null;
  };
  const rRes = (r) => (rI(r.data) || 0) - (rG(r.data) || 0);
  const rU = (r) => (rC(r) == null ? null : rRes(r) - rC(r));
  const rPct = (r) => (rC(r) ? (rRes(r) / rC(r)) * 100 : null);
  const mesesOp = (d) => {
    if (!d.fechaCompra || d.fechaCompra > today()) return null;
    return Math.max(1, Math.round(diffD(d.fechaCompra, today()) / 30.4));
  };
  const st =
    S.params.motosV ||
    (S.params.motosV = { q: "", estado: "", uso: "", doc: "" });
  let rows = bySede(all);
  if (st.estado) rows = rows.filter((r) => r.data.estado === st.estado);
  else rows = rows.filter((r) => r.data.estado !== "Vendida");
  if (st.uso) rows = rows.filter((r) => r.data.uso === st.uso);
  if (st.doc === "venc")
    rows = rows.filter((r) =>
      ["soat", "tecno", "impVence"].some(
        (k) => r.data[k] && diffD(today(), r.data[k]) <= 8,
      ),
    );
  if (st.doc === "imp") rows = rows.filter((r) => num(r.data.impAnio) !== yr);
  if (st.doc === "inc")
    rows = rows.filter((r) => motoCompleteness(r.data).dataPct < 100);
  if (st.doc === "sincompra" && canP) rows = rows.filter((r) => rC(r) == null);
  if (st.q) {
    const q = norm(st.q);
    rows = rows.filter((r) =>
      norm(
        r.data.placa +
          " " +
          r.data.marca +
          " " +
          r.data.modelo +
          " " +
          r.data.vin +
          " " +
          r.data.color,
      ).includes(q),
    );
  }
  const sorts = {
    ing: (a, b) => (rI(b.data) || 0) - (rI(a.data) || 0),
    gas: (a, b) => (rG(b.data) || 0) - (rG(a.data) || 0),
    res: (a, b) =>
      (rI(b.data) || 0) -
      (rG(b.data) || 0) -
      ((rI(a.data) || 0) - (rG(a.data) || 0)),
    resA: (a, b) =>
      (rI(a.data) || 0) -
      (rG(a.data) || 0) -
      ((rI(b.data) || 0) - (rG(b.data) || 0)),
    uti: (a, b) => (rU(b) ?? -Infinity) - (rU(a) ?? -Infinity),
    utiA: (a, b) => (rU(a) ?? Infinity) - (rU(b) ?? Infinity),
    pct: (a, b) => (rPct(b) ?? -Infinity) - (rPct(a) ?? -Infinity),
    com: (a, b) => (rC(b) || 0) - (rC(a) || 0),
  };
  rows.sort(sorts[st.ord] || ((a, b) => motoCmp(a.data, b.data)));
  const cnt = (k) => bySede(all).filter((r) => r.data.estado === k).length;
  let h = `<div class="grid g4" style="margin-bottom:10px">${["Disponible", "En taller", "Accidentada", "En venta"].map((k) => `<div class="card kpi ${k === "Accidentada" && cnt(k) ? "hot" : ""}"><div class="l">${tr(k)}</div><div class="v">${cnt(k)}</div><button data-fe="${k}" aria-label="${tr(k)}"></button></div>`).join("")}</div>`;
  if (canP && showI && showG) {
    const wC = rows.filter((r) => rC(r) != null),
      sC = wC.reduce((s, r) => s + rC(r), 0),
      sR = wC.reduce((s, r) => s + rRes(r), 0),
      sI = rows.reduce((s, r) => s + (rI(r.data) || 0), 0),
      sG = rows.reduce((s, r) => s + (rG(r.data) || 0), 0),
      rec = wC.filter((r) => rPct(r) >= 100).length,
      sin = rows.length - wC.length,
      pc = sC ? (sR / sC) * 100 : 0;
    const K = (l, v, c, s, attr) =>
      `<div ${attr || ""}><div class="small muted" style="font-weight:600">${l}</div><div style="font:800 ${String(v).length > 13 ? "17px" : "20px"}/1.15 var(--fd);color:${c || "inherit"};margin-top:1px">${v}</div>${s ? `<div class="small muted" style="line-height:1.25">${s}</div>` : ""}</div>`;
    h += `<div class="card pad" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:4px 10px;flex-wrap:wrap;margin-bottom:6px"><b style="font:800 15px var(--fd)">${T("Rentabilidad de la flota", "Fleet profitability")} <span class="pill" style="margin-left:6px">🔒 ${T("Solo autorizados", "Restricted")}</span></b><span class="small muted">${rows.length} ${T("motos en la vista actual · cambia con los filtros", "bikes in current view · follows filters")}</span></div>
     <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:8px 14px">
      ${K(T("Inversión en compra", "Purchase investment"), money(sC), "", `${wC.length} ${wC.length === 1 ? T("moto con valor registrado", "bike with price") : T("motos con valor registrado", "bikes with price")}`)}
      ${K(T("Ingresos", "Revenue"), money(sI), "var(--green)", T("Alquiler + horas extra", "Rental + extra hours"))}
      ${K(T("Gastos", "Costs"), money(sG), "", T("Hoja de vida, facturas y consumos", "Service record, invoices, parts"))}
      ${K(T("Resultado operativo", "Operating result"), money(sI - sG), sI - sG < 0 ? "var(--red)" : "var(--green)", T("Ingresos − gastos", "Revenue − costs"))}
      ${K(T("Utilidad después de la compra", "Profit after purchase"), money(sR - sC), sR - sC < 0 ? "var(--red)" : "var(--green)", T("Motos con valor de compra", "Bikes with purchase price"))}
      ${K(T("Inversión recuperada", "Investment recovered"), fmtN(Math.round(pc)) + "%", pc >= 100 ? "var(--green)" : "#955b00", `${rec} ${T("de", "of")} ${wC.length} ${T("ya recuperaron su compra", "already paid back")}`)}
      ${sin ? K(T("Sin valor de compra", "No purchase price"), sin, "#965900", `<button type="button" class="lk" data-fsin style="color:inherit;text-decoration:underline">${st.doc === "sincompra" ? T("Quitar filtro", "Clear filter") : T("Ver cuáles son", "Show them")}</button>`) : ""}
     </div></div>`;
  }
  h += `<div class="toolbar"><div class="search">${ic("search")}<input data-q placeholder="${T("Placa, marca, modelo, VIN…", "Plate, make, model, VIN…")}" value="${esc(st.q)}"></div>
  <select data-f="estado"><option value="">${T("Activas (sin vendidas)", "Active (not sold)")}</option>${MOTO_ESTADOS.map((x) => `<option value="${x}" ${st.estado === x ? "selected" : ""}>${tr(x)}</option>`).join("")}</select>
  <select data-f="uso"><option value="">${T("Todos los usos", "All uses")}</option>${["Flota alquiler", "Personal", "Carreras", "Compraventa"].map((x) => `<option value="${x}" ${st.uso === x ? "selected" : ""}>${tr(x)}</option>`).join("")}</select>
  <select data-f="doc"><option value="">${T("Documentos: todos", "Documents: all")}</option><option value="venc" ${st.doc === "venc" ? "selected" : ""}>${T("Por vencer / vencidos", "Expiring / expired")}</option><option value="imp" ${st.doc === "imp" ? "selected" : ""}>${T("Impuesto del año pendiente", "Tax pending this year")}</option><option value="inc" ${st.doc === "inc" ? "selected" : ""}>${T("Perfil incompleto", "Incomplete profile")}</option>${canP ? `<option value="sincompra" ${st.doc === "sincompra" ? "selected" : ""}>${T("Sin valor de compra", "No purchase price")}</option>` : ""}</select>
  ${showI || showG || canP ? `<select data-f="ord"><option value="">${T("Orden: por referencia", "Sort: by model")}</option>${showI ? `<option value="ing" ${st.ord === "ing" ? "selected" : ""}>${T("Mayor ingreso", "Highest revenue")}</option>` : ""}${showG ? `<option value="gas" ${st.ord === "gas" ? "selected" : ""}>${T("Mayor gasto", "Highest cost")}</option>` : ""}${showI && showG ? `<option value="res" ${st.ord === "res" ? "selected" : ""}>${T("Mejor resultado", "Best result")}</option><option value="resA" ${st.ord === "resA" ? "selected" : ""}>${T("Peor resultado", "Worst result")}</option>` : ""}${canP && showI && showG ? `<option value="uti" ${st.ord === "uti" ? "selected" : ""}>${T("Mayor utilidad", "Highest profit")}</option><option value="utiA" ${st.ord === "utiA" ? "selected" : ""}>${T("Menor utilidad", "Lowest profit")}</option><option value="pct" ${st.ord === "pct" ? "selected" : ""}>${T("Mayor % de inversión recuperada", "Most investment recovered")}</option><option value="com" ${st.ord === "com" ? "selected" : ""}>${T("Mayor valor de compra", "Highest purchase price")}</option>` : ""}</select>` : ""}<div class="sp"></div><span class="muted small">${rows.length} ${T("motos", "bikes")}</span><button class="btn sm" data-csv>${ic("dl", 15)} CSV</button>${isSuper() ? `<button class="btn sm" data-hist-import>${T("Ingresos históricos", "Historical income")}</button>` : ""}${lvl("motos") >= 2 ? `<button class="btn pri" data-new>${ic("plus", 16)} ${T("Nueva moto", "New motorcycle")}</button>` : ""}</div>`;
  if (!rows.length)
    h += `<div class="card empty"><h3>${T("No hay motos para mostrar", "No motorcycles to show")}</h3><p>${isSuper() && !all.length ? T("Carga tu libro de inventario de motos desde “Importar datos”.", "Load your motorcycle workbook from “Import data”.") : ""}</p>${isSuper() && !all.length ? `<a class="btn pri" href="#importar">${ic("upload", 16)} ${T("Importar datos", "Import data")}</a>` : ""}</div>`;
  else {
    h += `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Placa", "Plate")}</th><th>${T("Moto", "Motorcycle")}</th><th>${T("Sede", "Loc.")}</th><th>${T("Estado", "Status")}</th><th>${T("Uso", "Use")}</th><th class="num" title="${T("Kilometraje actual: se actualiza solo al recibir la moto en Reservas o Contratos", "Current mileage, updated on return")}">${T("Km", "Km")}</th><th>SOAT</th><th>${T("Tecno", "Inspection")}</th><th>${T("Impuesto", "Tax")}</th>${showI ? `<th class="num" title="${T("Alquiler + horas extra (Ventas e ingresos)", "Rental + extra hours")}">${T("Ingresos", "Revenue")}</th>` : ""}${showG ? `<th class="num" title="${T("Total de su hoja de vida", "Service record total")}">${T("Gastos HV", "Costs")}</th>` : ""}${showI && showG ? `<th class="num" title="${T("Ingresos − gastos (sin descontar la compra)", "Revenue − costs (before purchase)")}">${T("Resultado", "Result")}</th>` : ""}${canP ? `<th class="num" title="${T("Precio de compra de la moto (registro privado)", "Bike purchase price")}">${T("Valor compra", "Purchase")}</th>` : ""}${canP && showI && showG ? `<th class="num" title="${T("Ingresos − gastos − valor de compra. Debajo: % de la compra ya recuperado con el resultado", "Revenue − costs − purchase; below: % of purchase recovered")}">${T("Utilidad", "Profit")}</th>` : ""}<th>${T("Datos", "Data")}</th></tr></thead><tbody>`;
    for (const r of rows) {
      const d = r.data;
      const c = motoCompleteness(d);
      h += `<tr data-id="${r.id}"><td>${plateH(d.placa)}</td><td><b>${esc(d.marca || "")} ${esc(d.modelo || "")}</b><div class="small muted">${esc([d.anio, d.color, d.cc ? d.cc + "cc" : ""].filter(Boolean).join(" · "))}</div></td><td>${esc(r.sede || "")}</td><td>${statusPill(d.estado, EST_COL)}</td><td class="small">${esc(tr(d.uso || ""))}</td><td class="num nw" ${d.kmFuente ? `title="${esc(d.kmFuente)}${d.kmFecha ? " · " + fd(d.kmFecha) : ""}"` : ""}>${num(d.km) ? `<b>${fmtN(num(d.km))}</b>${d.kmFecha ? `<div class="small muted">${fd(d.kmFecha)}</div>` : ""}` : '<span class="muted">—</span>'}</td><td>${expPill(d.soat, "")}</td><td>${expPill(d.tecno, "")}</td><td>${num(d.impAnio) === yr ? `<span class="pill green">${yr} ✓</span>` : d.impVence ? expPill(d.impVence, "") : `<span class="pill amber">${T("Pendiente", "Pending")}</span>`}</td>${showI ? `<td class="num nw" style="color:var(--green)"><button type="button" class="lk" data-ming="${esc(d.placa)}" title="${T("Ver el detalle de cada ingreso", "See each income")}" style="color:inherit;text-decoration:underline dotted;font-weight:600">${money(rI(d) || 0)}</button></td>` : ""}${showG ? `<td class="num nw">${money(rG(d) || 0)}</td>` : ""}${showI && showG ? `<td class="num nw"><b style="color:${(rI(d) || 0) - (rG(d) || 0) < 0 ? "var(--red)" : "var(--green)"}">${money((rI(d) || 0) - (rG(d) || 0))}</b></td>` : ""}${canP ? `<td class="num nw">${rC(r) != null ? money(rC(r)) : `<span class="pill amber" ${canPW ? `data-pcomp="${r.id}" style="cursor:pointer" title="${T("Registrar el valor de compra", "Record purchase price")}"` : ""}>${T("Sin registrar", "Not recorded")}${canPW ? " ✎" : ""}</span>`}</td>` : ""}${
        canP && showI && showG
          ? (() => {
              const u = rU(r),
                p = rPct(r);
              if (u == null) return `<td class="num muted">—</td>`;
              const pc = Math.max(0, Math.min(100, p));
              return `<td class="num nw" style="min-width:120px"><b style="color:${u < 0 ? "var(--red)" : "var(--green)"}">${money(u)}</b><div style="height:5px;background:#eee;border-radius:3px;margin-top:4px"><div style="height:5px;width:${pc}%;background:${p >= 100 ? "var(--green)" : "#955b00"};border-radius:3px"></div></div><div class="small muted">${fmtN(Math.round(p))}% ${T("recuperado", "recovered")}</div></td>`;
            })()
          : ""
      }<td style="min-width:90px"><div class="bar ${c.dataPct >= 100 ? "ok" : ""}"><i style="width:${c.dataPct}%"></i></div><span class="small muted">${c.dataPct}%</span></td></tr>`;
    }
    const tI = rows.reduce((s, r) => s + (rI(r.data) || 0), 0),
      tG = rows.reduce((s, r) => s + (rG(r.data) || 0), 0);
    const wC = rows.filter((r) => rC(r) != null),
      tC = wC.reduce((s, r) => s + rC(r), 0),
      tRC = wC.reduce((s, r) => s + rRes(r), 0),
      tU = tRC - tC;
    h += `</tbody>${showI || showG || canP ? `<tfoot><tr><td colspan="9">${T("Total", "Total")} (${rows.length} ${T("motos", "bikes")})</td>${showI ? `<td class="num nw">${money(tI)}</td>` : ""}${showG ? `<td class="num nw">${money(tG)}</td>` : ""}${showI && showG ? `<td class="num nw" style="color:${tI - tG < 0 ? "var(--red)" : "var(--green)"}">${money(tI - tG)}</td>` : ""}${canP ? `<td class="num nw">${money(tC)}</td>` : ""}${canP && showI && showG ? `<td class="num nw" style="color:${tU < 0 ? "var(--red)" : "var(--green)"}" title="${T("Solo motos con valor de compra registrado", "Only bikes with purchase price")}">${money(tU)}${wC.length < rows.length ? `<div class="small muted" style="font-weight:400">${wC.length} ${T("de", "of")} ${rows.length} ${T("motos", "bikes")}</div>` : ""}</td>` : ""}<td></td></tr></tfoot>` : ""}</table></div>${showI || showG ? `<div class="small muted" style="margin-top:6px">${T("Ingresos: alquiler y horas extra registrados en Ventas e ingresos (no incluye recobros de multas ni daños). Gastos: total de la hoja de vida de cada moto.", "Revenue: rental and extra hours from Sales & income (excludes fines and damages). Costs: each bike’s service record total.")}${canP && showI && showG ? " " + T("Utilidad = ingresos − gastos − valor de compra; solo se calcula en motos con valor de compra registrado (el total de utilidad suma únicamente esas motos). % recuperado = resultado ÷ valor de compra.", "Profit = revenue − costs − purchase price; only for bikes with a recorded purchase price.") : ""}</div>` : ""}`;
  }
  el.innerHTML =
    (isSuper() || lvl("reportes") >= 1
      ? `<div class="card pad" style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><b>${T("Informe de rotación e ingresos por moto", "Rotation & income report")}</b> <span class="small muted">${T("Ahora está completo en la sección Reporte motos.", "Now in the Fleet report section.")}</span></div><a class="btn sm dark" href="#repmotos">${T("Abrir Reporte motos", "Open fleet report")} ›</a></div>`
      : "") + h;
  {
    const _rs = S.params.mrep || {};
    const _a = $("[data-rym]", el);
    if (_a)
      _a.onchange = () => {
        _rs.rym = _a.value || curYM();
        viewMotos(el);
      };
    const _b = $("[data-ry]", el);
    if (_b)
      _b.onchange = () => {
        _rs.ry = _b.value;
        viewMotos(el);
      };
  }
  const qi = $("[data-q]", el);
  qi.oninput = debounce(() => {
    st.q = qi.value;
    viewMotos(el).then(() => {
      const n = $("[data-q]", el);
      n.focus();
      n.setSelectionRange(n.value.length, n.value.length);
    });
  }, 250);
  el.onchange = (e) => {
    const f = e.target.dataset.f;
    if (f) {
      st[f] = e.target.value;
      viewMotos(el);
    }
  };
  el.onclick = (e) => {
    const rs = S.params.mrep || (S.params.mrep = { rper: "30" });
    const rp = e.target.closest("[data-rper]");
    if (rp) {
      rs.rper = rp.dataset.rper;
      return viewMotos(el);
    }
    if (e.target.closest("[data-rtog]")) {
      rs.rclose = !rs.rclose;
      return viewMotos(el);
    }
    if (e.target.closest("[data-hist-import]")) return motosHistImport();
    if (e.target.closest("[data-rmat]")) return motosMatriz(bySede(all));
    const rpl = e.target.closest("[data-rpl]");
    if (rpl) {
      const r = all.find(
        (x) => String(x.data.placa).toUpperCase() === rpl.dataset.rpl,
      );
      if (r) return showDetail("motos", r);
    }
    const mi = e.target.closest("[data-ming]");
    if (mi) {
      e.stopPropagation();
      return motoIngresos(mi.dataset.ming);
    }
    const fe = e.target.closest("[data-fe]");
    if (fe) {
      st.estado = st.estado === fe.dataset.fe ? "" : fe.dataset.fe;
      viewMotos(el);
      return;
    }
    if (e.target.closest("[data-fsin]")) {
      st.doc = st.doc === "sincompra" ? "" : "sincompra";
      return viewMotos(el);
    }
    const pcb = e.target.closest("[data-pcomp]");
    if (pcb) {
      e.stopPropagation();
      return motoSetCompra(
        all.find((x) => x.id === pcb.dataset.pcomp),
        () => viewMotos(el),
      );
    }
    if (e.target.closest("[data-new]"))
      return openForm("motos", null, {
        onSaved: (r) => {
          viewMotos(el);
          motoProfile(r);
        },
      });
    if (e.target.closest("[data-csv]")) {
      const rd = (v) => (v == null ? "" : Math.round(v * 100) / 100);
      return csvExport(
        "motos",
        MODS.motos.fields
          .filter((f) => !f.priv)
          .map((f) => ({ k: f.k, l: f.l }))
          .concat([{ k: "sede", l: ["Sede", "Location"], csv: (r) => r.sede }])
          .concat(
            showI
              ? [
                  {
                    k: "_i",
                    l: ["Ingresos (alquiler + horas extra)", "Revenue"],
                    csv: (r) => rI(r.data) || 0,
                  },
                ]
              : [],
          )
          .concat(
            showG
              ? [
                  {
                    k: "_g",
                    l: ["Gastos hoja de vida", "Costs"],
                    csv: (r) => rG(r.data) || 0,
                  },
                ]
              : [],
          )
          .concat(
            showI && showG
              ? [
                  {
                    k: "_r",
                    l: [
                      "Resultado operativo (ingresos - gastos)",
                      "Operating result",
                    ],
                    csv: (r) => rd(rRes(r)),
                  },
                ]
              : [],
          )
          .concat(
            canP
              ? [
                  {
                    k: "_c",
                    l: ["Valor de compra", "Purchase price"],
                    csv: (r) => rd(rC(r)),
                  },
                ]
              : [],
          )
          .concat(
            canP && showI && showG
              ? [
                  {
                    k: "_u",
                    l: [
                      "Utilidad (ingresos - gastos - compra)",
                      "Profit after purchase",
                    ],
                    csv: (r) => rd(rU(r)),
                  },
                  {
                    k: "_p",
                    l: ["% de la compra recuperado", "% of purchase recovered"],
                    csv: (r) =>
                      rPct(r) == null ? "" : Math.round(rPct(r) * 10) / 10,
                  },
                  {
                    k: "_m",
                    l: ["Meses desde la compra", "Months since purchase"],
                    csv: (r) => mesesOp(r.data) ?? "",
                  },
                  {
                    k: "_um",
                    l: [
                      "Resultado operativo promedio por mes",
                      "Avg monthly operating result",
                    ],
                    csv: (r) => {
                      const m = mesesOp(r.data);
                      return m ? Math.round(rRes(r) / m) : "";
                    },
                  },
                ]
              : [],
          ),
        rows,
      );
    }
    const tr = e.target.closest("tr[data-id]");
    if (tr) motoProfile(all.find((x) => x.id === tr.dataset.id));
  };
}

async function motoSetCompra(r, done) {
  if (!r || lvl("motos_priv") < 2) return;
  const d = r.data;
  const p = (S._mpriv || {})[r.id];
  const x = await rcPrompt(
    T("Valor de compra · ", "Purchase price · ") + (d.placa || ""),
    [
      {
        k: "info",
        l: T("Moto", "Bike"),
        v: esc([d.marca, d.modelo, d.anio].filter(Boolean).join(" ")),
      },
      {
        k: "v",
        l: T("Precio de compra", "Purchase price"),
        t: "money",
        v: p && num(p.data.precioCompra) ? mIn(p.data.precioCompra) : "",
      },
    ],
    T("Guardar", "Save"),
  );
  if (!x) return;
  const v = num(x.v);
  if (v <= 0)
    return toast(
      T("Escribe el valor de compra", "Enter the purchase price"),
      1,
    );
  try {
    await saveRec(
      "motos_priv",
      p || null,
      Object.assign({}, p ? p.data : {}, { precioCompra: v }),
      null,
      r.id,
    );
    S._mpriv = null;
    S._cvFin = null;
    toast(T("Valor de compra guardado", "Purchase price saved"));
    if (done) done();
  } catch (err) {
    toast(errMsg(err), 1);
  }
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installMotosVista() {
  Object.assign(
    MOTO_LBL,
    Object.fromEntries(MODS.motos.fields.map((f) => [f.k, f.l])),
  );
}

export {
  motoCompleteness,
  MOTO_LBL,
  expPill,
  viewMotos,
  motoSetCompra,
  installMotosVista,
};
