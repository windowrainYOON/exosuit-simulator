import { defineConfig } from 'vitest/config';

// GitHub Pages serves the site under /<repo>/.
export default defineConfig({ base: '/exosuit-simulator/', test: { testTimeout: 60000, exclude: ['archive/**', 'node_modules/**', 'dist/**'] } });
