import { loadStaff, staffName } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  addD,
  curYM,
  debounce,
  esc,
  fd,
  fmtN,
  money,
  monthName,
  norm,
  num,
  sedeN,
  today,
} from "../../core/utils.js";
import { statusPill } from "../../domain/pagos.js";
import { rcFixStock } from "./correccion-unidades.js";
import {
  RC_COL,
  RC_EST,
  canCost,
  rcArt,
  rcArts,
  rcCost,
  rcLoad,
  rcName,
  rcUnits,
  rcUtil,
  rcValor,
} from "./datos.js";
import { rcReceipt, rcReceive, rcSell } from "./recepcion-y-venta.js";
import { rcLoc, rcTransfer } from "./traslados.js";
import { rcUnit } from "./unidad.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import {
  AZUL,
  columnas,
  ejeMes,
  mesesHasta,
  ponerGraficas,
  promedio,
  ranking,
} from "../../ui/graficas.js";
import { csvExport } from "../../ui/list.js";
import { reposicion } from "./reposicion.js";
import { modal } from "../../ui/modal.js";
import { msIs, msOpt } from "../../ui/multi-select.js";

async function viewRevcore(el) {
  el.innerHTML = '<div class="spin"></div>';
  await Promise.all([rcLoad(), loadStaff()]);
  const st =
    S.params.rc2 ||
    (S.params.rc2 = { tab: "res", q: "", est: "", art: "", ym: "" });
  if (st.loc === undefined) st.loc = S.sede === "ALL" ? "" : S.sede;
  const unitsAll = rcUnits();
  const arts = rcArts(),
    units = st.loc ? unitsAll.filter((u) => rcLoc(u) === st.loc) : unitsAll,
    can2 = lvl("revcore") >= 2,
    cc = canCost();
  const sold = units.filter((u) => u.data.venta && u.data.estado === "Vendido");
  const TABS = [
    ["res", T("Resumen", "Overview")],
    ["inv", T("Artículos", "Items")],
    ["units", T("Unidades / seriales", "Units / serials")],
    ["sales", T("Ventas", "Sales")],
    ["cli", T("Clientes", "Customers")],
    ["ing", T("Ingresos de inventario", "Stock receipts")],
  ];
  let h = `<div class="tabs">${TABS.map((t) => `<button data-tab="${t[0]}" class="${st.tab === t[0] ? "on" : ""}">${t[1]}</button>`).join("")}</div>`;
  h += `<div class="toolbar">${["units", "sales", "cli", "inv", "ing"].includes(st.tab) ? `<div class="search">${ic("search")}<input data-q placeholder="${T("Buscar serial, clave, cliente, cédula, artículo…", "Search serial, key, customer, ID, item…")}" value="${esc(st.q)}"></div>` : ""}<div class="seg">${[
    ["", T("Ambas sedes", "Both")],
    ["MED", "Medellín"],
    ["BOG", "Bogotá"],
  ]
    .map(
      ([k, l]) =>
        `<button data-rloc="${k}" class="${st.loc === k ? "on" : ""}">${l}</button>`,
    )
    .join(
      "",
    )}</div><div class="sp"></div>${can2 ? `<button class="btn" data-trf>${ic("swap", 15)} ${T("Trasladar", "Transfer")}</button><button class="btn" data-in>${ic("dl", 15)} ${T("Ingresar unidades", "Receive units")}</button><button class="btn dark" data-sell>${ic("tag", 15)} ${T("Registrar venta", "Record sale")}</button><button class="btn pri" data-newi>${ic("plus", 15)} ${T("Artículo", "Item")}</button>` : ""}</div><div data-rb></div>`;
  el.innerHTML = h;
  const rb = $("[data-rb]", el);
  const q = norm(st.q);
  const artRow = (a) => {
    const us = units.filter((u) => u.ref === a.id);
    const c = (e) => us.filter((u) => u.data.estado === e).length;
    const dl = (l) =>
      unitsAll.filter(
        (u) =>
          u.ref === a.id && rcLoc(u) === l && u.data.estado === "Disponible",
      ).length;
    return {
      a,
      us,
      dMED: dl("MED"),
      dBOG: dl("BOG"),
      disp: c("Disponible"),
      res: c("Reservada"),
      vend: c("Vendido"),
      int: c("Uso interno"),
      gar: c("Garantía"),
    };
  };
  if (st.tab === "res") {
    const ym = curYM();
    const sm = sold.filter((u) => String(u.data.venta.fecha).startsWith(ym));
    const disp = units.filter((u) => u.data.estado === "Disponible");
    const vDisp = disp.reduce(
        (s, u) => s + num((rcArt(u.ref) || { data: {} }).data.precio),
        0,
      ),
      cDisp = disp.reduce((s, u) => s + rcCost(u), 0);
    const tot = sold.reduce((s, u) => s + rcValor(u.data.venta), 0),
      totM = sm.reduce((s, u) => s + rcValor(u.data.venta), 0);
    let b = `<div class="grid g4" style="margin-bottom:10px"><div class="card kpi"><div class="l">${T("Unidades disponibles", "Units available")}</div><div class="v">${disp.length}</div><div class="s">${T("A precio de venta", "At list price")}: ${money(vDisp)}${cc ? ` · ${T("costo", "cost")} ${money(cDisp)}` : ""}</div></div><div class="card kpi"><div class="l">${T("Vendidas este mes", "Sold this month")}</div><div class="v">${sm.length}</div><div class="s">${money(totM)}${cc ? ` · ${T("utilidad", "profit")} ${money(sm.reduce((s, u) => s + rcUtil(u), 0))}` : ""}</div></div><div class="card kpi"><div class="l">${T("Ventas totales", "Total sales")}</div><div class="v">${money(tot)}</div><div class="s">${sold.length} ${T("unidades", "units")}${cc ? ` · ${T("utilidad", "profit")} ${money(sold.reduce((s, u) => s + rcUtil(u), 0))}` : ""}</div></div><div class="card kpi"><div class="l">${T("Clientes", "Customers")}</div><div class="v">${new Set(sold.map((u) => u.data.venta.doc || norm(u.data.venta.cliente))).size}</div><div class="s">${units.filter((u) => u.data.estado === "Uso interno").length} ${T("en uso interno", "in internal use")} · ${units.filter((u) => u.data.estado === "Reservada").length} ${T("reservadas", "reserved")}</div></div></div>`;
    const pts = mesesHasta(ym, 12).map((m, i) => {
      const L = sold.filter((u) => String(u.data.venta.fecha).startsWith(m)),
        v = L.reduce((s, u) => s + rcValor(u.data.venta), 0);
      return {
        ...ejeMes(m, i),
        v: [v],
        tip: `${monthName(m)}\n${T("Ventas", "Sales")}: ${money(v)}\n${L.length} ${T("unidad(es)", "unit(s)")}${cc ? `\n${T("Utilidad", "Profit")}: ${money(L.reduce((s, u) => s + rcUtil(u), 0))}` : ""}`,
      };
    });
    const prom = promedio(pts);
    const desde = addD(today(), -89);
    const rep = reposicion(
      arts.map((a) => ({
        id: a.id,
        nombre: a.data.nombre,
        disp: units.filter(
          (u) => u.ref === a.id && u.data.estado === "Disponible",
        ).length,
        vend: sold.filter(
          (u) => u.ref === a.id && String(u.data.venta.fecha) >= desde,
        ).length,
        precio: num(a.data.precio),
      })),
    );
    const parado = rep.quietos.reduce((s, x) => s + x.disp * x.precio, 0);
    ponerGraficas();
    b += `<div class="grid g2" style="align-items:start;margin-bottom:10px"><div class="card pad"><h3 style="margin-bottom:8px">${T("Ventas de los últimos 12 meses", "Sales, last 12 months")}</h3>${columnas(pts, { series: [{ n: T("Ventas", "Sales"), c: AZUL }], ref: prom ? { v: prom, n: T("Promedio mensual", "Monthly average") } : null })}</div>
      <div class="card pad"><h3>${T("Qué reponer primero", "What to restock first")}</h3><p class="gx-lee">${T("Unidades vendidas en los últimos 90 días y para cuánto alcanza lo disponible a ese ritmo.", "Units sold in the last 90 days and how long the available stock lasts at that pace.")}${rep.quietos.length ? ` ${T("Sin ventas en 90 días y con existencias", "In stock with no sales in 90 days")}: <b>${rep.quietos.length} ${T("artículo(s)", "item(s)")}</b> (${money(parado)}).` : ""}</p>${ranking(
        rep.mueven.map((x) => ({
          k: x.id,
          t: `${esc(x.nombre)} ${x.urge ? `<span class="pill ${x.disp ? "amber" : "red"}">${x.disp ? T("reponer", "restock") : T("agotado", "out")}</span>` : ""}<br><small>${x.disp ? `${T("Quedan", "Left")} ${x.disp} · ${T("alcanza para", "lasts")} ${x.meses < 1 ? `${Math.round(x.meses * 30)} ${T("días", "days")}` : `${fmtN(Math.round(x.meses * 10) / 10)} ${x.meses < 1.05 ? T("mes", "month") : T("meses", "months")}`}` : T("No queda ninguna disponible", "None available")}</small>`,
          v: x.vend,
        })),
        {
          attr: "art",
          max: 6,
          parte: false,
          fmt: (v) => `${fmtN(v)} ${T("vend.", "sold")}`,
        },
      )}</div></div>
      <div class="grid" style="margin-bottom:10px">
      <div class="card pad"><h3 style="margin-bottom:8px">${T("Últimas ventas", "Latest sales")}</h3>${
        sold
          .slice()
          .sort((a, b) =>
            String(b.data.venta.fecha).localeCompare(
              String(a.data.venta.fecha),
            ),
          )
          .slice(0, 6)
          .map(
            (u) =>
              `<div class="alert-row" data-u="${u.id}" style="cursor:pointer;padding:8px 0"><div class="ic">${ic("tag")}</div><div style="min-width:0"><div class="t">${esc(u.data.venta.cliente)} · ${money(rcValor(u.data.venta))}</div><div class="d">${fd(u.data.venta.fecha)} · ${esc(rcName(u))} · ${esc(u.data.serial)}</div></div></div>`,
          )
          .join("") || `<p class="muted small">—</p>`
      }</div></div>`;
    b += `<div class="card pad"><h3 style="margin-bottom:8px">${T("Existencias por artículo", "Stock by item")}</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Artículo", "Item")}</th><th class="num">${T("Disponibles", "Available")}${st.loc ? " · " + sedeN(st.loc) : ""}</th>${st.loc ? "" : `<th class="num">Medellín</th><th class="num">Bogotá</th>`}<th class="num">${T("Reservadas", "Reserved")}</th><th class="num">${T("Vendidas", "Sold")}</th><th class="num">${T("Uso interno", "Internal")}</th><th class="num">${T("Precio", "Price")}</th>${cc ? `<th class="num">${T("Costo", "Cost")}</th><th class="num">${T("Margen", "Margin")}</th>` : ""}</tr></thead><tbody>${arts
      .map((a) => {
        const r = artRow(a);
        const p = num(a.data.precio),
          c = S.rcPriv[a.id] ? num(S.rcPriv[a.id].data.costo) : 0;
        return `<tr data-a="${a.id}"><td><b>${esc(a.data.nombre)}</b><div class="small muted">${esc([a.data.categoria, a.data.sku].filter(Boolean).join(" · "))}</div></td><td class="num"><b class="${r.disp <= num(a.data.min) ? "r" : ""}">${r.disp}</b>${isSuper() ? ` <button class="btn sm ghost" data-rfx="${a.id}" title="${T("Corregir existencia", "Fix stock")}" style="padding:2px 5px">${ic("edit", 13)}</button>` : ""}</td>${st.loc ? "" : `<td class="num">${r.dMED}</td><td class="num">${r.dBOG}</td>`}<td class="num">${r.res || ""}</td><td class="num">${r.vend || ""}</td><td class="num">${r.int || ""}</td><td class="num">${money(p)}</td>${cc ? `<td class="num">${money(c)}</td><td class="num ${p < c ? "r" : ""}">${p ? Math.round(((p - c) / p) * 100) + "%" : ""}</td>` : ""}</tr>`;
      })
      .join("")}</tbody></table></div></div>`;
    rb.innerHTML = b;
  } else if (st.tab === "inv") {
    const rows = arts.filter(
      (a) => !q || norm(JSON.stringify(a.data)).includes(q),
    );
    rb.innerHTML = rows.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Categoría", "Category")}</th><th>${T("Artículo", "Item")}</th><th>SKU</th><th class="num">${T("Disponibles", "Available")}${st.loc ? " · " + sedeN(st.loc) : ""}</th>${st.loc ? "" : `<th class="num">Medellín</th><th class="num">Bogotá</th>`}<th class="num">${T("Vendidas", "Sold")}</th><th class="num">${T("Precio", "Price")}</th><th class="num">${T("Desc. máx", "Max disc.")}</th>${cc ? `<th class="num">${T("Costo", "Cost")}</th>` : ""}</tr></thead><tbody>${rows
          .map((a) => {
            const r = artRow(a);
            return `<tr data-a="${a.id}"><td class="small">${esc(a.data.categoria || "")}${a.data.subcategoria ? " / " + esc(a.data.subcategoria) : ""}</td><td><b>${esc(a.data.nombre)}</b><div class="small muted">${esc(a.data.marca || "")}</div></td><td class="small">${esc(a.data.sku || "")}</td><td class="num"><b>${r.disp}</b>${isSuper() ? ` <button class="btn sm ghost" data-rfx="${a.id}" title="${T("Corregir existencia", "Fix stock")}" style="padding:2px 5px">${ic("edit", 13)}</button>` : ""}</td>${st.loc ? "" : `<td class="num">${r.dMED}</td><td class="num">${r.dBOG}</td>`}<td class="num">${r.vend}</td><td class="num">${money(a.data.precio)}</td><td class="num">${num(a.data.descMax)}%</td>${cc ? `<td class="num">${S.rcPriv[a.id] ? money(S.rcPriv[a.id].data.costo) : ""}</td>` : ""}</tr>`;
          })
          .join("")}</tbody></table></div>`
      : `<div class="card empty"><h3>${T("Aún no hay artículos", "No items yet")}</h3></div>`;
  } else if (st.tab === "units") {
    let rows = units
      .filter(
        (u) =>
          msIs(st.est, u.data.estado) &&
          msIs(st.art, u.ref) &&
          (!q || norm(JSON.stringify(u.data) + " " + rcName(u)).includes(q)),
      )
      .sort((a, b) =>
        (rcName(a) + a.data.serial).localeCompare(
          rcName(b) + b.data.serial,
          "es",
          { numeric: true },
        ),
      );
    rb.innerHTML = `<div class="toolbar"><select data-est><option value="">${T("Todos los estados", "All statuses")}</option>${msOpt(st.est)}${RC_EST.map((e) => `<option ${st.est === e ? "selected" : ""} value="${e}">${tr(e)} (${units.filter((u) => u.data.estado === e).length})</option>`).join("")}</select><select data-art><option value="">${T("Todos los artículos", "All items")}</option>${msOpt(st.art)}${arts.map((a) => `<option value="${a.id}" ${st.art === a.id ? "selected" : ""}>${esc(a.data.nombre)}</option>`).join("")}</select><div class="sp"></div><span class="small muted">${rows.length} ${T("unidades", "units")}</span><button class="btn sm" data-csvu>${ic("dl", 15)} CSV</button></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Serial / código", "Serial / code")}</th><th>${T("Clave", "Key")}</th><th>${T("Artículo", "Item")}</th><th>${T("Estado", "Status")}</th><th>${T("Sede", "Location")}</th><th>${T("Ingreso", "Received")}</th><th>${T("Cliente / destino", "Customer / use")}</th><th>${T("Fecha venta", "Sale date")}</th>${cc ? `<th class="num">${T("Costo", "Cost")}</th>` : ""}</tr></thead><tbody>${rows
      .map((u) => {
        const v = u.data.venta || {};
        return `<tr data-u="${u.id}"><td><b>${esc(u.data.serial)}</b>${u.data.notas && /verificar/i.test(u.data.notas) ? ' <span title="' + esc(u.data.notas) + '">⚠</span>' : ""}</td><td class="small">${esc(u.data.clave || "")}</td><td>${esc(rcName(u))}</td><td>${statusPill(u.data.estado, RC_COL)}</td><td class="small">${esc(sedeN(rcLoc(u)))}</td><td class="nw small">${fd(u.data.fIngreso)}</td><td>${esc(v.cliente || u.data.reservaPara || "")}</td><td class="nw small">${fd(v.fecha)}</td>${cc ? `<td class="num">${money(rcCost(u))}</td>` : ""}</tr>`;
      })
      .join("")}</tbody></table></div>`;
    rb.onclick = (e) => {
      if (e.target.closest("[data-csvu]"))
        csvExport(
          "revcore_unidades",
          [
            { k: "serial", l: ["Serial", "Serial"] },
            { k: "clave", l: ["Clave", "Key"] },
            { k: "art", l: ["Artículo", "Item"], csv: (r) => rcName(r) },
            { k: "estado", l: ["Estado", "Status"] },
            { k: "fIngreso", l: ["Ingreso", "Received"] },
            { k: "proveedor", l: ["Proveedor", "Supplier"] },
            {
              k: "cli",
              l: ["Cliente", "Customer"],
              csv: (r) => (r.data.venta || {}).cliente || "",
            },
            {
              k: "fv",
              l: ["Fecha venta", "Sale date"],
              csv: (r) => (r.data.venta || {}).fecha || "",
            },
          ].concat(
            cc ? [{ k: "c", l: ["Costo", "Cost"], csv: (r) => rcCost(r) }] : [],
          ),
          rows,
        );
    };
    rb.onchange = (e) => {
      if (e.target.matches("[data-est]")) {
        st.est = e.target.value;
        viewRevcore(el);
      }
      if (e.target.matches("[data-art]")) {
        st.art = e.target.value;
        viewRevcore(el);
      }
    };
  } else if (st.tab === "sales") {
    st.sv = st.sv || "v";
    const months = [
      ...new Set(
        sold
          .map((u) => String(u.data.venta.fecha || "").slice(0, 7))
          .filter((x) => /^\d{4}-\d{2}$/.test(x)),
      ),
    ]
      .sort()
      .reverse();
    let rows = sold
      .filter(
        (u) =>
          (!st.ym || String(u.data.venta.fecha).startsWith(st.ym)) &&
          (!q || norm(JSON.stringify(u.data) + " " + rcName(u)).includes(q)),
      )
      .sort((a, b) =>
        String(b.data.venta.fecha).localeCompare(String(a.data.venta.fecha)),
      );
    const sum = (f) => rows.reduce((s, u) => s + f(u), 0);
    const gm = {};
    for (const u of rows) {
      const k = u.data.venta.ventaId || u.id;
      (gm[k] = gm[k] || []).push(u);
    }
    const groups = Object.entries(gm);
    let b = `<div class="toolbar"><div class="seg"><button data-sv="v" class="${st.sv === "v" ? "on" : ""}">${T("Por venta", "By sale")}</button><button data-sv="u" class="${st.sv === "u" ? "on" : ""}">${T("Por unidad", "By unit")}</button></div><select data-ym><option value="">${T("Todos los meses", "All months")}</option>${months.map((m) => `<option value="${m}" ${st.ym === m ? "selected" : ""}>${esc(monthName(m))}</option>`).join("")}</select><div class="sp"></div><span class="small muted">${groups.length} ${T("ventas", "sales")} · ${rows.length} ${T("unidades", "units")}</span><button class="btn sm" data-csvs>${ic("dl", 15)} CSV</button></div>
    <div class="grid g4" style="margin-bottom:10px"><div class="card kpi"><div class="l">${T("Ventas / unidades", "Sales / units")}</div><div class="v">${groups.length} / ${rows.length}</div></div><div class="card kpi"><div class="l">${T("Valor vendido", "Sold value")}</div><div class="v">${money(sum((u) => rcValor(u.data.venta)))}</div><div class="s">${T("Ahorro otorgado", "Discounts given")} ${money(sum((u) => num(u.data.venta.precio) - rcValor(u.data.venta)))}</div></div><div class="card kpi"><div class="l">${T("Envíos asumidos", "Shipping paid by us")}</div><div class="v">${money(sum((u) => num(u.data.venta.envioCosto)))}</div></div>${cc ? `<div class="card kpi"><div class="l">${T("Utilidad", "Profit")}</div><div class="v">${money(sum(rcUtil))}</div></div>` : ""}</div>`;
    if (st.sv === "v")
      b += `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Venta N.º", "Sale no.")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Artículos", "Items")}</th><th class="num">${T("Lista", "List")}</th><th class="num">${T("Valor venta", "Sale value")}</th><th class="num">${T("Envío", "Shipping")}</th>${cc ? `<th class="num">${T("Costo", "Cost")}</th><th class="num">${T("Utilidad", "Profit")}</th>` : ""}<th>${T("Vendedor", "Seller")}</th><th></th></tr></thead><tbody>${groups
        .map(([k, us]) => {
          const v = us[0].data.venta;
          const gs = (f) => us.reduce((s, u) => s + f(u), 0);
          return `<tr data-gv="${esc(k)}"><td class="nw">${fd(v.fecha)}</td><td class="small"><b>${esc(v.ventaId || "—")}</b>${v.grupo && v.grupo.promo ? `<div><span class="pill dark">${T("Promo", "Promo")}${v.grupo.promoNombre ? " " + esc(v.grupo.promoNombre) : ""}</span></div>` : ""}</td><td>${esc(v.cliente)}<div class="small muted">${esc([v.doc, v.tel].filter(Boolean).join(" · "))}</div></td><td class="small">${us.map((u) => `${esc(rcName(u))} <span class="muted">${esc(u.data.serial)}</span>`).join("<br>")}</td><td class="num">${money(gs((u) => num(u.data.venta.precio)))}</td><td class="num"><b>${money(gs((u) => rcValor(u.data.venta)))}</b></td><td class="num">${gs((u) => num(u.data.venta.envio)) ? money(gs((u) => num(u.data.venta.envio))) : ""}</td>${cc ? `<td class="num">${money(gs(rcCost))}</td><td class="num ${gs(rcUtil) < 0 ? "r" : ""}">${money(gs(rcUtil))}</td>` : ""}<td class="small">${esc(v.vendedor ? staffName(v.vendedor) : "")}</td><td><button class="btn sm" data-rcp="${esc(k)}">${ic("ticket", 14)}</button></td></tr>`;
        })
        .join("")}</tbody></table></div>`;
    else
      b += `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Serial", "Serial")}</th><th>${T("Artículo", "Item")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Moto", "Bike")}</th><th class="num">${T("Lista", "List")}</th><th class="num">${T("Desc.", "Disc.")}</th><th class="num">${T("Valor venta", "Sale value")}</th><th class="num">${T("Envío asumido", "Our shipping")}</th>${cc ? `<th class="num">${T("Costo", "Cost")}</th><th class="num">${T("Utilidad", "Profit")}</th>` : ""}<th>${T("Venta N.º", "Sale no.")}</th></tr></thead><tbody>${rows
        .map((u) => {
          const v = u.data.venta;
          return `<tr data-u="${u.id}"><td class="nw">${fd(v.fecha)}</td><td><b>${esc(u.data.serial)}</b></td><td class="small">${esc(rcName(u))}</td><td>${esc(v.cliente)}</td><td class="small">${esc(v.moto || "")}</td><td class="num">${money(v.precio)}</td><td class="num">${num(v.desc) ? fmtN(v.desc) + "%" : ""}</td><td class="num"><b>${money(rcValor(v))}</b></td><td class="num">${num(v.envioCosto) ? money(v.envioCosto) : ""}</td>${cc ? `<td class="num">${money(rcCost(u))}</td><td class="num ${rcUtil(u) < 0 ? "r" : ""}">${money(rcUtil(u))}</td>` : ""}<td class="small">${esc(v.ventaId || "")}</td></tr>`;
        })
        .join("")}</tbody></table></div>`;
    rb.innerHTML = b;
    rb.onchange = (e) => {
      if (e.target.matches("[data-ym]")) {
        st.ym = e.target.value;
        viewRevcore(el);
      }
    };
    rb.onclick = (e) => {
      const sv = e.target.closest("[data-sv]");
      if (sv) {
        st.sv = sv.dataset.sv;
        viewRevcore(el);
        return;
      }
      const rp = e.target.closest("[data-rcp]");
      if (rp) {
        e.stopPropagation();
        return rcReceipt(rp.dataset.rcp);
      }
      const gv = e.target.closest("tr[data-gv]");
      if (gv) {
        const us = gm[gv.dataset.gv];
        return rcUnit(us[0].id);
      }
      if (e.target.closest("[data-csvs]"))
        csvExport(
          "revcore_ventas",
          [
            {
              k: "f",
              l: ["Fecha", "Date"],
              csv: (r) => r.data.venta.fecha,
            },
            {
              k: "vid",
              l: ["Venta N.º", "Sale no."],
              csv: (r) => r.data.venta.ventaId || "",
            },
            {
              k: "pr",
              l: ["Promoción", "Promo"],
              csv: (r) =>
                (r.data.venta.grupo || {}).promo
                  ? r.data.venta.grupo.promoNombre || "Sí"
                  : "",
            },
            { k: "serial", l: ["Serial", "Serial"] },
            { k: "clave", l: ["Clave", "Key"] },
            { k: "a", l: ["Artículo", "Item"], csv: (r) => rcName(r) },
            {
              k: "c",
              l: ["Cliente", "Customer"],
              csv: (r) => r.data.venta.cliente,
            },
            {
              k: "d",
              l: ["Cédula", "ID"],
              csv: (r) => r.data.venta.doc || "",
            },
            {
              k: "t",
              l: ["Celular", "Phone"],
              csv: (r) => r.data.venta.tel || "",
            },
            {
              k: "e",
              l: ["Correo", "Email"],
              csv: (r) => r.data.venta.correo || "",
            },
            {
              k: "m",
              l: ["Moto", "Bike"],
              csv: (r) => r.data.venta.moto || "",
            },
            {
              k: "p",
              l: ["Precio lista", "List"],
              csv: (r) => r.data.venta.precio,
            },
            {
              k: "v",
              l: ["Valor venta", "Sale value"],
              csv: (r) => rcValor(r.data.venta),
            },
            {
              k: "en",
              l: ["Envío cobrado", "Shipping charged"],
              csv: (r) => r.data.venta.envio || 0,
            },
            {
              k: "enc",
              l: ["Envío asumido", "Our shipping"],
              csv: (r) => r.data.venta.envioCosto || 0,
            },
          ].concat(
            cc
              ? [
                  {
                    k: "co",
                    l: ["Costo", "Cost"],
                    csv: (r) => rcCost(r),
                  },
                  {
                    k: "u",
                    l: ["Utilidad", "Profit"],
                    csv: (r) => rcUtil(r),
                  },
                ]
              : [],
          ),
          rows,
        );
    };
  } else if (st.tab === "cli") {
    const map = {};
    for (const u of sold) {
      const v = u.data.venta;
      const k = (v.doc || "").replace(/\D/g, "") || norm(v.cliente);
      const c =
        map[k] ||
        (map[k] = {
          nombre: v.cliente,
          doc: v.doc || "",
          tel: v.tel || "",
          correo: v.correo || "",
          compras: [],
          motos: new Set(),
        });
      c.compras.push(u);
      if (v.moto) c.motos.add(v.moto);
      if (!c.tel && v.tel) c.tel = v.tel;
      if (!c.correo && v.correo) c.correo = v.correo;
    }
    let rows = Object.entries(map)
      .filter(
        ([k, c]) =>
          !q ||
          norm(c.nombre + " " + c.doc + " " + c.tel + " " + c.correo).includes(
            q,
          ),
      )
      .sort(
        (a, b) =>
          b[1].compras.reduce((s, u) => s + rcValor(u.data.venta), 0) -
          a[1].compras.reduce((s, u) => s + rcValor(u.data.venta), 0),
      );
    rb.innerHTML = rows.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Cliente", "Customer")}</th><th>${T("Cédula", "ID")}</th><th>${T("Celular", "Phone")}</th><th>${T("Correo", "Email")}</th><th>${T("Motos", "Bikes")}</th><th class="num">${T("Compras", "Purchases")}</th><th class="num">${T("Total comprado", "Total bought")}</th><th>${T("Última compra", "Last purchase")}</th></tr></thead><tbody>${rows
          .map(
            ([k, c]) =>
              `<tr data-cli="${esc(k)}"><td><b>${esc(c.nombre)}</b></td><td class="small">${esc(c.doc)}</td><td class="small">${esc(c.tel)}</td><td class="small">${esc(c.correo)}</td><td class="small">${esc([...c.motos].join(", "))}</td><td class="num">${c.compras.length}</td><td class="num">${money(c.compras.reduce((s, u) => s + rcValor(u.data.venta), 0))}</td><td class="nw">${fd(
                c.compras
                  .map((u) => u.data.venta.fecha)
                  .sort()
                  .pop(),
              )}</td></tr>`,
          )
          .join("")}</tbody></table></div>`
      : `<div class="card empty">${T("Sin clientes aún", "No customers yet")}</div>`;
    rb.onclick = (e) => {
      const tr = e.target.closest("tr[data-cli]");
      if (!tr) return;
      const c = map[tr.dataset.cli];
      const m = modal(
        esc(c.nombre),
        `<div class="kv" style="margin-bottom:14px"><div><label>${T("Cédula", "ID")}</label><span>${esc(c.doc || "—")}</span></div><div><label>${T("Celular", "Phone")}</label><span>${esc(c.tel || "—")}</span></div><div><label>${T("Correo", "Email")}</label><span>${esc(c.correo || "—")}</span></div><div><label>${T("Motos", "Bikes")}</label><span>${esc([...c.motos].join(", ") || "—")}</span></div></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Artículo", "Item")}</th><th>Serial</th><th class="num">${T("Valor", "Amount")}</th></tr></thead><tbody>${c.compras.map((u) => `<tr data-u="${u.id}"><td>${fd(u.data.venta.fecha)}</td><td>${esc(rcName(u))}</td><td>${esc(u.data.serial)}</td><td class="num">${money(rcValor(u.data.venta))}</td></tr>`).join("")}</tbody></table></div>`,
        {
          foot: `<button class="btn pri" data-x>${T("Cerrar", "Close")}</button>`,
        },
      );
      m.addEventListener("click", (ev) => {
        const t = ev.target.closest("tr[data-u]");
        if (t) {
          m.remove();
          rcUnit(t.dataset.u);
        }
      });
    };
  } else if (st.tab === "ing") {
    const g = {};
    for (const u of units) {
      const d = u.data;
      const k = [
        d.fIngreso || "",
        d.proveedor || "",
        d.factura || "",
        u.ref,
      ].join("|");
      (g[k] = g[k] || []).push(u);
    }
    let rows = Object.entries(g)
      .filter(
        ([k, us]) =>
          !q ||
          norm(
            k +
              " " +
              rcName(us[0]) +
              " " +
              us.map((u) => u.data.serial).join(" "),
          ).includes(q),
      )
      .sort((a, b) => b[0].localeCompare(a[0]));
    rb.innerHTML = `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha de ingreso", "Received on")}</th><th>${T("Proveedor", "Supplier")}</th><th>${T("Factura", "Invoice")}</th><th>${T("Artículo", "Item")}</th><th class="num">${T("Unidades", "Units")}</th><th class="num">${T("Aún disponibles", "Still available")}</th>${cc ? `<th class="num">${T("Costo total", "Total cost")}</th>` : ""}</tr></thead><tbody>${rows
      .map(([k, us]) => {
        const [f, p, fa] = k.split("|");
        return `<tr data-g="${esc(k)}"><td class="nw">${f ? fd(f) : `<span class="muted small">${T("Sin fecha", "No date")}</span>`}</td><td>${esc(p)}</td><td class="small">${esc(fa)}</td><td>${esc(rcName(us[0]))}</td><td class="num">${us.length}</td><td class="num">${us.filter((u) => u.data.estado === "Disponible").length}</td>${cc ? `<td class="num">${money(us.reduce((s, u) => s + rcCost(u), 0))}</td>` : ""}</tr>`;
      })
      .join("")}</tbody></table></div>`;
    rb.onclick = (e) => {
      const tr = e.target.closest("tr[data-g]");
      if (!tr) return;
      const us = g[tr.dataset.g];
      const m = modal(
        T("Unidades del ingreso", "Units in this receipt"),
        `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Serial</th><th>${T("Clave", "Key")}</th><th>${T("Estado", "Status")}</th><th>${T("Cliente", "Customer")}</th></tr></thead><tbody>${us.map((u) => `<tr data-u="${u.id}"><td><b>${esc(u.data.serial)}</b></td><td>${esc(u.data.clave || "")}</td><td>${statusPill(u.data.estado, RC_COL)}</td><td>${esc((u.data.venta || {}).cliente || "")}</td></tr>`).join("")}</tbody></table></div>`,
        {
          foot: `<button class="btn pri" data-x>${T("Cerrar", "Close")}</button>`,
        },
      );
      m.addEventListener("click", (ev) => {
        const t = ev.target.closest("tr[data-u]");
        if (t) {
          m.remove();
          rcUnit(t.dataset.u);
        }
      });
    };
  }
  const qi = $("[data-q]", el);
  if (qi)
    qi.oninput = debounce(() => {
      st.q = qi.value;
      viewRevcore(el).then(() => {
        const n = $("[data-q]", el);
        if (n) {
          n.focus();
          n.setSelectionRange(n.value.length, n.value.length);
        }
      });
    }, 300);
  el.onclick = (e) => {
    const t = e.target.closest("[data-tab]");
    if (t) {
      st.tab = t.dataset.tab;
      st.q = "";
      viewRevcore(el);
      return;
    }
    const rfx = e.target.closest("[data-rfx]");
    if (rfx) {
      e.stopPropagation();
      return rcFixStock(rfx.dataset.rfx);
    }
    const rl = e.target.closest("[data-rloc]");
    if (rl) {
      st.loc = rl.dataset.rloc;
      return viewRevcore(el);
    }
    if (e.target.closest("[data-trf]"))
      return rcTransfer(null, st.loc || "MED");
    if (e.target.closest("[data-newi]"))
      return openForm("revcore", null, { preset: { kind: "item" } });
    if (e.target.closest("[data-in]")) return rcReceive();
    if (e.target.closest("[data-sell]")) return rcSell();
    const a = e.target.closest("tr[data-a], button[data-art]");
    if (a) return showDetail("revcore", rcArt(a.dataset.a || a.dataset.art));
    const u = e.target.closest("[data-u]");
    if (u && !e.target.closest(".ov")) return rcUnit(u.dataset.u);
  };
}

export { viewRevcore };
