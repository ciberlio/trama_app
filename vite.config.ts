import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';

const packageJsonPath = path.resolve(__dirname, 'package.json');
const appVersion = (() => {
  try {
    const parsed = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8')) as { version?: string };
    return typeof parsed.version === 'string' && parsed.version.trim() ? parsed.version : '1.0.0';
  } catch {
    return '1.0.0';
  }
})();

function emitStaticRouteHtml(): Plugin {
  return {
    name: 'emit-static-route-html',
    closeBundle() {
      const distDir = path.resolve(__dirname, 'dist');
      const indexHtml = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexHtml)) return;
      const html = fs.readFileSync(indexHtml, 'utf8');
      for (const route of ['hub']) {
        const routeDir = path.join(distDir, route);
        fs.mkdirSync(routeDir, { recursive: true });
        fs.writeFileSync(path.join(routeDir, 'index.html'), html);
      }
      fs.writeFileSync(path.join(distDir, '404.html'), html);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), emitStaticRouteHtml()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
  },
  server: {
    port: 5175,
    strictPort: true,
  },
  preview: {
    port: 5175,
    strictPort: true,
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
