import { subirOAvisar } from "../../core/attachments.js";
import { render } from "../../app/shell.js";
import {
  load,
  loadMotos,
  motoBy,
  saveRec,
  staffName,
} from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  addD,
  diffD,
  errMsg,
  esc,
  fd,
  fdl,
  fmtN,
  mIn,
  money,
  num,
  plateH,
  plateN,
  sedeN,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { cliFind } from "../clientes/modulo.js";
import { cliDocs, cliEnsure, cliUploadDocs } from "./documentos.js";
import { ctFicha } from "./ficha.js";
import { inLink } from "./inspecciones.js";
import { CT_TERMINOS, ctNow, ctTot, sigPad } from "./modulo.js";
import { ctPago } from "./pagos.js";
import { motoCmp } from "../reservas/selector-motos.js";
import { resIssues } from "../reservas/validaciones.js";
import { CB_SRC } from "../../ui/combo.js";
import { confirmBox, modal } from "../../ui/modal.js";

/* ---------- NUEVO CONTRATO (documentación y firma; sin inspección) ---------- */
async function ctNuevo(resId) {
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
        r.data.fRec <= addD(today(), 7) &&
        !r.data.contratoId,
    )
    .sort((a, b) =>
      String(a.data.fRec + a.data.hRec).localeCompare(
        String(b.data.fRec + b.data.hRec),
      ),
    );
  const cli0 =
    rd.doc || rd.cliente ? cliFind(rd.cliente, rd.doc, rd.cel) : null;
  const cd = cli0 ? cli0.data : {};
  const fld = (k, l, v, o) =>
    `<div class="f ${(o && o.w) || "w2"}"><label>${l}${o && o.req ? ' <span class="r">*</span>' : ""}</label><input data-c="${k}" data-k="${k}" ${o && o.t ? `type="${o.t}"` : ""} ${o && o.money ? "data-money" : ""} value="${esc(v ?? "")}" ${o && o.ph ? `placeholder="${esc(o.ph)}"` : ""}></div>`;
  const h = `<div class="stp" data-stp><div class="on" data-go="0">1 · ${T("Cliente y documentos", "Customer & ID")}</div><div data-go="1">2 · ${T("Moto, tiempo y cobro", "Bike, time & charges")}</div><div data-go="2">3 · ${T("Términos y firma", "Terms & signature")}</div></div>
  <form onsubmit="return false">
  <div class="stpb on" data-b="0"><div class="form" style="padding:0">
   <div class="f w6"><label>${T("¿Viene de una reserva?", "From a booking?")}</label><select data-c="reservaId"><option value="">${T("No · alquiler sin reserva previa", "No · walk-in rental")}</option>${pend.map((r) => `<option value="${r.id}" ${rs && rs.id === r.id ? "selected" : ""}>${fd(r.data.fRec)} ${esc(r.data.hRec || "")} · ${esc(r.data.cliente)} · ${esc(r.data.placa)} → ${fd(r.data.fDev)}</option>`).join("")}${rs && !pend.includes(rs) ? `<option value="${rs.id}" selected>${esc(rd.cliente)} · ${esc(rd.placa)}</option>` : ""}</select></div>
   ${fld("cliente", T("Nombre completo", "Full name"), rd.cliente || cd.nombre, { w: "w3", req: 1 })}${fld("doc", T("Documento (CC / pasaporte)", "ID / passport"), rd.doc || cd.doc, { req: 1 })}${fld("cel", T("Celular / WhatsApp", "Phone"), rd.cel || cd.cel, { w: "w1", req: 1 })}
   ${fld("correo", T("Correo", "Email"), rd.correo || cd.correo, { w: "w2" })}${fld("direccion", T("Dirección", "Address"), cd.direccion, { w: "w2" })}${fld("ciudad", T("Ciudad", "City"), cd.ciudad || "", { w: "w1" })}${fld("pais", T("País", "Country"), rd.pais || cd.pais || "Colombia", { w: "w1" })}
   ${fld("licencia", T("N.º licencia de conducción", "License no."), cd.licencia, { w: "w2", req: 1 })}${fld("licVence", T("Licencia vence", "License expires"), cd.licVence, { t: "date", w: "w2" })}${fld("fechaNac", T("Fecha de nacimiento", "Birth date"), cd.fechaNac, { t: "date", w: "w2" })}
   ${fld("cond2", T("Conductor adicional (nombre y documento)", "Additional driver"), "", { w: "w3", ph: T("Opcional", "Optional") })}${fld("cond2Lic", T("Licencia conductor adicional", "Additional driver license"), "", { w: "w3" })}
   <div class="f w6"><label>${T("Documentos del cliente", "Customer documents")} <span class="r">*</span> <span class="small muted" style="font-weight:500">· ${T("filtro obligatorio: al menos el documento de identidad", "required: at least the ID")}</span></label><div data-docsinfo class="small" style="margin-bottom:6px"></div>
    <div class="docs3"><label class="dz" data-dz="id-frente"><input type="file" accept="image/*,application/pdf" capture="environment" hidden data-doc="id-frente">${ic("upload", 18)}<br><b>${T("Documento · frente", "ID · front")}</b><div class="small" data-dzn></div></label><label class="dz" data-dz="id-reverso"><input type="file" accept="image/*,application/pdf" capture="environment" hidden data-doc="id-reverso">${ic("upload", 18)}<br><b>${T("Documento · reverso", "ID · back")}</b><div class="small" data-dzn></div></label><label class="dz" data-dz="licencia"><input type="file" accept="image/*,application/pdf" capture="environment" hidden data-doc="licencia">${ic("upload", 18)}<br><b>${T("Licencia de conducción", "Driving license")}</b><div class="small" data-dzn></div></label></div></div>
   <div class="f w6" data-cliwarn></div></div></div>
  <div class="stpb" data-b="1"><div class="form" style="padding:0">
   <div class="f w2"><label>${T("Moto (placa)", "Bike (plate)")} <span class="r">*</span></label><div class="cb" data-src="ctMoto"><input class="cb-in" autocomplete="off" placeholder="${T("Placa, marca o referencia…", "Plate, make or model…")}" value="${esc(rd.placa || "")}"><input type="hidden" data-c="placa" value="${esc(rd.placa || "")}"></div></div><div class="f w4" data-mdet style="align-self:end"></div>
   ${fld("fSalida", T("Fecha de salida", "Pickup date"), rd.fRec && rd.fRec > today() ? rd.fRec : n.f, { t: "date", req: 1 })}${fld("hSalida", T("Hora", "Time"), rd.hRec || n.h, { t: "time", w: "w1" })}${fld("fRetorno", T("Fecha de regreso", "Due back"), rd.fDev, { t: "date", req: 1 })}${fld("hRetorno", T("Hora", "Time"), rd.hDev || n.h, { t: "time", w: "w1" })}
   <div class="f w6" data-disp></div>
   ${fld("tarifa", T("Tarifa por día", "Daily rate"), mIn(rd.tarifa), { money: 1 })}${fld("dias", T("Días cobrados", "Days charged"), rd.dias || "", { w: "w1" })}${fld("descuento", T("Descuento / promoción", "Discount"), "", { money: 1, w: "w1" })}${fld("ivaPct", T("IVA %", "VAT %"), "19", { w: "w1" })}${fld("kmLibres", T("Km libres", "Free km"), "", { w: "w1", ph: T("Ilimitado", "Unlimited") })}
   <div class="f w6"><label>${T("Cargos adicionales", "Extra charges")}</label><div data-extras></div><button type="button" class="btn sm" data-xadd>${ic("plus", 14)} ${T("Agregar cargo (accesorio, domicilio, seguro…)", "Add charge")}</button></div>
   <div class="f w6" data-totbox></div>
   ${fld("pagoValor", T("Pago recibido (entra a Ventas e ingresos)", "Payment received"), "", { money: 1 })}<div class="f w2"><label>${T("Medio de pago", "Method")}</label><select data-c="pagoMedio">${["Bold", "Efectivo", "Transferencia", "Datáfono", "Otro"].map((x) => `<option>${x}</option>`).join("")}</select></div>${fld("pagoNota", T("Referencia", "Reference"), "", { w: "w2" })}
   <div class="f w2"><label>${T("Garantía", "Guarantee")}</label><select data-c="garTipo"><option value="Tarjeta">${T("Tarjeta (autorización de cargos)", "Card authorization")}</option><option value="Depósito">${T("Depósito en dinero", "Cash deposit")}</option><option value="Ninguna">${T("Ninguna", "None")}</option></select></div>${fld("garLast4", T("Últimos 4 dígitos", "Last 4"), "", { w: "w1", ph: "1234" })}${fld("garFranq", T("Franquicia", "Brand"), "", { w: "w1", ph: "Visa" })}${fld("depValor", T("Depósito", "Deposit"), "", { money: 1, w: "w1" })}<div class="f w1"><label>${T("Medio", "Method")}</label><select data-c="depMedio">${["Efectivo", "Transferencia", "Tarjeta/Voucher"].map((x) => `<option>${x}</option>`).join("")}</select></div></div></div>
  <div class="stpb" data-b="2"><div class="form" style="padding:0"><div class="f w6"><div data-resumen></div></div>
   <div class="f w6"><div style="max-height:190px;overflow:auto;border:1px solid #e5e5e5;border-radius:10px;padding:10px 12px;font-size:11.5px;line-height:1.5;text-align:justify;background:#fcfcfc">${esc(CT_TERMINOS)}</div></div>
   <div class="f w6"><label class="chk"><input type="checkbox" data-acepta> <b>${T("El cliente leyó y acepta los términos y condiciones del contrato de arrendamiento de motocicleta", "Customer accepts the terms")}</b></label><label class="chk"><input type="checkbox" data-datos checked> ${T("Autoriza el tratamiento de datos personales (Ley 1581 de 2012)", "Data processing authorization")}</label></div>
   <div class="f w4"><label>${T("Firma del cliente", "Customer signature")} <span class="r">*</span></label><div data-sig></div></div><div class="f w2"><label>${T("Documentó", "Prepared by")}</label><div class="kc"><b>${esc(S.me.name + " " + (S.me.last || ""))}</b><div class="small muted">${fdl(today())}</div><div class="small" style="margin-top:6px">${T("La inspección y entrega de la moto la registra el personal de entregas en “Inspecciones”.", "Bike inspection is done in “Inspections”.")}</div></div></div></div></div>
  </form>`;
  const m = modal(T("Nuevo contrato de alquiler", "New rental contract"), h, {
    size: "lg",
    foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><span style="flex:1"></span><button class="btn" data-prev style="display:none">‹ ${T("Anterior", "Back")}</button><button class="btn dark" data-next>${T("Siguiente", "Next")} ›</button><button class="btn pri" data-ok style="display:none">${ic("check", 16)} ${T("Firmar y crear contrato", "Sign & create")}</button>`,
  });
  m.querySelector(".modal").style.maxWidth = "1050px";
  let step = 0;
  const sig = sigPad($("[data-sig]", m));
  const g = (k) => {
    const e = $(`[data-c="${k}"]`, m);
    return e ? e.value.trim() : "";
  };
  const docs = {};
  let docsExist = 0;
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
  const docsInfo = async () => {
    const c = cliFind(g("cliente"), g("doc"), g("cel"));
    const box = $("[data-docsinfo]", m);
    if (!c) {
      docsExist = 0;
      box.innerHTML = g("doc")
        ? `<span class="muted">${T("Cliente nuevo: carga sus documentos.", "New customer: upload documents.")}</span>`
        : "";
      return;
    }
    const fs = await cliDocs(c);
    docsExist = fs.filter((f) => /doc-id/.test(f.name)).length;
    box.innerHTML = `${c.data.etiqueta && ["No alquilar", "Precaución"].includes(c.data.etiqueta) ? `<span class="pill red">${esc(c.data.etiqueta)}</span> ` : ""}${fs.length ? `<span style="color:var(--green)">✓ ${T("El cliente ya tiene", "Customer already has")} ${fs.length} ${T("documento(s) en su perfil", "document(s) on file")}</span>` : `<span class="r">${T("El cliente no tiene documentos en su perfil", "No documents on file")}</span>`}`;
  };
  m.addEventListener("change", (e) => {
    const f = e.target.closest("[data-doc]");
    if (f && f.files[0]) {
      docs[f.dataset.doc] = f.files[0];
      const z = f.closest("[data-dz]");
      z.classList.add("ok");
      z.querySelector("[data-dzn]").textContent = f.files[0].name.slice(0, 28);
    }
  });
  const setStep = (s) => {
    step = s;
    m.querySelectorAll("[data-b]").forEach((b) =>
      b.classList.toggle("on", +b.dataset.b === s),
    );
    m.querySelectorAll("[data-go]").forEach((b) => {
      b.classList.toggle("on", +b.dataset.go === s);
      b.classList.toggle("ok", +b.dataset.go < s);
    });
    $("[data-prev]", m).style.display = s ? "" : "none";
    $("[data-next]", m).style.display = s < 2 ? "" : "none";
    $("[data-ok]", m).style.display = s === 2 ? "" : "none";
    if (s === 2) {
      resumen();
      setTimeout(() => window.dispatchEvent(new Event("resize")), 50);
    }
    m.querySelector(".mb").scrollTop = 0;
  };
  const valid = (s) => {
    if (s === 0) {
      if (!g("cliente") || !g("doc") || !g("cel"))
        return T(
          "Completa nombre, documento y celular",
          "Fill name, ID and phone",
        );
      if (!g("licencia"))
        return T(
          "Registra el número de licencia de conducción",
          "Enter license number",
        );
      if (!docsExist && !docs["id-frente"])
        return T(
          "Carga el documento de identidad del cliente (frente)",
          "Upload ID front",
        );
      if (g("licVence") && g("licVence") < today())
        return T("La licencia de conducción está vencida", "License expired");
    }
    if (s === 1) {
      const pl = plateN(g("placa"));
      if (!pl || !motoBy(pl))
        return T("Elige una moto registrada", "Pick a bike");
      if (!g("fSalida") || !g("fRetorno") || g("fRetorno") < g("fSalida"))
        return T("Revisa las fechas de salida y regreso", "Check dates");
    }
    return "";
  };
  m.addEventListener("click", (e) => {
    const go = e.target.closest("[data-go]");
    if (go) {
      const t = +go.dataset.go;
      for (let i = 0; i < t; i++) {
        const v = valid(i);
        if (v) {
          setStep(i);
          return toast(v, 1);
        }
      }
      setStep(t);
    }
    if (e.target.closest("[data-next]")) {
      const v = valid(step);
      if (v) return toast(v, 1);
      setStep(step + 1);
    }
    if (e.target.closest("[data-prev]")) setStep(step - 1);
    const x = e.target.closest("[data-xdel]");
    if (x) {
      x.closest(".ctx").remove();
      upd();
    }
  });
  $("[data-xadd]", m).onclick = () => {
    $("[data-extras]", m).insertAdjacentHTML(
      "beforeend",
      `<div class="ctx" style="display:grid;grid-template-columns:2fr 1fr auto;gap:6px;margin:4px 0"><input data-xc placeholder="${T("Concepto", "Item")}"><input data-xv data-money placeholder="$"><button type="button" class="btn sm ghost" data-xdel>✕</button></div>`,
    );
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
  let pagoTouched = false;
  $('[data-c="pagoValor"]', m).addEventListener(
    "input",
    () => (pagoTouched = true),
  );
  const upd = () => {
    const pl = g("placa"),
      mo = motoBy(pl);
    $("[data-mdet]", m).innerHTML = mo
      ? `<div class="small">${plateH(pl)} <b>${esc((mo.marca || "") + " " + (mo.modelo || ""))}</b> · ${esc(mo.color || "")} · ${esc(sedeN(mo.sede))}${num(mo.diaria_ref || mo.diaria) ? ` · ${T("tarifa del perfil", "profile rate")} ${money(mo.diaria_ref || mo.diaria)}` : ""}</div>`
      : "";
    const ti = $('[data-c="tarifa"]', m);
    if (mo && !ti.value && num(mo.diaria_ref || mo.diaria))
      ti.value = mIn(mo.diaria_ref || mo.diaria);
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
        : `<div class="small" style="color:var(--green)">✓ ${T("Moto libre", "Bike free")} · ${fmtN(Math.max(1, diffD(g("fSalida"), g("fRetorno"))))} ${T("días de alquiler", "rental days")}</div>`;
    } else box.innerHTML = "";
    const t = ctTot(Object.assign(draft(), { pagos: [] }));
    const pv = $('[data-c="pagoValor"]', m);
    if (!pagoTouched) pv.value = t.total ? mIn(t.total) : "";
    const t2 = ctTot(draft());
    $("[data-totbox]", m).innerHTML =
      `<div class="kc" style="display:flex;gap:18px;flex-wrap:wrap;justify-content:flex-end;font-size:13.5px"><span>${T("Alquiler", "Rental")} ${money(t2.base)}</span>${num(g("descuento")) ? `<span>${T("Descuento", "Discount")} −${money(g("descuento"))}</span>` : ""}${t2.ext ? `<span>${T("Cargos", "Charges")} ${money(t2.ext)}</span>` : ""}<span>${T("Impuestos", "Taxes")} ${money(t2.imp)}</span><b style="font-size:16px">${T("Total", "Total")} ${money(t2.total)}</b><span>${T("Saldo", "Balance")} <b class="${t2.saldo > 0.5 ? "r" : ""}">${money(t2.saldo)}</b></span></div>`;
  };
  const resumen = () => {
    const t = ctTot(draft());
    $("[data-resumen]", m).innerHTML =
      `<div class="kc" style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;font-size:13px"><div><div class="muted small">${T("Cliente", "Customer")}</div><b>${esc(g("cliente"))}</b><div class="small">${esc(g("doc"))}</div></div><div><div class="muted small">${T("Moto", "Bike")}</div><b>${esc(plateN(g("placa")))}</b><div class="small">${esc((motoBy(plateN(g("placa"))) || {}).modelo || "")}</div></div><div><div class="muted small">${T("Tiempo", "Period")}</div><b>${fd(g("fSalida"))} → ${fd(g("fRetorno"))}</b><div class="small">${esc(g("hSalida"))} · ${esc(g("hRetorno"))}</div></div><div><div class="muted small">${T("Total / pagado", "Total / paid")}</div><b>${money(t.total)}</b><div class="small">${money(t.pag)} · ${T("saldo", "balance")} ${money(t.saldo)}</div></div></div>`;
  };
  m.addEventListener("input", upd);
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
        set("fSalida", d.fRec > today() ? d.fRec : today());
        set("hSalida", d.hRec);
        set("fRetorno", d.fDev);
        set("hRetorno", d.hDev);
        set("tarifa", mIn(d.tarifa));
        set("dias", d.dias);
        set("placa", d.placa);
        $('[data-src="ctMoto"] .cb-in', m).value = d.placa;
      }
    }
    if (
      e.target.matches('[data-c="doc"],[data-c="cliente"],[data-c="reservaId"]')
    )
      docsInfo();
    upd();
  });
  upd();
  docsInfo();
  $("[data-ok]", m).onclick = unaVez(async () => {
    for (let i = 0; i < 2; i++) {
      const v = valid(i);
      if (v) {
        setStep(i);
        return toast(v, 1);
      }
    }
    if (!$("[data-acepta]", m).checked)
      return toast(
        T(
          "El cliente debe aceptar los términos",
          "Customer must accept the terms",
        ),
        1,
      );
    if (!sig.has())
      return toast(T("Falta la firma del cliente", "Signature missing"), 1);
    const pl = plateN(g("placa")),
      mo = motoBy(pl);
    const cli = cliFind(g("cliente"), g("doc"), g("cel"));
    if (
      cli &&
      cli.data.etiqueta === "No alquilar" &&
      !(await confirmBox(
        T(
          `⚠ Cliente marcado como <b>No alquilar</b>${cli.data.obs ? ": " + esc(cli.data.obs) : ""}. ¿Continuar?`,
          `Do not rent. Continue?`,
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
          "La moto tiene otra ocupación en esas fechas. ¿Crear el contrato de todas formas?",
          "Bike occupied. Continue?",
        ),
      ))
    )
      return;
    const btn = $("[data-ok]", m);
    btn.disabled = true;
    btn.textContent = T("Guardando…", "Saving…");
    let creado = null;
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
        estado: "Pendiente de entrega",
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
        kmLibres: g("kmLibres"),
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
        acepta: true,
        datosAut: $("[data-datos]", m).checked,
        documentoPor: S.me.email,
        documentoAt: new Date().toISOString(),
        hist: [
          {
            at: new Date().toISOString(),
            por: S.me.email,
            ev: T(
              "Contrato firmado · pendiente de entrega de la moto",
              "Signed · pending delivery",
            ),
          },
        ],
      };
      let row = await saveRec("contratos", null, d, mo.sede, pl);
      const id = row.id;
      creado = row;
      const sb = await sig.blob();
      if (sb)
        await subirOAvisar(
          `contratos/${id}/${Date.now()}_firma_cliente.png`,
          sb,
        );
      const c2 = await cliEnsure(d).catch(() => null);
      if (c2) await cliUploadDocs(c2, Object.entries(docs)).catch(() => {});
      let resRow = null;
      if (rid) {
        const r = (S.cache.reservas || []).find((x) => x.id === rid);
        if (r)
          resRow = await saveRec(
            "reservas",
            r,
            Object.assign({}, r.data, {
              contratoId: id,
              contrato: numero,
              fRec: d.fSalida,
              hRec: d.hSalida,
              fDev: d.fRetorno,
              hDev: d.hRetorno,
              cel: r.data.cel || d.cel,
              doc: r.data.doc || d.doc,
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
            estado: "Confirmada",
            walkin: true,
            contratoId: id,
            contrato: numero,
            codigo: numero,
            canal: "Contrato",
            asesor: S.me.email,
            obs:
              T("Ocupación del contrato ", "Occupancy for contract ") + numero,
          },
          mo.sede,
          pl,
        );
      const upd2 = {
        reservaId: resRow ? resRow.id : "",
        clienteId: c2 ? c2.id : "",
      };
      if (num(g("pagoValor"))) {
        upd2.pagos = [
          await ctPago(
            row,
            {
              valor: num(g("pagoValor")),
              medio: g("pagoMedio"),
              nota: g("pagoNota"),
            },
            true,
          ),
        ];
      }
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
        ).catch((e) => {
          toast(
            T(
              "El contrato se creó, pero el depósito no quedó registrado en Depósitos: ",
              "Contract created, but the deposit was not recorded: ",
            ) + errMsg(e),
            1,
          );
          return null;
        });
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
      const ins = (S.cache.inspecciones || []).filter(
        (x) =>
          x.data.tipo === "Salida" &&
          x.data.placa === pl &&
          !x.data.contratoId &&
          x.data.fecha >= addD(today(), -1),
      );
      m.remove();
      toast(
        T(
          `Contrato ${numero} creado · pendiente de entrega`,
          `Contract ${numero} created`,
        ),
      );
      render();
      if (
        ins.length &&
        (await confirmBox(
          T(
            `Ya hay una <b>inspección de salida</b> de ${pl} sin contrato (${fd(ins[0].data.fecha)} ${ins[0].data.hora || ""}, ${esc(staffName(ins[0].data.inspector))}). ¿Vincularla a este contrato y registrar la entrega?`,
            `Link existing inspection?`,
          ),
        ))
      ) {
        await inLink(ins[0], row);
      }
      setTimeout(() => ctFicha(id), 350);
    } catch (err) {
      if (creado) {
        /* Reintentar desde aquí crearía un segundo contrato con otro pago y otra ocupación */
        m.remove();
        toast(
          T(
            `El contrato ${creado.data.numero} SÍ quedó creado, pero no se completó todo. No lo hagas de nuevo: revisa en su ficha el pago, el depósito y la reserva. `,
            `Contract ${creado.data.numero} WAS created, but some steps failed. Do not create it again; check payment, deposit and booking. `,
          ) + errMsg(err),
          1,
        );
        render();
        return;
      }
      btn.disabled = false;
      btn.textContent = T("Firmar y crear contrato", "Sign & create");
      toast(errMsg(err), 1);
    }
  });
}

export { ctNuevo };
