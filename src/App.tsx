import { useEffect, useState } from 'react';
import { ExternalLink, Radio, Sliders } from 'lucide-react';
import { createSyncClient, getUrlRoomParams } from './realtime-client';
import type { SyncState } from './realtime-client';
import {
  DEFAULT_VIEW,
  DISPLAY_SCREENS,
  buildScreenUrl,
  createEmptyKhoiDongState,
  createEmptyMonitorData,
  createEmptyRoundControl,
  createEmptyShowData,
  createEmptyTangTocState,
  createEmptyVcnvState,
  createEmptyVeDichState,
  createEmptyChpState,
  getViewLabel,
} from './shared/views';

export default function App() {
  const [initialRoomId] = useState<string | null>(() => getUrlRoomParams().roomId);
  const [syncState, setSyncState] = useState<SyncState>({
    roomId: initialRoomId,
    roomError: null,
    view: DEFAULT_VIEW,
    showData: createEmptyShowData(),
    monitorData: createEmptyMonitorData(),
    roundControl: createEmptyRoundControl(),
    khoiDongState: createEmptyKhoiDongState(),
    khoiDongSyncedAtPerf: performance.now(),
    vcnvState: createEmptyVcnvState(),
    vcnvSyncedAtPerf: performance.now(),
    tangTocState: createEmptyTangTocState(),
    tangTocSyncedAtPerf: performance.now(),
    veDichState: createEmptyVeDichState(),
    veDichSyncedAtPerf: performance.now(),
    chpState: createEmptyChpState(),
    chpSyncedAtPerf: performance.now(),
    updatedAt: 0,
    connectedScreens: {},
    connected: false,
  });

  useEffect(() => {
    const client = createSyncClient({
      screen: 'Portal',
      roomId: initialRoomId,
      onState: (next) => {
        setSyncState({ ...next });
      },
    });
    return () => client.destroy();
  }, [initialRoomId]);

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100">
      <header className="border-b border-slate-800 bg-[#0F172A]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="./"
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            Olympia Show Control
          </a>

          <div className="flex items-center gap-4">
            <span className="hidden sm:inline-flex items-center gap-2 text-xs text-slate-400 whitespace-nowrap">
              <Radio
                className={`h-3.5 w-3.5 ${
                  syncState.connected ? 'text-emerald-400' : 'text-amber-400'
                }`}
              />
              <span>View hiện tại: {getViewLabel(syncState.view)}</span>
            </span>

            <a
              href={buildScreenUrl('Controller.html', initialRoomId)}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
            >
              <Sliders className="h-3.5 w-3.5" />
              <span>Mở Controller</span>
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-10 space-y-8">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-white">
            Danh sách các trang màn hình
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            Mở Controller để chuyển đổi View, và mở các màn hình hiển thị ở tab
            riêng để kiểm tra đồng bộ thời gian thực.
          </p>
        </div>

        <section className="rounded-xl border border-slate-800 bg-[#111827] p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="font-mono-tabular text-xs text-blue-400">
                Controller.html
              </div>
              <h2 className="mt-1 font-display text-xl font-semibold text-white">
                Trang điều khiển trung tâm
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Chứa 8 nút chuyển View: Trống, Danh sách người chơi, Khởi động,
                Vượt chướng ngại vật, Tăng tốc, Về đích, Câu hỏi phụ, Bảng điểm.
              </p>
            </div>
            <a
              href={buildScreenUrl('Controller.html', initialRoomId)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0"
            >
              <span>Mở Controller.html</span>
              <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </section>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {DISPLAY_SCREENS.map((screen) => {
            const count = syncState.connectedScreens[screen.id] || 0;
            return (
              <a
                key={screen.id}
                href={buildScreenUrl(screen.file, initialRoomId)}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col justify-between rounded-xl border border-slate-800 bg-[#111827] p-5 transition-colors hover:border-slate-700 hover:bg-slate-800/60"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tabular text-xs text-slate-400">
                      {screen.file.replace(/^\.?\//, '')}
                    </span>
                    <ExternalLink className="h-3.5 w-3.5 text-slate-500 group-hover:text-slate-300" />
                  </div>
                  <div className="mt-2 font-display text-lg font-semibold text-white">
                    {screen.label}
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    {screen.role}
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-800/80 text-xs">
                  <span
                    className={
                      count > 0 ? 'text-emerald-400' : 'text-slate-500'
                    }
                  >
                    {count > 0 ? `Đang kết nối (${count})` : 'Chưa mở'}
                  </span>
                </div>
              </a>
            );
          })}
        </section>
      </main>
    </div>
  );
}
