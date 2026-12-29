import { render } from "../../app/shell.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  $$,
  errMsg,
  esc,
  fd,
  norm,
  num,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { rcArt, rcHist, rcLoad, rcSaveUnit, rcUnits } from "./datos.js";
import { rcLoc } from "./traslados.js";
import { modal } from "../../ui/modal.js";

/* ===== Revcore: corregir unidades disponibles ===== */
async function rcFixStock(artId, locSel) {
  if (!isSuper()) return;
  await rcLoad(true);
  const a = rcArt(artId);
  if (!a) return;
  const loc = locSel || (S.params.rc2 || {}).loc || "MED";
  const avail = rcUnits()
    .filter(
      (u) =>
        u.ref === a.id && u.data.estado === "Disponible" && rcLoc(u) === loc,
    )
    .sort(
      (x, y) =>
        String(y.data.fIngreso || "").localeCompare(
          String(x.data.fIngreso || ""),
        ) ||
        String(y.data.serial).localeCompare(String(x.data.serial), "es", {
          numeric: true,
        }),
    );
  const h = `<div class="notice blue">${ic("info")}<div>${T("En Revcore cada unidad tiene su serial. Si la cantidad real es mayor, se crean las unidades que faltan; si es menor, eliges cuáles se dan de baja. Todo queda en la trazabilidad de cada unidad.", "In Revcore each unit has its own serial. If the real quantity is higher, missing units are created; if lower, you pick which ones are written off. Everything stays in each unit’s traceability.")}</div></div>
  <form class="form"><div class="f w4"><label>${T("Artículo", "Item")}</label><input readonly value="${esc(a.data.nombre)}"></div><div class="f w2"><label>${T("Sede", "Location")}</label><select data-fl><option value="MED" ${loc === "MED" ? "selected" : ""}>Medellín</option><option value="BOG" ${loc === "BOG" ? "selected" : ""}>Bogotá</option></select></div><div class="f w2"><label>${T("Disponibles hoy", "Available now")}: <b>${avail.length}</b></label><input data-nq inputmode="numeric" value="${avail.length}" style="font-size:18px;font-weight:700"></div>
  <div class="f w6" data-more></div><div class="f w6"><label>${T("Motivo de la corrección", "Reason")} <span class="req">*</span></label><input data-rs placeholder="${T("Ej. Unidad registrada dos veces, conteo físico…", "e.g. Unit recorded twice, physical count…")}"></div></form>`;
  const m = modal(
    T("Corregir existencia · Revcore", "Fix stock · Revcore"),
    h,
    {
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${ic("check", 16)} ${T("Guardar", "Save")}</button>`,
    },
  );
  const more = $("[data-more]", m);
  $("[data-fl]", m).onchange = (e) => {
    m.remove();
    rcFixStock(artId, e.target.value);
  };
  const upd = () => {
    const n = num($("[data-nq]", m).value),
      d = n - avail.length;
    if (d > 0)
      more.innerHTML = `<label>${T(`Se crearán ${d} unidad(es). Escribe sus seriales (uno por línea, con la clave al lado si tiene) o déjalo vacío para asignar códigos internos.`, `${d} unit(s) will be created. Enter serials (one per line, key next to it) or leave empty for internal codes.`)}</label><textarea data-ser style="min-height:80px"></textarea>`;
    else if (d < 0)
      more.innerHTML = `<label>${T(`Elige las ${-d} unidad(es) que se dan de baja`, `Pick the ${-d} unit(s) to write off`)}</label><div style="max-height:220px;overflow:auto;border:1px solid var(--line);border-radius:6px;padding:6px 10px">${avail.map((u, i) => `<label class="chk" style="display:flex;padding:4px 0"><input type="checkbox" data-bu="${u.id}" ${i < -d ? "checked" : ""}> <b>${esc(u.data.serial)}</b>${u.data.clave ? ` <span class="muted small">· ${T("clave", "key")} ${esc(u.data.clave)}</span>` : ""} <span class="muted small">· ${fd(u.data.fIngreso)}</span></label>`).join("")}</div>`;
    else more.innerHTML = "";
  };
  $("[data-nq]", m).addEventListener("input", upd);
  upd();
  $("[data-ok]", m).onclick = unaVez(async () => {
    const rs = $("[data-rs]", m).value.trim();
    if (!rs)
      return toast(
        T("Escribe el motivo de la corrección", "Enter the reason"),
        1,
      );
    const n = num($("[data-nq]", m).value),
      d = n - avail.length;
    if (n < 0)
      return toast(
        T("La cantidad no puede ser negativa", "Quantity cannot be negative"),
        1,
      );
    if (!d) return m.remove();
    const btn = $("[data-ok]", m);
    btn.disabled = true;
    try {
      if (d < 0) {
        const ids = $$("[data-bu]:checked", m).map((x) => x.dataset.bu);
        if (ids.length !== -d) {
          btn.disabled = false;
          return toast(
            T(
              `Marca exactamente ${-d} unidad(es)`,
              `Select exactly ${-d} unit(s)`,
            ),
            1,
          );
        }
        for (const id of ids) {
          const u = rcUnits().find((x) => x.id === id);
          let nd = Object.assign({}, u.data, { estado: "Dado de baja" });
          nd = rcHist(
            nd,
            "Dado de baja",
            T("Corrección de existencia: ", "Stock correction: ") + rs,
          );
          await rcSaveUnit(u, nd);
        }
      } else {
        const lines = ($("[data-ser]", m) || { value: "" }).value
          .split("\n")
          .map((x) => x.trim())
          .filter(Boolean)
          .map((l) => {
            const p = l.split(/[\s,;\t]+/);
            return { serial: p[0], clave: p.slice(1).join(" ") };
          });
        const exist = new Set(
          rcUnits().map((u) => String(u.data.serial).toUpperCase()),
        );
        const dup = lines.filter((x) => exist.has(x.serial.toUpperCase()));
        if (dup.length) {
          btn.disabled = false;
          return toast(
            T("Seriales ya existentes: ", "Existing serials: ") +
              dup.map((x) => x.serial).join(", "),
            1,
          );
        }
        const pre = (
          a.data.sku ||
          "RC-" +
            norm(a.data.nombre)
              .replace(/[^a-z0-9]+/g, " ")
              .trim()
              .split(" ")
              .map((w) => w.slice(0, 3))
              .join("")
              .slice(0, 8)
        ).toUpperCase();
        let mx = 0;
        for (const u of rcUnits()) {
          const mm = String(u.data.serial)
            .toUpperCase()
            .match(new RegExp("^" + pre.replace(/-/g, "\\-") + "-(\\d+)$"));
          if (mm) mx = Math.max(mx, +mm[1]);
        }
        const list = [];
        for (let i = 0; i < d; i++)
          list.push(
            lines[i] || {
              serial: `${pre}-${String(++mx).padStart(3, "0")}`,
              clave: "",
              sin: true,
            },
          );
        const rows = list.map((x) => ({
          module: "revcore",
          ref: a.id,
          data: Object.assign(
            {
              kind: "unit",
              loc,
              serial: x.serial,
              estado: "Disponible",
              fIngreso: today(),
              hist: [
                {
                  f: today(),
                  ev: "Ingreso",
                  det:
                    T("Corrección de existencia: ", "Stock correction: ") + rs,
                  por: S.me.email,
                  at: new Date().toISOString(),
                },
              ],
            },
            x.clave ? { clave: x.clave } : {},
            x.sin ? { sinSerial: true } : {},
          ),
        }));
        const { data, error } = await SB.from("records").insert(rows).select();
        if (error) throw error;
        S.cache.revcore = (S.cache.revcore || []).concat(data);
      }
      m.remove();
      toast(T("Existencia corregida", "Stock corrected"));
      render();
    } catch (e) {
      btn.disabled = false;
      toast(errMsg(e), 1);
    }
  });
}

export { rcFixStock };
