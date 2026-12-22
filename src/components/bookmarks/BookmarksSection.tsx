import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { SafeImage } from '../common/SafeImage';
import { Post } from '../../types';
import { renderMarkdownContent } from '../blog/BlogSection';
import { downloadPostAsTxt, extractPostMediaUrls } from '../../utils/blogExport';
import {
  Bookmark,
  Calendar,
  Eye,
  Heart,
  ArrowLeft,
  Edit3,
  Download,
  Upload,
  Image as ImageIcon,
  Check,
  X,
  ChevronRight,
} from 'lucide-react';

interface BookmarksSectionProps {
  onSelectPost?: (post: Post) => void;
}

export const BookmarksSection: React.FC<BookmarksSectionProps> = ({ onSelectPost }) => {
  const {
    posts,
    setPosts,
    photos,
    currentUser,
    toggleBookmark,
    uploadFile,
    deleteUploadedFiles,
    systemSettings,
    showToast,
  } = useApp();

  const [activePost, setActivePost] = useState<Post | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [editingPost, setEditingPost] = useState<Partial<Post>>({});
  const [showGalleryPicker, setShowGalleryPicker] = useState(false);

  const bookmarkedPosts = posts.filter(p => !p.deleted && p.isBookmarked);
  const canEditPost = currentUser?.role === 'admin';

  const handleOpenPost = (post: Post) => {
    const nextPost = { ...post, views: (post.views || 0) + 1 };
    setPosts(prev => prev.map(p => (p.id === post.id ? { ...p, views: (p.views || 0) + 1 } : p)));
    setActivePost(nextPost);
    onSelectPost?.(nextPost);
  };

  const handleLike = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setPosts(prev => prev.map(p => (p.id === id ? { ...p, likes: (p.likes || 0) + 1 } : p)));
    setActivePost(prev => (prev && prev.id === id ? { ...prev, likes: (prev.likes || 0) + 1 } : prev));
  };

  const handleToggleBookmark = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    toggleBookmark(id);
    if (activePost && activePost.id === id) {
      setActivePost(prev => (prev ? { ...prev, isBookmarked: !prev.isBookmarked } : null));
    }
  };

  const handleOpenEdit = (post: Post, e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!canEditPost) return;
    setEditingPost({ ...post, tags: Array.isArray(post.tags) ? [...post.tags] : [] });
    setShowGalleryPicker(false);
    setIsEditing(true);
  };

  const handleSavePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPost.id || !editingPost.title || !editingPost.content) return;

    const oldPost = posts.find(p => p.id === editingPost.id);
    const newUrls = new Set(extractPostMediaUrls(editingPost));
    const removedUrls = extractPostMediaUrls(oldPost).filter(url => !newUrls.has(url));
    const updatedAt = Date.now();

    setPosts(prev =>
      prev.map(p =>
        p.id === editingPost.id
          ? ({
              ...p,
              ...editingPost,
              updatedAt,
            } as Post)
          : p
      )
    );
    if (activePost?.id === editingPost.id) {
      setActivePost(prev => (prev ? ({ ...prev, ...editingPost, updatedAt } as Post) : null));
    }
    if (removedUrls.length > 0) {
      void deleteUploadedFiles(removedUrls, { exclude: { postIds: [editingPost.id] } });
    }
    setIsEditing(false);
    setShowGalleryPicker(false);
    showToast('收藏博文已更新保存', 'success');
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const res = await uploadFile(file);
    setEditingPost(prev => ({ ...prev, cover: res.url }));
    e.target.value = '';
  };

  const renderEditModal = () => {
    if (!isEditing) return null;
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
        <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-3xl p-6 md:p-8 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-xl font-bold font-serif-sc text-slate-900 dark:text-slate-100">
              编辑收藏博文
            </h3>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="关闭编辑窗口"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSavePost} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                文章标题
              </label>
              <input
                type="text"
                value={editingPost.title || ''}
                onChange={e => setEditingPost({ ...editingPost, title: e.target.value })}
                placeholder="输入文章标题"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 text-slate-800 dark:text-slate-100"
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  所属分类
                </label>
                <input
                  type="text"
                  value={editingPost.category || ''}
                  onChange={e => setEditingPost({ ...editingPost, category: e.target.value })}
                  placeholder="技术架构 / 部署指南 / 随想"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 text-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  标签 (逗号隔开)
                </label>
                <input
                  type="text"
                  value={editingPost.tags?.join(', ') || ''}
                  onChange={e =>
                    setEditingPost({
                      ...editingPost,
                      tags: e.target.value.split(',').map(s => s.trim()).filter(Boolean),
                    })
                  }
                  placeholder="Cloudflare, D1, R2"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 text-slate-800 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                文章封面图片
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <div className="w-20 h-14 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 shrink-0">
                  <SafeImage
                    src={editingPost.cover || ''}
                    alt="Cover Preview"
                    className="w-full h-full object-cover"
                  />
                </div>
                <label className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium rounded-xl cursor-pointer transition">
                  上传本地封面
                  <input
                    type="file"
                    onChange={handleCoverUpload}
                    accept="image/*"
                    className="hidden"
                  />
                </label>
                <input
                  type="text"
                  value={editingPost.cover || ''}
                  onChange={e => setEditingPost({ ...editingPost, cover: e.target.value })}
                  placeholder="或粘贴图片 URL"
                  className="flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-100 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                简明概要
              </label>
              <input
                type="text"
                value={editingPost.summary || ''}
                onChange={e => setEditingPost({ ...editingPost, summary: e.target.value })}
                placeholder="展示在列表中的核心一句话概括"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 text-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  正文内容（支持 Markdown）
                </label>
                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1 px-2.5 py-1 bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 hover:bg-sky-100 text-[11px] font-medium rounded-lg cursor-pointer transition border border-sky-200/50">
                    <Upload className="w-3 h-3" />
                    <span>上传本地配图</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async e => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const res = await uploadFile(file);
                        const markdownImg = `\n\n![${file.name.replace(/\.[^/.]+$/, '')}](${res.url})\n\n`;
                        setEditingPost(prev => ({
                          ...prev,
                          content: (prev.content || '') + markdownImg,
                        }));
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowGalleryPicker(true)}
                    className="flex items-center gap-1 px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-medium rounded-lg transition"
                  >
                    <ImageIcon className="w-3 h-3 text-sky-500" />
                    <span>从相册选择配图</span>
                  </button>
                </div>
              </div>

              <textarea
                rows={10}
                value={editingPost.content || ''}
                onChange={e => setEditingPost({ ...editingPost, content: e.target.value })}
                placeholder="在这里修改文章 Markdown 格式正文..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 font-mono text-slate-800 dark:text-slate-100"
                required
              />
            </div>

            {showGalleryPicker && (
              <div className="p-4 bg-slate-50 dark:bg-slate-800/80 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-sky-500" />
                    选择相册图片插入正文配图
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowGalleryPicker(false)}
                    className="text-xs text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 max-h-48 overflow-y-auto p-1">
                  {photos.map(p => (
                    <div
                      key={p.id}
                      onClick={() => {
                        const markdownImg = `\n\n![${p.title}](${p.url})\n\n`;
                        setEditingPost(prev => ({
                          ...prev,
                          content: (prev.content || '') + markdownImg,
                        }));
                        setShowGalleryPicker(false);
                      }}
                      className="group relative aspect-square rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 cursor-pointer hover:ring-2 hover:ring-sky-500 transition"
                    >
                      <SafeImage src={p.url} alt={p.title} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                        <Check className="w-4 h-4 text-white" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
              >
                取消
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-sky-500 hover:bg-sky-600 text-white text-xs font-semibold rounded-xl shadow-md transition"
              >
                保存修改
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  if (activePost) {
    return (
      <div className="space-y-6 animate-in fade-in">
        <button
          type="button"
          onClick={() => setActivePost(null)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl transition shadow-sm"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>返回收藏列表</span>
        </button>

        <article
          className={`p-6 md:p-10 rounded-3xl border shadow-sm ${
            systemSettings.transparentCards
              ? 'bg-white/75 dark:bg-slate-900/75 backdrop-blur-md border-white/20'
              : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
          }`}
        >
          <div className="space-y-4 mb-8 pb-6 border-b border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 rounded-full text-xs font-semibold">
                {activePost.category}
              </span>
              {(activePost.tags || []).map(tag => (
                <span
                  key={tag}
                  className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 text-slate-500 text-xs rounded-full"
                >
                  #{tag}
                </span>
              ))}
            </div>

            <h1 className="text-2xl md:text-4xl font-bold font-serif-sc text-slate-900 dark:text-slate-100 leading-tight">
              {activePost.title}
            </h1>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 pt-2">
              <div className="flex flex-wrap items-center gap-4">
                <span>作者: {activePost.author}</span>
                <span>
                  发布于:{' '}
                  {new Date(activePost.createdAt).toLocaleDateString('zh-CN', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })}
                </span>
                <span className="flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" />
                  {activePost.views} 次浏览
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => downloadPostAsTxt(activePost)}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/30 transition"
                  title="下载为 TXT 文件"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>下载 TXT</span>
                </button>
                {canEditPost && (
                  <button
                    type="button"
                    onClick={() => handleOpenEdit(activePost)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-400 hover:bg-sky-100 dark:hover:bg-sky-950/70 transition"
                    title="编辑文章"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>编辑</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={e => handleLike(activePost.id, e)}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition"
                >
                  <Heart className="w-3.5 h-3.5 fill-current" />
                  <span>{activePost.likes}</span>
                </button>
                <button
                  type="button"
                  onClick={e => handleToggleBookmark(activePost.id, e)}
                  className={`p-1.5 rounded-lg border transition ${
                    activePost.isBookmarked
                      ? 'bg-amber-50 border-amber-200 text-amber-600 dark:bg-amber-950 dark:border-amber-900 dark:text-amber-400'
                      : 'border-slate-200 dark:border-slate-800 text-slate-400'
                  }`}
                  title={activePost.isBookmarked ? '取消收藏' : '加入收藏'}
                >
                  <Bookmark className={`w-4 h-4 ${activePost.isBookmarked ? 'fill-amber-500' : ''}`} />
                </button>
              </div>
            </div>
          </div>

          <div className="w-full h-72 md:h-96 rounded-2xl overflow-hidden mb-8 shadow-sm">
            <SafeImage
              src={activePost.cover}
              alt={activePost.title}
              className="w-full h-full object-cover"
            />
          </div>

          <div className="prose dark:prose-invert max-w-none text-slate-700 dark:text-slate-300 leading-relaxed font-sans space-y-4">
            {renderMarkdownContent(activePost.content)}
          </div>
        </article>

        {renderEditModal()}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div
        className={`p-5 rounded-3xl border shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
          systemSettings.transparentCards
            ? 'bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border-white/20'
            : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
        }`}
      >
        <div>
          <h2 className="text-xl font-bold font-serif-sc text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Bookmark className="w-5 h-5 text-amber-500 fill-amber-500" />
            <span>博客收藏夹 (Favorites & Bookmarks)</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            点击任意卡片即可查看全文、下载 TXT 保存，管理员可直接在线编辑修改
          </p>
        </div>

        <span className="text-xs font-mono text-slate-400 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-xl">
          共收藏 {bookmarkedPosts.length} 篇
        </span>
      </div>

      {bookmarkedPosts.length === 0 ? (
        <div
          className={`py-16 text-center rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 ${
            systemSettings.transparentCards
              ? 'bg-white/40 dark:bg-slate-900/40 backdrop-blur-sm'
              : 'bg-white dark:bg-slate-900'
          }`}
        >
          <Bookmark className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-slate-600 dark:text-slate-300">收藏夹暂无内容</h3>
          <p className="text-xs text-slate-400 mt-1">
            在博文详情页或列表页点击“书签”按钮，即可快速加入收藏。
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {bookmarkedPosts.map(post => (
            <div
              key={post.id}
              onClick={() => handleOpenPost(post)}
              className={`group cursor-pointer rounded-3xl overflow-hidden border shadow-sm transition hover:shadow-lg flex flex-col justify-between ${
                systemSettings.transparentCards
                  ? 'bg-white/70 dark:bg-slate-900/70 backdrop-blur-md border-white/20'
                  : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-800'
              }`}
            >
              <div>
                <div className="h-44 w-full relative overflow-hidden">
                  <SafeImage
                    src={post.cover}
                    alt={post.title}
                    className="w-full h-full object-cover transition duration-500 group-hover:scale-105"
                  />
                  <div className="absolute top-3 right-3">
                    <button
                      type="button"
                      onClick={e => handleToggleBookmark(post.id, e)}
                      className="p-2 rounded-xl bg-black/60 hover:bg-black/80 text-amber-400 backdrop-blur-sm transition"
                      title="取消收藏"
                    >
                      <Bookmark className="w-4 h-4 fill-amber-400" />
                    </button>
                  </div>
                  <div className="absolute bottom-3 left-3">
                    <span className="text-[10px] px-2.5 py-1 rounded-lg bg-black/60 text-white backdrop-blur-sm font-medium">
                      {post.category}
                    </span>
                  </div>
                </div>

                <div className="p-5 space-y-2">
                  <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 group-hover:text-sky-500 transition line-clamp-2">
                    {post.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-3 leading-relaxed">
                    {post.summary}
                  </p>
                </div>
              </div>

              <div className="p-5 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-xs text-slate-400">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex items-center gap-1 font-mono text-[11px]">
                    <Calendar className="w-3.5 h-3.5" />
                    {new Date(post.createdAt).toLocaleDateString()}
                  </span>
                  <span className="flex items-center gap-1 text-[11px]">
                    <Eye className="w-3.5 h-3.5" />
                    {post.views}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      downloadPostAsTxt(post);
                    }}
                    title="下载为 TXT 文件"
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-sky-500 transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  {canEditPost && (
                    <button
                      type="button"
                      onClick={e => handleOpenEdit(post, e)}
                      title="编辑文章"
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-sky-500 transition"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <span className="text-sky-500 font-medium inline-flex items-center group-hover:translate-x-0.5 transition-transform">
                    阅读 <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {renderEditModal()}
    </div>
  );
};
