import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

function resolvePublicSupabaseUrl(raw: string | undefined): string {
  const cleaned = (raw || '').trim().replace(/^['"]+|['"]+$/g, '').trim();
  if (!cleaned) {
    return 'https://aamvzagrvdsgrckorykl.supabase.co';
  }
  if (/^[a-z0-9]{15,30}$/i.test(cleaned)) {
    return `https://${cleaned.toLowerCase()}.supabase.co`;
  }
  if (/^[a-z0-9-]+\.supabase\.(co|in|net)$/i.test(cleaned)) {
    return `https://${cleaned}`;
  }
  return cleaned;
}

export default defineConfig(() => {
  const normalizedSupabaseUrl = resolvePublicSupabaseUrl(process.env.VITE_SUPABASE_URL);

  return {
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(normalizedSupabaseUrl),
    },
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
