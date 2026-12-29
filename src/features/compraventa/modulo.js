import { render } from "../../app/shell.js";
import { load } from "../../core/data.js";
import { EN, T, tr } from "../../core/i18n.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  errMsg,
  esc,
  fd,
  fmtN,
  sedeN,
  toast,
  today,
} from "../../core/utils.js";
import { cvAddChoice } from "./motos-externas.js";
import { cvFicha } from "./vista.js";
import { openForm } from "../../ui/form.js";
import { closeDrawer, modal } from "../../ui/modal.js";

/* ================= COMPRAVENTA ================= */
const CV_EST = [
  "Disponible",
  "En negociación",
  "Reservada",
  "Vendida",
  "Retirada",
];

const CV_COL = {
  Disponible: "green",
  "En negociación": "amber",
  Reservada: "blue",
  Vendida: "dark",
  Retirada: "",
};

const CV_LEAD = [
  "Nuevo",
  "Contactado",
  "Visitó / vio la moto",
  "Prueba de manejo",
  "Hizo oferta",
  "Negociando",
  "Comprador",
  "Descartado",
];

const CV_LCOL = {
  Nuevo: "blue",
  Contactado: "",
  "Visitó / vio la moto": "amber",
  "Prueba de manejo": "amber",
  "Hizo oferta": "red",
  Negociando: "red",
  Comprador: "green",
  Descartado: "",
};

const CV_CANAL = [
  "Presencial",
  "WhatsApp",
  "Llamada",
  "Instagram",
  "Facebook / Marketplace",
  "TuCarro / OLX",
  "Referido",
  "Página web",
  "Otro",
];

async function cvLoad(force) {
  const [cv, mo] = await Promise.all([
    load("cventa", force),
    (async () => {
      if (S._cvMotos && !force) return S._cvMotos;
      const { data, error } = await SB.rpc("compraventa_motos");
      if (error) {
        toast(errMsg(error), 1);
        return [];
      }
      S._cvMotos = data || [];
      return S._cvMotos;
    })(),
  ]);
  return { cv, mo };
}

const cvMoto = (r) => {
  const d = r.data;
  if (!d.motoId)
    return {
      placa: d.placa,
      marca: d.extMarca,
      modelo: d.extModelo,
      anio: d.extAnio,
      km: d.extKm,
      color: d.extColor,
      cc: d.extCc,
      soat: d.extSoat,
      tecno: d.extTecno,
      impAnio: d.extImpAnio,
      transito: d.extTransito,
      vin: d.extVin,
      motor: d.extMotor,
      externa: true,
      sede: r.sede,
    };
  return (S._cvMotos || []).find((m) => m.id === d.motoId) || {};
};

const cvLeads = (d) => d.interesados || [];

async function cvFromMoto(rec) {
  await cvLoad(true);
  const ex = (S.cache.cventa || []).find(
    (c) => c.data.motoId === rec.id && c.data.estado !== "Retirada",
  );
  closeDrawer();
  S.params.cv2 = Object.assign(S.params.cv2 || {}, { open: null });
  location.hash = "#compraventa";
  if (ex) {
    setTimeout(() => cvFicha(ex.id), 400);
    return;
  }
  cvPublish(rec.id);
}

async function cvPublish(motoId) {
  await cvLoad(true);
  const listed = new Set(
    (S.cache.cventa || [])
      .filter(
        (c) => c.data.estado !== "Retirada" && c.data.estado !== "Vendida",
      )
      .map((c) => c.data.motoId),
  );
  const opts = S._cvMotos.filter(
    (m) => m.estado !== "Vendida" && !listed.has(m.id),
  );
  if (!motoId && !arguments[1]) return cvAddChoice();
  if (!motoId) {
    const m = modal(
      T(
        "Agregar moto de la flota a compraventa",
        "Add fleet bike to dealership",
      ),
      `<div class="f"><label>${T("Moto", "Motorcycle")}</label><select data-m>${opts.map((x) => `<option value="${x.id}">${esc(x.placa)} · ${esc((x.marca || "") + " " + (x.modelo || ""))} ${x.anio || ""} · ${esc(sedeN(x.sede))}${x.estado !== "Disponible" ? " (" + tr(x.estado) + ")" : ""}</option>`).join("")}</select></div>`,
      {
        size: "sm",
        foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${T("Continuar", "Continue")}</button>`,
      },
    );
    $("[data-ok]", m).onclick = () => {
      const id = $("[data-m]", m).value;
      m.remove();
      if (id) cvPublish(id);
    };
    return;
  }
  const mo = S._cvMotos.find((x) => x.id === motoId);
  if (!mo)
    return toast(
      T("No tienes acceso a esa moto", "No access to that motorcycle"),
      1,
    );
  const anuncio =
    `${mo.marca || ""} ${mo.modelo || ""} ${mo.anio || ""}`.trim() +
    (mo.km ? ` · ${fmtN(mo.km)} km` : "") +
    (mo.color ? ` · ${mo.color}` : "") +
    (mo.cc ? ` · ${mo.cc} cc` : "") +
    `. ${T("SOAT hasta", "SOAT until")} ${fd(mo.soat)}${mo.tecno ? " · " + T("Tecnomecánica hasta", "Inspection until") + " " + fd(mo.tecno) : ""}. ${T("Excelente estado, papeles al día.", "Great condition, papers up to date.")}`;
  openForm("cventa", null, {
    preset: {
      motoId,
      placa: mo.placa,
      modelo: `${mo.marca || ""} ${mo.modelo || ""}`.trim(),
      interesados: [],
      gestiones: [],
      anuncio,
    },
    title: T("Publicar en compraventa · ", "List for sale · ") + mo.placa,
    onSaved: (r) => {
      S._cvMotos = null;
      render();
      setTimeout(() => cvFicha(r.id), 400);
    },
  });
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installCompraventaModulo() {
  Object.assign(EN, {
    "En negociación": "Negotiating",
    Retirada: "Withdrawn",
    Nuevo: "New",
    Contactado: "Contacted",
    "Visitó / vio la moto": "Visited",
    "Prueba de manejo": "Test ride",
    "Hizo oferta": "Made offer",
    Negociando: "Negotiating",
    Comprador: "Buyer",
    Descartado: "Discarded",
    Pendiente: "Pending",
    "En trámite": "In process",
    Realizado: "Done",
  });

  MODS.cventa = {
    one: ["Moto en compraventa", "Listed motorcycle"],
    sede: false,
    sedeFrom: (d) =>
      ((S._cvMotos || []).find((m) => m.id === d.motoId) || {}).sede || "MED",
    ref: (d) => d.placa,
    files: false,
    fields: [
      {
        sec: ["Oferta", "Listing"],
        k: "precio",
        l: ["Precio de venta publicado", "Asking price"],
        t: "money",
        req: 1,
        w: 2,
      },
      {
        k: "precioMin",
        l: ["Precio mínimo autorizado", "Minimum authorized price"],
        t: "money",
        w: 2,
        hint: [
          "Por debajo de este valor la venta requiere autorización",
          "Below this the sale needs authorization",
        ],
      },
      {
        k: "estado",
        l: ["Estado", "Status"],
        t: "sel",
        opts: (ctx) =>
          ctx && ctx.data && ctx.data.estado === "Vendida"
            ? ["Vendida"]
            : CV_EST.filter((x) => x !== "Vendida"),
        def: "Disponible",
        req: 1,
        w: 2,
      },
      {
        k: "fAprobacion",
        l: ["Fecha de publicación", "Listed on"],
        t: "date",
        def: today,
        w: 2,
      },
      {
        k: "canales",
        l: ["Publicada en", "Published on"],
        w: 4,
        hint: [
          "Ej. Marketplace, Instagram, TuCarro",
          "e.g. Marketplace, Instagram",
        ],
      },
      {
        k: "anuncio",
        l: ["Texto del anuncio", "Ad text"],
        t: "textarea",
        w: 6,
        hint: [
          "Descripción para copiar y publicar",
          "Description to copy and publish",
        ],
      },
      {
        k: "obs",
        l: ["Observaciones internas", "Internal notes"],
        t: "textarea",
        w: 6,
      },
    ],
  };
}

export {
  CV_EST,
  CV_COL,
  CV_LEAD,
  CV_LCOL,
  CV_CANAL,
  cvLoad,
  cvMoto,
  cvLeads,
  cvFromMoto,
  cvPublish,
  installCompraventaModulo,
};
