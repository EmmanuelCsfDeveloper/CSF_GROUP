import { render } from "../../app/shell.js";
import {
  isImg,
  listFiles,
  renderFiles,
  signed,
} from "../../core/attachments.js";
import {
  bySede,
  delRec,
  loadStaff,
  saveRec,
  staffName,
} from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl } from "../../core/permissions.js";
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
  sedeN,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { dueBadge, statusPill, sumL } from "../../domain/pagos.js";
import { cvGestion, cvLead, cvPrecio, cvReceipt, cvSell } from "./gestion.js";
import {
  CV_COL,
  CV_EST,
  CV_LCOL,
  cvLeads,
  cvLoad,
  cvMoto,
  cvPublish,
} from "./modulo.js";
import { cvComision, cvOrigPill } from "./motos-externas.js";
import {
  cvCanFin,
  cvFinHtml,
  cvFinLoad,
  cvSoldReport,
  cvUtil,
} from "./utilidad.js";
import { expPill } from "../motos/vista.js";
import { rcPrompt } from "../revcore/datos.js";
import { openForm } from "../../ui/form.js";
import { closeDrawer, confirmBox, drawer } from "../../ui/modal.js";

async function viewCompraventa(el) {
  el.innerHTML = '<div class="spin"></div>';
  await Promise.all([cvLoad(), loadStaff()]);
  const st = S.params.cv2 || (S.params.cv2 = { tab: "act", q: "" });
  const all = bySede(S.cache.cventa || []);
  const can2 = lvl("compraventa") >= 2;
  const ym = curYM();
  const td = today();
  const act = all.filter((r) =>
      ["Disponible", "En negociación", "Reservada"].includes(r.data.estado),
    ),
    sold = all.filter((r) => r.data.estado === "Vendida");
  const leads = [];
  for (const r of all)
    cvLeads(r.data).forEach((l, i) => leads.push({ r, l, i }));
  const lAct = leads.filter(
    (x) =>
      !["Comprador", "Descartado"].includes(x.l.estado) &&
      !["Vendida", "Retirada"].includes(x.r.data.estado),
  );
  const venc = lAct.filter((x) => x.l.prox && x.l.prox <= td);
  const soldM = sold.filter((r) =>
    String((r.data.venta || {}).fecha).startsWith(ym),
  );
  let h = `<div class="page-h"><div><p>${T("Motos ofertadas a la venta, interesados y negociación de cada una, y registro de la venta. Al vender, el valor pasa automáticamente a Ventas e ingresos y la moto queda como vendida en el inventario.", "Bikes on sale, leads and negotiation for each, and sale recording. When sold, the amount flows into Sales & income and the bike is marked sold in inventory.")}</p></div>${can2 ? `<button class="btn pri" data-add>${ic("plus", 16)} ${T("Agregar moto a compraventa", "Add motorcycle")}</button>` : ""}</div>
  <div class="grid g4" style="margin-bottom:10px"><div class="card kpi"><div class="l">${T("Motos en venta", "Bikes on sale")}</div><div class="v">${act.length}</div><div class="s">${T("Valor publicado", "Listed value")} ${money(act.reduce((s, r) => s + num(r.data.precio), 0))}</div></div><div class="card kpi"><div class="l">${T("En negociación / reservadas", "Negotiating / reserved")}</div><div class="v">${act.filter((r) => r.data.estado !== "Disponible").length}</div></div><div class="card kpi"><div class="l">${T("Vendidas este mes", "Sold this month")}</div><div class="v">${soldM.length}</div><div class="s">${money(soldM.reduce((s, r) => s + num((r.data.venta || {}).valor), 0))}</div></div><div class="card kpi ${venc.length ? "hot" : ""}"><div class="l">${T("Interesados activos", "Active leads")}</div><div class="v">${lAct.length}</div><div class="s">${venc.length} ${T("seguimientos para hoy o vencidos", "follow-ups due")}</div></div></div>`;
  const TABS = [
    ["act", T("En venta", "On sale"), act.length],
    ["leads", T("Interesados", "Leads"), lAct.length],
    ["sold", T("Vendidas", "Sold"), sold.length],
    [
      "ret",
      T("Retiradas", "Withdrawn"),
      all.filter((r) => r.data.estado === "Retirada").length,
    ],
  ];
  h += `<div class="tabs">${TABS.map((t) => `<button data-tab="${t[0]}" class="${st.tab === t[0] ? "on" : ""}">${t[1]} <span class="muted small">${t[2]}</span></button>`).join("")}</div><div class="toolbar"><div class="search">${ic("search")}<input data-q placeholder="${T("Buscar placa, moto, interesado, comprador…", "Search plate, bike, lead, buyer…")}" value="${esc(st.q)}"></div></div>`;
  const q = norm(st.q);
  const match = (r) =>
    !q ||
    norm(JSON.stringify(r.data) + " " + JSON.stringify(cvMoto(r))).includes(q);
  if (st.tab === "leads") {
    const rows = lAct
      .filter(
        (x) =>
          !q ||
          norm(
            JSON.stringify(x.l) + " " + x.r.data.placa + " " + x.r.data.modelo,
          ).includes(q),
      )
      .sort((a, b) =>
        String(a.l.prox || "9").localeCompare(String(b.l.prox || "9")),
      );
    h += rows.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Próximo contacto", "Next follow-up")}</th><th>${T("Interesado", "Lead")}</th><th>${T("Contacto", "Contact")}</th><th>${T("Moto", "Bike")}</th><th class="num">${T("Oferta", "Offer")}</th><th>${T("Estado", "Status")}</th><th>${T("Canal", "Channel")}</th><th>${T("Registrado", "Added")}</th></tr></thead><tbody>${rows.map((x) => `<tr data-id="${x.r.id}"><td class="nw">${x.l.prox ? dueBadge(x.l.prox) : '<span class="muted small">—</span>'}</td><td><b>${esc(x.l.nombre)}</b></td><td class="small">${esc([x.l.tel, x.l.correo].filter(Boolean).join(" · "))}</td><td>${plateH(x.r.data.placa)} <span class="small">${esc(x.r.data.modelo || "")}</span></td><td class="num">${num(x.l.oferta) ? money(x.l.oferta) : ""}</td><td>${statusPill(x.l.estado, CV_LCOL)}</td><td class="small">${esc(x.l.canal || "")}</td><td class="small nw">${fd(x.l.fecha)}</td></tr>`).join("")}</tbody></table></div>`
      : `<div class="card empty">${T("Sin interesados activos", "No active leads")}</div>`;
  } else {
    const rows = (
      st.tab === "act"
        ? act
        : st.tab === "sold"
          ? sold
          : all.filter((r) => r.data.estado === "Retirada")
    )
      .filter(match)
      .sort((a, b) =>
        st.tab === "sold"
          ? String((b.data.venta || {}).fecha).localeCompare(
              String((a.data.venta || {}).fecha),
            )
          : String(a.data.placa).localeCompare(b.data.placa),
      );
    if (!rows.length)
      h += `<div class="card empty"><h3>${T("Sin motos en esta lista", "No bikes in this list")}</h3>${st.tab === "act" && can2 ? T("Agrega una con “Agregar moto a compraventa”.", "Add one with “Add motorcycle”.") : ""}</div>`;
    else if (st.tab === "sold" && cvCanFin())
      h += `<div data-cvrep><div class="spin"></div></div>`;
    else if (st.tab === "sold")
      h += `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Placa", "Plate")}</th><th>${T("Moto", "Bike")}</th><th>${T("Comprador", "Buyer")}</th><th class="num">${T("Publicada en", "Asking")}</th><th class="num">${T("Vendida en", "Sold for")}</th><th>${T("Traspaso", "Transfer")}</th><th>${T("Vendedor", "Seller")}</th></tr></thead><tbody>${rows
        .map((r) => {
          const v = r.data.venta || {};
          return `<tr data-id="${r.id}"><td class="nw">${fd(v.fecha)}</td><td>${plateH(r.data.placa)}</td><td>${esc(r.data.modelo || "")}</td><td>${esc(v.comprador || "")}<div class="small muted">${esc([v.doc, v.tel].filter(Boolean).join(" · "))}</div></td><td class="num">${money(r.data.precio)}</td><td class="num"><b>${money(v.valor)}</b></td><td>${statusPill(v.traspaso || "Pendiente", { Pendiente: "red", "En trámite": "amber", Realizado: "green" })}</td><td class="small">${esc(v.vendedorNombre || "")}</td></tr>`;
        })
        .join(
          "",
        )}</tbody><tfoot><tr><td colspan="5">Total</td><td class="num">${money(rows.reduce((s, r) => s + num((r.data.venta || {}).valor), 0))}</td><td colspan="2"></td></tr></tfoot></table></div>`;
    else {
      const yr = new Date().getFullYear();
      h += `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Placa", "Plate")}</th><th>${T("Moto", "Motorcycle")}</th><th class="num">${T("Precio", "Price")}</th><th class="num">${T("Mínimo", "Minimum")}</th><th class="num">${T("Días publicada", "Days listed")}</th><th>${T("Interesados", "Leads")}</th><th>${T("Último contacto", "Last contact")}</th><th>${T("Documentos", "Documents")}</th><th>${T("Estado", "Status")}</th></tr></thead><tbody>${rows
        .map((r) => {
          const d = r.data,
            m = cvMoto(r),
            ls = cvLeads(d),
            la = ls.filter((l) => !["Descartado"].includes(l.estado));
          const ult = (d.gestiones || [])
            .map((g) => g.fecha)
            .concat(ls.map((l) => l.ultimo || l.fecha))
            .filter(Boolean)
            .sort()
            .pop();
          const hot = ls.some((l) =>
            ["Hizo oferta", "Negociando"].includes(l.estado),
          );
          return `<tr data-id="${r.id}"><td>${plateH(d.placa)}</td><td><b>${esc(d.modelo || "")}</b> ${cvOrigPill(d)}<div class="small muted">${esc([m.anio, m.km ? fmtN(m.km) + " km" : "", m.color, sedeN(r.sede)].filter(Boolean).join(" · "))}</div></td><td class="num"><b>${money(d.precio)}</b>${can2 ? ` <button class="btn sm ghost" data-cpl="${r.id}" title="${T("Cambiar precio", "Change price")}" style="padding:2px 5px">${ic("edit", 13)}</button>` : ""}</td><td class="num small">${d.precioMin ? money(d.precioMin) : ""}</td><td class="num">${d.fAprobacion ? Math.max(0, diffD(d.fAprobacion, td)) : ""}</td><td>${la.length ? `<span class="pill ${hot ? "red" : "blue"}">${la.length}${hot ? " · " + T("oferta", "offer") : ""}</span>` : `<span class="muted small">—</span>`}</td><td class="small nw">${fd(ult)}</td><td>${num(m.impAnio) === yr ? "" : `<span class="pill amber" title="${T("Impuesto del año pendiente", "Tax pending")}">${T("Imp.", "Tax")}</span> `}${num(m.multasPend) ? `<span class="pill red">${m.multasPend} ${T("multa(s)", "fine(s)")}</span> ` : ""}${num(m.danosPend) ? `<span class="pill red">${T("daño", "damage")}</span>` : ""}${num(m.impAnio) === yr && !num(m.multasPend) && !num(m.danosPend) ? `<span class="pill green">✓</span>` : ""}</td><td>${statusPill(d.estado, CV_COL)}</td></tr>`;
        })
        .join("")}</tbody></table></div>`;
    }
  }
  el.innerHTML = h;
  {
    const rep = $("[data-cvrep]", el);
    if (rep) cvSoldReport(sold.filter(match), rep);
  }
  const qi = $("[data-q]", el);
  qi.oninput = debounce(() => {
    st.q = qi.value;
    viewCompraventa(el).then(() => {
      const n = $("[data-q]", el);
      n.focus();
      n.setSelectionRange(n.value.length, n.value.length);
    });
  }, 300);
  el.onclick = (e) => {
    const cpl = e.target.closest("[data-cpl]");
    if (cpl) {
      e.stopPropagation();
      return cvPrecio(
        (S.cache.cventa || []).find((x) => x.id === cpl.dataset.cpl),
      );
    }
    const t = e.target.closest("[data-tab]");
    if (t) {
      st.tab = t.dataset.tab;
      viewCompraventa(el);
      return;
    }
    if (e.target.closest("[data-add]")) return cvPublish();
    const tr = e.target.closest("tr[data-id]");
    if (tr) cvFicha(tr.dataset.id);
  };
}

async function cvSave(r, d, msg) {
  try {
    const n = await saveRec("cventa", r, d, r.sede, r.ref);
    if (msg) toast(msg);
    return n;
  } catch (e) {
    toast(errMsg(e), 1);
    return null;
  }
}

async function cvFicha(id) {
  await cvLoad();
  const r = (S.cache.cventa || []).find((x) => x.id === id);
  if (!r) return;
  const d = r.data,
    m = cvMoto(r),
    can2 = lvl("compraventa") >= 2,
    v = d.venta;
  const yr = new Date().getFullYear();
  let priv = null;
  if (d.motoId && lvl("motos_priv") >= 1) {
    const { data: p } = await SB.from("records")
      .select("data")
      .eq("module", "motos_priv")
      .eq("ref", d.motoId)
      .maybeSingle();
    priv = p && p.data;
  } else if (!d.motoId && lvl("cventa_priv") >= 1) {
    const { data: p } = await SB.from("records")
      .select("data")
      .eq("module", "cventa_priv")
      .eq("ref", r.id)
      .maybeSingle();
    priv = p && p.data;
  }
  const b = document.createElement("div");
  const ls = cvLeads(d);
  b.innerHTML = `<div class="mhero"><div class="ph" data-ph>${ic("bike", 34)}</div><div style="flex:1;min-width:200px"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${plateH(d.placa)} ${statusPill(d.estado, CV_COL)} <span class="pill">${esc(sedeN(r.sede))}</span> ${cvOrigPill(d)}</div><h2 style="margin-top:6px">${esc(d.modelo || "")} ${esc(m.anio || "")}</h2><div class="muted small">${esc([m.km ? fmtN(m.km) + " km" : "", m.color, m.cc ? m.cc + " cc" : ""].filter(Boolean).join(" · "))}</div></div><div style="text-align:right"><div class="small muted">${T("Precio publicado", "Asking price")}</div><div style="font:700 26px var(--fd)">${money(d.precio)}</div>${d.precioMin ? `<div class="small muted">${T("Mínimo", "Minimum")} ${money(d.precioMin)}</div>` : ""}${can2 ? `<button class="btn sm" data-cp style="margin-top:6px">${ic("edit", 14)} ${T("Cambiar precio", "Change price")}</button>` : ""}</div></div>
  <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">${expPill(m.soat, "SOAT")}${expPill(m.tecno, T("Tecno", "Inspection"))}${num(m.impAnio) === yr ? `<span class="pill green">${T("Impuesto", "Tax")} ${yr} ✓</span>` : `<span class="pill amber">${T("Impuesto", "Tax")} ${yr} ${T("pendiente", "pending")}</span>`}${m.transito ? `<span class="pill">${esc(m.transito)}</span>` : ""}${num(m.multasPend) ? `<span class="pill red">${m.multasPend} ${T("fotomulta(s) pendiente(s)", "pending fine(s)")}</span>` : ""}${num(m.danosPend) ? `<span class="pill red">${T("Daño con saldo", "Damage with balance")}</span>` : ""}</div>
  <div class="grid k3" style="margin-top:10px"><div class="card kpi"><div class="l">${T("Días publicada", "Days listed")}</div><div class="v">${d.fAprobacion ? Math.max(0, diffD(d.fAprobacion, v ? v.fecha : today())) : "—"}</div></div><div class="card kpi"><div class="l">${T("Inversión en hoja de vida", "Service record spend")}</div><div class="v">${money(m.inversion)}</div></div><div class="card kpi"><div class="l">${priv ? T("Precio de compra", "Purchase price") : T("Interesados", "Leads")}</div><div class="v">${priv ? money(priv.precioCompra) : ls.length}</div>${priv && num(priv.precioCompra) ? `<div class="s">${T("Margen al precio publicado", "Margin at asking")} ${money(num(d.precio) - num(priv.precioCompra) - num(m.inversion))}</div>` : ""}</div></div>
  ${v ? `<div class="sec"><h3>${T("Venta", "Sale")}<span class="sp"></span><button class="btn sm" data-rcp>${ic("ticket", 14)} ${T("Comprobante", "Receipt")}</button>${can2 ? `<button class="btn sm" data-ev>${ic("edit", 14)} ${T("Editar venta", "Edit sale")}</button>` : ""}</h3><div class="kv"><div><label>${T("Fecha", "Date")}</label><span>${fd(v.fecha)}</span></div><div><label>${T("Comprador", "Buyer")}</label><span>${esc(v.comprador)}</span></div><div><label>${T("Documento", "ID")}</label><span>${esc(v.doc || "—")}</span></div><div><label>${T("Teléfono", "Phone")}</label><span>${esc(v.tel || "—")}</span></div><div><label>${T("Valor de venta", "Sale price")}</label><span>${money(v.valor)}</span></div><div><label>${T("Forma de pago", "Payment")}</label><span>${esc(v.pago || "—")}${v.financiacion ? " · " + esc(v.financiacion) : ""}</span></div><div><label>${T("Pagado / saldo", "Paid / balance")}</label><span>${money(sumL(v.pagos))} / ${money(num(v.valor) - sumL(v.pagos))}</span></div><div><label>${T("Traspaso", "Transfer")}</label><span>${statusPill(v.traspaso || "Pendiente", { Pendiente: "red", "En trámite": "amber", Realizado: "green" })} ${v.fTraspaso ? fd(v.fTraspaso) : ""}${v.gastosTraspaso ? ` · ${money(v.gastosTraspaso)} (${esc(v.pagaTraspaso || "")})` : ""}</span></div><div><label>${T("Vendedor", "Seller")}</label><span>${esc(v.vendedorNombre || "")}</span></div>${v.autorizacion ? `<div style="grid-column:1/-1"><label>${T("Precio bajo el mínimo autorizado por", "Below-minimum price authorized by")}</label><span>${esc(v.autorizacion.por)}${v.autorizacion.motivo ? " · " + esc(v.autorizacion.motivo) : ""}</span></div>` : ""}${v.nota ? `<div style="grid-column:1/-1"><label>${T("Notas", "Notes")}</label><span>${esc(v.nota)}</span></div>` : ""}<div style="grid-column:1/-1"><label>${T("Ventas e ingresos", "Sales & income")}</label><span>${v.ingresoId ? `<span class="pill green">${T("Registrado automáticamente", "Recorded automatically")} · CV-${esc(d.placa)}</span>` : `<span class="pill amber">${T("Pendiente", "Pending")}</span>`}</span></div></div></div>` : ""}
  <div class="sec"><h3>${T("Interesados", "Leads")} (${ls.length})<span class="sp"></span>${can2 && !v ? `<button class="btn sm dark" data-nl>${ic("plus", 14)} ${T("Agregar interesado", "Add lead")}</button>` : ""}</h3>${ls.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Interesado", "Lead")}</th><th>${T("Contacto", "Contact")}</th><th>${T("Canal", "Channel")}</th><th class="num">${T("Oferta", "Offer")}</th><th>${T("Estado", "Status")}</th><th>${T("Próximo contacto", "Next follow-up")}</th></tr></thead><tbody>${ls.map((l, i) => `<tr data-l="${i}"><td><b>${esc(l.nombre)}</b><div class="small muted">${fd(l.fecha)}</div></td><td class="small">${esc([l.tel, l.correo].filter(Boolean).join(" · "))}</td><td class="small">${esc(l.canal || "")}</td><td class="num">${num(l.oferta) ? money(l.oferta) : ""}</td><td>${statusPill(l.estado, CV_LCOL)}</td><td>${l.prox && !["Comprador", "Descartado"].includes(l.estado) ? dueBadge(l.prox) : ""}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted small" style="margin:0">${T("Aún no hay interesados registrados para esta moto.", "No leads yet for this bike.")}</p>`}</div>
  <div class="sec"><h3>${T("Seguimiento de la negociación", "Negotiation log")}<span class="sp"></span>${can2 ? `<button class="btn sm" data-ng>${ic("plus", 14)} ${T("Registrar gestión", "Log activity")}</button>` : ""}</h3><div class="tl">${
    (d.gestiones || [])
      .slice()
      .reverse()
      .map(
        (g) =>
          `<div class="ti ${/oferta|negoci/i.test(g.medio + g.detalle) ? "red" : ""}"><div class="h"><b>${esc(g.interesado || T("General", "General"))}</b><span class="small muted">${fd(g.fecha)} · ${esc(g.medio || "")} · ${esc(staffName(g.por))}</span></div><div class="small" style="white-space:pre-wrap">${esc(g.detalle || "")}</div></div>`,
      )
      .join("") ||
    `<p class="muted small">${T("Sin gestiones registradas.", "No activity yet.")}</p>`
  }</div></div>
  ${
    (d.historialPrecios || []).length
      ? `<div class="sec"><h3>${T("Historial de precios", "Price history")}</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha", "Date")}</th><th class="num">${T("Antes", "Before")}</th><th class="num">${T("Ahora", "Now")}</th><th class="num">${T("Mínimo", "Minimum")}</th><th>${T("Motivo", "Reason")}</th><th>${T("Por", "By")}</th></tr></thead><tbody>${d.historialPrecios
          .slice()
          .reverse()
          .map(
            (x) =>
              `<tr style="cursor:default"><td>${fd(x.fecha)}</td><td class="num">${money(x.de)}</td><td class="num"><b>${money(x.a)}</b></td><td class="num">${x.minA ? money(x.minA) : ""}</td><td class="small">${esc(x.motivo || "")}</td><td class="small">${esc(staffName(x.por))}</td></tr>`,
          )
          .join("")}</tbody></table></div></div>`
      : ""
  }
  <div class="sec"><h3>${T("Oferta y anuncio", "Listing & ad")}<span class="sp"></span>${d.anuncio ? `<button class="btn sm" data-copy>${T("Copiar anuncio", "Copy ad")}</button>` : ""}</h3><div class="kv"><div><label>${T("Publicada desde", "Listed since")}</label><span>${fd(d.fAprobacion)}</span></div><div><label>${T("Canales", "Channels")}</label><span>${esc(d.canales || "—")}</span></div>${d.anuncio ? `<div style="grid-column:1/-1"><label>${T("Anuncio", "Ad")}</label><span style="white-space:pre-wrap;font-weight:500">${esc(d.anuncio)}</span></div>` : ""}${d.obs ? `<div style="grid-column:1/-1"><label>${T("Observaciones", "Notes")}</label><span>${esc(d.obs)}</span></div>` : ""}</div></div>
  ${d.origen === "Consignación" && !d.motoId ? `<div class="sec"><h3>${T("Consignación", "Consignment")}</h3><div class="kv"><div><label>${T("Propietario", "Owner")}</label><span><b>${esc(d.propNombre || "")}</b>${d.propDoc ? " · " + esc(d.propDoc) : ""}${d.propCel ? `<div class="small">${esc(d.propCel)}${d.propCorreo ? " · " + esc(d.propCorreo) : ""}</div>` : ""}</span></div><div><label>${T("Valor mínimo para el propietario", "Minimum to owner")}</label><span>${d.precioPropietario ? money(d.precioPropietario) : "—"}</span></div><div><label>${T("Comisión CSF", "CSF commission")}</label><span>${d.comisionTipo === "Valor fijo" ? money(d.comisionValor) : fmtN(d.comisionPct) + "% " + (d.precio ? `(≈ ${money(cvComision(d, d.precio))} ${T("sobre el precio publicado", "on asking price")})` : "")}</span></div><div><label>${T("Acuerdo", "Agreement")}</label><span>${fd(d.fConsig)}${d.consigVence ? " → " + fd(d.consigVence) : ""}</span></div>${v ? `<div><label>${T("Pago al propietario", "Owner payout")}</label><span><b>${money(num(v.valor) - num(v.comision))}</b> ${statusPill(v.estadoPagoProp || "Pendiente", { Pendiente: "red", Pagado: "green" })}${v.fPagoProp ? " · " + fd(v.fPagoProp) : ""}</span></div>` : ""}</div></div>` : ""}
  ${!d.motoId && d.origen !== "Consignación" && priv && priv.precioCompra ? `<div class="sec"><h3>${T("Compra (privado)", "Purchase (private)")}</h3><div class="kv"><div><label>${T("Precio de compra", "Purchase price")}</label><span>${money(priv.precioCompra)}</span></div><div><label>${T("Fecha", "Date")}</label><span>${fd(priv.fCompraV)}</span></div><div><label>${T("Comprada a", "Bought from")}</label><span>${esc(priv.proveedorCompra || "")}</span></div></div></div>` : ""}
  <div class="sec"${d.motoId ? "" : ' style="display:none"'}><h3>${T("Ingresos por alquiler", "Rental income")}<span class="sp"></span>${can2 ? `<button class="btn sm" data-alq>${ic("edit", 14)} ${d.alquilerManual != null && d.alquilerManual !== "" ? T("Actualizar", "Update") : T("Registrar", "Record")}</button>` : ""}</h3>${d.alquilerManual != null && d.alquilerManual !== "" ? `<div class="kv"><div><label>${T("Total generado", "Total income")}</label><span style="font-size:18px;font-weight:700;color:var(--green)">${money(d.alquilerManual)}</span></div><div><label>${T("Fuente / periodo", "Source / period")}</label><span>${esc(d.alquilerFuente || "—")}</span></div><div><label>${T("Registrado por", "Recorded by")}</label><span>${esc(staffName(d.alquilerPor))} · ${fd(d.alquilerFecha)}</span></div></div>` : `<p class="muted small" style="margin:0">${T("Aún no se ha registrado el total generado en alquiler (según la plataforma de alquiler).", "Rental income not recorded yet.")}</p>`}</div>
  <div class="sec"><h3>${ic("file")} ${T("Documentos de la venta (contrato, traspaso, fotos)", "Sale documents (contract, transfer, photos)")}</h3><div data-files></div></div>`;
  if (v && cvCanFin()) {
    const fb = document.createElement("div");
    fb.className = "sec";
    fb.innerHTML = `<h3>${T("Utilidad de la moto", "Bike profit")}</h3><div class="spin"></div>`;
    const vs = b.querySelector(".sec");
    if (vs) vs.after(fb);
    else b.appendChild(fb);
    cvFinLoad(true).then((f) => {
      fb.innerHTML =
        `<h3>${T("Utilidad de la moto", "Bike profit")}</h3>` +
        cvFinHtml(cvUtil(r, f[r.id]));
    });
  }
  const acts = can2
    ? `${!v && d.estado !== "Retirada" ? `<button class="btn sm pri" data-sell>${ic("tag", 14)} ${T("Registrar venta", "Record sale")}</button>` : ""}<button class="btn sm" data-ed>${ic("edit", 14)} ${T("Editar oferta", "Edit listing")}</button>${
        !v
          ? `<select class="inp" data-st style="padding:5px 8px"><option value="">${T("Estado…", "Status…")}</option>${CV_EST.filter(
              (x) => x !== "Vendida" && x !== d.estado,
            )
              .map((x) => `<option value="${x}">${tr(x)}</option>`)
              .join("")}</select>`
          : ""
      }${isSuper() ? `<button class="btn sm danger" data-del>${ic("trash", 14)}</button>` : ""}`
    : "";
  const dr = drawer(
    esc(d.placa) + " · " + T("Compraventa", "Dealership"),
    b,
    acts,
  );
  renderFiles($("[data-files]", b), "cventa/" + r.id, {
    canUpload: can2,
  });
  listFiles("motos/" + d.motoId).then((fs) => {
    const p = fs.find((f) => isImg(f.name));
    if (p)
      signed("motos/" + d.motoId + "/" + p.name).then((u) => {
        if (u) {
          const ph = $("[data-ph]", b);
          if (ph) {
            ph.style.backgroundImage = `url("${u}")`;
            ph.innerHTML = "";
          }
        }
      });
  });
  const reopen = () => {
    closeDrawer();
    cvFicha(id);
  };
  b.onclick = async (e) => {
    if (e.target.closest("[data-alq]")) {
      const x = await rcPrompt(
        T("Ingresos por alquiler · ", "Rental income · ") + d.placa,
        [
          {
            k: "v",
            l: T(
              "Total generado en alquiler (según la plataforma)",
              "Total rental income (from the platform)",
            ),
            t: "money",
            v:
              d.alquilerManual != null && d.alquilerManual !== ""
                ? mIn(d.alquilerManual)
                : "",
          },
          {
            k: "f",
            l: T("Fuente / periodo consultado", "Source / period"),
            v: d.alquilerFuente || "",
          },
        ],
        T("Guardar", "Save"),
      );
      if (!x) return;
      const nd = Object.assign({}, d, {
        alquilerManual: num(x.v),
        alquilerFuente: x.f,
        alquilerFecha: today(),
        alquilerPor: S.me.email,
        gestiones: (d.gestiones || []).concat({
          fecha: today(),
          medio: T("Ingresos de alquiler", "Rental income"),
          detalle: `${money(num(x.v))}${x.f ? " · " + x.f : ""}`,
          por: S.me.email,
        }),
      });
      if (
        await cvSave(
          r,
          nd,
          T("Ingresos por alquiler guardados", "Rental income saved"),
        )
      ) {
        render();
        reopen();
      }
      return;
    }
    if (e.target.closest("[data-cp]")) return cvPrecio(r, reopen);
    const lr = e.target.closest("tr[data-l]");
    if (lr && can2) return cvLead(r, +lr.dataset.l, reopen);
    if (e.target.closest("[data-nl]")) return cvLead(r, null, reopen);
    if (e.target.closest("[data-ng]")) return cvGestion(r, reopen);
    if (e.target.closest("[data-rcp]")) return cvReceipt(r);
    if (e.target.closest("[data-ev]")) return cvSell(r, reopen);
    if (e.target.closest("[data-copy]")) {
      try {
        await navigator.clipboard.writeText(
          `${d.anuncio}\n${T("Precio", "Price")}: ${money(d.precio)}`,
        );
        toast(T("Anuncio copiado", "Ad copied"));
      } catch (_) {
        toast(T("No se pudo copiar", "Could not copy"), 1);
      }
    }
  };
  const sb = $("[data-sell]", dr);
  if (sb) sb.onclick = () => cvSell(r, reopen);
  const eb = $("[data-ed]", dr);
  if (eb)
    eb.onclick = () => {
      closeDrawer();
      openForm("cventa", r, {
        onSaved: () => {
          render();
          setTimeout(() => cvFicha(id), 300);
        },
      });
    };
  const ss = $("[data-st]", dr);
  if (ss)
    ss.onchange = async () => {
      const nv = ss.value;
      if (!nv) return;
      const nd = Object.assign({}, d, {
        estado: nv,
        gestiones: (d.gestiones || []).concat({
          fecha: today(),
          medio: T("Cambio de estado", "Status change"),
          detalle: `${tr(d.estado)} → ${tr(nv)}`,
          por: S.me.email,
        }),
      });
      if (await cvSave(r, nd, T("Estado actualizado", "Status updated"))) {
        S._cvMotos = null;
        render();
        reopen();
      }
    };
  const db = $("[data-del]", dr);
  if (db)
    db.onclick = unaVez(async () => {
      if (
        !(await confirmBox(
          T(
            "¿Quitar esta moto de compraventa y borrar sus interesados y gestiones? Si tenía una venta registrada, también se elimina de Ventas e ingresos.",
            "Remove this bike from the dealership with its leads and log? A recorded sale is also removed from Sales & income.",
          ),
        ))
      )
        return;
      try {
        await delRec("cventa", r.id);
        S._cvMotos = null;
        delete S.cache.ingresos;
        closeDrawer();
        render();
        toast(T("Eliminado", "Deleted"));
      } catch (err) {
        toast(errMsg(err), 1);
      }
    });
}

export { viewCompraventa, cvSave, cvFicha };
