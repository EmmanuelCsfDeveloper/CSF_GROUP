import { motoBy } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { MODS } from "../../core/registro.js";
import { diffD, esc, today } from "../../core/utils.js";
import { MOTO_ESTADOS } from "../../domain/constantes.js";
import { CTRL_COL, setMotoEstado } from "../../domain/estados.js";
import { statusPill } from "../../domain/pagos.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installControlModulo() {
  MODS.control = {
    one: ["Atención de moto", "Motorcycle service ticket"],
    needMotos: true,
    statusKey: "estado",
    ref: (d) => d.placa,
    fields: [
      {
        k: "placa",
        l: ["Placa", "Plate"],
        t: "placa",
        req: 1,
        w: 1,
        bySede: 1,
      },
      {
        k: "fRegistro",
        l: ["Fecha de registro", "Logged on"],
        t: "date",
        def: today,
        w: 1,
      },
      {
        k: "motivo",
        l: ["Motivo", "Reason"],
        t: "sel",
        req: 1,
        opts: [
          "Mantenimiento",
          "Reparación",
          "Instalación",
          "Revisión",
          "Garantía",
          "Latonería/Pintura",
          "Trámite",
          "Otro",
        ],
      },
      {
        k: "estado",
        l: ["Estado", "Status"],
        t: "sel",
        req: 1,
        opts: [
          "Pendiente por enviar",
          "Cita programada",
          "En taller",
          "Lista para recoger",
          "Culminada",
        ],
        def: "Pendiente por enviar",
      },
      {
        k: "detalle",
        l: ["¿Qué necesita?", "What does it need?"],
        t: "textarea",
        req: 1,
        w: 6,
      },
      {
        k: "interno",
        l: ["¿Taller interno?", "Internal shop?"],
        t: "bool",
        def: "No",
        w: 1,
      },
      {
        k: "taller",
        l: ["Taller / destino", "Shop / destination"],
        w: 2,
      },
      { k: "contacto", l: ["Encargado / contacto", "Contact"], w: 3 },
      {
        k: "citaF",
        l: ["Cita programada (fecha)", "Appointment date"],
        t: "date",
        w: 1,
      },
      { k: "citaH", l: ["Hora", "Time"], t: "time", w: 1 },
      { k: "fEnvio", l: ["Fecha de envío", "Sent on"], t: "date", w: 1 },
      {
        k: "fEstRetorno",
        l: ["Retorno estimado", "Expected return"],
        t: "date",
        w: 1,
      },
      {
        k: "fRetorno",
        l: ["Fecha de retorno", "Returned on"],
        t: "date",
        w: 1,
      },
      {
        k: "costo",
        l: ["Costo estimado", "Estimated cost"],
        t: "money",
        w: 1,
      },
      {
        k: "estadoRegreso",
        l: ["Estado al regresar", "Condition on return"],
        w: 3,
      },
      {
        k: "actualizarMoto",
        l: ["Actualizar estado de la moto a", "Update motorcycle status to"],
        t: "sel",
        opts: MOTO_ESTADOS,
        w: 3,
      },
      { k: "obs", l: ["Observaciones", "Notes"], t: "textarea", w: 6 },
    ],
    cols: [
      { k: "fRegistro", l: ["Registro", "Logged"], t: "date", nw: 1 },
      { k: "placa", l: ["Placa", "Plate"], t: "placa" },
      {
        k: "modelo",
        l: ["Moto", "Bike"],
        f: (r, d) => {
          const m = motoBy(d.placa);
          return m ? esc(m.marca + " " + m.modelo) : "";
        },
      },
      { k: "motivo", l: ["Motivo", "Reason"], t: "tr" },
      {
        k: "detalle",
        l: ["Detalle", "Detail"],
        f: (r, d) => esc(String(d.detalle || "").slice(0, 70)),
      },
      {
        k: "taller",
        l: ["Taller", "Shop"],
        f: (r, d) =>
          d.interno === "Sí"
            ? `<span class="pill dark">${T("Interno", "Internal")}</span>`
            : esc(d.taller || ""),
      },
      { k: "fEnvio", l: ["Enviada", "Sent"], t: "date" },
      {
        k: "dias",
        l: ["Días", "Days"],
        num: 1,
        sv: (r) =>
          r.data.fEnvio && !r.data.fRetorno ? diffD(r.data.fEnvio, today()) : 0,
        f: (r, d) =>
          d.fEnvio && !d.fRetorno && d.estado !== "Culminada"
            ? diffD(d.fEnvio, today())
            : "",
      },
      {
        k: "estado",
        l: ["Estado", "Status"],
        f: (r, d) => statusPill(d.estado, CTRL_COL),
      },
    ],
    afterSave: async (row, prev, d) => {
      let est = d.actualizarMoto;
      if (!est && d.estado === "En taller") est = "En taller";
      if (
        !est &&
        d.estado === "Culminada" &&
        (!prev || prev.data.estado !== "Culminada")
      ) {
        const m = motoBy(d.placa);
        if (m && m.estado === "En taller") est = "Disponible";
      }
      if (est) await setMotoEstado(d.placa, est);
    },
  };
}

export { installControlModulo };
