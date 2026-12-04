import type { LienzoConnector, LienzoObject } from '../types/lienzo';

function generateUuidV4(): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return cryptoObj.randomUUID();
  }
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    cryptoObj.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
    return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10, 16).join('')}`;
  }
  const timePart = Date.now().toString(16).padStart(12, '0');
  const randPart = Math.random().toString(16).slice(2, 14).padEnd(12, '0');
  return `${timePart.slice(0, 8)}-${timePart.slice(8, 12)}-4${randPart.slice(0, 3)}-8${randPart.slice(3, 6)}-${randPart.slice(6, 12)}${Math.random().toString(16).slice(2, 8).padEnd(6, '0')}`;
}

export function newId(prefix?: string): string {
  const uuid = generateUuidV4();
  return prefix ? `${prefix}-${uuid}` : uuid;
}

export interface RemapIdsResult {
  objects: LienzoObject[];
  connectors: LienzoConnector[];
  idMap: Record<string, string>;
}

export function cloneAndRemapObject(
  obj: LienzoObject,
  mappedId: string
): LienzoObject {
  const cloned: LienzoObject = {
    ...obj,
    id: mappedId,
  };

  if (obj.rows) {
    cloned.rows = obj.rows.map((row) => [...row]);
  }
  if (obj.columnOrder) {
    cloned.columnOrder = [...obj.columnOrder];
  }
  if (obj.visibleColumns) {
    cloned.visibleColumns = [...obj.visibleColumns];
  }
  if (obj.filterLabels) {
    cloned.filterLabels = [...obj.filterLabels];
  }
  if (obj.deckSubViews) {
    cloned.deckSubViews = [...obj.deckSubViews];
  }
  if (obj.flowchartArrowDirs) {
    cloned.flowchartArrowDirs = [...obj.flowchartArrowDirs];
  }
  if (obj.chartSeriesLabels) {
    cloned.chartSeriesLabels = [obj.chartSeriesLabels[0], obj.chartSeriesLabels[1]];
  }
  if (obj.chartData) {
    cloned.chartData = obj.chartData.map((d) => ({ ...d }));
  }
  if (obj.chartBinding) {
    cloned.chartBinding = {
      ...obj.chartBinding,
      ...(obj.chartBinding.filterLabels
        ? { filterLabels: [...obj.chartBinding.filterLabels] }
        : {}),
    };
  }
  if (obj.points) {
    cloned.points = obj.points.map((pt) => ({ ...pt }));
  }
  if (obj.kanbanColumns) {
    cloned.kanbanColumns = obj.kanbanColumns.map((col) => ({
      ...col,
      id: newId('col'),
      cards: col.cards.map((card) => ({
        ...card,
        id: newId('kcard'),
      })),
    }));
  }
  if (obj.ganttTasks) {
    cloned.ganttTasks = obj.ganttTasks.map((task) => ({
      ...task,
      id: newId('gtask'),
    }));
  }
  if (obj.hubRecords) {
    cloned.hubRecords = obj.hubRecords.map((rec) => ({
      ...rec,
      id: newId('hrec'),
    }));
  }
  if (obj.calendarEvents) {
    cloned.calendarEvents = obj.calendarEvents.map((ev) => ({
      ...ev,
      id: newId('cevt'),
    }));
  }
  if (obj.processNodes || obj.processEdges) {
    const pNodeMap: Record<string, string> = {};
    if (obj.processNodes) {
      cloned.processNodes = obj.processNodes.map((pn) => {
        const nextNodeId = newId('pnode');
        pNodeMap[pn.id] = nextNodeId;
        return { ...pn, id: nextNodeId };
      });
    }
    if (obj.processEdges) {
      cloned.processEdges = obj.processEdges.map((pe) => ({
        ...pe,
        id: newId('pedge'),
        fromId: pNodeMap[pe.fromId] ?? pe.fromId,
        toId: pNodeMap[pe.toId] ?? pe.toId,
      }));
    }
  }

  return cloned;
}

export function remapIds(
  objects: LienzoObject[],
  connectors: LienzoConnector[] = []
): RemapIdsResult {
  const idMap: Record<string, string> = {};

  for (const obj of objects) {
    idMap[obj.id] = newId('obj');
  }

  const nextObjects = objects.map((obj) => cloneAndRemapObject(obj, idMap[obj.id]));

  const nextConnectors = connectors.map((conn) => ({
    ...conn,
    id: newId('conn'),
    fromId: idMap[conn.fromId] ?? conn.fromId,
    toId: idMap[conn.toId] ?? conn.toId,
  }));

  return {
    objects: nextObjects,
    connectors: nextConnectors,
    idMap,
  };
}
