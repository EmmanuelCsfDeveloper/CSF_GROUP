import { staffName } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { esc, fd, fdt, fmtN, num, today } from "../../core/utils.js";

/* registro abierto de una atención */
function talOpenRec(c) {
  const L = (S.cache.taller || []).filter((t) => t.data.controlId === c.id);
  const L2 = L.length
    ? L
    : (S.cache.taller || []).filter(
        (t) =>
          !t.data.controlId &&
          t.data.placa === c.data.placa &&
          t.data.fecha >= (c.data.fRegistro || ""),
      );
  return (
    L2.sort(
      (a, b) =>
        String(b.data.fUlt || b.data.fecha).localeCompare(
          String(a.data.fUlt || a.data.fecha),
        ) ||
        String(b.updated_at || b.created_at).localeCompare(
          String(a.updated_at || a.created_at),
        ),
    )[0] || null
  );
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installTallerRetomar() {
  /* ===================== TALLER: retomar intervención sin perder lo guardado ===================== */
  (function () {
    const Tl = MODS.taller;
    const li = Tl.fields.findIndex((f) => f.k === "labor");
    if (li >= 0 && !Tl.fields.find((f) => f.k === "avanceNuevo")) {
      Tl.fields.splice(li + 1, 0, {
        k: "avanceNuevo",
        l: [
          "Avance de hoy (se agrega al detalle sin borrar lo anterior)",
          "Today's progress (appended)",
        ],
        t: "textarea",
        w: 6,
        show: (d) => !!d._resume,
        hint: [
          "Escribe aquí lo que hiciste en esta sesión; queda con fecha, hora y tu nombre",
          "Written with date, time and your name",
        ],
      });
    }
    const ob = Tl.beforeSave;
    Tl.beforeSave = async (d, rec, ctx) => {
      const nuevo = String(d.avanceNuevo || "").trim();
      const resume = !!d._resume;
      delete d._resume;
      delete d.avanceNuevo;
      if (rec) {
        const now = new Date();
        const stamp = `${fd(today())} ${now.toTimeString().slice(0, 5)} · ${staffName(S.me.email)}`;
        d.avances = (rec.data.avances || []).slice();
        if (!d.avances.length && rec.data.labor)
          d.avances.push({
            at: rec.created_at,
            fecha: rec.data.fecha,
            por: rec.created_by,
            texto: rec.data.labor,
            estadoFinal: rec.data.estadoFinal,
            ini: 1,
          });
        if (nuevo) {
          d.labor = [String(d.labor || "").trim(), `— ${stamp}\n${nuevo}`]
            .filter(Boolean)
            .join("\n\n");
          d.avances.push({
            at: now.toISOString(),
            fecha: today(),
            por: S.me.email,
            texto: nuevo,
            estadoFinal: d.estadoFinal,
            km: num(d.km) || undefined,
          });
        } else if (
          String(d.labor || "") !== String(rec.data.labor || "") ||
          d.estadoFinal !== rec.data.estadoFinal ||
          JSON.stringify(d.repuestos || []) !==
            JSON.stringify(rec.data.repuestos || [])
        )
          d.avances.push({
            at: now.toISOString(),
            fecha: today(),
            por: S.me.email,
            texto: T("Actualización del registro", "Record updated"),
            estadoFinal: d.estadoFinal,
            km: num(d.km) || undefined,
          });
        d.fUlt = today();
      }
      return ob ? ob(d, rec, ctx) : d;
    };
    const od = Tl.detail;
    Tl.detail = async (rec, el, d, top) => {
      if (od) await od(rec, el, d, top);
      const L = (d.avances || []).slice().reverse();
      if (!L.length) return;
      const b = document.createElement("div");
      b.className = "sec";
      b.innerHTML = `<h3>${T("Avances de la intervención", "Work progress")} (${L.length})</h3>${L.map((a) => `<div style="padding:7px 0;border-bottom:1px solid #f0f0f0"><div class="small"><b>${fd(a.fecha)}</b> · ${fdt(a.at)} · ${esc(staffName(a.por))}${a.estadoFinal ? ` <span class="pill ${a.estadoFinal === "Lista" ? "green" : "amber"}">${esc(tr(a.estadoFinal))}</span>` : ""}${a.km ? ` · ${fmtN(a.km)} km` : ""}${a.ini ? ` <span class="pill">${T("Inicio", "Start")}</span>` : ""}</div><div style="white-space:pre-wrap;font-size:13px">${esc(a.texto || "")}</div></div>`).join("")}`;
      el.appendChild(b);
    };
  })();
}

export { talOpenRec, installTallerRetomar };
