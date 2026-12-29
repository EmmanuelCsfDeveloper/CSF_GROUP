import { render } from "../../app/shell.js";
import { renderFiles } from "../../core/attachments.js";
import { delRec, load, saveRec, staffName } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { LOGO } from "../../core/logo.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  addD,
  errMsg,
  esc,
  fd,
  fdt,
  mIn,
  money,
  moneyFmt,
  num,
  pd,
  plateH,
  r2,
  sedeN,
  toast,
  today,
  uid,
  unaVez,
} from "../../core/utils.js";
import { esFestivo } from "../../domain/festivos.js";
import { CT_EMP } from "../contratos/modulo.js";
import { depEliminar } from "./eliminacion.js";
import { showDepositoCard } from "../reservas/tarjetas.js";
import { rcPrompt } from "../revcore/datos.js";
import { openForm } from "../../ui/form.js";
import { confirmBox, modal } from "../../ui/modal.js";

/* ===================== DEPÓSITOS · gestión completa (devoluciones parciales, programadas y aplicaciones) ===================== */
function addHabiles(f, n) {
  let d = f;
  let k = 0;
  while (k < n) {
    d = addD(d, 1);
    const w = pd(d).getDay();
    if (w !== 0 && !esFestivo(d)) k++;
  }
  return d;
}

function depCalc(d) {
  const devs = d.devoluciones || [],
    apls = d.aplicaciones || [];
  const legacy = !devs.length && !apls.length;
  let dev = devs.reduce((s, x) => s + num(x.valor), 0),
    apl = apls.reduce((s, x) => s + num(x.valor), 0);
  if (legacy) {
    apl = num(d.descuento);
    if (["Devuelto", "Afectado parcial"].includes(d.estado))
      dev = Math.max(0, num(d.valor) - apl);
    if (d.estado === "Afectado total") apl = num(d.valor);
  }
  const saldo = r2(num(d.valor) - dev - apl);
  const prog = (d.programadas || [])
    .filter((p) => p.estado !== "Pagada" && p.estado !== "Cancelada")
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  const est =
    saldo <= 0.5
      ? apl > 0
        ? dev > 0
          ? "Afectado parcial"
          : "Afectado total"
        : "Devuelto"
      : dev > 0 || apl > 0
        ? "Devolución parcial"
        : "Retenido";
  return {
    dev: r2(dev),
    apl: r2(apl),
    saldo: Math.max(0, saldo),
    prog,
    next: prog[0],
    est,
    legacy,
  };
}

const DEP_COL = {
  Retenido: "#955b00",
  "Devolución parcial": "#2463ce",
  Devuelto: "#147645",
  "Afectado parcial": "#d3121b",
  "Afectado total": "#d3121b",
};

const depLbl = (k) =>
  ({
    Retenido: T("Retenido", "Held"),
    "Devolución parcial": T("Devolución parcial", "Partially refunded"),
    Devuelto: T("Devuelto", "Refunded"),
    "Afectado parcial": T(
      "Cerrado · aplicado en parte",
      "Closed · partly applied",
    ),
    "Afectado total": T("Aplicado totalmente", "Fully applied"),
  })[k] || k;

const depPill = (k) =>
  `<span class="pill" style="background:${DEP_COL[k] || "#888"}1a;color:${DEP_COL[k] || "#888"};border-color:${DEP_COL[k] || "#888"}55">${depLbl(k)}</span>`;

async function depSave(r, nd, ev) {
  nd.estado = depCalc(nd).est;
  const c = depCalc(nd);
  nd.devueltoTotal = c.dev;
  nd.aplicadoTotal = c.apl;
  nd.saldo = c.saldo;
  if (c.saldo <= 0.5 && !nd.fDev) nd.fDev = today();
  nd.hist = (r.data.hist || []).concat(
    ev ? [{ at: new Date().toISOString(), por: S.me.email, ev }] : [],
  );
  return saveRec("depositos", r, nd, r.sede, r.ref);
}

function depRecibo(r, x, tipo) {
  const d = r.data,
    c = depCalc(d);
  const w = window.open("", "_blank");
  if (!w)
    return toast(T("Permite las ventanas emergentes", "Allow pop-ups"), 1);
  w.document
    .write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${T("Comprobante", "Receipt")}</title><style>body{font:13px Arial;margin:22px;max-width:440px}.hd{background:#0b0b0b;color:#fff;padding:12px;border-radius:8px;border-bottom:3px solid #c40000}.r{display:flex;justify-content:space-between;border-bottom:1px dashed #ccc;padding:6px 0}.t{font-weight:800;font-size:16px}@media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body><div class="hd"><img src="${LOGO}" style="height:26px"><h2 style="margin:6px 0 2px">${tipo === "apl" ? T("Constancia de aplicación del depósito", "Deposit application") : T("Comprobante de devolución de depósito", "Deposit refund receipt")}</h2><div>${CT_EMP.nombre} · NIT ${CT_EMP.nit}</div></div>
  <div class="r"><span>${T("Cliente", "Customer")}</span><b>${esc(d.cliente)} · ${esc(d.doc || "")}</b></div><div class="r"><span>${T("Contrato / moto", "Contract / bike")}</span><span>${esc(d.contrato || "—")} · ${esc(d.placa || d.moto || "")}</span></div><div class="r"><span>${T("Depósito original", "Original deposit")}</span><span>${money(d.valor)} · ${fd(d.fecha)}</span></div>
  <div class="r t"><span>${tipo === "apl" ? esc(x.concepto) : T("Valor devuelto", "Amount refunded")}</span><span>${money(x.valor)}</span></div><div class="r"><span>${T("Fecha", "Date")}</span><span>${fd(x.fecha)}</span></div>${tipo !== "apl" ? `<div class="r"><span>${T("Medio", "Method")}</span><span>${esc(x.medio || "")}${x.cuenta ? " · " + esc(x.cuenta) : ""}${x.ref ? " · " + esc(x.ref) : ""}</span></div>` : ""}${x.nota ? `<div class="r"><span>${T("Nota", "Note")}</span><span>${esc(x.nota)}</span></div>` : ""}
  <div class="r"><span>${T("Total devuelto a la fecha", "Refunded to date")}</span><span>${money(c.dev)}</span></div><div class="r"><span>${T("Total aplicado", "Applied")}</span><span>${money(c.apl)}</span></div><div class="r t"><span>${T("Saldo retenido", "Balance held")}</span><span>${money(c.saldo)}</span></div>${c.next ? `<div class="r"><span>${T("Próxima devolución programada", "Next scheduled refund")}</span><span>${money(c.next.valor)} · ${fd(c.next.fecha)}</span></div>` : ""}
  <p style="font-size:11px;color:#666;margin-top:14px">${T("Registró", "Recorded by")}: ${esc(staffName(x.por))} · ${fdt(x.at)}</p><div style="margin-top:40px;border-top:1px solid #111;width:260px;padding-top:3px;font-size:11px">${T("Firma de recibido del cliente", "Customer signature")}</div><script>setTimeout(()=>print(),500)<\/script></body></html>`);
  w.document.close();
}

async function depDevolver(r) {
  const d = r.data,
    c = depCalc(d);
  if (c.saldo <= 0.5)
    return toast(
      T("Este depósito no tiene saldo retenido", "No balance held"),
      1,
    );
  const n0 = c.next;
  const m = modal(
    T("Registrar devolución · ", "Record refund · ") + esc(d.cliente),
    `<div class="notice blue" style="margin-bottom:10px">${ic("info")}<div>${T("Saldo retenido", "Balance held")}: <b>${money(c.saldo)}</b> ${T("de", "of")} ${money(d.valor)}. ${T("Puedes devolver todo o solo una parte, y programar el resto para después.", "Refund all or part, and schedule the rest.")}</div></div>
   <form class="form" onsubmit="return false"><div class="f w2"><label>${T("Valor a devolver ahora", "Amount to refund now")}</label><input data-v data-money value="${mIn(n0 && n0.fecha <= today() ? Math.min(num(n0.valor), c.saldo) : c.saldo)}" style="font-size:18px;font-weight:700"></div><div class="f w2"><label>${T("Fecha", "Date")}</label><input type="date" data-f value="${today()}"></div><div class="f w2"><label>${T("Medio", "Method")}</label><select data-m>${["Efectivo", "Transferencia", "Reverso tarjeta / voucher", "Nequi / Daviplata", "Otro"].map((x) => `<option ${x === (d.tipo === "Tarjeta/Voucher" ? "Reverso tarjeta / voucher" : d.tipo) ? "selected" : ""}>${x}</option>`).join("")}</select></div>
   <div class="f w3"><label>${T("Cuenta / destino", "Account")}</label><input data-cta value="${esc(d.cuenta || "")}"></div><div class="f w3"><label>${T("Referencia / comprobante", "Reference")}</label><input data-ref></div>
   <div class="f w6" data-rest></div><div class="f w6"><label>${T("Nota", "Note")}</label><input data-n></div></form>`,
    {
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${ic("check", 15)} ${T("Registrar devolución", "Record refund")}</button>`,
    },
  );
  m.addEventListener("input", (e) => {
    if (e.target.matches("[data-money]")) moneyFmt(e.target, e);
    rest();
  });
  const rest = () => {
    const v = num($("[data-v]", m).value);
    const rst = r2(c.saldo - v);
    const box = $("[data-rest]", m);
    if (rst <= 0.5 || v <= 0) {
      box.innerHTML =
        v > c.saldo + 0.5
          ? `<div class="r small">${T("El valor supera el saldo retenido", "Exceeds the balance")}</div>`
          : "";
      return;
    }
    if (box.dataset.on)
      return (box.querySelector("[data-rv]").textContent = money(rst));
    box.dataset.on = 1;
    box.innerHTML = `<div class="kc"><label class="chk"><input type="checkbox" data-prog ${c.prog.length ? "" : "checked"}> <b>${T("Programar la devolución del resto", "Schedule the remaining refund")}</b> (<span data-rv>${money(rst)}</span>)</label><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin-top:6px"><div><label class="small">${T("En días hábiles", "In business days")}</label><input data-dh inputmode="numeric" value="8" style="width:90px"></div><div><label class="small">${T("o en la fecha", "or on date")}</label><input type="date" data-pf value="${addHabiles(today(), 8)}"></div><div class="small muted" style="padding-bottom:8px">${T("Días hábiles: lunes a sábado, sin festivos.", "Business days: Mon–Sat, no holidays.")}</div></div>${c.prog.length ? `<div class="small muted" style="margin-top:4px">${T("Ya hay devoluciones programadas; se ajustarán al nuevo saldo.", "Existing schedules will be adjusted.")}</div>` : ""}</div>`;
    const dh = $("[data-dh]", box),
      pf = $("[data-pf]", box);
    dh.oninput = () => {
      pf.value = addHabiles(
        $("[data-f]", m).value || today(),
        Math.max(0, Math.round(num(dh.value))),
      );
    };
  };
  rest();
  $("[data-ok]", m).onclick = unaVez(async () => {
    const v = num($("[data-v]", m).value);
    if (v <= 0)
      return toast(T("Indica el valor a devolver", "Enter the amount"), 1);
    if (v > c.saldo + 0.5)
      return toast(
        T("El valor supera el saldo retenido", "Exceeds balance"),
        1,
      );
    const now = new Date().toISOString();
    const x = {
      id: uid(),
      fecha: $("[data-f]", m).value || today(),
      valor: v,
      medio: $("[data-m]", m).value,
      cuenta: $("[data-cta]", m).value.trim(),
      ref: $("[data-ref]", m).value.trim(),
      nota: $("[data-n]", m).value.trim(),
      por: S.me.email,
      at: now,
    };
    const nd = Object.assign({}, d, {
      devoluciones: (d.devoluciones || []).concat(x),
      cuenta: x.cuenta || d.cuenta,
    });
    let prog = (d.programadas || []).map((p) => Object.assign({}, p));
    // marcar programadas cubiertas
    let rem = v;
    for (const p of prog
      .filter((p) => p.estado !== "Pagada" && p.estado !== "Cancelada")
      .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))) {
      if (rem <= 0.5) break;
      if (rem >= num(p.valor) - 0.5) {
        p.estado = "Pagada";
        p.devId = x.id;
        rem = r2(rem - num(p.valor));
      } else {
        p.valor = r2(num(p.valor) - rem);
        rem = 0;
      }
    }
    const rst = r2(c.saldo - v);
    const pc = $("[data-prog]", m);
    if (rst > 0.5 && pc && pc.checked) {
      prog = prog.map((p) =>
        p.estado === "Pendiente"
          ? Object.assign(p, { estado: "Cancelada" })
          : p,
      );
      prog.push({
        id: uid(),
        fecha: $("[data-pf]", m).value,
        valor: rst,
        estado: "Pendiente",
        nota: T("Saldo restante del depósito", "Remaining balance"),
        por: S.me.email,
        at: now,
      });
    }
    nd.programadas = prog;
    await depSave(
      r,
      nd,
      T("Devolución de ", "Refund of ") +
        money(v) +
        (rst > 0.5 && pc && pc.checked
          ? T(" · resto programado para el ", " · rest scheduled on ") +
            fd($("[data-pf]", m).value)
          : ""),
    );
    m.remove();
    toast(T("Devolución registrada", "Refund recorded"));
    render();
    const r2_ = (S.cache.depositos || []).find((z) => z.id === r.id);
    await depFicha(r.id);
    if (
      r2_ &&
      (await confirmBox(
        T(
          "¿Imprimir el comprobante de devolución para la firma del cliente?",
          "Print refund receipt?",
        ),
      ))
    )
      depRecibo(r2_, x, "dev");
  });
}

async function depAplicar(r) {
  const d = r.data,
    c = depCalc(d);
  if (c.saldo <= 0.5)
    return toast(T("Sin saldo retenido", "No balance held"), 1);
  const x = await rcPrompt(
    T("Aplicar / descontar del depósito · ", "Apply deposit · ") + d.cliente,
    [
      {
        k: "c",
        l: T("Concepto", "Item"),
        t: "sel",
        o: [
          "Daños a la moto",
          "Fotomulta / comparendo",
          "Combustible",
          "Horas o días adicionales",
          "Lavado",
          "Pérdida de accesorios",
          "Otro",
        ],
        v: "Daños a la moto",
      },
      { k: "v", l: T("Valor a aplicar", "Amount"), t: "money", v: "" },
      { k: "f", l: T("Fecha", "Date"), t: "date", v: today() },
      { k: "n", l: T("Detalle", "Detail") },
      {
        k: "i",
        l: T(
          "¿Registrar en Ventas e ingresos como “Depósito afectado”?",
          "Record as income?",
        ),
        t: "sel",
        o: ["Sí", "No"],
        v: "Sí",
      },
    ],
    T("Aplicar", "Apply"),
  );
  if (!x) return;
  const v = num(x.v);
  if (v <= 0) return toast(T("Indica el valor", "Enter amount"), 1);
  if (v > c.saldo + 0.5)
    return toast(T("El valor supera el saldo retenido", "Exceeds balance"), 1);
  const now = new Date().toISOString();
  const a = {
    id: uid(),
    fecha: x.f || today(),
    concepto: x.c,
    valor: v,
    nota: x.n,
    por: S.me.email,
    at: now,
  };
  if (x.i === "Sí" && lvl("ingresos") >= 2) {
    try {
      const ing = await saveRec(
        "ingresos",
        null,
        {
          fecha: a.fecha,
          idVenta: d.contrato || "DEPÓSITO",
          cliente: d.cliente,
          doc: d.doc,
          concepto: "Depósito afectado",
          sinOcup: "Sí",
          placa: d.placa,
          ref: d.moto,
          cantidad: 1,
          precio: v,
          ivaPct: 0,
          sinIva: v,
          total: v,
          pago:
            d.tipo === "Efectivo"
              ? "Efectivo"
              : d.tipo === "Transferencia"
                ? "Transferencia"
                : "Otro",
          vendedor: S.me.name + " " + (S.me.last || ""),
          obs:
            T("Aplicado del depósito: ", "Applied from deposit: ") +
            x.c +
            (x.n ? " · " + x.n : ""),
          depositoId: r.id,
        },
        r.sede,
        d.placa,
      );
      a.ingresoId = ing.id;
    } catch (err) {
      toast(errMsg(err), 1);
    }
  }
  let prog = (d.programadas || []).map((p) => Object.assign({}, p));
  let rem = v;
  for (const p of prog
    .filter((p) => p.estado === "Pendiente")
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))) {
    if (rem <= 0.5) break;
    if (rem >= num(p.valor) - 0.5) {
      p.estado = "Cancelada";
      rem = r2(rem - num(p.valor));
    } else {
      p.valor = r2(num(p.valor) - rem);
      rem = 0;
    }
  }
  await depSave(
    r,
    Object.assign({}, d, {
      aplicaciones: (d.aplicaciones || []).concat(a),
      programadas: prog,
      descuento: r2(c.apl + v),
      motivoDesc: [d.motivoDesc, x.c].filter(Boolean).join(" · "),
    }),
    T("Aplicado ", "Applied ") + money(v) + " · " + x.c,
  );
  toast(T("Valor aplicado del depósito", "Applied"));
  render();
  depFicha(r.id);
}

async function depProgramar(r) {
  const d = r.data,
    c = depCalc(d);
  if (c.saldo <= 0.5) return toast(T("Sin saldo retenido", "No balance"), 1);
  const pend = c.prog.reduce((s, p) => s + num(p.valor), 0);
  const x = await rcPrompt(
    T("Programar devolución · ", "Schedule refund · ") + d.cliente,
    [
      {
        k: "v",
        l: T("Valor", "Amount"),
        t: "money",
        v: mIn(Math.max(0, c.saldo - pend)),
      },
      {
        k: "dh",
        l: T(
          "En días hábiles desde hoy (o deja vacío y usa la fecha)",
          "In business days",
        ),
        v: "8",
      },
      {
        k: "f",
        l: T("Fecha programada", "Date"),
        t: "date",
        v: addHabiles(today(), 8),
      },
      { k: "n", l: T("Nota", "Note") },
    ],
    T("Programar", "Schedule"),
  );
  if (!x) return;
  const v = num(x.v);
  if (v <= 0) return;
  if (r2(pend + v) > c.saldo + 0.5)
    return toast(
      T("Lo programado supera el saldo retenido", "Exceeds balance"),
      1,
    );
  const f = String(x.dh || "").trim()
    ? addHabiles(today(), Math.round(num(x.dh)))
    : x.f;
  await depSave(
    r,
    Object.assign({}, d, {
      programadas: (d.programadas || []).concat({
        id: uid(),
        fecha: f,
        valor: v,
        estado: "Pendiente",
        nota: x.n,
        por: S.me.email,
        at: new Date().toISOString(),
      }),
    }),
    T("Devolución programada: ", "Scheduled: ") + money(v) + " · " + fd(f),
  );
  toast(T("Devolución programada para el ", "Scheduled on ") + fd(f));
  render();
  depFicha(r.id);
}

async function depFicha(id) {
  await load("depositos");
  const r = (S.cache.depositos || []).find((x) => x.id === id);
  if (!r) return;
  const d = r.data,
    c = depCalc(d);
  const can = lvl("depositos") >= 2;
  const td = today();
  document.querySelectorAll(".ov[data-depf]").forEach((o) => o.remove());
  const ev = [
    {
      t: d.fecha,
      k: "dep",
      h: `<b>${T("Depósito recibido", "Deposit received")}</b> · ${money(d.valor)} · ${esc(tr(d.tipo || ""))}`,
      s: esc(staffName(d.asesor)),
    },
  ]
    .concat(
      (d.devoluciones || []).map((x, i) => ({
        t: x.fecha,
        k: "dev",
        h: `<b style="color:#1a7f45">${T("Devolución", "Refund")}</b> · ${money(x.valor)} · ${esc(x.medio || "")}${x.ref ? " · " + esc(x.ref) : ""}`,
        s: `${esc(staffName(x.por))}${x.nota ? " · " + esc(x.nota) : ""}`,
        a: `<button type="button" class="lk" data-drec="${i}">${T("comprobante", "receipt")}</button>${isSuper() ? ` · <button type="button" data-ddel="dev|${i}" class="lk r">${T("anular", "undo")}</button>` : ""}`,
      })),
      (d.aplicaciones || []).map((x, i) => ({
        t: x.fecha,
        k: "apl",
        h: `<b style="color:#b00020">${T("Aplicado", "Applied")}</b> · ${money(x.valor)} · ${esc(x.concepto)}`,
        s: `${esc(staffName(x.por))}${x.nota ? " · " + esc(x.nota) : ""}${x.ingresoId ? " · " + T("registrado en ingresos", "recorded as income") : ""}`,
        a: `<button type="button" class="lk" data-arec="${i}">${T("constancia", "record")}</button>${isSuper() ? ` · <button type="button" data-ddel="apl|${i}" class="lk r">${T("anular", "undo")}</button>` : ""}`,
      })),
    )
    .sort((a, b) => String(a.t).localeCompare(String(b.t)));
  const pr = (d.programadas || [])
    .slice()
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  const h = `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">${depPill(c.est)}${d.contrato ? `<span class="pill dark">${esc(d.contrato)}</span>` : ""}${d.placa ? plateH(d.placa) : ""}<span class="small muted">${esc(d.moto || "")} · ${esc(sedeN(r.sede))}</span></div>
   <div class="grid g4" style="margin-bottom:10px"><div class="card kpi"><div class="l">${T("Depositado", "Deposited")}</div><div class="v">${money(d.valor)}</div><div class="s">${fd(d.fecha)} · ${esc(tr(d.tipo || ""))}</div></div><div class="card kpi"><div class="l">${T("Devuelto", "Refunded")}</div><div class="v" style="color:var(--green)">${money(c.dev)}</div></div><div class="card kpi"><div class="l">${T("Aplicado / descontado", "Applied")}</div><div class="v" style="color:${c.apl ? "var(--red)" : "inherit"}">${money(c.apl)}</div></div><div class="card kpi ${c.saldo > 0.5 ? "hot" : ""}"><div class="l">${T("Saldo retenido", "Balance held")}</div><div class="v">${money(c.saldo)}</div><div class="s">${c.next ? T("Próxima devolución", "Next refund") + " " + fd(c.next.fecha) : ""}</div></div></div>
   <div style="height:10px;border-radius:6px;background:#eee;overflow:hidden;display:flex;margin-bottom:12px"><div style="width:${num(d.valor) ? (c.dev / num(d.valor)) * 100 : 0}%;background:#147645"></div><div style="width:${num(d.valor) ? (c.apl / num(d.valor)) * 100 : 0}%;background:#d3121b"></div></div>
   ${can && c.saldo > 0.5 ? `<div class="toolbar" style="margin-bottom:10px"><button class="btn pri" data-a="dev">${ic("check", 15)} ${T("Registrar devolución", "Record refund")}</button><button class="btn" data-a="prog">${T("Programar devolución", "Schedule refund")}</button><button class="btn" data-a="apl">${T("Aplicar / descontar", "Apply / withhold")}</button><button class="btn ghost" data-a="card">${ic("ticket", 14)} ${T("Constancia del depósito", "Deposit receipt")}</button><button class="btn ghost" data-a="ed">${ic("edit", 14)} ${T("Editar datos", "Edit")}</button></div>` : `<div class="toolbar" style="margin-bottom:10px"><button class="btn ghost" data-a="card">${ic("ticket", 14)} ${T("Constancia del depósito", "Deposit receipt")}</button>${can ? `<button class="btn ghost" data-a="ed">${ic("edit", 14)} ${T("Editar datos", "Edit")}</button>` : ""}</div>`}
   ${isSuper() ? `<div style="display:flex;justify-content:flex-end;margin:-4px 0 10px"><button class="btn sm ghost" data-a="del" style="color:var(--red)">${ic("trash", 13)} ${T("Eliminar depósito", "Delete deposit")}</button></div>` : ""}<div class="sec"><h3>${T("Cliente", "Customer")}</h3><div class="kv"><div><label>${T("Nombre", "Name")}</label><span><b>${esc(d.cliente)}</b></span></div><div><label>${T("Documento", "ID")}</label><span>${esc(d.doc || "—")}</span></div><div><label>${T("Celular", "Phone")}</label><span>${esc(d.cel || "—")}</span></div><div><label>${T("Correo", "Email")}</label><span>${esc(d.correo || "—")}</span></div><div><label>${T("Cuenta para devolución", "Refund account")}</label><span>${esc(d.cuenta || "—")}</span></div><div><label>${T("Renta", "Rental")}</label><span>${fd(d.fRenta)} → ${fd(d.fEstDev)}</span></div></div></div>
   <div class="sec"><h3>${T("Devoluciones programadas", "Scheduled refunds")}</h3>${pr.length ? `<table class="tbl" style="font-size:13px"><tbody>${pr.map((p) => `<tr><td class="nw">${fd(p.fecha)}</td><td>${esc(p.nota || "")}</td><td class="num b">${money(p.valor)}</td><td>${p.estado === "Pagada" ? '<span class="pill green">✓ ' + T("Pagada", "Paid") + "</span>" : p.estado === "Cancelada" ? '<span class="pill">' + T("Ajustada", "Adjusted") + "</span>" : p.fecha < td ? '<span class="pill red">' + T("Vencida", "Overdue") + "</span>" : p.fecha === td ? '<span class="pill amber">' + T("Hoy", "Today") + "</span>" : '<span class="pill blue">' + T("Pendiente", "Pending") + "</span>"}</td></tr>`).join("")}</tbody></table>` : `<p class="muted small">${T("Sin devoluciones programadas.", "None scheduled.")}</p>`}</div>
   <div class="sec"><h3>${T("Movimientos del depósito", "Deposit movements")}</h3>${ev.map((x) => `<div style="display:flex;gap:10px;padding:7px 0;border-bottom:1px solid #f0f0f0"><span style="width:10px;height:10px;border-radius:50%;margin-top:5px;background:${x.k === "dep" ? "#0b0b0b" : x.k === "dev" ? "#147645" : "#d3121b"}"></span><div style="flex:1"><div>${x.h}</div><div class="small muted">${fd(x.t)} · ${x.s}${x.a ? " · " + x.a : ""}</div></div></div>`).join("")}${c.legacy && (c.dev || c.apl) ? `<div class="small muted" style="margin-top:4px">${T("Registro anterior: devolución o descuento registrados con el formato previo.", "Legacy record.")}</div>` : ""}</div>
   <div class="sec"><h3>${T("Soportes (transferencias, vouchers, firmas)", "Supporting files")}</h3><div data-dfiles></div></div>${d.obs ? `<div class="sec"><h3>${T("Observaciones", "Notes")}</h3><p class="small">${esc(d.obs)}</p></div>` : ""}`;
  const m = modal(`${T("Depósito", "Deposit")} · ${esc(d.cliente)}`, h, {
    size: "lg",
  });
  m.dataset.depf = 1;
  renderFiles($("[data-dfiles]", m), "depositos/" + id, {
    canUpload: can,
  });
  m.addEventListener("click", async (e) => {
    const a = e.target.closest("[data-a]");
    if (a) {
      const k = a.dataset.a;
      if (k === "card") return showDepositoCard(r);
      if (k === "del") return depEliminar(r);
      if (k === "ed") {
        m.remove();
        return openForm("depositos", r);
      }
      m.remove();
      return k === "dev"
        ? depDevolver(r)
        : k === "prog"
          ? depProgramar(r)
          : depAplicar(r);
    }
    const dr = e.target.closest("[data-drec]");
    if (dr) return depRecibo(r, d.devoluciones[+dr.dataset.drec], "dev");
    const ar = e.target.closest("[data-arec]");
    if (ar) return depRecibo(r, d.aplicaciones[+ar.dataset.arec], "apl");
    const dl = e.target.closest("[data-ddel]");
    if (dl) {
      const [tp, i] = dl.dataset.ddel.split("|");
      const L = (tp === "dev" ? d.devoluciones : d.aplicaciones) || [];
      const it = L[+i];
      if (
        !it ||
        !(await confirmBox(
          T(
            `¿Anular este movimiento de ${money(it.valor)}?`,
            `Undo this movement?`,
          ),
        ))
      )
        return;
      const nd = Object.assign({}, d);
      if (tp === "dev") {
        nd.devoluciones = L.filter((_, j) => j !== +i);
        nd.programadas = (d.programadas || []).map((p) =>
          p.devId === it.id
            ? Object.assign({}, p, { estado: "Pendiente", devId: "" })
            : p,
        );
      } else {
        nd.aplicaciones = L.filter((_, j) => j !== +i);
        nd.descuento = Math.max(0, r2(num(d.descuento) - num(it.valor)));
        if (it.ingresoId)
          await delRec("ingresos", it.ingresoId).catch(() => {});
      }
      nd.fDev = "";
      await depSave(
        r,
        nd,
        T("Movimiento anulado: ", "Undone: ") + money(it.valor),
      );
      m.remove();
      render();
      depFicha(id);
    }
  });
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installDepositosGestion() {
  (function () {
    const M = MODS.depositos;
    const e = M.fields.find((f) => f.k === "estado");
    if (e && !e.opts.includes("Devolución parcial"))
      e.opts.splice(1, 0, "Devolución parcial");
    const ob = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      if (
        rec &&
        ((rec.data.devoluciones || []).length ||
          (rec.data.aplicaciones || []).length)
      ) {
        d.devoluciones = rec.data.devoluciones;
        d.aplicaciones = rec.data.aplicaciones;
        d.programadas = rec.data.programadas;
        d.estado = depCalc(d).est;
      }
      return ob ? ob(d, rec, ctx) : d;
    };
  })();
}

export {
  addHabiles,
  depCalc,
  DEP_COL,
  depLbl,
  depPill,
  depSave,
  depRecibo,
  depDevolver,
  depAplicar,
  depProgramar,
  depFicha,
  installDepositosGestion,
};
