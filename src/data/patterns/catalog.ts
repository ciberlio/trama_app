import { CREW17_CREW_LABELS } from '../templates/principals/crewsInventory';
import type { BuiltinPatternDefinition, PatternCategoryId } from '../../types/patterns';
import { buildCanonicalEntramadoTopology, buildExecutivePanelPayload } from './builders';

export const PATTERN_CATEGORY_IDS: readonly PatternCategoryId[] = [
  'obra-arquitectura',
  'estudio-operaciones',
  'proyectos-producto',
] as const;

export const BUILTIN_PATTERNS: BuiltinPatternDefinition[] = [
  // ==========================================================================
  // 1. OBRA RESIDENCIAL INTEGRAL (DISEÑO -> EJECUCIÓN -> CIERRE)
  // ==========================================================================
  {
    id: 'pat-obra-residencial',
    title: 'Obra Residencial Integral (Diseño → Ejecución → Cierre)',
    description:
      'Sistema completo de principio a fin para una obra: ciclo de proyecto M1–M6, factibilidad bioclimática, presupuesto E1–E8, plan de obra con compuertas y Panel Ejecutivo vivo.',
    category: 'obra-arquitectura',
    folderDefaultName: 'Obra Residencial',
    folderColor: '#ee7c2b',
    highlights: [
      '4 Hilos operativos + Panel Ejecutivo vivo',
      'Gantt de obra y presupuesto consolidados en vivo',
      '2 gráficos cruzados por estado y etapa + Portal en Entramado',
    ],
    hilos: [
      {
        slotKey: 's1',
        title: 'Ciclo de Proyecto y Dirección (M1–M6)',
        description: 'Hitos macro de encargo, proyecto, permiso, contratación, ejecución y cierre.',
        templateId: 'pm-project-lifecycle',
      },
      {
        slotKey: 's2',
        title: 'Brief, Sitio y Factibilidad Bioclimática',
        description: 'Relevamiento normativo, condicionantes del lote, sol, vientos y metas térmicas.',
        templateId: 'arch-brief-site-bioclimatic',
      },
      {
        slotKey: 's3',
        title: 'Presupuesto y Certificación (E1–E8)',
        description: 'Control de partidas C1–C4b, comprometido, ejecutado y doble moneda.',
        templateId: 'ops-construction-budget',
      },
      {
        slotKey: 's4',
        title: 'Plan de Obra y Compuertas (E1–E8)',
        description: 'Cronograma maestro por etapas, sub-fases críticas y look-ahead.',
        templateId: 'site-master-schedule',
      },
      {
        slotKey: 'exec',
        title: 'Panel Ejecutivo de Obra',
        description:
          'Tablero vivo consolidando cronograma, presupuesto, avance del ciclo y accesos directos a toda la obra.',
        isExecutivePanel: true,
        defaultMode: 'lienzo',
        defaultView: 'mindmap',
        buildCustomHilo: (_mode, slotIdMap, slotLabelsByKey) =>
          buildExecutivePanelPayload(
            [
              { slotKey: 's1', title: 'Ciclo M1–M6' },
              { slotKey: 's2', title: 'Brief y Sitio' },
              { slotKey: 's3', title: 'Presupuesto E1–E8' },
              { slotKey: 's4', title: 'Plan de Obra' },
            ],
            [
              {
                kind: 'hilo-view',
                id: 'p1-exec-gantt',
                title: 'Cronograma Maestro de Obra (Vivo)',
                sourceSlotKey: 's4',
                viewKind: 'gantt',
              },
              {
                kind: 'hilo-view',
                id: 'p1-exec-budget',
                title: 'Presupuesto y Certificación E1–E8 (Vivo)',
                sourceSlotKey: 's3',
                viewKind: 'table',
                visibleColumns: ['Etapa', 'Presupuesto', 'Comprometido', 'Ejecutado', 'Moneda'],
              },
            ],
            [
              {
                kind: 'chart',
                id: 'p1-exec-chart-lifecycle',
                title: 'Avance del Ciclo de Proyecto (M1–M6)',
                sourceSlotKey: 's1',
                chartKind: 'donut',
                bindingMode: 'by-status',
              },
              {
                kind: 'chart',
                id: 'p1-exec-chart-schedule',
                title: 'Partidas por Etapa del Plan de Obra',
                sourceSlotKey: 's4',
                chartKind: 'bar',
                bindingMode: 'by-label',
              },
            ],
            slotIdMap,
            slotLabelsByKey
          ),
      },
    ],
    ...buildCanonicalEntramadoTopology([
      { slotKey: 's1', label: 'Hitos M1–M6' },
      { slotKey: 's2', label: 'Factibilidad' },
      { slotKey: 's3', label: 'Costos y avance' },
      { slotKey: 's4', label: 'Cronograma' },
    ]),
  },

  // ==========================================================================
  // 2. GESTIÓN INTEGRAL DE ESTUDIO / EMPRESA
  // ==========================================================================
  {
    id: 'pat-estudio-operaciones',
    title: 'Gestión Integral de Estudio / Empresa',
    description:
      'Control operativo y financiero de un estudio u oficina técnica: P&L y flujo de caja de estructura, facturación y cobranzas, capacidad de equipo y Panel de Dirección.',
    category: 'estudio-operaciones',
    folderDefaultName: 'Dirección de Estudio',
    folderColor: '#2a9d8f',
    highlights: [
      '3 Hilos operativos + Panel de Dirección vivo',
      'Flujo P&L tabular y tablero de cobranzas en vivo',
      '2 gráficos cruzados (Finanzas + Capacidad) + Portal',
    ],
    hilos: [
      {
        slotKey: 's1',
        title: 'Finanzas de Empresa: P&L y Flujo de Caja',
        description: 'Ingresos por honorarios, gastos operativos de estructura y resultado mensual.',
        templateId: 'ops-company-pnl-cashflow',
      },
      {
        slotKey: 's2',
        title: 'Facturación, Cobranzas y Rendiciones',
        description: 'Seguimiento de facturas emitidas, cobros pendientes y rendición de gastos.',
        templateId: 'ops-invoices-expenses',
      },
      {
        slotKey: 's3',
        title: 'Capacidad, Equipos y Agenda de Contactos',
        description: 'Carga de colaboradores, especialidades, disponibilidad y directorio activo.',
        templateId: 'crew-capacity-planner',
      },
      {
        slotKey: 'exec',
        title: 'Panel de Dirección del Estudio',
        description:
          'Vista consolidada de caja, cobranzas pendientes y capacidad del equipo técnico.',
        isExecutivePanel: true,
        defaultMode: 'lienzo',
        defaultView: 'mindmap',
        buildCustomHilo: (_mode, slotIdMap, slotLabelsByKey) =>
          buildExecutivePanelPayload(
            [
              { slotKey: 's1', title: 'P&L y Flujo de Caja' },
              { slotKey: 's2', title: 'Facturación y Cobros' },
              { slotKey: 's3', title: 'Capacidad y Equipo' },
            ],
            [
              {
                kind: 'hilo-view',
                id: 'p2-exec-pnl',
                title: 'Movimientos P&L y Flujo de Caja (Vivo)',
                sourceSlotKey: 's1',
                viewKind: 'table',
                visibleColumns: ['Tipo Movimiento', 'Categoría', 'Presupuesto', 'Real', 'Moneda'],
              },
              {
                kind: 'hilo-view',
                id: 'p2-exec-invoices',
                title: 'Estado de Facturación y Cobranzas (Vivo)',
                sourceSlotKey: 's2',
                viewKind: 'kanban',
                groupBy: 'label',
                autoColumnOrder: true,
              },
            ],
            [
              {
                kind: 'chart',
                id: 'p2-exec-chart-pnl',
                title: 'Distribución Financiera del Estudio',
                sourceSlotKey: 's1',
                chartKind: 'donut',
                bindingMode: 'by-label',
              },
              {
                kind: 'chart',
                id: 'p2-exec-chart-cap',
                title: 'Carga y Capacidad por Estado',
                sourceSlotKey: 's3',
                chartKind: 'donut',
                bindingMode: 'by-label',
              },
            ],
            slotIdMap,
            slotLabelsByKey
          ),
      },
    ],
    ...buildCanonicalEntramadoTopology([
      { slotKey: 's1', label: 'Resultado y caja' },
      { slotKey: 's2', label: 'Cobranzas' },
      { slotKey: 's3', label: 'Capacidad equipo' },
    ]),
  },

  // ==========================================================================
  // 3. DIRECCIÓN DE OBRA Y CONTROL TÉCNICO EN CAMPO
  // ==========================================================================
  {
    id: 'pat-direccion-obra-campo',
    title: 'Dirección de Obra y Control Técnico en Campo',
    description:
      'Operación diaria en sitio: plan maestro de etapas y compuertas, control QA/QC y punch list, diario de obra y seguridad, registro de RFI/muestras y Tablero de Dirección.',
    category: 'obra-arquitectura',
    folderDefaultName: 'Dirección de Obra',
    folderColor: '#3b7a9e',
    highlights: [
      '4 Hilos de obra en campo + Tablero de Dirección',
      'Tablero QA/QC y calendario de bitácora diaria en vivo',
      '2 gráficos cruzados de calidad y RFI + Portal',
    ],
    hilos: [
      {
        slotKey: 's1',
        title: 'Plan de Obra y Look-Ahead (E1–E8)',
        description: 'Secuencia de ejecución, restricciones y compuertas de liberación.',
        templateId: 'site-master-schedule',
      },
      {
        slotKey: 's2',
        title: 'Control QA/QC de Campo y Punch List',
        description: 'Inspecciones por etapa, observaciones de obra y cierre de no conformidades.',
        templateId: 'site-qaqc-punchlist',
      },
      {
        slotKey: 's3',
        title: 'Diario de Obra, Obrador y Seguridad',
        description: 'Bitácora diaria, clima, dotación en sitio, incidentes y logística de obrador.',
        templateId: 'site-daily-log-logistics',
      },
      {
        slotKey: 's4',
        title: 'Registro de RFI y Aprobación de Muestras',
        description: 'Consultas técnicas de obra, submittals de materiales y respuestas formales.',
        templateId: 'site-rfi-submittals',
      },
      {
        slotKey: 'exec',
        title: 'Tablero de Dirección de Obra',
        description:
          'Consola de seguimiento de calidad en campo, bitácora diaria, consultas RFI y plan de etapas.',
        isExecutivePanel: true,
        defaultMode: 'lienzo',
        defaultView: 'mindmap',
        buildCustomHilo: (_mode, slotIdMap, slotLabelsByKey) =>
          buildExecutivePanelPayload(
            [
              { slotKey: 's1', title: 'Plan E1–E8' },
              { slotKey: 's2', title: 'QA/QC y Punch List' },
              { slotKey: 's3', title: 'Diario de Obra' },
              { slotKey: 's4', title: 'RFI y Muestras' },
            ],
            [
              {
                kind: 'hilo-view',
                id: 'p3-exec-qaqc',
                title: 'Control QA/QC y Punch List (Vivo)',
                sourceSlotKey: 's2',
                viewKind: 'kanban',
                groupBy: 'label',
                autoColumnOrder: true,
              },
              {
                kind: 'hilo-view',
                id: 'p3-exec-daily',
                title: 'Calendario de Bitácora Diaria (Vivo)',
                sourceSlotKey: 's3',
                viewKind: 'calendar',
              },
            ],
            [
              {
                kind: 'chart',
                id: 'p3-exec-chart-qaqc',
                title: 'Observaciones QA/QC por Categoría',
                sourceSlotKey: 's2',
                chartKind: 'bar',
                bindingMode: 'by-label',
              },
              {
                kind: 'chart',
                id: 'p3-exec-chart-rfi',
                title: 'Estado de RFI y Submittals',
                sourceSlotKey: 's4',
                chartKind: 'donut',
                bindingMode: 'by-label',
              },
            ],
            slotIdMap,
            slotLabelsByKey
          ),
      },
    ],
    ...buildCanonicalEntramadoTopology([
      { slotKey: 's1', label: 'Compuertas' },
      { slotKey: 's2', label: 'Calidad QA/QC' },
      { slotKey: 's3', label: 'Parte diario' },
      { slotKey: 's4', label: 'RFI y muestras' },
    ]),
  },

  // ==========================================================================
  // 4. LICITACIÓN, CONTRATOS Y ABASTECIMIENTO
  // ==========================================================================
  {
    id: 'pat-licitacion-contratos-compras',
    title: 'Licitación, Contratos y Abastecimiento',
    description:
      'Circuito completo de compras y subcontratación: comparativa de oferentes, contratos y cumplimiento CLM, gestión de cuadrillas/ART, inventario y Panel de Compras.',
    category: 'obra-arquitectura',
    folderDefaultName: 'Compras y Contratos',
    folderColor: '#8a5a8b',
    highlights: [
      '4 Hilos de abastecimiento + Panel de Compras vivo',
      'Comparativa de ofertas y stock/acopios sincronizados',
      'Gráficos de contratos CLM y cuadrillas (filtrado ART) + Portal',
    ],
    hilos: [
      {
        slotKey: 's1',
        title: 'Licitación y Comparativa de Gremios',
        description: 'Compulsa de precios, plazos, condiciones y adjudicación por rubro.',
        templateId: 'ops-vendor-bidding',
      },
      {
        slotKey: 's2',
        title: 'Contratos, Adendas y Cumplimiento (CLM)',
        description: 'Gestión contractual, libro de obra, garantías, adendas y vencimientos.',
        templateId: 'legal-contracts-clm',
      },
      {
        slotKey: 's3',
        title: 'Gremios, Cuadrillas, Quincenas y ART',
        description: 'Control de subcontratistas, seguros vigentes y liquidaciones quincenales.',
        templateId: 'crew-subcontractors',
      },
      {
        slotKey: 's4',
        title: 'Inventario de Materiales, Acopios y OC',
        description: 'Stock mínimo en depósito, acopios contratados y órdenes de compra.',
        templateId: 'crew-inventory-procurement',
      },
      {
        slotKey: 'exec',
        title: 'Panel de Compras y Contrataciones',
        description:
          'Consola de licitaciones, inventario en tránsito, estado contractual y habilitación de cuadrillas.',
        isExecutivePanel: true,
        defaultMode: 'lienzo',
        defaultView: 'mindmap',
        buildCustomHilo: (_mode, slotIdMap, slotLabelsByKey) =>
          buildExecutivePanelPayload(
            [
              { slotKey: 's1', title: 'Licitaciones' },
              { slotKey: 's2', title: 'Contratos CLM' },
              { slotKey: 's3', title: 'Cuadrillas y ART' },
              { slotKey: 's4', title: 'Inventario y OC' },
            ],
            [
              {
                kind: 'hilo-view',
                id: 'p4-exec-bidding',
                title: 'Cuadro Comparativo de Ofertas (Vivo)',
                sourceSlotKey: 's1',
                viewKind: 'table',
                visibleColumns: ['Gremio / Proveedor', 'Oferta', 'Moneda', 'Plazo (días)'],
              },
              {
                kind: 'hilo-view',
                id: 'p4-exec-inv',
                title: 'Estado de Inventario, Acopios y OC (Vivo)',
                sourceSlotKey: 's4',
                viewKind: 'kanban',
                groupBy: 'label',
                autoColumnOrder: true,
              },
            ],
            [
              {
                kind: 'chart',
                id: 'p4-exec-chart-clm',
                title: 'Contratos y Cumplimiento (CLM)',
                sourceSlotKey: 's2',
                chartKind: 'donut',
                bindingMode: 'by-label',
              },
              {
                kind: 'chart',
                id: 'p4-exec-chart-crews',
                title: 'Estado de Cuadrillas y Pólizas ART',
                sourceSlotKey: 's3',
                chartKind: 'donut',
                bindingMode: 'by-label',
                filterLabels: CREW17_CREW_LABELS,
              },
            ],
            slotIdMap,
            slotLabelsByKey
          ),
      },
    ],
    ...buildCanonicalEntramadoTopology([
      { slotKey: 's1', label: 'Adjudicación' },
      { slotKey: 's2', label: 'Contratos CLM' },
      { slotKey: 's3', label: 'Cuadrillas y ART' },
      { slotKey: 's4', label: 'Acopios y stock' },
    ]),
  },

  // ==========================================================================
  // 5. LANZAMIENTO DE PRODUCTO / PROYECTO ÁGIL
  // ==========================================================================
  {
    id: 'pat-lanzamiento-producto-agil',
    title: 'Lanzamiento de Producto / Proyecto Ágil',
    description:
      'Sistema transversal para equipos de producto o proyectos multidisciplinarios: roadmap y sprints, control formal de cambios de alcance, registro RAID y Panel Ejecutivo.',
    category: 'proyectos-producto',
    folderDefaultName: 'Lanzamiento de Producto',
    folderColor: '#c9a050',
    highlights: [
      '3 Hilos operativos + Panel Ejecutivo de Lanzamiento',
      'Tablero de sprints y matriz RAID sincronizados en vivo',
      '2 gráficos cruzados de avance y riesgos + Portal',
    ],
    hilos: [
      {
        slotKey: 's1',
        title: 'Plan de Proyecto Ágil y Sprints',
        description: 'Objetivos, entregables, dependencias y seguimiento por sprints.',
        templateId: 'pm-general-agile',
      },
      {
        slotKey: 's2',
        title: 'Control de Cambios de Alcance (ODC)',
        description: 'Solicitudes de cambio, evaluación de impacto en costo/plazo y aprobaciones.',
        templateId: 'pm-change-orders',
      },
      {
        slotKey: 's3',
        title: 'Registro RAID y Decisiones de Proyecto',
        description: 'Riesgos, supuestos, incidencias activas y decisiones trazables.',
        templateId: 'pm-raid-decisions',
      },
      {
        slotKey: 'exec',
        title: 'Panel Ejecutivo de Lanzamiento',
        description:
          'Resumen vivo del avance de entregables, riesgos críticos RAID y cambios de alcance.',
        isExecutivePanel: true,
        defaultMode: 'lienzo',
        defaultView: 'mindmap',
        buildCustomHilo: (_mode, slotIdMap, slotLabelsByKey) =>
          buildExecutivePanelPayload(
            [
              { slotKey: 's1', title: 'Plan y Sprints' },
              { slotKey: 's2', title: 'Cambios de Alcance' },
              { slotKey: 's3', title: 'Riesgos y RAID' },
            ],
            [
              {
                kind: 'hilo-view',
                id: 'p5-exec-kanban',
                title: 'Avance de Sprints y Entregables (Vivo)',
                sourceSlotKey: 's1',
                viewKind: 'kanban',
                groupBy: 'status',
              },
              {
                kind: 'hilo-view',
                id: 'p5-exec-raid',
                title: 'Registro RAID y Decisiones Clave (Vivo)',
                sourceSlotKey: 's3',
                viewKind: 'table',
                visibleColumns: ['Tipo RAID', 'Área / Fase', 'Severidad', 'En poder de'],
              },
            ],
            [
              {
                kind: 'chart',
                id: 'p5-exec-chart-progress',
                title: 'Entregables por Estado',
                sourceSlotKey: 's1',
                chartKind: 'bar',
                bindingMode: 'by-status',
              },
              {
                kind: 'chart',
                id: 'p5-exec-chart-raid',
                title: 'Distribución RAID por Categoría',
                sourceSlotKey: 's3',
                chartKind: 'bar',
                bindingMode: 'by-label',
              },
            ],
            slotIdMap,
            slotLabelsByKey
          ),
      },
    ],
    ...buildCanonicalEntramadoTopology([
      { slotKey: 's1', label: 'Entregables' },
      { slotKey: 's2', label: 'Cambios alcance' },
      { slotKey: 's3', label: 'Riesgos RAID' },
    ]),
  },

  // ==========================================================================
  // 6. PROYECTO EJECUTIVO, CATÁLOGO TÉCNICO Y PERMISOS
  // ==========================================================================
  {
    id: 'pat-ejecutivo-catalogo-permisos',
    title: 'Proyecto Ejecutivo, Catálogo Técnico y Permisos',
    description:
      'Coordinación técnica integral antes de obra: programa espacial y balance de m², catálogo por subsistemas y envolvente SUB-01..05, expediente municipal y Panel Técnico.',
    category: 'proyectos-producto',
    folderDefaultName: 'Coordinación Técnica',
    folderColor: '#5d9b6f',
    highlights: [
      '3 Hilos técnicos + Panel de Coordinación vivo',
      'Catálogo SUB-01..05, permisos Kanban y calendario de vencimientos',
      'Gráfico de locales por zona funcional + Portal',
    ],
    hilos: [
      {
        slotKey: 's1',
        title: 'Programa Espacial y Matriz de Adyacencias',
        description: 'Balance de superficies objetivo vs. proyectadas y zonificación funcional.',
        templateId: 'arch-spatial-program',
      },
      {
        slotKey: 's2',
        title: 'Catálogo Técnico por Subsistemas (SUB-01..05)',
        description: 'Especificaciones constructivas, metas térmicas K/R y verificación P07.',
        templateId: 'arch-building-catalog',
      },
      {
        slotKey: 's3',
        title: 'Expediente Municipal, Permisos y Organismos',
        description: 'Trámites de visado, permisos definitivos, tasas y fechas límite.',
        templateId: 'legal-permits-municipal',
      },
      {
        slotKey: 'exec',
        title: 'Panel de Coordinación Técnica',
        description:
          'Consola viva de catálogo de subsistemas, seguimiento de permisos municipales y balance espacial.',
        isExecutivePanel: true,
        defaultMode: 'lienzo',
        defaultView: 'mindmap',
        buildCustomHilo: (_mode, slotIdMap, slotLabelsByKey) =>
          buildExecutivePanelPayload(
            [
              { slotKey: 's1', title: 'Programa Espacial' },
              { slotKey: 's2', title: 'Catálogo SUB-01..05' },
              { slotKey: 's3', title: 'Permisos y Trámites' },
            ],
            [
              {
                kind: 'hilo-view',
                id: 'p6-exec-catalog',
                title: 'Catálogo de Subsistemas y Metas K/R (Vivo)',
                sourceSlotKey: 's2',
                viewKind: 'table',
                visibleColumns: ['Código', 'Subsistema', 'K (W/m²K)', 'R (m²K/W)'],
              },
              {
                kind: 'hilo-view',
                id: 'p6-exec-permits',
                title: 'Estado de Expedientes y Permisos (Vivo)',
                sourceSlotKey: 's3',
                viewKind: 'kanban',
                groupBy: 'label',
                autoColumnOrder: true,
              },
            ],
            [
              {
                kind: 'chart',
                id: 'p6-exec-chart-program',
                title: 'Locales por Zona Funcional',
                sourceSlotKey: 's1',
                chartKind: 'donut',
                bindingMode: 'by-label',
              },
              {
                kind: 'hilo-view',
                id: 'p6-exec-cal',
                title: 'Calendario de Vencimientos y Visados (Vivo)',
                sourceSlotKey: 's3',
                viewKind: 'calendar',
              },
            ],
            slotIdMap,
            slotLabelsByKey
          ),
      },
    ],
    ...buildCanonicalEntramadoTopology([
      { slotKey: 's1', label: 'Programa m²' },
      { slotKey: 's2', label: 'Subsistemas' },
      { slotKey: 's3', label: 'Permisos' },
    ]),
  },
];

export function getBuiltinPatternById(id: string): BuiltinPatternDefinition | undefined {
  return BUILTIN_PATTERNS.find((p) => p.id === id);
}
