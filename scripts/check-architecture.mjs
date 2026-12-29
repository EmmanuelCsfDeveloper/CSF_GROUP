/* Reglas que mantienen segura la división en módulos:
   1. Un módulo solo declara al evaluarse; sus efectos van en install*.
   2. Todo install* está registrado una sola vez en src/app/bootstrap.js.
   3. Todo import relativo existe y exporta ese nombre.
   4. Un valor importado que se usa al evaluar el módulo no puede venir de un ciclo de imports
      (daría "Cannot access before initialization" según el orden de carga).
   5. Sin manejadores en línea que llamen funciones: los módulos no crean globales. */
import { globSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "acorn";
import { full } from "acorn-walk";
import { analyze } from "eslint-scope";

const SRC = fileURLToPath(new URL("../src", import.meta.url));
const ENTRY = new Set(["main.js"]);
const errors = [];
const mods = new Map();
const isFn = (n) => /Function/.test(n.type);

for (const rel of globSync("**/*.js", { cwd: SRC }).map((f) =>
  f.replaceAll("\\", "/"),
)) {
  const code = readFileSync(join(SRC, rel), "utf8");
  const ast = parse(code, {
    ecmaVersion: "latest",
    sourceType: "module",
    ranges: true,
    locations: true,
  });
  const m = {
    imports: new Map(),
    deps: new Set(),
    exports: new Map(),
    eager: [],
    installs: [],
  };
  mods.set(rel, m);
  const kinds = new Map();
  for (const node of ast.body) {
    const decl =
      node.type === "ExportNamedDeclaration" && node.declaration
        ? node.declaration
        : node;
    if (node.type === "ImportDeclaration") {
      if (
        !node.source.value.startsWith(".") ||
        /\?|\.css$/.test(node.source.value)
      )
        continue;
      const target = relative(
        SRC,
        join(SRC, dirname(rel), node.source.value),
      ).replaceAll("\\", "/");
      m.deps.add(target);
      for (const s of node.specifiers)
        m.imports.set(s.local.name, { target, name: s.imported?.name });
    } else if (decl.type === "FunctionDeclaration") {
      kinds.set(decl.id.name, "function");
      if (/^install[A-Z]/.test(decl.id.name)) m.installs.push(decl.id.name);
    } else if (decl.type === "VariableDeclaration") {
      for (const d of decl.declarations)
        if (d.id.type === "Identifier") kinds.set(d.id.name, "value");
    } else if (!/^Export/.test(node.type) && !ENTRY.has(rel)) {
      errors.push(
        `${rel}:${node.loc.start.line} efecto al cargar el módulo; muévelo a su función install*`,
      );
    }
    if (decl !== node)
      for (const n of kinds.keys()) m.exports.set(n, kinds.get(n));
    if (node.specifiers && node.type === "ExportNamedDeclaration")
      for (const s of node.specifiers)
        m.exports.set(s.exported.name, s.local.name);
  }
  for (const [n, k] of m.exports)
    if (kinds.has(k)) m.exports.set(n, kinds.get(k));

  const invoked = new Set();
  const lazy = [];
  full(ast, (n) => {
    if (n.type === "CallExpression" && isFn(n.callee)) invoked.add(n.callee);
  });
  full(ast, (n) => {
    if (isFn(n) && !invoked.has(n)) lazy.push(n.range);
  });
  const scope = analyze(ast, { ecmaVersion: 2022, sourceType: "module" })
    .globalScope.childScopes[0];
  for (const v of scope.variables)
    if (m.imports.has(v.name))
      for (const r of v.references) {
        const at = r.identifier.range[0];
        if (!lazy.some(([a, b]) => a <= at && at < b))
          m.eager.push({ name: v.name, line: r.identifier.loc.start.line });
      }
  for (const [i, line] of code.split("\n").entries())
    if (
      /<[a-z][^>]*\son(click|change|input|key\w+|load|error|submit)=\\?["'](?!return false)/.test(
        line,
      )
    )
      errors.push(
        `${rel}:${i + 1} manejador en línea; usa delegación de eventos`,
      );
}

const reach = (from) => {
  const seen = new Set();
  const stack = [...mods.get(from).deps];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f) || !mods.has(f)) continue;
    seen.add(f);
    stack.push(...mods.get(f).deps);
  }
  return seen;
};
for (const [rel, m] of mods) {
  for (const [local, { target, name }] of m.imports) {
    if (!mods.has(target)) errors.push(`${rel}: no existe ${target}`);
    else if (!mods.get(target).exports.has(name))
      errors.push(`${rel}: ${target} no exporta ${name} (${local})`);
  }
  for (const { name, line } of m.eager) {
    const { target, name: exported } = m.imports.get(name);
    if (
      mods.get(target)?.exports.get(exported) === "value" &&
      reach(target).has(rel) &&
      !ENTRY.has(rel)
    )
      errors.push(
        `${rel}:${line} usa ${name} al cargar y ${target} forma un ciclo con este módulo`,
      );
  }
}
const list = readFileSync(join(SRC, "app/bootstrap.js"), "utf8").match(
  /INSTALADORES = \[([\s\S]*?)\]/,
)[1];
const registered = list.match(/install\w+/g) || [];
for (const [rel, m] of mods)
  for (const name of m.installs) {
    const n = registered.filter((x) => x === name).length;
    if (n !== 1)
      errors.push(
        `${rel}: ${name} aparece ${n} veces en bootstrap.js (debe ser 1)`,
      );
  }

if (errors.length) {
  console.error(
    errors.join("\n") + `\n\n${errors.length} problema(s) de arquitectura.`,
  );
  process.exit(1);
}
console.log(
  `Arquitectura correcta: ${mods.size} módulos, ${registered.length} instaladores.`,
);
