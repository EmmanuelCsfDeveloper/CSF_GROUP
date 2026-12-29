import { render } from "../../app/shell.js";
import { loadStaff, staffName } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { LOGO } from "../../core/logo.js";
import { isSuper, lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  $$,
  errMsg,
  esc,
  fd,
  fmtN,
  mIn,
  money,
  norm,
  num,
  r2,
  toast,
  today,
  uid,
  unaVez,
} from "../../core/utils.js";
import { statusPill } from "../../domain/pagos.js";
import { clientSync } from "../clientes/modulo.js";
import { moneyInp } from "../control/vista.js";
import { ivaBase } from "../ingresos/iva.js";
import {
  RC_COL,
  canCost,
  rcArt,
  rcArts,
  rcCost,
  rcHist,
  rcLoad,
  rcName,
  rcPrompt,
  rcSaveUnit,
  rcUnits,
  rcValor,
} from "./datos.js";
import { rcLoc } from "./traslados.js";
import { rcUnit } from "./unidad.js";
import { CB_SRC } from "../../ui/combo.js";
import { closeDrawer, confirmBox, modal } from "../../ui/modal.js";
import { cardModal } from "../../ui/share-card.js";

function rcReceive() {
  const arts = rcArts();
  if (!arts.length)
    return toast(T("Primero crea el artículo", "Create the item first"), 1);
  const m = modal(
    T("Ingresar unidades a Revcore", "Receive Revcore units"),
    `<form class="form"><div class="f w4"><label>${T("Artículo", "Item")} *</label><select data-a>${arts.map((a) => `<option value="${a.id}">${esc(a.data.nombre)}${a.data.sku ? " · " + esc(a.data.sku) : ""}</option>`).join("")}</select></div><div class="f w2"><label>${T("Fecha de ingreso", "Received on")}</label><input type="date" data-f value="${today()}"></div>
  <div class="f w2"><label>${T("Sede donde ingresa", "Receiving location")} *</label><select data-rl><option value="MED" ${(S.params.rc2 || {}).loc === "BOG" ? "" : "selected"}>Medellín</option><option value="BOG" ${(S.params.rc2 || {}).loc === "BOG" ? "selected" : ""}>Bogotá</option></select></div><div class="f w2"><label>${T("Proveedor", "Supplier")}</label><input data-p></div><div class="f w2"><label>${T("Factura / remisión", "Invoice")}</label><input data-fa></div>${lvl("revcore_priv") >= 2 ? `<div class="f w2"><label>${T("Costo unitario", "Unit cost")} 🔒</label><input data-c data-money></div>` : ""}
  <div class="f w6"><label>${T("¿Las unidades traen serial?", "Do the units have serials?")}</label><div class="seg"><button type="button" data-md="s" class="on">${T("Sí: serial (y clave)", "Yes: serial (and key)")}</button><button type="button" data-md="n">${T("No: asignar código interno", "No: assign internal code")}</button></div></div>
  <div class="f w6" data-ms><label>${T("Un serial por línea; si tiene clave, escríbela al lado separada por espacio, coma o tabulación", "One serial per line; add the key next to it separated by space, comma or tab")}</label><textarea data-s style="min-height:120px" placeholder="101728 15772&#10;101752 78820"></textarea><div class="hint" data-prev></div></div>
  <div class="f w2 hide" data-mn><label>${T("Cantidad", "Quantity")}</label><input data-n inputmode="numeric" value="1"></div><div class="f w4 hide" data-mn2><label>&nbsp;</label><div class="small muted" data-prev2></div></div>
  <div class="f w6"><label>${T("Notas del ingreso", "Notes")}</label><input data-nt></div></form>`,
    {
      size: "lg",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${T("Ingresar al inventario", "Add to stock")}</button>`,
    },
  );
  moneyInp(m);
  let mode = "s";
  const art = () => rcArt($("[data-a]", m).value);
  const parse = () =>
    $("[data-s]", m)
      .value.split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => {
        const p = l.split(/[\s,;\t]+/).filter(Boolean);
        return { serial: p[0], clave: p.slice(1).join(" ") };
      });
  const exist = new Set(
    rcUnits().map((u) => String(u.data.serial).toUpperCase()),
  );
  const codes = (n) => {
    const a = art();
    const pre = (
      a.data.sku ||
      "RC-" +
        norm(a.data.nombre)
          .replace(/[^a-z0-9]+/g, " ")
          .trim()
          .split(" ")
          .map((w) => w.slice(0, 3))
          .join("")
          .slice(0, 8)
    ).toUpperCase();
    let mx = 0;
    for (const u of rcUnits()) {
      const mm = String(u.data.serial)
        .toUpperCase()
        .match(new RegExp("^" + pre.replace(/[-]/g, "\\-") + "-(\\d+)$"));
      if (mm) mx = Math.max(mx, +mm[1]);
    }
    return [...Array(n)].map(
      (_, i) => `${pre}-${String(mx + i + 1).padStart(3, "0")}`,
    );
  };
  const prev = () => {
    if (mode === "s") {
      const l = parse();
      const dup = l.filter(
        (x, i) =>
          exist.has(x.serial.toUpperCase()) ||
          l.findIndex(
            (y) => y.serial.toUpperCase() === x.serial.toUpperCase(),
          ) !== i,
      );
      $("[data-prev]", m).innerHTML =
        `${l.length} ${T("unidades", "units")}${dup.length ? ` · <span class="r">${T("Repetidos", "Duplicates")}: ${esc(dup.map((x) => x.serial).join(", "))}</span>` : ""}`;
    } else {
      const n = Math.max(0, num($("[data-n]", m).value));
      const c = codes(Math.min(n, 3));
      $("[data-prev2]", m).textContent = n
        ? `${T("Códigos", "Codes")}: ${c.join(", ")}${n > 3 ? " …" : ""}`
        : "";
    }
  };
  m.addEventListener("input", prev);
  m.addEventListener("change", prev);
  m.addEventListener("click", (e) => {
    const b = e.target.closest("[data-md]");
    if (!b) return;
    mode = b.dataset.md;
    $$("[data-md]", m).forEach((x) => x.classList.toggle("on", x === b));
    $("[data-ms]", m).classList.toggle("hide", mode !== "s");
    $("[data-mn]", m).classList.toggle("hide", mode === "s");
    $("[data-mn2]", m).classList.toggle("hide", mode === "s");
    prev();
  });
  prev();
  $("[data-ok]", m).onclick = unaVez(async () => {
    const a = art();
    let list;
    if (mode === "s") {
      list = parse();
      if (!list.length)
        return toast(
          T("Escribe al menos un serial", "Enter at least one serial"),
          1,
        );
      const dup = list.filter(
        (x, i) =>
          exist.has(x.serial.toUpperCase()) ||
          list.findIndex(
            (y) => y.serial.toUpperCase() === x.serial.toUpperCase(),
          ) !== i,
      );
      if (dup.length)
        return toast(
          T("Seriales repetidos: ", "Duplicate serials: ") +
            dup.map((x) => x.serial).join(", "),
          1,
        );
    } else {
      const n = num($("[data-n]", m).value);
      if (n < 1 || n > 500)
        return toast(T("Cantidad inválida", "Invalid quantity"), 1);
      list = codes(n).map((s) => ({ serial: s, clave: "", sin: true }));
    }
    const f = $("[data-f]", m).value || today(),
      p = $("[data-p]", m).value.trim(),
      fa = $("[data-fa]", m).value.trim(),
      nt = $("[data-nt]", m).value.trim();
    const rl = $("[data-rl]", m).value || "MED";
    const rows = list.map((x) => ({
      module: "revcore",
      ref: a.id,
      data: Object.assign(
        {
          kind: "unit",
          loc: rl,
          serial: x.serial,
          estado: "Disponible",
          fIngreso: f,
          proveedor: p,
          factura: fa,
          hist: [
            {
              f,
              ev: "Ingreso",
              det:
                [
                  p && T("Proveedor ", "Supplier ") + p,
                  fa && T("factura ", "invoice ") + fa,
                  nt,
                ]
                  .filter(Boolean)
                  .join(" · ") || T("Ingreso al inventario", "Received"),
              por: S.me.email,
              at: new Date().toISOString(),
            },
          ],
        },
        x.clave ? { clave: x.clave } : {},
        x.sin ? { sinSerial: true } : {},
        nt ? { notas: nt } : {},
      ),
    }));
    const btn = $("[data-ok]", m);
    btn.disabled = true;
    const out = [];
    try {
      for (let i = 0; i < rows.length; i += 200) {
        const { data, error } = await SB.from("records")
          .insert(rows.slice(i, i + 200))
          .select();
        if (error) throw error;
        out.push(...data);
      }
      const c = $("[data-c]", m);
      if (c && c.value) {
        const { error } = await SB.from("records").insert(
          out.map((u) => ({
            module: "revcore_priv",
            ref: u.id,
            data: { costo: num(c.value) },
          })),
        );
        if (error) throw error;
      }
      S.cache.revcore = (S.cache.revcore || []).concat(out);
      m.remove();
      toast(`${out.length} ${T("unidades ingresadas", "units received")}`);
      render();
    } catch (err) {
      if (out.length) {
        /* Repetir ingresaría de nuevo las unidades que ya quedaron */
        S.cache.revcore = (S.cache.revcore || []).concat(out);
        m.remove();
        render();
        return toast(
          T(
            `Se ingresaron ${out.length} de ${rows.length} unidades y algo falló después. Revisa cuáles faltan y sus costos antes de repetir: `,
            `${out.length} of ${rows.length} units were received, then something failed. Check what is missing before retrying: `,
          ) + errMsg(err),
          1,
        );
      }
      btn.disabled = false;
      toast(errMsg(err), 1);
    }
  });
}

const rcAlloc = (total, ws) => {
  const W = ws.reduce((a, b) => a + b, 0) || ws.length;
  let acc = 0;
  return ws.map((w, i) => {
    if (i === ws.length - 1) return Math.round(total) - acc;
    const v = Math.round(total * (W ? (w || 0) / W : 1 / ws.length));
    acc += v;
    return v;
  });
};

const rcGroup = (u) => {
  const v = u.data.venta || {};
  if (!v.ventaId) return [u];
  return rcUnits().filter(
    (x) => x.data.venta && x.data.venta.ventaId === v.ventaId,
  );
};

async function rcSell(unitId) {
  await Promise.all([rcLoad(), loadStaff()]);
  const cc = canCost();
  const pre = unitId ? rcUnits().find((u) => u.id === unitId) : null;
  const editing = !!(pre && pre.data.estado === "Vendido");
  const group = editing ? rcGroup(pre) : pre ? [pre] : [];
  const v0 = editing ? pre.data.venta || {} : {};
  const g0 = v0.grupo || {};
  const clients = {};
  for (const u of rcUnits())
    if (u.data.venta) {
      const v = u.data.venta;
      if (v.doc) clients[v.doc] = v;
    }
  let lines = group.map((u) => ({
    u,
    valor: editing
      ? rcValor(u.data.venta)
      : num((rcArt(u.ref) || { data: {} }).data.precio),
  }));
  let mode = editing && g0.promo ? "promo" : "unit";
  const sellable = (u) =>
    ["Disponible", "Reservada", "Devuelto"].includes(u.data.estado) ||
    group.some((g) => g.id === u.id);
  CB_SRC.rcAvail = () =>
    rcUnits()
      .filter((u) => sellable(u) && !lines.some((l) => l.u.id === u.id))
      .sort((a, b) =>
        (rcName(a) + a.data.serial).localeCompare(
          rcName(b) + b.data.serial,
          "es",
          { numeric: true },
        ),
      )
      .map((u) => [
        u.id,
        `${u.data.serial} — ${rcName(u)} — ${money((rcArt(u.ref) || { data: {} }).data.precio)} · ${rcLoc(u)}${u.data.estado !== "Disponible" ? " (" + tr(u.data.estado) + ")" : ""}`,
        (u.data.clave || "") +
          " " +
          ((rcArt(u.ref) || { data: {} }).data.sku || ""),
      ]);
  const mny = (v) => (v ? mIn(v) : "");
  const h = `<form class="form">
  <div class="fsec">${T("Artículos de la venta", "Items in this sale")}</div>
  <div class="f w6"><div class="cb" data-src="rcAvail" data-cbk="pick"><input class="cb-in" autocomplete="off" placeholder="${T("Agrega unidades: escribe el serial o el nombre del artículo…", "Add units: type the serial or item name…")}"><input type="hidden" data-c="pick" value=""></div></div>
  <div class="f w6"><div class="sub"><table><thead><tr><th>${T("Artículo", "Item")}</th><th>Serial</th><th style="text-align:right">${T("Precio lista", "List price")}</th>${cc ? `<th style="text-align:right">${T("Costo", "Cost")}</th>` : ""}<th style="text-align:right;width:170px">${T("Valor de venta", "Sale value")}</th><th style="text-align:right">${T("Desc.", "Disc.")}</th><th style="width:34px"></th></tr></thead><tbody data-lines></tbody></table></div></div>
  <div class="f w6"><div class="seg"><button type="button" data-mode="unit" class="${mode === "unit" ? "on" : ""}">${T("Precio por artículo", "Price per item")}</button><button type="button" data-mode="promo" class="${mode === "promo" ? "on" : ""}">${T("Precio único de promoción", "Single promo price")}</button></div></div>
  <div class="f w3" data-promo1><label>${T("Valor total de la promoción", "Promo total price")} *</label><input data-k="promoTotal" data-money value="${mny(g0.promo ? g0.total : "")}"><div class="hint">${T("Se reparte entre los artículos en proporción a su precio de lista.", "Split among items in proportion to their list price.")}</div></div><div class="f w3" data-promo2><label>${T("Nombre de la promoción (opcional)", "Promo name (optional)")}</label><input data-k="promoNombre" value="${esc(g0.promoNombre || "")}" placeholder="${T("Ej. Combo ECU + Foco", "e.g. ECU + light combo")}"></div>
  <div class="fsec">${T("Cliente", "Customer")}</div><div class="f w2"><label>${T("Cédula / NIT", "ID")}</label><input data-k="doc" list="rcdocs" value="${esc(v0.doc || "")}"><datalist id="rcdocs">${Object.entries(
    clients,
  )
    .map(([d, v]) => `<option value="${esc(d)}">${esc(v.cliente)}</option>`)
    .join(
      "",
    )}</datalist></div><div class="f w4"><label>${T("Nombre completo", "Full name")} *</label><input data-k="cliente" value="${esc(v0.cliente || "")}"></div>
  <div class="f w2"><label>${T("Celular", "Phone")}</label><input data-k="tel" value="${esc(v0.tel || "")}"></div><div class="f w2"><label>${T("Correo", "Email")}</label><input data-k="correo" value="${esc(v0.correo || "")}"></div><div class="f w2"><label>${T("Ciudad", "City")}</label><input data-k="ciudad" value="${esc(v0.ciudad || "")}"></div><div class="f w3"><label>${T("Dirección de envío", "Shipping address")}</label><input data-k="dir" value="${esc(v0.dir || "")}"></div><div class="f w3"><label>${T("Moto del cliente (donde se instala)", "Customer bike (installed on)")}</label><input data-k="moto" value="${esc(v0.moto || "")}" placeholder="XR 190"></div>
  <div class="fsec">${T("Condiciones", "Terms")}</div><div class="f w2"><label>${T("Fecha de venta", "Sale date")} *</label><input type="date" data-k="fecha" value="${esc(v0.fecha || today())}"></div><div class="f w2"><label>${T("Envío cobrado al cliente", "Shipping charged")}</label><input data-k="envio" data-money value="${mny(g0.envio != null ? g0.envio : v0.envio)}"></div><div class="f w2"><label>${T("Envío asumido por nosotros", "Shipping we pay")}</label><input data-k="envioCosto" data-money value="${mny(g0.envioCosto != null ? g0.envioCosto : v0.envioCosto)}"></div><div class="f w1"><label>${T("IVA % incluido", "VAT % incl.")}</label><input data-k="ivaPct" inputmode="decimal" placeholder="0" value="${esc(v0.ivaPct ?? "")}"></div>
  <div class="f w2"><label>${T("Forma de pago", "Payment")}</label><select data-k="pago">${["Transferencia", "Efectivo", "Bold", "Datáfono", "Contraentrega", "Otro"].map((x) => `<option ${v0.pago === x ? "selected" : ""}>${x}</option>`).join("")}</select></div><div class="f w2"><label>${T("Vendedor", "Seller")}</label><select data-k="vendedor">${S.staff
    .filter((s) => s.active)
    .map(
      (s) =>
        `<option value="${esc(s.email)}" ${(v0.vendedor || S.me.email) === s.email ? "selected" : ""}>${esc(s.name)}</option>`,
    )
    .join(
      "",
    )}</select></div><div class="f w2"><label>${T("Garantía hasta", "Warranty until")}</label><input type="date" data-k="garantia" value="${esc(v0.garantia || "")}"></div>
  <div class="f w2"><label>${T("N.º factura / comprobante externo", "External invoice no.")}</label><input data-k="factura" value="${esc(v0.factura || "")}"></div><div class="f w4"><label>${T("Notas de la venta", "Sale notes")}</label><input data-k="nota" value="${esc(v0.nota || "")}"></div>
  <div class="f w6" data-sum></div></form>`;
  const m = modal(
    editing
      ? T("Editar venta Revcore", "Edit Revcore sale")
      : T("Registrar venta Revcore", "Record Revcore sale"),
    h,
    {
      size: "lg",
      foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${ic("check", 16)} ${editing ? T("Guardar cambios", "Save changes") : T("Registrar venta", "Record sale")}</button>`,
    },
  );
  moneyInp(m);
  const g = (k) => $(`[data-k="${k}"]`, m).value.trim();
  const lista = (l) => num((rcArt(l.u.ref) || { data: {} }).data.precio);
  const calc = () => {
    const L2 = lines.length;
    const sumL2 = lines.reduce((s, l) => s + lista(l), 0);
    if (mode === "promo") {
      const tot = num(g("promoTotal"));
      const al = rcAlloc(tot, lines.map(lista));
      lines.forEach((l, i) => (l.valor = al[i]));
    }
    const val = lines.reduce((s, l) => s + num(l.valor), 0),
      env = num(g("envio")),
      envC = num(g("envioCosto")),
      cost = lines.reduce((s, l) => s + rcCost(l.u), 0);
    const maxD = sumL2
      ? lines.reduce(
          (s, l) =>
            s + lista(l) * num((rcArt(l.u.ref) || { data: {} }).data.descMax),
          0,
        ) / sumL2
      : 0;
    const ds = sumL2 ? ((sumL2 - val) / sumL2) * 100 : 0;
    return {
      L2,
      sumL: sumL2,
      val,
      env,
      envC,
      cost,
      util: val + env - cost - envC,
      maxD,
      ds,
      total: val + env,
    };
  };
  const draw = () => {
    const tb = $("[data-lines]", m);
    tb.innerHTML = lines.length
      ? lines
          .map((l, i) => {
            const p = lista(l),
              d = p ? ((p - num(l.valor)) / p) * 100 : 0;
            return `<tr data-i="${i}"><td style="padding:6px 8px"><b>${esc(rcName(l.u))}</b></td><td style="padding:6px 8px">${esc(l.u.data.serial)}</td><td style="text-align:right;padding:6px 8px">${money(p)}</td>${cc ? `<td style="text-align:right;padding:6px 8px">${money(rcCost(l.u))}</td>` : ""}<td><input data-lv="${i}" data-money value="${mny(l.valor)}" style="text-align:right" ${mode === "promo" ? "readonly" : ""}></td><td style="text-align:right;padding:6px 8px" class="${d > num((rcArt(l.u.ref) || { data: {} }).data.descMax) + 0.01 ? "r" : ""}">${d > 0.005 ? fmtN(Math.round(d * 100) / 100) + "%" : ""}</td><td><button type="button" class="x" data-rm="${i}">${ic("x", 14)}</button></td></tr>`;
          })
          .join("")
      : `<tr><td colspan="${cc ? 7 : 6}" class="muted small" style="padding:12px">${T("Agrega una o varias unidades con el buscador de arriba.", "Add one or more units with the search above.")}</td></tr>`;
    $("[data-promo1]", m).style.display = mode === "promo" ? "" : "none";
    $("[data-promo2]", m).style.display = mode === "promo" ? "" : "none";
    summary();
  };
  const summary = () => {
    const c = calc();
    $$("[data-lv]", m).forEach((inp) => {
      const l = lines[+inp.dataset.lv];
      if (mode === "promo") inp.value = mny(l.valor);
    });
    $("[data-sum]", m).innerHTML =
      `<div class="card pad" style="background:#fafafa"><div class="grid ${cc ? "g4" : "g3"}"><div><div class="small muted">${T("Precio de lista", "List price")} (${c.L2} ${T("art.", "items")})</div><div class="b" style="font-size:18px">${money(c.sumL)}</div></div><div><div class="small muted">${T("Valor de venta", "Sale value")}${mode === "promo" ? " · " + T("promoción", "promo") : ""}</div><div class="b" style="font-size:18px">${money(c.val)}</div><div class="small ${c.ds > c.maxD + 0.01 ? "r" : "muted"}">${c.ds > 0.005 ? T("Ahorro para el cliente", "Customer saves") + " " + money(c.sumL - c.val) + " (" + fmtN(Math.round(c.ds * 100) / 100) + "%)" : ""}${c.ds > c.maxD + 0.01 ? " · " + T("máx. permitido", "max allowed") + " " + fmtN(Math.round(c.maxD * 100) / 100) + "%" : ""}</div></div><div><div class="small muted">${T("Total a cobrar", "Total to collect")}</div><div class="b" style="font-size:18px">${money(c.total)}</div>${c.env ? `<div class="small muted">${T("incluye envío", "incl. shipping")} ${money(c.env)}</div>` : ""}</div>${cc ? `<div><div class="small muted">${T("Utilidad de la venta", "Sale profit")}</div><div class="b ${c.util < 0 ? "r" : ""}" style="font-size:18px;color:${c.util < 0 ? "" : "var(--green)"}">${money(c.util)}</div><div class="small muted">${T("Costo", "Cost")} ${money(c.cost)}${c.envC ? " · " + T("envío", "shipping") + " " + money(c.envC) : ""}${c.val ? " · " + T("margen", "margin") + " " + Math.round((c.util / (c.val + c.env || 1)) * 100) + "%" : ""}</div></div>` : ""}</div></div>`;
  };
  m.addEventListener("change", (e) => {
    if (e.target.matches('[data-c="pick"]')) {
      const u = rcUnits().find((x) => x.id === e.target.value);
      if (u && !lines.some((l) => l.u.id === u.id)) {
        lines.push({ u, valor: lista({ u }) });
        e.target.value = "";
        const ci = $(".cb-in", m);
        if (ci) ci.value = "";
        draw();
      }
      return;
    }
    if (e.target.matches('[data-k="doc"]')) {
      const c = clients[e.target.value.trim()];
      if (c)
        for (const k of ["cliente", "tel", "correo", "ciudad", "dir", "moto"]) {
          const i = $(`[data-k="${k}"]`, m);
          if (i && !i.value && c[k]) i.value = c[k];
        }
    }
    summary();
  });
  m.addEventListener("input", (e) => {
    if (e.target.matches("[data-lv]")) {
      lines[+e.target.dataset.lv].valor = num(e.target.value);
      const tr2 = e.target.closest("tr");
      const l = lines[+e.target.dataset.lv],
        p = lista(l),
        d = p ? ((p - num(l.valor)) / p) * 100 : 0;
      tr2.children[cc ? 5 : 4].textContent =
        d > 0.005 ? fmtN(Math.round(d * 100) / 100) + "%" : "";
    }
    summary();
  });
  m.addEventListener("click", (e) => {
    const b = e.target.closest("[data-mode]");
    if (b) {
      mode = b.dataset.mode;
      $$("[data-mode]", m).forEach((x) => x.classList.toggle("on", x === b));
      if (mode === "promo" && !g("promoTotal")) {
        const c = calc();
        $('[data-k="promoTotal"]', m).value = mny(
          lines.reduce((s, l) => s + num(l.valor), 0) || c.sumL,
        );
      }
      if (mode === "unit")
        lines.forEach((l) => {
          if (!l.valor) l.valor = lista(l);
        });
      draw();
      return;
    }
    const r = e.target.closest("[data-rm]");
    if (r) {
      lines.splice(+r.dataset.rm, 1);
      draw();
    }
  });
  draw();
  $("[data-ok]", m).onclick = unaVez(async () => {
    const c = calc();
    if (!lines.length)
      return toast(T("Agrega al menos una unidad", "Add at least one unit"), 1);
    if (!g("cliente"))
      return toast(
        T("El nombre del cliente es obligatorio", "Customer name is required"),
        1,
      );
    const gifts =
      mode === "unit"
        ? lines.filter((l) => !num(l.valor))
        : c.val
          ? []
          : lines.slice();
    if (
      gifts.length &&
      !(await confirmBox(
        gifts.length === lines.length
          ? T(
              `La venta quedará registrada como <b>obsequio</b> (valor $0). Las unidades se descuentan del inventario y quedan a nombre del cliente. ¿Continuar?`,
              `The sale will be recorded as a gift ($0). Continue?`,
            )
          : T(
              `<b>${gifts.length}</b> artículo(s) sin valor se registrarán como <b>obsequio</b> dentro de esta venta. ¿Continuar?`,
              `${gifts.length} item(s) with no value will be recorded as gifts. Continue?`,
            ),
      ))
    )
      return;
    {
      const pl = lines.filter((l) => !gifts.includes(l));
      const sl = pl.reduce((s, l) => s + lista(l), 0),
        sv = pl.reduce((s, l) => s + num(l.valor), 0);
      c.ds = sl ? ((sl - sv) / sl) * 100 : 0;
      c.maxD = sl
        ? pl.reduce(
            (s, l) =>
              s + lista(l) * num((rcArt(l.u.ref) || { data: {} }).data.descMax),
            0,
          ) / sl
        : 0;
    }
    let autorizacion = null;
    if (c.ds > c.maxD + 0.01) {
      const dsT = fmtN(Math.round(c.ds * 100) / 100),
        mxT = fmtN(Math.round(c.maxD * 100) / 100);
      if (isSuper()) {
        if (
          !(await confirmBox(
            T(
              `El descuento total (${dsT}%) supera el máximo recomendado (${mxT}%). ¿Autorizar esta venta?`,
              `Total discount (${dsT}%) exceeds the recommended maximum (${mxT}%). Authorize?`,
            ),
          ))
        )
          return;
        autorizacion = {
          por: S.me.name + " " + (S.me.last || ""),
          rol: "super",
          motivo:
            mode === "promo" ? g("promoNombre") || T("Promoción", "Promo") : "",
          ds: Math.round(c.ds * 100) / 100,
          max: Math.round(c.maxD * 100) / 100,
        };
      } else {
        const r = await rcPrompt(
          T("Descuento especial", "Special discount"),
          [
            {
              k: "info",
              l: T(
                `Descuento total ${dsT}% (máximo recomendado ${mxT}%). Lo que ya diligenciaste no se pierde.`,
                `Total discount ${dsT}% (recommended max ${mxT}%). Your entries are kept.`,
              ),
              v:
                T("Ahorro del cliente: ", "Customer saves: ") +
                money(c.sumL - c.val),
            },
            {
              k: "por",
              l:
                T(
                  "¿Quién autorizó este descuento?",
                  "Who authorized this discount?",
                ) + " *",
            },
            {
              k: "motivo",
              l: T(
                "Motivo (combo, promoción, cliente frecuente…)",
                "Reason (combo, promo, loyal customer…)",
              ),
              t: "textarea",
              v: mode === "promo" ? g("promoNombre") || "" : "",
            },
          ],
          T(
            "Registrar con descuento autorizado",
            "Record with authorized discount",
          ),
        );
        if (!r) return;
        if (!r.por)
          return toast(
            T(
              "Indica quién autorizó el descuento",
              "Enter who authorized the discount",
            ),
            1,
          );
        autorizacion = {
          por: r.por,
          motivo: r.motivo,
          ds: Math.round(c.ds * 100) / 100,
          max: Math.round(c.maxD * 100) / 100,
          registro: S.me.email,
        };
      }
    }
    const ventaId =
      editing && v0.ventaId
        ? v0.ventaId
        : `RV-${(g("fecha") || today()).replace(/-/g, "").slice(2)}-${uid().slice(0, 4)}`;
    const envA = rcAlloc(
        c.env,
        lines.map((l) => num(l.valor)),
      ),
      envCA = rcAlloc(
        c.envC,
        lines.map((l) => num(l.valor)),
      );
    const grupo = {
      n: lines.length,
      lista: c.sumL,
      total: c.val,
      promo: mode === "promo",
      promoNombre: mode === "promo" ? g("promoNombre") : "",
      envio: c.env,
      envioCosto: c.envC,
    };
    const base0 = { autorizacion };
    const base = {
      ...base0,
      fecha: g("fecha") || today(),
      cliente: g("cliente"),
      doc: g("doc"),
      tel: g("tel"),
      correo: g("correo").toLowerCase(),
      ciudad: g("ciudad"),
      dir: g("dir"),
      moto: g("moto"),
      pago: g("pago"),
      vendedor: g("vendedor"),
      garantia: g("garantia"),
      factura: g("factura"),
      nota: g("nota"),
      ivaPct: num(g("ivaPct")) || "",
      ventaId,
      grupo,
      registradoPor: S.me.email,
    };
    const btn = $("[data-ok]", m);
    btn.disabled = true;
    try {
      if (editing)
        for (const old of group)
          if (!lines.some((l) => l.u.id === old.id)) {
            let nd = Object.assign({}, old.data, {
              estado: "Disponible",
            });
            delete nd.venta;
            nd = rcHist(
              nd,
              "Venta modificada",
              T("Retirada de la venta ", "Removed from sale ") + ventaId,
            );
            await rcSaveUnit(old, nd);
          }
      for (const [i, l] of lines.entries()) {
        const p = lista(l);
        const v = Object.assign(
          {},
          base,
          !num(l.valor) ? { obsequio: true } : {},
          {
            precio: p,
            valor: num(l.valor),
            desc:
              p && num(l.valor)
                ? Math.round(((p - num(l.valor)) / p) * 10000) / 100
                : 0,
            envio: envA[i],
            envioCosto: envCA[i],
            total: num(l.valor) + envA[i],
          },
        );
        let d = Object.assign({}, l.u.data, {
          estado: "Vendido",
          venta: v,
        });
        delete d.reservaPara;
        d = rcHist(
          d,
          editing && group.some((x) => x.id === l.u.id)
            ? "Venta editada"
            : "Venta",
          `${ventaId} · ${v.cliente}${v.doc ? " (" + v.doc + ")" : ""} · ${money(v.valor)}${lines.length > 1 ? ` · ${T("venta de", "sale of")} ${lines.length} ${T("artículos por", "items for")} ${money(c.val)}${grupo.promo ? " (" + T("promoción", "promo") + (grupo.promoNombre ? " “" + grupo.promoNombre + "”" : "") + ")" : ""}` : ""}${autorizacion ? ` · ${T("descuento", "discount")} ${fmtN(autorizacion.ds)}% ${T("autorizado por", "authorized by")} ${autorizacion.por}` : ""}`,
          v.fecha,
        );
        await rcSaveUnit(l.u, d);
      }
      clientSync("revcore", { venta: base });
      m.remove();
      toast(
        editing
          ? T("Venta actualizada", "Sale updated")
          : T("Venta registrada", "Sale recorded"),
      );
      render();
      rcReceipt(ventaId);
    } catch (err) {
      btn.disabled = false;
      toast(errMsg(err), 1);
    }
  });
}

function rcReceipt(key) {
  const units = rcUnits().filter(
    (u) => u.data.venta && (u.data.venta.ventaId === key || u.id === key),
  );
  if (!units.length) return;
  const v = units[0].data.venta,
    gR = v.grupo || {
      n: 1,
      lista: num(v.precio),
      total: rcValor(v),
      envio: num(v.envio),
    };
  const sumL2 = units.reduce((s, u) => s + num(u.data.venta.precio), 0),
    val = units.reduce((s, u) => s + rcValor(u.data.venta), 0),
    env = units.reduce((s, u) => s + num(u.data.venta.envio), 0);
  const code = v.ventaId || "RV-" + units[0].id.slice(0, 8).toUpperCase();
  const t = (l, es, en) => (l === "en" ? en : es);
  cardModal(
    T("Comprobante de venta Revcore", "Revcore sales receipt"),
    (
      l,
    ) => `<div class="rcpt"><div class="hd"><div style="display:flex;align-items:center;gap:10px;position:relative;z-index:1"><img src="${LOGO}" alt="CSF"><div style="border-left:1px solid rgba(255,255,255,.35);padding-left:10px;line-height:1.05"><div style="font:700 13px var(--fd);letter-spacing:2px">CSF RENTALS</div><div style="font:700 17px var(--fd);letter-spacing:3px;color:#fff">REVCORE</div></div></div><div class="ttl">${t(l, "Comprobante de venta", "Sales receipt")}</div><div class="code">${esc(code)} · ${fd(v.fecha)}</div></div>
  <div class="bd"><div class="row"><span>${t(l, "Cliente", "Customer")}</span><span>${esc(v.cliente)}</span></div>${v.doc ? `<div class="row"><span>${t(l, "Documento", "ID")}</span><span>${esc(v.doc)}</span></div>` : ""}${v.tel ? `<div class="row"><span>${t(l, "Celular", "Phone")}</span><span>${esc(v.tel)}</span></div>` : ""}${v.moto ? `<div class="row"><span>${t(l, "Moto", "Motorcycle")}</span><span>${esc(v.moto)}</span></div>` : ""}
  <div style="margin:12px 0 4px;font:700 12px var(--fb);color:#666;letter-spacing:.5px">${t(l, "ARTÍCULOS", "ITEMS")}</div>
  ${units.map((u) => `<div style="display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px dashed #e2e2e2;font-size:13.5px"><div style="min-width:0"><b>${esc(rcName(u))}</b><div style="font-size:12px;color:#666">${t(l, "Serial", "Serial")}: ${esc(u.data.serial)}</div></div><div style="text-align:right;white-space:nowrap">${!gR.promo && num(u.data.venta.precio) > rcValor(u.data.venta) ? `<div style="font-size:12px;color:#6b6b6b;text-decoration:line-through">${money(u.data.venta.precio)}</div>` : ""}<b>${u.data.venta.obsequio ? t(l, "Obsequio", "Gift") : gR.promo ? money(u.data.venta.precio) : money(rcValor(u.data.venta))}</b></div></div>`).join("")}
  ${gR.promo ? `<div class="nt" style="background:#111;color:#fff;margin-top:10px"><b>${t(l, "Precio especial de promoción", "Special promo price")}${gR.promoNombre ? " · " + esc(gR.promoNombre) : ""}</b><div style="display:flex;justify-content:space-between;margin-top:4px"><span>${t(l, "Precio de lista", "List price")} ${money(sumL2)}</span><span>${t(l, "Ahorro", "You save")} ${money(sumL2 - val)}</span></div></div>` : sumL2 > val ? `<div class="row"><span>${t(l, "Descuento", "Discount")}</span><span>−${money(sumL2 - val)}</span></div>` : ""}
  ${env ? `<div class="row"><span>${t(l, "Envío", "Shipping")}</span><span>${money(env)}</span></div>` : ""}
  <div class="tot"><span>${t(l, "Total pagado", "Total paid")}</span><b>${money(val + env)}</b></div>${num(v.ivaPct) ? `<div class="row" style="font-size:12px;color:#666"><span>${t(l, "Incluye IVA", "VAT included")} ${fmtN(v.ivaPct)}%</span><span>${t(l, "Base", "Base")} ${money(ivaBase(val + env, v.ivaPct))} · IVA ${money(r2(val + env - ivaBase(val + env, v.ivaPct)))}</span></div>` : ""}
  <div class="row" style="margin-top:6px"><span>${t(l, "Forma de pago", "Payment")}</span><span>${esc(v.pago || "—")}</span></div>${v.garantia ? `<div class="row"><span>${t(l, "Garantía hasta", "Warranty until")}</span><span>${fd(v.garantia)}</span></div>` : ""}${v.factura ? `<div class="row"><span>${t(l, "Factura", "Invoice")}</span><span>${esc(v.factura)}</span></div>` : ""}<div class="row"><span>${t(l, "Atendido por", "Served by")}</span><span>${esc(staffName(v.vendedor || units[0].created_by))}</span></div></div>
  <div class="ft">${t(l, "Gracias por tu compra. Conserva este comprobante: el serial de cada artículo es tu respaldo para garantía y soporte. CSF Rentals · División Revcore.", "Thank you for your purchase. Keep this receipt: each item serial is your proof for warranty and support. CSF Rentals · Revcore division.")}</div></div>`,
    "venta_" + code,
  );
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installRevcoreRecepcionYVenta() {
  MODS.revcore.title1 = (d) => d.nombre || "Revcore";

  MODS.revcore.detail = (rec, el) => {
    const us = rcUnits().filter((u) => u.ref === rec.id);
    const c = (e) => us.filter((u) => u.data.estado === e).length;
    el.innerHTML = `<div class="sec"><h3>${T("Unidades", "Units")} (${us.length}) · ${c("Disponible")} ${T("disponibles", "available")} · ${c("Vendido")} ${T("vendidas", "sold")}</h3>${us.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Serial</th><th>${T("Clave", "Key")}</th><th>${T("Estado", "Status")}</th><th>${T("Cliente", "Customer")}</th><th>${T("Fecha", "Date")}</th></tr></thead><tbody>${us.map((u) => `<tr data-ru="${u.id}"><td><b>${esc(u.data.serial)}</b></td><td>${esc(u.data.clave || "")}</td><td>${statusPill(u.data.estado, RC_COL)}</td><td>${esc((u.data.venta || {}).cliente || "")}</td><td>${fd((u.data.venta || {}).fecha || u.data.fIngreso)}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted small">—</p>`}</div>`;
    el.onclick = (e) => {
      const t = e.target.closest("tr[data-ru]");
      if (t) {
        closeDrawer();
        rcUnit(t.dataset.ru);
      }
    };
  };
}

export {
  rcReceive,
  rcAlloc,
  rcGroup,
  rcSell,
  rcReceipt,
  installRevcoreRecepcionYVenta,
};
