/**
 * Diccionario aislado en español para Nudos (A7 / R3-B2).
 * Importado exclusivamente por el motor y los componentes lazy del Lienzo
 * para mantener `index-*.js` por debajo del límite de 500 kB.
 */
export const NUDOS_ES = {
  // Herramienta y barra
  'nudo.tool.label': 'Nudo',
  'nudo.tool.title': 'Conectar Nudo reactivo (Datos o Regla asistida)',
  'nudo.toolbar.dimCables': 'Atenuar cables',
  'nudo.toolbar.dimCablesOn': 'Cables atenuados',
  'nudo.toolbar.dimCablesTitle': 'Atenuar cables de Nudos no seleccionados',
  'nudo.menu.groupTitle': 'Nudos y Consolidación',
  'nudo.add.table': 'Tabla Maestra',
  'nudo.add.rollup': 'Cuadro Resumen',
  'nudo.add.alerts': 'Alertas y Compuertas',

  // Modos y píldoras de cables
  'nudo.kind.tab': 'Nudo',
  'nudo.kind.incompatible': 'Estos dos bloques no son compatibles para crear un Nudo reactivo.',
  'nudo.mode.data': 'Datos',
  'nudo.mode.rule': 'Regla asistida',
  'nudo.pill.rows': '{count} filas',
  'nudo.pill.rowSingle': '1 fila',
  'nudo.pill.noRows': '0 filas',
  'nudo.pill.pendingActions': '{count} pendientes',
  'nudo.pill.pendingSingle': '1 pendiente',
  'nudo.pill.upToDate': 'Al día',
  'nudo.pill.unassigned': 'Sin asignar',
  'nudo.pill.trashed': 'Origen en papelera',
  'nudo.pill.missing': 'Origen eliminado',
  'nudo.pill.cycleError': 'Bucle detectado',
  'nudo.pill.depthError': 'Límite de profundidad',

  // Validaciones y toasts
  'nudo.toast.cycleBlocked': 'Bucle detectado en los Nudos: no se puede conectar.',
  'nudo.toast.incompatible': 'Estos bloques no admiten un Nudo reactivo; usá Flecha o Rama para enlaces visuales.',
  'nudo.toast.createdData': 'Nudo de datos conectado.',
  'nudo.toast.createdRule': 'Nudo de regla asistida conectado.',
  'nudo.toast.quickCreated': 'Bloque «{title}» creado y conectado con Nudo.',
  'nudo.toast.rulesApplied': 'Aplicados {count} cambios asistidos.',
  'nudo.toast.rulesAppliedSingle': 'Aplicado 1 cambio asistido.',
  'nudo.toast.rulesReverted': 'Cambios asistidos revertidos ({count}).',
  'nudo.toast.rulesRevertedPartial': 'Revertidos {reverted} de {total} cambios (se conservaron ediciones manuales posteriores).',
  'nudo.toast.nothingToApply': 'No hay cambios pendientes para aplicar.',
  'nudo.toast.revertBtn': 'Revertir',

  // Comandos historial H1 (B3)
  'nudo.cmd.add': 'Conectar Nudo',
  'nudo.cmd.patch': 'Editar Nudo',
  'nudo.cmd.remove': 'Eliminar Nudo',

  // Estados vacíos y errores de receptores
  'nudo.empty.table': 'Conectá uno o más Nudos de Datos desde bloques vivos o tablas libres para consolidar filas aquí.',
  'nudo.empty.rollup': 'Conectá un Nudo de Datos para calcular totales, saldos y fórmulas agrupadas por moneda.',
  'nudo.empty.alerts': 'Conectá un Nudo de Datos para monitorear vencimientos, bloqueos y compuertas de aprobación.',
  'nudo.error.cycle': 'Bucle detectado en los Nudos. Eliminá el enlace circular para recalcular.',
  'nudo.error.depth': 'Se superó la profundidad máxima de encadenamiento de Nudos (16 niveles).',
  'nudo.noCurrency': 'Sin moneda',

  // Tabla Maestra Consolidada
  'nudo.table.searchPlaceholder': 'Buscar en {count} filas...',
  'nudo.table.sourceCol': 'Origen',
  'nudo.table.titleCol': 'Título',
  'nudo.table.statusCol': 'Estado',
  'nudo.table.priorityCol': 'Prioridad',
  'nudo.table.dueCol': 'Vencimiento',
  'nudo.table.labelCol': 'Etiqueta',
  'nudo.table.noMatches': 'Sin filas coincidentes.',
  'nudo.table.openHilo': 'Abrir Hilo «{title}»',
  'nudo.table.focusBlock': 'Seleccionar bloque «{title}»',
  'nudo.table.noLabel': 'Sin etiqueta',
  'nudo.table.sourcesBadge': '{sources} fuentes · {rows} filas',
  'nudo.table.dedupNotice': 'Se omitieron {count} filas repetidas.',

  // Cuadro Resumen / Rollup
  'nudo.rollup.byCurrency': 'Por Moneda',
  'nudo.rollup.byGroup': 'Por {col}',
  'nudo.rollup.general': 'General',
  'nudo.rollup.noMetrics': 'Agregá métricas o elegí un preset desde el panel de propiedades.',
  'nudo.rollup.addMetric': '+ Métrica',
  'nudo.rollup.addFormula': '+ Fórmula',

  // Gráfico multi-Hilo
  'nudo.chart.badge': 'Nudo · {sources} fuentes',
  'nudo.chart.badgeSingle': 'Nudo · 1 fuente',
  'nudo.chart.currencyLabel': 'Moneda',
  'nudo.chart.allRows': 'Conteo',
  'nudo.chart.sum': 'Suma',
  'nudo.chart.avg': 'Promedio',

  // Alertas y Compuertas
  'nudo.alerts.allClear': 'Todo al día · Sin alertas activas.',
  'nudo.alerts.countBadge': '{count} alertas',
  'nudo.alerts.applyOne': 'Aplicar',
  'nudo.alerts.applyAll': 'Aplicar todos ({count})',
  'nudo.alerts.severity.critical': 'Crítica',
  'nudo.alerts.severity.warning': 'Atención',
  'nudo.alerts.severity.info': 'Info',

  // Editor de Nudo en Popover
  'nudo.editor.filtersTitle': 'Filtros en el cable (AND)',
  'nudo.editor.addFilter': '+ Filtro',
  'nudo.editor.aliasesTitle': 'Renombrar columnas (opcional)',
  'nudo.editor.aliasesHint': 'Solo necesario si el origen y el destino usan nombres distintos.',
  'nudo.editor.addAlias': '+ Renombrar columna',
  'nudo.editor.ruleTitle': 'Regla asistida en 1 clic',
  'nudo.editor.matchKey': 'Clave de cruce',
  'nudo.editor.conditionsTitle': 'Cuando el origen cumple',
  'nudo.editor.actionTitle': 'Proponer en destino',
  'nudo.editor.previewPending': 'Cambios propuestos ({count})',
  'nudo.editor.applyBtn': 'Aplicar ({count})',
  'nudo.editor.upToDate': 'Sin cambios pendientes (todo al día).',
  'nudo.editor.unassigned': 'Asigná tarjetas a los bloques para evaluar la regla.',
  'nudo.editor.targetUsageTitle': 'Uso en el destino',
  'nudo.editor.editTargetBtn': 'Editar destino →',
  'nudo.props.groupAutoCurrency': 'Automático por Moneda',
  'nudo.props.groupNone': 'Sin agrupar (General)',
  'nudo.props.literalValueOption': 'Valor numérico fijo…',

  // Propiedades e Inspector rápido
  'nudo.props.outgoingTitle': 'Conectar Nudo a nuevo bloque',
  'nudo.props.incomingTitle': 'Nudos entrantes ({count})',
  'nudo.props.configTitle': 'Configuración del receptor',
  'nudo.props.presetsTitle': 'Presets rápidos',
  'nudo.props.presetBudget': 'Presupuesto / Obra',
  'nudo.props.presetPnl': 'Ingresos vs. Egresos',
  'nudo.props.presetM2': 'Superficies m²',
  'nudo.props.presetStock': 'Valorización Stock',
  'nudo.props.presetCapacity': 'Ocupación Equipo',
  'nudo.props.groupBy': 'Agrupar por',
  'nudo.props.autoCurrency': 'Separar por Moneda automáticamente',
  'nudo.props.showSource': 'Mostrar columna «Origen»',
  'nudo.props.columns': 'Columnas visibles (separadas por coma)',
  'nudo.props.valueOp': 'Métrica',
  'nudo.props.valueCol': 'Columna numérica',
  'nudo.props.value2Col': 'Segunda serie (opcional)',
  'nudo.props.chartGroupBy': 'Eje / Agrupación',
  'nudo.props.alertKind.overdue': 'Vencidos (dueDate < hoy)',
  'nudo.props.alertKind.dueSoon': 'Próximos a vencer',
  'nudo.props.alertKind.blockedOwner': 'En poder de (pendientes)',
  'nudo.props.alertKind.gatePending': 'Compuerta pendiente (checkbox)',
  'nudo.props.alertKind.threshold': 'Umbral numérico (colA ≤ colB)',
  'nudo.props.presetPlaceholder': 'Elegir preset rápido…',
  'nudo.props.rollupConfigTitle': 'Métricas del Cuadro Resumen',
  'nudo.ui.cardHiloOrigin': 'Hilo de la tarjeta',
  'nudo.ui.cardTarget': 'Tarjeta específica',
  'nudo.ui.cardHint': 'Edita 1 tarjeta operativa en vivo y admite reglas 1-a-1.',
  'nudo.ui.refHiloTarget': 'Hilo enlazado',
  'nudo.ui.refHint': 'Portal compacto al Hilo completo y fuente de datos para Nudos.',
  'nudo.ui.reset': 'Restablecer',
  'nudo.ui.labelPos': 'Posición etiqueta',
  'nudo.ui.labelPosCenter': 'Centrar',
  'nudo.ui.labelPosHint': 'Agrega una etiqueta para moverla',
  'nudo.ui.labelDragHint': 'Arrastra para mover sobre el cable · Clic para editar',
} as const;

export type NudoTranslationKey = keyof typeof NUDOS_ES;

export function tn(key: NudoTranslationKey, params?: Record<string, string | number>): string {
  let text: string = NUDOS_ES[key];
  if (!params) return text;
  for (const [k, v] of Object.entries(params)) {
    text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
  }
  return text;
}
