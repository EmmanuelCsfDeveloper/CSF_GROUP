/* Cálculos de la flota para el inicio. Reciben los `data` de motos y reservas. */

/* La moto la tiene un cliente (aunque esté atrasada) o está apartada para él ese día */
const vigente = (d) =>
  !["Cancelada", "Lista de espera", "Finalizada"].includes(d.estado);

/* ¿La reserva ocupa la moto el día `f`? El día que regresa ya cuenta como libre, salvo que
   también salga ese día. Una entrega atrasada la sigue ocupando hoy. */
function ocupa(d, f, hoy) {
  if (!vigente(d) || !d.placa) return false;
  if (f === hoy && d.estado === "Entregada" && d.fRec <= f) return true;
  /* Confirmada que nadie recogió y cuyo plazo ya venció: no retiene la moto */
  if (d.estado !== "Entregada" && d.fDev < hoy) return false;
  return d.fRec <= f && (d.fDev > f || d.fRec === f);
}

/* Motos distintas ocupadas en cada uno de los días */
const ocupacion = (reservas, dias, hoy) =>
  dias.map(
    (f) =>
      new Set(reservas.filter((d) => ocupa(d, f, hoy)).map((d) => d.placa))
        .size,
  );

/* Cada moto cuenta en un solo grupo. Manda quién la tiene hoy sobre el estado escrito. */
function estadoFlota(motos, reservas, hoy) {
  const conCliente = new Set(
    reservas
      .filter((d) => d.estado === "Entregada" && d.fRec <= hoy)
      .map((d) => d.placa),
  );
  const F = { total: 0, cliente: 0, libres: 0, taller: 0, otras: 0 };
  for (const m of motos) {
    if (["Vendida", "Uso personal"].includes(m.estado)) continue;
    F.total++;
    if (conCliente.has(m.placa) || m.estado === "Rentada") F.cliente++;
    else if (["Disponible", "En venta"].includes(m.estado)) F.libres++;
    else if (["En taller", "Dañada", "Accidentada"].includes(m.estado))
      F.taller++;
    else F.otras++;
  }
  F.alquilables = F.cliente + F.libres;
  return F;
}

export { estadoFlota, ocupa, ocupacion };
