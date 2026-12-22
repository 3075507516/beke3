// Shared original-filename, extension, MIME, and format utilities for Books/Documents and Other Files

export const formatFileSizeLabel = (bytes?: number): string => {
  if (bytes === undefined || bytes === null || !Number.isFinite(bytes)) return '未知大小';
  if (bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

export const EXT_TO_MIME: Record<string, string> = {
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
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation',
  rtf: 'application/rtf',
  txt: 'text/plain',
  md: 'text/markdown',
  csv: 'text/csv',
  json: 'application/json',
  epub: 'application/epub+zip',
  mobi: 'application/x-mobipocket-ebook',
  azw3: 'application/vnd.amazon.ebook',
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

export const MIME_TO_EXT: Record<string, string> = {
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
  'application/zstd': 'zst',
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
  'application/vnd.oasis.opendocument.text': 'odt',
  'application/vnd.oasis.opendocument.spreadsheet': 'ods',
  'application/vnd.oasis.opendocument.presentation': 'odp',
  'application/rtf': 'rtf',
  'application/epub+zip': 'epub',
  'application/x-mobipocket-ebook': 'mobi',
  'application/vnd.amazon.ebook': 'azw3',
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

const COMPOUND_EXTS = ['.tar.gz', '.tar.bz2', '.tar.xz', '.tar.zst'];

export const safeDecodeFilename = (raw: string): string => {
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
  return value.replace(/[\r\n]+/g, ' ').trim();
};

export const stripStorageKeyPrefix = (raw: string): string => {
  const withoutPath = safeDecodeFilename(raw)
    .split('?')[0]
    .replace(/^https?:\/\/[^/]+/i, '')
    .replace(/^\/api\/files\//i, '')
    .replace(/^multipart\/\d+\//i, '')
    .trim();
  const stripped = withoutPath
    .replace(/^\d{10,15}-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-/i, '')
    .replace(/^idb_file_\d{10,15}_/i, '');
  return stripped || withoutPath;
};

export const splitFilenameParts = (filename: string): { stem: string; ext: string } => {
  const clean = safeDecodeFilename(filename).split('?')[0].trim();
  const lower = clean.toLowerCase();
  for (const compound of COMPOUND_EXTS) {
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

export const getFileExtensionUpper = (filename: string): string => {
  const { ext } = splitFilenameParts(filename);
  return ext ? ext.toUpperCase().slice(0, 12) : '';
};

export const inferMimeFromExt = (ext: string, rawMime?: string): string => {
  const cleanedMime = String(rawMime || '').split(';')[0].trim().toLowerCase();
  if (cleanedMime && cleanedMime !== 'application/octet-stream' && cleanedMime !== 'binary/octet-stream') {
    return String(rawMime || '').split(';')[0].trim();
  }
  return EXT_TO_MIME[String(ext || '').toLowerCase()] || 'application/octet-stream';
};

export const inferFileCategory = (ext: string): string => {
  const lower = ext.toLowerCase();
  if (['apk', 'aab', 'ipa', 'xapk'].includes(lower)) return '安装包';
  if (['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'zst', 'tar.gz', 'tar.bz2', 'tar.xz', 'tar.zst'].includes(lower)) return '压缩包';
  if (['exe', 'msi', 'dmg', 'pkg', 'deb', 'rpm', 'appimage', 'iso'].includes(lower)) return '软件安装';
  if (['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf', 'txt', 'md', 'csv', 'json', 'epub', 'mobi', 'azw3'].includes(lower)) return '文档资料';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif'].includes(lower)) return '图像素材';
  if (['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'mp4', 'mov', 'mkv', 'webm'].includes(lower)) return '音视频';
  return '通用文件';
};

export const getFormatDescription = (ext: string, mimeType?: string): string => {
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
  if (lower === 'doc') return 'Word 97-2003 文档';
  if (lower === 'docx') return 'Word 文档';
  if (lower === 'xls') return 'Excel 97-2003 表格';
  if (lower === 'xlsx') return 'Excel 表格';
  if (lower === 'ppt') return 'PowerPoint 演示文稿';
  if (lower === 'pptx') return 'PowerPoint 演示文稿';
  if (lower === 'epub') return 'EPUB 电子书';
  if (lower === 'mobi') return 'MOBI 电子书';
  if (lower === 'azw3') return 'AZW3 电子书';
  if (lower === 'txt') return 'TXT 纯文本文档';
  if (lower === 'md') return 'Markdown 文档';
  if (lower === 'csv') return 'CSV 表格数据';
  if (lower === 'json') return 'JSON 数据文件';
  if (lower === 'rtf') return 'RTF 富文本文档';
  if (lower === 'odt') return 'ODT 开放文本文档';
  if (lower === 'iso') return '光盘镜像文件';
  if (lower === 'dmg') return 'macOS 磁盘镜像';
  if (lower === 'deb') return 'Debian/Ubuntu 安装包';
  if (lower === 'rpm') return 'RPM 安装包';
  if (mimeType && mimeType !== 'application/octet-stream') return mimeType;
  return ext && ext !== 'FILE' ? `${ext.toUpperCase()} 文件` : '二进制通用文件';
};

export const isPlaceholderSanitizedName = (raw: string): boolean => {
  const { stem } = splitFilenameParts(raw);
  return Boolean(stem) && /^[_-]+$/.test(stem);
};

export const buildApiDownloadUrl = (resolvedUrl: string, filename: string): string => {
  if (!resolvedUrl.startsWith('/api/files/')) return resolvedUrl;
  const sep = resolvedUrl.includes('?') ? '&' : '?';
  return `${resolvedUrl}${sep}download=1&filename=${encodeURIComponent(filename)}`;
};

export const resolveDisplayFileMeta = (input: {
  originalFilename?: string;
  name?: string;
  displayFilename?: string;
  title?: string;
  description?: string;
  extension?: string;
  format?: string;
  mimeType?: string;
  fileUrl?: string;
}) => {
  const descMatch = input.description?.match(/原文件名[：:]\s*(.+?)(?:\s+\(\d+(?:\.\d+)?\s*(?:KB|KiB|MB|MiB|B)\))?$/i)?.[1]?.trim();
  const candidates = [
    input.originalFilename,
    input.displayFilename,
    input.name,
    descMatch,
    input.title,
    input.fileUrl ? stripStorageKeyPrefix(input.fileUrl) : '',
  ]
    .map(v => stripStorageKeyPrefix(String(v || '')))
    .filter(Boolean);

  // Prefer the first candidate that isn't solely underscores (from old ASCII-only storage keys)
  const bestCandidate =
    candidates.find(c => !isPlaceholderSanitizedName(c)) ||
    candidates[0] ||
    'file';

  const bestExt = getFileExtensionUpper(bestCandidate);
  const storedExt = String(input.extension || input.format || '')
    .trim()
    .replace(/^\./, '')
    .toUpperCase();
  const urlExt = input.fileUrl ? getFileExtensionUpper(stripStorageKeyPrefix(input.fileUrl)) : '';
  const cleanMime = String(input.mimeType || '').split(';')[0].trim().toLowerCase();
  const mimeExt = cleanMime && MIME_TO_EXT[cleanMime] ? MIME_TO_EXT[cleanMime].toUpperCase() : '';

  const resolvedExt =
    bestExt ||
    (storedExt && storedExt !== 'FILE' ? storedExt : '') ||
    urlExt ||
    mimeExt ||
    'FILE';

  const displayName =
    splitFilenameParts(bestCandidate).ext
      ? bestCandidate
      : resolvedExt !== 'FILE' && !bestCandidate.toLowerCase().endsWith(`.${resolvedExt.toLowerCase()}`)
        ? `${bestCandidate}.${resolvedExt.toLowerCase()}`
        : bestCandidate;

  const mimeType = inferMimeFromExt(resolvedExt, input.mimeType);
  const category = inferFileCategory(resolvedExt);
  const formatLabel = getFormatDescription(resolvedExt, mimeType);
  return {
    displayName,
    extLabel: resolvedExt.slice(0, 12),
    mimeType,
    category,
    formatLabel,
  };
};
