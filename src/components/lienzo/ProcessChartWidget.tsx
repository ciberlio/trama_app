import React, { useRef, useState } from 'react';
import { t } from '../../i18n/es';
import type { LienzoObject, ProcessEdge, ProcessNode, ProcessShape } from '../../types/lienzo';
import { newId } from '../../utils/ids';

interface ProcessChartWidgetProps {
  obj: LienzoObject;
  readOnly: boolean;
  onUpdate: (id: string, patch: Partial<LienzoObject>) => void;
}

export const DEFAULT_PROCESS_NODES: ProcessNode[] = [
  { id: 'n1', label: 'Inicio', shape: 'start', x: 20, y: 82 },
  { id: 'n2', label: 'Ejecutar', shape: 'process', x: 140, y: 78 },
  { id: 'n3', label: '¿Aprobado?', shape: 'decision', x: 282, y: 72 },
  { id: 'n4', label: 'Ajustar', shape: 'process', x: 426, y: 24 },
  { id: 'n5', label: 'Listo', shape: 'end', x: 426, y: 126 },
];

export const DEFAULT_PROCESS_EDGES: ProcessEdge[] = [
  { id: 'e1', fromId: 'n1', toId: 'n2' },
  { id: 'e2', fromId: 'n2', toId: 'n3' },
  { id: 'e3', fromId: 'n3', toId: 'n4', label: 'No' },
  { id: 'e4', fromId: 'n3', toId: 'n5', label: 'Sí' },
  { id: 'e5', fromId: 'n4', toId: 'n2' },
];

const NODE_W = 104;
const NODE_H = 44;

function nodeCenter(n: ProcessNode) {
  return { x: n.x + NODE_W / 2, y: n.y + NODE_H / 2 };
}

export const ProcessChartWidget: React.FC<ProcessChartWidgetProps> = ({
  obj,
  readOnly,
  onUpdate,
}) => {
  const baseNodes =
    obj.processNodes && obj.processNodes.length > 0 ? obj.processNodes : DEFAULT_PROCESS_NODES;
  const edges =
    obj.processEdges && obj.processEdges.length > 0 ? obj.processEdges : DEFAULT_PROCESS_EDGES;

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(baseNodes[0]?.id || null);
  const [linkingFrom, setLinkingFrom] = useState<string | null>(null);
  const [dragPos, setDragPos] = useState<{ id: string; x: number; y: number } | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    lastX: number;
    lastY: number;
    moved: boolean;
  } | null>(null);

  const nodes = dragPos
    ? baseNodes.map((n) => (n.id === dragPos.id ? { ...n, x: dragPos.x, y: dragPos.y } : n))
    : baseNodes;

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || null;

  const save = (nextNodes: ProcessNode[], nextEdges: ProcessEdge[] = edges) => {
    onUpdate(obj.id, { processNodes: nextNodes, processEdges: nextEdges });
  };

  const handleNodePointerDown = (e: React.PointerEvent, node: ProcessNode) => {
    e.stopPropagation();
    if (linkingFrom && linkingFrom !== node.id) {
      const nextEdges = [
        ...edges,
        { id: newId('pe'), fromId: linkingFrom, toId: node.id },
      ];
      save(baseNodes, nextEdges);
      setLinkingFrom(null);
      setSelectedNodeId(node.id);
      return;
    }

    setSelectedNodeId(node.id);
    if (readOnly) return;

    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragRef.current = {
      id: node.id,
      startX: e.clientX,
      startY: e.clientY,
      origX: node.x,
      origY: node.y,
      lastX: node.x,
      lastY: node.y,
      moved: false,
    };
  };

  const handleStagePointerMove = (e: React.PointerEvent) => {
    const st = dragRef.current;
    if (!st) return;
    e.stopPropagation();
    const rect = stageRef.current?.getBoundingClientRect();
    const scaleX = rect && rect.width > 0 ? rect.width / stageRef.current!.offsetWidth : 1;
    const dx = (e.clientX - st.startX) / (scaleX || 1);
    const dy = (e.clientY - st.startY) / (scaleX || 1);
    const nx = Math.max(6, Math.round(st.origX + dx));
    const ny = Math.max(6, Math.round(st.origY + dy));
    if (nx !== st.origX || ny !== st.origY) {
      st.moved = true;
    }
    st.lastX = nx;
    st.lastY = ny;
    setDragPos({ id: st.id, x: nx, y: ny });
  };

  const handleStagePointerUp = () => {
    const st = dragRef.current;
    if (!st) return;
    dragRef.current = null;
    setDragPos(null);
    if (st.moved) {
      const nextNodes = baseNodes.map((n) =>
        n.id === st.id ? { ...n, x: st.lastX, y: st.lastY } : n
      );
      save(nextNodes, edges);
    }
  };

  const addNode = () => {
    if (readOnly) return;
    const base = selectedNode || baseNodes[baseNodes.length - 1];
    const nextId = newId('pn');
    const newNode: ProcessNode = {
      id: nextId,
      label: t('lienzo.diagram.stepDefault', { n: baseNodes.length + 1 }),
      shape: 'process',
      x: base ? Math.min(460, base.x + 120) : 40,
      y: base ? base.y : 80,
    };
    const nextEdges = base
      ? [...edges, { id: newId('pe'), fromId: base.id, toId: nextId }]
      : edges;
    save([...baseNodes, newNode], nextEdges);
    setSelectedNodeId(nextId);
  };

  const deleteSelected = () => {
    if (!selectedNode || baseNodes.length <= 1 || readOnly) return;
    const nextNodes = baseNodes.filter((n) => n.id !== selectedNode.id);
    const nextEdges = edges.filter((e) => e.fromId !== selectedNode.id && e.toId !== selectedNode.id);
    save(nextNodes, nextEdges);
    setSelectedNodeId(nextNodes[0]?.id || null);
  };

  const renderShapeSvg = (node: ProcessNode, isSel: boolean) => {
    const strokeSel = isSel ? '#ee7c2b' : undefined;
    if (node.shape === 'start') {
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            borderRadius: 999,
            background: '#dff4ef',
            border: `1.5px solid ${strokeSel || '#2a9d8f'}`,
            color: '#1b5e55',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 11,
            fontWeight: 600,
            padding: '0 8px',
            textAlign: 'center',
          }}
        >
          {node.label}
        </div>
      );
    }
    if (node.shape === 'end') {
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            borderRadius: 999,
            background: '#fae5df',
            border: `1.5px solid ${strokeSel || '#c84b31'}`,
            color: '#7c2b1a',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 11,
            fontWeight: 600,
            padding: '0 8px',
            textAlign: 'center',
          }}
        >
          {node.label}
        </div>
      );
    }
    if (node.shape === 'decision') {
      return (
        <svg viewBox={`0 0 ${NODE_W} ${NODE_H + 14}`} style={{ width: '100%', height: NODE_H + 14, overflow: 'visible' }}>
          <polygon
            points={`${NODE_W / 2},2 ${NODE_W - 2},${(NODE_H + 14) / 2} ${NODE_W / 2},${NODE_H + 12} 2,${(NODE_H + 14) / 2}`}
            fill="#fdf1de"
            stroke={strokeSel || '#ee7c2b'}
            strokeWidth="1.5"
          />
          <text
            x={NODE_W / 2}
            y={(NODE_H + 14) / 2 + 4}
            textAnchor="middle"
            fill="#7a3e10"
            fontSize="10.5"
            fontWeight="600"
          >
            {node.label}
          </text>
        </svg>
      );
    }
    if (node.shape === 'io') {
      return (
        <svg viewBox={`0 0 ${NODE_W} ${NODE_H}`} style={{ width: '100%', height: NODE_H }}>
          <polygon
            points={`14,2 ${NODE_W - 2},2 ${NODE_W - 14},${NODE_H - 2} 2,${NODE_H - 2}`}
            fill="#e4f0f5"
            stroke={strokeSel || '#3b7a9e'}
            strokeWidth="1.5"
          />
          <text
            x={NODE_W / 2}
            y={NODE_H / 2 + 4}
            textAnchor="middle"
            fill="#244f69"
            fontSize="10.5"
            fontWeight="600"
          >
            {node.label}
          </text>
        </svg>
      );
    }
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          borderRadius: 6,
          background: '#fffaf2',
          border: `1.5px solid ${strokeSel || '#cfae82'}`,
          color: '#463f39',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 11,
          fontWeight: 600,
          padding: '0 8px',
          textAlign: 'center',
        }}
      >
        {node.label}
      </div>
    );
  };

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 6 }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      {!readOnly && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
          <button type="button" className="icon-btn-sm" onClick={addNode}>
            {t('lienzo.diagram.addNode')}
          </button>
          {selectedNode && (
            <>
              <input
                type="text"
                className="board-title-input"
                style={{ width: 110, padding: '2px 6px', fontSize: 11 }}
                value={selectedNode.label}
                aria-label={t('lienzo.process.nodeLabelAria')}
                onChange={(e) =>
                  save(
                    baseNodes.map((n) =>
                      n.id === selectedNode.id ? { ...n, label: e.target.value } : n
                    )
                  )
                }
              />
              <select
                className="dash-select"
                style={{ padding: '2px 6px', fontSize: 10.5 }}
                value={selectedNode.shape}
                aria-label={t('lienzo.process.nodeShapeAria')}
                onChange={(e) =>
                  save(
                    baseNodes.map((n) =>
                      n.id === selectedNode.id
                        ? { ...n, shape: e.target.value as ProcessShape }
                        : n
                    )
                  )
                }
              >
                <option value="start">{t('lienzo.process.shape.start')}</option>
                <option value="process">{t('lienzo.process.shape.process')}</option>
                <option value="decision">{t('lienzo.process.shape.decision')}</option>
                <option value="io">{t('lienzo.process.shape.io')}</option>
                <option value="end">{t('lienzo.process.shape.end')}</option>
              </select>
              <button
                type="button"
                className={`icon-btn-sm ${linkingFrom === selectedNode.id ? 'active' : ''}`}
                style={
                  linkingFrom === selectedNode.id
                    ? { borderColor: '#ee7c2b', color: '#ee7c2b' }
                    : undefined
                }
                onClick={() =>
                  setLinkingFrom((prev) => (prev === selectedNode.id ? null : selectedNode.id))
                }
              >
                {linkingFrom === selectedNode.id
                  ? t('lienzo.process.clickTarget')
                  : t('lienzo.process.connect')}
              </button>
              <button
                type="button"
                className="icon-btn-sm danger"
                onClick={deleteSelected}
                disabled={baseNodes.length <= 1}
              >
                {t('lienzo.process.del')}
              </button>
            </>
          )}
        </div>
      )}

      <div
        ref={stageRef}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        style={{
          position: 'relative',
          flex: 1,
          minHeight: 190,
          background: '#fffdf8',
          borderRadius: 6,
          overflow: 'auto',
          border: '1px solid #e2cfb0',
        }}
      >
        <svg
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            minWidth: 560,
            minHeight: 190,
            pointerEvents: 'none',
          }}
        >
          <defs>
            <marker
              id={`proc-arrow-${obj.id}`}
              markerWidth="8"
              markerHeight="8"
              refX="7"
              refY="4"
              orient="auto"
            >
              <path d="M0,0 L8,4 L0,8 Z" fill="#756357" />
            </marker>
          </defs>
          {edges.map((edge) => {
            const from = nodes.find((n) => n.id === edge.fromId);
            const to = nodes.find((n) => n.id === edge.toId);
            if (!from || !to) return null;
            const c1 = nodeCenter(from);
            const c2 = nodeCenter(to);
            const isBack = c2.x < c1.x;
            const d = isBack
              ? `M ${c1.x} ${from.y + NODE_H} L ${c1.x} ${Math.max(from.y, to.y) + NODE_H + 18} L ${c2.x} ${Math.max(from.y, to.y) + NODE_H + 18} L ${c2.x} ${to.y + NODE_H + 2}`
              : `M ${from.x + NODE_W} ${c1.y} L ${(from.x + NODE_W + to.x) / 2} ${c1.y} L ${(from.x + NODE_W + to.x) / 2} ${c2.y} L ${to.x - 2} ${c2.y}`;
            return (
              <g key={edge.id}>
                <path
                  d={d}
                  fill="none"
                  stroke="#756357"
                  strokeWidth="1.4"
                  markerEnd={`url(#proc-arrow-${obj.id})`}
                />
                {edge.label && (
                  <text
                    x={(from.x + NODE_W + to.x) / 2}
                    y={c2.y - 5}
                    textAnchor="middle"
                    fill="#463f39"
                    fontSize="9.5"
                    fontWeight="600"
                  >
                    {edge.label}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {nodes.map((node) => {
          const isSel = selectedNodeId === node.id;
          return (
            <div
              key={node.id}
              onPointerDown={(e) => handleNodePointerDown(e, node)}
              style={{
                position: 'absolute',
                left: node.x,
                top: node.y,
                width: NODE_W,
                height: NODE_H,
                cursor: readOnly ? 'default' : 'grab',
                userSelect: 'none',
                zIndex: isSel ? 4 : 2,
              }}
            >
              {renderShapeSvg(node, isSel)}
            </div>
          );
        })}
      </div>
    </div>
  );
};
