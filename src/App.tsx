import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WorkspaceBanners } from './components/WorkspaceBanners';
import { WorkspaceProvider } from './data/WorkspaceContext';
import { HubPage } from './pages/HubPage';
import { LandingPage } from './pages/LandingPage';
import { SpacePage } from './pages/SpacePage';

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

export function App() {
  return (
    <ErrorBoundary scope="app">
      <WorkspaceProvider>
        <BrowserRouter>
          <ScrollToTop />
          <WorkspaceBanners />
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/hub" element={<HubPage />} />
            <Route path="/hilo/:id" element={<SpacePage />} />
            <Route path="/space/:id" element={<SpaceRedirect />} />
            <Route path="*" element={<Navigate to="/hub" replace />} />
          </Routes>
        </BrowserRouter>
      </WorkspaceProvider>
    </ErrorBoundary>
  );
}

export default App;
