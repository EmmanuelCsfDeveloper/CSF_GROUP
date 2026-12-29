import { load, motoBy } from "../../core/data.js";
import { T } from "../../core/i18n.js";
import { ic } from "../../core/icons.js";
import { lvl } from "../../core/permissions.js";
import { MODS } from "../../core/registro.js";
import { $, $$, esc, money, num, toast } from "../../core/utils.js";
import { subHtml } from "../../ui/form.js";

/* ===== Reparto de un gasto entre varias motos ===== */
function gastoRepartoUI(d, form) {
  const wrap = $('[data-wrap="reparto"]', form);
  if (!wrap) return;
  if (!wrap.dataset.tools) {
    wrap.dataset.tools = 1;
    const tl = document.createElement("div");
    tl.className = "rep-tools";
    tl.style.cssText =
      "display:flex;gap:8px;flex-wrap:wrap;align-items:flex-start;margin:0 0 8px";
    tl.innerHTML = `<textarea data-paste rows="1" placeholder="${esc(T("Pega o escribe varias placas: ABC12D, XYZ34E…", "Paste or type several plates: ABC12D, XYZ34E…"))}" style="flex:1 1 260px;min-height:38px;border:1px solid var(--g3);border-radius:6px;padding:8px 10px;resize:vertical"></textarea><button type="button" class="btn sm" data-paste-add>${ic("plus", 14)} ${T("Agregar placas", "Add plates")}</button><button type="button" class="btn sm" data-gps>${ic("bike", 14)} ${T("Todas las motos con GPS de la sede", "All bikes with GPS at this location")}</button><button type="button" class="btn sm ghost" data-clear-rep>${T("Vaciar lista", "Clear list")}</button>`;
    wrap.insertBefore(tl, wrap.querySelector(".sub"));
    const f = MODS.gastos.fields.find((x) => x.k === "reparto");
    const addPlates = (pls) => {
      const tb = $('[data-sub="reparto"] tbody', form);
      const have = new Set(
        $$('[data-c="placa"]', tb)
          .map((i) => i.value)
          .filter(Boolean),
      );
      $$("tr", tb).forEach((tr) => {
        if (!$('[data-c="placa"]', tr).value && !$(".cb-in", tr).value)
          tr.remove();
      });
      let n = 0;
      const html = [];
      for (const p of pls) {
        if (have.has(p)) continue;
        have.add(p);
        html.push(
          subHtml(f, [{ placa: p }]).match(/<tbody>([\s\S]*)<\/tbody>/)[1],
        );
        n++;
      }
      tb.insertAdjacentHTML("beforeend", html.join(""));
      form.dispatchEvent(new Event("change", { bubbles: true }));
      return n;
    };
    tl.addEventListener("click", async (e) => {
      if (e.target.closest("[data-paste-add]")) {
        const ta = $("[data-paste]", tl);
        const found = [
          ...new Set(
            (
              ta.value.toUpperCase().match(/[A-Z]{3}\s?\d{2}[A-Z0-9]?/g) || []
            ).map((x) => x.replace(/\s/g, "")),
          ),
        ];
        const ok = found.filter((p) => motoBy(p)),
          bad = found.filter((p) => !motoBy(p));
        const n = addPlates(ok);
        ta.value = bad.join(", ");
        toast(
          `${n} ${T("moto(s) agregada(s)", "bike(s) added")}${bad.length ? " · " + T("No están en el inventario: ", "Not in inventory: ") + bad.join(", ") : ""}`,
          !!bad.length,
        );
        return;
      }
      if (e.target.closest("[data-gps]")) {
        const sd = ($("[data-sede]", form) || {}).value || "MED";
        let list = [];
        if (lvl("motos") >= 1) {
          const all = await load("motos");
          list = all
            .filter(
              (r) =>
                r.sede === sd &&
                r.data.gps === "Sí" &&
                r.data.estado !== "Vendida",
            )
            .map((r) => r.data.placa);
        }
        if (!list.length)
          return toast(
            T(
              "No encontré motos con GPS en esta sede.",
              "No bikes with GPS found at this location.",
            ),
            1,
          );
        const n = addPlates(list.sort());
        toast(
          `${n} ${T("moto(s) con GPS agregada(s)", "bike(s) with GPS added")}`,
        );
        return;
      }
      if (e.target.closest("[data-clear-rep]")) {
        $('[data-sub="reparto"] tbody', form).innerHTML = "";
        form.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
  }
  if (d.multi !== "Sí") return;
  const rows = $$('[data-sub="reparto"] tbody tr', form),
    n = rows.length,
    total = Math.round(num(d.conIva));
  if (d.repartoModo !== "manual" && n) {
    const base = Math.floor(total / n);
    rows.forEach((tr, i) => {
      const v = i === n - 1 ? total - base * (n - 1) : base;
      const inp = $('[data-c="valor"]', tr);
      inp.value = v ? v.toLocaleString("es-CO") : "";
      inp.readOnly = true;
      inp.style.color = "var(--g7)";
    });
  } else
    rows.forEach((tr) => {
      const inp = $('[data-c="valor"]', tr);
      inp.readOnly = false;
      inp.style.color = "";
    });
  const s = rows.reduce((a, tr) => a + num($('[data-c="valor"]', tr).value), 0);
  const st = $('[data-subtot="reparto"]', form);
  if (st) {
    st.textContent = `${n} ${T("motos", "bikes")} · ${T("Repartido", "Allocated")} ${money(s)} ${T("de", "of")} ${money(total)}`;
    st.style.color = Math.abs(s - total) > 1 ? "var(--red)" : "var(--green)";
  }
}

const gastoShare = (d, p) => {
  if (d.multi === "Sí" && (d.reparto || []).length) {
    const x = d.reparto.find((y) => y.placa === p);
    return x ? num(x.valor) : 0;
  }
  return d.placa === p ? num(d.conIva) : 0;
};

export { gastoRepartoUI, gastoShare };
