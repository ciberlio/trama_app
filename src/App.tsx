import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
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

export function App() {
  return (
    <WorkspaceProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/hub" element={<HubPage />} />
          <Route path="/space/:id" element={<SpacePage />} />
          <Route path="*" element={<Navigate to="/hub" replace />} />
        </Routes>
      </BrowserRouter>
    </WorkspaceProvider>
  );
}

export default App;
