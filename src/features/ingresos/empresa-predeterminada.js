import { MODS } from "../../core/registro.js";
import { $ } from "../../core/utils.js";

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installIngresosEmpresaPredeterminada() {
  /* Registros anteriores sin empresa (todos son de CSF Rentals): al editarlos la empresa se preselecciona sola, sin pedirla */
  for (const mk of ["ingresos", "gastos"])
    (function (M) {
      if (!M || M._empPre) return;
      M._empPre = 1;
      const oc = M.onChange;
      M.onChange = (d, form, ctx) => {
        const s = $('[data-k="empresa"]', form);
        if (s && !s.value && !s.dataset.pre) {
          s.dataset.pre = "1";
          const v =
            (ctx &&
              ctx.rec &&
              ctx.rec.data &&
              String(ctx.rec.data.empresa || "").trim()) ||
            "CSF Rentals";
          if ([...s.options].some((o) => o.value === v)) {
            s.value = v;
            d.empresa = v;
          }
        }
        if (oc) oc(d, form, ctx);
        if (s && s.dataset.pre === "1" && s.value && !s.dataset.pre2) {
          s.dataset.pre2 = "1";
          s.dispatchEvent(new Event("change", { bubbles: true }));
        }
      };
    })(MODS[mk]);
}

export { installIngresosEmpresaPredeterminada };
