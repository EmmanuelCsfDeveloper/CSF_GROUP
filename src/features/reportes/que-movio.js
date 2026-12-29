/* Diferencia entre dos periodos (salidas de finAgg2) concepto por concepto, con el signo de su
   efecto en el resultado operativo: un costo que sube resta. La suma de `d` es la diferencia. */
export function queMovio(X, P) {
  const L = [];
  for (const g of ["ing", "fijo", "var"])
    for (const k of new Set([...Object.keys(X[g]), ...Object.keys(P[g])])) {
      const v = X[g][k] || 0,
        antes = P[g][k] || 0,
        d = g === "ing" ? v - antes : antes - v;
      if (Math.abs(d) >= 1) L.push({ k, ing: g === "ing", v, antes, d });
    }
  return L.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
}
