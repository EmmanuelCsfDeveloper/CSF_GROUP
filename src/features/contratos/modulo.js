import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { MODS } from "../../core/registro.js";
import { SB } from "../../core/supabase.js";
import { esc, iso, mIn, moneyFmt, num, r2 } from "../../core/utils.js";
import { MODLIST } from "../usuarios/index.js";

/* ======================================================================
   CONTRATOS DE ALQUILER (Fase 1) · solo visible con permiso 'contratos'
   ====================================================================== */
const CT_CHK = {
  ext: [
    "Carrocería sin rayones/golpes",
    "Carenado y tapas bien sujetas",
    "Asiento en buen estado",
    "Retrovisores (ajuste y sin daños)",
    "Luces delanteras (bajas/altas)",
    "Luces traseras",
    "Intermitentes (todos lados)",
    "Luz de freno",
    "Bocina / claxon",
  ],
  mec: [
    "Nivel de aceite",
    "Nivel de combustible",
    "Nivel de líquido de frenos",
    "Freno delantero (función correcta)",
    "Freno trasero",
    "Estado de pastillas de freno",
    "Suspensión delantera",
    "Suspensión trasera",
    "Presión de llantas",
    "Estado de llantas (desgaste)",
    "Cadena engrasada y tensada",
    "Transmisión (funcionamiento suave)",
    "Batería (encendido sin fallas)",
    "Panel de instrumentos funcional",
    "Velocímetro / tacómetro",
  ],
  acc: [
    "Llave de encendido",
    "Llave de repuesto (si aplica)",
    "Casco incluido (si aplica)",
    "Soporte / baúl / parrilla",
    "Herramientas básicas",
  ],
};

const CT_CHKT = {
  ext: ["1. Revisión visual externa", "1. External check"],
  mec: ["2. Componentes mecánicos / funcionales", "2. Mechanical"],
  acc: ["3. Accesorios y elementos incluidos", "3. Accessories"],
};

const CT_COMB = ["E", "1/4", "1/2", "3/4", "F"];

const CT_ZONAS = [
  "Frontal",
  "Lateral izquierdo",
  "Lateral derecho",
  "Trasera",
  "Tanque",
  "Asiento",
  "Manubrio / mandos",
  "Rines / llantas",
  "Escape",
  "Motor",
  "Otra",
];

const CT_TIPOS = [
  "Golpe / abolladura",
  "Rayón",
  "Raspón",
  "Fisura / quiebre",
  "Faltante",
  "Otro",
];

const CT_EMP = {
  nombre: "CSF RENTALS S.A.S.",
  nit: "901813239-0",
  dir: "Cra. 43a #31 55, La Candelaria, Medellín",
  web: "https://csfrentals.com",
  mail: "david@csfrentals.com",
};

const CT_TERMINOS =
  "Entre CSF RENTALS S.A.S., sociedad comercial legalmente constituida en Colombia, identificada con NIT 901813239-0, con domicilio en Cra. 43a #31 55, La Candelaria, Medellín, quien en adelante se denominará LA ARRENDADORA, y EL ARRENDATARIO identificado en la factura de renta del vehiculo, se celebra el presente Contrato de Arrendamiento de Motocicleta, que se regirá por las siguientes cláusulas: PRIMERA. OBJETO: LA ARRENDADORA entrega a título de arrendamiento la motocicleta descrita en el Acta de Entrega (marca, modelo, placa, cilindraje, accesorios y estado), para su uso exclusivo dentro del territorio nacional, obligándose EL ARRENDATARIO a pagar el canon pactado y a restituir en las condiciones establecidas. SEGUNDA. DURACIÓN: El término del presente contrato será el indicado en el Acta de Entrega suscrita por las partes al momento de la entrega del vehículo. En caso de retardo en la devolución del vehículo por parte de EL ARRENDATARIO, se causará el cobro de las horas o días adicionales correspondientes, de conformidad con la tarifa vigente establecida por EL ARRENDADOR, sin perjuicio de la aplicación de la cláusula penal pactada y de las acciones legales a que haya lugar. El incumplimiento en la devolución dentro del término acordado facultará igualmente a EL ARRENDADOR para iniciar las acciones necesarias para la recuperación del vehículo, incluyendo la localización mediante el sistema de rastreo GPS instalado en la motocicleta y, de ser necesario, el acompañamiento de las autoridades competentes.TERCERA. CANON, FORMA DE PAGO y TARIFAS ADICIONALES: El canon de arrendamiento por el período pactado asciende a la suma de dinero establecida en la tarifa vigente publicada en la página web oficial (https://csfrentals.com/), suma que EL ARRENDATARIO se obliga a pagar de manera anticipada y como requisito indispensable para la entrega material de la motocicleta. El pago del canon constituye obligación principal, clara, expresa y exigible desde la suscripción del presente contrato.El valor pactado corresponde exclusivamente al término inicialmente acordado. Cualquier utilización que exceda el plazo convenido, aun por fracción de hora, generará el cobro automático de tiempo adicional conforme a la tarifa vigente publicada en la página web oficial de LA ARRENDADORA al momento de la devolución efectiva del vehículo.Para efectos de liquidación: 1. Las fracciones de tiempo superiores a treinta (30) minutos se liquidarán como hora completa. 2. El retraso superior a tres (3) horas dará lugar al cobro del día completo conforme tarifa vigente. 3. La no restitución dentro del plazo acordado generará, además del cobro correspondiente, lucro cesante por indisponibilidad del vehículo. Las tarifas podrán ser actualizadas unilateralmente por LA ARRENDADORA y se entenderán aceptadas por EL ARRENDATARIO con la suscripción del presente contrato. El no pago oportuno de cualquier suma generará intereses moratorios a la tasa máxima legal permitida. CUARTA. GARANTÍA MEDIANTE TARJETA Y AUTORIZACIÓN DE DÉBITO: Como garantía del cumplimiento de todas las obligaciones derivadas del presente contrato, EL ARRENDATARIO se obliga a suministrar una tarjeta de crédito o débito vigente perteneciente a las franquicias Visa, Mastercard, American Express, Diners Club o cualquier otra red de pago internacionalmente aceptada identificada; el uso de la tarjeta de la cual sea titular o autorizado legítimo, y autoriza expresa, previa e irrevocablemente a LA ARRENDADORA para realizar cargos directos, presenciales o no presenciales, derivados del presente contrato. Dicha autorización comprende, sin limitarse a: 1 .Comparendos, fotomultas e infracciones de tránsito, incluso aquellas notificadas con posterioridad a la terminación del contrato pero generadas durante su vigencia. 2. Daños totales o parciales a la motocicleta. 3. Valor de deducibles de póliza. 4. Pérdida de llaves, documentos o accesorios. 5. Lucro cesante por el tiempo en que la motocicleta permanezca fuera de operación por cargas atribuibles al ARRENDATARIO 6. Gastos de grúa, parqueadero, liberación ante autoridad competente. 7. Gastos jurídicos, honorarios de abogados y costas procesales. 8. Cualquier suma adeudada por incumplimiento contractual atribuible al ARRENDATARIO. EL ARRENDATARIO declara que conoce y acepta que los cargos podrán realizarse incluso con posterioridad a la restitución de la motocicleta, siempre que tengan origen en hechos ocurridos durante la vigencia del contrato. La negativa de pago o el bloqueo injustificado del medio de pago no exime de responsabilidad y constituirá incumplimiento grave, facultando a LA ARRENDADORA para iniciar acciones judiciales y reportes a centrales de riesgo conforme la ley. LA ARRENDADORA informará previamente al ARRENDATARIO el concepto y valor del cargo cuando ello sea posible sin afectar la efectividad de la garantía. QUINTA. RECONOCIMIENTO EXPRESO DE OBLIGACIÓN Y MÉRITO EJECUTIVO: EL ARRENDATARIO reconoce expresamente que el presente contrato contiene obligaciones claras, expresas y exigibles, y en consecuencia presta mérito ejecutivo conforme a lo dispuesto en el artículo 422 del Código General del Proceso. En virtud de lo anterior, EL ARRENDATARIO acepta que cualquier suma derivada del presente contrato podrá ser exigida judicialmente mediante proceso ejecutivo, incluyendo pero sin limitarse a: 1. Canon de arrendamiento. 2. Valores por tiempo adicional de uso. 3. Daños totales o parciales ocasionados al vehículo. 4. Deducibles de póliza. 5. Comparendos e infracciones de tránsito. 6. Lucro cesante por indisponibilidad del vehículo. 7. Gastos de recuperación, transporte o parqueadero. 8. Honorarios jurídicos y gastos de cobranza. EL ARRENDATARIO acepta que constituirán plena prueba del monto adeudado, salvo prueba en contrario: 1. El presente contrato. 2. El acta de entrega y el acta de devolución. 3. El registro fotográfico y audiovisual. 4. Los informes técnicos o peritajes. 5. Los estados de cuenta o liquidaciones emitidas por LA ARRENDADORA. SEXTA. OBLIGACIONES DEL ARRENDATARIO: Conducir personalmente (salvo autorización escrita): 1. No exceder los límites de velocidad ni capacidad técnica. 2. No realizar stunt, acrobacias o conducción temeraria. 3. No modificar piezas, escapes o accesorios. 4. Asumir mantenimiento derivado de uso indebido. 5. Responder por daños mecánicos por revolución o mal uso. 6.Será responsable de daños parciales, totales, hurto y pérdida de accesorios. 7. Informar inmediatamente cualquier siniestro. 8. EL ARRENDATARIO es responsable incluso en casos de fuerza mayor. 9. No subarrendar el vehículo Parágrafo: En caso de que EL ARRENDATARIO autorice a un tercero para conducir o tener la tenencia del vehículo objeto del presente contrato, EL ARRENDATARIO será responsable por las acciones u omisiones del tercero autorizado, respondiendo de manera plena por cualquier daño, perjuicio, infracción de tránsito, sanción administrativa, gasto, multa, deducible o incumplimiento contractual que se derive del uso del vehículo. En todo caso, dicha autorización no exonerará ni limitará la responsabilidad contractual asumida por EL ARRENDATARIO frente a LA ARRENDADORA. SÉPTIMA. PROCEDIMIENTO EN CASO DE SINIESTRO, HURTO O INMOVILIZACIÓN: En caso de accidente de tránsito, hurto, daño, inmovilización por autoridad competente o cualquier evento que afecte la integridad jurídica o material de la motocicleta, EL ARRENDATARIO deberá: 1. Informar de manera inmediata a LA ARRENDADORA, por el medio de contacto oficial dispuesto, dentro de la primera hora siguiente al evento. 2. Abstenerse de reconocer responsabilidad, conciliar, transigir, suscribir acuerdos o asumir compromisos frente a terceros sin autorización expresa y escrita de LA ARRENDADORA. 3. Formular la denuncia penal correspondiente dentro de las veinticuatro (24) horas siguientes cuando el evento lo requiera, y remitir copia de la misma. 4. Permanecer en el lugar del siniestro cuando legalmente sea exigible, colaborar con las autoridades y suministrar información veraz. 5. Adoptar todas las medidas razonables para mitigar el daño y evitar agravaciones adicionales. El incumplimiento de cualquiera de estas obligaciones facultará a LA ARRENDADORA para: 1. Declarar la pérdida de cualquier cobertura derivada de la póliza privada opcional. 2. Exigir la reparación integral de los perjuicios ocasionados. 3. Hacer efectivas las garantías contractuales y los cargos autorizados. En todo caso, la responsabilidad del ARRENDATARIO subsistirá cuando el siniestro se derive de conducta dolosa, culpa grave, conducción bajo efectos de alcohol o sustancias psicoactivas, o uso no autorizado del vehículo. Parágrafo: En los casos mencionados anteriormente, EL ARRENDATARIO pagará el canon diario vigente por cada día en que la motocicleta permanezca fuera de operación. OCTAVA. INFRACCIONES DE TRÁNSITO: EL ARRENDATARIO asume todas las infracciones ocurridas durante la vigencia y aquellas notificadas con posterioridad pero generadas durante el período de uso. Autoriza expresamente a LA ARRENDADORA a: 1. Identificarlo como conductor. 2. Pagar la infracción. 3. Descontar valores de la tarjeta suministrada 4. Realizar cobros posterioresNOVENA. CLÁUSULA PENAL: En caso de incumplimiento grave, apropiación indebida, no devolución o uso prohibido, EL ARRENDATARIO pagará a título de cláusula penal una suma equivalente a 10 (SMLMV) salarios mínimos legales mensuales vigentes, sin perjuicio de indemnización adicional por daños superiores. DÉCIMA. TERMINACIÓN UNILATERAL ANTICIPADA Y RECUPERACIÓN DEL VEHÍCULO: LA ARRENDADORA podrá dar por terminado el presente contrato de manera inmediata, sin necesidad de requerimiento judicial previo, cuando ocurra cualquiera de los siguientes eventos: 1. Incumplimiento total o parcial de las obligaciones contractuales. 2. Uso indebido, temerario o distinto al autorizado. 3. Conducción por persona no autorizada. 4. Suministro de información falsa o inexacta. 5. Mora en la restitución del vehículo. 6. Siniestro grave que comprometa la integridad del bien o el riesgo patrimonial de LA ARRENDADORA. 7. Bloqueo injustificado del medio de pago suministrado como garantía. Declarada la terminación, EL ARRENDATARIO deberá restituir de manera inmediata la motocicleta en el lugar indicado por LA ARRENDADORA. En caso de negativa, retardo o imposibilidad de recuperación voluntaria, LA ARRENDADORA queda facultada para: 1. Activar mecanismos tecnológicos de localización, rastreo o bloqueo remoto instalados en el vehículo. 2. Adelantar las acciones civiles, penales o policivas necesarias para la recuperación material del bien. 3. Hacer efectivas las garantías contractuales y realizar los cargos autorizados. EL ARRENDATARIO declara conocer y aceptar la existencia de sistemas tecnológicos de monitoreo y control instalados en la motocicleta, autorizando su uso exclusivo para fines de seguridad, protección del activo y recuperación ante incumplimiento. La terminación unilateral no exonera al ARRENDATARIO del pago de sumas adeudadas ni de la indemnización de perjuicios correspondientes. DÉCIMA PRIMERA. DATOS PERSONALES: EL ARRENDATARIO autoriza de manera libre, previa, expresa e informada a LA ARRENDADORA para recolectar, almacenar, usar, circular y suprimir sus datos personales, de conformidad con lo establecido en la Ley 1581 de 2012, el Decreto 1377 de 2013 y las demás normas que regulan la protección de datos personales en Colombia. La información suministrada podrá ser utilizada para las siguientes finalidades: 1. Verificación de identidad y validación de antecedentes. 2. Gestión del contrato de arrendamiento y control del servicio prestado. 3. Gestión de cobros derivados de obligaciones contractuales. 4. Reporte, consulta o actualización de información ante centrales de riesgo legalmente constituidas, cuando exista incumplimiento de obligaciones económicas. 5. Cumplimiento de obligaciones legales o requerimientos de autoridades competentes. EL ARRENDATARIO declara conocer que podrá ejercer sus derechos de acceso, actualización, rectificación y supresión de datos, así como revocar la presente autorización, mediante solicitud dirigida a los canales de atención de LA ARRENDADORA, conforme a la política de tratamiento de datos personales publicada en su página web oficial. DÉCIMA SEGUNDA. INTEGRALIDAD: El presente contrato constituye el acuerdo total entre las partes respecto del objeto aquí regulado y deberá interpretarse de manera conjunta con los documentos y registros que hacen parte integral del mismo. En consecuencia, se consideran anexos contractuales con pleno valor jurídico y probatorio los siguientes documentos: 1. Acta de entrega y recibo de la motocicleta. 2. Acta de devolución del vehículo, cuando se suscriba. 3. Registro fotográfico y/o audiovisual del estado del vehículo al momento de la entrega y devolución. 4. Tarifario vigente de servicios y cargos adicionales. 5. Condiciones comerciales y operativas publicadas en la página web oficial de LA ARRENDADORA. ______________________________________________________";

const ctDT = (f, h) => (f ? new Date(`${f}T${h || "00:00"}:00`) : null);

function ctTot(d) {
  const base = r2(num(d.tarifa) * num(d.dias));
  const ext = (d.extras || []).reduce((s, x) => s + num(x.valor), 0);
  const sub = r2(base - num(d.descuento) + ext);
  const imp = r2((sub * num(d.ivaPct)) / 100);
  const total = r2(sub + imp);
  const pag = r2((d.pagos || []).reduce((s, x) => s + num(x.valor), 0));
  return { base, ext, sub, imp, total, pag, saldo: r2(total - pag) };
}

const ctLbl = (k) =>
  ({
    Abierto: T("Abierto · en alquiler", "Open · on rent"),
    Vencido: T("Atrasado", "Overdue"),
    "Pago pendiente": T("Pago pendiente", "Pending payment"),
    Cerrado: T("Cerrado", "Closed"),
    Anulado: T("Anulado", "Void"),
  })[k] || k;

const ctNow = () => {
  const n = new Date();
  return { f: iso(n), h: n.toTimeString().slice(0, 5) };
};

/* ---------- firma ---------- */
function sigPad(host) {
  host.innerHTML = `<div style="border:1.5px dashed #999;border-radius:8px;background:#fff;position:relative"><canvas style="width:100%;height:150px;touch-action:none;display:block"></canvas><button type="button" class="btn sm ghost" style="position:absolute;right:6px;top:6px" data-sclr>${T("Borrar", "Clear")}</button><div class="small muted" style="position:absolute;left:10px;bottom:6px;pointer-events:none">${T("Firme aquí con el dedo o el mouse", "Sign here")}</div></div>`;
  const cv = host.querySelector("canvas");
  const ctx = cv.getContext("2d");
  let drew = false,
    down = false;
  const fit = () => {
    const r = cv.getBoundingClientRect();
    cv.width = r.width * 2;
    cv.height = r.height * 2;
    ctx.scale(2, 2);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#111";
  };
  setTimeout(fit, 30);
  const pt = (e) => {
    const r = cv.getBoundingClientRect();
    const p = e.touches ? e.touches[0] : e;
    return [p.clientX - r.left, p.clientY - r.top];
  };
  const st = (e) => {
      down = true;
      const [x, y] = pt(e);
      ctx.beginPath();
      ctx.moveTo(x, y);
      e.preventDefault();
    },
    mv = (e) => {
      if (!down) return;
      const [x, y] = pt(e);
      ctx.lineTo(x, y);
      ctx.stroke();
      drew = true;
      e.preventDefault();
    },
    en = () => {
      down = false;
    };
  cv.addEventListener("mousedown", st);
  cv.addEventListener("mousemove", mv);
  window.addEventListener("mouseup", en);
  cv.addEventListener("touchstart", st, { passive: false });
  cv.addEventListener("touchmove", mv, { passive: false });
  cv.addEventListener("touchend", en);
  host.querySelector("[data-sclr]").onclick = () => {
    ctx.clearRect(0, 0, cv.width, cv.height);
    drew = false;
  };
  return {
    has: () => drew,
    blob: () => new Promise((res) => cv.toBlob(res, "image/png")),
  };
}

/* ---------- checklist ---------- */
function ctChkHtml(pref, val) {
  val = val || {};
  return Object.keys(CT_CHK)
    .map(
      (g) =>
        `<div class="small b" style="margin:10px 0 4px">${T(...CT_CHKT[g])}</div><div class="tbl-wrap"><table class="tbl" style="font-size:13px"><thead><tr><th>${T("Ítem", "Item")}</th><th style="width:150px">${T("Estado", "Status")}</th><th>${T("Observaciones", "Notes")}</th></tr></thead><tbody>${CT_CHK[
          g
        ]
          .map((it, i) => {
            const k = g + i,
              v = val[k] || {};
            return `<tr style="cursor:default"><td>${esc(it)}</td><td><div class="seg" data-chk="${pref}${k}">${[
              ["ok", "OK"],
              ["mal", T("Novedad", "Issue")],
              ["na", "N/A"],
            ]
              .map(
                ([x, l]) =>
                  `<button type="button" data-v="${x}" class="${(v.v || "ok") === x ? "on" : ""}">${l}</button>`,
              )
              .join(
                "",
              )}</div></td><td><input data-chko="${pref}${k}" value="${esc(v.o || "")}" placeholder="—" style="padding:5px 8px"></td></tr>`;
          })
          .join("")}</tbody></table></div>`,
    )
    .join("");
}

function ctChkRead(root, pref) {
  const out = {};
  for (const g of Object.keys(CT_CHK))
    CT_CHK[g].forEach((_, i) => {
      const k = g + i;
      const sg = root.querySelector(`[data-chk="${pref}${k}"] .on`);
      const o = root.querySelector(`[data-chko="${pref}${k}"]`);
      out[k] = {
        v: sg ? sg.dataset.v : "ok",
        o: o ? o.value.trim() : "",
      };
    });
  return out;
}

const ctChkLabel = (k) => {
  const g = k.replace(/\d+$/, ""),
    i = +k.replace(/^\D+/, "");
  return (CT_CHK[g] || [])[i] || k;
};

function ctDanoRows(list, pref) {
  return `<div data-dlist="${pref}">${(list || []).map((x) => ctDanoRow(x)).join("")}</div><button type="button" class="btn sm" data-dadd="${pref}">${ic("plus", 14)} ${T("Agregar daño / novedad", "Add damage")}</button>`;
}

function ctDanoRow(x, withVal) {
  x = x || {};
  return `<div class="ctd" style="display:grid;grid-template-columns:1.2fr 1.2fr 2fr ${withVal ? "1fr " : ""}auto;gap:6px;margin:6px 0"><select data-dz>${CT_ZONAS.map((z) => `<option ${x.zona === z ? "selected" : ""}>${z}</option>`).join("")}</select><select data-dt>${CT_TIPOS.map((z) => `<option ${x.tipo === z ? "selected" : ""}>${z}</option>`).join("")}</select><input data-dn placeholder="${T("Descripción", "Description")}" value="${esc(x.nota || "")}">${withVal ? `<input data-dv data-money placeholder="${T("Valor estimado", "Est. value")}" value="${mIn(x.valor)}">` : ""}<button type="button" class="btn sm ghost" data-ddel>✕</button></div>`;
}

const ctDanoRead = (root, pref) =>
  [...root.querySelectorAll(`[data-dlist="${pref}"] .ctd`)]
    .map((r) => ({
      zona: r.querySelector("[data-dz]").value,
      tipo: r.querySelector("[data-dt]").value,
      nota: r.querySelector("[data-dn]").value.trim(),
      valor: r.querySelector("[data-dv]")
        ? num(r.querySelector("[data-dv]").value)
        : undefined,
    }))
    .filter((x) => x.nota || x.valor);

function ctBindCommon(m, withValPref) {
  m.addEventListener("click", (e) => {
    const s = e.target.closest("[data-chk] button");
    if (s) {
      s.parentNode
        .querySelectorAll("button")
        .forEach((b) => b.classList.remove("on"));
      s.classList.add("on");
      return;
    }
    const a = e.target.closest("[data-dadd]");
    if (a) {
      m.querySelector(`[data-dlist="${a.dataset.dadd}"]`).insertAdjacentHTML(
        "beforeend",
        ctDanoRow({}, a.dataset.dadd === withValPref),
      );
      return;
    }
    const dd = e.target.closest("[data-ddel]");
    if (dd) dd.closest(".ctd").remove();
  });
  m.addEventListener("input", (e) => {
    if (e.target.matches("[data-money]")) moneyFmt(e.target, e);
  });
}

async function ctUpload(id, sub, files) {
  for (const f of files || []) {
    const safe = (f.name || "foto.jpg")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^\w.\-]+/g, "_");
    await SB.storage
      .from("adjuntos")
      .upload(`contratos/${id}/${Date.now()}_${sub}_${safe}`, f, {
        upsert: false,
      });
  }
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installContratosModulo() {
  MODLIST.push([
    "contratos",
    ["Contratos de alquiler (entrega, cobro y devolución)", "Rental contracts"],
  ]);

  MODS.contratos = {
    one: ["Contrato de alquiler", "Rental contract"],
    monthKey: "fSalida",
    sort: "fSalida",
    fields: [{ k: "numero", l: ["Contrato", "Contract"] }],
    cols: [],
  };
}

export {
  CT_CHK,
  CT_CHKT,
  CT_COMB,
  CT_ZONAS,
  CT_TIPOS,
  CT_EMP,
  CT_TERMINOS,
  ctDT,
  ctTot,
  ctLbl,
  ctNow,
  sigPad,
  ctChkHtml,
  ctChkRead,
  ctChkLabel,
  ctDanoRows,
  ctDanoRow,
  ctDanoRead,
  ctBindCommon,
  ctUpload,
  installContratosModulo,
};
