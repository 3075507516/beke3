import React, { useState, useEffect } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Header } from './components/layout/Header';
import { HeroIntro } from './components/blog/HeroIntro';
import { BlogSection } from './components/blog/BlogSection';
import { BookmarksSection } from './components/bookmarks/BookmarksSection';
import { BookshelfSection } from './components/books/BookshelfSection';
import { GallerySection } from './components/gallery/GallerySection';
import { MediaSection } from './components/media/MediaSection';
import { SitesSection } from './components/sites/SitesSection';
import { OtherFilesSection } from './components/files/OtherFilesSection';
import { MailSection } from './components/mail/MailSection';
import { ShopSection } from './components/shop/ShopSection';
import { WebDavBackupSection } from './components/backup/WebDavBackupSection';
import { SettingsSection } from './components/settings/SettingsSection';
import { GuideSection } from './components/guide/GuideSection';
import { LegalPagesSection } from './components/legal/LegalPagesSection';
import { SiteOwnerChat } from './components/guide/SiteOwnerChat';
import { translateInline } from './utils/i18n';
import { AuthModal } from './components/modals/AuthModal';
import { TransferProgressBar } from './components/common/TransferProgressBar';
import {
  BookOpen,
  Image as ImageIcon,
  ShoppingBag,
  Settings as SettingsIcon,
  HelpCircle,
  Bookmark,
  Monitor,
  Smartphone,
  LogOut,
  Check,
  Layers,
  Type,
  Moon,
  Sun,
} from 'lucide-react';

const FONT_SCALE_OPTIONS: Array<{ id: 'sm' | 'md' | 'lg' | 'xl'; label: string; px: string; desc: string }> = [
  { id: 'sm', label: '小号', px: '14px', desc: '紧凑高密度阅读' },
  { id: 'md', label: '标准', px: '16px', desc: '系统默认均衡字号' },
  { id: 'lg', label: '大号', px: '18px', desc: '清晰护眼轻松浏览' },
  { id: 'xl', label: '特大', px: '20px', desc: '手机阅读高对比大字' },
];

const MainLayout: React.FC = () => {
  const {
    systemSettings,
    updateSystemSettings,
    currentUser,
    logout,
    deviceMode,
    setDeviceMode,
    darkMode,
    setDarkMode,
    fontScale,
    setFontScale,
    themeMode,
    locale,
    t,
  } = useApp();
  const [currentTab, setCurrentTab] = useState<string>('blog');
  const [isAuthOpen, setIsAuthOpen] = useState<boolean>(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [showUserFontPicker, setShowUserFontPicker] = useState<boolean>(false);

  const isAdmin = currentUser?.role === 'admin';
  const isGuestRestricted = !currentUser && systemSettings.hideNonBlogForGuests;
  const canAccessSites = isAdmin || (Boolean(systemSettings.allowPublicSitesAccess) && !isGuestRestricted);
  const canAccessOtherFiles = isAdmin || (Boolean(systemSettings.allowPublicOtherFilesAccess) && !isGuestRestricted);
  const showBottomDock = Boolean(systemSettings.bottomButtonsEnabled);
  const isMobileUI = deviceMode === 'mobile' || isMobileViewport;
  const activeFontScaleMeta = FONT_SCALE_OPTIONS.find(opt => opt.id === fontScale) || FONT_SCALE_OPTIONS[1];

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth < 768);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has('paymentOrder') || params.has('paymentCancel')) setCurrentTab('shop');
  }, []);

  // Keep admin controls protected; signed-in users may open Settings for preferences & owner chat.
  useEffect(() => {
    if ((!isAdmin && ['mail', 'backup'].includes(currentTab)) || (currentTab === 'sites' && !canAccessSites) || (currentTab === 'otherFiles' && !canAccessOtherFiles) || (currentTab === 'settings' && !currentUser)) {
      setCurrentTab('blog');
    }
  }, [isAdmin, canAccessSites, canAccessOtherFiles, currentUser, currentTab]);

  // Privacy protection: if guest and restricted, redirect to blog
  useEffect(() => {
    if (
      !currentUser &&
      systemSettings.hideNonBlogForGuests &&
      ['books', 'gallery', 'media', 'backup', 'sites', 'otherFiles'].includes(currentTab)
    ) {
      setCurrentTab('blog');
    }
  }, [currentUser, systemSettings.hideNonBlogForGuests, currentTab]);

  const getContainerClasses = () => {
    if (deviceMode === 'mobile') {
      return `w-full max-w-full sm:max-w-[430px] mx-auto sm:my-6 px-3.5 sm:px-4 py-4 ${
        showBottomDock ? 'pb-20' : 'pb-6'
      } sm:shadow-2xl sm:rounded-[38px] sm:border-[8px] sm:border-slate-800 bg-transparent min-h-[780px] transition-all duration-200 flex flex-col min-w-0 mobile-ui-wrap`;
    }
    return `max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-6 w-full min-w-0 mobile-ui-wrap ${
      isMobileViewport && showBottomDock ? 'pb-20' : ''
    }`;
  };

  const dockItems = [
    { id: 'blog', label: t('nav.blog'), icon: BookOpen },
    ...(isGuestRestricted
      ? [{ id: 'bookmarks', label: t('nav.bookmarks'), icon: Bookmark }]
      : [
          { id: 'gallery', label: t('nav.gallery'), icon: ImageIcon },
          { id: 'books', label: t('nav.books'), icon: BookOpen },
        ]),
    { id: 'shop', label: t('nav.shop'), icon: ShoppingBag },
    currentUser
      ? { id: 'settings', label: t('nav.settings'), icon: SettingsIcon }
      : { id: 'guide', label: t('nav.guide'), icon: HelpCircle },
  ];

  return (
    <div
      className={`min-h-screen w-full max-w-full overflow-x-clip transition-colors duration-200 relative flex flex-col justify-between theme-${themeMode} ${
        isMobileUI ? 'is-mobile-ui' : ''
      } ${darkMode ? 'text-slate-100' : ''}`}
      style={{
        backgroundColor: darkMode ? '#0b1120' : (systemSettings.customPaletteBg || '#f8fafc'),
        backgroundImage: systemSettings.fullBackgroundUrl
          ? `url(${systemSettings.fullBackgroundUrl})`
          : undefined,
        backgroundSize: systemSettings.fullBackgroundUrl ? 'cover' : undefined,
        backgroundPosition: 'center',
        backgroundAttachment: isMobileUI ? 'scroll' : 'fixed',
      }}
    >
      {systemSettings.fullBackgroundUrl && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px] pointer-events-none z-0" />
      )}

      <div className="relative z-10 flex flex-col flex-1 min-w-0">
        <Header
          currentTab={currentTab}
          setCurrentTab={setCurrentTab}
          onOpenAuth={() => setIsAuthOpen(true)}
        />

        <main className={`flex-1 ${getContainerClasses()}`}>
          {currentTab === 'blog' && <HeroIntro />}

          {currentTab === 'blog' && <BlogSection />}
          {currentTab === 'bookmarks' && <BookmarksSection />}
          {currentTab === 'sites' && canAccessSites && <SitesSection />}
          {currentTab === 'otherFiles' && canAccessOtherFiles && <OtherFilesSection />}
          {currentTab === 'books' && <BookshelfSection />}
          {currentTab === 'gallery' && <GallerySection />}
          {currentTab === 'media' && <MediaSection />}
          {currentTab === 'shop' && <ShopSection />}
          {currentTab === 'legal' && <LegalPagesSection />}
          {currentTab === 'backup' && isAdmin && <WebDavBackupSection />}
          {currentTab === 'mail' && isAdmin && <MailSection />}
          {currentTab === 'settings' && isAdmin && (
            <div className="space-y-6 min-w-0">
              <SettingsSection />
            </div>
          )}
          {currentTab === 'settings' && currentUser?.role === 'user' && (
            <div className="space-y-4 min-w-0">
              <div className="p-4 sm:p-5 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                      {translateInline(locale, '账户与界面设置')}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                      {currentUser.username} · {translateInline(locale, '可切换视图模式、文字大小、夜间模式或联系站长')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDeviceMode(deviceMode === 'mobile' ? 'responsive' : 'mobile')}
                      className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl transition min-h-[40px]"
                    >
                      {deviceMode === 'mobile' ? (
                        <Smartphone className="w-4 h-4 text-sky-500" />
                      ) : (
                        <Monitor className="w-4 h-4 text-indigo-500" />
                      )}
                      <span>{deviceMode === 'mobile' ? '手机端视图' : '电脑/响应式视图'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => updateSystemSettings({ bottomButtonsEnabled: !systemSettings.bottomButtonsEnabled })}
                      aria-pressed={showBottomDock}
                      className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition min-h-[40px] ${
                        showBottomDock
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                      title="开关手机端底部快捷导航按键（默认关闭）"
                    >
                      <Layers className="w-4 h-4 shrink-0" />
                      <span>底部按键：{showBottomDock ? '已开启' : '已关闭'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowUserFontPicker(prev => !prev)}
                      className="flex items-center gap-1.5 px-3 py-2 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/50 text-sky-700 dark:text-sky-300 text-xs font-semibold rounded-xl transition min-h-[40px]"
                      title="调整全站文字显示大小"
                    >
                      <Type className="w-4 h-4 shrink-0" />
                      <span>文字大小 · {activeFontScaleMeta.label}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDarkMode(!darkMode)}
                      aria-pressed={darkMode}
                      className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition min-h-[40px] ${
                        darkMode
                          ? 'bg-amber-500/15 border-amber-400/50 text-amber-300 hover:bg-amber-500/25'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                      }`}
                      title="切换白天 / 夜间护眼模式"
                    >
                      {darkMode ? <Sun className="w-4 h-4 text-amber-400 shrink-0" /> : <Moon className="w-4 h-4 text-indigo-500 shrink-0" />}
                      <span>夜间模式：{darkMode ? '开启' : '关闭'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={logout}
                      className="flex items-center gap-1.5 px-3.5 py-2 bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold rounded-xl shadow-xs transition min-h-[40px]"
                    >
                      <LogOut className="w-4 h-4 shrink-0" />
                      <span>退出登录</span>
                    </button>
                  </div>
                </div>

                {showUserFontPicker && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {FONT_SCALE_OPTIONS.map(opt => {
                      const active = fontScale === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFontScale(opt.id)}
                          className={`p-3 rounded-2xl border text-left transition ${
                            active
                              ? 'border-sky-500 ring-2 ring-sky-500/30 bg-sky-50/70 dark:bg-sky-950/40'
                              : 'border-slate-200 dark:border-slate-700 hover:border-sky-400'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">{opt.label} ({opt.px})</span>
                            {active && <Check className="w-3.5 h-3.5 text-sky-500" />}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">{opt.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <SiteOwnerChat defaultOpen />
            </div>
          )}
          {currentTab === 'guide' && <GuideSection />}

          {deviceMode === 'mobile' && showBottomDock && (
            <nav
              aria-label="手机端快速导航"
              className="mobile-dock sticky bottom-0 mt-auto -mx-3.5 sm:-mx-4 px-2 py-1.5 border-t border-slate-200/80 dark:border-slate-800 bg-white/92 dark:bg-slate-900/92 grid grid-cols-5 items-center z-30 safe-bottom"
            >
              {dockItems.map(item => {
                const Icon = item.icon;
                const active = currentTab === item.id;
                return (
                  <button
                    key={`sim-dock-${item.id}`}
                    type="button"
                    data-active={active}
                    onClick={() => setCurrentTab(item.id)}
                    className={`flex flex-col items-center justify-center min-h-[44px] px-1 rounded-xl transition-colors ${
                      active ? 'text-sky-600 font-semibold' : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="text-[10px] mt-0.5 truncate max-w-full">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          )}
        </main>

        {/* Global Footer */}
        <footer className={`relative z-10 border-t py-5 text-center text-xs border-slate-200/60 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/70 backdrop-blur-md text-slate-500 dark:text-slate-400 ${
          isMobileViewport && showBottomDock ? 'pb-20' : ''
        }`}>
          <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 text-left sm:text-left min-w-0">
              <span>&copy; {new Date().getFullYear()} <b>{systemSettings.siteName}</b> (fox3). All rights reserved.</span>
              <span className="text-[11px] text-amber-600/90 dark:text-amber-400/90 break-words">
                {(() => {
                  const publicSections: string[] = [];
                  if (systemSettings.allowPublicSitesAccess) publicSections.push('网站图床中心');
                  if (systemSettings.allowPublicOtherFilesAccess) publicSections.push('其它文件专区');
                  const privateSections = ['备份区', '邮箱中枢', '系统设置'];
                  if (!systemSettings.allowPublicSitesAccess) privateSections.push('网站图床专区');
                  if (!systemSettings.allowPublicOtherFilesAccess) privateSections.push('其它文件专区');
                  return `系统权限说明：${privateSections.join('、')}仅管理员可见${publicSections.length ? `；${publicSections.join('、')}已开启公开浏览` : ''}`;
                })()}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 text-[11px] shrink-0">
              <span>依托 Cloudflare D1 + R2 原生构建</span>
              <span>•</span>
              <button onClick={() => setCurrentTab('blog')} className="hover:underline transition">首页</button>
              <button onClick={() => setCurrentTab('shop')} className="hover:underline transition">价格与商品</button>
              <button onClick={() => setCurrentTab('legal')} className="hover:underline transition">退款 / 隐私 / 服务条款 / 联系</button>
              <span>•</span>
              <button
                onClick={() => setCurrentTab('guide')}
                className="hover:underline transition text-sky-600 dark:text-sky-400 font-medium"
              >
                （说明）
              </button>
            </div>
          </div>
        </footer>
      </div>

      {/* Fixed Bottom Mobile Dock on real phone viewports (<768px) */}
      {isMobileViewport && deviceMode !== 'mobile' && showBottomDock && (
        <nav
          aria-label="手机底部导航"
          className="mobile-dock fixed bottom-0 left-0 right-0 z-40 h-14 px-2 border-t border-slate-200/80 dark:border-slate-800 bg-white/92 dark:bg-slate-900/92 grid grid-cols-5 items-center safe-bottom"
        >
          {dockItems.map(item => {
            const Icon = item.icon;
            const active = currentTab === item.id;
            return (
              <button
                key={`real-dock-${item.id}`}
                type="button"
                data-active={active}
                onClick={() => setCurrentTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] px-1 rounded-xl transition-colors ${
                  active ? 'text-sky-600 font-semibold' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="text-[10px] mt-0.5 truncate max-w-full">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Global Modals & Notifications */}
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
      <TransferProgressBar />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <MainLayout />
    </AppProvider>
  );
}
