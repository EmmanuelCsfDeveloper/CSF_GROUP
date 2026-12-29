import { motoBy, saveRec, staffName } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import { errMsg, esc, num, today } from "../../core/utils.js";
import { setMotoEstado } from "../../domain/estados.js";
import { sumL } from "../../domain/pagos.js";
import {
  canEditLocked,
  invLoad,
  invProd,
  invProdOpts,
  reconcileLines,
  voidMv,
} from "../inventario/datos.js";
import { confirmBox } from "../../ui/modal.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installTallerModulo() {
  MODS.taller = {
    one: ["Servicio de taller interno", "Internal shop service"],
    superEdit: true,
    needMotos: true,
    monthKey: "fecha",
    sort: "fecha",
    formSize: "lg",
    ref: (d) => d.placa,
    anyUpload: true,
    fields: [
      {
        k: "fecha",
        l: ["Fecha", "Date"],
        t: "date",
        req: 1,
        def: today,
        w: 1,
      },
      {
        k: "placa",
        l: ["Placa", "Plate"],
        t: "placa",
        req: 1,
        w: 1,
        bySede: 1,
      },
      {
        k: "hIni",
        l: ["Hora inicio", "Start time"],
        t: "time",
        req: 1,
        w: 1,
      },
      { k: "hFin", l: ["Hora fin", "End time"], t: "time", w: 1 },
      { k: "km", l: ["Kilometraje", "Mileage"], t: "num", w: 1 },
      {
        k: "tipo",
        l: ["Tipo de servicio", "Service type"],
        t: "sel",
        req: 1,
        opts: [
          "Mantenimiento preventivo",
          "Mantenimiento correctivo",
          "Cambio de aceite",
          "Llantas",
          "Frenos",
          "Eléctrico",
          "Diagnóstico",
          "Alistamiento",
          "Instalación",
          "Otro",
        ],
        w: 1,
      },
      {
        k: "labor",
        l: ["Labor realizada (detalle)", "Work performed (detail)"],
        t: "textarea",
        req: 1,
        w: 6,
      },
      {
        k: "repuestos",
        l: [
          "Repuestos e insumos del inventario",
          "Parts & supplies from inventory",
        ],
        t: "list",
        cols: [
          {
            k: "prod",
            l: ["Artículo", "Item"],
            t: "sel",
            opts: () => invProdOpts("consumo"),
            lock: 1,
          },
          {
            k: "qty",
            l: ["Cantidad", "Qty"],
            t: "num",
            w: "90px",
            lock: 1,
          },
        ],
        addL: ["Agregar repuesto", "Add part"],
      },
      {
        k: "externos",
        l: ["Otros insumos / repuestos externos", "Other parts / supplies"],
        t: "list",
        cols: [
          { k: "desc", l: ["Descripción", "Description"] },
          { k: "cant", l: ["Cant.", "Qty"], t: "num", w: "80px" },
          { k: "valor", l: ["Valor", "Amount"], t: "money", w: "150px" },
        ],
        total: (r) => sumL(r),
      },
      {
        k: "estadoFinal",
        l: ["Estado al terminar", "Status when finished"],
        t: "sel",
        opts: [
          "Lista",
          "En proceso",
          "Requiere repuesto",
          "Requiere taller externo",
        ],
        def: "Lista",
        w: 2,
      },
      {
        k: "proximo",
        l: ["Próximo servicio (km o fecha)", "Next service"],
        w: 2,
      },
      { k: "obs", l: ["Observaciones", "Notes"], t: "textarea", w: 6 },
    ],
    prepare: async () => {
      await invLoad();
    },
    cols: [
      { k: "fecha", l: ["Fecha", "Date"], t: "date", nw: 1 },
      {
        k: "hIni",
        l: ["Horario", "Time"],
        f: (r, d) => esc((d.hIni || "") + (d.hFin ? "–" + d.hFin : "")),
      },
      { k: "placa", l: ["Placa", "Plate"], t: "placa" },
      { k: "tipo", l: ["Servicio", "Service"], t: "tr" },
      {
        k: "labor",
        l: ["Labor", "Work"],
        f: (r, d) => esc(String(d.labor || "").slice(0, 80)),
      },
      {
        k: "rep",
        l: ["Repuestos", "Parts"],
        num: 1,
        f: (r, d) => (d.repuestos || []).length || "",
      },
      {
        k: "created_by",
        l: ["Mecánico", "Mechanic"],
        f: (r) => esc(staffName(r.created_by)),
      },
      { k: "estadoFinal", l: ["Estado", "Status"], t: "tr" },
    ],
    beforeSave: async (d, rec, { sede, modal }) => {
      if (rec && canEditLocked()) {
        await reconcileLines(rec.data.repuestos, d.repuestos, {
          sedeChanged: rec.sede !== sede || rec.data.placa !== d.placa,
          reason:
            T("Edición de servicio de taller por ", "Shop service edited by ") +
            S.me.email,
        });
      }
      const lines = d.repuestos || [];
      const m = motoBy(d.placa);
      /* Los repuestos se descuentan antes de guardar el servicio. Si algo falla (por ejemplo, el
         segundo no tiene existencia), lo ya descontado se devuelve; y si no se pudo devolver, se
         reutiliza al reintentar. Así nunca se descuenta dos veces. */
      const hechos = modal ? (modal._mvHechos = modal._mvHechos || []) : [];
      const devolver = async (hs) => {
        for (const h of hs) {
          try {
            await voidMv(
              h.id,
              T("Servicio de taller no guardado", "Shop service not saved"),
            );
            hechos.splice(hechos.indexOf(h), 1);
          } catch (e) {
            console.warn(e);
          }
        }
      };
      if (modal) modal._deshacer = () => devolver(hechos.slice());
      const clave = (ln) =>
        JSON.stringify([ln.prod, num(ln.qty), sede, d.placa]);
      const sobran = hechos.slice();
      for (const ln of lines) {
        if (ln._lock || !ln.prod || !num(ln.qty)) continue;
        const i = sobran.findIndex((h) => h.clave === clave(ln));
        if (i < 0) continue;
        ln.mv = sobran.splice(i, 1)[0].id;
        ln._lock = true;
        ln.desc = invProd(ln.prod)?.desc || "";
      }
      await devolver(sobran);
      for (const ln of lines) {
        if (ln._lock || !ln.prod || !num(ln.qty)) continue;
        const { data: mv, error } = await SB.from("movements")
          .insert({
            type: "consumo",
            product_id: ln.prod,
            loc: sede,
            qty: num(ln.qty),
            data: {
              bike: m ? m.marca + " " + m.modelo : d.placa,
              plate: d.placa,
              note:
                T("Taller interno", "Internal shop") + ": " + (d.tipo || ""),
              source: "taller",
            },
          })
          .select()
          .single();
        if (error) {
          await devolver(hechos.slice());
          if (S.inv) S.inv.stale = true;
          throw errMsg(error) + " · " + (invProd(ln.prod)?.desc || "");
        }
        hechos.push({ id: mv.id, clave: clave(ln) });
        ln.mv = mv.id;
        ln._lock = true;
        ln.desc = invProd(ln.prod)?.desc || "";
      }
      if (S.inv) S.inv.stale = true;
      return d;
    },
    afterSave: async (row, prev, d) => {
      const c = d.controlId
        ? (S.cache.control || []).find((x) => x.id === d.controlId)
        : null;
      if (c && c.data.estado !== "Culminada") {
        let closed = false;
        if (
          d.estadoFinal === "Lista" &&
          lvl("control") >= 2 &&
          (await confirmBox(
            T(
              `El avance quedó con estado <b>Lista</b>. ¿Culminar ahora la intervención de <b>${esc(d.placa)}</b>?<br><br><span class="small muted">Si eliges Cancelar, la moto sigue en <b>En intervención</b> con todo lo registrado y se culmina después con el botón Culminar.</span>`,
              `Complete this job now?`,
            ),
          ))
        ) {
          await saveRec(
            "control",
            c,
            Object.assign({}, c.data, {
              estado: "Culminada",
              fRetorno: today(),
            }),
            c.sede,
            c.ref,
          );
          closed = true;
        } else if (
          lvl("control") >= 2 &&
          ["Pendiente por enviar", "Cita programada"].includes(c.data.estado)
        ) {
          await saveRec(
            "control",
            c,
            Object.assign({}, c.data, { estado: "En taller" }),
            c.sede,
            c.ref,
          ).catch(() => {});
        }
        if (closed) {
          const m = motoBy(d.placa);
          if (m && m.estado === "En taller")
            await setMotoEstado(d.placa, "Disponible");
        } else await setMotoEstado(d.placa, "En taller");
        return;
      }
      if (c) return;
      if (d.estadoFinal === "Lista") {
        const m = motoBy(d.placa);
        if (m && m.estado === "En taller")
          await setMotoEstado(d.placa, "Disponible");
      } else if (d.estadoFinal) await setMotoEstado(d.placa, "En taller");
    },
  };
}

export { installTallerModulo };
