import { defineConfig } from 'vitest/config';

// GitHub Pages serves the site under /<repo>/.
export default defineConfig({ base: '/exosuit-simulator/', test: { exclude: ['archive/**', 'node_modules/**', 'dist/**'] } });
