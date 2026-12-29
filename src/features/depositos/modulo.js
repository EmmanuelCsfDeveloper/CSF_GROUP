import { motoBy } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { $, esc, money, num, plateH, today } from "../../core/utils.js";
import { statusPill } from "../../domain/pagos.js";
import { showDepositoCard } from "../reservas/tarjetas.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installDepositosModulo() {
  MODS.depositos = {
    one: ["Depósito", "Deposit"],
    needMotos: true,
    statusKey: "estado",
    sort: "fecha",
    fields: [
      {
        sec: ["Cliente", "Customer"],
        k: "fecha",
        l: ["Fecha del depósito", "Deposit date"],
        t: "date",
        req: 1,
        def: today,
        w: 1,
      },
      {
        k: "cliente",
        l: ["Nombre del cliente", "Customer name"],
        req: 1,
        w: 3,
      },
      {
        k: "doc",
        l: ["Cédula / pasaporte / licencia", "ID / passport / license"],
        req: 1,
        w: 2,
      },
      {
        k: "cel",
        l: ["Teléfono / WhatsApp", "Phone / WhatsApp"],
        t: "tel",
        w: 2,
      },
      { k: "correo", l: ["Correo", "Email"], t: "email", w: 2 },
      {
        k: "contrato",
        l: ["N.º contrato / renta", "Contract no."],
        w: 2,
      },
      {
        sec: ["Depósito", "Deposit"],
        k: "valor",
        l: ["Valor depositado", "Amount"],
        t: "money",
        req: 1,
      },
      {
        k: "tipo",
        l: ["Medio", "Method"],
        t: "sel",
        req: 1,
        opts: ["Efectivo", "Transferencia", "Tarjeta/Voucher"],
      },
      { k: "placa", l: ["Placa moto", "Plate"], t: "placa", bySede: 1 },
      { k: "moto", l: ["Moto", "Motorcycle"], w: 2 },
      {
        k: "fRenta",
        l: ["Inicio renta", "Rental start"],
        t: "date",
        w: 1,
      },
      {
        k: "fEstDev",
        l: ["Fecha estimada de devolución", "Expected refund date"],
        t: "date",
        w: 1,
      },
      {
        sec: ["Devolución", "Refund"],
        k: "estado",
        l: ["Estado", "Status"],
        t: "sel",
        opts: ["Retenido", "Devuelto", "Afectado parcial", "Afectado total"],
        def: "Retenido",
        req: 1,
      },
      {
        k: "descuento",
        l: ["Valor descontado", "Amount withheld"],
        t: "money",
      },
      { k: "motivoDesc", l: ["Motivo del descuento", "Reason"], w: 2 },
      {
        k: "regresar",
        l: ["Valor a regresar", "Amount to refund"],
        t: "calc",
        calc: (d) => Math.max(0, num(d.valor) - num(d.descuento)),
        fmt: money,
      },
      { k: "fDev", l: ["Fecha de devolución", "Refund date"], t: "date" },
      {
        k: "cuenta",
        l: ["Cuenta para devolución", "Refund account"],
        w: 2,
      },
      {
        k: "asesor",
        l: ["Asesor responsable", "Advisor"],
        t: "staff",
        def: () => S.me.email,
      },
      { k: "obs", l: ["Observaciones", "Notes"], t: "textarea", w: 4 },
    ],
    needStaff: true,
    onChange: (d, form) => {
      const m = motoBy(d.placa);
      const el = $('[data-k="moto"]', form);
      if (m && el && !el.value) el.value = (m.marca + " " + m.modelo).trim();
    },
    tabs: [
      {
        k: "act",
        l: ["Retenidos", "Held"],
        fn: (d) => d.estado === "Retenido" || !d.estado,
      },
      { k: "all", l: ["Todos", "All"], fn: () => true },
    ],
    cols: [
      { k: "fecha", l: ["Fecha", "Date"], t: "date", nw: 1 },
      { k: "cliente", l: ["Cliente", "Customer"] },
      { k: "doc", l: ["Documento", "ID"] },
      {
        k: "placa",
        l: ["Moto", "Bike"],
        f: (r, d) => (d.placa ? plateH(d.placa) : esc(d.moto || "")),
      },
      { k: "contrato", l: ["Contrato", "Contract"] },
      { k: "tipo", l: ["Medio", "Method"], t: "tr" },
      { k: "valor", l: ["Valor", "Amount"], t: "money", sum: 1 },
      {
        k: "estado",
        l: ["Estado", "Status"],
        f: (r, d) =>
          statusPill(d.estado, {
            Retenido: "amber",
            Devuelto: "green",
            "Afectado parcial": "red",
            "Afectado total": "red",
          }),
      },
      { k: "asesor", l: ["Asesor", "Advisor"], t: "staff" },
    ],
    afterSave: async (row, prev) => {
      if (!prev) showDepositoCard(row);
    },
    detail: async (rec, el) => {
      el.innerHTML = `<div class="sec"><button class="btn dark" data-card>${ic("ticket", 16)} ${T("Ver constancia para el cliente", "Show customer receipt")}</button></div>`;
      $("[data-card]", el).onclick = () => showDepositoCard(rec);
    },
  };
}

export { installDepositosModulo };
