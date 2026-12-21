import { Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WorkspaceBanners } from './components/WorkspaceBanners';
import { WorkspaceProvider } from './data/WorkspaceContext';
import { t } from './i18n/es';
import { lazyWithRetry } from './utils/lazyWithRetry';

const LazyLandingPage = lazyWithRetry(() =>
  import('./pages/LandingPage').then((m) => ({ default: m.LandingPage }))
);
const LazyHubPage = lazyWithRetry(() =>
  import('./pages/HubPage').then((m) => ({ default: m.HubPage }))
);
const LazySpacePage = lazyWithRetry(() =>
  import('./pages/SpacePage').then((m) => ({ default: m.SpacePage }))
);

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [pathname, hash]);
  return null;
}

function SpaceRedirect() {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={id ? `/hilo/${id}` : '/hub'} replace />;
}

function RouteFallback() {
  return (
    <div className="min-h-screen w-full bg-[#f2e1c1] flex items-center justify-center text-sm font-medium text-[#756357]">
      {t('nav.loadingView')}
    </div>
  );
}

function AppRoutes() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [routeRetryNonce, setRouteRetryNonce] = useState(0);

  const LandingPageComp = LazyLandingPage.getComponent(routeRetryNonce);
  const HubPageComp = LazyHubPage.getComponent(routeRetryNonce);
  const SpacePageComp = LazySpacePage.getComponent(routeRetryNonce);

  return (
    <ErrorBoundary
      scope="section"
      resetKeys={[pathname]}
      onRetry={() => setRouteRetryNonce((n) => n + 1)}
      onGoHub={() => navigate('/hub')}
    >
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<LandingPageComp />} />
          <Route path="/hub" element={<HubPageComp />} />
          <Route path="/hilo/:id" element={<SpacePageComp />} />
          <Route path="/space/:id" element={<SpaceRedirect />} />
          <Route path="*" element={<Navigate to="/hub" replace />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

export function App() {
  return (
    <ErrorBoundary scope="app">
      <WorkspaceProvider>
        <BrowserRouter>
          <ScrollToTop />
          <WorkspaceBanners />
          <AppRoutes />
        </BrowserRouter>
      </WorkspaceProvider>
    </ErrorBoundary>
  );
}

export default App;
