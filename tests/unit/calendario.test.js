import { describe, expect, it, vi } from "vitest";
import {
  horasDe,
  mover,
  rango,
  tareasEntre,
  vencimientosEntre,
} from "../../src/features/tareas/agenda.js";
import { taskOcc } from "../../src/features/tareas/index.js";

const R = (data) => ({ id: "1", data: { titulo: "T", ...data } });
const fechas = (d, a, b) => taskOcc(R(d), a, b).map((o) => o.date);

describe("repeticiones", () => {
  it("la mensual del 31 cae el último día de los meses cortos y vuelve al 31", () => {
    expect(
      fechas(
        { fecha: "2026-01-31", repetir: "Mensual" },
        "2026-01-01",
        "2026-05-31",
      ),
    ).toEqual([
      "2026-01-31",
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
      "2026-05-31",
    ]);
  });
  it("una tarea diaria de hace años sigue saliendo", () => {
    expect(
      fechas(
        { fecha: "2020-01-01", repetir: "Diaria" },
        "2026-06-16",
        "2026-06-17",
      ),
    ).toEqual(["2026-06-16", "2026-06-17"]);
  });
  it("la semanal conserva el día, respeta 'hasta' y no sale antes de empezar", () => {
    const d = { fecha: "2026-06-03", repetir: "Semanal", hasta: "2026-06-20" };
    expect(fechas(d, "2026-05-01", "2026-07-31")).toEqual([
      "2026-06-03",
      "2026-06-10",
      "2026-06-17",
    ]);
    expect(fechas(d, "2026-06-04", "2026-06-10")).toEqual(["2026-06-10"]);
  });
  it("la mensual no sale fuera del rango ni antes de empezar", () => {
    const d = { fecha: "2026-06-15", repetir: "Mensual" };
    expect(fechas(d, "2026-01-01", "2026-06-14")).toEqual([]);
    expect(fechas(d, "2026-07-16", "2026-08-20")).toEqual(["2026-08-15"]);
  });
  it("marca hecha solo la fecha marcada", () => {
    const o = taskOcc(
      R({
        fecha: "2026-06-01",
        repetir: "Diaria",
        done: { "2026-06-02": true },
      }),
      "2026-06-01",
      "2026-06-02",
    );
    expect(o.map((x) => x.done)).toEqual([false, true]);
  });
});

describe("calendario", () => {
  it("el mes trae solo las semanas que toca, de lunes a domingo", () => {
    expect(rango("mes", "2026-06-17")).toEqual(["2026-06-01", "2026-07-05"]);
    expect(rango("mes", "2027-02-10")).toEqual(["2027-02-01", "2027-02-28"]);
    expect(rango("semana", "2026-06-21")).toEqual(["2026-06-15", "2026-06-21"]);
  });
  it("al cambiar de mes elige el día 1, u hoy si cae en él", () => {
    expect(mover("mes", "2026-01-31", 1, "2026-06-17")).toBe("2026-02-01");
    expect(mover("mes", "2026-05-01", 1, "2026-06-17")).toBe("2026-06-17");
    expect(mover("semana", "2026-06-17", -1, "2026-06-17")).toBe("2026-06-10");
  });
  it("filtra por persona, también en tareas de grupo, y ordena por hora", () => {
    const L = [
      R({ fecha: "2026-06-17", hora: "15:30", assignee: "ana@x.co" }),
      R({
        fecha: "2026-06-17",
        hora: "08:00",
        assignees: ["Ana@x.co", "luis@x.co"],
      }),
      R({ fecha: "2026-06-17", assignee: "luis@x.co" }),
    ];
    const de = tareasEntre(L, "2026-06-17", "2026-06-17", "ana@x.co");
    expect(de.map((o) => o.hora)).toEqual(["08:00", "15:30"]);
    expect(horasDe(tareasEntre(L, "2026-06-17", "2026-06-17", ""))).toEqual([
      "",
      "08",
      "15",
    ]);
  });
  it("no repite el papel de una moto que ya es alerta", () => {
    const abrir = vi.fn();
    const V = vencimientosEntre(
      [
        { key: "soat:AAA11A:2026-06-20", due: "2026-06-20", sev: "med" },
        { key: "task:1:2026-06-20", due: "2026-06-20", sev: "low" },
      ],
      [
        { data: { placa: "AAA11A", soat: "2026-06-20", tecno: "2026-06-25" } },
        { data: { placa: "BBB22B", soat: "2026-09-01" } },
      ],
      "2026-06-01",
      "2026-06-30",
      abrir,
    );
    expect(V.map((x) => x.key)).toEqual([
      "soat:AAA11A:2026-06-20",
      "tecno:AAA11A:2026-06-25",
    ]);
    V[1].go();
    expect(abrir).toHaveBeenCalledOnce();
  });
});
