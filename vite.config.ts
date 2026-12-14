import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {readFileSync,writeFileSync} from 'node:fs';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: process.env.BASE_PATH || './',
    plugins: [react(), tailwindcss(), {
      name:'offline-study-bundle', apply:'build',
      writeBundle(options,bundle) {
        const files = Object.keys(bundle).filter(name=>/\.(js|css|woff2?|png|webp|jpg|svg)$/.test(name));
        const worker = readFileSync('public/sw.js','utf8').replaceAll('v5-dev',String(Date.now()))
          .replace('const REQUIRED = [];',`const REQUIRED = ${JSON.stringify(files)};`);
        writeFileSync(path.resolve(options.dir || 'dist','sw.js'),worker);
      }
    }],
    resolve: {
      alias: {
        '@': path.resolve('.'),
      },
    },
    define: {
      __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
