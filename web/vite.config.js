import { defineConfig } from 'vite';

const policy = [
  "default-src 'none'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "font-src 'self'", "img-src 'self' data:",
  "connect-src 'self' data: https://bsc-rpc.publicnode.com", "base-uri 'none'", "form-action 'none'",
].join('; ');

export default defineConfig({
  base: './',
  build: { target: 'es2022', modulePreload: false, chunkSizeWarningLimit: 10_000, assetsInlineLimit: 0 },
  optimizeDeps: { exclude: ['@anomaorg/arm-bindings'] },
  server: { fs: { allow: ['..'] } },
  plugins: [{ name: 'page-policy', apply: 'build', transformIndexHtml: (html) => html.replace('<!--policy-->', `<meta http-equiv="Content-Security-Policy" content="${policy}">`) }],
});
