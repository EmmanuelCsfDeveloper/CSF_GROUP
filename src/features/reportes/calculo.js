import { load } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { num, r2, today } from "../../core/utils.js";
import { cvFinLoad } from "../compraventa/utilidad.js";
import { gEmp } from "../gastos/por-empresa.js";
import { adicLines } from "../ingresos/conceptos-multiples.js";
import { iEmp } from "../ingresos/por-empresa.js";
import { FIN_TIPO } from "./calculo-base.js";
import { canCost, rcCost, rcLoad, rcValor } from "../revcore/datos.js";

/* ===================== REPORTES FINANCIEROS v2 ===================== */
const FIN_START = "2025-09";

const FX = {
  U: (s) =>
    String(s || "")
      .toUpperCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim(),
};

function finClassG(d) {
  const U = FX.U(d.tipoOrig),
    t = d.tipo || "",
    tx = FX.U(
      (d.proveedor || "") + " " + (d.obs || "") + " " + (d.referencia || ""),
    );
  const moto =
    /MOTO|DUCATI|KTM|YAMAHA|HONDA|CFMOTO|TRIUMPH|BMW|SUZUKI|KAWASAKI|BAJAJ/.test(
      tx,
    );
  if (d.naturaleza === "Inversión")
    return [
      "inv",
      moto
        ? "Compra de motos"
        : /SEGURO/.test(U + tx)
          ? "Seguros de motos"
          : "Otras inversiones",
    ];
  if (t === "Lavada") return ["var", "Lavado de motos"];
  if (t === "Multa") return ["var", "Pago de multas"];
  if (
    t === "Compra moto" ||
    /^MOTOCI|^MOTOCILCETA$|^BIKES$|^INVERSION$|^ADUANA$/.test(U) ||
    (/^(COMPRA|COPRA|COMPRA BIEN)$/.test(U) && moto)
  )
    return ["inv", "Compra de motos"];
  if (/^SEGURO/.test(U) || t === "Seguros") return ["inv", "Seguros de motos"];
  if (
    /^(IMPUESTOS|DOCUMENTOS|TRAMITE|RENOVACION)$/.test(U) ||
    ["Impuestos", "Trámites"].includes(t)
  )
    return ["inv", "Impuestos, matrículas y trámites"];
  if (t === "Remodelaciones locativas")
    return ["inv", "Remodelaciones locativas"];
  if (t === "Papelería") return ["var", "Papelería"];
  if (/GROUM|TELSYS|TECNICARPAS/.test(tx))
    return ["inv", "Adecuación de locales y equipos"];
  if (
    /^(ALQUILER|ARRIENDO|LEASING)$/.test(U) ||
    t === "Alquiler local" ||
    /ARRIENDO|INMOBILIARI/.test(tx)
  )
    return ["fijo", "Alquiler del local"];
  if (U === "SALARIO PUBLICIDAD")
    return ["fijo", "Personal publicidad y fotografía"];
  if (
    t === "Nómina" ||
    /^(HORAS EXTRA|EXTRAS|EXTRA|DOTACION|EXAMENES|EXAMENES MEDICOS|SALARIO|NOMINA)$/.test(
      U,
    )
  )
    return ["fijo", "Salarios y seguridad social"];
  if (U === "SERVICIOS PUBLICOS" || t === "Servicios públicos")
    return ["fijo", "Servicios públicos"];
  if (t === "GPS") return ["fijo", "GPS y rastreo"];
  if (d.naturaleza === "Fijo")
    return ["fijo", FIN_TIPO[t] ? FIN_TIPO[t][1] : "Otros costos fijos"];
  if (
    /^(SERVICIO|SERVICIOS|SERVICES|MAINTENANCE|MAINTENANCES|MANTENIMIENTO|REPARACION|TALLER|INSTALACION|ACCIDENTE)$/.test(
      U,
    ) ||
    ["Servicio/Mantenimiento", "Reparación"].includes(t)
  )
    return ["var", "Mantenimientos y servicios técnicos"];
  if (
    /^(REPUESTO|REPUESTOS|RESPUESTO|REOUESTOS|SPARE PARTS|INSUMOS|HERRAMIENTA)$/.test(
      U,
    ) ||
    t === "Repuestos"
  )
    return ["var", "Repuestos"];
  if (/^(PUBLICIDAD|MARKETING|CAJAS)$/.test(U) || t === "Publicidad")
    return ["var", "Campañas publicitarias"];
  if (U === "CASCOS") return ["var", "Cascos"];
  if (
    U === "ACCESORIOS" ||
    t === "Accesorios" ||
    /^(COMPRA|COPRA|COMPRA BIEN|COMPRAS)$/.test(U)
  )
    return ["var", "Accesorios y dotación de alquiler"];
  if (/^MULTA/.test(U)) return ["var", "Multas (pagadas)"];
  if (
    /^(INTERNET|CELULAR|CELULAR INTERNET)$/.test(U) ||
    t === "Internet/Telefonía"
  )
    return ["var", "Celular e internet"];
  if (/^(GASOLINA|GASOLNA|FUEL)$/.test(U) || t === "Combustible")
    return ["var", "Gasolina"];
  if (U === "SOAT" || t === "SOAT") return ["var", "SOAT"];
  if (/^(LAVADERO|LAVADO|WASHING)$/.test(U)) return ["var", "Lavado de motos"];
  if (/^(BEBIDAS|DRINKS|REDBULL)$/.test(U) || t === "Aseo/Cafetería")
    return ["var", "Pagos varios"];
  if (/^(GRUA)$/.test(U) || t === "Transporte")
    return ["var", "Transporte y grúas"];
  if (/^VIAJE/.test(U) || t === "Viajes y viáticos")
    return ["var", "Viajes y viáticos"];
  return ["var", "Pagos varios"];
}

function finClassI(d) {
  const c = d.concepto || "",
    tx = FX.U((d.idVenta || "") + " " + (d.ref || "") + " " + (d.obs || ""));
  if (c === "Venta moto" || c === "Comisión venta moto") return null;
  if (c === "Lavada") return "Lavadero";
  if (c === "Combustible") return "Gasolina";
  if (/RETRASO/.test(tx)) return "Alquiler";
  if (/LAVAD/.test(tx)) return "Lavadero";
  if (/GASOL/.test(tx)) return "Gasolina";
  if (c === "Multa" || /MULTA/.test(tx)) return "Pago de multas (recobro)";
  if (c === "Daños" || c === "Depósito afectado" || /DANO/.test(tx))
    return "Daños de motocicletas";
  if (
    c === "Venta accesorio" ||
    (!/^RET/.test(tx) &&
      /TRAJE|BOTA|CHAQUETA|SLIDER|CASCO|GUANTE|VENTA|ACCESORI|CAMISETA|PASAMONT|IMPERMEABLE/.test(
        tx,
      ))
  )
    return "Accesorios varios";
  if (
    ["Alquiler", "Horas extra"].includes(c) ||
    /RET|EXTEN|EXTTEN|ALQUIL|HORA|PAGO DIA|^\d{6,}/.test(tx)
  )
    return "Alquiler";
  return "Otros ingresos";
}

const FIN_CAJA2 = {
  Transporte: ["var", "Transporte y grúas"],
  Mensajería: ["var", "Pagos varios"],
  "Aseo/Cafetería": ["var", "Pagos varios"],
  Papelería: ["var", "Pagos varios"],
  Alimentación: ["var", "Pagos varios"],
  Repuestos: ["var", "Repuestos"],
  Mantenimiento: ["var", "Mantenimientos y servicios técnicos"],
  Combustible: ["var", "Gasolina"],
  Trámites: ["inv", "Impuestos, matrículas y trámites"],
  Otros: ["var", "Pagos varios"],
};

async function finLoad2() {
  const [G, I, C, A] = await Promise.all([
    load("gastos"),
    load("ingresos"),
    load("caja").catch(() => []),
    load("fin_ajuste").catch(() => []),
  ]);
  let RC = [],
    CV = [],
    cvf = {};
  if (lvl("revcore") >= 1) {
    await rcLoad();
    RC = S.cache.revcore || [];
  }
  if (lvl("compraventa") >= 1) {
    CV = await load("cventa");
    try {
      cvf = await cvFinLoad(true);
    } catch (_) {}
  }
  const E = [],
    Q = [];
  const okYM = (ym) => /^\d{4}-\d{2}$/.test(ym);
  const td = today();
  const push = (o) => {
    if (!o.v) return;
    if (!okYM(o.ym)) {
      Q.push(
        Object.assign({ prob: T("Sin fecha válida", "No valid date") }, o),
      );
      return;
    }
    if (o.ym < FIN_START || o.f > td) {
      Q.push(
        Object.assign(
          {
            prob:
              o.f > td
                ? T("Fecha futura", "Future date")
                : T(
                    "Anterior al inicio de operación (sep 2025)",
                    "Before operations start",
                  ),
          },
          o,
        ),
      );
      return;
    }
    if (!["MED", "BOG"].includes(o.sede)) {
      Q.push(Object.assign({ prob: T("Sin sede", "No location") }, o));
      return;
    }
    E.push(o);
  };
  for (const r of I) {
    const d = r.data;
    if (iEmp(d) !== "CSF Rentals") continue;
    let v =
      num(d.total) ||
      r2(num(d.cantidad || 1) * num(d.precio) * (1 + num(d.ivaPct) / 100));
    let cat = finClassI(d);
    if (!cat) continue;
    for (const a of adicLines(d)) {
      const c2 = finClassI({ concepto: a.concepto }) || "Otros ingresos";
      push({
        k: "ing",
        cat: c2,
        v: a.total,
        ym: String(d.fecha || "").slice(0, 7),
        f: d.fecha || "",
        sede: r.sede,
        placa: d.placa,
        cli: d.cliente,
        id: r.id,
        mod: "ingresos",
        desc: `${d.cliente || ""} · ${d.idVenta || ""}`,
      });
      v = r2(v - a.total);
    }
    if (num(d.dwValor) > 0) {
      const dwt = r2(num(d.dwValor) * (1 + num(d.ivaPct) / 100));
      push({
        k: "ing",
        cat: "Damage Waiver",
        v: dwt,
        ym: String(d.fecha || "").slice(0, 7),
        f: d.fecha || "",
        sede: r.sede,
        placa: d.placa,
        cli: d.cliente,
        id: r.id,
        mod: "ingresos",
        desc: `${d.cliente || ""} · ${d.idVenta || ""}`,
      });
      v = r2(v - dwt);
    }
    const txI = FX.U(d.idVenta || "");
    if (cat === "Lavadero" && /GAS/.test(txI) && v > 40000) {
      const lav = 40000 * Math.max(1, Math.round(num(d.cantidad || 1)));
      push({
        k: "ing",
        cat: "Lavadero",
        v: Math.min(lav, v),
        ym: String(d.fecha || "").slice(0, 7),
        f: d.fecha || "",
        sede: r.sede,
        placa: d.placa,
        cli: d.cliente,
        id: r.id,
        mod: "ingresos",
        desc: `${d.cliente || ""} · ${d.idVenta || ""}`,
      });
      if (v > lav)
        push({
          k: "ing",
          cat: "Gasolina",
          v: v - lav,
          ym: String(d.fecha || "").slice(0, 7),
          f: d.fecha || "",
          sede: r.sede,
          placa: d.placa,
          cli: d.cliente,
          id: r.id,
          mod: "ingresos",
          desc: `${d.cliente || ""} · ${d.idVenta || ""}`,
        });
      continue;
    }
    push({
      k: "ing",
      cat,
      v,
      ym: String(d.fecha || "").slice(0, 7),
      f: d.fecha || "",
      sede: r.sede,
      placa: d.placa,
      cli: d.cliente,
      id: r.id,
      mod: "ingresos",
      desc: `${d.cliente || ""} · ${d.idVenta || ""}`,
    });
  }
  for (const r of G) {
    const d = r.data;
    if (gEmp(d) !== "CSF Rentals") continue;
    const [g, cat] = finClassG(d);
    push({
      k: g,
      cat,
      v: num(d.conIva),
      ym: String(d.fecha || "").slice(0, 7),
      f: d.fecha || "",
      sede: r.sede,
      id: r.id,
      mod: "gastos",
      desc: `${d.proveedor || ""} · ${d.tipoOrig || d.tipo || ""}`,
      orig: d.tipoOrig || d.tipo,
    });
  }
  for (const r of C) {
    const d = r.data;
    if (d.gastoId || d.ingresoId) continue;
    if (d.tipo === "Egreso") {
      const [g, cat] = FIN_CAJA2[d.clase] || ["var", "Pagos varios"];
      push({
        k: g,
        cat,
        v: num(d.valor),
        ym: String(d.fecha || "").slice(0, 7),
        f: d.fecha || "",
        sede: r.sede,
        id: r.id,
        mod: "caja",
        desc: T("Caja menor: ", "Petty cash: ") + (d.concepto || ""),
      });
    } else if (!["Fondeo inicial", "Reposición"].includes(d.clase))
      push({
        k: "ing",
        cat: "Otros ingresos",
        v: num(d.valor),
        ym: String(d.fecha || "").slice(0, 7),
        f: d.fecha || "",
        sede: r.sede,
        id: r.id,
        mod: "caja",
        desc: T("Caja menor: ", "Petty cash: ") + (d.concepto || ""),
      });
  }
  for (const r of A) {
    const d = r.data;
    push({
      k: d.grupo || "fijo",
      cat: d.concepto || "Salarios y seguridad social",
      v: num(d.valor),
      ym: d.ym,
      f: d.ym + "-01",
      sede: d.sede,
      id: r.id,
      mod: "fin_ajuste",
      desc:
        T("Ajuste manual", "Manual adjustment") +
        (d.nota ? " · " + d.nota : ""),
      aj: 1,
    });
  }
  for (const u of RC) {
    const v = u.data.venta;
    if (u.data.kind !== "unit" || u.data.estado !== "Vendido" || !v) continue;
    const ym = String(v.fecha || "").slice(0, 7);
    const sd = u.data.loc || "MED";
    push({
      k: "o_ing",
      cat: "Revcore · ventas",
      v: rcValor(v) + num(v.envio),
      ym,
      f: v.fecha,
      sede: sd,
      mod: "revcore",
      id: u.id,
    });
    if (canCost())
      push({
        k: "o_cost",
        cat: "Revcore · costo de ventas",
        v: rcCost(u) + num(v.envioCosto),
        ym,
        f: v.fecha,
        sede: sd,
        mod: "revcore",
        id: u.id,
      });
  }
  if (lvl("software") >= 1) {
    await load("software").catch(() => []);
    for (const r of S.cache.software || []) {
      const d = r.data;
      if (d.kind !== "venta" || d.anulada) continue;
      const ym = String(d.fecha || "").slice(0, 7);
      push({
        k: "o_ing",
        cat: "CSF Software · ventas",
        v: r2(num(d.total) - num(d.iva)),
        ym,
        f: d.fecha,
        sede: "MED",
        mod: "software",
        id: r.id,
      });
      push({
        k: "o_cost",
        cat: "CSF Software · costo de ventas",
        v: num(d.costo),
        ym,
        f: d.fecha,
        sede: "MED",
        mod: "software",
        id: r.id,
      });
    }
  }
  for (const r of CV) {
    const v = r.data.venta;
    if (r.data.estado !== "Vendida" || !v) continue;
    const ym = String(v.fecha || "").slice(0, 7);
    const consig = r.data.origen === "Consignación" && !r.data.motoId;
    const f = cvf[r.id] || {};
    push({
      k: "o_ing",
      cat: consig ? "Compraventa · comisiones" : "Compraventa · venta de motos",
      v: consig ? num(v.comision) : num(v.valor),
      ym,
      f: v.fecha,
      sede: r.sede,
      mod: "cventa",
      id: r.id,
    });
    if (!consig) {
      const c = num((v.fin || {}).compra != null ? v.fin.compra : f.compra);
      push({
        k: "o_cost",
        cat: "Compraventa · costo de motos vendidas",
        v: c,
        ym,
        f: v.fecha,
        sede: r.sede,
        mod: "cventa",
        id: r.id,
      });
    }
    const tr2 = num(v.gastosTraspaso),
      trC =
        v.pagaTraspaso === "CSF"
          ? tr2
          : v.pagaTraspaso === "Mitad y mitad"
            ? Math.round(tr2 / 2)
            : 0;
    push({
      k: "o_cost",
      cat: "Compraventa · traspasos asumidos",
      v: trC,
      ym,
      f: v.fecha,
      sede: r.sede,
      mod: "cventa",
      id: r.id,
    });
  }
  return { E, Q, G, I };
}

function finAgg2(E, months, sede) {
  const set = new Set(months);
  const L = E.filter((e) => set.has(e.ym) && (!sede || e.sede === sede));
  const by = (k) => {
    const m = {};
    for (const e of L.filter((e) => e.k === k))
      m[e.cat] = (m[e.cat] || 0) + e.v;
    return m;
  };
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  const ing = by("ing"),
    fijo = by("fijo"),
    vr = by("var"),
    inv = by("inv"),
    oi = by("o_ing"),
    oc = by("o_cost");
  const tI = sum(ing),
    tF = sum(fijo),
    tV = sum(vr),
    tInv = sum(inv),
    tOI = sum(oi),
    tOC = sum(oc);
  return {
    L,
    ing,
    fijo,
    var: vr,
    inv,
    oi,
    oc,
    tI,
    tF,
    tV,
    tC: tF + tV,
    op: tI - tF - tV,
    tInv,
    tOI,
    tOC,
    otro: tOI - tOC,
    alq: ing["Alquiler"] || 0,
    neto: tI - tF - tV + tOI - tOC,
  };
}

export { FIN_START, FX, finClassG, finClassI, FIN_CAJA2, finLoad2, finAgg2 };
