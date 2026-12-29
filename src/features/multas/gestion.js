import { render } from "../../app/shell.js";
import { saveRec, staffName } from "../../core/data.js";
import { L, T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  errMsg,
  esc,
  fd,
  money,
  num,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { MULTA_MOTIVOS } from "../../domain/constantes.js";
import { computeAlerts } from "../alertas/index.js";
import { MG, mMotivo, mStep, mVal, multaGrupo } from "./datos.js";
import { rcPrompt } from "../revcore/datos.js";
import { showDetail } from "../../ui/detail.js";
import { closeDrawer, modal } from "../../ui/modal.js";

function multaBulk(sel, preset, done) {
  if (!sel.length) return;
  const yn = (k, l, v) =>
    `<div class="f w2"><label>${l}</label><select data-b="${k}"><option value="">${T("— Sin cambio —", "— No change —")}</option><option value="Sí" ${v === "Sí" ? "selected" : ""}>${T("Sí", "Yes")}</option><option value="No">No</option></select></div>`;
  const h = `<div class="notice blue">${ic("info")}<div>${T("Solo se cambia lo que modifiques; los campos en “Sin cambio” conservan el dato de cada multa. Se actualizarán", "Only what you change is applied; “No change” keeps each fine’s data. Updating")} <b>${sel.length} ${T("multas", "fines")}</b> (${money(sel.reduce((s, r) => s + mVal(r.data), 0))}): ${esc(
    sel
      .slice(0, 6)
      .map((r) => r.data.numero || r.data.placa)
      .join(", "),
  )}${sel.length > 6 ? "…" : ""}</div></div>
  <form class="form"><div class="fsec">${T("Cliente", "Customer")}</div>${yn("clientePago", T("¿Pagada por el cliente?", "Paid by customer?"), preset === "pago" ? "Sí" : "")}<div class="f w2"><label>${T("Fecha de pago del cliente", "Customer payment date")}</label><input type="date" data-b="fPagoCliente" value="${preset === "pago" ? today() : ""}"></div><div class="f w2"><label>${T("Forma de pago", "Payment method")}</label><select data-b="formaPago"><option value="">${T("— Sin cambio —", "— No change —")}</option>${["Bold", "Efectivo", "Transferencia", "Depósito", "Otro"].map((x) => `<option>${x}</option>`).join("")}</select></div>
  <div class="f w2"><label>${T("Respuesta del cliente", "Customer response")}</label><select data-b="respuesta"><option value="">${T("— Sin cambio —", "— No change —")}</option>${["Sin contactar", "No contesta", "Acepta pagar", "Pagará luego", "Se niega", "Pagó"].map((x) => `<option value="${x}">${tr(x)}</option>`).join("")}</select></div><div class="f w2"><label>${T("Situación / motivo de no pago", "Non-payment reason")}</label><select data-b="motivoNoPago"><option value="">${T("— Sin cambio —", "— No change —")}</option>${MULTA_MOTIVOS.map((x) => `<option value="${x}">${tr(x)}</option>`).join("")}</select></div><div class="f w2"><label>${T("Próximo contacto", "Next follow-up")}</label><input type="date" data-b="proxContacto"></div>
  <div class="fsec">${T("Proveedor de pago", "Payment provider")}</div>${yn("reportada", T("¿Reportada al proveedor?", "Reported?"), preset === "rep" ? "Sí" : "")}<div class="f w2"><label>${T("Fecha de reporte", "Report date")}</label><input type="date" data-b="fReporte" value="${preset === "rep" ? today() : ""}"></div><div class="f w2"><label>${T("Proveedor", "Provider")}</label><input data-b="proveedor" placeholder="${T("Sin cambio", "No change")}"></div>
  <div class="f w3"><label class="chk"><input type="checkbox" data-b="provTarifa" ${preset === "rep" ? "checked" : ""}> ${T("Valor pagado al proveedor = tarifa de cada multa (si está vacío)", "Paid to provider = each fine amount (if empty)")}</label></div><div class="f w3"><label>${T("Fecha de pago al proveedor", "Provider payment date")}</label><input type="date" data-b="fPagoProveedor"></div>
  <div class="fsec">${T("Sistema de tránsito", "Transit system")}</div>${yn("bajada", T("¿Bajada del sistema?", "Removed from system?"), preset === "baj" ? "Sí" : "")}<div class="f w2"><label>${T("Fecha de bajada", "Removal date")}</label><input type="date" data-b="fBajada" value="${preset === "baj" ? today() : ""}"></div>
  <div class="f w6"><label>${T("Nota de gestión (queda en el historial de cada multa)", "Activity note (added to each fine history)")}</label><textarea data-b="nota"></textarea></div></form>`;
  const m = modal(T("Edición agrupada de fotomultas", "Bulk edit fines"), h, {
    size: "lg",
    foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${ic("check", 16)} ${T("Aplicar a", "Apply to")} ${sel.length}</button>`,
  });
  $("[data-ok]", m).onclick = unaVez(async () => {
    const g = (k) => {
      const i = $(`[data-b="${k}"]`, m);
      return i.type === "checkbox" ? i.checked : i.value.trim();
    };
    const ch = {};
    for (const k of [
      "clientePago",
      "fPagoCliente",
      "formaPago",
      "respuesta",
      "motivoNoPago",
      "proxContacto",
      "reportada",
      "fReporte",
      "proveedor",
      "fPagoProveedor",
      "bajada",
      "fBajada",
    ])
      if (g(k)) ch[k] = g(k);
    const nota = g("nota");
    if (!Object.keys(ch).length && !g("provTarifa") && !nota)
      return toast(T("No hay cambios para aplicar", "No changes to apply"), 1);
    if (ch.clientePago === "Sí" && !ch.respuesta) ch.respuesta = "Pagó";
    const desc = Object.entries(ch)
      .map(
        ([k, v]) =>
          `${{ clientePago: T("pagó cliente", "customer paid"), reportada: T("reportada", "reported"), bajada: T("bajada", "removed"), respuesta: T("respuesta", "response"), motivoNoPago: T("situación", "situation") }[k] || k}: ${/^\d{4}-/.test(v) ? fd(v) : tr(v)}`,
      )
      .join(" · ");
    const btn = $("[data-ok]", m);
    btn.disabled = true;
    let ok = 0,
      err = 0;
    for (const r of sel) {
      const d = Object.assign({}, r.data, ch);
      if (g("provTarifa") && d.reportada === "Sí" && !num(d.valorProveedor))
        d.valorProveedor = num(d.valorReal);
      if (d.clientePago === "Sí" && !d.fPagoCliente) d.fPagoCliente = today();
      if (d.reportada === "Sí" && !d.fReporte) d.fReporte = today();
      if (d.bajada === "Sí" && !d.fBajada) d.fBajada = today();
      d.gestiones = (d.gestiones || []).concat({
        fecha: today(),
        accion: T("Edición agrupada", "Bulk edit"),
        detalle: [desc, nota].filter(Boolean).join(" · "),
        por: S.me.email,
      });
      try {
        await saveRec("multas", r, d, r.sede, r.ref);
        ok++;
      } catch (e2) {
        err++;
      }
    }
    m.remove();
    toast(
      `${ok} ${T("multas actualizadas", "fines updated")}${err ? ` · ${err} ${T("con error", "failed")}` : ""}`,
      !!err,
    );
    computeAlerts();
    done && done();
  });
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installMultasGestion() {
  MODS.multas.detail = async (rec, el, d, top) => {
    if (top)
      top.innerHTML =
        mStep(d) +
        `<div class="small muted" style="margin:-6px 0 12px">${T("Clasificación", "Classification")}: <b>${esc(L(MG[multaGrupo(d)]))}</b>${d.clientePago !== "Sí" && mMotivo(d) ? ` · ${T("Situación", "Situation")}: <b>${esc(tr(mMotivo(d)))}</b>` : ""}</div>`;
    const gs = d.gestiones || [];
    el.innerHTML = `<div class="sec"><h3>${T("Historial de gestión", "Activity history")}<span class="sp"></span>${lvl("multas") >= 2 ? `<button class="btn sm dark" data-gm>${ic("plus", 14)} ${T("Registrar gestión", "Log activity")}</button>` : ""}</h3><div class="tl">${
      gs
        .slice()
        .reverse()
        .map(
          (x) =>
            `<div class="ti"><div class="h"><b>${esc(x.accion || T("Gestión", "Activity"))}</b><span class="small muted">${fd(x.fecha)} · ${esc(staffName(x.por))}</span></div><div class="small" style="white-space:pre-wrap">${esc(x.detalle || "")}</div></div>`,
        )
        .join("") ||
      `<p class="muted small">${T("Sin gestiones registradas.", "No activity yet.")}</p>`
    }</div></div>`;
    const b = $("[data-gm]", el);
    if (b)
      b.onclick = unaVez(async () => {
        const r = await rcPrompt(T("Registrar gestión", "Log activity"), [
          {
            k: "a",
            l: T("Tipo", "Type"),
            t: "sel",
            o: [
              "Llamada",
              "WhatsApp",
              "Correo",
              "Reporte al proveedor",
              "Consulta en tránsito",
              "Otro",
            ],
            v: "Llamada",
          },
          {
            k: "d",
            l: T("Detalle / respuesta", "Detail / response"),
            t: "textarea",
          },
          { k: "p", l: T("Próximo contacto", "Next follow-up"), t: "date" },
        ]);
        if (!r || !r.d) return;
        const nd = Object.assign({}, rec.data, {
          gestiones: (rec.data.gestiones || []).concat({
            fecha: today(),
            accion: r.a,
            detalle: r.d,
            por: S.me.email,
          }),
        });
        if (r.p) nd.proxContacto = r.p;
        if (!nd.fContacto && ["Llamada", "WhatsApp", "Correo"].includes(r.a))
          nd.fContacto = today();
        try {
          const nr = await saveRec("multas", rec, nd, rec.sede, rec.ref);
          toast(T("Gestión registrada", "Activity logged"));
          closeDrawer();
          render();
          showDetail("multas", nr);
        } catch (e) {
          toast(errMsg(e), 1);
        }
      });
  };

  MODS.multas.beforeSave = async (d, rec) => {
    if (rec) {
      const p = rec.data;
      const ch = [];
      for (const [k, l] of [
        ["clientePago", T("pagó cliente", "customer paid")],
        ["reportada", T("reportada", "reported")],
        ["bajada", T("bajada", "removed")],
        ["respuesta", T("respuesta", "response")],
        ["motivoNoPago", T("situación", "situation")],
      ])
        if ((p[k] || "") !== (d[k] || "")) ch.push(`${l}: ${tr(d[k] || "—")}`);
      if (ch.length)
        d.gestiones = (p.gestiones || []).concat({
          fecha: today(),
          accion: T("Actualización", "Update"),
          detalle: ch.join(" · "),
          por: S.me.email,
        });
    }
    return d;
  };
}

export { multaBulk, installMultasGestion };
