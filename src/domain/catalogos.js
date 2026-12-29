import { T } from "../core/i18n.js";
import { norm, num } from "../core/utils.js";
import { CB_SRC } from "../ui/combo.js";

/* ===== Catálogos: ciudades de Colombia e infracciones de tránsito ===== */
const CO_CIUDADES = (() => {
  const D = {
    Antioquia:
      "Medellín,Bello,Itagüí,Envigado,Sabaneta,La Estrella,Caldas,Copacabana,Girardota,Barbosa,Rionegro,Marinilla,El Carmen de Viboral,La Ceja,El Retiro,Guarne,El Santuario,San Vicente Ferrer,El Peñol,Guatapé,La Unión,Abejorral,Sonsón,Santa Fe de Antioquia,San Jerónimo,Sopetrán,Olaya,Liborina,Ebéjico,Heliconia,Armenia,Amagá,Angelópolis,Titiribí,Venecia,Fredonia,Santa Bárbara,Jericó,Jardín,Andes,Ciudad Bolívar,Concordia,Betulia,Salgar,Urrao,Támesis,Valparaíso,Caramanta,Hispania,Betania,Tarso,Pueblorrico,La Pintada,Montebello,Santo Domingo,San Roque,Cisneros,Yolombó,Puerto Berrío,Puerto Nare,Puerto Triunfo,Doradal,San Luis,Cocorná,Granada,San Carlos,San Rafael,Alejandría,Concepción,Santa Rosa de Osos,Yarumal,Entrerríos,San Pedro de los Milagros,Don Matías,Belmira,Donmatías,Valdivia,Ituango,Caucasia,El Bagre,Segovia,Remedios,Zaragoza,Amalfi,Anorí,Apartadó,Turbo,Carepa,Chigorodó,Necoclí,Arboletes,San Juan de Urabá,Dabeiba,Frontino,Cañasgordas,Giraldo,Uramita",
    "Bogotá D.C.": "Bogotá D.C.",
    Cundinamarca:
      "Soacha,Chía,Zipaquirá,Cajicá,Facatativá,Fusagasugá,Girardot,Madrid,Mosquera,Funza,Cota,Tenjo,Tabio,Sopó,La Calera,Tocancipá,Gachancipá,Sibaté,Silvania,Melgar,La Mesa,Anapoima,Villeta,Guaduas,Ubaté,Chocontá,Sesquilé,Guatavita,Nemocón,El Rosal,Subachoque,Bojacá,Tocaima,Ricaurte,Agua de Dios,Villapinzón,Choachí,Une,Pacho,San Juan de Rioseco",
    "Valle del Cauca":
      "Cali,Palmira,Buenaventura,Tuluá,Buga,Cartago,Jamundí,Yumbo,Candelaria,Florida,Pradera,El Cerrito,Ginebra,Guacarí,Bugalagrande,Zarzal,Roldanillo,La Unión,Obando,Sevilla,Caicedonia,Dagua,Calima El Darién,Andalucía,Ansermanuevo,Toro,La Victoria",
    Atlántico:
      "Barranquilla,Soledad,Malambo,Puerto Colombia,Galapa,Sabanalarga,Baranoa",
    Bolívar: "Cartagena,Turbaco,Arjona,Magangué,El Carmen de Bolívar,Mompox",
    Boyacá:
      "Tunja,Duitama,Sogamoso,Chiquinquirá,Paipa,Villa de Leyva,Puerto Boyacá,Moniquirá",
    Caldas:
      "Manizales,Villamaría,Chinchiná,La Dorada,Riosucio,Anserma,Neira,Supía",
    Caquetá: "Florencia",
    Casanare: "Yopal,Aguazul,Villanueva",
    Cauca: "Popayán,Santander de Quilichao,Puerto Tejada,Piendamó",
    Cesar: "Valledupar,Aguachica,Codazzi",
    Chocó: "Quibdó,Bahía Solano",
    Córdoba: "Montería,Cereté,Lorica,Sahagún,Montelíbano,Planeta Rica",
    Huila: "Neiva,Pitalito,Garzón,La Plata,San Agustín",
    "La Guajira": "Riohacha,Maicao,Uribia",
    Magdalena: "Santa Marta,Ciénaga,El Banco,Fundación",
    Meta: "Villavicencio,Acacías,Granada,Puerto López,Restrepo,Cumaral",
    Nariño: "Pasto,Ipiales,Tumaco,Túquerres",
    "Norte de Santander": "Cúcuta,Ocaña,Villa del Rosario,Los Patios,Pamplona",
    Putumayo: "Mocoa,Puerto Asís",
    Quindío:
      "Armenia,Calarcá,La Tebaida,Montenegro,Quimbaya,Circasia,Filandia,Salento",
    Risaralda: "Pereira,Dosquebradas,Santa Rosa de Cabal,La Virginia",
    "San Andrés y Providencia": "San Andrés",
    Santander:
      "Bucaramanga,Floridablanca,Girón,Piedecuesta,Barrancabermeja,San Gil,Socorro,Barichara",
    Sucre: "Sincelejo,Corozal,Tolú,Coveñas",
    Tolima: "Ibagué,Espinal,Melgar,Honda,Mariquita,Líbano,Chaparral",
    Arauca: "Arauca",
    Amazonas: "Leticia",
    Guaviare: "San José del Guaviare",
    Vichada: "Puerto Carreño",
    Guainía: "Inírida",
    Vaupés: "Mitú",
  };
  const out = [];
  const seen = new Set();
  for (const [dep, l] of Object.entries(D))
    for (const c of l.split(",")) {
      const k = c + "|" + dep;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push([c, dep]);
    }
  return out.sort((a, b) => a[0].localeCompare(b[0], "es"));
})();

const ciuDep = (c) => (CO_CIUDADES.find((x) => x[0] === c) || [])[1] || "";

const INF_CAT = [
  [
    "C29",
    "Exceso de velocidad",
    "Conducir a velocidad superior a la máxima permitida (fotodetección o agente)",
    1,
  ],
  [
    "C14",
    "Pico y placa / zona restringida",
    "Transitar por sitios restringidos o en horas prohibidas",
    0,
  ],
  [
    "D04",
    "Semáforo en rojo",
    "No detenerse ante luz roja o amarilla del semáforo o señal de PARE",
    0,
  ],
  [
    "C24",
    "Motocicleta sin normas de seguridad",
    "Conducir motocicleta sin observar las normas (casco, chaleco, acompañante, etc.)",
    0,
  ],
  ["C02", "Estacionamiento prohibido", "Estacionar en sitios prohibidos", 0],
  [
    "C03",
    "Bloquear calzada o intersección",
    "Bloquear una calzada o intersección con el vehículo",
    0,
  ],
  [
    "C35",
    "Revisión técnico-mecánica",
    "No realizar la revisión técnico-mecánica en el plazo legal",
    0,
  ],
  [
    "C38",
    "Uso del celular al conducir",
    "Usar sistemas móviles de comunicación o teléfono mientras se conduce",
    0,
  ],
  [
    "PEATON",
    "No respetar el paso de peatones",
    "No respetar la prelación del peatón o la cebra",
    0,
  ],
  [
    "D02",
    "Conducir sin SOAT",
    "Conducir sin portar el seguro obligatorio vigente",
    0,
  ],
  ["D03", "Contravía", "Transitar en sentido contrario al estipulado", 0],
  [
    "D07",
    "Maniobras peligrosas",
    "Conducir realizando maniobras altamente peligrosas",
    0,
  ],
  [
    "D01",
    "Sin licencia de conducción",
    "Conducir sin licencia de conducción",
    0,
  ],
  [
    "B01",
    "No portar la licencia",
    "Conducir sin llevar consigo la licencia de conducción",
    0,
  ],
  [
    "B03",
    "Sin placas / placa no visible",
    "Conducir sin placas o con placas no visibles",
    0,
  ],
  [
    "OTRO",
    "Otra infracción (según comparendo)",
    "Otra infracción; escribe el código tal como aparece en el comparendo",
    0,
  ],
];

const infLbl = (d) => {
  const c = INF_CAT.find((x) => x[0] === d.infCod);
  if (!c) return d.infraccion || "";
  return `${c[0] === "OTRO" ? d.infCodOtro || T("Otra", "Other") : c[0] === "PEATON" ? "" : c[0] + " · "}${c[1]}${c[3] && (num(d.velReg) || num(d.velLimite)) ? ` (${num(d.velReg) || "?"} ${T("en zona de", "in")} ${num(d.velLimite) || "?"} km/h)` : ""}`;
};

/* Efectos de carga (ver src/app/bootstrap.js: el orden importa). */
function installDomainCatalogos() {
  CB_SRC.ciudades = () =>
    CO_CIUDADES.map(([c, d]) => [c, `${c} — ${d}`, norm(c + " " + d)]);

  CB_SRC.infracciones = () =>
    INF_CAT.map(([c, l, dd]) => [
      c,
      `${c === "PEATON" || c === "OTRO" ? "" : c + " · "}${l}`,
      norm(
        c +
          " " +
          l +
          " " +
          dd +
          (c === "C29" ? " vel velocidad" : "") +
          (c === "C14" ? " pyp pico placa" : "") +
          (c === "D04" ? " sem semaforo" : ""),
      ),
    ]);
}

export { CO_CIUDADES, ciuDep, INF_CAT, infLbl, installDomainCatalogos };
