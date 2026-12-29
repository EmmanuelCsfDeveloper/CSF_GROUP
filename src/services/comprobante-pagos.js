import { T, tr } from "../core/i18n.js";
import { ic } from "../core/icons.js";
import { LOGO } from "../core/logo.js";
import { MODS } from "../core/registro.js";
import { S } from "../core/state.js";
import {
  esc,
  fd,
  money,
  num,
  plateN,
  r2,
  sedeN,
  today,
} from "../core/utils.js";
import { danoTotal } from "../domain/estados.js";
import { nextDue } from "../domain/pagos.js";
import { dnEstado } from "../features/danos/responsabilidades.js";
import { cardModal } from "../ui/share-card.js";

/* ===== Comprobante de pagos para el cliente: Daños de motos y Préstamos ===== */
function pagoComprobante(kind, rec) {
  if (!rec) return;
  const d = rec.data;
  const isD = kind === "danos";
  const total = isD ? danoTotal(d) : num(d.total);
  const pagos = (Array.isArray(d.pagos) ? d.pagos : [])
    .filter((p) => num(p.valor))
    .slice()
    .sort((a, b) => String(a.fecha || "").localeCompare(String(b.fecha || "")));
  const pagado = pagos.reduce((s, p) => s + num(p.valor), 0),
    saldo = r2(Math.max(0, total - pagado));
  const n = saldo > 0.5 && total > 0 ? nextDue(d, total) : null;
  const est = isD ? dnEstado(d).l : saldo <= 0.5 ? T("Pagado", "Paid") : "";
  const code = (isD ? "DN-" : "PR-") + rec.id.slice(0, 6).toUpperCase();
  const mo =
    isD && d.placa
      ? (S.motos || []).find((m) => plateN(m.placa) === plateN(d.placa))
      : null;
  const fname =
    (isD ? "Comprobante dano " : "Comprobante prestamo ") +
    (d.responsable || "") +
    " " +
    today();
  cardModal(
    isD
      ? T("Comprobante de pagos · Daño", "Payment receipt · Damage")
      : T("Comprobante de pagos · Préstamo", "Payment receipt · Loan"),
    (l) => {
      const t = (es, en) => (l === "en" ? en : es);
      const fdx = (s) => (s ? fd(s) : "—");
      const row = (a, b) =>
        b === "" || b == null
          ? ""
          : `<div class="row"><span>${a}</span><span>${b}</span></div>`;
      const items = isD
        ? (d.items || []).filter((i) => num(i.valor) || i.parte || i.tipo)
        : [];
      return `<div class="rcpt"><div class="hd"><img src="${LOGO}" alt="CSF"><div class="ttl">${t("Comprobante de pagos", "Payment receipt")}</div><div class="code">${isD ? t("Responsabilidad por daño", "Damage liability") : t("Préstamo / compromiso de pago", "Loan / payment commitment")} · ${code}${isD && rec.sede ? " · CSF Rentals " + esc(sedeN(rec.sede)) : " · Grupo CSF"}</div></div>
    <div class="bd">${row(t("Responsable", "Responsible"), esc(d.responsable || "—"))}${row(t("Documento", "ID"), esc(d.doc || ""))}${row(t("Teléfono", "Phone"), esc(d.cel || ""))}
     ${isD ? row(t("Moto", "Motorcycle"), esc([mo ? ((mo.marca || "") + " " + (mo.modelo || "")).trim() : "", d.placa].filter(Boolean).join(" · "))) + row(t("Fecha del daño", "Damage date"), fdx(d.fecha)) + row(t("Contrato", "Contract"), esc(d.contrato || "")) : row(t("Concepto", "Purpose"), esc(d.referencia || "")) + row(t("Fecha del préstamo", "Loan date"), fdx(d.fecha))}
     ${items.length ? `<div style="margin:12px 0 4px;font:700 12px var(--fb);color:#666;letter-spacing:.5px">${t("CONCEPTOS DEL DAÑO", "DAMAGE ITEMS")}</div>${items.map((i) => `<div style="display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-bottom:1px dashed #e2e2e2;font-size:13.5px"><span>${esc(i.parte || i.tipo || "")}${i.tipo && i.parte ? ` <span style="color:#6b6b6b;font-size:12px">· ${esc(i.tipo)}</span>` : ""}</span><b style="white-space:nowrap">${money(num(i.valor))}</b></div>`).join("")}${d.seguroAplica === "Sí" && num(d.seguroCubre) ? `<div style="display:flex;justify-content:space-between;padding:5px 0;font-size:13.5px;color:#147645"><span>${t("Cubre el seguro", "Covered by insurance")}</span><b>− ${money(num(d.seguroCubre))}</b></div>` : ""}` : ""}
     <div class="big" style="margin-top:14px"><div><label>${t("Valor total a cargo", "Total amount")}</label><b>${money(total)}</b></div><div><label>${t("Total pagado", "Total paid")}</label><b style="color:#147645">${money(pagado)}</b></div></div>
     <div style="background:${saldo > 0.5 ? "#fdecec" : "#e9f7ef"};border-radius:10px;padding:12px 14px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;gap:10px"><div><div style="font-size:12px;color:#666">${t("Saldo pendiente por pagar", "Remaining balance")}</div><div style="font:700 24px/1.1 var(--fd);color:${saldo > 0.5 ? "#d3121b" : "#147645"}">${money(saldo)}</div></div><div style="text-align:right;font-size:12.5px">${saldo <= 0.5 ? `<b style="color:#147645">${t("✓ Pagado en su totalidad", "✓ Paid in full")}</b>` : n && n.fecha ? `${t("Próximo pago", "Next payment")}<br><b>${money(Math.min(n.valor || saldo, saldo))}</b> · ${fd(n.fecha)}` : ""}</div></div>
     ${num(d.cuotas) ? row(t("Acuerdo de pago", "Payment plan"), `${num(d.cuotaInicial) ? t("Inicial ", "Initial ") + money(num(d.cuotaInicial)) + " + " : ""}${num(d.cuotas)} ${t("cuotas de", "installments of")} ${money(num(d.valorCuota))}${d.periodicidad ? " · " + esc(tr(d.periodicidad)) : ""}`) : ""}
     <div style="margin:12px 0 4px;font:700 12px var(--fb);color:#666;letter-spacing:.5px">${t("PAGOS RECIBIDOS", "PAYMENTS RECEIVED")} (${pagos.length})</div>
     ${pagos.length ? pagos.map((p, ix) => `<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px dashed #e2e2e2;font-size:13.5px"><div><b>${ix + 1}.</b> ${fdx(p.fecha)}<div style="font-size:12px;color:#6b6b6b">${esc([p.medio, p.recibo ? t("Recibo ", "Receipt ") + p.recibo : "", p.nota].filter(Boolean).join(" · "))}</div></div><b style="white-space:nowrap">${money(num(p.valor))}</b></div>`).join("") : `<div style="font-size:13px;color:#6b6b6b;padding:6px 0">${t("Aún no se han registrado pagos.", "No payments recorded yet.")}</div>`}
     ${row(t("Estado", "Status"), esc(est))}
     <div style="font-size:11.5px;color:#6b6b6b;margin-top:12px;text-align:center">${t("Comprobante generado el", "Receipt issued on")} ${fd(today())} · ${t("CSF Grupo empresarial", "CSF Business Group")}${S.me && S.me.name ? " · " + t("Emitido por", "Issued by") + " " + esc(S.me.name) : ""}</div></div></div>`;
    },
    fname,
  );
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installServicesComprobantePagos() {
  (function () {
    for (const k of ["danos", "prestamos"]) {
      const M = MODS[k];
      if (!M) continue;
      const od = M.detail;
      M.detail = async (rec, el, d) => {
        if (od) await od(rec, el, d);
        const b = document.createElement("div");
        b.className = "sec";
        b.innerHTML = `<button class="btn dark" data-compr>${ic("file", 16)} ${T("Comprobante de pagos para el cliente", "Payment receipt for the customer")}</button><div class="small muted" style="margin-top:6px">${T("Muestra lo pagado y el saldo pendiente, listo para imprimir, guardar en PDF o enviar como imagen.", "Shows paid amount and balance; print, PDF or image.")}</div>`;
        el.prepend(b);
        b.querySelector("[data-compr]").onclick = () => pagoComprobante(k, rec);
      };
    }
  })();
}

export { pagoComprobante, installServicesComprobantePagos };
