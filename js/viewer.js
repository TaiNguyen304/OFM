import './page-guard.js';
import { createSyncClient, getUrlRoomParams } from './realtime-client.js';
import { renderRoomErrorScreen } from './room-error-overlay.js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase-config.js';
import { ViewerStageController } from './viewer-stage.js';

if (typeof window !== 'undefined' && SUPABASE_URL && SUPABASE_ANON_KEY) {
  window.__OLYMPIA_SUPABASE__ = window.__OLYMPIA_SUPABASE__ || {
    url: SUPABASE_URL,
    anonKey: SUPABASE_ANON_KEY,
  };
}

const root = document.getElementById('app');
const initialRoomId = getUrlRoomParams().roomId;

let stageCtrl = null;
let stageContainer = null;

function ensureStageMounted() {
  if (stageContainer && root.firstChild === stageContainer) return;
  root.innerHTML = '';
  stageContainer = document.createElement('main');
  stageContainer.className = 'flex min-h-screen w-full flex-col bg-[#0B1120]';
  root.appendChild(stageContainer);
  stageCtrl?.destroy();
  stageCtrl = new ViewerStageController(stageContainer, { isPrimaryViewer: true });
}

ensureStageMounted();

const client = createSyncClient({
  screen: 'Viewer',
  roomId: initialRoomId,
  onState: (state) => {
    if (state.roomError === 'not-found') {
      stageCtrl?.destroy();
      stageCtrl = null;
      stageContainer = null;
      renderRoomErrorScreen(root, state.roomError, initialRoomId, 0);
      return;
    }
    ensureStageMounted();
    stageCtrl.update(state);
  },
});

window.addEventListener('beforeunload', () => {
  stageCtrl?.destroy();
  client.destroy();
});
