import { load, staffName } from "../../core/data.js";
import { L, T } from "../../core/i18n.js";
import { can, lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  $$,
  ERRS,
  esc,
  fd,
  fdt,
  mIn,
  money,
  norm,
  num,
  plateH,
  sedeN,
  toast,
  today,
} from "../../core/utils.js";
import { sumL } from "../../domain/pagos.js";
import { cajaOpts } from "../caja/modulo.js";
import { gastoRepartoUI } from "./reparto-motos.js";
import {
  gastoSideEffects,
  invLoad,
  invProd,
  invProdOpts,
  invStock,
} from "../inventario/datos.js";
import { motoCmp } from "../reservas/selector-motos.js";
import { confirmBox } from "../../ui/modal.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installGastosModulo() {
  MODS.gastos = {
    one: ["Gasto / costo", "Expense"],
    superEdit: true,
    scan: true,
    needMotos: true,
    monthKey: "fecha",
    periodPro: true,
    periodSum: (d) => {
      const t = num(d.conIva),
        si = num(d.sinIva);
      return { t, si: si > 0 && si <= t + 1 ? si : t };
    },
    statusKey: "tipo",
    sort: "fecha",
    ref: (d) => d.placa || null,
    formSize: "lg",
    fields: [
      {
        k: "fecha",
        l: ["Fecha", "Date"],
        t: "date",
        req: 1,
        def: today,
        w: 1,
      },
      {
        k: "proveedor",
        l: ["Proveedor", "Supplier"],
        req: 1,
        w: 2,
        upper: 1,
      },
      {
        k: "tipo",
        l: ["Tipo", "Type"],
        t: "sel",
        req: 1,
        opts: [
          "Repuestos",
          "Servicio/Mantenimiento",
          "Reparación",
          "Combustible",
          "Lavada",
          "Multa",
          "Compra moto",
          "Accesorios",
          "SOAT",
          "Impuestos",
          "Seguros",
          "Trámites",
          "GPS",
          "Alquiler local",
          "Remodelaciones locativas",
          "Servicios públicos",
          "Nómina",
          "Aseo/Cafetería",
          "Papelería",
          "Transporte",
          "Publicidad",
          "Viajes y viáticos",
          "Otros",
        ],
        w: 2,
      },
      { k: "nfactura", l: ["N.º factura", "Invoice no."], w: 1 },
      {
        k: "sinIva",
        l: ["Valor sin IVA", "Amount before VAT"],
        t: "money",
        w: 2,
      },
      {
        k: "conIva",
        l: ["Valor con IVA (total)", "Total incl. VAT"],
        t: "money",
        req: 1,
        w: 2,
      },
      {
        k: "iva",
        l: ["IVA", "VAT"],
        t: "calc",
        calc: (d) =>
          num(d.conIva) && num(d.sinIva) ? num(d.conIva) - num(d.sinIva) : 0,
        fmt: money,
        w: 1,
      },
      {
        k: "pago",
        l: ["Forma de pago", "Payment method"],
        t: "sel",
        opts: ["Transferencia", "Efectivo", "Tarjeta", "Caja menor", "Crédito"],
        w: 1,
        hint: [
          "“Caja menor” lo descuenta automáticamente",
          "“Petty cash” is deducted automatically",
        ],
      },
      {
        k: "cajaSel",
        l: ["¿De qué caja menor sale?", "Which petty cash box?"],
        t: "sel",
        opts: () => cajaOpts(),
        w: 2,
        show: (d) => d.pago === "Caja menor",
      },
      {
        k: "referencia",
        l: ["Referencia / concepto", "Reference"],
        w: 3,
      },
      {
        sec: [
          "Aplica a moto(s) (hoja de vida)",
          "Applies to bike(s) (service record)",
        ],
        k: "multi",
        l: ["¿A cuántas motos aplica?", "How many bikes?"],
        t: "sel",
        opts: () => [
          ["No", T("A una sola moto (o a ninguna)", "One bike (or none)")],
          [
            "Sí",
            T(
              "A varias motos: repartir el valor",
              "Several bikes: split the amount",
            ),
          ],
        ],
        def: "No",
        w: 3,
      },
      {
        k: "placa",
        l: ["Placa", "Plate"],
        t: "placa",
        w: 1,
        all: 1,
        show: (d) => d.multi !== "Sí",
      },
      {
        k: "km",
        l: ["Kilometraje", "Mileage"],
        t: "num",
        w: 1,
        show: (d) => d.multi !== "Sí",
      },
      { k: "taller", l: ["Taller / responsable", "Shop"], w: 2 },
      {
        k: "tipoCobro",
        l: ["Tipo de cobro", "Charge type"],
        t: "sel",
        opts: [
          "Mano de obra",
          "Repuestos",
          "Mano de obra + repuestos",
          "Insumos",
          "Documentos",
          "Accesorios",
          "Otro",
        ],
        w: 2,
      },
      {
        k: "repartoModo",
        l: ["Cómo repartir el valor", "How to split"],
        t: "sel",
        opts: () => [
          ["iguales", T("En partes iguales", "Equal parts")],
          ["manual", T("Valor por moto (manual)", "Amount per bike (manual)")],
        ],
        def: "iguales",
        w: 3,
        show: (d) => d.multi === "Sí",
      },
      {
        k: "reparto",
        l: [
          "Motos y valor que le corresponde a cada una",
          "Bikes and amount assigned to each",
        ],
        t: "list",
        cols: [
          {
            k: "placa",
            l: ["Placa (escribe para buscar)", "Plate (type to search)"],
            t: "sel",
            search: 1,
            opts: () =>
              S.motos
                .filter((x) => x.estado !== "Vendida")
                .map((x) => [
                  x.placa,
                  `${x.placa} · ${(x.marca || "") + " " + (x.modelo || "")} · ${sedeN(x.sede)}`.replace(
                    /\s+/g,
                    " ",
                  ),
                ]),
          },
          {
            k: "valor",
            l: ["Valor asignado", "Assigned amount"],
            t: "money",
            w: "170px",
          },
        ],
        total: (r) => sumL(r),
        addL: ["Agregar moto", "Add bike"],
        show: (d) => d.multi === "Sí",
        hint: [
          "A cada moto le llega a su hoja de vida solo el valor que le corresponde.",
          "Each bike receives in its service record only its own share.",
        ],
      },
      {
        k: "items",
        l: ["Detalle de la factura (ítems)", "Invoice line items"],
        t: "list",
        cols: [
          { k: "desc", l: ["Descripción", "Description"] },
          { k: "cant", l: ["Cant.", "Qty"], t: "num", w: "80px" },
          { k: "valor", l: ["Valor", "Amount"], t: "money", w: "150px" },
        ],
        total: (r) => sumL(r),
      },
      {
        sec: ["Ingreso al inventario general", "Add to general inventory"],
        hint: [
          "Cada artículo entra al inventario. Si eliges la moto que lo consume (en la fila, o una placa general arriba), se descuenta de inmediato para esa moto y queda en su hoja de vida con su costo.",
          "If a plate is selected above, these items are received and immediately consumed for that bike.",
        ],
        k: "inv",
        l: [
          "Artículos que entran al inventario",
          "Items received into inventory",
        ],
        t: "list",
        cols: [
          {
            k: "prod",
            l: ["Artículo (escribe para buscar)", "Item (type to search)"],
            t: "sel",
            search: 1,
            opts: () => invProdOpts(),
            lock: 1,
          },
          {
            k: "qty",
            l: ["Cantidad", "Qty"],
            t: "num",
            w: "90px",
            lock: 1,
          },
          {
            k: "costo",
            l: ["Costo unitario", "Unit cost"],
            t: "money",
            w: "150px",
            lock: 1,
          },
          {
            k: "placa",
            l: [
              "Moto que lo consume (opcional)",
              "Bike that uses it (optional)",
            ],
            t: "sel",
            search: 1,
            w: "230px",
            lock: 1,
            opts: () =>
              [
                ["", T("— Queda en el inventario —", "— Stays in stock —")],
              ].concat(
                (S.motos || [])
                  .filter((m) => m.estado !== "Vendida")
                  .slice()
                  .sort(motoCmp)
                  .map((m) => [
                    m.placa,
                    `${m.placa} — ${((m.marca || "") + " " + (m.modelo || "")).trim()}`,
                  ]),
              ),
          },
        ],
        show: () => can("receive"),
      },
      {
        sec: [
          "Repuestos del inventario usados en esta moto",
          "Inventory parts used on this bike",
        ],
        k: "consumo",
        l: [
          "Artículos que ya tenías en inventario y se usaron en la moto",
          "Items already in stock that were used on the bike",
        ],
        t: "list",
        cols: [
          {
            k: "prod",
            l: ["Artículo (escribe para buscar)", "Item (type to search)"],
            t: "sel",
            search: 1,
            opts: () => invProdOpts("consumo"),
            lock: 1,
          },
          {
            k: "qty",
            l: ["Cantidad", "Qty"],
            t: "num",
            w: "90px",
            lock: 1,
          },
          {
            k: "costo",
            l: ["Costo unitario (inventario)", "Unit cost (inventory)"],
            t: "money",
            w: "170px",
            lock: 1,
          },
        ],
        total: (r) => r.reduce((s, x) => s + num(x.qty) * num(x.costo), 0),
        addL: ["Agregar repuesto del inventario", "Add inventory part"],
        show: (d) => !!d.placa && can("consume"),
        hint: [
          "Se descuentan del inventario general y quedan en la hoja de vida con su costo de inventario (el costo aparece solo). No se suman al valor de la factura.",
          "They are deducted from general inventory and recorded in the service record at inventory cost (filled in automatically). They are not added to the invoice amount.",
        ],
      },
      { k: "obs", l: ["Observaciones", "Notes"], t: "textarea", w: 6 },
    ],
    prepare: async () => {
      await Promise.all([invLoad(), lvl("caja") >= 1 ? load("cajas") : null]);
    },
    cols: [
      { k: "fecha", l: ["Fecha", "Date"], t: "date", nw: 1 },
      { k: "proveedor", l: ["Proveedor", "Supplier"] },
      { k: "tipo", l: ["Tipo", "Type"], t: "tr" },
      { k: "nfactura", l: ["Factura", "Invoice"] },
      {
        k: "placa",
        l: ["Moto", "Bike"],
        f: (r, d) =>
          d.multi === "Sí" && (d.reparto || []).length
            ? `<span class="pill dark" title="${esc((d.reparto || []).map((x) => x.placa).join(", "))}">${d.reparto.length} ${T("motos", "bikes")}</span>`
            : plateH(d.placa),
        sv: (r) =>
          r.data.multi === "Sí"
            ? "~" + (r.data.reparto || []).length
            : r.data.placa || "",
      },
      {
        k: "referencia",
        l: ["Referencia", "Reference"],
        f: (r, d) => esc(d.referencia || d.obs || ""),
        sv: (r) => r.data.referencia || r.data.obs || "",
      },
      { k: "pago", l: ["Pago", "Paid by"], t: "tr" },
      { k: "sinIva", l: ["Sin IVA", "Pre-VAT"], t: "money", sum: 1 },
      { k: "conIva", l: ["Total", "Total"], t: "money", sum: 1 },
    ],
    beforeSave: async (d, rec, ctx) => {
      if (!rec && d.nfactura) {
        const all = await load("gastos");
        const nf = norm(d.nfactura).replace(/[\s-]/g, "");
        const dup = all.find(
          (r) =>
            norm(r.data.nfactura).replace(/[\s-]/g, "") === nf &&
            norm(r.data.proveedor) === norm(d.proveedor),
        );
        if (
          dup &&
          !(await confirmBox(
            T(
              `Ya existe la factura <b>${esc(d.nfactura)}</b> de <b>${esc(dup.data.proveedor)}</b> registrada con fecha ${fd(dup.data.fecha)} por ${money(dup.data.conIva)} (la registró ${esc(staffName(dup.created_by))} el ${fdt(dup.created_at)}).<br><br>Si la registras otra vez quedará duplicada${(d.inv || []).length ? " y la mercancía entrará dos veces al inventario" : ""}. ¿Registrarla de todas formas?`,
              `Invoice ${esc(d.nfactura)} from ${esc(dup.data.proveedor)} already exists (dated ${fd(dup.data.fecha)}, ${money(dup.data.conIva)}). Register it again?`,
            ),
          ))
        )
          return false;
      }
      if (d.multi === "Sí") {
        const ln = (d.reparto || []).filter((x) => x.placa || num(x.valor));
        if (ln.some((x) => !x.placa)) {
          toast(
            T(
              "Hay filas del reparto sin placa elegida de la lista.",
              "Some split rows have no plate selected.",
            ),
            1,
          );
          return false;
        }
        const pl = ln.map((x) => x.placa);
        const dup = pl.filter((p, i) => pl.indexOf(p) !== i);
        if (dup.length) {
          toast(
            T("Placas repetidas en el reparto: ", "Duplicate plates: ") +
              [...new Set(dup)].join(", "),
            1,
          );
          return false;
        }
        if (ln.length < 2) {
          toast(
            T(
              "Para repartir agrega al menos 2 motos, o elige “A una sola moto”.",
              "Add at least 2 bikes to split, or choose “One bike”.",
            ),
            1,
          );
          return false;
        }
        const s = sumL(ln);
        if (Math.abs(s - num(d.conIva)) > 1) {
          toast(
            T(
              `El reparto suma ${money(s)} y la factura es de ${money(d.conIva)}. Deben coincidir.`,
              `The split totals ${money(s)} but the invoice is ${money(d.conIva)}. They must match.`,
            ),
            1,
          );
          return false;
        }
        d.reparto = ln;
        d.placa = "";
        d.km = "";
        d.placas = pl;
      } else {
        d.reparto = [];
        delete d.placas;
        delete d.repartoModo;
      }
      const cb = (d.consumo || []).filter(
        (x) => !x._lock && (x.prod || num(x.qty)),
      );
      if (cb.length) {
        if (!d.placa) {
          toast(
            T(
              "Para descontar repuestos del inventario debes indicar la placa de la moto.",
              "Enter the plate to consume inventory parts.",
            ),
            1,
          );
          return false;
        }
        if (cb.some((x) => !x.prod)) {
          toast(
            T(
              "Hay repuestos del inventario sin artículo seleccionado. Búscalo y elígelo de la lista.",
              "Some inventory parts have no item selected. Search and pick it from the list.",
            ),
            1,
          );
          return false;
        }
        if (cb.some((x) => !num(x.qty))) {
          toast(
            T(
              "Indica la cantidad de cada repuesto usado.",
              "Enter the quantity of each part used.",
            ),
            1,
          );
          return false;
        }
        await invLoad(true);
        const sd = (ctx && ctx.sede) || "MED";
        for (const x of cb) {
          const pr = invProd(x.prod);
          const tot = cb
            .filter((y) => y.prod === x.prod)
            .reduce((a, y) => a + num(y.qty), 0);
          if (pr && tot > invStock(pr, sd)) {
            toast(
              `${L(ERRS.stock_insuficiente)}: ${pr.desc} (${sedeN(sd)}: ${invStock(pr, sd)})`,
              1,
            );
            return false;
          }
        }
      }
      if (d.placa) {
        const nuevos = (d.inv || []).filter((x) => !x._lock && x.prod);
        const cInv = nuevos.reduce(
          (s, x) => s + num(x.costo) * num(x.qty || 1),
          0,
        );
        if (
          nuevos.length &&
          cInv > num(d.conIva) + 1 &&
          !(await confirmBox(
            T(
              `Los artículos en <b>“Ingreso al inventario general”</b> suman ${money(cInv)}, más que el valor de esta factura (${money(d.conIva)}).<br><br>Esa sección es para mercancía <b>comprada en esta factura</b>. Si el repuesto <b>ya estaba en inventario</b>, cancela y ponlo en <b>“Repuestos del inventario usados en esta moto”</b>, así se descuenta correctamente y su costo se suma a la hoja de vida.<br><br>¿Guardar de todas formas?`,
              `Items in “Add to general inventory” total ${money(cInv)}, more than this invoice (${money(d.conIva)}). That section is for goods bought on this invoice. If the part was already in stock, cancel and use “Inventory parts used on this bike”. Save anyway?`,
            ),
          ))
        )
          return false;
      }
      const bad = (d.inv || []).filter(
        (x) => !x._lock && !x.prod && (num(x.qty) || num(x.costo)),
      );
      if (bad.length) {
        toast(
          T(
            "Hay líneas de inventario sin artículo seleccionado. Búscalo y elígelo de la lista, o quita la línea.",
            "Some inventory lines have no item selected. Search and pick it from the list, or remove the line.",
          ),
          1,
        );
        return false;
      }
      const noQ = (d.inv || []).filter(
        (x) => !x._lock && x.prod && !num(x.qty),
      );
      if (noQ.length) {
        toast(
          T(
            "Indica la cantidad de cada artículo que entra al inventario.",
            "Enter the quantity for each item received.",
          ),
          1,
        );
        return false;
      }
      return d;
    },
    onChange: (d, form) => {
      gastoRepartoUI(d, form);
      for (const k of ["inv", "consumo"]) {
        $$(`[data-sub="${k}"] tbody tr`, form).forEach((tr) => {
          if (tr.dataset.lock) return;
          const h = $('[data-c="prod"]', tr),
            c = $('[data-c="costo"]', tr);
          if (!h || !c) return;
          const p = h.value;
          const q = $('[data-c="qty"]', tr);
          if (p && q && !q.value) q.value = "1";
          if (tr.dataset.cprod === p) return;
          const manual = c.value && c.value !== tr.dataset.autoval;
          tr.dataset.cprod = p;
          const cost = p && S.inv ? S.inv.cost[p] : null;
          if (!manual) {
            if (cost != null) {
              c.value = mIn(cost);
              tr.dataset.autoval = c.value;
            } else if (tr.dataset.autoval) {
              c.value = "";
              tr.dataset.autoval = "";
            }
          }
        });
      }
      const t = $('[data-subtot="consumo"]', form);
      if (t) {
        const tot = $$('[data-sub="consumo"] tbody tr', form).reduce(
          (s, tr) =>
            s +
            num(($('[data-c="qty"]', tr) || {}).value) *
              num(($('[data-c="costo"]', tr) || {}).value),
          0,
        );
        t.textContent =
          T("Costo de inventario: ", "Inventory cost: ") + money(tot);
      }
    },
    afterSave: async (row, prev, d) => {
      await gastoSideEffects(row, prev, d);
    },
  };
}

export { installGastosModulo };
