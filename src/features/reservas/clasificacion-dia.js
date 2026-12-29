import { today } from "../../core/utils.js";
import { RES_ACTIVE } from "./modulo.js";

/* Clasificación única de una reserva para un día (evita duplicados) */
function resSec(r, ds) {
  const d = r.data,
    t = today();
  if (!RES_ACTIVE(d)) return null;
  if (d.estado === "Finalizada") return d.fDev === ds ? "fin" : null;
  if (d.estado !== "Entregada") {
    if (d.fRec < t) return null;
    return d.fRec === ds ? "sal" : null;
  }
  if (d.fDev === ds) return "reg";
  if (ds === t && d.fDev < ds) return "reg";
  if (d.fRec <= ds && d.fDev > ds) return "cur";
  return null;
}

export { resSec };
