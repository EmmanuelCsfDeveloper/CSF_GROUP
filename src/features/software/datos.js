import { render } from "../../app/shell.js";
import { saveRec } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  errMsg,
  esc,
  fmtN,
  mIn,
  money,
  moneyFmt,
  norm,
  num,
  toast,
  unaVez,
} from "../../core/utils.js";
import { MODLIST } from "../usuarios/index.js";
import { CB_SRC } from "../../ui/combo.js";
import { modal } from "../../ui/modal.js";

const SW_MON = { COP: "$", USD: "US$", EUR: "€", GBP: "£" };

const swAll = () => S.cache.software || [];

const swItems = () => swAll().filter((r) => r.data.kind === "item");

const swItem = (id) => swItems().find((r) => r.id === id);

function swMov() {
  /* movimientos cronológicos y costo promedio ponderado por artículo */
  const ev = [];
  for (const r of swAll()) {
    const d = r.data;
    if (d.kind === "compra")
      (d.lineas || []).forEach((l) =>
        ev.push({
          t: "c",
          f: d.fecha,
          at: r.created_at,
          item: l.item,
          qty: num(l.qty),
          cu: num(l.costoUnit),
          r,
        }),
      );
    else if (d.kind === "venta" && !d.anulada)
      (d.lineas || []).forEach((l) =>
        ev.push({
          t: "v",
          f: d.fecha,
          at: r.created_at,
          item: l.item,
          qty: num(l.qty),
          pu: num(l.precio),
          r,
          l,
        }),
      );
    else if (d.kind === "ajuste")
      ev.push({
        t: "a",
        f: d.fecha,
        at: r.created_at,
        item: d.item,
        qty: num(d.qty),
        r,
      });
  }
  ev.sort((a, b) => String(a.f + a.at).localeCompare(String(b.f + b.at)));
  const st = {};
  for (const e of ev) {
    const s =
      st[e.item] ||
      (st[e.item] = {
        stock: 0,
        cost: 0,
        in: 0,
        out: 0,
        vend: 0,
        ult: "",
      });
    if (e.t === "c") {
      const tv = s.stock * s.cost + e.qty * e.cu;
      s.stock += e.qty;
      s.cost = s.stock > 0 ? tv / s.stock : e.cu;
      s.in += e.qty;
      s.ultC = e.f;
    } else if (e.t === "v") {
      s.stock -= e.qty;
      s.out += e.qty;
      s.vend += e.qty * e.pu;
      s.ult = e.f;
    } else {
      s.stock += e.qty;
      if (e.qty > 0 && !s.cost) s.cost = 0;
    }
  }
  return st;
}

const swCanCost = () => isSuper() || lvl("software") >= 2;

async function swItemForm(rec, cb) {
  const d = rec
    ? rec.data
    : { kind: "item", activo: "Sí", margen: 40, unidad: "Unidad" };
  const g = (k) => (($(`[data-s="${k}"]`, m) || {}).value || "").trim();
  const m = modal(
    rec ? T("Editar artículo", "Edit item") : T("Nuevo artículo", "New item"),
    `<form class="form" onsubmit="return false"><div class="f w3"><label>${T("Nombre del artículo", "Item name")} *</label><input data-s="nombre" value="${esc(d.nombre || "")}"></div><div class="f w1"><label>${T("Referencia / SKU", "Ref / SKU")}</label><input data-s="ref" value="${esc(d.ref || "")}"></div><div class="f w2"><label>${T("Marca", "Brand")}</label><input data-s="marca" value="${esc(d.marca || "")}"></div>
   <div class="f w2"><label>${T("Categoría", "Category")}</label><input data-s="categoria" list="swcats" value="${esc(d.categoria || "")}"><datalist id="swcats">${[
     ...new Set(
       swItems()
         .map((r) => r.data.categoria)
         .filter(Boolean),
     ),
   ]
     .map((c) => `<option value="${esc(c)}">`)
     .join(
       "",
     )}</datalist></div><div class="f w1"><label>${T("Unidad", "Unit")}</label><input data-s="unidad" value="${esc(d.unidad || "Unidad")}"></div><div class="f w1"><label>${T("Stock mínimo", "Min. stock")}</label><input data-s="minimo" inputmode="numeric" value="${esc(d.minimo ?? "")}"></div><div class="f w1"><label>${T("Ganancia % sobre costo", "Markup %")}</label><input data-s="margen" inputmode="decimal" value="${esc(d.margen ?? "")}"></div><div class="f w1"><label>${T("Precio de venta", "Sale price")}</label><input data-s="precio" data-money value="${mIn(d.precio)}"></div>
   <div class="f w6"><label>${T("Modelos / equipos a los que aplica", "Compatible models")}</label><input data-s="aplica" value="${esc(d.aplica || "")}" placeholder="${T("Ej: CAT 320D, Komatsu PC200, BMW GS 1250…", "e.g. CAT 320D…")}"></div><div class="f w6"><label>${T("Descripción", "Description")}</label><textarea data-s="desc">${esc(d.desc || "")}</textarea></div><div class="f w2"><label>${T("Activo", "Active")}</label><select data-s="activo">${["Sí", "No"].map((x) => `<option ${d.activo === x ? "selected" : ""}>${x}</option>`).join("")}</select></div></form>`,
    {
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${T("Guardar", "Save")}</button>`,
    },
  );
  m.addEventListener("input", (e) => {
    if (e.target.matches("[data-money]")) moneyFmt(e.target, e);
  });
  $("[data-ok]", m).onclick = unaVez(async () => {
    if (!g("nombre")) return toast(T("Escribe el nombre", "Enter the name"), 1);
    const nd = Object.assign({}, d, {
      kind: "item",
      nombre: g("nombre"),
      ref: g("ref"),
      marca: g("marca"),
      categoria: g("categoria"),
      unidad: g("unidad"),
      minimo: num(g("minimo")),
      margen: num(g("margen")),
      precio: num(g("precio")),
      aplica: g("aplica"),
      desc: g("desc"),
      activo: g("activo"),
    });
    if (rec && num(rec.data.precio) !== nd.precio)
      nd.precios = (d.precios || []).concat({
        at: new Date().toISOString(),
        por: S.me.email,
        de: num(rec.data.precio),
        a: nd.precio,
        motivo: T("Edición del artículo", "Item edit"),
      });
    try {
      const row = await saveRec("software", rec, nd, null, nd.ref || null);
      m.remove();
      toast(T("Artículo guardado", "Saved"));
      if (cb) cb(row);
      else render();
    } catch (err) {
      toast(errMsg(err), 1);
    }
  });
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installSoftwareDatos() {
  /* ======================================================================
   CSF SOFTWARE · inventario, compras con TRM, ventas y clientes
   ====================================================================== */
  MODLIST.push([
    "software",
    ["CSF Software (inventario, compras y ventas)", "CSF Software"],
  ]);

  MODS.software = {
    one: ["Registro de CSF Software", "CSF Software record"],
    fields: [{ k: "nombre", l: ["Nombre", "Name"] }],
    cols: [],
  };

  CB_SRC.swItems = () => {
    const st = swMov();
    return swItems()
      .filter((r) => r.data.activo !== "No")
      .map((r) => {
        const d = r.data,
          s = st[r.id] || { stock: 0 };
        return [
          r.id,
          `${d.nombre}${d.ref ? " · " + d.ref : ""}${d.marca ? " · " + d.marca : ""} — ${T("disp.", "avail.")} ${fmtN(s.stock)}${num(d.precio) ? " · " + money(d.precio) : ""}`,
          norm([d.nombre, d.ref, d.marca, d.categoria, d.aplica].join(" ")),
        ];
      });
  };
}

export {
  SW_MON,
  swAll,
  swItems,
  swItem,
  swMov,
  swCanCost,
  swItemForm,
  installSoftwareDatos,
};
