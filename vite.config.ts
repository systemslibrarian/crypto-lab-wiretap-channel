import { defineConfig, configDefaults } from 'vitest/config';
import pyodideAssets from 'crypto-lab-hidden-bit/vite-pyodide';
import pythonKit from 'crypto-lab-hidden-bit/vite-python-kit';

// base must match the GitHub Pages project subpath: https://<user>.github.io/crypto-lab-wiretap-channel/
export default defineConfig({
  base: '/crypto-lab-wiretap-channel/',
  plugins: [
    pyodideAssets(),
    pythonKit({ fileName: 'wiretap-channel-python-kit.zip', prefix: 'wiretap-channel-python-kit' }),
  ],
  build: {
    sourcemap: true,
    rollupOptions: {
      input: { index: 'index.html' },
      output: {
        // The shared Challenge component (Hidden Bit's experiments module) loads only with the
        // Challenge tab. In labs whose exhibits import it, it sits in the initial bundle; here no
        // exhibit does, so it gets its own deferred chunk and scripts/size-budget.mjs its own budget.
        manualChunks: (id) => (/crypto-lab-hidden-bit\/src\/experiments\/.*\.ts$/.test(id) ? 'challenge-kit' : undefined),
      },
    },
  },
  test: {
    // Colocated unit tests only; keep Playwright specs in e2e/ out of the Vitest run.
    include: ['src/**/*.test.ts'],
    exclude: [...configDefaults.exclude, 'e2e/**'],
  },
});
