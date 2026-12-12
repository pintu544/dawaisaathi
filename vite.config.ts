import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'dawaisaathi-offline',
      apply: 'build',
      generateBundle: {
        order: 'post',
        handler(_options, bundle) {
          const files = Object.keys(bundle).sort();
          const worker = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8');
          const index = bundle['index.html'];
          const version = createHash('sha256')
            .update(JSON.stringify(files))
            .update(index?.type === 'asset' ? index.source : '')
            .update(worker)
            .digest('hex')
            .slice(0, 12);

          this.emitFile({
            type: 'asset',
            fileName: 'sw.js',
            source: worker
              .replace('__CACHE_VERSION__', version)
              .replace('__PRECACHE_FILES__', JSON.stringify(files.map((file) => './' + file))),
          });
        },
      },
    },
  ],
});
