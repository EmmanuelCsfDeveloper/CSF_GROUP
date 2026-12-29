import { loadMotos } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { toast } from "../../core/utils.js";
import { MOTO_ESTADOS } from "../../domain/constantes.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installMotosModulo() {
  MODS.motos = {
    one: ["Motocicleta", "Motorcycle"],
    needMotos: true,
    ref: (d) => d.placa,
    files: true,
    fields: [
      {
        sec: ["Identificación", "Identification"],
        k: "placa",
        l: ["Placa", "Plate"],
        req: 1,
        upper: 1,
        w: 1,
      },
      { k: "marca", l: ["Marca", "Make"], req: 1, w: 1 },
      { k: "modelo", l: ["Modelo / referencia", "Model"], req: 1, w: 2 },
      { k: "anio", l: ["Año modelo", "Model year"], t: "num", w: 1 },
      { k: "color", l: ["Color", "Color"], w: 1 },
      { k: "cc", l: ["Cilindraje (cc)", "Displacement (cc)"], w: 1 },
      { k: "vin", l: ["VIN / chasis", "VIN"], w: 2, upper: 1 },
      { k: "motor", l: ["N.º motor", "Engine no."], w: 2, upper: 1 },
      {
        k: "km",
        l: ["Kilometraje actual", "Current mileage"],
        t: "num",
        w: 1,
      },
      {
        sec: ["Operación", "Operation"],
        k: "propietario",
        l: ["Propietario", "Owner"],
        t: "sel",
        opts: ["Rentals", "Compraventa", "Software", "Investments", "Otro"],
      },
      {
        k: "uso",
        l: ["Uso", "Use"],
        t: "sel",
        opts: ["Flota alquiler", "Personal", "Carreras", "Compraventa"],
      },
      {
        k: "estado",
        l: ["Estado", "Status"],
        t: "sel",
        opts: MOTO_ESTADOS,
        def: "Disponible",
        req: 1,
      },
      { k: "gps", l: ["GPS", "GPS"], t: "bool", w: 1 },
      { k: "llaves", l: ["Código llaves", "Key code"], w: 1 },
      {
        k: "fechaCompra",
        l: ["Fecha de compra", "Purchase date"],
        t: "date",
      },
      { k: "diaria", l: ["Tarifa diaria", "Daily rate"], t: "money" },
      { k: "semanal", l: ["Tarifa semanal", "Weekly rate"], t: "money" },
      {
        sec: ["Documentos y vencimientos", "Documents & expirations"],
        k: "soat",
        l: ["SOAT vence", "SOAT expires"],
        t: "date",
        req: 1,
      },
      {
        k: "tecno",
        l: ["Técnico-mecánica vence", "Inspection expires"],
        t: "date",
      },
      {
        k: "transito",
        l: ["Tránsito / organismo", "Transit authority"],
        hint: ["Donde está matriculada", "Where it is registered"],
      },
      {
        k: "impVence",
        l: ["Impuesto vehicular vence", "Vehicle tax due"],
        t: "date",
      },
      {
        k: "impAnio",
        l: ["Impuesto pagado del año", "Tax paid for year"],
        t: "num",
        hint: ["Ej. 2026", "e.g. 2026"],
      },
      { k: "impValor", l: ["Valor impuesto", "Tax amount"], t: "money" },
      {
        k: "seguroTipo",
        l: ["Seguro", "Insurance"],
        t: "sel",
        opts: ["Todo riesgo", "Terceros", "Ninguno"],
      },
      {
        k: "seguroValor",
        l: ["Valor seguro", "Insurance cost"],
        t: "money",
      },
      {
        k: "seguroVence",
        l: ["Seguro vence", "Insurance expires"],
        t: "date",
      },
      {
        k: "reposicion",
        l: ["Valor de reposición", "Replacement value"],
        t: "money",
      },
      {
        sec: ["Valores sensibles", "Sensitive values"],
        k: "precioCompra",
        l: ["Precio de compra", "Purchase price"],
        t: "money",
        priv: 1,
      },
      {
        sec: ["Notas generales", "General notes"],
        k: "obs",
        l: ["Observaciones", "Notes"],
        t: "textarea",
        w: 6,
      },
    ],
    beforeSave: async (d, rec) => {
      const dup = (S.cache.motos || []).find(
        (x) => x.data.placa === d.placa && (!rec || x.id !== rec.id),
      );
      if (dup) {
        toast(
          T(
            "Ya existe una moto con esa placa",
            "A motorcycle with that plate already exists",
          ),
          1,
        );
        return false;
      }
      return d;
    },
    afterSave: async () => {
      await loadMotos(true);
    },
  };
}

export { installMotosModulo };
