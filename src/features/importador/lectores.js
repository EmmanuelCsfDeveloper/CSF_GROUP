import { motoBy } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import {
  diffD,
  iso,
  norm,
  num,
  pad,
  plateN,
  today,
  uid,
} from "../../core/utils.js";
import { isGastoBase } from "./vista.js";

/* ================= IMPORTADOR DE EXCEL ================= */
const BOG_PLATES = new Set([
  "YHN47H",
  "FGU59I",
  "FGW23I",
  "CKT60I",
  "YKE17H",
  "UEL12H",
  "QIW83H",
  "NZL11H",
  "VCU54H",
  "AJD76I",
  "NYT44H",
  "BTB48I",
  "HVI50I",
  "VEL22H",
  "HUX09I",
]);

const PLATE_RE = /^[A-Z]{3}\d{2}[A-Z0-9]?$/;

function xd(v) {
  // any cell -> ISO date or ''
  if (v == null || v === "") return "";
  if (v instanceof Date) {
    if (isNaN(v)) return "";
    const w = new Date(v.getTime() + 12 * 3600e3);
    const y = w.getFullYear();
    if (y < 2015 || y > 2035) return "";
    return iso(w);
  }
  if (typeof v === "number") {
    if (v > 40000 && v < 60000) {
      const d = new Date(Date.UTC(1899, 11, 30) + v * 864e5);
      return (
        d.getUTCFullYear() +
        "-" +
        pad(d.getUTCMonth() + 1) +
        "-" +
        pad(d.getUTCDate())
      );
    }
    return "";
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
  if (m) {
    const y = +m[3];
    if (y < 2015 || y > 2035) return "";
    return y + "-" + pad(+m[2]) + "-" + pad(+m[1]);
  }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m && +m[1] > 2014 && +m[1] < 2036) return m[0];
  return "";
}

function xt(v) {
  // time
  if (v == null || v === "") return "";
  if (v instanceof Date) {
    let mins =
      Math.round(
        (v.getHours() * 60 + v.getMinutes() + v.getSeconds() / 60) / 5,
      ) * 5;
    if (mins >= 1440) mins = 1435;
    return pad(Math.floor(mins / 60)) + ":" + pad(mins % 60);
  }
  if (typeof v === "number" && v < 1) {
    const mins = Math.round(v * 1440);
    return pad(Math.floor(mins / 60)) + ":" + pad(mins % 60);
  }
  const s = String(v).trim().toUpperCase();
  const m = s.match(
    /^(\d{1,2})(?::(\d{2}))?\s*(AM|PM|A\.?\s?M\.?|P\.?\s?M\.?)?/,
  );
  if (!m) return "";
  let h = +m[1];
  const mi = m[2] ? +m[2] : 0;
  if (m[3] && /P/.test(m[3]) && h < 12) h += 12;
  if (m[3] && /A/.test(m[3]) && h === 12) h = 0;
  if (h > 23) return "";
  return pad(h) + ":" + pad(mi);
}

function xn(v) {
  if (v == null || v === "") return 0;
  if (typeof v === "number") return v;
  const s = String(v).replace(/[$\s]/g, "");
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s))
    return parseFloat(s.replace(/\./g, "").replace(",", "."));
  return num(s);
}

const xs = (v) =>
  v == null ? "" : (v instanceof Date ? xd(v) : String(v)).trim();

const hN = (v) => norm(xs(v)).replace(/\s+/g, " ").trim();

function findHdr(rows, keys, from = 0, win = 60) {
  for (let i = from; i < Math.min(rows.length, from + win); i++) {
    const r = (rows[i] || []).map(hN);
    if (keys.every((k) => r.some((c) => c.includes(k)))) return i;
  }
  return -1;
}

function colMap(hdr, spec) {
  const h = hdr.map(hN);
  const o = {};
  for (const [k, syn] of Object.entries(spec)) {
    o[k] = -1;
    for (const s of syn) {
      const i = h.findIndex((c) => c === s);
      if (i >= 0) {
        o[k] = i;
        break;
      }
    }
    if (o[k] < 0)
      for (const s of syn) {
        const i = h.findIndex((c) => c.includes(s));
        if (i >= 0) {
          o[k] = i;
          break;
        }
      }
  }
  return o;
}

const g = (row, i) => (i >= 0 ? row[i] : null);

function plateFrom(...vals) {
  for (const v of vals) {
    const s = String(v || "").toUpperCase();
    const m = s.match(/\b[A-Z]{3}\d{2}[A-Z]\b/g);
    if (m)
      for (const p of m) {
        if (motoBy(p)) return p;
      }
  }
  for (const v of vals) {
    const p = plateN(v);
    if (PLATE_RE.test(p)) return p;
  }
  return "";
}

const GTIPO = [
  [/REPUEST/, "Repuestos"],
  [/MANTEN|SERVIC|MAINTEN/, "Servicio/Mantenimiento"],
  [/REPARA|REPAIR/, "Reparación"],
  [/GASOL|FUEL|COMBUST|ACPM/, "Combustible"],
  [/ACCESOR/, "Accesorios"],
  [/SOAT/, "SOAT"],
  [/IMPUEST|ADUANA|TAX/, "Impuestos"],
  [/SEGUR|INSURANCE/, "Seguros"],
  [/TRAMIT|MATRICUL|DOCUMENT/, "Trámites"],
  [/GPS/, "GPS"],
  [
    /REMODELA|ADECUACI|LOCATIV|OBRA CIVIL|CONSTRUCC/,
    "Remodelaciones locativas",
  ],
  [/ALQUILER|LEASING|ARRIEND|RENT/, "Alquiler local"],
  [/SERVICIOS PUBL|SERVICIOS$|ENERGIA|AGUA|UTILIT/, "Servicios públicos"],
  [/NOMINA|SALARI|PAYROLL|EXAMEN/, "Nómina"],
  [/ASEO|CAFET|CLEAN/, "Aseo/Cafetería"],
  [/PAPELER|STATIONER|FOTOCOP|IMPRESI|TONER/, "Papelería"],
  [/UBER|TAXI|TRANSPOR|DOMICIL|ENVIO/, "Transporte"],
  [/PUBLICID|MARKETING/, "Publicidad"],
  [/COMPRA/, "Compra moto"],
];

const mapTipo = (s) => {
  const u = String(s || "").toUpperCase();
  for (const [re, v] of GTIPO) if (re.test(u)) return v;
  return "Otros";
};

const PARSERS = [
  {
    id: "motos",
    l: [
      "Inventario de motos y hojas de vida",
      "Motorcycle inventory & service records",
    ],
    detect: (wb) =>
      wb.SheetNames.some((n) => {
        const r = wb._rows(n);
        return findHdr(r, ["plate", "vin", "soat"]) >= 0;
      }),
    parse: (wb) => {
      const out = { motos: [], hv: [] };
      const seen = new Set();
      const cmap = {
        CARRERAS: ["Carreras", "Disponible"],
        "NO USO": ["Personal", "Fuera de servicio"],
        "NO RENTA": ["Personal", "Disponible"],
        "PERSONAL DAVE": ["Personal", "Disponible"],
        VENDIDAS: ["Flota alquiler", "Vendida"],
      };
      const add = (row, uso, estado, propI, segI, llI, fcI) => {
        const pl = plateN(row[2]);
        if (!pl || seen.has(pl) || !/[A-Z]/.test(pl)) return;
        seen.add(pl);
        const seg = xs(row[segI]).toUpperCase();
        let est = estado,
          u = uso;
        if (/ACCIDENT/.test(seg) && est === "Disponible") est = "Accidentada";
        if (seg === "CARRERAS") u = "Carreras";
        const yr =
          typeof row[0] === "number" && row[0] > 1990 && row[0] < 2035
            ? row[0]
            : "";
        const prop = xs(g(row, propI));
        const d = {
          placa: pl,
          marca: xs(row[1]),
          modelo: xs(row[3]),
          anio: yr,
          vin: /^(0|PENDIENTE)$/i.test(xs(row[4]))
            ? ""
            : xs(row[4]).toUpperCase(),
          cc: xs(row[5]),
          gps: /yes|si|sí/i.test(xs(row[7])) ? "Sí" : "No",
          reposicion: xn(row[8]) || "",
          diaria: xn(row[9]) || "",
          semanal: xn(row[10]) || "",
          soat: xd(row[11]),
          tecno: xd(row[12]),
          seguroValor: typeof row[13] === "number" ? row[13] : "",
          seguroTipo: /RIESGO/.test(seg) ? "Todo riesgo" : "",
          llaves: xs(g(row, llI)),
          propietario: /COMPRAVENTA/i.test(prop)
            ? "Compraventa"
            : /SOFTWARE/i.test(prop)
              ? "Software"
              : /INVEST/i.test(prop)
                ? "Investments"
                : prop
                  ? "Rentals"
                  : "",
          uso: u,
          estado: est,
          fechaCompra: xd(g(row, fcI)),
          src: "excel",
        };
        for (const k in d) if (d[k] === "") delete d[k];
        out.motos.push({
          sede: BOG_PLATES.has(pl) ? "BOG" : "MED",
          ref: pl,
          data: d,
          priv: xn(row[6]) ? { precioCompra: xn(row[6]) } : null,
        });
      };
      for (const n of wb.SheetNames) {
        const r = wb._rows(n);
        const hi = findHdr(r, ["plate", "vin", "soat"]);
        if (hi < 0) continue;
        if (/personal/i.test(n)) {
          let cat = null;
          for (let i = hi + 1; i < r.length; i++) {
            const row = r[i] || [];
            const c0 = xs(row[0]).toUpperCase();
            if (cmap[c0]) {
              cat = cmap[c0];
              continue;
            }
            if (cat && row[2]) add(row, cat[0], cat[1], 16, 15, null, null);
          }
        } else if (r[hi + 2] && findHdr(r, ["tipo servicio"]) < 0) {
          for (let i = hi + 1; i < r.length; i++) {
            const row = r[i] || [];
            if (row[2])
              add(row, "Flota alquiler", "Disponible", 17, 15, 16, 18);
          }
        }
      }
      for (const n of wb.SheetNames) {
        const r = wb._rows(n);
        const hi = findHdr(r, ["tipo servicio"]);
        if (hi < 0) continue;
        let pl = plateN(n);
        if (!PLATE_RE.test(pl) && !/^[A-Z]{3}\d{3}$/.test(pl))
          pl = plateN((r[1] || [])[2]);
        if (!pl) continue;
        for (let i = 0; i < hi; i++) {
          const row = (r[i] || []).map(xs).join(" ");
          const m = row.match(/FECHA COMPRA\s*(\d{1,2}\/\d{1,3}\/\d{4})/i);
          if (m) {
            const mo = out.motos.find((x) => x.ref === pl);
            const dd = xd(m[1]);
            if (mo && dd && !mo.data.fechaCompra) mo.data.fechaCompra = dd;
          }
        }
        for (let i = hi + 1; i < r.length; i++) {
          const row = r[i] || [];
          const tipo = xs(row[1]),
            desc = xs(row[2]);
          const vals = [row[3], row[6], row[8], row[10], row[11]].map(xn);
          if (!tipo && !desc && !vals.some(Boolean)) continue;
          const d = {
            placa: pl,
            fecha: xd(row[0]),
            tipo: tipo || T("Servicio", "Service"),
            desc,
            precio: vals[0] || "",
            prov: xs(row[4]),
            repDesc: xs(row[5]),
            repPrecio: vals[1] || "",
            otrosDesc: xs(row[7]),
            otrosPrecio: vals[2] || "",
            factura: xs(row[9]),
            conIva: vals[3] || "",
            sinIva: vals[4] || "",
            fEntrega: xd(row[12]),
            obs: xs(row[13]),
            src: "excel",
          };
          const km = (d.obs + " " + d.desc + " " + d.tipo).match(
            /(\d[\d.]{2,})\s*KMS?/i,
          );
          if (km) d.km = num(km[1].replace(/\./g, ""));
          for (const k in d) if (d[k] === "") delete d[k];
          out.hv.push({ ref: pl, data: d });
        }
      }
      return out;
    },
  },
  {
    id: "gastos",
    l: ["Gastos y costos", "Expenses"],
    detect: (wb) =>
      !wb.SheetNames.some((n) => findHdr(wb._rows(n), ["plate", "vin"]) >= 0) &&
      wb.SheetNames.some((n) => {
        const r = wb._rows(n);
        return findHdr(r, ["proveedor", "factura"]) >= 0 || isGastoBase(r);
      }),
    parse: (wb, sede) => {
      const out = { gastos: [] };
      for (const n of wb.SheetNames) {
        const r = wb._rows(n);
        if (findHdr(r, ["tipo servicio"]) >= 0) continue;
        let hi = findHdr(r, ["proveedor", "factura"]);
        let cm;
        if (hi < 0) {
          if (!isGastoBase(r)) continue;
          cm = {
            fecha: 0,
            prov: 1,
            tipo: 2,
            fac: 3,
            sin: 4,
            con: 5,
            ref: 6,
            obs: 7,
            pago: -1,
          };
          hi = -1;
        } else {
          cm = colMap(r[hi], {
            fecha: ["fecha"],
            prov: ["proveedor"],
            tipo: ["tipo"],
            fac: ["n. factura", "factura"],
            sin: ["valor factura sin iva", "sin iva"],
            con: ["valor factura con iva", "con iva"],
            pago: ["pago"],
            ref: ["referencia"],
            obs: ["observaciones"],
          });
        }
        if (r[hi + 1] && hi >= 0 && findHdr([r[hi]], ["fecha"]) < 0) continue;
        for (let i = hi + 1; i < r.length; i++) {
          const row = r[i] || [];
          const f = xd(row[cm.fecha]);
          const prov = xs(g(row, cm.prov));
          if (!f || !prov || /^fecha/i.test(prov)) continue;
          let con = xn(g(row, cm.con)),
            sin = xn(g(row, cm.sin));
          if (!con && cm.pago >= 0) con = sin = xn(row[cm.pago]);
          if (!con && sin) con = sin;
          if (!con) continue;
          const ref = xs(g(row, cm.ref)),
            obs = xs(g(row, cm.obs)),
            tipoRaw = xs(g(row, cm.tipo));
          const d = {
            fecha: f,
            proveedor: prov.toUpperCase(),
            tipo: mapTipo(tipoRaw + " " + (tipoRaw ? "" : ref)),
            tipoOrig: tipoRaw,
            nfactura: /^(NA|UNK|-)$/i.test(xs(g(row, cm.fac)))
              ? ""
              : xs(g(row, cm.fac)).replace(/\.0$/, ""),
            sinIva: sin || "",
            conIva: con,
            referencia: ref,
            obs,
            placa: plateFrom(ref, obs),
            src: "excel",
          };
          for (const k in d) if (d[k] === "") delete d[k];
          out.gastos.push({ sede, ref: d.placa || null, data: d });
        }
      }
      return out;
    },
  },
  {
    id: "ingresos",
    l: ["Ventas e ingresos", "Sales & income"],
    detect: (wb) =>
      wb.SheetNames.some((n) => findHdr(wb._rows(n), ["id venta"]) >= 0),
    parse: (wb, sede) => {
      const out = { ingresos: [] };
      const CON = [
        [/ALQUIL|RENT/, "Alquiler"],
        [/HORA/, "Horas extra"],
        [/MULTA/, "Multa"],
        [/DAÑO|DANO|DAMAGE/, "Daños"],
        [/DEPOSIT/, "Depósito afectado"],
        [/ACCESOR|CASCO|GUANTE/, "Venta accesorio"],
        [/VENTA MOTO|COMPRAVENTA/, "Venta moto"],
      ];
      for (const n of wb.SheetNames) {
        const r = wb._rows(n);
        let hi = -1;
        while ((hi = findHdr(r, ["id venta"], hi + 1, 1e6)) >= 0) {
          const cm = colMap(r[hi], {
            fecha: ["fecha"],
            id: ["id venta"],
            cli: ["nombre del cliente", "cliente"],
            prod: ["producto"],
            ref: ["ref.", "ref"],
            cant: ["cantidad"],
            pu: ["precio unitario"],
            sin: ["venta sin iva", "subtotal"],
            placa: ["placa"],
            iva: ["iva (%)", "iva"],
            tot: ["total venta", "total"],
            pago: ["forma de pago"],
            vend: ["vendedor"],
            obs: ["observaciones"],
          });
          for (let i = hi + 1; i < r.length; i++) {
            const row = r[i] || [];
            if (findHdr([row], ["id venta"]) === 0) break;
            const f = xd(g(row, cm.fecha));
            const cli = xs(g(row, cm.cli));
            if (!f || !cli) continue;
            const prod = xs(g(row, cm.prod)).toUpperCase();
            let con = "Otro";
            for (const [re, v] of CON)
              if (re.test(prod)) {
                con = v;
                break;
              }
            let iv = xn(g(row, cm.iva));
            if (iv > 0 && iv < 1) iv = iv * 100;
            const cant = xn(g(row, cm.cant)) || 1;
            const pu = xn(g(row, cm.pu));
            let tot = xn(g(row, cm.tot));
            const sin = xn(g(row, cm.sin)) || cant * pu;
            if (!tot) tot = Math.round(sin * (1 + iv / 100));
            const d = {
              fecha: f,
              idVenta: xs(g(row, cm.id)),
              cliente: cli,
              concepto: con,
              ref: xs(g(row, cm.ref)),
              placa: plateFrom(g(row, cm.placa)),
              cantidad: cant,
              precio: pu || (cant ? Math.round(sin / cant) : sin),
              ivaPct: iv,
              sinIva: Math.round(sin),
              total: Math.round(tot),
              pago: xs(g(row, cm.pago)),
              vendedor: xs(g(row, cm.vend)),
              obs: [con === "Otro" ? prod : "", xs(g(row, cm.obs))]
                .filter((x) => x && x !== "NA")
                .join(" · "),
              src: "excel",
            };
            for (const k in d) if (d[k] === "" || d[k] == null) delete d[k];
            out.ingresos.push({ sede, ref: d.placa || null, data: d });
          }
        }
      }
      return out;
    },
  },
  {
    id: "reservas",
    l: ["Reservas", "Bookings"],
    detect: (wb) =>
      wb.SheetNames.some((n) => {
        const r = wb._rows(n);
        return (
          findHdr(r, ["placa", "hora", "cedula"]) >= 0 &&
          findHdr(r, ["fecha"]) >= 0
        );
      }),
    parse: (wb, sede) => {
      const out = { reservas: [] };
      const td = today();
      let lastCm = null;
      for (const n of wb.SheetNames) {
        const r = wb._rows(n);
        let hi = findHdr(r, ["placa", "hora", "cedula"]);
        const espera = /espera/i.test(n);
        let cm;
        if (hi < 0) {
          if (
            !lastCm ||
            !r.some(
              (row) =>
                row && xd(row[0]) && PLATE_RE.test(plateN(row[lastCm.placa])),
            )
          )
            continue;
          cm = lastCm;
          hi = -1;
        } else
          cm = colMap(r[hi], {
            fRec: ["fecha recogida", "fecha reserva"],
            hora: ["hora"],
            fDev: ["fecha devolucion", "fecha de regreso"],
            cli: ["nombre del arrendador", "nombre cliente", "nombre"],
            doc: ["cedula"],
            cel: ["celular", "numero / whatsapp", "whatsapp", "numero"],
            moto: ["moto", "motocicleta"],
            placa: ["placa"],
            dias: ["dias cobrados", "dias pagos", "dias"],
            ase: ["asesor", "responsable"],
            obs: ["observaciones"],
            fRes: ["fecha de reserva"],
          });
        if (cm.fRes === cm.fRec) cm.fRes = -1;
        lastCm = cm;
        for (let i = hi + 1; i < r.length; i++) {
          const row = r[i] || [];
          const cli = xs(g(row, cm.cli));
          if (!cli || /^nombre/i.test(cli)) continue;
          let fRec = xd(g(row, cm.fRec));
          let fDev = xd(g(row, cm.fDev));
          if (!fRec && espera) fRec = xd(g(row, cm.fRes));
          if (!fRec) continue;
          if (!fDev || fDev < fRec) fDev = fRec;
          const obsV = g(row, cm.obs);
          const pl = plateN(g(row, cm.placa));
          const d = {
            cliente: cli,
            doc: xs(g(row, cm.doc)).replace(/\.0$/, ""),
            cel: xs(g(row, cm.cel)).replace(/\.0$/, ""),
            fRec,
            hRec: xt(g(row, cm.hora)),
            fDev,
            placa: PLATE_RE.test(pl) ? pl : "",
            modelo: xs(g(row, cm.moto)),
            dias: xn(g(row, cm.dias)) || Math.max(1, diffD(fRec, fDev)),
            asesor: xs(g(row, cm.ase)),
            estado: espera
              ? "Lista de espera"
              : fDev < td
                ? "Finalizada"
                : "Confirmada",
            obs: typeof obsV === "number" ? "" : xs(obsV),
            total: typeof obsV === "number" && obsV > 1000 ? obsV : "",
            codigo: "R" + uid(),
            src: "excel",
          };
          for (const k in d) if (d[k] === "") delete d[k];
          out.reservas.push({ sede, ref: d.placa || null, data: d });
        }
      }
      return out;
    },
  },
  {
    id: "multas",
    l: ["Fotomultas", "Traffic fines"],
    detect: (wb) =>
      wb.SheetNames.some((n) => {
        const r = wb._rows(n);
        return findHdr(r, ["placa", "multa"]) >= 0;
      }),
    parse: (wb, sede) => {
      const out = { multas: [] };
      for (const n of wb.SheetNames) {
        const r = wb._rows(n);
        const hi = findHdr(r, ["placa", "multa"]);
        if (hi < 0) continue;
        const pagas = /pagas/i.test(n) && !/no pagas/i.test(n);
        const cm = colMap(r[hi], {
          cli: ["nombre"],
          placa: ["placa"],
          fecha: ["fecha multa", "fecha"],
          precio: ["valor real", "precio"],
          pagado: ["valor pagado", "precio pagado"],
          fpago: ["fecha de pago"],
          ciudad: ["ciudad"],
          numero: ["numero de multa", "numero de multa/comparendo", "numero"],
          emp: ["empresa"],
          tipo: ["tipo/ vel", "tipo"],
          tel: ["telefono"],
          correo: ["correo"],
          renta: ["numero de renta"],
          notas: ["notas"],
          fallidos: ["pagos fallidos"],
          mateo: ["notificado mateo", "fecha notificacion mateo"],
          cpago: ["cliente pago"],
          realizado: ["pago realizado"],
        });
        for (let i = hi + 1; i < r.length; i++) {
          const row = r[i] || [];
          const pl = plateN(g(row, cm.placa));
          if (!PLATE_RE.test(pl)) continue;
          const f = xd(g(row, cm.fecha));
          const numM = xs(g(row, cm.numero)).replace(/\.0$/, "");
          if (!f && !numM) continue;
          let vr = xn(g(row, cm.precio)),
            vp = xn(g(row, cm.pagado));
          if (vr && vr < 10000) vr = Math.round(vr * 1000);
          if (vp && vp < 10000) vp = Math.round(vp * 1000);
          const fp = xd(g(row, cm.fpago));
          const cp =
            cm.cpago >= 0 ? /^S/i.test(xs(g(row, cm.cpago))) : !!(fp || vp);
          const mt = g(row, cm.mateo);
          const rep = !!xs(mt);
          const d = {
            placa: pl,
            fMulta: f,
            numero: numM || "S/N-" + pl + "-" + f,
            ciudad: xs(g(row, cm.ciudad)),
            infraccion: xs(g(row, cm.tipo)),
            valorReal: vr || "",
            valorCobro: vp || vr || "",
            cliente: xs(g(row, cm.cli)),
            cel: xs(g(row, cm.tel)).replace(/\.0$/, ""),
            correo: xs(g(row, cm.correo)).toLowerCase(),
            contrato: xs(g(row, cm.renta)),
            empresa: xs(g(row, cm.emp)),
            notas: xs(g(row, cm.notas)),
            pagosFallidos: xs(g(row, cm.fallidos)),
            clientePago: cp ? "Sí" : "No",
            fPagoCliente: cp ? fp : "",
            respuesta: cp
              ? "Pagó"
              : xs(g(row, cm.notas))
                ? "No contesta"
                : "Sin contactar",
            reportada: rep || pagas ? "Sí" : "No",
            fReporte: xd(mt),
            proveedor: "Mateo",
            bajada: pagas || xs(g(row, cm.realizado)) ? "Sí" : "No",
            src: "excel",
          };
          for (const k in d) if (d[k] === "") delete d[k];
          out.multas.push({ sede, ref: pl, data: d });
        }
      }
      return out;
    },
  },
  {
    id: "depositos",
    l: ["Depósitos", "Deposits"],
    detect: (wb) =>
      wb.SheetNames.some(
        (n) =>
          findHdr(wb._rows(n), ["cliente", "valor", "contrato", "estado"]) >= 0,
      ),
    parse: (wb, sede) => {
      const out = { depositos: [] };
      for (const n of wb.SheetNames) {
        const r = wb._rows(n);
        const hi = findHdr(r, ["cliente", "valor", "contrato", "estado"]);
        if (hi < 0) continue;
        const cm = colMap(r[hi], {
          fr: ["dia renta"],
          cli: ["cliente"],
          doc: ["cedula", "licencia"],
          valor: ["valor"],
          tipo: ["tipo"],
          moto: ["moto"],
          placa: ["placa"],
          contrato: ["contrato"],
          fdev: ["fecha devolucion deposito", "fecha devolucion"],
          estado: ["estado"],
          cel: ["numero de contacto"],
          cuenta: ["numero de cuenta"],
          reg: ["valor a regresar"],
          ase: ["asesor responsable", "asesor"],
          obs: ["observaciones"],
        });
        for (let i = hi + 1; i < r.length; i++) {
          const row = r[i] || [];
          const cli = xs(g(row, cm.cli));
          const val = xn(g(row, cm.valor));
          if (!cli || !val) continue;
          const es = xs(g(row, cm.estado)).toLowerCase();
          const estado = /devuel/.test(es)
            ? "Devuelto"
            : /afect/.test(es)
              ? xn(g(row, cm.reg)) > 0
                ? "Afectado parcial"
                : "Afectado total"
              : "Retenido";
          const tp = xs(g(row, cm.tipo)).toLowerCase();
          const reg = xn(g(row, cm.reg));
          const fr = xd(g(row, cm.fr));
          const d = {
            fecha: fr || xd(g(row, cm.fdev)) || today(),
            fRenta: fr,
            cliente: cli,
            doc: xs(g(row, cm.doc)).replace(/\.0$/, ""),
            valor: val,
            tipo: /efect/.test(tp)
              ? "Efectivo"
              : /trans/.test(tp)
                ? "Transferencia"
                : "Tarjeta/Voucher",
            moto: xs(g(row, cm.moto)),
            placa: plateFrom(g(row, cm.placa)),
            contrato: xs(g(row, cm.contrato)),
            estado,
            fDev: estado !== "Retenido" ? xd(g(row, cm.fdev)) : "",
            fEstDev: estado === "Retenido" ? xd(g(row, cm.fdev)) : "",
            cel: xs(g(row, cm.cel)),
            cuenta: xs(g(row, cm.cuenta)),
            descuento: estado.startsWith("Afectado")
              ? Math.max(0, val - reg)
              : "",
            asesor: xs(g(row, cm.ase)),
            obs: xs(g(row, cm.obs)),
            src: "excel",
          };
          for (const k in d) if (d[k] === "") delete d[k];
          out.depositos.push({ sede, ref: null, data: d });
        }
      }
      return out;
    },
  },
  {
    id: "control",
    l: ["Registro y control de motos", "Service tickets"],
    detect: (wb) =>
      wb.SheetNames.some((n) => {
        const r = wb._rows(n);
        return (
          findHdr(r, ["placa", "taller"]) >= 0 ||
          findHdr(r, ["placa", "lugar", "responsable"]) >= 0
        );
      }),
    parse: (wb, sede0) => {
      const out = { control: [] };
      const mot = (s) => {
        const u = s.toUpperCase();
        return /REPAR|ACCIDENT|CHOC/.test(u)
          ? "Reparación"
          : /INSTAL/.test(u)
            ? "Instalación"
            : /REVIS/.test(u)
              ? "Revisión"
              : /GARANT/.test(u)
                ? "Garantía"
                : /PINT|LATON/.test(u)
                  ? "Latonería/Pintura"
                  : /SERVIC|MANTEN|ACEITE|PASTA|FRENO|LLANTA/.test(u)
                    ? "Mantenimiento"
                    : "Otro";
      };
      for (const n of wb.SheetNames) {
        const r = wb._rows(n);
        let hi = findHdr(r, ["placa", "taller"]);
        let hist = false;
        if (hi < 0) {
          hi = findHdr(r, ["placa", "lugar", "responsable"]);
          hist = true;
        }
        if (hi < 0) continue;
        const cm = hist
          ? colMap(r[hi], {
              fecha: ["fecha"],
              placa: ["placa"],
              tipo: [""],
              modelo: ["modelo"],
              lugar: ["lugar"],
              resp: ["responsable"],
              fret: ["fecha de retorno"],
              estado: ["estado"],
              obs: ["observaciones"],
            })
          : colMap(r[hi], {
              fecha: ["fecha"],
              hora: ["hora"],
              placa: ["placa"],
              estado: ["estado"],
              motivo: ["motivo"],
              cita: ["cita programada"],
              taller: ["taller"],
              contacto: ["encargado"],
              fest: ["fecha estimada"],
              fret: ["fecha retorno"],
              ereg: ["estado al regresar"],
              obs: ["observaciones"],
            });
        if (hist) {
          const h = r[hi].map(hN);
          cm.tipo = h.findIndex((c, i) => !c && i > cm.placa && i < cm.modelo);
        }
        for (let i = hi + 1; i < r.length; i++) {
          const row = r[i] || [];
          const pl = plateN(g(row, cm.placa));
          if (!PLATE_RE.test(pl)) continue;
          const m = motoBy(pl);
          let d;
          if (hist) {
            const tipo = xs(g(row, cm.tipo));
            d = {
              placa: pl,
              fRegistro: xd(g(row, cm.fecha)),
              motivo: mot(tipo + " " + xs(g(row, cm.obs))),
              detalle:
                [tipo, xs(g(row, cm.obs))].filter(Boolean).join(" · ") ||
                T("Registro histórico", "Historic record"),
              taller: xs(g(row, cm.lugar)),
              contacto: xs(g(row, cm.resp)),
              fRetorno: xd(g(row, cm.fret)),
              estadoRegreso: xs(g(row, cm.estado)),
              estado: "Culminada",
              interno: "No",
              src: "excel",
            };
          } else {
            const det = xs(g(row, cm.motivo));
            const es = xs(g(row, cm.estado)).toUpperCase();
            const fret = xd(g(row, cm.fret));
            const tal = xs(g(row, cm.taller));
            d = {
              placa: pl,
              fRegistro: xd(g(row, cm.fecha)) || today(),
              motivo: mot(det + " " + es),
              detalle: det || es || T("Pendiente", "Pending"),
              estado: fret
                ? "Culminada"
                : /TALLER/.test(es)
                  ? "En taller"
                  : xs(g(row, cm.cita))
                    ? "Cita programada"
                    : "Pendiente por enviar",
              taller: tal,
              interno: /CSF|INTERNO/i.test(tal) ? "Sí" : "No",
              contacto: xs(g(row, cm.contacto)),
              fEstRetorno: xd(g(row, cm.fest)),
              fRetorno: fret,
              estadoRegreso: xs(g(row, cm.ereg)),
              obs: [
                xs(g(row, cm.cita))
                  ? T("Cita: ", "Appt: ") + xs(g(row, cm.cita))
                  : "",
                es && !/TALLER/.test(es)
                  ? T("Estado en Excel: ", "Excel status: ") + es
                  : "",
                xs(g(row, cm.obs)),
              ]
                .filter(Boolean)
                .join(" · "),
              src: "excel",
            };
          }
          if (!d.fRegistro) d.fRegistro = today();
          for (const k in d) if (d[k] === "") delete d[k];
          out.control.push({
            sede: m ? m.sede : sede0,
            ref: pl,
            data: d,
          });
        }
      }
      return out;
    },
  },
  {
    id: "impuestos",
    l: [
      "Impuestos vehiculares (actualiza motos)",
      "Vehicle taxes (updates bikes)",
    ],
    detect: (wb) =>
      wb.SheetNames.some(
        (n) =>
          /gobern/i.test(n) &&
          findHdr(wb._rows(n), ["placa", "fecha pago"]) >= 0,
      ),
    parse: (wb) => {
      const out = { impuestos: [] };
      const n = wb.SheetNames.find((x) => /gobern/i.test(x));
      const r = wb._rows(n);
      const hi = findHdr(r, ["placa", "fecha pago"]);
      const cm = colMap(r[hi], {
        placa: ["placa"],
        fp: ["fecha pago"],
        precio: ["precio"],
      });
      for (let i = hi + 1; i < r.length; i++) {
        const row = r[i] || [];
        const pl = plateN(g(row, cm.placa));
        if (!PLATE_RE.test(pl)) continue;
        const fp = xd(g(row, cm.fp));
        out.impuestos.push({
          ref: pl,
          data: {
            impAnio: fp ? +fp.slice(0, 4) : "",
            impValor: xn(g(row, cm.precio)) || "",
            fPago: fp,
          },
        });
      }
      return out;
    },
  },
  {
    id: "pagos",
    l: ["Pagos mensuales", "Monthly payments"],
    detect: (wb) =>
      wb.SheetNames.some((n) => findHdr(wb._rows(n), ["referencia pago"]) >= 0),
    parse: (wb) => {
      const out = { pagos: [] };
      for (const n of wb.SheetNames) {
        const r = wb._rows(n);
        const hi = findHdr(r, ["referencia pago"]);
        if (hi < 0) continue;
        const cm = colMap(r[hi], {
          rep: ["representante"],
          doc: ["documento"],
          emp: ["empresa"],
          ref: ["referencia pago"],
          obs: ["observacion"],
        });
        let last = {};
        for (let i = hi + 1; i < r.length; i++) {
          const row = r[i] || [];
          const ref = xs(g(row, cm.ref)).replace(/\.0$/, "");
          if (!ref) continue;
          const rep = xs(g(row, cm.rep)) || last.rep,
            doc = xs(g(row, cm.doc)).replace(/\.0$/, "") || last.doc,
            emp = xs(g(row, cm.emp)) || last.emp;
          last = { rep, doc, emp };
          const obs = xs(g(row, cm.obs));
          out.pagos.push({
            sede: null,
            ref: null,
            data: {
              empresa: emp || T("Sin empresa", "No payee"),
              concepto: /INTERNET|CELULAR|TELEF/i.test(obs)
                ? "Internet/Telefonía"
                : "Otro",
              detalle: obs,
              representante: rep,
              documento: doc,
              referencia: ref,
              activo: "Sí",
              avisar: 3,
              medio: "En línea",
              obs: T(
                "Completa el valor y el día de vencimiento para activar la alerta.",
                "Fill in amount and due day to enable the alert.",
              ),
              src: "excel",
            },
          });
        }
      }
      return out;
    },
  },
  {
    id: "compras",
    l: ["Pedidos de motos", "Motorcycle orders"],
    detect: (wb) =>
      wb.SheetNames.some(
        (n) => findHdr(wb._rows(n), ["precio csf", "referencia"]) >= 0,
      ),
    parse: (wb) => {
      const out = { compras: [] };
      for (const n of wb.SheetNames) {
        const r = wb._rows(n);
        const hi = findHdr(r, ["precio csf", "referencia"]);
        if (hi < 0) continue;
        const cm = colMap(r[hi], {
          fp: ["fecha pedido"],
          emp: ["empresa"],
          ref: ["referencia"],
          pp: ["precio publico"],
          pc: ["precio csf"],
          ant: ["anticipo"],
          fa: ["fecha anticipo"],
          est: ["estado de la compra"],
          fe: ["fecha aprox"],
          docs: ["matricula"],
          obs: ["observaciones"],
        });
        for (let i = hi + 1; i < r.length; i++) {
          const row = r[i] || [];
          const emp = xs(g(row, cm.emp)),
            ref = xs(g(row, cm.ref));
          if (!emp || !ref) continue;
          const es = xs(g(row, cm.est)).toLowerCase();
          const ant = xn(g(row, cm.ant));
          const d = {
            fPedido: xd(g(row, cm.fp)),
            empresa: emp,
            referencia: ref,
            cantidad: 1,
            precioPublico: xn(g(row, cm.pp)) || "",
            precioCsf: xn(g(row, cm.pc)) || ant || "",
            anticipos: ant
              ? [
                  {
                    fecha: xd(g(row, cm.fa)) || xd(g(row, cm.fp)),
                    valor: ant,
                    medio: "Transferencia",
                    nota: T("Importado", "Imported"),
                  },
                ]
              : [],
            estado: /recib/.test(es)
              ? "Recibida"
              : /espera/.test(es)
                ? "En espera"
                : /pagad/.test(es)
                  ? "Pagada sin recibir"
                  : /separ/.test(es)
                    ? "Separada"
                    : /cancel/.test(es)
                      ? "Cancelada"
                      : "En negociación",
            fEntrega: xd(g(row, cm.fe)),
            docsPaga: /CSF/i.test(xs(g(row, cm.docs)))
              ? "CSF"
              : xs(g(row, cm.docs))
                ? "Concesionario"
                : "",
            obs: xs(g(row, cm.obs)),
            src: "excel",
          };
          for (const k in d) if (d[k] === "") delete d[k];
          out.compras.push({ sede: "MED", ref: null, data: d });
        }
      }
      return out;
    },
  },
  {
    id: "prestamos",
    l: ["Préstamos / compromisos", "Loans"],
    detect: (wb) =>
      wb.SheetNames.some(
        (n) => findHdr(wb._rows(n), ["referencia de compromiso"]) >= 0,
      ),
    parse: (wb) => {
      const out = { prestamos: [] };
      for (const n of wb.SheetNames) {
        const r = wb._rows(n);
        const hi = findHdr(r, ["referencia de compromiso"]);
        if (hi < 0) continue;
        const hr = r[hi] || [],
          dr = r[hi + 1] || [];
        const cuota = hr.map(xn).find((v, i) => i >= 4 && v > 0) || "";
        const total = xn(dr[2]);
        const refx = xs(dr[1]);
        const pagos = [];
        const fi = findHdr(r, ["fechas de las cuotas"]);
        if (fi >= 0)
          for (let i = fi + 1; i < r.length; i++) {
            const row = r[i] || [];
            const f = xd(row[1]);
            const v = xn(row[2]);
            if (!v) continue;
            pagos.push({
              fecha: f,
              valor: v,
              medio: "Otro",
              nota: xs(row[3]).slice(0, 120),
            });
          }
        if (!total) continue;
        out.prestamos.push({
          sede: null,
          ref: null,
          data: {
            responsable: n.trim(),
            tipo: "Empleado",
            referencia: refx || T("Varios", "Various"),
            total,
            valorCuota: cuota,
            periodicidad: "Mensual",
            fecha: pagos[0] ? pagos[0].fecha : "",
            pagos,
            obs: T(
              "Importado desde Excel. Revisa el número de cuotas y la fecha de la primera cuota para activar el plan.",
              "Imported from Excel. Check installments and first due date to enable the plan.",
            ),
            src: "excel",
          },
        });
      }
      return out;
    },
  },
  {
    id: "inasistencias",
    l: ["Inasistencias", "Absences"],
    detect: (wb) =>
      wb.SheetNames.some(
        (n) => findHdr(wb._rows(n), ["nombre del empleado"]) >= 0,
      ),
    parse: (wb, sede) => {
      const out = { inasistencias: [] };
      for (const n of wb.SheetNames) {
        const r = wb._rows(n);
        const hi = findHdr(r, ["nombre del empleado"]);
        if (hi < 0) continue;
        const cm = colMap(r[hi], {
          emp: ["nombre del empleado"],
          dep: ["departamento"],
          f: ["fecha de inasistencia", "fecha"],
          tipo: ["tipo de inasistencia"],
          mot: ["motivo"],
          jus: ["justificada"],
          h: ["horas perdidas"],
          obs: ["observaciones"],
        });
        const TP = [
          [/RETRA|TARD/, "Retraso"],
          [/PERMIS/, "Permiso"],
          [/INCAP|ENFERM/, "Incapacidad"],
          [/VACAC/, "Vacaciones"],
          [/LICEN/, "Licencia"],
          [/CALAM/, "Calamidad"],
        ];
        for (let i = hi + 1; i < r.length; i++) {
          const row = r[i] || [];
          const emp = xs(g(row, cm.emp));
          const f = xd(g(row, cm.f));
          if (!emp || !f) continue;
          const t = xs(g(row, cm.tipo)).toUpperCase();
          let tipo = "Falta";
          for (const [re, v] of TP)
            if (re.test(t)) {
              tipo = v;
              break;
            }
          const d = {
            empleado: emp,
            cargo: xs(g(row, cm.dep)),
            fDesde: f,
            tipo,
            motivo: xs(g(row, cm.mot)),
            justificada: /^S/i.test(xs(g(row, cm.jus))) ? "Sí" : "No",
            horas: xn(g(row, cm.h)) || "",
            obs: xs(g(row, cm.obs)).replace(/^N\/A$/i, ""),
            src: "excel",
          };
          for (const k in d) if (d[k] === "") delete d[k];
          out.inasistencias.push({ sede, ref: null, data: d });
        }
      }
      return out;
    },
  },
];

export {
  BOG_PLATES,
  PLATE_RE,
  xd,
  xt,
  xn,
  xs,
  hN,
  findHdr,
  colMap,
  g,
  plateFrom,
  GTIPO,
  mapTipo,
  PARSERS,
};
