import { render } from "../../app/shell.js";
import { load, loadMotos, motoBy, saveRec } from "../../core/data.js";
import { L, T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { myLoc } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S, SEDES } from "../../core/state.js";
import {
  $,
  $$,
  errMsg,
  esc,
  fd,
  fmtN,
  money,
  monthName,
  norm,
  num,
  plateH,
  plateN,
  r2,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { CLI_MAP, clientSync } from "../clientes/modulo.js";
import { gEmpInfo } from "../gastos/por-empresa.js";
import { ING_BOLD_PAGOS, boldCalc } from "./bold-software.js";
import { ingTot } from "./caja-menor.js";
import { qbBuild, qbDetect } from "./importador-quickbooks.js";
import { iEmp, iEmpCur, lvlEmpI } from "./por-empresa.js";
import { usdTxt } from "./ventas-usd.js";
import { confirmBox, modal } from "../../ui/modal.js";

/* ===== Ventas e ingresos · importar ventas desde Excel o CSV, directamente en la empresa que se está viendo =====
   Cada fila pasa por las mismas reglas del formulario (IVA, descuentos de Bold, permisos por empresa y sede, cliente automático),
   se revisan duplicados contra lo ya registrado y nada se guarda hasta confirmar. */
const ING_IMP_F = [
  {
    k: "fecha",
    l: ["Fecha", "Date"],
    req: 1,
    syn: [
      "fecha",
      "date",
      "fecha venta",
      "fecha de venta",
      "fecha de pago",
      "fecha transaccion",
      "dia",
    ],
  },
  {
    k: "cliente",
    l: ["Cliente", "Customer"],
    syn: [
      "cliente",
      "nombre",
      "nombre cliente",
      "nombre del cliente",
      "customer",
      "comprador",
      "nombre del pagador",
      "pagador",
    ],
  },
  {
    k: "doc",
    l: ["Documento", "Customer ID"],
    syn: [
      "documento",
      "doc",
      "documento del cliente",
      "cedula",
      "cc",
      "nit",
      "identificacion",
      "id cliente",
      "documento del pagador",
    ],
  },
  {
    k: "concepto",
    l: ["Producto / servicio", "Product / service"],
    req: 1,
    syn: [
      "producto servicio",
      "producto / servicio",
      "producto",
      "servicio",
      "concepto",
      "tipo de ingreso",
      "tipo",
      "descripcion",
      "item",
      "articulo",
    ],
  },
  {
    k: "cantidad",
    l: ["Cantidad", "Quantity"],
    syn: [
      "cantidad",
      "cant",
      "qty",
      "unidades",
      "dias",
      "cantidad dias cobrados",
    ],
  },
  {
    k: "precio",
    l: ["Precio unitario (sin IVA)", "Unit price (pre-VAT)"],
    syn: [
      "precio unitario sin iva",
      "precio unitario",
      "precio",
      "valor unitario",
      "precio sin iva",
    ],
  },
  {
    k: "total",
    l: ["Total cobrado", "Total charged"],
    syn: [
      "total cobrado",
      "total",
      "valor total",
      "total venta",
      "monto",
      "valor",
      "venta exitosa",
      "total cobrado al cliente",
      "monto total",
    ],
  },
  {
    k: "aplicaIva",
    l: ["¿Tiene IVA?", "VAT?"],
    emp: "CSF Software",
    syn: ["tiene iva", "con iva", "aplica iva", "cobro con iva"],
  },
  {
    k: "ivaPct",
    l: ["IVA %", "VAT %"],
    syn: ["iva", "iva %", "% iva", "porcentaje iva", "porcentaje de iva"],
  },
  {
    k: "pago",
    l: ["Forma de pago", "Payment method"],
    syn: [
      "forma de pago",
      "pago",
      "metodo de pago",
      "medio de pago",
      "payment",
    ],
  },
  {
    k: "operacion",
    l: ["Operación / estado", "Operation / status"],
    syn: ["operacion", "estado de la transaccion", "estado transaccion"],
  },
  {
    k: "bComision",
    l: ["Comisión Bold", "Bold fee"],
    emp: "CSF Software",
    syn: ["comision bold", "tarifa bold", "comision"],
  },
  {
    k: "bComFija",
    l: ["Comisión Bold fija", "Bold fixed fee"],
    emp: "CSF Software",
    syn: ["comision bold fija", "comision fija"],
  },
  {
    k: "bReteFte",
    l: ["Rete fuente", "Income tax w/h"],
    emp: "CSF Software",
    syn: [
      "valor rete fuente",
      "rete fuente",
      "retefuente",
      "reterenta",
      "rete renta",
    ],
  },
  {
    k: "bReteIva",
    l: ["Rete IVA", "VAT w/h"],
    emp: "CSF Software",
    syn: ["valor rete iva", "rete iva", "reteiva"],
  },
  {
    k: "bReteIca",
    l: ["Rete ICA", "ICA w/h"],
    emp: "CSF Software",
    syn: ["valor rete ica", "rete ica", "reteica"],
  },
  {
    k: "bTotDed",
    l: ["Total deducción Bold", "Total Bold deduction"],
    emp: "CSF Software",
    syn: ["total deduccion", "total deducciones"],
  },
  {
    k: "bImpuestos",
    l: ["Impuestos Bold", "Bold taxes"],
    emp: "CSF Software",
    syn: [
      "impuestos bold",
      "retenciones",
      "retenciones de ley",
      "impuestos",
      "retenciones bold",
    ],
  },
  {
    k: "idVenta",
    l: ["ID venta", "Sale ID"],
    syn: [
      "id venta",
      "id venta contrato",
      "id",
      "factura",
      "numero de venta",
      "n venta",
      "no venta",
      "orden",
      "pedido",
      "transaccion",
      "id transaccion",
      "referencia de pago",
    ],
  },
  {
    k: "placa",
    l: ["Placa", "Plate"],
    emp: "CSF Rentals",
    syn: ["placa", "moto"],
  },
  {
    k: "ref",
    l: ["Referencia moto", "Bike model"],
    emp: "CSF Rentals",
    syn: ["referencia moto", "referencia", "modelo"],
  },
  {
    k: "vendedor",
    l: ["Vendedor", "Seller"],
    syn: ["vendedor", "asesor", "seller"],
  },
  { k: "sede", l: ["Sede", "Location"], syn: ["sede", "location"] },
  {
    k: "obs",
    l: ["Observaciones", "Notes"],
    syn: [
      "observaciones",
      "notas",
      "obs",
      "comentario",
      "comentarios",
      "detalle",
      "nota",
    ],
  },
];

const impH = (s) =>
  norm(s)
    .replace(/[¿?*:()%#./\\_-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function impDate(v) {
  if (v == null || v === "") return "";
  const p2 = (n) => String(n).padStart(2, "0");
  if (typeof v === "number" && v > 20000 && v < 80000) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v * 864e5));
    return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`;
  }
  if (v instanceof Date && !isNaN(v))
    return `${v.getFullYear()}-${p2(v.getMonth() + 1)}-${p2(v.getDate())}`;
  const s = String(v).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return impOkD(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (m) {
    let y = +m[3];
    if (y < 100) y += 2000;
    return impOkD(y, +m[2], +m[1]);
  }
  if (/^\d{5}(\.\d+)?$/.test(s)) return impDate(+s);
  return "";
}

function impOkD(y, mo, d) {
  const p2 = (n) => String(n).padStart(2, "0");
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return "";
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCMonth() !== mo - 1) return "";
  return `${y}-${p2(mo)}-${p2(d)}`;
}

function impMoney(v) {
  if (v == null || v === "") return null;
  if (typeof v === "number") return isFinite(v) ? v : null;
  let s = String(v).replace(/cop|usd|\$|\s/gi, "");
  if (!s) return null;
  const neg = /^-|^\(.*\)$/.test(s);
  s = s.replace(/[^\d.,]/g, "");
  if (!s) return null;
  const lc = s.lastIndexOf(","),
    ld = s.lastIndexOf(".");
  if (lc > -1 && ld > -1) {
    const dec = lc > ld ? "," : ".";
    s = s.split(dec === "." ? "," : ".").join("");
    if (dec === ",") s = s.replace(",", ".");
  } else if (lc > -1) {
    s = /^\d+,\d{1,2}$/.test(s) ? s.replace(",", ".") : s.split(",").join("");
  } else if (ld > -1) {
    if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.split(".").join("");
  }
  const n = parseFloat(s);
  return isNaN(n) ? null : neg ? -n : n;
}

function impYes(v) {
  const s = impH(v);
  return [
    "si",
    "s",
    "yes",
    "y",
    "x",
    "1",
    "true",
    "verdadero",
    "con iva",
  ].includes(s);
}

function impCSV(text) {
  const lines = text.replace(/^\ufeff/, "").split(/\r?\n/);
  const head = lines.find((l) => l.trim()) || "";
  const cnt = (c) => head.split(c).length;
  const dl = [";", ",", "\t"].sort((a, b) => cnt(b) - cnt(a))[0];
  const rows = [];
  let row = [],
    cur = "",
    q = false;
  const t = text.replace(/^\ufeff/, "");
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') {
        if (t[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === dl) {
      row.push(cur);
      cur = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = "";
    } else cur += ch;
  }
  if (cur !== "" || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}

const impEnsureX = () =>
  new Promise((res, rej) => {
    if (window.XLSX) return res();
    const s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
    s.onload = res;
    s.onerror = () =>
      rej(
        new Error(
          T(
            "No se pudo cargar el lector de Excel. Revisa la conexión o usa un archivo CSV.",
            "Could not load the Excel reader. Use a CSV file.",
          ),
        ),
      );
    document.head.appendChild(s);
  });

function impConceptos(emp) {
  const f = MODS.ingresos.fields.find((x) => x.k === "concepto");
  let o = [];
  try {
    o =
      typeof f.opts === "function"
        ? f.opts({ data: { empresa: emp }, sede: S.sede })
        : f.opts;
  } catch (_) {
    o = [];
  }
  return (o || []).map((x) => (Array.isArray(x) ? x[0] : x)).filter(Boolean);
}

function impPagos(emp) {
  const f = MODS.ingresos.fields.find((x) => x.k === "pago");
  let o = f && f.opts;
  if (typeof o === "function") o = o({ data: { empresa: emp || iEmpCur() } });
  return (o || []).map((x) => (Array.isArray(x) ? x[0] : x));
}

function impMatchConcepto(v, L, emp) {
  const s = impH(v);
  if (!s) return "";
  const ex = L.find((x) => impH(x) === s);
  if (ex) return ex;
  const A =
    emp === "CSF Software"
      ? [
          [
            /archivo|digital|descarga|download|file/,
            "Venta de archivos digitales",
          ],
          [
            /licencia|suscrip|subscription|membres/,
            "Licencias y suscripciones",
          ],
          [/paquete|combo|bundle|pack/, "Paquetes / combos digitales"],
          [
            /personaliz|diseno|custom|a medida/,
            "Archivos o diseños personalizados",
          ],
          [
            /marketplace|tienda|online|en linea|web|etsy|shop/,
            "Venta en línea (tienda / marketplace)",
          ],
        ]
      : [
          [/alquiler|renta|rent/, "Alquiler"],
          [/lavad/, "Lavada"],
          [/hora/, "Horas extra"],
          [/gasolin|combust/, "Combustible"],
          [/multa|comparendo|fotomulta/, "Multa"],
          [/dano|golpe/, "Daños"],
          [/deposito/, "Depósito afectado"],
          [/accesorio|casco|guante|rodiller/, "Venta accesorio"],
          [/venta (de )?moto/, "Venta moto"],
        ];
  for (const [re, c] of A) if (re.test(s) && L.includes(c)) return c;
  const pa = L.find((x) => impH(x).includes(s) || s.includes(impH(x)));
  return pa || "";
}

function impMatchPago(v, P) {
  const s = impH(v);
  if (!s) return "";
  const ex = P.find((x) => impH(x) === s);
  if (ex) return ex;
  const A = [
    [/bold/, "Bold"],
    [/efectivo|cash|contado/, "Efectivo"],
    [
      /transfer|nequi|daviplata|pse|bancolombia|consignacion|banco/,
      "Transferencia",
    ],
    [/datafono|tarjeta|card|credito|debito|visa|master/, "Datáfono"],
  ];
  for (const [re, p] of A) if (re.test(s) && P.includes(p)) return p;
  return P.includes("Otro") ? "Otro" : "";
}

function impSede(v) {
  const s = impH(v);
  if (!s) return "";
  if (/^med|medellin|antioquia/.test(s)) return "MED";
  if (/^bog|bogota/.test(s)) return "BOG";
  return "";
}

async function ingImport(emp) {
  emp = emp || iEmpCur();
  if (lvlEmpI(emp) < 2)
    return toast(
      T("No tienes permiso para registrar ventas de ", "No permission for ") +
        emp,
      1,
    );
  const info = gEmpInfo(emp),
    SW = emp !== "CSF Rentals",
    FL = ING_IMP_F.filter((f) => !f.emp || f.emp === emp),
    CON = impConceptos(emp),
    PAG = impPagos(emp);
  const st = {
    file: "",
    sheets: {},
    sheet: "",
    hdr: 0,
    map: {},
    cmap: {},
    fixCon: "",
    fixPago: "",
    trmMan: {},
    qb: null,
    fixSede: myLoc() !== "ALL" ? myLoc() : S.sede !== "ALL" ? S.sede : "MED",
    rows: [],
    inc: {},
  };
  const m = modal(
    `${ic("upload", 18)} ${T("Importar ventas", "Import sales")} · <span style="color:${info.c}">${esc(emp)}</span>`,
    `<div data-ib></div>`,
    {
      size: "lg",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-go disabled>${ic("check", 16)} ${T("Importar", "Import")}</button>`,
    },
  );
  m.querySelector(".modal").style.maxWidth = "1180px";
  const B = $("[data-ib]", m),
    GO = $("[data-go]", m);
  await load("ingresos").catch(() => []);
  if (!SW) await loadMotos().catch(() => {});
  const intro =
    () => `<div class="notice" style="margin:0 0 12px;border-left:4px solid ${info.c};background:${info.c}0d">${ic("info")}<div>${T("Las ventas se guardan en", "Sales are saved to")} <b>${esc(emp)}</b> ${T("con las mismas reglas del formulario", "with the same form rules")}${SW ? T(" (IVA opcional; comisión e impuestos de Bold si vienen en el archivo).", " (optional VAT; Bold fees if present).") : T(" (si el pago es Bold, la tarifa y las retenciones se calculan solas). Las ventas importadas no ocupan motos en Reservas.", " (Bold deductions automatic). Imported sales do not occupy bikes.")} ${T("Acepta Excel (.xlsx, .xls) o CSV. Nada se guarda hasta que confirmes.", "Excel or CSV. Nothing is saved until you confirm.")}</div></div>
   <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px"><label class="btn pri" style="cursor:pointer">${ic("upload", 16)} ${T("Elegir archivo", "Choose file")}<input type="file" data-if accept=".xlsx,.xls,.csv,.txt" style="display:none"></label><button class="btn" data-tpl>${ic("dl", 15)} ${T("Descargar plantilla de", "Download template for")} ${esc(emp)}</button><span class="small muted" data-fn>${esc(st.file || T("Ningún archivo seleccionado", "No file selected"))}</span></div>`;
  const draw = () => {
    if (!st.file) {
      B.innerHTML = intro();
      GO.disabled = true;
      return;
    }
    const rows = st.sheets[st.sheet] || [],
      hdr = rows[st.hdr] || [];
    const cols = hdr.map((h, i) => ({
      i,
      h: String(h ?? "").trim() || T("Columna ", "Column ") + (i + 1),
    }));
    const sel = (k) =>
      `<select data-mapk="${k}"><option value="">${T("— No está en el archivo —", "— Not in file —")}</option>${cols.map((c) => `<option value="${c.i}" ${st.map[k] === c.i ? "selected" : ""}>${esc(c.h)}</option>`).join("")}</select>`;
    let h = intro();
    if (Object.keys(st.sheets).length > 1)
      h += `<div class="f" style="max-width:320px;margin-bottom:10px"><label>${T("Hoja del archivo", "Sheet")}</label><select data-sh>${Object.keys(
        st.sheets,
      )
        .map(
          (n) =>
            `<option ${n === st.sheet ? "selected" : ""}>${esc(n)}</option>`,
        )
        .join("")}</select></div>`;
    if (st.qb) {
      const tipo = /receipt/i.test(st.qb.title)
        ? T("Sales Receipts (link de pago)", "Sales Receipts")
        : /invoice/i.test(st.qb.title)
          ? T("Invoices (factura directa)", "Invoices")
          : "QuickBooks";
      h += `<div class="notice blue" style="margin:0 0 10px">${ic("info")}<div><b>${T("Reporte de QuickBooks detectado", "QuickBooks report detected")}: ${esc(tipo)}.</b> ${T("Ventas cobradas en EE. UU. en dólares: se registran sin descuentos ni impuestos, con su valor en US$ y en pesos según la TRM de cada día (tasa de las ventas Bold del día, promedio Bold del mes o TRM de referencia). Las anuladas y las pendientes de pago no se importan.", "US sales in USD, no deductions.")}</div></div>`;
      h += `<div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:10px"><div class="f" style="max-width:360px;margin:0"><label>${T("Producto / servicio", "Product")}</label><select data-fixcon>${CON.map((c) => `<option ${st.fixCon === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div><div class="f" style="max-width:220px;margin:0"><label>${T("Sede", "Location")}</label><select data-fixsede ${myLoc() !== "ALL" ? "disabled" : ""}>${Object.entries(
        SEDES,
      )
        .map(
          ([k, v]) =>
            `<option value="${k}" ${st.fixSede === k ? "selected" : ""}>${v}</option>`,
        )
        .join("")}</select></div></div>`;
      build();
      const miss = [
        ...new Set(
          st.rows
            .filter((r) => r.err.some((e) => /TRM|rate/.test(e)))
            .map((r) => r.d.fecha.slice(0, 7)),
        ),
      ].sort();
      if (miss.length)
        h += `<div class="card pad" style="margin-bottom:10px;border-left:4px solid #e0a800"><b>${T("Meses sin TRM", "Months without rate")}</b><p class="small muted" style="margin:4px 0 8px">${T("No hay ventas Bold en estos meses para tomar la tasa. Escribe la TRM a usar:", "No Bold sales in these months. Enter the rate:")}</p><div class="perm-grid">${miss.map((m) => `<span>${esc(monthName(m))}</span><input data-trmm="${m}" inputmode="decimal" placeholder="Ej. 3.670,47" value="${st.trmMan[m] ? String(st.trmMan[m]).replace(".", ",") : ""}">`).join("")}</div></div>`;
    }
    if (!st.qb)
      h += `<details ${st.openMap ? "open" : ""} data-md style="margin-bottom:12px"><summary style="cursor:pointer;font-weight:700">${T("Columnas del archivo", "File columns")} <span class="small muted">· ${T("se reconocieron solas; ajústalas si alguna no corresponde", "auto-detected; adjust if needed")}</span></summary><div class="perm-grid" style="margin-top:10px">${FL.map((f) => `<span>${esc(L(f.l))}${f.req ? ' <span class="req">*</span>' : ""}</span>${sel(f.k)}`).join("")}</div>
      <p class="small muted" style="margin-top:6px">${T("Valor: usa “Total cobrado” (con IVA). Si no viene, se calcula con Cantidad × Precio unitario + IVA. Fila de títulos", "Value: “Total charged” or Qty × Unit price + VAT. Header row")}: <input type="number" min="1" data-hdr value="${st.hdr + 1}" style="width:70px"></p></details>`;
    if (!st.qb && st.map.concepto == null)
      h += `<div class="f" style="max-width:420px;margin-bottom:10px"><label>${T("Producto / servicio para todas las filas", "Product for all rows")} <span class="req">*</span></label><select data-fixcon><option value="">—</option>${CON.map((c) => `<option ${st.fixCon === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>`;
    if (!st.qb && st.map.pago == null)
      h += `<div class="f" style="max-width:420px;margin-bottom:10px"><label>${T("Forma de pago para todas las filas", "Payment for all rows")}</label><select data-fixpago><option value="">—</option>${PAG.map((c) => `<option ${st.fixPago === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div>`;
    if (!st.qb && st.map.sede == null)
      h += `<div class="f" style="max-width:420px;margin-bottom:10px"><label>${T("Sede para todas las filas", "Location for all rows")}</label><select data-fixsede ${myLoc() !== "ALL" ? "disabled" : ""}>${Object.entries(
        SEDES,
      )
        .map(
          ([k, v]) =>
            `<option value="${k}" ${st.fixSede === k ? "selected" : ""}>${v}</option>`,
        )
        .join("")}</select></div>`;
    if (!st.qb) build();
    const unk = [
      ...new Set(
        st.rows.filter((r) => r.conRaw && !r.con0).map((r) => r.conRaw),
      ),
    ];
    if (unk.length)
      h += `<div class="card pad" style="margin-bottom:10px;border-left:4px solid #e0a800"><b>${T("Productos del archivo que no coinciden con la lista de", "File products not in the list of")} ${esc(emp)}</b><p class="small muted" style="margin:4px 0 8px">${T("Elige a qué producto corresponde cada uno; las filas quedan pendientes hasta asignarlo.", "Choose the matching product for each one.")}</p><div class="perm-grid">${unk.map((u) => `<span>“${esc(u)}”</span><select data-cmap="${esc(u)}"><option value="">${T("— Elegir —", "— Choose —")}</option>${CON.map((c) => `<option ${st.cmap[u] === c ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>`).join("")}</div></div>`;
    const ok = st.rows.filter((r) => !r.err.length),
      dup = ok.filter((r) => r.dup),
      inc = ok.filter(
        (r) => st.inc[r.n] !== false && (!r.dup || st.inc[r.n] === true),
      ),
      bad = st.rows.filter((r) => r.err.length);
    const sT = inc.reduce((s, r) => s + r.tot, 0),
      sN = inc.reduce((s, r) => s + r.net, 0);
    h += `<div class="grid g4" style="margin-bottom:10px"><div class="card kpi"><div class="l">${T("Filas leídas", "Rows read")}</div><div class="v">${fmtN(st.rows.length)}</div></div><div class="card kpi"><div class="l">${T("Se van a importar", "To import")}</div><div class="v" style="color:var(--green)">${fmtN(inc.length)}</div><div class="s">${money(sT)}${sN !== sT ? ` · ${T("disponible", "net")} ${money(sN)}` : ""}</div></div><div class="card kpi ${dup.length ? "hot" : ""}"><div class="l">${T("Posibles duplicados", "Possible duplicates")}</div><div class="v">${fmtN(dup.length)}</div><div class="s">${T("no se importan salvo que los marques", "skipped unless checked")}</div></div><div class="card kpi ${bad.length ? "hot" : ""}"><div class="l">${T("Con errores", "With errors")}</div><div class="v" ${bad.length ? 'style="color:var(--red)"' : ""}>${fmtN(bad.length)}</div><div class="s">${T("no se importan", "not imported")}</div></div></div>`;
    h += st.rows.length
      ? `<div class="tbl-wrap" style="max-height:420px;overflow:auto"><table class="tbl"><thead><tr><th><input type="checkbox" data-all ${inc.length && inc.length === ok.length ? "checked" : ""}></th><th>#</th><th>${T("Fecha", "Date")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Producto", "Product")}</th><th>${T("Pago", "Payment")}</th>${SW ? "" : `<th>${T("Moto", "Bike")}</th>`}<th class="num">IVA</th><th class="num">${T("Total", "Total")}</th>${st.qb ? '<th class="num">US$</th><th class="num">TRM</th>' : ""}<th class="num">${T("Desc. Bold", "Bold fees")}</th><th class="num">${T("Disponible", "Available")}</th><th>${T("Estado", "Status")}</th></tr></thead><tbody>${st.rows
          .map((r) => {
            const on =
              !r.err.length &&
              st.inc[r.n] !== false &&
              (!r.dup || st.inc[r.n] === true);
            return `<tr style="cursor:default;${r.err.length ? "background:#fff5f5" : r.dup ? "background:#fffbea" : ""}"><td>${r.err.length ? "" : `<input type="checkbox" data-inc="${r.n}" ${on ? "checked" : ""}>`}</td><td class="small muted">${r.line}</td><td class="nw">${r.d.fecha ? fd(r.d.fecha) : '<span class="r">—</span>'}</td><td>${esc(r.d.cliente || "")}${r.d.doc ? `<div class="small muted">${esc(r.d.doc)}</div>` : ""}</td><td>${esc(r.d.concepto || r.conRaw || "")}</td><td>${esc(r.d.pago || "")}</td>${SW ? "" : `<td>${r.d.placa ? plateH(r.d.placa) : ""}</td>`}<td class="num small">${num(r.d.ivaPct) ? r.d.ivaPct + " %" : T("Sin IVA", "No VAT")}</td><td class="num nw">${money(r.tot)}</td>${st.qb ? `<td class="num nw">${usdTxt(r.usd)}</td><td class="num nw small">${r.d.trm ? money(r.d.trm) : "—"}</td>` : ""}<td class="num nw">${r.desc ? "−" + money(r.desc) : "—"}</td><td class="num nw"><b>${money(r.net)}</b></td><td class="small">${r.err.length ? `<span style="color:var(--red)">${esc(r.err.join(" · "))}</span>` : r.dup ? `<span style="color:#a15c00">${esc(r.dup)}</span>` : `<span style="color:var(--green)">${T("Lista", "Ready")}</span>`}${r.warn.length ? `<div class="muted">${esc(r.warn.join(" · "))}</div>` : ""}</td></tr>`;
          })
          .join("")}</tbody></table></div>`
      : `<div class="card empty">${T("No se encontraron filas con datos debajo de la fila de títulos.", "No data rows found.")}</div>`;
    B.innerHTML = h;
    GO.disabled = !inc.length;
    GO.innerHTML = `${ic("check", 16)} ${T("Importar", "Import")} ${inc.length ? fmtN(inc.length) + " " + (inc.length === 1 ? T("venta", "sale") : T("ventas", "sales")) : ""}`;
    const md = $("[data-md]", B);
    if (md)
      md.ontoggle = () => {
        st.openMap = md.open;
      };
  };
  const build = () => {
    if (st.qb) {
      qbBuild(st, emp, CON);
      return;
    }
    const rows = st.sheets[st.sheet] || [];
    const g = (r, k) => (st.map[k] == null ? null : r[st.map[k]]);
    const out = [];
    const ex = (S.cache.ingresos || []).filter((r) => iEmp(r.data) === emp);
    const byId = new Map(),
      byKey = new Map();
    for (const r of ex) {
      const x = r.data;
      if (String(x.idVenta || "").trim())
        byId.set(norm(String(x.idVenta).trim()), r);
      byKey.set(
        `${x.fecha}|${norm(x.cliente || "")
          .replace(/\s+/g, " ")
          .trim()}|${Math.round(ingTot(x))}`,
        r,
      );
    }
    const seen = new Map();
    for (let i = st.hdr + 1; i < rows.length; i++) {
      const r = rows[i] || [];
      if (!r.some((v) => v != null && String(v).trim() !== "")) continue;
      const err = [],
        warn = [];
      const d = { empresa: emp };
      d.fecha = impDate(g(r, "fecha"));
      if (!d.fecha) err.push(T("Fecha no válida", "Invalid date"));
      else if (d.fecha > today()) warn.push(T("Fecha futura", "Future date"));
      d.cliente = String(g(r, "cliente") ?? "")
        .replace(/\s+/g, " ")
        .trim();
      if (!d.cliente) {
        d.cliente = "Cliente final";
        warn.push(
          T(
            "Sin nombre: queda como “Cliente final”",
            "No name: “Cliente final”",
          ),
        );
      }
      if (st.map.operacion != null) {
        const op = String(g(r, "operacion") ?? "").trim();
        if (
          op &&
          !/exitos|aprobad|pagad|complet|success|approved/i.test(norm(op))
        )
          err.push(
            T("No es un cobro exitoso", "Not a successful charge") + ` (${op})`,
          );
      }
      d.doc = String(g(r, "doc") ?? "").trim();
      const conRaw =
        st.map.concepto == null ? "" : String(g(r, "concepto") ?? "").trim();
      const con0 =
        st.map.concepto == null
          ? st.fixCon
          : impMatchConcepto(conRaw, CON, emp);
      d.concepto = con0 || st.cmap[conRaw] || "";
      if (!d.concepto)
        err.push(
          conRaw
            ? T("Producto sin asignar", "Unassigned product")
            : T("Falta el producto", "Missing product"),
        );
      const q = impMoney(g(r, "cantidad"));
      d.cantidad = q && q > 0 ? q : 1;
      const pagoRaw =
        st.map.pago == null ? st.fixPago : String(g(r, "pago") ?? "").trim();
      d.pago = st.map.pago == null ? st.fixPago : impMatchPago(pagoRaw, PAG);
      if (pagoRaw && st.map.pago != null && impH(pagoRaw) !== impH(d.pago))
        warn.push(`${T("Pago", "Payment")} “${pagoRaw}” → ${d.pago || "—"}`);
      const sr = st.map.sede == null ? "" : String(g(r, "sede") ?? "");
      let sede = st.map.sede == null ? st.fixSede : impSede(sr) || st.fixSede;
      if (myLoc() !== "ALL") {
        if (sede !== myLoc())
          err.push(
            T("Sede no permitida para tu usuario", "Location not allowed"),
          );
      }
      const ivRaw = g(r, "ivaPct"),
        ivTxt =
          ivRaw != null &&
          String(ivRaw).trim() !== "" &&
          impMoney(ivRaw) == null;
      let iva = ivTxt ? (impYes(ivRaw) ? 19 : 0) : impMoney(ivRaw);
      if (iva != null && iva > 0 && iva < 1) iva = r2(iva * 100);
      if (SW) {
        const ai = st.map.aplicaIva == null ? null : g(r, "aplicaIva");
        const yes =
          ai != null && String(ai).trim() !== ""
            ? impYes(ai)
            : iva != null && iva > 0;
        d.aplicaIva = yes ? "Sí" : "No";
        d.ivaPct = yes ? (iva > 0 ? iva : 19) : 0;
      } else
        d.ivaPct =
          iva != null && ivRaw != null && String(ivRaw).trim() !== ""
            ? iva
            : 19;
      const tot = impMoney(g(r, "total")),
        pr = impMoney(g(r, "precio"));
      if (tot != null && tot > 0) {
        d.cobro = "total";
        d.totalCobrado = r2(tot);
      } else if (pr != null && pr > 0) {
        d.cobro = "dia";
        d.precio = r2(pr);
      } else err.push(T("Falta el valor (total o precio)", "Missing amount"));
      if ((tot != null && tot < 0) || (pr != null && pr < 0))
        err.push(T("Valor negativo", "Negative amount"));
      d.idVenta = String(g(r, "idVenta") ?? "").trim();
      d.vendedor = String(g(r, "vendedor") ?? "").trim();
      d.obs = String(g(r, "obs") ?? "").trim();
      if (!SW) {
        const pl = plateN(g(r, "placa") || "");
        d.placa = pl;
        d.ref = String(g(r, "ref") ?? "").trim();
        if (pl && typeof motoBy === "function" && !motoBy(pl))
          warn.push(T("Placa no está en Motos", "Plate not in fleet"));
      }
      const T0 =
        d.cobro === "total"
          ? num(d.totalCobrado)
          : r2(num(d.cantidad) * num(d.precio) * (1 + num(d.ivaPct) / 100));
      if (st.extra) {
        const X = st.extra,
          gv = (i) => (i > -1 && r[i] != null ? String(r[i]).trim() : "");
        const parts = [];
        const u = impMoney(gv(X.usd));
        if (u > 0)
          parts.push(
            `US$${String(u.toFixed(2)).replace(".", ",")} ${gv(X.mon) || ""} · ${T("Tasa", "Rate")} US$1,00 = ${money(Math.round(T0 / u))} COP`.trim(),
          );
        const hm = (gv(X.fecha != null ? X.fecha : -1).match(
          /\d{1,2}:\d{2}(:\d{2})?/,
        ) || [""])[0];
        const l2 = [gv(X.met), gv(X.can), hm, gv(X.mail)]
          .filter(Boolean)
          .join(" · ");
        if (l2) parts.push(l2);
        if (parts.length) d.obs = [d.obs, ...parts].filter(Boolean).join("\n");
      }
      let desc = 0;
      if (SW && ING_BOLD_PAGOS.includes(d.pago)) {
        const nz = (k) => num(impMoney(g(r, k)));
        const bcE = nz("bComision") + nz("bComFija");
        const td = nz("bTotDed");
        let biE =
          st.map.bImpuestos != null
            ? nz("bImpuestos")
            : nz("bReteFte") + nz("bReteIva") + nz("bReteIca");
        let bc = Math.round(bcE),
          bi = Math.round(biE);
        if (td > 0) {
          const dep =
            st.extra && st.extra.dep > -1 ? impMoney(r[st.extra.dep]) : null;
          const net = dep != null ? Math.floor(dep + 0.5) : Math.round(T0 - td);
          bi = Math.max(0, Math.round(T0) - net - bc);
        }
        d.bComision = bc > 0 ? bc : "";
        d.bImpuestos = bi > 0 ? bi : "";
        desc = num(d.bComision) + num(d.bImpuestos);
        if (desc > T0 + 0.5)
          err.push(
            T("Descuentos de Bold mayores al total", "Bold fees exceed total"),
          );
        if (!desc) warn.push(T("Sin descuentos de Bold", "No Bold fees"));
      }
      if (!SW && d.pago === "Bold") {
        const b =
          d.cobro === "total"
            ? r2(T0 / (1 + num(d.ivaPct) / 100))
            : r2(num(d.cantidad) * num(d.precio));
        desc = boldCalc(T0, b).desc;
      }
      let dup = "";
      const idk = d.idVenta ? norm(d.idVenta) : "";
      const key = `${d.fecha}|${norm(d.cliente).replace(/\s+/g, " ").trim()}|${Math.round(T0)}`;
      if (idk && byId.has(idk))
        dup = T(
          "Ya registrada (mismo ID de venta)",
          "Already recorded (same sale ID)",
        );
      else if (!idk && byKey.has(key))
        dup = T(
          "Ya registrada (misma fecha, cliente y valor)",
          "Already recorded",
        );
      const sk = idk || key;
      if (!dup && seen.has(sk))
        dup =
          T("Repetida en el archivo (fila ", "Repeated in file (row ") +
          seen.get(sk) +
          ")";
      if (!seen.has(sk)) seen.set(sk, i + 1);
      out.push({
        n: i,
        line: i + 1,
        d,
        sede,
        conRaw,
        con0,
        err,
        warn,
        dup,
        tot: T0,
        desc,
        net: Math.max(0, T0 - desc),
      });
    }
    st.rows = out;
  };
  const autoMap = () => {
    const rows = st.sheets[st.sheet] || [];
    let best = 0,
      bs = -1;
    for (let i = 0; i < Math.min(15, rows.length); i++) {
      const hs = (rows[i] || []).map(impH);
      const sc = FL.filter((f) =>
        hs.some((x) => x && f.syn.map(impH).includes(x)),
      ).length;
      if (sc > bs) {
        bs = sc;
        best = i;
      }
    }
    st.hdr = best;
    mapFrom();
  };
  const mapFrom = () => {
    const hs = ((st.sheets[st.sheet] || [])[st.hdr] || []).map(impH);
    st.map = {};
    const used = new Set();
    for (const f of FL) {
      const S2 = f.syn.map(impH);
      const i = hs.findIndex((x, j) => x && !used.has(j) && S2.includes(x));
      if (i > -1) {
        st.map[f.k] = i;
        used.add(i);
      }
    }
    for (const f of FL) {
      if (st.map[f.k] != null) continue;
      const S2 = f.syn.map(impH).filter((s) => s.length >= 5);
      const i = hs.findIndex(
        (x, j) =>
          x &&
          !used.has(j) &&
          S2.some((s) => x.startsWith(s) || x.includes(" " + s)),
      );
      if (i > -1) {
        st.map[f.k] = i;
        used.add(i);
      }
    }
    st.bold = hs.some((x) =>
      [
        "total deduccion",
        "deposito en saldo de ventas",
        "comision bold fija",
      ].includes(x),
    );
    if (st.bold) {
      if (
        st.map.concepto != null &&
        ["descripcion"].includes(hs[st.map.concepto])
      )
        delete st.map.concepto;
      if (st.map.pago != null && hs[st.map.pago] === "metodo de pago")
        delete st.map.pago;
      if (!st.fixCon) {
        const cnt = {};
        for (const r of S.cache.ingresos || [])
          if (
            iEmp(r.data) === emp &&
            r.data.concepto &&
            CON.includes(r.data.concepto)
          )
            cnt[r.data.concepto] = (cnt[r.data.concepto] || 0) + 1;
        st.fixCon = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || "";
      }
      if (!st.fixPago && PAG.includes("Bold")) st.fixPago = "Bold";
      const fx = (n) => hs.indexOf(n);
      st.extra = {
        met: fx("metodo de pago"),
        can: fx("canal de ventas"),
        mon: fx("moneda extranjera"),
        usd: fx("valor moneda extranjera"),
        mail: fx("correo del pagador"),
        dep: fx("deposito en saldo de ventas"),
        fecha: st.map.fecha,
      };
    } else st.extra = null;
    st.inc = {};
    st.openMap =
      FL.filter((f) => f.req).some((f) => st.map[f.k] == null) ||
      (st.map.total == null && st.map.precio == null);
  };
  m.addEventListener("change", async (e) => {
    const t = e.target;
    if (t.matches("[data-if]")) {
      const f = t.files[0];
      if (!f) return;
      B.querySelector("[data-fn]").textContent = T("Leyendo…", "Reading…");
      try {
        st.sheets = {};
        if (/\.(csv|txt)$/i.test(f.name)) {
          const buf = await f.arrayBuffer();
          let tx = new TextDecoder("utf-8").decode(buf);
          if (tx.includes("\ufffd"))
            tx = new TextDecoder("windows-1252").decode(buf);
          st.sheets["CSV"] = impCSV(tx);
        } else {
          await impEnsureX();
          const wb = XLSX.read(await f.arrayBuffer(), { type: "array" });
          for (const n of wb.SheetNames)
            st.sheets[n] = XLSX.utils.sheet_to_json(wb.Sheets[n], {
              header: 1,
              raw: true,
              defval: null,
              blankrows: false,
            });
        }
        const names = Object.keys(st.sheets).filter(
          (n) => (st.sheets[n] || []).length,
        );
        if (!names.length)
          throw new Error(
            T("El archivo no tiene datos", "The file has no data"),
          );
        st.file = f.name;
        st.sheet = names[0];
        st.qb = null;
        let bs = -1;
        for (const n of names) {
          st.sheet = n;
          autoMap();
          const sc = Object.keys(st.map).length;
          if (sc > bs) {
            bs = sc;
            var bn = n;
          }
        }
        st.sheet = bn;
        autoMap();
        st.cmap = {};
        if (emp !== "CSF Rentals") {
          for (const n of names) {
            const q = qbDetect(st.sheets[n]);
            if (q) {
              st.sheet = n;
              st.qb = q;
              st.hdr = q.hdr;
              break;
            }
          }
          if (st.qb && !st.fixCon) {
            const cnt = {};
            for (const r of S.cache.ingresos || [])
              if (
                iEmp(r.data) === emp &&
                r.data.concepto &&
                CON.includes(r.data.concepto)
              )
                cnt[r.data.concepto] = (cnt[r.data.concepto] || 0) + 1;
            st.fixCon =
              Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || CON[0];
          }
        }
        draw();
      } catch (err) {
        st.file = "";
        draw();
        toast(err.message || String(err), 1);
      }
      return;
    }
    if (t.matches("[data-sh]")) {
      st.sheet = t.value;
      autoMap();
      return draw();
    }
    if (t.matches("[data-hdr]")) {
      st.hdr = Math.max(0, (+t.value || 1) - 1);
      mapFrom();
      st.openMap = true;
      return draw();
    }
    if (t.matches("[data-mapk]")) {
      st.map[t.dataset.mapk] = t.value === "" ? null : +t.value;
      if (t.value === "") delete st.map[t.dataset.mapk];
      st.inc = {};
      return draw();
    }
    if (t.matches("[data-cmap]")) {
      st.cmap[t.dataset.cmap] = t.value;
      return draw();
    }
    if (t.matches("[data-fixcon]")) {
      st.fixCon = t.value;
      return draw();
    }
    if (t.matches("[data-trmm]")) {
      const v = impMoney(t.value);
      st.trmMan[t.dataset.trmm] = v > 0 ? v : "";
      return draw();
    }
    if (t.matches("[data-fixpago]")) {
      st.fixPago = t.value;
      return draw();
    }
    if (t.matches("[data-fixsede]")) {
      st.fixSede = t.value;
      return draw();
    }
    if (t.matches("[data-inc]")) {
      const r = st.rows.find((x) => x.n === +t.dataset.inc);
      st.inc[r.n] = t.checked;
      return draw();
    }
    if (t.matches("[data-all]")) {
      for (const r of st.rows) if (!r.err.length) st.inc[r.n] = t.checked;
      return draw();
    }
  });
  m.addEventListener("click", async (e) => {
    if (e.target.closest("[data-tpl]")) {
      try {
        await impEnsureX();
        impTemplate(emp, CON, PAG);
      } catch (err) {
        toast(err.message, 1);
      }
    }
  });
  GO.onclick = unaVez(async () => {
    const sel = st.rows.filter(
      (r) =>
        !r.err.length &&
        st.inc[r.n] !== false &&
        (!r.dup || st.inc[r.n] === true),
    );
    if (!sel.length) return;
    if (
      !(await confirmBox(
        T(
          `¿Importar <b>${sel.length}</b> ${sel.length === 1 ? "venta" : "ventas"} por <b>${money(sel.reduce((s, r) => s + r.tot, 0))}</b> en <b>${esc(emp)}</b>?`,
          `Import ${sel.length} sales?`,
        ),
      ))
    )
      return;
    GO.disabled = true;
    $$("[data-x]", m).forEach((b) => (b.disabled = true));
    const lote = `${today()} ${new Date().toTimeString().slice(0, 5)} · ${st.file}`;
    const M = MODS.ingresos;
    let ok = 0;
    const fail = [];
    B.innerHTML = `<div style="padding:30px 10px;text-align:center"><div style="font:800 18px var(--fd);margin-bottom:10px">${T("Importando ventas…", "Importing…")} <span data-pc>0</span> / ${sel.length}</div><div style="height:10px;background:var(--g1);border-radius:6px;overflow:hidden"><div data-bar style="height:100%;width:0;background:${info.c};transition:width .2s"></div></div><p class="small muted" style="margin-top:10px">${T("No cierres esta ventana.", "Do not close this window.")}</p></div>`;
    for (let i = 0; i < sel.length; i++) {
      const x = sel[i];
      try {
        let d = { empresa: emp };
        for (const f of M.fields)
          if (f.def !== undefined && d[f.k] === undefined) {
            const v = typeof f.def === "function" ? f.def(d) : f.def;
            if (v !== undefined) d[f.k] = v;
          }
        for (const f of M.fields)
          if (f.t === "list" && !Array.isArray(d[f.k])) d[f.k] = [];
        Object.assign(d, JSON.parse(JSON.stringify(x.d)), {
          sinOcup: "Sí",
          aCaja: "No",
          cajaSel: "",
          invLines: [],
          impLote: lote,
        });
        if (d.cobro !== "total") {
          d.totalCobrado = "";
        }
        for (const f of M.fields)
          if (f.t === "calc") {
            try {
              d[f.k] = f.calc(d);
            } catch (_) {}
          }
        const r = M.beforeSave
          ? await M.beforeSave(d, null, { sede: x.sede, bulk: true })
          : d;
        if (r === false)
          throw new Error(
            T(
              "Rechazada por las reglas del formulario",
              "Rejected by form rules",
            ),
          );
        if (r && typeof r === "object") d = r;
        const row = await saveRec(
          "ingresos",
          null,
          d,
          M.sedeFrom ? M.sedeFrom(d) : x.sede,
          M.ref ? M.ref(d) : null,
        );
        try {
          if (M.afterSave) await M.afterSave(row, null, d);
        } catch (_) {}
        try {
          if (typeof CLI_MAP !== "undefined" && CLI_MAP.ingresos)
            await clientSync("ingresos", row.data);
        } catch (_) {}
        ok++;
      } catch (err) {
        fail.push({
          x,
          msg: errMsg ? errMsg(err) : String((err && err.message) || err),
        });
      }
      $("[data-pc]", B).textContent = i + 1;
      $("[data-bar]", B).style.width =
        Math.round(((i + 1) / sel.length) * 100) + "%";
    }
    await load("ingresos", true).catch(() => []);
    B.innerHTML = `<div class="notice ${fail.length ? "red" : "blue"}" style="margin:0 0 12px">${ic(fail.length ? "alert" : "check")}<div><b>${fmtN(ok)} ${ok === 1 ? T("venta importada", "sale imported") : T("ventas importadas", "sales imported")}</b> ${T("en", "in")} ${esc(emp)}.${fail.length ? ` ${fmtN(fail.length)} ${T("no se pudieron guardar (detalle abajo).", "could not be saved (details below).")}` : ""} ${T("Lote", "Batch")}: ${esc(lote)}</div></div>${fail.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th>${T("Cliente", "Customer")}</th><th class="num">${T("Total", "Total")}</th><th>${T("Motivo", "Reason")}</th></tr></thead><tbody>${fail.map((f) => `<tr style="cursor:default"><td>${f.x.line}</td><td>${esc(f.x.d.cliente)}</td><td class="num">${money(f.x.tot)}</td><td class="small" style="color:var(--red)">${esc(f.msg)}</td></tr>`).join("")}</tbody></table></div>` : ""}`;
    $(".mf", m).innerHTML =
      `<button class="btn pri" data-done>${T("Listo", "Done")}</button>`;
    $("[data-done]", m).onclick = () => {
      m.remove();
      render();
    };
  });
  draw();
}

function impTemplate(emp, CON, PAG) {
  const SW = emp !== "CSF Rentals";
  const FL = ING_IMP_F.filter(
    (f) =>
      (!f.emp || f.emp === emp) &&
      !(SW && f.k === "precio") &&
      !(SW && f.k === "ivaPct"),
  );
  const hd = FL.map((f) => L(f.l) + (f.req ? " *" : ""));
  const ex = SW
    ? [
        {
          fecha: today(),
          cliente: "MR K DAWSON",
          doc: "",
          concepto: CON[0],
          cantidad: 1,
          total: 2095578,
          aplicaIva: "No",
          pago: "Bold",
          bComision: 80122,
          bImpuestos: 0,
          idVenta: "CNPM1I250RUUT",
          vendedor: "",
          sede: "Medellín",
          obs: "",
        },
        {
          fecha: today(),
          cliente: "Cliente ejemplo",
          doc: "123456789",
          concepto: CON[1] || CON[0],
          cantidad: 2,
          total: 119000,
          aplicaIva: "Sí",
          pago: "Transferencia",
          idVenta: "",
          vendedor: "",
          sede: "Medellín",
          obs: "Precio con IVA incluido",
        },
      ]
    : [
        {
          fecha: today(),
          cliente: "Cliente ejemplo",
          doc: "123456789",
          concepto: "Lavada",
          cantidad: 1,
          precio: "",
          total: 47600,
          ivaPct: 19,
          pago: "Bold",
          idVenta: "",
          placa: "",
          ref: "",
          vendedor: "",
          sede: "Medellín",
          obs: "",
        },
        {
          fecha: today(),
          cliente: "Cliente ejemplo 2",
          doc: "",
          concepto: "Venta accesorio",
          cantidad: 2,
          precio: 50000,
          total: "",
          ivaPct: 19,
          pago: "Efectivo",
          idVenta: "",
          placa: "",
          ref: "",
          vendedor: "",
          sede: "Medellín",
          obs: "Sin total: se calcula con cantidad × precio + IVA",
        },
      ];
  const aoa = [hd].concat(ex.map((o) => FL.map((f) => o[f.k] ?? "")));
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = FL.map((f) => ({ wch: Math.max(14, L(f.l).length + 4) }));
  const ins = [
    [T("Instrucciones", "Instructions")],
    [
      T(
        `1. Una venta por fila. Las columnas con * son obligatorias. Empresa: ${emp}.`,
        `1. One sale per row.`,
      ),
    ],
    [
      T(
        "2. Fecha en formato día/mes/año (21/12/2026) o fecha de Excel.",
        "2. Date as dd/mm/yyyy.",
      ),
    ],
    [
      T(
        "3. Total cobrado = lo que pagó el cliente, con IVA." +
          (SW
            ? ""
            : " Si lo dejas vacío, se calcula con Cantidad × Precio unitario (sin IVA) + IVA."),
        "3. Total charged incl. VAT.",
      ),
    ],
    [
      SW
        ? T(
            "4. ¿Tiene IVA?: Sí o No. Si es Sí, el total ya incluye el 19 %. Comisión e impuestos de Bold son opcionales.",
            "4. VAT: Yes/No.",
          )
        : T(
            "4. Si la forma de pago es Bold, la tarifa (2,19 % + $300) y las retenciones se calculan solas.",
            "4. Bold deductions are automatic.",
          ),
    ],
    [
      T(
        "5. Las filas repetidas o ya registradas se marcan y no se importan salvo que las elijas.",
        "5. Duplicates are skipped.",
      ),
    ],
    [""],
    [T("Productos / servicios válidos", "Valid products")],
  ]
    .concat(CON.map((c) => [c]))
    .concat([[""], [T("Formas de pago", "Payment methods")]])
    .concat(PAG.map((p) => [p]))
    .concat([[""], [T("Sedes", "Locations")], ["Medellín"], ["Bogotá"]]);
  const ws2 = XLSX.utils.aoa_to_sheet(ins);
  ws2["!cols"] = [{ wch: 110 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, T("Ventas", "Sales"));
  XLSX.utils.book_append_sheet(wb, ws2, T("Instrucciones", "Instructions"));
  XLSX.writeFile(wb, `plantilla-ventas-${norm(emp).replace(/\s+/g, "-")}.xlsx`);
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installIngresosImportador() {
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-ingimp]");
    if (b) {
      e.preventDefault();
      ingImport(iEmpCur());
    }
  });
}

export {
  ING_IMP_F,
  impH,
  impDate,
  impOkD,
  impMoney,
  impYes,
  impCSV,
  impEnsureX,
  impConceptos,
  impPagos,
  impMatchConcepto,
  impMatchPago,
  impSede,
  ingImport,
  impTemplate,
  installIngresosImportador,
};
