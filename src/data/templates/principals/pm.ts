import {
  addDaysIso,
  DEFAULT_CURRENCY_OPTIONS,
  DUNE_COLORS,
  makeBoundChart,
  makeCard,
  makeEdge,
  makeFlowShapes,
  makeFrameWithStickies,
  makeLabel,
  makeLiveBlock,
  makeProp,
  makeStaticKanbanObject,
  makeStickyNote,
  withDunePalette,
  type LabelDefaultPropSpec,
} from '../builders';
import type { TemplateDefinition } from '../types';

// ============================================================================
// PILAR 1 — GESTIÓN DE PROYECTOS (#1–#4)
// ============================================================================

const PM1_MACRO_FASES = [
  'M1 Preliminar',
  'M2 Anteproyecto',
  'M3 Ejecutivo y Permisos',
  'M4 Licitación y Contratos',
  'M5 Dirección de Obra',
  'M6 Recepción y Cierre',
];

const PM1_MODALIDADES = [
  'Modalidad A (Proyecto + DO)',
  'Modalidad B (Proyecto + DO + Admin.)',
];

const PM1_DEFAULT_PROPS: LabelDefaultPropSpec[] = [
  { name: 'Macro-fase', type: 'select', options: PM1_MACRO_FASES },
  { name: 'Paso', type: 'text' },
  { name: 'Compuerta', type: 'checkbox' },
  { name: 'Modalidad', type: 'select', options: PM1_MODALIDADES },
  { name: 'En poder de', type: 'user' },
  { name: 'Avance %', type: 'number' },
];

const PM2_SPRINTS = ['Ciclo 1', 'Ciclo 2', 'Ciclo 3', 'Pendientes Generales'];
const PM2_DEFAULT_PROPS: LabelDefaultPropSpec[] = [
  { name: 'Fase / Ciclo de trabajo', type: 'select', options: PM2_SPRINTS },
  { name: 'Responsable', type: 'user' },
  { name: 'Esfuerzo (hs)', type: 'number' },
  { name: 'Entregable', type: 'text' },
  { name: 'Bloqueado', type: 'checkbox' },
];

const PM3_CAUSAS = [
  'Pedido Comitente',
  'Condición de Sitio',
  'Ajuste Técnico / Diseño',
  'Normativa',
];

const PM3_DEFAULT_PROPS: LabelDefaultPropSpec[] = [
  { name: 'N° Orden de Cambio', type: 'text' },
  { name: 'Código', type: 'text' },
  { name: 'Causa', type: 'select', options: PM3_CAUSAS },
  { name: 'Impacto Costo', type: 'number' },
  { name: 'Moneda', type: 'select', options: DEFAULT_CURRENCY_OPTIONS },
  { name: 'Impacto Plazo (días)', type: 'number' },
  { name: 'Impacto BIM/Planos', type: 'checkbox' },
  { name: 'Adenda + OS', type: 'checkbox' },
  { name: 'En poder de', type: 'user' },
  { name: 'URL Documentación', type: 'url' },
];

const PM4_TIPOS = ['Riesgo', 'Supuesto', 'Incidencia', 'Decisión'];
const PM4_AREAS = [
  'Diseño / Técnico',
  'Plazo / Clima',
  'Costos / Compras',
  'Legal / Permisos',
  'Ejecución',
];
const PM4_SEVERIDADES = ['Crítica', 'Alta', 'Media', 'Baja'];

const PM4_DEFAULT_PROPS: LabelDefaultPropSpec[] = [
  { name: 'Tipo de Registro', type: 'select', options: PM4_TIPOS },
  { name: 'Área / Fase', type: 'select', options: PM4_AREAS },
  { name: 'Severidad', type: 'select', options: PM4_SEVERIDADES },
  { name: 'En poder de', type: 'user' },
  { name: 'Mitigación / Fundamento', type: 'text' },
];

export const PM_PRINCIPAL_TEMPLATES: TemplateDefinition[] = [
  // --------------------------------------------------------------------------
  // #1 pm-project-lifecycle
  // --------------------------------------------------------------------------
  {
    id: 'pm-project-lifecycle',
    title: 'Ciclo de Proyecto y Dirección (M1–M6)',
    description:
      'Gestiona las 6 macro-fases del proyecto desde factibilidad y visado hasta permisos, licitación, obra y cierre histórico con compuertas bloqueantes.',
    tier: 'principal',
    profile: 'hybrid',
    category: 'project-management',
    includes: ['gantt', 'kanban', 'table', 'shape', 'connector'],
    preview: {
      defaultView: 'gantt',
      defaultMode: 'vistas',
      sampleCardCount: 8,
      skeletonCardCount: 2,
      keyProperties: ['Macro-fase', 'Paso', 'Compuerta', 'Modalidad', 'En poder de', 'Avance %'],
      lienzoHighlights: [
        'Gantt vivo M1–M6',
        'Task Manager Kanban persistente',
        'Calendario vivo de hitos',
        'Carriles por actor (Swimlanes)',
        'Gráfico por estado',
      ],
      laneTag: 'obra',
    },
    buildObjects: () => {
      const flow = makeFlowShapes(
        'pm1-fb',
        [
          'M1 Preliminar',
          'M2 Anteproyecto',
          'M3 Ejecutivo',
          'M4 Licitación',
          'M5 Obra',
          'M6 Cierre',
        ],
        { x: 60, y: 60, width: 1120, height: 84 }
      );
      return withDunePalette({
        objects: [
          ...flow.objects,
          {
            id: 'pm1-fb-swimlanes',
            type: 'swimlanes',
            swimlaneOrientation: 'horizontal',
            swimlaneHeaderSize: 150,
            x: 60,
            y: 175,
            width: 720,
            height: 280,
            title: 'Carriles de Responsabilidad por Actor',
            rows: [
              ['Comitente', 'Estudio / BIM', 'Dirección de Obra y Campo', 'Gremios y Organismos'],
            ],
          },
          makeStaticKanbanObject(
            'pm1-fb-kanban',
            'Etapas y Pasos (Vista estática)',
            ['Pendiente', 'En progreso', 'Completado'],
            [
              ['P08–P10 Expediente Municipal', 'P14 Contratos y ART'],
              ['P07 Verificación Térmica'],
              ['P02–P03 Nota de Encargo', 'P04–P06 Visado Formal'],
            ],
            { x: 60, y: 485, width: 720, height: 300 }
          ),
        ],
        connectors: flow.connectors,
      });
    },
    buildHilo: (mode, now = Date.now()) => {
      const cardLabels = [
        makeLabel('lbl-m1', 'M1 Preliminar', DUNE_COLORS.ochre, PM1_DEFAULT_PROPS),
        makeLabel('lbl-m2', 'M2 Anteproyecto', DUNE_COLORS.terracotta, PM1_DEFAULT_PROPS),
        makeLabel('lbl-m3', 'M3 Ejecutivo y Permisos', DUNE_COLORS.clay, PM1_DEFAULT_PROPS),
        makeLabel('lbl-m4', 'M4 Licitación y Contratos', DUNE_COLORS.plum, PM1_DEFAULT_PROPS),
        makeLabel('lbl-m5', 'M5 Dirección de Obra', DUNE_COLORS.blue, PM1_DEFAULT_PROPS),
        makeLabel('lbl-m6', 'M6 Recepción y Cierre', DUNE_COLORS.teal, PM1_DEFAULT_PROPS),
      ];

      const makePm1Props = (
        prefix: string,
        macroFase: string,
        paso: string,
        compuerta: boolean,
        modalidad: string,
        enPoderDe: string,
        avance: number
      ) => [
        makeProp(`${prefix}-1`, 'Macro-fase', 'select', macroFase, PM1_MACRO_FASES),
        makeProp(`${prefix}-2`, 'Paso', 'text', paso),
        makeProp(`${prefix}-3`, 'Compuerta', 'checkbox', compuerta),
        makeProp(`${prefix}-4`, 'Modalidad', 'select', modalidad, PM1_MODALIDADES),
        makeProp(`${prefix}-5`, 'En poder de', 'user', enPoderDe),
        makeProp(`${prefix}-6`, 'Avance %', 'number', avance),
      ];

      const nodes =
        mode === 'skeleton'
          ? [
              makeCard({
                id: 'pm1-s1',
                title: 'Hito inicial de encargo (M1 / P03)',
                notes: 'Definir factibilidad, fecha objetivo de inicio y firma de Nota de Encargo.',
                label: 'M1 Preliminar',
                status: 'Backlog',
                priority: 'High',
                x: 120,
                y: 160,
                startDelta: 0,
                dueDelta: 7,
                now,
                properties: makePm1Props(
                  'pm1-s1',
                  'M1 Preliminar',
                  'P03',
                  true,
                  PM1_MODALIDADES[1],
                  '@Estudio',
                  0
                ),
                checklist: [
                  { text: 'Validar normativa FOS/FOT y sitio', done: false },
                  { text: 'Firmar Nota de Encargo', done: false },
                ],
              }),
              makeCard({
                id: 'pm1-s2',
                title: 'Hito de cierre y entrega (M6 / P21)',
                notes: 'Pruebas integrales, plano Conforme a Obra, final municipal y ficha de cierre.',
                label: 'M6 Recepción y Cierre',
                status: 'Backlog',
                priority: 'Medium',
                x: 460,
                y: 160,
                startDelta: 30,
                dueDelta: 45,
                now,
                properties: makePm1Props(
                  'pm1-s2',
                  'M6 Recepción y Cierre',
                  'P21',
                  true,
                  PM1_MODALIDADES[1],
                  '@Dirección',
                  0
                ),
              }),
            ]
          : [
              makeCard({
                id: 'pm1-1',
                title: 'P02–P03 Factibilidad y Nota de Encargo',
                notes: 'Evaluación normativa, microclima y firma formal de modalidad y estimación ±15%.',
                label: 'M1 Preliminar',
                status: 'Done',
                priority: 'High',
                x: 80,
                y: 215,
                startDelta: -20,
                dueDelta: -10,
                now,
                properties: makePm1Props(
                  'pm1-1',
                  'M1 Preliminar',
                  'P02–P03',
                  true,
                  PM1_MODALIDADES[1],
                  '@Comitente',
                  100
                ),
                checklist: [
                  { text: 'FOS/FOT y microclima validados', done: true },
                  { text: 'Fecha objetivo de inicio acordada', done: true },
                  { text: 'Firma Nota de Encargo (±15%)', done: true },
                ],
              }),
              makeCard({
                id: 'pm1-2',
                title: 'P04–P06 Anteproyecto y Visado Municipal Formal',
                notes: 'Desarrollo espacial, modelo BIM base, estimación ±7% y visado en Obras Privadas.',
                label: 'M2 Anteproyecto',
                status: 'Done',
                priority: 'High',
                x: 400,
                y: 215,
                startDelta: -9,
                dueDelta: 2,
                now,
                properties: makePm1Props(
                  'pm1-2',
                  'M2 Anteproyecto',
                  'P04–P06',
                  true,
                  PM1_MODALIDADES[1],
                  '@Municipio',
                  100
                ),
                checklist: [
                  { text: 'Plantas y modelo BIM base', done: true },
                  { text: 'Estimación preliminar ±7%', done: true },
                  { text: 'Visado Obras Privadas aprobado', done: true },
                ],
              }),
              makeCard({
                id: 'pm1-3',
                title: 'P07 Ingeniería Fina y Verificación Térmica',
                notes: 'Cálculo estructural, instalaciones y verificación higrotérmica previa a P08.',
                label: 'M3 Ejecutivo y Permisos',
                status: 'In Progress',
                priority: 'High',
                x: 720,
                y: 215,
                startDelta: 3,
                dueDelta: 18,
                now,
                properties: makePm1Props(
                  'pm1-3',
                  'M3 Ejecutivo y Permisos',
                  'P07',
                  true,
                  PM1_MODALIDADES[1],
                  '@Estudio',
                  60
                ),
                checklist: [
                  { text: 'Estructuras e instalaciones coordinadas', done: true },
                  { text: 'Planilla K/R y condensación verificada', done: false },
                  { text: 'Aprobación técnica previa a P08', done: false },
                ],
              }),
              makeCard({
                id: 'pm1-4',
                title: 'P08–P10 Expediente Municipal y Permiso Definitivo',
                notes: 'Armado de plano municipal, encomienda profesional y emisión de permiso definitivo.',
                label: 'M3 Ejecutivo y Permisos',
                status: 'Backlog',
                priority: 'High',
                x: 1040,
                y: 60,
                startDelta: 19,
                dueDelta: 45,
                now,
                properties: makePm1Props(
                  'pm1-4',
                  'M3 Ejecutivo y Permisos',
                  'P08–P10',
                  true,
                  PM1_MODALIDADES[1],
                  '@Municipio',
                  0
                ),
                checklist: [
                  { text: 'Plano municipal definitivo', done: false },
                  { text: 'Encomienda Colegio Profesional', done: false },
                  { text: 'Permiso de Obra Definitivo', done: false },
                ],
              }),
              makeCard({
                id: 'pm1-5',
                title: 'P11–P13 Cómputo 5D, Presupuesto C1–C4 y Gantt',
                notes: 'Solapado en paralelo con P10 para ganar ventana estacional de obra.',
                label: 'M4 Licitación y Contratos',
                status: 'Backlog',
                priority: 'Medium',
                x: 1040,
                y: 370,
                startDelta: 25,
                dueDelta: 44,
                now,
                properties: makePm1Props(
                  'pm1-5',
                  'M4 Licitación y Contratos',
                  'P11–P13',
                  false,
                  PM1_MODALIDADES[1],
                  '@Estudio',
                  0
                ),
                checklist: [
                  { text: 'Cómputo métrico por capas', done: false },
                  { text: 'Compulsa de ofertas por gremio', done: false },
                  { text: 'Plan de acopios críticos', done: false },
                ],
              }),
              makeCard({
                id: 'pm1-6',
                title: 'P14 Firma de Contratos, Libro de Obra y ART',
                notes: 'Formalización de contratos con cláusula CAC, apertura de Libro de Obra y nómina ART.',
                label: 'M4 Licitación y Contratos',
                status: 'Backlog',
                priority: 'High',
                x: 1360,
                y: 215,
                startDelta: 46,
                dueDelta: 52,
                now,
                properties: makePm1Props(
                  'pm1-6',
                  'M4 Licitación y Contratos',
                  'P14',
                  true,
                  PM1_MODALIDADES[1],
                  '@Dirección',
                  0
                ),
                checklist: [
                  { text: 'Contratos con cláusula CAC firmados', done: false },
                  { text: 'Apertura formal de Libro de Obra', done: false },
                  { text: 'Carga de pólizas ART y seguros', done: false },
                ],
              }),
              makeCard({
                id: 'pm1-7',
                title: 'P15–P17 Replanteo, Ejecución E1–E8 y Compuertas',
                notes: 'Dirección de obra, control de compuertas críticas y certificaciones Maker-Checker.',
                label: 'M5 Dirección de Obra',
                status: 'Backlog',
                priority: 'High',
                x: 1680,
                y: 215,
                startDelta: 53,
                dueDelta: 140,
                now,
                properties: makePm1Props(
                  'pm1-7',
                  'M5 Dirección de Obra',
                  'P15–P17',
                  true,
                  PM1_MODALIDADES[1],
                  '@GestorCampo',
                  0
                ),
                checklist: [
                  { text: 'Fase Exterior y Compuerta E5-A', done: false },
                  { text: 'Hermeticidad y Compuerta E5-B', done: false },
                  { text: 'Certificaciones con control Maker-Checker', done: false },
                ],
              }),
              makeCard({
                id: 'pm1-8',
                title: 'P18–P22 Pruebas Integrales, Final y Cierre Histórico',
                notes: 'Pruebas simultáneas, planos Conforme a Obra, final municipal y ficha costo/m².',
                label: 'M6 Recepción y Cierre',
                status: 'Backlog',
                priority: 'Medium',
                x: 2000,
                y: 215,
                startDelta: 141,
                dueDelta: 165,
                now,
                properties: makePm1Props(
                  'pm1-8',
                  'M6 Recepción y Cierre',
                  'P18–P22',
                  true,
                  PM1_MODALIDADES[1],
                  '@Dirección',
                  0
                ),
                checklist: [
                  { text: 'Pruebas simultáneas de instalaciones', done: false },
                  { text: 'Conforme a Obra y Final Municipal', done: false },
                  { text: 'Ficha histórica de costo/m²', done: false },
                ],
              }),
            ];

      const edges =
        mode === 'skeleton'
          ? [makeEdge('pm1-se1', 'pm1-s1', 'pm1-s2')]
          : [
              makeEdge('pm1-e1', 'pm1-1', 'pm1-2'),
              makeEdge('pm1-e2', 'pm1-2', 'pm1-3'),
              makeEdge('pm1-e3', 'pm1-3', 'pm1-4'),
              makeEdge('pm1-e4', 'pm1-4', 'pm1-6'),
              makeEdge('pm1-e5', 'pm1-6', 'pm1-7'),
              makeEdge('pm1-e6', 'pm1-7', 'pm1-8'),
              makeEdge('pm1-e7', 'pm1-3', 'pm1-5', { label: 'Solapamiento estacional' }),
              makeEdge('pm1-e8', 'pm1-5', 'pm1-6'),
            ];

      return {
        nodes,
        edges,
        cardLabels,
        defaultView: 'gantt',
        defaultMode: 'vistas',
        lienzo: withDunePalette({
          objects: [
            makeLiveBlock({
              id: 'pm1-gantt',
              viewKind: 'gantt',
              x: 60,
              y: 60,
              width: 720,
              height: 340,
              title: 'Cronograma Maestro M1–M6',
            }),
            makeBoundChart({
              id: 'pm1-chart',
              chartKind: 'donut',
              mode: 'by-status',
              x: 820,
              y: 60,
              width: 340,
              height: 230,
              title: 'Avance por Estado',
            }),
            makeStickyNote(
              'pm1-sticky',
              820,
              310,
              340,
              170,
              'Planificación Estacional Inversa:\nP11–P13 (Cómputo, Presupuesto y Licitación) se solapan en paralelo con P10. Solo P14 (Contratos e inicio) espera el Permiso Definitivo.'
            ),
            makeLiveBlock({
              id: 'pm1-kanban',
              viewKind: 'kanban',
              groupBy: 'status',
              x: 60,
              y: 430,
              width: 720,
              height: 320,
              title: 'Task Manager de Etapas y Pasos',
            }),
            makeLiveBlock({
              id: 'pm1-calendar',
              viewKind: 'calendar',
              x: 820,
              y: 500,
              width: 460,
              height: 300,
              title: 'Calendario de Hitos y Eventos',
            }),
            {
              id: 'pm1-swimlanes',
              type: 'swimlanes',
              swimlaneOrientation: 'horizontal',
              swimlaneHeaderSize: 150,
              x: 60,
              y: 780,
              width: 720,
              height: 280,
              title: 'Carriles de Responsabilidad por Actor',
              rows: [
                ['Comitente', 'Estudio / BIM', 'Dirección de Obra y Campo', 'Gremios y Organismos'],
              ],
            },
          ],
          connectors: [],
        }),
      };
    },
  },

  // --------------------------------------------------------------------------
  // #2 pm-general-agile
  // --------------------------------------------------------------------------
  {
    id: 'pm-general-agile',
    title: 'Plan de Proyecto Estándar / Ágil',
    description:
      'Espacio versátil para planificar entregables, ciclos de trabajo y prioridades en cualquier proyecto con Tablero, Tabla, Gantt y métricas en vivo.',
    tier: 'principal',
    profile: 'hybrid',
    category: 'project-management',
    includes: ['kanban', 'table', 'frame', 'sticky'],
    preview: {
      defaultView: 'kanban',
      defaultMode: 'vistas',
      sampleCardCount: 6,
      skeletonCardCount: 2,
      keyProperties: ['Fase / Ciclo de trabajo', 'Responsable', 'Esfuerzo (hs)', 'Entregable', 'Bloqueado'],
      lienzoHighlights: [
        'Tablero vivo de ejecución',
        'Gráfico por estado',
        'Gráfico por prioridad',
        'Objetivos y notas del ciclo',
      ],
      laneTag: 'estandar',
    },
    buildObjects: () =>
      withDunePalette({
        objects: [
          ...makeFrameWithStickies(
            { x: 60, y: 60, width: 640, height: 220 },
            2,
            'Objetivos y Notas del Ciclo',
            [
              'Meta del Ciclo de trabajo\nEntregar la primera versión operativa validada con el cliente.',
              'Definición de Terminado\nRevisado por pares, documentado y sin bloqueos abiertos.',
            ],
            'pm2-fb'
          ),
          makeStaticKanbanObject(
            'pm2-fb-kanban',
            'Tablero de Ejecución',
            ['Pendiente', 'En progreso', 'Completado'],
            [
              ['Revisión interna de calidad', 'Presentación final'],
              ['Entregable Fase 1', 'Coordinar insumos'],
              ['Definir alcance', 'Mapa de dependencias'],
            ],
            { x: 60, y: 310, width: 640, height: 340 }
          ),
        ],
        connectors: [],
      }),
    buildHilo: (mode, now = Date.now()) => {
      const cardLabels = [
        makeLabel('lbl-pm2-1', 'Descubrimiento', DUNE_COLORS.ochre, PM2_DEFAULT_PROPS),
        makeLabel('lbl-pm2-2', 'Ejecución', DUNE_COLORS.terracotta, PM2_DEFAULT_PROPS),
        makeLabel('lbl-pm2-3', 'Revisión', DUNE_COLORS.blue, PM2_DEFAULT_PROPS),
        makeLabel('lbl-pm2-4', 'Entrega', DUNE_COLORS.teal, PM2_DEFAULT_PROPS),
      ];

      const makePm2Props = (
        prefix: string,
        sprint: string,
        resp: string,
        hs: number,
        entregable: string,
        bloqueado: boolean
      ) => [
        makeProp(`${prefix}-1`, 'Fase / Ciclo de trabajo', 'select', sprint, PM2_SPRINTS),
        makeProp(`${prefix}-2`, 'Responsable', 'user', resp),
        makeProp(`${prefix}-3`, 'Esfuerzo (hs)', 'number', hs),
        makeProp(`${prefix}-4`, 'Entregable', 'text', entregable),
        makeProp(`${prefix}-5`, 'Bloqueado', 'checkbox', bloqueado),
      ];

      const nodes =
        mode === 'skeleton'
          ? [
              makeCard({
                id: 'pm2-s1',
                title: 'Objetivo inicial del proyecto',
                notes: 'Alinear alcance, responsables y entregables principales.',
                label: 'Descubrimiento',
                status: 'Backlog',
                priority: 'High',
                x: 120,
                y: 140,
                startDelta: 0,
                dueDelta: 5,
                now,
                properties: makePm2Props('pm2-s1', 'Ciclo 1', '@Líder', 0, '', false),
              }),
              makeCard({
                id: 'pm2-s2',
                title: 'Primer entregable operativo',
                notes: 'Completar la tarea principal del ciclo y validar criterios de aceptación.',
                label: 'Ejecución',
                status: 'Backlog',
                priority: 'Medium',
                x: 420,
                y: 140,
                startDelta: 3,
                dueDelta: 10,
                now,
                properties: makePm2Props('pm2-s2', 'Ciclo 1', '@Equipo', 0, '', false),
              }),
            ]
          : [
              makeCard({
                id: 'pm2-1',
                title: 'Definir alcance, hitos y criterios de éxito',
                notes: 'Acordar entregables verificables con todos los actores clave.',
                label: 'Descubrimiento',
                status: 'Done',
                priority: 'High',
                x: 80,
                y: 215,
                startDelta: -5,
                dueDelta: -2,
                now,
                properties: makePm2Props(
                  'pm2-1',
                  'Ciclo 1',
                  '@Líder',
                  6,
                  'Documento de alcance',
                  false
                ),
              }),
              makeCard({
                id: 'pm2-2',
                title: 'Mapa de dependencias y cronograma base',
                notes: 'Secuenciar tareas críticas y riesgos iniciales.',
                label: 'Descubrimiento',
                status: 'Done',
                priority: 'Medium',
                x: 400,
                y: 215,
                startDelta: -2,
                dueDelta: 0,
                now,
                properties: makePm2Props('pm2-2', 'Ciclo 1', '@Líder', 4, 'Cronograma base', false),
              }),
              makeCard({
                id: 'pm2-3',
                title: 'Desarrollar entregable principal de Fase 1',
                notes: 'Ejecutar el núcleo del ciclo de trabajo según especificación acordada.',
                label: 'Ejecución',
                status: 'In Progress',
                priority: 'High',
                x: 720,
                y: 60,
                startDelta: 0,
                dueDelta: 7,
                now,
                properties: makePm2Props(
                  'pm2-3',
                  'Ciclo 1',
                  '@Equipo',
                  16,
                  'Versión funcional Fase 1',
                  false
                ),
                checklist: [
                  { text: 'Estructura principal terminada', done: true },
                  { text: 'Integración de casos de uso', done: false },
                  { text: 'Validación interna', done: false },
                ],
              }),
              makeCard({
                id: 'pm2-4',
                title: 'Coordinar insumos pendientes con proveedor',
                notes: 'Esperando confirmación de documentación y plazos de entrega.',
                label: 'Ejecución',
                status: 'In Progress',
                priority: 'High',
                x: 720,
                y: 370,
                startDelta: 1,
                dueDelta: 5,
                now,
                properties: makePm2Props('pm2-4', 'Ciclo 1', '@Equipo', 3, 'Insumos confirmados', true),
              }),
              makeCard({
                id: 'pm2-5',
                title: 'Revisión interna y control de calidad',
                notes: 'Verificar cumplimiento de estándares antes de presentar al cliente.',
                label: 'Revisión',
                status: 'Backlog',
                priority: 'Medium',
                x: 1040,
                y: 215,
                startDelta: 8,
                dueDelta: 11,
                now,
                properties: makePm2Props('pm2-5', 'Ciclo 2', '@Equipo', 5, 'Acta de control de calidad', false),
              }),
              makeCard({
                id: 'pm2-6',
                title: 'Presentación final y cierre de ciclo',
                notes: 'Demostración de resultados, acuerdos y definición del siguiente ciclo.',
                label: 'Entrega',
                status: 'Backlog',
                priority: 'High',
                x: 1360,
                y: 215,
                startDelta: 12,
                dueDelta: 14,
                now,
                properties: makePm2Props(
                  'pm2-6',
                  'Ciclo 2',
                  '@Cliente',
                  4,
                  'Minuta de aprobación',
                  false
                ),
              }),
            ];

      const edges =
        mode === 'skeleton'
          ? [makeEdge('pm2-se1', 'pm2-s1', 'pm2-s2', { label: 'Ejecución' })]
          : [
              makeEdge('pm2-e1', 'pm2-1', 'pm2-2', { label: 'Planificar' }),
              makeEdge('pm2-e2', 'pm2-2', 'pm2-3', { label: 'Ciclo 1' }),
              makeEdge('pm2-e3', 'pm2-2', 'pm2-4', { label: 'Insumos' }),
              makeEdge('pm2-e4', 'pm2-3', 'pm2-5', { label: 'Ciclo 2' }),
              makeEdge('pm2-e5', 'pm2-4', 'pm2-5', { label: 'Listo' }),
              makeEdge('pm2-e6', 'pm2-5', 'pm2-6', { label: 'Cierre' }),
            ];

      return {
        nodes,
        edges,
        cardLabels,
        defaultView: 'kanban',
        defaultMode: 'vistas',
        lienzo: withDunePalette({
          objects: [
            makeLiveBlock({
              id: 'pm2-kanban',
              viewKind: 'kanban',
              groupBy: 'status',
              x: 60,
              y: 60,
              width: 640,
              height: 360,
              title: 'Tablero de Ejecución',
            }),
            makeBoundChart({
              id: 'pm2-chart-status',
              chartKind: 'bar',
              mode: 'by-status',
              x: 740,
              y: 60,
              width: 340,
              height: 240,
              title: 'Tareas por Estado',
            }),
            makeBoundChart({
              id: 'pm2-chart-prio',
              chartKind: 'pie',
              mode: 'by-priority',
              x: 740,
              y: 320,
              width: 340,
              height: 240,
              title: 'Distribución por Prioridad',
            }),
            ...makeFrameWithStickies(
              { x: 60, y: 450, width: 640, height: 260 },
              2,
              'Objetivos y Notas del Ciclo',
              [
                'Meta del Ciclo de trabajo\nEntregar Fase 1 validada sin desvíos de alcance.',
                'Definición de Terminado\nControl de Calidad aprobado, entregable documentado y cierre con cliente.',
              ],
              'pm2-sprint'
            ),
          ],
          connectors: [],
        }),
      };
    },
  },

  // --------------------------------------------------------------------------
  // #3 pm-change-orders
  // --------------------------------------------------------------------------
  {
    id: 'pm-change-orders',
    title: 'Control de Órdenes de Cambio',
    description:
      'Registra y aprueba cambios de alcance con evaluación de Triple Impacto (costo, plazo y planos/BIM), adenda contractual y orden de servicio.',
    tier: 'principal',
    profile: 'hybrid',
    category: 'project-management',
    includes: ['table', 'shape', 'connector', 'sticky'],
    preview: {
      defaultView: 'table',
      defaultMode: 'vistas',
      sampleCardCount: 5,
      skeletonCardCount: 1,
      keyProperties: [
        'N° Orden de Cambio',
        'Código',
        'Causa',
        'Impacto Costo',
        'Moneda',
        'Impacto Plazo (días)',
        'Impacto BIM/Planos',
        'Adenda + OS',
        'En poder de',
        'URL Documentación',
      ],
      lienzoHighlights: [
        'Tabla viva de Órdenes de Cambio',
        'Galería técnica (fotos/PDF)',
        'Agenda de reuniones de cambio (.ics)',
        'Flujo formal de aprobación',
        'Gráfico por etapa',
      ],
      laneTag: 'obra',
    },
    buildObjects: () => {
      const now = Date.now();
      const flow = makeFlowShapes(
        'pm3-fb',
        [
          '1. Solicitud',
          '2. Triple Impacto',
          '3. Adenda Comitente',
          '4. Orden de Servicio',
        ],
        { x: 60, y: 60, width: 740, height: 100 }
      );
      return withDunePalette({
        objects: [
          ...flow.objects,
          makeStickyNote(
            'pm3-fb-sticky',
            60,
            190,
            360,
            160,
            'Regla crítica:\nLas actualizaciones por Índice CAC/inflación NO son Órdenes de Cambio. Estas aplican únicamente a cambios de alcance con Triple Impacto + Adenda + Orden de Servicio.'
          ),
          {
            id: 'pm3-fb-cal',
            type: 'calendar',
            x: 450,
            y: 190,
            width: 350,
            height: 360,
            title: 'Agenda de Reuniones de Cambio',
            calendarEvents: [
              {
                id: 'pm3-fb-ev1',
                date: addDaysIso(now, 3),
                title: 'Reunión firma Adenda de Cambio',
                color: DUNE_COLORS.terracotta,
              },
              {
                id: 'pm3-fb-ev2',
                date: addDaysIso(now, 5),
                title: 'Revisión técnica Triple Impacto',
                color: DUNE_COLORS.teal,
              },
            ],
          },
        ],
        connectors: flow.connectors,
      });
    },
    buildHilo: (mode, now = Date.now()) => {
      const cardLabels = [
        makeLabel('lbl-pm3-1', 'Solicitada', DUNE_COLORS.ochre, PM3_DEFAULT_PROPS),
        makeLabel('lbl-pm3-2', 'En Evaluación', DUNE_COLORS.terracotta, PM3_DEFAULT_PROPS),
        makeLabel('lbl-pm3-3', 'Pendiente Firma', DUNE_COLORS.plum, PM3_DEFAULT_PROPS),
        makeLabel('lbl-pm3-4', 'Aprobada', DUNE_COLORS.teal, PM3_DEFAULT_PROPS),
        makeLabel('lbl-pm3-5', 'Rechazada', DUNE_COLORS.clay, PM3_DEFAULT_PROPS),
      ];

      const makePm3Props = (
        prefix: string,
        nro: string,
        codigo: string,
        causa: string,
        costo: number,
        moneda: string,
        plazo: number,
        bim: boolean,
        adenda: boolean,
        enPoderDe: string,
        urlDoc: string
      ) => [
        makeProp(`${prefix}-1`, 'N° Orden de Cambio', 'text', nro),
        makeProp(`${prefix}-2`, 'Código', 'text', codigo),
        makeProp(`${prefix}-3`, 'Causa', 'select', causa, PM3_CAUSAS),
        makeProp(`${prefix}-4`, 'Impacto Costo', 'number', costo),
        makeProp(`${prefix}-5`, 'Moneda', 'select', moneda, DEFAULT_CURRENCY_OPTIONS),
        makeProp(`${prefix}-6`, 'Impacto Plazo (días)', 'number', plazo),
        makeProp(`${prefix}-7`, 'Impacto BIM/Planos', 'checkbox', bim),
        makeProp(`${prefix}-8`, 'Adenda + OS', 'checkbox', adenda),
        makeProp(`${prefix}-9`, 'En poder de', 'user', enPoderDe),
        makeProp(`${prefix}-10`, 'URL Documentación', 'url', urlDoc),
      ];

      const nodes =
        mode === 'skeleton'
          ? [
              makeCard({
                id: 'pm3-s1',
                title: 'Cambio 001 · Plantilla de solicitud de cambio de alcance',
                notes: 'Completar análisis de Triple Impacto antes de emitir adenda.',
                label: 'Solicitada',
                status: 'Backlog',
                priority: 'Medium',
                x: 120,
                y: 140,
                startDelta: 0,
                dueDelta: 7,
                now,
                properties: makePm3Props(
                  'pm3-s1',
                  'Cambio 001',
                  'SUB02-E05-VEN-01',
                  'Pedido Comitente',
                  0,
                  'USD',
                  0,
                  false,
                  false,
                  '@Estudio',
                  ''
                ),
                checklist: [
                  { text: 'Evaluar impacto de costo', done: false },
                  { text: 'Evaluar impacto de plazo', done: false },
                  { text: 'Verificar impacto en planos/BIM', done: false },
                  { text: 'Emitir Adenda + Orden de Servicio', done: false },
                ],
              }),
            ]
          : [
              makeCard({
                id: 'pm3-1',
                title: 'Cambio 001 · Ampliación paño fijo ventanal norte',
                notes: 'Incremento de luz libre en estar hacia fachada norte con recálculo de dintel.',
                label: 'Aprobada',
                status: 'Done',
                priority: 'High',
                x: 420,
                y: 235,
                startDelta: -12,
                dueDelta: -4,
                now,
                properties: makePm3Props(
                  'pm3-1',
                  'Cambio 001',
                  'SUB02-E05-VEN-01',
                  'Pedido Comitente',
                  2450,
                  'USD',
                  5,
                  true,
                  true,
                  '@Dirección',
                  'https://docs.ejemplo/cambio-001-ventanal.pdf'
                ),
                checklist: [
                  { text: 'Evaluación de costo y plazo', done: true },
                  { text: 'Actualización de plano BIM', done: true },
                  { text: 'Firma de Adenda Comitente', done: true },
                  { text: 'Orden de Servicio emitida', done: true },
                ],
              }),
              makeCard({
                id: 'pm3-2',
                title: 'Cambio 002 · Refuerzo de sub-base por napa freática',
                notes: 'Compactación adicional con relleno granular y drenaje perimetral.',
                label: 'Aprobada',
                status: 'Done',
                priority: 'High',
                x: 80,
                y: 235,
                startDelta: -8,
                dueDelta: -2,
                now,
                properties: makePm3Props(
                  'pm3-2',
                  'Cambio 002',
                  'SUB01-E02-PLA-01',
                  'Condición de Sitio',
                  1850000,
                  '$ARS',
                  4,
                  true,
                  true,
                  '@Dirección',
                  'https://docs.ejemplo/cambio-002-subbase.pdf'
                ),
              }),
              makeCard({
                id: 'pm3-3',
                title: 'Cambio 003 · Cambio de revestimiento exterior a piedra local',
                notes: 'Sustitución parcial de revoque por zócalo de piedra natural en fachada.',
                label: 'Pendiente Firma',
                status: 'In Progress',
                priority: 'High',
                x: 760,
                y: 80,
                startDelta: -2,
                dueDelta: 5,
                now,
                properties: makePm3Props(
                  'pm3-3',
                  'Cambio 003',
                  'SUB02-E05-PIE-01',
                  'Pedido Comitente',
                  4200,
                  'USD',
                  7,
                  true,
                  false,
                  '@Comitente',
                  'https://docs.ejemplo/cambio-003-piedra.pdf'
                ),
              }),
              makeCard({
                id: 'pm3-4',
                title: 'Cambio 004 · Incorporación de circuito domótica iluminación',
                notes: 'En cotización de tablero secundario y canalizaciones en losa.',
                label: 'En Evaluación',
                status: 'In Progress',
                priority: 'Medium',
                x: 1100,
                y: 80,
                startDelta: 0,
                dueDelta: 6,
                now,
                properties: makePm3Props(
                  'pm3-4',
                  'Cambio 004',
                  'SUB04-E06-ELE-02',
                  'Pedido Comitente',
                  1100,
                  'USD',
                  2,
                  true,
                  false,
                  '@Estudio',
                  'https://docs.ejemplo/cambio-004-domotica.pdf'
                ),
              }),
              makeCard({
                id: 'pm3-5',
                title: 'Cambio 005 · Cambio de puerta corredera por oscilobatiente',
                notes: 'Mantenida especificación DVH-RPT original tras evaluación térmica.',
                label: 'Rechazada',
                status: 'Done',
                priority: 'Low',
                x: 760,
                y: 390,
                startDelta: -15,
                dueDelta: -13,
                now,
                properties: makePm3Props(
                  'pm3-5',
                  'Cambio 005',
                  'SUB02-E05-VEN-02',
                  'Ajuste Técnico / Diseño',
                  0,
                  'USD',
                  0,
                  false,
                  false,
                  '@Estudio',
                  ''
                ),
              }),
            ];

      const flow = makeFlowShapes(
        'pm3-flow',
        [
          '1. Solicitud',
          '2. Triple Impacto',
          '3. Adenda Comitente',
          '4. Orden de Servicio',
        ],
        { x: 60, y: 420, width: 740, height: 100 }
      );

      const edges =
        mode === 'skeleton'
          ? []
          : [
              makeEdge('pm3-e1', 'pm3-2', 'pm3-1', { label: 'E5', strokeStyle: 'solid' }),
              makeEdge('pm3-e2', 'pm3-1', 'pm3-3', { label: 'Pend. Firma', strokeStyle: 'solid' }),
              makeEdge('pm3-e3', 'pm3-3', 'pm3-4', { label: 'E6 · Evaluación', strokeStyle: 'solid' }),
              makeEdge('pm3-e4', 'pm3-1', 'pm3-5', { label: 'Rechazada', strokeStyle: 'dashed' }),
            ];

      return {
        nodes,
        edges,
        cardLabels,
        defaultView: 'table',
        defaultMode: 'vistas',
        lienzo: withDunePalette({
          objects: [
            makeLiveBlock({
              id: 'pm3-table',
              viewKind: 'table',
              x: 60,
              y: 60,
              width: 740,
              height: 330,
              title: 'Registro Maestro de Órdenes de Cambio',
              visibleColumns: [
                'N° Orden de Cambio',
                'Causa',
                'Impacto Costo',
                'Moneda',
                'Impacto Plazo (días)',
              ],
            }),
            makeBoundChart({
              id: 'pm3-chart',
              chartKind: 'donut',
              mode: 'by-label',
              x: 840,
              y: 60,
              width: 360,
              height: 220,
              title: 'Órdenes de Cambio por Etapa',
            }),
            makeStickyNote(
              'pm3-sticky',
              840,
              300,
              360,
              150,
              'Regla de separación:\nLas actualizaciones por Índice CAC/inflación NO son Órdenes de Cambio. Estas aplican solo a cambios de alcance con Triple Impacto + Adenda + Orden de Servicio.'
            ),
            ...flow.objects,
            makeLiveBlock({
              id: 'pm3-gallery',
              viewKind: 'gallery',
              x: 60,
              y: 550,
              width: 740,
              height: 300,
              title: 'Galería de Documentación de Cambios',
            }),
            {
              id: 'pm3-calendar',
              type: 'calendar',
              x: 840,
              y: 480,
              width: 360,
              height: 370,
              title: 'Agenda de Reuniones de Cambio',
              calendarEvents: [
                {
                  id: 'pm3-ev1',
                  date: addDaysIso(now, 3),
                  title: 'Reunión firma Adenda Cambio 003',
                  color: DUNE_COLORS.terracotta,
                },
                {
                  id: 'pm3-ev2',
                  date: addDaysIso(now, 5),
                  title: 'Revisión técnica Cambio 004',
                  color: DUNE_COLORS.teal,
                },
              ],
            },
          ],
          connectors: flow.connectors,
        }),
      };
    },
  },

  // --------------------------------------------------------------------------
  // #4 pm-raid-decisions
  // --------------------------------------------------------------------------
  {
    id: 'pm-raid-decisions',
    title: 'Registro de Riesgos y Decisiones',
    description:
      'Centraliza riesgos, supuestos, incidencias y decisiones clave del proyecto con responsable, vencimiento, mitigación y matriz visual de impacto.',
    tier: 'principal',
    profile: 'hybrid',
    category: 'project-management',
    includes: ['table', 'frame', 'sticky'],
    preview: {
      defaultView: 'table',
      defaultMode: 'vistas',
      sampleCardCount: 6,
      skeletonCardCount: 2,
      keyProperties: ['Tipo de Registro', 'Área / Fase', 'Severidad', 'En poder de', 'Mitigación / Fundamento'],
      lienzoHighlights: [
        'Tabla viva de Riesgos y Decisiones',
        'Matriz 2×2 Probabilidad × Impacto',
        'Gráfico por tipo de registro',
      ],
      laneTag: 'estandar',
    },
    buildObjects: () =>
      withDunePalette({
        objects: [
          {
            id: 'pm4-fb-matrix',
            type: 'matrix',
            matrixSize: 2,
            x: 60,
            y: 60,
            width: 680,
            height: 340,
            title: 'Matriz de Riesgos (Probabilidad × Impacto)',
            rows: [
              [
                'Alta Prob. / Alto Impacto (Mitigar ya)',
                'Baja Prob. / Alto Impacto (Plan contingencia)',
                'Alta Prob. / Bajo Impacto (Monitorear)',
                'Baja Prob. / Bajo Impacto (Aceptar)',
              ],
              [
                'Carpinterías y ventana climática',
                'Demora permiso definitivo',
                'Ajustes menores de acopio',
                'Variaciones menores de stock',
              ],
            ],
          },
        ],
        connectors: [],
      }),
    buildHilo: (mode, now = Date.now()) => {
      const cardLabels = [
        makeLabel('lbl-pm4-1', 'Riesgo', DUNE_COLORS.clay, PM4_DEFAULT_PROPS),
        makeLabel('lbl-pm4-2', 'Supuesto', DUNE_COLORS.ochre, PM4_DEFAULT_PROPS),
        makeLabel('lbl-pm4-3', 'Incidencia', DUNE_COLORS.terracotta, PM4_DEFAULT_PROPS),
        makeLabel('lbl-pm4-4', 'Decisión', DUNE_COLORS.teal, PM4_DEFAULT_PROPS),
      ];

      const makePm4Props = (
        prefix: string,
        tipo: string,
        area: string,
        severidad: string,
        enPoderDe: string,
        mitigacion: string
      ) => [
        makeProp(`${prefix}-1`, 'Tipo de Registro', 'select', tipo, PM4_TIPOS),
        makeProp(`${prefix}-2`, 'Área / Fase', 'select', area, PM4_AREAS),
        makeProp(`${prefix}-3`, 'Severidad', 'select', severidad, PM4_SEVERIDADES),
        makeProp(`${prefix}-4`, 'En poder de', 'user', enPoderDe),
        makeProp(`${prefix}-5`, 'Mitigación / Fundamento', 'text', mitigacion),
      ];

      const nodes =
        mode === 'skeleton'
          ? [
              makeCard({
                id: 'pm4-s1',
                title: 'Riesgo / Incidencia principal a monitorear',
                notes: 'Describir impacto potencial y acción de mitigación.',
                label: 'Riesgo',
                status: 'Backlog',
                priority: 'High',
                x: 120,
                y: 140,
                startDelta: 0,
                dueDelta: 10,
                now,
                properties: makePm4Props(
                  'pm4-s1',
                  'Riesgo',
                  'Plazo / Clima',
                  'Alta',
                  '@Dirección',
                  ''
                ),
              }),
              makeCard({
                id: 'pm4-s2',
                title: 'Registro de decisión clave del proyecto',
                notes: 'Documentar alternativas evaluadas y fundamento acordado.',
                label: 'Decisión',
                status: 'Done',
                priority: 'Medium',
                x: 440,
                y: 140,
                startDelta: 0,
                dueDelta: 0,
                now,
                properties: makePm4Props(
                  'pm4-s2',
                  'Decisión',
                  'Diseño / Técnico',
                  'Media',
                  '@Estudio',
                  ''
                ),
              }),
            ]
          : [
              makeCard({
                id: 'pm4-1',
                title: 'Demora en entrega de carpinterías importadas',
                notes: 'Plazo de fabricación sensible a tiempos de flete marítimo.',
                label: 'Riesgo',
                status: 'In Progress',
                priority: 'High',
                x: 420,
                y: 80,
                startDelta: 0,
                dueDelta: 15,
                now,
                properties: makePm4Props(
                  'pm4-1',
                  'Riesgo',
                  'Costos / Compras',
                  'Crítica',
                  '@Dirección',
                  'Acopio anticipado 60 días antes de E5.2a'
                ),
              }),
              makeCard({
                id: 'pm4-2',
                title: 'Ventana climática reducida para colado de platea',
                notes: 'Riesgo de heladas nocturnas durante fraguado inicial.',
                label: 'Riesgo',
                status: 'In Progress',
                priority: 'High',
                x: 420,
                y: 390,
                startDelta: 0,
                dueDelta: 10,
                now,
                properties: makePm4Props(
                  'pm4-2',
                  'Riesgo',
                  'Plazo / Clima',
                  'Alta',
                  '@GestorCampo',
                  'Aditivo acelerante y previsión de manta térmica'
                ),
              }),
              makeCard({
                id: 'pm4-3',
                title: 'Disponibilidad de energía eléctrica de obra en lote',
                notes: 'Se asume pilar provisorio habilitado antes del inicio de replanteo.',
                label: 'Supuesto',
                status: 'Backlog',
                priority: 'Medium',
                x: 80,
                y: 390,
                startDelta: 0,
                dueDelta: 12,
                now,
                properties: makePm4Props(
                  'pm4-3',
                  'Supuesto',
                  'Legal / Permisos',
                  'Media',
                  '@Comitente',
                  'Validar factibilidad antes de replanteo'
                ),
              }),
              makeCard({
                id: 'pm4-4',
                title: 'Desajuste en nivel de cámara cloacal existente',
                notes: 'Cota real relevada difiere 18 cm respecto a plancheta previa.',
                label: 'Incidencia',
                status: 'In Progress',
                priority: 'High',
                x: 760,
                y: 390,
                startDelta: -1,
                dueDelta: 4,
                now,
                properties: makePm4Props(
                  'pm4-4',
                  'Incidencia',
                  'Ejecución',
                  'Alta',
                  '@GestorCampo',
                  'Ajustar pendiente de salida y validar con sanitario'
                ),
              }),
              makeCard({
                id: 'pm4-5',
                title: 'Adopción de aislación continua sobre faldón en cubierta',
                notes: 'Decisión técnica cerrada en etapa de ingeniería fina.',
                label: 'Decisión',
                status: 'Done',
                priority: 'High',
                x: 760,
                y: 80,
                startDelta: -10,
                dueDelta: -10,
                now,
                properties: makePm4Props(
                  'pm4-5',
                  'Decisión',
                  'Diseño / Técnico',
                  'Alta',
                  '@Estudio',
                  'Evita puentes térmicos en cabriadas y cumple meta R ≥ 5,0'
                ),
              }),
              makeCard({
                id: 'pm4-6',
                title: 'Contratación por gremios separados en lugar de llave en mano',
                notes: 'Definición estratégica de modalidad de ejecución.',
                label: 'Decisión',
                status: 'Done',
                priority: 'Medium',
                x: 80,
                y: 80,
                startDelta: -14,
                dueDelta: -14,
                now,
                properties: makePm4Props(
                  'pm4-6',
                  'Decisión',
                  'Costos / Compras',
                  'Media',
                  '@Comitente',
                  'Mayor control de calidad y ahorro estimado en administración'
                ),
              }),
            ];

      const edges =
        mode === 'skeleton'
          ? [makeEdge('pm4-se1', 'pm4-s1', 'pm4-s2', { label: 'Decisión', strokeStyle: 'solid' })]
          : [
              makeEdge('pm4-e1', 'pm4-6', 'pm4-1', { label: 'Compras', strokeStyle: 'solid' }),
              makeEdge('pm4-e2', 'pm4-1', 'pm4-5', { label: 'Envolvente', strokeStyle: 'dashed' }),
              makeEdge('pm4-e3', 'pm4-3', 'pm4-2', { label: 'Inicio obra', strokeStyle: 'solid' }),
              makeEdge('pm4-e4', 'pm4-2', 'pm4-4', { label: 'Ejecución', strokeStyle: 'solid' }),
            ];

      return {
        nodes,
        edges,
        cardLabels,
        defaultView: 'table',
        defaultMode: 'vistas',
        lienzo: withDunePalette({
          objects: [
            makeLiveBlock({
              id: 'pm4-table',
              viewKind: 'table',
              x: 60,
              y: 60,
              width: 680,
              height: 350,
              title: 'Registro de Riesgos y Decisiones',
              visibleColumns: [
                'Tipo de Registro',
                'Área / Fase',
                'Severidad',
                'En poder de',
                'Vencimiento',
              ],
            }),
            makeBoundChart({
              id: 'pm4-chart',
              chartKind: 'bar',
              mode: 'by-label',
              x: 780,
              y: 60,
              width: 340,
              height: 250,
              title: 'Distribución por Tipo de Registro',
            }),
            {
              id: 'pm4-matrix',
              type: 'matrix',
              matrixSize: 2,
              x: 60,
              y: 440,
              width: 680,
              height: 320,
              title: 'Matriz de Riesgos (Probabilidad × Impacto)',
              rows: [
                [
                  'Alta Prob. / Alto Impacto (Mitigar ya)',
                  'Baja Prob. / Alto Impacto (Plan contingencia)',
                  'Alta Prob. / Bajo Impacto (Monitorear)',
                  'Baja Prob. / Bajo Impacto (Aceptar)',
                ],
                [
                  'Carpinterías y ventana climática',
                  'Demora permiso definitivo',
                  'Ajustes menores de acopio',
                  'Variaciones menores de stock',
                ],
              ],
            },
          ],
          connectors: [],
        }),
      };
    },
  },
];
