import { load, saveRec, setSaveRec, staffName } from "../core/data.js";
import { T } from "../core/i18n.js";
import { MODS } from "../core/registro.js";
import { S } from "../core/state.js";
import { SB } from "../core/supabase.js";
import { esc, fd, fdt, money, norm } from "../core/utils.js";
import { ingTot } from "../features/ingresos/caja-menor.js";
import { confirmBox } from "../ui/modal.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installAppConflictosEdicion() {
  /* Aviso si otro usuario modificó el mismo registro mientras lo editabas */
  (function () {
    const _save = saveRec;
    setSaveRec(async (mod, rec, data, sede, ref) => {
      if (rec && rec.id && rec.updated_at && !saveRec._skip) {
        try {
          const { data: cur, error } = await SB.from("records")
            .select("updated_at,updated_by,data")
            .eq("id", rec.id)
            .maybeSingle();
          if (error) throw error;
          if (!cur) {
            throw Object.assign(
              new Error(
                T(
                  "Este registro fue eliminado por otro usuario.",
                  "This record was deleted by another user.",
                ),
              ),
              { code: "gone" },
            );
          }
          if (
            cur.updated_at !== rec.updated_at &&
            cur.updated_by &&
            cur.updated_by !== S.me.email
          ) {
            const ok = await confirmBox(
              T(
                `<b>${esc(staffName(cur.updated_by))}</b> modificó este registro hace un momento, mientras lo tenías abierto.<br><br>¿Guardar de todas formas tus cambios? (Se reemplazarán los de esa persona en los campos que editaste.)`,
                `${esc(staffName(cur.updated_by))} changed this record meanwhile. Save anyway?`,
              ),
            );
            if (!ok) {
              if (S.cache[mod]) {
                const i = S.cache[mod].findIndex((x) => x.id === rec.id);
                if (i >= 0)
                  S.cache[mod][i] = Object.assign({}, S.cache[mod][i], {
                    data: cur.data,
                    updated_at: cur.updated_at,
                    updated_by: cur.updated_by,
                  });
              }
              throw Object.assign(
                new Error(
                  T(
                    "Guardado cancelado. Abre de nuevo el registro para ver la versión actual.",
                    "Save cancelled. Reopen to see the latest version.",
                  ),
                ),
                { code: "cancel" },
              );
            }
          }
        } catch (e) {
          if (e && (e.code === "cancel" || e.code === "gone")) throw e;
        }
      }
      return _save(mod, rec, data, sede, ref);
    });
  })();

  (function () {
    const M = MODS.ingresos;
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      if (!rec && !(ctx && ctx.bulk)) {
        const all = await load("ingresos", true);
        const gen = ["", "CLIENTE", "CLIENTE FINAL"].includes(
          String(d.cliente || "")
            .trim()
            .toUpperCase(),
        );
        const tot = ingTot(d);
        const ret = /^ret-?\d+/i.test(String(d.idVenta || ""))
          ? norm(d.idVenta)
          : "";
        const dup = all.filter((r) => {
          const x = r.data;
          if (x.fecha !== d.fecha || Math.round(ingTot(x)) !== Math.round(tot))
            return false;
          if (ret) return norm(x.idVenta || "") === ret;
          if (gen) return false;
          return (
            norm(x.cliente || "") === norm(d.cliente || "") &&
            x.concepto === d.concepto &&
            norm(x.placa || "") === norm(d.placa || "")
          );
        });
        if (dup.length) {
          const r = dup[0];
          if (
            !(await confirmBox(
              T(
                `Este ingreso parece <b>ya registrado</b>: ${esc(r.data.cliente || "")} · ${fd(r.data.fecha)} · ${money(ingTot(r.data))}${r.data.idVenta ? " · " + esc(r.data.idVenta) : ""}, registrado por <b>${esc(staffName(r.created_by))}</b> el ${fdt(r.created_at)}.<br><br>¿Es un ingreso diferente y quieres registrarlo de todas formas?`,
                `This income seems already recorded. Record anyway?`,
              ),
            ))
          )
            return false;
        }
      }
      return ob ? ob(d, rec, ctx) : d;
    };
  })();
}

export { installAppConflictosEdicion };
