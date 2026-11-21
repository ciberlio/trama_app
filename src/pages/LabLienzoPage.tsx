import React, { Suspense, useCallback, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { applyLienzoCommand } from '../data/workspaceOps';
import {
  createEmptyLienzoState,
  type HiloLienzoState,
  type LienzoCommand,
  type LienzoViewport,
} from '../types/lienzo';
import { newId } from '../utils/ids';
import type { LienzoWorkspaceHandle } from '../components/lienzo/LienzoWorkspace';

const LazyLienzoWorkspace = React.lazy(
  () => import('../components/lienzo/LienzoWorkspace')
);

function createLabInitialLienzo(): HiloLienzoState {
  const base = createEmptyLienzoState();
  return {
    ...base,
    viewport: { x: 250, y: 80, zoom: 0.9 },
    objects: [
      {
        id: 'lab-sticky-1',
        type: 'sticky',
        x: 60,
        y: 60,
        width: 220,
        height: 150,
        text: 'Lienzo TRAMA — Desert Dune\nPrueba editar, mover, Deshacer (H1) y Flush (H3).',
        color: '#f6d57a',
      },
      {
        id: 'lab-shape-1',
        type: 'shape',
        x: 330,
        y: 75,
        width: 200,
        height: 90,
        text: 'Doble clic para editar',
        shapeKind: 'rounded',
        color: '#f4e8d0',
        borderColor: '#3b7a9e',
        textColor: '#463f39',
      },
      {
        id: 'lab-chart-1',
        type: 'chart',
        x: 60,
        y: 250,
        width: 390,
        height: 240,
        title: 'Gráfico de avance',
        chartKind: 'bar',
        chartData: [
          { label: 'T1', value: 45, value2: 20 },
          { label: 'T2', value: 72, value2: 32 },
          { label: 'T3', value: 90, value2: 40 },
          { label: 'T4', value: 64, value2: 28 },
        ],
      },
    ],
    connectors: [{ id: 'lab-conn-1', fromId: 'lab-sticky-1', toId: 'lab-shape-1' }],
  };
}

export function LabLienzoPage() {
  const navigate = useNavigate();
  const [title, setTitle] = useState('Laboratorio Lienzo — Desert Dune');
  const [lienzo, setLienzo] = useState<HiloLienzoState>(() => createLabInitialLienzo());
  const lienzoRef = useRef<LienzoWorkspaceHandle>(null);

  const handleCommand = useCallback((cmd: LienzoCommand) => {
    setLienzo((prev) => applyLienzoCommand(prev, cmd));
  }, []);

  const handleViewportCommit = useCallback((vp: LienzoViewport) => {
    setLienzo((prev) => ({ ...prev, viewport: vp }));
  }, []);

  const simulateExternalDrop = () => {
    const center = lienzoRef.current?.getViewportCenter() ?? { x: 400, y: 240 };
    setLienzo((prev) =>
      applyLienzoCommand(prev, {
        type: 'addObjects',
        objects: [
          {
            id: newId('ext'),
            type: 'sticky',
            x: center.x - 90,
            y: center.y - 60,
            width: 190,
            height: 120,
            text: 'Externo (Bolsillo) — Ctrl+Z no debe borrarme',
            color: '#a3c9a8',
          },
        ],
      })
    );
  };

  const insertLiveStub = () => {
    const center = lienzoRef.current?.getViewportCenter() ?? { x: 480, y: 260 };
    handleCommand({
      type: 'addObjects',
      objects: [
        {
          id: newId('live'),
          type: 'hilo-view',
          viewKind: 'kanban',
          sourceHiloId: 'lab-hilo',
          x: center.x - 160,
          y: center.y - 90,
          width: 320,
          height: 180,
          title: 'Vista viva (Stub)',
        },
      ],
    });
  };

  return (
    <div style={{ width: '100vw', height: '100dvh', overflow: 'hidden' }}>
      <Suspense
        fallback={
          <div style={{ padding: 24, fontFamily: 'var(--font-sans)' }}>
            Cargando Lienzo...
          </div>
        }
      >
        <LazyLienzoWorkspace
          ref={lienzoRef}
          hiloId="lab-lienzo"
          title={title}
          lienzo={lienzo}
          onCommand={handleCommand}
          onViewportCommit={handleViewportCommit}
          onTitleChange={setTitle}
          onNavigateBack={() => navigate('/hub')}
          backLabel="Hub TRAMA"
          topCenterSlot={
            <>
              <input
                type="text"
                className="board-title-input"
                aria-label="Título del laboratorio"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <div className="top-pill-actions">
                <button type="button" className="pill-btn-dark" onClick={simulateExternalDrop}>
                  + Drop externo (H1)
                </button>
                <button type="button" className="pill-btn-primary" onClick={insertLiveStub}>
                  + Stub vivo
                </button>
              </div>
            </>
          }
        />
      </Suspense>
    </div>
  );
}
