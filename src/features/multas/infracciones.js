import { ROUTES } from "../../app/routes.js";
import { tr } from "../../core/i18n.js";
import { MODS } from "../../core/registro.js";
import { esc, plateN, today } from "../../core/utils.js";
import { ciuDep, infLbl } from "../../domain/catalogos.js";
import { mAcu } from "./acuerdos-pago.js";

/* ===================== INFRACCIONES (antes Fotomultas) ===================== */
const INF_GEST = [
  "Sin contactar",
  "No contesta",
  "Acuerdo de pago",
  "Se niega",
  "Extranjero",
  "En disputa",
  "Asume la empresa",
];

const INF_GCOL = {
  "Sin contactar": "#8a8a92",
  "No contesta": "#e08a00",
  "Acuerdo de pago": "#2f6fdb",
  "Se niega": "#d3121b",
  Extranjero: "#7b3fe4",
  "En disputa": "#b35c00",
  "Asume la empresa": "#0b0b0b",
  Pagó: "#1a9b5a",
};

const infGest = (d) =>
  d.clientePago === "Sí"
    ? "Pagó"
    : d.gestion || (mAcu(d) ? "Acuerdo de pago" : "Sin contactar");

const infClosed = (d) => d.bajada === "Sí";

const infTram = (d) =>
  !infClosed(d) && (d.clientePago === "Sí" || d.gestion === "Asume la empresa");

const infCobrar = (d) => !infClosed(d) && !infTram(d);

const infGPill = (g) =>
  `<span class="pill" style="background:${INF_GCOL[g] || "#888"}1a;color:${INF_GCOL[g] || "#888"};border-color:${INF_GCOL[g] || "#888"}55">${esc(tr(g))}</span>`;

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installMultasInfracciones() {
  (function () {
    const M = MODS.multas;
    M.one = ["Infracción", "Violation"];
    if (ROUTES.multas) ROUTES.multas.t = ["Infracciones", "Violations"];
    const F = (k) => M.fields.find((f) => f.k === k);
    const ci = F("ciudad");
    if (ci) {
      Object.assign(ci, {
        t: "cbsel",
        src: "ciudades",
        l: ["Ciudad / tránsito de la infracción", "City / transit authority"],
        w: 2,
        ph: ["Escribe la ciudad…", "Type the city…"],
      });
    }
    const iv = M.fields.findIndex((f) => f.k === "infraccion");
    if (iv >= 0) {
      M.fields.splice(
        iv,
        1,
        {
          k: "infCod",
          l: ["Tipo de infracción", "Violation type"],
          t: "cbsel",
          src: "infracciones",
          w: 3,
          ph: [
            "Escribe código o nombre (C29, velocidad, pico y placa…)",
            "Type code or name…",
          ],
        },
        {
          k: "velLimite",
          l: ["Límite de la vía (km/h)", "Speed limit"],
          t: "num",
          w: 1,
          show: (d) => d.infCod === "C29",
        },
        {
          k: "velReg",
          l: ["Velocidad registrada (km/h)", "Recorded speed"],
          t: "num",
          w: 1,
          show: (d) => d.infCod === "C29",
        },
        {
          k: "infCodOtro",
          l: ["Código del comparendo", "Ticket code"],
          w: 1,
          show: (d) => d.infCod === "OTRO",
        },
      );
    }
    const em = F("empresa");
    if (em)
      Object.assign(em, {
        t: "sel",
        opts: ["CSF Rentals", "CSF Compraventa", "CSF Software"],
      });
    if (F("fMulta") && !F("fMulta").def) F("fMulta").def = today;
    for (const k of ["respuesta", "motivoNoPago", "acuerdo"])
      if (F(k)) F(k).show = () => false;
    const ip = M.fields.findIndex((f) => f.k === "clientePago");
    M.fields.splice(ip, 0, {
      k: "gestion",
      l: ["Gestión de cobro", "Collection status"],
      t: "sel",
      opts: () => INF_GEST.map((g) => [g, tr(g)]),
      def: "Sin contactar",
      w: 2,
      show: (d) => d.clientePago !== "Sí",
      hint: [
        "“Acuerdo de pago” habilita las cuotas y abonos del cliente",
        "“Payment agreement” enables installments",
      ],
    });
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      d.placa = plateN(d.placa || "");
      if (d.ciudad) d.depto = ciuDep(d.ciudad);
      if (d.infCod) {
        d.infraccion = infLbl(d);
      }
      if (d.clientePago === "Sí") d.gestion = "Pagó";
      else {
        if (!d.gestion || d.gestion === "Pagó") d.gestion = "Sin contactar";
        d.acuerdo = d.gestion === "Acuerdo de pago" ? "Sí" : "No";
        d.respuesta =
          {
            "Sin contactar": "Sin contactar",
            "No contesta": "No contesta",
            "Acuerdo de pago": "Pagará luego",
            "Se niega": "Se niega",
          }[d.gestion] ||
          d.respuesta ||
          "No contesta";
        d.motivoNoPago =
          {
            "Acuerdo de pago": "Pagará luego (acuerdo)",
            "Se niega": "Se niega a pagar",
            "No contesta": "No contesta / no localizado",
            Extranjero: "Cliente extranjero / fuera del país",
            "En disputa": "En disputa / reclamación",
            "Asume la empresa": "Responsabilidad de la empresa",
          }[d.gestion] || "";
      }
      if (
        d.gestion !== "Sin contactar" &&
        !d.fContacto &&
        d.clientePago !== "Sí"
      )
        d.fContacto = today();
      return ob ? ob(d, rec, ctx) : d;
    };
  })();
}

export {
  INF_GEST,
  INF_GCOL,
  infGest,
  infClosed,
  infTram,
  infCobrar,
  infGPill,
  installMultasInfracciones,
};
