import { MODS } from "../../core/registro.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installRevcoreModulo() {
  MODS.revcore = {
    one: ["Artículo Revcore", "Revcore item"],
    sede: false,
    formSize: "lg",
    fields: [
      { k: "categoria", l: ["Categoría", "Category"], req: 1, w: 2 },
      { k: "subcategoria", l: ["Subcategoría", "Subcategory"], w: 2 },
      { k: "marca", l: ["Marca", "Brand"], w: 2 },
      {
        k: "nombre",
        l: ["Nombre del artículo", "Item name"],
        req: 1,
        w: 4,
      },
      { k: "sku", l: ["Código / SKU", "SKU"], w: 2, upper: 1 },
      {
        k: "desc",
        l: ["Descripción / compatibilidad", "Description / fit"],
        t: "textarea",
        w: 6,
      },
      {
        k: "precio",
        l: ["Precio de venta", "Sale price"],
        t: "money",
        req: 1,
        w: 2,
      },
      {
        k: "descMax",
        l: ["Descuento máximo (%)", "Max discount (%)"],
        t: "num",
        def: 0,
        w: 2,
      },
      {
        k: "envio",
        l: ["Costo de envío sugerido", "Suggested shipping"],
        t: "money",
        w: 2,
      },
      { k: "min", l: ["Stock mínimo", "Min stock"], t: "num", w: 2 },
      {
        sec: ["Valores sensibles", "Sensitive values"],
        k: "costo",
        l: ["Tarifa / precio de compra", "Purchase cost"],
        t: "money",
        priv: 1,
      },
    ],
  };
}

export { installRevcoreModulo };
