import { render } from "../../app/shell.js";
import {
  isImg,
  listFiles,
  renderFiles,
  signed,
} from "../../core/attachments.js";
import {
  delRec,
  load,
  loadMotos,
  saveRec,
  staffName,
} from "../../core/data.js";
import { L, T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { can, isSuper, lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  $$,
  errMsg,
  esc,
  fd,
  fdt,
  fmtN,
  iso,
  money,
  num,
  plateH,
  plateN,
  sedeN,
  toast,
  today,
  unaVez,
} from "../../core/utils.js";
import { EST_COL } from "../../domain/constantes.js";
import {
  CTRL_COL,
  MULTA_COL,
  danoEstado,
  danoTotal,
  multaStage,
} from "../../domain/estados.js";
import { statusPill, sumL } from "../../domain/pagos.js";
import { cvFromMoto } from "../compraventa/modulo.js";
import { gastoShare } from "../gastos/reparto-motos.js";
import { invConsumeForMoto } from "../inventario/consumo-motos.js";
import { canEditLocked, invLoad, invProd } from "../inventario/datos.js";
import { invProductDetail } from "../inventario/detalle.js";
import { invMvEdit } from "../inventario/edicion-consumos.js";
import { MOTO_LBL, expPill, motoCompleteness } from "./vista.js";
import { kvHtml, showDetail } from "../../ui/detail.js";
import { openForm } from "../../ui/form.js";
import { closeDrawer, confirmBox, drawer } from "../../ui/modal.js";

async function motoHistory(placa) {
  const out = [];
  const P = plateN(placa);
  const q = async (m) => {
    if (lvl(m) < 1) return [];
    const { data, error } = await SB.from("records")
      .select("*")
      .eq("module", m)
      .eq("ref", P);
    if (error)
      toast(
        T(
          "La hoja de vida está incompleta; ciérrala y vuelve a abrirla: ",
          "The service record is incomplete; close and reopen it: ",
        ) + errMsg(error),
        1,
      );
    return data || [];
  };
  const [g, hv, tl, ct, mu, da] = await Promise.all([
    q("gastos"),
    q("hv"),
    q("taller"),
    q("control"),
    q("multas"),
    q("danos"),
  ]);
  for (const r of hv) {
    const d = r.data;
    out.push({
      fecha: d.fecha || "",
      tipo: "hv",
      t: d.tipo || T("Servicio", "Service"),
      desc: [d.desc, d.repDesc, d.otrosDesc].filter(Boolean).join(" · "),
      prov: d.prov,
      fac: d.factura,
      valor:
        num(d.conIva) || num(d.precio) + num(d.repPrecio) + num(d.otrosPrecio),
      km: d.km,
      obs: d.obs,
      rec: r,
      mod: "hv",
    });
  }
  if (lvl("gastos") >= 1) {
    const allG = await load("gastos");
    for (const r of allG) {
      const d = r.data;
      if (d.multi === "Sí" && (d.reparto || []).some((x) => x.placa === P)) {
        const sh = gastoShare(d, P);
        out.push({
          fecha: d.fecha,
          tipo: "gasto",
          t: tr(d.tipo) + " · " + T("compartido", "shared"),
          desc: [
            d.referencia,
            (d.items || []).map((i) => i.desc).join(", "),
            `${T("Repartido entre", "Split among")} ${d.reparto.length} ${T("motos; total de la factura", "bikes; invoice total")} ${money(d.conIva)}`,
          ]
            .filter(Boolean)
            .join(" · "),
          prov: d.proveedor,
          fac: d.nfactura,
          valor: sh,
          obs: d.obs,
          rec: r,
          mod: "gastos",
          cobro: tr(d.tipoCobro || ""),
          taller: d.taller,
        });
      }
    }
  }
  for (const r of g) {
    const d = r.data;
    if (d.src === "excel" && hv.length) continue;
    out.push({
      fecha: d.fecha,
      tipo: "gasto",
      t: tr(d.tipo),
      desc: [d.referencia, (d.items || []).map((i) => i.desc).join(", ")]
        .filter(Boolean)
        .join(" · "),
      prov: d.proveedor,
      fac: d.nfactura,
      valor: num(d.conIva),
      km: d.km,
      obs: d.obs,
      rec: r,
      mod: "gastos",
      cobro: tr(d.tipoCobro || ""),
      taller: d.taller,
      gparts: (d.inv || []).filter((x) => x.consumoMv),
    });
  }
  for (const r of tl) {
    const d = r.data;
    out.push({
      fecha: d.fecha,
      tipo: "taller",
      t: T("Taller interno", "Internal shop") + " · " + tr(d.tipo),
      desc: d.labor,
      prov: staffName(r.created_by),
      valor: sumL(d.externos),
      km: d.km,
      parts: d.repuestos || [],
      rec: r,
      mod: "taller",
      hora: (d.hIni || "") + (d.hFin ? "–" + d.hFin : ""),
    });
  }
  // Consumos directos del inventario (sección Inventario u hoja de vida) con esta placa
  let mvs = [];
  try {
    const { data: mvd } = await SB.from("movements")
      .select("*")
      .eq("type", "consumo")
      .eq("data->>plate", P)
      .order("at", { ascending: false });
    mvs = (mvd || []).filter((m) => !m.void);
  } catch (_) {}
  const tallerMv = new Set();
  for (const r of tl)
    for (const p of r.data.repuestos || []) if (p.mv) tallerMv.add(p.mv);
  const compraMv = new Set();
  for (const r of g)
    for (const x of r.data.inv || [])
      if (x.consumoMv) compraMv.add(x.consumoMv);
  const snap = {};
  const ids = mvs.map((m) => m.id).concat([...tallerMv]);
  if (ids.length && can("viewCost")) {
    try {
      const { data: sp } = await SB.from("records")
        .select("ref,data")
        .eq("module", "consumo_priv")
        .in("ref", ids);
      for (const x of sp || []) snap[x.ref] = x.data;
    } catch (_) {}
  }
  if (mvs.length || tallerMv.size) await invLoad();
  for (const m of mvs) {
    if (
      tallerMv.has(m.id) ||
      compraMv.has(m.id) ||
      (m.data || {}).source === "taller"
    )
      continue;
    const d = m.data || {};
    const pr = invProd(m.product_id);
    const sc = snap[m.id];
    const val = can("viewCost")
      ? sc && sc.total != null
        ? num(sc.total)
        : S.inv.cost[m.product_id] != null
          ? S.inv.cost[m.product_id] * num(m.qty)
          : 0
      : 0;
    const mAt = m.at || m.created_at || new Date().toISOString();
    const regD = iso(new Date(mAt));
    out.push({
      fecha: d.fecha || regD,
      regNote:
        d.fecha && d.fecha !== regD
          ? T("registrado el ", "recorded on ") + fd(regD)
          : "",
      tipo: "inv",
      t: T("Repuesto del inventario", "Inventory part"),
      desc: `${pr ? pr.desc : m.product_id} × ${fmtN(m.qty)}${d.note ? " · " + d.note : ""}`,
      prov: staffName(m.staff_email),
      valor: val,
      km: d.km,
      rec: { id: m.id },
      mod: "inv",
      pid: m.product_id,
      src: d.source,
      gastoId: d.gastoId,
      hora: d.fecha ? "" : fdt(mAt).slice(11),
      sede: m.loc,
    });
  }
  for (const r of tl)
    for (const p of r.data.repuestos || []) {
      if (p.mv && snap[p.mv] && snap[p.mv].total != null)
        p._cost = num(snap[p.mv].total);
    }
  for (const r of ct) {
    const d = r.data;
    out.push({
      fecha: d.fRegistro,
      tipo: "control",
      t: T("Atención", "Service ticket") + " · " + tr(d.motivo),
      desc: d.detalle,
      prov:
        d.interno === "Sí" ? T("Taller interno", "Internal shop") : d.taller,
      valor: 0,
      estado: d.estado,
      rec: r,
      mod: "control",
    });
  }
  return {
    items: out.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))),
    multas: mu,
    danos: da,
  };
}

/* Kilometraje de la moto: valor actual, de dónde salió y su historial (lo alimentan Reservas y Contratos al recibir la moto) */
function motoKmHtml(d) {
  const H = (Array.isArray(d.kmHist) ? d.kmHist : []).slice().reverse();
  const km = num(d.km);
  let prev = null;
  const rows = H.slice(0, 20)
    .map((x, i) => {
      const nx = H.slice(i + 1).find((y) => y.aplicado !== false);
      const dif = x.aplicado !== false && nx ? num(x.km) - num(nx.km) : null;
      return `<tr${x.aplicado === false ? ' style="opacity:.7"' : ""}><td class="nw">${fd(x.fecha)}</td><td class="num nw"><b>${fmtN(num(x.km))}</b></td><td class="num nw">${dif != null ? (dif >= 0 ? "+" : "") + fmtN(dif) : "—"}</td><td>${esc(x.fuente || "")}${x.aplicado === false ? `<div class="small r">${T("No reemplazó el actual: era menor", "Not applied: lower than current")} (${fmtN(num(x.anterior))})</div>` : ""}</td><td class="small">${esc(x.nota || "")}</td><td class="small muted">${esc(x.por ? staffName(x.por) : "")}</td></tr>`;
    })
    .join("");
  return `<div class="sec" style="margin-bottom:14px"><h3>${T("Kilometraje", "Mileage")}</h3><div style="display:flex;gap:18px;flex-wrap:wrap;align-items:baseline"><div style="font:800 30px var(--fd)">${km ? fmtN(km) + " km" : "—"}</div><div class="small muted">${d.kmFecha ? T("Actualizado el ", "Updated ") + fd(d.kmFecha) : km ? T("Registrado en la ficha de la moto", "Recorded in the bike profile") : T("Aún sin kilometraje", "No mileage yet")}${d.kmFuente ? " · " + esc(d.kmFuente) : ""}</div></div>
   <div class="small muted" style="margin:6px 0 10px">${T("Se actualiza solo cada vez que la moto se recibe en Reservas (al finalizar) o en Contratos (salida, regreso o cambio de moto).", "Updates automatically on every return in Bookings or Contracts.")}</div>
   ${rows ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${T("Fecha", "Date")}</th><th class="num">Km</th><th class="num">${T("Recorrido", "Driven")}</th><th>${T("Origen", "Source")}</th><th>${T("Detalle", "Detail")}</th><th>${T("Registró", "By")}</th></tr></thead><tbody>${rows}</tbody></table></div>` : ""}</div>`;
}

async function motoProfile(rec) {
  if (!rec) return;
  const d = rec.data;
  let priv = {};
  if (lvl("motos_priv") >= 1) {
    const { data: pr } = await SB.from("records")
      .select("data")
      .eq("module", "motos_priv")
      .eq("ref", rec.id)
      .maybeSingle();
    if (pr) priv = pr.data;
  }
  const files = await listFiles("motos/" + rec.id);
  const comp = motoCompleteness(d, files);
  const yr = new Date().getFullYear();
  const b = document.createElement("div");
  const photo = files.find((f) => isImg(f.name));
  b.innerHTML = `<div class="mhero"><div class="ph" data-ph>${photo ? "" : ic("bike", 34)}</div><div style="flex:1;min-width:200px"><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${plateH(d.placa)} ${statusPill(d.estado, EST_COL)} <span class="pill">${esc(sedeN(rec.sede))}</span>${d.estado === "En venta" ? `<span class="pill dark">${T("En compraventa", "Listed for sale")}</span>` : ""}</div>
   <h2 style="margin-top:6px">${esc(d.marca || "")} ${esc(d.modelo || "")}</h2><div class="muted small">${esc([d.anio, d.color, d.cc ? d.cc + " cc" : "", d.km ? fmtN(d.km) + " km" : ""].filter(Boolean).join(" · "))}</div></div>
   <div style="min-width:180px"><div class="small muted">${T("Perfil completo", "Profile complete")}</div><div style="font:700 28px var(--fd)" class="${comp.pct >= 100 ? "" : "r"}">${comp.pct}%</div><div class="bar ${comp.pct >= 100 ? "ok" : ""}"><i style="width:${comp.pct}%"></i></div></div></div>
   ${comp.pct < 100 ? `<div class="notice" style="margin-top:12px">${ic("info")}<div><b>${T("Para quedar al 100% falta:", "To reach 100% it still needs:")}</b> ${[...comp.missing.map((k) => L(MOTO_LBL[k])), !comp.hasPhoto ? T("foto de la moto", "a photo") : "", !comp.hasDoc ? T("documento (tarjeta de propiedad / SOAT)", "a document (registration / SOAT)") : ""].filter(Boolean).join(", ")}</div></div>` : `<div class="notice blue" style="margin-top:12px">${ic("check")}<div>${T("Perfil funcional al 100%.", "Profile 100% complete.")}</div></div>`}
   <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${expPill(d.soat, "SOAT")}${expPill(d.tecno, T("Tecno", "Inspection"))}${num(d.impAnio) === yr ? `<span class="pill green">${T("Impuesto", "Tax")} ${yr} ✓</span>` : expPill(d.impVence, T("Impuesto", "Tax"))}${d.seguroTipo ? `<span class="pill">${esc(tr(d.seguroTipo))}${d.seguroVence ? " · " + fd(d.seguroVence) : ""}</span>` : ""}</div>
   <div class="tabs" style="margin-top:16px"><button class="on" data-t="hist">${T("Hoja de vida", "Service record")}</button><button data-t="info">${T("Datos", "Details")}</button><button data-t="docs">${T("Documentos y fotos", "Documents & photos")}</button><button data-t="notes">${T("Notas", "Notes")} ${(d.notas || []).length ? "(" + d.notas.length + ")" : ""}</button></div><div data-body></div>`;
  const acts = `${lvl("motos") >= 2 ? `<button class="btn sm" data-edit>${ic("edit", 15)} ${T("Editar", "Edit")}</button>` : ""}${lvl("gastos") >= 2 ? `<button class="btn sm" data-gasto title="${T("Registrar gasto", "Add expense")}">${ic("cash", 15)}</button>` : ""}${isSuper() ? `<button class="btn sm danger" data-del>${ic("trash", 15)}</button>` : ""}`;
  const dr = drawer(esc(d.placa), b, acts);
  if (photo)
    signed("motos/" + rec.id + "/" + photo.name).then((u) => {
      if (u) $("[data-ph]", b).style.backgroundImage = `url("${u}")`;
    });
  const body = $("[data-body]", b);
  const show = async (t) => {
    $$("[data-t]", b).forEach((x) =>
      x.classList.toggle("on", x.dataset.t === t),
    );
    if (t === "info") {
      const f = MODS.motos.fields.filter(
        (f) => !f.priv || lvl("motos_priv") >= 1,
      );
      body.innerHTML =
        motoKmHtml(d) +
        kvHtml(MODS.motos, Object.assign({}, d, priv), f) +
        (lvl("compraventa") >= 2
          ? `<div class="sec"><button class="btn" data-venta>${ic("tag", 16)} ${d.estado === "En venta" ? T("Ver en compraventa", "Open in dealership") : T("Publicar en compraventa", "List for sale")}</button></div>`
          : "");
      const vb = $("[data-venta]", body);
      if (vb) vb.onclick = () => ventaForm(rec);
      return;
    }
    if (t === "docs") {
      body.innerHTML = `<p class="small muted">${T("Sube la tarjeta de propiedad, SOAT, técnico-mecánica, fotos de la moto, facturas y cualquier soporte.", "Upload registration, SOAT, inspection, bike photos, invoices and any supporting document.")}</p><div data-files></div>`;
      renderFiles($("[data-files]", body), "motos/" + rec.id, {
        canUpload: lvl("motos") >= 2,
      });
      return;
    }
    if (t === "notes") {
      const notes = d.notas || [];
      body.innerHTML = `${lvl("motos") >= 2 ? `<div style="margin-bottom:10px"><textarea data-nt placeholder="${T("Escribe una nota…", "Write a note…")}" style="width:100%;min-height:70px;border:1px solid var(--g3);border-radius:6px;padding:8px"></textarea><button class="btn dark sm" data-addn style="margin-top:6px">${T("Agregar nota", "Add note")}</button></div>` : ""}<div class="tl">${
        notes
          .slice()
          .reverse()
          .map(
            (n) =>
              `<div class="ti"><div class="h"><b>${esc(staffName(n.by))}</b><span class="small muted">${fdt(n.at)}</span></div><div style="white-space:pre-wrap">${esc(n.t)}</div></div>`,
          )
          .join("") || `<p class="muted">${T("Sin notas.", "No notes.")}</p>`
      }</div>`;
      const ab = $("[data-addn]", body);
      if (ab)
        ab.onclick = unaVez(async () => {
          const t2 = $("[data-nt]", body).value.trim();
          if (!t2) return;
          d.notas = (d.notas || []).concat({
            t: t2,
            by: S.me.email,
            at: new Date().toISOString(),
          });
          try {
            const nr = await saveRec("motos", rec, d, rec.sede, rec.ref);
            rec.data = nr.data;
            show("notes");
          } catch (e) {
            toast(errMsg(e), 1);
          }
        });
      return;
    }
    body.innerHTML = '<div class="spin"></div>';
    const H = await motoHistory(d.placa);
    let costPart = 0;
    const pCost = (p) =>
      p._cost != null ? p._cost : num(S.inv.cost[p.prod]) * num(p.qty);
    if (can("viewCost")) {
      await invLoad();
      for (const it of H.items)
        for (const p of it.parts || []) costPart += pCost(p);
    } else if (H.items.some((i) => (i.parts || []).length)) await invLoad();
    const totalG = H.items.reduce((s, x) => s + num(x.valor), 0) + costPart;
    const multasP = H.multas.filter((m) => multaStage(m.data) !== "Cerrada");
    const danosP = H.danos.filter((x) => danoEstado(x.data) !== "Pagado");
    let h = `<div class="grid g3"><div class="card kpi"><div class="l">${T("Total invertido en la moto", "Total spent on this bike")}</div><div class="v">${money(totalG)}</div>${costPart ? `<div class="s">${T("incluye repuestos de inventario", "incl. inventory parts")} ${money(costPart)}</div>` : ""}</div><div class="card kpi ${multasP.length ? "hot" : ""}"><div class="l">${T("Fotomultas pendientes", "Pending fines")}</div><div class="v">${multasP.length}</div></div><div class="card kpi ${danosP.length ? "hot" : ""}"><div class="l">${T("Daños con saldo", "Damages with balance")}</div><div class="v">${danosP.length}</div></div></div>`;
    h += `<div class="sec"><h3>${T("Historial de servicios, gastos y atenciones", "Service, expense & ticket history")}<span class="sp"></span>${can("consume") ? `<button class="btn sm dark" data-inv>${ic("wrench", 14)} ${T("Repuesto del inventario", "Inventory part")}</button>` : ""}${lvl("gastos") >= 2 ? `<button class="btn sm" data-g2>${ic("plus", 14)} ${T("Gasto", "Expense")}</button>` : ""}${lvl("motos") >= 2 ? `<button class="btn sm" data-hv>${ic("plus", 14)} ${T("Registro manual", "Manual entry")}</button>` : ""}</h3>`;
    if (!H.items.length)
      h += `<p class="muted">${T("Aún no hay registros para esta moto. Los gastos con esta placa, los servicios del taller interno y las atenciones aparecen aquí automáticamente.", "No records yet. Expenses with this plate, internal shop services and tickets show up here automatically.")}</p>`;
    else {
      h += '<div class="tl">';
      for (const it of H.items) {
        h += `<div class="ti ${it.tipo === "taller" || it.tipo === "inv" ? "dark" : it.tipo === "control" ? "" : "red"}" data-hid="${it.rec.id}" style="cursor:pointer"><div class="h"><b>${esc(it.t)}</b><span class="small muted">${fd(it.fecha)}${it.hora ? " · " + esc(it.hora) : ""}</span>${it.valor ? `<span class="pill">${money(it.valor)}</span>` : ""}${it.estado ? statusPill(it.estado, CTRL_COL) : ""}</div><div class="small">${esc(it.desc || "")}</div><div class="small muted">${esc([it.prov, it.regNote, it.taller, it.cobro, it.fac ? T("Fact. ", "Inv. ") + it.fac : "", it.km ? fmtN(it.km) + " km" : "", it.obs].filter(Boolean).join(" · "))}</div>${(it.gparts || []).length ? `<div class="small" style="margin-top:3px">${it.gparts.map((p) => `📦 ${esc(p.desc || p.prod)} × ${fmtN(p.qty)}${can("viewCost") && num(p.costo) ? ` · ${money(num(p.costo) * num(p.qty || 1))} ${T("(comprado en esta factura, incluido en su valor)", "(bought on this invoice, included in its amount)")}` : ""} · ${T("descontado del inventario general", "deducted from general inventory")}`).join("<br>")}</div>` : ""}${(it.parts || []).length ? `<div class="small" style="margin-top:3px">${it.parts.map((p) => `🔧 ${esc(p.desc || invProd(p.prod)?.desc || p.prod)} × ${p.qty}${can("viewCost") && (p._cost != null || S.inv.cost[p.prod] != null) ? " · " + money(pCost(p)) : ""}`).join("<br>")}</div>` : ""}</div>`;
      }
      h += "</div>";
    }
    h += "</div>";
    if (H.multas.length)
      h += `<div class="sec"><h3>${T("Fotomultas", "Traffic fines")}</h3>${H.multas.map((m) => `<div class="small" style="padding:4px 0">${fd(m.data.fMulta)} · ${esc(m.data.numero || "")} · ${money(m.data.valorReal)} · ${statusPill(multaStage(m.data), MULTA_COL)}</div>`).join("")}</div>`;
    if (H.danos.length)
      h += `<div class="sec"><h3>${T("Daños", "Damages")}</h3>${H.danos.map((x) => `<div class="small" style="padding:4px 0">${fd(x.data.fecha)} · ${esc(x.data.responsable)} · ${T("Saldo", "Balance")} ${money(Math.max(0, danoTotal(x.data) - sumL(x.data.pagos)))}</div>`).join("")}</div>`;
    body.innerHTML = h;
    body.onclick = async (e) => {
      const it = e.target.closest("[data-hid]");
      if (it) {
        const H2 = H.items.find((x) => x.rec.id === it.dataset.hid);
        if (H2 && H2.mod === "inv") {
          if (canEditLocked()) {
            if (H2.src === "gasto_consumo" && H2.gastoId) {
              const g = (await load("gastos")).find((x) => x.id === H2.gastoId);
              if (g) {
                closeDrawer();
                openForm("gastos", g, {
                  onSaved: () => motoProfile(rec),
                });
                return;
              }
            }
            invMvEdit(H2.rec.id, rec);
            return;
          }
          const pr = invProd(H2.pid);
          if (pr) invProductDetail(pr, () => {});
          return;
        }
        if (H2 && MODS[H2.mod]) {
          S._afterDrawer = null;
          showDetail(H2.mod, H2.rec);
        }
        return;
      }
      if (e.target.closest("[data-inv]")) {
        invConsumeForMoto(rec);
        return;
      }
      if (e.target.closest("[data-g2]")) {
        closeDrawer();
        openForm("gastos", null, {
          preset: { placa: d.placa },
          sede: rec.sede,
          onSaved: () => motoProfile(rec),
        });
      }
      if (e.target.closest("[data-hv]")) {
        closeDrawer();
        openForm("hv", null, {
          preset: { placa: d.placa },
          onSaved: () => motoProfile(rec),
        });
      }
    };
  };
  b.addEventListener("click", (e) => {
    const t = e.target.closest("[data-t]");
    if (t) show(t.dataset.t);
  });
  show("hist");
  const eb = $("[data-edit]", dr);
  if (eb)
    eb.onclick = () => {
      closeDrawer();
      openForm("motos", rec, {
        onSaved: (r) => {
          render();
          motoProfile(r);
        },
      });
    };
  const gb = $("[data-gasto]", dr);
  if (gb)
    gb.onclick = () => {
      closeDrawer();
      openForm("gastos", null, {
        preset: { placa: d.placa },
        sede: rec.sede,
        onSaved: () => motoProfile(rec),
      });
    };
  const db = $("[data-del]", dr);
  if (db)
    db.onclick = unaVez(async () => {
      if (
        !(await confirmBox(
          T(
            "¿Eliminar esta moto del inventario? Su historial vinculado no se borra.",
            "Delete this motorcycle? Linked history is kept.",
          ),
        ))
      )
        return;
      await delRec("motos", rec.id);
      await loadMotos(true);
      closeDrawer();
      render();
    });
}

function kvVenta(v) {
  return `<div class="kv"><div><label>${T("Precio de venta", "Sale price")}</label><span>${money(v.precio)}</span></div><div><label>${T("Descuento máximo", "Max discount")}</label><span>${money(v.descMax)}</span></div><div><label>${T("Estado", "Status")}</label><span>${esc(tr(v.estado || "Disponible"))}</span></div><div><label>${T("Aprobada", "Approved")}</label><span>${fd(v.fecha)}</span></div>${v.comprador ? `<div><label>${T("Comprador", "Buyer")}</label><span>${esc(v.comprador)}</span></div><div><label>${T("Valor final", "Final price")}</label><span>${money(v.valorFinal)}</span></div>` : ""}</div>`;
}

function ventaForm(rec) {
  cvFromMoto(rec);
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installMotosHojaDeVida() {
  MODS.hv = {
    one: ["Registro de hoja de vida", "Service record entry"],
    sede: false,
    needMotos: true,
    ref: (d) => d.placa,
    fields: [
      {
        k: "placa",
        l: ["Placa", "Plate"],
        t: "placa",
        req: 1,
        w: 1,
        all: 1,
      },
      { k: "fecha", l: ["Fecha", "Date"], t: "date", def: today, w: 1 },
      { k: "tipo", l: ["Tipo de servicio", "Service type"], req: 1, w: 2 },
      { k: "desc", l: ["Descripción", "Description"], w: 2 },
      { k: "precio", l: ["Precio servicio", "Service price"], t: "money" },
      { k: "prov", l: ["Responsable / proveedor", "Provider"], w: 2 },
      { k: "repDesc", l: ["Repuestos", "Parts"], w: 2 },
      {
        k: "repPrecio",
        l: ["Precio repuestos", "Parts price"],
        t: "money",
      },
      { k: "otrosDesc", l: ["Otros", "Other"], w: 2 },
      { k: "otrosPrecio", l: ["Precio otros", "Other price"], t: "money" },
      { k: "factura", l: ["N.º factura", "Invoice"], w: 2 },
      { k: "conIva", l: ["Valor con IVA", "Total incl. VAT"], t: "money" },
      { k: "sinIva", l: ["Valor sin IVA", "Pre-VAT"], t: "money" },
      { k: "km", l: ["Kilometraje", "Mileage"], t: "num" },
      {
        k: "fEntrega",
        l: ["Fecha entrega moto", "Returned on"],
        t: "date",
      },
      { k: "obs", l: ["Observaciones", "Notes"], t: "textarea", w: 6 },
    ],
  };
}

export {
  motoHistory,
  motoKmHtml,
  motoProfile,
  kvVenta,
  ventaForm,
  installMotosHojaDeVida,
};
