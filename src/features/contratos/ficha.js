import { render } from "../../app/shell.js";
import { renderFiles } from "../../core/attachments.js";
import { delRec, load, saveRec, staffName } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  addD,
  diffD,
  esc,
  fd,
  fdt,
  fmtN,
  mIn,
  money,
  num,
  plateH,
  sedeN,
  toast,
} from "../../core/utils.js";
import { cliFind } from "../clientes/modulo.js";
import { CT_COLR, ctEst, ctL2 } from "./documentos.js";
import { ctEliminar, ctImprimir } from "./imprimible.js";
import { inFicha, inForm, inLink } from "./inspecciones.js";
import { ctLiquidar } from "./liquidacion.js";
import { ctTot } from "./modulo.js";
import { ctPago } from "./pagos.js";
import {
  ctCambiarMoto,
  ctCambiosHtml,
  ctEditar,
  ctRecibo,
  ctRecordar,
} from "./recordatorios-y-recibos.js";
import { rcPrompt } from "../revcore/datos.js";
import { modal } from "../../ui/modal.js";

/* ---------- FICHA ---------- */
async function ctFicha(id) {
  await Promise.all([load("contratos"), load("inspecciones")]);
  const r = (S.cache.contratos || []).find((x) => x.id === id);
  if (!r) return;
  const d = r.data,
    t = ctTot(d),
    e = ctEst(r);
  const can = lvl("contratos") >= 2,
    canI = lvl("inspecciones") >= 2;
  const kv = (l, v) => `<div><label>${l}</label><span>${v || "—"}</span></div>`;
  const iS = (S.cache.inspecciones || []).find((x) => x.id === d.inspSalidaId),
    iE = (S.cache.inspecciones || []).find((x) => x.id === d.inspEntradaId);
  const free = (tp) =>
    (S.cache.inspecciones || []).filter(
      (x) =>
        x.data.tipo === tp && x.data.placa === d.placa && !x.data.contratoId,
    );
  const flow = [
    [T("Contrato firmado", "Signed"), true, fdt(d.documentoAt || r.created_at)],
    [
      T("Moto entregada", "Delivered"),
      !!d.inspSalidaId,
      d.entregaAt ? fdt(d.entregaAt) : "",
    ],
    [
      T("Moto recibida", "Returned"),
      !!d.inspEntradaId,
      d.recibeAt ? fdt(d.recibeAt) : "",
    ],
    [
      T("Liquidado y cerrado", "Settled"),
      d.estado === "Cerrado",
      d.cierreAt ? fdt(d.cierreAt) : "",
    ],
  ];
  const insBox = (tp, ins, lbl) =>
    `<div class="kc" style="flex:1;min-width:240px"><div style="display:flex;justify-content:space-between;align-items:center"><b>${lbl}</b>${ins ? `<span class="pill green">✓ ${T("Registrada", "Done")}</span>` : `<span class="pill">${T("Pendiente", "Pending")}</span>`}</div>${
      ins
        ? `<div class="small" style="margin-top:4px">${fd(ins.data.fecha)} ${esc(ins.data.hora || "")} · km ${fmtN(ins.data.km)} · ${esc(ins.data.comb)} · ${esc(staffName(ins.data.inspector))}</div><button class="btn sm" style="margin-top:6px" data-vins="${ins.id}">${T("Ver inspección y fotos", "View inspection")}</button>`
        : `<div class="ac" style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">${canI && ((tp === "Salida" && d.estado === "Pendiente de entrega") || (tp === "Entrada" && d.estado === "Abierto")) ? `<button class="btn sm pri" data-nins="${tp}">${tp === "Salida" ? T("Hacer inspección de entrega", "Do delivery inspection") : T("Hacer inspección de devolución", "Do return inspection")}</button>` : ""}${
            free(tp).length &&
            ((tp === "Salida" && d.estado === "Pendiente de entrega") ||
              (tp === "Entrada" && d.estado === "Abierto"))
              ? free(tp)
                  .map(
                    (x) =>
                      `<button class="btn sm" data-lins="${x.id}">${T("Vincular inspección del", "Link inspection")} ${fd(x.data.fecha)} ${esc(x.data.hora || "")}</button>`,
                  )
                  .join("")
              : ""
          }</div>`
    }</div>`;
  const h = `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px"><span class="pill dark" style="font-size:14px">${esc(d.numero)}</span>${plateH(d.placa)} <b>${esc(d.modelo)}</b> <span class="pill" style="background:${CT_COLR[e.k]}1a;color:${CT_COLR[e.k]};border-color:${CT_COLR[e.k]}55">${ctL2(e.k)}</span>${e.pend && !e.cerrado ? `<span class="pill amber">${T("Saldo pendiente", "Balance due")}</span>` : ""}<span class="pill">${esc(sedeN(r.sede))}</span></div>
   <div style="display:flex;gap:0;margin-bottom:12px;border:1px solid #e7e7ea;border-radius:12px;overflow:hidden">${flow.map(([l, ok, dt], i) => `<div style="flex:1;padding:9px 10px;background:${ok ? "#eef9f2" : "#fafafa"};border-right:${i < 3 ? "1px solid #e7e7ea" : "0"}"><div class="small b" style="color:${ok ? "#1a7f45" : "#888"}">${ok ? "✓" : "○"} ${l}</div><div class="small muted">${dt || "—"}</div></div>`).join("")}</div>
   <div class="toolbar" style="margin-bottom:10px"><button class="btn sm" data-cpr>${ic("file", 14)} ${T("Contrato / PDF", "Contract / PDF")}</button>${d.cel ? `<select data-crem style="padding:5px 8px;width:auto"><option value="">WhatsApp…</option><option value="resumen">${T("Enviar resumen", "Send summary")}</option><option value="regreso">${T("Recordar regreso", "Return reminder")}</option>${e.k === "Vencido" ? `<option value="atraso">${T("Aviso de atraso", "Overdue notice")}</option>` : ""}${t.saldo > 0.5 ? `<option value="saldo">${T("Cobrar saldo", "Balance reminder")}</option>` : ""}</select>` : ""}${can && d.estado !== "Anulado" && t.saldo > 0.5 ? `<button class="btn sm" data-cpg>${ic("plus", 14)} ${T("Registrar pago", "Record payment")}</button>` : ""}${can && ["Pendiente de entrega", "Abierto"].includes(d.estado) ? `<button class="btn sm" data-cex>${T("Extender", "Extend")}</button>` : ""}${can && d.estado === "Abierto" ? `<button class="btn sm" data-csw>${T("Cambiar moto", "Swap bike")}</button>` : ""}${can && d.estado === "Recibido" ? `<button class="btn sm pri" data-cliq>${ic("check", 14)} ${T("Liquidar y cerrar", "Settle & close")}</button>` : ""}${can && d.estado !== "Anulado" ? `<button class="btn sm ghost" data-ced>${ic("edit", 13)} ${T("Editar", "Edit")}</button>` : ""}${isSuper() && d.estado !== "Anulado" && d.estado !== "Cerrado" ? `<button class="btn sm ghost" data-can>${T("Anular", "Void")}</button>` : ""}${isSuper() ? `<button class="btn sm ghost" data-cdel style="color:var(--red)">${ic("trash", 13)} ${T("Eliminar", "Delete")}</button>` : ""}</div>
   <div class="grid g4" style="margin-bottom:12px"><div class="card kpi"><div class="l">${T("Total", "Total")}</div><div class="v">${money(t.total)}</div></div><div class="card kpi"><div class="l">${T("Pagado", "Paid")}</div><div class="v" style="color:var(--green)">${money(t.pag)}</div></div><div class="card kpi ${t.saldo > 0.5 ? "hot" : ""}"><div class="l">${T("Saldo", "Balance")}</div><div class="v">${money(t.saldo)}</div></div><div class="card kpi"><div class="l">${T("Regreso pactado", "Due back")}</div><div class="v" style="font-size:19px">${fd(d.fRetorno)} ${esc(d.hRetorno || "")}</div><div class="s">${d.fEntrada ? T("Entró", "In") + " " + fd(d.fEntrada) + " " + (d.hEntrada || "") : ""}</div></div></div>
   <div class="sec"><h3>${T("Entrega y devolución de la moto", "Delivery & return")}</h3><div style="display:flex;gap:10px;flex-wrap:wrap">${insBox("Salida", iS, T("Inspección de entrega", "Delivery inspection"))}${insBox("Entrada", iE, T("Inspección de devolución", "Return inspection"))}</div></div>
   <div class="sec"><h3>${T("Cliente", "Customer")}</h3><div class="kv">${kv(T("Nombre", "Name"), `<b>${esc(d.cliente)}</b>`)}${kv(T("Documento", "ID"), esc(d.doc))}${kv(T("Celular", "Phone"), esc(d.cel))}${kv(T("Correo", "Email"), esc(d.correo))}${kv(T("Licencia", "License"), esc(d.licencia || "") + (d.licVence ? " · " + T("vence", "exp.") + " " + fd(d.licVence) : ""))}${kv(T("Dirección", "Address"), esc([d.direccion, d.ciudad, d.pais].filter(Boolean).join(", ")))}${d.cond2 ? kv(T("Conductor adicional", "Additional driver"), esc(d.cond2 + (d.cond2Lic ? " · " + d.cond2Lic : ""))) : ""}</div><div data-cdocs style="margin-top:8px"></div></div>
   <div class="sec"><h3>${T("Moto y tiempos", "Bike & times")}</h3><div class="kv">${kv(T("Salida", "Out"), fd(d.fSalida) + " " + esc(d.hSalida || ""))}${kv(T("Regreso pactado", "Due"), fd(d.fRetorno) + " " + esc(d.hRetorno || ""))}${kv(T("Km salida / entrada", "Km out / in"), `${d.kmSalida != null ? fmtN(d.kmSalida) : "—"} / ${d.kmEntrada != null ? fmtN(d.kmEntrada) : "—"}${d.kmEntrada != null && d.kmSalida != null ? ` · ${fmtN(num(d.kmEntrada) - num(d.kmSalida) + num(d.kmRecorridoPrevio))} km` : ""}`)}${kv(T("Combustible", "Fuel"), `${esc(d.combSalida || "—")} / ${esc(d.combEntrada || "—")}`)}${kv(T("Garantía", "Guarantee"), esc(d.garantia ? d.garantia.tipo + (d.garantia.last4 ? " ****" + d.garantia.last4 : "") + (d.garantia.franquicia ? " " + d.garantia.franquicia : "") : ""))}${d.deposito ? kv(T("Depósito", "Deposit"), money(d.deposito.valor) + " · " + esc(d.deposito.estado || "")) : ""}</div></div>${ctCambiosHtml(d)}
   <div class="sec"><h3>${T("Cargos y pagos", "Charges & payments")}</h3><table class="tbl" style="font-size:13px"><tbody><tr><td>${T("Alquiler", "Rental")}: ${fmtN(d.dias)} ${T("día(s)", "day(s)")} × ${money(d.tarifa)}</td><td class="num">${money(t.base)}</td></tr>${num(d.descuento) ? `<tr><td>${T("Descuento / promoción", "Discount")}</td><td class="num">−${money(d.descuento)}</td></tr>` : ""}${(d.extras || []).map((x) => `<tr><td>${esc(x.concepto)}</td><td class="num">${money(x.valor)}</td></tr>`).join("")}<tr><td>${T("Impuestos", "Taxes")} (${fmtN(d.ivaPct)}%)</td><td class="num">${money(t.imp)}</td></tr><tr style="font-weight:800"><td>${T("Total", "Total")}</td><td class="num">${money(t.total)}</td></tr>${(d.pagos || []).map((p, pi) => `<tr><td class="small">${T("Pago", "Payment")} ${fd(p.fecha)} · ${esc(p.medio)}${p.nota ? " · " + esc(p.nota) : ""} · ${esc(staffName(p.por))} · <button type="button" class="lk" data-crec="${pi}">${T("recibo", "receipt")}</button></td><td class="num" style="color:var(--green)">−${money(p.valor)}</td></tr>`).join("")}<tr style="font-weight:800"><td>${T("Saldo", "Balance")}</td><td class="num ${t.saldo > 0.5 ? "r" : ""}">${money(t.saldo)}</td></tr></tbody></table></div>
   <div class="sec"><h3>${T("Firma y documentos del contrato", "Signature & documents")}</h3><div data-cfiles></div></div>
   <div class="sec"><h3>${T("Historial", "History")}</h3>${(d.hist || []).map((x) => `<div class="small">${fdt(x.at)} · ${esc(staffName(x.por))} — ${esc(x.ev)}</div>`).join("")}</div>`;
  const m = modal(`${T("Contrato", "Contract")} ${esc(d.numero)}`, h, {
    size: "lg",
  });
  m.querySelector(".modal").style.maxWidth = "1080px";
  renderFiles($("[data-cfiles]", m), "contratos/" + id, {
    canUpload: can,
  });
  (async () => {
    await load("clientes").catch(() => []);
    const c =
      (S.cache.clientes || []).find((x) => x.id === d.clienteId) ||
      cliFind(d.cliente, d.doc, d.cel);
    const box = $("[data-cdocs]", m);
    if (!box) return;
    if (!c) {
      box.innerHTML = "";
      return;
    }
    box.innerHTML = `<div class="small b" style="margin-bottom:4px">${T("Documentos de identidad (perfil del cliente)", "ID documents (customer profile)")}</div><div data-cdf></div>`;
    renderFiles($("[data-cdf]", box), "clientes/" + c.id, {
      canUpload: can,
    });
  })();
  m.addEventListener("change", (ev) => {
    const s = ev.target.closest("[data-crem]");
    if (s && s.value) {
      ctRecordar(r, s.value);
      s.value = "";
    }
  });
  m.addEventListener("click", async (ev) => {
    const q = (s) => ev.target.closest(s);
    if (q("[data-cpr]")) return ctImprimir(r);
    const rc = q("[data-crec]");
    if (rc) return ctRecibo(r, (d.pagos || [])[+rc.dataset.crec]);
    const vi = q("[data-vins]");
    if (vi) return inFicha(vi.dataset.vins);
    const ni = q("[data-nins]");
    if (ni) {
      m.remove();
      return inForm({ tipo: ni.dataset.nins, contrato: r });
    }
    const li = q("[data-lins]");
    if (li) {
      const ins = (S.cache.inspecciones || []).find(
        (x) => x.id === li.dataset.lins,
      );
      await inLink(ins, r);
      m.remove();
      render();
      return ctFicha(id);
    }
    if (q("[data-csw]")) {
      m.remove();
      return ctCambiarMoto(r);
    }
    if (q("[data-ced]")) {
      m.remove();
      return ctEditar(r);
    }
    if (q("[data-cliq]")) {
      m.remove();
      return ctLiquidar(id);
    }
    if (q("[data-cdel]")) return ctEliminar(r);
    if (q("[data-cpg]")) {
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
      await saveRec(
        "contratos",
        r,
        Object.assign({}, d, {
          pagos: (d.pagos || []).concat(p),
          hist: (d.hist || []).concat({
            at: new Date().toISOString(),
            por: S.me.email,
            ev: T("Pago ", "Payment ") + money(p.valor),
          }),
        }),
        r.sede,
        r.ref,
      );
      m.remove();
      render();
      return ctFicha(id);
    }
    if (q("[data-cex]")) {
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
          {
            k: "pv",
            l: T("Pago recibido ahora (opcional)", "Payment now"),
            t: "money",
          },
          {
            k: "pm",
            l: T("Medio", "Method"),
            t: "sel",
            o: ["Bold", "Efectivo", "Transferencia", "Datáfono", "Otro"],
            v: "Bold",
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
      if (num(x.pv))
        nd.pagos = (d.pagos || []).concat(
          await ctPago(
            r,
            {
              valor: num(x.pv),
              medio: x.pm,
              nota: T("Extensión", "Extension"),
            },
            true,
          ),
        );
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
      toast(T("Contrato extendido hasta el ", "Extended to ") + fd(x.f));
      m.remove();
      render();
      return ctFicha(id);
    }
    if (q("[data-can]")) {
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
          "Contrato anulado. Los pagos ya registrados se conservan en Ventas e ingresos.",
          "Voided.",
        ),
      );
      m.remove();
      render();
    }
  });
}

export { ctFicha };
