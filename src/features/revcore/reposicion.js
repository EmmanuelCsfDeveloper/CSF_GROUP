/* Qué conviene reponer, según el ritmo de venta de los últimos 90 días.
   items: [{ id, nombre, disp, vend, precio }] con `vend` = unidades vendidas en ese lapso.
   Primero lo que se acaba antes; "urge" cuando no alcanza para un mes. Lo que tiene existencias
   y no se vendió va aparte: es dinero quieto, no algo por comprar. */
export function reposicion(items) {
  return {
    mueven: items
      .filter((x) => x.vend)
      .map((x) => {
        const meses = x.disp / (x.vend / 3);
        return { ...x, meses, urge: meses < 1 };
      })
      .sort((a, b) => a.meses - b.meses || b.vend - a.vend),
    quietos: items.filter((x) => !x.vend && x.disp),
  };
}
