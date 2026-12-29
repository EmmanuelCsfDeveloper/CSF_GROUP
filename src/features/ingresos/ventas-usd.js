import { render } from "../../app/shell.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { $, esc, fmtN, mIn, money, num, r2, toast } from "../../core/utils.js";
import { ingBoldDesc, ingGross, ingIsSW, ingNeto } from "./bold-software.js";
import { impMoney } from "./importador.js";
import { iEmp } from "./por-empresa.js";

/* ===== CSF Software · ventas en EE. UU. (factura directa y link de pago) en USD + COP, sin descuentos =====
   Cuenta de recaudo: Colombia (Bold, con descuentos) / EE. UU. (sin descuentos). Valor en USD y TRM por venta.
   TRM para convertir: tasa de las ventas Bold del mismo día → promedio Bold del mes → TRM de referencia del mes (ING_TRM_REF). */
const ING_PAGOS_US = ["Factura directa (EE. UU.)", "Link de pago (EE. UU.)"];

const ING_TRM_REF = { "2026-01": 3670.47, "2026-02": 3766.3 };

const ingIsUS = (d) =>
  !!d && (d.moneda === "USD" || ING_PAGOS_US.includes(d.pago));

const ingCuenta = (d) => (ingIsUS(d) ? "EE. UU." : "Colombia");

const _usdC = new WeakMap();

function ingUSD(d) {
  if (!d) return { usd: 0, trm: 0, est: true };
  const c = _usdC.get(d);
  if (c) return c;
  let o;
  if (num(d.valorUSD) > 0)
    o = {
      usd: num(d.valorUSD),
      trm: num(d.trm) || ingGross(d) / num(d.valorUSD),
      est: false,
    };
  else {
    const m = String(d.obs || "").match(/US\$\s*([0-9.,]+)/);
    const u = m ? impMoney(m[1]) : null;
    const g = ingGross(d);
    if (u > 0 && g / u > 1500 && g / u < 6000)
      o = { usd: u, trm: g / u, est: false };
    else {
      const t = ingTrmFor(d.fecha);
      o = { usd: t.trm ? g / t.trm : 0, trm: t.trm, est: true };
    }
  }
  _usdC.set(d, o);
  return o;
}

let _trmIdx = null,
  _trmSig = "";

function ingTrmIndex() {
  const L = S.cache.ingresos || [];
  const sig = L.length + "|" + (L[0] && L[0].id);
  if (_trmIdx && _trmSig === sig) return _trmIdx;
  const day = {},
    mon = {};
  for (const r of L) {
    const d = r.data;
    if (!d || d.pago !== "Bold" || iEmp(d) !== "CSF Software") continue;
    const m = String(d.obs || "").match(/US\$\s*([0-9.,]+)/);
    const u = m ? impMoney(m[1]) : null;
    const g = ingGross(d);
    if (!(u > 0) || !(g > 0)) continue;
    const t = g / u;
    if (t < 1500 || t > 6000) continue;
    const f = String(d.fecha || ""),
      ym = f.slice(0, 7);
    day[f] = day[f] || [0, 0];
    day[f][0] += g;
    day[f][1] += u;
    mon[ym] = mon[ym] || [0, 0];
    mon[ym][0] += g;
    mon[ym][1] += u;
  }
  _trmSig = sig;
  return (_trmIdx = { day, mon });
}

function ingTrmFor(f, man) {
  f = String(f || "");
  const I = ingTrmIndex(),
    ym = f.slice(0, 7);
  if (I.day[f])
    return {
      trm: r2(I.day[f][0] / I.day[f][1]),
      src: T("Tasa Bold del día", "Bold rate of the day"),
    };
  if (I.mon[ym])
    return {
      trm: r2(I.mon[ym][0] / I.mon[ym][1]),
      src: T("Promedio Bold del mes", "Bold monthly average"),
    };
  if (man && num(man[ym]) > 0)
    return {
      trm: num(man[ym]),
      src: T("TRM ingresada en la importación", "TRM entered on import"),
    };
  if (ING_TRM_REF[ym])
    return {
      trm: ING_TRM_REF[ym],
      src: T("TRM de referencia del mes", "Reference TRM of the month"),
    };
  return { trm: 0, src: "" };
}

const usdTxt = (v) =>
  "US$" +
  (Math.round(num(v) * 100) / 100).toLocaleString("es-CO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/* Resumen por cuenta de recaudo (Colombia / EE. UU.) en COP y USD */
function ingCuentaCard(rows) {
  const G = {
    Colombia: { n: 0, g: 0, ds: 0, net: 0, usd: 0 },
    "EE. UU.": { n: 0, g: 0, ds: 0, net: 0, usd: 0 },
  };
  let est = 0;
  for (const r of rows) {
    const d = r.data,
      k = ingCuenta(d),
      x = G[k],
      u = ingUSD(d);
    x.n++;
    x.g += ingGross(d);
    x.ds += ingBoldDesc(d);
    x.net += ingNeto(d);
    x.usd += u.usd;
    if (u.est && u.usd) est++;
  }
  const T0 = {
    n: G["Colombia"].n + G["EE. UU."].n,
    g: G["Colombia"].g + G["EE. UU."].g,
    ds: G["Colombia"].ds + G["EE. UU."].ds,
    net: G["Colombia"].net + G["EE. UU."].net,
    usd: G["Colombia"].usd + G["EE. UU."].usd,
  };
  const row = (l, s, x, b) =>
    `<tr style="cursor:default;${b ? "background:#f7f7f8;font-weight:700" : ""}"><td>${l}${s ? `<div class="small muted">${s}</div>` : ""}</td><td class="num">${fmtN(x.n)}</td><td class="num nw">${money(x.g)}</td><td class="num nw" ${x.ds ? 'style="color:var(--red)"' : ""}>${x.ds ? "−" + money(x.ds) : "—"}</td><td class="num nw"><b style="color:var(--green)">${money(x.net)}</b></td><td class="num nw">${usdTxt(x.usd)}</td></tr>`;
  return `<div class="card pad" style="margin-bottom:12px;border-left:4px solid #2463ce"><div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px;margin-bottom:8px"><h3 style="margin:0">${T("Ingresos por cuenta de recaudo", "Income by collection account")}</h3><span class="small muted">${T("Mismo producto, dinero recibido en cuentas distintas · valores en pesos y en dólares", "Same product, different accounts · COP and USD")}</span></div>
  <div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Cuenta", "Account")}</th><th class="num">${T("Ventas", "Sales")}</th><th class="num">${T("Cobrado (COP)", "Charged (COP)")}</th><th class="num">${T("Descuentos", "Deductions")}</th><th class="num">${T("Disponible (COP)", "Net (COP)")}</th><th class="num">${T("Cobrado (US$)", "Charged (USD)")}</th></tr></thead><tbody>
  ${row(T("Colombia · Bold", "Colombia · Bold"), T("con comisión y retenciones de Bold", "with Bold deductions"), G["Colombia"])}${row(T("EE. UU. · factura directa y link de pago", "USA · invoice & payment link"), T("sin descuentos · convertido con la TRM de cada venta", "no deductions · converted at each sale rate"), G["EE. UU."])}${row(T("Total CSF Software", "Total CSF Software"), "", T0, 1)}</tbody></table></div>
  ${est ? `<div class="small muted" style="margin-top:6px">${fmtN(est)} ${T("ventas en pesos sin valor en dólares registrado se convirtieron con la TRM del día o del mes.", "COP sales without USD were converted with the day/month rate.")}</div>` : ""}</div>`;
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installIngresosVentasUsd() {
  (function () {
    const M = MODS.ingresos;
    if (!M || M._usd) return;
    M._usd = 1;
    const F = (k) => M.fields.find((f) => f.k === k);
    /* formas de pago: las de EE. UU. solo en CSF Software; si un registro ya tiene otra, se conserva */
    const fp = F("pago");
    if (fp && Array.isArray(fp.opts)) {
      const base = fp.opts.slice();
      fp.opts = (ctx) => {
        const d = (ctx && ctx.data) || {};
        const a = base.slice();
        if (ingIsSW(d)) a.push(...ING_PAGOS_US);
        const c = d.pago;
        if (c && !a.includes(c)) a.push(c);
        return a;
      };
    }
    const USK = ["moneda", "valorUSD", "trm", "trmFuente", "cuenta"];
    const i = M.fields.findIndex((f) => f.k === "aplicaIva");
    M.fields.splice(
      i < 0 ? M.fields.length : i,
      0,
      {
        k: "moneda",
        l: ["Moneda del cobro", "Currency"],
        t: "sel",
        opts: ["COP", "USD"],
        w: 2,
        show: (d) => ingIsSW(d),
        def: (d) => (ingIsSW(d) ? "COP" : undefined),
        hint: [
          "USD para ventas cobradas en EE. UU. (factura directa o link de pago).",
          "USD for US sales.",
        ],
      },
      {
        k: "valorUSD",
        l: ["Valor cobrado en dólares (US$)", "Amount in USD"],
        t: "num",
        w: 2,
        show: (d) => ingIsSW(d) && d.moneda === "USD",
      },
      {
        k: "trm",
        l: ["TRM (pesos por dólar)", "Exchange rate (COP per USD)"],
        t: "num",
        w: 2,
        show: (d) => ingIsSW(d) && d.moneda === "USD",
        hint: [
          "Se propone sola: tasa Bold del día, promedio Bold del mes o TRM de referencia. Puedes cambiarla.",
          "Suggested automatically.",
        ],
      },
    );
    const oc = M.onChange;
    M.onChange = (d, form, ctx) => {
      if (oc) oc(d, form, ctx);
      const sw = ingIsSW(d);
      const ps = $('[data-k="pago"]', form);
      if (ps) {
        for (const p of ING_PAGOS_US) {
          const has = [...ps.options].some((o) => o.value === p);
          if (sw && !has) {
            const o = document.createElement("option");
            o.value = o.textContent = p;
            ps.appendChild(o);
          } else if (!sw && has && ps.value !== p) {
            [...ps.options]
              .filter((o) => o.value === p)
              .forEach((o) => o.remove());
          }
        }
      }
      const mo = $('[data-k="moneda"]', form),
        uv = $('[data-k="valorUSD"]', form),
        tr = $('[data-k="trm"]', form),
        cb = $('[data-k="cobro"]', form),
        tc = $('[data-k="totalCobrado"]', form);
      let ch = false;
      if (!sw || !mo) return;
      if (!mo.value) {
        mo.value = ingIsUS(d) ? "USD" : "COP";
        ch = true;
      }
      if (ING_PAGOS_US.includes(d.pago) && mo.value !== "USD") {
        mo.value = "USD";
        ch = true;
      }
      if (mo.value === "USD") {
        if (tr && !(num(tr.value) > 0)) {
          const t = ingTrmFor(d.fecha);
          if (t.trm) {
            tr.value = String(t.trm).replace(".", ",");
            form.dataset.trmSrc = t.src;
            ch = true;
          }
        }
        if (cb && cb.value !== "total") {
          cb.value = "total";
          ch = true;
        }
        const cop = Math.round(
          num(impMoney(uv && uv.value)) * num(impMoney(tr && tr.value)),
        );
        if (tc && cop > 0 && num(impMoney(tc.value)) !== cop) {
          tc.value = mIn(cop);
          ch = true;
        }
        if (tc) tc.readOnly = true;
        let bx = $("[data-usdinfo]", form);
        const w = $('[data-wrap="trm"]', form);
        if (!bx && w) {
          bx = document.createElement("div");
          bx.className = "f w6";
          bx.dataset.usdinfo = "1";
          w.parentNode.insertBefore(bx, w.nextSibling);
        }
        if (bx) {
          bx.style.display = "";
          bx.innerHTML = `<div class="notice blue" style="margin:0">${ic("info")}<div>${usdTxt(impMoney(uv && uv.value))} × TRM ${money(num(impMoney(tr && tr.value)))} = <b>${money(cop)}</b>. ${ING_PAGOS_US.includes(d.pago) ? T("Cobro en EE. UU.: sin descuentos ni impuestos.", "US payment: no deductions.") : ""} ${form.dataset.trmSrc ? `<span class="small muted">(${T("TRM", "Rate")}: ${esc(form.dataset.trmSrc)})</span>` : ""}</div></div>`;
        }
      } else {
        if (tc) tc.readOnly = false;
        const bx = $("[data-usdinfo]", form);
        if (bx) bx.style.display = "none";
      }
      if (ch) (tc || mo).dispatchEvent(new Event("input", { bubbles: true }));
    };
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      if (ingIsSW(d) && (d.moneda === "USD" || ING_PAGOS_US.includes(d.pago))) {
        const u = num(impMoney(d.valorUSD)),
          t = num(impMoney(d.trm));
        if (!(u > 0)) {
          toast(
            T("Escribe el valor cobrado en dólares", "Enter the USD amount"),
            1,
          );
          return false;
        }
        if (!(t > 0)) {
          toast(
            T(
              "Escribe la TRM para convertir a pesos",
              "Enter the exchange rate",
            ),
            1,
          );
          return false;
        }
        d.moneda = "USD";
        d.valorUSD = r2(u);
        d.trm = r2(t);
        d.cobro = "total";
        d.totalCobrado = Math.round(u * t);
        d.cuenta = "EE. UU.";
        if (ING_PAGOS_US.includes(d.pago)) {
          d.bComision = "";
          d.bImpuestos = "";
        }
      } else {
        for (const k of USK) delete d[k];
      }
      const r = ob ? await ob(d, rec, ctx) : d;
      if (!r) return r;
      if (!(ingIsSW(r) && r.moneda === "USD")) for (const k of USK) delete r[k];
      else if (!r.trmFuente)
        r.trmFuente =
          (ctx && ctx.bulk && d.trmFuente) ||
          T("Ingresada en el formulario", "Entered in form");
      return r;
    };
  })();

  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-cta]");
    if (!b) return;
    const st = S.params.ig || (S.params.ig = {});
    st.cta = b.dataset.cta;
    st.lim = 300;
    render();
  });
}

export {
  ING_PAGOS_US,
  ING_TRM_REF,
  ingIsUS,
  ingCuenta,
  _usdC,
  ingUSD,
  _trmIdx,
  _trmSig,
  ingTrmIndex,
  ingTrmFor,
  usdTxt,
  ingCuentaCard,
  installIngresosVentasUsd,
};
