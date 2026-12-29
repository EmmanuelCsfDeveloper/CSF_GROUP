import { LS } from "./storage.js";

const SEDES = { MED: "Medellín", BOG: "Bogotá" };

/* ================= STATE ================= */
const S = {
  me: null,
  lang: LS.getItem("csf_lang") || "es",
  sede: LS.getItem("csf_sede") || "ALL",
  cache: {},
  loading: {},
  loadErr: {},
  motos: [],
  staff: [],
  cfg: {},
  cfgOk: false,
  route: "",
  params: {},
  alerts: [],
  acks: {},
  inv: null,
};

export { SEDES, S };
