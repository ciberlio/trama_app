import {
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
// PILAR 3 — ARQUITECTURA Y DISEÑO (#9–#12)
// ============================================================================

const ARCH9_DIMENSIONES = [
  'Programa Comitente',
  'Normativa FOS/FOT',
  'Asoleamiento',
  'Viento y Nieve',
  'Humedad / Térmico',
  'Topografía / Suelo',
  'Estética / Materialidad',
];
const ARCH9_DEFAULT_PROPS: LabelDefaultPropSpec[] = [
  { name: 'Dimensión', type: 'select', options: ARCH9_DIMENSIONES },
  { name: 'Parámetro / Meta', type: 'text' },
  { name: 'Valor / Dato', type: 'text' },
  { name: 'Unidad', type: 'text' },
  { name: 'Verificado', type: 'checkbox' },
  { name: 'URL Documentación', type: 'url' },
];

const ARCH10_ZONAS = [
  'Pública',
  'Privada',
  'Servicios / Húmedos',
  'Tapón / Circulación',
  'Exterior / Semicubierto',
];
const ARCH10_ORIENTACIONES = [
  'Norte',
  'Noreste',
  'Noroeste',
  'Este',
  'Oeste',
  'Sur',
  'Indistinta',
];
const ARCH10_NIVELES = ['Planta Baja', 'Planta Alta', 'Subsuelo', 'Exterior'];
const ARCH10_DEFAULT_PROPS: LabelDefaultPropSpec[] = [
  { name: 'Zona', type: 'select', options: ARCH10_ZONAS },
  { name: 'm² Objetivo', type: 'number' },
  { name: 'm² Proyectado', type: 'number' },
  { name: 'Orientación', type: 'select', options: ARCH10_ORIENTACIONES },
  { name: 'Luz Directa', type: 'checkbox' },
  { name: 'Nivel / Planta', type: 'select', options: ARCH10_NIVELES },
];

const ARCH11_SUBSISTEMAS = [
  'SUB-01 Estructura',
  'SUB-02 Envolvente',
  'SUB-03 Suelos/Ciel.',
  'SUB-04 Instalaciones',
  'SUB-05 Tabiquería',
];
const ARCH11_ETAPAS = ['E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8'];
const ARCH11_UNIDADES = ['m²', 'm³', 'ml', 'u', 'gl'];
const ARCH11_DEFAULT_PROPS: LabelDefaultPropSpec[] = [
  { name: 'Código', type: 'text' },
  { name: 'Subsistema', type: 'select', options: ARCH11_SUBSISTEMAS },
  { name: 'Etapa', type: 'select', options: ARCH11_ETAPAS },
  { name: 'Unidad', type: 'select', options: ARCH11_UNIDADES },
  { name: 'K (W/m²K)', type: 'number' },
  { name: 'R (m²K/W)', type: 'number' },
  { name: 'Masa (kg/m²)', type: 'number' },
  { name: 'Verif. Térmica P07', type: 'checkbox' },
  { name: 'URL Documentación', type: 'url' },
];

const ARCH12_TIPOS = [
  'Material / Revestimiento',
  'Mobiliario Fijo',
  'Artefacto / Grifería',
  'Iluminación',
  'Plano / Legajo',
];
const ARCH12_DEFAULT_PROPS: LabelDefaultPropSpec[] = [
  { name: 'Tipo', type: 'select', options: ARCH12_TIPOS },
  { name: 'Ambiente / Subsistema', type: 'text' },
  { name: 'Proveedor', type: 'text' },
  { name: 'Cantidad', type: 'number' },
  { name: 'Costo unitario', type: 'number' },
  { name: 'Moneda', type: 'select', options: DEFAULT_CURRENCY_OPTIONS },
  { name: 'En poder de', type: 'user' },
  { name: 'URL Documentación', type: 'url' },
];

export const ARCHITECTURE_PRINCIPAL_TEMPLATES: TemplateDefinition[] = [
  // --------------------------------------------------------------------------
  // #9 arch-brief-site-bioclimatic
  // --------------------------------------------------------------------------
  {
    id: 'arch-brief-site-bioclimatic',
    title: 'Brief, Análisis de Sitio y Factibilidad Bioclimática',
    description:
      'Mapea el workflow completo de factibilidad con etapas y parámetros requeridos, sincronizado en el Lienzo con Deck Mapa + Documento desplegable, Análisis de Sitio y Moodboard.',
    tier: 'principal',
    profile: 'hybrid',
    category: 'architecture-design',
    includes: ['frame', 'sticky', 'table', 'shape', 'connector'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'vistas',
      sampleCardCount: 7,
      skeletonCardCount: 2,
      keyProperties: [
        'Dimensión',
        'Parámetro / Meta',
        'Valor / Dato',
        'Unidad',
        'Verificado',
        'URL Documentación',
      ],
      lienzoHighlights: [
        'Deck vivo Mapa + Documento desplegable',
        'Análisis de Sitio y Microclima',
        'Moodboard Conceptual y Materialidad',
        'Galería de relevamientos y fotos (PDF/Foto)',
      ],
      laneTag: 'hibrida',
    },
    buildObjects: () =>
      withDunePalette({
        objects: [
          ...makeFrameWithStickies(
            { x: 60, y: 60, width: 560, height: 330 },
            2,
            'Análisis de Sitio y Microclima',
            [
              'Asoleamiento y Vistas\nPriorizar fachada NE–N–NO con ≥ 2 hs de sol directo.',
              'Vientos Predominantes y Nieve\nRáfagas intensas del SO; diseñar chiflonera de acceso.',
              'Accesos y Pendiente\nPendiente natural 12% hacia SE; drenaje perimetral.',
              'Restricciones Urbanas FOS/FOT\nFOS 40%, FOT 0,8 y retiro frontal 3 m.',
            ],
            'arch9-fb-site'
          ),
          ...makeFrameWithStickies(
            { x: 660, y: 60, width: 560, height: 330 },
            3,
            'Moodboard Conceptual y Materialidad',
            [
              'Volumetría / Implantación\nVolumen compacto con cubierta a dos aguas.',
              'Piel Exterior\nHormigón visto, piedra local y madera lenga.',
              'Atmósfera Interior y Luz\nCalidez material y captación solar pasiva.',
            ],
            'arch9-fb-mood'
          ),
        ],
        connectors: [],
      }),
    buildHilo: (mode, now = Date.now()) => {
      const cardLabels = [
        makeLabel('lbl-a9-1', 'Programa y Brief', DUNE_COLORS.terracotta, ARCH9_DEFAULT_PROPS),
        makeLabel('lbl-a9-2', 'Normativa Urbanística', DUNE_COLORS.plum, ARCH9_DEFAULT_PROPS),
        makeLabel('lbl-a9-3', 'Bioclimática y Clima', DUNE_COLORS.teal, ARCH9_DEFAULT_PROPS),
        makeLabel('lbl-a9-4', 'Topografía y Suelo', DUNE_COLORS.blue, ARCH9_DEFAULT_PROPS),
        makeLabel('lbl-a9-5', 'Concepto y Referentes', DUNE_COLORS.ochre, ARCH9_DEFAULT_PROPS),
      ];

      const makeA9Props = (
        prefix: string,
        dim: string,
        meta: string,
        dato: string,
        unidad: string,
        verif: boolean,
        url: string
      ) => [
        makeProp(`${prefix}-1`, 'Dimensión', 'select', dim, ARCH9_DIMENSIONES),
        makeProp(`${prefix}-2`, 'Parámetro / Meta', 'text', meta),
        makeProp(`${prefix}-3`, 'Valor / Dato', 'text', dato),
        makeProp(`${prefix}-4`, 'Unidad', 'text', unidad),
        makeProp(`${prefix}-5`, 'Verificado', 'checkbox', verif),
        makeProp(`${prefix}-6`, 'URL Documentación', 'url', url),
      ];

      const nodes =
        mode === 'skeleton'
          ? [
              makeCard({
                id: 'a9-s1',
                title: 'Etapa 1 — Relevamiento Normativo y de Lote (FOS/FOT/Retiros)',
                notes: 'Completar indicadores urbanísticos, retiros obligatorios y estudio de suelo.',
                label: 'Normativa Urbanística',
                status: 'Backlog',
                priority: 'High',
                x: 100,
                y: 160,
                startDelta: 0,
                dueDelta: 7,
                now,
                properties: makeA9Props(
                  'a9-s1',
                  'Normativa FOS/FOT',
                  'FOS / FOT / Retiros',
                  '',
                  '%',
                  false,
                  ''
                ),
              }),
              makeCard({
                id: 'a9-s2',
                title: 'Etapa 2 — Brief del Comitente y Condicionantes Climáticas',
                notes: 'Definir programa de necesidades, superficie objetivo y metas bioclimáticas.',
                label: 'Programa y Brief',
                status: 'Backlog',
                priority: 'High',
                x: 440,
                y: 160,
                startDelta: 3,
                dueDelta: 12,
                now,
                properties: makeA9Props(
                  'a9-s2',
                  'Programa Comitente',
                  'Superficie objetivo',
                  '',
                  'm²',
                  false,
                  ''
                ),
              }),
            ]
          : [
              makeCard({
                id: 'a9-1',
                title: 'P01 Brief, Programa de Necesidades y Superficie Objetivo',
                notes: 'Vivienda familiar de 3 dormitorios, estudio independiente y chiflonera de acceso.',
                label: 'Programa y Brief',
                status: 'Done',
                priority: 'High',
                x: 60,
                y: 215,
                startDelta: -14,
                dueDelta: -10,
                now,
                properties: makeA9Props(
                  'a9-1',
                  'Programa Comitente',
                  'Vivienda 3 dorm. + estudio + chiflonera',
                  '165',
                  'm²',
                  true,
                  ''
                ),
              }),
              makeCard({
                id: 'a9-2',
                title: 'P02.1 Indicadores Urbanísticos del Lote (FOS, FOT y Retiros)',
                notes: 'Validación frente a código de planeamiento y línea de edificación municipal.',
                label: 'Normativa Urbanística',
                status: 'Done',
                priority: 'High',
                x: 380,
                y: 60,
                startDelta: -10,
                dueDelta: -6,
                now,
                properties: makeA9Props(
                  'a9-2',
                  'Normativa FOS/FOT',
                  'FOS 40% / FOT 0,8 / Retiro frente 3m',
                  '40% / 0,8',
                  '%',
                  true,
                  'https://drive.ejemplo/codigo-urbano.pdf'
                ),
              }),
              makeCard({
                id: 'a9-3',
                title: 'P02.2 Topografía, Deslinde, Amojonamiento y Estudio de Suelo',
                notes: 'Relevamiento altimétrico y capacidad portante para definir platea HºAº.',
                label: 'Topografía y Suelo',
                status: 'Done',
                priority: 'High',
                x: 380,
                y: 370,
                startDelta: -10,
                dueDelta: -5,
                now,
                properties: makeA9Props(
                  'a9-3',
                  'Topografía / Suelo',
                  'Pendiente 12% hacia SE · Estudio de suelo',
                  '12',
                  '%',
                  true,
                  'https://drive.ejemplo/estudio-suelo.pdf'
                ),
              }),
              makeCard({
                id: 'a9-4',
                title: 'P02.3 Arco Solar y Orientación Prioritaria (NE–N–NO)',
                notes: 'Asegurar ganancia solar directa en locales habitables durante invierno.',
                label: 'Bioclimática y Clima',
                status: 'Done',
                priority: 'High',
                x: 700,
                y: 215,
                startDelta: -5,
                dueDelta: -2,
                now,
                properties: makeA9Props(
                  'a9-4',
                  'Asoleamiento',
                  '≥ 2 hs sol directo en ≥ 50% locales',
                  '7h inv. / 17h ver.',
                  'hs',
                  true,
                  ''
                ),
              }),
              makeCard({
                id: 'a9-5',
                title: 'P02.4 Régimen de Vientos, Ráfagas y Chiflonera de Acceso',
                notes: 'Evitar carpinterías correderas; proteger ingreso principal contra ráfagas SO.',
                label: 'Bioclimática y Clima',
                status: 'In Progress',
                priority: 'High',
                x: 1020,
                y: 215,
                startDelta: -2,
                dueDelta: 4,
                now,
                properties: makeA9Props(
                  'a9-5',
                  'Viento y Nieve',
                  'Ráfagas >100 km/h · Sin correderas',
                  '110',
                  'km/h',
                  false,
                  ''
                ),
              }),
              makeCard({
                id: 'a9-6',
                title: 'P02.5 Rigor Térmico y Metas de Envolvente (Nivel A)',
                notes: 'Metas IRAM 11605 Nivel A para verificación higrotérmica en etapa P07.',
                label: 'Bioclimática y Clima',
                status: 'In Progress',
                priority: 'High',
                x: 1340,
                y: 215,
                startDelta: 0,
                dueDelta: 6,
                now,
                properties: makeA9Props(
                  'a9-6',
                  'Humedad / Térmico',
                  'Muros K ≤ 0,23 / Techos K ≤ 0,20',
                  '0,23 / 0,20',
                  'W/m²K',
                  false,
                  ''
                ),
              }),
              makeCard({
                id: 'a9-7',
                title: 'P02.6 Síntesis Conceptual y Paleta Material (HºAº, Piedra, Madera)',
                notes: 'Criterios formales y tectónicos que guían el anteproyecto y moodboard.',
                label: 'Concepto y Referentes',
                status: 'In Progress',
                priority: 'Medium',
                x: 1660,
                y: 215,
                startDelta: 2,
                dueDelta: 10,
                now,
                properties: makeA9Props(
                  'a9-7',
                  'Estética / Materialidad',
                  'Envolvente pesada + piel natural',
                  'HºAº / Piedra / Lenga',
                  'paleta',
                  false,
                  ''
                ),
              }),
            ];

      const edges =
        mode === 'skeleton'
          ? [makeEdge('a9-se1', 'a9-s1', 'a9-s2')]
          : [
              makeEdge('a9-e1', 'a9-1', 'a9-2'),
              makeEdge('a9-e2', 'a9-1', 'a9-3'),
              makeEdge('a9-e3', 'a9-2', 'a9-4'),
              makeEdge('a9-e4', 'a9-3', 'a9-4'),
              makeEdge('a9-e5', 'a9-4', 'a9-5'),
              makeEdge('a9-e6', 'a9-5', 'a9-6'),
              makeEdge('a9-e7', 'a9-6', 'a9-7'),
            ];

      return {
        nodes,
        edges,
        cardLabels,
        defaultView: 'mindmap',
        defaultMode: 'vistas',
        lienzo: withDunePalette({
          objects: [
            makeLiveBlock({
              id: 'a9-deck',
              viewKind: 'deck',
              deckSubViews: ['mindmap', 'doc'],
              x: 60,
              y: 60,
              width: 1160,
              height: 420,
              title: 'Deck Operativo: Workflow del Sitio (Mapa) + Requerimientos por Dimensión (Documento)',
            }),
            ...makeFrameWithStickies(
              { x: 60, y: 510, width: 560, height: 330 },
              2,
              'Análisis de Sitio y Microclima',
              [
                'Asoleamiento y Vistas\nOrientación prioritaria NE–N–NO.',
                'Vientos Predominantes y Nieve\nRáfagas SO > 100 km/h · Chiflonera.',
                'Accesos y Pendiente\nPendiente 12% SE · Escurrimiento controlado.',
                'Restricciones Urbanas FOS/FOT\nFOS 40% · FOT 0,8 · Retiro 3 m.',
              ],
              'a9-site'
            ),
            ...makeFrameWithStickies(
              { x: 660, y: 510, width: 560, height: 330 },
              3,
              'Moodboard Conceptual y Materialidad',
              [
                'Volumetría / Implantación\nCompacta y resguardada del viento.',
                'Piel Exterior\nPiedra local, madera lenga y chapa.',
                'Atmósfera Interior y Luz\nInercia térmica y luz natural norte.',
              ],
              'a9-mood'
            ),
            makeLiveBlock({
              id: 'a9-gallery',
              viewKind: 'gallery',
              x: 60,
              y: 870,
              width: 1160,
              height: 280,
              title: 'Galería de Relevamientos, Fotos y Certificados (PDF/Foto)',
            }),
          ],
          connectors: [],
        }),
      };
    },
  },

  // --------------------------------------------------------------------------
  // #10 arch-spatial-program
  // --------------------------------------------------------------------------
  {
    id: 'arch-spatial-program',
    title: 'Programa Espacial y Matriz de Adyacencias',
    description:
      'Organiza locales, zonas funcionales, superficies (m² objetivo vs. proyectado) y relaciones de circulación en un Mapa interactivo sincronizado con la Tabla de balance.',
    tier: 'principal',
    profile: 'hybrid',
    category: 'architecture-design',
    includes: ['table', 'shape', 'connector'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'vistas',
      sampleCardCount: 8,
      skeletonCardCount: 2,
      keyProperties: [
        'Zona',
        'm² Objetivo',
        'm² Proyectado',
        'Orientación',
        'Luz Directa',
        'Nivel / Planta',
      ],
      lienzoHighlights: [
        'Mapa vivo de burbujas y adyacencias',
        'Programa de Necesidades (Documento vivo)',
        'Tabla viva de balance de m²',
        'Gráfico por zona funcional',
        'Galería de bocetos y esquemas',
      ],
      laneTag: 'estandar',
    },
    buildObjects: () => {
      const flow = makeFlowShapes(
        'a10-fb',
        ['Acceso / Chiflonera', 'Zona Pública', 'Zona Privada', 'Servicios y Técnica'],
        { x: 60, y: 60, width: 760, height: 100 }
      );
      return withDunePalette({
        objects: [
          ...flow.objects,
          makeStickyNote(
            'a10-fb-sticky',
            60,
            195,
            380,
            150,
            'Criterio Solar:\nLocales habitables orientados NE–N–NO; servicios y chiflonera actúan como tapón térmico al Sur.'
          ),
        ],
        connectors: flow.connectors,
      });
    },
    buildHilo: (mode, now = Date.now()) => {
      const cardLabels = [
        makeLabel('lbl-a10-1', 'Zona Pública', DUNE_COLORS.terracotta, ARCH10_DEFAULT_PROPS),
        makeLabel('lbl-a10-2', 'Zona Privada', DUNE_COLORS.blue, ARCH10_DEFAULT_PROPS),
        makeLabel('lbl-a10-3', 'Servicios y Técnica', DUNE_COLORS.darkSand, ARCH10_DEFAULT_PROPS),
        makeLabel('lbl-a10-4', 'Espacio Tapón / Acceso', DUNE_COLORS.teal, ARCH10_DEFAULT_PROPS),
      ];

      const makeA10Props = (
        prefix: string,
        zona: string,
        m2Obj: number,
        m2Proy: number,
        orient: string,
        luz: boolean,
        nivel: string
      ) => [
        makeProp(`${prefix}-1`, 'Zona', 'select', zona, ARCH10_ZONAS),
        makeProp(`${prefix}-2`, 'm² Objetivo', 'number', m2Obj),
        makeProp(`${prefix}-3`, 'm² Proyectado', 'number', m2Proy),
        makeProp(`${prefix}-4`, 'Orientación', 'select', orient, ARCH10_ORIENTACIONES),
        makeProp(`${prefix}-5`, 'Luz Directa', 'checkbox', luz),
        makeProp(`${prefix}-6`, 'Nivel / Planta', 'select', nivel, ARCH10_NIVELES),
      ];

      const nodes =
        mode === 'skeleton'
          ? [
              makeCard({
                id: 'a10-s1',
                title: 'Acceso / Espacio Principal',
                notes: 'Definir superficie objetivo, orientación y vínculos de circulación.',
                label: 'Zona Pública',
                status: 'Backlog',
                priority: 'High',
                x: 160,
                y: 220,
                startDelta: 0,
                dueDelta: 7,
                now,
                properties: makeA10Props('a10-s1', 'Pública', 0, 0, 'Norte', true, 'Planta Baja'),
              }),
              makeCard({
                id: 'a10-s2',
                title: 'Local Complementario / Servicio',
                notes: 'Ubicar al Sur como tapón térmico cuando sea posible.',
                label: 'Servicios y Técnica',
                status: 'Backlog',
                priority: 'Medium',
                x: 480,
                y: 220,
                startDelta: 0,
                dueDelta: 7,
                now,
                properties: makeA10Props(
                  'a10-s2',
                  'Servicios / Húmedos',
                  0,
                  0,
                  'Sur',
                  false,
                  'Planta Baja'
                ),
              }),
            ]
          : [
              // Sur abajo / Norte arriba
              makeCard({
                id: 'a10-1',
                title: 'Chiflonera y Hall de Acceso',
                notes: 'Esclusa térmica de ingreso con guardado de abrigos y calzado.',
                label: 'Espacio Tapón / Acceso',
                status: 'Done',
                priority: 'High',
                x: 390,
                y: 680,
                startDelta: -7,
                dueDelta: -2,
                now,
                properties: makeA10Props(
                  'a10-1',
                  'Tapón / Circulación',
                  8,
                  9,
                  'Sur',
                  false,
                  'Planta Baja'
                ),
              }),
              makeCard({
                id: 'a10-2',
                title: 'Estar – Comedor Principal',
                notes: 'Núcleo social principal con visuales abiertas y ganancia solar norte.',
                label: 'Zona Pública',
                status: 'In Progress',
                priority: 'High',
                x: 390,
                y: 360,
                startDelta: -5,
                dueDelta: 4,
                now,
                properties: makeA10Props('a10-2', 'Pública', 42, 44, 'Norte', true, 'Planta Baja'),
              }),
              makeCard({
                id: 'a10-3',
                title: 'Cocina Integrada y Despensa',
                notes: 'Conexión franca al comedor y proximidad al núcleo húmedo.',
                label: 'Zona Pública',
                status: 'In Progress',
                priority: 'High',
                x: 60,
                y: 360,
                startDelta: -4,
                dueDelta: 5,
                now,
                properties: makeA10Props('a10-3', 'Pública', 16, 15, 'Noreste', true, 'Planta Baja'),
              }),
              makeCard({
                id: 'a10-4',
                title: 'Galería / Invernadero Solar Norte',
                notes: 'Espacio semicubierto de transición térmica y expansión social.',
                label: 'Espacio Tapón / Acceso',
                status: 'Backlog',
                priority: 'Medium',
                x: 390,
                y: 40,
                startDelta: 0,
                dueDelta: 10,
                now,
                properties: makeA10Props(
                  'a10-4',
                  'Exterior / Semicubierto',
                  14,
                  14,
                  'Norte',
                  true,
                  'Planta Baja'
                ),
              }),
              makeCard({
                id: 'a10-5',
                title: 'Lavadero y Sala Técnica (Caldera / Colectores)',
                notes: 'Agrupa instalaciones en fachada Sur con ingreso técnico independiente.',
                label: 'Servicios y Técnica',
                status: 'In Progress',
                priority: 'High',
                x: 60,
                y: 680,
                startDelta: -3,
                dueDelta: 6,
                now,
                properties: makeA10Props(
                  'a10-5',
                  'Servicios / Húmedos',
                  9,
                  10,
                  'Sur',
                  false,
                  'Planta Baja'
                ),
              }),
              makeCard({
                id: 'a10-6',
                title: 'Dormitorio Principal en Suite',
                notes: 'Ubicado en Planta Alta con asoleamiento matutino Noreste.',
                label: 'Zona Privada',
                status: 'In Progress',
                priority: 'High',
                x: 720,
                y: 180,
                startDelta: -2,
                dueDelta: 8,
                now,
                properties: makeA10Props('a10-6', 'Privada', 26, 25, 'Noreste', true, 'Planta Alta'),
              }),
              makeCard({
                id: 'a10-7',
                title: 'Dormitorios Secundarios (x2) + Baño',
                notes: 'Dos dormitorios flexibles compartiendo baño zonificado.',
                label: 'Zona Privada',
                status: 'Backlog',
                priority: 'Medium',
                x: 1050,
                y: 180,
                startDelta: 1,
                dueDelta: 12,
                now,
                properties: makeA10Props('a10-7', 'Privada', 32, 30, 'Noroeste', true, 'Planta Alta'),
              }),
              makeCard({
                id: 'a10-8',
                title: 'Estudio / Espacio de Trabajo',
                notes: 'Aislación acústica y buena iluminación natural norte.',
                label: 'Zona Privada',
                status: 'Backlog',
                priority: 'Medium',
                x: 720,
                y: 500,
                startDelta: 2,
                dueDelta: 12,
                now,
                properties: makeA10Props('a10-8', 'Privada', 14, 14, 'Norte', true, 'Planta Alta'),
              }),
            ];

      const edges =
        mode === 'skeleton'
          ? [makeEdge('a10-se1', 'a10-s1', 'a10-s2')]
          : [
              makeEdge('a10-e1', 'a10-1', 'a10-2', { label: 'acceso' }),
              makeEdge('a10-e2', 'a10-2', 'a10-3', { label: 'servicio' }),
              makeEdge('a10-e3', 'a10-2', 'a10-4', { label: 'captación solar' }),
              makeEdge('a10-e4', 'a10-3', 'a10-5', { label: 'núcleo húmedo' }),
              makeEdge('a10-e5', 'a10-1', 'a10-5', { label: 'ingreso técnico' }),
              makeEdge('a10-e6', 'a10-2', 'a10-6', { label: 'escalera' }),
              makeEdge('a10-e7', 'a10-6', 'a10-7', { label: 'pasillo PA' }),
              makeEdge('a10-e8', 'a10-2', 'a10-8', { label: 'circulación' }),
            ];

      return {
        nodes,
        edges,
        cardLabels,
        defaultView: 'mindmap',
        defaultMode: 'vistas',
        lienzo: withDunePalette({
          objects: [
            makeLiveBlock({
              id: 'a10-mindmap',
              viewKind: 'mindmap',
              x: 60,
              y: 60,
              width: 680,
              height: 390,
              title: 'Diagrama de Burbujas y Adyacencias (Mapa Vivo)',
            }),
            makeLiveBlock({
              id: 'a10-doc',
              viewKind: 'doc',
              x: 780,
              y: 60,
              width: 460,
              height: 390,
              title: 'Programa de Necesidades (Documento Vivo)',
            }),
            makeLiveBlock({
              id: 'a10-table',
              viewKind: 'table',
              x: 60,
              y: 480,
              width: 740,
              height: 290,
              title: 'Planilla de Balance de Superficies (m² Objetivo vs. Proyectado)',
              visibleColumns: [
                'Zona',
                'm² Objetivo',
                'm² Proyectado',
                'Orientación',
                'Nivel / Planta',
              ],
            }),
            makeBoundChart({
              id: 'a10-chart',
              chartKind: 'donut',
              mode: 'by-label',
              x: 840,
              y: 480,
              width: 400,
              height: 290,
              title: 'Locales por Zona Funcional',
            }),
            makeLiveBlock({
              id: 'a10-gallery',
              viewKind: 'gallery',
              x: 60,
              y: 800,
              width: 780,
              height: 290,
              title: 'Galería de Bocetos y Esquemas de Diseño (Foto / PDF)',
            }),
            makeStickyNote(
              'a10-sticky',
              880,
              800,
              360,
              160,
              'Criterio Solar:\nLocales habitables orientados NE–N–NO; servicios y chiflonera como tapón térmico al Sur.'
            ),
            {
              id: 'a10-rollup',
              type: 'nudo-rollup',
              x: 1280,
              y: 480,
              width: 400,
              height: 290,
              title: 'Balance de Superficies (m²)',
              nudoRollupConfig: {
                autoGroupCurrency: false,
                groupByColumn: '',
                metrics: [
                  { id: 'a10m1', key: 'objetivo', label: 'm² Objetivo', kind: 'aggregate', op: 'sum', column: 'm² Objetivo', format: 'number', unit: 'm²' },
                  { id: 'a10m2', key: 'proyectado', label: 'm² Proyectado', kind: 'aggregate', op: 'sum', column: 'm² Proyectado', format: 'number', unit: 'm²' },
                  { id: 'a10m3', key: 'diferencia', label: 'Diferencia', kind: 'formula', formula: 'proyectado - objetivo', format: 'number', unit: 'm²' },
                  { id: 'a10m4', key: 'desvio_m2', label: 'Desvío %', kind: 'formula', formula: '(proyectado - objetivo) / objetivo * 100', format: 'percent' },
                ],
              },
            },
          ],
          connectors: [
            {
              id: 'a10-nudo-rollup',
              fromId: 'a10-table',
              toId: 'a10-rollup',
              kind: 'nudo',
              curve: 'elbow',
              label: 'Locales m²',
              nudo: { mode: 'data' },
            },
          ],
        }),
      };
    },
  },

  // --------------------------------------------------------------------------
  // #11 arch-building-catalog
  // --------------------------------------------------------------------------
  {
    id: 'arch-building-catalog',
    title: 'Catálogo Técnico por Subsistemas y Envolvente (SUB-01..05)',
    description:
      'Cataloga elementos constructivos y capas por Subsistema (SUB-01..05) con clave única, metas térmicas K/R, unidad de cómputo y verificación técnica previa a municipal.',
    tier: 'principal',
    profile: 'hybrid',
    category: 'architecture-design',
    includes: ['table', 'shape', 'connector', 'sticky'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'vistas',
      sampleCardCount: 7,
      skeletonCardCount: 2,
      keyProperties: [
        'Código',
        'Subsistema',
        'Etapa',
        'Unidad',
        'K (W/m²K)',
        'R (m²K/W)',
        'Masa (kg/m²)',
        'Verif. Térmica P07',
        'URL Documentación',
      ],
      lienzoHighlights: [
        'Deck Técnico Mapa + Especificaciones',
        'Tabla de códigos y metas K/R',
        'Diagrama Jerarquía de 3 Reglas',
        'Galería de detalles y fichas (PDF)',
      ],
      laneTag: 'obra',
    },
    buildObjects: () =>
      withDunePalette({
        objects: [
          {
            id: 'a11-fb-process',
            type: 'process',
            x: 60,
            y: 60,
            width: 560,
            height: 290,
            title: 'Jerarquía Estricta de Asignación (3 Reglas)',
            processNodes: [
              { id: 'r1', label: '¿Función Activa?', shape: 'decision', x: 30, y: 110 },
              { id: 'r2', label: 'SUB-04 Instalaciones', shape: 'end', x: 210, y: 30 },
              { id: 'r3', label: '¿Barrera Climática?', shape: 'decision', x: 210, y: 150 },
              { id: 'r4', label: 'SUB-02 Envolvente', shape: 'end', x: 390, y: 95 },
              { id: 'r5', label: 'Host Soporte (02/03/05)', shape: 'process', x: 390, y: 205 },
            ],
            processEdges: [
              { id: 'pe1', fromId: 'r1', toId: 'r2', label: 'Sí' },
              { id: 'pe2', fromId: 'r1', toId: 'r3', label: 'No' },
              { id: 'pe3', fromId: 'r3', toId: 'r4', label: 'Sí' },
              { id: 'pe4', fromId: 'r3', toId: 'r5', label: 'No' },
            ],
          },
          makeStickyNote(
            'a11-fb-sticky',
            660,
            60,
            380,
            180,
            'Fronteras clave:\n• Zócalos → SUB-05\n• Cielorrasos → SUB-03\n• Bajada pluvial → SUB-02 arriba / SUB-04 desde embocadura enterrada\n• E1 → Costo Indirecto (sin SUB)'
          ),
        ],
        connectors: [],
      }),
    buildHilo: (mode, now = Date.now()) => {
      const cardLabels = [
        makeLabel('lbl-a11-1', 'SUB-01 Estructura', DUNE_COLORS.blue, ARCH11_DEFAULT_PROPS),
        makeLabel('lbl-a11-2', 'SUB-02 Envolvente', DUNE_COLORS.terracotta, ARCH11_DEFAULT_PROPS),
        makeLabel('lbl-a11-3', 'SUB-03 Suelos y Cielorrasos', DUNE_COLORS.ochre, ARCH11_DEFAULT_PROPS),
        makeLabel('lbl-a11-4', 'SUB-04 Instalaciones', DUNE_COLORS.teal, ARCH11_DEFAULT_PROPS),
        makeLabel('lbl-a11-5', 'SUB-05 Tabiquería e Interior', DUNE_COLORS.plum, ARCH11_DEFAULT_PROPS),
      ];

      const makeA11Props = (
        prefix: string,
        codigo: string,
        sub: string,
        etapa: string,
        unidad: string,
        kVal: number,
        rVal: number,
        masa: number,
        verif: boolean,
        url: string
      ) => [
        makeProp(`${prefix}-1`, 'Código', 'text', codigo),
        makeProp(`${prefix}-2`, 'Subsistema', 'select', sub, ARCH11_SUBSISTEMAS),
        makeProp(`${prefix}-3`, 'Etapa', 'select', etapa, ARCH11_ETAPAS),
        makeProp(`${prefix}-4`, 'Unidad', 'select', unidad, ARCH11_UNIDADES),
        makeProp(`${prefix}-5`, 'K (W/m²K)', 'number', kVal),
        makeProp(`${prefix}-6`, 'R (m²K/W)', 'number', rVal),
        makeProp(`${prefix}-7`, 'Masa (kg/m²)', 'number', masa),
        makeProp(`${prefix}-8`, 'Verif. Térmica P07', 'checkbox', verif),
        makeProp(`${prefix}-9`, 'URL Documentación', 'url', url),
      ];

      const nodes =
        mode === 'skeleton'
          ? [
              makeCard({
                id: 'a11-s1',
                title: 'Elemento estructural base (SUB-01)',
                notes: 'Completar código único, unidad de cómputo y verificación técnica.',
                label: 'SUB-01 Estructura',
                status: 'Backlog',
                priority: 'High',
                x: 100,
                y: 160,
                startDelta: 0,
                dueDelta: 10,
                now,
                properties: makeA11Props(
                  'a11-s1',
                  'SUB01-E02-PLA-01',
                  'SUB-01 Estructura',
                  'E2',
                  'm³',
                  0,
                  0,
                  0,
                  false,
                  ''
                ),
              }),
              makeCard({
                id: 'a11-s2',
                title: 'Capa de envolvente térmica (SUB-02)',
                notes: 'Verificar transmitancia K y resistencia R antes de P08.',
                label: 'SUB-02 Envolvente',
                status: 'Backlog',
                priority: 'High',
                x: 420,
                y: 160,
                startDelta: 0,
                dueDelta: 10,
                now,
                properties: makeA11Props(
                  'a11-s2',
                  'SUB02-E05-EIF-01',
                  'SUB-02 Envolvente',
                  'E5',
                  'm²',
                  0,
                  0,
                  0,
                  false,
                  ''
                ),
              }),
            ]
          : [
              makeCard({
                id: 'a11-1',
                title: 'Platea de fundación HºAº H-25 e=20 cm',
                notes: 'Armadura doble malla y vigas de encadenado perimetral.',
                label: 'SUB-01 Estructura',
                status: 'Done',
                priority: 'High',
                x: 60,
                y: 215,
                startDelta: -10,
                dueDelta: -2,
                now,
                properties: makeA11Props(
                  'a11-1',
                  'SUB01-E02-PLA-01',
                  'SUB-01 Estructura',
                  'E2',
                  'm³',
                  0,
                  0,
                  480,
                  true,
                  'https://drive.ejemplo/sub01-platea.pdf'
                ),
              }),
              makeCard({
                id: 'a11-2',
                title: 'Muro exterior ladrillo cerámico 18 cm (E4.1)',
                notes: 'Soporte de inercia térmica interior bajo envolvente continua.',
                label: 'SUB-02 Envolvente',
                status: 'Done',
                priority: 'High',
                x: 380,
                y: 215,
                startDelta: -8,
                dueDelta: -1,
                now,
                properties: makeA11Props(
                  'a11-2',
                  'SUB02-E04-MUR-01',
                  'SUB-02 Envolvente',
                  'E4',
                  'm²',
                  0.92,
                  1.09,
                  240,
                  true,
                  ''
                ),
              }),
              makeCard({
                id: 'a11-3',
                title: 'Sistema aislante exterior EIFS EPS 100mm alta densidad',
                notes: 'Cumple meta IRAM muros K ≤ 0,23 W/m²K sin puentes térmicos.',
                label: 'SUB-02 Envolvente',
                status: 'In Progress',
                priority: 'High',
                x: 700,
                y: 60,
                startDelta: -2,
                dueDelta: 6,
                now,
                properties: makeA11Props(
                  'a11-3',
                  'SUB02-E05-EIF-01',
                  'SUB-02 Envolvente',
                  'E5',
                  'm²',
                  0.21,
                  4.76,
                  18,
                  true,
                  'https://drive.ejemplo/sub02-eifs.pdf'
                ),
              }),
              makeCard({
                id: 'a11-4',
                title: 'Cubierta chapa + aislación continua sobre faldón',
                notes: 'Aislación continua sobre cabriadas cumpliendo techo K ≤ 0,20.',
                label: 'SUB-02 Envolvente',
                status: 'In Progress',
                priority: 'High',
                x: 700,
                y: 370,
                startDelta: -2,
                dueDelta: 8,
                now,
                properties: makeA11Props(
                  'a11-4',
                  'SUB02-E05-CUB-01',
                  'SUB-02 Envolvente',
                  'E5',
                  'm²',
                  0.19,
                  5.26,
                  32,
                  true,
                  'https://drive.ejemplo/sub02-cubierta.pdf'
                ),
              }),
              makeCard({
                id: 'a11-5',
                title: 'Ventana DVH/TVH con RPT oscilobatiente tipo 01',
                notes: 'Doble contacto perimetral sin paños corredizos; sellado hermético.',
                label: 'SUB-02 Envolvente',
                status: 'In Progress',
                priority: 'High',
                x: 1020,
                y: 60,
                startDelta: 0,
                dueDelta: 10,
                now,
                properties: makeA11Props(
                  'a11-5',
                  'SUB02-E05-VEN-01',
                  'SUB-02 Envolvente',
                  'E5',
                  'u',
                  1.4,
                  0.71,
                  42,
                  true,
                  'https://drive.ejemplo/sub02-dvh.pdf'
                ),
              }),
              makeCard({
                id: 'a11-6',
                title: 'Carpeta de nivelación sobre circuitos PEX',
                notes: 'Mortero cementicio con aditivo plastificante para transferencia térmica.',
                label: 'SUB-03 Suelos y Cielorrasos',
                status: 'Backlog',
                priority: 'Medium',
                x: 1340,
                y: 370,
                startDelta: 5,
                dueDelta: 18,
                now,
                properties: makeA11Props(
                  'a11-6',
                  'SUB03-E07-CAR-01',
                  'SUB-03 Suelos/Ciel.',
                  'E7',
                  'm²',
                  0,
                  0,
                  115,
                  true,
                  ''
                ),
              }),
              makeCard({
                id: 'a11-7',
                title: 'Circuito tubería PEX losa radiante y colectores',
                notes: 'Pendiente verificación final de balance térmico por ambiente.',
                label: 'SUB-04 Instalaciones',
                status: 'Backlog',
                priority: 'High',
                x: 1020,
                y: 370,
                startDelta: 2,
                dueDelta: 14,
                now,
                properties: makeA11Props(
                  'a11-7',
                  'SUB04-E06-PEX-01',
                  'SUB-04 Instalaciones',
                  'E6',
                  'ml',
                  0,
                  0,
                  0,
                  false,
                  'https://drive.ejemplo/sub04-pex.pdf'
                ),
              }),
            ];

      const edges =
        mode === 'skeleton'
          ? [makeEdge('a11-se1', 'a11-s1', 'a11-s2')]
          : [
              makeEdge('a11-e1', 'a11-1', 'a11-2', { label: 'fundación/muro' }),
              makeEdge('a11-e2', 'a11-2', 'a11-3', { label: 'cierre/EIFS' }),
              makeEdge('a11-e3', 'a11-2', 'a11-4', { label: 'encuentro faldón' }),
              makeEdge('a11-e4', 'a11-3', 'a11-5', { label: 'sellado vano DVH' }),
              makeEdge('a11-e5', 'a11-7', 'a11-6', { label: 'PEX en carpeta SUB-03' }),
            ];

      return {
        nodes,
        edges,
        cardLabels,
        defaultView: 'mindmap',
        defaultMode: 'vistas',
        lienzo: withDunePalette({
          objects: [
            makeLiveBlock({
              id: 'a11-deck',
              viewKind: 'deck',
              deckSubViews: ['mindmap', 'doc'],
              x: 60,
              y: 60,
              width: 1180,
              height: 420,
              title: 'Deck Técnico: Mapa de Subsistemas (SUB-01..05) + Especificaciones Técnicas (Documento)',
            }),
            makeLiveBlock({
              id: 'a11-table',
              viewKind: 'table',
              x: 60,
              y: 510,
              width: 760,
              height: 320,
              title: 'Tabla de Códigos, Metas Térmicas K/R y Verificación P07',
              visibleColumns: [
                'Código',
                'Subsistema',
                'K (W/m²K)',
                'R (m²K/W)',
                'Verif. Térmica P07',
              ],
            }),
            makeStickyNote(
              'a11-sticky',
              860,
              510,
              380,
              170,
              'Fronteras clave:\n• Zócalos → SUB-05 · Cielorrasos → SUB-03\n• Bajada pluvial → SUB-02 arriba / SUB-04 desde embocadura enterrada\n• E1 → Costo Indirecto (Sin SUB)'
            ),
            makeLiveBlock({
              id: 'a11-gallery',
              viewKind: 'gallery',
              x: 60,
              y: 860,
              width: 620,
              height: 280,
              title: 'Galería de Detalles Constructivos y Fichas (PDF/Foto)',
            }),
            {
              id: 'a11-process',
              type: 'process',
              x: 720,
              y: 860,
              width: 520,
              height: 280,
              title: 'Jerarquía Estricta de Asignación (3 Reglas)',
              processNodes: [
                { id: 'p1', label: '¿Función Activa?', shape: 'decision', x: 24, y: 100 },
                { id: 'p2', label: 'SUB-04', shape: 'end', x: 190, y: 28 },
                { id: 'p3', label: '¿Barrera Climática?', shape: 'decision', x: 190, y: 140 },
                { id: 'p4', label: 'SUB-02', shape: 'end', x: 356, y: 84 },
                { id: 'p5', label: 'Host (02/03/05)', shape: 'process', x: 356, y: 194 },
              ],
              processEdges: [
                { id: 'pe1', fromId: 'p1', toId: 'p2', label: 'Sí' },
                { id: 'pe2', fromId: 'p1', toId: 'p3', label: 'No' },
                { id: 'pe3', fromId: 'p3', toId: 'p4', label: 'Sí' },
                { id: 'pe4', fromId: 'p3', toId: 'p5', label: 'No' },
              ],
            },
          ],
          connectors: [],
        }),
      };
    },
  },

  // --------------------------------------------------------------------------
  // #12 arch-ffe-deliverables
  // --------------------------------------------------------------------------
  {
    id: 'arch-ffe-deliverables',
    title: 'Especificaciones de Materiales, FF&E y Entregables de Diseño',
    description:
      'Gestiona terminaciones, mobiliario, artefactos y planos ejecutivos con Galería visual, costos unitarios ($ARS/USD), proveedores y ciclo de aprobación interna y del cliente.',
    tier: 'principal',
    profile: 'hybrid',
    category: 'architecture-design',
    includes: ['table', 'kanban', 'frame'],
    preview: {
      defaultView: 'gallery',
      defaultMode: 'vistas',
      sampleCardCount: 6,
      skeletonCardCount: 2,
      keyProperties: [
        'Tipo',
        'Ambiente / Subsistema',
        'Proveedor',
        'Cantidad',
        'Costo unitario',
        'Moneda',
        'En poder de',
        'URL Documentación',
      ],
      lienzoHighlights: [
        'Galería de Materiales, FF&E y Planos',
        'Tablero de Aprobación de Diseño',
        'Tabla de especificaciones y precios',
        'Gráfico de estado de aprobaciones',
      ],
      laneTag: 'hibrida',
    },
    buildObjects: () =>
      withDunePalette({
        objects: [
          ...makeFrameWithStickies(
            { x: 60, y: 60, width: 640, height: 220 },
            3,
            'Paleta de Materiales y FF&E',
            ['Revestimientos', 'Mobiliario Fijo', 'Iluminación y Grifería'],
            'a12-fb'
          ),
          makeStaticKanbanObject(
            'a12-fb-kanban',
            'Flujo de Aprobación de Diseño',
            ['Boceto / Selección', 'Revisión Interna', 'Revisión Cliente', 'Aprobado / Apto Obra'],
            [
              ['Luminarias riel LED'],
              ['Bajo mesada lenga', 'Planilla DVH'],
              ['Grifería baño principal'],
              ['Porcellanato 60×120', 'Legajo 1:50'],
            ],
            { x: 60, y: 310, width: 840, height: 320 }
          ),
        ],
        connectors: [],
      }),
    buildHilo: (mode, now = Date.now()) => {
      const cardLabels = [
        makeLabel('lbl-a12-1', 'Boceto / Selección', DUNE_COLORS.ochre, ARCH12_DEFAULT_PROPS),
        makeLabel('lbl-a12-2', 'Revisión Interna', DUNE_COLORS.blue, ARCH12_DEFAULT_PROPS),
        makeLabel('lbl-a12-3', 'Revisión Cliente', DUNE_COLORS.terracotta, ARCH12_DEFAULT_PROPS),
        makeLabel('lbl-a12-4', 'Aprobado / Apto Obra', DUNE_COLORS.teal, ARCH12_DEFAULT_PROPS),
      ];

      const makeA12Props = (
        prefix: string,
        tipo: string,
        amb: string,
        prov: string,
        cant: number,
        costo: number,
        moneda: string,
        enPoderDe: string,
        url: string
      ) => [
        makeProp(`${prefix}-1`, 'Tipo', 'select', tipo, ARCH12_TIPOS),
        makeProp(`${prefix}-2`, 'Ambiente / Subsistema', 'text', amb),
        makeProp(`${prefix}-3`, 'Proveedor', 'text', prov),
        makeProp(`${prefix}-4`, 'Cantidad', 'number', cant),
        makeProp(`${prefix}-5`, 'Costo unitario', 'number', costo),
        makeProp(`${prefix}-6`, 'Moneda', 'select', moneda, DEFAULT_CURRENCY_OPTIONS),
        makeProp(`${prefix}-7`, 'En poder de', 'user', enPoderDe),
        makeProp(`${prefix}-8`, 'URL Documentación', 'url', url),
      ];

      const nodes =
        mode === 'skeleton'
          ? [
              makeCard({
                id: 'a12-s1',
                title: 'Especificación de material / FF&E',
                notes: 'Cargar proveedor, cantidad, precio unitario y ficha técnica.',
                label: 'Boceto / Selección',
                status: 'Backlog',
                priority: 'Medium',
                x: 120,
                y: 140,
                startDelta: 0,
                dueDelta: 10,
                now,
                properties: makeA12Props(
                  'a12-s1',
                  'Material / Revestimiento',
                  '',
                  '',
                  0,
                  0,
                  'USD',
                  '@Estudio',
                  ''
                ),
              }),
              makeCard({
                id: 'a12-s2',
                title: 'Entregable de plano / legajo ejecutivo',
                notes: 'Adjuntar PDF o enlace a lámina para revisión interna.',
                label: 'Revisión Interna',
                status: 'Backlog',
                priority: 'High',
                x: 420,
                y: 140,
                startDelta: 0,
                dueDelta: 10,
                now,
                properties: makeA12Props(
                  'a12-s2',
                  'Plano / Legajo',
                  'General',
                  'Estudio',
                  1,
                  0,
                  'USD',
                  '@Estudio',
                  ''
                ),
              }),
            ]
          : [
              makeCard({
                id: 'a12-1',
                title: 'Porcellanato símil piedra 60×120 (Estar y Cocina)',
                notes: 'Antideslizante R10, junta rectificada 2 mm; muestra aprobada.',
                label: 'Aprobado / Apto Obra',
                status: 'Done',
                priority: 'High',
                x: 420,
                y: 390,
                startDelta: -10,
                dueDelta: -2,
                now,
                properties: makeA12Props(
                  'a12-1',
                  'Material / Revestimiento',
                  'Estar y Cocina / SUB-03',
                  'Cerámicos del Sur',
                  85,
                  34,
                  'USD',
                  '@Dirección',
                  'https://drive.ejemplo/porcellanato.pdf'
                ),
              }),
              makeCard({
                id: 'a12-2',
                title: 'Grifería monocomando negra mate baño principal',
                notes: 'Esperando definición de acabado final por parte del comitente.',
                label: 'Revisión Cliente',
                status: 'In Progress',
                priority: 'Medium',
                x: 760,
                y: 390,
                startDelta: -2,
                dueDelta: 5,
                now,
                properties: makeA12Props(
                  'a12-2',
                  'Artefacto / Grifería',
                  'Baño Principal / SUB-04',
                  'Sanitarios Patagonia',
                  3,
                  295000,
                  '$ARS',
                  '@Comitente',
                  ''
                ),
              }),
              makeCard({
                id: 'a12-3',
                title: 'Bajo mesada y alacenas en lenga natural (SUB-05)',
                notes: 'Verificando herrajes cierre suave y encuentros con mesada.',
                label: 'Revisión Interna',
                status: 'In Progress',
                priority: 'High',
                x: 760,
                y: 80,
                startDelta: -1,
                dueDelta: 7,
                now,
                properties: makeA12Props(
                  'a12-3',
                  'Mobiliario Fijo',
                  'Cocina / SUB-05',
                  'Carpintería Fueguina',
                  1,
                  6400,
                  'USD',
                  '@Estudio',
                  ''
                ),
              }),
              makeCard({
                id: 'a12-4',
                title: 'Luminarias riel LED cálido 3000K',
                notes: 'Selección de spots orientables dimeables para estar y galería.',
                label: 'Boceto / Selección',
                status: 'Backlog',
                priority: 'Medium',
                x: 1100,
                y: 235,
                startDelta: 2,
                dueDelta: 12,
                now,
                properties: makeA12Props(
                  'a12-4',
                  'Iluminación',
                  'Estar / SUB-04',
                  'Luz Austral',
                  12,
                  68000,
                  '$ARS',
                  '@Estudio',
                  ''
                ),
              }),
              makeCard({
                id: 'a12-5',
                title: 'Legajo Ejecutivo — Plantas y Cortes 1:50 (P08)',
                notes: 'Juego completo visado y listo para emisión a obra.',
                label: 'Aprobado / Apto Obra',
                status: 'Done',
                priority: 'High',
                x: 80,
                y: 235,
                startDelta: -14,
                dueDelta: -5,
                now,
                properties: makeA12Props(
                  'a12-5',
                  'Plano / Legajo',
                  'General',
                  'Estudio',
                  1,
                  0,
                  'USD',
                  '@Dirección',
                  'https://drive.ejemplo/legajo-1-50.pdf'
                ),
              }),
              makeCard({
                id: 'a12-6',
                title: 'Planilla y Detalles de Carpinterías DVH (P15)',
                notes: 'Revisión de encuentros de premarcos y sellado en vanos.',
                label: 'Revisión Interna',
                status: 'In Progress',
                priority: 'High',
                x: 420,
                y: 80,
                startDelta: 0,
                dueDelta: 6,
                now,
                properties: makeA12Props(
                  'a12-6',
                  'Plano / Legajo',
                  'SUB-02 Envolvente',
                  'Estudio',
                  1,
                  0,
                  'USD',
                  '@Estudio',
                  'https://drive.ejemplo/carpinterias-p15.pdf'
                ),
              }),
            ];

      const edges =
        mode === 'skeleton'
          ? [makeEdge('a12-se1', 'a12-s2', 'a12-s1', { label: 'Especificación', strokeStyle: 'solid' })]
          : [
              makeEdge('a12-e1', 'a12-5', 'a12-6', { label: 'Detalles P15', strokeStyle: 'solid' }),
              makeEdge('a12-e2', 'a12-5', 'a12-1', { label: 'Revestimientos', strokeStyle: 'solid' }),
              makeEdge('a12-e3', 'a12-1', 'a12-3', { label: 'Cocina', strokeStyle: 'solid' }),
              makeEdge('a12-e4', 'a12-1', 'a12-2', { label: 'Baño', strokeStyle: 'solid' }),
              makeEdge('a12-e5', 'a12-3', 'a12-4', { label: 'Iluminación', strokeStyle: 'solid' }),
            ];

      return {
        nodes,
        edges,
        cardLabels,
        defaultView: 'gallery',
        defaultMode: 'vistas',
        lienzo: withDunePalette({
          objects: [
            makeLiveBlock({
              id: 'a12-gallery',
              viewKind: 'gallery',
              x: 60,
              y: 60,
              width: 680,
              height: 360,
              title: 'Galería de Materiales, FF&E y Planos (Foto / PDF)',
            }),
            makeLiveBlock({
              id: 'a12-kanban',
              viewKind: 'kanban',
              groupBy: 'label',
              columnOrder: [
                'Boceto / Selección',
                'Revisión Interna',
                'Revisión Cliente',
                'Aprobado / Apto Obra',
              ],
              x: 780,
              y: 60,
              width: 540,
              height: 360,
              title: 'Flujo de Aprobación de Diseño',
            }),
            makeLiveBlock({
              id: 'a12-table',
              viewKind: 'table',
              x: 60,
              y: 450,
              width: 920,
              height: 300,
              title: 'Planilla de Especificaciones, Proveedores y Precios',
              visibleColumns: ['Tipo', 'Proveedor', 'Cantidad', 'Costo unitario', 'Moneda'],
            }),
            makeBoundChart({
              id: 'a12-chart',
              chartKind: 'donut',
              mode: 'by-label',
              x: 1020,
              y: 450,
              width: 300,
              height: 300,
              title: 'Estado de Aprobaciones',
            }),
            {
              id: 'a12-rollup',
              type: 'nudo-rollup',
              x: 1360,
              y: 450,
              width: 400,
              height: 300,
              title: 'Presupuesto FF&E Valorizado por Moneda',
              nudoRollupConfig: {
                autoGroupCurrency: true,
                metrics: [
                  { id: 'a12m1', key: 'items', label: 'Ítems', kind: 'aggregate', op: 'count', format: 'integer' },
                  { id: 'a12m2', key: 'cantidad', label: 'Cantidad total', kind: 'aggregate', op: 'sum', column: 'Cantidad', format: 'number' },
                  { id: 'a12m3', key: 'valorizado', label: 'Total Valorizado', kind: 'aggregate', op: 'sum_product', column: 'Cantidad', columnB: 'Costo unitario', format: 'currency' },
                ],
              },
            },
          ],
          connectors: [
            {
              id: 'a12-nudo-rollup',
              fromId: 'a12-table',
              toId: 'a12-rollup',
              kind: 'nudo',
              curve: 'elbow',
              label: 'FF&E',
              nudo: { mode: 'data' },
            },
          ],
        }),
      };
    },
  },
];
