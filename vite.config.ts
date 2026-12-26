import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {readFileSync,writeFileSync} from 'node:fs';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: process.env.BASE_PATH || './',
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: { groups: [
            {name:'supabase',test:/node_modules[\\/]@supabase[\\/]/},
            {name:'react-runtime',test:/node_modules[\\/](react|react-dom|scheduler)[\\/]/},
            {name:'motion',test:/node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/},
          ] },
        },
      },
    },
    plugins: [react(), tailwindcss(), {
      name:'offline-study-bundle', apply:'build',
      writeBundle(options,bundle) {
        const files = Object.keys(bundle).filter(name=>!/-motion-.*\.webp$/.test(name) && /\.(js|css|png|webp|svg)$/.test(name)
          || /(?:vazirmatn-(?:arabic|latin)|jetbrains-mono-latin)-\d+.*\.woff2$/.test(name));
        const artwork = Object.keys(bundle).filter(name=>name.endsWith('.jpg'));
        // Use the optional precache so a failed audio download never blocks an app update.
        artwork.push(...['rain','stream','birds','wind'].map(id => `focus/${id}.mp3?v=2`));
        const worker = readFileSync('public/sw.js','utf8').replaceAll('v5-dev',String(Date.now()))
          .replace('const REQUIRED = [];',`const REQUIRED = ${JSON.stringify(files)};`)
          .replace('const ARTWORK = [];',`const ARTWORK = ${JSON.stringify(artwork)};`);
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
