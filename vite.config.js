import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { demoServer } from "./scripts/demo-server.js";

/* Los clientes ya abiertos consultan index.html y buscan exactamente este texto para avisar
   que hay una versión nueva (src/app/version.js). El formato, con comillas simples y sin
   espacios, es parte del contrato: no cambiarlo. */
function versionMarker() {
  return {
    name: "csf-version-marker",
    transformIndexHtml(html) {
      const source = readFileSync(
        new URL("./src/app/version.js", import.meta.url),
        "utf8",
      );
      const version = source.match(/const APP_VERSION = "([^"]+)"/)?.[1];
      if (!version) throw new Error("No se encontró APP_VERSION en version.js");
      return html.replace(
        "</head>",
        `  <!-- const APP_VERSION='${version}' -->\n  </head>`,
      );
    },
  };
}

/* Con sesión guardada, index.html descarga a la vez lo que src/main.js pediría en fila. */
function precarga() {
  return {
    name: "csf-precarga",
    transformIndexHtml: {
      order: "post",
      handler(html, { bundle }) {
        const lee = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
        const links = [];
        if (bundle) {
          const chunks = Object.values(bundle);
          const app = chunks.find((c) => c.name === "bootstrap");
          const vendor = lee("./src/main.js").match(/"(\/vendor\/[^"]+)"/)?.[1];
          const sb = lee("./src/core/config.js").match(
            /SB_URL = "([^"]+)"/,
          )?.[1];
          if (!app || !vendor || !sb) throw new Error("Precarga incompleta");
          links.push({ rel: "preconnect", href: sb, crossorigin: "" });
          links.push({ rel: "preload", as: "script", href: vendor });
          for (const f of [app.fileName, ...app.imports])
            links.push({ rel: "modulepreload", href: "/" + f });
        }
        if (!html.includes('"__PRECARGA__"'))
          throw new Error("index.html perdió la marca __PRECARGA__");
        return html.replace('"__PRECARGA__"', JSON.stringify(links));
      },
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [versionMarker(), precarga(), mode === "demo" && demoServer()],
  build: {
    target: ["es2020", "chrome87", "edge88", "firefox78", "safari14"],
    sourcemap: false,
    chunkSizeWarningLimit: 2000,
  },
  test: {
    include: ["tests/unit/**/*.test.js"],
    setupFiles: ["tests/unit/setup.js"],
    env: { TZ: "America/Bogota" },
  },
}));
