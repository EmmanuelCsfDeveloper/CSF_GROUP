import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { MODS } from "../../core/registro.js";
import { $, money, num } from "../../core/utils.js";
import {
  BOLD_TARIFA,
  boldCalc,
  boldRates,
  ingBase,
  ingGross,
  ingIsRB,
  pctTxt,
} from "./bold-software.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installIngresosBoldRentals() {
  /* CSF Rentals · descuentos automáticos de Bold (tarifa + retenciones) */
  (function () {
    const M = MODS.ingresos;
    if (!M || M._rbold) return;
    M._rbold = 1;
    const F = (k) => M.fields.find((f) => f.k === k);
    const RBK = [
      "rbCom",
      "rbRenta",
      "rbICA",
      "rbIVA",
      "rbDesc",
      "rbNeto",
      "bTarifa",
    ];
    const fT = (d) => {
        const t = F("total");
        return t && t.calc ? num(t.calc(d)) : num(d.total);
      },
      fB = (d) => {
        const t = F("sinIva");
        const v = t && t.calc ? num(t.calc(d)) : num(d.sinIva);
        return v || fT(d);
      };
    const C = (d) => boldCalc(fT(d), fB(d), boldRates(d));
    const R = BOLD_TARIFA,
      mo = (v) => (v === "" ? "" : money(v));
    M.fields.push(
      {
        k: "rbCom",
        l: [`Tarifa Bold (${pctTxt(R.pct)} + ${money(R.fijo)})`, "Bold fee"],
        t: "calc",
        w: 2,
        show: ingIsRB,
        calc: (d) => (ingIsRB(d) ? C(d).com : ""),
        fmt: mo,
      },
      {
        k: "rbRenta",
        l: [`ReteRenta (${pctTxt(R.reteRenta)})`, "Income tax withholding"],
        t: "calc",
        w: 2,
        show: ingIsRB,
        calc: (d) => (ingIsRB(d) ? C(d).rr : ""),
        fmt: mo,
      },
      {
        k: "rbICA",
        l: [`ReteICA (${pctTxt(R.reteICA)})`, "ICA withholding"],
        t: "calc",
        w: 2,
        show: ingIsRB,
        calc: (d) => (ingIsRB(d) ? C(d).ri : ""),
        fmt: mo,
      },
      {
        k: "rbIVA",
        l: [`ReteIVA (${pctTxt(R.reteIVA)})`, "VAT withholding"],
        t: "calc",
        w: 2,
        show: ingIsRB,
        calc: (d) => (ingIsRB(d) ? C(d).rv : ""),
        fmt: mo,
      },
      {
        k: "rbDesc",
        l: ["Total descontado por Bold", "Total Bold deductions"],
        t: "calc",
        w: 2,
        show: ingIsRB,
        calc: (d) => (ingIsRB(d) ? C(d).desc : ""),
        fmt: mo,
      },
      {
        k: "rbNeto",
        l: ["Valor real disponible", "Net available"],
        t: "calc",
        w: 2,
        show: ingIsRB,
        calc: (d) => (ingIsRB(d) ? C(d).net : ""),
        fmt: mo,
      },
    );
    const oc = M.onChange;
    M.onChange = (d, form, ctx) => {
      if (oc) oc(d, form, ctx);
      const on = ingIsRB(d);
      let hd = $("[data-rbsec]", form);
      const w = $('[data-wrap="rbCom"]', form);
      if (!hd && w) {
        hd = document.createElement("div");
        hd.className = "fsec";
        hd.dataset.rbsec = "1";
        hd.textContent = T(
          "Descuentos automáticos de Bold",
          "Automatic Bold deductions",
        );
        w.parentNode.insertBefore(hd, w);
      }
      if (hd) hd.style.display = on ? "" : "none";
      let bx = $("[data-rbnet]", form);
      const nw = $('[data-wrap="rbNeto"]', form);
      if (!bx && nw) {
        bx = document.createElement("div");
        bx.className = "f w6";
        bx.dataset.rbnet = "1";
        nw.parentNode.insertBefore(bx, nw.nextSibling);
      }
      if (bx) {
        if (!on) {
          bx.style.display = "none";
          bx.innerHTML = "";
        } else {
          const g = fT(d),
            c = C(d),
            rt = boldRates(d),
            pc = g > 0 ? Math.round((c.desc / g) * 10000) / 100 : 0;
          bx.style.display = "";
          bx.innerHTML = `<div class="notice blue" style="margin:0">${ic("info")}<div>${T("Pago por Bold: los descuentos se calculan solos.", "Paid with Bold: deductions are automatic.")} ${T("Cobrado", "Charged")} <b>${money(g)}</b> · ${T("Bold descuenta", "Bold deducts")} <b style="color:var(--red)">${money(c.desc)}</b> (${pctTxt(pc)}) · ${T("Disponible", "Available")} <b style="color:var(--green)">${money(c.net)}</b><div class="small muted" style="margin-top:3px">${T("Tarifa", "Fee")} ${pctTxt(rt.pct)} + ${money(rt.fijo)} ${T("sobre el total", "on the total")} · ReteRenta ${pctTxt(rt.reteRenta)} ${T("y", "and")} ReteICA ${pctTxt(rt.reteICA)} ${T("sobre el total cobrado", "on the total")} · ReteIVA ${pctTxt(rt.reteIVA)} ${T("del IVA", "of VAT")}</div></div></div>`;
        }
      }
    };
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      const keepT =
        rec &&
        rec.data &&
        ingIsRB(rec.data) &&
        rec.data.bTarifa &&
        typeof rec.data.bTarifa === "object"
          ? rec.data.bTarifa
          : null;
      for (const k of RBK) delete d[k];
      const r = ob ? await ob(d, rec, ctx) : d;
      if (!r) return r;
      for (const k of RBK) delete r[k];
      if (ingIsRB(r)) {
        const rt = keepT || Object.assign({}, BOLD_TARIFA);
        const g = num(r.total) || ingGross(r),
          b = num(r.sinIva) || ingBase(r),
          c = boldCalc(g, b, rt);
        Object.assign(r, {
          rbCom: c.com,
          rbRenta: c.rr,
          rbICA: c.ri,
          rbIVA: c.rv,
          rbDesc: c.desc,
          rbNeto: c.net,
          bTarifa: rt,
        });
      }
      return r;
    };
  })();
}

export { installIngresosBoldRentals };
