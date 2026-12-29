import { render } from "../../app/shell.js";
import { saveRec } from "../../core/data.js";
import { EN, T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { LOGO } from "../../core/logo.js";
import { isSuper } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  errMsg,
  esc,
  fd,
  fmtN,
  mIn,
  money,
  num,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { sumL } from "../../domain/pagos.js";
import { clientSync } from "../clientes/modulo.js";
import { CV_CANAL, CV_LEAD, cvLeads, cvMoto } from "./modulo.js";
import { cvComision } from "./motos-externas.js";
import { cvCanFin, cvFinHtml, cvFinLoad, cvUtil } from "./utilidad.js";
import { cvSave } from "./vista.js";
import { moneyInp } from "../control/vista.js";
import { rcPrompt } from "../revcore/datos.js";
import { closeDrawer, confirmBox, modal } from "../../ui/modal.js";
import { cardModal } from "../../ui/share-card.js";

function cvLead(r, idx, done) {
  const d = r.data,
    l =
      idx != null
        ? cvLeads(d)[idx]
        : { fecha: today(), estado: "Nuevo", canal: "WhatsApp" };
  const h = `<form class="form"><div class="f w4"><label>${T("Nombre", "Name")} *</label><input data-k="nombre" value="${esc(l.nombre || "")}"></div><div class="f w2"><label>${T("Fecha del primer contacto", "First contact")}</label><input type="date" data-k="fecha" value="${esc(l.fecha || today())}"></div><div class="f w2"><label>${T("Teléfono / WhatsApp", "Phone")}</label><input data-k="tel" value="${esc(l.tel || "")}"></div><div class="f w2"><label>${T("Correo", "Email")}</label><input data-k="correo" value="${esc(l.correo || "")}"></div><div class="f w2"><label>${T("Documento", "ID")}</label><input data-k="doc" value="${esc(l.doc || "")}"></div>
  <div class="f w2"><label>${T("Canal", "Channel")}</label><select data-k="canal">${CV_CANAL.map((x) => `<option ${l.canal === x ? "selected" : ""}>${x}</option>`).join("")}</select></div><div class="f w2"><label>${T("Estado del interesado", "Lead status")}</label><select data-k="estado">${CV_LEAD.map((x) => `<option value="${x}" ${l.estado === x ? "selected" : ""}>${tr(x)}</option>`).join("")}</select></div><div class="f w2"><label>${T("Oferta del cliente", "Customer offer")}</label><input data-k="oferta" data-money value="${num(l.oferta) ? mIn(l.oferta) : ""}"></div>
  <div class="f w2"><label>${T("Próximo contacto", "Next follow-up")}</label><input type="date" data-k="prox" value="${esc(l.prox || "")}"></div><div class="f w2"><label>${T("Forma de pago que plantea", "Proposed payment")}</label><input data-k="pago" value="${esc(l.pago || "")}" placeholder="${T("Contado, crédito, permuta…", "Cash, loan, trade-in…")}"></div><div class="f w2"><label>${T("¿Deja moto en parte de pago?", "Trade-in?")}</label><input data-k="permuta" value="${esc(l.permuta || "")}"></div><div class="f w6"><label>${T("Notas", "Notes")}</label><textarea data-k="notas">${esc(l.notas || "")}</textarea></div></form>`;
  const m = modal(
    idx != null
      ? T("Interesado · ", "Lead · ") + esc(l.nombre)
      : T("Nuevo interesado · ", "New lead · ") + esc(d.placa),
    h,
    {
      foot: `${idx != null ? `<button class="btn danger" data-rm>${ic("trash", 14)}</button>` : ""}<span style="flex:1"></span><button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${T("Guardar", "Save")}</button>`,
    },
  );
  moneyInp(m);
  const save = async (rm) => {
    const g = (k) => {
      const i = $(`[data-k="${k}"]`, m);
      return i.matches("[data-money]") ? num(i.value) : i.value.trim();
    };
    const nl = {};
    for (const k of [
      "nombre",
      "fecha",
      "tel",
      "correo",
      "doc",
      "canal",
      "estado",
      "oferta",
      "prox",
      "pago",
      "permuta",
      "notas",
    ])
      nl[k] = g(k);
    if (!rm && !nl.nombre)
      return toast(T("El nombre es obligatorio", "Name is required"), 1);
    const arr = cvLeads(d).slice();
    let log;
    if (rm) {
      arr.splice(idx, 1);
      log = `${T("Interesado eliminado", "Lead removed")}: ${l.nombre}`;
    } else if (idx != null) {
      const ch = [];
      if (l.estado !== nl.estado) ch.push(`${tr(l.estado)} → ${tr(nl.estado)}`);
      if (num(l.oferta) !== num(nl.oferta) && nl.oferta)
        ch.push(T("oferta", "offer") + " " + money(nl.oferta));
      nl.ultimo = today();
      arr[idx] = Object.assign({}, l, nl);
      log = ch.length ? ch.join(" · ") : "";
    } else {
      nl.ultimo = today();
      arr.push(nl);
      log = `${T("Nuevo interesado", "New lead")} (${nl.canal})${nl.oferta ? " · " + T("oferta", "offer") + " " + money(nl.oferta) : ""}`;
    }
    let est = d.estado;
    if (
      !rm &&
      ["Hizo oferta", "Negociando", "Prueba de manejo"].includes(nl.estado) &&
      est === "Disponible"
    )
      est = "En negociación";
    const nd = Object.assign({}, d, {
      interesados: arr,
      estado: est,
      gestiones: log
        ? (d.gestiones || []).concat({
            fecha: today(),
            interesado: rm ? l.nombre : nl.nombre,
            medio: T("Interesado", "Lead"),
            detalle: log,
            por: S.me.email,
          })
        : d.gestiones,
    });
    if (await cvSave(r, nd, T("Guardado", "Saved"))) {
      m.remove();
      render();
      done && done();
    }
  };
  $("[data-ok]", m).onclick = () => save(false);
  const rb = $("[data-rm]", m);
  if (rb)
    rb.onclick = unaVez(async () => {
      if (
        await confirmBox(T("¿Eliminar este interesado?", "Delete this lead?"))
      )
        save(true);
    });
}

function cvGestion(r, done) {
  const d = r.data,
    ls = cvLeads(d);
  const m = modal(
    T("Registrar gestión · ", "Log activity · ") + esc(d.placa),
    `<form class="form"><div class="f w2"><label>${T("Fecha", "Date")}</label><input type="date" data-f value="${today()}"></div><div class="f w2"><label>${T("Con", "With")}</label><select data-i><option value="">${T("General (sin interesado)", "General")}</option>${ls.map((l, i) => `<option value="${i}">${esc(l.nombre)}</option>`).join("")}</select></div><div class="f w2"><label>${T("Medio", "Channel")}</label><select data-md>${["Llamada", "WhatsApp", "Visita", "Prueba de manejo", "Oferta", "Negociación", "Publicación", "Otro"].map((x) => `<option>${x}</option>`).join("")}</select></div><div class="f w6"><label>${T("Detalle", "Detail")} *</label><textarea data-dt></textarea></div><div class="f w3"><label>${T("Próximo contacto con el interesado", "Next follow-up")}</label><input type="date" data-px></div><div class="f w3"><label>${T("Nuevo estado del interesado", "New lead status")}</label><select data-ls><option value="">${T("Sin cambio", "No change")}</option>${CV_LEAD.map((x) => `<option value="${x}">${tr(x)}</option>`).join("")}</select></div></form>`,
    {
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${T("Guardar", "Save")}</button>`,
    },
  );
  $("[data-ok]", m).onclick = unaVez(async () => {
    const dt = $("[data-dt]", m).value.trim();
    if (!dt) return toast(T("Escribe el detalle", "Enter the detail"), 1);
    const ii = $("[data-i]", m).value;
    const arr = ls.slice();
    let nombre = "";
    if (ii !== "") {
      const l = Object.assign({}, arr[+ii]);
      nombre = l.nombre;
      l.ultimo = $("[data-f]", m).value;
      if ($("[data-px]", m).value) l.prox = $("[data-px]", m).value;
      if ($("[data-ls]", m).value) l.estado = $("[data-ls]", m).value;
      arr[+ii] = l;
    }
    let est = d.estado;
    if (
      ii !== "" &&
      ["Hizo oferta", "Negociando"].includes(arr[+ii].estado) &&
      est === "Disponible"
    )
      est = "En negociación";
    const nd = Object.assign({}, d, {
      interesados: arr,
      estado: est,
      gestiones: (d.gestiones || []).concat({
        fecha: $("[data-f]", m).value || today(),
        interesado: nombre,
        medio: $("[data-md]", m).value,
        detalle: dt,
        por: S.me.email,
      }),
    });
    if (await cvSave(r, nd, T("Gestión registrada", "Activity logged"))) {
      m.remove();
      render();
      done && done();
    }
  });
}

function cvSell(r, done) {
  const d = r.data,
    v0 = d.venta || {},
    ls = cvLeads(d).filter((l) => l.estado !== "Descartado");
  const h = `<form class="form">${ls.length && !d.venta ? `<div class="f w6"><label>${T("¿El comprador es uno de los interesados?", "Is the buyer one of the leads?")}</label><select data-from><option value="">${T("No / otro comprador", "No / other buyer")}</option>${ls.map((l, i) => `<option value="${i}">${esc(l.nombre)}${l.oferta ? " · " + T("oferta", "offer") + " " + money(l.oferta) : ""}</option>`).join("")}</select></div>` : ""}
  <div class="fsec">${T("Comprador", "Buyer")}</div><div class="f w4"><label>${T("Nombre completo", "Full name")} *</label><input data-k="comprador" value="${esc(v0.comprador || "")}"></div><div class="f w2"><label>${T("Cédula / NIT", "ID")}</label><input data-k="doc" value="${esc(v0.doc || "")}"></div><div class="f w2"><label>${T("Teléfono", "Phone")}</label><input data-k="tel" value="${esc(v0.tel || "")}"></div><div class="f w2"><label>${T("Correo", "Email")}</label><input data-k="correo" value="${esc(v0.correo || "")}"></div><div class="f w2"><label>${T("Dirección", "Address")}</label><input data-k="dir" value="${esc(v0.dir || "")}"></div>
  <div class="fsec">${T("Negocio", "Deal")}</div><div class="f w2"><label>${T("Fecha de venta", "Sale date")} *</label><input type="date" data-k="fecha" value="${esc(v0.fecha || today())}"></div><div class="f w2"><label>${T("Valor de venta", "Sale price")} *</label><input data-k="valor" data-money value="${num(v0.valor || d.precio) ? mIn(v0.valor || d.precio) : ""}"><div class="hint" data-hv></div></div><div class="f w2"><label>${T("Forma de pago", "Payment")}</label><select data-k="pago">${["Contado", "Transferencia", "Efectivo", "Crédito / financiación", "Permuta + dinero", "Otro"].map((x) => `<option ${v0.pago === x ? "selected" : ""}>${x}</option>`).join("")}</select></div>
  <div class="f w3"><label>${T("Detalle de financiación / permuta", "Financing / trade-in detail")}</label><input data-k="financiacion" value="${esc(v0.financiacion || "")}"></div><div class="f w3"><label>${T("Vendedor", "Seller")}</label><select data-k="vendedor">${S.staff
    .filter((s) => s.active)
    .map(
      (s) =>
        `<option value="${esc(s.email)}" ${(v0.vendedor || S.me.email) === s.email ? "selected" : ""}>${esc(s.name)}</option>`,
    )
    .join("")}</select></div>
  <div class="f w6"><label>${T("Pagos recibidos (separación, abonos, saldo)", "Payments received (deposit, installments, balance)")}</label><div data-pg></div></div>
  <div class="fsec">${T("Traspaso", "Ownership transfer")}</div><div class="f w2"><label>${T("Estado del traspaso", "Transfer status")}</label><select data-k="traspaso">${["Pendiente", "En trámite", "Realizado"].map((x) => `<option value="${x}" ${(v0.traspaso || "Pendiente") === x ? "selected" : ""}>${tr(x)}</option>`).join("")}</select></div><div class="f w2"><label>${T("Fecha del traspaso", "Transfer date")}</label><input type="date" data-k="fTraspaso" value="${esc(v0.fTraspaso || "")}"></div><div class="f w1"><label>${T("Gastos traspaso", "Transfer cost")}</label><input data-k="gastosTraspaso" data-money value="${num(v0.gastosTraspaso) ? mIn(v0.gastosTraspaso) : ""}"></div><div class="f w1"><label>${T("Los paga", "Paid by")}</label><select data-k="pagaTraspaso">${["Comprador", "CSF", "Mitad y mitad"].map((x) => `<option ${v0.pagaTraspaso === x ? "selected" : ""}>${x}</option>`).join("")}</select></div>
  ${d.origen === "Consignación" && !d.motoId ? `<div class="fsec">${T("Consignación · liquidación con el propietario", "Consignment · owner settlement")} (${esc(d.propNombre || "")})</div><div class="f w2"><label>${T("Comisión de CSF", "CSF commission")}</label><input data-k="comision" data-money value="${num(v0.comision) ? mIn(v0.comision) : ""}"><div class="hint">${d.comisionTipo === "Valor fijo" ? T("Valor fijo acordado", "Agreed fixed value") : fmtN(d.comisionPct) + "% " + T("del valor de venta", "of sale price")}</div></div><div class="f w2"><label>${T("Valor a entregar al propietario", "Payout to owner")}</label><input data-k="pagoProp" readonly style="font-weight:700"></div><div class="f w1"><label>${T("Pago al propietario", "Owner payout")}</label><select data-k="estadoPagoProp">${["Pendiente", "Pagado"].map((x) => `<option ${(v0.estadoPagoProp || "Pendiente") === x ? "selected" : ""}>${x}</option>`).join("")}</select></div><div class="f w1"><label>${T("Fecha de pago", "Paid on")}</label><input type="date" data-k="fPagoProp" value="${esc(v0.fPagoProp || "")}"></div>` : ""}
  <div class="f w6"><label>${T("Notas", "Notes")}</label><input data-k="nota" value="${esc(v0.nota || "")}"></div><div class="fsec"${d.motoId ? "" : ' style="display:none"'}>${T("Ingresos por alquiler de la moto", "Bike rental income")}</div><div class="f w2"><label>${T("Total generado en alquiler", "Total rental income")}</label><input data-k="alquilerManual" data-money value="${d.alquilerManual != null && d.alquilerManual !== "" ? mIn(d.alquilerManual) : ""}" placeholder="$"><div class="hint">${T("Según la plataforma de alquiler", "From the rental platform")}</div></div><div class="f w4"><label>${T("Fuente / periodo consultado", "Source / period")}</label><input data-k="alquilerFuente" value="${esc(d.alquilerFuente || "")}" placeholder="${T("Ej. Plataforma de reservas, ene 2025 – oct 2026", "e.g. Booking platform, Jan 2025 – Oct 2026")}"></div>${cvCanFin() ? `<div class="fsec">${T("Utilidad de la moto (solo super administradores)", "Bike profit (super admins only)")}</div><div class="f w2"><label>${T("Valor de compra de la moto", "Bike purchase price")}</label><input data-fc data-money placeholder="${T("Cargando…", "Loading…")}"><div class="hint">${T("Se toma del registro de la moto; puedes corregirlo", "Taken from the bike record; you can correct it")}</div></div><div class="f w4" data-finp style="align-self:end"></div><div class="f w6" data-fin></div>` : ""}</form>`;
  const m = modal(
    (d.venta
      ? T("Editar venta · ", "Edit sale · ")
      : T("Registrar venta · ", "Record sale · ")) + esc(d.placa),
    h,
    {
      size: "lg",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${ic("check", 16)} ${d.venta ? T("Guardar cambios", "Save changes") : T("Registrar venta", "Record sale")}</button>`,
    },
  );
  moneyInp(m);
  let pagos = (v0.pagos || []).slice();
  const pgEl = $("[data-pg]", m);
  const drawPg = () => {
    pgEl.innerHTML = `<div class="sub"><table><thead><tr><th style="width:150px">${T("Fecha", "Date")}</th><th style="width:170px">${T("Valor", "Amount")}</th><th>${T("Medio / nota", "Method / note")}</th><th style="width:34px"></th></tr></thead><tbody>${pagos.map((p, i) => `<tr><td><input type="date" data-pf="${i}" value="${esc(p.fecha || "")}"></td><td><input data-pv="${i}" data-money value="${num(p.valor) ? mIn(p.valor) : ""}" style="text-align:right"></td><td><input data-pn="${i}" value="${esc(p.nota || "")}"></td><td><button type="button" class="x" data-prm="${i}">${ic("x", 14)}</button></td></tr>`).join("")}</tbody></table><div class="addrow"><button type="button" class="btn sm" data-padd>${ic("plus", 14)} ${T("Agregar pago", "Add payment")}</button><span class="small b" data-psum></span></div></div>`;
    hint();
  };
  let FIN = null;
  const finDraw = () => {
    const box = $("[data-fin]", m);
    if (!box || !FIN) return;
    const g2 = (k) => {
      const i = $(`[data-k="${k}"]`, m);
      return i ? (i.matches("[data-money]") ? num(i.value) : i.value) : "";
    };
    const fake = {
      data: Object.assign({}, d, {
        alquilerManual:
          $('[data-k="alquilerManual"]', m).value.trim() === ""
            ? ""
            : num($('[data-k="alquilerManual"]', m).value),
        alquilerFuente: $('[data-k="alquilerFuente"]', m).value.trim(),
        venta: {
          valor: g2("valor"),
          gastosTraspaso: g2("gastosTraspaso"),
          pagaTraspaso: g2("pagaTraspaso"),
          fin: { compra: num($("[data-fc]", m).value) },
        },
      }),
    };
    const u = cvUtil(fake, FIN);
    box.innerHTML = cvFinHtml(u);
    $("[data-finp]", m).innerHTML =
      `<div class="small muted">${T("Ingresos por alquiler", "Rental income")}: <b>${money(FIN.alquiler)}</b> (${FIN.nIngresos || 0} ${T("registros", "records")}) · ${T("Gastos hoja de vida", "Service costs")}: <b>${money(FIN.gastos)}</b></div>`;
  };
  const hint = () => {
    finDraw();
    const val = num($('[data-k="valor"]', m).value);
    const pag = pagos.reduce((s, p) => s + num(p.valor), 0);
    const ps = $("[data-psum]", m);
    if (ps)
      ps.textContent = `${T("Pagado", "Paid")} ${money(pag)} · ${T("Saldo", "Balance")} ${money(val - pag)}`;
    const hv = $("[data-hv]", m);
    hv.innerHTML =
      d.precioMin && val < num(d.precioMin)
        ? `<span class="r">${T("Por debajo del mínimo autorizado", "Below minimum")} (${money(d.precioMin)})</span>`
        : val < num(d.precio)
          ? `${T("Descuento", "Discount")} ${money(num(d.precio) - val)}`
          : "";
  };
  pgEl.addEventListener("input", (e) => {
    const t = e.target;
    if (t.dataset.pf) pagos[+t.dataset.pf].fecha = t.value;
    if (t.dataset.pv) pagos[+t.dataset.pv].valor = num(t.value);
    if (t.dataset.pn) pagos[+t.dataset.pn].nota = t.value;
    hint();
  });
  pgEl.addEventListener("click", (e) => {
    if (e.target.closest("[data-padd]")) {
      pagos.push({ fecha: today(), valor: "", nota: "" });
      drawPg();
    }
    const x = e.target.closest("[data-prm]");
    if (x) {
      pagos.splice(+x.dataset.prm, 1);
      drawPg();
    }
  });
  drawPg();
  m.addEventListener("input", (e) => {
    if (
      e.target.matches(
        '[data-k="valor"],[data-k="gastosTraspaso"],[data-fc],[data-k="alquilerManual"],[data-k="alquilerFuente"]',
      )
    )
      hint();
  });
  if (d.origen === "Consignación" && !d.motoId) {
    const ci = $('[data-k="comision"]', m),
      po = $('[data-k="pagoProp"]', m),
      vi = $('[data-k="valor"]', m);
    const upd = () => {
      const val = num(vi.value);
      if (ci && !ci.dataset.touched && !num(v0.comision))
        ci.value = cvComision(d, val) ? mIn(cvComision(d, val)) : "";
      if (po) po.value = money(Math.max(0, val - num(ci && ci.value)));
    };
    if (ci)
      ci.addEventListener("input", () => {
        ci.dataset.touched = 1;
        upd();
      });
    vi.addEventListener("input", upd);
    upd();
  }
  m.addEventListener("change", (e) => {
    if (e.target.matches('[data-k="pagaTraspaso"]')) hint();
  });
  if (cvCanFin())
    cvFinLoad(true).then((f) => {
      FIN = f[r.id] || { compra: 0, alquiler: 0, gastos: 0 };
      const fc = $("[data-fc]", m);
      if (fc) {
        const c0 = v0.fin && v0.fin.compra != null ? v0.fin.compra : FIN.compra;
        fc.value = num(c0) ? mIn(c0) : "";
        fc.placeholder = T("Sin registrar", "Not recorded");
      }
      hint();
    });
  const fr = $("[data-from]", m);
  if (fr)
    fr.onchange = () => {
      const l = ls[+fr.value];
      if (!l) return;
      for (const [k, lk] of [
        ["comprador", "nombre"],
        ["doc", "doc"],
        ["tel", "tel"],
        ["correo", "correo"],
      ]) {
        const i = $(`[data-k="${k}"]`, m);
        if (l[lk]) i.value = l[lk];
      }
      if (num(l.oferta)) $('[data-k="valor"]', m).value = mIn(l.oferta);
      hint();
    };
  $("[data-ok]", m).onclick = unaVez(async () => {
    const g = (k) => {
      const i = $(`[data-k="${k}"]`, m);
      return i.matches("[data-money]") ? num(i.value) : i.value.trim();
    };
    if (!g("comprador"))
      return toast(
        T("El nombre del comprador es obligatorio", "Buyer name is required"),
        1,
      );
    if (!g("valor"))
      return toast(T("Indica el valor de venta", "Enter the sale price"), 1);
    let autorizacion = v0.autorizacion || null;
    if (
      d.precioMin &&
      g("valor") < num(d.precioMin) &&
      !(v0.autorizacion && num(v0.valor) === g("valor"))
    ) {
      if (isSuper()) {
        if (
          !(await confirmBox(
            T(
              `El valor (${money(g("valor"))}) está por debajo del mínimo autorizado (${money(d.precioMin)}). ¿Autorizar la venta?`,
              `Price is below the authorized minimum. Authorize?`,
            ),
          ))
        )
          return;
        autorizacion = {
          por: S.me.name + " " + (S.me.last || ""),
          motivo: "",
        };
      } else {
        const r2 = await rcPrompt(
          T("Precio bajo el mínimo", "Below minimum price"),
          [
            {
              k: "info",
              l: T(
                "Valor por debajo del mínimo autorizado. Lo diligenciado no se pierde.",
                "Below the authorized minimum. Your entries are kept.",
              ),
              v: `${money(g("valor"))} < ${money(d.precioMin)}`,
            },
            {
              k: "por",
              l:
                T(
                  "¿Quién autorizó este precio?",
                  "Who authorized this price?",
                ) + " *",
            },
            { k: "motivo", l: T("Motivo", "Reason"), t: "textarea" },
          ],
          T("Registrar con autorización", "Record with authorization"),
        );
        if (!r2) return;
        if (!r2.por)
          return toast(T("Indica quién autorizó", "Enter who authorized"), 1);
        autorizacion = {
          por: r2.por,
          motivo: r2.motivo,
          registro: S.me.email,
        };
      }
    }
    const vend = S.staff.find((s) => s.email === g("vendedor"));
    const finS =
      cvCanFin() && FIN
        ? (() => {
            const fake = {
              data: Object.assign({}, d, {
                alquilerManual:
                  $('[data-k="alquilerManual"]', m).value.trim() === ""
                    ? ""
                    : num($('[data-k="alquilerManual"]', m).value),
                alquilerFuente: $('[data-k="alquilerFuente"]', m).value.trim(),
                venta: {
                  valor: g("valor"),
                  gastosTraspaso: g("gastosTraspaso"),
                  pagaTraspaso: g("pagaTraspaso"),
                  fin: { compra: num($("[data-fc]", m).value) },
                },
              }),
            };
            const u = cvUtil(fake, FIN);
            return {
              compra: u.compra,
              alquiler: u.alquiler,
              gastos: u.gastos,
              traspasoCSF: u.traspaso,
              utilVenta: u.uVenta,
              utilTotal: u.uTotal,
              calculado: new Date().toISOString(),
              por: S.me.email,
            };
          })()
        : v0.fin || null;
    const v = {
      ...v0,
      fin: finS,
      fecha: g("fecha") || today(),
      comprador: g("comprador"),
      doc: g("doc"),
      tel: g("tel"),
      correo: g("correo").toLowerCase(),
      dir: g("dir"),
      valor: g("valor"),
      pago: g("pago"),
      financiacion: g("financiacion"),
      vendedor: g("vendedor"),
      vendedorNombre: vend ? vend.name : "",
      pagos: pagos.filter((p) => num(p.valor)),
      traspaso: g("traspaso"),
      fTraspaso: g("fTraspaso"),
      gastosTraspaso: g("gastosTraspaso"),
      pagaTraspaso: g("pagaTraspaso"),
      nota: g("nota"),
      autorizacion,
      registradoPor: S.me.email,
    };
    if (d.origen === "Consignación" && !d.motoId) {
      v.comision = num(g("comision")) || cvComision(d, v.valor);
      v.estadoPagoProp = g("estadoPagoProp") || "Pendiente";
      v.fPagoProp = g("fPagoProp");
      v.pagoProp = num(v.valor) - v.comision;
      if (
        d.precioPropietario &&
        v.pagoProp < num(d.precioPropietario) &&
        !(await confirmBox(
          T(
            `El propietario recibiría <b>${money(v.pagoProp)}</b>, menos del mínimo acordado (${money(d.precioPropietario)}). ¿Continuar?`,
            `Owner would receive less than agreed. Continue?`,
          ),
        ))
      )
        return;
    }
    const arr = cvLeads(d).map((l, i) =>
      fr && fr.value !== "" && cvLeads(d).indexOf(ls[+fr.value]) === i
        ? Object.assign({}, l, { estado: "Comprador" })
        : l,
    );
    const amI = $('[data-k="alquilerManual"]', m).value.trim(),
      afI = $('[data-k="alquilerFuente"]', m).value.trim();
    const alqCh =
      (amI === "" ? "" : num(amI)) !== (d.alquilerManual ?? "") ||
      afI !== (d.alquilerFuente || "");
    const alqD = alqCh
      ? {
          alquilerManual: amI === "" ? "" : num(amI),
          alquilerFuente: afI,
          alquilerFecha: today(),
          alquilerPor: S.me.email,
        }
      : {};
    const nd = Object.assign({}, d, alqD, {
      estado: "Vendida",
      venta: v,
      interesados: arr,
      gestiones: (d.gestiones || []).concat({
        fecha: v.fecha,
        interesado: v.comprador,
        medio: d.venta ? T("Venta editada", "Sale edited") : T("Venta", "Sale"),
        detalle: `${money(v.valor)} · ${v.pago}${autorizacion && !v0.autorizacion ? " · " + T("precio autorizado por", "price authorized by") + " " + autorizacion.por : ""}`,
        por: S.me.email,
      }),
    });
    clientSync("cventa", { venta: v });
    const btn = $("[data-ok]", m);
    btn.disabled = true;
    const nr = await cvSave(
      r,
      nd,
      d.venta
        ? T("Venta actualizada", "Sale updated")
        : T(
            "Venta registrada. Quedó en Ventas e ingresos.",
            "Sale recorded. Added to Sales & income.",
          ),
    );
    if (!nr) {
      btn.disabled = false;
      return;
    }
    m.remove();
    closeDrawer();
    S._cvMotos = null;
    delete S.cache.ingresos;
    render();
    if (!d.venta) cvReceipt(nr);
    else done && done();
  });
}

function cvReceipt(r) {
  const d = r.data,
    v = d.venta || {},
    m = cvMoto(r);
  const t = (l, es, en) => (l === "en" ? en : es);
  const pag = sumL(v.pagos);
  cardModal(
    T("Comprobante de venta de moto", "Motorcycle sale receipt"),
    (
      l,
    ) => `<div class="rcpt"><div class="hd"><div style="display:flex;align-items:center;gap:10px;position:relative;z-index:1"><img src="${LOGO}" alt="CSF"><div style="border-left:1px solid rgba(255,255,255,.35);padding-left:10px;line-height:1.05"><div style="font:700 13px var(--fd);letter-spacing:2px">CSF RENTALS</div><div style="font:700 17px var(--fd);letter-spacing:3px">COMPRAVENTA</div></div></div><div class="ttl">${t(l, "Comprobante de venta", "Sales receipt")}</div><div class="code">CV-${esc(d.placa)} · ${fd(v.fecha)}</div></div>
  <div class="bd"><div class="row"><span>${t(l, "Comprador", "Buyer")}</span><span>${esc(v.comprador)}</span></div>${v.doc ? `<div class="row"><span>${t(l, "Documento", "ID")}</span><span>${esc(v.doc)}</span></div>` : ""}${v.tel ? `<div class="row"><span>${t(l, "Teléfono", "Phone")}</span><span>${esc(v.tel)}</span></div>` : ""}
  <div class="big"><div><label>${t(l, "Motocicleta", "Motorcycle")}</label><b>${esc(d.modelo || "")}</b><span class="small">${esc([m.anio, m.color].filter(Boolean).join(" · "))}</span></div><div><label>${t(l, "Placa", "Plate")}</label><b>${esc(d.placa)}</b><span class="small">${m.km ? fmtN(m.km) + " km" : ""}</span></div></div>
  ${m.vin ? `<div class="row"><span>VIN</span><span>${esc(m.vin)}</span></div>` : ""}${m.motor ? `<div class="row"><span>${t(l, "Motor", "Engine")}</span><span>${esc(m.motor)}</span></div>` : ""}
  <div class="tot"><span>${t(l, "Valor de venta", "Sale price")}</span><b>${money(v.valor)}</b></div>
  <div class="row" style="margin-top:6px"><span>${t(l, "Forma de pago", "Payment")}</span><span>${esc(v.pago || "—")}</span></div>${pag ? `<div class="row"><span>${t(l, "Pagado a la fecha", "Paid to date")}</span><span>${money(pag)}</span></div>` : ""}${num(v.valor) - pag > 0 && pag ? `<div class="row"><span>${t(l, "Saldo pendiente", "Balance due")}</span><span>${money(num(v.valor) - pag)}</span></div>` : ""}<div class="row"><span>${t(l, "Traspaso", "Ownership transfer")}</span><span>${esc(l === "en" ? EN[v.traspaso] || v.traspaso || "Pending" : v.traspaso || "Pendiente")}${v.gastosTraspaso ? " · " + t(l, "gastos los paga ", "paid by ") + esc(v.pagaTraspaso || "") : ""}</span></div><div class="row"><span>${t(l, "Asesor", "Advisor")}</span><span>${esc(v.vendedorNombre || "")}</span></div></div>
  <div class="ft">${t(l, "Este comprobante certifica el negocio de compraventa de la motocicleta descrita. El traspaso de propiedad se realiza ante el organismo de tránsito correspondiente. CSF Rentals · Compraventa.", "This receipt certifies the sale of the motorcycle described. The ownership transfer is carried out before the corresponding transit authority. CSF Rentals · Dealership.")}</div></div>`,
    "venta_moto_" + d.placa,
  );
}

function cvPrecio(r, done) {
  const d = r.data;
  const mny = (v) => (num(v) ? mIn(v) : "");
  const h = `<form class="form"><div class="f w3"><label>${T("Precio de venta publicado", "Asking price")} *</label><input data-p data-money value="${mny(d.precio)}"><div class="hint">${T("Actual", "Current")}: ${money(d.precio)}</div></div><div class="f w3"><label>${T("Precio mínimo autorizado", "Minimum authorized price")}</label><input data-m data-money value="${mny(d.precioMin)}"><div class="hint">${T("Actual", "Current")}: ${d.precioMin ? money(d.precioMin) : "—"}</div></div><div class="f w6"><label>${T("Motivo del cambio (opcional)", "Reason (optional)")}</label><input data-mo placeholder="${T("Ej. ajuste por tiempo publicada, oferta especial…", "e.g. adjustment for time listed, special offer…")}"></div><div class="f w6" data-dif></div></form>`;
  const m = modal(T("Cambiar precio · ", "Change price · ") + esc(d.placa), h, {
    size: "sm",
    foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${ic("check", 16)} ${T("Guardar precio", "Save price")}</button>`,
  });
  moneyInp(m);
  const dif = () => {
    const p = num($("[data-p]", m).value),
      o = num(d.precio);
    $("[data-dif]", m).innerHTML =
      p && p !== o
        ? `<div class="notice ${p < o ? "" : "blue"}" style="margin:0">${ic("tag")}<div>${p < o ? T("Baja de", "Decrease of") : T("Sube", "Increase of")} <b>${money(Math.abs(p - o))}</b> (${fmtN(Math.round((Math.abs(p - o) / (o || 1)) * 1000) / 10)}%)</div></div>`
        : "";
  };
  m.addEventListener("input", dif);
  $("[data-ok]", m).onclick = unaVez(async () => {
    const p = num($("[data-p]", m).value),
      mi = num($("[data-m]", m).value),
      mo = $("[data-mo]", m).value.trim();
    if (!p) return toast(T("Indica el precio", "Enter the price"), 1);
    if (
      mi &&
      mi > p &&
      !(await confirmBox(
        T(
          "El precio mínimo quedó mayor que el precio publicado. ¿Guardar así?",
          "Minimum is higher than the asking price. Save anyway?",
        ),
      ))
    )
      return;
    if (p === num(d.precio) && mi === num(d.precioMin)) return m.remove();
    const nd = Object.assign({}, d, {
      precio: p,
      precioMin: mi,
      historialPrecios: (d.historialPrecios || []).concat({
        fecha: today(),
        de: num(d.precio),
        a: p,
        minDe: num(d.precioMin),
        minA: mi,
        motivo: mo,
        por: S.me.email,
      }),
      gestiones: (d.gestiones || []).concat({
        fecha: today(),
        medio: T("Cambio de precio", "Price change"),
        detalle: `${money(d.precio)} → ${money(p)}${mi !== num(d.precioMin) ? ` · ${T("mínimo", "minimum")} ${money(d.precioMin)} → ${money(mi)}` : ""}${mo ? " · " + mo : ""}`,
        por: S.me.email,
      }),
    });
    try {
      await saveRec("cventa", r, nd, r.sede, r.ref);
      m.remove();
      toast(T("Precio actualizado", "Price updated"));
      render();
      done && done();
    } catch (e) {
      toast(errMsg(e), 1);
    }
  });
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installCompraventaGestion() {
  MODS.cventa.beforeSave = async (d, rec) => {
    if (rec) {
      const p = rec.data;
      if (
        num(p.precio) !== num(d.precio) ||
        num(p.precioMin) !== num(d.precioMin)
      ) {
        d.historialPrecios = (p.historialPrecios || []).concat({
          fecha: today(),
          de: num(p.precio),
          a: num(d.precio),
          minDe: num(p.precioMin),
          minA: num(d.precioMin),
          por: S.me.email,
        });
        d.gestiones = (p.gestiones || []).concat({
          fecha: today(),
          medio: T("Cambio de precio", "Price change"),
          detalle: `${money(p.precio)} → ${money(d.precio)}${num(p.precioMin) !== num(d.precioMin) ? ` · ${T("mínimo", "minimum")} ${money(p.precioMin)} → ${money(d.precioMin)}` : ""}`,
          por: S.me.email,
        });
      }
    }
    return d;
  };
}

export {
  cvLead,
  cvGestion,
  cvSell,
  cvReceipt,
  cvPrecio,
  installCompraventaGestion,
};
