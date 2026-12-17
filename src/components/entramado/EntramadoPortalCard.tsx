import React, { useMemo } from 'react';
import { Icon } from '../Icon';
import { ConnectorSvgLayer, type RenderableConnector } from '../connectors/ConnectorSvgLayer';
import { CanvasObjectView } from '../lienzo/CanvasObjectView';
import { LiveHiloViewWidget } from '../lienzo/LiveHiloViewWidget';
import type {
  CardLabelDef,
  DeckPanelItem,
  WeaveFolder,
  WeaveSpace,
} from '../../data/store';
import { getViewLabel, t } from '../../i18n/es';
import {
  createEmptyLienzoState,
  type EntramadoPortal,
  type EntramadoPortalMode,
  type FocusSpace,
  type LienzoObject,
  type LienzoObjectType,
} from '../../types/lienzo';
import { evaluateLienzoNudos } from '../../utils/nudoEngine';
import { remapDarkColorOr } from '../../utils/paletteRemap';
import { projectWebpageObjectBounds } from '../../utils/webEmbedResolver';

export const PORTAL_MODE_OPTIONS: { id: EntramadoPortalMode; label: string }[] = [
  { id: 'lienzo', label: getViewLabel('lienzo') },
  { id: 'mindmap', label: getViewLabel('mindmap') },
  { id: 'doc', label: getViewLabel('doc') },
  { id: 'table', label: getViewLabel('table') },
  { id: 'kanban', label: getViewLabel('kanban') },
  { id: 'gantt', label: getViewLabel('gantt') },
  { id: 'calendar', label: getViewLabel('calendar') },
  { id: 'gallery', label: getViewLabel('gallery') },
  { id: 'deck', label: getViewLabel('deck') },
];

interface EntramadoPortalCardProps {
  portal: EntramadoPortal;
  hilo: WeaveSpace | undefined;
  allWeaves: WeaveSpace[];
  folders: WeaveFolder[];
  cardLabels: CardLabelDef[];
  deckPanels: DeckPanelItem[];
  selected: boolean;
  isConnectSource: boolean;
  connectMode: boolean;
  isDragging: boolean;
  onCardPointerDown: (e: React.PointerEvent<HTMLDivElement>, portal: EntramadoPortal) => void;
  onCardPointerMove: (e: React.PointerEvent<HTMLDivElement>) => void;
  onCardPointerUp: (e: React.PointerEvent<HTMLDivElement>) => void;
  onResizePointerDown: (e: React.PointerEvent<HTMLDivElement>, portal: EntramadoPortal) => void;
  onResizePointerMove: (e: React.PointerEvent<HTMLDivElement>) => void;
  onResizePointerUp: (e: React.PointerEvent<HTMLDivElement>) => void;
  onChangeMode: (portalId: string, mode: EntramadoPortalMode) => void;
  onRemove: (portalId: string) => void;
  onOpenHilo: (hiloId: string) => void;
  onRestoreHilo: (hiloId: string) => void;
}

const noop = () => {};

function isContainerType(type: LienzoObjectType): boolean {
  return type === 'frame' || type === 'swimlanes' || type === 'matrix';
}

function getLienzoBounds(objects: LienzoObject[], spaces: FocusSpace[] = []) {
  if (objects.length === 0 && spaces.length === 0) {
    return { minX: 0, minY: 0, width: 640, height: 360 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const o of objects) {
    if (o.type === 'drawing' && o.points && o.points.length > 0) {
      for (const p of o.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
    } else {
      if (o.x < minX) minX = o.x;
      if (o.y < minY) minY = o.y;
      if (o.x + o.width > maxX) maxX = o.x + o.width;
      if (o.y + o.height > maxY) maxY = o.y + o.height;
    }
  }

  for (const sp of spaces) {
    if (sp.x < minX) minX = sp.x;
    // O5-A2.1: contemplar 26 px sobre sp.y para `.canvas-space-badge`
    if (sp.y - 26 < minY) minY = sp.y - 26;
    if (sp.x + sp.width > maxX) maxX = sp.x + sp.width;
    if (sp.y + sp.height > maxY) maxY = sp.y + sp.height;
  }

  const pad = 32;
  return {
    minX: minX - pad,
    minY: minY - pad,
    width: Math.max(240, maxX - minX + pad * 2),
    height: Math.max(160, maxY - minY + pad * 2),
  };
}

export const EntramadoPortalCard: React.FC<EntramadoPortalCardProps> = ({
  portal,
  hilo,
  allWeaves,
  folders,
  cardLabels,
  deckPanels,
  selected,
  isConnectSource,
  connectMode,
  isDragging,
  onCardPointerDown,
  onCardPointerMove,
  onCardPointerUp,
  onResizePointerDown,
  onResizePointerMove,
  onResizePointerUp,
  onChangeMode,
  onRemove,
  onOpenHilo,
  onRestoreHilo,
}) => {
  const folder = hilo ? folders.find((f) => f.id === hilo.folderId) ?? null : null;
  const effectiveCardLabels = hilo?.cardLabels ?? cardLabels;
  const lienzo = hilo?.lienzo ?? createEmptyLienzoState();
  const bodyW = Math.max(240, portal.width - 16);
  const bodyH = Math.max(150, portal.height - 54);

  // C-2: proyectar siempre tarjetas webpage colapsadas en Portales estáticos del Entramado
  const portalObjects = useMemo(
    () => lienzo.objects.map((o) => projectWebpageObjectBounds(o, false)),
    [lienzo.objects]
  );

  const lienzoBounds = useMemo(
    () => getLienzoBounds(portalObjects, lienzo.spaces),
    [portalObjects, lienzo.spaces]
  );

  const fitScale = Math.min(bodyW / lienzoBounds.width, bodyH / lienzoBounds.height, 1);
  const fitOffsetX = (bodyW - lienzoBounds.width * fitScale) / 2 - lienzoBounds.minX * fitScale;
  const fitOffsetY = (bodyH - lienzoBounds.height * fitScale) / 2 - lienzoBounds.minY * fitScale;

  // R3-M3: pasar `cardLabels` globales del workspace (no effectiveCardLabels del Hilo del Lienzo)
  const nudoEval = useMemo(() => {
    if (!hilo || hilo.trashed || portal.mode !== 'lienzo') return undefined;
    return evaluateLienzoNudos(lienzo, hilo, allWeaves, cardLabels);
  }, [hilo, portal.mode, lienzo, allWeaves, cardLabels]);

  const renderableConnectors = useMemo<RenderableConnector[]>(() => {
    const byId = new Map(portalObjects.map((o) => [o.id, o]));
    const list: RenderableConnector[] = [];
    for (const c of lienzo.connectors) {
      const from = byId.get(c.fromId);
      const to = byId.get(c.toId);
      if (!from || !to) continue;
      const evalSt = c.kind === 'nudo' ? nudoEval?.connectorStates[c.id] : undefined;
      list.push({
        id: c.id,
        fromRect: { x: from.x, y: from.y, width: from.width, height: from.height },
        toRect: { x: to.x, y: to.y, width: to.width, height: to.height },
        style: c,
        ...(c.kind === 'nudo' && c.nudo && evalSt
          ? {
              nudoMeta: {
                mode: c.nudo.mode,
                accentColor: evalSt.accentColor,
                pillText: evalSt.pillText,
                isError:
                  evalSt.status === 'cycle-error' ||
                  evalSt.status === 'depth-error' ||
                  evalSt.status === 'missing' ||
                  evalSt.status === 'trashed' ||
                  evalSt.status === 'unavailable',
              },
            }
          : {}),
      });
    }
    return list;
  }, [lienzo.connectors, portalObjects, nudoEval]);

  const sortedObjects = useMemo(
    () =>
      [...portalObjects].sort(
        (a, b) => Number(isContainerType(b.type)) - Number(isContainerType(a.type))
      ),
    [portalObjects]
  );

  const readOnlyLiveBlock = useMemo(() => {
    if (!hilo) return undefined;
    return (obj: LienzoObject) => (
      <LiveHiloViewWidget
        obj={obj}
        hilo={hilo}
        allWeaves={allWeaves}
        folders={folders}
        cardLabels={effectiveCardLabels}
        deckPanels={deckPanels}
        readOnly
        compact
        onUpdateCard={noop}
        onOpenFullView={noop}
        onNavigateToHilo={noop}
        onRestoreHilo={noop}
      />
    );
  }, [hilo, allWeaves, folders, effectiveCardLabels, deckPanels]);

  const syntheticViewObj: LienzoObject | null = useMemo(() => {
    if (!hilo || portal.mode === 'lienzo') return null;
    return {
      id: `portal-view-${portal.id}`,
      type: 'hilo-view',
      x: 0,
      y: 0,
      width: bodyW,
      height: bodyH,
      title: hilo.title,
      viewKind: portal.mode,
      sourceHiloId: hilo.id,
    };
  }, [hilo, portal.id, portal.mode, bodyW, bodyH]);

  return (
    <div
      onPointerDown={(e) => onCardPointerDown(e, portal)}
      onPointerMove={onCardPointerMove}
      onPointerUp={onCardPointerUp}
      onPointerCancel={onCardPointerUp}
      style={{
        position: 'absolute',
        left: portal.x,
        top: portal.y,
        width: portal.width,
        height: portal.height,
      }}
      className={`rounded-2xl bg-[#fffaf2] border-2 flex flex-col overflow-hidden transition-shadow ${
        isConnectSource
          ? 'border-[#2a9d8f] ring-4 ring-[#2a9d8f]/25 shadow-2xl z-30'
          : isDragging
            ? 'border-[#ee7c2b] shadow-2xl z-30'
            : selected
              ? 'border-[#ee7c2b] ring-2 ring-[#ee7c2b]/30 shadow-xl z-25'
              : 'border-[#d7be98] shadow-lg hover:border-[#ee7c2b]/70 z-20'
      }`}
    >
      {/* Cabecera del portal: mover, alternar vista, abrir Hilo y quitar portal */}
      <div
        className={`shrink-0 h-11 px-3 bg-[#f4e8d0] border-b border-[#e2cfb0] flex items-center justify-between gap-2 ${
          connectMode ? 'cursor-crosshair' : isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-2.5 h-2.5 rounded-full shrink-0"
            style={{ backgroundColor: folder?.color ?? '#2a9d8f' }}
          />
          <span className="text-[10px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-full bg-[#2a9d8f]/15 text-[#1d786d] shrink-0">
            Portal
          </span>
          <span className="text-[12.5px] font-bold text-[#2f2419] truncate">
            {hilo ? hilo.title : t('lienzo.live.hiloUnavailable')}
          </span>
        </div>

        <div
          className="flex items-center gap-1.5 shrink-0"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {hilo && !hilo.trashed && (
            <>
              <select
                value={portal.mode}
                aria-label={t('entramado.portal.switchView')}
                onChange={(e) => onChangeMode(portal.id, e.target.value as EntramadoPortalMode)}
                className="h-7 px-2 rounded-lg bg-[#fffaf2] border border-[#d7be98] text-[11px] font-semibold text-[#463f39] outline-none focus:border-[#ee7c2b]"
              >
                {PORTAL_MODE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onOpenHilo(hilo.id)}
                title={t('lienzo.live.openHilo')}
                className="px-2 h-7 rounded-lg bg-[#ee7c2b]/14 text-[#c45b12] hover:bg-[#ee7c2b]/24 text-[10.5px] font-bold"
              >
                Abrir →
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => onRemove(portal.id)}
            title={t('entramado.portal.remove')}
            aria-label={t('entramado.portal.remove')}
            className="w-7 h-7 rounded-lg hover:bg-red-500/15 text-[#7a6855] hover:text-red-700 flex items-center justify-center font-bold text-sm"
          >
            ×
          </button>
        </div>
      </div>

      {/* Cuerpo del portal: estrictamente solo visualización (sin edición interna) */}
      <div className="flex-1 min-h-0 relative p-2 bg-[#f7efe2] overflow-hidden">
        {!hilo ? (
          <div className="h-full w-full rounded-xl border border-dashed border-[#cfae82] bg-[#fffaf2] flex flex-col items-center justify-center text-center p-4 gap-1">
            <strong className="text-[12.5px] text-[#c84b31]">
              {t('lienzo.live.hiloUnavailable')}
            </strong>
            <span className="text-[11px] text-[#7a6855]">
              {t('lienzo.live.hiloUnavailableHint')}
            </span>
          </div>
        ) : hilo.trashed ? (
          <div className="h-full w-full rounded-xl border border-dashed border-amber-400 bg-amber-50/90 flex flex-col items-center justify-center text-center p-4 gap-2">
            <span className="text-[12.5px] font-bold text-amber-950">{hilo.title}</span>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onRestoreHilo(hilo.id)}
              className="px-3 py-1.5 rounded-full bg-[#ee7c2b] text-white text-[11px] font-bold hover:opacity-90"
            >
              {t('entramado.trashedRef')}
            </button>
          </div>
        ) : portal.mode === 'lienzo' ? (
          lienzo.objects.length === 0 ? (
            <div className="h-full w-full rounded-xl border border-dashed border-[#d7be98] bg-[#f2e1c1]/65 flex flex-col items-center justify-center text-center p-4 gap-1">
              <Icon name="space_dashboard" className="w-6 h-6 text-[#8a7768]" />
              <span className="text-[12px] font-semibold text-[#68594e]">
                {t('entramado.portal.emptyLienzo')}
              </span>
            </div>
          ) : (
            <div
              className="trama-lienzo rounded-xl border border-[#e2cfb0] overflow-hidden"
              style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
            >
              <div className="editor-viewport" style={{ pointerEvents: 'none' }}>
                <div
                  className="editor-canvas-layer"
                  style={{
                    transform: `translate(${fitOffsetX}px, ${fitOffsetY}px) scale(${fitScale})`,
                    pointerEvents: 'none',
                  }}
                >
                  <ConnectorSvgLayer
                    instanceId={`portal-${portal.id}`}
                    connectors={renderableConnectors}
                    readOnly
                    defaultStyle={{
                      kind: 'arrow',
                      anchor: 'edge',
                      curve: 'curved',
                      strokeStyle: 'solid',
                      strokeWidth: 2,
                      endCap: 'arrow',
                      color: '#756357',
                    }}
                  />
                  {/* O5-A2.1: Espacios de enfoque en modo estrictamente estático (sin interacción interna) */}
                  {(lienzo.spaces ?? []).map((sp) => {
                    const spaceColor = remapDarkColorOr(sp.color, '#2a9d8f');
                    return (
                      <div
                        key={sp.id}
                        className="canvas-space"
                        style={{
                          left: sp.x,
                          top: sp.y,
                          width: sp.width,
                          height: sp.height,
                          borderColor: spaceColor,
                          pointerEvents: 'none',
                        }}
                      >
                        <div
                          className="canvas-space-badge"
                          style={{
                            backgroundColor: spaceColor,
                            pointerEvents: 'none',
                            cursor: 'default',
                          }}
                        >
                          <span>{sp.name}</span>
                        </div>
                      </div>
                    );
                  })}
                  {sortedObjects.map((obj) => (
                    <CanvasObjectView
                      key={obj.id}
                      obj={obj}
                      selected={false}
                      readOnly
                      onPointerDown={noop}
                      onUpdate={noop}
                      renderLiveBlock={readOnlyLiveBlock}
                      hiloNodes={hilo.nodes}
                      cardLabels={effectiveCardLabels}
                      allWeaves={allWeaves}
                      currentHiloId={hilo.id}
                      allLienzoObjects={lienzo.objects}
                      nudoEval={nudoEval}
                    />
                  ))}
                </div>
              </div>
            </div>
          )
        ) : (
          syntheticViewObj && (
            <div
              className="trama-lienzo rounded-xl border border-[#e2cfb0] bg-[#fffaf2] p-2 overflow-hidden"
              style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
            >
              <LiveHiloViewWidget
                obj={syntheticViewObj}
                hilo={hilo}
                allWeaves={allWeaves}
                folders={folders}
                cardLabels={effectiveCardLabels}
                deckPanels={deckPanels}
                readOnly
                compact
                onUpdateCard={noop}
                onOpenFullView={noop}
                onNavigateToHilo={noop}
                onRestoreHilo={noop}
              />
            </div>
          )
        )}

        {/* Indicador discreto de solo visualización */}
        {hilo && !hilo.trashed && (
          <div className="pointer-events-none absolute bottom-3 left-3 px-2 py-0.5 rounded-full bg-[#fffaf2]/90 border border-[#e2cfb0] text-[9.5px] font-semibold text-[#7a6855] shadow-sm">
            {t('entramado.portal.readOnlyBadge')}
          </div>
        )}
      </div>

      {/* Tirador para escalar/redimensionar el portal */}
      {!connectMode && (
        <div
          title={t('entramado.portal.resizeHint')}
          onPointerDown={(e) => onResizePointerDown(e, portal)}
          onPointerMove={onResizePointerMove}
          onPointerUp={onResizePointerUp}
          onPointerCancel={onResizePointerUp}
          className="absolute bottom-0 right-0 w-4 h-4 cursor-nwse-resize z-30 flex items-end justify-end p-0.5"
        >
          <span className="w-2.5 h-2.5 rounded-sm bg-[#fffaf2] border-2 border-[#ee7c2b]" />
        </div>
      )}
    </div>
  );
};
