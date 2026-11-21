import type { LienzoConnector, LienzoObject } from '../types/lienzo';
import { remapLienzoObjectColors } from '../utils/paletteRemap';

export type TemplateGroupId = 'standard' | 'specialty';

export type TemplateCategoryId =
  | 'workspaces'
  | 'project-management'
  | 'strategy-business'
  | 'operations-process'
  | 'product-design'
  | 'marketing-sales'
  | 'finance-accounting'
  | 'research'
  | 'meetings-agile'
  | 'education'
  | 'brainstorming'
  | 'personal-life'
  | 'legal'
  | 'real-estate'
  | 'manufacturing'
  | 'logistics-supply'
  | 'construction';

export type TemplateIncludeId =
  | 'sticky'
  | 'frame'
  | 'table'
  | 'shape'
  | 'connector'
  | 'hub'
  | 'kanban'
  | 'gantt';

export interface TemplateBuildResult {
  objects: LienzoObject[];
  connectors: LienzoConnector[];
}

export interface TemplateItem {
  id: string;
  title: string;
  description: string;
  category: TemplateCategoryId;
  group: TemplateGroupId;
  includes: TemplateIncludeId[];
  /** Genera los objetos en tamaño estándar M (sin variantes S/L en TRAMA v1) */
  buildObjects: () => TemplateBuildResult;
}

const DUNE_STICKY_PALETTE = ['#f4d58d', '#f2b880', '#a8d5ce', '#e9c89b'];
const DUNE_FLOW_START = '#ee7c2b';
const DUNE_FLOW_STEP = '#f4e8d0';

function withDunePalette(result: TemplateBuildResult): TemplateBuildResult {
  return {
    objects: result.objects.map((o) => remapLienzoObjectColors(o)),
    connectors: result.connectors.map((c) => ({ ...c })),
  };
}

function makeStickyGrid(
  titles: string[],
  cols: number,
  startX = 80,
  startY = 80,
  colors = DUNE_STICKY_PALETTE
): TemplateBuildResult {
  const objects: LienzoObject[] = titles.map((txt, i) => ({
    id: `obj-${i + 1}`,
    type: 'sticky',
    x: startX + (i % cols) * 230,
    y: startY + Math.floor(i / cols) * 190,
    width: 200,
    height: 160,
    text: txt,
    color: colors[i % colors.length],
  }));
  return withDunePalette({ objects, connectors: [] });
}

function makeFlow(steps: string[]): TemplateBuildResult {
  const objects: LienzoObject[] = steps.map((s, i) => ({
    id: `flow-${i + 1}`,
    type: 'shape',
    shapeKind: i === 0 || i === steps.length - 1 ? 'rounded' : 'rect',
    x: 80 + i * 240,
    y: 180,
    width: 185,
    height: 86,
    text: s,
    color: i === 0 ? DUNE_FLOW_START : DUNE_FLOW_STEP,
  }));
  const connectors: LienzoConnector[] = steps.slice(0, -1).map((_, i) => ({
    id: `conn-${i + 1}`,
    fromId: `flow-${i + 1}`,
    toId: `flow-${i + 2}`,
  }));
  return withDunePalette({ objects, connectors });
}

function makeKanbanTemplate(
  title: string,
  columns: string[],
  sampleCards: string[][]
): TemplateBuildResult {
  return withDunePalette({
    objects: [
      {
        id: 'kanban-1',
        type: 'kanban',
        x: 80,
        y: 80,
        width: Math.max(680, columns.length * 220),
        height: 420,
        title,
        kanbanColumns: columns.map((col, idx) => ({
          id: `col-${idx}`,
          title: col,
          cards: (sampleCards[idx] || ['Elemento 1']).map((c, ci) => ({
            id: `card-${idx}-${ci}`,
            text: c,
          })),
        })),
      },
    ],
    connectors: [],
  });
}

function makeTableTemplate(
  title: string,
  headers: string[],
  rows: string[][]
): TemplateBuildResult {
  return withDunePalette({
    objects: [
      {
        id: 'table-1',
        type: 'spreadsheet',
        x: 80,
        y: 80,
        width: Math.max(620, headers.length * 145),
        height: 340,
        title,
        rows: [headers, ...rows],
      },
    ],
    connectors: [],
  });
}

export const TEMPLATE_GROUPS: {
  group: TemplateGroupId;
  categories: TemplateCategoryId[];
}[] = [
  {
    group: 'standard',
    categories: [
      'workspaces',
      'project-management',
      'strategy-business',
      'operations-process',
      'product-design',
      'marketing-sales',
      'finance-accounting',
      'research',
      'meetings-agile',
      'education',
      'brainstorming',
      'personal-life',
    ],
  },
  {
    group: 'specialty',
    categories: [
      'legal',
      'real-estate',
      'manufacturing',
      'logistics-supply',
      'construction',
    ],
  },
];

export const INCLUDE_FILTERS: TemplateIncludeId[] = [
  'sticky',
  'frame',
  'table',
  'shape',
  'connector',
  'hub',
  'kanban',
  'gantt',
];

export const TEMPLATES: TemplateItem[] = [
  // =========================================================================
  // ESPACIOS DE TRABAJO (6)
  // =========================================================================
  {
    id: 'project-command-center',
    title: 'Centro de mando de proyecto',
    description: 'Base de seguimiento con hoja de ruta Gantt, tabla de hitos, marcos, Kanban y notas.',
    category: 'workspaces',
    group: 'standard',
    includes: ['hub', 'gantt', 'table', 'frame', 'sticky', 'connector'],
    buildObjects: () =>
      withDunePalette({
        objects: [
          {
            id: 'hub-main',
            type: 'hub',
            x: 680,
            y: 60,
            width: 640,
            height: 360,
            title: 'Seguimiento del proyecto',
            hubRecords: [
              { id: 'r1', name: 'Arranque y alcance', status: 'Completado', owner: 'Alex', priority: 'Alta' },
              { id: 'r2', name: 'Sistema de diseño', status: 'En progreso', owner: 'Sam', priority: 'Alta' },
              { id: 'r3', name: 'Desarrollo principal', status: 'En progreso', owner: 'Jordan', priority: 'Media' },
              { id: 'r4', name: 'Pruebas y lanzamiento', status: 'Pendiente', owner: 'Taylor', priority: 'Media' },
            ],
          },
          {
            id: 'gantt-main',
            type: 'gantt',
            x: 780,
            y: 470,
            width: 540,
            height: 290,
            title: 'Hoja de ruta',
            ganttTasks: [
              { id: 'g1', name: 'Descubrimiento', start: 0, duration: 3, progress: 100 },
              { id: 'g2', name: 'Diseño', start: 2, duration: 3, progress: 70 },
              { id: 'g3', name: 'Construcción', start: 4, duration: 4, progress: 40 },
              { id: 'g4', name: 'Lanzamiento', start: 7, duration: 2, progress: 0 },
            ],
          },
          {
            id: 'space-1',
            type: 'frame',
            x: 60,
            y: 450,
            width: 660,
            height: 340,
            title: 'Zona 1 — Fases de ejecución',
            color: '#2a9d8f',
          },
          {
            id: 'kanban-space',
            type: 'kanban',
            x: 80,
            y: 495,
            width: 620,
            height: 270,
            title: 'Fases de construcción',
            kanbanColumns: [
              {
                id: 'c1',
                title: 'Preparación',
                cards: [
                  { id: 'k1', text: 'Documento de alcance' },
                  { id: 'k2', text: 'Notas de arranque' },
                ],
              },
              {
                id: 'c2',
                title: 'Cimientos',
                cards: [{ id: 'k3', text: 'Arquitectura base' }],
              },
              { id: 'c3', title: 'Estructura', cards: [] },
              { id: 'c4', title: 'Revisión', cards: [] },
            ],
          },
          {
            id: 'table-metrics',
            type: 'spreadsheet',
            x: 340,
            y: 120,
            width: 300,
            height: 180,
            title: 'Hitos clave',
            rows: [
              ['Hito', 'Semana', 'Estado'],
              ['Descubrimiento', 'Semana 1', 'Completado'],
              ['Publicación', 'Semana 8', 'Pendiente'],
            ],
          },
          {
            id: 'sticky-note-1',
            type: 'sticky',
            x: 80,
            y: 120,
            width: 190,
            height: 150,
            text: 'Centro de mando\n\nHaz doble clic para editar las notas del proyecto.',
            color: '#f4d58d',
          },
        ],
        connectors: [
          { id: 'c-1', fromId: 'space-1', toId: 'hub-main' },
          { id: 'c-2', fromId: 'gantt-main', toId: 'hub-main' },
        ],
      }),
  },
  {
    id: 'agile-sprint-workspace',
    title: 'Espacio de sprint ágil',
    description: 'Tablero Kanban de sprint con historias, progreso y revisión.',
    category: 'workspaces',
    group: 'standard',
    includes: ['kanban', 'sticky', 'table'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Tablero de Sprint',
        ['Pendiente', 'En progreso', 'Revisión', 'Completado'],
        [
          ['Paginación de API', 'Barra de filtros'],
          ['Zoom del lienzo'],
          ['Exportación CSV'],
          ['Renombrar espacios'],
        ]
      ),
  },
  {
    id: 'product-launch-workspace',
    title: 'Espacio de lanzamiento de producto',
    description: 'Cronograma Gantt de lanzamiento junto a un Kanban por frentes de trabajo.',
    category: 'workspaces',
    group: 'standard',
    includes: ['gantt', 'kanban', 'sticky'],
    buildObjects: () =>
      withDunePalette({
        objects: [
          {
            id: 'gantt-launch',
            type: 'gantt',
            x: 80,
            y: 80,
            width: 620,
            height: 280,
            title: 'Cronograma de lanzamiento',
            ganttTasks: [
              { id: 't1', name: 'Posicionamiento', start: 0, duration: 2, progress: 100 },
              { id: 't2', name: 'Pruebas beta', start: 2, duration: 3, progress: 65 },
              { id: 't3', name: 'Día de lanzamiento', start: 5, duration: 2, progress: 10 },
            ],
          },
          ...makeKanbanTemplate(
            'Frentes de trabajo',
            ['Marketing', 'Producto', 'Documentación'],
            [['Kit de prensa'], ['Revisión de calidad'], ['Notas de versión']]
          ).objects.map((o) => ({
            ...o,
            y: 400,
          })),
        ],
        connectors: [],
      }),
  },
  {
    id: 'sales-pipeline-hq',
    title: 'Central de embudo comercial',
    description: 'Seguimiento de oportunidades comerciales activas de la semana en Kanban.',
    category: 'workspaces',
    group: 'standard',
    includes: ['hub', 'kanban'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Oportunidades de la semana',
        ['Calificado', 'Propuesta', 'Negociación', 'Cerrado ganado'],
        [['Acme Corp ($24k)'], ['NorteSur ($18k)'], ['Vértice ($42k)'], ['Horizonte ($15k)']]
      ),
  },
  {
    id: 'okr-metrics-dashboard',
    title: 'Panel de OKRs y métricas',
    description: 'Objetivos trimestrales y resultados clave con responsable y avance.',
    category: 'workspaces',
    group: 'standard',
    includes: ['hub', 'gantt', 'table'],
    buildObjects: () =>
      makeTableTemplate(
        'OKRs Q3',
        ['Objetivo', 'Resultado clave', 'Avance', 'Responsable'],
        [
          ['Crecer espacios activos', '10k espacios locales', '74%', 'Producto'],
          ['Mejorar exportación', '< 200ms en CSV', '90%', 'Núcleo'],
        ]
      ),
  },
  {
    id: 'campaign-command',
    title: 'Comando de campaña',
    description: 'Flujo editorial de campaña desde ideas hasta publicación en vivo.',
    category: 'workspaces',
    group: 'standard',
    includes: ['gantt', 'kanban', 'sticky'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Contenido de campaña',
        ['Ideas', 'Redacción', 'Programado', 'Publicado'],
        [['Caso de éxito'], ['Correo de lanzamiento'], ['Hilo en redes'], ['Actualización web']]
      ),
  },

  // =========================================================================
  // GESTIÓN DE PROYECTOS (12)
  // =========================================================================
  {
    id: 'kanban-board',
    title: 'Tablero Kanban',
    description: 'Columnas clásicas Pendiente / En progreso / Completado listas para usar.',
    category: 'project-management',
    group: 'standard',
    includes: ['kanban'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Tablero Kanban',
        ['Pendiente', 'En progreso', 'Completado'],
        [['Definir alcance', 'Reunir recursos'], ['Construir vista principal'], ['Configuración inicial']]
      ),
  },
  {
    id: 'sprint-retrospective',
    title: 'Retrospectiva de sprint',
    description: 'Qué salió bien, qué mejorar y acciones concretas para el próximo ciclo.',
    category: 'project-management',
    group: 'standard',
    includes: ['sticky', 'frame'],
    buildObjects: () =>
      makeStickyGrid(
        [
          'Salió bien: Entrega rápida',
          'Salió bien: Alcance claro',
          'Mejorar: Pruebas más tempranas',
          'Acción: Sumar lista de control',
        ],
        2
      ),
  },
  {
    id: 'storyboard',
    title: 'Guion gráfico (Storyboard)',
    description: 'Escenas secuenciales con descripciones para narrar un recorrido.',
    category: 'project-management',
    group: 'standard',
    includes: ['frame', 'sticky'],
    buildObjects: () =>
      makeStickyGrid(
        [
          'Escena 1: Problema',
          'Escena 2: Descubrimiento',
          'Escena 3: Solución',
          'Escena 4: Resultado',
        ],
        4
      ),
  },
  {
    id: 'impact-effort-matrix',
    title: 'Matriz Impacto / Esfuerzo',
    description: 'Prioriza iniciativas cruzando el impacto esperado frente al esfuerzo.',
    category: 'project-management',
    group: 'standard',
    includes: ['frame', 'sticky'],
    buildObjects: () =>
      makeStickyGrid(
        [
          'Victorias rápidas (Alto impacto, Bajo esfuerzo)',
          'Proyectos clave (Alto impacto, Alto esfuerzo)',
          'Relleno (Bajo impacto, Bajo esfuerzo)',
          'Descartar (Bajo impacto, Alto esfuerzo)',
        ],
        2
      ),
  },
  {
    id: 'now-next-later',
    title: 'Hoja de ruta Ahora / Después / Más adelante',
    description: 'Roadmap ágil orientado a horizontes sin fechas rígidas.',
    category: 'project-management',
    group: 'standard',
    includes: ['kanban', 'sticky'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Hoja de ruta',
        ['Ahora', 'Después', 'Más adelante'],
        [['Exportación local'], ['Temas personalizados'], ['SDK de extensiones']]
      ),
  },
  {
    id: 'raci-matrix',
    title: 'Matriz RACI',
    description: 'Define quién es Responsable, Aprobador, Consultado e Informado.',
    category: 'project-management',
    group: 'standard',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Matriz RACI',
        ['Tarea', 'Líder', 'PM', 'Diseño', 'QA'],
        [
          ['Arquitectura', 'R', 'A', 'C', 'I'],
          ['Especificación UI', 'C', 'A', 'R', 'I'],
          ['Lanzamiento', 'R', 'A', 'I', 'C'],
        ]
      ),
  },
  {
    id: 'risk-register',
    title: 'Registro de riesgos',
    description: 'Controla riesgos, probabilidad, impacto y plan de mitigación.',
    category: 'project-management',
    group: 'standard',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Registro de riesgos',
        ['Riesgo', 'Probabilidad', 'Impacto', 'Mitigación'],
        [
          ['Desvío de alcance', 'Media', 'Alta', 'Cierre semanal de hitos'],
          ['Pérdida de datos', 'Baja', 'Alta', 'Respaldo JSON local periódico'],
        ]
      ),
  },
  {
    id: 'project-charter',
    title: 'Acta de constitución de proyecto',
    description: 'Propósito, alcance, objetivos, interesados, hitos y riesgos.',
    category: 'project-management',
    group: 'standard',
    includes: ['sticky', 'frame'],
    buildObjects: () =>
      makeStickyGrid(
        ['Propósito', 'Alcance', 'Objetivos', 'Interesados', 'Hitos', 'Riesgos'],
        3
      ),
  },
  {
    id: 'stakeholder-grid',
    title: 'Mapa de interesados',
    description: 'Clasifica a los actores clave según poder e interés.',
    category: 'project-management',
    group: 'standard',
    includes: ['frame', 'sticky'],
    buildObjects: () =>
      makeStickyGrid(
        ['Gestionar de cerca', 'Mantener satisfecho', 'Mantener informado', 'Monitorear'],
        2
      ),
  },
  {
    id: 'data-hub',
    title: 'Base de datos operativa',
    description: 'Registro estructurado de entregables con estado, responsable y prioridad.',
    category: 'project-management',
    group: 'standard',
    includes: ['hub'],
    buildObjects: () =>
      withDunePalette({
        objects: [
          {
            id: 'hub-1',
            type: 'hub',
            x: 80,
            y: 80,
            width: 680,
            height: 360,
            title: 'Base operativa',
            hubRecords: [
              { id: '1', name: 'Entregable principal', status: 'En progreso', owner: 'Alex', priority: 'Alta' },
              { id: '2', name: 'Documentación técnica', status: 'Pendiente', owner: 'Sam', priority: 'Media' },
            ],
          },
        ],
        connectors: [],
      }),
  },
  {
    id: 'team-kanban',
    title: 'Kanban de equipo',
    description: 'Tablero colaborativo en cuatro etapas para gestionar el flujo diario.',
    category: 'project-management',
    group: 'standard',
    includes: ['kanban'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Kanban de equipo',
        ['Pendiente', 'En curso', 'Revisión', 'Completado'],
        [['Tarea A'], ['Tarea B'], ['Tarea C'], ['Tarea D']]
      ),
  },
  {
    id: 'project-timeline',
    title: 'Línea de tiempo Gantt',
    description: 'Diagrama Gantt listo para planificar fases, duraciones y avance.',
    category: 'project-management',
    group: 'standard',
    includes: ['gantt'],
    buildObjects: () =>
      withDunePalette({
        objects: [
          {
            id: 'gantt-only',
            type: 'gantt',
            x: 80,
            y: 80,
            width: 680,
            height: 340,
            title: 'Cronograma del proyecto',
            ganttTasks: [
              { id: '1', name: 'Fase 1: Planificación', start: 0, duration: 2, progress: 100 },
              { id: '2', name: 'Fase 2: Ejecución', start: 2, duration: 4, progress: 50 },
              { id: '3', name: 'Fase 3: Cierre', start: 6, duration: 2, progress: 0 },
            ],
          },
        ],
        connectors: [],
      }),
  },

  // =========================================================================
  // ESTRATEGIA Y NEGOCIO (10)
  // =========================================================================
  {
    id: 'swot-analysis',
    title: 'Análisis FODA',
    description: 'Fortalezas, Oportunidades, Debilidades y Amenazas en cuatro cuadrantes.',
    category: 'strategy-business',
    group: 'standard',
    includes: ['sticky', 'frame'],
    buildObjects: () =>
      makeStickyGrid(['Fortalezas', 'Debilidades', 'Oportunidades', 'Amenazas'], 2),
  },
  {
    id: 'pros-cons',
    title: 'Pros y contras',
    description: 'Dos columnas enfrentadas para sopesar una decisión importante.',
    category: 'strategy-business',
    group: 'standard',
    includes: ['kanban', 'sticky'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Pros y contras',
        ['A favor', 'En contra'],
        [['Rapidez local', 'Sin dependencia externa'], ['Respaldo manual']]
      ),
  },
  {
    id: 'business-model-canvas',
    title: 'Lienzo de modelo de negocio',
    description: 'Los nueve bloques clave del Business Model Canvas.',
    category: 'strategy-business',
    group: 'standard',
    includes: ['sticky', 'frame'],
    buildObjects: () =>
      makeStickyGrid(
        [
          'Socios clave',
          'Actividades clave',
          'Propuesta de valor',
          'Relación con clientes',
          'Segmentos de clientes',
          'Recursos clave',
          'Canales',
          'Estructura de costos',
          'Fuentes de ingresos',
        ],
        3
      ),
  },
  {
    id: 'lean-canvas',
    title: 'Lean Canvas',
    description: 'Plan de negocio ágil en una sola vista para startups y productos.',
    category: 'strategy-business',
    group: 'standard',
    includes: ['sticky', 'frame'],
    buildObjects: () =>
      makeStickyGrid(
        [
          'Problema',
          'Solución',
          'Propuesta única de valor',
          'Ventaja diferencial',
          'Segmentos de clientes',
          'Métricas clave',
          'Canales',
          'Estructura de costos',
          'Flujos de ingresos',
        ],
        3
      ),
  },
  {
    id: 'okrs',
    title: 'Tabla de OKRs',
    description: 'Objetivos con resultados clave medibles y estado de avance.',
    category: 'strategy-business',
    group: 'standard',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'OKRs',
        ['Objetivo', 'KR1', 'KR2', 'Estado'],
        [['Lanzar v1', '100% alcance', '0 bloqueadores', 'En curso']]
      ),
  },
  {
    id: 'decision-matrix',
    title: 'Matriz de decisión',
    description: 'Evalúa opciones con criterios ponderados y puntaje total.',
    category: 'strategy-business',
    group: 'standard',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Matriz de decisión',
        ['Opción', 'Costo (30%)', 'Velocidad (40%)', 'Calidad (30%)', 'Total'],
        [
          ['Opción A', '8', '9', '8', '8.4'],
          ['Opción B', '6', '7', '9', '7.3'],
        ]
      ),
  },
  {
    id: 'pestle-analysis',
    title: 'Análisis PESTEL',
    description: 'Factores Políticos, Económicos, Sociales, Tecnológicos, Ecológicos y Legales.',
    category: 'strategy-business',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(
        ['Político', 'Económico', 'Social', 'Tecnológico', 'Legal', 'Ambiental'],
        3
      ),
  },
  {
    id: 'porters-five-forces',
    title: 'Cinco fuerzas de Porter',
    description: 'Rivalidad competitiva y las cuatro fuerzas estructurales del mercado.',
    category: 'strategy-business',
    group: 'standard',
    includes: ['shape', 'sticky'],
    buildObjects: () =>
      makeStickyGrid(
        [
          'Amenaza de nuevos entrantes',
          'Poder de proveedores',
          'Rivalidad competitiva',
          'Poder de clientes',
          'Amenaza de sustitutos',
        ],
        3
      ),
  },
  {
    id: 'value-proposition-canvas',
    title: 'Lienzo de propuesta de valor',
    description: 'Alinea trabajos, frustraciones y alegrías del cliente con tu oferta.',
    category: 'strategy-business',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(
        [
          'Productos y servicios',
          'Aliviadores de frustraciones',
          'Creadores de alegrías',
          'Trabajos del cliente',
          'Frustraciones',
          'Alegrías',
        ],
        3
      ),
  },
  {
    id: 'kpi-tracker',
    title: 'Seguimiento de KPIs',
    description: 'Indicadores clave de rendimiento frente a sus metas y tendencia.',
    category: 'strategy-business',
    group: 'standard',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'KPIs',
        ['Métrica', 'Meta', 'Actual', 'Tendencia'],
        [
          ['Retención', '85%', '88%', '+3%'],
          ['NPS', '50', '54', '+4'],
        ]
      ),
  },

  // =========================================================================
  // OPERACIONES Y PROCESOS (6)
  // =========================================================================
  {
    id: 'sipoc',
    title: 'Diagrama SIPOC',
    description: 'Proveedores, Entradas, Proceso, Salidas y Clientes en flujo continuo.',
    category: 'operations-process',
    group: 'standard',
    includes: ['shape', 'connector'],
    buildObjects: () =>
      makeFlow(['Proveedores', 'Entradas', 'Proceso', 'Salidas', 'Clientes']),
  },
  {
    id: 'a3-report',
    title: 'Informe A3',
    description: 'Resolución estructurada de problemas en una sola vista.',
    category: 'operations-process',
    group: 'standard',
    includes: ['sticky', 'frame'],
    buildObjects: () =>
      makeStickyGrid(
        [
          'Contexto',
          'Situación actual',
          'Objetivo',
          'Causa raíz',
          'Contramedidas',
          'Seguimiento',
        ],
        3
      ),
  },
  {
    id: 'value-stream-map',
    title: 'Mapa de flujo de valor',
    description: 'Visualiza el recorrido completo desde proveedor hasta cliente final.',
    category: 'operations-process',
    group: 'standard',
    includes: ['shape', 'connector'],
    buildObjects: () =>
      makeFlow(['Proveedor', 'Recepción', 'Ensamble', 'Calidad', 'Cliente']),
  },
  {
    id: 'flowchart',
    title: 'Diagrama de flujo',
    description: 'Inicio → paso de proceso → decisión → fin.',
    category: 'operations-process',
    group: 'standard',
    includes: ['shape', 'connector'],
    buildObjects: () => makeFlow(['Inicio', 'Paso de proceso', '¿Decisión?', 'Fin']),
  },
  {
    id: '5-whys',
    title: 'Los 5 Porqués',
    description: 'Cadena causal desde un síntoma visible hasta la causa raíz.',
    category: 'operations-process',
    group: 'standard',
    includes: ['shape', 'connector'],
    buildObjects: () =>
      makeFlow(['Problema', '¿Por qué 1?', '¿Por qué 2?', '¿Por qué 3?', 'Causa raíz']),
  },
  {
    id: 'sop',
    title: 'Procedimiento operativo estándar (POE)',
    description: 'Propósito, alcance, responsabilidades, pasos y referencias.',
    category: 'operations-process',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(
        ['Propósito', 'Alcance', 'Responsabilidades', 'Pasos del procedimiento', 'Referencias'],
        3
      ),
  },

  // =========================================================================
  // PRODUCTO Y DISEÑO (6)
  // =========================================================================
  {
    id: 'customer-journey-map',
    title: 'Mapa de recorrido del cliente',
    description: 'Etapas del cliente cruzadas con acciones, emociones y oportunidades.',
    category: 'product-design',
    group: 'standard',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Recorrido del cliente',
        ['Dimensión', 'Descubrimiento', 'Evaluación', 'Compra', 'Retención'],
        [
          ['Acciones', 'Busca opciones', 'Compara', 'Adquiere', 'Renueva'],
          ['Emociones', 'Curioso', 'Expectante', 'Seguro', 'Fiel'],
        ]
      ),
  },
  {
    id: 'empathy-map',
    title: 'Mapa de empatía',
    description: 'Qué dice, piensa, hace y siente tu usuario.',
    category: 'product-design',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () => makeStickyGrid(['Dice', 'Piensa', 'Hace', 'Siente'], 2),
  },
  {
    id: 'user-persona',
    title: 'Perfil de usuario (Persona)',
    description: 'Nombre y rol, metas, frustraciones, biografía y cita representativa.',
    category: 'product-design',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(['Nombre y rol', 'Objetivos', 'Frustraciones', 'Biografía y cita'], 2),
  },
  {
    id: 'user-story-map',
    title: 'Mapa de historias de usuario',
    description: 'Actividades principales arriba e historias priorizadas debajo.',
    category: 'product-design',
    group: 'standard',
    includes: ['kanban'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Mapa de historias',
        ['Descubrir', 'Incorporación', 'Crear', 'Exportar'],
        [['Portada clara'], ['Primer Hilo'], ['Agregar bloques'], ['Descargar JSON']]
      ),
  },
  {
    id: 'rice-prioritization',
    title: 'Priorización RICE',
    description: 'Puntúa funcionalidades por Alcance, Impacto, Confianza y Esfuerzo.',
    category: 'product-design',
    group: 'standard',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Puntaje RICE',
        ['Funcionalidad', 'Alcance', 'Impacto', 'Confianza', 'Esfuerzo', 'Puntaje'],
        [
          ['Exportación CSV', '500', '3', '90%', '2', '675'],
          ['Tema oscuro', '800', '2', '100%', '1', '1600'],
        ]
      ),
  },
  {
    id: 'moscow-prioritization',
    title: 'Priorización MoSCoW',
    description: 'Clasifica requisitos en Debe tener, Debería, Podría y No aplica.',
    category: 'product-design',
    group: 'standard',
    includes: ['kanban'],
    buildObjects: () =>
      makeKanbanTemplate(
        'MoSCoW',
        ['Debe tener', 'Debería tener', 'Podría tener', 'Descartado'],
        [['Persistencia local'], ['Vista Gantt'], ['Colores custom'], ['Sincro en nube']]
      ),
  },

  // =========================================================================
  // MARKETING Y VENTAS (4)
  // =========================================================================
  {
    id: 'marketing-funnel',
    title: 'Embudo de marketing',
    description: 'Atracción → consideración → decisión → fidelización.',
    category: 'marketing-sales',
    group: 'standard',
    includes: ['shape', 'connector'],
    buildObjects: () =>
      makeFlow(['Atracción', 'Consideración', 'Decisión', 'Fidelización']),
  },
  {
    id: 'content-calendar',
    title: 'Calendario de contenidos',
    description: 'Planifica publicaciones semanales por canal editorial.',
    category: 'marketing-sales',
    group: 'standard',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Calendario de contenidos',
        ['Día', 'Blog', 'Redes', 'Boletín'],
        [
          ['Lunes', 'Borrador', 'Adelanto', '-'],
          ['Miércoles', 'Publicar', 'Hilo', 'Enviar'],
        ]
      ),
  },
  {
    id: 'sales-pipeline',
    title: 'Embudo de ventas',
    description: 'Mueve negocios entre etapas comerciales como tarjetas.',
    category: 'marketing-sales',
    group: 'standard',
    includes: ['kanban'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Embudo de ventas',
        ['Prospecto', 'Calificado', 'Propuesta', 'Ganado'],
        [['Estudio X'], ['Beta Co'], ['Acme'], ['Delta']]
      ),
  },
  {
    id: 'campaign-brief',
    title: 'Brief de campaña',
    description: 'Objetivo, audiencia, mensaje clave, canales y métricas de éxito.',
    category: 'marketing-sales',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(
        ['Objetivo', 'Audiencia', 'Mensaje clave', 'Canales', 'Métricas de éxito'],
        3
      ),
  },

  // =========================================================================
  // FINANZAS Y CONTABILIDAD (5)
  // =========================================================================
  {
    id: 'budget-vs-actual',
    title: 'Presupuesto vs. real',
    description: 'Compara presupuesto asignado, gasto real y variación por rubro.',
    category: 'finance-accounting',
    group: 'standard',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Presupuesto vs. real',
        ['Categoría', 'Presupuesto', 'Real', 'Variación'],
        [
          ['Operaciones', '$12,000', '$11,200', '+$800'],
          ['Herramientas', '$3,000', '$3,150', '-$150'],
        ]
      ),
  },
  {
    id: 'cash-flow-forecast',
    title: 'Proyección de flujo de caja',
    description: 'Ingresos, egresos y flujo neto proyectado por mes.',
    category: 'finance-accounting',
    group: 'standard',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Flujo de caja',
        ['Mes', 'Ingresos', 'Egresos', 'Neto'],
        [
          ['Enero', '$25,000', '$18,000', '+$7,000'],
          ['Febrero', '$28,000', '$19,000', '+$9,000'],
        ]
      ),
  },
  {
    id: 'expense-report',
    title: 'Rendición de gastos',
    description: 'Registra gastos por fecha, categoría, descripción y monto.',
    category: 'finance-accounting',
    group: 'standard',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Rendición de gastos',
        ['Fecha', 'Categoría', 'Descripción', 'Monto'],
        [
          ['2026-03-01', 'Viajes', 'Boleto de tren', '$85.00'],
          ['2026-03-03', 'Insumos', 'Marcadores', '$24.50'],
        ]
      ),
  },
  {
    id: 'month-end-close',
    title: 'Cierre contable mensual',
    description: 'Lista Kanban para llevar tareas de cierre hasta contabilizado.',
    category: 'finance-accounting',
    group: 'standard',
    includes: ['kanban'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Cierre mensual',
        ['Abierto', 'Conciliando', 'Contabilizado'],
        [['Extractos bancarios'], ['Nómina'], ['Facturación']]
      ),
  },
  {
    id: 'invoice-tracker',
    title: 'Seguimiento de facturas',
    description: 'Control de facturas por cliente, monto, vencimiento y estado.',
    category: 'finance-accounting',
    group: 'standard',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Control de facturas',
        ['Cliente', 'Monto', 'Vencimiento', 'Estado'],
        [
          ['Acme Corp', '$4,500', '2026-04-01', 'Completado'],
          ['NorteSur', '$3,200', '2026-04-15', 'Pendiente'],
        ]
      ),
  },

  // =========================================================================
  // INVESTIGACIÓN (5)
  // =========================================================================
  {
    id: 'literature-review',
    title: 'Revisión bibliográfica',
    description: 'Fuentes organizadas por año, metodología y hallazgo principal.',
    category: 'research',
    group: 'standard',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Revisión bibliográfica',
        ['Fuente', 'Año', 'Método', 'Hallazgo clave'],
        [['Smith et al.', '2024', 'Cualitativo', 'Mejor retención en tableros espaciales']]
      ),
  },
  {
    id: 'affinity-diagram',
    title: 'Diagrama de afinidad',
    description: 'Agrupa observaciones de campo en temáticas emergentes.',
    category: 'research',
    group: 'standard',
    includes: ['sticky', 'frame'],
    buildObjects: () =>
      makeStickyGrid(
        [
          'Tema A: Velocidad',
          'Tema B: Claridad',
          'Tema C: Exportación',
          'Observación 1',
          'Observación 2',
          'Observación 3',
        ],
        3
      ),
  },
  {
    id: 'research-plan',
    title: 'Plan de investigación',
    description: 'Pregunta, hipótesis, método, participantes y plan de análisis.',
    category: 'research',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(
        ['Pregunta de investigación', 'Hipótesis', 'Método', 'Participantes', 'Plan de análisis'],
        3
      ),
  },
  {
    id: 'research-poster',
    title: 'Póster científico',
    description: 'Introducción, métodos, resultados, discusión y referencias.',
    category: 'research',
    group: 'standard',
    includes: ['sticky', 'frame'],
    buildObjects: () =>
      makeStickyGrid(
        ['Introducción', 'Métodos', 'Resultados', 'Discusión', 'Referencias'],
        3
      ),
  },
  {
    id: 'interview-synthesis',
    title: 'Síntesis de entrevistas',
    description: 'Observaciones, puntos de dolor, necesidades e ideas.',
    category: 'research',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(['Observaciones', 'Puntos de dolor', 'Necesidades', 'Ideas'], 2),
  },

  // =========================================================================
  // REUNIONES Y ÁGIL (7)
  // =========================================================================
  {
    id: 'daily-standup',
    title: 'Reunión diaria (Daily)',
    description: 'Ayer / Hoy / Bloqueos en tres columnas claras.',
    category: 'meetings-agile',
    group: 'standard',
    includes: ['kanban'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Daily Standup',
        ['Ayer', 'Hoy', 'Bloqueos'],
        [['Esquema terminado'], ['Conectar exportación'], ['Sin bloqueos']]
      ),
  },
  {
    id: 'meeting-agenda',
    title: 'Agenda de reunión',
    description: 'Temario, notas de debate, decisiones y próximos pasos.',
    category: 'meetings-agile',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(['Agenda', 'Notas de conversación', 'Decisiones', 'Acciones'], 2),
  },
  {
    id: 'start-stop-continue',
    title: 'Empezar / Dejar / Continuar',
    description: 'Retrospectiva ágil en tres columnas accionables.',
    category: 'meetings-agile',
    group: 'standard',
    includes: ['kanban'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Empezar / Dejar / Continuar',
        ['Empezar', 'Dejar', 'Continuar'],
        [['Revisiones en pareja'], ['Reuniones extensas'], ['Demos semanales']]
      ),
  },
  {
    id: '4-ls-retro',
    title: 'Retrospectiva 4L',
    description: 'Gustó, Aprendió, Faltó y Deseó.',
    category: 'meetings-agile',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () => makeStickyGrid(['Nos gustó', 'Aprendimos', 'Faltó', 'Deseamos'], 2),
  },
  {
    id: 'sailboat-retro',
    title: 'Retrospectiva del velero',
    description: 'Viento a favor, anclas, rocas y la isla objetivo.',
    category: 'meetings-agile',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(
        [
          'Viento (Nos impulsa)',
          'Anclas (Nos frena)',
          'Rocas (Riesgos)',
          'Isla (Meta)',
        ],
        2
      ),
  },
  {
    id: 'mad-sad-glad',
    title: 'Molesto / Triste / Contento',
    description: 'Retrospectiva centrada en emociones en tres columnas.',
    category: 'meetings-agile',
    group: 'standard',
    includes: ['kanban'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Molesto / Triste / Contento',
        ['Molesto', 'Triste', 'Contento'],
        [['Build inestable'], ['Poca pausa'], ['Entrega limpia']]
      ),
  },
  {
    id: '1-1-meeting-notes',
    title: 'Notas de reunión 1:1',
    description: 'Logros, desafíos, retroalimentación y compromisos.',
    category: 'meetings-agile',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(['Logros', 'Desafíos', 'Retroalimentación', 'Acciones'], 2),
  },

  // =========================================================================
  // EDUCACIÓN (5)
  // =========================================================================
  {
    id: 'lesson-plan',
    title: 'Plan de clase',
    description: 'Objetivo pedagógico, agenda, actividades y evaluación.',
    category: 'education',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(['Objetivo', 'Agenda', 'Actividades', 'Evaluación'], 2),
  },
  {
    id: 'kwl-chart',
    title: 'Tabla SQA (KWL)',
    description: 'Qué Sé / Qué Quiero saber / Qué Aprendí.',
    category: 'education',
    group: 'standard',
    includes: ['kanban'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Tabla SQA',
        ['Lo que sé', 'Quiero saber', 'Aprendí'],
        [['Conceptos base'], ['Casos límite'], ['Conclusión clave']]
      ),
  },
  {
    id: 'frayer-model',
    title: 'Modelo de Frayer',
    description: 'Cuadrícula 2×2 para profundizar vocabulario y conceptos.',
    category: 'education',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(['Definición', 'Características', 'Ejemplos', 'No ejemplos'], 2),
  },
  {
    id: 'cornell-notes',
    title: 'Notas Cornell',
    description: 'Preguntas clave, apuntes detallados y resumen final.',
    category: 'education',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(['Claves y preguntas', 'Apuntes detallados', 'Resumen'], 2),
  },
  {
    id: 'exit-ticket',
    title: 'Boleto de salida',
    description: 'Verificación rápida de comprensión al cierre de la clase.',
    category: 'education',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(['1 cosa que aprendí hoy', '1 duda que me queda'], 2),
  },

  // =========================================================================
  // LLUVIA DE IDEAS (2)
  // =========================================================================
  {
    id: 'brainstorm',
    title: 'Lluvia de ideas',
    description: 'Cuadrícula rápida de notas adhesivas para capturar ideas sin fricción.',
    category: 'brainstorming',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(['Idea 1', 'Idea 2', 'Idea 3', 'Idea 4', 'Idea 5', 'Idea 6'], 3),
  },
  {
    id: 'mind-map',
    title: 'Mapa mental base',
    description: 'Idea central con ramificaciones conectadas en el Lienzo.',
    category: 'brainstorming',
    group: 'standard',
    includes: ['shape', 'connector'],
    buildObjects: () => makeFlow(['Tema central', 'Rama 1', 'Subrama A']),
  },

  // =========================================================================
  // PERSONAL Y VIDA (9)
  // =========================================================================
  {
    id: 'weekly-planner',
    title: 'Planificador semanal',
    description: 'Organiza tus bloques de tiempo de lunes a viernes.',
    category: 'personal-life',
    group: 'standard',
    includes: ['kanban'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Plan semanal',
        ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'],
        [['Trabajo profundo'], ['Sincronización'], ['Revisión'], ['Construcción'], ['Cierre']]
      ),
  },
  {
    id: 'daily-plan',
    title: 'Plan diario',
    description: 'Prioridades principales, agenda, pendientes y notas del día.',
    category: 'personal-life',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(['Prioridades', 'Horario', 'Pendientes', 'Notas'], 2),
  },
  {
    id: 'meal-planner',
    title: 'Planificador de comidas',
    description: 'Organiza desayuno, almuerzo y cena para la semana.',
    category: 'personal-life',
    group: 'standard',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Menú semanal',
        ['Día', 'Desayuno', 'Almuerzo', 'Cena'],
        [
          ['Lunes', 'Avena', 'Ensalada', 'Pasta'],
          ['Martes', 'Huevos', 'Sopa', 'Tacos'],
        ]
      ),
  },
  {
    id: 'grocery-list',
    title: 'Lista de compras',
    description: 'Lista de supermercado agrupada por pasillo.',
    category: 'personal-life',
    group: 'standard',
    includes: ['kanban'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Lista de compras',
        ['Frutas y verduras', 'Alacena', 'Lácteos'],
        [['Manzanas', 'Espinaca'], ['Arroz', 'Aceite de oliva'], ['Leche']]
      ),
  },
  {
    id: 'vision-board',
    title: 'Tablero de visión',
    description: 'Metas e inspiración organizadas por áreas de vida.',
    category: 'personal-life',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(['Salud', 'Carrera', 'Aprendizaje', 'Relaciones'], 2),
  },
  {
    id: 'yearly-goals',
    title: 'Metas anuales',
    description: 'Define objetivos e hitos distribuidos en cuatro trimestres.',
    category: 'personal-life',
    group: 'standard',
    includes: ['kanban'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Metas anuales',
        ['T1', 'T2', 'T3', 'T4'],
        [['Bases'], ['Impulso'], ['Escala'], ['Balance']]
      ),
  },
  {
    id: 'travel-planner',
    title: 'Planificador de viaje',
    description: 'Itinerario, reservas, presupuesto y equipaje en un solo lugar.',
    category: 'personal-life',
    group: 'standard',
    includes: ['sticky', 'table'],
    buildObjects: () =>
      makeStickyGrid(['Itinerario', 'Reservas', 'Presupuesto', 'Equipaje'], 2),
  },
  {
    id: 'moving-checklist',
    title: 'Lista de mudanza',
    description: 'Planifica la mudanza por etapas previas al gran día.',
    category: 'personal-life',
    group: 'standard',
    includes: ['kanban'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Checklist de mudanza',
        ['1 mes antes', '1 semana antes', 'Día de mudanza'],
        [['Reservar flete'], ['Empacar cajas'], ['Revisión final']]
      ),
  },
  {
    id: 'gratitude-journal',
    title: 'Diario de gratitud',
    description: 'Reflexión diaria sobre lo mejor del día y lo que viene.',
    category: 'personal-life',
    group: 'standard',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(
        [
          'Hoy agradezco por...',
          'Momento destacado del día',
          'Mañana espero con ganas...',
        ],
        3
      ),
  },

  // =========================================================================
  // LEGAL (5)
  // =========================================================================
  {
    id: 'contract-review',
    title: 'Revisión de contrato',
    description: 'Partes, cláusulas clave, obligaciones, riesgos y aprobaciones.',
    category: 'legal',
    group: 'specialty',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(
        ['Partes', 'Términos clave', 'Obligaciones', 'Riesgos', 'Aprobaciones'],
        3
      ),
  },
  {
    id: 'matter-tracker',
    title: 'Seguimiento de expedientes',
    description: 'Asuntos legales por cliente, tipo, responsable y estado.',
    category: 'legal',
    group: 'specialty',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Control de expedientes',
        ['Cliente', 'Tipo', 'Responsable', 'Estado'],
        [['Acme', 'Acuerdo marco', 'Legal', 'En progreso']]
      ),
  },
  {
    id: 'case-timeline',
    title: 'Línea procesal de caso',
    description: 'Demanda → prueba → mociones → audiencia → resolución.',
    category: 'legal',
    group: 'specialty',
    includes: ['shape', 'connector'],
    buildObjects: () =>
      makeFlow(['Presentación', 'Prueba', 'Mociones', 'Audiencia', 'Resolución']),
  },
  {
    id: 'due-diligence',
    title: 'Debida diligencia (Due Diligence)',
    description: 'Societario, financiero, legal, propiedad intelectual, laboral y riesgos.',
    category: 'legal',
    group: 'specialty',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(
        ['Societario', 'Financiero', 'Legal', 'Propiedad intelectual', 'Laboral', 'Riesgos'],
        3
      ),
  },
  {
    id: 'compliance-checklist',
    title: 'Control de cumplimiento',
    description: 'Seguimiento de ítems regulatorios hasta su cierre.',
    category: 'legal',
    group: 'specialty',
    includes: ['kanban'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Cumplimiento',
        ['Por revisar', 'En progreso', 'Cerrado'],
        [['Política de datos'], ['Auditoría proveedores'], ['Declaración anual']]
      ),
  },

  // =========================================================================
  // BIENES RAÍCES (5)
  // =========================================================================
  {
    id: 'property-listing',
    title: 'Ficha de propiedad',
    description: 'Resumen, características, precio, ubicación y observaciones.',
    category: 'real-estate',
    group: 'specialty',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(
        ['Resumen', 'Características clave', 'Precio', 'Ubicación', 'Notas'],
        3
      ),
  },
  {
    id: 'deal-pipeline',
    title: 'Embudo inmobiliario',
    description: 'Contacto → visita → oferta → cierre.',
    category: 'real-estate',
    group: 'specialty',
    includes: ['kanban'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Operaciones inmobiliarias',
        ['Prospecto', 'Visita', 'Oferta', 'Cerrado'],
        [['Roble 123'], ['Pino 45'], ['Olmo 88'], ['Arce 10']]
      ),
  },
  {
    id: 'property-comparison',
    title: 'Comparativa de propiedades',
    description: 'Compara inmuebles por dirección, precio, superficie y notas.',
    category: 'real-estate',
    group: 'specialty',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Comparativa de propiedades',
        ['Dirección', 'Precio', 'Superficie', 'Notas'],
        [
          ['Roble 123', '$450k', '165 m²', 'Cocina renovada'],
          ['Pino 45', '$490k', '195 m²', 'Jardín amplio'],
        ]
      ),
  },
  {
    id: 'buyer-needs',
    title: 'Necesidades del comprador',
    description: 'Presupuesto, imprescindibles, descartables y plazo.',
    category: 'real-estate',
    group: 'specialty',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(['Presupuesto', 'Imprescindibles', 'No negociables', 'Plazo'], 2),
  },
  {
    id: 'transaction-checklist',
    title: 'Flujo de escrituración',
    description: 'Oferta → inspección → financiación → cierre.',
    category: 'real-estate',
    group: 'specialty',
    includes: ['shape', 'connector'],
    buildObjects: () => makeFlow(['Oferta', 'Inspección', 'Financiación', 'Cierre']),
  },

  // =========================================================================
  // MANUFACTURA (5)
  // =========================================================================
  {
    id: 'production-plan',
    title: 'Plan de producción',
    description: 'Órdenes por producto, cantidad, línea y estado.',
    category: 'manufacturing',
    group: 'specialty',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Plan de producción',
        ['Producto', 'Cantidad', 'Línea', 'Estado'],
        [['Unidad A', '500', 'Línea 1', 'En progreso']]
      ),
  },
  {
    id: 'bill-of-materials',
    title: 'Lista de materiales (BOM)',
    description: 'Componentes, cantidades, costo unitario y proveedores.',
    category: 'manufacturing',
    group: 'specialty',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Lista de materiales',
        ['Pieza', 'Cantidad', 'Costo unitario', 'Proveedor'],
        [['Chasis', '1', '$14.00', 'MetalCo']]
      ),
  },
  {
    id: 'process-flow',
    title: 'Flujo de planta',
    description: 'Recepción → fabricación → ensamble → calidad → despacho.',
    category: 'manufacturing',
    group: 'specialty',
    includes: ['shape', 'connector'],
    buildObjects: () =>
      makeFlow(['Recepción', 'Fabricación', 'Ensamble', 'Calidad', 'Despacho']),
  },
  {
    id: '5s-audit',
    title: 'Auditoría 5S',
    description: 'Clasificar, Ordenar, Limpiar, Estandarizar y Sostener.',
    category: 'manufacturing',
    group: 'specialty',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(
        ['Clasificar (Seiri)', 'Ordenar (Seiton)', 'Limpiar (Seiso)', 'Estandarizar (Seiketsu)', 'Sostener (Shitsuke)'],
        3
      ),
  },
  {
    id: 'quality-control-plan',
    title: 'Plan de control de calidad',
    description: 'Especificaciones, puntos de inspección, tolerancias y muestreo.',
    category: 'manufacturing',
    group: 'specialty',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Plan de calidad',
        ['Especificación', 'Punto de inspección', 'Tolerancia', 'Muestreo'],
        [['Ancho', 'Post-corte', '±0.2 mm', '1 cada 50']]
      ),
  },

  // =========================================================================
  // LOGÍSTICA Y CADENA DE SUMINISTRO (5)
  // =========================================================================
  {
    id: 'shipment-tracker',
    title: 'Seguimiento de envíos',
    description: 'Cargas por origen, destino, transportista y estado.',
    category: 'logistics-supply',
    group: 'specialty',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Control de envíos',
        ['Origen', 'Destino', 'Transportista', 'Estado'],
        [['Puerto Sur', 'Centro Norte', 'CargaExpress', 'En progreso']]
      ),
  },
  {
    id: 'supply-chain-map',
    title: 'Mapa de cadena de suministro',
    description: 'Proveedor → depósito → distribución → cliente.',
    category: 'logistics-supply',
    group: 'specialty',
    includes: ['shape', 'connector'],
    buildObjects: () =>
      makeFlow(['Proveedor', 'Depósito', 'Distribución', 'Cliente']),
  },
  {
    id: 'fleet-schedule',
    title: 'Cronograma de flota',
    description: 'Vehículos por conductor, ruta y horario de salida.',
    category: 'logistics-supply',
    group: 'specialty',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Agenda de flota',
        ['Vehículo', 'Conductor', 'Ruta', 'Salida'],
        [['Camión 04', 'J. López', 'Circuito Norte', '07:30']]
      ),
  },
  {
    id: 'warehouse-layout',
    title: 'Distribución de depósito',
    description: 'Recepción, almacenamiento, picking, empaque y expedición.',
    category: 'logistics-supply',
    group: 'specialty',
    includes: ['frame', 'sticky'],
    buildObjects: () =>
      makeStickyGrid(
        ['Muelle de recepción', 'Almacenamiento masivo', 'Zona de picking', 'Estación de empaque', 'Bahía de despacho'],
        3
      ),
  },
  {
    id: 'route-plan',
    title: 'Plan de ruta',
    description: 'Planificado → despachado → en tránsito → entregado.',
    category: 'logistics-supply',
    group: 'specialty',
    includes: ['shape', 'connector'],
    buildObjects: () =>
      makeFlow(['Planificado', 'Despachado', 'En tránsito', 'Entregado']),
  },

  // =========================================================================
  // CONSTRUCCIÓN (5)
  // =========================================================================
  {
    id: 'project-bid',
    title: 'Presupuesto de obra',
    description: 'Alcance, materiales, mano de obra, plazo, costos y condiciones.',
    category: 'construction',
    group: 'specialty',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(
        ['Alcance', 'Materiales', 'Mano de obra', 'Plazo', 'Estimación de costos', 'Condiciones'],
        3
      ),
  },
  {
    id: 'punch-list',
    title: 'Lista de detalles de obra',
    description: 'Pendientes de cierre por sector, rubro, incidencia y estado.',
    category: 'construction',
    group: 'specialty',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Pendientes de obra',
        ['Sector', 'Rubro', 'Incidencia', 'Estado'],
        [['Hall central', 'Pintura', 'Retoque muro este', 'Pendiente']]
      ),
  },
  {
    id: 'site-safety-plan',
    title: 'Plan de seguridad en obra',
    description: 'Riesgos, EPP obligatorio, procedimientos, emergencias y capacitación.',
    category: 'construction',
    group: 'specialty',
    includes: ['sticky'],
    buildObjects: () =>
      makeStickyGrid(
        ['Riesgos detectados', 'EPP obligatorio', 'Procedimientos seguros', 'Contactos de emergencia', 'Capacitación'],
        3
      ),
  },
  {
    id: 'subcontractor-tracker',
    title: 'Seguimiento de subcontratistas',
    description: 'Gremios, empresa asignada, fecha de inicio y estado.',
    category: 'construction',
    group: 'specialty',
    includes: ['table'],
    buildObjects: () =>
      makeTableTemplate(
        'Subcontratistas',
        ['Rubro', 'Empresa', 'Inicio', 'Estado'],
        [['Electricidad', 'VoltCo', '2026-05-04', 'En progreso']]
      ),
  },
  {
    id: 'build-phases',
    title: 'Fases de construcción',
    description: 'Movimiento de suelos → cimientos → estructura → instalaciones → terminaciones.',
    category: 'construction',
    group: 'specialty',
    includes: ['kanban'],
    buildObjects: () =>
      makeKanbanTemplate(
        'Fases de obra',
        ['Suelos', 'Cimientos', 'Estructura', 'Instalaciones', 'Terminaciones'],
        [['Nivelación'], ['Zapata corrida'], ['Muros'], ['Cañerías'], ['Yeso y pintura']]
      ),
  },
];
