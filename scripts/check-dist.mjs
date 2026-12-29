/* Última revisión de lo que se va a publicar. */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const DIST = "dist";
const KB = 1024;
const errors = [];
const html = readFileSync(join(DIST, "index.html"), "utf8");
const version = readFileSync("src/app/version.js", "utf8").match(
  /const APP_VERSION = "([^"]+)"/,
)[1];

for (const [, url] of html.matchAll(/(?:src|href)="(\/[^"]+)"/g))
  if (!existsSync(join(DIST, url)))
    errors.push(`index.html apunta a ${url}, que no existe`);
/* src/main.js la carga por su cuenta, así que no aparece en index.html. */
const vendor = readFileSync("src/main.js", "utf8").match(
  /"(\/vendor\/[^"]+)"/,
)?.[1];
if (!vendor || !existsSync(join(DIST, vendor)))
  errors.push(`src/main.js carga ${vendor}, que no existe`);
const manifest = JSON.parse(
  readFileSync(join(DIST, "manifest.webmanifest"), "utf8"),
);
for (const { src } of manifest.icons)
  if (!existsSync(join(DIST, src)))
    errors.push(`El manifiesto apunta a ${src}, que no existe`);
if (html.match(/const APP_VERSION='([^']+)'/)?.[1] !== version)
  errors.push(
    "index.html no lleva la marca de versión: los usuarios no verían el aviso de actualización",
  );

/* Presupuesto: evita que el paquete vuelva a crecer sin que nadie lo note. */
const budget = (name, size, max) => {
  console.log(`${name}: ${Math.round(size / KB)} KB (máximo ${max} KB)`);
  if (size > max * KB) errors.push(`${name} supera su presupuesto`);
};
budget("index.html", Buffer.byteLength(html), 20);
const assets = readdirSync(join(DIST, "assets")).map((f) =>
  join(DIST, "assets", f),
);
const total = (ext) =>
  assets
    .filter((f) => f.endsWith(ext))
    .reduce((s, f) => s + statSync(f).size, 0);
budget("JavaScript", total(".js"), 1400);
budget("CSS", total(".css"), 40);

/* La clave pública (anon) puede ir en el navegador; una service_role, jamás. */
for (const f of assets.filter((f) => f.endsWith(".js")))
  for (const [jwt] of readFileSync(f, "utf8").matchAll(
    /eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/g,
  )) {
    const { role } = JSON.parse(Buffer.from(jwt.split(".")[1], "base64url"));
    if (role !== "anon")
      errors.push(`${f} contiene una clave con rol "${role}"`);
  }

if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log("dist/ listo para publicar.");
