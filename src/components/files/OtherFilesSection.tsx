import React, { useState, useRef, useMemo } from 'react';
import JSZip from 'jszip';
import { useApp } from '../../context/AppContext';
import { OtherFileItem, ViewMode } from '../../types';
import { SafeImage } from '../common/SafeImage';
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
  ArrowUpDown,
  Pencil,
  Check,
} from 'lucide-react';

const formatFileSize = (bytes?: number): string => {
  if (bytes === undefined || bytes === null || !Number.isFinite(bytes)) return '未知大小';
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

const EXT_TO_MIME: Record<string, string> = {
  apk: 'application/vnd.android.package-archive',
  aab: 'application/x-authorware-bin',
  xapk: 'application/vnd.android.package-archive',
  ipa: 'application/octet-stream',
  zip: 'application/zip',
  rar: 'application/vnd.rar',
  '7z': 'application/x-7z-compressed',
  tar: 'application/x-tar',
  gz: 'application/gzip',
  tgz: 'application/gzip',
  'tar.gz': 'application/gzip',
  bz2: 'application/x-bzip2',
  'tar.bz2': 'application/x-bzip2',
  xz: 'application/x-xz',
  'tar.xz': 'application/x-xz',
  zst: 'application/zstd',
  'tar.zst': 'application/zstd',
  exe: 'application/vnd.microsoft.portable-executable',
  msi: 'application/x-ms-installer',
  dmg: 'application/x-apple-diskimage',
  pkg: 'application/octet-stream',
  deb: 'application/vnd.debian.binary-package',
  rpm: 'application/x-rpm',
  appimage: 'application/octet-stream',
  iso: 'application/x-iso9660-image',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  json: 'application/json',
  epub: 'application/epub+zip',
  mobi: 'application/x-mobipocket-ebook',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  avif: 'image/avif',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  flac: 'audio/flac',
  aac: 'audio/aac',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  webm: 'video/webm',
};

const MIME_TO_EXT: Record<string, string> = {
  'application/vnd.android.package-archive': 'apk',
  'application/zip': 'zip',
  'application/x-zip-compressed': 'zip',
  'application/vnd.rar': 'rar',
  'application/x-rar-compressed': 'rar',
  'application/x-7z-compressed': '7z',
  'application/x-tar': 'tar',
  'application/gzip': 'gz',
  'application/x-gzip': 'gz',
  'application/x-bzip2': 'bz2',
  'application/x-xz': 'xz',
  'application/x-iso9660-image': 'iso',
  'application/x-apple-diskimage': 'dmg',
  'application/vnd.debian.binary-package': 'deb',
  'application/x-rpm': 'rpm',
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/epub+zip': 'epub',
  'text/plain': 'txt',
  'text/markdown': 'md',
  'text/csv': 'csv',
  'application/json': 'json',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/bmp': 'bmp',
  'image/avif': 'avif',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/flac': 'flac',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

const safeDecodeName = (raw: string): string => {
  let value = String(raw || '').trim();
  for (let i = 0; i < 2; i++) {
    if (!/%[0-9a-fA-F]{2}/.test(value)) break;
    try {
      const decoded = decodeURIComponent(value);
      if (decoded === value) break;
      value = decoded;
    } catch {
      break;
    }
  }
  return value;
};

const stripStorageKeyPrefix = (raw: string): string => {
  const withoutPath = safeDecodeName(raw).split('?')[0].replace(/^\/api\/files\//i, '').replace(/^multipart\/\d+\//i, '').trim();
  const stripped = withoutPath
    .replace(/^\d{10,15}-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i, '')
    .replace(/^idb_file_\d{10,15}_/i, '');
  return stripped || withoutPath;
};

const splitFilename = (filename: string): { stem: string; ext: string } => {
  const clean = safeDecodeName(filename).split('?')[0].trim();
  const compoundExts = ['.tar.gz', '.tar.bz2', '.tar.xz', '.tar.zst'];
  const lower = clean.toLowerCase();
  for (const compound of compoundExts) {
    if (lower.endsWith(compound) && clean.length > compound.length) {
      return {
        stem: clean.slice(0, clean.length - compound.length),
        ext: clean.slice(clean.length - compound.length + 1),
      };
    }
  }
  const lastDot = clean.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === clean.length - 1) {
    return { stem: clean, ext: '' };
  }
  return {
    stem: clean.slice(0, lastDot),
    ext: clean.slice(lastDot + 1),
  };
};

const getExtensionFromName = (filename: string): string => {
  const { ext } = splitFilename(filename);
  return ext ? ext.toUpperCase().slice(0, 12) : '';
};

const inferMimeFromExt = (ext: string, rawMime?: string): string => {
  const cleanedMime = String(rawMime || '').split(';')[0].trim().toLowerCase();
  if (cleanedMime && cleanedMime !== 'application/octet-stream' && cleanedMime !== 'binary/octet-stream') {
    return String(rawMime || '').split(';')[0].trim();
  }
  const lower = String(ext || '').toLowerCase();
  return EXT_TO_MIME[lower] || 'application/octet-stream';
};

const inferCategory = (ext: string): string => {
  const lower = ext.toLowerCase();
  if (['apk', 'aab', 'ipa', 'xapk'].includes(lower)) return '安装包';
  if (['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'zst', 'tar.gz', 'tar.bz2', 'tar.xz', 'tar.zst'].includes(lower)) return '压缩包';
  if (['exe', 'msi', 'dmg', 'pkg', 'deb', 'rpm', 'appimage', 'iso'].includes(lower)) return '软件安装';
  if (['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'md', 'csv', 'json', 'epub', 'mobi'].includes(lower)) return '文档资料';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif'].includes(lower)) return '图像素材';
  if (['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'mp4', 'mov', 'mkv', 'webm'].includes(lower)) return '音视频';
  return '通用文件';
};

const getFormatLabel = (ext: string, mimeType: string): string => {
  const lower = ext.toLowerCase();
  if (lower === 'apk') return 'Android 应用安装包';
  if (lower === 'xapk') return 'Android 扩展安装包';
  if (lower === 'aab') return 'Android App Bundle';
  if (lower === 'ipa') return 'iOS 应用安装包';
  if (lower === 'zip') return 'ZIP 压缩归档';
  if (lower === 'rar') return 'RAR 压缩归档';
  if (lower === '7z') return '7-Zip 高压缩归档';
  if (['tar', 'gz', 'tgz', 'tar.gz', 'bz2', 'tar.bz2', 'xz', 'tar.xz', 'zst', 'tar.zst'].includes(lower)) return 'Linux/Unix 压缩包';
  if (lower === 'pdf') return 'PDF 便携式文档';
  if (lower === 'iso') return '光盘镜像文件';
  if (lower === 'dmg') return 'macOS 磁盘镜像';
  if (lower === 'deb') return 'Debian/Ubuntu 安装包';
  if (lower === 'rpm') return 'RPM 安装包';
  if (mimeType && mimeType !== 'application/octet-stream') return mimeType;
  return ext ? `${ext.toUpperCase()} 文件` : '二进制通用文件';
};

const normalizeOtherFileMeta = (item: OtherFileItem) => {
  const rawCandidate = item.originalFilename || item.name || item.fileUrl || '';
  const decoded = stripStorageKeyPrefix(rawCandidate);
  const urlExt = item.fileUrl ? getExtensionFromName(stripStorageKeyPrefix(item.fileUrl)) : '';
  const nameExt = getExtensionFromName(decoded);
  const storedExt = String(item.extension || '').trim().replace(/^\./, '').toUpperCase();
  const cleanMimeInput = String(item.mimeType || '').split(';')[0].trim().toLowerCase();
  const mimeExt = cleanMimeInput && MIME_TO_EXT[cleanMimeInput] ? MIME_TO_EXT[cleanMimeInput].toUpperCase() : '';
  const resolvedExt =
    nameExt ||
    (storedExt && storedExt !== 'FILE' ? storedExt : '') ||
    urlExt ||
    mimeExt ||
    'FILE';
  const displayName =
    decoded && splitFilename(decoded).ext
      ? decoded
      : decoded && resolvedExt !== 'FILE' && !decoded.toLowerCase().endsWith(`.${resolvedExt.toLowerCase()}`)
        ? `${decoded}.${resolvedExt.toLowerCase()}`
        : decoded || `file.${resolvedExt.toLowerCase()}`;
  const mimeType = inferMimeFromExt(resolvedExt, item.mimeType);
  const category = inferCategory(resolvedExt);
  const formatLabel = getFormatLabel(resolvedExt, mimeType);
  return { displayName, extLabel: resolvedExt.slice(0, 12), mimeType, category, formatLabel };
};

const isImageFile = (item: OtherFileItem): boolean => {
  const meta = normalizeOtherFileMeta(item);
  return meta.mimeType.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif'].includes(meta.extLabel.toLowerCase());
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
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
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
        const rawName = safeDecodeName(file.name || uploaded.originalName || uploaded.name || `file-${Date.now()}`);
        const rawExt = getExtensionFromName(rawName) || (uploaded.extension && uploaded.extension !== 'FILE' ? uploaded.extension.toUpperCase() : '');
        const cleanFileMime = String(file.type || uploaded.type || '').split(';')[0].trim().toLowerCase();
        const resolvedExt =
          rawExt ||
          (cleanFileMime && MIME_TO_EXT[cleanFileMime] ? MIME_TO_EXT[cleanFileMime].toUpperCase() : '') ||
          'FILE';
        const finalName =
          rawName && !splitFilename(rawName).ext && resolvedExt !== 'FILE'
            ? `${rawName}.${resolvedExt.toLowerCase()}`
            : rawName;
        const resolvedMime = inferMimeFromExt(resolvedExt, file.type || uploaded.type);
        additions.push({
          id: `ofile-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
          ownerId: currentUser?.id,
          ownerUsername: currentUser?.username,
          name: finalName,
          originalFilename: finalName,
          fileUrl: uploaded.url,
          fileSize: Number.isFinite(file.size) && file.size > 0 ? file.size : (Number(uploaded.size) || 0),
          mimeType: resolvedMime,
          extension: resolvedExt,
          category: inferCategory(resolvedExt),
          description: customNote.trim() || undefined,
          createdAt: Date.now() + i,
          updatedAt: Date.now() + i,
        });
      }
      setOtherFiles(prev => [...additions, ...prev]);
      setCustomNote('');
      showToast(`已按原文件名与格式成功上传 ${additions.length} 个文件`, 'success');
    } catch (error: any) {
      showToast(error?.message || '上传其它文件失败', 'error');
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  const startRename = (item: OtherFileItem) => {
    const meta = normalizeOtherFileMeta(item);
    setRenamingId(item.id);
    setRenameDraft(meta.displayName);
  };

  const commitRename = (item: OtherFileItem) => {
    const cleaned = renameDraft.replace(/[\\/:*?"<>|\r\n]+/g, '_').trim();
    if (!cleaned) {
      setRenamingId(null);
      return;
    }
    const origMeta = normalizeOtherFileMeta(item);
    const origParts = splitFilename(origMeta.displayName);
    const nextParts = splitFilename(cleaned);
    // Preserve original extension if user omitted an extension while renaming
    const finalName = !nextParts.ext && origParts.ext ? `${cleaned}.${origParts.ext}` : cleaned;
    const nextExt = getExtensionFromName(finalName) || origMeta.extLabel || 'FILE';
    const nextMime = inferMimeFromExt(nextExt, nextExt === origMeta.extLabel ? item.mimeType : undefined);

    setOtherFiles(prev =>
      prev.map(entry =>
        entry.id === item.id
          ? {
              ...entry,
              name: finalName,
              originalFilename: finalName,
              extension: nextExt,
              mimeType: nextMime,
              category: inferCategory(nextExt),
              updatedAt: Date.now(),
            }
          : entry
      )
    );
    setRenamingId(null);
    showToast(`文件已重命名为：${finalName}`, 'success');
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
      const displayName = normalizeOtherFileMeta(item).displayName || 'download.bin';
      const resolved = await resolveFileUrl(item.fileUrl);
      let downloadUrl = resolved;
      if (resolved.startsWith('/api/files/')) {
        const sep = resolved.includes('?') ? '&' : '?';
        downloadUrl = `${resolved}${sep}download=1&filename=${encodeURIComponent(displayName)}`;
      }
      const anchor = document.createElement('a');
      anchor.href = downloadUrl;
      anchor.download = displayName;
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
        const filename = normalizeOtherFileMeta(item).displayName || `file-${i + 1}`;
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

  const renderSchematicArtwork = (item: OtherFileItem, compact = false) => {
    const meta = normalizeOtherFileMeta(item);
    const ext = meta.extLabel.toUpperCase();
    const lower = ext.toLowerCase();
    const isApk = ['apk', 'aab', 'ipa', 'xapk'].includes(lower);
    const isArchive = ['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'zst', 'tar.gz', 'tar.bz2', 'tar.xz', 'tar.zst'].includes(lower);
    const isInstaller = ['exe', 'msi', 'dmg', 'pkg', 'deb', 'rpm', 'appimage', 'iso'].includes(lower);
    const isDoc = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'md', 'csv', 'json', 'epub', 'mobi'].includes(lower);

    if (isImageFile(item) && item.fileUrl) {
      return (
        <div className={compact ? 'w-12 h-10 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0 bg-slate-100 dark:bg-slate-800' : 'relative w-full aspect-[16/9] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800'}>
          <SafeImage src={item.fileUrl} alt={meta.displayName} className="w-full h-full object-cover" imageClassName="w-full h-full object-cover" />
          {!compact && (
            <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/60 text-white text-[10px] font-mono font-bold">
              {ext}
            </span>
          )}
        </div>
      );
    }

    const palette = isApk
      ? {
          bg: 'from-emerald-50 via-teal-50 to-emerald-100/70 dark:from-emerald-950/60 dark:via-teal-950/50 dark:to-emerald-900/40',
          border: 'border-emerald-200/80 dark:border-emerald-800/70',
          accent: 'text-emerald-600 dark:text-emerald-300',
          badge: 'bg-emerald-600 text-white',
          sub: 'Android / 移动安装包示意图',
        }
      : isArchive
      ? {
          bg: 'from-amber-50 via-orange-50 to-amber-100/70 dark:from-amber-950/60 dark:via-orange-950/50 dark:to-amber-900/40',
          border: 'border-amber-200/80 dark:border-amber-800/70',
          accent: 'text-amber-600 dark:text-amber-300',
          badge: 'bg-amber-500 text-white',
          sub: '多层压缩包封箱示意图',
        }
      : isInstaller
      ? {
          bg: 'from-violet-50 via-indigo-50 to-purple-100/70 dark:from-violet-950/60 dark:via-indigo-950/50 dark:to-purple-900/40',
          border: 'border-violet-200/80 dark:border-violet-800/70',
          accent: 'text-violet-600 dark:text-violet-300',
          badge: 'bg-violet-600 text-white',
          sub: '系统镜像与安装程序示意图',
        }
      : isDoc
      ? {
          bg: 'from-sky-50 via-blue-50 to-cyan-100/70 dark:from-sky-950/60 dark:via-blue-950/50 dark:to-cyan-900/40',
          border: 'border-sky-200/80 dark:border-sky-800/70',
          accent: 'text-sky-600 dark:text-sky-300',
          badge: 'bg-sky-600 text-white',
          sub: '文档与排版资料示意图',
        }
      : {
          bg: 'from-slate-100 via-cyan-50 to-slate-200/60 dark:from-slate-800 dark:via-slate-900 dark:to-slate-800',
          border: 'border-slate-200 dark:border-slate-700',
          accent: 'text-slate-600 dark:text-slate-300',
          badge: 'bg-slate-700 text-white',
          sub: '数字文件传输封包示意图',
        };

    if (compact) {
      return (
        <div className={`w-12 h-10 rounded-xl bg-gradient-to-br ${palette.bg} border ${palette.border} flex flex-col items-center justify-center shrink-0 relative overflow-hidden`}>
          <span className={`text-[9px] font-mono font-extrabold tracking-tight ${palette.accent}`}>{ext.slice(0, 6)}</span>
          <span className="w-6 h-1 rounded-full bg-current opacity-20 mt-0.5" />
        </div>
      );
    }

    return (
      <div className={`relative w-full aspect-[16/9] rounded-xl bg-gradient-to-br ${palette.bg} border ${palette.border} overflow-hidden flex items-center justify-between px-4 py-3 select-none`}>
        {/* Schematic Illustration Vector */}
        <div className="flex items-center gap-3 min-w-0 z-10">
          {isApk ? (
            <svg viewBox="0 0 64 64" className={`w-12 h-12 shrink-0 ${palette.accent}`} fill="none">
              <rect x="14" y="6" width="36" height="52" rx="7" stroke="currentColor" strokeWidth="2.5" fill="currentColor" fillOpacity="0.08" />
              <line x1="27" y1="12" x2="37" y2="12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              <path d="M32 23L42 29V41L32 47L22 41V29L32 23Z" stroke="currentColor" strokeWidth="2.2" fill="currentColor" fillOpacity="0.16" />
              <path d="M22 29L32 35L42 29M32 35V47" stroke="currentColor" strokeWidth="2" />
            </svg>
          ) : isArchive ? (
            <svg viewBox="0 0 64 64" className={`w-12 h-12 shrink-0 ${palette.accent}`} fill="none">
              <rect x="10" y="12" width="44" height="40" rx="6" stroke="currentColor" strokeWidth="2.5" fill="currentColor" fillOpacity="0.1" />
              <line x1="10" y1="24" x2="54" y2="24" stroke="currentColor" strokeWidth="2" />
              <rect x="28" y="12" width="8" height="28" rx="2" stroke="currentColor" strokeWidth="2" fill="currentColor" fillOpacity="0.2" />
              <circle cx="32" cy="34" r="2" fill="currentColor" />
              <path d="M28 17H36M28 21H36" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          ) : isInstaller ? (
            <svg viewBox="0 0 64 64" className={`w-12 h-12 shrink-0 ${palette.accent}`} fill="none">
              <rect x="8" y="10" width="48" height="42" rx="6" stroke="currentColor" strokeWidth="2.5" fill="currentColor" fillOpacity="0.08" />
              <line x1="8" y1="20" x2="56" y2="20" stroke="currentColor" strokeWidth="2" />
              <circle cx="15" cy="15" r="1.8" fill="currentColor" />
              <circle cx="21" cy="15" r="1.8" fill="currentColor" />
              <path d="M32 27V41M26 35L32 41L38 35" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
              <line x1="22" y1="45" x2="42" y2="45" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          ) : isDoc ? (
            <svg viewBox="0 0 64 64" className={`w-12 h-12 shrink-0 ${palette.accent}`} fill="none">
              <path d="M16 8H40L50 18V54C50 55.1 49.1 56 48 56H16C14.9 56 14 55.1 14 54V10C14 8.9 14.9 8 16 8Z" stroke="currentColor" strokeWidth="2.5" fill="currentColor" fillOpacity="0.08" />
              <path d="M40 8V18H50" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
              <line x1="21" y1="27" x2="43" y2="27" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              <line x1="21" y1="35" x2="43" y2="35" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              <line x1="21" y1="43" x2="34" y2="43" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          ) : (
            <svg viewBox="0 0 64 64" className={`w-12 h-12 shrink-0 ${palette.accent}`} fill="none">
              <rect x="12" y="10" width="40" height="44" rx="6" stroke="currentColor" strokeWidth="2.5" fill="currentColor" fillOpacity="0.08" />
              <path d="M22 26H42M22 34H38M22 42H32" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          )}

          <div className="min-w-0 space-y-1">
            <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-mono font-bold shadow-xs ${palette.badge}`}>
              .{ext}
            </span>
            <p className={`text-[11px] font-semibold truncate ${palette.accent}`}>
              {item.category || inferCategory(ext)}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {palette.sub}
            </p>
          </div>
        </div>

        {/* Corner Format Watermark */}
        <div className={`text-2xl font-black font-mono opacity-10 tracking-tighter pointer-events-none shrink-0 ${palette.accent}`}>
          {ext.slice(0, 5)}
        </div>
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
                <span>{systemSettings.allowPublicOtherFilesAccess ? '已开启公开下载 · 编辑限授权' : '管理员专属文件区'}</span>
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
              严格按原文件名称与格式上传下载，自带格式示意图预览、在线重命名、4 种视图、打包下载与存储桶同步彻底删除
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
            const meta = normalizeOtherFileMeta(item);
            const displayName = meta.displayName;
            const extLabel = meta.extLabel;
            const isRenaming = renamingId === item.id;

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
                    {renderSchematicArtwork(item, true)}
                    <div className="min-w-0 flex-1">
                      {isRenaming ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={e => setRenameDraft(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === 'Enter') commitRename(item);
                              if (e.key === 'Escape') setRenamingId(null);
                            }}
                            autoFocus
                            className="flex-1 min-w-0 px-2 py-1 rounded-lg border border-sky-400 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
                          />
                          <button type="button" onClick={() => commitRename(item)} className="p-1 rounded-lg bg-sky-500 text-white" title="保存新名称">
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button type="button" onClick={() => setRenamingId(null)} className="p-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-200" title="取消">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate" title={displayName}>
                              {displayName}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-bold text-indigo-600 dark:text-indigo-300 shrink-0">
                              .{extLabel}
                            </span>
                            <span className="hidden sm:inline px-1.5 py-0.5 rounded bg-sky-50 dark:bg-sky-950/40 text-[10px] text-sky-700 dark:text-sky-300 shrink-0">
                              {meta.category}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 truncate mt-0.5" title={`${meta.formatLabel} · ${meta.mimeType}`}>
                            {formatFileSize(item.fileSize)} • {meta.formatLabel} • {new Date(item.createdAt).toLocaleDateString()}
                            {item.description ? ` • ${item.description}` : ''}
                          </p>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {canManageFile(item) && !isRenaming && (
                      <button
                        type="button"
                        onClick={() => startRename(item)}
                        className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-indigo-500"
                        title="修改文件名称"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleDownloadSingle(item)}
                      className="p-2 rounded-lg text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40"
                      title={tx('按原名称和格式下载')}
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
                className={`p-3.5 sm:p-4 rounded-2xl border shadow-sm flex flex-col justify-between gap-3 min-w-0 transition hover:shadow-md ${
                  isSelected ? 'ring-2 ring-indigo-500' : ''
                } ${
                  systemSettings.transparentCards
                    ? 'bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border-white/20'
                    : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="relative">
                    {renderSchematicArtwork(item, false)}
                    <button
                      type="button"
                      onClick={() => handleToggleSelect(item.id)}
                      className="absolute top-2 right-2 p-1.5 rounded-lg bg-white/85 dark:bg-slate-900/85 border border-slate-200/70 dark:border-slate-700 text-slate-500 hover:text-indigo-500 shadow-xs"
                      aria-label={`选择 ${displayName}`}
                    >
                      {isSelected ? <CheckSquare className="w-4 h-4 text-indigo-500" /> : <Square className="w-4 h-4" />}
                    </button>
                  </div>

                  <div className="min-w-0 space-y-1.5">
                    {isRenaming ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={renameDraft}
                          onChange={e => setRenameDraft(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') commitRename(item);
                            if (e.key === 'Escape') setRenamingId(null);
                          }}
                          autoFocus
                          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-sky-400 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
                        />
                        <button type="button" onClick={() => commitRename(item)} className="p-1.5 rounded-lg bg-sky-500 text-white" title="保存新名称">
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => setRenamingId(null)} className="p-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-200" title="取消">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <h3 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 break-all line-clamp-2" title={displayName}>
                        {displayName}
                      </h3>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/50 font-mono font-bold text-indigo-600 dark:text-indigo-300">.{extLabel}</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-slate-600 dark:text-slate-300">{meta.category}</span>
                      <span className="font-mono">{formatFileSize(item.fileSize)}</span>
                    </div>
                    <p className="text-[10px] text-slate-400 font-mono truncate" title={meta.mimeType}>
                      {meta.formatLabel}{meta.mimeType && meta.mimeType !== meta.formatLabel ? ` · ${meta.mimeType}` : ''}
                    </p>

                    {item.description && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 break-words line-clamp-2">
                        {item.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  <span className="text-[10px] text-slate-400 truncate">
                    {new Date(item.createdAt).toLocaleDateString()}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {canManageFile(item) && !isRenaming && (
                      <button
                        type="button"
                        onClick={() => startRename(item)}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 text-[11px] font-medium transition"
                        title="修改文件名称"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>改名</span>
                      </button>
                    )}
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
