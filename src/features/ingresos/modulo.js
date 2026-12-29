import { MODS } from "../../core/registro.js";
import { esc, money, num, plateH, r2, today } from "../../core/utils.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installIngresosModulo() {
  MODS.ingresos = {
    one: ["Venta / ingreso", "Sale / income"],
    monthKey: "fecha",
    statusKey: "concepto",
    sort: "fecha",
    needMotos: true,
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
        k: "idVenta",
        l: ["ID venta / contrato", "Sale ID / contract"],
        w: 1,
      },
      { k: "cliente", l: ["Cliente", "Customer"], req: 1, w: 2 },
      { k: "doc", l: ["Documento del cliente", "Customer ID"], w: 2 },
      {
        k: "concepto",
        l: ["Producto / servicio", "Product / service"],
        t: "sel",
        req: 1,
        opts: [
          "Alquiler",
          "Horas extra",
          "Lavada",
          "Combustible",
          "Multa",
          "Daños",
          "Depósito afectado",
          "Venta accesorio",
          "Venta moto",
          "Otro",
        ],
        w: 2,
      },
      { k: "ref", l: ["Referencia moto", "Model"], w: 2 },
      { k: "placa", l: ["Placa", "Plate"], t: "placa", w: 1, all: 1 },
      {
        k: "cantidad",
        l: ["Cantidad / días", "Qty / days"],
        t: "num",
        def: 1,
        w: 1,
      },
      {
        k: "precio",
        l: ["Precio unitario", "Unit price"],
        t: "money",
        w: 2,
      },
      {
        k: "sinIva",
        l: ["Venta sin IVA", "Sale before VAT"],
        t: "calc",
        calc: (d) => r2(num(d.cantidad || 1) * num(d.precio)),
        fmt: money,
        w: 2,
      },
      { k: "ivaPct", l: ["IVA %", "VAT %"], t: "num", def: 19, w: 1 },
      {
        k: "total",
        l: ["Total venta", "Total"],
        t: "calc",
        calc: (d) =>
          r2(num(d.cantidad || 1) * num(d.precio) * (1 + num(d.ivaPct) / 100)),
        fmt: money,
        w: 2,
      },
      {
        k: "pago",
        l: ["Forma de pago", "Payment"],
        t: "sel",
        opts: ["Bold", "Efectivo", "Transferencia", "Datáfono", "Otro"],
        w: 1,
      },
      { k: "vendedor", l: ["Vendedor", "Seller"], w: 2 },
      { k: "obs", l: ["Observaciones", "Notes"], t: "textarea", w: 6 },
    ],
    cols: [
      { k: "fecha", l: ["Fecha", "Date"], t: "date", nw: 1 },
      { k: "idVenta", l: ["ID", "ID"] },
      { k: "cliente", l: ["Cliente", "Customer"] },
      { k: "concepto", l: ["Concepto", "Item"], t: "tr" },
      {
        k: "placa",
        l: ["Moto", "Bike"],
        f: (r, d) => (d.placa ? plateH(d.placa) : esc(d.ref || "")),
      },
      { k: "cantidad", l: ["Cant.", "Qty"], num: 1 },
      { k: "pago", l: ["Pago", "Payment"] },
      { k: "vendedor", l: ["Vendedor", "Seller"] },
      { k: "sinIva", l: ["Sin IVA", "Pre-VAT"], t: "money", sum: 1 },
      { k: "total", l: ["Total", "Total"], t: "money", sum: 1 },
    ],
  };
}

export { installIngresosModulo };
