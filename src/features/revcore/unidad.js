import { render } from "../../app/shell.js";
import { renderFiles } from "../../core/attachments.js";
import { delRec, staffName } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  diffD,
  errMsg,
  esc,
  fd,
  fmtN,
  mIn,
  money,
  num,
  sedeN,
  toast,
  today,
} from "../../core/utils.js";
import { statusPill } from "../../domain/pagos.js";
import {
  RC_COL,
  canCost,
  rcArt,
  rcCost,
  rcHist,
  rcLoad,
  rcPrompt,
  rcSaveUnit,
  rcUnits,
  rcUtil,
  rcValor,
} from "./datos.js";
import { rcReceipt, rcSell } from "./recepcion-y-venta.js";
import { rcLoc, rcTransfer } from "./traslados.js";
import { closeDrawer, confirmBox, drawer } from "../../ui/modal.js";

async function rcUnit(id) {
  await rcLoad();
  const u = rcUnits().find((x) => x.id === id);
  if (!u) return;
  const d = u.data,
    a = rcArt(u.ref) || { data: {} },
    v = d.venta,
    can2 = lvl("revcore") >= 2,
    cc = canCost();
  const b = document.createElement("div");
  b.innerHTML = `<div class="mhero" style="margin-bottom:12px"><span class="plate" style="background:#fff">${esc(d.serial)}</span>${statusPill(d.estado, RC_COL)}<b>${esc(a.data.nombre || "")}</b></div>${d.notas ? `<div class="notice">${ic("info")}<div>${esc(d.notas)}</div></div>` : ""}
  <div class="kv"><div><label>${T("Artículo", "Item")}</label><span>${esc(a.data.nombre || "")}</span></div><div><label>SKU</label><span>${esc(a.data.sku || "—")}</span></div><div><label>${T("Serial / código", "Serial / code")}</label><span>${esc(d.serial)}${d.sinSerial ? ` <span class="pill">${T("código interno", "internal code")}</span>` : ""}</span></div><div><label>${T("Clave", "Key")}</label><span>${esc(d.clave || "—")}</span></div><div><label>${T("Sede", "Location")}</label><span><b>${esc(sedeN(rcLoc(u)))}</b></span></div><div><label>${T("Ingreso", "Received")}</label><span>${fd(d.fIngreso) || "—"}</span></div><div><label>${T("Proveedor / factura", "Supplier / invoice")}</label><span>${esc([d.proveedor, d.factura].filter(Boolean).join(" · ") || "—")}</span></div>${cc ? `<div><label>${T("Costo", "Cost")}</label><span>${money(rcCost(u))}</span></div>` : ""}${d.reservaPara ? `<div><label>${T("Reservada para", "Reserved for")}</label><span>${esc(d.reservaPara)}</span></div>` : ""}</div>
  ${v ? `<div class="sec"><h3>${T("Venta", "Sale")}</h3><div class="kv"><div><label>${T("Cliente", "Customer")}</label><span>${esc(v.cliente)}</span></div><div><label>${T("Cédula", "ID")}</label><span>${esc(v.doc || "—")}</span></div><div><label>${T("Celular", "Phone")}</label><span>${esc(v.tel || "—")}</span></div><div><label>${T("Correo", "Email")}</label><span>${esc(v.correo || "—")}</span></div>${v.ciudad || v.dir ? `<div style="grid-column:1/-1"><label>${T("Envío a", "Ship to")}</label><span>${esc([v.dir, v.ciudad].filter(Boolean).join(", "))}</span></div>` : ""}<div><label>${T("Moto del cliente", "Customer bike")}</label><span>${esc(v.moto || "—")}</span></div>${v.ventaId ? `<div><label>${T("Venta N.º", "Sale no.")}</label><span>${esc(v.ventaId)}${v.grupo && v.grupo.n > 1 ? ` · ${v.grupo.n} ${T("artículos", "items")}` : ""}${v.grupo && v.grupo.promo ? ` <span class="pill dark">${T("Promoción", "Promo")}${v.grupo.promoNombre ? " " + esc(v.grupo.promoNombre) : ""}</span>` : ""}</span></div>` : ""}<div><label>${T("Fecha", "Date")}</label><span>${fd(v.fecha)}</span></div><div><label>${T("Precio de lista", "List price")}</label><span>${money(v.precio)}</span></div><div><label>${T("Valor de venta", "Sale price")}</label><span>${money(rcValor(v))}${num(v.desc) ? ` (−${fmtN(v.desc)}%)` : ""}</span></div>${num(v.envio) ? `<div><label>${T("Envío cobrado", "Shipping charged")}</label><span>${money(v.envio)}</span></div>` : ""}${num(v.envioCosto) ? `<div><label>${T("Envío asumido", "Our shipping")}</label><span>${money(v.envioCosto)}</span></div>` : ""}${cc ? `<div><label>${T("Utilidad", "Profit")}</label><span class="${rcUtil(u) < 0 ? "r" : ""}">${money(rcUtil(u))}</span></div>` : ""}${v.pago ? `<div><label>${T("Pago", "Payment")}</label><span>${esc(v.pago)}</span></div>` : ""}${v.vendedor ? `<div><label>${T("Vendedor", "Seller")}</label><span>${esc(staffName(v.vendedor))}</span></div>` : ""}${v.garantia ? `<div><label>${T("Garantía hasta", "Warranty until")}</label><span>${fd(v.garantia)} ${diffD(today(), v.garantia) >= 0 ? `<span class="pill green">${T("vigente", "active")}</span>` : `<span class="pill">${T("vencida", "expired")}</span>`}</span></div>` : ""}${v.factura ? `<div><label>${T("Factura", "Invoice")}</label><span>${esc(v.factura)}</span></div>` : ""}${v.nota ? `<div style="grid-column:1/-1"><label>${T("Notas", "Notes")}</label><span>${esc(v.nota)}</span></div>` : ""}${v.autorizacion ? `<div style="grid-column:1/-1"><label>${T("Descuento especial autorizado", "Special discount authorized")}</label><span>${fmtN(v.autorizacion.ds)}% (${T("máx. recomendado", "rec. max")} ${fmtN(v.autorizacion.max)}%) · ${T("autorizó", "by")} ${esc(v.autorizacion.por)}${v.autorizacion.motivo ? " · " + esc(v.autorizacion.motivo) : ""}</span></div>` : ""}</div></div>` : ""}
  ${(d.ventasAnteriores || []).length ? `<div class="sec"><h3>${T("Ventas anteriores (devueltas)", "Previous sales (returned)")}</h3>${d.ventasAnteriores.map((x) => `<div class="small">${fd(x.fecha)} · ${esc(x.cliente)} · ${money(rcValor(x))}${x.devolucion ? ` · ${T("devuelta el", "returned on")} ${fd(x.devolucion.fecha)}: ${esc(x.devolucion.motivo || "")}` : ""}</div>`).join("")}</div>` : ""}
  <div class="sec"><h3>${T("Trazabilidad", "Traceability")}</h3><div class="tl">${
    (d.hist || [])
      .slice()
      .reverse()
      .map(
        (x) =>
          `<div class="ti ${x.ev === "Venta" ? "dark" : /Devol|baja/.test(x.ev) ? "red" : ""}"><div class="h"><b>${esc(tr(x.ev))}</b><span class="small muted">${x.f ? fd(x.f) : ""}${x.por ? " · " + esc(staffName(x.por)) : ""}</span></div><div class="small">${esc(x.det || "")}</div></div>`,
      )
      .join("") || `<p class="muted small">—</p>`
  }</div></div>
  <div class="sec"><h3>${ic("file")} ${T("Adjuntos (factura de venta, fotos de instalación, garantía)", "Attachments (invoice, install photos, warranty)")}</h3><div data-files></div></div>`;
  const acts =
    (v
      ? `<button class="btn sm" data-a="rcp">${ic("ticket", 14)} ${T("Comprobante", "Receipt")}</button>`
      : "") +
    (can2 && d.estado === "Vendido" && v
      ? `<button class="btn sm" data-a="editv">${ic("edit", 14)} ${T("Editar venta", "Edit sale")}</button>`
      : "") +
    (can2
      ? `${["Disponible", "Reservada", "Devuelto"].includes(d.estado) ? `<button class="btn sm dark" data-a="sell">${ic("tag", 14)} ${T("Vender", "Sell")}</button>` : ""}<select class="inp" data-act style="padding:5px 8px"><option value="">${T("Más acciones…", "More actions…")}</option>${["Disponible", "Reservada", "Devuelto"].includes(d.estado) ? `<option value="tras">${T("Trasladar a", "Transfer to")} ${rcLoc(u) === "MED" ? "Bogotá" : "Medellín"}</option>` : ""}${d.estado === "Disponible" ? `<option value="res">${T("Reservar para un cliente", "Reserve for a customer")}</option>` : ""}${d.estado !== "Vendido" && d.estado !== "Uso interno" ? `<option value="int">${T("Marcar uso interno", "Mark internal use")}</option>` : ""}${d.estado === "Vendido" ? `<option value="gar">${T("Registrar garantía", "Log warranty claim")}</option><option value="dev">${T("Registrar devolución", "Log return")}</option><option value="editv">${T("Editar venta", "Edit sale")}</option>` : ""}${["Reservada", "Uso interno", "Garantía", "Devuelto", "Dado de baja"].includes(d.estado) ? `<option value="disp">${T("Volver a disponible", "Back to available")}</option>` : ""}${d.estado !== "Dado de baja" && d.estado !== "Vendido" ? `<option value="baja">${T("Dar de baja", "Write off")}</option>` : ""}<option value="nota">${T("Agregar nota a la trazabilidad", "Add traceability note")}</option>${isSuper() ? `<option value="edit">${T("Editar serial / clave / costo", "Edit serial / key / cost")}</option><option value="del">${T("Eliminar unidad", "Delete unit")}</option>` : ""}</select>`
      : "");
  const dr = drawer(esc(d.serial), b, acts);
  renderFiles($("[data-files]", b), "revcore/" + u.id, {
    canUpload: can2,
  });
  const done = async (nd, msg) => {
    try {
      await rcSaveUnit(u, nd);
      toast(msg || T("Guardado", "Saved"));
      closeDrawer();
      render();
      rcUnit(u.id);
    } catch (err) {
      toast(errMsg(err), 1);
    }
  };
  const rp = $('[data-a="rcp"]', dr);
  if (rp) rp.onclick = () => rcReceipt(v.ventaId || u.id);
  const sb = $('[data-a="sell"]', dr);
  if (sb)
    sb.onclick = () => {
      closeDrawer();
      rcSell(u.id);
    };
  const evb = $('[data-a="editv"]', dr);
  if (evb)
    evb.onclick = () => {
      closeDrawer();
      rcSell(u.id);
    };
  const sel = $("[data-act]", dr);
  if (sel)
    sel.onchange = async () => {
      const a2 = sel.value;
      sel.value = "";
      if (a2 === "tras") {
        closeDrawer();
        return rcTransfer(u.ref, rcLoc(u), [u.id]);
      }
      if (a2 === "res") {
        const r = await rcPrompt(T("Reservar unidad", "Reserve unit"), [
          { k: "c", l: T("Cliente", "Customer") },
          {
            k: "n",
            l: T(
              "Nota (anticipo, fecha de entrega…)",
              "Note (deposit, delivery date…)",
            ),
          },
        ]);
        if (!r || !r.c) return;
        let nd = Object.assign({}, d, {
          estado: "Reservada",
          reservaPara: r.c,
        });
        nd = rcHist(nd, "Reservada", [r.c, r.n].filter(Boolean).join(" · "));
        return done(nd);
      }
      if (a2 === "int") {
        const r = await rcPrompt(T("Uso interno", "Internal use"), [
          {
            k: "n",
            l: T("¿Para qué / en qué moto?", "What for / which bike?"),
          },
        ]);
        if (!r) return;
        let nd = Object.assign({}, d, { estado: "Uso interno" });
        nd = rcHist(nd, "Uso interno", r.n);
        return done(nd);
      }
      if (a2 === "gar") {
        const r = await rcPrompt(T("Garantía", "Warranty claim"), [
          {
            k: "n",
            l: T("Falla reportada y gestión", "Reported issue and handling"),
            t: "textarea",
          },
        ]);
        if (!r) return;
        let nd = Object.assign({}, d, { estado: "Garantía" });
        nd = rcHist(nd, "Garantía", r.n);
        return done(nd);
      }
      if (a2 === "dev") {
        const r = await rcPrompt(
          T("Devolución", "Return"),
          [
            { k: "f", l: T("Fecha", "Date"), t: "date", v: today() },
            { k: "m", l: T("Motivo", "Reason"), t: "textarea" },
            {
              k: "v",
              l: T("Valor devuelto al cliente", "Amount refunded"),
              t: "money",
            },
          ],
          T("Registrar devolución", "Log return"),
        );
        if (!r) return;
        const prevV = Object.assign({}, d.venta, {
          devolucion: { fecha: r.f, motivo: r.m, valor: r.v },
        });
        let nd = Object.assign({}, d, {
          estado: "Devuelto",
          ventasAnteriores: (d.ventasAnteriores || []).concat(prevV),
        });
        delete nd.venta;
        nd = rcHist(
          nd,
          "Devolución",
          `${prevV.cliente} · ${r.m || ""}${r.v ? " · " + T("devuelto", "refunded") + " " + money(r.v) : ""}`,
          r.f,
        );
        return done(nd);
      }
      if (a2 === "disp") {
        let nd = Object.assign({}, d, { estado: "Disponible" });
        delete nd.reservaPara;
        nd = rcHist(
          nd,
          "Disponible",
          T("Vuelve a estar disponible para la venta", "Back on sale"),
        );
        return done(nd);
      }
      if (a2 === "baja") {
        const r = await rcPrompt(T("Dar de baja", "Write off"), [
          {
            k: "n",
            l: T("Motivo (daño, pérdida…)", "Reason (damage, loss…)"),
            t: "textarea",
          },
        ]);
        if (!r) return;
        let nd = Object.assign({}, d, { estado: "Dado de baja" });
        nd = rcHist(nd, "Dado de baja", r.n);
        return done(nd);
      }
      if (a2 === "nota") {
        const r = await rcPrompt(
          T("Nota de trazabilidad", "Traceability note"),
          [{ k: "n", l: T("Nota", "Note"), t: "textarea" }],
        );
        if (!r || !r.n) return;
        return done(rcHist(Object.assign({}, d), "Nota", r.n));
      }
      if (a2 === "editv") {
        closeDrawer();
        return rcSell(u.id);
      }
      if (a2 === "edit") {
        const r = await rcPrompt(
          T("Editar unidad", "Edit unit"),
          [
            {
              k: "s",
              l: T("Serial / código", "Serial / code"),
              v: d.serial,
            },
            { k: "c", l: T("Clave", "Key"), v: d.clave || "" },
            {
              k: "p",
              l: T("Proveedor", "Supplier"),
              v: d.proveedor || "",
            },
            {
              k: "f",
              l: T("Fecha de ingreso", "Received on"),
              t: "date",
              v: d.fIngreso || "",
            },
            {
              k: "n",
              l: T("Notas", "Notes"),
              t: "textarea",
              v: d.notas || "",
            },
          ].concat(
            canCost()
              ? [
                  {
                    k: "co",
                    l: T("Costo", "Cost"),
                    t: "money",
                    v: rcCost(u) ? mIn(rcCost(u)) : "",
                  },
                ]
              : [],
          ),
        );
        if (!r) return;
        if (
          r.s.toUpperCase() !== String(d.serial).toUpperCase() &&
          rcUnits().some(
            (x) =>
              x.id !== u.id &&
              String(x.data.serial).toUpperCase() === r.s.toUpperCase(),
          )
        )
          return toast(
            T(
              "Ya existe otra unidad con ese serial",
              "Another unit has that serial",
            ),
            1,
          );
        const ch = [];
        if (r.s !== d.serial) ch.push(`serial ${d.serial} → ${r.s}`);
        if (r.c !== (d.clave || ""))
          ch.push(T("clave actualizada", "key updated"));
        let nd = Object.assign({}, d, {
          serial: r.s,
          clave: r.c,
          proveedor: r.p,
          fIngreso: r.f,
          notas: r.n,
        });
        if (ch.length) nd = rcHist(nd, "Corrección", ch.join(" · "));
        if (r.co != null && canCost() && num(r.co) !== rcCost(u)) {
          const p = S.rcPriv[u.id];
          try {
            const { error } = p
              ? await SB.from("records")
                  .update({
                    data: Object.assign({}, p.data, { costo: num(r.co) }),
                  })
                  .eq("id", p.id)
              : await SB.from("records").insert({
                  module: "revcore_priv",
                  ref: u.id,
                  data: { costo: num(r.co) },
                });
            if (error) throw error;
          } catch (e) {
            toast(
              T("El costo no se guardó: ", "Cost was not saved: ") + errMsg(e),
              1,
            );
          }
        }
        return done(nd);
      }
      if (a2 === "del") {
        if (
          !(await confirmBox(
            T(
              "¿Eliminar esta unidad y su trazabilidad? Esta acción no se puede deshacer.",
              "Delete this unit and its history? This cannot be undone.",
            ),
          ))
        )
          return;
        try {
          await delRec("revcore", u.id);
          const p = S.rcPriv[u.id];
          if (p) await delRec("revcore_priv", p.id);
          closeDrawer();
          toast(T("Unidad eliminada", "Unit deleted"));
          render();
        } catch (err) {
          toast(errMsg(err), 1);
        }
      }
    };
}

export { rcUnit };
