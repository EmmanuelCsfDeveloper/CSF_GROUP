import { T, tr } from "../../core/i18n.js";
import { MODS } from "../../core/registro.js";
import { esc, fmtN, money, num, r2, toast } from "../../core/utils.js";

/* ===================== Ventas e ingresos: varios conceptos en un mismo pago + precio especial de accesorios ===================== */
const ADIC_OPTS = [
  "Horas extra",
  "Lavada",
  "Combustible",
  "Multa",
  "Daños",
  "Venta accesorio",
  "Depósito afectado",
  "Otro",
];

const adicLines = (d) =>
  (d.adic || [])
    .filter((a) => a && a.concepto && num(a.precio) > 0)
    .map((a) => {
      const q = num(a.cantidad) || 1,
        v = r2(q * num(a.precio));
      return {
        concepto: a.concepto,
        cantidad: q,
        precio: num(a.precio),
        sinIva: v,
        total: r2(v * (1 + num(d.ivaPct) / 100)),
        nota: a.nota || "",
      };
    });

const adicSin = (d) => adicLines(d).reduce((s, a) => s + a.sinIva, 0);

/* desglose por tipo para estadísticas */
function ingParts(d, totFn) {
  const L = adicLines(d);
  const at = L.reduce((s, a) => s + a.total, 0);
  const main = r2(totFn(d) - at);
  return [{ c: d.concepto, v: main, main: 1 }].concat(
    L.map((a) => ({ c: a.concepto, v: a.total })),
  );
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installIngresosConceptosMultiples() {
  (function () {
    const M = MODS.ingresos;
    const F = (k) => M.fields.find((f) => f.k === k);
    const iv = M.fields.findIndex((f) => f.k === "dw");
    M.fields.splice(iv, 0, {
      k: "adic",
      l: [
        "Otros conceptos incluidos en este mismo pago",
        "Other items in this same payment",
      ],
      t: "list",
      w: 6,
      show: (d) =>
        !!d.concepto &&
        !["Venta moto", "Comisión venta moto"].includes(d.concepto),
      addL: ["Agregar concepto (lavada, gasolina, horas extra…)", "Add item"],
      cols: [
        {
          k: "concepto",
          l: ["Concepto", "Item"],
          t: "sel",
          opts: () => ADIC_OPTS.map((x) => [x, tr(x)]),
        },
        { k: "cantidad", l: ["Cant.", "Qty"], t: "num", w: "80px" },
        {
          k: "precio",
          l: ["Valor unitario (sin IVA)", "Unit value (pre-VAT)"],
          t: "money",
          w: "170px",
        },
        { k: "nota", l: ["Detalle", "Detail"], w: "200px" },
      ],
      hint: [
        "Úsalo cuando el cliente paga varias cosas juntas: cada concepto suma al total y cuenta en su propio tipo de ingreso",
        "Each item adds to the total and counts under its own type",
      ],
    });
    const si = F("sinIva");
    if (si) {
      const oc = si.calc;
      si.calc = (d) => {
        const b = oc(d);
        const a = adicSin(d);
        return a ? r2(num(b) + a) : b;
      };
    }
    const to = F("total");
    if (to) {
      const oc = to.calc;
      to.calc = (d) => {
        const b = oc(d);
        const a = adicSin(d);
        return a ? r2(num(b) + a * (1 + num(d.ivaPct) / 100)) : b;
      };
    }
    const oc2 = M.onChange;
    M.onChange = (d, form, ctx) => {
      if (oc2) oc2(d, form, ctx);
      for (const tr of form.querySelectorAll('[data-sub="adic"] tbody tr')) {
        const q = tr.querySelector('[data-c="cantidad"]');
        if (q && !q.value) q.value = 1;
      }
    };
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      const L0 = adicLines(d);
      if (L0.length) {
        d.sinIva = r2(num(d.sinIva) - L0.reduce((s, a) => s + a.sinIva, 0));
        d.total = r2(num(d.total) - L0.reduce((s, a) => s + a.total, 0));
      }
      const r = ob ? await ob(d, rec, ctx) : d;
      if (!r) return r;
      const L = adicLines(r);
      if (L.length) {
        r.adic = L;
        r.adicSinIva = r2(L.reduce((s, a) => s + a.sinIva, 0));
        r.adicTotal = r2(L.reduce((s, a) => s + a.total, 0));
        r.sinIva = r2(num(r.sinIva) + r.adicSinIva);
        r.total = r2(num(r.total) + r.adicTotal);
      } else {
        delete r.adic;
        delete r.adicSinIva;
        delete r.adicTotal;
      }
      return r;
    };
    const od = M.detail;
    M.detail = async (rec, el, d, top) => {
      if (od) await od(rec, el, d, top);
      const L = adicLines(d);
      if (!L.length) return;
      const b = document.createElement("div");
      b.className = "sec";
      b.innerHTML = `<h3>${T("Conceptos de este pago", "Items in this payment")}</h3><table class="tbl" style="font-size:13px"><thead><tr><th>${T("Concepto", "Item")}</th><th class="num">${T("Cant.", "Qty")}</th><th class="num">${T("Sin IVA", "Pre-VAT")}</th><th class="num">${T("Con IVA", "Incl. VAT")}</th></tr></thead><tbody><tr><td><b>${esc(tr(d.concepto))}</b> ${T("(principal)", "(main)")}</td><td class="num">${fmtN(d.cantidad || 1)}</td><td class="num">${money(r2(num(d.sinIva) - num(d.adicSinIva)))}</td><td class="num">${money(r2(num(d.total) - num(d.adicTotal)))}</td></tr>${L.map((a) => `<tr><td>${esc(tr(a.concepto))}${a.nota ? ` <span class="small muted">· ${esc(a.nota)}</span>` : ""}</td><td class="num">${fmtN(a.cantidad)}</td><td class="num">${money(a.sinIva)}</td><td class="num">${money(a.total)}</td></tr>`).join("")}<tr style="font-weight:800"><td colspan="2">${T("Total del pago", "Payment total")}</td><td class="num">${money(d.sinIva)}</td><td class="num">${money(d.total)}</td></tr></tbody></table>`;
      el.appendChild(b);
    };
  })();

  /* Pago solo de otros conceptos (horas extra, gasolina…) sobre un alquiler ya registrado: no ocupa la moto */
  (function () {
    const M = MODS.ingresos;
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      if (
        d.concepto === "Alquiler" &&
        d.sinOcup !== "Sí" &&
        !d.fRetorno &&
        !(
          rec &&
          rec.data.concepto === "Alquiler" &&
          rec.data.sinOcup !== "Sí"
        ) &&
        adicLines(d).length
      ) {
        const aT = adicLines(d).reduce((s, a) => s + a.total, 0);
        const sinPrincipal =
          d.cobro === "total"
            ? !num(d.totalCobrado) || num(d.totalCobrado) <= aT + 0.5
            : !num(d.precio) || !num(d.cantidad);
        if (sinPrincipal) {
          d.sinOcup = "Sí";
          toast(
            T(
              "Se registra como pago de otros conceptos de un alquiler ya existente: no ocupa la moto en Reservas",
              "Saved as extra charges of an existing rental (no occupancy)",
            ),
          );
        }
      }
      return ob ? ob(d, rec, ctx) : d;
    };
  })();
}

export {
  ADIC_OPTS,
  adicLines,
  adicSin,
  ingParts,
  installIngresosConceptosMultiples,
};
