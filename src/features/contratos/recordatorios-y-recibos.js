import { ROUTES } from "../../app/routes.js";
import { render } from "../../app/shell.js";
import {
  load,
  loadMotos,
  motoBy,
  saveRec,
  staffName,
} from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { LOGO } from "../../core/logo.js";
import { lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  curYM,
  diffD,
  errMsg,
  esc,
  fd,
  fdt,
  fmtN,
  iso,
  mIn,
  money,
  moneyFmt,
  monthName,
  norm,
  num,
  pd,
  plateH,
  plateN,
  sedeN,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { CT_COLR, ctL2 } from "./documentos.js";
import { edadCartera, tramoEdad } from "./cartera.js";
import { ctFicha } from "./ficha.js";
import {
  AZUL,
  ROJO,
  columnas,
  ejeMes,
  finVentana,
  mesesHasta,
  ponerGraficas,
  ranking,
} from "../../ui/graficas.js";
import { CT_EMP, ctDT, ctLbl, ctNow, ctTot } from "./modulo.js";
import { viewContratos } from "./vista.js";
import { espWa } from "../reservas/lista-espera.js";
import { motoCmp } from "../reservas/selector-motos.js";
import { resIssues } from "../reservas/validaciones.js";
import { rcPrompt } from "../revcore/datos.js";
import { CB_SRC } from "../../ui/combo.js";
import { showDetail } from "../../ui/detail.js";
import { confirmBox, modal } from "../../ui/modal.js";

/* ===== Contratos · Fase 2: recordatorios, cambio de moto, edición, recibos y reportes ===== */
function ctMsg(r, tipo) {
  const d = r.data,
    t = ctTot(d);
  const hola = `Hola ${String(d.cliente || "").split(" ")[0]}, te escribimos de CSF Rentals.`;
  if (tipo === "regreso")
    return `${hola} Te recordamos que tu moto ${d.placa} (${d.modelo}) del contrato ${d.numero} debe regresar el ${fd(d.fRetorno)} a las ${d.hRetorno || ""}. Si deseas extender tu alquiler, respóndenos antes de la hora de entrega. ¡Gracias!`;
  if (tipo === "atraso")
    return `${hola} Tu moto ${d.placa} del contrato ${d.numero} debía regresar el ${fd(d.fRetorno)} a las ${d.hRetorno || ""}. Por favor comunícate con nosotros de inmediato: según el contrato, el tiempo adicional se cobra (más de 30 min = 1 hora; más de 3 horas = 1 día).`;
  if (tipo === "saldo")
    return `${hola} El contrato ${d.numero} (moto ${d.placa}) tiene un saldo pendiente de ${money(t.saldo)}. Puedes pagarlo por Bold, transferencia o en nuestras sedes. ¡Gracias!`;
  return `${hola} Resumen de tu contrato ${d.numero}: moto ${d.placa} (${d.modelo}), salida ${fd(d.fSalida)} ${d.hSalida || ""}, regreso ${fd(d.fRetorno)} ${d.hRetorno || ""}. Total ${money(t.total)}, pagado ${money(t.pag)}, saldo ${money(t.saldo)}. ¡Buen viaje!`;
}

async function ctRecordar(r, tipo) {
  const url = espWa(r.data.cel, ctMsg(r, tipo));
  if (!url)
    return toast(
      T("El contrato no tiene celular registrado", "No phone on file"),
      1,
    );
  window.open(url, "_blank", "noopener");
  try {
    const d = r.data;
    await saveRec(
      "contratos",
      r,
      Object.assign({}, d, {
        recordatorios: (d.recordatorios || []).concat({
          tipo,
          at: new Date().toISOString(),
          por: S.me.email,
        }),
        hist: (d.hist || []).concat({
          at: new Date().toISOString(),
          por: S.me.email,
          ev:
            T("Recordatorio enviado por WhatsApp: ", "WhatsApp reminder: ") +
            tipo,
        }),
      }),
      r.sede,
      r.ref,
    );
  } catch (_) {}
}

function ctRecibo(r, p) {
  const d = r.data,
    t = ctTot(d);
  const w = window.open("", "_blank");
  if (!w)
    return toast(T("Permite las ventanas emergentes", "Allow pop-ups"), 1);
  w.document
    .write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Recibo ${esc(d.numero)}</title><style>body{font:13px Arial;margin:20px;max-width:420px}h2{margin:4px 0}.r{display:flex;justify-content:space-between;border-bottom:1px dashed #ccc;padding:5px 0}.t{font-weight:800;font-size:16px}.hd{background:#0b0b0b;color:#fff;padding:10px;border-radius:6px;border-bottom:3px solid #c40000}@media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body><div class="hd"><img src="${LOGO}" style="height:26px"><h2>${T("Recibo de pago", "Payment receipt")}</h2><div>${CT_EMP.nombre} · NIT ${CT_EMP.nit}</div></div>
  <div class="r"><span>${T("Contrato", "Contract")}</span><b>${esc(d.numero)}</b></div><div class="r"><span>${T("Cliente", "Customer")}</span><span>${esc(d.cliente)} · ${esc(d.doc)}</span></div><div class="r"><span>${T("Moto", "Bike")}</span><span>${esc(d.placa)} · ${esc(d.modelo)}</span></div><div class="r"><span>${T("Fecha del pago", "Payment date")}</span><span>${fd(p.fecha)}</span></div><div class="r"><span>${T("Medio", "Method")}</span><span>${esc(p.medio)}${p.nota ? " · " + esc(p.nota) : ""}</span></div><div class="r t"><span>${T("Valor recibido", "Amount received")}</span><span>${money(p.valor)}</span></div><div class="r"><span>${T("Total del contrato", "Contract total")}</span><span>${money(t.total)}</span></div><div class="r"><span>${T("Pagado a la fecha", "Paid to date")}</span><span>${money(t.pag)}</span></div><div class="r t"><span>${T("Saldo", "Balance")}</span><span>${money(t.saldo)}</span></div><p style="font-size:11px;color:#666">${T("Recibió", "Received by")}: ${esc(staffName(p.por))} · ${fdt(p.at)}<br>${T("Este recibo no es una factura electrónica.", "This receipt is not an electronic invoice.")}</p><script>setTimeout(()=>print(),500)<\/script></body></html>`);
  w.document.close();
}

async function ctCambiarMoto(r) {
  const d = r.data;
  await loadMotos();
  CB_SRC.ctMoto2 = () =>
    S.motos
      .filter(
        (x) =>
          x.placa !== d.placa &&
          !["Vendida", "Uso personal", "Accidentada", "Dañada"].includes(
            x.estado,
          ),
      )
      .slice()
      .sort(motoCmp)
      .map((x) => [
        x.placa,
        `${x.placa} — ${(x.marca || "") + " " + (x.modelo || "")} · ${x.sede || ""}`,
        `${x.marca} ${x.modelo}`,
      ]);
  const n = ctNow();
  const m = modal(
    T("Cambiar moto · ", "Swap bike · ") + d.numero,
    `<div class="notice blue" style="margin-bottom:10px">${ic("info")}<div>${T("Úsalo cuando el cliente cambia de moto durante el contrato (falla, daño o preferencia). La moto actual se recibe con su km y la nueva queda ocupada hasta el regreso pactado.", "Use when the customer swaps bikes mid-contract.")}</div></div><form class="form" onsubmit="return false"><div class="f w3"><label>${T("Km de entrada de", "Km in for")} ${esc(d.placa)} *</label><input data-c="kmIn" inputmode="numeric" placeholder="${T("salió con", "out:")} ${fmtN(d.kmSalida)}"></div><div class="f w3"><label>${T("Motivo del cambio", "Reason")} <span class="r">*</span></label><select data-c="motivo"><option value="">${T("Selecciona…", "Select…")}</option><option>${T("Falla mecánica", "Mechanical issue")}</option><option>${T("Daño / accidente", "Damage / accident")}</option><option>${T("Mantenimiento programado", "Scheduled maintenance")}</option><option>${T("Solicitud del cliente", "Customer request")}</option><option>${T("Cambio de categoría / referencia", "Category change")}</option><option>${T("Otro", "Other")}</option></select></div>
  <div class="f w3"><label>${T("Nueva moto", "New bike")} *</label><div class="cb" data-src="ctMoto2"><input class="cb-in" autocomplete="off" placeholder="${T("Placa, marca o referencia…", "Plate, make, model…")}"><input type="hidden" data-c="placa"></div></div><div class="f w3"><label>${T("Km de salida de la nueva moto", "Km out (new)")} *</label><input data-c="kmOut" inputmode="numeric"></div><div class="f w3"><label>${T("Nueva tarifa por día (si cambia)", "New daily rate")}</label><input data-c="tarifa" data-money placeholder="${mIn(d.tarifa)}"></div><div class="f w6"><label>${T("Describe el motivo del cambio", "Describe the reason")} <span class="r">*</span></label><textarea data-c="nota" rows="2" placeholder="${T("Ej.: la moto presentó falla en el embrague en la vía a Guatapé; se cambia por una de la misma categoría.", "What happened?")}"></textarea></div></form><div class="small muted">${T("El contrato conserva el número", "The contract keeps number")} <b>${esc(d.numero)}</b>. ${T("Queda registrado qué moto se cambió, por cuál, el motivo, los kilometrajes y quién hizo el cambio.", "The change is recorded.")}</div>`,
    {
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${T("Cambiar moto", "Swap")}</button>`,
    },
  );
  m.addEventListener("input", (e) => {
    if (e.target.matches("[data-money]")) moneyFmt(e.target, e);
  });
  const g = (k) => ($(`[data-c="${k}"]`, m) || {}).value || "";
  let nuevaRes = null;
  $("[data-ok]", m).onclick = unaVez(async () => {
    const pl = plateN(g("placa"));
    const mo = motoBy(pl);
    if (!mo) return toast(T("Elige la nueva moto", "Pick the new bike"), 1);
    if (!g("kmIn") || !g("kmOut"))
      return toast(T("Registra los kilometrajes", "Enter km"), 1);
    if (!g("motivo"))
      return toast(
        T("Indica el motivo del cambio de moto", "Choose the reason"),
        1,
      );
    if (String(g("nota")).trim().length < 5)
      return toast(
        T("Describe el motivo del cambio de moto", "Describe the reason"),
        1,
      );
    const iss = resIssues(
      { placa: pl, fRec: n.f, fDev: d.fRetorno },
      mo.sede,
      null,
    );
    if (
      iss.conf.length &&
      !(await confirmBox(
        T(
          "La nueva moto tiene otra ocupación en esas fechas. ¿Continuar?",
          "New bike occupied. Continue?",
        ),
      ))
    )
      return;
    try {
      const cam = {
        fecha: n.f,
        hora: n.h,
        de: d.placa,
        deModelo: d.modelo,
        kmIn: num(g("kmIn")),
        kmSalidaAnt: d.kmSalida,
        a: pl,
        aModelo: ((mo.marca || "") + " " + (mo.modelo || "")).trim(),
        kmOut: num(g("kmOut")),
        motivo: g("motivo"),
        detalle: String(g("nota")).trim(),
        tarifaAnt: num(d.tarifa),
        tarifaNueva: num(g("tarifa")) || num(d.tarifa),
        por: S.me.email,
        at: new Date().toISOString(),
      };
      const nd = Object.assign({}, d, {
        placa: pl,
        modelo: ((mo.marca || "") + " " + (mo.modelo || "")).trim(),
        color: mo.color || "",
        kmSalida: num(g("kmOut")),
        kmRecorridoPrevio:
          num(d.kmRecorridoPrevio) +
          Math.max(0, num(g("kmIn")) - num(d.kmSalida)),
        tarifa: num(g("tarifa")) || d.tarifa,
        cambios: (d.cambios || []).concat(cam),
        hist: (d.hist || []).concat({
          at: new Date().toISOString(),
          por: S.me.email,
          ev: T(
            `Cambio de moto: ${d.placa} → ${pl} · Motivo: ${g("motivo")} — ${String(g("nota")).trim()}`,
            `Swap ${d.placa} → ${pl}`,
          ),
        }),
      });
      await saveRec("contratos", r, nd, r.sede, pl);
      await load("reservas");
      const rr = (S.cache.reservas || []).find((z) => z.id === d.reservaId);
      if (rr) {
        await saveRec(
          "reservas",
          rr,
          Object.assign({}, rr.data, {
            estado: "Finalizada",
            fDev: n.f,
            hDev: n.h,
            recibidaAt: new Date().toISOString(),
            recibidaPor: S.me.email,
            kmRetorno: num(g("kmIn")) || rr.data.kmRetorno || "",
            obs: [
              rr.data.obs,
              T("Cambio de moto en el contrato ", "Swapped in contract ") +
                d.numero,
            ]
              .filter(Boolean)
              .join(" · "),
          }),
          rr.sede,
          rr.ref,
        );
      }
      const nr = (nuevaRes = await saveRec(
        "reservas",
        nuevaRes,
        {
          cliente: d.cliente,
          doc: d.doc,
          cel: d.cel,
          correo: d.correo,
          placa: pl,
          modelo: nd.modelo,
          fRec: n.f,
          hRec: n.h,
          fDev: d.fRetorno,
          hDev: d.hRetorno,
          dias: Math.max(1, diffD(n.f, d.fRetorno)),
          tarifa: nd.tarifa,
          estado: "Entregada",
          walkin: true,
          contratoId: r.id,
          contrato: d.numero,
          codigo: d.numero,
          canal: "Contrato",
          asesor: S.me.email,
          entregadaAt: new Date().toISOString(),
          entregadaPor: S.me.email,
          obs: T("Cambio de moto desde ", "Swap from ") + d.placa,
        },
        mo.sede,
        pl,
      ));
      const r2 = (S.cache.contratos || []).find((x) => x.id === r.id);
      await saveRec(
        "contratos",
        r2,
        Object.assign({}, r2.data, { reservaId: nr.id }),
        r2.sede,
        pl,
      );
      if (lvl("motos") >= 2) {
        const mm = (await load("motos")).find((x) => x.data.placa === d.placa);
        if (mm && num(g("kmIn")) > num(mm.data.km))
          await saveRec(
            "motos",
            mm,
            Object.assign({}, mm.data, { km: num(g("kmIn")) }),
            mm.sede,
            mm.ref,
          ).catch(() => {});
      }
      m.remove();
      toast(T(`Moto cambiada: ${pl} queda en el contrato`, "Bike swapped"));
      render();
      setTimeout(() => ctFicha(r.id), 300);
    } catch (err) {
      toast(errMsg(err), 1);
    }
  });
}

async function ctEditar(r) {
  const d = r.data;
  const f = [
    ["cliente", "Nombre"],
    ["doc", "Documento"],
    ["cel", "Celular"],
    ["correo", "Correo"],
    ["direccion", "Dirección"],
    ["ciudad", "Ciudad"],
    ["licencia", "Licencia"],
    ["licVence", "Licencia vence", "date"],
    ["cond2", "Conductor adicional"],
    ["cond2Lic", "Licencia conductor adicional"],
    ["tarifa", "Tarifa por día", "money"],
    ["dias", "Días cobrados"],
    ["descuento", "Descuento", "money"],
    ["ivaPct", "IVA %"],
    ["kmLibres", "Km libres"],
  ];
  const x = await rcPrompt(
    T("Editar contrato · ", "Edit · ") + d.numero,
    f.map(([k, l, t]) => ({
      k,
      l: T(l, l),
      t: t || "",
      w: "w3",
      v: t === "money" ? mIn(d[k]) : String(d[k] ?? ""),
    })),
    T("Guardar cambios", "Save"),
  );
  if (!x) return;
  const nd = Object.assign({}, d);
  const ch = [];
  for (const [k, l, t] of f) {
    const v =
      t === "money" || ["dias", "ivaPct"].includes(k)
        ? num(x[k])
        : String(x[k] || "").trim();
    if (String(v) !== String(d[k] ?? (t === "money" ? 0 : ""))) {
      nd[k] = v;
      ch.push(l);
    }
  }
  if (!ch.length) return;
  nd.hist = (d.hist || []).concat({
    at: new Date().toISOString(),
    por: S.me.email,
    ev: T("Datos editados: ", "Edited: ") + ch.join(", "),
  });
  await saveRec("contratos", r, nd, r.sede, r.ref);
  toast(T("Contrato actualizado", "Updated"));
  render();
  ctFicha(r.id);
}

function ctReporte(host, all) {
  const st = S.params.ctr || (S.params.ctr = { ym: curYM() });
  const ym = st.ym;
  const inM = (x) => String(x.r.data.fSalida || "").startsWith(ym);
  const L = all.filter(inM).filter((x) => x.e.k !== "Anulado");
  const S1 = (f) => L.reduce((s, x) => s + f(x), 0);
  const tot = S1((x) => x.t.total),
    pag = S1((x) => x.t.pag);
  const cerr = L.filter((x) => x.r.data.fEntrada);
  const late = cerr.filter(
    (x) =>
      ctDT(x.r.data.fEntrada, x.r.data.hEntrada) >
      ctDT(x.r.data.fRetorno, x.r.data.hRetorno),
  );
  const dur = L.map((x) =>
    Math.max(
      1,
      diffD(x.r.data.fSalida, x.r.data.fEntrada || x.r.data.fRetorno),
    ),
  );
  const grp = (f) => {
    const m = {};
    for (const x of L) {
      const k = f(x) || "—";
      m[k] = m[k] || { n: 0, v: 0 };
      m[k].n++;
      m[k].v += x.t.total;
    }
    return Object.entries(m).sort((a, b) => b[1].v - a[1].v);
  };
  const GRP = {
    ase: (x) => staffName(x.r.data.entregaPor),
    moto: (x) => x.r.data.placa,
    sede: (x) => sedeN(x.r.sede),
  };
  const bars = (title, arr, fmt, gid) =>
    `<div class="card pad"><h3 style="margin-bottom:8px">${title}</h3>${ranking(
      arr.map(([k, x]) => ({
        k,
        t: `${fmt ? fmt(k) : esc(k)} <small>· ${x.n}</small>`,
        v: x.v,
      })),
      { attr: `rg="${gid}" data-rgk` },
    )}</div>`;
  const fin12 = finVentana(ym);
  const pts = mesesHasta(fin12, 12).map((m, i) => {
    const X = all.filter(
      (x) =>
        x.e.k !== "Anulado" && String(x.r.data.fSalida || "").startsWith(m),
    );
    const falta = X.reduce((s, x) => s + Math.max(0, x.t.saldo), 0),
      cob = X.reduce((s, x) => s + Math.min(x.t.pag, x.t.total), 0);
    return {
      ...ejeMes(m, i),
      on: m === ym,
      v: [cob, falta],
      tip: `${monthName(m)} · ${X.length} ${T("contrato(s)", "contract(s)")}\n${T("Contratado", "Contracted")}: ${money(cob + falta)}\n${T("Cobrado", "Collected")}: ${money(cob)}\n${T("Por cobrar", "Outstanding")}: ${money(falta)}`,
    };
  });
  const cartera = all
    .filter((x) => x.e.k !== "Anulado" && x.t.saldo > 0.5)
    .sort((a, b) => b.t.saldo - a.t.saldo);
  const deuda = cartera.reduce((s, x) => s + x.t.saldo, 0);
  const edad = edadCartera(
    cartera.map((x) => ({
      dias: Math.max(0, diffD(x.r.data.fSalida, today())),
      v: x.t.saldo,
    })),
  );
  const vieja = edad.slice(2).reduce((s, x) => s + x.v, 0);
  const verC = cartera.filter(
    (x) =>
      st.edad == null ||
      tramoEdad(Math.max(0, diffD(x.r.data.fSalida, today()))) === +st.edad,
  );
  ponerGraficas();
  host.innerHTML = `<div class="toolbar"><button class="btn sm" data-rm="-1">‹</button><input type="month" data-rym value="${ym}"><button class="btn sm" data-rm="1">›</button><span class="small muted">${T("Contratos con salida en", "Contracts starting in")} ${esc(monthName(ym))}</span></div>
  <div class="grid g4 ctrk" style="margin-bottom:10px"><div class="card kpi" data-rk="all" title="${T("Ver los contratos", "See contracts")}"><div class="l">${T("Contratos del mes", "Contracts")}</div><div class="v">${L.length}</div><div class="s">${cerr.length} ${T("cerrados", "closed")}</div></div><div class="card kpi" data-rk="tot" title="${T("Ver el detalle del valor", "See detail")}"><div class="l">${T("Valor contratado", "Contracted")}</div><div class="v">${money(tot)}</div><div class="s">${T("Ticket promedio", "Avg ticket")} ${money(L.length ? tot / L.length : 0)}</div></div><div class="card kpi" data-rk="pag" title="${T("Ver los pagos y sus registros de venta", "See payments")}"><div class="l">${T("Cobrado", "Collected")}</div><div class="v" style="color:var(--green)">${money(pag)}</div><div class="s">${T("Pendiente", "Pending")} ${money(Math.max(0, tot - pag))}</div></div><div class="card kpi ${late.length ? "hot" : ""}" data-rk="late" title="${T("Ver las devoluciones tarde", "See late returns")}"><div class="l">${T("Devoluciones tarde", "Late returns")}</div><div class="v">${cerr.length ? Math.round((late.length / cerr.length) * 100) : 0}%</div><div class="s">${late.length} ${T("de", "of")} ${cerr.length} · ${T("duración prom.", "avg length")} ${dur.length ? fmtN(Math.round((dur.reduce((a, b) => a + b, 0) / dur.length) * 10) / 10) : 0} ${T("días", "days")}</div></div></div>
  <div class="card pad" style="margin-bottom:10px"><h3>${T("Contratado por mes: cobrado y por cobrar", "Contracted by month: collected and outstanding")}</h3><p class="gx-lee">${T("La columna completa es lo contratado. Toca un mes para verlo en detalle.", "The full column is the contracted amount. Tap a month for details.")}</p>${columnas(
    pts,
    {
      series: [
        { n: T("Cobrado", "Collected"), c: AZUL },
        { n: T("Por cobrar", "Outstanding"), c: ROJO },
      ],
      apilado: 1,
      attr: "rmes",
    },
  )}</div>
  <div class="grid g3" style="margin-bottom:10px;align-items:start">${bars(T("Por asesor", "By advisor"), grp(GRP.ase), null, "ase")}${bars(T("Motos que más facturan", "Top billing bikes"), grp(GRP.moto), (k) => plateH(k), "moto")}${bars(T("Por sede", "By location"), grp(GRP.sede), null, "sede")}</div>
  <div class="card pad"><h3 style="margin-bottom:8px">${T("Cartera: contratos con saldo pendiente", "Receivables")} <span class="small muted" style="font-weight:500">· ${cartera.length} · ${money(deuda)}</span></h3>${
    cartera.length
      ? `<p class="gx-lee">${T("Días desde la salida de la moto. Entre más antigua la deuda, más difícil es cobrarla.", "Days since the bike went out. The older the debt, the harder to collect.")} ${T("Con más de 30 días", "Over 30 days")}: <b>${money(vieja)}</b> (${Math.round((vieja / deuda) * 100)}%). ${T("Toca un tramo para ver solo esos contratos.", "Tap a range to see only those contracts.")}</p><div style="max-width:640px;margin-bottom:12px">${ranking(
          edad.map((x, i) => ({
            k: i,
            t: `${x.t} <small>· ${x.n}</small>`,
            v: x.v,
            on: String(st.edad) === String(i),
          })),
          { attr: "redad", c: ROJO },
        )}</div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Contrato", "Contract")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Moto", "Bike")}</th><th>${T("Estado", "Status")}</th><th class="num">${T("Días desde la salida", "Days since out")}</th><th class="num">${T("Saldo", "Balance")}</th><th></th></tr></thead><tbody>${verC.map((x) => `<tr data-ct="${x.r.id}"><td><b>${esc(x.r.data.numero)}</b></td><td>${esc(x.r.data.cliente)}<div class="small muted">${esc(x.r.data.cel || "")}</div></td><td>${plateH(x.r.data.placa)}</td><td><span class="pill ${x.e.c}">${ctLbl(x.e.k)}</span></td><td class="num">${Math.max(0, diffD(x.r.data.fSalida, today()))}</td><td class="num r b">${money(x.t.saldo)}</td><td>${x.r.data.cel ? `<button class="btn sm" data-rem="${x.r.id}|saldo">WhatsApp</button>` : ""}</td></tr>`).join("")}</tbody></table></div>`
      : `<p class="muted small">${T("No hay saldos pendientes.", "No pending balances.")}</p>`
  }</div>`;
  host.onchange = (e) => {
    if (e.target.matches("[data-rym]")) {
      st.ym = e.target.value || curYM();
      ctReporte(host, all);
    }
  };
  host.onclick = (e) => {
    const b = e.target.closest("[data-rm]");
    if (b) {
      e.stopPropagation();
      const d = pd(ym + "-01");
      d.setMonth(d.getMonth() + +b.dataset.rm);
      st.ym = iso(d).slice(0, 7);
      return ctReporte(host, all);
    }
    const me = e.target.closest("[data-rmes]");
    if (me) {
      e.stopPropagation();
      st.ym = me.dataset.rmes;
      ctReporte(host, all);
      return $(`[data-rmes="${st.ym}"]`, host)?.focus();
    }
    const ed = e.target.closest("[data-redad]");
    if (ed) {
      e.stopPropagation();
      const v = ed.dataset.redad;
      st.edad = st.edad === v ? null : v;
      ctReporte(host, all);
      return $(`[data-redad="${v}"]`, host)?.focus();
    }
    const mn = monthName(ym);
    const k = e.target.closest("[data-rk]");
    if (k) {
      e.stopPropagation();
      const t = k.dataset.rk;
      if (t === "all")
        return ctRepLista(T("Contratos del mes · ", "Contracts · ") + mn, L);
      if (t === "tot")
        return ctRepLista(
          T("Valor contratado · ", "Contracted · ") + mn,
          L.slice().sort((a, b) => b.t.total - a.t.total),
        );
      if (t === "pag")
        return ctRepPagos(T("Cobrado · ", "Collected · ") + mn, L);
      if (t === "late")
        return ctRepLista(
          T("Devoluciones tarde · ", "Late returns · ") + mn,
          late,
          { late: 1 },
        );
    }
    const g = e.target.closest("[data-rg]");
    if (g && GRP[g.dataset.rg]) {
      e.stopPropagation();
      const kk = g.dataset.rgk;
      const f = GRP[g.dataset.rg];
      const sub = L.filter((x) => (f(x) || "—") === kk);
      const lb = {
        ase: T("Asesor", "Advisor"),
        moto: T("Moto", "Bike"),
        sede: T("Sede", "Location"),
      }[g.dataset.rg];
      return ctRepLista(`${lb}: ${esc(kk)} · ${mn}`, sub);
    }
    const c = e.target.closest("tr[data-ct]");
    if (c && !e.target.closest("button,a")) {
      e.stopPropagation();
      return ctFicha(c.dataset.ct);
    }
  };
}

/* Detalle de los recuadros de Reportes: cada cifra abre los registros de donde sale */
function ctRepLista(title, L, o = {}) {
  const late = (x) => {
    const a = ctDT(x.r.data.fEntrada, x.r.data.hEntrada),
      b = ctDT(x.r.data.fRetorno, x.r.data.hRetorno);
    if (!a || !b) return "";
    const hh = Math.round(((a - b) / 36e5) * 10) / 10;
    return hh >= 24
      ? fmtN(Math.round((hh / 24) * 10) / 10) + " " + T("días", "days")
      : fmtN(hh) + " h";
  };
  const S1 = (f) => L.reduce((s, x) => s + f(x), 0);
  const m = modal(
    title,
    `<div class="small muted" style="margin-bottom:8px">${L.length} ${T("contrato(s)", "contract(s)")} · ${T("Total", "Total")} <b>${money(S1((x) => x.t.total))}</b> · ${T("Cobrado", "Collected")} <b style="color:var(--green)">${money(S1((x) => x.t.pag))}</b> · ${T("Saldo", "Balance")} <b>${money(S1((x) => Math.max(0, x.t.saldo)))}</b> — ${T("toca un contrato para abrirlo", "tap a contract to open it")}</div>
  ${
    L.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Contrato", "Contract")}</th><th>${T("Estado", "Status")}</th><th>${T("Moto", "Bike")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Salida", "Out")}</th><th>${o.late ? T("Regreso pactado / real", "Due / returned") : T("Regreso", "Due")}</th>${o.late ? `<th class="num">${T("Retraso", "Delay")}</th>` : ""}<th class="num">${T("Total", "Total")}</th><th class="num">${T("Cobrado", "Collected")}</th><th class="num">${T("Saldo", "Balance")}</th></tr></thead><tbody>${L.map(
          (x) => {
            const d = x.r.data;
            return `<tr data-rct="${x.r.id}" style="cursor:pointer"><td><b>${esc(d.numero)}</b></td><td>${ctEstPill(x.e)}</td><td>${plateH(d.placa)}${ctCambN(d)}</td><td>${esc(d.cliente)}</td><td class="nw small">${fd(d.fSalida)} ${esc(d.hSalida || "")}</td><td class="nw small">${fd(d.fRetorno)} ${esc(d.hRetorno || "")}${o.late && d.fEntrada ? `<div class="r">${fd(d.fEntrada)} ${esc(d.hEntrada || "")}</div>` : ""}</td>${o.late ? `<td class="num r b">${late(x)}</td>` : ""}<td class="num">${money(x.t.total)}</td><td class="num" style="color:var(--green)">${money(x.t.pag)}</td><td class="num ${x.t.saldo > 0.5 ? "r" : ""}">${money(x.t.saldo)}</td></tr>`;
          },
        ).join("")}</tbody></table></div>`
      : `<p class="muted">${T("No hay contratos en esta cifra.", "No contracts.")}</p>`
  }`,
    { size: "lg" },
  );
  m.addEventListener("click", (e) => {
    const r = e.target.closest("tr[data-rct]");
    if (r) ctFicha(r.dataset.rct);
  });
}

async function ctRepPagos(title, L) {
  const P = [];
  for (const x of L) for (const p of x.r.data.pagos || []) P.push({ x, p });
  P.sort((a, b) =>
    String(b.p.fecha || b.p.at || "").localeCompare(
      String(a.p.fecha || a.p.at || ""),
    ),
  );
  const canI = lvl("ingresos") >= 1;
  if (canI) await load("ingresos").catch(() => []);
  const ING = new Map((S.cache.ingresos || []).map((i) => [i.id, i]));
  const m = modal(
    title,
    `<div class="small muted" style="margin-bottom:8px">${P.length} ${T("pago(s) de", "payment(s) from")} ${L.length} ${T("contrato(s)", "contract(s)")} · ${T("Total cobrado", "Total collected")} <b style="color:var(--green)">${money(P.reduce((s, y) => s + num(y.p.valor), 0))}</b>. ${T("Cada pago está registrado en Ventas e ingresos; usa «Ver venta» para abrir el registro.", "Each payment is recorded in Sales & income.")}</div>
  ${
    P.length
      ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Contrato", "Contract")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Medio", "Method")}</th><th class="num">${T("Valor", "Amount")}</th><th>${T("Registrado por", "By")}</th><th></th></tr></thead><tbody>${P.map(
          ({ x, p }) => {
            const d = x.r.data;
            const ing = p.ingresoId && ING.get(p.ingresoId);
            return `<tr><td class="nw small">${fd(p.fecha || String(p.at || "").slice(0, 10))}</td><td><a href="#" data-rct="${x.r.id}"><b>${esc(d.numero)}</b></a></td><td>${esc(d.cliente)}</td><td class="small">${esc(p.medio || "")}${p.nota ? `<div class="muted">${esc(p.nota)}</div>` : ""}</td><td class="num b" style="color:var(--green)">${money(p.valor)}</td><td class="small">${esc(staffName(p.por))}</td><td>${ing ? `<button class="btn sm" data-ving="${ing.id}">${T("Ver venta", "See sale")}</button>` : canI && p.ingresoId ? `<span class="small muted">${T("Venta no visible", "Not visible")}</span>` : ""}</td></tr>`;
          },
        ).join("")}</tbody></table></div>`
      : `<p class="muted">${T("No hay pagos registrados en los contratos de este mes.", "No payments.")}</p>`
  }`,
    { size: "lg" },
  );
  m.addEventListener("click", (e) => {
    const a = e.target.closest("[data-rct]");
    if (a) {
      e.preventDefault();
      return ctFicha(a.dataset.rct);
    }
    const v = e.target.closest("[data-ving]");
    if (v) {
      const i = ING.get(v.dataset.ving);
      if (i) {
        m.remove();
        showDetail("ingresos", i);
      }
    }
  });
}

/* Estado general del contrato (siempre visible): Activo = moto en alquiler; Abierto = vigente sin moto afuera; Cerrado; Anulado */
function ctGen(e) {
  if (e.k === "Anulado") return { k: T("Anulado", "Void"), c: "#9a9aa0" };
  if (e.cerrado) return { k: T("Cerrado", "Closed"), c: "#55555c" };
  if (e.k === "Abierto" || e.k === "Vencido")
    return { k: T("Activo", "Active"), c: "#147645" };
  return { k: T("Abierto", "Open"), c: "#2463ce" };
}

function ctEstPill(e) {
  const g = ctGen(e),
    det = ctL2(e.k),
    c = CT_COLR[e.k] || "#888";
  const same = norm(det) === norm(g.k);
  return `<span class="pill" style="background:${g.c};color:#fff;border-color:${g.c}">${g.k}</span>${same ? "" : `<div class="small" style="color:${c};font-weight:600;margin-top:3px">${det}</div>`}`;
}

function ctCambN(d) {
  const L = d.cambios || [];
  return L.length
    ? `<div class="small" style="color:#b05a00;font-weight:600;margin-top:2px" title="${esc(L.map((c) => `${c.de} → ${c.a}: ${c.motivo || ""}`).join(" | "))}">⇄ ${L.length} ${L.length > 1 ? T("cambios de moto", "bike changes") : T("cambio de moto", "bike change")} · ${T("inició con", "started with")} ${esc(L[0].de)}</div>`
    : "";
}

function ctCambiosHtml(d) {
  const L = d.cambios || [];
  if (!L.length) return "";
  return `<div class="sec"><h3>${T("Cambios de moto", "Bike changes")} (${L.length})</h3><div class="small muted" style="margin-bottom:6px">${T("El contrato conserva el mismo número: es el mismo acuerdo con otra moto.", "Same contract number, different bike.")} ${T("Moto inicial", "First bike")}: <b>${esc(L[0].de)}</b>${L[0].deModelo ? " · " + esc(L[0].deModelo) : ""} · ${T("Moto actual", "Current bike")}: <b>${esc(d.placa)}</b></div><div class="tbl-wrap"><table class="tbl" style="font-size:13px"><thead><tr><th>${T("Fecha", "Date")}</th><th>${T("Moto que se cambió", "Bike replaced")}</th><th>${T("Moto nueva", "New bike")}</th><th>${T("Motivo", "Reason")}</th><th>${T("Usuario", "User")}</th></tr></thead><tbody>${L.map((c) => `<tr><td class="nw small">${fd(c.fecha)} ${esc(c.hora || "")}</td><td>${plateH(c.de)}<div class="small muted">${esc(c.deModelo || "")}${c.kmIn != null && c.kmIn !== "" ? ` · km ${T("entrada", "in")} ${fmtN(c.kmIn)}` : ""}</div></td><td>${plateH(c.a)}<div class="small muted">${esc(c.aModelo || "")}${c.kmOut != null && c.kmOut !== "" ? ` · km ${T("salida", "out")} ${fmtN(c.kmOut)}` : ""}</div></td><td><b>${esc(c.motivo || "")}</b>${c.detalle || c.nota ? `<div class="small">${esc(c.detalle || c.nota)}</div>` : ""}${c.tarifaAnt && c.tarifaNueva && c.tarifaAnt !== c.tarifaNueva ? `<div class="small muted">${T("Tarifa", "Rate")} ${money(c.tarifaAnt)} → ${money(c.tarifaNueva)}</div>` : ""}</td><td class="small">${esc(staffName(c.por))}</td></tr>`).join("")}</tbody></table></div></div>`;
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installContratosRecordatoriosYRecibos() {
  (function () {
    const i = Object.keys(ROUTES).indexOf("reservas");
    const R2 = {};
    for (const [k, v] of Object.entries(ROUTES)) {
      if (k === "reservas") {
        R2.contratos = {
          t: ["Contratos de alquiler", "Rental contracts"],
          icon: "file",
          g: 1,
          fn: viewContratos,
          mods: ["contratos", "reservas"],
          show: () => lvl("contratos") >= 1,
        };
      }
      R2[k] = v;
    }
    for (const k of Object.keys(ROUTES)) delete ROUTES[k];
    Object.assign(ROUTES, R2);
  })();
}

export {
  ctMsg,
  ctRecordar,
  ctRecibo,
  ctCambiarMoto,
  ctEditar,
  ctReporte,
  ctRepLista,
  ctRepPagos,
  ctGen,
  ctEstPill,
  ctCambN,
  ctCambiosHtml,
  installContratosRecordatoriosYRecibos,
};
