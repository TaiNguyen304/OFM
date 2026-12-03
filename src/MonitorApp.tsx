import { useEffect, useState } from 'react';
import { createSyncClient, getUrlRoomParams } from './realtime-client';
import type { SyncState } from './realtime-client';
import {
  DEFAULT_VIEW,
  MONITOR_VIEWS,
  createEmptyKhoiDongState,
  createEmptyMonitorData,
  createEmptyRoundControl,
  createEmptyShowData,
  createEmptyTangTocState,
  createEmptyVcnvState,
  createEmptyVeDichState,
  createEmptyChpState,
} from './shared/views';
import type {
  AnswerEntry,
  AnswerRoundKey,
  BuzzEntry,
  BuzzRoundKey,
  MonitorViewId,
} from './shared/views';

const MONITOR_BUTTON_THEMES: Record<
  MonitorViewId,
  { bg: string; text: string; activeBorder: string }
> = {
  'bell-round-1': { bg: '#991B1B', text: '#FFFFFF', activeBorder: '#FCA5A5' },
  'answer-bell-round-2': { bg: '#1E40AF', text: '#FFFFFF', activeBorder: '#93C5FD' },
  'answer-round-3': { bg: '#166534', text: '#FFFFFF', activeBorder: '#86EFAC' },
  'answer-bell-round-4': { bg: '#86198F', text: '#FFFFFF', activeBorder: '#F0ABFC' },
  'bell-chp': { bg: '#0F766E', text: '#FFFFFF', activeBorder: '#5EEAD4' },
};

function formatTimeMs(ms: number): string {
  return `${(ms / 1000).toFixed(3)}s`;
}

function getPlayerDisplayName(
  players: [string, string, string, string, string],
  index: number,
  fallbackName?: string,
): string {
  const configured = players[index]?.trim();
  if (configured) return configured;
  if (fallbackName?.trim()) return fallbackName.trim();
  return `Người chơi ${index + 1}`;
}

export default function MonitorApp() {
  const [initialRoomId] = useState<string | null>(() => getUrlRoomParams().roomId);
  const [activeView, setActiveView] = useState<MonitorViewId>('bell-round-1');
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
      screen: 'Monitor',
      roomId: initialRoomId,
      onState: (next) => {
        // Monitor operates independently and never auto-switches view from Controller
        setSyncState({ ...next });
      },
    });
    return () => client.destroy();
  }, [initialRoomId]);

  const { showData, monitorData } = syncState;
  const playerCount = showData.hasPlayer5 ? 5 : 4;
  const playerIndices = Array.from({ length: playerCount }, (_, i) => i);

  const renderBuzzTable = (round: BuzzRoundKey, title: string) => {
    const sortedBuzzes: BuzzEntry[] = [...monitorData.buzzes[round]].sort(
      (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
    );

    return (
      <section className="rounded-xl border border-slate-800 bg-[#111827] p-5">
        <h2 className="font-display text-lg text-white">{title}</h2>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse border border-slate-800 text-left text-sm">
            <thead>
              <tr className="bg-[#0B1120] text-xs text-slate-400">
                <th className="w-20 border border-slate-800 px-4 py-2.5">STT</th>
                <th className="border border-slate-800 px-4 py-2.5">Tên người bấm chuông</th>
                <th className="border border-slate-800 px-4 py-2.5 text-right">Thời gian bấm chuông</th>
              </tr>
            </thead>
            <tbody>
              {sortedBuzzes.map((entry, idx) => (
                <tr key={`${entry.playerIndex}-${entry.timestamp}`}>
                  <td className="border border-slate-800 px-4 py-3 font-mono-tabular text-blue-400">
                    {idx + 1}
                  </td>
                  <td className="border border-slate-800 px-4 py-3 text-slate-100">
                    {getPlayerDisplayName(
                      showData.players,
                      entry.playerIndex,
                      entry.playerName,
                    )}
                  </td>
                  <td className="border border-slate-800 px-4 py-3 text-right font-mono-tabular text-emerald-400">
                    {formatTimeMs(entry.timeMs)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  };

  const renderAnswerTable = (
    round: AnswerRoundKey,
    title: string,
    sortByTime: boolean,
  ) => {
    const rawAnswers = monitorData.answers[round];
    const rows: Array<{
      playerIndex: number;
      playerName: string;
      entry: AnswerEntry | undefined;
    }> = playerIndices.map((idx) => {
      const entry = rawAnswers.find((a) => a.playerIndex === idx);
      return {
        playerIndex: idx,
        playerName: getPlayerDisplayName(
          showData.players,
          idx,
          entry?.playerName,
        ),
        entry,
      };
    });

    if (sortByTime) {
      rows.sort((a, b) => {
        if (a.entry && b.entry) {
          return (
            a.entry.timeMs - b.entry.timeMs ||
            a.entry.timestamp - b.entry.timestamp
          );
        }
        if (a.entry && !b.entry) return -1;
        if (!a.entry && b.entry) return 1;
        return a.playerIndex - b.playerIndex;
      });
    }

    return (
      <section className="rounded-xl border border-slate-800 bg-[#111827] p-5">
        <h2 className="font-display text-lg text-white">{title}</h2>

        <div className="mt-4 overflow-x-auto">
          <table
            data-player-slots={playerCount}
            className="w-full border-collapse border border-slate-800 text-left text-sm"
          >
            <thead>
              <tr className="bg-[#0B1120] text-xs text-slate-400">
                <th className="border border-slate-800 px-4 py-2.5">Tên người chơi</th>
                <th className="border border-slate-800 px-4 py-2.5">Đáp án</th>
                <th className="border border-slate-800 px-4 py-2.5 text-right">Thời gian</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.playerIndex}>
                  <td className="border border-slate-800 px-4 py-3 text-slate-100 whitespace-nowrap">
                    {row.playerName}
                  </td>
                  <td className="border border-slate-800 px-4 py-3 text-blue-300">
                    {row.entry !== undefined ? row.entry.answer.toUpperCase() : '—'}
                  </td>
                  <td className="border border-slate-800 px-4 py-3 text-right font-mono-tabular text-emerald-400 whitespace-nowrap">
                    {row.entry ? formatTimeMs(row.entry.timeMs) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  };

  if (syncState.roomError === 'not-found') {
    return (
      <main className="flex min-h-screen w-full items-center justify-center bg-[#0B1120] p-6 text-slate-100">
        <div className="w-full max-w-md rounded-xl border border-red-800/70 bg-[#111827] p-6 text-center shadow-2xl">
          <h1 className="font-display text-xl text-white">Không tìm thấy phòng</h1>
          <p className="mt-2 text-sm text-slate-300">
            Mã phòng {initialRoomId || 'không hợp lệ'} không tồn tại hoặc đã kết thúc.
          </p>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100">
      <header className="border-b border-slate-800 bg-[#0F172A]">
        <div className="mx-auto max-w-[1440px] overflow-x-auto px-4 py-2.5">
          <div
            role="group"
            aria-label="Chọn View Monitor"
            className="mx-auto flex w-max items-center justify-center gap-1.5"
          >
            {MONITOR_VIEWS.map((view) => {
              const isActive = activeView === view.id;
              const btnTheme = MONITOR_BUTTON_THEMES[view.id];
              return (
                <button
                  key={view.id}
                  type="button"
                  onClick={() => setActiveView(view.id)}
                  aria-pressed={isActive}
                  style={{
                    backgroundColor: btnTheme.bg,
                    color: btnTheme.text,
                    borderColor: isActive ? btnTheme.activeBorder : '#1E293B',
                  }}
                  className={`min-h-[40px] shrink-0 whitespace-nowrap rounded-md border-2 px-3.5 py-2 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    isActive ? 'ring-2 ring-white/50' : 'opacity-85'
                  }`}
                >
                  {view.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] p-6">
        {activeView === 'bell-round-1' && (
          <div className="mx-auto max-w-4xl">
            {renderBuzzTable('round1', 'Bảng chuông vòng 1')}
          </div>
        )}

        {activeView === 'answer-bell-round-2' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {renderAnswerTable('round2', 'Bảng đáp án vòng 2', false)}
            {renderBuzzTable('round2', 'Bảng chuông vòng 2')}
          </div>
        )}

        {activeView === 'answer-round-3' && (
          <div className="mx-auto max-w-4xl">
            {renderAnswerTable('round3', 'Bảng đáp án vòng 3', true)}
          </div>
        )}

        {activeView === 'answer-bell-round-4' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {renderAnswerTable('round4', 'Bảng đáp án vòng 4', false)}
            {renderBuzzTable('round4', 'Bảng chuông vòng 4')}
          </div>
        )}

        {activeView === 'bell-chp' && (
          <div className="mx-auto max-w-4xl">
            {renderBuzzTable('chp', 'Bảng chuông CHP')}
          </div>
        )}
      </main>
    </div>
  );
}
