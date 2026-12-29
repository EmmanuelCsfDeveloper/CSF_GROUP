import { MODS } from "../../core/registro.js";
import { $, mIn, money, num, r2 } from "../../core/utils.js";

/* ===== IVA en registros de valores (desde esta versión) ===== */
const ivaBase = (total, pct) => {
  const p = num(pct);
  return p ? r2(num(total) / (1 + p / 100)) : r2(total);
};

function addIvaIncluido(mod, key, opts) {
  const M = MODS[mod];
  if (!M) return;
  const i = M.fields.findIndex((f) => f.k === key);
  if (i < 0) return;
  const o = opts || {};
  M.fields.splice(
    i + 1,
    0,
    {
      k: "ivaPct",
      l: ["IVA % incluido (si aplica)", "VAT % included (if any)"],
      t: "num",
      w: 1,
      hint: [
        "Déjalo vacío o en 0 si no aplica IVA",
        "Leave empty or 0 if no VAT",
      ],
      show: o.show,
    },
    {
      k: "_ivaDet",
      l: ["Base sin IVA / IVA", "Pre-VAT base / VAT"],
      t: "calc",
      calc: (d) =>
        num(d.ivaPct) && num(d[key])
          ? `${money(ivaBase(d[key], d.ivaPct))} + IVA ${money(r2(num(d[key]) - ivaBase(d[key], d.ivaPct)))}`
          : "",
      fmt: (v) => v || "—",
      w: 2,
      show: o.show,
    },
  );
  const ob = M.beforeSave;
  M.beforeSave = async (d, rec, ctx) => {
    delete d._ivaDet;
    if (num(d.ivaPct) && num(d[key])) {
      d.baseSinIva = ivaBase(d[key], d.ivaPct);
      d.valorIva = r2(num(d[key]) - d.baseSinIva);
    } else {
      delete d.baseSinIva;
      delete d.valorIva;
    }
    return ob ? ob(d, rec, ctx) : d;
  };
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installIngresosIva() {
  (function () {
    /* Gastos: valor sin IVA, % de IVA y valor con IVA se calculan entre sí */
    const G = MODS.gastos;
    const i = G.fields.findIndex((f) => f.k === "sinIva");
    if (i >= 0 && !G.fields.find((f) => f.k === "ivaPct"))
      G.fields.splice(i + 1, 0, {
        k: "ivaPct",
        l: ["IVA %", "VAT %"],
        t: "num",
        w: 1,
        hint: ["19, 5, 0… según la factura", "19, 5, 0… per invoice"],
      });
    const oc = G.onChange;
    G.onChange = (d, form, ctx) => {
      if (oc) oc(d, form, ctx);
      if (!form.dataset.ivaw) {
        form.dataset.ivaw = 1;
        form.addEventListener("input", (e) => {
          const k = e.target.dataset && e.target.dataset.k;
          if (!["sinIva", "conIva", "ivaPct"].includes(k)) return;
          const sI = $('[data-k="sinIva"]', form),
            cI = $('[data-k="conIva"]', form),
            pI = $('[data-k="ivaPct"]', form);
          if (!sI || !cI || !pI) return;
          const p = pI.value.trim();
          if (p === "") return;
          const pc = num(p);
          if (k === "sinIva" || k === "ivaPct") {
            if (sI.value.trim() !== "") {
              cI.value = mIn(r2(num(sI.value) * (1 + pc / 100)));
              cI.style.background = "#fff8e1";
            } else if (cI.value.trim() !== "") {
              sI.value = mIn(ivaBase(cI.value, pc));
              sI.style.background = "#fff8e1";
            }
          } else if (k === "conIva") {
            sI.value = mIn(ivaBase(cI.value, pc));
            sI.style.background = "#fff8e1";
          }
          setTimeout(
            () => form.dispatchEvent(new Event("change", { bubbles: true })),
            0,
          );
        });
      }
    };
    addIvaIncluido("caja", "valor");
    addIvaIncluido("inversiones", "valor");
    addIvaIncluido("pagos", "valor");
    addIvaIncluido("compras", "precioCsf");
    const iv =
      MODS.inversiones && MODS.inversiones.fields.find((f) => f.k === "valor");
    if (iv) iv.l = ["Valor cotizado (total)", "Quoted amount (total)"];
  })();
}

export { ivaBase, addIvaIncluido, installIngresosIva };
