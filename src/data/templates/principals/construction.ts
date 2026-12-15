import {
  DUNE_COLORS,
  makeBoundChart,
  makeCard,
  makeEdge,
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
// PILAR 4 — OBRA Y SITIO (#13–#16)
// ============================================================================

const SITE13_ETAPAS = ['E1', 'E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8'];
const SITE13_SUBSISTEMAS = [
  'SUB-01',
  'SUB-02',
  'SUB-03',
  'SUB-04',
  'SUB-05',
  'Costo Indirecto',
];
const SITE13_COMPUERTAS = [
  'Ninguna',
  'Hito E5-A Estanqueidad',
  'Hito Hermeticidad',
  'Hito E5-B Cierre Térmico',
  '1er Encendido Losa',
];
const SITE13_VENTANAS = ['Semana 1', 'Semana 2', 'Semana 3', 'Plan Maestro'];

const SITE13_DEFAULT_PROPS: LabelDefaultPropSpec[] = [
  { name: 'Etapa', type: 'select', options: SITE13_ETAPAS },
  { name: 'Sub-fase', type: 'text' },
  { name: 'Subsistema', type: 'select', options: SITE13_SUBSISTEMAS },
  { name: 'Gremio', type: 'text' },
  { name: 'Compuerta', type: 'select', options: SITE13_COMPUERTAS },
  { name: 'Ventana Plan Anticipado', type: 'select', options: SITE13_VENTANAS },
  { name: 'Restricción / Bloqueo', type: 'text' },
  { name: 'Avance %', type: 'number' },
];

const SITE14_TIPOS = [
  'Compuerta',
  'Control de Calidad en Proceso',
  'Lista de Repasos',
  'Prueba Integral P18',
];
const SITE14_ETAPAS = ['E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8', 'M6 P18'];
const SITE14_SUBSISTEMAS = ['SUB-01', 'SUB-02', 'SUB-03', 'SUB-04', 'SUB-05'];

const SITE14_DEFAULT_PROPS: LabelDefaultPropSpec[] = [
  { name: 'Código', type: 'text' },
  { name: 'Tipo Control', type: 'select', options: SITE14_TIPOS },
  { name: 'Sector / Ambiente', type: 'text' },
  { name: 'Etapa', type: 'select', options: SITE14_ETAPAS },
  { name: 'Subsistema', type: 'select', options: SITE14_SUBSISTEMAS },
  { name: 'Gremio', type: 'text' },
  { name: 'En poder de', type: 'user' },
  { name: 'URL Evidencia', type: 'url' },
];

const SITE15_TIPOS = [
  'Parte Diario',
  'Obrador / Logística E1',
  'Inspección Seguridad EPP',
  'Demora / Incidente',
  'Visita / Inspección',
];
const SITE15_DEFAULT_PROPS: LabelDefaultPropSpec[] = [
  { name: 'Tipo Registro', type: 'select', options: SITE15_TIPOS },
  { name: 'Clima / Temp. °C', type: 'text' },
  { name: 'Dotación', type: 'number' },
  { name: 'Horas Trabajadas', type: 'number' },
  { name: 'Gremios Presentes', type: 'text' },
  { name: 'EPP y Seguridad OK', type: 'checkbox' },
  { name: 'URL Evidencia', type: 'url' },
];

const SITE16_TIPOS = [
  'Consulta Técnica',
  'Muestra / Ficha',
  'Plano de Taller',
];
const SITE16_ETAPAS = [
  'E2–E3 Estructura',
  'E5 Envolvente / DVH',
  'E6 Instalaciones',
  'E7–E8 Terminaciones',
];
const SITE16_DEFAULT_PROPS: LabelDefaultPropSpec[] = [
  { name: 'N° Ref', type: 'text' },
  { name: 'Tipo', type: 'select', options: SITE16_TIPOS },
  { name: 'Etapa / Rubro', type: 'select', options: SITE16_ETAPAS },
  { name: 'Solicitante', type: 'user' },
  { name: 'En poder de', type: 'user' },
  { name: 'Impacto Plazo', type: 'checkbox' },
  { name: 'Impacto Costo', type: 'checkbox' },
  { name: 'URL Documentación', type: 'url' },
];

function buildGatesProcessObject(id: string, x: number, y: number, width: number, height: number) {
  return {
    id,
    type: 'process' as const,
    x,
    y,
    width,
    height,
    title: 'Cadena de 3 Compuertas + 1er Encendido Losa',
    processNodes: [
      { id: 'g1', label: 'Fase Ext. E1–E5.2a', shape: 'start' as const, x: 24, y: 85 },
      { id: 'g2', label: 'HITO E5-A Estanqueidad', shape: 'decision' as const, x: 230, y: 85 },
      { id: 'g3', label: 'E5.2b+E5.3 → HITO E5-B', shape: 'decision' as const, x: 470, y: 24 },
      { id: 'g4', label: 'E6.2+Vapor → HERMETICIDAD', shape: 'decision' as const, x: 470, y: 145 },
      { id: 'g5', label: 'E7 + 1er Encendido Losa', shape: 'process' as const, x: 760, y: 85 },
      { id: 'g6', label: 'E8 Terminaciones + P18', shape: 'end' as const, x: 1020, y: 85 },
    ],
    processEdges: [
      { id: 'ge1', fromId: 'g1', toId: 'g2' },
      { id: 'ge2', fromId: 'g2', toId: 'g3', label: 'Exterior' },
      { id: 'ge3', fromId: 'g2', toId: 'g4', label: 'Interior' },
      { id: 'ge4', fromId: 'g3', toId: 'g5' },
      { id: 'ge5', fromId: 'g4', toId: 'g5' },
      { id: 'ge6', fromId: 'g5', toId: 'g6' },
    ],
  };
}

export const CONSTRUCTION_PRINCIPAL_TEMPLATES: TemplateDefinition[] = [
  // --------------------------------------------------------------------------
  // #13 site-master-schedule
  // --------------------------------------------------------------------------
  {
    id: 'site-master-schedule',
    title: 'Plan de Obra por Etapas, Compuertas y Plan Anticipado (E1–E8)',
    description:
      'Planifica las 8 etapas de obra, sub-fases (E4.1/E4.2, E5.1–E5.3, E6.1–E6.3), 3 compuertas bioclimáticas, 1er encendido de losa y restricciones de la Planificación Anticipada semanal.',
    tier: 'principal',
    profile: 'hybrid',
    category: 'construction-site',
    includes: ['gantt', 'table', 'kanban', 'shape', 'connector'],
    preview: {
      defaultView: 'gantt',
      defaultMode: 'vistas',
      sampleCardCount: 8,
      skeletonCardCount: 2,
      keyProperties: [
        'Etapa',
        'Sub-fase',
        'Subsistema',
        'Gremio',
        'Compuerta',
        'Ventana Plan Anticipado',
        'Restricción / Bloqueo',
        'Avance %',
      ],
      lienzoHighlights: [
        'Gantt maestro E1–E8',
        'Tablero de Plan Anticipado (con Plan Maestro)',
        'Tabla viva de etapas y restricciones',
        'Calendario vivo de hitos',
        'Diagrama Cadena de 3 Compuertas',
      ],
      laneTag: 'hibrida',
    },
    buildObjects: () =>
      withDunePalette({
        objects: [buildGatesProcessObject('s13-fb-proc', 60, 60, 1260, 260)],
        connectors: [],
      }),
    buildHilo: (mode, now = Date.now()) => {
      const cardLabels = [
        makeLabel('lbl-s13-1', 'Semana 1 (En curso)', DUNE_COLORS.terracotta, SITE13_DEFAULT_PROPS),
        makeLabel('lbl-s13-2', 'Semana 2', DUNE_COLORS.ochre, SITE13_DEFAULT_PROPS),
        makeLabel('lbl-s13-3', 'Semana 3', DUNE_COLORS.blue, SITE13_DEFAULT_PROPS),
        makeLabel('lbl-s13-4', 'Plan Maestro', DUNE_COLORS.darkSand, SITE13_DEFAULT_PROPS),
        makeLabel('lbl-s13-5', 'Compuerta Crítica', DUNE_COLORS.clay, SITE13_DEFAULT_PROPS),
      ];

      const makeS13Props = (
        prefix: string,
        etapa: string,
        subfase: string,
        sub: string,
        gremio: string,
        compuerta: string,
        ventana: string,
        restriccion: string,
        avance: number
      ) => [
        makeProp(`${prefix}-1`, 'Etapa', 'select', etapa, SITE13_ETAPAS),
        makeProp(`${prefix}-2`, 'Sub-fase', 'text', subfase),
        makeProp(`${prefix}-3`, 'Subsistema', 'select', sub, SITE13_SUBSISTEMAS),
        makeProp(`${prefix}-4`, 'Gremio', 'text', gremio),
        makeProp(`${prefix}-5`, 'Compuerta', 'select', compuerta, SITE13_COMPUERTAS),
        makeProp(`${prefix}-6`, 'Ventana Plan Anticipado', 'select', ventana, SITE13_VENTANAS),
        makeProp(`${prefix}-7`, 'Restricción / Bloqueo', 'text', restriccion),
        makeProp(`${prefix}-8`, 'Avance %', 'number', avance),
      ];

      const nodes =
        mode === 'skeleton'
          ? [
              makeCard({
                id: 's13-s1',
                title: 'Fase Exterior — Cierre de Envolvente (Hito E5-A)',
                notes: 'Completar estructura, cubierta y aberturas para habilitar interior protegido.',
                label: 'Compuerta Crítica',
                status: 'Backlog',
                priority: 'High',
                x: 120,
                y: 160,
                startDelta: 0,
                dueDelta: 30,
                now,
                properties: makeS13Props(
                  's13-s1',
                  'E5',
                  'E5.1–E5.2a',
                  'SUB-02',
                  '',
                  'Hito E5-A Estanqueidad',
                  'Semana 1',
                  '',
                  0
                ),
              }),
              makeCard({
                id: 's13-s2',
                title: 'Fase Interior — Terminaciones y Entrega (E7–E8)',
                notes: 'Terminaciones húmedas, secas y pruebas integrales de cierre.',
                label: 'Plan Maestro',
                status: 'Backlog',
                priority: 'Medium',
                x: 460,
                y: 160,
                startDelta: 31,
                dueDelta: 75,
                now,
                properties: makeS13Props(
                  's13-s2',
                  'E8',
                  'E8+E6.3',
                  'SUB-05',
                  '',
                  'Ninguna',
                  'Plan Maestro',
                  '',
                  0
                ),
              }),
            ]
          : [
              makeCard({
                id: 's13-1',
                title: 'E1 Obrador, Replanteo y Calentadores Móviles',
                notes: 'Instalación de sitio, cerco y tablero eléctrico provisorio.',
                label: 'Plan Maestro',
                status: 'Done',
                priority: 'High',
                x: 60,
                y: 215,
                startDelta: -30,
                dueDelta: -20,
                now,
                properties: makeS13Props(
                  's13-1',
                  'E1',
                  'E1',
                  'Costo Indirecto',
                  'Logística Austral',
                  'Ninguna',
                  'Plan Maestro',
                  '',
                  100
                ),
              }),
              makeCard({
                id: 's13-2',
                title: 'E2 Suelos, Platea HºAº + Aislación + E6.1',
                notes: 'Excavación, sub-base, pases sanitarios bajo platea y hormigonado.',
                label: 'Plan Maestro',
                status: 'Done',
                priority: 'High',
                x: 380,
                y: 215,
                startDelta: -19,
                dueDelta: -5,
                now,
                properties: makeS13Props(
                  's13-2',
                  'E2',
                  'E2+E6.1',
                  'SUB-01',
                  'Constructora Sur',
                  'Ninguna',
                  'Plan Maestro',
                  '',
                  100
                ),
              }),
              makeCard({
                id: 's13-3',
                title: 'E3 Estructura Elevada + E4.1 Mampostería Exterior',
                notes: 'En curso de ejecución; respetar tiempos de curado antes de carga de cubierta.',
                label: 'Semana 1 (En curso)',
                status: 'In Progress',
                priority: 'High',
                x: 700,
                y: 215,
                startDelta: -4,
                dueDelta: 14,
                now,
                properties: makeS13Props(
                  's13-3',
                  'E3',
                  'E3 / E4.1',
                  'SUB-01',
                  'Constructora Sur',
                  'Ninguna',
                  'Semana 1',
                  'Curado losa 7 días',
                  65
                ),
              }),
              makeCard({
                id: 's13-4',
                title: 'E5.1 Cubierta/Faldón + E5.2a Carpinterías DVH → HITO E5-A',
                notes: 'Compuerta de estanqueidad exterior que libera el trabajo simultáneo en interior.',
                label: 'Compuerta Crítica',
                status: 'Backlog',
                priority: 'High',
                x: 1020,
                y: 215,
                startDelta: 15,
                dueDelta: 32,
                now,
                properties: makeS13Props(
                  's13-4',
                  'E5',
                  'E5.1–E5.2a',
                  'SUB-02',
                  'Techista / Aberturas',
                  'Hito E5-A Estanqueidad',
                  'Semana 3',
                  'Confirmar flete aberturas',
                  0
                ),
              }),
              makeCard({
                id: 's13-5',
                title: 'E5.2b EIFS + E5.3 Piel Exterior → HITO E5-B (Paralelo)',
                notes: 'Aislación térmica continua exterior y terminación de fachada en paralelo al interior.',
                label: 'Compuerta Crítica',
                status: 'Backlog',
                priority: 'High',
                x: 1340,
                y: 60,
                startDelta: 33,
                dueDelta: 58,
                now,
                properties: makeS13Props(
                  's13-5',
                  'E5',
                  'E5.2b–E5.3',
                  'SUB-02',
                  'Gremio EIFS',
                  'Hito E5-B Cierre Térmico',
                  'Plan Maestro',
                  'Requiere Hito E5-A',
                  0
                ),
              }),
              makeCard({
                id: 's13-6',
                title: 'E4.2 Mamp. Interior + E6.2 Brutas/PEX + Barrera Vapor → HERMETICIDAD',
                notes: 'Instalaciones interiores y continuidad de barrera de vapor verificada.',
                label: 'Compuerta Crítica',
                status: 'Backlog',
                priority: 'High',
                x: 1340,
                y: 370,
                startDelta: 33,
                dueDelta: 55,
                now,
                properties: makeS13Props(
                  's13-6',
                  'E6',
                  'E4.2+E6.2',
                  'SUB-04',
                  'TermoSur / Eléctrica',
                  'Hito Hermeticidad',
                  'Plan Maestro',
                  'Requiere Hito E5-A',
                  0
                ),
              }),
              makeCard({
                id: 's13-7',
                title: 'E7 Terminaciones Húmedas + 1er Encendido Controlado Losa',
                notes: 'Carpetas, revoques húmedos y rampa térmica gradual de encendido.',
                label: 'Compuerta Crítica',
                status: 'Backlog',
                priority: 'High',
                x: 1660,
                y: 215,
                startDelta: 59,
                dueDelta: 78,
                now,
                properties: makeS13Props(
                  's13-7',
                  'E7',
                  'E7',
                  'SUB-03',
                  'Albañilería / TermoSur',
                  '1er Encendido Losa',
                  'Plan Maestro',
                  'Requiere fraguado carpeta + Hito E5-B',
                  0
                ),
              }),
              makeCard({
                id: 's13-8',
                title: 'E8 Terminaciones Secas, Zócalos, Mobiliario + E6.3 y P18',
                notes: 'Colocación de pisos, pintura, mobiliario fijo y pruebas integrales.',
                label: 'Plan Maestro',
                status: 'Backlog',
                priority: 'Medium',
                x: 1980,
                y: 215,
                startDelta: 79,
                dueDelta: 105,
                now,
                properties: makeS13Props(
                  's13-8',
                  'E8',
                  'E8+E6.3',
                  'SUB-05',
                  'Terminaciones / Drywall',
                  'Ninguna',
                  'Plan Maestro',
                  '',
                  0
                ),
              }),
            ];

      const edges =
        mode === 'skeleton'
          ? [makeEdge('s13-se1', 's13-s1', 's13-s2')]
          : [
              makeEdge('s13-e1', 's13-1', 's13-2'),
              makeEdge('s13-e2', 's13-2', 's13-3'),
              makeEdge('s13-e3', 's13-3', 's13-4'),
              makeEdge('s13-e4', 's13-4', 's13-5', { label: 'Exterior' }),
              makeEdge('s13-e5', 's13-4', 's13-6', { label: 'Interior' }),
              makeEdge('s13-e6', 's13-5', 's13-7'),
              makeEdge('s13-e7', 's13-6', 's13-7'),
              makeEdge('s13-e8', 's13-7', 's13-8'),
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
              id: 's13-gantt',
              viewKind: 'gantt',
              x: 60,
              y: 60,
              width: 780,
              height: 350,
              title: 'Cronograma Maestro de Obra (E1–E8)',
            }),
            makeLiveBlock({
              id: 's13-kanban',
              viewKind: 'kanban',
              groupBy: 'label',
              columnOrder: [
                'Semana 1 (En curso)',
                'Semana 2',
                'Semana 3',
                'Compuerta Crítica',
                'Plan Maestro',
              ],
              x: 880,
              y: 60,
              width: 480,
              height: 350,
              title: 'Tablero de Plan Anticipado',
            }),
            makeLiveBlock({
              id: 's13-table',
              viewKind: 'table',
              x: 60,
              y: 440,
              width: 780,
              height: 310,
              title: 'Tabla Detallada de Etapas, Sub-fases y Restricciones',
              visibleColumns: [
                'Etapa',
                'Sub-fase',
                'Compuerta',
                'Restricción / Bloqueo',
                'Avance %',
              ],
            }),
            makeLiveBlock({
              id: 's13-calendar',
              viewKind: 'calendar',
              x: 880,
              y: 440,
              width: 480,
              height: 310,
              title: 'Calendario Vivo — Agenda de Hitos y Compuertas',
            }),
            buildGatesProcessObject('s13-process', 60, 780, 1300, 250),
          ],
          connectors: [],
        }),
      };
    },
  },

  // --------------------------------------------------------------------------
  // #14 site-qaqc-punchlist
  // --------------------------------------------------------------------------
  {
    id: 'site-qaqc-punchlist',
    title: 'Control de Calidad de Campo, Compuertas y Lista de Repasos',
    description:
      'Verifica compuertas bioclimáticas, checklists de control de calidad en campo, incidencias con ciclo de reproceso y lista de detalles de cierre con evidencia fotográfica y plano de sectores.',
    tier: 'principal',
    profile: 'hybrid',
    category: 'construction-site',
    includes: ['kanban', 'table', 'frame'],
    preview: {
      defaultView: 'kanban',
      defaultMode: 'vistas',
      sampleCardCount: 6,
      skeletonCardCount: 2,
      keyProperties: [
        'Código',
        'Tipo Control',
        'Sector / Ambiente',
        'Etapa',
        'Subsistema',
        'Gremio',
        'En poder de',
        'URL Evidencia',
      ],
      lienzoHighlights: [
        'Tablero de Control de Calidad con reproceso',
        'Gráfico de controles por etapa',
        'Plano de sectores para pines de Lista de Repasos',
        'Galería de evidencias foto/PDF',
      ],
      laneTag: 'hibrida',
    },
    buildObjects: () =>
      withDunePalette({
        objects: [
          ...makeFrameWithStickies(
            { x: 60, y: 60, width: 600, height: 260 },
            2,
            'Plano de Sectores para Pines de Lista de Repasos',
            [
              'Paso 1: Soltá aquí una imagen del plano de planta.',
              'Paso 2: Usá la herramienta Comentario/Pin para marcar cada detalle en sitio.',
            ],
            's14-fb'
          ),
          makeStaticKanbanObject(
            's14-fb-kanban',
            'Flujo de Control de Calidad',
            [
              'En Ejecución',
              'Control de Calidad',
              'Observado / Reproceso',
              'Aprobado Técnico',
              'Certificado',
            ],
            [
              ['Barrera de vapor'],
              ['Compuerta Hito E5-A'],
              ['Sellado pase techo'],
              ['Prueba presión PEX'],
              ['Platea verificada'],
            ],
            { x: 60, y: 350, width: 920, height: 340 }
          ),
        ],
        connectors: [],
      }),
    buildHilo: (mode, now = Date.now()) => {
      const cardLabels = [
        makeLabel('lbl-s14-1', 'En Ejecución', DUNE_COLORS.blue, SITE14_DEFAULT_PROPS),
        makeLabel('lbl-s14-2', 'Control de Calidad', DUNE_COLORS.ochre, SITE14_DEFAULT_PROPS),
        makeLabel('lbl-s14-3', 'Observado / Reproceso', DUNE_COLORS.clay, SITE14_DEFAULT_PROPS),
        makeLabel('lbl-s14-4', 'Aprobado Técnico', DUNE_COLORS.teal, SITE14_DEFAULT_PROPS),
        makeLabel('lbl-s14-5', 'Certificado', DUNE_COLORS.sage, SITE14_DEFAULT_PROPS),
      ];

      const makeS14Props = (
        prefix: string,
        codigo: string,
        tipo: string,
        sector: string,
        etapa: string,
        sub: string,
        gremio: string,
        enPoderDe: string,
        url: string
      ) => [
        makeProp(`${prefix}-1`, 'Código', 'text', codigo),
        makeProp(`${prefix}-2`, 'Tipo Control', 'select', tipo, SITE14_TIPOS),
        makeProp(`${prefix}-3`, 'Sector / Ambiente', 'text', sector),
        makeProp(`${prefix}-4`, 'Etapa', 'select', etapa, SITE14_ETAPAS),
        makeProp(`${prefix}-5`, 'Subsistema', 'select', sub, SITE14_SUBSISTEMAS),
        makeProp(`${prefix}-6`, 'Gremio', 'text', gremio),
        makeProp(`${prefix}-7`, 'En poder de', 'user', enPoderDe),
        makeProp(`${prefix}-8`, 'URL Evidencia', 'url', url),
      ];

      const nodes =
        mode === 'skeleton'
          ? [
              makeCard({
                id: 's14-s1',
                title: 'Inspección de compuerta / hito de calidad',
                notes: 'Completar checklist de verificación y adjuntar foto o acta firmada.',
                label: 'Control de Calidad',
                status: 'Backlog',
                priority: 'High',
                x: 120,
                y: 140,
                startDelta: 0,
                dueDelta: 5,
                now,
                properties: makeS14Props(
                  's14-s1',
                  'SUB02-E05-VEN-01',
                  'Compuerta',
                  '',
                  'E5',
                  'SUB-02',
                  '',
                  '@GestorCampo',
                  ''
                ),
                checklist: [
                  { text: 'Verificación visual en campo', done: false },
                  { text: 'Registro fotográfico cargado', done: false },
                  { text: 'Aprobación técnica Maker-Checker', done: false },
                ],
              }),
              makeCard({
                id: 's14-s2',
                title: 'Detalle de cierre (Lista de Repasos)',
                notes: 'Describir observación y gremio responsable de subsanar.',
                label: 'Observado / Reproceso',
                status: 'Backlog',
                priority: 'Medium',
                x: 420,
                y: 140,
                startDelta: 0,
                dueDelta: 7,
                now,
                properties: makeS14Props(
                  's14-s2',
                  'SUB05-E08-ZOC-01',
                  'Lista de Repasos',
                  '',
                  'E8',
                  'SUB-05',
                  '',
                  '@Gremio',
                  ''
                ),
              }),
            ]
          : [
              makeCard({
                id: 's14-1',
                title: 'Verificación Compuerta Hito E5-A (Estanqueidad)',
                notes: 'Revisión perimetral previa a habilitar trabajos interiores.',
                label: 'Control de Calidad',
                status: 'In Progress',
                priority: 'High',
                x: 80,
                y: 215,
                startDelta: -1,
                dueDelta: 3,
                now,
                properties: makeS14Props(
                  's14-1',
                  'SUB02-E05-VEN-01',
                  'Compuerta',
                  'Perímetro Exterior',
                  'E5',
                  'SUB-02',
                  'Techista / Aberturas',
                  '@GestorCampo',
                  'https://drive.ejemplo/qaqc-e5a.pdf'
                ),
                checklist: [
                  { text: 'Cubierta aislada y zinguería completa', done: true },
                  { text: 'Carpinterías DVH colocadas y aplomadas', done: true },
                  { text: 'Sellado perimetral hermético', done: false },
                  { text: 'Barrera de viento continua', done: false },
                ],
              }),
              makeCard({
                id: 's14-2',
                title: 'Continuidad barrera de vapor post-E6.2 (Hermeticidad)',
                notes: 'Inspección de solapes y cintas en pases de instalaciones.',
                label: 'En Ejecución',
                status: 'In Progress',
                priority: 'High',
                x: 400,
                y: 60,
                startDelta: 0,
                dueDelta: 8,
                now,
                properties: makeS14Props(
                  's14-2',
                  'SUB02-E05-BVA-01',
                  'Compuerta',
                  'Muros secos y cielorraso',
                  'E5',
                  'SUB-02',
                  'Drywall / Aislaciones',
                  '@GestorCampo',
                  ''
                ),
              }),
              makeCard({
                id: 's14-3',
                title: 'Sellado deficiente en pase de ventilación techo',
                notes: 'Observado con ingreso puntual de humedad; devuelto a gremio para reproceso.',
                label: 'Observado / Reproceso',
                status: 'In Progress',
                priority: 'High',
                x: 400,
                y: 370,
                startDelta: -2,
                dueDelta: 2,
                now,
                properties: makeS14Props(
                  's14-3',
                  'SUB02-E05-CUB-01',
                  'Control de Calidad en Proceso',
                  'Cubierta Sector O',
                  'E5',
                  'SUB-02',
                  'Techista',
                  '@Gremio',
                  'https://drive.ejemplo/obs-pase-techo.pdf'
                ),
              }),
              makeCard({
                id: 's14-4',
                title: 'Prueba de presión hidráulica circuitos PEX (E6.2)',
                notes: 'Habilita colado de carpeta E7 con respaldo fotográfico.',
                label: 'Aprobado Técnico',
                status: 'Done',
                priority: 'High',
                x: 720,
                y: 215,
                startDelta: -5,
                dueDelta: -2,
                now,
                properties: makeS14Props(
                  's14-4',
                  'SUB04-E06-PEX-01',
                  'Control de Calidad en Proceso',
                  'Planta Baja',
                  'E6',
                  'SUB-04',
                  'TermoSur',
                  '@DirectorObra',
                  'https://drive.ejemplo/acta-pex-6bar.pdf'
                ),
                checklist: [
                  { text: '6 bar durante 24 hs sin caída', done: true },
                  { text: 'Foto de manómetro archivada', done: true },
                  { text: 'Habilita carpeta E7', done: true },
                ],
              }),
              makeCard({
                id: 's14-5',
                title: 'Retoque de encuentro zócalo y pintura hall',
                notes: 'Detalle cosmético registrado en recorrida de terminaciones.',
                label: 'Observado / Reproceso',
                status: 'Backlog',
                priority: 'Medium',
                x: 1040,
                y: 215,
                startDelta: 1,
                dueDelta: 6,
                now,
                properties: makeS14Props(
                  's14-5',
                  'SUB05-E08-ZOC-01',
                  'Lista de Repasos',
                  'Hall Acceso',
                  'E8',
                  'SUB-05',
                  'Pintura / Drywall',
                  '@Gremio',
                  ''
                ),
              }),
              makeCard({
                id: 's14-6',
                title: 'Protocolo pruebas simultáneas de recepción (P18)',
                notes: 'Ensayo integral previo a recepción provisoria con comitente.',
                label: 'En Ejecución',
                status: 'Backlog',
                priority: 'High',
                x: 1360,
                y: 215,
                startDelta: 12,
                dueDelta: 20,
                now,
                properties: makeS14Props(
                  's14-6',
                  'SUB04-E08-P18-01',
                  'Prueba Integral P18',
                  'General',
                  'M6 P18',
                  'SUB-04',
                  'Instalaciones',
                  '@DirectorObra',
                  ''
                ),
                checklist: [
                  { text: 'Presión sanitaria y desagües', done: false },
                  { text: 'Hermeticidad gas', done: false },
                  { text: 'Eléctrica bajo carga y disyuntores', done: false },
                  { text: 'Losa radiante en régimen', done: false },
                ],
              }),
            ];

      const edges =
        mode === 'skeleton'
          ? [makeEdge('s14-se1', 's14-s1', 's14-s2', { label: 'Cierre' })]
          : [
              makeEdge('s14-e1', 's14-1', 's14-2', { label: 'E5' }),
              makeEdge('s14-e2', 's14-1', 's14-3', { label: 'Reproceso' }),
              makeEdge('s14-e3', 's14-2', 's14-4', { label: 'E6' }),
              makeEdge('s14-e4', 's14-3', 's14-4', { label: 'Subsanado' }),
              makeEdge('s14-e5', 's14-4', 's14-5', { label: 'E8' }),
              makeEdge('s14-e6', 's14-5', 's14-6', { label: 'Recepción P18' }),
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
              id: 's14-kanban',
              viewKind: 'kanban',
              groupBy: 'label',
              columnOrder: [
                'En Ejecución',
                'Control de Calidad',
                'Observado / Reproceso',
                'Aprobado Técnico',
                'Certificado',
              ],
              x: 60,
              y: 60,
              width: 860,
              height: 370,
              title: 'Flujo de Control de Calidad con Ciclo de Reproceso',
            }),
            makeBoundChart({
              id: 's14-chart',
              chartKind: 'bar',
              mode: 'by-label',
              x: 960,
              y: 60,
              width: 340,
              height: 250,
              title: 'Controles e Incidencias por Etapa',
            }),
            ...makeFrameWithStickies(
              { x: 60, y: 460, width: 600, height: 310 },
              2,
              'Plano de Sectores para Pines de Lista de Repasos',
              [
                '1. Insertá o arrastrá aquí la imagen del plano de planta.',
                '2. Usá Comentario / Pin sobre el plano para ubicar cada detalle observado.',
              ],
              's14-plan'
            ),
            makeLiveBlock({
              id: 's14-gallery',
              viewKind: 'gallery',
              x: 700,
              y: 460,
              width: 600,
              height: 310,
              title: 'Galería de Evidencias y Actas de Control de Calidad (Foto / PDF)',
            }),
          ],
          connectors: [],
        }),
      };
    },
  },

  // --------------------------------------------------------------------------
  // #15 site-daily-log-logistics
  // --------------------------------------------------------------------------
  {
    id: 'site-daily-log-logistics',
    title: 'Diario de Obra, Obrador y Seguridad en Sitio (E1)',
    description:
      'Registra partes diarios de obra (clima, dotación, horas, tareas, demoras e incidentes), logística de obrador y verificaciones de seguridad EPP con calendario histórico.',
    tier: 'principal',
    profile: 'hybrid',
    category: 'construction-site',
    includes: ['table', 'frame', 'sticky'],
    preview: {
      defaultView: 'table',
      defaultMode: 'vistas',
      sampleCardCount: 5,
      skeletonCardCount: 2,
      keyProperties: [
        'Tipo Registro',
        'Clima / Temp. °C',
        'Dotación',
        'Horas Trabajadas',
        'Gremios Presentes',
        'EPP y Seguridad OK',
        'URL Evidencia',
      ],
      lienzoHighlights: [
        'Tabla viva de partes diarios',
        'Calendario de partes y clima',
        'Zonificación de Obrador y Accesos (E1)',
        'Registro fotográfico diario (Foto/PDF)',
      ],
      laneTag: 'hibrida',
    },
    buildObjects: () =>
      withDunePalette({
        objects: [
          ...makeFrameWithStickies(
            { x: 60, y: 60, width: 620, height: 300 },
            2,
            'Zonificación de Obrador y Accesos (E1)',
            [
              'Acceso Camiones / Descarga',
              'Acopio Seco Cubierto',
              'Obrador / Baño / Tablero Eléctrico',
              'Zona de Seguridad / Punto de Encuentro',
            ],
            's15-fb-obr'
          ),
          makeStickyNote(
            's15-fb-epp',
            720,
            60,
            320,
            200,
            'Checklist Seguridad EPP:\n• Casco y calzado de seguridad\n• Arnés en altura > 2 m\n• Tablero con disyuntor diferencial\n• Matafuego y botiquín vigentes'
          ),
        ],
        connectors: [],
      }),
    buildHilo: (mode, now = Date.now()) => {
      const cardLabels = [
        makeLabel('lbl-s15-1', 'Parte Diario', DUNE_COLORS.blue, SITE15_DEFAULT_PROPS),
        makeLabel('lbl-s15-2', 'Logística Obrador (E1)', DUNE_COLORS.ochre, SITE15_DEFAULT_PROPS),
        makeLabel('lbl-s15-3', 'Seguridad / EPP', DUNE_COLORS.teal, SITE15_DEFAULT_PROPS),
        makeLabel('lbl-s15-4', 'Demora / Clima', DUNE_COLORS.clay, SITE15_DEFAULT_PROPS),
      ];

      const makeS15Props = (
        prefix: string,
        tipo: string,
        clima: string,
        dotacion: number,
        horas: number,
        gremios: string,
        eppOk: boolean,
        url: string
      ) => [
        makeProp(`${prefix}-1`, 'Tipo Registro', 'select', tipo, SITE15_TIPOS),
        makeProp(`${prefix}-2`, 'Clima / Temp. °C', 'text', clima),
        makeProp(`${prefix}-3`, 'Dotación', 'number', dotacion),
        makeProp(`${prefix}-4`, 'Horas Trabajadas', 'number', horas),
        makeProp(`${prefix}-5`, 'Gremios Presentes', 'text', gremios),
        makeProp(`${prefix}-6`, 'EPP y Seguridad OK', 'checkbox', eppOk),
        makeProp(`${prefix}-7`, 'URL Evidencia', 'url', url),
      ];

      const nodes =
        mode === 'skeleton'
          ? [
              makeCard({
                id: 's15-s1',
                title: 'Parte Diario #01 — Registro de jornada',
                notes: 'Completar clima, dotación, tareas ejecutadas e incidencias.',
                label: 'Parte Diario',
                status: 'Backlog',
                priority: 'Medium',
                x: 120,
                y: 140,
                startDelta: 0,
                dueDelta: 0,
                now,
                properties: makeS15Props('s15-s1', 'Parte Diario', '', 0, 0, '', true, ''),
              }),
              makeCard({
                id: 's15-s2',
                title: 'Checklist inicial de obrador y seguridad (E1)',
                notes: 'Validar condiciones mínimas de seguridad antes del inicio de tareas.',
                label: 'Logística Obrador (E1)',
                status: 'Backlog',
                priority: 'High',
                x: 420,
                y: 140,
                startDelta: 0,
                dueDelta: 2,
                now,
                properties: makeS15Props(
                  's15-s2',
                  'Obrador / Logística E1',
                  '',
                  0,
                  0,
                  '',
                  false,
                  ''
                ),
                checklist: [
                  { text: 'Cerco perimetral y cartel de obra', done: false },
                  { text: 'Tablero con disyuntor diferencial', done: false },
                  { text: 'Botiquín y matafuego vigentes', done: false },
                ],
              }),
            ]
          : [
              makeCard({
                id: 's15-1',
                title: 'Parte Diario #14 — Hormigonado vigas y verificación niveles',
                notes: 'Colado de 14 m³ H-25 sin novedades; probetas identificadas.',
                label: 'Parte Diario',
                status: 'Done',
                priority: 'High',
                x: 420,
                y: 180,
                startDelta: -3,
                dueDelta: -3,
                now,
                properties: makeS15Props(
                  's15-1',
                  'Parte Diario',
                  'Nublado 5 °C · Viento 20 km/h',
                  6,
                  48,
                  'Estructura (6)',
                  true,
                  'https://drive.ejemplo/parte-14.pdf'
                ),
              }),
              makeCard({
                id: 's15-2',
                title: 'Parte Diario #15 — Desencofrado parcial y tendido pases E6.1',
                notes: 'Verificación de pases de ventilación y desagües antes de mampostería.',
                label: 'Parte Diario',
                status: 'Done',
                priority: 'Medium',
                x: 760,
                y: 180,
                startDelta: -2,
                dueDelta: -2,
                now,
                properties: makeS15Props(
                  's15-2',
                  'Parte Diario',
                  'Sol 7 °C · Viento 15 km/h',
                  5,
                  40,
                  'Albañilería (3), Sanitario (2)',
                  true,
                  'https://drive.ejemplo/parte-15.pdf'
                ),
              }),
              makeCard({
                id: 's15-3',
                title: 'Jornada suspendida en altura por ráfagas > 85 km/h',
                notes: 'Solo acopio interior cubierto y orden de materiales por alerta meteorológica.',
                label: 'Demora / Clima',
                status: 'Done',
                priority: 'High',
                x: 1100,
                y: 180,
                startDelta: -1,
                dueDelta: -1,
                now,
                properties: makeS15Props(
                  's15-3',
                  'Demora / Incidente',
                  'Lluvia/viento 2 °C · Ráfagas 90 km/h',
                  2,
                  8,
                  'Guardia logística (2)',
                  true,
                  ''
                ),
              }),
              makeCard({
                id: 's15-4',
                title: 'Montaje obrador, cerco perimetral y calentadores móviles',
                notes: 'Logística base E1 operativa (Costo Indirecto sin SUB).',
                label: 'Logística Obrador (E1)',
                status: 'Done',
                priority: 'High',
                x: 80,
                y: 180,
                startDelta: -15,
                dueDelta: -15,
                now,
                properties: makeS15Props(
                  's15-4',
                  'Obrador / Logística E1',
                  'Nublado 4 °C',
                  4,
                  32,
                  'Logística (4)',
                  true,
                  ''
                ),
                checklist: [
                  { text: 'Cerco y cartel de obra instalados', done: true },
                  { text: 'Tablero eléctrico con disyuntor', done: true },
                  { text: 'Calentadores móviles de apoyo operativos', done: true },
                ],
              }),
              makeCard({
                id: 's15-5',
                title: 'Auditoría semanal EPP, botiquín y accesos',
                notes: 'Revisión periódica de higiene y seguridad en frente activo.',
                label: 'Seguridad / EPP',
                status: 'In Progress',
                priority: 'High',
                x: 1440,
                y: 180,
                startDelta: 0,
                dueDelta: 0,
                now,
                properties: makeS15Props(
                  's15-5',
                  'Inspección Seguridad EPP',
                  'Parcialmente nublado 6 °C',
                  5,
                  40,
                  'Albañilería (3), Eléctrica (2)',
                  true,
                  ''
                ),
                checklist: [
                  { text: 'Cascos y botas verificados', done: true },
                  { text: 'Matafuego vigente en obrador', done: true },
                  { text: 'Reforzar baranda en escalera provisoria', done: false },
                ],
              }),
            ];

      const edges =
        mode === 'skeleton'
          ? [makeEdge('s15-se1', 's15-s2', 's15-s1', { label: 'Inicio partes', strokeStyle: 'solid' })]
          : [
              makeEdge('s15-e1', 's15-4', 's15-1', { label: 'Obrador listo', strokeStyle: 'solid' }),
              makeEdge('s15-e2', 's15-1', 's15-2', { label: 'Jornada +1', strokeStyle: 'solid' }),
              makeEdge('s15-e3', 's15-2', 's15-3', { label: 'Alerta clima', strokeStyle: 'dashed' }),
              makeEdge('s15-e4', 's15-3', 's15-5', { label: 'Control EPP', strokeStyle: 'solid' }),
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
              id: 's15-table',
              viewKind: 'table',
              x: 60,
              y: 60,
              width: 720,
              height: 340,
              title: 'Bitácora Diaria de Obra y Seguridad',
              visibleColumns: [
                'Tipo Registro',
                'Clima / Temp. °C',
                'Dotación',
                'Horas Trabajadas',
                'EPP y Seguridad OK',
              ],
            }),
            makeLiveBlock({
              id: 's15-calendar',
              viewKind: 'calendar',
              x: 820,
              y: 60,
              width: 460,
              height: 340,
              title: 'Calendario de Partes Diarios y Eventos Climáticos',
            }),
            ...makeFrameWithStickies(
              { x: 60, y: 430, width: 620, height: 290 },
              2,
              'Zonificación de Obrador y Accesos (E1)',
              [
                'Acceso Camiones / Descarga',
                'Acopio Seco Cubierto',
                'Obrador / Baño / Tablero',
                'Zona de Seguridad / Punto de Encuentro',
              ],
              's15-obr'
            ),
            makeLiveBlock({
              id: 's15-gallery',
              viewKind: 'gallery',
              x: 720,
              y: 430,
              width: 560,
              height: 290,
              title: 'Registro Fotográfico Diario de Avance (Foto / PDF)',
            }),
          ],
          connectors: [],
        }),
      };
    },
  },

  // --------------------------------------------------------------------------
  // #16 site-rfi-submittals
  // --------------------------------------------------------------------------
  {
    id: 'site-rfi-submittals',
    title: 'Registro de Consultas Técnicas y Aprobación de Muestras',
    description:
      'Formaliza consultas técnicas de obra y aprobaciones de muestras y fichas de contratistas con trazabilidad de responsable actual, vencimiento e impacto.',
    tier: 'principal',
    profile: 'hybrid',
    category: 'construction-site',
    includes: ['table', 'kanban', 'sticky'],
    preview: {
      defaultView: 'table',
      defaultMode: 'vistas',
      sampleCardCount: 6,
      skeletonCardCount: 2,
      keyProperties: [
        'N° Ref',
        'Tipo',
        'Etapa / Rubro',
        'Solicitante',
        'En poder de',
        'Impacto Plazo',
        'Impacto Costo',
        'URL Documentación',
      ],
      lienzoHighlights: [
        'Tablero de revisión de Consultas y Muestras',
        'Gráfico de estado de Consultas y Muestras',
        'Galería de croquis y planos de taller (PDF)',
        'Calendario de respuestas límite',
      ],
      laneTag: 'estandar',
    },
    buildObjects: () =>
      withDunePalette({
        objects: [
          makeStaticKanbanObject(
            's16-fb-kanban',
            'Ciclo de Revisión de Consultas y Muestras',
            ['Borrador', 'Enviado / En Revisión', 'Revisar y Reenviar', 'Aprobado / Respondido'],
            [
              ['CT-003 Tablero PA'],
              ['CT-002 Encuentro babeta', 'MF-003 Muestra piedra'],
              ['MF-002 Plano taller DVH'],
              ['CT-001 Pase viga', 'MF-001 Ficha EPS'],
            ],
            { x: 60, y: 60, width: 840, height: 340 }
          ),
          makeStickyNote(
            's16-fb-sticky',
            940,
            60,
            320,
            160,
            'Regla de derivación:\nSi una Consulta Técnica marca Impacto Costo o Impacto Plazo por cambio de alcance, derivar formalmente al Hilo de Órdenes de Cambio.'
          ),
        ],
        connectors: [],
      }),
    buildHilo: (mode, now = Date.now()) => {
      const cardLabels = [
        makeLabel('lbl-s16-1', 'Borrador', DUNE_COLORS.darkSand, SITE16_DEFAULT_PROPS),
        makeLabel('lbl-s16-2', 'Enviado / En Revisión', DUNE_COLORS.ochre, SITE16_DEFAULT_PROPS),
        makeLabel('lbl-s16-3', 'Revisar y Reenviar', DUNE_COLORS.terracotta, SITE16_DEFAULT_PROPS),
        makeLabel('lbl-s16-4', 'Aprobado / Respondido', DUNE_COLORS.teal, SITE16_DEFAULT_PROPS),
      ];

      const makeS16Props = (
        prefix: string,
        ref: string,
        tipo: string,
        etapa: string,
        solicitante: string,
        enPoderDe: string,
        impPlazo: boolean,
        impCosto: boolean,
        url: string
      ) => [
        makeProp(`${prefix}-1`, 'N° Ref', 'text', ref),
        makeProp(`${prefix}-2`, 'Tipo', 'select', tipo, SITE16_TIPOS),
        makeProp(`${prefix}-3`, 'Etapa / Rubro', 'select', etapa, SITE16_ETAPAS),
        makeProp(`${prefix}-4`, 'Solicitante', 'user', solicitante),
        makeProp(`${prefix}-5`, 'En poder de', 'user', enPoderDe),
        makeProp(`${prefix}-6`, 'Impacto Plazo', 'checkbox', impPlazo),
        makeProp(`${prefix}-7`, 'Impacto Costo', 'checkbox', impCosto),
        makeProp(`${prefix}-8`, 'URL Documentación', 'url', url),
      ];

      const nodes =
        mode === 'skeleton'
          ? [
              makeCard({
                id: 's16-s1',
                title: 'CT-001 Consulta técnica de obra',
                notes: 'Detallar consulta, plano de referencia y fecha límite en vencimiento.',
                label: 'Enviado / En Revisión',
                status: 'Backlog',
                priority: 'High',
                x: 120,
                y: 140,
                startDelta: 0,
                dueDelta: 5,
                now,
                properties: makeS16Props(
                  's16-s1',
                  'CT-001',
                  'Consulta Técnica',
                  'E2–E3 Estructura',
                  '@GestorCampo',
                  '@Estudio',
                  false,
                  false,
                  ''
                ),
              }),
              makeCard({
                id: 's16-s2',
                title: 'MF-001 Presentación de muestra / ficha técnica',
                notes: 'Adjuntar ficha técnica o plano de taller del contratista.',
                label: 'Borrador',
                status: 'Backlog',
                priority: 'Medium',
                x: 420,
                y: 140,
                startDelta: 0,
                dueDelta: 7,
                now,
                properties: makeS16Props(
                  's16-s2',
                  'MF-001',
                  'Muestra / Ficha',
                  'E5 Envolvente / DVH',
                  '@Gremio',
                  '@Estudio',
                  false,
                  false,
                  ''
                ),
              }),
            ]
          : [
              makeCard({
                id: 's16-1',
                title: 'CT-001 Interferencia pase de ventilación con viga HºAº',
                notes: 'Resuelto desplazando pase 15 cm hacia eje interior sin afectar armadura.',
                label: 'Aprobado / Respondido',
                status: 'Done',
                priority: 'High',
                x: 80,
                y: 350,
                startDelta: -8,
                dueDelta: -4,
                now,
                properties: makeS16Props(
                  's16-1',
                  'CT-001',
                  'Consulta Técnica',
                  'E2–E3 Estructura',
                  '@GestorCampo',
                  '@Estudio',
                  false,
                  false,
                  'https://drive.ejemplo/ct-001.pdf'
                ),
              }),
              makeCard({
                id: 's16-2',
                title: 'CT-002 Detalle encuentro babeta zinguería con muro piedra',
                notes: 'Requiere detalle constructivo para garantizar estanqueidad antes de Hito E5-A.',
                label: 'Enviado / En Revisión',
                status: 'In Progress',
                priority: 'High',
                x: 420,
                y: 350,
                startDelta: -1,
                dueDelta: 3,
                now,
                properties: makeS16Props(
                  's16-2',
                  'CT-002',
                  'Consulta Técnica',
                  'E5 Envolvente / DVH',
                  '@GestorCampo',
                  '@Estudio',
                  true,
                  false,
                  ''
                ),
              }),
              makeCard({
                id: 's16-3',
                title: 'MF-001 Ficha técnica EPS 100mm 25 kg/m³ (EIFS)',
                notes: 'Aprobado por cumplir conductividad térmica exigida en P07.',
                label: 'Aprobado / Respondido',
                status: 'Done',
                priority: 'High',
                x: 420,
                y: 40,
                startDelta: -10,
                dueDelta: -5,
                now,
                properties: makeS16Props(
                  's16-3',
                  'MF-001',
                  'Muestra / Ficha',
                  'E5 Envolvente / DVH',
                  '@Proveedor',
                  '@Estudio',
                  false,
                  false,
                  'https://drive.ejemplo/mf-001-eps.pdf'
                ),
              }),
              makeCard({
                id: 's16-4',
                title: 'MF-002 Plano de taller carpinterías DVH-RPT (apertura)',
                notes: 'Corregir sentido de apertura en ventana cocina y reenviar para aprobación.',
                label: 'Revisar y Reenviar',
                status: 'In Progress',
                priority: 'High',
                x: 420,
                y: 660,
                startDelta: -3,
                dueDelta: 4,
                now,
                properties: makeS16Props(
                  's16-4',
                  'MF-002',
                  'Plano de Taller',
                  'E5 Envolvente / DVH',
                  '@GremioDVH',
                  '@GremioDVH',
                  true,
                  false,
                  'https://drive.ejemplo/mf-002-dvh.pdf'
                ),
              }),
              makeCard({
                id: 's16-5',
                title: 'MF-003 Muestra piedra natural revestimiento fachada',
                notes: 'Muestra física en obra esperando visto bueno de tonalidad.',
                label: 'Enviado / En Revisión',
                status: 'In Progress',
                priority: 'Medium',
                x: 1100,
                y: 350,
                startDelta: 0,
                dueDelta: 6,
                now,
                properties: makeS16Props(
                  's16-5',
                  'MF-003',
                  'Muestra / Ficha',
                  'E7–E8 Terminaciones',
                  '@GestorCampo',
                  '@Comitente',
                  false,
                  false,
                  ''
                ),
              }),
              makeCard({
                id: 's16-6',
                title: 'CT-003 Ubicación definitiva tablero seccional Planta Alta',
                notes: 'Coordinar con mobiliario empotrado de pasillo antes de picado.',
                label: 'Borrador',
                status: 'Backlog',
                priority: 'Medium',
                x: 760,
                y: 350,
                startDelta: 2,
                dueDelta: 9,
                now,
                properties: makeS16Props(
                  's16-6',
                  'CT-003',
                  'Consulta Técnica',
                  'E6 Instalaciones',
                  '@Electricista',
                  '@Estudio',
                  false,
                  false,
                  ''
                ),
              }),
            ];

      const edges =
        mode === 'skeleton'
          ? [makeEdge('s16-se1', 's16-s1', 's16-s2', { label: 'E5', strokeStyle: 'solid' })]
          : [
              makeEdge('s16-e1', 's16-1', 's16-3', { label: 'E5', strokeStyle: 'solid' }),
              makeEdge('s16-e2', 's16-1', 's16-2', { label: 'E5', strokeStyle: 'solid' }),
              makeEdge('s16-e3', 's16-1', 's16-4', { label: 'E5', strokeStyle: 'solid' }),
              makeEdge('s16-e4', 's16-2', 's16-6', { label: 'E6', strokeStyle: 'solid' }),
              makeEdge('s16-e5', 's16-4', 's16-6', { label: 'E6', strokeStyle: 'solid' }),
              makeEdge('s16-e6', 's16-6', 's16-5', { label: 'E7–E8', strokeStyle: 'solid' }),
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
              id: 's16-kanban',
              viewKind: 'kanban',
              groupBy: 'label',
              columnOrder: [
                'Borrador',
                'Enviado / En Revisión',
                'Revisar y Reenviar',
                'Aprobado / Respondido',
              ],
              x: 60,
              y: 60,
              width: 780,
              height: 350,
              title: 'Ciclo de Revisión de Consultas y Muestras',
            }),
            makeBoundChart({
              id: 's16-chart',
              chartKind: 'donut',
              mode: 'by-label',
              x: 880,
              y: 60,
              width: 340,
              height: 240,
              title: 'Estado de Consultas y Muestras',
            }),
            makeStickyNote(
              's16-sticky',
              880,
              320,
              340,
              140,
              'Regla de derivación:\nSi una Consulta Técnica marca Impacto Costo o Impacto Plazo por cambio de alcance, derivar formalmente al Hilo de Órdenes de Cambio.'
            ),
            makeLiveBlock({
              id: 's16-gallery',
              viewKind: 'gallery',
              x: 60,
              y: 440,
              width: 620,
              height: 300,
              title: 'Galería de Croquis, Muestras y Planos de Taller (PDF/Foto)',
            }),
            makeLiveBlock({
              id: 's16-calendar',
              viewKind: 'calendar',
              x: 720,
              y: 440,
              width: 500,
              height: 300,
              title: 'Calendario de Respuestas Límite',
            }),
          ],
          connectors: [],
        }),
      };
    },
  },
];
