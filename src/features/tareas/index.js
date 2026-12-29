import { render } from "../../app/shell.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  addD,
  diffD,
  errMsg,
  iso,
  pd,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { closeDrawer } from "../../ui/modal.js";

/* Fechas en que cae una tarea entre a y b. La mensual conserva su día (el 31 pasa al último
   del mes corto y vuelve al 31 en el siguiente). */
function taskOcc(r, a, b) {
  const d = r.data,
    out = [];
  if (!d.fecha) return out;
  const rep = d.repetir || "Única";
  const end = d.hasta && d.hasta < b ? d.hasta : b;
  const push = (ds) => {
    if (ds >= a && ds <= b)
      out.push({
        r,
        date: ds,
        hora: d.hora || "",
        done: !!(d.done || {})[ds],
      });
  };
  if (rep === "Única") {
    push(d.fecha);
    return out;
  }
  const f = pd(d.fecha);
  if (rep === "Mensual") {
    const desde = pd(a > d.fecha ? a : d.fecha);
    let n =
      (desde.getFullYear() - f.getFullYear()) * 12 +
      desde.getMonth() -
      f.getMonth();
    for (; ; n++) {
      const x = new Date(f.getFullYear(), f.getMonth() + n + 1, 0);
      if (f.getDate() < x.getDate()) x.setDate(f.getDate());
      const ds = iso(x);
      if (ds > end) return out;
      push(ds);
    }
  }
  /* Se arranca en el rango: una tarea diaria de hace años no recorre todos sus días */
  const paso = rep === "Diaria" ? 1 : 7;
  const salto = Math.max(0, Math.ceil(diffD(d.fecha, a) / paso)) * paso;
  for (let ds = addD(d.fecha, salto); ds <= end; ds = addD(ds, paso)) push(ds);
  return out;
}

async function toggleDone(r, ds) {
  const { data, error } = await SB.rpc("tarea_hecha", {
    p_id: r.id,
    p_fecha: ds,
  });
  if (error) {
    toast(errMsg(error), 1);
    throw error;
  }
  r.data = data;
  const c = (S.cache.tareas || []).find((x) => x.id === r.id);
  if (c) c.data = data;
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installTareas() {
  /* ================= TAREAS / CALENDARIO ================= */
  MODS.tareas = {
    one: ["Tarea / evento", "Task / event"],
    sede: false,
    needStaff: true,
    fields: [
      { k: "titulo", l: ["Título", "Title"], req: 1, w: 4 },
      {
        k: "tipo",
        l: ["Tipo", "Type"],
        t: "sel",
        opts: ["Tarea", "Reunión", "Actividad"],
        def: "Tarea",
      },
      {
        k: "fecha",
        l: ["Fecha", "Date"],
        t: "date",
        req: 1,
        def: today,
        w: 1,
      },
      { k: "hora", l: ["Hora", "Time"], t: "time", w: 1 },
      { k: "horaFin", l: ["Hasta", "Until"], t: "time", w: 1 },
      {
        k: "repetir",
        l: ["Repetir", "Repeat"],
        t: "sel",
        opts: ["Única", "Diaria", "Semanal", "Mensual"],
        def: "Única",
        w: 1,
      },
      {
        k: "hasta",
        l: ["Repetir hasta", "Repeat until"],
        t: "date",
        w: 1,
        show: (d) => d.repetir && d.repetir !== "Única",
      },
      {
        k: "prioridad",
        l: ["Prioridad", "Priority"],
        t: "sel",
        opts: ["Alta", "Media", "Baja"],
        def: "Media",
        w: 1,
      },
      {
        k: "assignee",
        l: ["Asignada a", "Assigned to"],
        t: "staff",
        def: () => S.me.email,
        w: 2,
      },
      {
        k: "shared",
        l: ["Visible para todo el equipo", "Visible to whole team"],
        t: "sel",
        opts: [
          ["false", "No"],
          ["true", "Sí"],
        ],
        def: "false",
        w: 2,
      },
      { k: "lugar", l: ["Lugar / enlace", "Place / link"], w: 2 },
      { k: "desc", l: ["Detalle", "Details"], t: "textarea", w: 6 },
    ],
    detail: (rec, el) => {
      el.innerHTML = `<div class="sec"><button class="btn dark" data-dn>${ic("check", 16)} ${T("Marcar / desmarcar hecha hoy", "Toggle done today")}</button></div>`;
      $("[data-dn]", el).onclick = unaVez(async () => {
        await toggleDone(rec, today());
        closeDrawer();
        render();
      });
    },
  };
}

export { taskOcc, toggleDone, installTareas };
