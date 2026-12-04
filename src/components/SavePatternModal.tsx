import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import type { WorkspaceState } from '../data/store';
import type { CustomPatternCaptureMode, CustomPatternDefinition } from '../types/patterns';
import { downloadTextFile, slugifyFilename } from '../utils/exporters';
import {
  buildTramaPatternExportPayload,
  captureCustomPatternFromWorkspace,
  collectPatternLocalMediaUris,
  estimatePatternSizeKb,
} from '../utils/patternOps';

const FOLDER_COLOR_SWATCHES = [
  '#ee7c2b',
  '#2a9d8f',
  '#3b7a9e',
  '#8a5a8b',
  '#c9a050',
  '#5d9b6f',
  '#b86f6f',
  '#726a95',
];

const LARGE_PATTERN_WARN_KB = 250;

export interface SavePatternModalProps {
  state: WorkspaceState;
  initialFolderId?: string | null;
  onSavePattern: (pattern: CustomPatternDefinition) => void;
  onClose: () => void;
}

export function SavePatternModal({
  state,
  initialFolderId,
  onSavePattern,
  onClose,
}: SavePatternModalProps) {
  const activeWeaves = useMemo(() => state.weaves.filter((w) => !w.trashed), [state.weaves]);

  const foldersWithActiveHilos = useMemo(
    () =>
      state.folders.filter((f) => activeWeaves.some((w) => w.folderId === f.id)),
    [state.folders, activeWeaves]
  );

  const initialFolder =
    (initialFolderId
      ? foldersWithActiveHilos.find((f) => f.id === initialFolderId)
      : undefined) ?? foldersWithActiveHilos[0];

  const [sourceKind, setSourceKind] = useState<'folder' | 'selection'>(
    initialFolder ? 'folder' : 'selection'
  );
  const [selectedFolderId, setSelectedFolderId] = useState<string>(initialFolder?.id ?? '');
  const [selectedHiloIds, setSelectedHiloIds] = useState<string[]>(() =>
    initialFolder
      ? activeWeaves.filter((w) => w.folderId === initialFolder.id).map((w) => w.id)
      : activeWeaves.slice(0, 3).map((w) => w.id)
  );
  const [captureMode, setCaptureMode] = useState<CustomPatternCaptureMode>('structure-only');
  const [title, setTitle] = useState<string>(
    initialFolder ? `Patrón · ${initialFolder.name}` : 'Mi Patrón de Sistema'
  );
  const [description, setDescription] = useState<string>('');
  const [folderDefaultName, setFolderDefaultName] = useState<string>(
    initialFolder?.name ?? 'Nuevo Proyecto'
  );
  const [folderColor, setFolderColor] = useState<string>(initialFolder?.color ?? '#ee7c2b');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedActiveCount = useMemo(() => {
    if (sourceKind === 'folder') {
      if (!selectedFolderId) return 0;
      return activeWeaves.filter((w) => w.folderId === selectedFolderId).length;
    }
    const idSet = new Set(selectedHiloIds);
    return activeWeaves.filter((w) => idSet.has(w.id)).length;
  }, [sourceKind, selectedFolderId, selectedHiloIds, activeWeaves]);

  const previewInfo = useMemo(() => {
    if (selectedActiveCount === 0) return null;
    try {
      const built = captureCustomPatternFromWorkspace(state, {
        title: title.trim() || 'Patrón propio',
        description,
        folderDefaultName: folderDefaultName.trim() || title.trim() || 'Proyecto',
        folderColor,
        captureMode,
        sourceKind,
        folderId: selectedFolderId,
        hiloIds: selectedHiloIds,
      });
      const sizeKb = estimatePatternSizeKb(built);
      const localMediaCount = collectPatternLocalMediaUris(built).length;
      return {
        pattern: built,
        sizeKb,
        localMediaCount,
        totalCards: built.hilos.reduce((sum, h) => sum + h.nodes.length, 0),
        totalObjects: built.hilos.reduce((sum, h) => sum + h.lienzo.objects.length, 0),
      };
    } catch {
      return null;
    }
  }, [
    selectedActiveCount,
    state,
    title,
    description,
    folderDefaultName,
    folderColor,
    captureMode,
    sourceKind,
    selectedFolderId,
    selectedHiloIds,
  ]);

  const toggleHiloSelection = (hiloId: string) => {
    setSelectedHiloIds((prev) =>
      prev.includes(hiloId) ? prev.filter((id) => id !== hiloId) : [...prev, hiloId]
    );
  };

  const handleSave = (alsoExportJson: boolean) => {
    setErrorMsg(null);
    if (selectedActiveCount === 0) {
      setErrorMsg('Selecciona al menos 1 Hilo activo para guardar el Patrón.');
      return;
    }
    try {
      const captured = captureCustomPatternFromWorkspace(state, {
        title: title.trim() || 'Patrón propio',
        description,
        folderDefaultName: folderDefaultName.trim() || title.trim() || 'Proyecto',
        folderColor,
        captureMode,
        sourceKind,
        folderId: selectedFolderId,
        hiloIds: selectedHiloIds,
      });
      onSavePattern(captured);
      if (alsoExportJson) {
        const payload = buildTramaPatternExportPayload(captured);
        downloadTextFile(
          `trama-patron-${slugifyFilename(captured.title, 'patron')}.json`,
          JSON.stringify(payload, null, 2),
          'application/json;charset=utf-8'
        );
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo capturar el Patrón.');
    }
  };

  const modalNode = (
    <div
      className="fixed inset-0 z-[140] bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] rounded-2xl bg-[#fffaf2] border border-[#e2cfb0] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#e2cfb0] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <Icon name="account_tree" className="w-5 h-5 text-[#ee7c2b]" />
            <div>
              <h3 className="text-[16px] font-bold text-[#2f2419]">
                Guardar como Patrón propio
              </h3>
              <p className="text-[11.5px] text-[#7a6855]">
                Captura tus Hilos, enlaces cruzados, Lienzos y topología de Entramado para reutilizarlos.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-8 h-8 rounded-full hover:bg-[#f4e8d0] flex items-center justify-center text-[#5e4d3c]"
          >
            <Icon name="close" className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 text-[12.5px]">
          {errorMsg && (
            <div className="rounded-xl px-3.5 py-2.5 bg-red-50 border border-red-300 text-red-800 text-[12px] font-medium">
              {errorMsg}
            </div>
          )}

          {activeWeaves.length === 0 ? (
            <div className="rounded-xl p-4 bg-[#f4e8d0]/60 border border-[#e2cfb0] text-[#5e4d3c] text-center">
              No hay Hilos activos disponibles en tu espacio para crear un Patrón.
            </div>
          ) : (
            <>
              {/* 1. Origen */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#7a6855]">
                  1. Qué capturar
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={foldersWithActiveHilos.length === 0}
                    onClick={() => {
                      setSourceKind('folder');
                      const target =
                        foldersWithActiveHilos.find((f) => f.id === selectedFolderId) ??
                        foldersWithActiveHilos[0];
                      if (target) {
                        setSelectedFolderId(target.id);
                        setTitle(`Patrón · ${target.name}`);
                        setFolderDefaultName(target.name);
                        setFolderColor(target.color);
                      }
                    }}
                    className={`p-3 rounded-xl border text-left transition-colors disabled:opacity-45 ${
                      sourceKind === 'folder'
                        ? 'bg-[#ee7c2b]/10 border-[#ee7c2b] text-[#2f2419]'
                        : 'bg-white border-[#e2cfb0] text-[#5e4d3c] hover:border-[#ee7c2b]/50'
                    }`}
                  >
                    <div className="font-bold text-[12.5px]">Carpeta completa</div>
                    <div className="text-[11px] text-[#7a6855] mt-0.5">
                      Captura todos los Hilos activos de una carpeta y su marco en Entramado.
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSourceKind('selection')}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      sourceKind === 'selection'
                        ? 'bg-[#ee7c2b]/10 border-[#ee7c2b] text-[#2f2419]'
                        : 'bg-white border-[#e2cfb0] text-[#5e4d3c] hover:border-[#ee7c2b]/50'
                    }`}
                  >
                    <div className="font-bold text-[12.5px]">Selección manual de Hilos</div>
                    <div className="text-[11px] text-[#7a6855] mt-0.5">
                      Elige puntualmente qué Hilos incluir en el sistema reutilizable.
                    </div>
                  </button>
                </div>

                {sourceKind === 'folder' ? (
                  <select
                    value={selectedFolderId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setSelectedFolderId(nextId);
                      const fld = foldersWithActiveHilos.find((f) => f.id === nextId);
                      if (fld) {
                        setTitle(`Patrón · ${fld.name}`);
                        setFolderDefaultName(fld.name);
                        setFolderColor(fld.color);
                      }
                    }}
                    className="w-full h-9 px-3 rounded-xl bg-white border border-[#e2cfb0] text-[12.5px] font-medium outline-none focus:border-[#ee7c2b]"
                  >
                    {foldersWithActiveHilos.map((f) => {
                      const count = activeWeaves.filter((w) => w.folderId === f.id).length;
                      return (
                        <option key={f.id} value={f.id}>
                          {f.name} ({count} {count === 1 ? 'Hilo' : 'Hilos'})
                        </option>
                      );
                    })}
                  </select>
                ) : (
                  <div className="max-h-40 overflow-y-auto rounded-xl bg-white border border-[#e2cfb0] p-2 space-y-1">
                    {activeWeaves.map((w) => {
                      const checked = selectedHiloIds.includes(w.id);
                      return (
                        <label
                          key={w.id}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg hover:bg-[#f4e8d0]/60 cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleHiloSelection(w.id)}
                              className="accent-[#ee7c2b]"
                            />
                            <span className="truncate font-medium text-[#2f2419]">{w.title}</span>
                          </span>
                          <span className="text-[10.5px] text-[#7a6855] shrink-0">
                            {w.nodes.length} tarj. · {w.lienzo?.objects.length ?? 0} obj.
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* 2. Modo de datos */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#7a6855]">
                  2. Modo de captura de datos
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setCaptureMode('structure-only')}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      captureMode === 'structure-only'
                        ? 'bg-[#2a9d8f]/12 border-[#2a9d8f] text-[#2f2419]'
                        : 'bg-white border-[#e2cfb0] text-[#5e4d3c] hover:border-[#2a9d8f]/60'
                    }`}
                  >
                    <div className="font-bold text-[12.5px]">Solo estructura limpia (Recomendado)</div>
                    <div className="text-[11px] text-[#7a6855] mt-0.5">
                      Conserva Lienzos, propiedades y etiquetas con 1 tarjeta guía por etiqueta usada.
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCaptureMode('with-data')}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      captureMode === 'with-data'
                        ? 'bg-[#2a9d8f]/12 border-[#2a9d8f] text-[#2f2419]'
                        : 'bg-white border-[#e2cfb0] text-[#5e4d3c] hover:border-[#2a9d8f]/60'
                    }`}
                  >
                    <div className="font-bold text-[12.5px]">Con contenido actual</div>
                    <div className="text-[11px] text-[#7a6855] mt-0.5">
                      Clona todas las tarjetas y Lienzos actuales (excluye comentarios personales).
                    </div>
                  </button>
                </div>
              </div>

              {/* 3. Metadatos */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-[#68594e]">
                    Nombre del Patrón
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ej. Obra Residencial Base"
                    className="w-full h-9 px-3 rounded-xl bg-white border border-[#e2cfb0] text-[12.5px] outline-none focus:border-[#ee7c2b]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-[#68594e]">
                    Nombre de carpeta por defecto
                  </label>
                  <input
                    type="text"
                    value={folderDefaultName}
                    onChange={(e) => setFolderDefaultName(e.target.value)}
                    placeholder="Ej. Nuevo Proyecto"
                    className="w-full h-9 px-3 rounded-xl bg-white border border-[#e2cfb0] text-[12.5px] outline-none focus:border-[#ee7c2b]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div className="space-y-1">
                  <label className="block text-[11px] font-bold text-[#68594e]">
                    Descripción (opcional)
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Cuándo usar este sistema de trabajo..."
                    className="w-full h-9 px-3 rounded-xl bg-white border border-[#e2cfb0] text-[12.5px] outline-none focus:border-[#ee7c2b]"
                  />
                </div>
                <div className="space-y-1">
                  <div className="text-[11px] font-bold text-[#68594e]">Color de carpeta</div>
                  <div className="flex items-center gap-1.5 h-9">
                    {FOLDER_COLOR_SWATCHES.map((col) => (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setFolderColor(col)}
                        aria-label={`Color ${col}`}
                        style={{ backgroundColor: col }}
                        className={`w-6 h-6 rounded-full transition-transform ${
                          folderColor === col ? 'ring-2 ring-offset-2 ring-[#2f2419] scale-110' : 'opacity-80 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* 4. Resumen y peso estimado (M3) */}
              {previewInfo && (
                <div className="rounded-xl bg-[#f4e8d0]/60 border border-[#e2cfb0] p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] font-bold text-[#2f2419]">
                      Resumen de captura: {previewInfo.pattern.hilos.length}{' '}
                      {previewInfo.pattern.hilos.length === 1 ? 'Hilo' : 'Hilos'} ·{' '}
                      {previewInfo.totalCards} tarjetas · {previewInfo.totalObjects} objetos ·{' '}
                      {previewInfo.pattern.connections.length} conexiones ·{' '}
                      {previewInfo.pattern.portals.length} portales
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                        previewInfo.sizeKb > LARGE_PATTERN_WARN_KB
                          ? 'bg-amber-100 border-amber-300 text-amber-900'
                          : 'bg-white border-[#e2cfb0] text-[#5e4d3c]'
                      }`}
                    >
                      ~{previewInfo.sizeKb} KB
                    </span>
                  </div>

                  {previewInfo.sizeKb > LARGE_PATTERN_WARN_KB && (
                    <div className="text-[11.5px] text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                      Este Patrón supera {LARGE_PATTERN_WARN_KB} KB en almacenamiento local. Te recomendamos usar{' '}
                      <strong>Solo estructura limpia</strong> o exportarlo como archivo <strong>.json</strong>.
                    </div>
                  )}

                  {previewInfo.localMediaCount > 0 && (
                    <div className="text-[11px] text-[#7a6855]">
                      Contiene {previewInfo.localMediaCount} archivo(s) multimedia locales (`media://`): funcionarán en este navegador y en respaldos completos `.json`.
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#e2cfb0] bg-[#f4e8d0]/40 flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full bg-white border border-[#e2cfb0] text-[#463f39] text-[12px] font-semibold hover:bg-[#f4e8d0]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={selectedActiveCount === 0}
            onClick={() => handleSave(true)}
            className="px-4 py-2 rounded-full bg-[#2a9d8f] text-white text-[12px] font-semibold hover:opacity-90 disabled:opacity-45"
          >
            Guardar y exportar (.json)
          </button>
          <button
            type="button"
            disabled={selectedActiveCount === 0}
            onClick={() => handleSave(false)}
            className="px-4 py-2 rounded-full bg-[#ee7c2b] text-white text-[12px] font-semibold hover:opacity-90 disabled:opacity-45"
          >
            Guardar en Mis Patrones
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}

export default SavePatternModal;
