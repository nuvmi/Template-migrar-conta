import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';

/**
 * Preload das fontes da primeira tela (Manrope 400 e 800, a do logo e do título).
 * As outras fontes (Manrope 500–700, IBM Plex Mono, Lora) o navegador baixa só quando a tela usa.
 */
function preloadFonts(names: string[]): Plugin {
  return {
    name: 'nuvmi-preload-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const files = Object.keys(ctx.bundle ?? {}).filter(file => file.endsWith('.woff2') && names.some(name => file.includes(`/${name}-`)));
        return files.map(file => ({
          tag: 'link', injectTo: 'head' as const,
          attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `./${file}`, crossorigin: '' }
        }));
      }
    }
  };
}

// base './' deixa o build funcionar em qualquer pasta ou subcaminho do servidor.
export default defineConfig({
  base: './',
  plugins: [react(), preloadFonts(['manrope-400', 'manrope-800'])],
  // O hls.js (~580 KB) é um pedaço separado, baixado só quando um vídeo HLS toca; por isso o limite do aviso.
  build: { outDir: 'dist', assetsInlineLimit: 0, sourcemap: false, chunkSizeWarningLimit: 600 },
  test: { environment: 'jsdom', globals: true, setupFiles: ['./src/test/setup.ts'], css: false }
});
