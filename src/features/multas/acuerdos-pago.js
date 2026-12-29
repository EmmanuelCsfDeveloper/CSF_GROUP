import { render } from "../../app/shell.js";
import { saveRec } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  errMsg,
  mIn,
  money,
  num,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { planHtml } from "../../domain/estados.js";
import { TOL, dueBadge, nextDue, sumL } from "../../domain/pagos.js";
import { mCobro } from "./datos.js";
import { rcPrompt } from "../revcore/datos.js";
import { showDetail } from "../../ui/detail.js";
import { closeDrawer } from "../../ui/modal.js";

/* ===== Fotomultas: acuerdos de pago por cuotas ===== */
const mAcu = (d) =>
  d.gestion === "Acuerdo de pago" || (!d.gestion && d.acuerdo === "Sí");

const mAcuPag = (d) => sumL(d.pagos);

const mAcuSaldo = (d) => Math.max(0, mCobro(d) - mAcuPag(d));

function mAcuHtml(d, compact) {
  const tot = mCobro(d),
    pag = mAcuPag(d),
    pct = tot ? Math.min(100, Math.round((pag / tot) * 100)) : 0;
  const n = (d.pagos || []).filter((p) => num(p.valor)).length;
  const nx = d.clientePago !== "Sí" ? nextDue(d, tot) : null;
  return `<div style="min-width:${compact ? 150 : 220}px"><span class="pill ${pag >= tot - TOL ? "green" : "blue"}">${T("Acuerdo", "Agreement")}${num(d.cuotas) ? ` · ${n}/${d.cuotas} ${T("cuotas", "inst.")}` : ""}</span><div class="small" style="margin-top:3px">${T("Pagado", "Paid")} <b>${money(pag)}</b> ${T("de", "of")} ${money(tot)}</div><div class="bar ${pct >= 100 ? "ok" : ""}" style="margin-top:3px;height:6px"><i style="width:${pct}%"></i></div>${nx ? `<div style="margin-top:3px">${dueBadge(nx.fecha)} <span class="small muted">${money(nx.valor)}</span></div>` : ""}</div>`;
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installMultasAcuerdosPago() {
  (function () {
    const M = MODS.multas;
    const i = M.fields.findIndex((f) => f.k === "pagosFallidos");
    M.fields.splice(
      i + 1,
      0,
      {
        sec: ["Acuerdo de pago por cuotas", "Installment agreement"],
        k: "acuerdo",
        l: ["¿El cliente acordó pagar por cuotas?", "Installment agreement?"],
        t: "bool",
        def: "No",
        w: 2,
      },
      {
        k: "fAcuerdo",
        l: ["Fecha del acuerdo", "Agreement date"],
        t: "date",
        def: today,
        w: 1,
        show: (d) => mAcu(d),
      },
      {
        k: "cuotaInicial",
        l: ["Abono inicial", "Upfront payment"],
        t: "money",
        w: 1,
        show: (d) => mAcu(d),
      },
      {
        k: "cuotas",
        l: ["N.º cuotas", "Installments"],
        t: "num",
        w: 1,
        show: (d) => mAcu(d),
      },
      {
        k: "valorCuota",
        l: ["Valor cuota", "Installment"],
        t: "money",
        w: 1,
        show: (d) => mAcu(d),
      },
      {
        k: "periodicidad",
        l: ["Periodicidad", "Frequency"],
        t: "sel",
        opts: ["Semanal", "Quincenal", "Mensual"],
        def: "Quincenal",
        w: 2,
        show: (d) => mAcu(d),
      },
      {
        k: "fInicio",
        l: ["Primera cuota", "First due date"],
        t: "date",
        w: 2,
        show: (d) => mAcu(d),
      },
      {
        k: "acuerdoNota",
        l: ["Condiciones acordadas", "Agreed terms"],
        w: 2,
        show: (d) => mAcu(d),
      },
      {
        k: "pagos",
        l: ["Abonos recibidos del cliente", "Payments received"],
        t: "list",
        cols: [
          { k: "fecha", l: ["Fecha", "Date"], t: "date", w: "140px" },
          { k: "valor", l: ["Valor", "Amount"], t: "money" },
          {
            k: "medio",
            l: ["Medio", "Method"],
            t: "sel",
            opts: ["Bold", "Efectivo", "Transferencia", "Depósito", "Otro"],
          },
          { k: "nota", l: ["Nota", "Note"] },
        ],
        total: (r) => sumL(r),
        addL: ["Registrar abono", "Record payment"],
        show: (d) => mAcu(d),
      },
      {
        k: "saldoAcuerdo",
        l: ["Saldo pendiente del cliente", "Customer balance"],
        t: "calc",
        calc: (d) => (mAcu(d) ? Math.max(0, mCobro(d) - sumL(d.pagos)) : ""),
        fmt: (v) => (v === "" ? "" : money(v)),
        w: 2,
        show: (d) => mAcu(d),
      },
    );
    M.onChange = (d, form) => {
      if (!mAcu(d)) return;
      const c = $('[data-k="valorCuota"]', form),
        n = num(($('[data-k="cuotas"]', form) || {}).value);
      if (c && !c.value && n) {
        const v = Math.ceil((mCobro(d) - num(d.cuotaInicial)) / n);
        if (v > 0) c.value = v.toLocaleString("es-CO");
      }
    };
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec) => {
      if (mAcu(d)) {
        const tot = mCobro(d),
          pag = sumL(d.pagos);
        if (pag >= tot - TOL && tot > 0) {
          d.clientePago = "Sí";
          d.respuesta = "Pagó";
          const last = (d.pagos || [])
            .map((p) => p.fecha)
            .filter(Boolean)
            .sort()
            .pop();
          d.fPagoCliente = d.fPagoCliente || last || today();
          if (!d.formaPago) {
            const lp = (d.pagos || []).filter((p) => p.medio).pop();
            if (lp) d.formaPago = lp.medio;
          }
        } else {
          if (d.clientePago === "Sí" && rec && rec.data.clientePago !== "Sí")
            d.clientePago = "No";
          if (d.clientePago !== "Sí") {
            d.motivoNoPago = d.motivoNoPago || "Pagará luego (acuerdo)";
            if (d.respuesta === "Sin contactar" || !d.respuesta)
              d.respuesta = "Pagará luego";
          }
        }
      }
      const r = ob ? await ob(d, rec) : d;
      if (r && rec && mAcu(d)) {
        const p0 = sumL(rec.data.pagos),
          p1 = sumL(d.pagos);
        if (p1 !== p0)
          d.gestiones = (d.gestiones || rec.data.gestiones || []).concat({
            fecha: today(),
            accion: T("Abono del acuerdo", "Agreement payment"),
            detalle: `${T("Pagado", "Paid")} ${money(p1)} ${T("de", "of")} ${money(mCobro(d))} · ${T("saldo", "balance")} ${money(Math.max(0, mCobro(d) - p1))}`,
            por: S.me.email,
          });
      }
      return r;
    };
    const od = M.detail;
    M.detail = async (rec, el, d, top) => {
      await od(rec, el, d, top);
      if (!mAcu(d)) return;
      const box = document.createElement("div");
      (top || el).appendChild(box);
      planHtml(box, d, mCobro(d));
      if (lvl("multas") >= 2 && d.clientePago !== "Sí") {
        const b = document.createElement("div");
        b.style.margin = "-4px 0 14px";
        b.innerHTML = `<button class="btn pri" data-abono>${ic("plus", 15)} ${T("Registrar abono", "Record payment")}</button>`;
        box.after(b);
        $("[data-abono]", b).onclick = unaVez(async () => {
          const nx = nextDue(d, mCobro(d));
          const r = await rcPrompt(
            T("Registrar abono · ", "Record payment · ") +
              (d.numero || d.placa),
            [
              { k: "f", l: T("Fecha", "Date"), t: "date", v: today() },
              {
                k: "v",
                l: T("Valor", "Amount"),
                t: "money",
                v: nx ? mIn(nx.valor) : "",
              },
              {
                k: "m",
                l: T("Medio", "Method"),
                t: "sel",
                o: ["Bold", "Efectivo", "Transferencia", "Depósito", "Otro"],
                v: "Transferencia",
              },
              { k: "n", l: T("Nota", "Note") },
            ],
            T("Guardar abono", "Save payment"),
          );
          if (!r || !num(r.v)) return;
          const nd = Object.assign({}, rec.data, {
            pagos: (rec.data.pagos || []).concat({
              fecha: r.f || today(),
              valor: num(r.v),
              medio: r.m,
              nota: r.n,
            }),
          });
          const fin = await M.beforeSave(nd, rec);
          if (fin === false) return;
          try {
            const nr = await saveRec("multas", rec, nd, rec.sede, rec.ref);
            toast(
              nd.clientePago === "Sí"
                ? T(
                    "Abono registrado: la multa quedó pagada por el cliente",
                    "Payment saved: fine fully paid",
                  )
                : T("Abono registrado", "Payment saved"),
            );
            closeDrawer();
            render();
            showDetail("multas", nr);
          } catch (e) {
            toast(errMsg(e), 1);
          }
        });
      }
    };
  })();
}

export { mAcu, mAcuPag, mAcuSaldo, mAcuHtml, installMultasAcuerdosPago };
