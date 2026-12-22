import { Post } from '../types';

export const extractPostMediaUrls = (post?: Partial<Post> | null): string[] => {
  if (!post) return [];
  const urls: string[] = [];
  if (post.cover) urls.push(post.cover);
  const content = post.content || '';
  for (const match of content.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)) {
    if (match[1]) urls.push(match[1].trim());
  }
  return Array.from(new Set(urls.filter(Boolean)));
};

const toSafeTxtFilename = (title: string): string => {
  const cleaned = String(title || 'blog-post')
    .replace(/[\\/:*?"<>|\r\n]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
  return `${cleaned || 'blog-post'}.txt`;
};

const markdownToPlainText = (raw: string): string => {
  if (!raw) return '';
  return raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map(line => {
      const imgMatch = line.trim().match(/^!\[(.*?)\]\((.*?)\)$/);
      if (imgMatch) {
        const alt = imgMatch[1]?.trim() || '配图';
        const url = imgMatch[2]?.trim() || '';
        return url ? `[图片：${alt}] ${url}` : `[图片：${alt}]`;
      }
      return line
        .replace(/^#{1,6}\s+/, '')
        .replace(/\*\*(.*?)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1');
    })
    .join('\n')
    .trim();
};

export const formatPostAsTxt = (post: Post): string => {
  const publishDate = post.createdAt
    ? new Date(post.createdAt).toLocaleString('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '未知时间';
  const tagsLine = Array.isArray(post.tags) && post.tags.length > 0 ? post.tags.join('、') : '无';
  const body = markdownToPlainText(post.content || '');

  const lines = [
    post.title || '无标题文章',
    '='.repeat(36),
    `作者：${post.author || 'fox'}`,
    `分类：${post.category || '默认分类'}`,
    `标签：${tagsLine}`,
    `发布时间：${publishDate}`,
  ];

  if (post.summary?.trim()) {
    lines.push(`摘要：${post.summary.trim()}`);
  }

  lines.push('', '-'.repeat(36), '', body, '');
  return lines.join('\n');
};

export const downloadPostAsTxt = (post: Post): void => {
  const text = formatPostAsTxt(post);
  const blob = new Blob(['\uFEFF' + text], { type: 'text/plain;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = toSafeTxtFilename(post.title);
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
};
