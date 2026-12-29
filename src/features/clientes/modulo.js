import { load, saveRec } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { norm, toast, today } from "../../core/utils.js";
import { cEmp, cliOf, lvlEmpC } from "./por-empresa.js";
import { iEmp } from "../ingresos/por-empresa.js";

/* ================= CLIENTES (base de datos y relación con todo el sistema) ================= */
const CLI_GEN = [
  "cliente final",
  "cliente",
  "n/a",
  "na",
  "-",
  "sin nombre",
  "varios",
];

const cliDoc = (x) => String(x || "").replace(/\D/g, "");

const CLI_MAP = {
  reservas: {
    n: "cliente",
    doc: "doc",
    cel: "cel",
    correo: "correo",
    pais: "pais",
  },
  depositos: { n: "cliente", doc: "doc", cel: "cel", correo: "correo" },
  ingresos: { n: "cliente", doc: "doc" },
  multas: { n: "cliente", doc: "doc", cel: "cel", correo: "correo" },
  danos: {
    n: "responsable",
    doc: "doc",
    cel: "cel",
    correo: "correo",
    direccion: "direccion",
  },
  cventa: {
    n: "comprador",
    doc: "doc",
    cel: "tel",
    correo: "correo",
    direccion: "dir",
  },
  revcore: {
    n: "cliente",
    doc: "doc",
    cel: "tel",
    correo: "correo",
    direccion: "dir",
    ciudad: "ciudad",
  },
};

const CLI_TAG = {
  Frecuente: "green",
  VIP: "dark",
  Corporativo: "blue",
  Precaución: "amber",
  "No alquilar": "red",
};

function cliFind(n, doc, cel, emp) {
  const cs = cliOf(emp);
  const dd = cliDoc(doc);
  if (dd.length >= 5) {
    const c = cs.find(
      (x) =>
        cliDoc(x.data.doc) === dd ||
        (x.data.docsAlt || []).some((y) => cliDoc(y) === dd),
    );
    if (c) return c;
  }
  const nn = norm(n || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!nn) return null;
  const cc = cliDoc(cel).slice(-7);
  const nm = (x) =>
    norm(x.data.nombre || "")
      .replace(/\s+/g, " ")
      .trim() === nn ||
    (x.data.nombresAlt || []).some(
      (y) => norm(y).replace(/\s+/g, " ").trim() === nn,
    );
  return (
    cs.find(
      (x) =>
        nm(x) &&
        (!cc ||
          !cliDoc(x.data.cel) ||
          cliDoc(x.data.cel).slice(-7) === cc ||
          (x.data.celsAlt || []).some((y) => cliDoc(y).slice(-7) === cc)),
    ) || null
  );
}

async function clientSync(mod, d) {
  try {
    const mp = CLI_MAP[mod];
    const emp =
      mod === "ingresos" && typeof iEmp === "function"
        ? iEmp(d)
        : "CSF Rentals";
    if (!mp || lvl("clientes") < 2 || lvlEmpC(emp) < 2) return;
    const src =
      mod === "cventa" ? d.venta || d : mod === "revcore" ? d.venta || d : d;
    const n = String(src[mp.n] || "").trim();
    if (!n || CLI_GEN.includes(norm(n))) return;
    await load("clientes");
    const val = (k) => (mp[k] ? String(src[mp[k]] || "").trim() : "");
    const ex = cliFind(n, val("doc"), val("cel"), emp);
    if (ex) {
      const upd = {};
      for (const k of ["doc", "cel", "correo", "pais", "direccion", "ciudad"])
        if (val(k) && !ex.data[k]) upd[k] = val(k);
      if (Object.keys(upd).length)
        await saveRec(
          "clientes",
          ex,
          Object.assign({}, ex.data, upd),
          null,
          cliDoc(ex.data.doc || upd.doc) || null,
        );
    } else {
      const nd = {
        nombre: n.replace(/\s+/g, " "),
        src: "auto",
        origen: mod,
        desde: today(),
      };
      if (emp !== "CSF Rentals") nd.empCsf = emp;
      for (const k of ["doc", "cel", "correo", "pais", "direccion", "ciudad"])
        if (val(k)) nd[k] = val(k);
      await saveRec("clientes", null, nd, null, cliDoc(nd.doc) || null);
    }
  } catch (e) {
    console.warn("clientSync", e);
  }
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installClientesModulo() {
  MODS.clientes = {
    one: ["Cliente", "Customer"],
    sede: false,
    ref: (d) => cliDoc(d.doc) || null,
    files: true,
    fields: [
      {
        sec: ["Datos personales", "Personal data"],
        k: "nombre",
        l: ["Nombre completo", "Full name"],
        req: 1,
        w: 3,
      },
      {
        k: "tipoDoc",
        l: ["Tipo de documento", "ID type"],
        t: "sel",
        opts: ["CC", "CE", "Pasaporte", "PPT", "NIT", "TI", "Otro"],
        def: "CC",
        w: 1,
      },
      { k: "doc", l: ["N.º de documento", "ID number"], w: 2 },
      { k: "pais", l: ["Nacionalidad / país", "Nationality"], w: 2 },
      {
        k: "fechaNac",
        l: ["Fecha de nacimiento", "Birth date"],
        t: "date",
        w: 2,
      },
      {
        k: "cel",
        l: ["Celular / WhatsApp", "Phone / WhatsApp"],
        t: "tel",
        w: 2,
      },
      { k: "correo", l: ["Correo", "Email"], t: "email", w: 2 },
      { k: "ciudad", l: ["Ciudad", "City"], w: 2 },
      { k: "direccion", l: ["Dirección", "Address"], w: 2 },
      {
        sec: ["Licencia de conducción", "Driving license"],
        k: "licencia",
        l: ["N.º de licencia", "License no."],
        w: 2,
      },
      {
        k: "licCat",
        l: ["Categoría", "Category"],
        t: "sel",
        opts: ["A1", "A2", "B1", "Internacional", "Otra"],
        w: 2,
      },
      { k: "licVence", l: ["Vence", "Expires"], t: "date", w: 2 },
      {
        sec: ["Contacto de emergencia", "Emergency contact"],
        k: "emergNombre",
        l: ["Nombre", "Name"],
        w: 3,
      },
      { k: "emergCel", l: ["Teléfono", "Phone"], t: "tel", w: 3 },
      {
        sec: ["Relación comercial", "Relationship"],
        k: "canal",
        l: ["¿Cómo nos conoció?", "How did they find us?"],
        t: "sel",
        opts: [
          "Recurrente",
          "Referido",
          "Instagram",
          "Facebook",
          "Google",
          "Página web",
          "Booking / agencias",
          "Llegó al local",
          "Otro",
        ],
        w: 2,
      },
      {
        k: "etiqueta",
        l: ["Clasificación", "Tag"],
        t: "sel",
        opts: ["Frecuente", "VIP", "Corporativo", "Precaución", "No alquilar"],
        w: 2,
        hint: [
          "“No alquilar” y “Precaución” muestran una alerta al seleccionarlo",
          "“No alquilar” and “Precaución” show a warning when selected",
        ],
      },
      { k: "empresa", l: ["Empresa (si aplica)", "Company"], w: 2 },
      { k: "obs", l: ["Observaciones", "Notes"], t: "textarea", w: 6 },
    ],
    beforeSave: async (d, rec) => {
      d.nombre = String(d.nombre || "")
        .trim()
        .replace(/\s+/g, " ");
      const dd = cliDoc(d.doc);
      if (dd.length >= 5) {
        const dup = cliOf(cEmp(d)).find(
          (c) => c.id !== (rec && rec.id) && cliDoc(c.data.doc) === dd,
        );
        if (dup) {
          toast(
            T(
              "Ya existe un cliente con ese documento: ",
              "A customer already has that ID: ",
            ) +
              dup.data.nombre +
              (cEmp(d) !== "CSF Rentals" ? " (" + cEmp(d) + ")" : ""),
            1,
          );
          return false;
        }
      }
      return d;
    },
  };
}

export {
  CLI_GEN,
  cliDoc,
  CLI_MAP,
  CLI_TAG,
  cliFind,
  clientSync,
  installClientesModulo,
};
