import path from 'node:path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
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
