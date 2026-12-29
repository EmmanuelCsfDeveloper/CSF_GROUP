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

export default defineConfig(({ mode }) => ({
  plugins: [versionMarker(), mode === "demo" && demoServer()],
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
