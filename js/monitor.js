import './page-guard.js';
import { createSyncClient, getUrlRoomParams } from './realtime-client.js';
import { renderRoomErrorScreen } from './room-error-overlay.js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase-config.js';
import { MONITOR_VIEWS, escapeHtml } from './views.js';

if (typeof window !== 'undefined' && SUPABASE_URL && SUPABASE_ANON_KEY) {
  window.__OLYMPIA_SUPABASE__ = window.__OLYMPIA_SUPABASE__ || {
    url: SUPABASE_URL,
    anonKey: SUPABASE_ANON_KEY,
  };
}

const MONITOR_BUTTON_THEMES = {
  'bell-round-1': { bg: '#991B1B', text: '#FFFFFF', activeBorder: '#FCA5A5' },
  'answer-bell-round-2': { bg: '#1E40AF', text: '#FFFFFF', activeBorder: '#93C5FD' },
  'answer-round-3': { bg: '#166534', text: '#FFFFFF', activeBorder: '#86EFAC' },
  'answer-bell-round-4': { bg: '#86198F', text: '#FFFFFF', activeBorder: '#F0ABFC' },
  'bell-chp': { bg: '#0F766E', text: '#FFFFFF', activeBorder: '#5EEAD4' },
};

function formatTimeMs(ms) {
  return `${(ms / 1000).toFixed(3)}s`;
}

function getPlayerDisplayName(players, index, fallbackName) {
  const configured = players[index]?.trim();
  if (configured) return configured;
  if (fallbackName?.trim()) return fallbackName.trim();
  return `Người chơi ${index + 1}`;
}

const root = document.getElementById('app');
const initialRoomId = getUrlRoomParams().roomId;
let activeView = 'bell-round-1';
let latestState = null;

function renderBuzzTableHtml(round, title, showData, monitorData) {
  const sorted = [...(monitorData.buzzes[round] ?? [])].sort(
    (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
  );
  return `
    <section class="rounded-xl border border-slate-800 bg-[#111827] p-5">
      <h2 class="font-display text-lg text-white">${escapeHtml(title)}</h2>
      <div class="mt-4 overflow-x-auto">
        <table class="w-full border-collapse border border-slate-800 text-left text-sm">
          <thead>
            <tr class="bg-[#0B1120] text-xs text-slate-400">
              <th class="w-20 border border-slate-800 px-4 py-2.5">STT</th>
              <th class="border border-slate-800 px-4 py-2.5">Tên người bấm chuông</th>
              <th class="border border-slate-800 px-4 py-2.5 text-right">Thời gian bấm chuông</th>
            </tr>
          </thead>
          <tbody>
            ${sorted
              .map(
                (entry, idx) => `
                  <tr>
                    <td class="border border-slate-800 px-4 py-3 font-mono-tabular text-blue-400">${idx + 1}</td>
                    <td class="border border-slate-800 px-4 py-3 text-slate-100">${escapeHtml(
                      getPlayerDisplayName(showData.players, entry.playerIndex, entry.playerName),
                    )}</td>
                    <td class="border border-slate-800 px-4 py-3 text-right font-mono-tabular text-emerald-400">${escapeHtml(
                      formatTimeMs(entry.timeMs),
                    )}</td>
                  </tr>
                `,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderAnswerTableHtml(round, title, sortByTime, showData, monitorData, playerIndices) {
  const rawAnswers = monitorData.answers[round] ?? [];
  const rows = playerIndices.map((idx) => {
    const entry = rawAnswers.find((a) => a.playerIndex === idx);
    return {
      playerIndex: idx,
      playerName: getPlayerDisplayName(showData.players, idx, entry?.playerName),
      entry,
    };
  });

  if (sortByTime) {
    rows.sort((a, b) => {
      if (a.entry && b.entry) {
        return a.entry.timeMs - b.entry.timeMs || a.entry.timestamp - b.entry.timestamp;
      }
      if (a.entry && !b.entry) return -1;
      if (!a.entry && b.entry) return 1;
      return a.playerIndex - b.playerIndex;
    });
  }

  return `
    <section class="rounded-xl border border-slate-800 bg-[#111827] p-5">
      <h2 class="font-display text-lg text-white">${escapeHtml(title)}</h2>
      <div class="mt-4 overflow-x-auto">
        <table data-player-slots="${playerIndices.length}" class="w-full border-collapse border border-slate-800 text-left text-sm">
          <thead>
            <tr class="bg-[#0B1120] text-xs text-slate-400">
              <th class="border border-slate-800 px-4 py-2.5">Tên người chơi</th>
              <th class="border border-slate-800 px-4 py-2.5">Đáp án</th>
              <th class="border border-slate-800 px-4 py-2.5 text-right">Thời gian</th>
            </tr>
          </thead>
          <tbody>
            ${rows
              .map(
                (row) => `
                  <tr>
                    <td class="border border-slate-800 px-4 py-3 text-slate-100 whitespace-nowrap">${escapeHtml(
                      row.playerName,
                    )}</td>
                    <td class="border border-slate-800 px-4 py-3 text-blue-300">${escapeHtml(
                      row.entry !== undefined ? String(row.entry.answer || '').toUpperCase() : '—',
                    )}</td>
                    <td class="border border-slate-800 px-4 py-3 text-right font-mono-tabular text-emerald-400 whitespace-nowrap">${
                      row.entry ? escapeHtml(formatTimeMs(row.entry.timeMs)) : '—'
                    }</td>
                  </tr>
                `,
              )
              .join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function render() {
  if (!latestState) return;
  if (latestState.roomError === 'not-found') {
    renderRoomErrorScreen(root, latestState.roomError, initialRoomId, 0);
    return;
  }

  const { showData, monitorData } = latestState;
  const playerCount = showData.hasPlayer5 ? 5 : 4;
  const playerIndices = Array.from({ length: playerCount }, (_, i) => i);

  const navHtml = MONITOR_VIEWS.map((view) => {
    const isActive = activeView === view.id;
    const btnTheme = MONITOR_BUTTON_THEMES[view.id];
    return `
      <button
        type="button"
        data-monitor-view="${view.id}"
        aria-pressed="${isActive}"
        style="background-color:${btnTheme.bg};color:${btnTheme.text};border-color:${
          isActive ? btnTheme.activeBorder : '#1E293B'
        };"
        class="min-h-[40px] shrink-0 whitespace-nowrap rounded-md border-2 px-3.5 py-2 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          isActive ? 'ring-2 ring-white/50' : 'opacity-85'
        }"
      >
        ${escapeHtml(view.label)}
      </button>
    `;
  }).join('');

  let bodyHtml = '';
  if (activeView === 'bell-round-1') {
    bodyHtml = `<div class="mx-auto max-w-4xl">${renderBuzzTableHtml('round1', 'Bảng chuông vòng 1', showData, monitorData)}</div>`;
  } else if (activeView === 'answer-bell-round-2') {
    bodyHtml = `
      <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
        ${renderAnswerTableHtml('round2', 'Bảng đáp án vòng 2', false, showData, monitorData, playerIndices)}
        ${renderBuzzTableHtml('round2', 'Bảng chuông vòng 2', showData, monitorData)}
      </div>
    `;
  } else if (activeView === 'answer-round-3') {
    bodyHtml = `<div class="mx-auto max-w-4xl">${renderAnswerTableHtml('round3', 'Bảng đáp án vòng 3', true, showData, monitorData, playerIndices)}</div>`;
  } else if (activeView === 'answer-bell-round-4') {
    bodyHtml = `
      <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
        ${renderAnswerTableHtml('round4', 'Bảng đáp án vòng 4', false, showData, monitorData, playerIndices)}
        ${renderBuzzTableHtml('round4', 'Bảng chuông vòng 4', showData, monitorData)}
      </div>
    `;
  } else if (activeView === 'bell-chp') {
    bodyHtml = `<div class="mx-auto max-w-4xl">${renderBuzzTableHtml('chp', 'Bảng chuông CHP', showData, monitorData)}</div>`;
  }

  root.innerHTML = `
    <div class="min-h-screen bg-[#0B1120] text-slate-100">
      <header class="border-b border-slate-800 bg-[#0F172A]">
        <div class="mx-auto max-w-[1440px] overflow-x-auto px-4 py-2.5">
          <div role="group" aria-label="Chọn View Monitor" class="mx-auto flex w-max items-center justify-center gap-1.5">
            ${navHtml}
          </div>
        </div>
      </header>
      <main class="mx-auto max-w-[1440px] p-6">${bodyHtml}</main>
    </div>
  `;
}

root.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-monitor-view]');
  if (!btn) return;
  activeView = btn.dataset.monitorView;
  render();
});

const client = createSyncClient({
  screen: 'Monitor',
  roomId: initialRoomId,
  onState: (state) => {
    latestState = state;
    render();
  },
});

window.addEventListener('beforeunload', () => client.destroy());
