import { motoBy, saveRec } from "../../core/data.js";
import { T, tr } from "../../core/i18n.js";
import { MODS } from "../../core/registro.js";
import { S } from "../../core/state.js";
import {
  $,
  $$,
  errMsg,
  esc,
  fd,
  mIn,
  norm,
  num,
  plateH,
  plateN,
  toast,
  uid,
} from "../../core/utils.js";
import { RES_ACTIVE } from "./modulo.js";
import { showReservaCard } from "./tarjetas.js";
import { resIssues } from "./validaciones.js";
import { CB_SRC } from "../../ui/combo.js";
import { confirmBox } from "../../ui/modal.js";

/* ===== Reservas: motos ordenadas por marca/modelo, búsqueda y reservas de grupo ===== */
const motoKey = (m) =>
  (norm(m.marca || "") + " " + norm(m.modelo || "")).trim();

const motoCmp = (a, b) =>
  motoKey(a).localeCompare(motoKey(b), "es", { numeric: true }) ||
  String(a.placa).localeCompare(String(b.placa));

const resFormCtx = () => {
  const ov = [...document.querySelectorAll(".ov")].pop();
  const g = (k) => {
    const e = ov && ov.querySelector(`[data-k="${k}"]`);
    return e ? e.value : "";
  };
  const sd = ov && ov.querySelector("[data-sede]");
  return {
    sede: (sd && sd.value) || (S._resCtx && S._resCtx.sede) || "MED",
    fRec: g("fRec"),
    fDev: g("fDev"),
    hRec: g("hRec"),
    hDev: g("hDev"),
    main: plateN(g("placa")),
  };
};

function resMotoOpts() {
  const c = resFormCtx();
  const used = new Set(
    [
      ...document.querySelectorAll(
        '.ov [data-sub="adicionales"] [data-c="placa"], .ov [data-k="placa"]',
      ),
    ]
      .map((i) => i.value)
      .filter(Boolean),
  );
  return S.motos
    .filter(
      (m) =>
        m.sede === c.sede && !["Vendida", "Uso personal"].includes(m.estado),
    )
    .slice()
    .sort(motoCmp)
    .map((m) => {
      let st = "",
        cl = "";
      if (c.fRec && c.fDev) {
        const iss = resIssues(
          {
            placa: m.placa,
            fRec: c.fRec,
            fDev: c.fDev,
            hRec: c.hRec,
            hDev: c.hDev,
          },
          c.sede,
          S._resCtx && S._resCtx.rec,
        );
        const c0 = iss.conf[0];
        cl = c0
          ? c0.data.estado === "Entregada"
            ? "alq"
            : "res"
          : iss.estado
            ? "no"
            : "ok";
        st = c0
          ? (c0.data.estado === "Entregada"
              ? "● " + T("alquilada", "rented")
              : "● " + T("reservada", "booked")) +
            " (" +
            String(c0.data.cliente).split(" ")[0] +
            " · " +
            fd(c0.data.fRec).slice(0, 5) +
            "→" +
            fd(c0.data.fDev).slice(0, 5) +
            ")"
          : iss.estado
            ? "⚠ " + tr(iss.estado)
            : iss.pyp.length
              ? "✓ " +
                T("disponible · pico y placa", "free · plate restriction")
              : "✓ " + T("disponible", "free");
      } else if (!["Disponible", "En venta"].includes(m.estado)) {
        st = "⚠ " + tr(m.estado);
        cl = "no";
      }
      return [
        m.placa,
        `${m.placa} — ${((m.marca || "") + " " + (m.modelo || "")).trim()}${st ? " · " + st : ""}${used.has(m.placa) && m.placa !== c.main ? " · " + T("ya elegida", "already picked") : ""}`,
        `${m.marca} ${m.modelo} ${m.color || ""}`,
        cl,
      ];
    });
}

function resGroup(rec) {
  const d = rec.data;
  if (!d.grupoId) return [rec];
  const g = (S.cache.reservas || []).filter(
    (r) => r.data.grupoId === d.grupoId,
  );
  if (!g.find((r) => r.id === rec.id)) g.push(rec);
  return g.sort(
    (a, b) =>
      (a.data.grupoRol === "Titular" ? 0 : 1) -
        (b.data.grupoRol === "Titular" ? 0 : 1) ||
      String(a.data.placa).localeCompare(b.data.placa),
  );
}

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installReservasSelectorMotos() {
  CB_SRC.resMoto = resMotoOpts;

  (function () {
    const M = MODS.reservas;
    const pf = M.fields.find((f) => f.k === "placa");
    pf.combo = 1;
    const i = M.fields.findIndex((f) => f.k === "modelo");
    M.fields.splice(i + 1, 0, {
      k: "adicionales",
      l: [
        "Motos adicionales para el mismo grupo (una persona responsable por moto)",
        "Additional bikes for the same group (one responsible person per bike)",
      ],
      t: "list",
      cols: [
        {
          k: "placa",
          l: [
            "Moto (escribe placa, marca o referencia)",
            "Bike (type plate, make or model)",
          ],
          t: "sel",
          search: 1,
          opts: () => resMotoOpts(),
        },
        {
          k: "responsable",
          l: ["Persona que la tomará", "Person riding it"],
          w: "200px",
        },
        { k: "docResp", l: ["Documento", "ID"], w: "130px" },
        {
          k: "tarifa",
          l: ["Tarifa / día", "Daily rate"],
          t: "money",
          w: "130px",
        },
      ],
      addL: ["Agregar otra moto al grupo", "Add another bike to the group"],
      show: (d) => !d.codigo,
      hint: [
        "Se crea una reserva por cada moto, con las mismas fechas y el mismo contacto. En el comprobante se indica que cada persona debe presentarse a firmar como responsable de su moto.",
        "A booking is created per bike with the same dates and contact. The confirmation states each person must come to sign as responsible for their bike.",
      ],
    });
    const oldChange = M.onChange;
    M.onChange = (d, form, ctx) => {
      S._resCtx = ctx;
      oldChange(d, form, ctx);
      $$('[data-sub="adicionales"] tbody tr', form).forEach((tr) => {
        const h = $('[data-c="placa"]', tr),
          t = $('[data-c="tarifa"]', tr);
        if (h && h.value && t && !t.value && tr.dataset.tp !== h.value) {
          tr.dataset.tp = h.value;
          const mb = motoBy(h.value);
          const full = (S.cache.motos || []).find(
            (x) => x.data.placa === h.value,
          );
          const dv = num(mb && mb.diaria_ref) || num(full && full.data.diaria);
          if (dv) t.value = mIn(dv);
        }
      });
    };
    const oldBefore = M.beforeSave;
    M.beforeSave = async (d, rec, ctx) => {
      const extras = (d.adicionales || []).filter((x) => x.placa);
      delete d.adicionales;
      S._resPending = null;
      if (extras.length && !rec) {
        const pl = [d.placa, ...extras.map((x) => x.placa)];
        const dup = pl.filter((p, i) => pl.indexOf(p) !== i);
        if (dup.length) {
          toast(
            T("Moto repetida en el grupo: ", "Duplicate bike in group: ") +
              [...new Set(dup)].join(", "),
            1,
          );
          return false;
        }
        const probs = [];
        for (const x of extras) {
          const iss = resIssues(
            Object.assign({}, d, { placa: x.placa }),
            ctx.sede,
            null,
          );
          if (iss.conf.length)
            probs.push(
              `• ${x.placa}: ${iss.conf.map((c) => `${esc(c.data.cliente)} ${fd(c.data.fRec)}–${fd(c.data.fDev)}`).join("; ")}`,
            );
          if (iss.estado) probs.push(`• ${x.placa}: ${esc(tr(iss.estado))}`);
        }
        if (
          probs.length &&
          !(await confirmBox(
            `<b>${T("Algunas motos adicionales tienen novedades:", "Some additional bikes have issues:")}</b><br>${probs.join("<br>")}<br><br>${T("¿Crear la reserva de grupo de todas formas?", "Create the group booking anyway?")}`,
          ))
        )
          return false;
      }
      const r = await oldBefore(d, rec, ctx);
      if (r === false) return false;
      if (extras.length && !rec) {
        d.grupoId = d.grupoId || "G" + uid();
        d.grupoN = extras.length + 1;
        d.grupoRol = "Titular";
        S._resPending = {
          extras,
          base: Object.assign({}, d),
          sede: ctx.sede,
        };
      }
      return r;
    };
    M.afterSave = async (row, prev) => {
      const P = S._resPending;
      S._resPending = null;
      if (!prev && P && P.extras.length) {
        let ok = 0;
        for (const x of P.extras) {
          const m = motoBy(x.placa);
          const full = (S.cache.motos || []).find(
            (z) => z.data.placa === x.placa,
          );
          const tarifa =
            num(x.tarifa) ||
            num(m && m.diaria_ref) ||
            num(full && full.data.diaria) ||
            num(P.base.tarifa);
          const dx = Object.assign({}, P.base, {
            placa: x.placa,
            modelo: m ? (m.marca + " " + m.modelo).trim() : "",
            tarifa,
            tarifaBase: num(m && m.diaria_ref) || tarifa,
            total: Math.round(num(P.base.dias) * tarifa),
            responsable: x.responsable || "",
            docResp: x.docResp || "",
            grupoRol: "Acompañante",
            codigo: "R" + uid(),
          });
          const iss = resIssues(dx, P.sede, null);
          const nts = [];
          if (iss.pyp.length)
            nts.push(
              `⚠ ${T("Pico y placa", "Plate restriction")}: ${iss.pyp.map(fd).join(", ")}`,
            );
          if (iss.conf.length)
            nts.push(
              `⚠ ${T("Cruce con reserva", "Overlaps booking")}: ${iss.conf.map((c) => c.data.cliente).join("; ")}`,
            );
          dx.novedades = nts.join("\n");
          try {
            await saveRec("reservas", null, dx, P.sede, x.placa);
            ok++;
          } catch (e) {
            toast(errMsg(e) + " · " + x.placa, 1);
          }
        }
        toast(
          `${T("Reserva de grupo creada", "Group booking created")}: ${ok + 1} ${T("motos", "bikes")}`,
        );
      }
      if (!prev && RES_ACTIVE(row.data)) showReservaCard(row);
    };
    const cols = M.cols;
    const ci = cols.findIndex((c) => c.k === "placa");
    if (ci >= 0) {
      const oc = cols[ci];
      cols[ci] = Object.assign({}, oc, {
        f: (r, d) =>
          (oc.f ? oc.f(r, d) : plateH(d.placa)) +
          (d.grupoId
            ? ` <span class="pill blue" title="${T("Reserva de grupo", "Group booking")}">${T("Grupo", "Group")} ${d.grupoN || ""}</span>`
            : ""),
      });
    }
  })();
}

export {
  motoKey,
  motoCmp,
  resFormCtx,
  resMotoOpts,
  resGroup,
  installReservasSelectorMotos,
};
