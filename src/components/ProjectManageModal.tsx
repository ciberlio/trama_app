import React, { useState } from 'react';
import { Icon } from './Icon';
import type { WeaveFolder, WeaveProject, WeaveSpace } from '../data/store';
import type { DeleteProjectMode } from '../data/workspaceOps';
import { tp } from '../i18n/projectsUiEs';
import { resolveHiloProjectId } from '../utils/projectScope';

const PROJECT_COLORS = [
  '#ee7c2b',
  '#2a9d8f',
  '#3b7a9e',
  '#8a5a8b',
  '#c9a050',
  '#5d9b6f',
  '#b86f6f',
  '#726a95',
];

export type ProjectModalMode = 'create' | 'edit';

export interface ProjectManageModalProps {
  mode: ProjectModalMode;
  project?: WeaveProject | null;
  projects: WeaveProject[];
  folders: WeaveFolder[];
  activeWeaves: WeaveSpace[];
  onCreateProject: (name: string, options: { description?: string; color: string }, folderIds: string[]) => void;
  onUpdateProject: (
    projectId: string,
    patch: { name: string; description?: string; color: string },
    assignedFolderIds: string[]
  ) => void;
  onDeleteProject: (projectId: string, mode: DeleteProjectMode) => void;
  onClose: () => void;
}

export function ProjectManageModal({
  mode,
  project,
  projects,
  folders,
  activeWeaves,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onClose,
}: ProjectManageModalProps) {
  const isEdit = mode === 'edit' && Boolean(project);
  const [name, setName] = useState(isEdit && project ? project.name : '');
  const [description, setDescription] = useState(
    isEdit && project?.description ? project.description : ''
  );
  const [color, setColor] = useState(isEdit && project ? project.color : '#ee7c2b');
  const [selectedFolderIds, setSelectedFolderIds] = useState<string[]>(() =>
    isEdit && project
      ? folders.filter((f) => f.projectId === project.id).map((f) => f.id)
      : []
  );
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleteMode, setDeleteMode] = useState<DeleteProjectMode>('unassign');

  const projectsById = new Map(projects.map((p) => [p.id, p]));
  const foldersById = new Map(folders.map((f) => [f.id, f]));

  const affectedFoldersCount =
    isEdit && project ? folders.filter((f) => f.projectId === project.id).length : 0;
  const affectedHilosCount =
    isEdit && project
      ? activeWeaves.filter((w) => resolveHiloProjectId(w, foldersById) === project.id).length
      : 0;

  const toggleFolder = (fid: string) => {
    setSelectedFolderIds((prev) =>
      prev.includes(fid) ? prev.filter((id) => id !== fid) : [...prev, fid]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    if (isEdit && project) {
      onUpdateProject(
        project.id,
        { name: cleanName, description: description.trim(), color },
        selectedFolderIds
      );
    } else {
      onCreateProject(cleanName, { description: description.trim(), color }, selectedFolderIds);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[140] bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#fffaf2] border border-[#e2cfb0] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#e2cfb0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} />
            <h3 className="text-[16px] font-bold text-[#2f2419]">
              {confirmDeleteOpen
                ? tp('proj.modal.deleteTitle')
                : isEdit
                  ? tp('proj.modal.editTitle')
                  : tp('proj.modal.createTitle')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tp('proj.modal.cancelBtn')}
            className="w-7 h-7 rounded-full hover:bg-black/5 flex items-center justify-center text-[#5e4d3c]"
          >
            <Icon name="close" className="w-4 h-4" />
          </button>
        </div>

        {confirmDeleteOpen && isEdit && project ? (
          <div className="p-5 space-y-4">
            <p className="text-[13px] text-[#463f39] leading-relaxed">
              {affectedFoldersCount > 0 || affectedHilosCount > 0
                ? tp('proj.modal.deleteWarn', {
                    name: project.name,
                    folders: affectedFoldersCount,
                    hilos: affectedHilosCount,
                  })
                : tp('proj.modal.deleteEmpty')}
            </p>

            {(affectedFoldersCount > 0 || affectedHilosCount > 0) && (
              <div className="space-y-2">
                <label
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                    deleteMode === 'unassign'
                      ? 'bg-[#2a9d8f]/10 border-[#2a9d8f]'
                      : 'bg-white border-[#e2cfb0]'
                  }`}
                >
                  <input
                    type="radio"
                    name="delete-project-mode"
                    checked={deleteMode === 'unassign'}
                    onChange={() => setDeleteMode('unassign')}
                    className="mt-0.5 accent-[#2a9d8f]"
                  />
                  <span className="space-y-0.5">
                    <span className="block text-[12.5px] font-bold text-[#2f2419]">
                      {tp('proj.modal.deleteModeUnassign')}
                    </span>
                    <span className="block text-[11px] text-[#68594e]">
                      {tp('proj.modal.deleteModeUnassignHint')}
                    </span>
                  </span>
                </label>

                <label
                  className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                    deleteMode === 'trash-hilos'
                      ? 'bg-red-500/10 border-red-400'
                      : 'bg-white border-[#e2cfb0]'
                  }`}
                >
                  <input
                    type="radio"
                    name="delete-project-mode"
                    checked={deleteMode === 'trash-hilos'}
                    onChange={() => setDeleteMode('trash-hilos')}
                    className="mt-0.5 accent-red-600"
                  />
                  <span className="space-y-0.5">
                    <span className="block text-[12.5px] font-bold text-[#2f2419]">
                      {tp('proj.modal.deleteModeTrash')}
                    </span>
                    <span className="block text-[11px] text-[#68594e]">
                      {tp('proj.modal.deleteModeTrashHint')}
                    </span>
                  </span>
                </label>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-4 py-2 rounded-full bg-white border border-[#e2cfb0] text-[#463f39] text-[12px] font-semibold hover:bg-[#f4e8d0]"
              >
                {tp('proj.modal.cancelBtn')}
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteProject(project.id, deleteMode);
                  onClose();
                }}
                className="px-4 py-2 rounded-full bg-red-600 text-white text-[12px] font-bold hover:opacity-90"
              >
                {tp('proj.modal.confirmDelete')}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[#5e4d3c]">
                {tp('proj.modal.nameLabel')}
              </label>
              <input
                type="text"
                autoFocus
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={tp('proj.modal.namePlaceholder')}
                className="w-full h-10 px-3 rounded-xl bg-white border border-[#e2cfb0] text-[13.5px] text-[#2f2419] outline-none focus:border-[#ee7c2b]"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[12px] font-semibold text-[#5e4d3c]">
                {tp('proj.modal.descLabel')}
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={tp('proj.modal.descPlaceholder')}
                className="w-full h-9 px-3 rounded-xl bg-white border border-[#e2cfb0] text-[12.5px] text-[#2f2419] outline-none focus:border-[#ee7c2b]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-[12px] font-semibold text-[#5e4d3c]">
                {tp('proj.modal.colorLabel')}
              </div>
              <div className="flex items-center gap-2">
                {PROJECT_COLORS.map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setColor(col)}
                    style={{ backgroundColor: col }}
                    aria-label={`Color ${col}`}
                    className={`w-6 h-6 rounded-full transition-transform ${
                      color === col
                        ? 'ring-2 ring-offset-2 ring-[#2f2419] scale-110'
                        : 'opacity-80 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-[12px] font-semibold text-[#5e4d3c]">
                {tp('proj.modal.foldersLabel')}
              </div>
              {folders.length === 0 ? (
                <p className="text-[11.5px] italic text-[#7a6855]">
                  {tp('proj.modal.foldersEmpty')}
                </p>
              ) : (
                <div className="max-h-36 overflow-y-auto rounded-xl border border-[#e2cfb0] bg-white divide-y divide-[#e2cfb0]/50">
                  {folders.map((fld) => {
                    const checked = selectedFolderIds.includes(fld.id);
                    const otherProj =
                      fld.projectId && (!project || fld.projectId !== project.id)
                        ? projectsById.get(fld.projectId)
                        : null;
                    return (
                      <label
                        key={fld.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-[12px] cursor-pointer hover:bg-[#f4e8d0]/40"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleFolder(fld.id)}
                            className="accent-[#ee7c2b]"
                          />
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: fld.color }}
                          />
                          <span className="truncate font-medium text-[#2f2419]">{fld.name}</span>
                        </span>
                        {otherProj && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#f4e8d0] text-[#68594e] shrink-0">
                            {tp('proj.modal.otherProjTag', { project: otherProj.name })}
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#e2cfb0]/60">
              {isEdit && project ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="text-[12px] font-semibold text-red-700 hover:underline"
                >
                  {tp('proj.modal.deleteTrigger')}
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-full bg-white border border-[#e2cfb0] text-[#463f39] text-[12px] font-semibold hover:bg-[#f4e8d0]"
                >
                  {tp('proj.modal.cancelBtn')}
                </button>
                <button
                  type="submit"
                  disabled={!name.trim()}
                  className="px-5 py-2 rounded-full bg-[#ee7c2b] text-white text-[12.5px] font-bold hover:opacity-90 disabled:opacity-45"
                >
                  {isEdit ? tp('proj.modal.saveBtn') : tp('proj.modal.createBtn')}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export default ProjectManageModal;
