import { fetchAll, load, saveRec } from "../../core/data.js";
import { EN, T } from "../../core/i18n.js";
import { lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import { $, $$, esc, num, today } from "../../core/utils.js";
import { moneyInp } from "../control/vista.js";
import { modal } from "../../ui/modal.js";

/* ================= REVCORE · línea de negocio con trazabilidad por serial ================= */
const RC_EST = [
  "Disponible",
  "Reservada",
  "Vendido",
  "Uso interno",
  "Garantía",
  "Devuelto",
  "Dado de baja",
];

const RC_COL = {
  Disponible: "green",
  Reservada: "blue",
  Vendido: "dark",
  "Uso interno": "amber",
  Garantía: "amber",
  Devuelto: "",
  "Dado de baja": "red",
};

async function rcLoad(force) {
  await load("revcore", force);
  const priv = {};
  if (lvl("revcore_priv") >= 1) {
    const rows = await fetchAll(() =>
      SB.from("records")
        .select("id,ref,data")
        .eq("module", "revcore_priv")
        .order("id"),
    );
    for (const r of rows) priv[r.ref] = r;
  }
  /* Solo al final: si la consulta falla se conservan los costos que ya se conocían */
  S.rcPriv = priv;
}

const rcArts = () =>
  (S.cache.revcore || []).filter((r) => r.data.kind !== "unit");

const rcUnits = () =>
  (S.cache.revcore || []).filter((r) => r.data.kind === "unit");

const rcArt = (id) => rcArts().find((a) => a.id === id);

const canCost = () => lvl("revcore_priv") >= 1;

const rcCost = (u) => {
  const p = S.rcPriv && S.rcPriv[u.id];
  if (p && p.data.costo != null) return num(p.data.costo);
  const a = S.rcPriv && S.rcPriv[u.ref];
  return a ? num(a.data.costo) : 0;
};

const rcValor = (v) =>
  v.valor != null ? num(v.valor) : num(v.total) - num(v.envio);

const rcUtil = (u) => {
  const v = u.data.venta || {};
  return rcValor(v) + num(v.envio) - rcCost(u) - num(v.envioCosto);
};

const rcHist = (d, ev, det, f) =>
  Object.assign({}, d, {
    hist: (d.hist || []).concat({
      f: f || today(),
      ev,
      det,
      por: S.me.email,
      at: new Date().toISOString(),
    }),
  });

const rcName = (u) => {
  const a = rcArt(u.ref);
  return a ? a.data.nombre : "";
};

function rcPrompt(title, fields, okL) {
  return new Promise((res) => {
    const h = `<form class="form">${fields.map((f) => `<div class="f ${f.w || "w6"}"><label>${esc(f.l)}</label>${f.t === "textarea" ? `<textarea data-pk="${f.k}">${esc(f.v || "")}</textarea>` : f.t === "sel" ? `<select data-pk="${f.k}">${f.o.map((o) => `<option ${o === f.v ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>` : `<input data-pk="${f.k}" type="${f.t === "date" ? "date" : "text"}" value="${esc(f.v || "")}" ${f.t === "money" ? "data-money" : ""} ${f.k === "info" ? "readonly" : ""}>`}</div>`).join("")}</form>`;
    const m = modal(title, h, {
      size: "sm",
      foot: `<button class="btn" data-n>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-y>${esc(okL || T("Guardar", "Save"))}</button>`,
      onClose: () => res(null),
    });
    moneyInp(m);
    $("[data-n]", m).onclick = () => {
      m.remove();
      res(null);
    };
    $("[data-y]", m).onclick = () => {
      const o = {};
      $$("[data-pk]", m).forEach(
        (i) =>
          (o[i.dataset.pk] = i.matches("[data-money]")
            ? num(i.value)
            : i.value.trim()),
      );
      m.remove();
      res(o);
    };
  });
}

async function rcSaveUnit(u, d) {
  const r = await saveRec("revcore", u, d, null, u.ref);
  return r;
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installRevcoreDatos() {
  Object.assign(EN, {
    "Uso interno": "Internal use",
    "Dado de baja": "Written off",
    Reservada: "Reserved",
    Vendido: "Sold",
    Devuelto: "Returned",
  });
}

export {
  RC_EST,
  RC_COL,
  rcLoad,
  rcArts,
  rcUnits,
  rcArt,
  canCost,
  rcCost,
  rcValor,
  rcUtil,
  rcHist,
  rcName,
  rcPrompt,
  rcSaveUnit,
  installRevcoreDatos,
};
