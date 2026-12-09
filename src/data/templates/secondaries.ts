import type { LienzoConnector, LienzoObject } from '../../types/lienzo';
import { DUNE_COLORS, DUNE_STICKY_PALETTE, withDunePalette } from './builders';
import type { TemplateBuildResult, TemplateDefinition } from './types';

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
    color: i === 0 ? DUNE_COLORS.terracotta : DUNE_COLORS.cardWarm,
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

export const SECONDARY_TEMPLATES: TemplateDefinition[] = [
  // =========================================================================
  // ESTRATEGIA Y NEGOCIO (6)
  // =========================================================================
  {
    id: 'swot-analysis',
    title: 'Análisis FODA',
    description: 'Fortalezas, Oportunidades, Debilidades y Amenazas en cuatro cuadrantes.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'strategy-business',
    includes: ['sticky', 'frame'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['Cuadrícula 2×2 de notas adhesivas'],
    },
    buildObjects: () =>
      makeStickyGrid(['Fortalezas', 'Debilidades', 'Oportunidades', 'Amenazas'], 2),
  },
  {
    id: 'business-model-canvas',
    title: 'Lienzo de modelo de negocio',
    description: 'Los nueve bloques clave para estructurar una propuesta comercial.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'strategy-business',
    includes: ['sticky', 'frame'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['9 bloques estratégicos en cuadrícula 3×3'],
    },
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
    title: 'Lienzo Lean',
    description: 'Plan de negocio ágil en una sola vista para nuevos productos y servicios.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'strategy-business',
    includes: ['sticky', 'frame'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['9 bloques de hipótesis y métricas'],
    },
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
    id: 'value-proposition-canvas',
    title: 'Lienzo de propuesta de valor',
    description: 'Alinea trabajos, frustraciones y alegrías del cliente con tu oferta.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'strategy-business',
    includes: ['sticky'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['6 notas de perfil de cliente y mapa de valor'],
    },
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
    id: 'decision-matrix',
    title: 'Matriz de decisión',
    description: 'Evalúa alternativas con criterios ponderados y puntaje comparativo.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'strategy-business',
    includes: ['table'],
    preview: {
      defaultView: 'table',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['Tabla ponderada editable'],
    },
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
    id: 'okrs',
    title: 'Tabla de OKRs',
    description: 'Objetivos trimestrales con resultados clave medibles y estado.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'strategy-business',
    includes: ['table'],
    preview: {
      defaultView: 'table',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['Tabla de objetivos y resultados clave'],
    },
    buildObjects: () =>
      makeTableTemplate(
        'OKRs',
        ['Objetivo', 'Resultado clave 1', 'Resultado clave 2', 'Estado'],
        [['Lanzar versión estable', '100% alcance cumplido', '0 bloqueadores críticos', 'En curso']]
      ),
  },

  // =========================================================================
  // DIAGRAMAS Y PROCESOS (6)
  // =========================================================================
  {
    id: 'flowchart',
    title: 'Diagrama de flujo',
    description: 'Secuencia visual desde inicio, paso de proceso y decisión hasta cierre.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'diagrams-process',
    includes: ['shape', 'connector'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['4 formas conectadas secuencialmente'],
    },
    buildObjects: () => makeFlow(['Inicio', 'Paso de proceso', '¿Decisión?', 'Fin']),
  },
  {
    id: 'sipoc',
    title: 'Diagrama SIPOC',
    description: 'Proveedores, Entradas, Proceso, Salidas y Clientes en flujo continuo.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'diagrams-process',
    includes: ['shape', 'connector'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['Flujo de 5 bloques SIPOC'],
    },
    buildObjects: () =>
      makeFlow(['Proveedores', 'Entradas', 'Proceso', 'Salidas', 'Clientes']),
  },
  {
    id: 'value-stream-map',
    title: 'Mapa de flujo de valor',
    description: 'Visualiza el recorrido completo desde proveedor hasta cliente final.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'diagrams-process',
    includes: ['shape', 'connector'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['5 etapas conectadas de cadena de valor'],
    },
    buildObjects: () =>
      makeFlow(['Proveedor', 'Recepción', 'Ensamble', 'Calidad', 'Cliente']),
  },
  {
    id: '5-whys',
    title: 'Los 5 Porqués',
    description: 'Cadena causal desde un síntoma visible hasta la causa raíz.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'diagrams-process',
    includes: ['shape', 'connector'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['Cadena de 5 pasos hacia causa raíz'],
    },
    buildObjects: () =>
      makeFlow(['Problema', '¿Por qué 1?', '¿Por qué 2?', '¿Por qué 3?', 'Causa raíz']),
  },
  {
    id: 'a3-report',
    title: 'Informe A3',
    description: 'Resolución estructurada de problemas en seis bloques claros.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'diagrams-process',
    includes: ['sticky', 'frame'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['6 notas de diagnóstico y contramedidas'],
    },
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
    id: 'mind-map',
    title: 'Mapa mental base',
    description: 'Idea central con ramificaciones conectadas directamente en el Lienzo.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'diagrams-process',
    includes: ['shape', 'connector'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['Tema central con ramas conectadas'],
    },
    buildObjects: () => makeFlow(['Tema central', 'Rama 1', 'Subrama A']),
  },

  // =========================================================================
  // IDEACIÓN Y REUNIONES (6)
  // =========================================================================
  {
    id: 'brainstorm',
    title: 'Lluvia de ideas',
    description: 'Cuadrícula rápida de notas adhesivas para capturar ideas sin fricción.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'ideation-meetings',
    includes: ['sticky'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['6 notas adhesivas listas para ideación'],
    },
    buildObjects: () =>
      makeStickyGrid(['Idea 1', 'Idea 2', 'Idea 3', 'Idea 4', 'Idea 5', 'Idea 6'], 3),
  },
  {
    id: 'affinity-diagram',
    title: 'Diagrama de afinidad',
    description: 'Agrupa observaciones de campo en temáticas emergentes.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'ideation-meetings',
    includes: ['sticky', 'frame'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['3 temas y notas de observaciones'],
    },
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
    id: 'meeting-agenda',
    title: 'Agenda de reunión',
    description: 'Temario, notas de debate, decisiones y próximos pasos.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'ideation-meetings',
    includes: ['sticky'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['4 bloques de minuta y acuerdos'],
    },
    buildObjects: () =>
      makeStickyGrid(['Agenda', 'Notas de conversación', 'Decisiones', 'Acciones'], 2),
  },
  {
    id: '1-1-meeting-notes',
    title: 'Notas de reunión 1:1',
    description: 'Logros, desafíos, retroalimentación y compromisos acordados.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'ideation-meetings',
    includes: ['sticky'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['4 notas de seguimiento individual'],
    },
    buildObjects: () =>
      makeStickyGrid(['Logros', 'Desafíos', 'Retroalimentación', 'Acciones'], 2),
  },
  {
    id: 'sprint-retrospective',
    title: 'Retrospectiva de ciclo de trabajo',
    description: 'Qué salió bien, qué mejorar y acciones concretas para el próximo ciclo.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'ideation-meetings',
    includes: ['sticky', 'frame'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['Cuadrícula de balance y mejoras'],
    },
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
    id: 'impact-effort-matrix',
    title: 'Matriz Impacto / Esfuerzo',
    description: 'Prioriza iniciativas cruzando el impacto esperado frente al esfuerzo.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'ideation-meetings',
    includes: ['frame', 'sticky'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['4 cuadrantes de priorización'],
    },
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

  // =========================================================================
  // PRODUCTO, UX E INVESTIGACIÓN (6)
  // =========================================================================
  {
    id: 'customer-journey-map',
    title: 'Mapa de recorrido del cliente',
    description: 'Etapas del cliente cruzadas con acciones, emociones y oportunidades.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'product-research',
    includes: ['table'],
    preview: {
      defaultView: 'table',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['Tabla de etapas, acciones y emociones'],
    },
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
    tier: 'secundaria',
    profile: 'canvas',
    category: 'product-research',
    includes: ['sticky'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['4 cuadrantes de empatía'],
    },
    buildObjects: () => makeStickyGrid(['Dice', 'Piensa', 'Hace', 'Siente'], 2),
  },
  {
    id: 'user-persona',
    title: 'Perfil de usuario',
    description: 'Nombre y rol, objetivos, frustraciones, biografía y cita representativa.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'product-research',
    includes: ['sticky'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['4 bloques de ficha de usuario'],
    },
    buildObjects: () =>
      makeStickyGrid(['Nombre y rol', 'Objetivos', 'Frustraciones', 'Biografía y cita'], 2),
  },
  {
    id: 'user-story-map',
    title: 'Mapa de historias de usuario',
    description: 'Actividades principales organizadas en columnas priorizadas.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'product-research',
    includes: ['kanban'],
    preview: {
      defaultView: 'kanban',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['Tablero de recorrido e historias'],
    },
    buildObjects: () =>
      makeKanbanTemplate(
        'Mapa de historias',
        ['Descubrir', 'Incorporación', 'Crear', 'Exportar'],
        [['Portada clara'], ['Primer Hilo'], ['Agregar bloques'], ['Descargar JSON']]
      ),
  },
  {
    id: 'research-plan',
    title: 'Plan de investigación',
    description: 'Pregunta, hipótesis, método, participantes y plan de análisis.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'product-research',
    includes: ['sticky'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['5 notas de protocolo de estudio'],
    },
    buildObjects: () =>
      makeStickyGrid(
        ['Pregunta de investigación', 'Hipótesis', 'Método', 'Participantes', 'Plan de análisis'],
        3
      ),
  },
  {
    id: 'interview-synthesis',
    title: 'Síntesis de entrevistas',
    description: 'Observaciones, puntos de dolor, necesidades e ideas emergentes.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'product-research',
    includes: ['sticky'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['4 bloques de síntesis cualitativa'],
    },
    buildObjects: () =>
      makeStickyGrid(['Observaciones', 'Puntos de dolor', 'Necesidades', 'Ideas'], 2),
  },

  // =========================================================================
  // COMERCIAL Y MARKETING (3)
  // =========================================================================
  {
    id: 'sales-pipeline',
    title: 'Embudo de ventas',
    description: 'Mueve oportunidades comerciales entre etapas como tarjetas.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'commercial-marketing',
    includes: ['kanban'],
    preview: {
      defaultView: 'kanban',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['Tablero comercial de 4 etapas'],
    },
    buildObjects: () =>
      makeKanbanTemplate(
        'Embudo de ventas',
        ['Prospecto', 'Calificado', 'Propuesta', 'Ganado'],
        [['Estudio Austral'], ['Constructora Sur'], ['Grupo Andino'], ['Casa Lenga']]
      ),
  },
  {
    id: 'content-calendar',
    title: 'Calendario de contenidos',
    description: 'Planifica publicaciones semanales por canal editorial.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'commercial-marketing',
    includes: ['table'],
    preview: {
      defaultView: 'table',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['Matriz semanal de canales'],
    },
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
    id: 'campaign-brief',
    title: 'Brief de campaña',
    description: 'Objetivo, audiencia, mensaje clave, canales y métricas de éxito.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'commercial-marketing',
    includes: ['sticky'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['5 notas de estrategia de campaña'],
    },
    buildObjects: () =>
      makeStickyGrid(
        ['Objetivo', 'Audiencia', 'Mensaje clave', 'Canales', 'Métricas de éxito'],
        3
      ),
  },

  // =========================================================================
  // INMOBILIARIA, LOGÍSTICA Y PERSONAL (6)
  // =========================================================================
  {
    id: 'property-comparison',
    title: 'Comparativa de propiedades',
    description: 'Compara inmuebles por dirección, precio, superficie y observaciones.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'other-visual',
    includes: ['table'],
    preview: {
      defaultView: 'table',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['Tabla comparativa de inmuebles'],
    },
    buildObjects: () =>
      makeTableTemplate(
        'Comparativa de propiedades',
        ['Dirección', 'Precio', 'Superficie', 'Notas'],
        [
          ['Roble 123', '$450.000', '165 m²', 'Cocina renovada'],
          ['Pino 45', '$490.000', '195 m²', 'Jardín amplio'],
        ]
      ),
  },
  {
    id: 'deal-pipeline',
    title: 'Embudo inmobiliario',
    description: 'Prospecto → visita → oferta → cierre.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'other-visual',
    includes: ['kanban'],
    preview: {
      defaultView: 'kanban',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['Kanban de operaciones inmobiliarias'],
    },
    buildObjects: () =>
      makeKanbanTemplate(
        'Operaciones inmobiliarias',
        ['Prospecto', 'Visita', 'Oferta', 'Cerrado'],
        [['Roble 123'], ['Pino 45'], ['Olmo 88'], ['Arce 10']]
      ),
  },
  {
    id: 'transaction-checklist',
    title: 'Flujo de escrituración',
    description: 'Oferta → inspección → financiación → cierre.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'other-visual',
    includes: ['shape', 'connector'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['Flujo de 4 hitos de cierre'],
    },
    buildObjects: () => makeFlow(['Oferta', 'Inspección', 'Financiación', 'Cierre']),
  },
  {
    id: 'shipment-tracker',
    title: 'Seguimiento de envíos',
    description: 'Cargas por origen, destino, transportista y estado.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'other-visual',
    includes: ['table'],
    preview: {
      defaultView: 'table',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['Tabla de seguimiento logístico'],
    },
    buildObjects: () =>
      makeTableTemplate(
        'Control de envíos',
        ['Origen', 'Destino', 'Transportista', 'Estado'],
        [['Puerto Sur', 'Centro Norte', 'Carga Austral', 'En progreso']]
      ),
  },
  {
    id: 'weekly-planner',
    title: 'Planificador semanal',
    description: 'Organiza tus bloques de tiempo de lunes a viernes.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'other-visual',
    includes: ['kanban'],
    preview: {
      defaultView: 'kanban',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['5 columnas de lunes a viernes'],
    },
    buildObjects: () =>
      makeKanbanTemplate(
        'Plan semanal',
        ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes'],
        [['Trabajo profundo'], ['Sincronización'], ['Revisión'], ['Construcción'], ['Cierre']]
      ),
  },
  {
    id: 'vision-board',
    title: 'Tablero de visión',
    description: 'Metas e inspiración organizadas por áreas de vida.',
    tier: 'secundaria',
    profile: 'canvas',
    category: 'other-visual',
    includes: ['sticky'],
    preview: {
      defaultView: 'mindmap',
      defaultMode: 'lienzo',
      sampleCardCount: 0,
      skeletonCardCount: 0,
      keyProperties: [],
      lienzoHighlights: ['4 bloques de metas personales'],
    },
    buildObjects: () =>
      makeStickyGrid(['Salud', 'Carrera', 'Aprendizaje', 'Relaciones'], 2),
  },
];
