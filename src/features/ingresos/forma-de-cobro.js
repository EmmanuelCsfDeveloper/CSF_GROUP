import { T } from "../../core/i18n.js";
import { MODS } from "../../core/registro.js";
import { money, num, r2, toast } from "../../core/utils.js";
import { adicLines } from "./conceptos-multiples.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installIngresosFormaDeCobro() {
  /* ===== Ventas e ingresos: cobro por día o por valor total (promociones) ===== */
  (function () {
    const M = MODS.ingresos;
    const F = (k) => M.fields.find((f) => f.k === k);
    const ip = M.fields.findIndex((f) => f.k === "precio");
    const isTot = (d) => d.cobro === "total";
    /* En "valor total" el total cobrado es TODO lo que pagó el cliente: incluye los otros conceptos del mismo pago; al concepto principal le queda la diferencia */
    const adT = (d) =>
      typeof adicLines === "function"
        ? r2(adicLines(d).reduce((s, a) => s + a.total, 0))
        : 0;
    const hasAd = (d) => adT(d) > 0;
    const main = (d) => {
      const tc = num(d.totalCobrado),
        a = adT(d);
      return tc ? r2(Math.max(0, tc - a)) : 0;
    };
    M.fields.splice(
      ip,
      0,
      {
        k: "cobro",
        l: ["¿Cómo se cobró?", "How was it charged?"],
        t: "sel",
        opts: () => [
          [
            "dia",
            T("Por día / por unidad (precio unitario)", "Per day / per unit"),
          ],
          [
            "total",
            T(
              "Valor total pactado (promoción o tarifa especial)",
              "Agreed total (promo / special rate)",
            ),
          ],
        ],
        def: "dia",
        w: 3,
        hint: [
          "Usa “Valor total” para precios cerrados: 30 días por $500.000, o un combo de accesorios (rodilleras + FP1) a precio especial",
          "Use “Agreed total” for closed-price deals or accessory combos",
        ],
      },
      {
        k: "totalCobrado",
        l: ["Total cobrado al cliente", "Total charged"],
        t: "money",
        w: 2,
        show: (d) => d.cobro === "total",
        hint: [
          "Todo lo que pagó el cliente en este pago, con IVA si aplica, incluyendo los otros conceptos de abajo. Si solo pagó otros conceptos (gasolina, horas extra…), déjalo vacío.",
          "Everything the customer paid, VAT included, including the other items below. Leave empty if only other items were paid.",
        ],
      },
      {
        k: "valorPrincipal",
        l: ["Le corresponde al concepto principal", "Main item share"],
        t: "calc",
        w: 2,
        show: (d) => d.cobro === "total" && hasAd(d),
        calc: (d) => main(d),
        fmt: (v) => money(v),
        hint: [
          "Total cobrado menos los otros conceptos. Cada concepto queda en su propio tipo de ingreso.",
          "Total charged minus the other items.",
        ],
      },
    );
    const pr = F("precio");
    if (pr) {
      const os = pr.show;
      pr.show = (d) => d.cobro !== "total" && (!os || os(d));
    }
    const si = F("sinIva");
    if (si) {
      const oc = si.calc;
      si.calc = (d) =>
        isTot(d) ? r2(main(d) / (1 + num(d.ivaPct) / 100)) : oc(d);
    }
    const to = F("total");
    if (to) {
      const oc = to.calc;
      to.calc = (d) => (isTot(d) ? main(d) : oc(d));
    }
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      if (d.cobro === "total" && !num(d.totalCobrado) && !hasAd(d)) {
        toast(
          T("Escribe el total cobrado al cliente", "Enter the total charged"),
          1,
        );
        return false;
      }
      if (
        isTot(d) &&
        num(d.totalCobrado) &&
        num(d.totalCobrado) < adT(d) - 0.5
      ) {
        toast(
          T(
            "El total cobrado es menor que la suma de los otros conceptos (" +
              money(adT(d)) +
              "). Revisa los valores.",
            "Total charged is lower than the other items.",
          ),
          1,
        );
        return false;
      }
      if (isTot(d)) {
        const c = num(d.cantidad) || 1;
        d.precio = r2(main(d) / (1 + num(d.ivaPct) / 100) / c);
      }
      const r = ob ? await ob(d, rec, ctx) : d;
      if (!r) return r;
      if (isTot(r)) {
        if (!num(r.totalCobrado)) r.totalCobrado = adT(r);
        const tot = main(r);
        r.total = tot;
        r.sinIva = r2(tot / (1 + num(r.ivaPct) / 100));
        r.precio = r2(r.sinIva / (num(r.cantidad) || 1));
        const IL = (r.invLines || []).filter(
          (l) => l.prod && num(l.qty) && !l._lock,
        );
        if (r.concepto === "Venta accesorio" && IL.length) {
          const lista = IL.reduce(
            (s, l) => s + num(l.qty) * num(l.precioLista || l.precio),
            0,
          );
          const f = lista ? r.sinIva / lista : 0;
          for (const l of IL) {
            l.precioLista = num(l.precioLista || l.precio);
            l.precio = r2(l.precioLista * f);
          }
          r.precioEspecial = true;
          r.cantidad = 1;
        }
      }
      return r;
    };
  })();
}

export { installIngresosFormaDeCobro };
