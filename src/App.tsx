import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Play, RotateCw } from 'lucide-react';
import { APP_ID_ALIASES, APP_REGISTRY, WorkspaceAppEntry, getAppById } from './apps/registry.ts';
import { AppErrorBoundary } from './shell/AppErrorBoundary.tsx';
import { withChunkRecovery } from './shell/chunkRecovery.ts';
import { HomeHub } from './shell/HomeHub.tsx';
import { IframeAppHost } from './shell/IframeAppHost.tsx';
import { recordLastPlayedApp } from './shell/hubProgress.ts';
import {
  buildAppUrl,
  buildHomeUrl,
  buildIframeEntryUrl,
  parseAppIdFromLocation,
} from './shell/router.ts';

const VALID_APP_IDS = APP_REGISTRY.map((app) => app.id);
/** Live ids plus retired aliases: lets URL helpers recognise `/app/<old-id>` paths too. */
const ROUTABLE_APP_IDS = [...VALID_APP_IDS, ...Object.keys(APP_ID_ALIASES)];

function readActiveAppIdFromWindow(): string | null {
  if (typeof window === 'undefined') return null;
  const { search, hash, pathname } = window.location;
  const id = parseAppIdFromLocation(search, hash, pathname, VALID_APP_IDS, APP_ID_ALIASES);
  // An old link (`?app=<retired-id>`) resolved through an alias: rewrite the address bar to the
  // current id so bookmarks and shares pick up the new link.
  if (id && parseAppIdFromLocation(search, hash, pathname, VALID_APP_IDS) === null) {
    try {
      window.history.replaceState(window.history.state, '', buildAppUrl(window.location.href, id, ROUTABLE_APP_IDS));
    } catch {
      // Sandboxed frames may refuse history writes; the alias still resolves.
    }
  }
  return id;
}

function safeSessionStorage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

const lazyComponentCache = new Map<
  string,
  React.LazyExoticComponent<React.ComponentType>
>();

function getLazyAppComponent(
  entry: WorkspaceAppEntry,
): React.LazyExoticComponent<React.ComponentType> | null {
  if (!entry.loader) return null;
  let cached = lazyComponentCache.get(entry.id);
  if (!cached) {
    cached = React.lazy(
      withChunkRecovery(entry.loader, {
        storage: safeSessionStorage(),
        reload: () => window.location.reload(),
      }),
    );
    lazyComponentCache.set(entry.id, cached);
  }
  return cached;
}

const AppLoadingView: React.FC<{ title: string }> = ({ title }) => (
  <div className="w-full h-full flex items-center justify-center bg-[#FAF8F4] text-[#1C1917]">
    <div className="text-sm font-medium text-[#78716C]">正在加载 {title}…</div>
  </div>
);

function DesktopEntry({ children }: { children: React.ReactNode }) {
  const [showHint, setShowHint] = useState(() => window.matchMedia('(pointer: coarse)').matches);
  if (!showHint) return children;
  return (
    <div className="h-full flex flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="text-xl font-bold">这款游戏仅支持桌面操作</h1>
      <p className="text-sm text-[#57534E]">建议使用电脑和键鼠，触屏可能无法完成操作。</p>
      <button
        type="button"
        onClick={() => setShowHint(false)}
        className="inline-flex items-center gap-2 rounded-md border border-[#1C1917] bg-[#1C1917] px-4 py-2.5 text-sm text-white hover:bg-[#57534E] focus-visible:border-[#C2410C] cursor-pointer"
      >
        <Play aria-hidden="true" className="size-4" /> 继续进入
      </button>
    </div>
  );
}

export default function App() {
  const [activeAppId, setActiveAppId] = useState<string | null>(() =>
    readActiveAppIdFromWindow(),
  );
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const syncFromLocation = () => {
      setActiveAppId(readActiveAppIdFromWindow());
    };
    window.addEventListener('popstate', syncFromLocation);
    window.addEventListener('hashchange', syncFromLocation);
    return () => {
      window.removeEventListener('popstate', syncFromLocation);
      window.removeEventListener('hashchange', syncFromLocation);
    };
  }, []);

  const activeApp = useMemo(() => getAppById(activeAppId), [activeAppId]);

  useEffect(() => {
    document.title = activeApp
      ? `${activeApp.title} · 43gg 大游戏`
      : '43gg 大游戏';
    if (activeApp) {
      recordLastPlayedApp(activeApp.id);
    }
  }, [activeApp]);

  const handleLaunchApp = useCallback((appId: string) => {
    recordLastPlayedApp(appId);
    const targetUrl = buildAppUrl(window.location.href, appId, ROUTABLE_APP_IDS);
    window.history.pushState({ appId }, '', targetUrl);
    setActiveAppId(appId);
    setReloadToken(0);
  }, []);

  const handleBackToHub = useCallback(() => {
    const homeUrl = buildHomeUrl(window.location.href, ROUTABLE_APP_IDS);
    window.history.pushState({ appId: null }, '', homeUrl);
    setActiveAppId(null);
    setReloadToken(0);
  }, []);

  if (!activeApp) {
    return <HomeHub apps={APP_REGISTRY} onLaunchApp={handleLaunchApp} />;
  }

  const Entry = activeApp.platform === 'desktop-only' ? DesktopEntry : React.Fragment;
  const LazyComponent =
    activeApp.kind === 'react-lazy' ? getLazyAppComponent(activeApp) : null;

  const iframeUrl =
    activeApp.kind === 'iframe' && activeApp.entryPath
      ? buildIframeEntryUrl(activeApp.entryPath, window.location.href, ROUTABLE_APP_IDS)
      : null;

  return (
    <div className="h-dvh w-full flex flex-col overflow-hidden bg-[#FAF8F4] text-[#1C1917]">
      {/* Slim Swiss Paper Unified Shell Bar */}
      <header className="h-11 shrink-0 px-4 sm:px-6 bg-[#FAF8F4] border-b border-[#E4DFD5] flex items-center justify-between gap-4 z-50">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            data-testid="back-to-hub"
            onClick={handleBackToHub}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white hover:bg-[#F2EFE9] border border-[#D6D0C4] focus:outline-none focus-visible:border-[#C2410C] text-xs font-semibold text-[#1C1917] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>43gg 大厅</span>
          </button>

          <span className="text-sm font-bold text-[#1C1917] truncate">
            {activeApp.title}
          </span>
        </div>

        <button
          type="button"
          data-testid="reload-active-app"
          onClick={() => setReloadToken((n) => n + 1)}
          title="重新加载当前应用"
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white hover:bg-[#F2EFE9] border border-[#E4DFD5] focus:outline-none focus-visible:border-[#C2410C] text-xs font-medium text-[#57534E] hover:text-[#1C1917] focus-visible:text-[#1C1917] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <RotateCw className="w-3 h-3" />
          <span>刷新</span>
        </button>
      </header>

      {/* Isolated App Viewport */}
      <div className="flex-1 relative min-h-0 w-full overflow-hidden">
        <Entry key={activeApp.id}>
          <AppErrorBoundary
            key={`${activeApp.id}::${reloadToken}`}
            appTitle={activeApp.title}
            onBackToHub={handleBackToHub}
          >
            {activeApp.kind === 'react-lazy' && LazyComponent && (
              <Suspense fallback={<AppLoadingView title={activeApp.title} />}>
                <LazyComponent key={`${activeApp.id}::${reloadToken}`} />
              </Suspense>
            )}
            {activeApp.kind === 'iframe' && iframeUrl && (
              <IframeAppHost
                title={activeApp.title}
                src={iframeUrl}
                reloadToken={reloadToken}
              />
            )}
          </AppErrorBoundary>
        </Entry>
      </div>
    </div>
  );
}
