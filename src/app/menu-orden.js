/* Orden del menú elegido por cada usuario. Un menú es [{ g: apartado, k: [secciones] }].
   Incluye las secciones que el usuario no puede ver ahora: así conservan su lugar si después
   le dan permiso. Aquí solo se ordena; los permisos los decide ROUTES[k].show(). */

const porDefecto = (rutas, n) =>
  Array.from({ length: n }, (_, g) => ({
    g,
    k: rutas.filter((r) => r.g === g).map((r) => r.k),
  }));

/* Aplica lo guardado sobre el menú vigente: ignora lo que ya no existe y ubica lo nuevo
   junto a su vecino de siempre. */
function ordenarMenu(rutas, n, guardado) {
  const base = porDefecto(rutas, n);
  if (!Array.isArray(guardado)) return base;
  const existe = new Set(base.flatMap((x) => x.k));
  const puestas = new Set();
  const menu = [];
  for (const x of guardado) {
    if (!base[x?.g] || menu.some((y) => y.g === x.g)) continue;
    const k = (Array.isArray(x.k) ? x.k : []).filter(
      (c) => existe.has(c) && !puestas.has(c) && puestas.add(c),
    );
    menu.push({ g: x.g, k });
  }
  base.forEach(({ g }) => {
    if (!menu.some((y) => y.g === g))
      menu.splice(menu.findIndex((y) => y.g === g - 1) + 1, 0, { g, k: [] });
  });
  for (const { g, k } of base) {
    const destino = menu.find((y) => y.g === g).k;
    k.forEach((c, i) => {
      if (puestas.has(c)) return;
      const previa = k.slice(0, i).findLast((p) => destino.includes(p));
      destino.splice(previa ? destino.indexOf(previa) + 1 : 0, 0, c);
      puestas.add(c);
    });
  }
  return menu;
}

/* Lleva una sección al apartado g, antes de otra sección o al final. */
function moverSeccion(menu, c, g, antes) {
  if (c === antes) return menu;
  return menu.map((x) => {
    const k = x.k.filter((y) => y !== c);
    if (x.g === g) k.splice(antes ? k.indexOf(antes) : k.length, 0, c);
    return { g: x.g, k };
  });
}

/* Lleva un apartado completo antes de otro o al final. */
function moverApartado(menu, g, antes) {
  if (g === antes) return menu;
  const r = menu.filter((x) => x.g !== g);
  const i = antes == null ? r.length : r.findIndex((x) => x.g === antes);
  r.splice(
    i,
    0,
    menu.find((x) => x.g === g),
  );
  return r;
}

/* Un paso arriba (-1) o abajo (1) contando solo lo que se ve. Devuelve null si no hay a dónde.
   Una sección en el borde de su apartado pasa al vecino. */
function pasoSeccion(visible, c, d) {
  const a = visible.findIndex((x) => x.k.includes(c));
  if (a < 0) return null;
  const { g, k } = visible[a];
  const i = k.indexOf(c);
  if (k[i + d]) return { g, antes: d < 0 ? k[i - 1] : k[i + 2] };
  const vecino = visible[a + d];
  return vecino
    ? { g: vecino.g, antes: d < 0 ? undefined : vecino.k[0] }
    : null;
}

function pasoApartado(visible, g, d) {
  const i = visible.findIndex((x) => x.g === g);
  if (i < 0 || !visible[i + d]) return null;
  return { antes: d < 0 ? visible[i - 1].g : visible[i + 2]?.g };
}

export {
  porDefecto,
  ordenarMenu,
  moverSeccion,
  moverApartado,
  pasoSeccion,
  pasoApartado,
};
