import { load } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  curYM,
  debounce,
  esc,
  fd,
  fmtN,
  money,
  monthName,
  norm,
  num,
  plateH,
} from "../../core/utils.js";
import { DANO_COL, danoEstado, danoTotal } from "../../domain/estados.js";
import { statusPill, sumL } from "../../domain/pagos.js";
import { CLI_GEN, CLI_TAG, cliDoc } from "./modulo.js";
import { cliEmpCur, cliOf, lvlEmpC } from "./por-empresa.js";
import { cvFicha } from "../compraventa/vista.js";
import { ingNeto } from "../ingresos/bold-software.js";
import { iEmp, lvlEmpI } from "../ingresos/por-empresa.js";
import { ingUSD, usdTxt } from "../ingresos/ventas-usd.js";
import { rcLoad, rcName, rcValor } from "../revcore/datos.js";
import { rcUnit } from "../revcore/unidad.js";
import { showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { csvExport } from "../../ui/list.js";
import { closeDrawer } from "../../ui/modal.js";
import { msIs, msOpt } from "../../ui/multi-select.js";

/* Vista de clientes */
/* ===== Ingresos por cliente: una sola fuente (Ventas e ingresos) y cada ingreso asignado a UN solo cliente =====
   · Ventas e ingresos es el libro de ingresos: los pagos de contratos, las ventas de Compraventa y los depósitos afectados
     ya crean allí su propio registro (contratoId / cventaId), así que solo se suman los ingresos.
   · De Contratos solo se suma un pago que NO tenga su ingreso en Ventas e ingresos (respaldo), nunca los dos.
   · Asignación: primero por documento (y documentos alternos); si el ingreso no trae documento, por nombre (y nombres alternos).
     Si un nombre coincide con varios clientes, gana el que tiene documento registrado y luego el más antiguo. */
const ingValor = (d) => num(d.total) || num(d.precio) * num(d.cantidad || 1);

function cliIngIndex(per, emp) {
  const E = emp || "CSF Rentals",
    cs = cliOf(E),
    I = (S.cache.ingresos || []).filter((r) => iEmp(r.data) === E),
    CT = E === "CSF Rentals" ? S.cache.contratos || [] : [];
  const byDoc = new Map(),
    byName = new Map();
  const add = (m, k, c) => {
    if (!k) return;
    const a = m.get(k);
    if (a) {
      if (!a.includes(c)) a.push(c);
    } else m.set(k, [c]);
  };
  for (const c of cs) {
    const d = c.data;
    for (const x of [d.doc, ...(d.docsAlt || [])]) {
      const k = cliDoc(x);
      if (k.length >= 5) add(byDoc, k, c);
    }
    for (const x of [d.nombre, ...(d.nombresAlt || [])]) {
      const k = norm(x || "")
        .replace(/\s+/g, " ")
        .trim();
      if (k && !CLI_GEN.includes(k)) add(byName, k, c);
    }
  }
  const hasDoc = (c) =>
    cliDoc(c.data.doc).length >= 5 ||
    (c.data.docsAlt || []).some((x) => cliDoc(x).length >= 5);
  const pick = (a) =>
    a.length === 1
      ? a[0]
      : a
          .slice()
          .sort(
            (x, y) =>
              (hasDoc(y) ? 1 : 0) - (hasDoc(x) ? 1 : 0) ||
              String(x.created_at || "").localeCompare(
                String(y.created_at || ""),
              ),
          )[0];
  const find = (n, doc, cel) => {
    const dd = cliDoc(doc);
    if (dd.length >= 5) {
      const a = byDoc.get(dd);
      if (a) return pick(a);
    }
    const nk = norm(n || "")
      .replace(/\s+/g, " ")
      .trim();
    if (!nk || CLI_GEN.includes(nk)) return null;
    let a = byName.get(nk);
    if (!a) return null;
    if (dd.length >= 5) {
      const b = a.filter((c) => !hasDoc(c));
      if (!b.length) return null;
      a = b;
    }
    if (a.length > 1 && cel) {
      const c7 = String(cel).replace(/\D/g, "").slice(-7);
      const b = a.filter(
        (c) =>
          String(c.data.cel || "")
            .replace(/\D/g, "")
            .slice(-7) === c7,
      );
      if (b.length) a = b;
    }
    return pick(a);
  };
  const ok = (f) => !per || String(f || "").startsWith(per);
  const M = new Map(),
    ids = new Set();
  let sinT = 0,
    sinN = 0,
    tot = 0;
  const put = (c, v, f, id, src, nt, u) => {
    let x = M.get(c.id);
    if (!x)
      M.set(
        c.id,
        (x = { t: 0, n: 0, last: "", ids: [], ct: 0, net: 0, usd: 0 }),
      );
    x.t += v;
    x.net += nt == null ? v : nt;
    x.usd += u || 0;
    x.n++;
    if (String(f) > x.last) x.last = String(f || "");
    if (id) x.ids.push(id);
    if (src === "ct") x.ct += v;
  };
  for (const r of I) {
    ids.add(r.id);
    if (!ok(r.data.fecha)) continue;
    const v = ingValor(r.data);
    tot += v;
    const c = find(r.data.cliente, r.data.doc, r.data.cel);
    if (c)
      put(
        c,
        v,
        r.data.fecha,
        r.id,
        "ing",
        E !== "CSF Rentals" ? ingNeto(r.data) : null,
        E !== "CSF Rentals" && typeof ingUSD === "function"
          ? ingUSD(r.data).usd
          : 0,
      );
    else {
      sinT += v;
      sinN++;
    }
  }
  for (const r of CT) {
    const d = r.data;
    for (const p of Array.isArray(d.pagos) ? d.pagos : []) {
      if (p.ingresoId && ids.has(p.ingresoId)) continue;
      if (!ok(p.fecha)) continue;
      const v = num(p.valor);
      if (!v) continue;
      tot += v;
      const c = find(d.cliente, d.doc, d.cel);
      if (c) put(c, v, p.fecha, null, "ct");
      else {
        sinT += v;
        sinN++;
      }
    }
  }
  return { M, tot, sinT, sinN, find };
}

async function viewClientes(el) {
  el.innerHTML = '<div class="spin"></div>';
  const CE = cliEmpCur(),
    SWc = CE !== "CSF Rentals";
  const canI = lvl("ingresos") >= 1 && lvlEmpI(CE) >= 1;
  await Promise.all([
    load("clientes"),
    canI ? load("ingresos") : null,
    canI && lvl("contratos") >= 1 ? load("contratos").catch(() => null) : null,
  ]);
  const st = S.params.cli || (S.params.cli = { q: "", tag: "", lim: 200 });
  st.ord = st.ord || (canI ? "ingD" : "az");
  st.per = st.per || "";
  st.con = st.con || "";
  const all = cliOf(CE);
  const ym = curYM(),
    yr = ym.slice(0, 4);
  const IX = canI ? cliIngIndex(st.per, CE) : null;
  const G = (c) => (IX && IX.M.get(c.id)) || { t: 0, n: 0, last: "", net: 0 };
  const q = norm(st.q);
  let rows = all.filter(
    (c) =>
      msIs(st.tag, c.data.etiqueta) &&
      (!q ||
        norm(
          [
            c.data.nombre,
            c.data.doc,
            c.data.cel,
            c.data.correo,
            c.data.pais,
            c.data.empresa,
            ...(c.data.nombresAlt || []),
            ...(c.data.docsAlt || []),
          ].join(" "),
        ).includes(q)),
  );
  if (IX && st.con === "si") rows = rows.filter((c) => G(c).t > 0);
  if (IX && st.con === "no") rows = rows.filter((c) => !G(c).t);
  const az = (a, b) =>
    String(a.data.nombre || "")
      .trim()
      .localeCompare(String(b.data.nombre || "").trim(), "es", {
        sensitivity: "base",
        numeric: true,
      });
  const O = {
    az,
    za: (a, b) => -az(a, b),
    ingD: (a, b) => G(b).t - G(a).t || az(a, b),
    ingA: (a, b) =>
      (G(a).t > 0 ? 0 : 1) - (G(b).t > 0 ? 0 : 1) ||
      G(a).t - G(b).t ||
      az(a, b),
    nD: (a, b) => G(b).n - G(a).n || G(b).t - G(a).t,
    ult: (a, b) =>
      String(G(b).last).localeCompare(String(G(a).last)) || az(a, b),
    nuevo: (a, b) =>
      String(b.data.desde || b.created_at || "").localeCompare(
        String(a.data.desde || a.created_at || ""),
      ),
  };
  rows.sort(O[st.ord] || az);
  const conI = IX ? all.filter((c) => G(c).t > 0) : [];
  const sumR = rows.reduce((s, c) => s + G(c).t, 0);
  const top = IX ? all.slice().sort((a, b) => G(b).t - G(a).t)[0] : null;
  const perL = st.per ? T("en ", "in ") + st.per : T("histórico", "all time");
  let h = `<div class="page-h"><div><p>${SWc ? T(`Base de datos de clientes de ${CE}. Se alimenta sola con cada venta registrada en Ventas e ingresos de ${CE}, y también puedes crear clientes manualmente. No se mezcla con los clientes de CSF Rentals.`, `Customer database of ${CE}.`) : T("Base de datos de clientes. Se alimenta sola con cada reserva, depósito, venta, multa o daño que se registre, y también puedes crear clientes manualmente. En los formularios, al escribir el nombre o el documento aparecen los clientes registrados para llenar sus datos.", "Customer database. It fills itself with every booking, deposit, sale, fine or damage recorded, and you can add customers manually.")}</p></div>${lvlEmpC(CE) >= 2 ? `<button class="btn pri" data-new>${ic("plus", 16)} ${T("Nuevo cliente", "New customer")}</button>` : ""}</div>
  <div class="grid g4" style="margin-bottom:12px">${IX ? `<div class="card kpi"><div class="l">${T("Ingresos de clientes", "Customer revenue")} · ${esc(perL)}</div><div class="v" style="color:var(--green)">${money(IX.tot - IX.sinT)}</div><div class="s">${fmtN(conI.length)} ${T("clientes con ingresos", "customers with revenue")} · ${T("promedio", "avg.")} ${money(conI.length ? (IX.tot - IX.sinT) / conI.length : 0)}${SWc ? ` · ${T("disponible", "net")} ${money(conI.reduce((s, c) => s + (G(c).net || 0), 0))}` : ""}</div></div>` : ""}<div class="card kpi"><div class="l">${T("Clientes registrados", "Customers")}</div><div class="v">${fmtN(all.length)}</div><div class="s">${all.filter((c) => String(c.created_at || "").startsWith(ym)).length} ${T("nuevos este mes", "new this month")}</div></div>${IX ? `<div class="card kpi" ${top && G(top).t ? `data-top="${top.id}" style="cursor:pointer"` : ""}><div class="l">${T("Cliente con más ingresos", "Top customer")}</div><div class="v" style="font-size:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${top && G(top).t ? esc(top.data.nombre) : "—"}</div><div class="s">${top && G(top).t ? money(G(top).t) + " · " + G(top).n + " " + T("ingresos", "records") : ""}</div></div>` : `<div class="card kpi"><div class="l">${T("Nuevos este mes", "New this month")}</div><div class="v">${all.filter((c) => String(c.created_at || "").startsWith(ym)).length}</div></div>`}<div class="card kpi ${all.some((c) => c.data.etiqueta === "No alquilar") ? "hot" : ""}"><div class="l">${T("Frecuentes / VIP · Precaución", "Frequent / VIP · Caution")}</div><div class="v">${all.filter((c) => ["Frecuente", "VIP"].includes(c.data.etiqueta)).length} <span style="color:var(--red)">· ${all.filter((c) => ["Precaución", "No alquilar"].includes(c.data.etiqueta)).length}</span></div><div class="s">${T("Frecuentes o VIP · con precaución o no alquilar", "Frequent/VIP · caution/do not rent")}</div></div></div>
  <div class="toolbar"><div class="search">${ic("search")}<input data-q placeholder="${T("Nombre, documento, celular, correo…", "Name, ID, phone, email…")}" value="${esc(st.q)}"></div><select data-tag><option value="">${T("Toda clasificación", "Any tag")}</option>${msOpt(st.tag)}${Object.keys(
    CLI_TAG,
  )
    .map(
      (t) =>
        `<option ${st.tag === t ? "selected" : ""} value="${t}">${tr(t)}</option>`,
    )
    .join("")}</select>
   ${IX ? `<select data-cfil><option value="">${T("Con y sin ingresos", "All customers")}</option><option value="si" ${st.con === "si" ? "selected" : ""}>${T("Solo con ingresos", "With revenue")}</option><option value="no" ${st.con === "no" ? "selected" : ""}>${T("Sin ingresos", "Without revenue")}</option></select><select data-per><option value="">${T("Ingresos: todo el historial", "Revenue: all time")}</option>${[yr, String(+yr - 1)].map((y) => `<option value="${y}" ${st.per === y ? "selected" : ""}>${T("Ingresos de ", "Revenue in ")}${y}</option>`).join("")}<option value="${ym}" ${st.per === ym ? "selected" : ""}>${T("Ingresos de ", "Revenue in ")}${esc(monthName(ym))}</option></select>` : ""}
   <select data-ord>${[
     ["az", T("Orden: A → Z", "Sort: A → Z")],
     ["za", T("Orden: Z → A", "Sort: Z → A")],
     ...(IX
       ? [
           ["ingD", T("Orden: mayor ingreso", "Sort: highest revenue")],
           ["ingA", T("Orden: menor ingreso", "Sort: lowest revenue")],
           ["nD", T("Orden: más ingresos registrados", "Sort: most records")],
           ["ult", T("Orden: ingreso más reciente", "Sort: latest revenue")],
         ]
       : []),
     ["nuevo", T("Orden: clientes más nuevos", "Sort: newest customers")],
   ]
     .map(
       ([k, l]) =>
         `<option value="${k}" ${st.ord === k ? "selected" : ""}>${l}</option>`,
     )
     .join("")}</select>
   <div class="sp"></div><span class="small muted">${fmtN(rows.length)} ${T("clientes", "customers")}${IX && (st.q || st.tag || st.con) ? ` · ${money(sumR)}` : ""}</span><button class="btn sm" data-csv>${ic("dl", 15)} CSV</button></div>`;
  const TH = (k, l, cls) => {
    const on =
      st.ord === k + "D" ||
      st.ord === k + "A" ||
      (k === "az" && (st.ord === "az" || st.ord === "za"));
    const ar =
      k === "az"
        ? st.ord === "za"
          ? "▼"
          : "▲"
        : st.ord === k + "A"
          ? "▲"
          : "▼";
    return `<th data-th="${k}" class="lvsort ${on ? "on" : ""} ${cls || ""}" title="${T("Ordenar", "Sort")}">${l}<span class="si">${on ? ar : "⇅"}</span></th>`;
  };
  h += rows.length
    ? `<div class="tbl-wrap"><table class="tbl"><thead><tr>${TH("az", T("Cliente", "Customer"))}<th>${T("Documento", "ID")}</th><th>${T("Celular", "Phone")}</th><th>${T("Correo", "Email")}</th><th>${T("País", "Country")}</th><th>${T("Clasificación", "Tag")}</th>${IX ? TH("ing", T("Ingresos", "Revenue"), "num") + TH("n", T("Registros", "Records"), "num") + (SWc ? `<th class="num">${T("Disponible", "Available")}</th><th class="num">US$</th>` : "") + `<th>${T("Último ingreso", "Last revenue")}</th>` : ""}<th>${T("Cliente desde", "Since")}</th></tr></thead><tbody>${rows
        .slice(0, st.lim)
        .map((c) => {
          const d = c.data,
            g = G(c);
          return `<tr data-id="${c.id}"><td><b>${esc(d.nombre)}</b>${d.empresa ? `<div class="small muted">${esc(d.empresa)}</div>` : ""}</td><td class="small nw">${esc([d.tipoDoc, d.doc].filter(Boolean).join(" "))}</td><td class="small">${esc(d.cel || "")}</td><td class="small">${esc(d.correo || "")}</td><td class="small">${esc(d.pais || "")}</td><td>${d.etiqueta ? statusPill(d.etiqueta, CLI_TAG) : ""}</td>${IX ? `<td class="num nw">${g.t ? `<b style="color:var(--green)">${money(g.t)}</b>` : '<span class="muted">$0</span>'}</td><td class="num">${g.n || '<span class="muted">0</span>'}</td>${SWc ? `<td class="num nw">${g.net ? money(g.net) : '<span class="muted">$0</span>'}</td><td class="num nw">${g.usd ? usdTxt(g.usd) : '<span class="muted">—</span>'}</td>` : ""}<td class="small nw">${g.last ? fd(g.last) : "—"}</td>` : ""}<td class="small nw">${fd(d.desde || String(c.created_at || "").slice(0, 10))}</td></tr>`;
        })
        .join(
          "",
        )}</tbody>${IX ? `<tfoot><tr><td colspan="6">${T("Total de los clientes de esta vista", "Total for this view")} (${fmtN(rows.length)})</td><td class="num nw">${money(sumR)}</td><td class="num">${fmtN(rows.reduce((s, c) => s + G(c).n, 0))}</td>${SWc ? `<td class="num nw">${money(rows.reduce((s, c) => s + (G(c).net || 0), 0))}</td><td class="num nw">${usdTxt(rows.reduce((s, c) => s + (G(c).usd || 0), 0))}</td>` : ""}<td colspan="2"></td></tr></tfoot>` : ""}</table></div>${rows.length > st.lim ? `<div style="text-align:center;margin-top:10px"><button class="btn" data-more>${T("Mostrar más", "Show more")} (${rows.length - st.lim})</button></div>` : ""}`
    : `<div class="card empty">${T("Sin clientes con este filtro.", "No customers.")}</div>`;
  if (IX)
    h += `<div class="small muted" style="margin-top:10px">${SWc ? T(`Ingresos tomados solo de las ventas de ${CE} en Ventas e ingresos. “Disponible” es lo cobrado menos los descuentos de Bold. Cada venta se asigna a un solo cliente: por documento y, si no trae documento, por nombre.`, `Revenue from ${CE} sales only.`) : T("Ingresos tomados de Ventas e ingresos (incluye los pagos de contratos y las ventas de Compraventa, que ya generan su propio ingreso, sin duplicarse). Cada ingreso se asigna a un solo cliente: por documento y, si no trae documento, por nombre.", "Revenue from Sales & income, each record assigned to one customer only.")}${IX.sinN ? ` ${T("Hay", "There are")} <b>${fmtN(IX.sinN)}</b> ${T("ingresos", "records")} (${money(IX.sinT)}) ${T("sin un cliente asociado (sin nombre, nombre genérico como “Cliente”, o un nombre que no está en la base).", "with no matching customer (no name, a generic name, or not in the database).")}` : ""}</div>`;
  el.innerHTML = h;
  const qi = $("[data-q]", el);
  qi.oninput = debounce(() => {
    st.q = qi.value;
    st.lim = 200;
    viewClientes(el).then(() => {
      const n = $("[data-q]", el);
      n.focus();
      n.setSelectionRange(n.value.length, n.value.length);
    });
  }, 300);
  el.onchange = (e) => {
    const t = e.target;
    if (t.matches("[data-tag]")) {
      st.tag = t.value;
      viewClientes(el);
    }
    if (t.matches("[data-ord]")) {
      st.ord = t.value;
      viewClientes(el);
    }
    if (t.matches("[data-cfil]")) {
      st.con = t.value;
      st.lim = 200;
      viewClientes(el);
    }
    if (t.matches("[data-per]")) {
      st.per = t.value;
      viewClientes(el);
    }
  };
  el.onclick = (e) => {
    if (e.target.closest("[data-new]")) return openForm("clientes", null);
    if (e.target.closest("[data-more]")) {
      st.lim += 400;
      return viewClientes(el);
    }
    const th = e.target.closest("[data-th]");
    if (th) {
      const k = th.dataset.th;
      if (k === "az") st.ord = st.ord === "az" ? "za" : "az";
      else if (k === "ing") st.ord = st.ord === "ingD" ? "ingA" : "ingD";
      else st.ord = "nD";
      return viewClientes(el);
    }
    const tp = e.target.closest("[data-top]");
    if (tp)
      return showDetail(
        "clientes",
        all.find((c) => c.id === tp.dataset.top),
      );
    if (e.target.closest("[data-csv]"))
      return csvExport(
        "clientes",
        [
          { k: "nombre", l: ["Nombre", "Name"] },
          { k: "tipoDoc", l: ["Tipo doc.", "ID type"] },
          { k: "doc", l: ["Documento", "ID"] },
          { k: "cel", l: ["Celular", "Phone"] },
          { k: "correo", l: ["Correo", "Email"] },
          { k: "pais", l: ["País", "Country"] },
          { k: "ciudad", l: ["Ciudad", "City"] },
          { k: "direccion", l: ["Dirección", "Address"] },
          { k: "licencia", l: ["Licencia", "License"] },
          { k: "etiqueta", l: ["Clasificación", "Tag"] },
          { k: "canal", l: ["Canal", "Channel"] },
          { k: "obs", l: ["Observaciones", "Notes"] },
        ].concat(
          IX
            ? [
                {
                  k: "_i",
                  l: ["Ingresos (" + perL + ")", "Revenue"],
                  csv: (c) => Math.round(G(c).t),
                },
                {
                  k: "_n",
                  l: ["Registros de ingreso", "Records"],
                  csv: (c) => G(c).n,
                },
                {
                  k: "_u",
                  l: ["Último ingreso", "Last revenue"],
                  csv: (c) => G(c).last || "",
                },
              ].concat(
                SWc
                  ? [
                      {
                        k: "_net",
                        l: ["Valor real disponible", "Net available"],
                        csv: (c) => Math.round(G(c).net || 0),
                      },
                      {
                        k: "_usd",
                        l: ["Valor en dólares (US$)", "USD"],
                        csv: (c) => Math.round((G(c).usd || 0) * 100) / 100,
                      },
                      {
                        k: "_e",
                        l: ["Empresa del grupo", "CSF company"],
                        csv: () => CE,
                      },
                    ]
                  : [],
              )
            : [],
        ),
        rows,
      );
    const tr2 = e.target.closest("tr[data-id]");
    if (tr2)
      showDetail(
        "clientes",
        all.find((c) => c.id === tr2.dataset.id),
      );
  };
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installClientesVista() {
  MODS.clientes.title1 = (d) => d.nombre;

  MODS.clientes.detail = async (rec, el, d, top) => {
    el.innerHTML = '<div class="spin"></div>';
    const dd = cliDoc(d.doc),
      nn = norm(d.nombre).trim();
    const DS = new Set(
        [dd, ...(d.docsAlt || []).map(cliDoc)].filter((x) => x.length >= 5),
      ),
      NS = new Set(
        [nn, ...(d.nombresAlt || []).map((x) => norm(x).trim())].filter(
          Boolean,
        ),
      );
    const match = (n, doc) => {
      const x = cliDoc(doc);
      if (DS.size && x.length >= 5) return DS.has(x);
      return NS.has(norm(n || "").trim());
    };
    const get = async (m) => (lvl(m) >= 1 ? await load(m) : []);
    const [R, I, Dp, Mu, Da, CV, RC] = await Promise.all([
      get("reservas"),
      get("ingresos"),
      get("depositos"),
      get("multas"),
      get("danos"),
      lvl("compraventa") >= 1 ? load("cventa") : [],
      lvl("revcore") >= 1 ? rcLoad().then(() => S.cache.revcore || []) : [],
    ]);
    const res = R.filter((r) => match(r.data.cliente, r.data.doc)).sort(
      (a, b) => String(b.data.fRec).localeCompare(String(a.data.fRec)),
    );
    if (lvl("contratos") >= 1) await load("contratos").catch(() => null);
    const IXc = lvl("ingresos") >= 1 ? cliIngIndex("") : null;
    const gx = (IXc && IXc.M.get(rec.id)) || { t: 0, n: 0, ids: [], ct: 0 };
    const idSet = new Set(gx.ids);
    const ing = I.filter((r) => idSet.has(r.id));
    const totI = gx.t;
    const dep = Dp.filter((r) => match(r.data.cliente, r.data.doc));
    const mul = Mu.filter((r) => match(r.data.cliente, r.data.doc));
    const mulP = mul.filter(
      (r) => r.data.clientePago !== "Sí" && r.data.bajada !== "Sí",
    );
    const dan = Da.filter((r) => match(r.data.responsable, r.data.doc));
    const cv = CV.filter(
      (r) => r.data.venta && match(r.data.venta.comprador, r.data.venta.doc),
    );
    const rc = RC.filter(
      (u) =>
        u.data.venta &&
        u.data.estado === "Vendido" &&
        match(u.data.venta.cliente, u.data.venta.doc),
    );
    const danT = dan.reduce((s, r) => s + danoTotal(r.data), 0),
      danP = dan.reduce((s, r) => s + sumL(r.data.pagos), 0);
    if (top)
      top.innerHTML = `<div class="grid g4" style="margin-bottom:12px"><div class="card kpi"><div class="l">${T("Ingresos generados", "Revenue generated")}</div><div class="v" style="color:var(--green)">${money(totI)}</div><div class="s">${gx.n} ${T("registros de ingresos", "income records")}${gx.ct ? ` · ${T("incluye", "incl.")} ${money(gx.ct)} ${T("de contratos sin ingreso", "from contracts")}` : ""}${rc.length ? `<br>${T("Aparte, Revcore", "Plus Revcore")}: ${money(rc.reduce((s, u) => s + rcValor(u.data.venta), 0))}` : ""}</div></div><div class="card kpi"><div class="l">${T("Reservas", "Bookings")}</div><div class="v">${res.length}</div><div class="s">${res[0] ? T("Última: ", "Last: ") + fd(res[0].data.fRec) : ""}</div></div><div class="card kpi ${mulP.length ? "hot" : ""}"><div class="l">${T("Fotomultas", "Traffic fines")}</div><div class="v">${mul.length}</div><div class="s">${mulP.length} ${T("pendientes de pago", "unpaid")} · ${money(mulP.reduce((s, r) => s + num(r.data.valorCobro || r.data.valorReal), 0))}</div></div><div class="card kpi ${danT - danP > 1000 ? "hot" : ""}"><div class="l">${T("Daños", "Damages")}</div><div class="v">${dan.length}</div><div class="s">${T("Saldo", "Balance")} ${money(Math.max(0, danT - danP))} ${T("de", "of")} ${money(danT)}</div></div></div>${d.etiqueta ? `<div class="notice ${["No alquilar", "Precaución"].includes(d.etiqueta) ? "red" : "blue"}" style="margin-bottom:12px">${ic("info")}<div>${T("Clasificación", "Tag")}: <b>${esc(tr(d.etiqueta))}</b>${d.obs ? " — " + esc(d.obs) : ""}</div></div>` : ""}`;
    const sec = (title, rows, cols, mod) =>
      rows.length
        ? `<div class="sec"><h3>${title} (${rows.length})</h3><div class="tbl-wrap"><table class="tbl"><tbody>${rows
            .slice(0, 15)
            .map(
              (r) => `<tr data-cm="${mod}" data-cid="${r.id}">${cols(r)}</tr>`,
            )
            .join(
              "",
            )}</tbody></table></div>${rows.length > 15 ? `<p class="small muted">+${rows.length - 15} ${T("más", "more")}</p>` : ""}</div>`
        : "";
    el.innerHTML =
      sec(
        T("Reservas", "Bookings"),
        res,
        (r) =>
          `<td class="nw">${fd(r.data.fRec)} → ${fd(r.data.fDev)}</td><td>${plateH(r.data.placa)} <span class="small">${esc(r.data.modelo || "")}</span></td><td>${statusPill(r.data.estado, {})}</td><td class="num">${money(r.data.total)}</td>`,
        "reservas",
      ) +
        sec(
          T("Ventas e ingresos", "Sales & income"),
          ing.sort((a, b) =>
            String(b.data.fecha).localeCompare(String(a.data.fecha)),
          ),
          (r) =>
            `<td class="nw">${fd(r.data.fecha)}</td><td>${esc(tr(r.data.concepto || ""))}</td><td>${r.data.placa ? plateH(r.data.placa) : ""}</td><td class="num">${money(num(r.data.total) || num(r.data.precio))}</td>`,
          "ingresos",
        ) +
        sec(
          T("Fotomultas", "Traffic fines"),
          mul,
          (r) =>
            `<td class="nw">${fd(r.data.fMulta)}</td><td>${plateH(r.data.placa)}</td><td class="num">${money(r.data.valorReal)}</td><td>${r.data.clientePago === "Sí" ? `<span class="pill green">${T("Pagó", "Paid")}</span>` : r.data.acuerdo === "Sí" ? `<span class="pill blue">${T("Acuerdo", "Agreement")} ${money(sumL(r.data.pagos))}</span>` : `<span class="pill red">${T("Pendiente", "Pending")}</span>`}</td>`,
          "multas",
        ) +
        sec(
          T("Daños", "Damages"),
          dan,
          (r) =>
            `<td class="nw">${fd(r.data.fecha)}</td><td>${plateH(r.data.placa)}</td><td class="num">${money(danoTotal(r.data))}</td><td>${T("Pagado", "Paid")} ${money(sumL(r.data.pagos))}</td><td>${statusPill(danoEstado(r.data), DANO_COL)}</td>`,
          "danos",
        ) +
        sec(
          T("Depósitos", "Deposits"),
          dep,
          (r) =>
            `<td class="nw">${fd(r.data.fecha || r.data.fRecibido)}</td><td>${r.data.placa ? plateH(r.data.placa) : ""}</td><td class="num">${money(r.data.valor)}</td><td>${esc(tr(r.data.estado || ""))}</td>`,
          "depositos",
        ) +
        sec(
          T("Motos compradas (Compraventa)", "Bikes bought"),
          cv,
          (r) =>
            `<td class="nw">${fd(r.data.venta.fecha)}</td><td>${plateH(r.data.placa)} ${esc(r.data.modelo || "")}</td><td class="num">${money(r.data.venta.valor)}</td>`,
          "cventa",
        ) +
        sec(
          T("Compras Revcore", "Revcore purchases"),
          rc,
          (u) =>
            `<td class="nw">${fd(u.data.venta.fecha)}</td><td>${esc(rcName(u))}</td><td>${esc(u.data.serial)}</td><td class="num">${money(rcValor(u.data.venta))}</td>`,
          "revcore",
        ) ||
      `<p class="muted small">${T("Aún no hay movimientos relacionados con este cliente.", "No related activity yet.")}</p>`;
    el.onclick = (e) => {
      const tr2 = e.target.closest("tr[data-cm]");
      if (!tr2) return;
      const m = tr2.dataset.cm,
        id = tr2.dataset.cid;
      closeDrawer();
      if (m === "cventa") return cvFicha(id);
      if (m === "revcore") return rcUnit(id);
      const r = (S.cache[m] || []).find((x) => x.id === id);
      if (r) showDetail(m, r);
    };
  };
}

export { ingValor, cliIngIndex, viewClientes, installClientesVista };
