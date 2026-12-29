/* ================= MODULE DEFINITIONS ================= */
const MULTA_MOTIVOS = [
  "Se niega a pagar",
  "No contesta / no localizado",
  "Datos de contacto errados",
  "En disputa / reclamación",
  "Pagará luego (acuerdo)",
  "Responsabilidad de la empresa",
  "Cliente extranjero / fuera del país",
  "Otro",
];

const MOTO_ESTADOS = [
  "Disponible",
  "En taller",
  "Accidentada",
  "Dañada",
  "Uso personal",
  "Fuera de servicio",
  "En venta",
  "Vendida",
];

const EST_COL = {
  Disponible: "green",
  "En taller": "amber",
  Accidentada: "red",
  Dañada: "red",
  "Uso personal": "blue",
  "Fuera de servicio": "",
  "En venta": "dark",
  Vendida: "",
};

const MOTO_REQ = [
  "placa",
  "marca",
  "modelo",
  "anio",
  "color",
  "cc",
  "vin",
  "propietario",
  "uso",
  "estado",
  "soat",
  "tecno",
  "seguroTipo",
  "transito",
  "impVence",
  "km",
];

export { MULTA_MOTIVOS, MOTO_ESTADOS, EST_COL, MOTO_REQ };
