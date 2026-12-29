import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { $, money, num, today } from "../../core/utils.js";
import { pagosCols, statusPill, sumL } from "../../domain/pagos.js";
import { openForm } from "../../ui/form.js";
import { closeDrawer } from "../../ui/modal.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installComprasModulo() {
  MODS.compras = {
    one: ["Pedido de moto", "Motorcycle order"],
    statusKey: "estado",
    formSize: "lg",
    fields: [
      {
        k: "fPedido",
        l: ["Fecha del pedido", "Order date"],
        t: "date",
        def: today,
      },
      {
        k: "empresa",
        l: ["Concesionario / marca", "Dealer / brand"],
        req: 1,
        w: 2,
      },
      {
        k: "referencia",
        l: ["Referencia de la moto", "Model"],
        req: 1,
        w: 2,
      },
      { k: "cantidad", l: ["Cantidad", "Qty"], t: "num", def: 1, w: 1 },
      { k: "color", l: ["Color", "Color"], w: 1 },
      {
        k: "precioPublico",
        l: ["Precio público", "List price"],
        t: "money",
      },
      {
        k: "precioCsf",
        l: ["Precio CSF", "CSF price"],
        t: "money",
        req: 1,
      },
      {
        k: "saldo",
        l: ["Saldo por pagar", "Balance due"],
        t: "calc",
        calc: (d) =>
          num(d.precioCsf) * (num(d.cantidad) || 1) - sumL(d.anticipos),
        fmt: money,
      },
      {
        k: "estado",
        l: ["Estado de la compra", "Status"],
        t: "sel",
        opts: [
          "En negociación",
          "Separada",
          "En espera",
          "Pagada sin recibir",
          "Recibida",
          "Cancelada",
        ],
        def: "En negociación",
        req: 1,
      },
      {
        k: "fEntrega",
        l: ["Fecha aprox. de entrega", "Expected delivery"],
        t: "date",
      },
      {
        k: "docsPaga",
        l: ["Matrícula, SOAT, impuesto los paga", "Registration paid by"],
        t: "sel",
        opts: ["CSF", "Concesionario", "Compartido"],
      },
      { k: "placa", l: ["Placa asignada", "Assigned plate"], upper: 1 },
      {
        k: "anticipos",
        l: ["Anticipos y pagos", "Advances & payments"],
        t: "list",
        cols: pagosCols,
        total: (r) => sumL(r),
        addL: ["Registrar pago", "Record payment"],
      },
      { k: "obs", l: ["Novedades", "Notes"], t: "textarea", w: 6 },
    ],
    tabs: [
      {
        k: "act",
        l: ["En curso", "In progress"],
        fn: (d) => !["Recibida", "Cancelada"].includes(d.estado),
      },
      {
        k: "done",
        l: ["Terminadas", "Finished"],
        fn: (d) => ["Recibida", "Cancelada"].includes(d.estado),
      },
      { k: "all", l: ["Todas", "All"], fn: () => true },
    ],
    cols: [
      { k: "fPedido", l: ["Pedido", "Ordered"], t: "date", nw: 1 },
      { k: "empresa", l: ["Concesionario", "Dealer"] },
      { k: "referencia", l: ["Referencia", "Model"] },
      { k: "cantidad", l: ["Cant.", "Qty"], num: 1 },
      {
        k: "precioCsf",
        l: ["Precio CSF", "CSF price"],
        t: "money",
        sum: 1,
      },
      {
        k: "pagado",
        l: ["Pagado", "Paid"],
        t: "money",
        sv: (r) => sumL(r.data.anticipos),
        f: (r, d) => money(sumL(d.anticipos)),
        sum: 1,
      },
      {
        k: "saldo",
        l: ["Saldo", "Balance"],
        t: "money",
        sv: (r) =>
          num(r.data.precioCsf) * (num(r.data.cantidad) || 1) -
          sumL(r.data.anticipos),
        f: (r, d) =>
          `<b>${money(num(d.precioCsf) * (num(d.cantidad) || 1) - sumL(d.anticipos))}</b>`,
        sum: 1,
      },
      {
        k: "estado",
        l: ["Estado", "Status"],
        f: (r, d) =>
          statusPill(d.estado, {
            "En negociación": "",
            Separada: "blue",
            "En espera": "amber",
            "Pagada sin recibir": "amber",
            Recibida: "green",
            Cancelada: "red",
          }),
      },
      { k: "fEntrega", l: ["Entrega", "Delivery"], t: "date" },
    ],
    detail: (rec, el, d) => {
      if (d.estado === "Recibida" && lvl("motos") >= 2) {
        el.innerHTML = `<div class="sec"><button class="btn dark" data-mk>${ic("bike", 16)} ${T("Crear la moto en el inventario", "Create motorcycle in inventory")}</button></div>`;
        $("[data-mk]", el).onclick = () => {
          closeDrawer();
          openForm("motos", null, {
            preset: {
              placa: d.placa || "",
              marca: d.empresa || "",
              modelo: d.referencia || "",
              color: d.color || "",
              fechaCompra: today(),
              estado: "Disponible",
              uso: "Flota alquiler",
            },
          });
        };
      }
    },
  };
}

export { installComprasModulo };
