import { T } from "../../core/i18n.js";
import { S } from "../../core/state.js";
import { money, monthName, norm, r2 } from "../../core/utils.js";
import { cliOf } from "../clientes/por-empresa.js";
import { impDate, impH, impMoney, impOkD } from "./importador.js";
import { iEmp } from "./por-empresa.js";
import { ingTrmFor, usdTxt } from "./ventas-usd.js";

/* ===== Importador: reportes de QuickBooks (Sales Receipts = link de pago, Invoices = factura directa), en USD ===== */
function qbFnv(s) {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(s)) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return ("0000000" + h.toString(16)).slice(-8);
}

const qbNk = (s) =>
  norm(String(s ?? ""))
    .replace(/[^\x00-\x7f]/g, "")
    .replace(/[^a-z0-9&@ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function qbClean(n) {
  n = String(n ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\s+\.$/, "");
  if (/^none( none)?$/i.test(n)) return "Cliente final";
  const m = n.match(/^(.*?)\s+(\d{8,})$/);
  if (m) {
    const b = m[1].trim();
    n = b.split(" ").length >= 2 ? b : `${b} (ID ${m[2]})`;
  }
  return n
    .split(" ")
    .map((w) =>
      /^[a-z]/.test(w) && !w.includes("@")
        ? w[0].toUpperCase() + w.slice(1)
        : w,
    )
    .join(" ");
}

function qbDate(v) {
  if (typeof v === "number") return impDate(v);
  const s = String(v ?? "").trim();
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) {
    let y = +m[3];
    if (y < 100) y += 2000;
    return impOkD(y, +m[1], +m[2]);
  }
  return impDate(s);
}

function qbDetect(rows) {
  for (let i = 0; i < Math.min(10, rows.length); i++) {
    const hs = (rows[i] || []).map(impH);
    if (
      hs.includes("date") &&
      hs.includes("amount") &&
      hs.includes("status") &&
      (hs.includes("customer") || hs.includes("memo"))
    ) {
      const ix = (k) => hs.indexOf(k);
      const title = String((rows[0] || [])[0] || "");
      return {
        hdr: i,
        c: {
          date: ix("date"),
          type: ix("type"),
          no: ix("no"),
          cust: ix("customer"),
          memo: ix("memo"),
          amt: ix("amount"),
          st: ix("status"),
        },
        title,
      };
    }
  }
  return null;
}

function qbBuild(st, emp, CON) {
  const rows = st.sheets[st.sheet] || [],
    Q = st.qb,
    c = Q.c,
    out = [];
  const g = (r, k) => (c[k] > -1 ? r[c[k]] : null);
  const ex = (S.cache.ingresos || []).filter((r) => iEmp(r.data) === emp);
  const byId = new Set(
    ex.map((r) => String(r.data.idVenta || "").trim()).filter(Boolean),
  );
  const cmap = new Map();
  for (const x of cliOf(emp)) {
    for (const n of [x.data.nombre, ...(x.data.nombresAlt || [])])
      if (n) {
        const k = qbNk(n);
        if (k && !cmap.has(k)) cmap.set(k, x.data.nombre);
      }
  }
  const seen = new Map(),
    inFile = new Set();
  const con = st.fixCon || CON[0];
  for (let i = Q.hdr + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    if (!r.some((v) => v != null && String(v).trim() !== "")) continue;
    const err = [],
      warn = [];
    const typ = String(g(r, "type") || "");
    const isSR =
      /receipt/i.test(typ) || (!typ && /sales receipt/i.test(Q.title));
    const stt = String(g(r, "st") || "")
      .trim()
      .toLowerCase();
    const f = qbDate(g(r, "date"));
    const amt = impMoney(g(r, "amt"));
    const memo = String(g(r, "memo") || "");
    let raw = String(g(r, "cust") || "").trim();
    if (isSR) {
      const m = memo.match(/Customer Name:\s*(.+)/);
      if (m) raw = m[1].trim();
      else if (!raw) raw = "";
    }
    const d = {
      empresa: emp,
      fecha: f,
      concepto: con,
      cantidad: 1,
      cobro: "total",
      aplicaIva: "No",
      ivaPct: 0,
      moneda: "USD",
      cuenta: "EE. UU.",
      pago: isSR ? "Link de pago (EE. UU.)" : "Factura directa (EE. UU.)",
      doc: "",
      vendedor: "",
    };
    if (stt === "void" || /voided/i.test(memo)) {
      err.push(T("Anulada en QuickBooks (void)", "Voided"));
    } else if (
      stt === "open" ||
      stt === "overdue" ||
      stt === "partial" ||
      stt === "pending"
    ) {
      err.push(
        T(
          "Pendiente de pago: todavía no es un ingreso",
          "Unpaid: not income yet",
        ) + ` (${stt})`,
      );
    } else if (!/^paid|^deposited|^closed/.test(stt) && stt)
      warn.push(`${T("Estado", "Status")}: ${stt}`);
    if (stt === "paid_disputed") {
      warn.push(T("Pago en disputa", "Disputed payment"));
      d.estadoPago = "En disputa";
    }
    if (!f) err.push(T("Fecha no válida", "Invalid date"));
    if (!(amt > 0) && !err.length)
      err.push(T("Sin valor cobrado", "No amount"));
    let name = qbClean(raw) || "Cliente final";
    const k = qbNk(name);
    if (cmap.has(k)) name = cmap.get(k);
    d.cliente = name;
    const no = String(g(r, "no") ?? "")
      .trim()
      .replace(/\.0+$/, "");
    let idv = "";
    const counted =
      !err.length || !/void|Pendiente|Unpaid|Voided/.test(err.join(" "));
    if (!isSR && no) idv = "QB-INV-" + no;
    else if (!isSR && /order\s*#\s*(\d+)/i.test(memo))
      idv = "QB-ORD-" + memo.match(/order\s*#\s*(\d+)/i)[1];
    else if (f && amt > 0 && counted) {
      const b = `${f}|${qbNk(raw)}|${Number(amt).toFixed(2)}`,
        key = (isSR ? "S" : "I") + b;
      const n = (seen.get(key) || 0) + 1;
      seen.set(key, n);
      idv = `QB-${isSR ? "SR" : "INV"}-${f.replace(/-/g, "")}-${qbFnv(b).slice(0, 6)}-${n}`;
    }
    d.idVenta = idv;
    const t = f ? ingTrmFor(f, st.trmMan) : { trm: 0, src: "" };
    if (f && !t.trm && !err.length)
      err.push(
        T("Falta la TRM de ", "Missing rate for ") + monthName(f.slice(0, 7)),
      );
    d.valorUSD = amt > 0 ? r2(amt) : 0;
    d.trm = t.trm;
    d.trmFuente = t.src;
    const cop = t.trm && amt > 0 ? Math.floor(amt * t.trm + 0.5) : 0;
    d.totalCobrado = cop;
    d.obs =
      `QuickBooks · ${isSR ? "Sales Receipt" : "Invoice" + (no ? " " + no : "")} · ${usdTxt(amt)} USD · TRM ${money(t.trm)} (${t.src})` +
      (!isSR && memo && !/voided/i.test(memo) ? `\n${memo}` : "") +
      (raw && raw !== name
        ? `\n${T("Nombre en QuickBooks", "QuickBooks name")}: ${raw}`
        : "") +
      (d.estadoPago
        ? `\n⚠ ${T("Pago en disputa en la plataforma de pago", "Disputed payment")} (${stt})`
        : "");
    let dup = "";
    if (idv && byId.has(idv))
      dup = T("Ya registrada (mismo ID)", "Already recorded (same ID)");
    else if (idv && inFile.has(idv))
      dup = T("Repetida en el archivo", "Repeated in file");
    if (idv) inFile.add(idv);
    out.push({
      n: i,
      line: i + 1,
      d,
      sede: st.fixSede,
      conRaw: "",
      con0: con,
      err,
      warn,
      dup,
      tot: cop,
      desc: 0,
      net: cop,
      usd: amt > 0 ? amt : 0,
    });
  }
  st.rows = out;
}

export { qbFnv, qbNk, qbClean, qbDate, qbDetect, qbBuild };
