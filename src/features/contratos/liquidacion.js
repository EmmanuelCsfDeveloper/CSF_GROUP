import { render } from "../../app/shell.js";
import { load, saveRec } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { S } from "../../core/state.js";
import {
  $,
  errMsg,
  esc,
  fd,
  fmtN,
  mIn,
  money,
  moneyFmt,
  num,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { ctFicha } from "./ficha.js";
import { CT_COMB, ctDT, ctTot } from "./modulo.js";
import { ctPago } from "./pagos.js";
import { modal } from "../../ui/modal.js";

/* ---------- LIQUIDAR Y CERRAR ---------- */
async function ctLiquidar(id) {
  await load("contratos");
  const r = (S.cache.contratos || []).find((x) => x.id === id);
  if (!r) return;
  const d = r.data;
  const due = ctDT(d.fRetorno, d.hRetorno),
    inn = ctDT(d.fEntrada, d.hEntrada) || new Date();
  const min = Math.max(0, Math.round((inn - due) / 60000));
  let sug = "";
  if (min > 30) {
    if (min > 180) {
      sug = T(
        `Retraso de ${Math.floor(min / 60)} h ${min % 60} min: más de 3 horas se cobra como día completo (${Math.ceil(min / 1440)} día(s)).`,
        `Late: ${Math.ceil(min / 1440)} day(s)`,
      );
    } else {
      const hrs = Math.floor(min / 60) + (min % 60 > 30 ? 1 : 0);
      sug = T(
        `Retraso de ${min} min: ${hrs} hora(s) adicional(es) (fracción mayor a 30 min = hora completa).`,
        `Late: ${hrs} hour(s)`,
      );
    }
  }
  const fuelIdx = (x) => CT_COMB.indexOf(x);
  const fuelLow =
    d.combEntrada &&
    d.combSalida &&
    fuelIdx(d.combEntrada) < fuelIdx(d.combSalida);
  const h = `<div class="notice ${sug || fuelLow || (d.danosEntrada || []).length ? "amber" : "blue"}" style="margin-bottom:10px">${ic("info")}<div>${T("Entrada", "Return")}: <b>${fd(d.fEntrada)} ${esc(d.hEntrada || "")}</b> · km ${fmtN(d.kmEntrada)} (${fmtN(num(d.kmEntrada) - num(d.kmSalida))} km) · ${T("combustible", "fuel")} ${esc(d.combSalida)} → ${esc(d.combEntrada)}${sug ? "<br>" + sug : ""}${fuelLow ? "<br>" + T("Regresó con menos combustible.", "Less fuel than out.") : ""}</div></div>
  <form class="form" onsubmit="return false"><div class="f w6"><label>${T("Cargos al cerrar", "Closing charges")}</label><div data-cx></div><button type="button" class="btn sm" data-cxadd>${ic("plus", 14)} ${T("Agregar cargo", "Add charge")}</button></div>
  ${(d.danosEntrada || []).length ? `<div class="f w6"><label>${T("Daños encontrados en la devolución (valor → se crea en Daños de motos)", "Damage at return")}</label>${d.danosEntrada.map((x, i) => `<div style="display:grid;grid-template-columns:3fr 1fr;gap:6px;margin:4px 0"><div class="kc small">${esc(x.zona)} · ${esc(x.tipo)} — ${esc(x.nota)}</div><input data-dmv="${i}" data-money value="${mIn(x.valor)}" placeholder="$"></div>`).join("")}</div>` : ""}
  ${d.deposito ? `<div class="f w3"><label>${T("Depósito", "Deposit")} (${money(d.deposito.valor)})</label><select data-c="depEst"><option value="Devuelto">${T("Se devuelve completo", "Refund in full")}</option><option value="Afectado parcial">${T("Se aplica una parte", "Partially applied")}</option><option value="Afectado total">${T("Se aplica completo", "Fully applied")}</option></select></div><div class="f w3"><label>${T("Valor aplicado", "Applied")}</label><input data-c="depAplica" data-money></div>` : ""}
  <div class="f w3"><label>${T("Pago recibido al cerrar", "Payment at close")}</label><input data-c="pagoValor" data-money></div><div class="f w3"><label>${T("Medio", "Method")}</label><select data-c="pagoMedio">${["Bold", "Efectivo", "Transferencia", "Datáfono", "Otro"].map((x) => `<option>${x}</option>`).join("")}</select></div><div class="f w6" data-totbox></div></form>`;
  const m = modal(
    T("Liquidar y cerrar · ", "Settle & close · ") + d.numero,
    h,
    {
      size: "lg",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><span style="flex:1"></span><button class="btn pri" data-ok>${ic("check", 16)} ${T("Cerrar contrato", "Close contract")}</button>`,
    },
  );
  const g = (k) => (($(`[data-c="${k}"]`, m) || {}).value || "").trim();
  m.addEventListener("input", (e) => {
    if (e.target.matches("[data-money]")) moneyFmt(e.target, e);
    upd();
  });
  const addX = (c, v) =>
    $("[data-cx]", m).insertAdjacentHTML(
      "beforeend",
      `<div class="ctx" style="display:grid;grid-template-columns:2fr 1fr auto;gap:6px;margin:4px 0"><input data-xc value="${esc(c || "")}" placeholder="${T("Concepto", "Item")}"><input data-xv data-money value="${mIn(v)}" placeholder="$"><button type="button" class="btn sm ghost" data-xdel>✕</button></div>`,
    );
  $("[data-cxadd]", m).onclick = () => addX("");
  if (sug) addX(T("Tiempo adicional (retraso)", "Extra time"));
  if (fuelLow) addX(T("Combustible", "Fuel"));
  m.addEventListener("click", (e) => {
    const x = e.target.closest("[data-xdel]");
    if (x) {
      x.closest(".ctx").remove();
      upd();
    }
  });
  const xs = () =>
    [...m.querySelectorAll("[data-cx] .ctx")]
      .map((r) => ({
        concepto: r.querySelector("[data-xc]").value.trim(),
        valor: num(r.querySelector("[data-xv]").value),
      }))
      .filter((x) => x.concepto && x.valor);
  const upd = () => {
    const t = ctTot(
      Object.assign({}, d, {
        extras: (d.extras || []).concat(xs()),
        pagos: (d.pagos || []).concat(
          num(g("pagoValor")) ? [{ valor: num(g("pagoValor")) }] : [],
        ),
      }),
    );
    $("[data-totbox]", m).innerHTML =
      `<div class="kc" style="display:flex;gap:18px;justify-content:flex-end;flex-wrap:wrap"><span>${T("Total", "Total")} <b>${money(t.total)}</b></span><span>${T("Pagado", "Paid")} <b style="color:var(--green)">${money(t.pag)}</b></span><span>${T("Saldo al cerrar", "Balance")} <b class="${t.saldo > 0.5 ? "r" : ""}">${money(t.saldo)}</b></span></div>`;
  };
  upd();
  let danoHecho = null;
  $("[data-ok]", m).onclick = unaVez(async () => {
    const btn = $("[data-ok]", m);
    btn.disabled = true;
    try {
      const now = new Date().toISOString();
      const dn = (d.danosEntrada || []).map((x, i) =>
        Object.assign({}, x, {
          valor: num(($(`[data-dmv="${i}"]`, m) || {}).value),
        }),
      );
      const nd = Object.assign({}, d, {
        estado: "Cerrado",
        extras: (d.extras || []).concat(xs()),
        danosEntrada: dn,
        cierrePor: S.me.email,
        cierreAt: now,
        hist: (d.hist || []).concat({
          at: now,
          por: S.me.email,
          ev: T("Contrato liquidado y cerrado", "Settled & closed"),
        }),
      });
      if (num(g("pagoValor")))
        nd.pagos = (d.pagos || []).concat(
          await ctPago(
            r,
            {
              valor: num(g("pagoValor")),
              medio: g("pagoMedio"),
              nota: T("Pago al cierre", "Closing payment"),
            },
            true,
          ),
        );
      if (d.deposito && d.deposito.depositoId) {
        const est = g("depEst") || "Devuelto";
        const ap =
          est === "Afectado total"
            ? num(d.deposito.valor)
            : num(g("depAplica"));
        nd.deposito = Object.assign({}, d.deposito, {
          estado: est,
          aplicado: ap,
        });
        await load("depositos").catch(() => []);
        const dp = (S.cache.depositos || []).find(
          (x) => x.id === d.deposito.depositoId,
        );
        if (dp)
          await saveRec(
            "depositos",
            dp,
            Object.assign({}, dp.data, {
              estado: est,
              descuento: ap,
              motivoDesc: ap
                ? T("Aplicado al contrato ", "Applied to ") + d.numero
                : "",
              fDev: est !== "Afectado total" ? today() : "",
            }),
            dp.sede,
            dp.ref,
          ).catch((e) =>
            toast(
              T(
                "El depósito no se actualizó; corrígelo en Depósitos: ",
                "The deposit was not updated; fix it in Deposits: ",
              ) + errMsg(e),
              1,
            ),
          );
      }
      const cv = dn.filter((x) => num(x.valor));
      if (cv.length) {
        const dr = await saveRec(
          "danos",
          danoHecho,
          {
            responsable: d.cliente,
            tipoResp: "Cliente / arrendatario",
            doc: d.doc,
            cel: d.cel,
            correo: d.correo,
            placa: d.placa,
            fecha: d.fEntrada || today(),
            contrato: d.numero,
            items: cv.map((x) => ({
              parte: `${x.zona} · ${x.tipo}: ${x.nota}`,
              valor: num(x.valor),
            })),
            descripcion:
              T(
                "Daños encontrados al recibir la moto del contrato ",
                "Damage at return ",
              ) + d.numero,
            pagos: [],
          },
          r.sede,
          d.placa,
        ).catch((e) => {
          toast(errMsg(e), 1);
          return null;
        });
        if (dr) nd.danoId = (danoHecho = dr).id;
      }
      await saveRec("contratos", r, nd, r.sede, r.ref);
      m.remove();
      const t = ctTot(nd);
      toast(
        t.saldo > 0.5
          ? T(
              `Contrato cerrado con saldo pendiente de ${money(t.saldo)}`,
              "Closed with balance",
            )
          : T("Contrato liquidado y cerrado", "Closed"),
      );
      render();
      setTimeout(() => ctFicha(id), 300);
    } catch (err) {
      btn.disabled = false;
      toast(errMsg(err), 1);
    }
  });
}

export { ctLiquidar };
