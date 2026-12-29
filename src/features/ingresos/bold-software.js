import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { MODS } from "../../core/registro.js";
import { $, esc, money, num, r2, toast } from "../../core/utils.js";
import { ING_TIPOS_EMP, iEmp } from "./por-empresa.js";

const ING_BOLD_PAGOS = ["Bold", "Datáfono"];

const ingIsSW = (d) => typeof iEmp === "function" && iEmp(d) === "CSF Software";

const ingBoldOn = (d) => ingIsSW(d) && ING_BOLD_PAGOS.includes(d.pago);

/* CSF Rentals · tarifa y retenciones que Bold descuenta automáticamente (para cambiarlas, editar solo estos valores).
   Comisión, ReteRenta y ReteICA sobre el total cobrado (como liquida Bold); ReteIVA sobre el IVA. Cada venta guarda la tarifa con la que se calculó (bTarifa). */
const BOLD_TARIFA = {
  pct: 2.19,
  fijo: 300,
  reteRenta: 1.5,
  reteICA: 0.2,
  reteIVA: 0,
};

const ingIsRB = (d) =>
  typeof iEmp === "function" &&
  iEmp(d) === "CSF Rentals" &&
  String(d.pago || "") === "Bold";

const pctTxt = (v) => String(v).replace(".", ",") + " %";

function boldRates(d) {
  const t = d && d.bTarifa;
  return t && typeof t === "object" && t.pct != null ? t : BOLD_TARIFA;
}

/* Igual que la liquidación de Bold: tarifa, ReteRenta y ReteICA sobre el TOTAL cobrado (con IVA); ReteIVA sobre el IVA.
   Cada valor se muestra redondeado, pero el saldo disponible se calcula con los valores exactos y se redondea al final, como lo hace Bold. */
function boldCalc(total, base, R) {
  R = R || BOLD_TARIFA;
  const g = num(total),
    b = Math.min(g, num(base) || g),
    iva = Math.max(0, g - b);
  if (!(g > 0)) return { com: 0, rr: 0, ri: 0, rv: 0, imp: 0, desc: 0, net: 0 };
  const cE = (g * num(R.pct)) / 100 + num(R.fijo),
    rrE = (g * num(R.reteRenta)) / 100,
    riE = (g * num(R.reteICA)) / 100,
    rvE = (iva * num(R.reteIVA)) / 100;
  const net = Math.max(0, Math.round(g - cE - rrE - riE - rvE));
  return {
    com: Math.round(cE),
    rr: Math.round(rrE),
    ri: Math.round(riE),
    rv: Math.round(rvE),
    imp: Math.round(rrE + riE + rvE),
    desc: g - net,
    net,
  };
}

const ingGross = (d) =>
  num(d.total) ||
  r2(num(d.cantidad || 1) * num(d.precio) * (1 + num(d.ivaPct) / 100));

const ingBase = (d) =>
  num(d.sinIva) || r2(ingGross(d) / (1 + num(d.ivaPct) / 100));

const ingRBStored = (d) =>
  d.rbDesc !== undefined && d.rbDesc !== null && d.rbDesc !== "";

function ingBoldParts(d) {
  if (ingIsSW(d))
    return {
      com: num(d.bComision),
      imp: num(d.bImpuestos),
      rr: 0,
      ri: 0,
      rv: 0,
      est: false,
    };
  if (ingIsRB(d)) {
    if (ingRBStored(d))
      return {
        com: num(d.rbCom),
        rr: num(d.rbRenta),
        ri: num(d.rbICA),
        rv: num(d.rbIVA),
        imp: num(d.rbRenta) + num(d.rbICA) + num(d.rbIVA),
        est: false,
      };
    const c = boldCalc(ingGross(d), ingBase(d));
    return {
      com: c.com,
      rr: c.rr,
      ri: c.ri,
      rv: c.rv,
      imp: c.imp,
      est: true,
    };
  }
  return { com: 0, imp: 0, rr: 0, ri: 0, rv: 0, est: false };
}

const ingBoldDesc = (d) => {
  if (ingIsSW(d)) return r2(num(d.bComision) + num(d.bImpuestos));
  if (ingIsRB(d))
    return ingRBStored(d)
      ? num(d.rbDesc)
      : boldCalc(ingGross(d), ingBase(d)).desc;
  return 0;
};

const ingBoldAny = (d) => ingBoldOn(d) || ingIsRB(d);

const ingNeto = (d) => r2(Math.max(0, ingGross(d) - ingBoldDesc(d)));

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installIngresosBoldSoftware() {
  /* ===== CSF Software · ventas digitales: IVA opcional + descuentos de Bold (comisión e impuestos) → valor real disponible =====
   Solo aplica a ingresos con empresa CSF Software. Los registros de CSF Rentals no cambian ni reciben estos campos. */
  ING_TIPOS_EMP["CSF Software"] = [
    "Venta de archivos digitales",
    "Venta en línea (tienda / marketplace)",
    "Licencias y suscripciones",
    "Paquetes / combos digitales",
    "Archivos o diseños personalizados",
    "Otro",
  ];

  (function () {
    const M = MODS.ingresos;
    if (!M || M._swnet) return;
    M._swnet = 1;
    const F = (k) => M.fields.find((f) => f.k === k);
    const SWK = ["aplicaIva", "bComision", "bImpuestos", "bDesc", "neto"];
    const RC = F("concepto");
    if (RC && typeof RC.opts === "function") {
      const o0 = RC.opts;
      RC.opts = (ctx) => {
        const a = (o0(ctx) || []).slice();
        const c = ctx && ctx.data && ctx.data.concepto;
        if (c && !a.includes(c)) a.push(c);
        return a;
      };
    }
    const formTotal = (d) => {
      const t = F("total");
      const v = t && t.calc ? num(t.calc(d)) : 0;
      return v || 0;
    };
    const formNet = (d) => r2(Math.max(0, formTotal(d) - ingBoldDesc(d)));
    /* IVA opcional */
    const iv = M.fields.findIndex((f) => f.k === "ivaPct");
    M.fields.splice(iv, 0, {
      k: "aplicaIva",
      l: ["¿El cobro tiene IVA?", "VAT charged?"],
      t: "sel",
      opts: ["Sí", "No"],
      w: 2,
      def: (d) => (ingIsSW(d) ? "No" : undefined),
      show: (d) => ingIsSW(d),
      hint: [
        "Opcional. Si eliges “No”, la venta se registra sin IVA y el total es igual al valor de la venta.",
        "Optional. If “No”, the sale has no VAT.",
      ],
    });
    const fi = F("ivaPct");
    if (fi) {
      const o = fi.show;
      fi.show = (d) => (!ingIsSW(d) || d.aplicaIva === "Sí") && (!o || o(d));
    }
    /* Descuentos de Bold y valor real disponible */
    M.fields.push(
      {
        k: "bComision",
        l: ["Comisión de Bold (manejo del pago)", "Bold fee"],
        t: "money",
        w: 2,
        show: ingBoldOn,
        hint: [
          "Lo que cobra Bold por procesar el pago, según el reporte del datáfono o de la plataforma.",
          "Fee charged by Bold.",
        ],
      },
      {
        k: "bImpuestos",
        l: ["Impuestos descontados por Bold", "Taxes withheld by Bold"],
        t: "money",
        w: 2,
        show: ingBoldOn,
        hint: [
          "Retención en la fuente, ReteIVA, ReteICA u otros impuestos que Bold descuenta en el datáfono.",
          "Withholding taxes deducted by Bold.",
        ],
      },
      {
        k: "bDesc",
        l: ["Total descontado por Bold", "Total Bold deductions"],
        t: "calc",
        w: 2,
        show: ingBoldOn,
        calc: (d) => (ingIsSW(d) && ingBoldOn(d) ? ingBoldDesc(d) : ""),
        fmt: (v) => (v === "" ? "" : money(v)),
      },
      {
        k: "neto",
        l: ["Valor real disponible", "Net available"],
        t: "calc",
        w: 6,
        show: ingIsSW,
        calc: (d) =>
          ingIsSW(d) ? (ingBoldOn(d) ? formNet(d) : formTotal(d)) : "",
        fmt: (v) => (v === "" ? "" : money(v)),
        hint: [
          "Total cobrado al cliente menos lo que descuenta Bold. Es el dinero que realmente queda disponible.",
          "Total charged minus Bold deductions.",
        ],
      },
    );
    const oc = M.onChange;
    M.onChange = (d, form, ctx) => {
      if (oc) oc(d, form, ctx);
      const sw = ingIsSW(d),
        ai = $('[data-k="aplicaIva"]', form),
        ip = $('[data-k="ivaPct"]', form);
      let ch = false;
      /* encabezado de la sección (solo en el formulario, solo CSF Software) */
      let hd = $("[data-swsec]", form);
      const nw = $('[data-wrap="bComision"]', form);
      if (!hd && nw) {
        hd = document.createElement("div");
        hd.className = "fsec";
        hd.dataset.swsec = "1";
        hd.textContent = T(
          "Descuentos de Bold y valor real disponible",
          "Bold deductions & net available",
        );
        nw.parentNode.insertBefore(hd, nw);
      }
      if (hd) hd.style.display = sw ? "" : "none";
      if (ai && ip) {
        if (sw) {
          if (!form.dataset.swIva) {
            form.dataset.swIva = "1";
            if (!ai.value) {
              const had =
                ctx && ctx.rec && ctx.rec.data && ingIsSW(ctx.rec.data);
              ai.value = had && num(ctx.rec.data.ivaPct) > 0 ? "Sí" : "No";
              ch = true;
            }
          } else if (!ai.value) {
            ai.value = "No";
            ch = true;
          }
          if (ai.value === "No" && num(ip.value) !== 0) {
            form.dataset.ivaPrev = ip.value;
            ip.value = "0";
            form.dataset.ivaAuto = "1";
            ch = true;
          } else if (ai.value === "Sí" && num(ip.value) <= 0) {
            ip.value =
              form.dataset.ivaPrev && num(form.dataset.ivaPrev) > 0
                ? form.dataset.ivaPrev
                : "19";
            delete form.dataset.ivaAuto;
            ch = true;
          }
        } else if (form.dataset.ivaAuto && num(ip.value) === 0) {
          ip.value =
            form.dataset.ivaPrev && num(form.dataset.ivaPrev) > 0
              ? form.dataset.ivaPrev
              : "19";
          delete form.dataset.ivaAuto;
          delete form.dataset.swIva;
          ch = true;
        } else if (!sw) delete form.dataset.swIva;
      }
      /* resumen en vivo */
      let bx = $("[data-swnet]", form);
      const nwr = $('[data-wrap="neto"]', form);
      if (!bx && nwr) {
        bx = document.createElement("div");
        bx.className = "f w6";
        bx.dataset.swnet = "1";
        nwr.parentNode.insertBefore(bx, nwr.nextSibling);
      }
      if (bx) {
        if (!sw) {
          bx.style.display = "none";
          bx.innerHTML = "";
        } else {
          bx.style.display = "";
          const g = formTotal(d),
            ds = ingBoldOn(d) ? ingBoldDesc(d) : 0,
            n = r2(Math.max(0, g - ds)),
            pc = g > 0 ? Math.round((ds / g) * 10000) / 100 : 0,
            over = ds > g + 0.5;
          bx.innerHTML = `<div class="notice ${over ? "red" : "blue"}" style="margin:0">${ic(over ? "alert" : "info")}<div>${over ? `<b>${T("Los descuentos de Bold superan el total cobrado.", "Bold deductions exceed the total charged.")}</b> ${T("Revisa los valores.", "Check the amounts.")}` : `${T("Cobrado al cliente", "Charged")}: <b>${money(g)}</b>${ds ? ` · ${T("Bold descontó", "Bold deducted")} <b style="color:var(--red)">${money(ds)}</b> (${String(pc).replace(".", ",")} %)` : ingBoldOn(d) ? ` · ${T("Sin descuentos de Bold registrados", "No Bold deductions entered")}` : ""} · ${T("Disponible", "Available")}: <b style="color:var(--green)">${money(n)}</b>${num(d.ivaPct) > 0 ? ` · ${T("IVA incluido", "VAT included")} ${money(r2(g - g / (1 + num(d.ivaPct) / 100)))}` : ` · ${T("Sin IVA", "No VAT")}`}`}</div></div>`;
        }
      }
      const lb = (k, es, en) => {
        const w = $(`[data-wrap="${k}"]`, form);
        if (!w) return;
        const l = $("label", w),
          hn = $(".hint", w);
        if (l) {
          if (l.dataset.orig === undefined) l.dataset.orig = l.innerHTML;
          const req = l.querySelector(".req");
          l.innerHTML = sw
            ? esc(T(es, en)) + (req ? ' <span class="req">*</span>' : "")
            : l.dataset.orig;
        }
        if (hn) hn.style.display = sw ? "none" : "";
      };
      lb("cantidad", "Cantidad", "Quantity");
      lb("cobro", "¿Cómo se cobró?", "How was it charged?");
      lb("precio", "Precio unitario", "Unit price");
      if (ch && ip) ip.dispatchEvent(new Event("input", { bubbles: true }));
    };
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      if (ingIsSW(d)) {
        if (d.aplicaIva !== "Sí" && d.aplicaIva !== "No")
          d.aplicaIva = num(d.ivaPct) > 0 ? "Sí" : "No";
        if (d.aplicaIva === "No") d.ivaPct = 0;
        else if (!(num(d.ivaPct) > 0)) {
          toast(
            T(
              "Indica el porcentaje de IVA del cobro, o marca que no tiene IVA",
              "Enter the VAT % or mark it as no VAT",
            ),
            1,
          );
          return false;
        }
        if (num(d.bComision) < 0 || num(d.bImpuestos) < 0) {
          toast(
            T(
              "Los descuentos de Bold no pueden ser negativos",
              "Bold deductions cannot be negative",
            ),
            1,
          );
          return false;
        }
        if (!ingBoldOn(d)) {
          d.bComision = "";
          d.bImpuestos = "";
        }
      } else {
        for (const k of SWK) delete d[k];
      }
      const r = ob ? await ob(d, rec, ctx) : d;
      if (!r) return r;
      if (ingIsSW(r)) {
        if (r.cobro !== "total") {
          r.sinIva = r2(num(r.cantidad || 1) * num(r.precio));
          r.total = r2(r.sinIva * (1 + num(r.ivaPct) / 100));
        }
        r.bComision = num(r.bComision) ? r2(num(r.bComision)) : "";
        r.bImpuestos = num(r.bImpuestos) ? r2(num(r.bImpuestos)) : "";
        const g = ingGross(r),
          ds = ingBoldDesc(r);
        if (ds > g + 0.5) {
          toast(
            T(
              `Los descuentos de Bold (${money(ds)}) superan el total cobrado (${money(g)}). Revisa los valores.`,
              "Bold deductions exceed the total charged.",
            ),
            1,
          );
          return false;
        }
        r.bDesc = ds || "";
        r.neto = r2(Math.max(0, g - ds));
      } else {
        for (const k of SWK) delete r[k];
      }
      return r;
    };
  })();
}

export {
  ING_BOLD_PAGOS,
  ingIsSW,
  ingBoldOn,
  BOLD_TARIFA,
  ingIsRB,
  pctTxt,
  boldRates,
  boldCalc,
  ingGross,
  ingBase,
  ingRBStored,
  ingBoldParts,
  ingBoldDesc,
  ingBoldAny,
  ingNeto,
  installIngresosBoldSoftware,
};
