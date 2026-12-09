import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import type {
  CardLabelDef,
  WeaveCardNode,
  WeaveEdge,
  WeaveStroke,
  WorkspaceState,
} from '../data/store';
import { t } from '../i18n/es';
import type { HiloLienzoState, WorkspaceComment } from '../types/lienzo';
import type { CustomPatternDefinition } from '../types/patterns';
import {
  buildTramaBackupPayload,
  detectJsonImportKind,
  downloadTextFile,
  estimateBackupMediaStats,
  formatBytes,
  MEDIA_SIZE_WARN_BYTES,
  parseBoardOsJsonToHilo,
  parseMindWeaverStorageJson,
  rehydrateTramaBackup,
  type BackupMediaStats,
} from '../utils/exporters';
import { parseHiloImportFile } from '../utils/hiloImporters';

export interface BackupImportModalProps {
  state: WorkspaceState;
  onReplaceWorkspace: (next: WorkspaceState) => void;
  onImportBoardOsHilo: (title: string, lienzo: HiloLienzoState) => void;
  onImportMindWeaverCardsHilo: (
    title: string,
    nodes: WeaveCardNode[],
    edges?: WeaveEdge[],
    lienzo?: HiloLienzoState,
    extra?: {
      strokes?: WeaveStroke[];
      comments?: WorkspaceComment[];
      description?: string;
      cardLabels?: CardLabelDef[];
    }
  ) => void;
  onSaveCustomPattern?: (pattern: CustomPatternDefinition) => void;
  onClose: () => void;
}

export function BackupImportModal({
  state,
  onReplaceWorkspace,
  onImportBoardOsHilo,
  onImportMindWeaverCardsHilo,
  onSaveCustomPattern,
  onClose,
}: BackupImportModalProps) {
  const [activeTab, setActiveTab] = useState<'export' | 'import'>('export');

  // Export state (P2 + M5)
  const [includeMedia, setIncludeMedia] = useState(true);
  const [excludeVideos, setExcludeVideos] = useState(false);
  const [mediaStats, setMediaStats] = useState<BackupMediaStats | null>(null);
  const [exporting, setExporting] = useState(false);

  // Import state (P4)
  const [mwJsonInput, setMwJsonInput] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(
    null
  );
  const jsonFileRef = useRef<HTMLInputElement | null>(null);
  const mwFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    estimateBackupMediaStats(state).then((stats) => {
      if (!active) return;
      setMediaStats(stats);
      if (stats.totalBytes > MEDIA_SIZE_WARN_BYTES && stats.videoCount > 0) {
        setExcludeVideos(true);
      }
    });
    return () => {
      active = false;
    };
  }, [state]);

  const estimatedBytes = mediaStats
    ? includeMedia
      ? excludeVideos
        ? mediaStats.nonVideoBytes
        : mediaStats.totalBytes
      : 0
    : 0;
  const isOver50Mb = includeMedia && estimatedBytes > MEDIA_SIZE_WARN_BYTES;

  const handleDownloadBackup = async () => {
    setExporting(true);
    setStatusMsg(null);
    try {
      const payload = await buildTramaBackupPayload(state, {
        includeMedia,
        excludeVideos,
      });
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadTextFile(
        `trama-respaldo-${dateStr}.json`,
        JSON.stringify(payload, null, 2),
        'application/json;charset=utf-8'
      );
      setStatusMsg({ kind: 'ok', text: t('backup.exportSuccess') });
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'No se pudo generar el respaldo.',
      });
    } finally {
      setExporting(false);
    }
  };

  const handleJsonImportFile = async (file: File) => {
    setStatusMsg(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      const kind = detectJsonImportKind(parsed);

      if (kind === 'trama') {
        const restored = await rehydrateTramaBackup(parsed);
        onReplaceWorkspace(restored);
        const projCount = restored.projects?.length ?? 0;
        const projPart =
          projCount > 0
            ? `${projCount} ${projCount === 1 ? 'Proyecto' : 'Proyectos'}, `
            : '';
        setStatusMsg({
          kind: 'ok',
          text: `Respaldo TRAMA restaurado (${projPart}${restored.weaves.length} Hilos, ${restored.pocket.length} elementos en Bolsillo).`,
        });
        return;
      }

      if (kind === 'trama-patron') {
        // A2 + R4 + R2-M4: import dinámico para mantener fuera de index-*.js y mantener modal abierto mostrando statusMsg
        const { parseTramaPatternFile } = await import('../utils/patternOps');
        const patRes = parseTramaPatternFile(text);
        if (!patRes.ok) {
          setStatusMsg({ kind: 'err', text: patRes.message });
          return;
        }
        if (onSaveCustomPattern) {
          onSaveCustomPattern(patRes.pattern);
          setStatusMsg({
            kind: patRes.hasLocalMediaWarning ? 'warn' : 'ok',
            text: patRes.hasLocalMediaWarning
              ? `Patrón «${patRes.pattern.title}» importado en Mis Patrones (${patRes.pattern.hilos.length} Hilos). Nota: contenía referencias multimedia locales que pueden no estar disponibles en este navegador.`
              : `Patrón «${patRes.pattern.title}» importado correctamente en Mis Patrones (${patRes.pattern.hilos.length} Hilos). Encuéntralo en Hub → Plantillas → Patrones de Sistema.`,
          });
        } else {
          setStatusMsg({
            kind: 'err',
            text: 'No fue posible guardar el Patrón desde esta vista.',
          });
        }
        return;
      }

      // Hilo completo exportado (.json) o Lienzo exportado (.json)
      const hiloResult = parseHiloImportFile(file.name, text);
      if (hiloResult.kind === 'cards-graph') {
        onImportMindWeaverCardsHilo(
          hiloResult.title,
          hiloResult.nodes,
          hiloResult.edges,
          hiloResult.lienzo,
          {
            strokes: hiloResult.strokes,
            comments: hiloResult.comments,
            description: hiloResult.description,
            cardLabels: hiloResult.cardLabels,
          }
        );
        setStatusMsg({ kind: 'ok', text: hiloResult.fidelityNotice });
        onClose();
        return;
      }
      if (hiloResult.kind === 'lienzo-only') {
        onImportBoardOsHilo(hiloResult.title, hiloResult.lienzo);
        setStatusMsg({ kind: 'ok', text: hiloResult.fidelityNotice });
        onClose();
        return;
      }

      if (kind === 'boardos') {
        const imported = parseBoardOsJsonToHilo(
          parsed,
          file.name.replace(/\.json$/i, '') || 'Tablero importado'
        );
        onImportBoardOsHilo(imported.title, imported.lienzo);
        setStatusMsg({
          kind: 'ok',
          text: `Tablero importado como nuevo Hilo «${imported.title}» (${imported.lienzo.objects.length} objetos).`,
        });
        onClose();
        return;
      }

      setStatusMsg({
        kind: 'err',
        text: 'El archivo JSON no coincide con un respaldo de TRAMA ni con un tablero compatible.',
      });
    } catch {
      setStatusMsg({
        kind: 'err',
        text: 'No se pudo leer el archivo JSON. Verifica que el formato sea válido.',
      });
    }
  };

  const handleExternalCardsFile = async (file: File) => {
    setStatusMsg(null);
    try {
      const text = await file.text();
      const res = parseHiloImportFile(file.name, text);
      if (res.kind === 'error' || res.kind === 'full-backup-redirect') {
        setStatusMsg({ kind: 'err', text: res.message });
        return;
      }
      if (res.kind === 'lienzo-only') {
        onImportBoardOsHilo(res.title, res.lienzo);
        setStatusMsg({ kind: 'ok', text: res.fidelityNotice });
        onClose();
        return;
      }
      if (res.nodes.length === 0) {
        setStatusMsg({
          kind: 'warn',
          text: 'No se encontraron tarjetas importables en el archivo seleccionado.',
        });
        return;
      }
      onImportMindWeaverCardsHilo(res.title, res.nodes, res.edges, res.lienzo, {
        strokes: res.strokes,
        comments: res.comments,
        description: res.description,
        cardLabels: res.cardLabels,
      });
      setStatusMsg({
        kind: 'ok',
        text: `Hilo «${res.title}» creado. ${res.fidelityNotice}`,
      });
      onClose();
    } catch {
      setStatusMsg({
        kind: 'err',
        text: 'No se pudo procesar el archivo seleccionado.',
      });
    }
  };

  const handleMigrateExternalStorage = () => {
    setStatusMsg(null);
    const trimmed = mwJsonInput.trim();
    if (!trimmed) return;
    try {
      const migrated = parseMindWeaverStorageJson(trimmed);
      onReplaceWorkspace(migrated);
      setMwJsonInput('');
      setStatusMsg({
        kind: 'ok',
        text: `Espacio migrado con fidelidad completa (${migrated.weaves.length} Hilos).`,
      });
    } catch (err) {
      const msg =
        err instanceof SyntaxError
          ? 'El texto pegado no es un JSON válido. Verifica que copiaste el objeto completo.'
          : err instanceof Error
            ? err.message
            : 'El texto pegado no es un JSON válido.';
      setStatusMsg({ kind: 'err', text: msg });
    }
  };

  const modalNode = (
    <div
      className="fixed inset-0 z-[140] bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] rounded-2xl bg-[#fffaf2] border border-[#e2cfb0] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#e2cfb0] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <Icon name="download" className="w-5 h-5 text-[#ee7c2b]" />
            <h3 className="text-[16px] font-bold text-[#2f2419]">{t('backup.modalTitle')}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="w-8 h-8 rounded-full hover:bg-[#f4e8d0] flex items-center justify-center text-[#5e4d3c]"
          >
            <Icon name="close" className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 flex items-center gap-2 border-b border-[#e2cfb0]/70 shrink-0">
          {(
            [
              ['export', t('backup.tabExport')],
              ['import', t('backup.tabImport')],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id);
                setStatusMsg(null);
              }}
              className={`px-4 py-2 text-[13px] font-semibold border-b-2 transition-colors ${
                activeTab === id
                  ? 'border-[#ee7c2b] text-[#ee7c2b]'
                  : 'border-transparent text-[#7a6855] hover:text-[#2f2419]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          {statusMsg && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-[12px] font-medium border ${
                statusMsg.kind === 'ok'
                  ? 'bg-[#2a9d8f]/12 border-[#2a9d8f]/40 text-[#1d6e64]'
                  : statusMsg.kind === 'warn'
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : 'bg-red-50 border-red-300 text-red-800'
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          {activeTab === 'export' ? (
            <div className="space-y-4">
              <p className="text-[13px] text-[#5e4d3c] leading-relaxed">
                {t('backup.exportDesc')}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl bg-[#f4e8d0]/70 border border-[#e2cfb0] p-3 text-center">
                  <div className="text-[18px] font-extrabold text-[#2f2419]">
                    {state.weaves.filter((w) => !w.trashed).length}
                  </div>
                  <div className="text-[11px] text-[#7a6855]">Hilos activos</div>
                </div>
                <div className="rounded-xl bg-[#f4e8d0]/70 border border-[#e2cfb0] p-3 text-center">
                  <div className="text-[18px] font-extrabold text-[#2f2419]">
                    {state.pocket.length}
                  </div>
                  <div className="text-[11px] text-[#7a6855]">En Bolsillo</div>
                </div>
                <div className="rounded-xl bg-[#f4e8d0]/70 border border-[#e2cfb0] p-3 text-center">
                  <div className="text-[18px] font-extrabold text-[#2f2419]">
                    {state.cardLabels.length}
                  </div>
                  <div className="text-[11px] text-[#7a6855]">Etiquetas</div>
                </div>
                <div className="rounded-xl bg-[#f4e8d0]/70 border border-[#e2cfb0] p-3 text-center">
                  <div className="text-[18px] font-extrabold text-[#2f2419]">
                    {state.customPatterns?.length ?? 0}
                  </div>
                  <div className="text-[11px] text-[#7a6855]">Patrones propios</div>
                </div>
              </div>

              <div className="rounded-2xl bg-white border border-[#e2cfb0] p-4 space-y-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeMedia}
                    onChange={(e) => setIncludeMedia(e.target.checked)}
                    className="mt-0.5 accent-[#ee7c2b]"
                  />
                  <div className="text-[12px]">
                    <div className="font-bold text-[#2f2419]">{t('backup.includeMedia')}</div>
                    <div className="text-[#7a6855]">
                      {mediaStats && mediaStats.totalCount > 0
                        ? t('backup.mediaStats', {
                            count: mediaStats.totalCount,
                            size: formatBytes(mediaStats.totalBytes),
                          })
                        : t('backup.mediaNone')}
                    </div>
                  </div>
                </label>

                {includeMedia && mediaStats && mediaStats.videoCount > 0 && (
                  <label className="flex items-start gap-2.5 pl-6 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={excludeVideos}
                      onChange={(e) => setExcludeVideos(e.target.checked)}
                      className="mt-0.5 accent-[#2a9d8f]"
                    />
                    <div className="text-[12px]">
                      <div className="font-semibold text-[#2f2419]">
                        {t('backup.excludeVideos', {
                          count: mediaStats.videoCount,
                          size: formatBytes(mediaStats.videoBytes),
                        })}
                      </div>
                    </div>
                  </label>
                )}

                {isOver50Mb && (
                  <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 text-[12px] text-amber-950">
                    {t('backup.over50Warning', { size: formatBytes(estimatedBytes) })}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={exporting}
                onClick={handleDownloadBackup}
                className="w-full py-2.5 px-4 rounded-xl bg-[#ee7c2b] hover:opacity-90 text-white text-[13px] font-bold inline-flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Icon name="download" className="w-4 h-4" />
                <span>{exporting ? t('backup.exporting') : t('backup.downloadBtn')}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* 1. Respaldo TRAMA / Hilo / Tableros de otras Apps (.json) */}
              <div className="rounded-2xl bg-white border border-[#e2cfb0] p-4 space-y-2.5">
                <h4 className="text-[13px] font-bold text-[#2f2419]">
                  1. {t('backup.importJsonTitle')}
                </h4>
                <p className="text-[12px] text-[#7a6855]">{t('backup.importJsonDesc')}</p>
                <input
                  ref={jsonFileRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleJsonImportFile(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => jsonFileRef.current?.click()}
                  className="px-4 py-2 rounded-xl bg-[#ee7c2b] hover:opacity-90 text-white text-[12px] font-semibold inline-flex items-center gap-1.5"
                >
                  <Icon name="download" className="w-4 h-4 rotate-180" />
                  <span>{t('backup.importJsonBtn')}</span>
                </button>
              </div>

              {/* 2. Archivos Importados (.md / .opml / .csv / .mmd) */}
              <div className="rounded-2xl bg-white border border-[#e2cfb0] p-4 space-y-2.5">
                <h4 className="text-[13px] font-bold text-[#2f2419]">
                  2. {t('backup.importMwFileTitle')}
                </h4>
                <p className="text-[11px] font-medium text-[#1d6e64] bg-[#2a9d8f]/10 border border-[#2a9d8f]/30 rounded-xl px-3 py-2">
                  {t('backup.importMwFileNotice')}
                </p>
                <input
                  ref={mwFileRef}
                  type="file"
                  accept=".md,.txt,.opml,.xml,.csv,.mmd"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleExternalCardsFile(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => mwFileRef.current?.click()}
                  className="px-4 py-2 rounded-xl bg-[#2a9d8f] hover:bg-[#23867a] text-white text-[12px] font-semibold inline-flex items-center gap-1.5"
                >
                  <Icon name="description" className="w-4 h-4" />
                  <span>{t('backup.importMwFileBtn')}</span>
                </button>
              </div>

              {/* 3. Migración desde otra App (DevTools) */}
              <div className="rounded-2xl bg-white border border-[#e2cfb0] p-4 space-y-2.5">
                <h4 className="text-[13px] font-bold text-[#2f2419]">
                  3. {t('backup.importMwDevtoolsTitle')}
                </h4>
                <p className="text-[11px] text-[#5e4d3c] leading-relaxed">
                  {t('backup.importMwDevtoolsSteps')}
                </p>
                <textarea
                  value={mwJsonInput}
                  onChange={(e) => setMwJsonInput(e.target.value)}
                  rows={3}
                  placeholder={t('backup.importMwPlaceholder')}
                  className="w-full rounded-xl bg-[#fffaf2] border border-[#e2cfb0] p-2.5 text-[11px] font-mono text-[#2f2419] outline-none focus:border-[#ee7c2b]"
                />
                <button
                  type="button"
                  disabled={!mwJsonInput.trim()}
                  onClick={handleMigrateExternalStorage}
                  className="px-4 py-2 rounded-xl bg-[#f4e8d0] hover:bg-[#e8d7b8] text-[#2f2419] text-[12px] font-bold disabled:opacity-45"
                >
                  {t('backup.importMwConfirm')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}

export default BackupImportModal;
