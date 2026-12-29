import { T } from "../../core/i18n.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { esc, money, today } from "../../core/utils.js";
import { MOTO_ESTADOS } from "../../domain/constantes.js";
import {
  DANO_COL,
  danoEstado,
  danoTotal,
  planHtml,
  setMotoEstado,
} from "../../domain/estados.js";
import { dueBadge, nextDue, statusPill, sumL } from "../../domain/pagos.js";
import { PARTE_FIN } from "./partes.js";
import { danoPartesSec } from "./vista.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installDanosModulo() {
  MODS.danos = {
    one: ["Responsabilidad por daño", "Damage liability"],
    needMotos: true,
    needStaff: true,
    statusKey: "estado",
    statusFn: (d) => danoEstado(d),
    formSize: "lg",
    ref: (d) => d.placa,
    fields: [
      {
        sec: ["Responsable", "Responsible party"],
        k: "responsable",
        l: ["Nombre del responsable", "Name"],
        req: 1,
        w: 3,
      },
      {
        k: "tipoResp",
        l: ["Tipo de responsable", "Party type"],
        t: "sel",
        opts: [
          "Cliente / arrendatario",
          "Empleado",
          "Tercero",
          "Aseguradora",
          "Otro",
        ],
        def: "Cliente / arrendatario",
        w: 3,
      },
      { k: "doc", l: ["Documento", "ID"], w: 2 },
      { k: "cel", l: ["Teléfono / WhatsApp", "Phone"], t: "tel", w: 2 },
      { k: "correo", l: ["Correo", "Email"], t: "email", w: 2 },
      { k: "direccion", l: ["Dirección", "Address"], w: 3 },
      {
        k: "codeudor",
        l: ["Codeudor / garante (nombre y documento)", "Co-signer / guarantor"],
        w: 3,
      },
      {
        sec: ["Evento y moto", "Incident & motorcycle"],
        k: "placa",
        l: ["Placa principal", "Main plate"],
        t: "placa",
        req: 1,
        w: 1,
        all: 1,
      },
      { k: "otrasPlacas", l: ["Otras placas", "Other plates"], w: 1 },
      {
        k: "fecha",
        l: ["Fecha del daño", "Damage date"],
        t: "date",
        def: today,
        w: 2,
      },
      { k: "lugar", l: ["Lugar / ciudad", "Place / city"], w: 2 },
      {
        k: "contrato",
        l: ["Contrato / reserva", "Contract / booking"],
        w: 2,
      },
      {
        k: "denuncia",
        l: ["N.º informe / denuncia / croquis", "Report / police no."],
        w: 2,
      },
      {
        k: "estadoMoto",
        l: ["Actualizar estado de la moto a", "Update motorcycle status to"],
        t: "sel",
        opts: MOTO_ESTADOS,
        w: 2,
        hint: [
          "Cambia el estado en el inventario",
          "Updates the inventory status",
        ],
      },
      {
        k: "descEvento",
        l: ["Descripción de lo ocurrido", "What happened"],
        t: "textarea",
        w: 6,
      },
      {
        sec: ["Seguro", "Insurance"],
        k: "seguroAplica",
        l: ["¿Aplica seguro?", "Insurance applies?"],
        t: "bool",
        def: "No",
        w: 1,
      },
      {
        k: "aseguradora",
        l: ["Aseguradora", "Insurer"],
        w: 2,
        show: (d) => d.seguroAplica === "Sí",
      },
      {
        k: "siniestro",
        l: ["N.º siniestro / reclamación", "Claim no."],
        w: 1,
        show: (d) => d.seguroAplica === "Sí",
      },
      {
        k: "seguroCubre",
        l: ["Valor que cubre el seguro", "Covered by insurance"],
        t: "money",
        w: 1,
        show: (d) => d.seguroAplica === "Sí",
      },
      {
        k: "deducible",
        l: ["Deducible", "Deductible"],
        t: "money",
        w: 1,
        show: (d) => d.seguroAplica === "Sí",
      },
      {
        k: "items",
        l: [
          "Partes, mano de obra y conceptos a cobrar",
          "Parts, labor & charges",
        ],
        t: "list",
        req: 1,
        cols: [
          {
            k: "tipo",
            l: ["Tipo", "Type"],
            t: "sel",
            opts: [
              "Repuesto",
              "Mano de obra",
              "Pintura / latonería",
              "Grúa",
              "Días sin operar (lucro cesante)",
              "Trámites",
              "Otro",
            ],
            w: "170px",
          },
          { k: "parte", l: ["Parte / concepto", "Part / item"] },
          { k: "valor", l: ["Valor", "Amount"], t: "money", w: "150px" },
          { k: "obs", l: ["Observación", "Note"] },
        ],
        total: (r) => sumL(r),
      },
      {
        sec: ["Liquidación", "Settlement"],
        k: "descuento",
        l: ["Descuento / condonación", "Discount / waiver"],
        t: "money",
        w: 2,
      },
      {
        k: "depositoAplicado",
        l: ["Depósito aplicado al daño", "Deposit applied"],
        t: "money",
        w: 2,
      },
      {
        k: "totalCobrar",
        l: ["Total a cobrar al responsable", "Total due from party"],
        t: "calc",
        calc: (d) => danoTotal(d),
        fmt: money,
        w: 2,
      },
      {
        sec: ["Acuerdo de pago", "Payment agreement"],
        k: "acuerdoFirmado",
        l: ["¿Acuerdo firmado?", "Signed agreement?"],
        t: "bool",
        def: "No",
        w: 1,
      },
      {
        k: "fAcuerdo",
        l: ["Fecha del acuerdo", "Agreement date"],
        t: "date",
        w: 1,
      },
      {
        k: "medioCobro",
        l: ["Medio de cobro", "Collection method"],
        t: "sel",
        opts: [
          "Transferencia",
          "Efectivo",
          "Descuento de depósito",
          "Descuento de nómina",
          "Datáfono / Bold",
          "Otro",
        ],
        w: 2,
      },
      {
        k: "cuotaInicial",
        l: ["Cuota inicial", "Initial payment"],
        t: "money",
        w: 2,
        hint: [
          "Abono inicial antes de las cuotas (si lo hubo)",
          "Upfront payment before installments, if any",
        ],
      },
      { k: "cuotas", l: ["N.º cuotas", "Installments"], t: "num", w: 1 },
      {
        k: "valorCuota",
        l: ["Valor cuota", "Installment"],
        t: "money",
        w: 1,
      },
      {
        k: "periodicidad",
        l: ["Periodicidad", "Frequency"],
        t: "sel",
        opts: ["Mensual", "Quincenal", "Semanal", "Única"],
        def: "Mensual",
        w: 1,
      },
      {
        k: "fInicio",
        l: ["Primera cuota", "First due date"],
        t: "date",
        w: 1,
      },
      {
        k: "diaPago",
        l: ["Días de pago", "Payment days"],
        w: 2,
        hint: ["Ej. 15 y 30 de cada mes", "e.g. 15th and 30th"],
      },
      {
        k: "pagos",
        l: ["Pagos recibidos", "Payments received"],
        t: "list",
        cols: [
          { k: "fecha", l: ["Fecha", "Date"], t: "date", w: "140px" },
          { k: "valor", l: ["Valor", "Amount"], t: "money" },
          {
            k: "medio",
            l: ["Medio", "Method"],
            t: "sel",
            opts: [
              "Efectivo",
              "Transferencia",
              "Tarjeta",
              "Descuento de depósito",
              "Descuento nómina",
              "Otro",
            ],
          },
          { k: "recibo", l: ["N.º recibo / soporte", "Receipt no."] },
          { k: "nota", l: ["Nota", "Note"] },
        ],
        total: (r) => sumL(r),
        addL: ["Registrar pago", "Record payment"],
      },
      {
        sec: ["Gestión de cobro", "Collection follow-up"],
        k: "gestiones",
        l: [
          "Contactos y compromisos con el responsable",
          "Contacts & commitments",
        ],
        t: "list",
        cols: [
          { k: "fecha", l: ["Fecha", "Date"], t: "date", w: "140px" },
          {
            k: "medio",
            l: ["Medio", "Channel"],
            t: "sel",
            opts: [
              "Llamada",
              "WhatsApp",
              "Correo",
              "Visita",
              "Carta / notificación",
              "Otro",
            ],
            w: "130px",
          },
          { k: "resultado", l: ["Resultado / lo acordado", "Outcome"] },
          {
            k: "compromiso",
            l: ["Fecha compromiso", "Promise date"],
            t: "date",
            w: "140px",
          },
        ],
        addL: ["Registrar gestión", "Log follow-up"],
      },
      {
        k: "estadoManual",
        l: ["Estado especial (opcional)", "Special status (optional)"],
        t: "sel",
        opts: [
          "Cobro jurídico",
          "Condonado",
          "Incobrable / castigado",
          "Cancelado",
        ],
        w: 2,
        hint: [
          "Déjalo vacío para que el sistema calcule el estado",
          "Leave empty for automatic status",
        ],
      },
      { k: "obs", l: ["Novedades", "Notes"], t: "textarea", w: 4 },
    ],
    cols: [
      { k: "fecha", l: ["Fecha", "Date"], t: "date", nw: 1 },
      {
        k: "responsable",
        l: ["Responsable", "Responsible"],
        f: (r, d) =>
          `<b>${esc(d.responsable)}</b><div class="small muted">${esc(d.tipoResp || "")}${d.cel ? " · " + esc(d.cel) : ""}</div>`,
      },
      { k: "placa", l: ["Placa", "Plate"], t: "placa" },
      {
        k: "total",
        l: ["Total a cobrar", "Total due"],
        t: "money",
        sv: (r) => danoTotal(r.data),
        f: (r, d) => money(danoTotal(d)),
        sum: 1,
      },
      {
        k: "pagado",
        l: ["Pagado", "Paid"],
        t: "money",
        sv: (r) => sumL(r.data.pagos),
        f: (r, d) => money(sumL(d.pagos)),
        sum: 1,
      },
      {
        k: "saldo",
        l: ["Saldo", "Balance"],
        t: "money",
        sv: (r) => danoTotal(r.data) - sumL(r.data.pagos),
        f: (r, d) =>
          `<b>${money(Math.max(0, danoTotal(d) - sumL(d.pagos)))}</b>`,
        sum: 1,
      },
      {
        k: "prox",
        l: ["Próximo cobro", "Next due"],
        f: (r, d) => {
          if (d.estadoManual) return "";
          const n = nextDue(d, danoTotal(d));
          return n ? dueBadge(n.fecha) : "";
        },
      },
      {
        k: "partes",
        l: ["Partes", "Parts"],
        f: (r) => {
          const ps = (S.cache.partes || []).filter(
            (p) => p.data.danoId === r.id,
          );
          if (!ps.length) return "";
          const pend = ps.filter(
            (p) => !PARTE_FIN.includes(p.data.estado),
          ).length;
          return `<span class="pill ${pend ? "amber" : "green"}">${ps.length}${pend ? " · " + pend + " " + T("pend.", "pend.") : " ✓"}</span>`;
        },
      },
      {
        k: "estado",
        l: ["Estado", "Status"],
        f: (r, d) => statusPill(danoEstado(d), DANO_COL),
      },
    ],
    afterSave: async (row, prev, d) => {
      if (d.estadoMoto) await setMotoEstado(d.placa, d.estadoMoto);
    },
    detail: async (rec, el, d) => {
      planHtml(el, d, danoTotal(d));
      await danoPartesSec(rec, el);
    },
  };
}

export { installDanosModulo };
