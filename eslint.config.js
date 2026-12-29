import js from "@eslint/js";
import globals from "globals";

export default [
  {
    ignores: [
      "dist/",
      "public/vendor/",
      "test-results/",
      "playwright-report/",
      ".parity/",
    ],
  },
  js.configs.recommended,
  {
    files: ["src/**/*.js"],
    languageOptions: {
      sourceType: "module",
      globals: {
        ...globals.browser,
        /* Librerías que se cargan bajo demanda desde el CDN */
        html2canvas: "readonly",
        jsQR: "readonly",
        pdfjsLib: "readonly",
        Tesseract: "readonly",
        XLSX: "readonly",
      },
    },
    rules: {
      /* Código heredado: se tolera el estilo, no los errores de ejecución. */
      "no-empty": "off",
      "no-unused-vars": "off",
      "no-useless-escape": "off",
      "no-useless-assignment": "off",
      "no-control-regex": "off",
      /* saveRec y delRec se envuelven a propósito mediante setSaveRec / setDelRec. */
      "no-func-assign": "off",
    },
  },
  {
    files: ["*.js", "scripts/**", "tests/**"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
];
