import { defineConfig } from 'vite';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  // 相対パスで出す。
  // GitHub Pages はリポジトリ名がそのまま階層になる
  // （https://<user>.github.io/hotline_wick/）ので、絶対パスで出すと
  // /assets/... を取りに行って 404 になる。'./' なら、
  // 直下に置いても階層の下に置いてもそのまま動く
  base: './',
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    open: true,
  },
  build: {
    target: 'es2022',
  },
});
