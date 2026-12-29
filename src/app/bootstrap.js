/* Arranque de la aplicación.

   Los módulos solo declaran; sus efectos (registrar definiciones en MODS y ROUTES, envolver
   beforeSave/detail, escuchar eventos) viven en funciones install*.
   EL ORDEN IMPORTA: varias amplían lo que dejó una anterior. Un módulo nuevo va al final. */
import { installUiMultiSelect } from "../ui/multi-select.js";
import { installUiCombo } from "../ui/combo.js";
import { installMotosModulo } from "../features/motos/modulo.js";
import { installGastosModulo } from "../features/gastos/modulo.js";
import { installIngresosModulo } from "../features/ingresos/modulo.js";
import { installDepositosModulo } from "../features/depositos/modulo.js";
import { installMultasModulo } from "../features/multas/modulo.js";
import { installDanosModulo } from "../features/danos/modulo.js";
import { installPrestamosModulo } from "../features/prestamos/modulo.js";
import { installInversionesModulo } from "../features/inversiones/modulo.js";
import { installComprasModulo } from "../features/compras/modulo.js";
import { installInasistenciasModulo } from "../features/inasistencias/modulo.js";
import { installControlModulo } from "../features/control/modulo.js";
import { installTallerModulo } from "../features/taller/modulo.js";
import { installPagosModulo } from "../features/pagos/modulo.js";
import { installRevcoreModulo } from "../features/revcore/modulo.js";
import { installInventarioVista } from "../features/inventario/vista.js";
import { installMotosVista } from "../features/motos/vista.js";
import { installMotosHojaDeVida } from "../features/motos/hoja-de-vida.js";
import { installReservasModulo } from "../features/reservas/modulo.js";
import { installPagosHistorial } from "../features/pagos/historial.js";
import { installCajaModulo } from "../features/caja/modulo.js";
import { installViajesModulo } from "../features/viajes/modulo.js";
import { installViajesVista } from "../features/viajes/vista.js";
import { installDanosPartes } from "../features/danos/partes.js";
import { installRevcoreDatos } from "../features/revcore/datos.js";
import { installRevcoreRecepcionYVenta } from "../features/revcore/recepcion-y-venta.js";
import { installCompraventaModulo } from "../features/compraventa/modulo.js";
import { installCompraventaGestion } from "../features/compraventa/gestion.js";
import { installMultasDatos } from "../features/multas/datos.js";
import { installMultasGestion } from "../features/multas/gestion.js";
import { installTareas } from "../features/tareas/index.js";
import { installAppAuth } from "./auth.js";
import { installTareasConfirmacion } from "../features/tareas/confirmacion.js";
import { installReservasSelectorMotos } from "../features/reservas/selector-motos.js";
import { installMotosLecturaMatricula } from "../features/motos/lectura-matricula.js";
import { installMultasAcuerdosPago } from "../features/multas/acuerdos-pago.js";
import { installInventarioCorreccionExistencias } from "../features/inventario/correccion-existencias.js";
import { installReportesCalculoBase } from "../features/reportes/calculo-base.js";
import { installClientesModulo } from "../features/clientes/modulo.js";
import { installClientesAutocompletar } from "../features/clientes/autocompletar.js";
import { installClientesVista } from "../features/clientes/vista.js";
import { installInicioActividad } from "../features/inicio/actividad.js";
import { installAppVersion } from "./version.js";
import { installIngresosCajaMenor } from "../features/ingresos/caja-menor.js";
import { installPagosNomina } from "../features/pagos/nomina.js";
import { installControlDuplicados } from "../features/control/duplicados.js";
import { installAppLiveSync } from "./live-sync.js";
import { installAppConflictosEdicion } from "./conflictos-edicion.js";
import { installCompraventaMotosExternas } from "../features/compraventa/motos-externas.js";
import { installControlArchivosCompartidos } from "../features/control/archivos-compartidos.js";
import { installReportesVista } from "../features/reportes/vista.js";
import { installReservasListaEspera } from "../features/reservas/lista-espera.js";
import { installIngresosIva } from "../features/ingresos/iva.js";
import { installIngresosOcupacionMotos } from "../features/ingresos/ocupacion-motos.js";
import { installReservasAlquilerDirecto } from "../features/reservas/alquiler-directo.js";
import { installContratosModulo } from "../features/contratos/modulo.js";
import { installContratosRecordatoriosYRecibos } from "../features/contratos/recordatorios-y-recibos.js";
import { installContratosDocumentos } from "../features/contratos/documentos.js";
import { installContratosVista } from "../features/contratos/vista.js";
import { installContratosIntegraciones } from "../features/contratos/integraciones.js";
import { installDepositosGestion } from "../features/depositos/gestion.js";
import { installDepositosVista } from "../features/depositos/vista.js";
import { installDomainCatalogos } from "../domain/catalogos.js";
import { installMultasInfracciones } from "../features/multas/infracciones.js";
import { installMultasVista } from "../features/multas/vista.js";
import { installIngresosVentaAccesorios } from "../features/ingresos/venta-accesorios.js";
import { installMotosIngresosPorMoto } from "../features/motos/ingresos-por-moto.js";
import { installReservasCruces } from "../features/reservas/cruces.js";
import { installSoftwareDatos } from "../features/software/datos.js";
import { installSoftwareVista } from "../features/software/vista.js";
import { installIngresosFormaDeCobro } from "../features/ingresos/forma-de-cobro.js";
import { installReservasSincronizacionVenta } from "../features/reservas/sincronizacion-venta.js";
import { installInasistencias } from "../features/inasistencias/index.js";
import { installIngresosDamageWaiver } from "../features/ingresos/damage-waiver.js";
import { installMotosAlquileres } from "../features/motos/alquileres.js";
import { installIngresosConceptosMultiples } from "../features/ingresos/conceptos-multiples.js";
import { installMotosVentasPorTipo } from "../features/motos/ventas-por-tipo.js";
import { installMultasResponsableAutomatico } from "../features/multas/responsable-automatico.js";
import { installReportesMotosCalidad } from "../features/reportes/motos-calidad.js";
import { installPrestamosVista } from "../features/prestamos/vista.js";
import { installDanosResponsabilidades } from "../features/danos/responsabilidades.js";
import { installTallerRetomar } from "../features/taller/retomar.js";
import { installReservasSeccionesPlegables } from "../features/reservas/secciones-plegables.js";
import { installGastosPorEmpresa } from "../features/gastos/por-empresa.js";
import { installInversionesVista } from "../features/inversiones/vista.js";
import { installComprasVista } from "../features/compras/vista.js";
import { installServicesComprobantePagos } from "../services/comprobante-pagos.js";
import { installIngresosPorEmpresa } from "../features/ingresos/por-empresa.js";
import { installIngresosBoldSoftware } from "../features/ingresos/bold-software.js";
import { installIngresosBoldRentals } from "../features/ingresos/bold-rentals.js";
import { installIngresosEmpresaPredeterminada } from "../features/ingresos/empresa-predeterminada.js";
import { installClientesPorEmpresa } from "../features/clientes/por-empresa.js";
import { installIngresosImportador } from "../features/ingresos/importador.js";
import { installIngresosConciliacionBold } from "../features/ingresos/conciliacion-bold.js";
import { installIngresosVentasUsd } from "../features/ingresos/ventas-usd.js";
import { installUiEtiquetas } from "../ui/etiquetas.js";
import { installAppErroresGlobales } from "./errores-globales.js";
import { installUiPaginacion } from "../ui/paginacion.js";

const INSTALADORES = [
  installUiMultiSelect,
  installUiCombo,
  installMotosModulo,
  installGastosModulo,
  installIngresosModulo,
  installDepositosModulo,
  installMultasModulo,
  installDanosModulo,
  installPrestamosModulo,
  installInversionesModulo,
  installComprasModulo,
  installInasistenciasModulo,
  installControlModulo,
  installTallerModulo,
  installPagosModulo,
  installRevcoreModulo,
  installInventarioVista,
  installMotosVista,
  installMotosHojaDeVida,
  installReservasModulo,
  installPagosHistorial,
  installCajaModulo,
  installViajesModulo,
  installViajesVista,
  installDanosPartes,
  installRevcoreDatos,
  installRevcoreRecepcionYVenta,
  installCompraventaModulo,
  installCompraventaGestion,
  installMultasDatos,
  installMultasGestion,
  installTareas,
  installAppAuth,
  installTareasConfirmacion,
  installReservasSelectorMotos,
  installMotosLecturaMatricula,
  installMultasAcuerdosPago,
  installInventarioCorreccionExistencias,
  installReportesCalculoBase,
  installClientesModulo,
  installClientesAutocompletar,
  installClientesVista,
  installInicioActividad,
  installAppVersion,
  installIngresosCajaMenor,
  installPagosNomina,
  installControlDuplicados,
  installAppLiveSync,
  installAppConflictosEdicion,
  installCompraventaMotosExternas,
  installControlArchivosCompartidos,
  installReportesVista,
  installReservasListaEspera,
  installIngresosIva,
  installIngresosOcupacionMotos,
  installReservasAlquilerDirecto,
  installContratosModulo,
  installContratosRecordatoriosYRecibos,
  installContratosDocumentos,
  installContratosVista,
  installContratosIntegraciones,
  installDepositosGestion,
  installDepositosVista,
  installDomainCatalogos,
  installMultasInfracciones,
  installMultasVista,
  installIngresosVentaAccesorios,
  installMotosIngresosPorMoto,
  installReservasCruces,
  installSoftwareDatos,
  installSoftwareVista,
  installIngresosFormaDeCobro,
  installReservasSincronizacionVenta,
  installInasistencias,
  installIngresosDamageWaiver,
  installMotosAlquileres,
  installIngresosConceptosMultiples,
  installMotosVentasPorTipo,
  installMultasResponsableAutomatico,
  installReportesMotosCalidad,
  installPrestamosVista,
  installDanosResponsabilidades,
  installTallerRetomar,
  installReservasSeccionesPlegables,
  installGastosPorEmpresa,
  installInversionesVista,
  installComprasVista,
  installServicesComprobantePagos,
  installIngresosPorEmpresa,
  installIngresosBoldSoftware,
  installIngresosBoldRentals,
  installIngresosEmpresaPredeterminada,
  installClientesPorEmpresa,
  installIngresosImportador,
  installIngresosConciliacionBold,
  installIngresosVentasUsd,
  installAppErroresGlobales,
  installUiEtiquetas,
  installUiPaginacion,
];

export function bootstrap() {
  for (const instalar of INSTALADORES) instalar();
}
