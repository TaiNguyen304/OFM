import './page-guard.js';
import { svgIcon } from './icons.js';
import { createSyncClient, getUrlRoomParams } from './realtime-client.js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase-config.js';
import { DISPLAY_SCREENS, buildScreenUrl, escapeHtml, getViewLabel } from './views.js';

if (typeof window !== 'undefined' && SUPABASE_URL && SUPABASE_ANON_KEY) {
  window.__OLYMPIA_SUPABASE__ = window.__OLYMPIA_SUPABASE__ || {
    url: SUPABASE_URL,
    anonKey: SUPABASE_ANON_KEY,
  };
}

const root = document.getElementById('app');
const initialRoomId = getUrlRoomParams().roomId;

function buildPortalLayout() {
  root.innerHTML = `
    <div class="min-h-screen bg-[#0B1120] text-slate-100">
      <header class="border-b border-slate-800 bg-[#0F172A]">
        <div class="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <a href="./" class="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            Olympia Show Control
          </a>
          <div class="flex items-center gap-4">
            <span class="hidden sm:inline-flex items-center gap-2 text-xs text-slate-400 whitespace-nowrap">
              <span id="portal-radio-icon">${svgIcon('radio', 'h-3.5 w-3.5 text-amber-400')}</span>
              <span id="portal-current-view">View hiện tại: Trống</span>
            </span>
            <a
              href="${escapeHtml(buildScreenUrl('Controller.html', initialRoomId))}"
              class="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
            >
              ${svgIcon('sliders', 'h-3.5 w-3.5')}
              <span>Mở Controller</span>
            </a>
          </div>
        </div>
      </header>

      <main class="mx-auto max-w-6xl px-6 py-10 space-y-8">
        <div>
          <h1 class="font-display text-3xl font-bold tracking-tight text-white">
            Danh sách các trang màn hình
          </h1>
          <p class="mt-2 text-sm text-slate-400">
            Mở Controller để chuyển đổi View, và mở các màn hình hiển thị ở tab
            riêng để kiểm tra đồng bộ thời gian thực.
          </p>
        </div>

        <section class="rounded-xl border border-slate-800 bg-[#111827] p-6">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div class="font-mono-tabular text-xs text-blue-400">Controller.html</div>
              <h2 class="mt-1 font-display text-xl font-semibold text-white">
                Trang điều khiển trung tâm
              </h2>
              <p class="mt-1 text-sm text-slate-400">
                Chứa 8 nút chuyển View: Trống, Danh sách người chơi, Khởi động,
                Vượt chướng ngại vật, Tăng tốc, Về đích, Câu hỏi phụ, Bảng điểm.
              </p>
            </div>
            <a
              href="${escapeHtml(buildScreenUrl('Controller.html', initialRoomId))}"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
            >
              <span>Mở Controller.html</span>
              ${svgIcon('external-link', 'h-4 w-4')}
            </a>
          </div>
        </section>

        <section id="portal-screens-grid" class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          ${DISPLAY_SCREENS.map(
            (screen) => `
              <a
                href="${escapeHtml(buildScreenUrl(screen.file, initialRoomId))}"
                target="_blank"
                rel="noopener noreferrer"
                class="group flex flex-col justify-between rounded-xl border border-slate-800 bg-[#111827] p-5 transition-colors hover:border-slate-700 hover:bg-slate-800/60"
              >
                <div>
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-mono-tabular text-xs text-slate-400">${escapeHtml(screen.file.replace(/^\.?\//, ''))}</span>
                    ${svgIcon('external-link', 'h-3.5 w-3.5 text-slate-500 group-hover:text-slate-300')}
                  </div>
                  <div class="mt-2 font-display text-lg font-semibold text-white">${escapeHtml(screen.label)}</div>
                  <div class="mt-1 text-xs text-slate-400">${escapeHtml(screen.role)}</div>
                </div>
                <div class="mt-4 pt-3 border-t border-slate-800/80 text-xs">
                  <span data-screen-status="${escapeHtml(screen.id)}" class="text-slate-500">Chưa mở</span>
                </div>
              </a>
            `,
          ).join('')}
        </section>
      </main>
    </div>
  `;
}

buildPortalLayout();

const client = createSyncClient({
  screen: 'Portal',
  roomId: initialRoomId,
  onState: (state) => {
    const radioEl = document.getElementById('portal-radio-icon');
    if (radioEl) {
      radioEl.innerHTML = svgIcon(
        'radio',
        `h-3.5 w-3.5 ${state.connected ? 'text-emerald-400' : 'text-amber-400'}`,
      );
    }
    const viewEl = document.getElementById('portal-current-view');
    if (viewEl) {
      viewEl.textContent = `View hiện tại: ${getViewLabel(state.view)}`;
    }
    for (const screen of DISPLAY_SCREENS) {
      const count = state.connectedScreens?.[screen.id] || 0;
      const el = document.querySelector(`[data-screen-status="${screen.id}"]`);
      if (el) {
        el.className = count > 0 ? 'text-emerald-400' : 'text-slate-500';
        el.textContent = count > 0 ? `Đang kết nối (${count})` : 'Chưa mở';
      }
    }
  },
});

window.addEventListener('beforeunload', () => client.destroy());
