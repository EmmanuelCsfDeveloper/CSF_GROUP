import { render } from "../app/shell.js";
import { renderFiles } from "../core/attachments.js";
import {
  bySede,
  delRec,
  load,
  loadMotos,
  motoBy,
  saveRec,
  staffName,
} from "../core/data.js";
import { T, tr } from "../core/i18n.js";
import { ic } from "../core/icons.js";
import { isSuper, lvl } from "../core/permissions.js";
import { S } from "../core/state.js";
import { SB } from "../core/supabase.js";
import {
  $,
  addD,
  debounce,
  diffD,
  errMsg,
  esc,
  fd,
  fdl,
  fdt,
  fmtN,
  mIn,
  money,
  norm,
  num,
  plateH,
  plateN,
  sedeN,
  toast,
  today,
} from "../core/utils.js";
import { cliDoc, cliFind, clientSync } from "../features/clientes/modulo.js";
import { cliOf } from "../features/clientes/por-empresa.js";
import { ctDevolucion } from "../features/contratos/devolucion.js";
import { ctEst } from "../features/contratos/documentos.js";
import { ctFicha } from "../features/contratos/ficha.js";
import { ctImprimir } from "../features/contratos/imprimible.js";
import {
  CT_COMB,
  ctBindCommon,
  ctChkHtml,
  ctChkLabel,
  ctChkRead,
  ctDT,
  ctDanoRead,
  ctDanoRows,
  ctLbl,
  ctNow,
  ctTot,
  ctUpload,
  sigPad,
} from "../features/contratos/modulo.js";
import { ctNuevo } from "../features/contratos/nuevo.js";
import { ctPago, ctTerminos } from "../features/contratos/pagos.js";
import {
  ctCambiarMoto,
  ctEditar,
  ctRecibo,
  ctRecordar,
  ctReporte,
} from "../features/contratos/recordatorios-y-recibos.js";
import { viewContratos } from "../features/contratos/vista.js";
import { motoCmp } from "../features/reservas/selector-motos.js";
import { resIssues } from "../features/reservas/validaciones.js";
import { rcPrompt } from "../features/revcore/datos.js";
import { CB_SRC } from "../ui/combo.js";
import { csvExport } from "../ui/list.js";
import { confirmBox, modal } from "../ui/modal.js";

function ctEstV1(r) {
  const d = r.data;
  if (d.estado === "Anulado") return { k: "Anulado", c: "" };
  const t = ctTot(d);
  if (d.estado === "Cerrado")
    return t.saldo > 0.5
      ? { k: "Pago pendiente", c: "amber", cerrado: 1 }
      : { k: "Cerrado", c: "", cerrado: 1 };
  const ret = ctDT(d.fRetorno, d.hRetorno);
  if (ret && ret < new Date())
    return { k: "Vencido", c: "red", pend: t.saldo > 0.5 };
  return { k: "Abierto", c: "green", pend: t.saldo > 0.5 };
}

/* ---------- abrir contrato (entrega) ---------- */
async function ctNuevoV1(resId) {
  if (lvl("contratos") < 2) return toast(T("Sin permiso", "No permission"), 1);
  await Promise.all([
    loadMotos(),
    load("reservas"),
    load("clientes").catch(() => []),
    load("contratos"),
  ]);
  const rs = resId
    ? (S.cache.reservas || []).find((r) => r.id === resId)
    : null;
  const rd = rs ? rs.data : {};
  const n = ctNow();
  const pend = (S.cache.reservas || [])
    .filter(
      (r) =>
        r.data.estado === "Confirmada" &&
        r.data.fRec >= addD(today(), -1) &&
        r.data.fRec <= addD(today(), 1) &&
        !r.data.contratoId,
    )
    .sort((a, b) =>
      String(a.data.fRec + a.data.hRec).localeCompare(
        String(b.data.fRec + b.data.hRec),
      ),
    );
  const cli = rd.doc
    ? cliOf("CSF Rentals").find((c) => cliDoc(c.data.doc) === cliDoc(rd.doc))
    : null;
  const cd = cli ? cli.data : {};
  const fld = (k, l, v, o) =>
    `<div class="f ${(o && o.w) || "w2"}"><label>${l}${o && o.req ? " *" : ""}</label><input data-c="${k}" data-k="${k}" ${o && o.t ? `type="${o.t}"` : ""} ${o && o.money ? "data-money" : ""} ${o && o.list ? `list="${o.list}"` : ""} value="${esc(v ?? "")}" ${o && o.ph ? `placeholder="${esc(o.ph)}"` : ""}></div>`;
  const h = `<div class="notice blue" style="margin-bottom:12px">${ic("info")}<div>${T("Completa los datos de entrega. Al abrir el contrato, la moto queda ocupada en Reservas, el pago entra a Ventas e ingresos, el depósito a Depósitos y el cliente a la base de clientes.", "Fill the delivery data. Opening the contract updates bookings, income, deposits and customers.")}</div></div>
  <form class="form" onsubmit="return false">
  <div class="fsec">1 · ${T("Reserva y cliente", "Booking & customer")}</div>
  <div class="f w6"><label>${T("¿Viene de una reserva?", "From a booking?")}</label><select data-c="reservaId"><option value="">${T("No, alquiler sin reserva previa", "No, walk-in rental")}</option>${pend.map((r) => `<option value="${r.id}" ${rs && rs.id === r.id ? "selected" : ""}>${esc(r.data.cliente)} · ${esc(r.data.placa)} · ${fd(r.data.fRec)} ${esc(r.data.hRec || "")} → ${fd(r.data.fDev)}</option>`).join("")}${rs && !pend.includes(rs) ? `<option value="${rs.id}" selected>${esc(rd.cliente)} · ${esc(rd.placa)}</option>` : ""}</select></div>
  ${fld("cliente", T("Nombre completo", "Full name"), rd.cliente || cd.nombre, { w: "w3", req: 1 })}${fld("doc", T("Documento", "ID no."), rd.doc || cd.doc, { req: 1 })}${fld("cel", T("Celular / WhatsApp", "Phone"), rd.cel || cd.cel, { w: "w1" })}
  ${fld("correo", T("Correo", "Email"), rd.correo || cd.correo, { w: "w2" })}${fld("direccion", T("Dirección", "Address"), cd.direccion, { w: "w2" })}${fld("ciudad", T("Ciudad", "City"), cd.ciudad || "Medellín", { w: "w1" })}${fld("pais", T("País", "Country"), rd.pais || cd.pais || "Colombia", { w: "w1" })}
  ${fld("licencia", T("N.º licencia de conducción", "License no."), cd.licencia, { w: "w2" })}${fld("licVence", T("Licencia vence", "License expires"), cd.licVence, { t: "date", w: "w2" })}${fld("fechaNac", T("Fecha de nacimiento", "Birth date"), cd.fechaNac, { t: "date", w: "w2" })}
  ${fld("cond2", T("Conductor adicional (nombre y documento)", "Additional driver"), "", { w: "w3", ph: T("Opcional", "Optional") })}${fld("cond2Lic", T("Licencia conductor adicional", "Additional driver license"), "", { w: "w3" })}
  <div class="f w6" data-cliwarn></div>
  <div class="fsec">2 · ${T("Moto y tiempo de alquiler", "Bike & rental period")}</div>
  <div class="f w2"><label>${T("Moto (placa)", "Bike (plate)")} *</label><div class="cb" data-src="ctMoto"><input class="cb-in" autocomplete="off" placeholder="${T("Escribe placa, marca o referencia…", "Type plate, make or model…")}" value="${esc(rd.placa || "")}"><input type="hidden" data-c="placa" value="${esc(rd.placa || "")}"></div></div><div class="f w4" data-mdet style="align-self:end"></div>
  ${fld("fSalida", T("Fecha de salida", "Pickup date"), rd.fRec && rd.fRec > today() ? rd.fRec : n.f, { t: "date", req: 1 })}${fld("hSalida", T("Hora de salida", "Pickup time"), n.h, { t: "time", w: "w1" })}${fld("fRetorno", T("Fecha de regreso pactada", "Due back date"), rd.fDev, { t: "date", req: 1 })}${fld("hRetorno", T("Hora de regreso", "Due back time"), rd.hDev || n.h, { t: "time", w: "w1" })}
  <div class="f w6" data-disp></div>
  <div class="fsec">3 · ${T("Tarifa y cobro", "Rate & charges")}</div>
  ${fld("tarifa", T("Tarifa por día", "Daily rate"), mIn(rd.tarifa), { money: 1 })}${fld("dias", T("Días cobrados", "Days charged"), rd.dias || "", { w: "w1" })}${fld("descuento", T("Descuento / promoción", "Discount"), "", { money: 1, w: "w1" })}${fld("ivaPct", T("IVA %", "VAT %"), "19", { w: "w1" })}${fld("kmLibres", T("Km libres", "Free km"), "", { w: "w1", ph: T("Ilimitado", "Unlimited") })}
  <div class="f w6"><label>${T("Cargos adicionales", "Extra charges")}</label><div data-extras></div><button type="button" class="btn sm" data-xadd>${ic("plus", 14)} ${T("Agregar cargo (accesorio, domicilio, seguro…)", "Add charge")}</button></div>
  <div class="f w6" data-totbox></div>
  ${fld("pagoValor", T("Pago recibido ahora", "Payment received now"), "", { money: 1 })}<div class="f w2"><label>${T("Medio de pago", "Method")}</label><select data-c="pagoMedio">${["Bold", "Efectivo", "Transferencia", "Datáfono", "Otro"].map((x) => `<option>${x}</option>`).join("")}</select></div>${fld("pagoNota", T("Referencia del pago", "Payment ref."), "", { w: "w2" })}
  <div class="fsec">4 · ${T("Garantía y depósito", "Guarantee & deposit")}</div>
  <div class="f w2"><label>${T("Garantía", "Guarantee")}</label><select data-c="garTipo"><option value="Tarjeta">${T("Tarjeta de crédito/débito (autorización de cargos)", "Card authorization")}</option><option value="Depósito">${T("Depósito en dinero", "Cash deposit")}</option><option value="Ninguna">${T("Ninguna", "None")}</option></select></div>
  ${fld("garLast4", T("Últimos 4 dígitos de la tarjeta", "Card last 4"), "", { w: "w1", ph: "1234" })}${fld("garFranq", T("Franquicia", "Brand"), "", { w: "w1", ph: "Visa" })}${fld("depValor", T("Valor del depósito", "Deposit amount"), "", { money: 1, w: "w1" })}<div class="f w1"><label>${T("Medio", "Method")}</label><select data-c="depMedio">${["Efectivo", "Transferencia", "Tarjeta/Voucher"].map((x) => `<option>${x}</option>`).join("")}</select></div>
  <div class="fsec">5 · ${T("Revisión de salida (acta de entrega)", "Delivery inspection")}</div>
  ${fld("kmSalida", T("Kilometraje de salida", "Km out"), "", { req: 1 })}<div class="f w4"><label>${T("Combustible de salida", "Fuel out")}</label><div class="seg" data-fuel="out">${CT_COMB.map((x) => `<button type="button" data-v="${x}" class="${x === "F" ? "on" : ""}">${x}</button>`).join("")}</div></div>
  <div class="f w6">${ctChkHtml("s", {})}</div>
  <div class="f w6"><label>${T("Daños o novedades preexistentes (rayones, golpes, faltantes)", "Pre-existing damage")}</label>${ctDanoRows([], "s")}</div>
  <div class="f w6"><label>${T("Observaciones generales", "General notes")}</label><textarea data-c="obsSalida"></textarea></div>
  <div class="f w6"><label>${T("Fotos de la moto al entregar (todas las caras, tablero con km y combustible)", "Delivery photos")}</label><input type="file" accept="image/*" capture="environment" multiple data-fotos><div class="small muted" data-fcount></div></div>
  <div class="fsec">6 · ${T("Aceptación y firma", "Acceptance & signature")}</div>
  <div class="f w6"><label class="chk"><input type="checkbox" data-acepta> ${T("El cliente leyó y acepta los términos y condiciones del contrato de arrendamiento de motocicleta", "Customer accepts the terms")} (<a href="javascript:void 0" data-verterm>${T("ver términos", "view terms")}</a>)</label><label class="chk"><input type="checkbox" data-datos checked> ${T("Autoriza el tratamiento de datos personales (Ley 1581 de 2012)", "Data processing authorization")}</label></div>
  <div class="f w3"><label>${T("Firma del cliente", "Customer signature")} *</label><div data-sig></div></div><div class="f w3"><label>${T("Entrega", "Delivered by")}</label><div class="kc"><b>${esc(S.me.name + " " + (S.me.last || ""))}</b><div class="small muted">${fdl(today())}</div></div></div>
  </form>`;
  const m = modal(
    T("Iniciar alquiler · nuevo contrato", "Start rental · new contract"),
    h,
    {
      size: "lg",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><span style="flex:1"></span><button class="btn pri" data-ok>${ic("check", 16)} ${T("Abrir contrato y entregar moto", "Open contract & deliver")}</button>`,
    },
  );
  m.querySelector(".modal").style.maxWidth = "1100px";
  const sig = sigPad($("[data-sig]", m));
  ctBindCommon(m, null);
  const g = (k) => {
    const e = $(`[data-c="${k}"]`, m);
    return e ? e.value.trim() : "";
  };
  let fotos = [];
  let xid = 0;
  CB_SRC.ctMoto = () =>
    S.motos
      .filter((x) => !["Vendida", "Uso personal"].includes(x.estado))
      .slice()
      .sort(motoCmp)
      .map((x) => [
        x.placa,
        `${x.placa} — ${(x.marca || "") + " " + (x.modelo || "")} · ${x.sede || ""}${x.estado && x.estado !== "Disponible" ? " · " + tr(x.estado) : ""}`,
        `${x.marca} ${x.modelo}`,
      ]);
  $("[data-xadd]", m).onclick = () => {
    $("[data-extras]", m).insertAdjacentHTML(
      "beforeend",
      `<div class="ctx" style="display:grid;grid-template-columns:2fr 1fr auto;gap:6px;margin:4px 0"><input data-xc placeholder="${T("Concepto", "Item")}"><input data-xv data-money placeholder="$"><button type="button" class="btn sm ghost" data-xdel>✕</button></div>`,
    );
  };
  m.addEventListener("click", (e) => {
    const x = e.target.closest("[data-xdel]");
    if (x) {
      x.closest(".ctx").remove();
      upd();
    }
    if (e.target.closest("[data-verterm]")) ctTerminos();
    const fb = e.target.closest("[data-fuel] button");
    if (fb) {
      fb.parentNode
        .querySelectorAll("button")
        .forEach((b) => b.classList.remove("on"));
      fb.classList.add("on");
    }
  });
  $("[data-fotos]", m).onchange = (e) => {
    fotos = [...fotos, ...e.target.files];
    $("[data-fcount]", m).textContent =
      `${fotos.length} ${T("foto(s) lista(s) para guardar", "photo(s) ready")}`;
  };
  const extrasRead = () =>
    [...m.querySelectorAll(".ctx")]
      .map((r) => ({
        concepto: r.querySelector("[data-xc]").value.trim(),
        valor: num(r.querySelector("[data-xv]").value),
      }))
      .filter((x) => x.concepto || x.valor);
  const draft = () => ({
    tarifa: num(g("tarifa")),
    dias: num(g("dias")),
    descuento: num(g("descuento")),
    ivaPct: num(g("ivaPct")),
    extras: extrasRead(),
    pagos: num(g("pagoValor")) ? [{ valor: num(g("pagoValor")) }] : [],
  });
  const upd = () => {
    const pl = g("placa"),
      mo = motoBy(pl);
    const md = $("[data-mdet]", m);
    md.innerHTML = mo
      ? `<div class="small">${plateH(pl)} <b>${esc((mo.marca || "") + " " + (mo.modelo || ""))}</b> · ${esc(mo.color || "")} · ${esc(sedeN(mo.sede))}${num(mo.diaria_ref || mo.diaria) ? ` · ${T("tarifa del perfil", "profile rate")} ${money(mo.diaria_ref || mo.diaria)}` : ""}</div>`
      : "";
    const ti = $('[data-c="tarifa"]', m);
    if (mo && !ti.value && num(mo.diaria_ref || mo.diaria)) {
      ti.value = mIn(mo.diaria_ref || mo.diaria);
    }
    const di = $('[data-c="dias"]', m);
    if (!di.value && g("fSalida") && g("fRetorno"))
      di.value = Math.max(1, diffD(g("fSalida"), g("fRetorno")));
    const box = $("[data-disp]", m);
    if (pl && g("fSalida") && g("fRetorno")) {
      const rid = g("reservaId");
      const iss = resIssues(
        {
          placa: pl,
          fRec: g("fSalida"),
          fDev: g("fRetorno"),
          hRec: g("hSalida"),
          hDev: g("hRetorno"),
        },
        mo ? mo.sede : "MED",
        rid ? (S.cache.reservas || []).find((r) => r.id === rid) : null,
      );
      box.innerHTML = iss.conf.length
        ? `<div class="notice amber" style="margin:0">${ic("alert")}<div>${T("La moto tiene ocupación en esas fechas", "Bike occupied")}: ${iss.conf.map((c) => `${esc(c.data.cliente)} ${fd(c.data.fRec)}→${fd(c.data.fDev)}`).join(" · ")}</div></div>`
        : `<div class="small" style="color:var(--green)">✓ ${T("Moto libre para esas fechas", "Bike free")} · ${fmtN(Math.max(1, diffD(g("fSalida"), g("fRetorno"))))} ${T("días de alquiler", "rental days")}${iss.estado ? ` · <span class="r">${T("Estado actual de la moto", "Bike status")}: ${esc(tr(iss.estado))}</span>` : ""}</div>`;
    } else box.innerHTML = "";
    const t = ctTot(draft());
    $("[data-totbox]", m).innerHTML =
      `<div class="kc" style="display:flex;gap:18px;flex-wrap:wrap;justify-content:flex-end;font-size:13.5px"><span>${T("Alquiler", "Rental")} ${money(t.base)}</span>${num(g("descuento")) ? `<span>${T("Descuento", "Discount")} −${money(g("descuento"))}</span>` : ""}${t.ext ? `<span>${T("Cargos", "Charges")} ${money(t.ext)}</span>` : ""}<span>${T("Impuestos", "Taxes")} ${money(t.imp)}</span><b style="font-size:16px">${T("Total", "Total")} ${money(t.total)}</b><span>${T("Saldo", "Balance")} <b class="${t.saldo > 0.5 ? "r" : ""}">${money(t.saldo)}</b></span></div>`;
  };
  m.addEventListener("input", (e) => {
    if (e.target.matches("[data-money]")) return upd();
    upd();
  });
  m.addEventListener("change", (e) => {
    if (e.target.matches('[data-c="reservaId"]')) {
      const r = (S.cache.reservas || []).find((x) => x.id === e.target.value);
      if (r) {
        const d = r.data;
        const set = (k, v) => {
          const el = $(`[data-c="${k}"]`, m);
          if (el && v != null && v !== "") el.value = v;
        };
        set("cliente", d.cliente);
        set("doc", d.doc);
        set("cel", d.cel);
        set("correo", d.correo);
        set("fRetorno", d.fDev);
        set("hRetorno", d.hDev);
        set("tarifa", mIn(d.tarifa));
        set("dias", d.dias);
        set("placa", d.placa);
        $('[data-src="ctMoto"] .cb-in', m).value = d.placa;
      }
    }
    upd();
  });
  upd();
  setTimeout(() => {
    const c = $('[data-c="cliente"]', m);
    if (c) c.dataset.k = "cliente";
  }, 50);
  $("[data-ok]", m).onclick = async () => {
    const pl = plateN(g("placa"));
    const mo = motoBy(pl);
    if (!g("cliente") || !g("doc"))
      return toast(
        T(
          "Nombre y documento del cliente son obligatorios",
          "Customer name and ID required",
        ),
        1,
      );
    if (!pl || !mo)
      return toast(T("Elige una moto registrada", "Pick a registered bike"), 1);
    if (!g("fSalida") || !g("fRetorno") || g("fRetorno") < g("fSalida"))
      return toast(
        T("Revisa las fechas de salida y regreso", "Check dates"),
        1,
      );
    if (!g("kmSalida"))
      return toast(T("Registra el kilometraje de salida", "Enter km out"), 1);
    if (!$("[data-acepta]", m).checked)
      return toast(
        T(
          "El cliente debe aceptar los términos",
          "Customer must accept the terms",
        ),
        1,
      );
    if (!sig.has())
      return toast(
        T("Falta la firma del cliente", "Customer signature missing"),
        1,
      );
    const cli = cliFind(g("cliente"), g("doc"), g("cel"));
    if (
      cli &&
      cli.data.etiqueta === "No alquilar" &&
      !(await confirmBox(
        T(
          `⚠ El cliente está marcado como <b>No alquilar</b>${cli.data.obs ? ": " + esc(cli.data.obs) : ""}. ¿Continuar de todas formas?`,
          `Customer tagged Do not rent. Continue?`,
        ),
      ))
    )
      return;
    const rid = g("reservaId");
    const iss = resIssues(
      { placa: pl, fRec: g("fSalida"), fDev: g("fRetorno") },
      mo.sede,
      rid ? (S.cache.reservas || []).find((r) => r.id === rid) : null,
    );
    if (
      iss.conf.length &&
      !(await confirmBox(
        T(
          "La moto tiene otra ocupación en esas fechas. ¿Abrir el contrato de todas formas?",
          "Bike occupied. Continue?",
        ),
      ))
    )
      return;
    const btn = $("[data-ok]", m);
    btn.disabled = true;
    btn.textContent = T("Guardando…", "Saving…");
    try {
      let numero;
      try {
        const { data, error } = await SB.rpc("contrato_numero");
        if (error) throw error;
        numero = data;
      } catch (_) {
        numero = "CSF-" + Date.now().toString().slice(-7);
      }
      const d = {
        numero,
        estado: "Abierto",
        reservaId: rid || "",
        cliente: g("cliente"),
        doc: g("doc"),
        cel: g("cel"),
        correo: g("correo").toLowerCase(),
        direccion: g("direccion"),
        ciudad: g("ciudad"),
        pais: g("pais"),
        licencia: g("licencia"),
        licVence: g("licVence"),
        fechaNac: g("fechaNac"),
        cond2: g("cond2"),
        cond2Lic: g("cond2Lic"),
        placa: pl,
        modelo: ((mo.marca || "") + " " + (mo.modelo || "")).trim(),
        color: mo.color || "",
        fSalida: g("fSalida"),
        hSalida: g("hSalida"),
        fRetorno: g("fRetorno"),
        hRetorno: g("hRetorno"),
        kmSalida: num(g("kmSalida")),
        kmLibres: g("kmLibres"),
        combSalida: ($('[data-fuel="out"] .on', m) || {}).dataset?.v || "F",
        tarifa: num(g("tarifa")),
        dias: num(g("dias")),
        descuento: num(g("descuento")),
        ivaPct: num(g("ivaPct")),
        extras: extrasRead(),
        pagos: [],
        garantia: {
          tipo: g("garTipo"),
          last4: g("garLast4").replace(/\D/g, "").slice(-4),
          franquicia: g("garFranq"),
        },
        deposito: num(g("depValor"))
          ? {
              valor: num(g("depValor")),
              medio: g("depMedio"),
              estado: "Retenido",
            }
          : null,
        chkSalida: ctChkRead(m, "s"),
        danosSalida: ctDanoRead(m, "s"),
        obsSalida: g("obsSalida"),
        acepta: true,
        datosAut: $("[data-datos]", m).checked,
        entregaPor: S.me.email,
        entregaAt: new Date().toISOString(),
        hist: [
          {
            at: new Date().toISOString(),
            por: S.me.email,
            ev: T("Contrato abierto y moto entregada", "Contract opened"),
          },
        ],
      };
      let row = await saveRec("contratos", null, d, mo.sede, pl);
      const id = row.id;
      const sb = await sig.blob();
      if (sb)
        await SB.storage
          .from("adjuntos")
          .upload(`contratos/${id}/${Date.now()}_firma_cliente.png`, sb, {
            upsert: false,
          });
      await ctUpload(id, "salida", fotos);
      // ocupación en reservas
      let resRow = null;
      if (rid) {
        const r = (S.cache.reservas || []).find((x) => x.id === rid);
        if (r)
          resRow = await saveRec(
            "reservas",
            r,
            Object.assign({}, r.data, {
              estado: "Entregada",
              contratoId: id,
              contrato: numero,
              entregadaAt: new Date().toISOString(),
              entregadaPor: S.me.email,
              fRec: d.fSalida,
              hRec: d.hSalida,
              fDev: d.fRetorno,
              hDev: d.hRetorno,
            }),
            r.sede,
            r.ref,
          );
      } else
        resRow = await saveRec(
          "reservas",
          null,
          {
            cliente: d.cliente,
            doc: d.doc,
            cel: d.cel,
            correo: d.correo,
            placa: pl,
            modelo: d.modelo,
            fRec: d.fSalida,
            hRec: d.hSalida,
            fDev: d.fRetorno,
            hDev: d.hRetorno,
            dias: Math.max(1, diffD(d.fSalida, d.fRetorno)),
            tarifa: d.tarifa,
            total: ctTot(d).total,
            estado: "Entregada",
            walkin: true,
            contratoId: id,
            contrato: numero,
            codigo: numero,
            canal: "Contrato",
            asesor: S.me.email,
            entregadaAt: new Date().toISOString(),
            entregadaPor: S.me.email,
            obs:
              T("Ocupación creada por el contrato ", "Created by contract ") +
              numero,
          },
          mo.sede,
          pl,
        );
      const upd2 = { reservaId: resRow ? resRow.id : "" };
      // pago inicial
      if (num(g("pagoValor"))) {
        const p = await ctPago(
          row,
          {
            valor: num(g("pagoValor")),
            medio: g("pagoMedio"),
            nota: g("pagoNota"),
          },
          true,
        );
        upd2.pagos = [p];
      }
      // depósito
      if (d.deposito) {
        const dep = await saveRec(
          "depositos",
          null,
          {
            fecha: d.fSalida,
            cliente: d.cliente,
            doc: d.doc,
            cel: d.cel,
            correo: d.correo,
            contrato: numero,
            valor: d.deposito.valor,
            tipo: d.deposito.medio,
            placa: pl,
            moto: d.modelo,
            fRenta: d.fSalida,
            fEstDev: d.fRetorno,
            estado: "Retenido",
            asesor: S.me.email,
            contratoId: id,
          },
          mo.sede,
          pl,
        ).catch(() => null);
        if (dep)
          upd2.deposito = Object.assign({}, d.deposito, {
            depositoId: dep.id,
          });
      }
      row = await saveRec(
        "contratos",
        row,
        Object.assign({}, row.data, upd2),
        mo.sede,
        pl,
      );
      try {
        clientSync("reservas", {
          cliente: d.cliente,
          doc: d.doc,
          cel: d.cel,
          correo: d.correo,
          pais: d.pais,
        });
        const c2 = cliFind(d.cliente, d.doc, d.cel);
        if (c2) {
          const add = {};
          for (const k of [
            "licencia",
            "licVence",
            "fechaNac",
            "direccion",
            "ciudad",
          ])
            if (d[k] && !c2.data[k]) add[k] = d[k];
          if (Object.keys(add).length)
            await saveRec(
              "clientes",
              c2,
              Object.assign({}, c2.data, add),
              null,
              c2.ref,
            );
        }
      } catch (_) {}
      m.remove();
      toast(
        T(
          `Contrato ${numero} abierto · ${pl} entregada`,
          `Contract ${numero} opened`,
        ),
      );
      render();
      setTimeout(() => {
        ctFicha(row.id);
        ctImprimir(row);
      }, 350);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = T("Abrir contrato y entregar moto", "Open contract");
      toast(errMsg(err), 1);
    }
  };
}

/* ---------- ficha del contrato ---------- */
async function ctFichaV1(id) {
  await load("contratos");
  const r = (S.cache.contratos || []).find((x) => x.id === id);
  if (!r) return;
  const d = r.data,
    t = ctTot(d),
    e = ctEst(r);
  const can = lvl("contratos") >= 2;
  const kv = (l, v) => `<div><label>${l}</label><span>${v || "—"}</span></div>`;
  const nov = Object.entries(d.chkSalida || {}).filter(
    ([, v]) => v.v === "mal",
  );
  const h = `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px"><span class="pill dark" style="font-size:14px">${esc(d.numero)}</span>${plateH(d.placa)} <b>${esc(d.modelo)}</b> <span class="pill ${e.c}">${ctLbl(e.k)}</span>${e.pend ? `<span class="pill amber">${T("Saldo pendiente", "Balance due")}</span>` : ""}<span class="pill">${esc(sedeN(r.sede))}</span></div>
   <div class="toolbar" style="margin-bottom:10px"><button class="btn sm" data-cpr>${ic("file", 14)} ${T("Contrato / PDF", "Contract / PDF")}</button>${d.cel ? `<select class="inp" data-crem style="padding:5px 8px;width:auto"><option value="">WhatsApp…</option><option value="resumen">${T("Enviar resumen del contrato", "Send summary")}</option><option value="regreso">${T("Recordar regreso", "Return reminder")}</option>${e.k === "Vencido" ? `<option value="atraso">${T("Aviso de atraso", "Overdue notice")}</option>` : ""}${t.saldo > 0.5 ? `<option value="saldo">${T("Cobrar saldo pendiente", "Balance reminder")}</option>` : ""}</select>` : ""}${can && !e.cerrado && d.estado !== "Anulado" ? `<button class="btn sm" data-csw>${T("Cambiar moto", "Swap bike")}</button>` : ""}${can && d.estado !== "Anulado" ? `<button class="btn sm ghost" data-ced>${ic("edit", 13)} ${T("Editar datos", "Edit")}</button>` : ""}${can && !e.cerrado && d.estado !== "Anulado" ? `<button class="btn sm" data-cpg>${ic("plus", 14)} ${T("Registrar pago", "Record payment")}</button><button class="btn sm" data-cex>${T("Extender", "Extend")}</button><button class="btn sm pri" data-cdev>${ic("check", 14)} ${T("Recibir moto (cerrar)", "Receive bike (close)")}</button>` : ""}${can && e.cerrado && t.saldo > 0.5 ? `<button class="btn sm pri" data-cpg>${ic("plus", 14)} ${T("Registrar pago pendiente", "Record pending payment")}</button>` : ""}${isSuper() && d.estado !== "Anulado" ? `<button class="btn sm ghost" data-can>${T("Anular", "Void")}</button>` : ""}</div>
   <div class="grid g4" style="margin-bottom:12px"><div class="card kpi"><div class="l">${T("Total del contrato", "Contract total")}</div><div class="v">${money(t.total)}</div></div><div class="card kpi"><div class="l">${T("Pagado", "Paid")}</div><div class="v" style="color:var(--green)">${money(t.pag)}</div></div><div class="card kpi ${t.saldo > 0.5 ? "hot" : ""}"><div class="l">${T("Saldo", "Balance")}</div><div class="v">${money(t.saldo)}</div></div><div class="card kpi"><div class="l">${T("Regreso pactado", "Due back")}</div><div class="v" style="font-size:19px">${fd(d.fRetorno)} ${esc(d.hRetorno || "")}</div><div class="s">${d.fEntrada ? T("Entró", "Returned") + " " + fd(d.fEntrada) + " " + (d.hEntrada || "") : ""}</div></div></div>
   <div class="sec"><h3>${T("Cliente", "Customer")}</h3><div class="kv">${kv(T("Nombre", "Name"), `<b>${esc(d.cliente)}</b>`)}${kv(T("Documento", "ID"), esc(d.doc))}${kv(T("Celular", "Phone"), esc(d.cel))}${kv(T("Correo", "Email"), esc(d.correo))}${kv(T("Licencia", "License"), esc(d.licencia) + (d.licVence ? " · " + T("vence", "exp.") + " " + fd(d.licVence) : ""))}${kv(T("Dirección", "Address"), esc([d.direccion, d.ciudad, d.pais].filter(Boolean).join(", ")))}${d.cond2 ? kv(T("Conductor adicional", "Additional driver"), esc(d.cond2 + (d.cond2Lic ? " · " + d.cond2Lic : ""))) : ""}</div></div>
   <div class="sec"><h3>${T("Moto y tiempos", "Bike & times")}</h3><div class="kv">${kv(T("Salida", "Out"), fd(d.fSalida) + " " + esc(d.hSalida || ""))}${kv(T("Regreso pactado", "Due"), fd(d.fRetorno) + " " + esc(d.hRetorno || ""))}${kv(T("Entrada real", "Returned"), d.fEntrada ? fd(d.fEntrada) + " " + esc(d.hEntrada || "") : "—")}${kv(T("Km salida / entrada", "Km out / in"), `${fmtN(d.kmSalida)} / ${d.kmEntrada != null ? fmtN(d.kmEntrada) : "—"}${d.kmEntrada != null ? ` · ${fmtN(num(d.kmEntrada) - num(d.kmSalida))} km` : ""}`)}${kv(T("Combustible salida / entrada", "Fuel out / in"), `${esc(d.combSalida || "")} / ${esc(d.combEntrada || "—")}`)}${kv(T("Km libres", "Free km"), esc(d.kmLibres || T("Ilimitado", "Unlimited")))}${kv(T("Garantía", "Guarantee"), esc(d.garantia ? d.garantia.tipo + (d.garantia.last4 ? " ****" + d.garantia.last4 : "") + (d.garantia.franquicia ? " " + d.garantia.franquicia : "") : ""))}${d.deposito ? kv(T("Depósito", "Deposit"), money(d.deposito.valor) + " · " + esc(d.deposito.estado || "")) : ""}</div>${(d.cambios || []).length ? `<div class="small" style="margin-top:6px"><b>${T("Cambios de moto", "Bike swaps")}:</b> ${(d.cambios || []).map((c) => `${fd(c.fecha)} ${esc(c.de)} (km ${fmtN(c.kmIn)}) → ${esc(c.a)} (km ${fmtN(c.kmOut)}) · ${esc(c.motivo)}`).join(" · ")}</div>` : ""}</div>
   <div class="sec"><h3>${T("Cargos y pagos", "Charges & payments")}</h3><table class="tbl" style="font-size:13px"><tbody><tr><td>${T("Alquiler", "Rental")}: ${fmtN(d.dias)} ${T("día(s)", "day(s)")} × ${money(d.tarifa)}</td><td class="num">${money(t.base)}</td></tr>${num(d.descuento) ? `<tr><td>${T("Descuento / promoción", "Discount")}</td><td class="num">−${money(d.descuento)}</td></tr>` : ""}${(d.extras || []).map((x) => `<tr><td>${esc(x.concepto)}</td><td class="num">${money(x.valor)}</td></tr>`).join("")}<tr><td>${T("Impuestos", "Taxes")} (${fmtN(d.ivaPct)}%)</td><td class="num">${money(t.imp)}</td></tr><tr style="font-weight:800"><td>${T("Total", "Total")}</td><td class="num">${money(t.total)}</td></tr>${(d.pagos || []).map((p, pi) => `<tr><td class="small">${T("Pago", "Payment")} ${fd(p.fecha)} · ${esc(p.medio)}${p.nota ? " · " + esc(p.nota) : ""} · ${esc(staffName(p.por))} · <a href="javascript:void 0" data-crec="${pi}">${T("recibo", "receipt")}</a></td><td class="num" style="color:var(--green)">−${money(p.valor)}</td></tr>`).join("")}<tr style="font-weight:800"><td>${T("Saldo", "Balance")}</td><td class="num ${t.saldo > 0.5 ? "r" : ""}">${money(t.saldo)}</td></tr></tbody></table></div>
   <div class="sec"><h3>${T("Revisión de salida", "Delivery inspection")}</h3>${nov.length ? nov.map(([k, v]) => `<div class="small">⚠ <b>${esc(ctChkLabel(k))}</b>${v.o ? ": " + esc(v.o) : ""}</div>`).join("") : `<div class="small" style="color:var(--green)">✓ ${T("Todos los ítems OK", "All items OK")}</div>`}${(d.danosSalida || []).length ? `<div class="small b" style="margin-top:6px">${T("Daños preexistentes", "Pre-existing damage")}:</div>${d.danosSalida.map((x) => `<div class="small">• ${esc(x.zona)} · ${esc(x.tipo)} — ${esc(x.nota)}</div>`).join("")}` : ""}${d.obsSalida ? `<div class="small muted" style="margin-top:4px">${esc(d.obsSalida)}</div>` : ""}</div>
   ${
     d.fEntrada
       ? `<div class="sec"><h3>${T("Revisión de entrada", "Return inspection")}</h3>${
           Object.entries(d.chkEntrada || {})
             .filter(([, v]) => v.v === "mal")
             .map(
               ([k, v]) =>
                 `<div class="small">⚠ <b>${esc(ctChkLabel(k))}</b>${v.o ? ": " + esc(v.o) : ""}</div>`,
             )
             .join("") ||
           `<div class="small" style="color:var(--green)">✓ ${T("Sin novedades en la revisión", "No issues")}</div>`
         }${(d.danosEntrada || []).map((x) => `<div class="small">• <b>${T("Daño nuevo", "New damage")}</b>: ${esc(x.zona)} · ${esc(x.tipo)} — ${esc(x.nota)}${x.valor ? " · " + money(x.valor) : ""}</div>`).join("")}${d.obsEntrada ? `<div class="small muted">${esc(d.obsEntrada)}</div>` : ""}<div class="small muted" style="margin-top:4px">${T("Recibió", "Received by")} ${esc(staffName(d.recibePor))} · ${fdt(d.recibeAt)}</div></div>`
       : ""
   }
   <div class="sec"><h3>${T("Fotos, firma y documentos", "Photos, signature & docs")}</h3><div data-cfiles></div></div>
   <div class="sec"><h3>${T("Historial", "History")}</h3>${(d.hist || []).map((x) => `<div class="small">${fdt(x.at)} · ${esc(staffName(x.por))} — ${esc(x.ev)}</div>`).join("")}</div>`;
  const m = modal(`${T("Contrato", "Contract")} ${esc(d.numero)}`, h, {
    size: "lg",
  });
  m.querySelector(".modal").style.maxWidth = "1080px";
  renderFiles($("[data-cfiles]", m), "contratos/" + id, {
    canUpload: can,
  });
  m.addEventListener("change", (ev) => {
    const s = ev.target.closest("[data-crem]");
    if (s && s.value) {
      ctRecordar(r, s.value);
      s.value = "";
    }
  });
  m.addEventListener("click", async (ev) => {
    if (ev.target.closest("[data-cpr]")) return ctImprimir(r);
    const rc = ev.target.closest("[data-crec]");
    if (rc) return ctRecibo(r, (d.pagos || [])[+rc.dataset.crec]);
    if (ev.target.closest("[data-csw]")) {
      m.remove();
      return ctCambiarMoto(r);
    }
    if (ev.target.closest("[data-ced]")) {
      m.remove();
      return ctEditar(r);
    }
    if (ev.target.closest("[data-cpg]")) {
      const x = await rcPrompt(
        T("Registrar pago · ", "Payment · ") + d.numero,
        [
          {
            k: "v",
            l: T("Valor", "Amount"),
            t: "money",
            v: t.saldo > 0 ? mIn(t.saldo) : "",
          },
          {
            k: "m",
            l: T("Medio", "Method"),
            t: "sel",
            o: ["Bold", "Efectivo", "Transferencia", "Datáfono", "Otro"],
            v: "Bold",
          },
          { k: "n", l: T("Referencia / nota", "Reference") },
        ],
        T("Guardar pago", "Save"),
      );
      if (!x || !num(x.v)) return;
      const p = await ctPago(r, {
        valor: num(x.v),
        medio: x.m,
        nota: x.n,
      });
      const nd = Object.assign({}, d, {
        pagos: (d.pagos || []).concat(p),
        hist: (d.hist || []).concat({
          at: new Date().toISOString(),
          por: S.me.email,
          ev: T("Pago ", "Payment ") + money(p.valor),
        }),
      });
      await saveRec("contratos", r, nd, r.sede, r.ref);
      m.remove();
      render();
      ctFicha(id);
      return;
    }
    if (ev.target.closest("[data-cex]")) {
      const x = await rcPrompt(
        T("Extender contrato · ", "Extend · ") + d.numero,
        [
          {
            k: "f",
            l: T("Nueva fecha de regreso", "New due date"),
            t: "date",
            v: addD(d.fRetorno, 1),
          },
          { k: "h", l: T("Hora", "Time"), v: d.hRetorno || "" },
          {
            k: "dd",
            l: T("Días adicionales cobrados", "Extra days charged"),
            v: "1",
          },
          {
            k: "v",
            l: T("Valor de la extensión", "Extension value"),
            t: "money",
            v: mIn(d.tarifa),
          },
        ],
        T("Extender", "Extend"),
      );
      if (!x || !x.f) return;
      const nd = Object.assign({}, d, {
        fRetorno: x.f,
        hRetorno: x.h || d.hRetorno,
        extras: (d.extras || []).concat(
          num(x.v)
            ? [
                {
                  concepto: T(
                    `Extensión ${x.dd} día(s) hasta ${fd(x.f)}`,
                    `Extension to ${fd(x.f)}`,
                  ),
                  valor: num(x.v),
                },
              ]
            : [],
        ),
        hist: (d.hist || []).concat({
          at: new Date().toISOString(),
          por: S.me.email,
          ev: T("Extendido hasta ", "Extended to ") + fd(x.f),
        }),
      });
      await saveRec("contratos", r, nd, r.sede, r.ref);
      await load("reservas");
      const rr = (S.cache.reservas || []).find((z) => z.id === d.reservaId);
      if (rr)
        await saveRec(
          "reservas",
          rr,
          Object.assign({}, rr.data, {
            fDev: x.f,
            hDev: x.h || rr.data.hDev,
            dias: Math.max(1, diffD(rr.data.fRec, x.f)),
          }),
          rr.sede,
          rr.ref,
        );
      toast(
        T(
          "Contrato extendido; la moto sigue ocupada hasta el ",
          "Extended to ",
        ) + fd(x.f),
      );
      m.remove();
      render();
      ctFicha(id);
      return;
    }
    if (ev.target.closest("[data-cdev]")) {
      m.remove();
      return ctDevolucion(id);
    }
    if (ev.target.closest("[data-can]")) {
      const x = await rcPrompt(
        T("Anular contrato · ", "Void · ") + d.numero,
        [{ k: "m", l: T("Motivo", "Reason") }],
        T("Anular", "Void"),
      );
      if (!x || !x.m) return;
      await saveRec(
        "contratos",
        r,
        Object.assign({}, d, {
          estado: "Anulado",
          motivoAnula: x.m,
          hist: (d.hist || []).concat({
            at: new Date().toISOString(),
            por: S.me.email,
            ev: T("Anulado: ", "Voided: ") + x.m,
          }),
        }),
        r.sede,
        r.ref,
      );
      await load("reservas");
      const rr = (S.cache.reservas || []).find((z) => z.id === d.reservaId);
      if (rr) {
        if (rr.data.walkin) await delRec("reservas", rr.id).catch(() => {});
        else
          await saveRec(
            "reservas",
            rr,
            Object.assign({}, rr.data, {
              estado: "Confirmada",
              contratoId: "",
            }),
            rr.sede,
            rr.ref,
          );
      }
      toast(
        T(
          "Contrato anulado. Los pagos registrados se conservan en Ventas e ingresos.",
          "Voided.",
        ),
      );
      m.remove();
      render();
    }
  });
}

/* ---------- contrato imprimible ---------- */
/* ctImprimir: ver versión de 2 páginas al final */
/* ---------- vista principal ---------- */
async function viewContratosV1(el) {
  el.innerHTML = '<div class="spin"></div>';
  await Promise.all([
    load("contratos"),
    load("reservas"),
    loadMotos(),
    lvl("ingresos") >= 1 ? load("ingresos") : null,
  ]);
  const st = S.params.ct || (S.params.ct = { tab: "abiertos", q: "" });
  const can = lvl("contratos") >= 2;
  const all = bySede(S.cache.contratos || []).map((r) =>
    Object.assign({ r }, { e: ctEst(r), t: ctTot(r.data) }),
  );
  const td = today();
  const ab = all.filter((x) => ["Abierto", "Vencido"].includes(x.e.k)),
    venc = all.filter((x) => x.e.k === "Vencido"),
    hoy = ab.filter((x) => x.r.data.fRetorno === td),
    pend = all.filter((x) => x.e.k === "Pago pendiente" || x.e.pend),
    cerHoy = all.filter((x) => x.e.cerrado && x.r.data.fEntrada === td);
  const porEnt = bySede(S.cache.reservas || []).filter(
    (r) =>
      r.data.estado === "Confirmada" &&
      r.data.fRec === td &&
      !r.data.contratoId,
  );
  const q = norm(st.q);
  const tabs = {
    abiertos: ab,
    hoy,
    venc,
    pend,
    cerr: all.filter((x) => x.e.cerrado),
    todos: all,
  };
  let rows = (tabs[st.tab] || ab)
    .filter(
      (x) =>
        !q ||
        norm(
          [
            x.r.data.numero,
            x.r.data.placa,
            x.r.data.cliente,
            x.r.data.cel,
            x.r.data.doc,
          ].join(" "),
        ).includes(q),
    )
    .sort((a, b) =>
      String(b.r.data.fSalida + b.r.data.hSalida).localeCompare(
        String(a.r.data.fSalida + a.r.data.hSalida),
      ),
    );
  const ingHoy = (S.cache.ingresos || [])
    .filter((i) => i.data.contratoId && i.data.fecha === td)
    .reduce((s, i) => s + num(i.data.total), 0);
  let h = `<div class="page-h"><div><p>${T("Contratos de alquiler: entrega, cobro, extensiones y devolución de motos. Todo queda conectado con Reservas, Ventas e ingresos, Depósitos, Daños y Clientes.", "Rental contracts, connected with bookings, income, deposits, damages and customers.")}</p></div>${can ? `<button class="btn pri" data-new>${ic("plus", 16)} ${T("Iniciar alquiler", "Start rental")}</button>` : ""}</div>
  <div class="grid g4" style="margin-bottom:12px"><div class="card kpi"><div class="l">${T("En alquiler", "On rent")}</div><div class="v">${ab.length}</div><div class="s">${T("contratos abiertos", "open contracts")}</div></div><div class="card kpi"><div class="l">${T("Regresan hoy", "Due today")}</div><div class="v">${hoy.length}</div><div class="s">${T("Mañana", "Tomorrow")}: ${ab.filter((x) => x.r.data.fRetorno === addD(td, 1)).length}</div></div><div class="card kpi ${venc.length ? "hot" : ""}"><div class="l">${T("Atrasados", "Overdue")}</div><div class="v">${venc.length}</div><div class="s">${T("no han regresado", "not returned")}</div></div><div class="card kpi ${pend.length ? "hot" : ""}"><div class="l">${T("Pago pendiente", "Pending payment")}</div><div class="v">${pend.length}</div><div class="s">${money(pend.reduce((s, x) => s + Math.max(0, x.t.saldo), 0))}</div></div></div>
  ${porEnt.length ? `<div class="card pad" style="margin-bottom:12px"><h3 style="margin-bottom:8px">${T("Reservas por entregar hoy", "Bookings to deliver today")} (${porEnt.length})</h3>${porEnt.map((r) => `<div class="kc" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${plateH(r.data.placa)} <b>${esc(r.data.cliente)}</b> <span class="small muted">${esc(r.data.hRec || "")} → ${fd(r.data.fDev)} ${esc(r.data.hDev || "")}</span>${can ? `<button class="btn sm pri" data-fromres="${r.id}" style="margin-left:auto">${T("Iniciar contrato", "Start contract")}</button>` : ""}</div>`).join("")}</div>` : ""}
  <div class="toolbar"><div class="search">${ic("search")}<input data-q placeholder="${T("Contrato, placa, cliente, teléfono, documento…", "Contract, plate, customer, phone…")}" value="${esc(st.q)}"></div><div class="sp"></div><span class="small muted">${T("Cerrados hoy", "Closed today")} ${cerHoy.length} · ${T("Cobrado hoy en contratos", "Collected today")} <b>${money(ingHoy)}</b></span><button class="btn sm" data-csv>${ic("dl", 15)} CSV</button></div>
  <div class="tabs">${[
    ["abiertos", T("Abiertos", "Open"), ab.length],
    ["hoy", T("Regresan hoy", "Due today"), hoy.length],
    ["venc", T("Atrasados", "Overdue"), venc.length],
    ["pend", T("Pago pendiente", "Pending payment"), pend.length],
    ["cerr", T("Cerrados", "Closed"), all.filter((x) => x.e.cerrado).length],
    ["todos", T("Todos", "All"), all.length],
    ["rep", T("Reportes", "Reports"), ""],
  ]
    .map(
      ([k, l, n]) =>
        `<button class="tab ${st.tab === k ? "on" : ""}" data-tab="${k}">${l}${n !== "" ? ` <span class="cnt">${n}</span>` : ""}</button>`,
    )
    .join("")}</div>`;
  if (st.tab === "rep") {
    h += "<div data-crep></div>";
    el.innerHTML = h;
    ctReporte($("[data-crep]", el), all);
    const qi0 = $("[data-q]", el);
    if (qi0)
      qi0.oninput = debounce(() => {
        st.q = qi0.value;
        st.tab = "todos";
        viewContratos(el);
      }, 400);
    el.onclick = (e) => {
      const tb = e.target.closest("[data-tab]");
      if (tb) {
        st.tab = tb.dataset.tab;
        return viewContratos(el);
      }
      if (e.target.closest("[data-new]")) return ctNuevo();
      const rm = e.target.closest("[data-rem]");
      if (rm) {
        const [cid, tp] = rm.dataset.rem.split("|");
        const rr = (S.cache.contratos || []).find((x) => x.id === cid);
        if (rr) ctRecordar(rr, tp);
        return;
      }
      const tr2 = e.target.closest("tr[data-ct]");
      if (tr2) return ctFicha(tr2.dataset.ct);
    };
    return;
  }
  h += rows.length
    ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Contrato", "Contract")}</th><th>${T("Moto", "Bike")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Salida", "Out")}</th><th>${T("Regreso pactado", "Due back")}</th><th>${T("Entrada", "In")}</th><th>${T("Estado", "Status")}</th><th class="num">${T("Total", "Total")}</th><th class="num">${T("Saldo", "Balance")}</th><th>${T("Sede", "Location")}</th><th>${T("Creado por", "By")}</th></tr></thead><tbody>${rows
        .map((x) => {
          const d = x.r.data;
          return `<tr data-ct="${x.r.id}"><td><b style="color:#0b3a8f">${esc(d.numero)}</b></td><td>${plateH(d.placa)}<div class="small muted">${esc(d.modelo || "")}</div></td><td><b>${esc(d.cliente)}</b><div class="small muted">${esc(d.cel || "")}${d.cel && !x.e.cerrado ? ` · <a href="javascript:void 0" data-rem="${x.r.id}|${x.e.k === "Vencido" ? "atraso" : x.t.saldo > 0.5 ? "saldo" : "regreso"}">${x.e.k === "Vencido" ? T("avisar atraso", "overdue msg") : T("recordar", "remind")}</a>` : ""}</div></td><td class="nw small">${fd(d.fSalida)} ${esc(d.hSalida || "")}</td><td class="nw small">${fd(d.fRetorno)} ${esc(d.hRetorno || "")}</td><td class="nw small">${d.fEntrada ? fd(d.fEntrada) + " " + esc(d.hEntrada || "") : "—"}</td><td><span class="pill ${x.e.c}">${ctLbl(x.e.k)}</span>${x.e.pend ? ` <span class="pill amber">${T("saldo", "due")}</span>` : ""}</td><td class="num">${money(x.t.total)}</td><td class="num ${x.t.saldo > 0.5 ? "r" : ""}">${money(x.t.saldo)}</td><td class="small">${esc(sedeN(x.r.sede))}</td><td class="small">${esc(staffName(d.entregaPor))}</td></tr>`;
        })
        .join("")}</tbody></table></div>`
    : `<div class="card empty"><h3>${T("No hay contratos en esta vista", "No contracts")}</h3>${can && !all.length ? `<p class="muted">${T("Toca “Iniciar alquiler” para crear el primer contrato.", "Tap “Start rental”.")}</p>` : ""}</div>`;
  el.innerHTML = h;
  const qi = $("[data-q]", el);
  qi.oninput = debounce(() => {
    st.q = qi.value;
    viewContratos(el).then(() => {
      const n = $("[data-q]", el);
      n.focus();
      n.setSelectionRange(n.value.length, n.value.length);
    });
  }, 300);
  el.onclick = (e) => {
    const rm = e.target.closest("[data-rem]");
    if (rm) {
      e.stopPropagation();
      const [cid, tp] = rm.dataset.rem.split("|");
      const rr = (S.cache.contratos || []).find((x) => x.id === cid);
      if (rr) ctRecordar(rr, tp);
      return;
    }
    const tb = e.target.closest("[data-tab]");
    if (tb) {
      st.tab = tb.dataset.tab;
      return viewContratos(el);
    }
    if (e.target.closest("[data-new]")) return ctNuevo();
    const fr = e.target.closest("[data-fromres]");
    if (fr) return ctNuevo(fr.dataset.fromres);
    const tr2 = e.target.closest("tr[data-ct]");
    if (tr2) return ctFicha(tr2.dataset.ct);
    if (e.target.closest("[data-csv]"))
      return csvExport(
        "contratos",
        [
          { k: "numero", l: ["Contrato", "Contract"] },
          { k: "placa", l: ["Placa", "Plate"] },
          { k: "modelo", l: ["Moto", "Bike"] },
          { k: "cliente", l: ["Cliente", "Customer"] },
          { k: "doc", l: ["Documento", "ID"] },
          { k: "cel", l: ["Celular", "Phone"] },
          { k: "fSalida", l: ["Salida", "Out"] },
          { k: "fRetorno", l: ["Regreso pactado", "Due"] },
          { k: "fEntrada", l: ["Entrada", "In"] },
          { k: "_e", l: ["Estado", "Status"], csv: (r) => ctEst(r).k },
          {
            k: "_t",
            l: ["Total", "Total"],
            csv: (r) => ctTot(r.data).total,
          },
          {
            k: "_s",
            l: ["Saldo", "Balance"],
            csv: (r) => ctTot(r.data).saldo,
          },
        ],
        rows.map((x) => x.r),
      );
  };
}

export { ctEstV1, ctNuevoV1, ctFichaV1, viewContratosV1 };
