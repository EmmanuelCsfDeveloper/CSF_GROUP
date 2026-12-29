import { load } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { curYM, iso, num, r2 } from "../../core/utils.js";
import { cvFinLoad } from "../compraventa/utilidad.js";
import { gEmp } from "../gastos/por-empresa.js";
import { iEmp } from "../ingresos/por-empresa.js";
import { canCost, rcCost, rcLoad, rcValor } from "../revcore/datos.js";

/* ================= REPORTES · ESTADO FINANCIERO ================= */
const FIN_TIPO = {
  "Compra moto": ["capex", "Compra de motos"],
  Repuestos: ["cost", "Repuestos"],
  "Servicio/Mantenimiento": ["cost", "Mantenimiento y servicio"],
  Reparación: ["cost", "Reparaciones"],
  Combustible: ["cost", "Combustible"],
  Lavada: ["cost", "Lavado de motos"],
  Multa: ["cost", "Pago de multas"],
  Accesorios: ["cost", "Accesorios de flota"],
  SOAT: ["cost", "SOAT"],
  Impuestos: ["cost", "Impuestos vehiculares"],
  Seguros: ["cost", "Seguros"],
  Trámites: ["cost", "Trámites de tránsito"],
  GPS: ["cost", "GPS y rastreo"],
  "Alquiler local": ["adm", "Arriendo de locales"],
  "Remodelaciones locativas": ["capex", "Remodelaciones locativas"],
  "Servicios públicos": ["adm", "Servicios públicos"],
  Nómina: ["adm", "Nómina"],
  "Aseo/Cafetería": ["adm", "Aseo y cafetería"],
  Papelería: ["adm", "Papelería"],
  Transporte: ["adm", "Transporte y grúas"],
  Publicidad: ["adm", "Publicidad y mercadeo"],
  "Viajes y viáticos": ["adm", "Viajes y viáticos"],
  Otros: ["adm", "Otros gastos"],
};

const FIN_FIJOS = [
  "Alquiler local",
  "Servicios públicos",
  "Nómina",
  "Seguros",
  "GPS",
  "SOAT",
  "Impuestos",
];

const FIN_CAJA = {
  Transporte: ["adm", "Transporte y grúas"],
  Mensajería: ["adm", "Mensajería"],
  "Aseo/Cafetería": ["adm", "Aseo y cafetería"],
  Papelería: ["adm", "Papelería"],
  Alimentación: ["adm", "Alimentación"],
  Repuestos: ["cost", "Repuestos"],
  Mantenimiento: ["cost", "Mantenimiento y servicio"],
  Combustible: ["cost", "Combustible"],
  Trámites: ["cost", "Trámites de tránsito"],
  Otros: ["adm", "Otros gastos"],
};

const FIN_ING = {
  Alquiler: "Alquiler de motos",
  "Horas extra": "Horas extra",
  Daños: "Recobro de daños",
  Multa: "Recobro de fotomultas",
  "Depósito afectado": "Depósitos aplicados",
  "Venta accesorio": "Venta de accesorios",
  Otro: "Otros ingresos",
  "Comisión venta moto": "Comisiones de compraventa (consignación)",
};

function finMonths(st) {
  const y = +st.y,
    q = +st.i || 0;
  const rng = (a, b) => {
    const out = [];
    let [ya, ma] = a.split("-").map(Number);
    const [yb, mb] = b.split("-").map(Number);
    while (ya < yb || (ya === yb && ma <= mb)) {
      out.push(`${ya}-${String(ma).padStart(2, "0")}`);
      ma++;
      if (ma > 12) {
        ma = 1;
        ya++;
      }
    }
    return out;
  };
  const span = { mes: 1, bim: 2, tri: 3, sem: 6, ano: 12 }[st.p];
  if (st.p === "custom") return rng(st.d1 || curYM(), st.d2 || curYM());
  const s = q * span + 1;
  return rng(
    `${y}-${String(s).padStart(2, "0")}`,
    `${y}-${String(s + span - 1).padStart(2, "0")}`,
  );
}

function finShift(ms, n) {
  return ms.map((m) => {
    const [y, mo] = m.split("-").map(Number);
    const d = new Date(y, mo - 1 - n, 1);
    return iso(d).slice(0, 7);
  });
}

async function finData() {
  const [G, I, C, RC, CV] = await Promise.all([
    load("gastos"),
    load("ingresos"),
    load("caja").catch(() => []),
    lvl("revcore") >= 1 ? rcLoad().then(() => S.cache.revcore || []) : [],
    load("cventa").catch(() => []),
  ]);
  let cvf = {};
  try {
    cvf = await cvFinLoad(true);
  } catch (_) {}
  const E = [];
  const add = (o) => {
    if (o.val) E.push(o);
  };
  const sedeOk = (s) => S.sede === "ALL" || s === S.sede;
  for (const r of I) {
    if (!sedeOk(r.sede) || iEmp(r.data) !== "CSF Rentals") continue;
    const d = r.data,
      ym = String(d.fecha || "").slice(0, 7);
    const v =
      num(d.total) ||
      r2(num(d.cantidad || 1) * num(d.precio) * (1 + num(d.ivaPct) / 100));
    if (d.concepto === "Venta moto")
      add({
        ym,
        sede: r.sede,
        sec: "nonop_ing",
        cat: "Venta de motos (Compraventa)",
        val: v,
        placa: d.placa,
      });
    else
      add({
        ym,
        sede: r.sede,
        sec: "ing",
        cat: FIN_ING[d.concepto] || "Otros ingresos",
        val: v,
        placa: d.placa,
      });
  }
  for (const r of G) {
    if (!sedeOk(r.sede) || gEmp(r.data) !== "CSF Rentals") continue;
    const d = r.data,
      ym = String(d.fecha || "").slice(0, 7);
    const tot = num(d.conIva);
    let [sec, cat] = FIN_TIPO[d.tipo] || ["adm", "Otros gastos"];
    if (d.naturaleza === "Inversión") {
      sec = "capex";
      cat =
        d.tipo === "Compra moto"
          ? "Compra de motos"
          : "Otras inversiones de capital";
    }
    const fijo = d.naturaleza
      ? d.naturaleza === "Fijo"
      : FIN_FIJOS.includes(d.tipo);
    if (d.multi === "Sí" && (d.reparto || []).length) {
      for (const x of d.reparto)
        add({
          ym,
          sede: r.sede,
          sec,
          cat,
          val: num(x.valor),
          fijo,
          placa: x.placa,
          tipo: d.tipo,
        });
    } else
      add({
        ym,
        sede: r.sede,
        sec,
        cat,
        val: tot,
        fijo,
        placa: d.placa,
        tipo: d.tipo,
      });
  }
  for (const r of C) {
    if (!sedeOk(r.sede) || r.data.gastoId || r.data.ingresoId) continue;
    const d = r.data,
      ym = String(d.fecha || "").slice(0, 7);
    if (d.tipo === "Egreso") {
      const [sec, cat] = FIN_CAJA[d.clase] || ["adm", "Otros gastos"];
      add({
        ym,
        sede: r.sede,
        sec,
        cat: cat,
        val: num(d.valor),
        fijo: false,
        caja: 1,
      });
    } else if (!["Fondeo inicial", "Reposición"].includes(d.clase))
      add({
        ym,
        sede: r.sede,
        sec: "ing",
        cat: "Ingresos de caja menor",
        val: num(d.valor),
        caja: 1,
      });
  }
  if (S.sede === "ALL" || S.sede === "MED")
    for (const u of RC || []) {
      if (
        u.data.kind !== "unit" ||
        u.data.estado !== "Vendido" ||
        !u.data.venta
      )
        continue;
      const v = u.data.venta,
        ym = String(v.fecha || "").slice(0, 7);
      add({
        ym,
        sede: "MED",
        sec: "rc_ing",
        cat: "Ventas Revcore",
        val: rcValor(v) + num(v.envio),
      });
      if (canCost())
        add({
          ym,
          sede: "MED",
          sec: "rc_cost",
          cat: "Costo de ventas Revcore",
          val: rcCost(u) + num(v.envioCosto),
        });
    }
  for (const r of CV || []) {
    if (!sedeOk(r.sede)) continue;
    const v = r.data.venta;
    if (r.data.estado !== "Vendida" || !v) continue;
    const ym = String(v.fecha || "").slice(0, 7);
    const f = cvf[r.id] || {};
    const compra = num((v.fin || {}).compra != null ? v.fin.compra : f.compra);
    add({
      ym,
      sede: r.sede,
      sec: "nonop_cost",
      cat: "Costo de motos vendidas (precio de compra)",
      val: compra,
      placa: r.data.placa,
    });
    const tr = num(v.gastosTraspaso),
      trC =
        v.pagaTraspaso === "CSF"
          ? tr
          : v.pagaTraspaso === "Mitad y mitad"
            ? Math.round(tr / 2)
            : 0;
    add({
      ym,
      sede: r.sede,
      sec: "nonop_cost",
      cat: "Traspasos asumidos",
      val: trC,
    });
  }
  return E;
}

function finAgg(E, months) {
  const set = new Set(months);
  const L = E.filter((e) => set.has(e.ym));
  const by = (sec) => {
    const m = {};
    for (const e of L.filter((e) => e.sec === sec))
      m[e.cat] = (m[e.cat] || 0) + e.val;
    return m;
  };
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  const ing = by("ing"),
    rcI = by("rc_ing"),
    cost = by("cost"),
    rcC = by("rc_cost"),
    adm = by("adm"),
    nI = by("nonop_ing"),
    nC = by("nonop_cost"),
    cap = by("capex");
  const tIng = sum(ing) + sum(rcI),
    tCost = sum(cost) + sum(rcC),
    bruta = tIng - tCost,
    tAdm = sum(adm),
    oper = bruta - tAdm,
    nonop = sum(nI) - sum(nC),
    neta = oper + nonop;
  const fijos = L.filter(
      (e) => ["cost", "adm"].includes(e.sec) && e.fijo,
    ).reduce((s, e) => s + e.val, 0),
    even = tCost - sum(rcC) + tAdm - fijos;
  return {
    L,
    ing,
    rcI,
    cost,
    rcC,
    adm,
    nI,
    nC,
    cap,
    tIng,
    tCost,
    bruta,
    tAdm,
    oper,
    nonop,
    neta,
    fijos,
    even,
    tCap: sum(cap),
  };
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installReportesCalculoBase() {
  (function () {
    const M = MODS.gastos;
    const i = M.fields.findIndex((f) => f.k === "tipo");
    if (i >= 0 && !M.fields.find((f) => f.k === "naturaleza"))
      M.fields.splice(i + 1, 0, {
        k: "naturaleza",
        l: ["Naturaleza (para reportes)", "Nature (for reports)"],
        t: "sel",
        opts: () => [
          ["", T("Según el tipo (automático)", "By type (automatic)")],
          ["Fijo", T("Fijo / recurrente", "Fixed / recurring")],
          ["Eventual", T("Eventual", "One-off")],
          ["Inversión", T("Inversión de capital", "Capital investment")],
        ],
        w: 2,
      });
  })();
}

export {
  FIN_TIPO,
  FIN_FIJOS,
  FIN_CAJA,
  FIN_ING,
  finMonths,
  finShift,
  finData,
  finAgg,
  installReportesCalculoBase,
};
