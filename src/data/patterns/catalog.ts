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
      'Sistema completo de principio a fin para una obra: ciclo de proyecto M1–M6, factibilidad bioclimática, presupuesto E1–E8, plan de obra con compuertas y Panel Ejecutivo vivo con Nudos.',
    category: 'obra-arquitectura',
    folderDefaultName: 'Obra Residencial',
    folderColor: '#ee7c2b',
    highlights: [
      '4 Hilos operativos + Panel Ejecutivo vivo con Nudos',
      'Gráfico Presupuesto vs. Ejecutado por etapa con selector de moneda',
      'Regla en cascada entre hitos (corrimiento de fechas) + alertas accionables',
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
        description: 'Cronograma maestro por etapas, sub-fases críticas y planificación anticipada.',
        templateId: 'site-master-schedule',
      },
      {
        slotKey: 'exec',
        title: 'Panel Ejecutivo de Obra',
        description:
          'Tablero vivo consolidando cronograma, presupuesto, gráfico comparativo por moneda, regla de fechas en cascada y accesos directos.',
        isExecutivePanel: true,
        defaultMode: 'lienzo',
        defaultView: 'mindmap',
        buildCustomHilo: (_mode, slotIdMap, slotLabelsByKey, _now, slotNodesByKey) => {
          const scheduleNodes = slotNodesByKey?.s4 ?? [];
          const gateACard =
            scheduleNodes.find((n) => n.title.includes('HITO E5-A')) ?? scheduleNodes[0];
          const gateBCard =
            scheduleNodes.find((n) => n.title.includes('HITO E5-B')) ?? scheduleNodes[1];

          return buildExecutivePanelPayload(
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
                title: 'Presupuesto vs. Ejecutado por Etapa (Nudo)',
                chartKind: 'line',
                nudoChart: {
                  config: {
                    groupBy: 'Etapa',
                    valueOp: 'sum',
                    valueColumn: 'Presupuesto',
                    value2Column: 'Ejecutado',
                    currencyFilter: '$ARS',
                  },
                  cables: [{ fromObjectId: 'p1-exec-budget', label: 'Curva costos', curve: 'curved' }],
                },
              },
            ],
            slotIdMap,
            slotLabelsByKey,
            {
              top: {
                kind: 'nudo-rollup',
                id: 'p1-exec-nudo-rollup',
                title: 'Resumen Financiero por Moneda',
                config: {
                  autoGroupCurrency: true,
                  metrics: [
                    { id: 'p1m1', key: 'presupuesto', label: 'Presupuesto', kind: 'aggregate', op: 'sum', column: 'Presupuesto', format: 'currency' },
                    { id: 'p1m2', key: 'comprometido', label: 'Comprometido', kind: 'aggregate', op: 'sum', column: 'Comprometido', format: 'currency' },
                    { id: 'p1m3', key: 'ejecutado', label: 'Ejecutado', kind: 'aggregate', op: 'sum', column: 'Ejecutado', format: 'currency' },
                    { id: 'p1m4', key: 'saldo_cert', label: 'Saldo a certificar', kind: 'formula', formula: 'comprometido - ejecutado', format: 'currency' },
                    { id: 'p1m5', key: 'desvio_pct', label: 'Desvío %', kind: 'formula', formula: '(ejecutado - presupuesto) / presupuesto * 100', format: 'percent', warnWhen: 'positive' },
                  ],
                },
                cables: [{ fromObjectId: 'p1-exec-budget', label: 'Costos' }],
              },
              bottom: {
                kind: 'nudo-alerts',
                id: 'p1-exec-nudo-alerts',
                title: 'Vencimientos y Compuertas de Obra',
                config: {
                  rules: [
                    {
                      id: 'p1a1',
                      label: 'Hitos vencidos',
                      kind: 'overdue',
                      severity: 'critical',
                      suggestedAction: { kind: 'set-priority', value: 'High' },
                    },
                    {
                      id: 'p1a2',
                      label: 'Próximos 35 días (activar seguimiento)',
                      kind: 'due-soon',
                      daysAhead: 35,
                      severity: 'warning',
                      suggestedAction: { kind: 'set-status', value: 'In Progress' },
                    },
                  ],
                },
                cables: [{ fromObjectId: 'exec-ref-s4', label: 'Plan E1–E8', labelT: 0.34 }],
              },
            },
            {
              bottomStrip: {
                kind: 'card-cascade',
                fromCard: {
                  id: 'p1-exec-card-e5a',
                  title: 'Compuerta Origen: Hito E5-A',
                  sourceSlotKey: 's4',
                  targetCardId: gateACard?.id,
                },
                toCard: {
                  id: 'p1-exec-card-e5b',
                  title: 'Compuerta Dependiente: Hito E5-B',
                  sourceSlotKey: 's4',
                  targetCardId: gateBCard?.id,
                },
                ruleCable: {
                  id: 'p1-exec-rule-cascade',
                  label: 'Cascada +15 d',
                  curve: 'straight',
                  rule: {
                    scope: 'card-to-card',
                    conditions: [{ id: 'p1rc1', field: 'status', op: 'neq', value: 'Done' }],
                    action: { kind: 'shift-due-date', daysOffset: 15 },
                  },
                },
                guideId: 'p1-exec-guide',
                guideText:
                  'Guía de Nudos en este Panel:\n• Gráfico Presupuesto vs. Ejecutado: cambiá la moneda ($ARS / USD) desde su selector superior.\n• Cable ámbar «Cascada +15 d»: hacé clic en el aviso ⚡ para reprogramar Hito E5-B respecto a Hito E5-A y probá «Revertir».\n• Alertas: usá ⚡ Aplicar para pasar a En progreso las compuertas próximas.',
              },
            }
          );
        },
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
      'Control operativo y financiero de un estudio u oficina técnica: ingresos y egresos de estructura, facturación y cobranzas, capacidad de equipo y Panel de Dirección con Nudos.',
    category: 'estudio-operaciones',
    folderDefaultName: 'Dirección de Estudio',
    folderColor: '#2a9d8f',
    highlights: [
      '3 Hilos operativos + Panel de Dirección vivo con Nudos',
      'Gráficos de Presupuesto vs. Real por moneda y Horas vs. Capacidad',
      'Alerta automática de sobrecarga de equipo + cobranzas accionables',
    ],
    hilos: [
      {
        slotKey: 's1',
        title: 'Finanzas de Empresa: Ingresos, Egresos y Caja',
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
          'Vista consolidada de caja, cobranzas pendientes, gráficos comparativos por Nudos y alertas de sobrecarga del equipo.',
        isExecutivePanel: true,
        defaultMode: 'lienzo',
        defaultView: 'mindmap',
        buildCustomHilo: (_mode, slotIdMap, slotLabelsByKey) =>
          buildExecutivePanelPayload(
            [
              { slotKey: 's1', title: 'Ingresos y Caja' },
              { slotKey: 's2', title: 'Facturación y Cobros' },
              { slotKey: 's3', title: 'Capacidad y Equipo' },
            ],
            [
              {
                kind: 'hilo-view',
                id: 'p2-exec-pnl',
                title: 'Movimientos de Ingresos, Egresos y Caja (Vivo)',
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
                title: 'Presupuesto vs. Real por Categoría (Nudo)',
                chartKind: 'bar',
                nudoChart: {
                  config: {
                    groupBy: 'Categoría',
                    valueOp: 'sum',
                    valueColumn: 'Presupuesto',
                    value2Column: 'Real',
                    currencyFilter: 'USD',
                  },
                  cables: [{ fromObjectId: 'p2-exec-pnl', label: 'Finanzas', curve: 'curved' }],
                },
              },
              {
                kind: 'chart',
                id: 'p2-exec-chart-cap',
                title: 'Horas Asignadas vs. Capacidad por Rol (Nudo)',
                chartKind: 'bar',
                nudoChart: {
                  config: {
                    groupBy: 'Rol / Especialidad',
                    valueOp: 'sum',
                    valueColumn: 'Horas Asignadas',
                    value2Column: 'Capacidad Máx. (hs)',
                  },
                  cables: [
                    { fromObjectId: 'exec-ref-s3', label: 'Capacidad', labelT: 0.32, curve: 'curved' },
                  ],
                },
              },
            ],
            slotIdMap,
            slotLabelsByKey,
            {
              top: {
                kind: 'nudo-rollup',
                id: 'p2-exec-nudo-rollup',
                title: 'Resultado Neto por Moneda',
                config: {
                  autoGroupCurrency: true,
                  metrics: [
                    {
                      id: 'p2m1',
                      key: 'ingresos',
                      label: 'Ingresos',
                      kind: 'aggregate',
                      op: 'sum',
                      column: 'Real',
                      filters: [{ id: 'p2f1', field: 'Tipo Movimiento', op: 'eq', value: 'Ingreso' }],
                      format: 'currency',
                    },
                    {
                      id: 'p2m2',
                      key: 'egresos',
                      label: 'Egresos',
                      kind: 'aggregate',
                      op: 'sum',
                      column: 'Real',
                      filters: [{ id: 'p2f2', field: 'Tipo Movimiento', op: 'eq', value: 'Egreso' }],
                      format: 'currency',
                    },
                    {
                      id: 'p2m3',
                      key: 'resultado_neto',
                      label: 'Resultado Neto',
                      kind: 'formula',
                      formula: 'ingresos - egresos',
                      format: 'currency',
                      warnWhen: 'negative',
                    },
                  ],
                },
                cables: [{ fromObjectId: 'exec-ref-s1', label: 'Flujo de Caja', labelT: 0.52 }],
              },
              bottom: {
                kind: 'nudo-alerts',
                id: 'p2-exec-nudo-alerts',
                title: 'Cobranzas, Vencimientos y Sobrecarga',
                config: {
                  rules: [
                    { id: 'p2a1', label: 'Facturas vencidas', kind: 'overdue', severity: 'critical' },
                    {
                      id: 'p2a2',
                      label: 'Próximos 10 días (priorizar)',
                      kind: 'due-soon',
                      daysAhead: 10,
                      severity: 'warning',
                      suggestedAction: { kind: 'set-priority', value: 'High' },
                    },
                    {
                      id: 'p2a3',
                      label: 'Sobrecarga horaria (> máx.)',
                      kind: 'threshold',
                      field: 'Horas Asignadas',
                      op: 'gt',
                      compareField: 'Capacidad Máx. (hs)',
                      severity: 'critical',
                    },
                  ],
                },
                cables: [
                  { fromObjectId: 'p2-exec-invoices', label: 'Cobranzas' },
                  { fromObjectId: 'exec-ref-s3', label: 'Equipo', labelT: 0.33 },
                ],
              },
            },
            {
              bottomStrip: {
                kind: 'guide',
                id: 'p2-exec-guide',
                text: 'Guía de Nudos en este Panel: • Resultado Neto separa Ingresos y Egresos por Moneda mediante filtros por métrica. • Gráfico Presupuesto vs. Real admite cambiar entre USD y $ARS en vivo. • Gráfico de Capacidad compara Horas Asignadas vs. Capacidad Máx. • Alertas combina 2 Hilos: detecta sobrecarga horaria (46 > 40 hs) y permite elevar a prioridad Alta los cobros próximos con ⚡ Aplicar.',
              },
            }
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
      'Operación diaria en sitio: plan maestro de etapas y compuertas, control de calidad y lista de detalles, diario de obra y seguridad, registro de consultas técnicas y Tablero de Dirección.',
    category: 'obra-arquitectura',
    folderDefaultName: 'Dirección de Obra',
    folderColor: '#3b7a9e',
    highlights: [
      '4 Hilos de obra en campo + Tablero de Dirección con Nudos',
      'Regla asistida por Etapa (Control de Calidad → Plan de Obra)',
      'Flujo encadenado: Calidad + Consultas Técnicas → Tabla Maestra → Gráfico y Alertas',
    ],
    hilos: [
      {
        slotKey: 's1',
        title: 'Plan de Obra y Plan Anticipado (E1–E8)',
        description: 'Secuencia de ejecución, restricciones y compuertas de liberación.',
        templateId: 'site-master-schedule',
      },
      {
        slotKey: 's2',
        title: 'Control de Calidad de Campo y Lista de Repasos',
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
        title: 'Registro de Consultas Técnicas y Muestras',
        description: 'Consultas técnicas de obra, muestras de materiales y respuestas formales.',
        templateId: 'site-rfi-submittals',
      },
      {
        slotKey: 'exec',
        title: 'Tablero de Dirección de Obra',
        description:
          'Consola de control de calidad en campo, bitácora diaria, consultas técnicas, tabla maestra encadenada y regla de bloqueo sobre el Plan.',
        isExecutivePanel: true,
        defaultMode: 'lienzo',
        defaultView: 'mindmap',
        buildCustomHilo: (_mode, slotIdMap, slotLabelsByKey) =>
          buildExecutivePanelPayload(
            [
              { slotKey: 's1', title: 'Plan E1–E8' },
              { slotKey: 's2', title: 'Control de Calidad' },
              { slotKey: 's3', title: 'Diario de Obra' },
              { slotKey: 's4', title: 'Consultas y Muestras' },
            ],
            [
              {
                kind: 'hilo-view',
                id: 'p3-exec-qaqc',
                title: 'Control de Calidad y Lista de Repasos (Vivo)',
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
                title: 'Observaciones de Control de Calidad',
                sourceSlotKey: 's2',
                chartKind: 'bar',
                bindingMode: 'by-label',
              },
              {
                kind: 'chart',
                id: 'p3-exec-chart-rfi',
                title: 'Carga Consolidada de Campo por Hilo (Nudo)',
                chartKind: 'donut',
                nudoChart: {
                  config: {
                    groupBy: 'sourceHilo',
                    valueOp: 'count',
                  },
                  cables: [
                    {
                      fromObjectId: 'p3-exec-nudo-table',
                      label: 'Desde Tabla Maestra',
                      labelT: 0.71,
                      curve: 'elbow',
                    },
                  ],
                },
              },
            ],
            slotIdMap,
            slotLabelsByKey,
            {
              top: {
                kind: 'nudo-table',
                id: 'p3-exec-nudo-table',
                title: 'Bandeja Consolidada: Calidad + Consultas',
                config: {
                  showSourceColumn: true,
                  visibleColumns: ['Código', 'Etapa', 'En poder de'],
                },
                cables: [
                  { fromObjectId: 'exec-ref-s2', label: 'Control de Calidad', labelT: 0.56 },
                  {
                    fromObjectId: 'exec-ref-s4',
                    label: 'Consultas',
                    columnAliases: { 'N° Ref': 'Código', 'Etapa / Rubro': 'Etapa' },
                  },
                ],
              },
              bottom: {
                kind: 'nudo-alerts',
                id: 'p3-exec-nudo-alerts',
                title: 'Compuertas de Calidad y Consultas Vencidas',
                config: {
                  rules: [
                    { id: 'p3a1', label: 'Vencidos en campo', kind: 'overdue', severity: 'critical' },
                    {
                      id: 'p3a2',
                      label: 'En poder de (priorizar pendientes)',
                      kind: 'blocked-owner',
                      field: 'En poder de',
                      severity: 'warning',
                      suggestedAction: { kind: 'set-priority', value: 'High' },
                    },
                  ],
                },
                cables: [{ fromObjectId: 'p3-exec-nudo-table', label: 'Desde Tabla Maestra' }],
              },
            },
            {
              ruleCables: [
                {
                  id: 'p3-exec-rule-stage-block',
                  fromObjectId: 'p3-exec-qaqc',
                  toObjectId: 'exec-ref-s1',
                  label: 'Cruce por Etapa',
                  curve: 'curved',
                  rule: {
                    scope: 'match-by-key',
                    matchKey: 'Etapa',
                    conditions: [
                      { id: 'p3r1', field: 'label', op: 'eq', value: 'Observado / Reproceso' },
                    ],
                    action: {
                      kind: 'set-property',
                      propertyName: 'Restricción / Bloqueo',
                      value: 'Control de Calidad observado — requiere reproceso',
                    },
                  },
                },
              ],
              bottomStrip: {
                kind: 'guide',
                id: 'p3-exec-guide',
                text: 'Guía de Nudos en este Panel: • Cable ámbar «Cruce por Etapa» (Regla asistida): cruza observaciones de Control de Calidad con el Plan E1–E8 por Etapa y propone marcar la restricción en 1 clic (con «Revertir»). • Flujo encadenado en 2 niveles: Control de Calidad + Consultas Técnicas alimentan la Tabla Maestra, y esa tabla alimenta al Gráfico por Hilo y a las Alertas; editá una fila en la Tabla y mirá cómo se recalcula todo en vivo.',
              },
            }
          ),
      },
    ],
    ...buildCanonicalEntramadoTopology([
      { slotKey: 's1', label: 'Compuertas' },
      { slotKey: 's2', label: 'Control de Calidad' },
      { slotKey: 's3', label: 'Parte diario' },
      { slotKey: 's4', label: 'Consultas y muestras' },
    ]),
  },

  // ==========================================================================
  // 4. LICITACIÓN, CONTRATOS Y ABASTECIMIENTO
  // ==========================================================================
  {
    id: 'pat-licitacion-contratos-compras',
    title: 'Licitación, Contratos y Abastecimiento',
    description:
      'Circuito completo de compras y subcontratación: comparativa de oferentes, gestión del ciclo de vida contractual, cuadrillas y seguros ART, inventario con órdenes de compra y Panel de Compras.',
    category: 'obra-arquitectura',
    folderDefaultName: 'Compras y Contratos',
    folderColor: '#8a5a8b',
    highlights: [
      '4 Hilos de abastecimiento + Panel de Compras vivo con Nudos',
      'Valorización automática de stock y pedidos por moneda (producto sumado)',
      'Gráfico de montos contractuales por moneda + alertas accionables',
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
        title: 'Contratos, Adendas y Cumplimiento',
        description: 'Gestión del ciclo de vida contractual, libro de obra, garantías, adendas y vencimientos.',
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
        title: 'Inventario de Materiales, Acopios y Órdenes de Compra',
        description: 'Stock mínimo en depósito, acopios contratados y órdenes de compra.',
        templateId: 'crew-inventory-procurement',
      },
      {
        slotKey: 'exec',
        title: 'Panel de Compras y Contrataciones',
        description:
          'Consola de licitaciones, valorización de inventario, montos de contratos por moneda y habilitación de cuadrillas.',
        isExecutivePanel: true,
        defaultMode: 'lienzo',
        defaultView: 'mindmap',
        buildCustomHilo: (_mode, slotIdMap, slotLabelsByKey) =>
          buildExecutivePanelPayload(
            [
              { slotKey: 's1', title: 'Licitaciones' },
              { slotKey: 's2', title: 'Contratos' },
              { slotKey: 's3', title: 'Cuadrillas y ART' },
              { slotKey: 's4', title: 'Inventario y Compras' },
            ],
            [
              {
                kind: 'hilo-view',
                id: 'p4-exec-bidding',
                title: 'Cuadro Comparativo de Ofertas (Vivo)',
                sourceSlotKey: 's1',
                viewKind: 'table',
                visibleColumns: ['Gremio / Proveedor', 'Oferta', 'Moneda', 'Plazo (días)', 'Adjudicado'],
              },
              {
                kind: 'hilo-view',
                id: 'p4-exec-inv',
                title: 'Inventario, Acopios y Órdenes de Compra (Vivo)',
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
                title: 'Montos de Contratos por Tipo (Nudo)',
                chartKind: 'bar',
                nudoChart: {
                  config: {
                    groupBy: 'Tipo',
                    valueOp: 'sum',
                    valueColumn: 'Monto',
                    currencyFilter: 'USD',
                  },
                  cables: [
                    {
                      fromObjectId: 'exec-ref-s2',
                      label: 'Monto > 0',
                      labelT: 0.85,
                      curve: 'elbow',
                      filters: [{ id: 'p4chf1', field: 'Monto', op: 'gt', value: '0' }],
                    },
                  ],
                },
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
            slotLabelsByKey,
            {
              top: {
                kind: 'nudo-rollup',
                id: 'p4-exec-nudo-rollup',
                title: 'Síntesis de Compulsa e Inventario por Moneda',
                config: {
                  autoGroupCurrency: true,
                  metrics: [
                    {
                      id: 'p4m1',
                      key: 'adjudicado',
                      label: 'Monto Adjudicado',
                      kind: 'aggregate',
                      op: 'sum',
                      column: 'Oferta',
                      filters: [{ id: 'p4f1', field: 'Adjudicado', op: 'eq', value: 'true' }],
                      format: 'currency',
                    },
                    {
                      id: 'p4m2',
                      key: 'menor_oferta',
                      label: 'Menor Oferta Compulsa',
                      kind: 'aggregate',
                      op: 'min',
                      column: 'Oferta',
                      filters: [
                        { id: 'p4f2', field: 'label', op: 'eq', value: 'En Comparativa' },
                        { id: 'p4f3', field: 'Oferta', op: 'gt', value: '0' },
                      ],
                      format: 'currency',
                    },
                    {
                      id: 'p4m3',
                      key: 'valor_stock',
                      label: 'Valorización Stock',
                      kind: 'aggregate',
                      op: 'sum_product',
                      column: 'Stock actual',
                      columnB: 'Costo unitario',
                      format: 'currency',
                    },
                    {
                      id: 'p4m4',
                      key: 'valor_pedidos',
                      label: 'Órdenes de Compra Pedidas',
                      kind: 'aggregate',
                      op: 'sum_product',
                      column: 'Cantidad pedida',
                      columnB: 'Costo unitario',
                      format: 'currency',
                    },
                    {
                      id: 'p4m5',
                      key: 'exposicion_total',
                      label: 'Exposición Total',
                      kind: 'formula',
                      formula: 'adjudicado + valor_pedidos',
                      format: 'currency',
                    },
                  ],
                },
                cables: [
                  { fromObjectId: 'exec-ref-s1', label: 'Compulsa', labelT: 0.54 },
                  { fromObjectId: 'p4-exec-inv', label: 'Inventario' },
                ],
              },
              bottom: {
                kind: 'nudo-alerts',
                id: 'p4-exec-nudo-alerts',
                title: 'Stock Mínimo y Pólizas ART',
                config: {
                  rules: [
                    {
                      id: 'p4a1',
                      label: 'Stock bajo mínimo (iniciar compra)',
                      kind: 'threshold',
                      filters: [{ id: 'p4af1', field: 'Stock mínimo', op: 'gt', value: '0' }],
                      field: 'Stock actual',
                      op: 'lte',
                      compareField: 'Stock mínimo',
                      severity: 'critical',
                      suggestedAction: { kind: 'set-status', value: 'In Progress' },
                    },
                    {
                      id: 'p4a2',
                      label: 'ART / Seguros pendientes (activar trámite)',
                      kind: 'gate-pending',
                      field: 'ART / Seguros OK',
                      severity: 'warning',
                      suggestedAction: { kind: 'set-status', value: 'In Progress' },
                    },
                  ],
                },
                cables: [
                  { fromObjectId: 'p4-exec-inv', label: 'Stock' },
                  {
                    fromObjectId: 'exec-ref-s3',
                    label: 'Cuadrillas ART',
                    labelT: 0.33,
                    filters: [
                      {
                        id: 'p4cf1',
                        field: 'Tipo Registro',
                        op: 'eq',
                        value: 'Cuadrilla / Contrato',
                      },
                    ],
                  },
                ],
              },
            },
            {
              bottomStrip: {
                kind: 'guide',
                id: 'p4-exec-guide',
                text: 'Guía de Nudos en este Panel: • Tildá o destildá «Adjudicado» en el Cuadro Comparativo de Ofertas para ver recalcular en vivo el Monto Adjudicado y la Exposición Total por Moneda. • El Cuadro Resumen combina Licitaciones + Inventario usando suma condicional, producto sumado (Stock × Costo unitario y Pedidos × Costo unitario) y Exposición Total. • El Gráfico de Contratos filtra solo documentos con Monto > 0 y permite alternar USD / $ARS. • En Alertas, usá ⚡ Aplicar para iniciar reposición o alta ART.',
              },
            }
          ),
      },
    ],
    ...buildCanonicalEntramadoTopology([
      { slotKey: 's1', label: 'Adjudicación' },
      { slotKey: 's2', label: 'Contratos' },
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
      'Sistema transversal para equipos de producto o proyectos multidisciplinarios: hoja de ruta y ciclos de trabajo, control formal de órdenes de cambio, registro de riesgos y decisiones (riesgos, supuestos, incidencias y decisiones) y Panel Ejecutivo.',
    category: 'proyectos-producto',
    folderDefaultName: 'Lanzamiento de Producto',
    folderColor: '#c9a050',
    highlights: [
      '3 Hilos operativos + Panel Ejecutivo de Lanzamiento con Nudos',
      'Tabla Maestra unificando Ciclos, Órdenes de Cambio y Riesgos con alias',
      'Flujo encadenado en 2 niveles hacia Gráfico comparativo y Alertas',
    ],
    hilos: [
      {
        slotKey: 's1',
        title: 'Plan de Proyecto Ágil y Ciclos de Trabajo',
        description: 'Objetivos, entregables, dependencias y seguimiento por ciclos de trabajo.',
        templateId: 'pm-general-agile',
      },
      {
        slotKey: 's2',
        title: 'Control de Órdenes de Cambio',
        description: 'Solicitudes de cambio de alcance, evaluación de impacto en costo/plazo y aprobaciones.',
        templateId: 'pm-change-orders',
      },
      {
        slotKey: 's3',
        title: 'Registro de Riesgos y Decisiones',
        description: 'Centraliza riesgos, supuestos, incidencias activas y decisiones trazables del proyecto.',
        templateId: 'pm-raid-decisions',
      },
      {
        slotKey: 'exec',
        title: 'Panel Ejecutivo de Lanzamiento',
        description:
          'Resumen vivo del avance de entregables, riesgos críticos y órdenes de cambio consolidados en cadena.',
        isExecutivePanel: true,
        defaultMode: 'lienzo',
        defaultView: 'mindmap',
        buildCustomHilo: (_mode, slotIdMap, slotLabelsByKey) =>
          buildExecutivePanelPayload(
            [
              { slotKey: 's1', title: 'Plan y Ciclos' },
              { slotKey: 's2', title: 'Órdenes de Cambio' },
              { slotKey: 's3', title: 'Riesgos y Decisiones' },
            ],
            [
              {
                kind: 'hilo-view',
                id: 'p5-exec-kanban',
                title: 'Avance de Ciclos y Entregables (Vivo)',
                sourceSlotKey: 's1',
                viewKind: 'kanban',
                groupBy: 'status',
              },
              {
                kind: 'hilo-view',
                id: 'p5-exec-raid',
                title: 'Registro de Riesgos y Decisiones (Vivo)',
                sourceSlotKey: 's3',
                viewKind: 'table',
                visibleColumns: ['Tipo de Registro', 'Área / Fase', 'Severidad', 'En poder de'],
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
                title: 'Carga Consolidada por Hilo (Nudo)',
                chartKind: 'bar',
                nudoChart: {
                  config: {
                    groupBy: 'sourceHilo',
                    valueOp: 'count',
                  },
                  cables: [
                    {
                      fromObjectId: 'p5-exec-nudo-table',
                      label: 'Desde Tabla Maestra',
                      labelT: 0.71,
                      curve: 'elbow',
                    },
                  ],
                },
              },
            ],
            slotIdMap,
            slotLabelsByKey,
            {
              top: {
                kind: 'nudo-table',
                id: 'p5-exec-nudo-table',
                title: 'Tabla Maestra: Ciclos, Cambios y Riesgos',
                config: {
                  showSourceColumn: true,
                  visibleColumns: ['En poder de', 'Severidad', 'Impacto Costo'],
                },
                cables: [
                  {
                    fromObjectId: 'exec-ref-s1',
                    label: 'Ciclos',
                    labelT: 0.52,
                    columnAliases: { Responsable: 'En poder de' },
                  },
                  { fromObjectId: 'exec-ref-s2', label: 'Órdenes de Cambio', labelT: 0.6 },
                  { fromObjectId: 'p5-exec-raid', label: 'Riesgos' },
                ],
              },
              bottom: {
                kind: 'nudo-alerts',
                id: 'p5-exec-nudo-alerts',
                title: 'Bloqueos, Riesgos y Vencimientos',
                config: {
                  rules: [
                    { id: 'p5a1', label: 'Entregables vencidos', kind: 'overdue', severity: 'critical' },
                    {
                      id: 'p5a2',
                      label: 'En poder de (elevar a prioridad Alta)',
                      kind: 'blocked-owner',
                      field: 'En poder de',
                      severity: 'warning',
                      suggestedAction: { kind: 'set-priority', value: 'High' },
                    },
                  ],
                },
                cables: [{ fromObjectId: 'p5-exec-nudo-table', label: 'Desde Tabla Maestra' }],
              },
            },
            {
              bottomStrip: {
                kind: 'guide',
                id: 'p5-exec-guide',
                text: 'Guía de Nudos en este Panel: • La Tabla Maestra consolida 3 Hilos distintos y usa un alias en el cable de Ciclos (Responsable → En poder de) para alinear columnas sin duplicar tarjetas. • Desde la Tabla Maestra salen 2 Nudos derivados (flujo en 2 niveles) hacia el Gráfico por Hilo y hacia las Alertas. • Editá cualquier celda directamente en la Tabla Maestra o probá ⚡ Aplicar todos en las Alertas.',
              },
            }
          ),
      },
    ],
    ...buildCanonicalEntramadoTopology([
      { slotKey: 's1', label: 'Entregables' },
      { slotKey: 's2', label: 'Órdenes de Cambio' },
      { slotKey: 's3', label: 'Riesgos y Decisiones' },
    ]),
  },

  // ==========================================================================
  // 6. PROYECTO EJECUTIVO, CATÁLOGO TÉCNICO Y PERMISOS
  // ==========================================================================
  {
    id: 'pat-ejecutivo-catalogo-permisos',
    title: 'Proyecto Ejecutivo, Catálogo Técnico y Permisos',
    description:
      'Coordinación técnica integral antes de obra: programa espacial y balance de m², catálogo por subsistemas y envolvente SUB-01..05, expediente municipal y Panel Técnico con Nudos.',
    category: 'proyectos-producto',
    folderDefaultName: 'Coordinación Técnica',
    folderColor: '#5d9b6f',
    highlights: [
      '3 Hilos técnicos + Panel de Coordinación vivo con Nudos',
      'Gráfico comparativo m² Objetivo vs. m² Proyectado por Zona',
      'Tabla libre del Lienzo sumada al Balance de Superficies + alertas accionables',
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
          'Consola viva de catálogo de subsistemas, seguimiento de permisos, gráfico de superficies y tabla libre conectada al balance.',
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
                title: 'm² Objetivo vs. Proyectado por Zona (Nudo)',
                chartKind: 'bar',
                nudoChart: {
                  config: {
                    groupBy: 'Zona',
                    valueOp: 'sum',
                    valueColumn: 'm² Objetivo',
                    value2Column: 'm² Proyectado',
                  },
                  cables: [
                    { fromObjectId: 'exec-ref-s1', label: 'Superficies', labelT: 0.33, curve: 'curved' },
                  ],
                },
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
            slotLabelsByKey,
            {
              top: {
                kind: 'nudo-rollup',
                id: 'p6-exec-nudo-rollup',
                title: 'Balance de Superficies (m²)',
                config: {
                  autoGroupCurrency: false,
                  groupByColumn: '',
                  metrics: [
                    { id: 'p6m1', key: 'objetivo', label: 'm² Objetivo', kind: 'aggregate', op: 'sum', column: 'm² Objetivo', format: 'number', unit: 'm²' },
                    { id: 'p6m2', key: 'proyectado', label: 'm² Proyectado', kind: 'aggregate', op: 'sum', column: 'm² Proyectado', format: 'number', unit: 'm²' },
                    { id: 'p6m3', key: 'diferencia', label: 'Diferencia', kind: 'formula', formula: 'proyectado - objetivo', format: 'number', unit: 'm²' },
                    { id: 'p6m4', key: 'desvio_m2', label: 'Desvío %', kind: 'formula', formula: '(proyectado - objetivo) / objetivo * 100', format: 'percent' },
                  ],
                },
                cables: [{ fromObjectId: 'exec-ref-s1', label: 'Programa m²', labelT: 0.52 }],
              },
              bottom: {
                kind: 'nudo-alerts',
                id: 'p6-exec-nudo-alerts',
                title: 'Verif. Térmica P07 y Vencimientos Municipales',
                config: {
                  rules: [
                    {
                      id: 'p6a1',
                      label: 'Verif. Térmica P07 pendiente (aprobar)',
                      kind: 'gate-pending',
                      field: 'Verif. Térmica P07',
                      severity: 'warning',
                      suggestedAction: {
                        kind: 'set-property',
                        propertyName: 'Verif. Térmica P07',
                        value: 'true',
                      },
                    },
                    { id: 'p6a2', label: 'Permisos vencidos', kind: 'overdue', severity: 'critical' },
                    { id: 'p6a3', label: 'Visados próximos (14 d)', kind: 'due-soon', daysAhead: 14, severity: 'warning' },
                  ],
                },
                cables: [
                  { fromObjectId: 'exec-ref-s2', label: 'Catálogo SUB', labelT: 0.29, curve: 'elbow' },
                  { fromObjectId: 'p6-exec-permits', label: 'Permisos' },
                ],
              },
            },
            {
              bottomStrip: {
                kind: 'free-table',
                table: {
                  id: 'p6-exec-free-table',
                  title: 'Anexo Semicubiertos y Exterior (Tabla Libre conectada por Nudo)',
                  rows: [
                    ['Espacio', 'Zona', 'm² Objetivo', 'm² Proyectado'],
                    ['Galería Cubierta Acceso', 'Exterior / Semicubierto', '18', '20'],
                    ['Deck Solarium Norte', 'Exterior / Semicubierto', '24', '22'],
                  ],
                },
                dataCables: [
                  {
                    toObjectId: 'p6-exec-nudo-rollup',
                    label: 'Anexo m²',
                    labelT: 0.18,
                    curve: 'elbow',
                  },
                ],
                guideId: 'p6-exec-guide',
                guideText:
                  'Guía de Nudos en este Panel:\n• La Tabla Libre de la izquierda se suma al Hilo Programa Espacial dentro del Balance de Superficies (m²): editá un número en la tabla libre y mirá el recálculo instantáneo.\n• El Gráfico compara m² Objetivo vs. Proyectado por Zona.\n• En Alertas, usá ⚡ Aplicar para aprobar ítems con Verif. Térmica P07 pendiente.',
              },
            }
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
