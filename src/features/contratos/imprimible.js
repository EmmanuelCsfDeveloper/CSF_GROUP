import { render } from "../../app/shell.js";
import { listFiles, signed } from "../../core/attachments.js";
import { delRec, load, saveRec, staffName } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { LOGO } from "../../core/logo.js";
import { isSuper } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  errMsg,
  esc,
  fd,
  fdt,
  fmtN,
  money,
  num,
  sedeN,
  toast,
  unaVez,
} from "../../core/utils.js";
import { CT_CHK, CT_CHKT, CT_EMP, CT_TERMINOS, ctTot } from "./modulo.js";
import { modal } from "../../ui/modal.js";

/* ===== Contrato imprimible en 2 páginas + eliminación total (super) ===== */
async function ctImprimir(r) {
  const d = r.data,
    t = ctTot(d);
  let firma = "";
  try {
    const fs = await listFiles("contratos/" + r.id);
    const f = fs.find((x) => /firma_cliente/.test(x.name));
    if (f) firma = await signed("contratos/" + r.id + "/" + f.name);
  } catch (_) {}
  const cell = (a, b) =>
    `<div class="c"><span>${a}</span><b>${b || "&nbsp;"}</b></div>`;
  const chk = (c) =>
    Object.keys(CT_CHK)
      .map(
        (g) =>
          `<div class="cg"><div class="gh">${T(...CT_CHKT[g])}</div>${CT_CHK[g]
            .map((it, i) => {
              const v = (c || {})[g + i] || { v: c ? "ok" : "" };
              const mk = !c
                ? "□"
                : v.v === "ok"
                  ? "✓"
                  : v.v === "na"
                    ? "N/A"
                    : "⚠";
              return `<div class="ci ${v.v === "mal" ? "bad" : ""}"><i>${mk}</i>${esc(it)}${v.o ? ` <em>(${esc(v.o)})</em>` : ""}</div>`;
            })
            .join("")}</div>`,
      )
      .join("");
  const dmg = (L) =>
    (L || [])
      .map(
        (x) =>
          `• ${esc(x.zona)} · ${esc(x.tipo)} — ${esc(x.nota)}${x.valor ? " · " + money(x.valor) : ""}`,
      )
      .join("<br>");
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${T("Contrato", "Contract")} ${esc(d.numero)}</title><style>
  @page{size:letter;margin:9mm}*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}body{font:10px/1.32 Arial,Helvetica,sans-serif;color:#111;margin:0}
  .pg{width:100%;page-break-after:always;break-after:page}.pg:last-child{page-break-after:auto;break-after:auto}
  .top{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;border-bottom:2.5px solid #c40000;padding-bottom:5px;margin-bottom:5px}.top img{height:26px;background:#000;padding:3px 7px;border-radius:3px}.top h1{font-size:13px;margin:0}.top .no{font-size:15px;font-weight:800;color:#c40000}
  .warn{background:#0b0b0b;color:#fff;text-align:center;padding:3px;font-weight:700;font-size:8.6px;margin-bottom:5px}
  .h{background:#0b0b0b;color:#fff;font-weight:700;padding:2px 6px;font-size:8.6px;text-transform:uppercase;letter-spacing:.3px}
  .grid{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid #bbb;border-top:0}.c{border-right:1px solid #ddd;border-bottom:1px solid #ddd;padding:2px 5px;min-height:24px}.c span{display:block;color:#666;font-size:7.6px;text-transform:uppercase}.c b{font-size:10px}
  .two{display:grid;grid-template-columns:1.15fr .85fr;gap:6px;margin-top:5px}
  table{width:100%;border-collapse:collapse}td{border-bottom:1px solid #e3e3e3;padding:2px 5px}.n{text-align:right;white-space:nowrap}.tot td{font-weight:800;border-top:1.5px solid #111}
  .cgs{display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;border:1px solid #bbb;border-top:0;padding:4px}.cg .gh{font-weight:700;font-size:8px;border-bottom:1px solid #ccc;margin-bottom:2px}.ci{font-size:8.9px;line-height:1.36}.ci i{display:inline-block;width:20px;font-style:normal;font-weight:700}.ci.bad{color:#b00020}.ci em{color:#555}
  .box{border:1px solid #bbb;border-top:0;padding:4px 6px;min-height:34px;font-size:8.6px}.sig{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:6px}.sig .s{border-top:1px solid #111;padding-top:2px;font-size:8.4px;margin-top:0}.sig img{height:54px;display:block}
  .terms{font-size:8.5px;line-height:1.34;text-align:justify}.terms b{font-weight:700}.foot{display:grid;grid-template-columns:2fr 1fr;gap:20px;margin-top:10px;align-items:end}.huella{border:1px solid #999;height:62px;width:62px;margin-left:auto}
  </style></head><body>
  <div class="pg">
   <div class="top"><img src="${LOGO}"><div><h1>${CT_EMP.nombre}</h1><div>NIT ${CT_EMP.nit} · ${esc(CT_EMP.dir)} · ${CT_EMP.web} · ${CT_EMP.mail}</div></div><div style="text-align:right"><div style="font-size:8px">${T("ACTA DE ALQUILER · CONTRATO N.º", "RENTAL AGREEMENT NO.")}</div><div class="no">${esc(d.numero)}</div><div>${esc(sedeN(r.sede))} · ${fd(d.fSalida)}</div></div></div>
   <div class="warn">${T("LA MOTOCICLETA SE CONSIDERA HURTADA SI NO SE DEVUELVE EN LA FECHA ACORDADA O CUANDO SE SOLICITE", "VEHICLE DEEMED STOLEN IF NOT RETURNED WHEN DUE")}</div>
   <div class="h">${T("Arrendatario", "Renter")}</div><div class="grid">${cell(T("Nombre", "Name"), esc(d.cliente))}${cell(T("Documento", "ID"), esc(d.doc))}${cell(T("Celular", "Phone"), esc(d.cel))}${cell(T("Correo", "Email"), esc(d.correo))}${cell(T("Licencia", "License"), esc(d.licencia || ""))}${cell(T("Licencia vence", "License exp."), d.licVence ? fd(d.licVence) : "")}${cell(T("Fecha de nacimiento", "Birth date"), d.fechaNac ? fd(d.fechaNac) : "")}${cell(T("Dirección", "Address"), esc([d.direccion, d.ciudad, d.pais].filter(Boolean).join(", ")))}${cell(T("Conductor adicional", "Additional driver"), esc((d.cond2 || "") + (d.cond2Lic ? " · " + d.cond2Lic : "")))}${cell(T("Garantía", "Guarantee"), esc(d.garantia ? d.garantia.tipo + (d.garantia.last4 ? " ****" + d.garantia.last4 : "") + " " + (d.garantia.franquicia || "") : ""))}${cell(T("Depósito", "Deposit"), d.deposito ? money(d.deposito.valor) + " · " + esc(d.deposito.medio || "") : T("No aplica", "N/A"))}${cell(T("Documentó", "Prepared by"), esc(staffName(d.documentoPor || d.entregaPor)))}</div>
   <div class="h" style="margin-top:5px">${T("Motocicleta y tiempo de alquiler", "Bike & rental period")}</div><div class="grid">${cell(T("Placa", "Plate"), esc(d.placa))}${cell(T("Moto", "Bike"), esc(d.modelo) + (d.color ? " · " + esc(d.color) : ""))}${cell(T("Salida", "Time out"), fd(d.fSalida) + " " + esc(d.hSalida || ""))}${cell(T("Regreso pactado", "Due back"), fd(d.fRetorno) + " " + esc(d.hRetorno || ""))}${cell(T("Entrada real", "Time in"), d.fEntrada ? fd(d.fEntrada) + " " + esc(d.hEntrada || "") : "")}${cell(T("Km salida", "Km out"), d.kmSalida != null ? fmtN(d.kmSalida) : "")}${cell(T("Km entrada / recorridos", "Km in / driven"), d.kmEntrada != null ? fmtN(d.kmEntrada) + " / " + fmtN(num(d.kmEntrada) - num(d.kmSalida) + num(d.kmRecorridoPrevio)) : "")}${cell(T("Combustible salida / entrada · km libres", "Fuel out/in · free km"), esc((d.combSalida || "—") + " / " + (d.combEntrada || "—")) + " · " + esc(d.kmLibres || T("Ilimitado", "Unlimited")))}</div>
   <div class="two"><div><div class="h">${T("Liquidación", "Charges")}</div><table><tr><td>${T("Alquiler", "Rental")}: ${fmtN(d.dias)} ${T("día(s)", "day(s)")} × ${money(d.tarifa)}</td><td class="n">${money(t.base)}</td></tr>${num(d.descuento) ? `<tr><td>${T("Descuento (promoción)", "Discount")}</td><td class="n">−${money(d.descuento)}</td></tr>` : ""}${(d.extras || []).map((x) => `<tr><td>${esc(x.concepto)}</td><td class="n">${money(x.valor)}</td></tr>`).join("")}<tr><td>${T("Impuestos", "Taxes")} (${fmtN(d.ivaPct)}%)</td><td class="n">${money(t.imp)}</td></tr><tr class="tot"><td>${T("CARGO TOTAL", "TOTAL CHARGE")}</td><td class="n">${money(t.total)}</td></tr><tr><td>${T("Pagado", "Paid")}${(d.pagos || []).length ? ` <span style="color:#666">(${(d.pagos || []).map((p) => esc(p.medio)).join(", ")})</span>` : ""}</td><td class="n">${money(t.pag)}</td></tr><tr class="tot"><td>${T("SALDO", "BALANCE DUE")}</td><td class="n">${money(t.saldo)}</td></tr></table></div>
    <div><div class="h">${T("Daños / novedades al entregar", "Damage at delivery")}</div><div class="box">${dmg(d.danosSalida) || (d.inspSalidaId ? T("Sin novedades registradas", "None") : T("Pendiente de inspección de entrega", "Pending inspection"))}${d.obsSalida ? "<br><i>" + esc(d.obsSalida) + "</i>" : ""}</div>${d.fEntrada ? `<div class="h" style="margin-top:4px">${T("Devolución", "Return")}</div><div class="box">${dmg(d.danosEntrada) || T("Sin daños nuevos", "No new damage")}${d.obsEntrada ? "<br><i>" + esc(d.obsEntrada) + "</i>" : ""}</div>` : ""}</div></div>
   <div class="h" style="margin-top:5px">${T("Lista de chequeo de entrega", "Delivery checklist")}${d.inspSalidaId ? "" : " · " + T("pendiente", "pending")}</div><div class="cgs">${chk(d.inspSalidaId ? d.chkSalida : null)}</div>
   <div class="sig"><div>${firma ? `<img src="${firma}">` : '<div style="height:46px"></div>'}<div class="s"><b>${esc(d.cliente)}</b> · ${esc(d.doc)}<br>${T("Firma del arrendatario. Acepta el acta de entrega y los términos del contrato (página 2).", "Renter signature; accepts the terms (page 2).")}</div></div><div><div style="height:46px"></div><div class="s">${T("Entregó", "Delivered by")}: <b>${esc(staffName(d.entregaPor))}</b>${d.entregaAt ? " · " + fdt(d.entregaAt) : ""}${d.recibePor ? `<br>${T("Recibió", "Received by")}: <b>${esc(staffName(d.recibePor))}</b> · ${fdt(d.recibeAt)}` : ""}</div></div></div>
  </div>
  <div class="pg"><div class="terms">${esc(CT_TERMINOS)
    .replace(
      /(PRIMERA|SEGUNDA|TERCERA|CUARTA|QUINTA|SEXTA|SÉPTIMA|OCTAVA|NOVENA|DÉCIMA PRIMERA|DÉCIMA SEGUNDA|DÉCIMA)\. ([A-ZÁÉÍÓÚÑ ,Yy]+):/g,
      "<b>$1. $2:</b>",
    )
    .replace(
      /(CSF RENTALS S\.A\.S\.|LA ARRENDADORA|EL ARRENDATARIO|EL ARRENDADOR)/g,
      "<b>$1</b>",
    )}</div>
   <div class="foot"><div>${firma ? `<img src="${firma}" style="height:42px;display:block">` : '<div style="height:42px"></div>'}<div style="border-top:1px solid #111;padding-top:2px;font-size:8.2px"><b>${esc(d.cliente)} · ${esc(d.doc)}</b> — ${T("Nombre y cédula legible. Con esta firma acepta los términos y condiciones acá expuestos.", "Name and ID. Accepts the terms.")} · ${T("Contrato", "Contract")} ${esc(d.numero)}</div></div><div style="text-align:center;font-size:8px"><div class="huella"></div>${T("Huella del responsable del contrato", "Fingerprint")}</div></div></div>
  <script>setTimeout(()=>print(),800)<\/script></body></html>`;
  const w = window.open("", "_blank");
  if (!w)
    return toast(
      T(
        "Permite las ventanas emergentes para ver el contrato",
        "Allow pop-ups",
      ),
      1,
    );
  w.document.write(html);
  w.document.close();
}

async function ctEliminar(r) {
  if (!isSuper()) return;
  const d = r.data;
  await Promise.all([
    load("ingresos").catch(() => []),
    load("depositos").catch(() => []),
    load("reservas"),
    load("inspecciones"),
    load("danos").catch(() => []),
  ]);
  const ing = (S.cache.ingresos || []).filter(
    (x) =>
      x.data.contratoId === r.id ||
      (d.pagos || []).some((p) => p.ingresoId === x.id),
  );
  const dep = (S.cache.depositos || []).filter(
    (x) =>
      x.data.contratoId === r.id ||
      (d.deposito && d.deposito.depositoId === x.id),
  );
  const resAll = (S.cache.reservas || []).filter(
    (x) => x.data.contratoId === r.id || x.id === d.reservaId,
  );
  const resDel = resAll.filter((x) => x.data.walkin),
    resRev = resAll.filter((x) => !x.data.walkin);
  const ins = (S.cache.inspecciones || []).filter(
    (x) => x.data.contratoId === r.id,
  );
  const dan = (S.cache.danos || []).filter(
    (x) =>
      x.id === d.danoId || (x.data.contrato && x.data.contrato === d.numero),
  );
  const li = (n, l) => (n ? `<li><b>${n}</b> ${l}</li>` : "");
  const m = modal(
    T("Eliminar contrato por completo", "Delete contract completely"),
    `<div class="notice red" style="margin-bottom:10px">${ic("alert")}<div>${T("Esta acción <b>no se puede deshacer</b>. Se eliminará el contrato", "This cannot be undone. Contract")} <b>${esc(d.numero)}</b> (${esc(d.cliente)} · ${esc(d.placa)}) ${T("y todo lo que generó:", "and everything it generated:")}</div></div>
   <ul style="margin:0 0 10px 18px;font-size:13.5px">${li(ing.length, T("ingreso(s) en Ventas e ingresos", "income record(s)") + (ing.length ? ` (${money(ing.reduce((s, x) => s + num(x.data.total), 0))})` : ""))}${li(dep.length, T("depósito(s)", "deposit(s)"))}${li(resDel.length, T("ocupación(es) de la moto en Reservas", "booking occupancy(ies)"))}${li(ins.length, T("inspección(es) con sus fotos", "inspection(s) with photos"))}${li(dan.length, T("registro(s) de daños", "damage record(s)"))}<li>${T("Firma, fotos y documentos del contrato", "Signature, photos & documents")}</li></ul>
   ${resRev.length ? `<div class="small" style="margin-bottom:8px">${T("La reserva original del cliente", "The original booking")} (${resRev.map((x) => esc(x.data.cliente) + " · " + fd(x.data.fRec)).join(", ")}) ${T("no se borra: vuelve a quedar “Confirmada” como estaba antes del contrato.", "is kept and goes back to “Confirmed”.")}</div>` : ""}
   <div class="small muted" style="margin-bottom:8px">${T("Los datos del cliente y sus documentos de identidad se conservan en su perfil.", "Customer profile and ID documents are kept.")}</div>
   <label style="font-size:13px">${T("Para confirmar escribe", "To confirm type")} <b>ELIMINAR</b></label><input data-cf style="margin-top:4px;width:100%">`,
    {
      size: "sm",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn danger" data-go disabled>${ic("trash", 15)} ${T("Eliminar todo", "Delete all")}</button>`,
    },
  );
  const cf = $("[data-cf]", m),
    go = $("[data-go]", m);
  cf.oninput = () => {
    go.disabled = cf.value.trim().toUpperCase() !== "ELIMINAR";
  };
  go.onclick = unaVez(async () => {
    go.disabled = true;
    go.textContent = T("Eliminando…", "Deleting…");
    const errs = [];
    const del = async (mod, id) => {
      try {
        await delRec(mod, id);
      } catch (e) {
        errs.push(mod + ": " + errMsg(e));
      }
    };
    const rmFiles = async (pref) => {
      try {
        const fs = await listFiles(pref);
        if (fs.length)
          await SB.storage
            .from("adjuntos")
            .remove(fs.map((f) => pref + "/" + f.name));
      } catch (_) {}
    };
    for (const x of ing) await del("ingresos", x.id);
    for (const x of dep) await del("depositos", x.id);
    for (const x of dan) await del("danos", x.id);
    for (const x of ins) {
      await rmFiles("contratos/" + x.id);
      await del("inspecciones", x.id);
    }
    for (const x of resDel) await del("reservas", x.id);
    for (const x of resRev) {
      try {
        const nd = Object.assign({}, x.data, { estado: "Confirmada" });
        for (const k of [
          "contratoId",
          "contrato",
          "entregadaAt",
          "entregadaPor",
          "recibidaAt",
          "recibidaPor",
        ])
          delete nd[k];
        await saveRec("reservas", x, nd, x.sede, x.ref);
      } catch (e) {
        errs.push("reserva: " + errMsg(e));
      }
    }
    await rmFiles("contratos/" + r.id);
    await del("contratos", r.id);
    for (const k of [
      "ingresos",
      "depositos",
      "reservas",
      "inspecciones",
      "danos",
      "contratos",
    ])
      if (S.cache[k])
        S.cache[k] = S.cache[k].filter(
          (x) =>
            ![...ing, ...dep, ...resDel, ...ins, ...dan, r].some(
              (y) => y.id === x.id,
            ),
        );
    m.remove();
    document.querySelectorAll(".ov").forEach((o) => o.remove());
    toast(
      errs.length
        ? T("Eliminado con observaciones: ", "Deleted with issues: ") +
            errs.join(" · ")
        : T(`Contrato ${d.numero} eliminado por completo`, "Contract deleted"),
      errs.length ? 1 : 0,
    );
    render();
  });
}

export { ctImprimir, ctEliminar };
