import { render } from "../../app/shell.js";
import { motoBy } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { $, esc, num, plateN, toast, today } from "../../core/utils.js";
import { cvPublish } from "./modulo.js";
import { cvFicha } from "./vista.js";
import { openForm } from "../../ui/form.js";
import { modal } from "../../ui/modal.js";

/* ===== Compraventa: motos externas (compradas para la venta y en consignación) ===== */
const CV_ORIG = {
  "Flota CSF": ["", "Flota CSF"],
  "Comprada para la venta": ["blue", "Comprada para venta"],
  Consignación: ["amber", "Consignación"],
};

const cvOrigen = (d) =>
  d.motoId ? "Flota CSF" : d.origen || "Comprada para la venta";

const cvOrigPill = (d) => {
  const o = cvOrigen(d);
  if (o === "Flota CSF") return "";
  const c = CV_ORIG[o];
  return `<span class="pill ${c[0]}">${esc(T(c[1], c[1]))}</span>`;
};

const cvComision = (d, valor) =>
  d.comisionTipo === "Valor fijo"
    ? num(d.comisionValor)
    : Math.round((num(valor) * num(d.comisionPct)) / 100);

function cvAddChoice() {
  const m = modal(
    T("Agregar moto a compraventa", "Add bike to dealership"),
    `<p class="muted" style="margin-top:0">${T("¿De dónde viene la moto que vas a publicar?", "Where does the bike come from?")}</p><div class="grid g3" style="gap:10px">
  <button class="card pad" data-o="flota" style="text-align:left;cursor:pointer;border:1px solid var(--line)"><div style="font:700 16px var(--fd)">${ic("bike", 18)} ${T("Moto de la flota", "Fleet bike")}</div><div class="small muted" style="margin-top:4px">${T("Una moto de alquiler de CSF que se va a vender. Toma los datos de la sección Motos.", "A CSF rental bike being sold.")}</div></button>
  <button class="card pad" data-o="compra" style="text-align:left;cursor:pointer;border:1px solid var(--line)"><div style="font:700 16px var(--fd)">${ic("tag", 18)} ${T("Comprada para la venta", "Bought to resell")}</div><div class="small muted" style="margin-top:4px">${T("Moto de CSF comprada solo para venderla. No entra al inventario de alquiler.", "CSF bike bought only to resell.")}</div></button>
  <button class="card pad" data-o="consig" style="text-align:left;cursor:pointer;border:1px solid var(--line)"><div style="font:700 16px var(--fd)">${ic("users", 18)} ${T("Moto de un cliente", "Customer bike")}</div><div class="small muted" style="margin-top:4px">${T("Consignación: CSF publica y gestiona la venta a cambio de una comisión.", "Consignment for a commission.")}</div></button></div>`,
    {
      size: "lg",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button>`,
    },
  );
  m.addEventListener("click", (e) => {
    const b = e.target.closest("[data-o]");
    if (!b) return;
    m.remove();
    const o = b.dataset.o;
    if (o === "flota") return cvPublish(null, true);
    openForm("cventa", null, {
      preset: {
        origen: o === "consig" ? "Consignación" : "Comprada para la venta",
        interesados: [],
        gestiones: [],
      },
      title:
        o === "consig"
          ? T("Nueva moto en consignación", "New consignment bike")
          : T("Nueva moto comprada para la venta", "New resale bike"),
      onSaved: (r) => {
        render();
        setTimeout(() => cvFicha(r.id), 400);
      },
    });
  });
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installCompraventaMotosExternas() {
  (function () {
    const M = MODS.cventa;
    const ext = (d) => !d.motoId;
    M.privMod = "cventa_priv";
    M.sedeFrom = (d) =>
      d.motoId
        ? ((S._cvMotos || []).find((m) => m.id === d.motoId) || {}).sede ||
          "MED"
        : d.sedeV || "MED";
    M.fields.unshift(
      {
        sec: ["Origen de la moto", "Bike origin"],
        k: "origen",
        l: ["Origen", "Origin"],
        t: "sel",
        opts: () => [
          [
            "Comprada para la venta",
            T(
              "Comprada para la venta (de CSF, no es de la flota)",
              "Bought to resell (CSF, not fleet)",
            ),
          ],
          [
            "Consignación",
            T(
              "Consignación (moto de un cliente)",
              "Consignment (customer bike)",
            ),
          ],
        ],
        def: "Comprada para la venta",
        req: 1,
        w: 3,
        show: ext,
      },
      {
        k: "sedeV",
        l: ["Sede donde se exhibe", "Location"],
        t: "sel",
        opts: () => [
          ["MED", "Medellín"],
          ["BOG", "Bogotá"],
        ],
        def: () => (S.sede === "BOG" ? "BOG" : "MED"),
        w: 3,
        show: ext,
      },
      {
        sec: ["Datos de la moto", "Bike data"],
        k: "placa",
        l: ["Placa", "Plate"],
        req: 1,
        w: 1,
        show: ext,
      },
      { k: "extMarca", l: ["Marca", "Make"], req: 1, w: 2, show: ext },
      {
        k: "extModelo",
        l: ["Línea / referencia", "Model"],
        req: 1,
        w: 2,
        show: ext,
      },
      {
        k: "extAnio",
        l: ["Año modelo", "Year"],
        t: "num",
        w: 1,
        show: ext,
      },
      {
        k: "extKm",
        l: ["Kilometraje", "Mileage"],
        t: "num",
        w: 1,
        show: ext,
      },
      { k: "extColor", l: ["Color", "Color"], w: 1, show: ext },
      { k: "extCc", l: ["Cilindraje", "cc"], w: 1, show: ext },
      { k: "extVin", l: ["VIN / chasis", "VIN"], w: 2, show: ext },
      { k: "extMotor", l: ["N.º motor", "Engine no."], w: 1, show: ext },
      {
        k: "extSoat",
        l: ["SOAT vence", "SOAT expires"],
        t: "date",
        w: 2,
        show: ext,
      },
      {
        k: "extTecno",
        l: ["Tecnomecánica vence", "Inspection expires"],
        t: "date",
        w: 2,
        show: ext,
      },
      {
        k: "extImpAnio",
        l: ["Último año de impuesto pagado", "Last tax year paid"],
        t: "num",
        w: 1,
        show: ext,
      },
      {
        k: "extTransito",
        l: ["Tránsito", "Transit authority"],
        w: 1,
        show: ext,
      },
      {
        sec: [
          "Propietario y condiciones de consignación",
          "Owner & consignment terms",
        ],
        k: "propNombre",
        l: ["Nombre del propietario", "Owner name"],
        req: 1,
        w: 3,
        show: (d) => ext(d) && d.origen === "Consignación",
      },
      {
        k: "propDoc",
        l: ["Documento", "ID"],
        w: 1,
        show: (d) => ext(d) && d.origen === "Consignación",
      },
      {
        k: "propCel",
        l: ["Celular", "Phone"],
        t: "tel",
        w: 2,
        show: (d) => ext(d) && d.origen === "Consignación",
      },
      {
        k: "propCorreo",
        l: ["Correo", "Email"],
        t: "email",
        w: 2,
        show: (d) => ext(d) && d.origen === "Consignación",
      },
      {
        k: "precioPropietario",
        l: ["Valor mínimo que recibe el propietario", "Minimum to owner"],
        t: "money",
        w: 2,
        show: (d) => ext(d) && d.origen === "Consignación",
      },
      {
        k: "fConsig",
        l: ["Fecha del acuerdo", "Agreement date"],
        t: "date",
        def: today,
        w: 2,
        show: (d) => ext(d) && d.origen === "Consignación",
      },
      {
        k: "comisionTipo",
        l: ["Comisión de CSF", "CSF commission"],
        t: "sel",
        opts: ["Porcentaje", "Valor fijo"],
        def: "Porcentaje",
        w: 2,
        show: (d) => ext(d) && d.origen === "Consignación",
      },
      {
        k: "comisionPct",
        l: ["Comisión %", "Commission %"],
        t: "num",
        w: 2,
        show: (d) =>
          ext(d) &&
          d.origen === "Consignación" &&
          d.comisionTipo !== "Valor fijo",
      },
      {
        k: "comisionValor",
        l: ["Comisión (valor)", "Commission"],
        t: "money",
        w: 2,
        show: (d) =>
          ext(d) &&
          d.origen === "Consignación" &&
          d.comisionTipo === "Valor fijo",
      },
      {
        k: "consigVence",
        l: ["Vigencia de la consignación", "Valid until"],
        t: "date",
        w: 2,
        show: (d) => ext(d) && d.origen === "Consignación",
      },
      {
        sec: [
          "Compra de la moto (solo super administradores)",
          "Purchase (super admins only)",
        ],
        k: "precioCompra",
        l: ["Precio de compra", "Purchase price"],
        t: "money",
        priv: 1,
        w: 2,
        show: (d) => ext(d) && d.origen !== "Consignación",
      },
      {
        k: "fCompraV",
        l: ["Fecha de compra", "Purchase date"],
        t: "date",
        priv: 1,
        w: 2,
        show: (d) => ext(d) && d.origen !== "Consignación",
      },
      {
        k: "proveedorCompra",
        l: ["Comprada a", "Bought from"],
        priv: 1,
        w: 2,
        show: (d) => ext(d) && d.origen !== "Consignación",
      },
    );
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      if (!d.motoId) {
        d.placa = plateN(d.placa || "");
        d.modelo = `${d.extMarca || ""} ${d.extModelo || ""}`.trim();
        const fleet =
          (S._cvMotos || []).find((m) => m.placa === d.placa) ||
          motoBy(d.placa);
        if (fleet && !rec) {
          toast(
            T(
              "Esa placa pertenece a la flota de CSF. Agrégala con la opción “Moto de la flota”.",
              "That plate belongs to the CSF fleet. Use “Fleet bike”.",
            ),
            1,
          );
          return false;
        }
        const dup = (S.cache.cventa || []).find(
          (c) =>
            c.id !== (rec && rec.id) &&
            c.data.placa === d.placa &&
            !["Vendida", "Retirada"].includes(c.data.estado),
        );
        if (dup) {
          toast(
            T("Esta moto ya está publicada en compraventa.", "Already listed."),
            1,
          );
          return false;
        }
        if (
          d.origen === "Consignación" &&
          d.comisionTipo !== "Valor fijo" &&
          !num(d.comisionPct)
        ) {
          toast(
            T("Indica el porcentaje de comisión", "Enter the commission %"),
            1,
          );
          return false;
        }
      }
      return ob ? ob(d, rec, ctx) : d;
    };
    const oc = M.onChange;
    M.onChange = (d, form, ctx) => {
      if (oc) oc(d, form, ctx);
      if (!d.motoId) {
        const a = $('[data-k="anuncio"]', form);
        if (a && !a.value && d.extMarca && d.extModelo) {
        }
      }
    };
  })();
}

export {
  CV_ORIG,
  cvOrigen,
  cvOrigPill,
  cvComision,
  cvAddChoice,
  installCompraventaMotosExternas,
};
