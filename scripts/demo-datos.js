/* Datos masivos ficticios para el modo local (npm run dev:local): POR_SECCION registros en cada
   listado principal, para probar paginación y rendimiento. Nunca entran en dist/ ni en la base
   real. Para volver a los datos mínimos basta con poner POR_SECCION en 0. */
const POR_SECCION = 600;

const NOMBRES =
  "Andrés Camila Carlos Daniela Diego Laura Felipe Mariana Juan Natalia Mateo Paula Santiago Sara Tomás Valentina".split(
    " ",
  );
const APELLIDOS =
  "Arango Bedoya Cárdenas Duque Echeverri Franco Gómez Henao Jaramillo Londoño Mejía Ospina Restrepo Salazar Vélez".split(
    " ",
  );
const PROVEEDORES =
  "Repuestos Demo,Taller Demo,Estación Demo,Seguros Demo,Llantas Demo,Papelería Demo".split(
    ",",
  );
const ARTICULOS = [
  ["Frenos", "interno", "Pastillas delanteras", "Brembo"],
  ["Lubricantes", "mixto", "Aceite 10W-40", "Motul"],
  ["Accesorios", "venta", "Guantes de cuero", "Alpinestars"],
  ["Transmisión", "interno", "Kit de arrastre", "DID"],
  ["Herramientas", "mobiliario", "Juego de llaves", "Stanley"],
  ["Cascos", "venta", "Casco integral", "LS2"],
  ["Eléctrico", "mixto", "Batería", "Yuasa"],
];
const MOTOS_DEMO = [
  "Honda XR 190",
  "Yamaha MT 03",
  "Suzuki V-Strom",
  "KTM 390",
];
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

const de = (lista, i) => lista[i % lista.length];
const placa = (i) =>
  `TS${String.fromCharCode(65 + (i % 26))}${10 + Math.floor(i / 26)}C`;
const correr = (f, dias) =>
  new Date(Date.parse(f) + dias * 864e5).toISOString().slice(0, 10);
const nombre = (i) =>
  `${de(NOMBRES, i)} ${de(APELLIDOS, i)} ${de(APELLIDOS, Math.floor(i / 15) + 3)}`;
const persona = (i) => ({
  cliente: nombre(i),
  doc: String(1000100000 + i),
  cel: String(3000000000 + i),
  correo: `demo${i}@example.test`,
});
/* Pasado, presente y futuro sin dejar cientos de entregas o devoluciones atrasadas */
const segun = (dias, pasado, hoy, futuro) =>
  dias < -5 ? pasado : dias <= 0 ? hoy : futuro;

const HOY = new Date().toISOString().slice(0, 10);
/* Uno de cada 15 queda vencido; los demás, al día. Si no, habría miles de alertas. */
const alDia = (i) => (i % 15 ? { fInicio: correr(HOY, 10 + (i % 20)) } : {});

/* Lo que distingue a cada registro del ejemplo que copia. `dias` es cuánto se corren sus fechas. */
const VARIAR = {
  motos: (i) => ({
    km: 5000 + i * 73,
    soat: null,
    tecno: null,
    impVence: null,
  }),
  clientes: (i) => ({ nombre: nombre(i) }),
  gastos: (i) => {
    const sinIva = 20000 + ((i * 7919) % 900) * 1000;
    return {
      proveedor: de(PROVEEDORES, i),
      nfactura: `F-${1000 + i}`,
      sinIva,
      conIva: Math.round(sinIva * 1.19),
    };
  },
  ingresos: (i, d) => ({
    idVenta: `V-${1000 + i}`,
    precio: 150000 + (i % 12) * 10000,
    totalCobrado: d.cantidad * (150000 + (i % 12) * 10000),
  }),
  depositos: (i) => ({ valor: 300000 + (i % 8) * 100000 }),
  multas: (i) => ({ numero: `M-${10000 + i}` }),
  danos: (i) => ({ responsable: nombre(i), ...alDia(i) }),
  reservas: (i, d, dias) => ({
    estado: segun(dias, "Finalizada", "Entregada", "Confirmada"),
  }),
  contratos: (i, d, dias) => ({
    numero: `CSF-${3000 + i}`,
    estado: segun(dias, "Cerrado", "Abierto", "Abierto"),
  }),
  control: (i) => ({
    detalle: `Revisión de prueba ${i}`,
    estado: i % 4 ? "Culminada" : de(["En taller", "Cita programada"], i / 4),
  }),
  taller: (i) => ({ labor: `Trabajo de prueba ${i}` }),
  pagos: (i) => ({
    empresa: `Beneficiario ${i}`,
    valor: 200000 + (i % 40) * 50000,
    dia: 1 + (i % 28),
    frecuencia: "Mensual",
    paid: i % 15 ? { [HOY.slice(0, 7)]: { fecha: HOY, valor: 0 } } : {},
  }),
  prestamos: (i) => ({
    responsable: nombre(i),
    referencia: `Préstamo ${i}`,
    ...alDia(i),
  }),
  inversiones: (i) => ({ titulo: `Inversión ${i}` }),
  compras: (i) => ({ referencia: `Referencia ${i}` }),
  inasistencias: (i) => ({ empleado: nombre(i % 30) }),
  caja: (i) => ({
    concepto: `Movimiento ${i}`,
    tipo: i % 5 ? "Egreso" : "Ingreso",
    clase: i % 5 ? "Transporte" : "Fondeo inicial",
    valor: i % 5 ? 5000 + (i % 30) * 1000 : 100000,
  }),
  tareas: (i) => ({ titulo: `Tarea ${i}`, repetir: "Única" }),
};

export function agregarDatosMasivos(db) {
  const nuevos = [];
  for (const [modulo, variar] of Object.entries(VARIAR)) {
    const ejemplos = db.records.filter((r) => r.module === modulo);
    for (let i = ejemplos.length + 1; i <= POR_SECCION; i++) {
      const base = de(ejemplos, i);
      const dias = 15 - (i % 105);
      const futuro = ["reservas", "contratos", "tareas"].includes(modulo);
      const mover = futuro ? dias : -(i % 90);
      const data = structuredClone(base.data);
      for (const k in data)
        if (FECHA.test(data[k])) data[k] = correr(data[k], mover);
      if ("cliente" in data || modulo === "clientes")
        Object.assign(data, persona(i));
      if ("placa" in data) data.placa = placa(i);
      Object.assign(data, variar(i, data, mover));
      nuevos.push({
        ...base,
        id: `${modulo}-demo-${i}`,
        sede: i % 2 ? "BOG" : "MED",
        data,
      });
    }
  }
  db.records.push(...nuevos);
  for (let n = db.products.length + 1; n <= POR_SECCION; n++) {
    const p = structuredClone(de(db.products, n));
    const [cat, kind, desc, brand] = de(ARTICULOS, n);
    p.id = `P${n}`;
    Object.assign(p.data, {
      desc: `${desc} ${n}`,
      code: `SKU-${n}`,
      cat,
      kind,
      brand,
      price: ["venta", "mixto"].includes(kind) && n % 13 ? 15000 + n * 500 : 0,
      maxDisc: n % 3 ? 0 : 10,
      condicion: n % 17 ? "Nuevo" : "Usado",
      app: kind === "mobiliario" ? [] : MOTOS_DEMO.slice(n % 4),
      base: { MED: (n * 7) % 23, BOG: n % 5 ? (n * 3) % 11 : 0 },
      min: kind === "mobiliario" ? {} : { MED: 3, BOG: n % 5 ? 2 : 0 },
      ubicacion: {
        MED: `Estante ${String.fromCharCode(65 + (n % 6))}${n % 4}`,
        ...(n % 5 ? { BOG: `Bodega ${n % 3}` } : {}),
      },
    });
    db.products.push(p);
    if (n % 11) db.costs.push({ product_id: p.id, cost: 8000 + n * 200 });
  }
  const tipos = [
    "consumo",
    "venta",
    "entrada",
    "consumo",
    "traslado",
    "ajuste",
  ];
  for (let i = 0; i < 120; i++) {
    const type = de(tipos, i);
    db.movements.push({
      id: `mov-demo-${i}`,
      type,
      product_id: `P${4 + ((i * 11) % 90)}`,
      loc: i % 2 ? "BOG" : "MED",
      to_loc: type === "traslado" ? (i % 2 ? "MED" : "BOG") : null,
      qty: type === "ajuste" && i % 4 ? -2 : 1 + (i % 4),
      void: i % 19 === 5,
      void_reason: i % 19 === 5 ? "Registrado dos veces" : null,
      at: new Date(Date.now() - i * 5 * 36e5).toISOString(),
      staff_email: "ventas@example.test",
      data: {
        consumo: { plate: placa(i), note: "Mantenimiento" },
        venta: { customer: nombre(i), total: 45000 + i * 1000 },
        entrada: { supplier: de(PROVEEDORES, i) },
        traslado: {},
        ajuste: { reason: "Conteo físico" },
      }[type],
    });
  }
}
