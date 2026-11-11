import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const BUILD_ID = new Date().toISOString().replace(/\D/g, '').slice(0, 14);

/**
 * Every build writes version.json next to index.html, so a page that is already open can tell a
 * newer deploy is live. The dev server serves one stable id, so it never offers a refresh.
 */
function versionFile(id: string): Plugin {
  const body = JSON.stringify({ version: id });
  return {
    name: 'cache-version-file',
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(body);
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: body });
    },
  };
}

export default defineConfig(({ command }) => {
  const dev = command === 'serve';
  const id = dev ? 'dev' : BUILD_ID;
  return {
    plugins: [react(), versionFile(id)],
    define: { 'import.meta.env.VITE_BUILD_ID': JSON.stringify(id) },
    server: { port: 5173 },
  };
});
