import {
  addDaysIso,
  DEFAULT_CURRENCY_OPTIONS,
  DUNE_COLORS,
  makeBoundChart,
  makeCard,
  makeEdge,
  makeFlowShapes,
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
// PILAR 6 — LEGALES Y DOCUMENTACIÓN (#20–#21)
// ============================================================================

const LEG20_TRAMITES = [
  'Visado Municipal Formal (P06)',
  'Encomienda Colegio (P09)',
  'Permiso de Obra Definitivo (P10)',
  'Factibilidad Servicios',
  'Seguridad / Bomberos',
  'Certificado Final (P20)',
  'Habilitación General',
];
const LEG20_ORGANISMOS = [
  'Obras Privadas / Municipio',
  'Colegio Profesional',
  'Servicios (Agua/Gas/Luz)',
  'Bomberos / Seg. e Higiene',
  'Otro Ente',
];
const LEG20_DEFAULT_PROPS: LabelDefaultPropSpec[] = [
  { name: 'N° Expediente', type: 'text' },
  { name: 'Obra / Proyecto', type: 'text' },
  { name: 'Tipo Trámite', type: 'select', options: LEG20_TRAMITES },
  { name: 'Organismo', type: 'select', options: LEG20_ORGANISMOS },
  { name: 'En poder de', type: 'user' },
  { name: 'Fecha Presentación', type: 'date' },
  { name: 'Tasa / Arancel', type: 'number' },
  { name: 'Moneda', type: 'select', options: DEFAULT_CURRENCY_OPTIONS },
  { name: 'URL Documentación', type: 'url' },
];

const LEG21_TIPOS = [
  'Nota de Encargo (P03)',
  'Contrato Gremio (P14)',
  'Adenda de Cambio',
  'Orden de Servicio / Libro Obra',
  'Póliza / Garantía',
  'Contrato Comercial / NDA',
];
const LEG21_MODALIDADES = [
  'Modalidad A (Proyecto + DO)',
  'Modalidad B (Proyecto + DO + Admin.)',
  'General Empresa',
];
const LEG21_RIESGOS = ['Bajo', 'Medio', 'Alto', 'Crítico'];
const LEG21_DEFAULT_PROPS: LabelDefaultPropSpec[] = [
  { name: 'N° Documento', type: 'text' },
  { name: 'Tipo', type: 'select', options: LEG21_TIPOS },
  { name: 'Modalidad', type: 'select', options: LEG21_MODALIDADES },
  { name: 'Contraparte', type: 'text' },
  { name: 'Cláusula CAC', type: 'checkbox' },
  { name: 'Monto', type: 'number' },
  { name: 'Moneda', type: 'select', options: DEFAULT_CURRENCY_OPTIONS },
  { name: 'Fecha Efectiva', type: 'date' },
  { name: 'Riesgo', type: 'select', options: LEG21_RIESGOS },
  { name: 'En poder de', type: 'user' },
  { name: 'URL Documentación', type: 'url' },
];

export const LEGAL_PRINCIPAL_TEMPLATES: TemplateDefinition[] = [
  // --------------------------------------------------------------------------
  // #20 legal-permits-municipal
  // --------------------------------------------------------------------------
  {
    id: 'legal-permits-municipal',
    title: 'Expediente Municipal, Permisos y Organismos',
    description:
      'Rastrea visados, permisos de obra, encomiendas profesionales, factibilidades de servicios y habilitaciones por organismo, con vencimientos, tasas ($ARS/USD), checklists y galería de expedientes.',
    tier: 'principal',
    profile: 'hybrid',
    category: 'legal-docs',
    includes: ['table', 'kanban', 'shape', 'connector', 'sticky'],
    preview: {
      defaultView: 'table',
      defaultMode: 'vistas',
      sampleCardCount: 6,
      skeletonCardCount: 2,
      keyProperties: [
        'N° Expediente',
        'Obra / Proyecto',
        'Tipo Trámite',
        'Organismo',
        'En poder de',
        'Fecha Presentación',
        'Tasa / Arancel',
        'Moneda',
        'URL Documentación',
      ],
      lienzoHighlights: [
        'Tablero Kanban de trámites y obras',
        'Tabla viva de expedientes y vencimientos',
        'Flujo oficial (Visado → Colegio → Permiso → Final)',
        'Calendario de plazos oficiales',
        'Galería de planos visados y constancias (PDF)',
      ],
      laneTag: 'hibrida',
    },
    buildObjects: () => {
      const flow = makeFlowShapes(
        'l20-fb',
        ['1. Visado P06', '2. Colegio P09', '3. Permiso P10', '4. Final P20'],
        { x: 60, y: 60, width: 820, height: 90 }
      );
      return withDunePalette({
        objects: [
          ...flow.objects,
          makeStaticKanbanObject(
            'l20-fb-kanban',
            'Tablero de Trámites y Expedientes',
            [
              'En Preparación',
              'Presentado / En Trámite',
              'Observado por Organismo',
              'Aprobado / Concedido',
              'Por Vencer / Renovar',
            ],
            [
              ['Final P19–P20'],
              ['Permiso Obra P10'],
              ['Factibilidad Gas'],
              ['Visado P06', 'Encomienda P09'],
              ['—'],
            ],
            { x: 60, y: 185, width: 960, height: 340 }
          ),
        ],
        connectors: flow.connectors,
      });
    },
    buildHilo: (mode, now = Date.now()) => {
      const cardLabels = [
        makeLabel('lbl-l20-1', 'En Preparación', DUNE_COLORS.darkSand, LEG20_DEFAULT_PROPS),
        makeLabel('lbl-l20-2', 'Presentado / En Trámite', DUNE_COLORS.blue, LEG20_DEFAULT_PROPS),
        makeLabel(
          'lbl-l20-3',
          'Observado por Organismo',
          DUNE_COLORS.terracotta,
          LEG20_DEFAULT_PROPS
        ),
        makeLabel('lbl-l20-4', 'Aprobado / Concedido', DUNE_COLORS.teal, LEG20_DEFAULT_PROPS),
        makeLabel('lbl-l20-5', 'Por Vencer / Renovar', DUNE_COLORS.clay, LEG20_DEFAULT_PROPS),
      ];

      const makeL20Props = (
        prefix: string,
        exp: string,
        obra: string,
        tramite: string,
        organismo: string,
        enPoderDe: string,
        fechaPresDelta: number,
        tasa: number,
        moneda: string,
        url: string
      ) => [
        makeProp(`${prefix}-1`, 'N° Expediente', 'text', exp),
        makeProp(`${prefix}-2`, 'Obra / Proyecto', 'text', obra),
        makeProp(`${prefix}-3`, 'Tipo Trámite', 'select', tramite, LEG20_TRAMITES),
        makeProp(`${prefix}-4`, 'Organismo', 'select', organismo, LEG20_ORGANISMOS),
        makeProp(`${prefix}-5`, 'En poder de', 'user', enPoderDe),
        makeProp(`${prefix}-6`, 'Fecha Presentación', 'date', addDaysIso(now, fechaPresDelta)),
        makeProp(`${prefix}-7`, 'Tasa / Arancel', 'number', tasa),
        makeProp(`${prefix}-8`, 'Moneda', 'select', moneda, DEFAULT_CURRENCY_OPTIONS),
        makeProp(`${prefix}-9`, 'URL Documentación', 'url', url),
      ];

      const nodes =
        mode === 'skeleton'
          ? [
              makeCard({
                id: 'l20-s1',
                title: 'Trámite de visado / permiso principal',
                notes: 'Cargar número de expediente, fecha de presentación y plazo en vencimiento.',
                label: 'En Preparación',
                status: 'Backlog',
                priority: 'High',
                x: 120,
                y: 140,
                startDelta: 0,
                dueDelta: 20,
                now,
                properties: makeL20Props(
                  'l20-s1',
                  'EXP-001',
                  'Proyecto Principal',
                  'Permiso de Obra Definitivo (P10)',
                  'Obras Privadas / Municipio',
                  '@Estudio',
                  0,
                  0,
                  '$ARS',
                  ''
                ),
                checklist: [
                  { text: 'Plano municipal completo', done: false },
                  { text: 'Documentación dominial del lote', done: false },
                  { text: 'Constancia de tasa abonada', done: false },
                ],
              }),
              makeCard({
                id: 'l20-s2',
                title: 'Factibilidad / habilitación complementaria',
                notes: 'Seguimiento ante entes de servicios o colegio profesional.',
                label: 'En Preparación',
                status: 'Backlog',
                priority: 'Medium',
                x: 420,
                y: 140,
                startDelta: 0,
                dueDelta: 15,
                now,
                properties: makeL20Props(
                  'l20-s2',
                  'FACT-001',
                  'Proyecto Principal',
                  'Factibilidad Servicios',
                  'Servicios (Agua/Gas/Luz)',
                  '@Estudio',
                  0,
                  0,
                  '$ARS',
                  ''
                ),
              }),
            ]
          : [
              makeCard({
                id: 'l20-1',
                title: 'Visado Municipal Formal de Anteproyecto (P06)',
                notes: 'Aprobado sin observaciones de retiros ni indicadores urbanísticos.',
                label: 'Aprobado / Concedido',
                status: 'Done',
                priority: 'High',
                x: 80,
                y: 80,
                startDelta: -25,
                dueDelta: -12,
                now,
                properties: makeL20Props(
                  'l20-1',
                  'EXP-2026-1102',
                  'Casa Sur',
                  'Visado Municipal Formal (P06)',
                  'Obras Privadas / Municipio',
                  '@Estudio',
                  -25,
                  145000,
                  '$ARS',
                  'https://drive.ejemplo/visado-p06.pdf'
                ),
                checklist: [
                  { text: 'Retiros, FOS y FOT validados', done: true },
                  { text: 'Sello de Visado Formal recibido', done: true },
                ],
              }),
              makeCard({
                id: 'l20-2',
                title: 'Encomienda Profesional y Aportes (P09)',
                notes: 'Encomienda de proyecto y dirección visada por Colegio Profesional.',
                label: 'Aprobado / Concedido',
                status: 'Done',
                priority: 'High',
                x: 400,
                y: 80,
                startDelta: -15,
                dueDelta: -8,
                now,
                properties: makeL20Props(
                  'l20-2',
                  'ENC-2026-309',
                  'Casa Sur',
                  'Encomienda Colegio (P09)',
                  'Colegio Profesional',
                  '@Estudio',
                  -15,
                  420000,
                  '$ARS',
                  'https://drive.ejemplo/encomienda-p09.pdf'
                ),
              }),
              makeCard({
                id: 'l20-3',
                title: 'Expediente de Permiso de Obra Definitivo (P10)',
                notes: 'Ingresado en mesa de entradas; en paralelo se avanza P11–P13.',
                label: 'Presentado / En Trámite',
                status: 'In Progress',
                priority: 'High',
                x: 720,
                y: 220,
                startDelta: -6,
                dueDelta: 18,
                now,
                properties: makeL20Props(
                  'l20-3',
                  'EXP-2026-1840',
                  'Casa Sur',
                  'Permiso de Obra Definitivo (P10)',
                  'Obras Privadas / Municipio',
                  '@Organismo',
                  -6,
                  380000,
                  '$ARS',
                  'https://drive.ejemplo/caratula-p10.pdf'
                ),
                checklist: [
                  { text: 'Plano municipal P08 firmado', done: true },
                  { text: 'Documentación Comitente y Lote', done: true },
                  { text: 'Resolución Permiso Definitivo', done: false },
                ],
              }),
              makeCard({
                id: 'l20-4',
                title: 'Factibilidades de Agua, Gas y Energía Eléctrica',
                notes: 'Adjuntar memoria de carga térmica de gas solicitada por prestadora.',
                label: 'Observado por Organismo',
                status: 'In Progress',
                priority: 'High',
                x: 400,
                y: 290,
                startDelta: -8,
                dueDelta: 6,
                now,
                properties: makeL20Props(
                  'l20-4',
                  'FACT-772',
                  'Casa Sur',
                  'Factibilidad Servicios',
                  'Servicios (Agua/Gas/Luz)',
                  '@Estudio',
                  -8,
                  62000,
                  '$ARS',
                  ''
                ),
              }),
              makeCard({
                id: 'l20-5',
                title: 'Certificado de Deslinde, Amojonamiento y Libre Deuda',
                notes: 'Documentación catastral aprobada y anexada al expediente principal.',
                label: 'Aprobado / Concedido',
                status: 'Done',
                priority: 'Medium',
                x: 400,
                y: 500,
                startDelta: -30,
                dueDelta: -20,
                now,
                properties: makeL20Props(
                  'l20-5',
                  'CAT-441',
                  'Casa Sur',
                  'Habilitación General',
                  'Obras Privadas / Municipio',
                  '@Estudio',
                  -30,
                  95000,
                  '$ARS',
                  ''
                ),
              }),
              makeCard({
                id: 'l20-6',
                title: 'Trámite de Conforme a Obra y Certificado Final (P19–P20)',
                notes: 'Se activará al completar recepción de obra y pruebas P18.',
                label: 'En Preparación',
                status: 'Backlog',
                priority: 'Medium',
                x: 1040,
                y: 220,
                startDelta: 120,
                dueDelta: 150,
                now,
                properties: makeL20Props(
                  'l20-6',
                  'PEND-P20',
                  'Casa Sur',
                  'Certificado Final (P20)',
                  'Obras Privadas / Municipio',
                  '@Estudio',
                  120,
                  0,
                  '$ARS',
                  ''
                ),
              }),
            ];

      const edges =
        mode === 'skeleton'
          ? [makeEdge('l20-se1', 'l20-s2', 'l20-s1', { label: 'Requisito' })]
          : [
              makeEdge('l20-e1', 'l20-1', 'l20-2', { label: 'P06 → P09' }),
              makeEdge('l20-e2', 'l20-2', 'l20-3', { label: 'Encomienda' }),
              makeEdge('l20-e3', 'l20-4', 'l20-3', { label: 'Requisito' }),
              makeEdge('l20-e4', 'l20-5', 'l20-3', { label: 'Catastro' }),
              makeEdge('l20-e5', 'l20-3', 'l20-6', { label: 'Final P20' }),
            ];

      const flow = makeFlowShapes(
        'l20-flow',
        ['1. Visado P06', '2. Colegio P09', '3. Permiso P10', '4. Final P20'],
        { x: 880, y: 440, width: 360, height: 220 },
        'vertical'
      );

      return {
        nodes,
        edges,
        cardLabels,
        defaultView: 'table',
        defaultMode: 'vistas',
        lienzo: withDunePalette({
          objects: [
            makeLiveBlock({
              id: 'l20-kanban',
              viewKind: 'kanban',
              groupBy: 'label',
              columnOrder: [
                'En Preparación',
                'Presentado / En Trámite',
                'Observado por Organismo',
                'Aprobado / Concedido',
                'Por Vencer / Renovar',
              ],
              x: 60,
              y: 60,
              width: 1180,
              height: 350,
              title: 'Tablero Kanban de Trámites, Tareas y Obras',
            }),
            makeLiveBlock({
              id: 'l20-table',
              viewKind: 'table',
              x: 60,
              y: 440,
              width: 780,
              height: 310,
              title: 'Seguimiento Tabular de Expedientes, Permisos y Tasas',
              visibleColumns: [
                'N° Expediente',
                'Obra / Proyecto',
                'Organismo',
                'Vencimiento',
                'Tasa / Arancel',
              ],
            }),
            ...flow.objects,
            makeStickyNote(
              'l20-sticky',
              880,
              672,
              360,
              78,
              'Solapamiento P11–P13: Cómputo, presupuesto y licitación corren en paralelo mientras tramita P10.'
            ),
            makeLiveBlock({
              id: 'l20-calendar',
              viewKind: 'calendar',
              x: 60,
              y: 780,
              width: 580,
              height: 290,
              title: 'Calendario de Vencimientos y Plazos Oficiales',
            }),
            makeLiveBlock({
              id: 'l20-gallery',
              viewKind: 'gallery',
              x: 680,
              y: 780,
              width: 560,
              height: 290,
              title: 'Galería de Resoluciones, Planos Visados y Constancias (PDF/Foto)',
            }),
          ],
          connectors: flow.connectors,
        }),
      };
    },
  },

  // --------------------------------------------------------------------------
  // #21 legal-contracts-clm
  // --------------------------------------------------------------------------
  {
    id: 'legal-contracts-clm',
    title: 'Contratos, Adendas, Libro de Obra y Cumplimiento',
    description:
      'Gestiona el ciclo de vida contractual completo (comitente, gremios, proveedores, confidencialidad), adendas por órdenes de cambio, órdenes de servicio del Libro de Obra, garantías y renovaciones con tablero, calendario y galería documental.',
    tier: 'principal',
    profile: 'hybrid',
    category: 'legal-docs',
    includes: ['kanban', 'table', 'sticky'],
    preview: {
      defaultView: 'kanban',
      defaultMode: 'vistas',
      sampleCardCount: 6,
      skeletonCardCount: 2,
      keyProperties: [
        'N° Documento',
        'Tipo',
        'Modalidad',
        'Contraparte',
        'Cláusula CAC',
        'Monto',
        'Moneda',
        'Fecha Efectiva',
        'Riesgo',
        'En poder de',
        'URL Documentación',
      ],
      lienzoHighlights: [
        'Tablero de Contratos de 6 estados',
        'Gráfico de documentos por estado',
        'Calendario de vencimientos y garantías',
        'Galería de contratos, adendas y OS (PDF)',
      ],
      laneTag: 'hibrida',
    },
    buildObjects: () =>
      withDunePalette({
        objects: [
          makeStaticKanbanObject(
            'l21-fb-kanban',
            'Ciclo de Vida Contractual',
            [
              'Borrador',
              'Revisión Interna',
              'Firma Pendiente',
              'Vigente / Activo',
              'Por Renovar / Vencer',
              'Cerrado / Archivado',
            ],
            [
              ['NDA-005 Consultor'],
              ['OS-012 Libro Obra'],
              ['ADE-003 Adenda de Cambio'],
              ['CTR-001 Nota Encargo', 'CTR-002 Estructura'],
              ['POL-004 Seguro RC'],
              ['—'],
            ],
            { x: 60, y: 60, width: 1080, height: 340 }
          ),
          makeStickyNote(
            'l21-fb-sticky',
            60,
            430,
            420,
            140,
            'Respaldo Dual de Cambios:\nTodo cambio de alcance aprobado requiere Adenda contractual firmada con el Comitente + Orden de Servicio asentada en Libro de Obra.'
          ),
        ],
        connectors: [],
      }),
    buildHilo: (mode, now = Date.now()) => {
      const cardLabels = [
        makeLabel('lbl-l21-1', 'Borrador', DUNE_COLORS.darkSand, LEG21_DEFAULT_PROPS),
        makeLabel('lbl-l21-2', 'Revisión Interna', DUNE_COLORS.blue, LEG21_DEFAULT_PROPS),
        makeLabel('lbl-l21-3', 'Firma Pendiente', DUNE_COLORS.terracotta, LEG21_DEFAULT_PROPS),
        makeLabel('lbl-l21-4', 'Vigente / Activo', DUNE_COLORS.teal, LEG21_DEFAULT_PROPS),
        makeLabel('lbl-l21-5', 'Por Renovar / Vencer', DUNE_COLORS.clay, LEG21_DEFAULT_PROPS),
        makeLabel('lbl-l21-6', 'Cerrado / Archivado', DUNE_COLORS.sage, LEG21_DEFAULT_PROPS),
      ];

      const makeL21Props = (
        prefix: string,
        nroDoc: string,
        tipo: string,
        modalidad: string,
        contraparte: string,
        cac: boolean,
        monto: number,
        moneda: string,
        efectivaDelta: number,
        riesgo: string,
        enPoderDe: string,
        url: string
      ) => [
        makeProp(`${prefix}-1`, 'N° Documento', 'text', nroDoc),
        makeProp(`${prefix}-2`, 'Tipo', 'select', tipo, LEG21_TIPOS),
        makeProp(`${prefix}-3`, 'Modalidad', 'select', modalidad, LEG21_MODALIDADES),
        makeProp(`${prefix}-4`, 'Contraparte', 'text', contraparte),
        makeProp(`${prefix}-5`, 'Cláusula CAC', 'checkbox', cac),
        makeProp(`${prefix}-6`, 'Monto', 'number', monto),
        makeProp(`${prefix}-7`, 'Moneda', 'select', moneda, DEFAULT_CURRENCY_OPTIONS),
        makeProp(`${prefix}-8`, 'Fecha Efectiva', 'date', addDaysIso(now, efectivaDelta)),
        makeProp(`${prefix}-9`, 'Riesgo', 'select', riesgo, LEG21_RIESGOS),
        makeProp(`${prefix}-10`, 'En poder de', 'user', enPoderDe),
        makeProp(`${prefix}-11`, 'URL Documentación', 'url', url),
      ];

      const nodes =
        mode === 'skeleton'
          ? [
              makeCard({
                id: 'l21-s1',
                title: 'Contrato principal / Nota de Encargo',
                notes: 'Completar contraparte, modalidad, fecha efectiva y vigencia en vencimiento.',
                label: 'Borrador',
                status: 'Backlog',
                priority: 'High',
                x: 120,
                y: 140,
                startDelta: 0,
                dueDelta: 90,
                now,
                properties: makeL21Props(
                  'l21-s1',
                  'CTR-001',
                  'Nota de Encargo (P03)',
                  'Modalidad B (Proyecto + DO + Admin.)',
                  '',
                  false,
                  0,
                  'USD',
                  0,
                  'Medio',
                  '@Dirección',
                  ''
                ),
                checklist: [
                  { text: 'Alcance y modalidad definidos', done: false },
                  { text: 'Cláusula de redeterminación revisada', done: false },
                  { text: 'Firma de ambas partes', done: false },
                  { text: 'PDF firmado archivado', done: false },
                ],
              }),
              makeCard({
                id: 'l21-s2',
                title: 'Adenda / Orden de Servicio / Póliza',
                notes: 'Registrar respaldo legal asociado a cambios o garantías.',
                label: 'Borrador',
                status: 'Backlog',
                priority: 'Medium',
                x: 420,
                y: 140,
                startDelta: 0,
                dueDelta: 30,
                now,
                properties: makeL21Props(
                  'l21-s2',
                  'ADE-001',
                  'Adenda de Cambio',
                  'Modalidad B (Proyecto + DO + Admin.)',
                  '',
                  false,
                  0,
                  '$ARS',
                  0,
                  'Bajo',
                  '@Legal',
                  ''
                ),
              }),
            ]
          : [
              makeCard({
                id: 'l21-1',
                title: 'CTR-001 Nota de Encargo Proyecto, DO y Administración',
                notes: 'Convenio marco firmado con comitente bajo Modalidad B.',
                label: 'Vigente / Activo',
                status: 'Done',
                priority: 'High',
                x: 80,
                y: 350,
                startDelta: -30,
                dueDelta: 180,
                now,
                properties: makeL21Props(
                  'l21-1',
                  'CTR-001',
                  'Nota de Encargo (P03)',
                  'Modalidad B (Proyecto + DO + Admin.)',
                  'Comitente Casa Sur',
                  false,
                  12000,
                  'USD',
                  -30,
                  'Medio',
                  '@Dirección',
                  'https://drive.ejemplo/nota-encargo.pdf'
                ),
                checklist: [
                  { text: 'Modalidad B y honorarios aprobados', done: true },
                  { text: 'Anexo de alcance técnico firmado', done: true },
                  { text: 'Calendario de cuotas acordado', done: true },
                  { text: 'Copia digital certificada', done: true },
                ],
              }),
              makeCard({
                id: 'l21-2',
                title: 'CTR-002 Contrato de Locación de Obra — Estructura HºAº',
                notes: 'Contrato por rubro con cláusula de ajuste por índice CAC.',
                label: 'Vigente / Activo',
                status: 'Done',
                priority: 'High',
                x: 420,
                y: 350,
                startDelta: -18,
                dueDelta: 90,
                now,
                properties: makeL21Props(
                  'l21-2',
                  'CTR-002',
                  'Contrato Gremio (P14)',
                  'Modalidad B (Proyecto + DO + Admin.)',
                  'Constructora Sur',
                  true,
                  22800000,
                  '$ARS',
                  -18,
                  'Alto',
                  '@Dirección',
                  'https://drive.ejemplo/ctr-002-estructura.pdf'
                ),
              }),
              makeCard({
                id: 'l21-3',
                title: 'ADE-003 Adenda Contractual Cambio 003 (Revestimiento Piedra)',
                notes: 'Enviada al comitente para firma previa a emisión de Orden de Servicio.',
                label: 'Firma Pendiente',
                status: 'In Progress',
                priority: 'High',
                x: 760,
                y: 195,
                startDelta: -2,
                dueDelta: 5,
                now,
                properties: makeL21Props(
                  'l21-3',
                  'ADE-003',
                  'Adenda de Cambio',
                  'Modalidad B (Proyecto + DO + Admin.)',
                  'Comitente Casa Sur',
                  false,
                  4200,
                  'USD',
                  0,
                  'Medio',
                  '@Comitente',
                  'https://drive.ejemplo/ade-003.pdf'
                ),
              }),
              makeCard({
                id: 'l21-4',
                title: 'OS-012 Orden de Servicio Libro de Obra — Sellado Hito E5-A',
                notes: 'Instrucción técnica formal para corrección de sellado antes de certificación.',
                label: 'Revisión Interna',
                status: 'In Progress',
                priority: 'High',
                x: 760,
                y: 505,
                startDelta: -1,
                dueDelta: 4,
                now,
                properties: makeL21Props(
                  'l21-4',
                  'OS-012',
                  'Orden de Servicio / Libro Obra',
                  'Modalidad B (Proyecto + DO + Admin.)',
                  'Gremio Cubierta/DVH',
                  false,
                  0,
                  '$ARS',
                  0,
                  'Alto',
                  '@DirectorObra',
                  ''
                ),
              }),
              makeCard({
                id: 'l21-5',
                title: 'POL-004 Póliza de Seguro Técnico de Construcción / RC',
                notes: 'Renovación urgente antes del vencimiento para mantener cobertura continua.',
                label: 'Por Renovar / Vencer',
                status: 'In Progress',
                priority: 'High',
                x: 420,
                y: 660,
                startDelta: -170,
                dueDelta: 8,
                now,
                properties: makeL21Props(
                  'l21-5',
                  'POL-004',
                  'Póliza / Garantía',
                  'Modalidad B (Proyecto + DO + Admin.)',
                  'Aseguradora Austral',
                  false,
                  1850,
                  'USD',
                  -170,
                  'Crítico',
                  '@Dirección',
                  'https://drive.ejemplo/pol-004-rc.pdf'
                ),
              }),
              makeCard({
                id: 'l21-6',
                title: 'NDA-005 Acuerdo de Confidencialidad — Consultor Estructural',
                notes: 'Borrador estándar del estudio para documentación técnica compartida.',
                label: 'Borrador',
                status: 'Backlog',
                priority: 'Low',
                x: 420,
                y: 40,
                startDelta: 2,
                dueDelta: 20,
                now,
                properties: makeL21Props(
                  'l21-6',
                  'NDA-005',
                  'Contrato Comercial / NDA',
                  'General Empresa',
                  'Consultor Estructural',
                  false,
                  0,
                  'USD',
                  2,
                  'Bajo',
                  '@Legal',
                  ''
                ),
              }),
            ];

      const edges =
        mode === 'skeleton'
          ? [makeEdge('l21-se1', 'l21-s1', 'l21-s2', { label: 'Respaldo', strokeStyle: 'solid' })]
          : [
              makeEdge('l21-e1', 'l21-1', 'l21-6', { label: 'Confidencialidad', strokeStyle: 'dashed' }),
              makeEdge('l21-e2', 'l21-1', 'l21-2', { label: 'P14 Obra', strokeStyle: 'solid' }),
              makeEdge('l21-e3', 'l21-1', 'l21-5', { label: 'Cobertura', strokeStyle: 'solid' }),
              makeEdge('l21-e4', 'l21-2', 'l21-3', { label: 'Adenda', strokeStyle: 'solid' }),
              makeEdge('l21-e5', 'l21-2', 'l21-4', { label: 'Libro Obra', strokeStyle: 'solid' }),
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
              id: 'l21-kanban',
              viewKind: 'kanban',
              groupBy: 'label',
              columnOrder: [
                'Borrador',
                'Revisión Interna',
                'Firma Pendiente',
                'Vigente / Activo',
                'Por Renovar / Vencer',
                'Cerrado / Archivado',
              ],
              x: 60,
              y: 60,
              width: 880,
              height: 360,
              title: 'Ciclo de Vida Contractual y Libro de Obra',
            }),
            makeBoundChart({
              id: 'l21-chart',
              chartKind: 'donut',
              mode: 'by-label',
              x: 980,
              y: 60,
              width: 320,
              height: 240,
              title: 'Documentos por Estado',
            }),
            makeStickyNote(
              'l21-sticky',
              980,
              320,
              320,
              150,
              'Respaldo Dual de Cambios:\nTodo cambio de alcance requiere Adenda firmada con el Comitente + Orden de Servicio asentada en Libro de Obra.'
            ),
            makeLiveBlock({
              id: 'l21-calendar',
              viewKind: 'calendar',
              x: 60,
              y: 450,
              width: 620,
              height: 300,
              title: 'Calendario de Vencimientos, Renovaciones y Garantías',
            }),
            makeLiveBlock({
              id: 'l21-gallery',
              viewKind: 'gallery',
              x: 720,
              y: 450,
              width: 580,
              height: 300,
              title: 'Galería de Contratos, Adendas y Órdenes de Servicio (PDF/Foto)',
            }),
          ],
          connectors: [],
        }),
      };
    },
  },
];
