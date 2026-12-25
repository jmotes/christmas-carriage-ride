import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { assetTools } from './tools/devServer.js';
import { plainBuild } from './tools/plainBuild.js';

const threeLicense = readFileSync('node_modules/three/LICENSE', 'utf8').trim();

export default defineConfig({
  // Relative paths, so the built page works from any folder on any host
  base: './',
  build: {
    target: 'es2022',
    // Some hosts don't allow data: URLs, so small files stay files
    assetsInlineLimit: 0,
    // three.js alone is larger than the default limit
    chunkSizeWarningLimit: 900,
    // Minifying drops the notice that three.js's license says to keep, so it is put back on top
    rolldownOptions: { output: { postBanner: `/*!\nIncludes three.js\n\n${threeLicense}\n*/` } },
  },
  server: { watch: { ignored: ['**/assets-raw/**'] } },
  plugins: [assetTools(), plainBuild()],
});
