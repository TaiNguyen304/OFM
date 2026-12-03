import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { HTML_ENTRY_CONFIGS, renderDevHtmlTemplate } from './html-entries.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const distDir = path.resolve(rootDir, 'dist');
const tempEntriesDir = path.resolve(distDir, '.tmp-entries');
const tempOutDir = path.resolve(distDir, '.tmp-singlefile');

const MEDIA_DIRS = ['Mở đầu', 'KĐ', 'VCNV', 'TT', 'VĐ', 'CHP', 'TKĐ'];

function createSingleFileInlinePlugin(entryName, onHtmlBuilt) {
  return {
    name: `inline-singlefile-${entryName}`,
    enforce: 'post',
    generateBundle(_outputOptions, bundle) {
      let htmlKey = null;
      let htmlSource = null;
      const jsChunks = [];
      const cssAssets = [];
      const assetKeysToDelete = [];

      for (const [key, item] of Object.entries(bundle)) {
        if (item.type === 'asset' && key.endsWith('.html')) {
          htmlKey = key;
          htmlSource = typeof item.source === 'string'
            ? item.source
            : Buffer.from(item.source).toString('utf8');
        } else if (item.type === 'chunk' && key.endsWith('.js')) {
          jsChunks.push(item.code);
          assetKeysToDelete.push(key);
        } else if (item.type === 'asset' && key.endsWith('.css')) {
          const cssStr = typeof item.source === 'string'
            ? item.source
            : Buffer.from(item.source).toString('utf8');
          cssAssets.push(cssStr);
          assetKeysToDelete.push(key);
        }
      }

      if (!htmlKey || htmlSource === null) {
        throw new Error(`Missing HTML output for entry ${entryName}`);
      }

      let finalHtml = htmlSource;

      // Remove external modulepreload hints
      finalHtml = finalHtml.replace(
        /<link\b[^>]*rel=["']modulepreload["'][^>]*>\s*/gi,
        '',
      );

      // Inline CSS directly into <style> inside the HTML
      const combinedCss = cssAssets.join('\n').replace(/<\/style/gi, '\\3c /style');
      const styleLinkRegex = /<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi;
      if (combinedCss) {
        let styleInjected = false;
        finalHtml = finalHtml.replace(styleLinkRegex, () => {
          if (styleInjected) return '';
          styleInjected = true;
          return `<style>\n${combinedCss}\n</style>`;
        });
        if (!styleInjected) {
          finalHtml = finalHtml.replace(
            /<\/head>/i,
            () => `<style>\n${combinedCss}\n</style>\n</head>`,
          );
        }
      } else {
        finalHtml = finalHtml.replace(styleLinkRegex, '');
      }

      // Inline JS directly into <script type="module"> inside the HTML
      const combinedJs = jsChunks
        .join('\n')
        .replace(/<\/script/gi, '<\\/script');
      const moduleScriptRegex =
        /<script\b[^>]*type=["']module["'][^>]*\bsrc=["'][^"']+["'][^>]*>\s*<\/script>/gi;
      let scriptInjected = false;
      finalHtml = finalHtml.replace(moduleScriptRegex, () => {
        if (scriptInjected) return '';
        scriptInjected = true;
        return `<script type="module">\n${combinedJs}\n</script>`;
      });
      if (!scriptInjected && combinedJs) {
        finalHtml = finalHtml.replace(
          /<\/body>/i,
          () => `<script type="module">\n${combinedJs}\n</script>\n</body>`,
        );
      }

      for (const key of assetKeysToDelete) {
        delete bundle[key];
      }
      bundle[htmlKey].source = finalHtml;
      onHtmlBuilt(finalHtml);
    },
  };
}

function copyDirIfExists(src, dest) {
  if (fs.existsSync(src)) {
    fs.cpSync(src, dest, { recursive: true, force: true });
  }
}

async function run() {
  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(tempEntriesDir, { recursive: true });

  for (const entry of HTML_ENTRY_CONFIGS) {
    const entryName = entry.fileName;
    const tempEntryPath = path.resolve(tempEntriesDir, entryName);
    fs.writeFileSync(tempEntryPath, renderDevHtmlTemplate(entryName), 'utf8');

    let builtHtml = '';
    await build({
      configFile: false,
      root: rootDir,
      base: './',
      plugins: [
        react(),
        tailwindcss(),
        createSingleFileInlinePlugin(entryName, (html) => {
          builtHtml = html;
        }),
      ],
      resolve: {
        alias: {
          '@': rootDir,
        },
      },
      build: {
        outDir: tempOutDir,
        emptyOutDir: true,
        assetsInlineLimit: 100_000_000,
        cssCodeSplit: false,
        sourcemap: false,
        rollupOptions: {
          input: tempEntryPath,
          output: {
            codeSplitting: false,
          },
        },
      },
      logLevel: 'warn',
    });

    if (!builtHtml) {
      throw new Error(`Failed to capture bundled HTML for ${entryName}`);
    }

    fs.writeFileSync(path.resolve(distDir, entryName), builtHtml, 'utf8');
    fs.writeFileSync(path.resolve(rootDir, entryName), builtHtml, 'utf8');
    console.log(`Built standalone ${entryName} (${Math.round(builtHtml.length / 1024)} KB)`);
  }

  fs.rmSync(tempEntriesDir, { recursive: true, force: true });
  fs.rmSync(tempOutDir, { recursive: true, force: true });

  // Copy static assets & media into dist/ for production Node serving
  copyDirIfExists(path.resolve(rootDir, 'public'), distDir);
  copyDirIfExists(path.resolve(rootDir, 'src/assets'), path.resolve(distDir, 'src/assets'));
  for (const dirName of MEDIA_DIRS) {
    copyDirIfExists(path.resolve(rootDir, dirName), path.resolve(distDir, dirName));
  }
  const blankSrc = path.resolve(rootDir, 'Blank.ogg');
  if (fs.existsSync(blankSrc)) {
    fs.copyFileSync(blankSrc, path.resolve(distDir, 'Blank.ogg'));
  }
}

run().catch((err) => {
  console.error('Standalone build failed:', err);
  process.exit(1);
});
