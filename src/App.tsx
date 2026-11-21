import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { WorkspaceBanners } from './components/WorkspaceBanners';
import { WorkspaceProvider } from './data/WorkspaceContext';
import { HubPage } from './pages/HubPage';
import { LabLienzoPage } from './pages/LabLienzoPage';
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
    <WorkspaceProvider>
      <BrowserRouter>
        <ScrollToTop />
        <WorkspaceBanners />
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/hub" element={<HubPage />} />
          <Route path="/hilo/:id" element={<SpacePage />} />
          <Route path="/space/:id" element={<SpaceRedirect />} />
          <Route path="/lab/lienzo" element={<LabLienzoPage />} />
          <Route path="*" element={<Navigate to="/hub" replace />} />
        </Routes>
      </BrowserRouter>
    </WorkspaceProvider>
  );
}

export default App;
