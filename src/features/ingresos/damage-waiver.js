import { T } from "../../core/i18n.js";
import { MODS } from "../../core/registro.js";
import { fmtN, money, num, r2 } from "../../core/utils.js";
import { adicLines } from "./conceptos-multiples.js";

/* ===================== DAMAGE WAIVER (opcional, 15 % sobre la tarifa de alquiler antes de IVA) ===================== */
const DW_PCT = 15;

const ingTC = (d) => {
  const tc = num(d.totalCobrado),
    a =
      typeof adicLines === "function"
        ? adicLines(d).reduce((s, x) => s + x.total, 0)
        : 0;
  return tc ? r2(Math.max(0, tc - a)) : 0;
};

const dwBase = (d) =>
  d.cobro === "total"
    ? r2(ingTC(d) / (1 + num(d.ivaPct) / 100))
    : r2(num(d.cantidad || 1) * num(d.precio));

const dwVal = (d) =>
  d.concepto === "Alquiler" && d.dw === "Sí"
    ? r2((dwBase(d) * num(d.dwPct || DW_PCT)) / 100)
    : 0;

const dwOf = (d) =>
  num(d.dwValor) > 0
    ? {
        v: num(d.dwValor),
        iva: r2((num(d.dwValor) * num(d.ivaPct)) / 100),
        t: r2(num(d.dwValor) * (1 + num(d.ivaPct) / 100)),
      }
    : { v: 0, iva: 0, t: 0 };

function dwCard(rows) {
  const alq = rows.filter((r) => r.data.concepto === "Alquiler");
  const w = alq.filter((r) => num(r.data.dwValor) > 0);
  const sv = w.reduce((s, r) => s + dwOf(r.data).v, 0),
    st = w.reduce((s, r) => s + dwOf(r.data).t, 0);
  const pct = alq.length ? Math.round((w.length / alq.length) * 1000) / 10 : 0;
  return `<div class="card pad" style="margin-bottom:10px;border-left:4px solid #2f6fdb"><div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px"><div><h3 style="margin:0">Damage Waiver</h3><div class="small muted">${T("Ingreso opcional del cliente: 15 % sobre la tarifa de alquiler antes de IVA, más IVA", "Optional: 15% of rental pre-VAT, plus VAT")}</div></div>
   <div style="display:flex;gap:22px;flex-wrap:wrap"><div><div class="small muted">${T("Ingreso sin IVA", "Pre-VAT revenue")}</div><div style="font:800 20px var(--fd);color:#2f6fdb">${money(sv)}</div></div><div><div class="small muted">${T("Con IVA", "Incl. VAT")}</div><div style="font:800 20px var(--fd)">${money(st)}</div></div><div><div class="small muted">${T("Alquileres que lo tomaron", "Rentals with DW")}</div><div style="font:800 20px var(--fd)">${w.length} <span class="small muted" style="font-weight:500">${T("de", "of")} ${alq.length}</span></div></div><div style="min-width:150px"><div class="small muted">${T("Tasa de adopción", "Adoption rate")}</div><div style="font:800 20px var(--fd)">${fmtN(pct)}%</div><div style="height:6px;background:#eee;border-radius:3px;margin-top:4px"><div style="height:6px;width:${pct}%;background:#2f6fdb;border-radius:3px"></div></div></div></div></div></div>`;
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installIngresosDamageWaiver() {
  (function () {
    const M = MODS.ingresos;
    const F = (k) => M.fields.find((f) => f.k === k);
    const iv = M.fields.findIndex((f) => f.k === "ivaPct");
    M.fields.splice(
      iv,
      0,
      {
        k: "dw",
        l: ["Damage Waiver (opcional del cliente)", "Damage Waiver (optional)"],
        t: "sel",
        opts: () => [
          ["No", T("No lo tomó", "Not purchased")],
          [
            "Sí",
            T(
              "Sí, el cliente tomó el Damage Waiver",
              "Yes, customer purchased it",
            ),
          ],
        ],
        def: "No",
        w: 3,
        show: (d) => d.concepto === "Alquiler",
        hint: [
          "15 % sobre la tarifa de alquiler antes de IVA; se le cobra IVA",
          "15% of rental before VAT; VAT applies",
        ],
      },
      {
        k: "dwPct",
        l: ["% Damage Waiver", "DW %"],
        t: "num",
        def: DW_PCT,
        w: 1,
        show: (d) => d.concepto === "Alquiler" && d.dw === "Sí",
      },
      {
        k: "dwInfo",
        l: ["Valor del Damage Waiver", "Damage Waiver amount"],
        t: "calc",
        w: 2,
        show: (d) => d.concepto === "Alquiler" && d.dw === "Sí",
        calc: (d) => {
          const v = dwVal(d);
          return v
            ? `${money(v)} + IVA ${money(r2((v * num(d.ivaPct)) / 100))} = ${money(r2(v * (1 + num(d.ivaPct) / 100)))}`
            : "—";
        },
      },
    );
    const si = F("sinIva");
    if (si) {
      const oc = si.calc;
      si.calc = (d) => {
        const b = oc(d);
        return d.concepto === "Alquiler" && d.dw === "Sí"
          ? r2(num(b) + dwVal(d))
          : b;
      };
    }
    const to = F("total");
    if (to) {
      const oc = to.calc;
      to.calc = (d) => {
        const b = oc(d);
        const v = dwVal(d);
        return v ? r2(num(b) + v * (1 + num(d.ivaPct) / 100)) : b;
      };
    }
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      const r = ob ? await ob(d, rec, ctx) : d;
      if (!r) return r;
      if (r.concepto === "Alquiler" && r.dw === "Sí") {
        const base = dwBase(r);
        const pct = num(r.dwPct) || DW_PCT;
        const v = r2((base * pct) / 100);
        const baseTot =
          r.cobro === "total"
            ? r2(ingTC(r))
            : r2(base * (1 + num(r.ivaPct) / 100));
        r.dwPct = pct;
        r.sinIvaAlquiler = base;
        r.dwValor = v;
        r.dwIva = r2((v * num(r.ivaPct)) / 100);
        r.dwTotal = r2(v + r.dwIva);
        r.sinIva = r2(base + v);
        r.total = r2(baseTot + r.dwTotal);
        r.totalAlquiler = baseTot;
      } else {
        if (r.dw !== "Sí" && num(r.dwValor)) {
          const base = dwBase(r);
          r.sinIva =
            r.cobro === "total"
              ? r2(ingTC(r) / (1 + num(r.ivaPct) / 100))
              : base;
          r.total =
            r.cobro === "total"
              ? r2(ingTC(r))
              : r2(base * (1 + num(r.ivaPct) / 100));
        }
        r.dw = r.concepto === "Alquiler" ? r.dw || "No" : "";
        delete r.dwValor;
        delete r.dwIva;
        delete r.dwTotal;
        delete r.sinIvaAlquiler;
        delete r.totalAlquiler;
      }
      return r;
    };
    const od = M.detail;
    M.detail = async (rec, el, d, top) => {
      if (od) await od(rec, el, d, top);
      const w = dwOf(d);
      if (!w.v) return;
      const b = document.createElement("div");
      b.className = "sec";
      b.innerHTML = `<h3>${T("Composición del ingreso", "Income breakdown")}</h3><table class="tbl" style="font-size:13px"><tbody><tr><td>${T("Alquiler (sin IVA)", "Rental (pre-VAT)")}</td><td class="num">${money(d.sinIvaAlquiler)}</td></tr><tr><td>Damage Waiver ${fmtN(d.dwPct)}% (${T("sin IVA", "pre-VAT")})</td><td class="num">${money(w.v)}</td></tr><tr><td>IVA ${fmtN(d.ivaPct)}%</td><td class="num">${money(r2(num(d.total) - num(d.sinIva)))}</td></tr><tr style="font-weight:800"><td>${T("Total", "Total")}</td><td class="num">${money(d.total)}</td></tr><tr><td class="small muted">${T("Damage Waiver con IVA", "Damage Waiver incl. VAT")}</td><td class="num small">${money(w.t)}</td></tr></tbody></table>`;
      el.appendChild(b);
    };
  })();
}

export {
  DW_PCT,
  ingTC,
  dwBase,
  dwVal,
  dwOf,
  dwCard,
  installIngresosDamageWaiver,
};
