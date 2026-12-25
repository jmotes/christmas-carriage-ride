import { defineConfig } from 'vite';
import { assetTools } from './tools/devServer.js';

export default defineConfig({
  // Relative paths, so the built page works from any folder on any host
  base: './',
  build: {
    target: 'es2022',
    // Some hosts don't allow data: URLs, so small files stay files
    assetsInlineLimit: 0,
    // three.js alone is larger than the default limit
    chunkSizeWarningLimit: 900,
    // Minifying drops the notice that three.js's license says to keep, so it goes in a file
    license: { fileName: 'licenses.md' },
  },
  server: { watch: { ignored: ['**/assets-raw/**'] } },
  plugins: [assetTools()],
});
