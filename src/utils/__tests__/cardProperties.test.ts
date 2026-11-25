import { describe, expect, it } from 'vitest';
import type { CardLabelDef, WeaveCardNode, WeaveEdge } from '../../data/store';
import {
  collectTablePropertyColumns,
  computeSystemPropertyDisplay,
  createDefaultProperty,
  upsertCardPropertyValue,
} from '../cardProperties';

const baseCard = (overrides: Partial<WeaveCardNode> = {}): WeaveCardNode => ({
  id: 'card-123456789',
  title: 'Tarjeta de prueba',
  notes: '',
  x: 0,
  y: 0,
  color: '#f4e8d0',
  status: 'Backlog',
  priority: 'Medium',
  startDate: '2026-11-01',
  dueDate: '2026-11-10',
  tags: [],
  kind: 'card',
  createdAt: Date.UTC(2026, 10, 15),
  ...overrides,
});

describe('cardProperties', () => {
  it('recolecta propiedades de tarjetas, etiquetas y columnas extra sin duplicados', () => {
    const nodes: WeaveCardNode[] = [
      baseCard({
        properties: [
          { id: 'p1', name: 'Responsable', type: 'user', value: '@ana' },
          {
            id: 'p2',
            name: 'Fase',
            type: 'select',
            value: 'Beta',
            options: ['Alfa', 'Beta'],
          },
        ],
      }),
      baseCard({
        id: 'card-2',
        properties: [
          {
            id: 'p3',
            name: 'fase',
            type: 'select',
            value: 'Lanzamiento',
            options: ['Lanzamiento'],
          },
        ],
      }),
    ];

    const labels: CardLabelDef[] = [
      {
        id: 'lbl-1',
        name: 'componente',
        color: '#3b82f6',
        defaultProperties: [
          { name: 'Fecha', type: 'date' },
          { name: 'Responsable', type: 'user' },
        ],
      },
    ];

    const extra = [
      { id: 'prop:Presupuesto', name: 'Presupuesto', type: 'number' as const, isSystem: false },
    ];

    const cols = collectTablePropertyColumns(nodes, labels, extra);
    expect(cols.map((c) => c.name)).toEqual(['Responsable', 'Fase', 'Fecha', 'Presupuesto']);
    const faseCol = cols.find((c) => c.name === 'Fase');
    expect(faseCol?.options).toEqual(['Alfa', 'Beta', 'Lanzamiento']);
  });

  it('actualiza una propiedad existente e inserta una nueva de forma inmutable', () => {
    const node = baseCard({
      properties: [{ id: 'p1', name: 'Prioridad extra', type: 'text', value: 'Inicial' }],
    });

    const updated = upsertCardPropertyValue(
      node,
      { id: 'prop:Prioridad extra', name: 'Prioridad extra', type: 'text', isSystem: false },
      'Actualizada'
    );
    expect(updated).toHaveLength(1);
    expect(updated[0].value).toBe('Actualizada');
    expect(node.properties?.[0].value).toBe('Inicial');

    const added = upsertCardPropertyValue(
      node,
      { id: 'prop:Verificado', name: 'Verificado', type: 'checkbox', isSystem: false },
      true
    );
    expect(added).toHaveLength(2);
    expect(added[1].name).toBe('Verificado');
    expect(added[1].value).toBe(true);
  });

  it('calcula correctamente las propiedades de sistema', () => {
    const node = baseCard({
      media: { kind: 'pdf', url: 'https://example.com/spec.pdf' },
      checklist: [
        { id: 'c1', text: 'Paso 1', done: true },
        { id: 'c2', text: 'Paso 2', done: false },
      ],
    });
    const edges: WeaveEdge[] = [
      { id: 'e1', source: node.id, target: 'other-1', kind: 'branch' },
      { id: 'e2', source: 'other-2', target: node.id, kind: 'arrow' },
    ];

    expect(computeSystemPropertyDisplay(node, edges, 'card_id')).toBe('card-123');
    expect(computeSystemPropertyDisplay(node, edges, 'media_type')).toBe('PDF');
    expect(computeSystemPropertyDisplay(node, edges, 'sub_cards')).toBe('1 subtarjeta');
    expect(computeSystemPropertyDisplay(node, edges, 'connections')).toBe('2');
    expect(computeSystemPropertyDisplay(node, [], 'sub_cards')).toBe('1/2 ítems');
    expect(computeSystemPropertyDisplay(node, edges, 'created_time')).not.toBe('—');
  });

  it('crea propiedades por defecto con valores iniciales válidos', () => {
    const numProp = createDefaultProperty('Costo', 'number', '2026-11-25');
    expect(numProp.value).toBe(0);

    const selProp = createDefaultProperty('Estado QA', 'select', '2026-11-25');
    expect(selProp.options?.length).toBe(3);

    const sysProp = createDefaultProperty('', 'card_id', '2026-11-25');
    expect(sysProp.name).toBe('ID de tarjeta');
    expect(sysProp.value).toBeUndefined();
  });
});
