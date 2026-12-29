import { EN, T } from "../../core/i18n.js";
import { num } from "../../core/utils.js";

function multaGrupo(d) {
  if (d.bajada === "Sí") return "baj";
  if (d.reportada === "Sí") return d.clientePago === "Sí" ? "repP" : "repN";
  if (d.clientePago === "Sí") return "porRep";
  return "cobro";
}

const MG = {
  cobro: ["Por cobrar al cliente", "To collect from customer", "red"],
  porRep: ["Pagadas · por reportar", "Paid · to report", "amber"],
  repP: [
    "Reportadas · pagadas por cliente",
    "Reported · paid by customer",
    "blue",
  ],
  repN: [
    "Reportadas · sin pago del cliente",
    "Reported · not paid by customer",
    "red",
  ],
  baj: ["Bajadas del sistema", "Removed from system", "green"],
};

const mVal = (d) => num(d.valorReal),
  mCobro = (d) => num(d.valorCobro || d.valorReal),
  mProv = (d) => num(d.valorProveedor || d.valorReal);

const mMotivo = (d) =>
  d.motivoNoPago ||
  (d.respuesta === "Se niega"
    ? "Se niega a pagar"
    : d.respuesta === "No contesta"
      ? "No contesta / no localizado"
      : d.respuesta === "Pagará luego"
        ? "Pagará luego (acuerdo)"
        : d.respuesta === "Sin contactar"
          ? T("Sin contactar", "Not contacted")
          : "");

const mStep = (d) => {
  const s = [
    [T("Registrada", "Logged"), true],
    [
      T("Cliente contactado", "Contacted"),
      !!(d.fContacto || (d.respuesta && d.respuesta !== "Sin contactar")),
    ],
    [T("Pagada por cliente", "Paid by customer"), d.clientePago === "Sí"],
    [T("Reportada al proveedor", "Reported"), d.reportada === "Sí"],
    [T("Bajada del sistema", "Removed"), d.bajada === "Sí"],
  ];
  return `<div style="display:flex;gap:4px;margin:4px 0 14px">${s.map(([l, ok], i) => `<div style="flex:1;text-align:center"><div style="height:6px;border-radius:3px;background:${ok ? (i === 2 ? "var(--green)" : "var(--black)") : i === 2 && d.reportada === "Sí" ? "var(--red)" : "var(--g2)"}"></div><div class="small" style="margin-top:4px;${ok ? "font-weight:700" : "color:var(--muted)"}">${l}</div></div>`).join("")}</div>`;
};

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installMultasDatos() {
  /* ================= FOTOMULTAS ================= */
  Object.assign(EN, {
    "Se niega a pagar": "Refuses to pay",
    "No contesta / no localizado": "No answer / not found",
    "Datos de contacto errados": "Wrong contact data",
    "En disputa / reclamación": "Disputed",
    "Pagará luego (acuerdo)": "Will pay later (agreement)",
    "Responsabilidad de la empresa": "Company responsibility",
    "Cliente extranjero / fuera del país": "Foreign customer / abroad",
  });
}

export {
  multaGrupo,
  MG,
  mVal,
  mCobro,
  mProv,
  mMotivo,
  mStep,
  installMultasDatos,
};
