import { motoBy } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { can, isSuper, myLoc } from "../../core/permissions.js";
import { S } from "../../core/state.js";
import { SB } from "../../core/supabase.js";
import {
  $,
  errMsg,
  esc,
  fmtN,
  mIn,
  money,
  moneyFmt,
  num,
  plateN,
  sedeN,
  toast,
  unaVez,
} from "../../core/utils.js";
import { invProd, invStock } from "./datos.js";
import { KIND, lugar, minimo, seConsume, seVende } from "./filtros.js";
import { CB_SRC } from "../../ui/combo.js";
import { confirmBox, modal } from "../../ui/modal.js";

function invMoveForm(type, prod, done) {
  const locs = myLoc() === "ALL" ? ["MED", "BOG"] : [myLoc()];
  const TT = {
    consumo: T("Consumo para taller", "Shop consumption"),
    venta: T("Venta de artículo", "Item sale"),
    entrada: T("Entrada de inventario", "Stock receipt"),
    traslado: T("Traslado entre sedes", "Transfer between locations"),
    ajuste: T("Ajuste de inventario", "Stock adjustment"),
  };
  const opts = S.inv.prods.filter(
    (p) =>
      !p.archived &&
      (type !== "consumo" || seConsume(p)) &&
      (type !== "venta" || seVende(p)),
  );
  if (!opts.length)
    return toast(
      T(
        "No hay artículos que permitan este movimiento",
        "No items allow this movement",
      ),
      1,
    );
  CB_SRC.invMv = () =>
    opts
      .slice()
      .sort((a, b) =>
        String(a.desc).localeCompare(String(b.desc), "es", {
          numeric: true,
        }),
      )
      .map((p) => [
        p.id,
        `${p.desc}${p.code ? " · " + p.code : ""} (MED ${invStock(p, "MED")} / BOG ${invStock(p, "BOG")})`,
        [p.cat, p.subcat, p.brand, (p.app || []).join(" "), p.notes]
          .filter(Boolean)
          .join(" "),
      ]);
  const p0 = prod && opts.find((x) => x.id === prod.id);
  const h = `<form class="form"><div class="f w4"><label>${T("Artículo (escribe nombre, código, marca o moto)", "Item (type name, code, brand or bike)")} <span class="req">*</span></label><div class="cb" data-src="invMv" data-cbk="p"><input class="cb-in" autocomplete="off" placeholder="${esc(T("Escribe para buscar el artículo…", "Type to search the item…"))}" value="${p0 ? esc(p0.desc + (p0.code ? " · " + p0.code : "")) : ""}"><input type="hidden" data-p data-c="p" value="${p0 ? p0.id : ""}"></div></div>
  <div class="f w2"><label>${type === "traslado" ? T("Desde", "From") : T("Sede", "Location")}</label><select data-l>${locs.map((l) => `<option value="${l}" ${S.sede === l ? "selected" : ""}>${sedeN(l)}</option>`).join("")}</select></div>
  ${type === "traslado" ? `<div class="f w2"><label>${T("Hacia", "To")}</label><select data-to>${["BOG", "MED"].map((l) => `<option value="${l}">${sedeN(l)}</option>`).join("")}</select></div>` : ""}
  <div class="f w2"><label>${T("Cantidad", "Quantity")} <span class="req">*</span></label><input data-q inputmode="${type === "ajuste" ? "text" : "decimal"}" value="1"><div class="hint">${type === "ajuste" ? T("Usa negativo para restar", "Use negative to subtract") : ""}</div></div>
  ${type === "consumo" ? `<div class="f w2"><label>${T("Placa", "Plate")} ${isSuper() ? `<span class="muted small">(${T("opcional", "optional")})</span>` : '<span class="req">*</span>'}</label><input data-plate list="dlpl" style="text-transform:uppercase" placeholder="${isSuper() ? T("Registrada, externa o vacía", "Registered, external or empty") : T("Placa de una moto registrada", "Registered bike plate")}"><datalist id="dlpl">${S.motos.map((m) => `<option value="${m.placa}">${esc(m.marca + " " + m.modelo)}</option>`).join("")}</datalist></div>` : ""}
  ${type === "venta" ? `<div class="f w2"><label>${T("Descuento %", "Discount %")}</label><input data-disc inputmode="decimal" value="0"><div class="hint" data-dh></div></div><div class="f w3"><label>${T("Cliente", "Customer")}</label><input data-cli></div><div class="f w1"><label>${T("IVA % incluido", "VAT % incl.")}</label><input data-ivav inputmode="decimal" placeholder="0"></div><div class="f w2"><label class="chk" style="margin-top:22px"><input type="checkbox" data-obs> ${T("Es un obsequio (valor $0 para el cliente)", "It is a gift (no charge)")}</label></div>` : ""}
  ${type === "entrada" ? `<div class="f w2"><label>${T("Proveedor / factura", "Supplier / invoice")}</label><input data-sup></div>` : ""}
  ${type === "ajuste" ? `<div class="f w4"><label>${T("Motivo (obligatorio)", "Reason (required)")}</label><input data-reason></div>` : ""}
  <div class="f w6"><label>${T("Nota", "Note")}</label><input data-note></div><div class="f w6 iv-info" role="status" data-info></div></form>`;
  const m = modal(TT[type], h, {
    foot: `<button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${T("Registrar", "Record")}</button>`,
  });
  const info = () => {
    const p = invProd($("[data-p]", m).value),
      l = $("[data-l]", m).value;
    const box = $("[data-info]", m);
    if (!p) return void (box.innerHTML = "");
    /* Cómo queda la existencia si se registra, para ver el error antes de guardar */
    const n = num($("[data-q]", m).value);
    const hacia = type === "traslado" ? $("[data-to]", m).value : "";
    const queda = (s, d) => {
      const q = invStock(p, s);
      return `<div>${sedeN(s)}: <b>${fmtN(q)}</b> → <b class="${q + d < 0 ? "r" : ""}">${fmtN(q + d)}</b>${q + d < 0 ? ` <span class="r">${T("no alcanza la existencia", "not enough stock")}</span>` : ""}</div>`;
    };
    box.innerHTML = `${queda(l, ["entrada", "ajuste"].includes(type) ? n : -n)}${hacia && hacia !== l ? queda(hacia, n) : ""}${hacia === l ? `<div class="r">${T("Elige dos sedes distintas", "Pick two different locations")}</div>` : ""}${type === "venta" && num(p.price) ? `<div>${T("Precio", "Price")} <b>${money(p.price)}</b> · ${T("Desc. máx", "Max disc.")} ${esc(p.maxDisc || 0)}%</div>` : ""}`;
    const dh = $("[data-dh]", m);
    if (dh) {
      const ob = $("[data-obs]", m);
      if (ob && !num(p.price) && !ob.dataset.auto) {
        ob.checked = true;
        ob.dataset.auto = 1;
      }
      if (ob && num(p.price) && ob.dataset.auto === "1") {
        ob.checked = false;
        ob.dataset.auto = "";
      }
      const dsc = num($("[data-disc]", m).value);
      dh.textContent =
        (ob && ob.checked) || !num(p.price)
          ? T(
              "Obsequio: se descuenta del inventario con valor $0",
              "Gift: deducted from stock at $0",
            )
          : T("Total: ", "Total: ") +
            money(
              Math.round(p.price * (1 - dsc / 100)) *
                num($("[data-q]", m).value),
            );
    }
  };
  /* Un traslado siempre es entre las dos sedes: al cambiar el origen se acomoda el destino */
  if (type === "traslado") {
    const de = $("[data-l]", m);
    const a = $("[data-to]", m);
    const otra = () => (a.value = de.value === "MED" ? "BOG" : "MED");
    otra();
    de.addEventListener("change", otra);
  }
  m.addEventListener("input", info);
  m.addEventListener("change", info);
  info();
  $("[data-ok]", m).onclick = unaVez(async () => {
    const p = $("[data-p]", m).value;
    const data = { note: $("[data-note]", m).value };
    if (!p)
      return toast(
        T(
          "Busca y elige el artículo de la lista",
          "Search and pick the item from the list",
        ),
        1,
      );
    if (type === "consumo") {
      const pl = plateN($("[data-plate]", m).value);
      const mo = pl ? motoBy(pl) : null;
      if (isSuper()) {
        if (
          pl &&
          !mo &&
          !(await confirmBox(
            T(
              `La placa <b>${esc(pl)}</b> no está registrada en el sistema. El consumo se descontará del inventario, pero no aparecerá en ninguna hoja de vida. ¿Continuar?`,
              `Plate <b>${esc(pl)}</b> is not registered. The consumption will be deducted but won't appear in any service record. Continue?`,
            ),
          ))
        )
          return;
        data.plate = pl || "";
        data.bike = mo
          ? mo.marca + " " + mo.modelo
          : pl
            ? T("Moto externa", "External bike")
            : T("Sin placa", "No plate");
        if (!pl) data.sinPlaca = true;
        else if (!mo) data.externa = true;
      } else {
        if (!pl)
          return toast(T("La placa es obligatoria", "Plate is required"), 1);
        if (!mo)
          return toast(
            T(
              "La placa debe ser de una moto registrada en el sistema",
              "The plate must belong to a registered bike",
            ),
            1,
          );
        data.plate = pl;
        data.bike = mo.marca + " " + mo.modelo;
      }
      data.source = "inventario";
    }
    if (type === "venta") {
      data.disc = num($("[data-disc]", m).value);
      data.customer = $("[data-cli]", m).value;
      const ob = $("[data-obs]", m);
      if (ob && ob.checked) {
        data.obsequio = true;
        data.disc = 0;
      }
      const iv = $("[data-ivav]", m);
      if (iv && num(iv.value)) data.ivaPct = num(iv.value);
    }
    if (type === "entrada") data.supplier = $("[data-sup]", m).value;
    if (type === "ajuste") data.reason = $("[data-reason]", m).value;
    const row = {
      type,
      product_id: p,
      loc: $("[data-l]", m).value,
      qty: num($("[data-q]", m).value),
      data,
    };
    if (type === "traslado") row.to_loc = $("[data-to]", m).value;
    const { error } = await SB.from("movements").insert(row);
    if (error) return toast(errMsg(error), 1);
    m.remove();
    toast(
      type === "consumo" && motoBy(data.plate)
        ? T(
            "Consumo registrado y cargado a la hoja de vida de ",
            "Consumption recorded and added to the service record of ",
          ) + data.plate
        : T("Movimiento registrado", "Movement recorded"),
    );
    S.inv.stale = true;
    done && done();
  });
}

function invProductForm(p, done) {
  const isNew = !p;
  p = p || {
    kind: "interno",
    unit: "Unidad",
    pcs: 1,
    base: { MED: 0, BOG: 0 },
    min: { MED: 0, BOG: 0 },
    app: [],
  };
  const cost = S.inv.cost[p.id];
  /* Sugiere lo ya usado, para no crear la misma categoría escrita de dos formas */
  const campo = (k, l, v, { c = "w2", extra = "", lista } = {}) => {
    const usados =
      lista && [...new Set(S.inv.prods.flatMap(lista).filter(Boolean))].sort();
    return `<div class="f ${c}"><label for="iv-${k}">${l}</label><input id="iv-${k}" data-k="${k}" ${usados ? `list="ivl-${k}"` : ""} ${extra} value="${esc(v)}">${usados ? `<datalist id="ivl-${k}">${usados.map((u) => `<option value="${esc(u)}">`).join("")}</datalist>` : ""}</div>`;
  };
  const sede = (l) =>
    campo(
      "ub" + l,
      `${T("Ubicación en", "Location in")} ${sedeN(l)}`,
      lugar(p, l),
      {
        c: isNew ? "w2" : "w3",
        lista: (x) => Object.values(x.ubicacion || {}),
      },
    ) +
    campo(
      "min" + l,
      `${T("Mínimo en", "Minimum in")} ${sedeN(l)}`,
      minimo(p, l),
      { c: isNew ? "w2" : "w3", extra: 'inputmode="decimal"' },
    ) +
    (isNew
      ? campo(
          "base" + l,
          `${T("Cantidad inicial en", "Opening qty in")} ${sedeN(l)}`,
          0,
          { extra: 'inputmode="decimal"' },
        )
      : "");
  const h = `<form class="form"><div class="fsec">${T("Artículo", "Item")}</div>
  ${campo("desc", `${T("Descripción", "Description")} <span class="req">*</span>`, p.desc, { c: "w4" })}${campo("code", T("Código", "Code"), p.code)}
  <div class="f w2"><label for="iv-kind">${T("Tipo", "Type")}</label><select id="iv-kind" data-k="kind">${Object.entries(
    KIND(),
  )
    .map(
      ([k, v]) =>
        `<option value="${k}" ${p.kind === k ? "selected" : ""}>${v}</option>`,
    )
    .join(
      "",
    )}</select><div class="hint">${T("Define si se puede vender, usar en el taller o ambas", "Sets whether it can be sold, used in the shop, or both")}</div></div>${campo("cat", T("Categoría", "Category"), p.cat, { lista: (x) => x.cat })}${campo("subcat", T("Subcategoría", "Subcategory"), p.subcat, { lista: (x) => x.subcat })}
  ${campo("brand", T("Marca", "Brand"), p.brand, { lista: (x) => x.brand })}${campo("unit", T("Unidad", "Unit"), p.unit, { lista: (x) => x.unit })}${campo("pcs", T("Piezas por unidad", "Pieces per unit"), p.pcs, { extra: 'inputmode="decimal"' })}
  ${campo("app", T("Aplicación (vehículos, separados por coma)", "Fitment (comma separated)"), (p.app || []).join(", "), { c: "w4" })}<div class="f w2"><label for="iv-condicion">${T("Estado", "Condition")}</label><select id="iv-condicion" data-k="condicion"><option value="Nuevo" ${p.condicion !== "Usado" ? "selected" : ""}>${T("Nuevo", "New")}</option><option value="Usado" ${p.condicion === "Usado" ? "selected" : ""}>${T("Usado", "Used")}</option></select></div>
  <div class="fsec">${T("Precios", "Prices")}</div>
  ${campo("price", T("Precio de venta", "Sale price"), p.price ? mIn(p.price) : "", { extra: "data-money" })}${campo("maxDisc", T("Descuento máx. %", "Max discount %"), p.maxDisc ?? 0, { extra: 'inputmode="decimal"' })}
  ${can("viewCost") ? `<div class="f w2"><label for="iv-cost">${T("Precio de compra", "Purchase cost")} 🔒</label><input id="iv-cost" data-cost data-money value="${cost != null ? mIn(cost) : ""}"></div>` : ""}
  <div class="fsec">${T("Existencias por sede", "Stock by location")}</div>
  ${sede("MED")}${sede("BOG")}<div class="f w6 hint">${T("Al llegar al mínimo, el artículo aparece como “Bajo el mínimo”. Con 0 no se avisa.", "At the minimum, the item shows as “Below minimum”. 0 means no warning.")}</div>
  <div class="fsec">${T("Notas", "Notes")}</div>${campo("notes", T("Notas", "Notes"), p.notes, { c: "w6" })}</form>`;
  const m = modal(
    isNew ? T("Nuevo artículo", "New item") : T("Editar artículo", "Edit item"),
    h,
    {
      foot: `${!isNew ? `<button class="btn danger" data-arch>${T("Archivar", "Archive")}</button>` : ""}<span style="flex:1"></span><button class="btn" data-x>${T("Cancelar", "Cancel")}</button><button class="btn pri" data-ok>${T("Guardar", "Save")}</button>`,
    },
  );
  m.addEventListener("input", (e) => {
    if (e.target.matches("[data-money]")) {
      moneyFmt(e.target, e);
    }
  });
  const save = async (arch) => {
    const g = (k) => $(`[data-k="${k}"]`, m)?.value ?? "";
    const d = Object.assign({}, p);
    delete d.id;
    Object.assign(d, {
      desc: g("desc").trim(),
      code: g("code").trim(),
      kind: g("kind"),
      cat: g("cat"),
      subcat: g("subcat"),
      brand: g("brand"),
      unit: g("unit"),
      pcs: num(g("pcs")) || 1,
      app: g("app")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      price: num(g("price")),
      maxDisc: num(g("maxDisc")),
      notes: g("notes"),
      min: { MED: num(g("minMED")), BOG: num(g("minBOG")) },
      ubicacion: Object.fromEntries(
        [
          ["MED", g("ubMED").trim()],
          ["BOG", g("ubBOG").trim()],
        ].filter((x) => x[1]),
      ),
      condicion: g("condicion") || "Nuevo",
      updatedAt: new Date().toISOString(),
      updatedBy: S.me.email,
    });
    if (isNew) {
      d.base = { MED: num(g("baseMED")), BOG: num(g("baseBOG")) };
      d.createdAt = d.updatedAt;
      d.archived = false;
    }
    if (arch) d.archived = true;
    if (!d.desc)
      return toast(
        T("La descripción es obligatoria", "Description is required"),
        1,
      );
    const id = isNew ? "p" + Date.now().toString(36) : p.id;
    const { error } = await SB.from("products").upsert({ id, data: d });
    if (error) return toast(errMsg(error), 1);
    const c = $("[data-cost]", m);
    if (c && c.value !== "") {
      const { error: ec } = await SB.from("costs").upsert({
        product_id: id,
        cost: num(c.value),
        note: "",
      });
      if (ec)
        toast(
          T(
            "El artículo se guardó, pero el costo no: ",
            "Item saved, but the cost was not: ",
          ) + errMsg(ec),
          1,
        );
    }
    m.remove();
    toast(T("Guardado", "Saved"));
    S.inv.stale = true;
    done && done();
  };
  $("[data-ok]", m).onclick = () => save(false);
  const a = $("[data-arch]", m);
  if (a)
    a.onclick = unaVez(async () => {
      if (
        await confirmBox(
          T(
            "¿Archivar este artículo? Dejará de aparecer en el inventario.",
            "Archive this item? It will no longer appear in inventory.",
          ),
        )
      )
        save(true);
    });
}

export { invMoveForm, invProductForm };
