import { MODS } from "../../core/registro.js";
import { diffD, today } from "../../core/utils.js";
import { statusPill } from "../../domain/pagos.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installInasistenciasModulo() {
  MODS.inasistencias = {
    one: ["Inasistencia", "Absence"],
    statusKey: "tipo",
    monthKey: "fDesde",
    monthDefault: "",
    sort: "fDesde",
    fields: [
      { k: "empleado", l: ["Empleado", "Employee"], req: 1, w: 3 },
      { k: "cargo", l: ["Cargo / área", "Role / area"], w: 3 },
      {
        k: "tipo",
        l: ["Tipo", "Type"],
        t: "sel",
        opts: [
          "Falta",
          "Retraso",
          "Permiso",
          "Incapacidad",
          "Vacaciones",
          "Licencia",
          "Calamidad",
        ],
        req: 1,
      },
      {
        k: "fDesde",
        l: ["Desde", "From"],
        t: "date",
        req: 1,
        def: today,
      },
      { k: "fHasta", l: ["Hasta", "To"], t: "date" },
      {
        k: "dias",
        l: ["Días", "Days"],
        t: "calc",
        calc: (d) =>
          d.fDesde
            ? d.fHasta
              ? Math.max(1, diffD(d.fDesde, d.fHasta) + 1)
              : 1
            : "",
        w: 1,
      },
      { k: "horas", l: ["Horas perdidas", "Hours lost"], t: "num", w: 1 },
      { k: "justificada", l: ["¿Justificada?", "Justified?"], t: "bool" },
      { k: "motivo", l: ["Motivo", "Reason"], w: 3 },
      { k: "obs", l: ["Observaciones", "Notes"], t: "textarea", w: 6 },
    ],
    cols: [
      { k: "fDesde", l: ["Desde", "From"], t: "date", nw: 1 },
      { k: "fHasta", l: ["Hasta", "To"], t: "date", nw: 1 },
      { k: "empleado", l: ["Empleado", "Employee"] },
      { k: "cargo", l: ["Cargo", "Role"] },
      {
        k: "tipo",
        l: ["Tipo", "Type"],
        f: (r, d) =>
          statusPill(d.tipo, {
            Falta: "red",
            Retraso: "amber",
            Vacaciones: "blue",
            Incapacidad: "blue",
          }),
      },
      { k: "dias", l: ["Días", "Days"], num: 1 },
      { k: "horas", l: ["Horas", "Hours"], num: 1 },
      { k: "justificada", l: ["Justificada", "Justified"], t: "tr" },
      { k: "motivo", l: ["Motivo", "Reason"] },
    ],
  };
}

export { installInasistenciasModulo };
