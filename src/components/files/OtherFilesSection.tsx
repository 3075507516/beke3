import React, { useState, useRef, useMemo } from 'react';
import JSZip from 'jszip';
import { useApp } from '../../context/AppContext';
import { OtherFileItem, ViewMode } from '../../types';
import { resolveFileUrl } from '../../utils/storage';
import { translateInline } from '../../utils/i18n';
import {
  FolderArchive,
  Upload,
  Download,
  Trash2,
  CheckSquare,
  Square,
  Columns,
  Grid3X3,
  List,
  LayoutGrid,
  Shield,
  Search,
  X,
  FileArchive,
  Smartphone,
  FileText,
  File as FileIcon,
  ArrowUpDown,
} from 'lucide-react';

const formatFileSize = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

const getExtensionFromName = (filename: string): string => {
  const clean = filename.split('?')[0].trim();
  const lastDot = clean.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === clean.length - 1) return 'FILE';
  return clean.slice(lastDot + 1).toUpperCase().slice(0, 10);
};

const inferCategory = (ext: string): string => {
  const lower = ext.toLowerCase();
  if (['apk', 'aab', 'ipa', 'xapk'].includes(lower)) return '安装包';
  if (['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz'].includes(lower)) return '压缩包';
  if (['exe', 'msi', 'dmg', 'pkg', 'deb', 'rpm', 'appimage'].includes(lower)) return '软件安装';
  if (['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'md', 'csv', 'json'].includes(lower)) return '文档资料';
  return '通用文件';
};

export const OtherFilesSection: React.FC = () => {
  const {
    otherFiles,
    setOtherFiles,
    currentUser,
    systemSettings,
    updateSystemSettings,
    uploadFile,
    deleteUploadedFiles,
    viewModes,
    setViewMode,
    startTransfer,
    updateTransferPercent,
    finishTransfer,
    deviceMode,
    showToast,
    locale,
    t,
  } = useApp();
  const tx = (source: string) => translateInline(locale, source);

  const isAdmin = currentUser?.role === 'admin';
  const canViewOtherFiles = isAdmin || Boolean(systemSettings.allowPublicOtherFilesAccess);
  const canUploadFiles = isAdmin || (Boolean(currentUser) && Boolean(systemSettings.allowUserMediaManagement));
  const canManageFile = (item: OtherFileItem) =>
    isAdmin ||
    (Boolean(systemSettings.allowUserMediaManagement) &&
      Boolean(currentUser) &&
      ((Boolean(item.ownerId) && item.ownerId === currentUser?.id) ||
        (!item.ownerId && Boolean(item.ownerUsername) && item.ownerUsername === currentUser?.username)));

  const currentViewMode: ViewMode = viewModes['otherFiles'] || 'medium';
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [customNote, setCustomNote] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredFiles = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = otherFiles.filter(item => {
      if (!query) return true;
      const haystack = `${item.originalFilename || ''} ${item.name || ''} ${item.extension || ''} ${item.category || ''} ${item.description || ''}`.toLowerCase();
      return haystack.includes(query);
    });
    return [...list].sort((a, b) =>
      sortOrder === 'desc' ? (b.createdAt || 0) - (a.createdAt || 0) : (a.createdAt || 0) - (b.createdAt || 0)
    );
  }, [otherFiles, searchQuery, sortOrder]);

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsUploading(true);
    try {
      const additions: OtherFileItem[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const uploaded = await uploadFile(file);
        const ext = getExtensionFromName(file.name);
        additions.push({
          id: `ofile-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
          ownerId: currentUser?.id,
          ownerUsername: currentUser?.username,
          name: file.name,
          originalFilename: file.name,
          fileUrl: uploaded.url,
          fileSize: file.size,
          mimeType: file.type || 'application/octet-stream',
          extension: ext,
          category: inferCategory(ext),
          description: customNote.trim() || undefined,
          createdAt: Date.now() + i,
          updatedAt: Date.now() + i,
        });
      }
      setOtherFiles(prev => [...additions, ...prev]);
      setCustomNote('');
      showToast(`已成功上传 ${additions.length} 个文件`, 'success');
    } catch (error: any) {
      showToast(error?.message || '上传其它文件失败', 'error');
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]));
  };

  const handleSelectAll = () => {
    if (selectedIds.length === filteredFiles.length && filteredFiles.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredFiles.map(item => item.id));
    }
  };

  const handleDeleteSingle = (item: OtherFileItem) => {
    if (!canManageFile(item)) return;
    if (!window.confirm(`确认永久删除文件【${item.originalFilename || item.name}】及其云端存储桶原文件吗？`)) return;
    const removedUserItemIds = isAdmin && item.ownerId && item.ownerId !== currentUser?.id ? [item.id] : [];
    setOtherFiles(prev => prev.filter(entry => entry.id !== item.id));
    setSelectedIds(prev => prev.filter(id => id !== item.id));
    void deleteUploadedFiles([item.fileUrl], {
      exclude: { otherFileIds: [item.id] },
      freedBytes: Number(item.fileSize) || undefined,
      removedUserItemIds,
    });
  };

  const handleBatchDelete = () => {
    if (selectedIds.length === 0) return;
    const targets = otherFiles.filter(item => selectedIds.includes(item.id) && canManageFile(item));
    if (targets.length === 0) return;
    if (!window.confirm(`确认永久删除选中的 ${targets.length} 个文件及对应存储桶原文件吗？`)) return;
    const deletedIds = targets.map(item => item.id);
    const urls = targets.map(item => item.fileUrl).filter(Boolean);
    const freedBytes = targets.reduce((sum, item) => sum + (Number(item.fileSize) || 0), 0);
    const removedUserItemIds = isAdmin
      ? targets.filter(item => item.ownerId && item.ownerId !== currentUser?.id).map(item => item.id)
      : [];
    setOtherFiles(prev => prev.filter(item => !deletedIds.includes(item.id)));
    setSelectedIds([]);
    void deleteUploadedFiles(urls, {
      exclude: { otherFileIds: deletedIds },
      freedBytes,
      removedUserItemIds,
    });
  };

  const handleDownloadSingle = async (item: OtherFileItem) => {
    try {
      const resolved = await resolveFileUrl(item.fileUrl);
      const downloadUrl =
        resolved.startsWith('/api/files/') && !resolved.includes('download=')
          ? `${resolved}${resolved.includes('?') ? '&' : '?'}download=1`
          : resolved;
      const anchor = document.createElement('a');
      anchor.href = downloadUrl;
      anchor.download = item.originalFilename || item.name;
      anchor.rel = 'noopener noreferrer';
      anchor.click();
    } catch {
      showToast('文件下载链接解析失败', 'error');
    }
  };

  const handleBatchDownloadZip = async () => {
    if (selectedIds.length === 0) return;
    const targets = otherFiles.filter(item => selectedIds.includes(item.id));
    if (targets.length === 0) return;
    startTransfer('download', `fox3_other_files_${targets.length}.zip`);
    try {
      const zip = new JSZip();
      for (let i = 0; i < targets.length; i++) {
        const item = targets[i];
        const filename = item.originalFilename || item.name || `file-${i + 1}`;
        try {
          const resolved = await resolveFileUrl(item.fileUrl);
          const resp = await fetch(resolved);
          const blob = await resp.blob();
          zip.file(filename, blob);
        } catch {
          zip.file(`${filename}.url.txt`, `${filename}\n${item.fileUrl}\n`);
        }
        updateTransferPercent(Math.round(((i + 1) / targets.length) * 85));
      }
      const content = await zip.generateAsync({ type: 'blob' });
      updateTransferPercent(100);
      const link = document.createElement('a');
      const objectUrl = URL.createObjectURL(content);
      link.href = objectUrl;
      link.download = `fox3_other_files_${Date.now()}.zip`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    } finally {
      finishTransfer();
    }
  };

  const renderTypeIcon = (item: OtherFileItem, large = false) => {
    const ext = (item.extension || getExtensionFromName(item.originalFilename || item.name)).toLowerCase();
    const boxSize = large ? 'w-14 h-14' : 'w-10 h-10';
    const iconSize = large ? 'w-7 h-7' : 'w-5 h-5';
    if (['apk', 'aab', 'ipa', 'xapk'].includes(ext)) {
      return (
        <div className={`${boxSize} rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-300 flex flex-col items-center justify-center shrink-0`}>
          <Smartphone className={iconSize} />
        </div>
      );
    }
    if (['zip', 'rar', '7z', 'tar', 'gz', 'tgz'].includes(ext)) {
      return (
        <div className={`${boxSize} rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-300 flex flex-col items-center justify-center shrink-0`}>
          <FileArchive className={iconSize} />
        </div>
      );
    }
    if (['pdf', 'doc', 'docx', 'txt', 'md'].includes(ext)) {
      return (
        <div className={`${boxSize} rounded-2xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-600 dark:text-sky-300 flex flex-col items-center justify-center shrink-0`}>
          <FileText className={iconSize} />
        </div>
      );
    }
    return (
      <div className={`${boxSize} rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-indigo-600 dark:text-indigo-300 flex flex-col items-center justify-center shrink-0`}>
        <FileIcon className={iconSize} />
      </div>
    );
  };

  const getLayoutClass = () => {
    if (deviceMode === 'mobile') {
      switch (currentViewMode) {
        case 'big':
          return 'grid grid-cols-1 gap-4';
        case 'small':
          return 'space-y-2.5';
        case 'medium':
        case 'original':
        default:
          return 'grid grid-cols-2 gap-3';
      }
    }
    switch (currentViewMode) {
      case 'big':
        return 'grid grid-cols-1 sm:grid-cols-2 gap-5';
      case 'medium':
        return 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4';
      case 'small':
        return 'space-y-2.5';
      case 'original':
      default:
        return 'grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-5';
    }
  };

  if (!canViewOtherFiles) {
    return (
      <div className="py-20 text-center space-y-3">
        <Shield className="w-12 h-12 mx-auto text-rose-500/80" />
        <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 font-serif-sc">
          管理员专属其它文件区
        </h3>
        <p className="text-xs text-slate-500 max-w-sm mx-auto">
          此专区默认仅管理员可见；管理员可在顶部「非管理员可见」开关打开后对普通用户和访客开放下载。
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-in fade-in min-w-0">
      {/* Header Card */}
      <div
        className={`p-4 sm:p-5 rounded-3xl border shadow-sm space-y-4 ${
          systemSettings.transparentCards
            ? 'bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border-white/20'
            : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
        }`}
      >
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                  systemSettings.allowPublicOtherFilesAccess
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-900/50'
                    : 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border-rose-200/60 dark:border-rose-900/50'
                }`}
              >
                <Shield className="w-3 h-3" />
                <span>{systemSettings.allowPublicOtherFilesAccess ? '已开启公开下载 · 删除限授权' : '管理员专属文件区'}</span>
              </div>

              {isAdmin && (
                <label className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-[11px] font-medium text-sky-700 dark:text-sky-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(systemSettings.allowPublicOtherFilesAccess)}
                    onChange={e => updateSystemSettings({ allowPublicOtherFilesAccess: e.target.checked })}
                    className="w-3.5 h-3.5 accent-sky-500 rounded cursor-pointer"
                  />
                  <span>非管理员可见</span>
                </label>
              )}
            </div>

            <h2 className="text-lg sm:text-xl font-bold font-serif-sc text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <FolderArchive className="w-5 h-5 text-indigo-500 shrink-0" />
              <span>其它文件区（APK / 压缩包 / 通用软件与资料）</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 break-words">
              支持上传并保留原文件名，支持 4 种列表/网格模式、批量下载 ZIP 与联动清理存储桶彻底删除
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 4 View Mode Switcher (identical to Gallery) */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setViewMode('otherFiles', 'big')}
                title={t('views.big')}
                className={`p-1.5 rounded-lg transition ${currentViewMode === 'big' ? 'bg-white dark:bg-slate-700 text-indigo-500 shadow-xs' : 'text-slate-400'}`}
              >
                <Columns className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('otherFiles', 'medium')}
                title={t('views.medium')}
                className={`p-1.5 rounded-lg transition ${currentViewMode === 'medium' ? 'bg-white dark:bg-slate-700 text-indigo-500 shadow-xs' : 'text-slate-400'}`}
              >
                <Grid3X3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('otherFiles', 'small')}
                title={t('views.small')}
                className={`p-1.5 rounded-lg transition ${currentViewMode === 'small' ? 'bg-white dark:bg-slate-700 text-indigo-500 shadow-xs' : 'text-slate-400'}`}
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('otherFiles', 'original')}
                title={t('views.original')}
                className={`p-1.5 rounded-lg transition ${currentViewMode === 'original' ? 'bg-white dark:bg-slate-700 text-indigo-500 shadow-xs' : 'text-slate-400'}`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
              </button>
            </div>

            {canUploadFiles && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-indigo-500 to-sky-600 hover:from-indigo-600 hover:to-sky-700 text-white text-xs font-semibold rounded-xl shadow-md transition disabled:opacity-60"
                >
                  <Upload className="w-4 h-4" />
                  <span>{isUploading ? '上传中...' : '批量上传文件'}</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".apk,.zip,.rar,.7z,.tar,.gz,.tgz,.ipa,.deb,.rpm,.dmg,.iso,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.json,*/*"
                  multiple
                  onChange={handleUploadFiles}
                  className="hidden"
                />
              </div>
            )}
          </div>
        </div>

        {canUploadFiles && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row gap-2 sm:items-center">
            <input
              type="text"
              value={customNote}
              onChange={e => setCustomNote(e.target.value)}
              placeholder="可选：上传前输入文件备注说明（如版本号、提取码或适用系统）"
              className="flex-1 min-w-0 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        )}
      </div>

      {/* Search, Sort & Batch Bar */}
      <div
        className={`p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2.5 text-xs ${
          systemSettings.transparentCards
            ? 'bg-white/60 dark:bg-slate-900/60 backdrop-blur-md border-white/20'
            : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleSelectAll}
            className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium hover:text-indigo-500"
          >
            {selectedIds.length === filteredFiles.length && filteredFiles.length > 0 ? (
              <CheckSquare className="w-4 h-4 text-indigo-500" />
            ) : (
              <Square className="w-4 h-4 text-slate-400" />
            )}
            <span>{t('action.selectAll')} ({selectedIds.length}/{filteredFiles.length})</span>
          </button>

          {selectedIds.length > 0 && (
            <>
              {selectedIds.some(id => {
                const file = otherFiles.find(entry => entry.id === id);
                return file ? canManageFile(file) : false;
              }) && (
                <button
                  type="button"
                  onClick={handleBatchDelete}
                  className="flex items-center gap-1 text-rose-500 hover:text-rose-600 font-semibold"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t('action.batchDelete')} ({selectedIds.length})</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleBatchDownloadZip}
                className="flex items-center gap-1 text-sky-600 dark:text-sky-400 font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t('action.batchDownload')} ({selectedIds.length})</span>
              </button>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-56 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="搜索文件名、后缀或备注…"
              className="w-full pl-8 pr-7 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSortOrder(prev => (prev === 'desc' ? 'asc' : 'desc'))}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 shrink-0"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-indigo-500" />
            <span>{sortOrder === 'desc' ? '最新倒序' : '最早顺序'}</span>
          </button>
        </div>
      </div>

      {/* Empty State */}
      {filteredFiles.length === 0 ? (
        <div className="p-12 text-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-900/60 space-y-2">
          <FolderArchive className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            {otherFiles.length === 0 ? '暂无上传的其它文件（支持 APK / ZIP / RAR / 7Z / 文档等）' : '没有匹配搜索条件的文件'}
          </p>
        </div>
      ) : (
        <div className={getLayoutClass()}>
          {filteredFiles.map(item => {
            const isSelected = selectedIds.includes(item.id);
            const displayName = item.originalFilename || item.name;
            const extLabel = (item.extension || getExtensionFromName(displayName)).toUpperCase();

            if (currentViewMode === 'small') {
              return (
                <div
                  key={item.id}
                  className={`p-3 rounded-2xl border shadow-sm flex items-center justify-between gap-2.5 min-w-0 transition ${
                    isSelected ? 'ring-2 ring-indigo-500' : ''
                  } ${
                    systemSettings.transparentCards
                      ? 'bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border-white/20'
                      : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => handleToggleSelect(item.id)}
                      className="p-1 text-slate-400 hover:text-indigo-500 shrink-0"
                    >
                      {isSelected ? <CheckSquare className="w-4 h-4 text-indigo-500" /> : <Square className="w-4 h-4" />}
                    </button>
                    {renderTypeIcon(item, false)}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                          {displayName}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-500 shrink-0">
                          {extLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        {formatFileSize(item.fileSize)} • {new Date(item.createdAt).toLocaleDateString()}
                        {item.description ? ` • ${item.description}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleDownloadSingle(item)}
                      className="p-2 rounded-lg text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40"
                      title={tx('下载原文件')}
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    {canManageFile(item) && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSingle(item)}
                        className="p-2 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        title={tx('删除文件')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            return (
              <div
                key={item.id}
                className={`p-4 rounded-2xl border shadow-sm flex flex-col justify-between gap-3 min-w-0 transition hover:shadow-md ${
                  isSelected ? 'ring-2 ring-indigo-500' : ''
                } ${
                  systemSettings.transparentCards
                    ? 'bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border-white/20'
                    : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {renderTypeIcon(item, currentViewMode === 'big')}
                    <div className="min-w-0">
                      <span className="inline-block px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/40 text-[10px] font-mono font-semibold text-indigo-600 dark:text-indigo-300">
                        {extLabel} · {item.category || inferCategory(extLabel)}
                      </span>
                      <p className="text-[11px] text-slate-400 mt-0.5">{formatFileSize(item.fileSize)}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleSelect(item.id)}
                    className="p-1 text-slate-400 hover:text-indigo-500 shrink-0"
                    aria-label={`选择 ${displayName}`}
                  >
                    {isSelected ? <CheckSquare className="w-4 h-4 text-indigo-500" /> : <Square className="w-4 h-4" />}
                  </button>
                </div>

                <div className="min-w-0 space-y-1">
                  <h3 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 break-all line-clamp-2">
                    {displayName}
                  </h3>
                  {item.description && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 break-words line-clamp-2">
                      {item.description}
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <span className="text-[10px] text-slate-400 truncate">
                    {new Date(item.createdAt).toLocaleDateString()}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleDownloadSingle(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-300 hover:bg-sky-100 text-[11px] font-semibold transition"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>下载</span>
                    </button>
                    {canManageFile(item) && (
                      <button
                        type="button"
                        onClick={() => handleDeleteSingle(item)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                        title="删除文件"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
