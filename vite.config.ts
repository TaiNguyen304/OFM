import fs from 'node:fs';
import path from 'node:path';
import {defineConfig, loadEnv, type Plugin} from 'vite';

function olympiaStandalonePlugin(env: Record<string, string>): Plugin {
  const supabaseConfigId = path.resolve(__dirname, 'js', 'supabase-config.js');
  let outDirPath = path.resolve(__dirname, 'dist');
  let isBuild = false;

  return {
    name: 'olympia-standalone-plugin',
    configResolved(config) {
      outDirPath = path.resolve(__dirname, config.build.outDir);
      isBuild = config.command === 'build';
    },
    load(id) {
      if (path.resolve(id.split('?')[0]) === supabaseConfigId) {
        const url = String(env.VITE_SUPABASE_URL || env.SUPABASE_URL || '').trim();
        const anonKey = String(env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY || '').trim();
        if (url && anonKey) {
          return `export const SUPABASE_URL = ${JSON.stringify(url)};\nexport const SUPABASE_ANON_KEY = ${JSON.stringify(anonKey)};\n`;
        }
      }
      return null;
    },
    closeBundle() {
      if (!isBuild) return;
      const copyDirs = [
        ['css', 'css'],
        ['js/vendor', 'js/vendor'],
        ['Mở đầu', 'Mở đầu'],
        ['KĐ', 'KĐ'],
        ['VCNV', 'VCNV'],
        ['TT', 'TT'],
        ['VĐ', 'VĐ'],
        ['CHP', 'CHP'],
        ['TKĐ', 'TKĐ'],
      ];
      for (const [srcRel, destRel] of copyDirs) {
        const src = path.resolve(__dirname, srcRel);
        const dest = path.resolve(outDirPath, destRel);
        if (fs.existsSync(src)) {
          fs.cpSync(src, dest, {recursive: true, force: true});
        }
      }
      for (const file of ['Blank.ogg', '.nojekyll']) {
        const src = path.resolve(__dirname, file);
        const dest = path.resolve(outDirPath, file);
        if (fs.existsSync(src)) {
          fs.copyFileSync(src, dest);
        }
      }
    },
  };
}

export default defineConfig(({mode}) => {
  const env = {...process.env, ...loadEnv(mode, __dirname, '')} as Record<string, string>;
  return {
    base: './',
    plugins: [olympiaStandalonePlugin(env)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        input: {
          main: path.resolve(__dirname, 'index.html'),
          controller: path.resolve(__dirname, 'Controller.html'),
          host: path.resolve(__dirname, 'Host.html'),
          monitor: path.resolve(__dirname, 'Monitor.html'),
          player1: path.resolve(__dirname, 'Player1.html'),
          player2: path.resolve(__dirname, 'Player2.html'),
          player3: path.resolve(__dirname, 'Player3.html'),
          player4: path.resolve(__dirname, 'Player4.html'),
          player5: path.resolve(__dirname, 'Player5.html'),
          viewer: path.resolve(__dirname, 'Viewer.html'),
        },
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

