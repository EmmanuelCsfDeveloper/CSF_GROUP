import { saveRec } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { S } from "../../core/state.js";
import { esc, toast, today } from "../../core/utils.js";
import { CT_TERMINOS } from "./modulo.js";
import { modal } from "../../ui/modal.js";

/* Pagos cuyo ingreso ya se creó en esta sesión, por contrato. Si guardar el contrato falla después,
   al reintentar se reutiliza ese ingreso en vez de cobrar dos veces. */
const PAGOS_HECHOS = {};

function pagoSuelto(row, p) {
  const ct = (S.cache.contratos || []).find((x) => x.id === row.id) || row;
  const enContrato = new Set((ct.data.pagos || []).map((x) => x.ingresoId));
  return (PAGOS_HECHOS[row.id] || []).find(
    (x) =>
      !enContrato.has(x.ingresoId) &&
      x.valor === p.valor &&
      x.medio === p.medio &&
      x.nota === (p.nota || "") &&
      x.concepto === (p.concepto || "Alquiler") &&
      (S.cache.ingresos || [{ id: x.ingresoId }]).some(
        (i) => i.id === x.ingresoId,
      ),
  );
}

async function ctPago(row, p, silent) {
  const d = row.data;
  const previo = pagoSuelto(row, p);
  if (previo) return previo;
  const ing = await saveRec(
    "ingresos",
    null,
    {
      fecha: today(),
      idVenta: d.numero,
      cliente: d.cliente,
      doc: d.doc,
      concepto: p.concepto || "Alquiler",
      sinOcup: "Sí",
      placa: d.placa,
      ref: d.modelo,
      cantidad: 1,
      precio: p.valor,
      ivaPct: 0,
      sinIva: p.valor,
      total: p.valor,
      pago: p.medio,
      vendedor: S.me.name + " " + (S.me.last || ""),
      obs:
        T("Pago del contrato ", "Contract payment ") +
        d.numero +
        (p.nota ? " · " + p.nota : ""),
      contratoId: row.id,
    },
    row.sede,
    d.placa,
  );
  const pg = {
    fecha: today(),
    valor: p.valor,
    medio: p.medio,
    nota: p.nota || "",
    concepto: p.concepto || "Alquiler",
    ingresoId: ing.id,
    por: S.me.email,
    at: new Date().toISOString(),
  };
  (PAGOS_HECHOS[row.id] = PAGOS_HECHOS[row.id] || []).push(pg);
  if (!silent)
    toast(
      T("Pago registrado y cargado a Ventas e ingresos", "Payment recorded"),
    );
  return pg;
}

function ctTerminos() {
  const m = modal(
    T("Términos y condiciones del contrato", "Terms & conditions"),
    `<div style="font-size:12.5px;line-height:1.55;text-align:justify;white-space:pre-wrap">${esc(CT_TERMINOS)}</div>`,
    { size: "lg" },
  );
  m.querySelector(".mb").style.maxHeight = "70vh";
  m.querySelector(".mb").style.overflowY = "auto";
}

export { ctPago, ctTerminos };
