import { L, T } from "./i18n.js";
import { S, SEDES } from "./state.js";

/* ================= UTILS ================= */
const $ = (s, r = document) => r.querySelector(s),
  $$ = (s, r = document) => [...r.querySelectorAll(s)];

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c],
  );

const num = (v) => {
  if (v == null || v === "") return 0;
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const n = parseFloat(
    String(v)
      .replace(/[^\d.,-]/g, "")
      .replace(/\.(?=\d{3}(\D|$))/g, "")
      .replace(",", "."),
  );
  return isNaN(n) ? 0 : n;
};

const r2 = (v) => Math.round((num(v) + Number.EPSILON) * 100) / 100;

const money = (v) => {
  const n = r2(v);
  return (
    (n < 0 ? "-" : "") +
    "$" +
    Math.abs(n).toLocaleString("es-CO", {
      minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
      maximumFractionDigits: 2,
    })
  );
};

const mIn = (v) => {
  const n = r2(v);
  return n ? n.toLocaleString("es-CO", { maximumFractionDigits: 2 }) : "";
};

function moneyFmt(el, ev) {
  const raw = el.value,
    c = el.selectionStart,
    len = raw.length;
  let s = raw.replace(/[^\d.,]/g, "");
  const typed = ev && ev.data;
  if (typed === "." && s.endsWith(".")) s = s.slice(0, -1) + ",";
  const lc = s.lastIndexOf(",");
  let ip = s,
    dp = null;
  if (lc >= 0) {
    ip = s.slice(0, lc);
    dp = s
      .slice(lc + 1)
      .replace(/\D/g, "")
      .slice(0, 2);
  }
  ip = ip.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  el.value =
    (ip ? (+ip).toLocaleString("es-CO") : dp !== null ? "0" : "") +
    (dp !== null ? "," + dp : "");
  const nc = Math.max(0, c + (el.value.length - len));
  try {
    el.setSelectionRange(nc, nc);
  } catch (_) {}
  return el.value;
}

const fmtN = (v) =>
  num(v).toLocaleString("es-CO", { maximumFractionDigits: 2 });

const pad = (n) => String(n).padStart(2, "0");

const iso = (d) =>
  d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());

const today = () => iso(new Date());

const pd = (s) => {
  if (!s) return null;
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
};

const addD = (s, n) => {
  const d = pd(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};

const diffD = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);

const MES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

const MON = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const DOW = () =>
  S.lang === "en"
    ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
    : ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

const DOWL = () =>
  S.lang === "en"
    ? [
        "Sunday",
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
      ]
    : [
        "domingo",
        "lunes",
        "martes",
        "miércoles",
        "jueves",
        "viernes",
        "sábado",
      ];

const fd = (s) => {
  const d = pd(s);
  if (!d) return s || "";
  return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear();
};

const fdl = (s) => {
  const r = _fdl(s);
  return r.charAt(0).toUpperCase() + r.slice(1);
};

const _fdl = (s) => {
  const d = pd(s);
  if (!d) return s || "";
  return S.lang === "en"
    ? `${DOWL()[d.getDay()]}, ${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`
    : `${DOWL()[d.getDay()]} ${d.getDate()} de ${MES[d.getMonth()]} de ${d.getFullYear()}`;
};

const monthName = (ym) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])/.test(ym || "")) return "";
  const [y, m] = ym.split("-");
  return (S.lang === "en" ? MON : MES)[+m - 1] + " " + y;
};

const curYM = () => today().slice(0, 7);

const fdt = (s) => {
  if (!s) return "";
  const d = new Date(s);
  if (isNaN(d)) return "";
  return fd(iso(d)) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
};

const uid = () => Math.random().toString(36).slice(2, 8).toUpperCase();

const norm = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const plateN = (s) =>
  String(s || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");

const plateH = (p) => (p ? `<span class="plate">${esc(p)}</span>` : "");

const sedeN = (s) => SEDES[s] || s || "";

const debounce = (f, ms = 250) => {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => f(...a), ms);
  };
};

/* Evita el doble clic: mientras la acción anterior no termine, los clics nuevos se ignoran. */
const unaVez = (fn) => {
  let ocupado = false;
  return async function (...a) {
    if (ocupado) return;
    ocupado = true;
    try {
      return await fn.apply(this, a);
    } finally {
      ocupado = false;
    }
  };
};

function toast(msg, err) {
  /* Sin conexión fallan muchas consultas a la vez: el mismo aviso se muestra una sola vez */
  if ($$("#toasts .toast").some((x) => x.textContent === String(msg))) return;
  const t = document.createElement("div");
  t.className = "toast" + (err ? " err" : "");
  t.textContent = msg;
  $("#toasts").appendChild(t);
  setTimeout(() => t.remove(), err ? 5200 : 2800);
}

const ERRS = {
  sin_permiso: [
    "No tienes permiso para esta acción",
    "You are not allowed to do this",
  ],
  stock_insuficiente: [
    "Stock insuficiente en la sede",
    "Not enough stock at this location",
  ],
  descuento_excedido: [
    "El descuento supera el máximo permitido",
    "Discount exceeds the allowed maximum",
  ],
  datos_incompletos: ["Faltan datos obligatorios", "Required data is missing"],
  sede_no_permitida: [
    "No puedes operar en esa sede",
    "You cannot operate at that location",
  ],
  clave_corta: [
    "La contraseña debe tener al menos 6 caracteres",
    "Password must have at least 6 characters",
  ],
  no_puedes_quitarte_acceso: [
    "No puedes quitarte tu propio acceso",
    "You cannot remove your own access",
  ],
  tipo_no_permitido: [
    "El artículo no permite este tipo de movimiento",
    "This item does not allow this movement type",
  ],
};

function errMsg(e) {
  const m = (e && (e.message || e.error_description || e.msg)) || String(e);
  for (const k in ERRS) if (m.includes(k)) return L(ERRS[k]);
  if (/row-level security|permission denied/i.test(m))
    return L(ERRS.sin_permiso);
  if (/Invalid login/i.test(m))
    return T("Correo o contraseña incorrectos", "Wrong email or password");
  if (/Failed to fetch|NetworkError|Load failed|network/i.test(m))
    return T(
      "No hay conexión con el servidor. Revisa tu internet y abre la página publicada en Netlify (no la vista previa del archivo).",
      "Cannot reach the server. Check your internet and open the published Netlify page (not the file preview).",
    );
  if (/abort/i.test(m))
    return T(
      "El servidor tardó demasiado en responder. Inténtalo de nuevo.",
      "The server took too long to respond. Try again.",
    );
  if (/statement timeout/i.test(m))
    return T(
      "La base de datos tardó demasiado en responder. Inténtalo de nuevo.",
      "The database took too long to respond. Try again.",
    );
  if (/JWT|refresh token/i.test(m))
    return T(
      "Tu sesión venció. Recarga la página e ingresa de nuevo.",
      "Your session expired. Reload the page and sign in again.",
    );
  if (/JSON object requested/i.test(m))
    return T(
      "El registro ya no existe o no tienes permiso para modificarlo.",
      "The record no longer exists or you are not allowed to change it.",
    );
  if (/maximum allowed size|payload too large/i.test(m))
    return T(
      "El archivo es demasiado grande para subirlo.",
      "The file is too large to upload.",
    );
  if (/Email not confirmed/i.test(m))
    return T(
      "Tu correo no está confirmado. Pide al super administrador que te asigne la contraseña de nuevo.",
      "Email not confirmed. Ask the super admin to set your password again.",
    );
  return m;
}

export {
  $,
  $$,
  esc,
  num,
  r2,
  money,
  mIn,
  moneyFmt,
  fmtN,
  pad,
  iso,
  today,
  pd,
  addD,
  diffD,
  MES,
  MON,
  DOW,
  DOWL,
  fd,
  fdl,
  _fdl,
  monthName,
  curYM,
  fdt,
  uid,
  norm,
  plateN,
  plateH,
  sedeN,
  debounce,
  unaVez,
  toast,
  ERRS,
  errMsg,
};
