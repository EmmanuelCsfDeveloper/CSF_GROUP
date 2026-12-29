import { render } from "../../app/shell.js";
import { load, saveRec } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import {
  $,
  errMsg,
  esc,
  fd,
  fmtN,
  money,
  num,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { ctFicha } from "./ficha.js";
import {
  CT_COMB,
  ctBindCommon,
  ctChkHtml,
  ctChkRead,
  ctDT,
  ctDanoRead,
  ctDanoRow,
  ctDanoRows,
  ctNow,
  ctTot,
  ctUpload,
} from "./modulo.js";
import { ctPago } from "./pagos.js";
import { confirmBox, modal } from "../../ui/modal.js";

/* ---------- devolución ---------- */
async function ctDevolucion(id) {
  await load("contratos");
  const r = (S.cache.contratos || []).find((x) => x.id === id);
  if (!r) return;
  const d = r.data;
  const n = ctNow();
  const due = ctDT(d.fRetorno, d.hRetorno),
    now = new Date();
  const min = Math.max(0, Math.round((now - due) / 60000));
  let sug = "";
  if (min > 30) {
    if (min > 180) {
      const dias = Math.ceil(min / 1440);
      sug = T(
        `Retraso de ${Math.floor(min / 60)} h ${min % 60} min: según el contrato, más de 3 horas se cobra como día completo (${dias} día(s)).`,
        `Late ${min} min: charge ${dias} day(s)`,
      );
    } else {
      const hrs = Math.floor(min / 60) + (min % 60 > 30 ? 1 : 0);
      sug = T(
        `Retraso de ${min} min: se liquidan ${hrs} hora(s) adicional(es) (fracción mayor a 30 min = hora completa).`,
        `Late ${min} min: ${hrs} extra hour(s)`,
      );
    }
  }
  const h = `<div class="notice ${sug ? "amber" : "blue"}" style="margin-bottom:10px">${ic(sug ? "alert" : "info")}<div>${T("Regreso pactado", "Due back")}: <b>${fd(d.fRetorno)} ${esc(d.hRetorno || "")}</b>. ${sug || T("La moto regresa a tiempo.", "On time.")}</div></div>
  <form class="form" onsubmit="return false"><div class="f w2"><label>${T("Fecha de entrada", "Return date")}</label><input type="date" data-c="fEntrada" value="${n.f}"></div><div class="f w1"><label>${T("Hora", "Time")}</label><input type="time" data-c="hEntrada" value="${n.h}"></div><div class="f w1"><label>${T("Km de entrada", "Km in")} *</label><input data-c="kmEntrada" inputmode="numeric" placeholder="${T("salió con", "out:")} ${fmtN(d.kmSalida)}"></div><div class="f w2"><label>${T("Combustible de entrada", "Fuel in")} (${T("salió", "out")}: ${esc(d.combSalida || "")})</label><div class="seg" data-fuel="in">${CT_COMB.map((x) => `<button type="button" data-v="${x}" class="${x === (d.combSalida || "F") ? "on" : ""}">${x}</button>`).join("")}</div></div>
  <div class="f w6">${ctChkHtml("e", {})}</div>
  <div class="f w6"><label>${T("Daños nuevos encontrados (con valor estimado → se crea el registro en Daños de motos)", "New damage (creates a damage record)")}</label>${ctDanoRows([], "e")}</div>
  <div class="f w6"><label>${T("Cargos al cerrar (horas extra, combustible, lavado, accesorios…)", "Closing charges")}</label><div data-cx></div><button type="button" class="btn sm" data-cxadd>${ic("plus", 14)} ${T("Agregar cargo", "Add charge")}</button></div>
  ${d.deposito ? `<div class="f w3"><label>${T("Depósito", "Deposit")} (${money(d.deposito.valor)})</label><select data-c="depEst"><option value="Devuelto">${T("Se devuelve completo", "Refund in full")}</option><option value="Afectado parcial">${T("Se aplica una parte", "Partially applied")}</option><option value="Afectado total">${T("Se aplica completo", "Fully applied")}</option></select></div><div class="f w3"><label>${T("Valor aplicado del depósito", "Applied amount")}</label><input data-c="depAplica" data-money></div>` : ""}
  <div class="f w3"><label>${T("Pago recibido al cerrar", "Payment at close")}</label><input data-c="pagoValor" data-money></div><div class="f w3"><label>${T("Medio", "Method")}</label><select data-c="pagoMedio">${["Bold", "Efectivo", "Transferencia", "Datáfono", "Otro"].map((x) => `<option>${x}</option>`).join("")}</select></div>
  <div class="f w6"><label>${T("Observaciones", "Notes")}</label><textarea data-c="obsEntrada"></textarea></div>
  <div class="f w6"><label>${T("Fotos de la moto al recibir", "Return photos")}</label><input type="file" accept="image/*" capture="environment" multiple data-fotos><div class="small muted" data-fcount></div></div>
  <div class="f w6" data-totbox></div></form>`;
  const m = modal(
    T("Recibir moto · ", "Receive bike · ") + d.numero + " · " + d.placa,
    h,
    {
      size: "lg",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><span style="flex:1"></span><button class="btn pri" data-ok>${ic("check", 16)} ${T("Cerrar contrato", "Close contract")}</button>`,
    },
  );
  m.querySelector(".modal").style.maxWidth = "1100px";
  ctBindCommon(m, "e");
  m.querySelector('[data-dadd="e"]').addEventListener("click", () => {}, true);
  let fotos = [];
  const g = (k) => {
    const e = $(`[data-c="${k}"]`, m);
    return e ? e.value.trim() : "";
  };
  m
    .querySelector('[data-dlist="e"]')
    .parentNode.querySelector("[data-dadd]").onclick = (e) => {
    e.stopPropagation();
    m.querySelector('[data-dlist="e"]').insertAdjacentHTML(
      "beforeend",
      ctDanoRow({}, true),
    );
  };
  $("[data-cxadd]", m).onclick = () => {
    $("[data-cx]", m).insertAdjacentHTML(
      "beforeend",
      `<div class="ctx" style="display:grid;grid-template-columns:2fr 1fr auto;gap:6px;margin:4px 0"><input data-xc placeholder="${T("Concepto", "Item")}" value="${sug && !m.querySelector(".ctx") ? T("Tiempo adicional (retraso)", "Extra time") : ""}"><input data-xv data-money placeholder="$"><button type="button" class="btn sm ghost" data-xdel>✕</button></div>`,
    );
  };
  if (sug) $("[data-cxadd]", m).click();
  m.addEventListener("click", (e) => {
    const x = e.target.closest("[data-xdel]");
    if (x) {
      x.closest(".ctx").remove();
      upd();
    }
    const fb = e.target.closest("[data-fuel] button");
    if (fb) {
      fb.parentNode
        .querySelectorAll("button")
        .forEach((b) => b.classList.remove("on"));
      fb.classList.add("on");
    }
  });
  $("[data-fotos]", m).onchange = (e) => {
    fotos = [...fotos, ...e.target.files];
    $("[data-fcount]", m).textContent =
      `${fotos.length} ${T("foto(s)", "photo(s)")}`;
  };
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
      `<div class="kc" style="display:flex;gap:18px;justify-content:flex-end;flex-wrap:wrap"><span>${T("Total del contrato", "Total")} <b>${money(t.total)}</b></span><span>${T("Pagado", "Paid")} <b style="color:var(--green)">${money(t.pag)}</b></span><span>${T("Saldo al cerrar", "Balance")} <b class="${t.saldo > 0.5 ? "r" : ""}">${money(t.saldo)}</b></span></div>`;
  };
  m.addEventListener("input", upd);
  upd();
  let danoHecho = null;
  $("[data-ok]", m).onclick = unaVez(async () => {
    if (!g("kmEntrada"))
      return toast(T("Registra el kilometraje de entrada", "Enter km in"), 1);
    if (
      num(g("kmEntrada")) < num(d.kmSalida) &&
      !(await confirmBox(
        T(
          "El km de entrada es menor que el de salida. ¿Continuar?",
          "Km in lower than out. Continue?",
        ),
      ))
    )
      return;
    const btn = $("[data-ok]", m);
    btn.disabled = true;
    btn.textContent = T("Cerrando…", "Closing…");
    try {
      const dn = ctDanoRead(m, "e");
      const nd = Object.assign({}, d, {
        estado: "Cerrado",
        fEntrada: g("fEntrada"),
        hEntrada: g("hEntrada"),
        kmEntrada: num(g("kmEntrada")),
        combEntrada: ($('[data-fuel="in"] .on', m) || {}).dataset?.v || "",
        chkEntrada: ctChkRead(m, "e"),
        danosEntrada: dn,
        obsEntrada: g("obsEntrada"),
        extras: (d.extras || []).concat(xs()),
        recibePor: S.me.email,
        recibeAt: new Date().toISOString(),
        hist: (d.hist || []).concat({
          at: new Date().toISOString(),
          por: S.me.email,
          ev: T("Moto recibida y contrato cerrado", "Closed"),
        }),
      });
      if (num(g("pagoValor"))) {
        const p = await ctPago(
          r,
          {
            valor: num(g("pagoValor")),
            medio: g("pagoMedio"),
            nota: T("Pago al cierre", "Closing payment"),
          },
          true,
        );
        nd.pagos = (d.pagos || []).concat(p);
      }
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
              fDev:
                est === "Devuelto" || est === "Afectado parcial" ? today() : "",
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
      const conValor = dn.filter((x) => num(x.valor));
      if (conValor.length) {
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
            fecha: g("fEntrada"),
            contrato: d.numero,
            items: conValor.map((x) => ({
              parte: `${x.zona} · ${x.tipo}: ${x.nota}`,
              valor: num(x.valor),
            })),
            descripcion:
              T(
                "Daños encontrados al recibir la moto del contrato ",
                "Damage at return, contract ",
              ) + d.numero,
            pagos: [],
          },
          r.sede,
          d.placa,
        ).catch((err) => {
          toast(errMsg(err), 1);
          return null;
        });
        if (dr) nd.danoId = (danoHecho = dr).id;
      }
      await saveRec("contratos", r, nd, r.sede, r.ref);
      /* El contrato ya está cerrado: un fallo de aquí en adelante se avisa, pero no se repite el
         cierre (repetirlo duplicaría el pago) */
      try {
        await ctUpload(id, "entrada", fotos);
        await load("reservas");
        const rr = (S.cache.reservas || []).find((z) => z.id === d.reservaId);
        if (rr)
          await saveRec(
            "reservas",
            rr,
            Object.assign({}, rr.data, {
              estado: "Finalizada",
              fDev: g("fEntrada") < rr.data.fRec ? rr.data.fDev : g("fEntrada"),
              hDev: g("hEntrada"),
              recibidaAt: new Date().toISOString(),
              recibidaPor: S.me.email,
              kmRetorno: num(g("kmEntrada")) || rr.data.kmRetorno || "",
            }),
            rr.sede,
            rr.ref,
          );
        if (lvl("motos") >= 2) {
          const mo = (await load("motos")).find(
            (x) => x.data.placa === d.placa,
          );
          if (mo && num(g("kmEntrada")) > num(mo.data.km))
            await saveRec(
              "motos",
              mo,
              Object.assign({}, mo.data, { km: num(g("kmEntrada")) }),
              mo.sede,
              mo.ref,
            ).catch(() => {});
        }
      } catch (e) {
        toast(
          T(
            "El contrato se cerró, pero la reserva no se actualizó; finalízala en Reservas: ",
            "Contract closed, but the booking was not updated; finish it in Bookings: ",
          ) + errMsg(e),
          1,
        );
      }
      m.remove();
      const t = ctTot(nd);
      toast(
        t.saldo > 0.5
          ? T(
              `Contrato cerrado con saldo pendiente de ${money(t.saldo)}`,
              `Closed with balance`,
            )
          : T(
              "Contrato cerrado; la moto queda disponible",
              "Closed; bike available",
            ),
      );
      render();
      setTimeout(() => ctFicha(id), 300);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = T("Cerrar contrato", "Close contract");
      toast(errMsg(err), 1);
    }
  });
}

export { ctDevolucion };
