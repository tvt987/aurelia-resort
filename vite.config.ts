import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:5090',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://localhost:5090',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    target: 'es2022',
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const norm = id.replace(/\\/g, '/');
          if (norm.includes('node_modules/three')) {
            return 'three';
          }
          if (norm.includes('node_modules/react') || norm.includes('node_modules/react-dom')) {
            return 'react';
          }
          if (norm.includes('node_modules/qrcode')) {
            return 'qrcode';
          }
          if (
            norm.includes('/src/graphics/') ||
            norm.includes('/src/engines/aureliaResort3dBuilder') ||
            norm.includes('/src/components/PhuQuocCove3DStage')
          ) {
            return 'graphics-aaa';
          }
          if (
            norm.includes('/src/components/VillaInventoryMatrix') ||
            norm.includes('/src/components/VillaFloorplanStudio') ||
            norm.includes('/src/components/TerraceMicroclimateLab') ||
            norm.includes('/src/components/TariffItineraryStudio') ||
            norm.includes('/src/components/VillaComparisonDrawer') ||
            norm.includes('/src/components/SuiteHoldModal') ||
            norm.includes('/src/components/YieldRevenueStudio') ||
            norm.includes('/src/components/ConciergeVaultDrawer') ||
            norm.includes('/src/components/ReservationCheckoutModal') ||
            norm.includes('/src/components/PrintFolioSheet')
          ) {
            return 'workbench-deep';
          }
          if (
            norm.includes('/src/engines/') ||
            norm.includes('/src/data/') ||
            norm.includes('/src/i18n/')
          ) {
            return 'domain';
          }
          return undefined;
        },
      },
    },
  },
});
