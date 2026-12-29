import { staffName } from "../../core/data.js";
import { EN, T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { LOGO } from "../../core/logo.js";
import { S } from "../../core/state.js";
import {
  $,
  esc,
  fd,
  fdl,
  fdt,
  fmtN,
  money,
  num,
  plateH,
  plateN,
  sedeN,
  toast,
  unaVez,
} from "../../core/utils.js";
import { moneyInp } from "../control/vista.js";
import { pypDates } from "../motos/pico-y-placa.js";
import { resGroup } from "./selector-motos.js";
import { confirmBox, modal } from "../../ui/modal.js";
import { cardModal } from "../../ui/share-card.js";

function showReservaCard(rec) {
  const d = rec.data;
  const t = (l, es, en) => (l === "en" ? en : es);
  const G = resGroup(rec);
  const gTot = G.reduce((s, r) => s + num(r.data.total), 0),
    gDep = G.reduce((s, r) => s + num(r.data.deposito), 0);
  const fdl2 = (s, l) => {
    const o = S.lang;
    S.lang = l;
    const r = fdl(s);
    S.lang = o;
    return r;
  };
  cardModal(
    T("Confirmación de reserva", "Booking confirmation"),
    (
      l,
    ) => `<div class="rcpt"><div class="hd"><img src="${LOGO}" alt="CSF"><div class="ttl">${t(l, "Reserva confirmada", "Booking confirmed")}</div><div class="code">${t(l, "Código", "Code")} ${esc(d.codigo || rec.id.slice(0, 8).toUpperCase())} · CSF Rentals ${esc(sedeN(rec.sede))}</div></div>
  <div class="bd"><div class="row"><span>${t(l, "Cliente", "Customer")}</span><span>${esc(d.cliente)}</span></div><div class="row"><span>${t(l, "Documento", "ID")}</span><span>${esc(d.doc)}</span></div>${G.length > 1 ? `<div style="margin:10px 0 4px;font:700 12px var(--fb);color:#666;letter-spacing:.5px">${t(l, "MOTOS DEL GRUPO", "GROUP BIKES")} (${G.length})</div>${G.map((r, ix) => `<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px dashed #e2e2e2;font-size:13.5px"><div><b>${esc(r.data.modelo || "")}</b> · ${esc(r.data.placa)}<div style="font-size:12px;color:#666">${t(l, "Responsable", "Rider")}: ${esc(r.data.grupoRol === "Titular" ? r.data.cliente + " (" + t(l, "titular", "lead") + ")" : r.data.responsable || t(l, "por confirmar", "to be confirmed"))}${r.data.grupoRol !== "Titular" && r.data.docResp ? " · " + esc(r.data.docResp) : ""}</div></div><div style="text-align:right;white-space:nowrap">${r.data.tarifa ? money(r.data.tarifa) + '<span style="font-size:11px;color:#6b6b6b">/' + t(l, "día", "day") + "</span>" : ""}</div></div>`).join("")}` : `<div class="row"><span>${t(l, "Moto", "Motorcycle")}</span><span>${esc(d.modelo || "")} · ${esc(d.placa)}</span></div>`}
  <div class="big"><div><label>${t(l, "Recogida", "Pickup")}</label><b>${fd(d.fRec)}</b><span class="small">${esc(d.hRec || "")}</span></div><div><label>${t(l, "Devolución", "Return")}</label><b>${fd(d.fDev)}</b><span class="small">${esc(d.hDev || "")}</span></div></div>
  <div class="row"><span>${t(l, "Días", "Days")}</span><span>${fmtN(d.dias)}</span></div>${d.tarifa && G.length === 1 ? `<div class="row"><span>${t(l, "Tarifa diaria", "Daily rate")}</span><span>${money(d.tarifa)}</span></div>` : ""}${(G.length > 1 ? gDep : d.deposito) ? `<div class="row"><span>${t(l, "Depósito / garantía", "Deposit")}${G.length > 1 ? " (" + t(l, "total del grupo", "group total") + ")" : ""}</span><span>${money(G.length > 1 ? gDep : d.deposito)}</span></div>` : ""}<div class="row"><span>${t(l, "Asesor", "Advisor")}</span><span>${esc(staffName(d.asesor))}</span></div>
  ${(G.length > 1 ? gTot : d.total) ? `<div class="tot"><span>${t(l, "Total alquiler", "Rental total")}${G.length > 1 ? " · " + G.length + " " + t(l, "motos", "bikes") : ""}</span><b>${money(G.length > 1 ? gTot : d.total)}</b></div>` : ""}
  ${G.length > 1 ? `<div class="nt" style="background:#111;color:#fff"><b>${t(l, "Importante para reservas de grupo", "Important for group bookings")}</b><div style="margin-top:4px">${t(l, "Todas las personas que tomarán una moto deben presentarse el día de la entrega con su documento de identidad y licencia de conducción vigente. Cada persona puede alquilar solo una (1) motocicleta y firmará su propio contrato como responsable de ella ante cualquier suceso durante el alquiler.", "Everyone who will ride a bike must come on pickup day with their ID and valid driving license. Each person may rent only one (1) motorcycle and will sign their own contract as responsible for it for any event during the rental.")}</div></div>` : ""}
  ${
    pypDates(d.placa, d.fRec, d.fDev, rec.sede).length
      ? `<div class="nt">${t(l, "Aviso: la moto tiene pico y placa el ", "Notice: plate restriction on ")}${pypDates(
          d.placa,
          d.fRec,
          d.fDev,
          rec.sede,
        )
          .map((x) => fdl2(x, l))
          .join(", ")}.</div>`
      : ""
  }
  ${d.obs ? `<div class="nt" style="background:#f4f4f4;color:#333">${esc(d.obs)}</div>` : ""}</div>
  <div class="ft">${t(l, "Presenta tu documento y licencia vigente al recoger la moto. Reserva registrada el ", "Please bring your ID and valid license at pickup. Booking created on ")}${fdt(rec.created_at)}.</div></div>`,
    "reserva_" + (d.codigo || "csf"),
  );
}

function showDepositoCard(rec) {
  const d = rec.data;
  const t = (l, es, en) => (l === "en" ? en : es);
  const EST = {
    es: {
      Retenido: "Retenido",
      Devuelto: "Devuelto",
      "Afectado parcial": "Afectado parcialmente",
      "Afectado total": "Afectado totalmente",
    },
    en: {
      Retenido: "Held",
      Devuelto: "Refunded",
      "Afectado parcial": "Partially applied",
      "Afectado total": "Fully applied",
    },
  };
  cardModal(
    T("Constancia de depósito", "Deposit receipt"),
    (
      l,
    ) => `<div class="rcpt"><div class="hd"><img src="${LOGO}" alt="CSF"><div class="ttl">${t(l, "Constancia de depósito", "Deposit receipt")}</div><div class="code">N.º ${esc(rec.id.slice(0, 8).toUpperCase())} · CSF Rentals ${esc(sedeN(rec.sede))}</div></div>
  <div class="bd"><div class="tot" style="margin:0 0 10px"><span>${t(l, "Valor depositado", "Amount deposited")}</span><b>${money(d.valor)}</b></div>
  <div class="row"><span>${t(l, "Fecha", "Date")}</span><span>${fd(d.fecha)}</span></div><div class="row"><span>${t(l, "Cliente", "Customer")}</span><span>${esc(d.cliente)}</span></div><div class="row"><span>${t(l, "Documento", "ID")}</span><span>${esc(d.doc)}</span></div><div class="row"><span>${t(l, "Medio", "Method")}</span><span>${esc(l === "en" ? EN[d.tipo] || d.tipo : d.tipo)}</span></div>
  ${d.placa || d.moto ? `<div class="row"><span>${t(l, "Moto", "Motorcycle")}</span><span>${esc(d.moto || "")} ${esc(d.placa || "")}</span></div>` : ""}${d.contrato ? `<div class="row"><span>${t(l, "Contrato", "Contract")}</span><span>${esc(d.contrato)}</span></div>` : ""}${d.fEstDev ? `<div class="row"><span>${t(l, "Devolución estimada", "Expected refund")}</span><span>${fd(d.fEstDev)}</span></div>` : ""}
  <div class="row"><span>${t(l, "Estado", "Status")}</span><span>${esc((EST[l] || EST.es)[d.estado] || d.estado)}</span></div>${num(d.descuento) ? `<div class="row"><span>${t(l, "Descontado", "Withheld")}</span><span>${money(d.descuento)} ${d.motivoDesc ? "· " + esc(d.motivoDesc) : ""}</span></div><div class="row"><span>${t(l, "Valor a devolver", "Refund amount")}</span><span>${money(Math.max(0, num(d.valor) - num(d.descuento)))}</span></div>` : ""}
  <div class="row"><span>${t(l, "Recibido por", "Received by")}</span><span>${esc(staffName(d.asesor || rec.created_by))}</span></div></div>
  <div class="ft">${t(l, "El depósito se devuelve al finalizar el alquiler, descontando multas, daños o valores pendientes según el contrato.", "The deposit is refunded at the end of the rental, minus fines, damages or pending amounts per the contract.")}</div></div>`,
    "deposito_" + rec.id.slice(0, 8),
  );
}

/* Recibir moto: kilometraje de regreso obligatorio (actualiza la hoja de vida de la moto automáticamente en la base de datos) */
function resKmModal(r) {
  const d = r.data;
  const mo = (S.cache.motos || []).find(
    (x) => plateN(x.data.placa) === plateN(d.placa),
  );
  const md = mo ? mo.data : {};
  const cur = num(md.km);
  return new Promise((res) => {
    let done = false;
    const fin = (v) => {
      if (done) return;
      done = true;
      res(v);
    };
    const h = `<div class="kv" style="margin-bottom:12px"><div><label>${T("Moto", "Bike")}</label><div>${plateH(d.placa)} ${esc(d.modelo || "")}</div></div><div><label>${T("Cliente", "Customer")}</label><div>${esc(d.cliente || "—")}</div></div><div><label>${T("Alquiler", "Rental")}</label><div>${fd(d.fRec)} → ${fd(d.fDev)}</div></div><div><label>${T("Último kilometraje registrado", "Last recorded mileage")}</label><div>${cur ? `<b>${fmtN(cur)} km</b>${md.kmFecha ? ` · ${fd(md.kmFecha)}` : ""}${md.kmFuente ? ` · ${esc(md.kmFuente)}` : ""}` : `<span class="muted">${T("Sin registro", "None yet")}</span>`}</div></div></div>
     <form class="form" onsubmit="return false"><div class="f w6"><label>${T("Kilometraje con el que regresó la moto", "Return mileage")} <span class="req">*</span></label><input data-km data-money inputmode="numeric" placeholder="${cur ? T("Mayor o igual a ", "At least ") + fmtN(cur) : T("Ej: 12.450", "e.g. 12,450")}" style="font-size:20px;font-weight:700"><div class="hint" data-kmh></div></div>
     <div class="f w6"><label>${T("Observaciones al recibir (opcional)", "Notes on return (optional)")}</label><textarea data-nota placeholder="${T("Estado, novedades, combustible…", "Condition, notes, fuel…")}"></textarea></div></form>`;
    const m = modal(
      T("Recibir moto y finalizar · ", "Receive & finish · ") + (d.placa || ""),
      h,
      {
        size: "sm",
        foot: `<button class="btn" data-n>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-y>${ic("check", 16)} ${T("Recibir y finalizar", "Receive & finish")}</button>`,
        onClose: () => fin(null),
      },
    );
    moneyInp(m);
    const ki = $("[data-km]", m),
      kh = $("[data-kmh]", m);
    setTimeout(() => ki.focus(), 60);
    ki.addEventListener("input", () => {
      const v = num(ki.value);
      kh.innerHTML =
        !v || !cur
          ? ""
          : v < cur
            ? `<span class="r">${T("Menor que el último registrado", "Lower than last recorded")} (${fmtN(cur)})</span>`
            : `${T("Recorrió", "Driven")} <b>${fmtN(v - cur)} km</b> ${T("desde el último registro", "since last record")}`;
    });
    $("[data-n]", m).onclick = () => {
      m.remove();
      fin(null);
    };
    $("[data-y]", m).onclick = unaVez(async () => {
      const v = num(ki.value);
      if (!v || v <= 0) {
        toast(
          T(
            "Escribe el kilometraje con el que regresó la moto",
            "Enter the return mileage",
          ),
          1,
        );
        ki.focus();
        return;
      }
      if (
        cur &&
        v < cur &&
        !(await confirmBox(
          T(
            `El kilometraje (<b>${fmtN(v)}</b>) es menor que el último registrado (<b>${fmtN(cur)}</b>). Quedará anotado en el historial de la moto, pero no reemplazará el actual. ¿Es correcto?`,
            "Lower than last recorded. Continue?",
          ),
        ))
      )
        return;
      if (
        cur &&
        v - cur > 20000 &&
        !(await confirmBox(
          T(
            `La moto habría recorrido <b>${fmtN(v - cur)} km</b> desde el último registro. ¿El valor es correcto?`,
            "Very large jump. Correct?",
          ),
        ))
      )
        return;
      const nota = $("[data-nota]", m).value.trim();
      m.remove();
      fin({ km: v, nota });
    });
    ki.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        $("[data-y]", m).click();
      }
    });
  });
}

export { showReservaCard, showDepositoCard, resKmModal };
