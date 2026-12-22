import React, { useState, useRef, useMemo, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { WebSiteItem } from '../../types';
import { SafeImage } from '../common/SafeImage';
import { translateInline } from '../../utils/i18n';
import { getAdminSessionToken } from '../../utils/adminSession';
import {
  Globe,
  Plus,
  Trash2,
  ExternalLink,
  Upload,
  Link as LinkIcon,
  Shield,
  Download,
  List,
  LayoutGrid,
  Grid3X3,
  Smartphone,
  Search,
  X,
  ArrowUpDown,
  Image as ImageIcon,
  Loader2,
  Eye,
  AlertCircle,
  Pencil,
  Check,
} from 'lucide-react';

type SiteViewMode = 'cards' | 'medium' | 'small' | 'details';

export const SitesSection: React.FC = () => {
  const {
    websites,
    setWebsites,
    currentUser,
    systemSettings,
    updateSystemSettings,
    uploadFile,
    deleteUploadedFiles,
    showToast,
    locale,
  } = useApp();
  const tx = (source: string) => translateInline(locale, source);

  const isAdmin = currentUser?.role === 'admin';
  const canViewSites = isAdmin || Boolean(systemSettings.allowPublicSitesAccess);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [siteTitle, setSiteTitle] = useState('');
  const [siteUrl, setSiteUrl] = useState('');
  const [sitePoster, setSitePoster] = useState('');
  const [siteDesc, setSiteDesc] = useState('');
  const [isUploadingPoster, setIsUploadingPoster] = useState(false);
  const [selectedSites, setSelectedSites] = useState<string[]>([]);
  const [siteViewMode, setSiteViewMode] = useState<SiteViewMode>('cards');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [fetchingLogoId, setFetchingLogoId] = useState<string | null>(null);
  const [batchLogoProgress, setBatchLogoProgress] = useState<{ current: number; total: number } | null>(null);
  const [showLogosLocal, setShowLogosLocal] = useState<boolean>(() => Boolean(systemSettings.showSiteLogos));
  const [editingDescId, setEditingDescId] = useState<string | null>(null);
  const [editingDescDraft, setEditingDescDraft] = useState('');

  const posterInputRef = useRef<HTMLInputElement>(null);
  const bookmarksInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setShowLogosLocal(Boolean(systemSettings.showSiteLogos));
  }, [systemSettings.showSiteLogos]);

  const toggleShowLogos = () => {
    const next = !showLogosLocal;
    setShowLogosLocal(next);
    if (isAdmin) {
      updateSystemSettings({ showSiteLogos: next });
    }
  };

  const visibleWebsites = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = websites.filter(site => {
      if (!query) return true;
      const haystack = `${site.title || ''} ${site.url || ''} ${site.description || ''}`.toLowerCase();
      return haystack.includes(query);
    });
    return [...filtered].sort((a, b) =>
      sortOrder === 'desc' ? (b.createdAt || 0) - (a.createdAt || 0) : (a.createdAt || 0) - (b.createdAt || 0)
    );
  }, [websites, searchQuery, sortOrder]);

  const downloadText = (filename: string, content: string, type: string) => {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const exportSites = (items: WebSiteItem[]) => {
    const safe = items.filter(item => /^https?:\/\//i.test(item.url));
    if (!safe.length) return;
    const esc = (value: string) =>
      value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const rows = safe
      .map(item => {
        const iconAttr = item.logoUrl ? ` ICON="${esc(item.logoUrl)}"` : '';
        const descLine = item.description ? `\n<DD>${esc(item.description)}` : '';
        return `<DT><A HREF="${esc(item.url)}" ADD_DATE="${Math.floor((item.createdAt || Date.now()) / 1000)}"${iconAttr}>${esc(item.title)}</A>${descLine}`;
      })
      .join('\n');
    downloadText(
      `fox3-bookmarks-${Date.now()}.html`,
      `<!DOCTYPE NETSCAPE-Bookmark-file-1>\n<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n<TITLE>fox3 Bookmarks</TITLE><H1>Bookmarks</H1>\n<DL><p>\n${rows}\n</DL><p>\n`,
      'text/html;charset=utf-8'
    );
  };

  const importBookmarks = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    const imported: Array<{ title: string; url: string; description?: string; logoUrl?: string }> = [];
    for (const file of files) {
      const text = await file.text();
      if (/\.json$/i.test(file.name)) {
        try {
          const parsed = JSON.parse(text);
          const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed.websites) ? parsed.websites : [];
          for (const item of list) {
            if (item && typeof item.url === 'string') {
              imported.push({
                title: String(item.title || item.name || item.url),
                url: item.url,
                description: String(item.description || '通过书签文件导入'),
                logoUrl: typeof item.logoUrl === 'string' && item.logoUrl ? item.logoUrl : undefined,
              });
            }
          }
        } catch {
          /* Ignore malformed JSON files and continue with other files. */
        }
      } else if (/\.html?$/i.test(file.name) || /<a\b/i.test(text)) {
        const doc = new DOMParser().parseFromString(text, 'text/html');
        for (const anchor of Array.from(doc.querySelectorAll('a[href]'))) {
          const url = anchor.getAttribute('href') || '';
          const icon = anchor.getAttribute('icon') || anchor.getAttribute('ICON') || undefined;
          if (/^https?:\/\//i.test(url)) {
            imported.push({
              title: anchor.textContent?.trim() || url,
              url,
              description: '通过浏览器书签 HTML 导入',
              logoUrl: icon && icon.length < 4096 ? icon : undefined,
            });
          }
        }
      } else {
        for (const line of text.split(/\r?\n/)) {
          const match = line.match(/https?:\/\/[^\s<>"']+/i);
          if (!match) continue;
          const title = line.slice(0, match.index).replace(/[\t|,; -]+$/, '').trim() || match[0];
          imported.push({ title, url: match[0], description: '通过 TXT 书签导入' });
        }
      }
    }
    const existing = new Set(websites.map(item => item.url.replace(/\/$/, '')));
    const additions: WebSiteItem[] = imported
      .filter(item => !existing.has(item.url.replace(/\/$/, '')))
      .map((item, index) => ({
        id: `site-import-${Date.now()}-${index}-${crypto.randomUUID().slice(0, 8)}`,
        title: item.title.slice(0, 160),
        url: item.url,
        poster: 'https://images.unsplash.com/photo-1579783902614-a3fb3927b675?auto=format&fit=crop&w=800&q=80',
        logoUrl: item.logoUrl,
        description: item.description || '书签导入',
        createdAt: Date.now() + index,
        updatedAt: Date.now() + index,
      }));
    if (additions.length) setWebsites(prev => [...additions, ...prev]);
    showToast(`书签导入完成：新增 ${additions.length} 条，跳过 ${Math.max(0, imported.length - additions.length)} 条`, 'success');
    event.target.value = '';
  };

  const handleUploadPoster = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingPoster(true);
    try {
      const res = await uploadFile(file);
      setSitePoster(res.url);
    } catch (err) {
      console.warn('Poster upload failed:', err);
    } finally {
      setIsUploadingPoster(false);
    }
  };

  const handleAddSite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteUrl.trim() || !siteTitle.trim()) return;

    let formattedUrl = siteUrl.trim();
    if (!/^https?:\/\//i.test(formattedUrl)) {
      formattedUrl = `https://${formattedUrl}`;
    }

    const newSite: WebSiteItem = {
      id: `site-${Date.now()}`,
      title: siteTitle.trim(),
      url: formattedUrl,
      poster:
        sitePoster.trim() ||
        'https://images.unsplash.com/photo-1579783902614-a3fb3927b675?auto=format&fit=crop&w=800&q=80',
      description: siteDesc.trim() || '无自定义说明',
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    setWebsites(prev => [newSite, ...prev]);
    setSiteTitle('');
    setSiteUrl('');
    setSitePoster('');
    setSiteDesc('');
    setIsModalOpen(false);
  };

  const handleDeleteSite = (id: string, title: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.confirm(`确定要移除站点【${title}】吗？`)) {
      const target = websites.find(s => s.id === id);
      setWebsites(prev => prev.filter(s => s.id !== id));
      setSelectedSites(prev => prev.filter(item => item !== id));
      const cleanupUrls = [target?.poster, target?.logoUrl].filter((u): u is string => Boolean(u));
      if (cleanupUrls.length > 0) {
        void deleteUploadedFiles(cleanupUrls, { exclude: { websiteIds: [id] } });
      }
    }
  };

  const handleBatchDelete = () => {
    if (!isAdmin || selectedSites.length === 0) return;
    const targets = websites.filter(s => selectedSites.includes(s.id));
    if (targets.length === 0) return;
    if (!window.confirm(`确认批量删除选中的 ${targets.length} 个网站/书签吗？`)) return;
    const deletedIds = targets.map(s => s.id);
    const urls = targets.flatMap(s => [s.poster, s.logoUrl]).filter((u): u is string => Boolean(u));
    setWebsites(prev => prev.filter(s => !deletedIds.includes(s.id)));
    setSelectedSites([]);
    if (urls.length > 0) {
      void deleteUploadedFiles(urls, { exclude: { websiteIds: deletedIds } });
    }
    showToast(`已删除 ${deletedIds.length} 个书签站点`, 'success');
  };

  const startEditDesc = (site: WebSiteItem) => {
    setEditingDescId(site.id);
    setEditingDescDraft(site.description === '无自定义说明' ? '' : (site.description || ''));
  };

  const saveEditDesc = (site: WebSiteItem) => {
    const nextDesc = editingDescDraft.trim() || '无自定义说明';
    setWebsites(prev =>
      prev.map(entry =>
        entry.id === site.id ? { ...entry, description: nextDesc, updatedAt: Date.now() } : entry
      )
    );
    setEditingDescId(null);
    setEditingDescDraft('');
    showToast(`已更新【${site.title}】的自定义说明`, 'success');
  };

  const cancelEditDesc = () => {
    setEditingDescId(null);
    setEditingDescDraft('');
  };

  const compressLogoToTinyWebp = async (base64: string, contentType: string): Promise<File | null> => {
    try {
      const binaryString = window.atob(base64);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) bytes[i] = binaryString.charCodeAt(i);
      const rawBlob = new Blob([bytes], { type: contentType || 'image/png' });
      const blobUrl = URL.createObjectURL(rawBlob);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = reject;
          el.src = blobUrl;
        });
        const canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, 256, 256);
          const webpBlob =
            (await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/webp', 0.82))) ||
            (await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png')));
          if (webpBlob && webpBlob.size > 0) {
            const ext = webpBlob.type.includes('webp') ? 'webp' : 'png';
            return new File([webpBlob], `site-logo-${Date.now()}.${ext}`, { type: webpBlob.type || 'image/webp' });
          }
        }
      } finally {
        URL.revokeObjectURL(blobUrl);
      }
      if (rawBlob.size <= 64 * 1024) {
        const ext = contentType.includes('svg') ? 'svg' : contentType.includes('ico') ? 'ico' : 'png';
        return new File([rawBlob], `site-logo-${Date.now()}.${ext}`, { type: contentType || 'image/png' });
      }
      return null;
    } catch {
      return null;
    }
  };

  const fetchSiteLogoAssetUrl = async (site: WebSiteItem, token: string): Promise<string> => {
    const response = await fetch('/api/site-logo', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ url: site.url }),
    });
    const result = await response.json();
    if (!response.ok || !result.success) {
      throw new Error(result.error || '无法获取目标网站 Logo');
    }

    let finalLogoUrl: string | undefined;
    if (result.base64) {
      const compressed = await compressLogoToTinyWebp(String(result.base64), String(result.contentType || 'image/png'));
      if (compressed) {
        const uploaded = await uploadFile(compressed);
        finalLogoUrl = uploaded.url;
      }
    }
    if (!finalLogoUrl && result.iconUrl) {
      finalLogoUrl = String(result.iconUrl);
    }
    if (!finalLogoUrl) {
      throw new Error('目标站点未返回可用的 Logo 图标');
    }
    return finalLogoUrl;
  };

  const handleFetchSiteLogo = async (site: WebSiteItem) => {
    if (!isAdmin) return;
    const token = getAdminSessionToken();
    if (!token) {
      showToast('请以管理员身份登录后获取站点 Logo', 'error');
      return;
    }
    setFetchingLogoId(site.id);
    try {
      const finalLogoUrl = await fetchSiteLogoAssetUrl(site, token);
      const oldLogo = site.logoUrl;
      setWebsites(prev =>
        prev.map(entry =>
          entry.id === site.id ? { ...entry, logoUrl: finalLogoUrl, updatedAt: Date.now() } : entry
        )
      );
      if (oldLogo && oldLogo !== finalLogoUrl) {
        void deleteUploadedFiles([oldLogo], { exclude: { websiteIds: [site.id] } });
      }
      showToast('已保存站点 Logo（开启「显示 Logo」即可全幅海报显示；带logo书签上传和下载更费流量）', 'success');
    } catch (error: any) {
      showToast(error?.message || '获取网站 Logo 失败', 'error');
    } finally {
      setFetchingLogoId(null);
    }
  };

  const handleBatchFetchLogos = async () => {
    if (!isAdmin || selectedSites.length === 0) return;
    const token = getAdminSessionToken();
    if (!token) {
      showToast('请以管理员身份登录后批量获取 Logo', 'error');
      return;
    }
    const targets = websites.filter(site => selectedSites.includes(site.id));
    if (targets.length === 0) return;

    setBatchLogoProgress({ current: 0, total: targets.length });
    let successCount = 0;
    let failCount = 0;

    try {
      for (let i = 0; i < targets.length; i++) {
        const site = targets[i];
        setBatchLogoProgress({ current: i + 1, total: targets.length });
        try {
          const finalLogoUrl = await fetchSiteLogoAssetUrl(site, token);
          const oldLogo = site.logoUrl;
          setWebsites(prev =>
            prev.map(entry =>
              entry.id === site.id ? { ...entry, logoUrl: finalLogoUrl, updatedAt: Date.now() } : entry
            )
          );
          if (oldLogo && oldLogo !== finalLogoUrl) {
            void deleteUploadedFiles([oldLogo], { exclude: { websiteIds: [site.id] } });
          }
          successCount++;
        } catch {
          failCount++;
        }
      }
      showToast(
        failCount > 0
          ? `批量获取完成：成功 ${successCount} 个，失败 ${failCount} 个（开启「显示 Logo」即可全幅查看）`
          : `已成功为 ${successCount} 个书签批量获取 Logo（开启「显示 Logo」即可全幅查看）`,
        successCount > 0 ? 'success' : 'error'
      );
    } finally {
      setBatchLogoProgress(null);
    }
  };

  const handleClearSingleLogo = (site: WebSiteItem) => {
    if (!isAdmin || !site.logoUrl) return;
    const removedUrl = site.logoUrl;
    setWebsites(prev =>
      prev.map(entry =>
        entry.id === site.id ? { ...entry, logoUrl: undefined, updatedAt: Date.now() } : entry
      )
    );
    void deleteUploadedFiles([removedUrl], { exclude: { websiteIds: [site.id] } });
    showToast(`已去除【${site.title}】的 Logo`, 'info');
  };

  const handleClearLogos = () => {
    if (!isAdmin) return;
    const hasSelection = selectedSites.length > 0;
    const targets = websites.filter(site =>
      Boolean(site.logoUrl) && (!hasSelection || selectedSites.includes(site.id))
    );
    if (targets.length === 0) {
      showToast(hasSelection ? '选中的书签均暂无 Logo 可去除' : '当前暂无已保存的 Logo', 'info');
      return;
    }
    const promptMsg = hasSelection
      ? `确认去除选中的 ${targets.length} 个书签的 Logo 吗？`
      : `确认一键去除全部 ${targets.length} 个书签已保存的 Logo 吗？`;
    if (!window.confirm(promptMsg)) return;

    const targetIds = targets.map(site => site.id);
    const removedUrls = targets.map(site => site.logoUrl).filter((u): u is string => Boolean(u));
    setWebsites(prev =>
      prev.map(site =>
        targetIds.includes(site.id) ? { ...site, logoUrl: undefined, updatedAt: Date.now() } : site
      )
    );
    if (removedUrls.length > 0) {
      void deleteUploadedFiles(removedUrls, { exclude: { websiteIds: targetIds } });
    }
    showToast(`已一键去除 ${targets.length} 个书签的 Logo`, 'success');
  };

  const getPosterImageSrc = (site: WebSiteItem) =>
    showLogosLocal && site.logoUrl ? site.logoUrl : site.poster;

  const isShowingLogoPoster = (site: WebSiteItem) =>
    Boolean(showLogosLocal && site.logoUrl);

  if (!canViewSites) {
    return (
      <div className="py-20 text-center space-y-3">
        <Shield className="w-12 h-12 mx-auto text-rose-500/80" />
        <h3 className="text-lg font-bold text-slate-800 dark:text-slate-100 font-serif-sc">
          管理员专属功能区
        </h3>
        <p className="text-xs text-slate-500 max-w-sm mx-auto">
          此专区默认仅超级管理员登录后方可查阅和维护；管理员可在设置或本区顶部开关中开启公开浏览权限。
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-in fade-in min-w-0">
      {/* Top Header Card */}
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
                  systemSettings.allowPublicSitesAccess
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border-emerald-200/60 dark:border-emerald-900/50'
                    : 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 border-rose-200/60 dark:border-rose-900/50'
                }`}
              >
                <Shield className="w-3 h-3" />
                <span>{systemSettings.allowPublicSitesAccess ? '已开启公开浏览 · 编辑限管理员' : '管理员专属专区'}</span>
              </div>
              {isAdmin && (
                <label className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-[11px] font-medium text-sky-700 dark:text-sky-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(systemSettings.allowPublicSitesAccess)}
                    onChange={e => updateSystemSettings({ allowPublicSitesAccess: e.target.checked })}
                    className="w-3.5 h-3.5 accent-sky-500 rounded cursor-pointer"
                  />
                  <span>非管理员可见</span>
                </label>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-bold font-serif-sc text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Globe className="w-5 h-5 text-sky-500 shrink-0" />
              <span>网站书签</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 break-words">
              可视化展示常用站点与书签，支持修改每条网址的自定义说明、中图/小图手机视图、一键抓取站点 Logo、搜索排序与批量管理
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 4 View Modes */}
            <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-1" aria-label="网站显示方式">
              <button
                type="button"
                onClick={() => setSiteViewMode('cards')}
                title={tx('海报卡片视图')}
                aria-label={tx('海报卡片视图')}
                aria-pressed={siteViewMode === 'cards'}
                className={`rounded-lg p-1.5 transition ${siteViewMode === 'cards' ? 'bg-white dark:bg-slate-700 text-sky-500 shadow-xs' : 'text-slate-400'}`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setSiteViewMode('medium')}
                title={tx('手机适配中图模式')}
                aria-label={tx('手机适配中图模式')}
                aria-pressed={siteViewMode === 'medium'}
                className={`rounded-lg p-1.5 transition ${siteViewMode === 'medium' ? 'bg-white dark:bg-slate-700 text-sky-500 shadow-xs' : 'text-slate-400'}`}
              >
                <Grid3X3 className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setSiteViewMode('small')}
                title={tx('手机适配小图模式')}
                aria-label={tx('手机适配小图模式')}
                aria-pressed={siteViewMode === 'small'}
                className={`rounded-lg p-1.5 transition ${siteViewMode === 'small' ? 'bg-white dark:bg-slate-700 text-sky-500 shadow-xs' : 'text-slate-400'}`}
              >
                <Smartphone className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setSiteViewMode('details')}
                title={tx('网址详细列表')}
                aria-label={tx('网址详细列表')}
                aria-pressed={siteViewMode === 'details'}
                className={`rounded-lg p-1.5 transition ${siteViewMode === 'details' ? 'bg-white dark:bg-slate-700 text-sky-500 shadow-xs' : 'text-slate-400'}`}
              >
                <List className="h-4 w-4" />
              </button>
            </div>

            {isAdmin && (
              <button
                onClick={() => setIsModalOpen(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold rounded-xl shadow-md transition shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>添加新书签</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleShowLogos}
              aria-pressed={showLogosLocal}
              title="Logo 图以超省流小图标显示（默认关闭以零流量浏览）"
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                showLogosLocal
                  ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>显示 Logo：{showLogosLocal ? '已开启' : '已关闭'}</span>
            </button>
          </div>
        </div>

        {/* Search, Sort, Batch & Bookmark Import/Export Controls */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="输入网址、站点名称或说明中的字符查找书签..."
                className="w-full pl-8 pr-8 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="清空搜索"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSortOrder(prev => (prev === 'desc' ? 'asc' : 'desc'))}
                className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <ArrowUpDown className="h-3.5 w-3.5 text-sky-500" />
                <span>{sortOrder === 'desc' ? '倒序（最新在前）' : '顺序（最早在前）'}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setSelectedSites(
                    selectedSites.length === visibleWebsites.length && visibleWebsites.length > 0
                      ? []
                      : visibleWebsites.map(site => site.id)
                  )
                }
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium"
              >
                {selectedSites.length === visibleWebsites.length && visibleWebsites.length > 0 ? '取消全选' : '全选书签'} ({selectedSites.length}/{visibleWebsites.length})
              </button>

              {isAdmin && selectedSites.length > 0 && (
                <>
                  <button
                    type="button"
                    disabled={Boolean(batchLogoProgress)}
                    onClick={() => void handleBatchFetchLogos()}
                    className="flex items-center gap-1 rounded-xl bg-sky-500 hover:bg-sky-600 text-white px-3 py-2 text-xs font-semibold shadow-xs transition disabled:opacity-60"
                    title="为勾选的所有书签批量抓取并保存网站 Logo"
                  >
                    {batchLogoProgress ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>批量获取 ({batchLogoProgress.current}/{batchLogoProgress.total})</span>
                      </>
                    ) : (
                      <>
                        <ImageIcon className="h-3.5 w-3.5" />
                        <span>批量获取 Logo ({selectedSites.length})</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleBatchDelete}
                    className="flex items-center gap-1 rounded-xl bg-rose-500 hover:bg-rose-600 text-white px-3 py-2 text-xs font-semibold shadow-xs transition"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>批量删除 ({selectedSites.length})</span>
                  </button>
                </>
              )}

              {isAdmin && (
                <button
                  type="button"
                  disabled={!websites.some(site => Boolean(site.logoUrl) && (selectedSites.length === 0 || selectedSites.includes(site.id)))}
                  onClick={handleClearLogos}
                  className="flex items-center gap-1 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-600 dark:text-rose-400 px-3 py-2 text-xs font-semibold transition disabled:opacity-40"
                  title="去除已保存的网站 Logo，恢复显示原海报图"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{selectedSites.length > 0 ? '一键去除选中 Logo' : '一键去除 Logo'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => exportSites(selectedSites.length ? websites.filter(site => selectedSites.includes(site.id)) : visibleWebsites)}
                disabled={!websites.length}
                className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{tx('下载书签 HTML')} ({selectedSites.length || visibleWebsites.length})</span>
              </button>
              {isAdmin && (
                <>
                  <button
                    type="button"
                    onClick={() => bookmarksInputRef.current?.click()}
                    className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{tx('上传/导入书签')}</span>
                  </button>
                  <input
                    ref={bookmarksInputRef}
                    type="file"
                    accept=".html,.htm,.txt,.json,text/html,text/plain,application/json"
                    multiple
                    onChange={importBookmarks}
                    className="hidden"
                  />
                </>
              )}
            </div>

            <div className="inline-flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-900/60 px-2.5 py-1 rounded-xl">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>说明：带logo书签上传和下载更费流量。</span>
            </div>
          </div>
        </div>
      </div>

      {/* Empty Search / Empty State */}
      {visibleWebsites.length === 0 ? (
        <div className="p-10 text-center rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/60 dark:bg-slate-900/60 space-y-2">
          <Globe className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            {websites.length === 0 ? '暂无保存的网站或书签' : '没有匹配关键词的书签'}
          </p>
        </div>
      ) : siteViewMode === 'cards' ? (
        /* Mode 1: Original Poster Cards */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleWebsites.map(site => (
            <div
              key={site.id}
              className={`group rounded-3xl border shadow-sm hover:shadow-xl transition-all duration-300 overflow-hidden flex flex-col min-w-0 ${
                selectedSites.includes(site.id) ? 'ring-2 ring-sky-500' : ''
              } ${
                systemSettings.transparentCards
                  ? 'bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border-white/20'
                  : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
              }`}
            >
              <div className={`relative aspect-[16/10] overflow-hidden ${isShowingLogoPoster(site) ? 'bg-white dark:bg-slate-800' : 'bg-slate-100 dark:bg-slate-800'}`}>
                <SafeImage
                  src={getPosterImageSrc(site)}
                  alt={site.title}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  imageClassName="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-transparent opacity-80" />

                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                  <label title="选择此站点加入批量操作" className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl bg-black/50 text-white">
                    <input
                      type="checkbox"
                      checked={selectedSites.includes(site.id)}
                      onChange={event =>
                        setSelectedSites(previous =>
                          event.target.checked ? [...previous, site.id] : previous.filter(id => id !== site.id)
                        )
                      }
                      className="h-4 w-4 accent-sky-500"
                      aria-label={`选择${site.title}书签`}
                    />
                  </label>
                  <button
                    onClick={() => exportSites([site])}
                    title="下载此网站书签 HTML"
                    className="rounded-xl bg-black/40 p-2 text-white transition hover:bg-sky-600"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <a
                    href={site.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="在新窗口打开站点"
                    className="p-2 rounded-xl bg-black/40 hover:bg-black/70 backdrop-blur-md text-white transition shadow-sm"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  {isAdmin && (
                    <button
                      onClick={e => handleDeleteSite(site.id, site.title, e)}
                      title="删除站点"
                      className="p-2 rounded-xl bg-black/40 hover:bg-rose-600/80 backdrop-blur-md text-white transition shadow-sm cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="absolute bottom-3 left-4 right-4 flex items-center gap-2 min-w-0">
                  <h3 className="text-base font-bold text-white font-serif-sc drop-shadow-md truncate">
                    {site.title}
                  </h3>
                </div>
              </div>

              <div className="p-4 space-y-2.5 flex-1 flex flex-col justify-between min-w-0">
                <div className="min-w-0">
                  <a
                    href={site.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-mono font-medium text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-1.5 break-all"
                  >
                    <LinkIcon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{site.url}</span>
                  </a>
                  <div className="mt-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50/80 dark:bg-slate-800/50 p-3 rounded-2xl border border-slate-100 dark:border-slate-800">
                    {editingDescId === site.id ? (
                      <div className="space-y-2">
                        <textarea
                          rows={3}
                          value={editingDescDraft}
                          onChange={e => setEditingDescDraft(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Escape') cancelEditDesc();
                            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') saveEditDesc(site);
                          }}
                          autoFocus
                          placeholder="输入自定义网址说明..."
                          className="w-full px-2.5 py-1.5 rounded-xl border border-sky-400 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={cancelEditDesc}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-200 text-[11px] font-medium"
                          >
                            <X className="w-3 h-3" />
                            <span>取消</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => saveEditDesc(site)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500 hover:bg-sky-600 text-white text-[11px] font-semibold"
                          >
                            <Check className="w-3 h-3" />
                            <span>保存说明</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <p className="whitespace-pre-wrap break-words flex-1 min-w-0">{site.description || '无自定义说明'}</p>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => startEditDesc(site)}
                            title="修改自定义说明"
                            className="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg text-[10px] text-slate-500 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40 transition"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>改说明</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>{new Date(site.createdAt).toLocaleDateString()}</span>
                  <div className="flex items-center gap-2">
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          disabled={fetchingLogoId === site.id}
                          onClick={() => void handleFetchSiteLogo(site)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-sky-50 text-slate-600 dark:text-slate-300 hover:text-sky-600 font-medium transition disabled:opacity-50"
                          title="一键获取并压缩保存网站 Logo（默认关闭显示以省流）"
                        >
                          {fetchingLogoId === site.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <ImageIcon className="w-3 h-3" />
                          )}
                          <span>{site.logoUrl ? '更新 Logo' : '获取 Logo'}</span>
                        </button>
                        {site.logoUrl && (
                          <button
                            type="button"
                            onClick={() => handleClearSingleLogo(site)}
                            className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/30 text-rose-500 hover:bg-rose-100 text-[10px] font-medium transition"
                            title="去除该书签的 Logo"
                          >
                            <X className="w-3 h-3" />
                            <span>去 Logo</span>
                          </button>
                        )}
                      </>
                    )}
                    <a
                      href={site.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-sky-500 hover:text-sky-600 font-medium"
                    >
                      <span>访问</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : siteViewMode === 'medium' ? (
        /* Mode 2: Mobile-friendly Medium Card Grid */
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {visibleWebsites.map(site => (
            <div
              key={site.id}
              className={`rounded-2xl border shadow-sm overflow-hidden flex flex-col min-w-0 transition hover:shadow-md ${
                selectedSites.includes(site.id) ? 'ring-2 ring-sky-500' : ''
              } ${
                systemSettings.transparentCards
                  ? 'bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border-white/20'
                  : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
              }`}
            >
              <div className={`relative aspect-[4/3] overflow-hidden ${isShowingLogoPoster(site) ? 'bg-white dark:bg-slate-800' : 'bg-slate-100 dark:bg-slate-800'}`}>
                <SafeImage src={getPosterImageSrc(site)} alt={site.title} className="w-full h-full object-cover" imageClassName="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
                <label className="absolute top-2 left-2 flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg bg-black/55 text-white">
                  <input
                    type="checkbox"
                    checked={selectedSites.includes(site.id)}
                    onChange={event =>
                      setSelectedSites(previous =>
                        event.target.checked ? [...previous, site.id] : previous.filter(id => id !== site.id)
                      )
                    }
                    className="h-3.5 w-3.5 accent-sky-500"
                    aria-label={`选择${site.title}书签`}
                  />
                </label>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={e => handleDeleteSite(site.id, site.title, e)}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/55 hover:bg-rose-600 text-white"
                    title="删除站点"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <div className="absolute bottom-2 left-2 right-2 flex items-center gap-1.5 min-w-0">
                  <h3 className="text-xs font-bold text-white truncate">{site.title}</h3>
                </div>
              </div>

              <div className="p-2.5 sm:p-3 space-y-2 flex-1 flex flex-col justify-between min-w-0">
                <div className="min-w-0 space-y-1">
                  <a
                    href={site.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block truncate font-mono text-[11px] text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    {site.url}
                  </a>
                  {editingDescId === site.id ? (
                    <div className="space-y-1.5 pt-0.5">
                      <textarea
                        rows={2}
                        value={editingDescDraft}
                        onChange={e => setEditingDescDraft(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Escape') cancelEditDesc();
                          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') saveEditDesc(site);
                        }}
                        autoFocus
                        placeholder="输入自定义说明..."
                        className="w-full px-2 py-1 rounded-lg border border-sky-400 bg-white dark:bg-slate-900 text-[11px] text-slate-800 dark:text-slate-100 focus:outline-none"
                      />
                      <div className="flex items-center justify-end gap-1">
                        <button type="button" onClick={cancelEditDesc} className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px] text-slate-600 dark:text-slate-200">取消</button>
                        <button type="button" onClick={() => saveEditDesc(site)} className="px-2 py-0.5 rounded bg-sky-500 text-white text-[10px] font-semibold">保存</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-1">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 break-words flex-1 min-w-0">
                        {site.description || '—'}
                      </p>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => startEditDesc(site)}
                          title="修改自定义说明"
                          className="shrink-0 p-1 rounded text-slate-400 hover:text-sky-600 hover:bg-sky-50 dark:hover:bg-sky-950/40"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                  {isAdmin ? (
                    <button
                      type="button"
                      disabled={fetchingLogoId === site.id}
                      onClick={() => void handleFetchSiteLogo(site)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600"
                    >
                      {fetchingLogoId === site.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <ImageIcon className="w-3 h-3" />}
                      <span>获取 Logo</span>
                    </button>
                  ) : (
                    <span className="text-[10px] text-slate-400">{new Date(site.createdAt).toLocaleDateString()}</span>
                  )}
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => exportSites([site])}
                      title="下载书签"
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-sky-50 hover:text-sky-600"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                    <a
                      href={site.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="打开站点"
                      className="p-1.5 rounded-lg text-sky-600 hover:bg-sky-50"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : siteViewMode === 'small' ? (
        /* Mode 3: Mobile-optimized Small Compact List */
        <div className="space-y-2">
          {visibleWebsites.map(site => (
            <div
              key={site.id}
              className={`p-2.5 sm:p-3 rounded-2xl border shadow-xs flex items-center justify-between gap-2.5 min-w-0 ${
                selectedSites.includes(site.id) ? 'ring-2 ring-sky-500' : ''
              } ${
                systemSettings.transparentCards
                  ? 'bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border-white/20'
                  : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <input
                  type="checkbox"
                  checked={selectedSites.includes(site.id)}
                  onChange={event =>
                    setSelectedSites(previous =>
                      event.target.checked ? [...previous, site.id] : previous.filter(id => id !== site.id)
                    )
                  }
                  aria-label={`选择${site.title}书签`}
                  className="h-4 w-4 accent-sky-500 shrink-0"
                />
                <SafeImage
                  src={getPosterImageSrc(site)}
                  alt={site.title}
                  className={`w-12 h-9 rounded-lg shrink-0 ${isShowingLogoPoster(site) ? 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700' : ''}`}
                  imageClassName="w-full h-full object-cover"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{site.title}</h3>
                  <a
                    href={site.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block truncate font-mono text-[11px] text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    {site.url}
                  </a>
                  {editingDescId === site.id ? (
                    <div className="flex items-center gap-1 mt-1">
                      <input
                        type="text"
                        value={editingDescDraft}
                        onChange={e => setEditingDescDraft(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') saveEditDesc(site);
                          if (e.key === 'Escape') cancelEditDesc();
                        }}
                        autoFocus
                        placeholder="输入自定义说明..."
                        className="flex-1 min-w-0 px-2 py-0.5 rounded-lg border border-sky-400 bg-white dark:bg-slate-900 text-[11px] text-slate-800 dark:text-slate-100 focus:outline-none"
                      />
                      <button type="button" onClick={() => saveEditDesc(site)} className="p-1 rounded bg-sky-500 text-white" title="保存说明"><Check className="w-3 h-3" /></button>
                      <button type="button" onClick={cancelEditDesc} className="p-1 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-200" title="取消"><X className="w-3 h-3" /></button>
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-400 truncate">{site.description || '无自定义说明'}</p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {isAdmin && editingDescId !== site.id && (
                  <button
                    type="button"
                    onClick={() => startEditDesc(site)}
                    title="修改自定义说明"
                    className="p-1.5 rounded-lg text-slate-500 hover:bg-sky-50 hover:text-sky-600"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    disabled={fetchingLogoId === site.id}
                    onClick={() => void handleFetchSiteLogo(site)}
                    title="一键获取网站 Logo"
                    className="px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600 flex items-center gap-1"
                  >
                    {fetchingLogoId === site.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <ImageIcon className="w-3 h-3" />}
                    <span className="hidden sm:inline">获取 Logo</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => exportSites([site])}
                  title={tx('下载书签')}
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-sky-50 hover:text-sky-600"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                <a
                  href={site.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={tx('打开站点')}
                  className="p-1.5 rounded-lg text-sky-600 hover:bg-sky-50"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={e => handleDeleteSite(site.id, site.title, e)}
                    title="删除站点"
                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Mode 4: Full Details List */
        <div className="space-y-3">
          {visibleWebsites.map(site => (
            <div
              key={site.id}
              className={`flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center min-w-0 ${
                selectedSites.includes(site.id) ? 'ring-2 ring-sky-500' : ''
              }`}
            >
              <SafeImage
                src={getPosterImageSrc(site)}
                alt={site.title}
                className={`h-20 w-full shrink-0 rounded-xl sm:w-32 ${isShowingLogoPoster(site) ? 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700' : ''}`}
                imageClassName="w-full h-full object-cover"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2 min-w-0">
                  <h3 className="truncate text-sm font-bold text-slate-800 dark:text-slate-100">{site.title}</h3>
                </div>
                <a href={site.url} target="_blank" rel="noopener noreferrer" className="block break-all font-mono text-xs text-sky-600 hover:underline dark:text-sky-400">
                  {site.url}
                </a>
                {editingDescId === site.id ? (
                  <div className="space-y-1.5 pt-1">
                    <textarea
                      rows={2}
                      value={editingDescDraft}
                      onChange={e => setEditingDescDraft(e.target.value)}
                      onKeyDown={e => {
                        if (e.key === 'Escape') cancelEditDesc();
                        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') saveEditDesc(site);
                      }}
                      autoFocus
                      placeholder="输入自定义网址说明..."
                      className="w-full px-2.5 py-1.5 rounded-xl border border-sky-400 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 focus:outline-none"
                    />
                    <div className="flex items-center gap-1.5">
                      <button type="button" onClick={() => saveEditDesc(site)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500 text-white text-[11px] font-semibold">
                        <Check className="w-3 h-3" />
                        <span>保存说明</span>
                      </button>
                      <button type="button" onClick={cancelEditDesc} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-200 text-[11px]">
                        <X className="w-3 h-3" />
                        <span>取消</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2">
                    <p className="whitespace-pre-wrap break-words text-xs text-slate-500 dark:text-slate-400 flex-1 min-w-0">{site.description || '—'}</p>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => startEditDesc(site)}
                        title="修改自定义说明"
                        className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[10px] text-slate-500 hover:text-sky-600 hover:border-sky-300"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>改说明</span>
                      </button>
                    )}
                  </div>
                )}
                <span className="text-[10px] text-slate-400">{tx('添加时间')}：{new Date(site.createdAt).toLocaleDateString()}</span>
              </div>
              <div className="flex flex-wrap shrink-0 items-center gap-2 self-end sm:self-center">
                <input
                  type="checkbox"
                  checked={selectedSites.includes(site.id)}
                  onChange={event =>
                    setSelectedSites(previous =>
                      event.target.checked ? [...previous, site.id] : previous.filter(id => id !== site.id)
                    )
                  }
                  aria-label={`选择${site.title}书签`}
                  className="h-4 w-4 accent-sky-500"
                />
                {isAdmin && (
                  <button
                    type="button"
                    disabled={fetchingLogoId === site.id}
                    onClick={() => void handleFetchSiteLogo(site)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600"
                  >
                    {fetchingLogoId === site.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
                    <span>{site.logoUrl ? '更新 Logo' : '获取 Logo'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => exportSites([site])}
                  title={tx('下载书签')}
                  aria-label={tx('下载书签')}
                  className="rounded-lg p-2 text-slate-500 hover:bg-sky-50 hover:text-sky-600"
                >
                  <Download className="h-4 w-4" />
                </button>
                <a
                  href={site.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={tx('打开站点')}
                  aria-label={tx('打开站点')}
                  className="rounded-lg p-2 text-slate-500 hover:bg-sky-50 hover:text-sky-600"
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={event => handleDeleteSite(site.id, site.title, event)}
                    title="删除站点"
                    className="rounded-lg p-2 text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Website Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 md:p-8 max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100 dark:border-slate-800">
              <h3 className="text-lg font-bold font-serif-sc text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Globe className="w-5 h-5 text-sky-500" />
                <span>添加新书签</span>
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-xs"
              >
                关闭
              </button>
            </div>

            <form onSubmit={handleAddSite} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  站点名称 <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={siteTitle}
                  onChange={e => setSiteTitle(e.target.value)}
                  placeholder="例如: 白狐图床中心 / 官方工具箱"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  跳转地址 (URL) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={siteUrl}
                  onChange={e => setSiteUrl(e.target.value)}
                  placeholder="例如: https://img.001315.xyz/"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 font-mono focus:ring-2 focus:ring-sky-500 focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  海报展示图 (Poster URL)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={sitePoster}
                    onChange={e => setSitePoster(e.target.value)}
                    placeholder="https://... 或点击右侧上传海报"
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 focus:outline-none font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => posterInputRef.current?.click()}
                    disabled={isUploadingPoster}
                    className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isUploadingPoster ? '上传中...' : '上传海报'}</span>
                  </button>
                  <input
                    type="file"
                    ref={posterInputRef}
                    onChange={handleUploadPoster}
                    accept="image/*"
                    className="hidden"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  自定义网站说明 (将显示在链接下方)
                </label>
                <textarea
                  rows={3}
                  value={siteDesc}
                  onChange={e => setSiteDesc(e.target.value)}
                  placeholder="输入站点的功能介绍、接口说明或专属使用备忘..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-sky-500 focus:outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-sky-500 hover:bg-sky-600 text-white font-semibold rounded-xl shadow-xs transition"
                >
                  保存站点
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
