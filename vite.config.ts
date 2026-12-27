import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Loại bỏ các file ort-wasm-*.wasm (>25 MiB) khỏi dist/assets
 * vì runtime đã trỏ ort.env.wasm.wasmPaths sang jsDelivr CDN,
 * giúp tương thích 100% với giới hạn 25 MiB/file của Cloudflare Pages.
 */
function stripOversizedOnnxWasm(): Plugin {
  return {
    name: 'strip-oversized-onnx-wasm',
    generateBundle(_, bundle) {
      for (const fileName of Object.keys(bundle)) {
        if (fileName.includes('ort-wasm') && fileName.endsWith('.wasm')) {
          delete bundle[fileName];
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), stripOversizedOnnxWasm()],
  server: {
    port: 5173,
    open: false,
  },
});
