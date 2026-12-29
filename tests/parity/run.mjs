/* Compara la versión compilada (dist/) con una versión de referencia monolítica guardada en git.
   Recorre cada pantalla, pulsa cada botón en ambas y exige el mismo DOM y las mismas escrituras.

   Uso: npm run build && npm run test:parity [-- <ref de git>]   (por defecto 402a085) */
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium } from "@playwright/test";
import { mockSupabase } from "../support/mock-supabase.js";

const REF = process.argv[2] || "402a085";
const WORKERS = +(process.env.PARITY_WORKERS || 6);
const legacy = execFileSync("git", ["show", `${REF}:index.html`], {
  maxBuffer: 1e8,
});
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
};

const serve = (handler) =>
  new Promise((ok) => {
    const s = createServer(handler).listen(0, "127.0.0.1", () =>
      ok(`http://127.0.0.1:${s.address().port}/`),
    );
    s.unref();
  });
const urls = {
  antes: await serve((q, r) => {
    r.setHeader("content-type", "text/html");
    r.end(legacy);
  }),
  ahora: await serve((q, r) => {
    const p = new URL(q.url, "http://x").pathname;
    const f = join("dist", p === "/" ? "index.html" : p);
    if (!existsSync(f)) return r.writeHead(404).end();
    r.setHeader(
      "content-type",
      TYPES[extname(f)] || "application/octet-stream",
    );
    r.end(readFileSync(f));
  }),
};
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL });

const CLICKABLE =
  "#view button, #view tr[data-id], #view [data-id], #view a[href='#'], #view summary, #view .kpi, #view select";

async function open(
  url,
  route,
  lang = "es",
  viewport = { width: 1366, height: 900 },
) {
  const ctx = await browser.newContext({
    viewport,
    locale: "es-CO",
    timezoneId: "America/Bogota",
  });
  const page = await ctx.newPage();
  const mock = await mockSupabase(page);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on(
    "console",
    (m) =>
      m.type() === "error" &&
      !/ERR_FAILED|Failed to load/.test(m.text()) &&
      errors.push(m.text().split("\n")[0]),
  );
  page.on("dialog", (d) => d.accept());
  await page.addInitScript((l) => {
    localStorage.setItem("csf_lang", l);
    window.__printed = [];
    window.open = (u) => {
      const w = {
        document: { write: (h) => window.__printed.push(h), close() {} },
        focus() {},
        print() {},
        close() {},
      };
      if (u) window.__printed.push("URL " + u);
      return w;
    };
  }, lang);
  await page.goto(url + "#" + route);
  await settle(page);
  return { ctx, page, mock, errors };
}

async function settle(page) {
  let last = "";
  for (let i = 0, same = 0; i < 60 && same < 3; i++) {
    await page.waitForTimeout(100);
    const now = await page.evaluate(
      () =>
        document.querySelector("#app").className +
        document.body.innerHTML.length +
        (document.querySelector("#view .spin") ? "s" + performance.now() : ""),
    );
    same = now === last ? same + 1 : 0;
    last = now;
  }
}

/* El CSS copiado a las ventanas de impresión se serializa distinto; aquí solo se exige que exista
   (tests/e2e/impresion.spec.js comprueba que se aplique). */
const snapshot = async ({ page, mock, errors }) => {
  const s = await page.evaluate(() => ({
    title: document.title,
    hash: location.hash,
    printed: window.__printed.map((h) =>
      h.replace(/<style>[\s\S]*?<\/style>/g, (m) =>
        m.length > 9000 ? "<style>APP</style>" : m,
      ),
    ),
    html: ["#nav", "#top", "#view", "#toasts", ".ov", ".drawer"]
      .flatMap((q) => [...document.querySelectorAll(q)])
      .map((e) => e.outerHTML)
      .join("\n")
      /* Único marcado cambiado a propósito: onclick en línea → delegación. */
      .replaceAll('onclick="motosHistImport()"', 'data-hist-import=""'),
    values: [...document.querySelectorAll("input,select,textarea")]
      .map((e) => (e.type === "checkbox" ? e.checked : e.value))
      .join("|"),
  }));
  return {
    ...s,
    writes: JSON.stringify(mock.writes),
    errors: errors.join("\n"),
  };
};

const diffs = [];
const stats = {
  pantallas: 0,
  clics: 0,
  imagenes: 0,
  impresiones: 0,
  escrituras: 0,
  erroresPrevios: new Set(),
};
function compare(label, a, b) {
  stats.impresiones += b.printed.length;
  stats.escrituras += JSON.parse(b.writes).length;
  if (a.errors && a.errors === b.errors)
    stats.erroresPrevios.add(
      `${label.split(" ")[0]}: ${a.errors.split("\n")[0]}`,
    );
  for (const k of Object.keys(a)) {
    const x = String(a[k]),
      y = String(b[k]);
    if (x === y) continue;
    let i = 0;
    while (x[i] === y[i]) i++;
    diffs.push(
      `${label} · ${k}\n   antes: ${x.slice(Math.max(0, i - 80), i + 120)}\n   ahora: ${y.slice(Math.max(0, i - 80), i + 120)}`,
    );
  }
}

const both = (fn) => Promise.all([fn(urls.antes), fn(urls.ahora)]);
const probe = await open(urls.antes, "inicio");
const routes = await probe.page.$$eval("#nav a", (as) =>
  as.map((a) => a.dataset.r),
);
await probe.ctx.close();
if (routes.length < 20)
  throw new Error("La versión de referencia no arrancó: " + routes);

const jobs = [];
for (const route of routes) {
  for (const [lang, vp] of [
    ["es"],
    ["en"],
    ["es", { width: 390, height: 844 }],
  ])
    jobs.push(async () => {
      const [a, b] = await both((u) => open(u, route, lang, vp));
      const label = `${route} [${lang}${vp ? " móvil" : ""}]`;
      compare(label, await snapshot(a), await snapshot(b));
      const [x, y] = await Promise.all(
        [a, b].map((s) => s.page.screenshot({ animations: "disabled" })),
      );
      if (!x.equals(y)) diffs.push(`${label} · captura de pantalla distinta`);
      stats.pantallas++;
      stats.imagenes++;
      await Promise.all([a.ctx.close(), b.ctx.close()]);
    });
  jobs.push(async () => {
    const first = await open(urls.antes, route);
    const n = Math.min(await first.page.locator(CLICKABLE).count(), 70);
    await first.ctx.close();
    for (let i = 0; i < n; i++)
      jobs.push(async () => {
        const [a, b] = await both(async (u) => {
          const s = await open(u, route);
          const el = s.page.locator(CLICKABLE).nth(i);
          s.what = await el
            .evaluate((e) => {
              const d = `${e.tagName} ${(e.innerText || "").slice(0, 30).replace(/\s+/g, " ")}`;
              if (e.tagName === "SELECT") {
                e.selectedIndex = e.options.length - 1;
                e.dispatchEvent(new Event("input", { bubbles: true }));
                e.dispatchEvent(new Event("change", { bubbles: true }));
              } else e.click();
              return d;
            })
            .catch(() => "no disponible");
          await settle(s.page);
          /* Si se abrió un formulario, se guarda tal cual: valida obligatorios y escrituras. */
          const save = s.page.locator(".ov .btn.pri").last();
          s.mid = await snapshot(s);
          if (await save.count()) {
            await save.evaluate((e) => e.click()).catch(() => {});
            await settle(s.page);
          }
          return s;
        });
        const label = `${route} #${i} ${a.what}`;
        compare(label, a.mid, b.mid);
        compare(label + " → guardar", await snapshot(a), await snapshot(b));
        stats.clics++;
        await Promise.all([a.ctx.close(), b.ctx.close()]);
      });
  });
}
let next = 0;
let active = 0;
await Promise.all(
  Array.from({ length: WORKERS }, async () => {
    while (next < jobs.length || active) {
      if (next >= jobs.length) {
        await new Promise((r) => setTimeout(r, 100));
        continue;
      }
      const job = jobs[next++];
      active++;
      try {
        await job();
      } catch (e) {
        diffs.push("fallo del comparador: " + e.message.split("\n")[0]);
      }
      active--;
    }
  }),
);
await browser.close();
console.log({
  ...stats,
  rutas: routes.length,
  erroresPrevios: [...stats.erroresPrevios],
});
if (diffs.length) {
  console.error(
    `\n${diffs.length} diferencias:\n` + diffs.slice(0, 40).join("\n"),
  );
  process.exit(1);
}
console.log("Sin diferencias.");
process.exit(0);
