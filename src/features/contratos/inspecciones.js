import { render } from "../../app/shell.js";
import { renderFiles } from "../../core/attachments.js";
import {
  load,
  loadMotos,
  motoBy,
  saveRec,
  staffName,
} from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  errMsg,
  esc,
  fd,
  fdl,
  fmtN,
  money,
  num,
  plateH,
  plateN,
  toast,
  today,
} from "../../core/utils.js";
import {
  CT_COMB,
  ctBindCommon,
  ctChkHtml,
  ctChkLabel,
  ctChkRead,
  ctDanoRead,
  ctDanoRows,
  ctNow,
  ctUpload,
  sigPad,
} from "./modulo.js";
import { motoCmp } from "../reservas/selector-motos.js";
import { CB_SRC } from "../../ui/combo.js";
import { confirmBox, modal } from "../../ui/modal.js";

/* ---------- INSPECCIONES ---------- */
async function inForm(o) {
  o = o || {};
  await Promise.all([loadMotos(), load("contratos"), load("inspecciones")]);
  const tipo = o.tipo || "Salida";
  const c = o.contrato || null;
  const n = ctNow();
  const cands = (S.cache.contratos || [])
    .filter((r) =>
      tipo === "Salida"
        ? r.data.estado === "Pendiente de entrega"
        : ["Abierto"].includes(r.data.estado),
    )
    .sort((a, b) =>
      String(a.data.fSalida).localeCompare(String(b.data.fSalida)),
    );
  CB_SRC.inMoto = () =>
    S.motos
      .filter((x) => !["Vendida"].includes(x.estado))
      .slice()
      .sort(motoCmp)
      .map((x) => [
        x.placa,
        `${x.placa} — ${(x.marca || "") + " " + (x.modelo || "")} · ${x.sede || ""}`,
        `${x.marca} ${x.modelo}`,
      ]);
  const pl0 = c ? c.data.placa : o.placa || "";
  const ref = c ? (tipo === "Salida" ? null : c.data) : null;
  const h = `<div class="insp"><div class="notice blue" style="margin-bottom:10px">${ic("info")}<div>${tipo === "Salida" ? T("Inspección de <b>entrega</b>: registra el estado de la moto antes de entregarla. Puede hacerse antes o después del contrato; al vincularla, el contrato queda “En alquiler”.", "Delivery inspection.") : T("Inspección de <b>devolución</b>: registra el estado en que regresa la moto. Al vincularla al contrato, la moto queda disponible y el contrato pasa a “Por liquidar”.", "Return inspection.")}</div></div>
  <form class="form big" onsubmit="return false"><div class="f w3"><label>${T("Contrato", "Contract")}</label><select data-i="contratoId"><option value="">${T("Sin contrato todavía (se vincula después)", "No contract yet")}</option>${cands.map((r) => `<option value="${r.id}" ${c && c.id === r.id ? "selected" : ""}>${esc(r.data.numero)} · ${esc(r.data.placa)} · ${esc(r.data.cliente)}</option>`).join("")}${c && !cands.includes(c) ? `<option value="${c.id}" selected>${esc(c.data.numero)} · ${esc(c.data.placa)}</option>` : ""}</select></div>
   <div class="f w3"><label>${T("Moto (placa)", "Bike")} <span class="r">*</span></label><div class="cb" data-src="inMoto"><input class="cb-in" autocomplete="off" value="${esc(pl0)}" placeholder="${T("Placa…", "Plate…")}"><input type="hidden" data-c="placa" data-i="placa" value="${esc(pl0)}"></div></div>
   <div class="f w2"><label>${T("Fecha", "Date")}</label><input type="date" data-i="fecha" value="${n.f}"></div><div class="f w1"><label>${T("Hora", "Time")}</label><input type="time" data-i="hora" value="${n.h}"></div><div class="f w3"><label>${T("Kilometraje", "Mileage")} <span class="r">*</span>${ref ? ` <span class="small muted">(${T("salió con", "out")} ${fmtN(ref.kmSalida)})</span>` : ""}</label><input data-i="km" inputmode="numeric" style="font-size:18px;font-weight:700"></div>
   <div class="f w6"><label>${T("Combustible", "Fuel")}${ref ? ` <span class="small muted">(${T("salió", "out")}: ${esc(ref.combSalida || "")})</span>` : ""}</label><div class="seg" data-fuel="i">${CT_COMB.map((x) => `<button type="button" data-v="${x}" class="${x === ((ref && ref.combSalida) || "F") ? "on" : ""}">${x}</button>`).join("")}</div></div>
   <div class="f w6">${ctChkHtml("i", {})}</div>
   <div class="f w6"><label>${tipo === "Salida" ? T("Daños o novedades preexistentes", "Pre-existing damage") : T("Daños nuevos encontrados (valor estimado opcional)", "New damage found")}</label>${ctDanoRows([], "i")}</div>
   <div class="f w6"><label>${T("Observaciones", "Notes")}</label><textarea data-i="obs"></textarea></div>
   <div class="f w6"><label>${T("Evidencias: fotos de todas las caras de la moto y del tablero (km y combustible)", "Evidence photos")} <span class="r">*</span></label><label class="dz btn" style="display:inline-flex;gap:8px;padding:12px 16px">${ic("upload", 16)} ${T("Tomar o elegir fotos", "Take or pick photos")}<input type="file" accept="image/*" capture="environment" multiple hidden data-fotos></label> <span class="small" data-fcount></span><div data-thumbs style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"></div></div>
   <div class="f w3"><label>${T("Firma del cliente (conformidad)", "Customer signature")}</label><div data-sig></div></div><div class="f w3"><label>${T("Inspector", "Inspector")}</label><div class="kc"><b>${esc(S.me.name + " " + (S.me.last || ""))}</b><div class="small muted">${fdl(today())}</div></div></div></form></div>`;
  const m = modal(
    (tipo === "Salida"
      ? T("Inspección de entrega", "Delivery inspection")
      : T("Inspección de devolución", "Return inspection")) +
      (c ? " · " + c.data.numero : ""),
    h,
    {
      size: "lg",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><span style="flex:1"></span><button class="btn pri" data-ok>${ic("check", 16)} ${T("Guardar inspección", "Save inspection")}</button>`,
    },
  );
  m.querySelector(".modal").style.maxWidth = "980px";
  ctBindCommon(m, tipo === "Entrada" ? "i" : null);
  const sig = sigPad($("[data-sig]", m));
  let fotos = [];
  const gi = (k) => (($(`[data-i="${k}"]`, m) || {}).value || "").trim();
  m.addEventListener("click", (e) => {
    const fb = e.target.closest("[data-fuel] button");
    if (fb) {
      fb.parentNode
        .querySelectorAll("button")
        .forEach((b) => b.classList.remove("on"));
      fb.classList.add("on");
    }
  });
  m.addEventListener("change", (e) => {
    if (e.target.matches('[data-i="contratoId"]')) {
      const r = (S.cache.contratos || []).find((x) => x.id === e.target.value);
      if (r) {
        $('[data-i="placa"]', m).value = r.data.placa;
        $('[data-src="inMoto"] .cb-in', m).value = r.data.placa;
      }
    }
  });
  $("[data-fotos]", m).onchange = (e) => {
    for (const f of e.target.files) {
      fotos.push(f);
      const u = URL.createObjectURL(f);
      $("[data-thumbs]", m).insertAdjacentHTML(
        "beforeend",
        `<img src="${u}" style="width:70px;height:70px;object-fit:cover;border-radius:8px;border:1px solid #ddd">`,
      );
    }
    $("[data-fcount]", m).textContent =
      `${fotos.length} ${T("foto(s)", "photo(s)")}`;
  };
  $("[data-ok]", m).onclick = async () => {
    const pl = plateN(gi("placa"));
    const mo = motoBy(pl);
    if (!mo) return toast(T("Elige la moto", "Pick the bike"), 1);
    if (!gi("km"))
      return toast(T("Registra el kilometraje", "Enter mileage"), 1);
    if (
      !fotos.length &&
      !(await confirmBox(
        T(
          "No has tomado fotos de evidencia. ¿Guardar sin fotos?",
          "No photos. Save anyway?",
        ),
      ))
    )
      return;
    const btn = $("[data-ok]", m);
    btn.disabled = true;
    btn.textContent = T("Guardando…", "Saving…");
    try {
      const d = {
        tipo,
        placa: pl,
        modelo: ((mo.marca || "") + " " + (mo.modelo || "")).trim(),
        fecha: gi("fecha"),
        hora: gi("hora"),
        km: num(gi("km")),
        comb: ($('[data-fuel="i"] .on', m) || {}).dataset?.v || "",
        chk: ctChkRead(m, "i"),
        danos: ctDanoRead(m, "i"),
        obs: gi("obs"),
        inspector: S.me.email,
        fotos: fotos.length,
        contratoId: "",
      };
      const row = await saveRec("inspecciones", null, d, mo.sede, pl);
      await ctUpload(row.id, tipo.toLowerCase(), fotos).catch(() => {});
      if (sig.has()) {
        const b = await sig.blob();
        if (b)
          await SB.storage
            .from("adjuntos")
            .upload(
              `contratos/${row.id}/${Date.now()}_firma_inspeccion.png`,
              b,
              { upsert: false },
            )
            .catch(() => {});
      }
      const cid = gi("contratoId");
      m.remove();
      if (cid) {
        const cr = (S.cache.contratos || []).find((x) => x.id === cid);
        if (cr) await inLink(row, cr);
      } else
        toast(
          T(
            "Inspección guardada · podrás vincularla al contrato cuando esté listo",
            "Inspection saved",
          ),
        );
      render();
    } catch (err) {
      btn.disabled = false;
      btn.textContent = T("Guardar inspección", "Save");
      toast(errMsg(err), 1);
    }
  };
}

async function inLink(ins, cr) {
  const i = ins.data,
    d = cr.data;
  const now = new Date().toISOString();
  await load("reservas");
  const rr = (S.cache.reservas || []).find((z) => z.id === d.reservaId);
  if (i.tipo === "Salida") {
    const nd = Object.assign({}, d, {
      estado: d.estado === "Pendiente de entrega" ? "Abierto" : d.estado,
      inspSalidaId: ins.id,
      kmSalida: i.km,
      combSalida: i.comb,
      chkSalida: i.chk,
      danosSalida: i.danos,
      obsSalida: i.obs,
      entregaPor: i.inspector,
      entregaAt: now,
      fSalidaReal: i.fecha,
      hSalidaReal: i.hora,
      hist: (d.hist || []).concat({
        at: now,
        por: S.me.email,
        ev: T(
          "Moto entregada · inspección de salida vinculada",
          "Delivered · inspection linked",
        ),
      }),
    });
    await saveRec("contratos", cr, nd, cr.sede, cr.ref);
    if (rr)
      await saveRec(
        "reservas",
        rr,
        Object.assign({}, rr.data, {
          estado: "Entregada",
          entregadaAt: now,
          entregadaPor: i.inspector,
        }),
        rr.sede,
        rr.ref,
      );
    toast(
      T(`${d.placa} entregada · contrato ${d.numero} en alquiler`, "Delivered"),
    );
  } else {
    const nd = Object.assign({}, d, {
      estado: "Recibido",
      inspEntradaId: ins.id,
      fEntrada: i.fecha,
      hEntrada: i.hora,
      kmEntrada: i.km,
      combEntrada: i.comb,
      chkEntrada: i.chk,
      danosEntrada: i.danos,
      obsEntrada: i.obs,
      recibePor: i.inspector,
      recibeAt: now,
      hist: (d.hist || []).concat({
        at: now,
        por: S.me.email,
        ev: T(
          "Moto recibida · inspección de devolución vinculada (por liquidar)",
          "Returned · to settle",
        ),
      }),
    });
    await saveRec("contratos", cr, nd, cr.sede, cr.ref);
    if (rr)
      await saveRec(
        "reservas",
        rr,
        Object.assign({}, rr.data, {
          estado: "Finalizada",
          fDev: i.fecha < rr.data.fRec ? rr.data.fDev : i.fecha,
          hDev: i.hora,
          recibidaAt: now,
          recibidaPor: i.inspector,
          kmRetorno: num(i.km) || rr.data.kmRetorno || "",
        }),
        rr.sede,
        rr.ref,
      );
    if (lvl("motos") >= 2) {
      const mo = (await load("motos")).find((x) => x.data.placa === d.placa);
      if (mo && num(i.km) > num(mo.data.km))
        await saveRec(
          "motos",
          mo,
          Object.assign({}, mo.data, { km: num(i.km) }),
          mo.sede,
          mo.ref,
        ).catch(() => {});
    }
    toast(
      T(
        `${d.placa} recibida y disponible · contrato ${d.numero} por liquidar`,
        "Returned",
      ),
    );
  }
  await saveRec(
    "inspecciones",
    ins,
    Object.assign({}, i, {
      contratoId: cr.id,
      numero: d.numero,
      cliente: d.cliente,
    }),
    ins.sede,
    ins.ref,
  );
}

async function inFicha(id) {
  const r = (S.cache.inspecciones || []).find((x) => x.id === id);
  if (!r) return;
  const d = r.data;
  const nov = Object.entries(d.chk || {}).filter(([, v]) => v.v === "mal");
  const m = modal(
    `${T("Inspección de", "Inspection")} ${d.tipo === "Salida" ? T("entrega", "delivery") : T("devolución", "return")} · ${esc(d.placa)}`,
    `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">${plateH(d.placa)} <b>${esc(d.modelo)}</b> <span class="pill ${d.tipo === "Salida" ? "blue" : "amber"}">${esc(d.tipo)}</span>${d.contratoId ? `<span class="pill dark">${esc(d.numero || "")}</span>` : `<span class="pill red">${T("Sin contrato", "No contract")}</span>`}</div>
   <div class="kv"><div><label>${T("Fecha y hora", "Date & time")}</label><span>${fd(d.fecha)} ${esc(d.hora || "")}</span></div><div><label>${T("Kilometraje", "Mileage")}</label><span>${fmtN(d.km)}</span></div><div><label>${T("Combustible", "Fuel")}</label><span>${esc(d.comb)}</span></div><div><label>${T("Inspector", "Inspector")}</label><span>${esc(staffName(d.inspector))}</span></div>${d.cliente ? `<div><label>${T("Cliente", "Customer")}</label><span>${esc(d.cliente)}</span></div>` : ""}</div>
   <div class="sec"><h3>${T("Revisión", "Checklist")}</h3>${nov.map(([k, v]) => `<div class="small">⚠ <b>${esc(ctChkLabel(k))}</b>${v.o ? ": " + esc(v.o) : ""}</div>`).join("") || `<div class="small" style="color:var(--green)">✓ ${T("Todos los ítems OK", "All OK")}</div>`}${(d.danos || []).map((x) => `<div class="small">• ${esc(x.zona)} · ${esc(x.tipo)} — ${esc(x.nota)}${x.valor ? " · " + money(x.valor) : ""}</div>`).join("")}${d.obs ? `<div class="small muted">${esc(d.obs)}</div>` : ""}</div>
   <div class="sec"><h3>${T("Evidencias", "Evidence")}</h3><div data-ifiles></div></div>${
     !d.contratoId && lvl("contratos") >= 2
       ? `<div class="toolbar"><select data-ilink style="min-width:260px"><option value="">${T("Vincular a un contrato…", "Link to a contract…")}</option>${(
           S.cache.contratos || []
         )
           .filter(
             (c) =>
               c.data.placa === d.placa &&
               (d.tipo === "Salida"
                 ? c.data.estado === "Pendiente de entrega"
                 : c.data.estado === "Abierto"),
           )
           .map(
             (c) =>
               `<option value="${c.id}">${esc(c.data.numero)} · ${esc(c.data.cliente)}</option>`,
           )
           .join(
             "",
           )}</select><button class="btn pri" data-ilinkgo>${T("Vincular", "Link")}</button></div>`
       : ""
   }`,
    { size: "lg" },
  );
  renderFiles($("[data-ifiles]", m), "contratos/" + id, {
    canUpload: lvl("inspecciones") >= 2,
  });
  const b = $("[data-ilinkgo]", m);
  if (b)
    b.onclick = async () => {
      const cid = $("[data-ilink]", m).value;
      if (!cid) return toast(T("Elige el contrato", "Pick a contract"), 1);
      const cr = (S.cache.contratos || []).find((x) => x.id === cid);
      await inLink(r, cr);
      m.remove();
      render();
    };
}

export { inForm, inLink, inFicha };
