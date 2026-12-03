import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import TangTocMediaView from './components/TangTocMediaView';
import { useCountdownMs } from './hooks/useCountdownMs';
import {
  createRoomOnServer,
  createSyncClient,
  getUrlRoomParams,
} from './realtime-client';
import type { SyncClient, SyncState } from './realtime-client';
import { parseQuestionExcel } from './excel-parser';
import {
  CHP_AUDIO,
  CHP_TIMER_MS,
  DEFAULT_VIEW,
  DISPLAY_SCREENS,
  KHOI_DONG_AUDIO,
  KHOI_DONG_MAX_QUESTIONS,
  OPENING_AUDIO,
  PLAYER_GRADIENT_THEMES,
  TANG_TOC_SUB_VIEWS,
  TKD_AUDIO,
  TT_AUDIO,
  VCNV_AUDIO,
  VCNV_ROW_COUNT,
  VCNV_SUB_VIEWS,
  VD_AUDIO,
  VE_DICH_BOARD_CELL_COUNT,
  VE_DICH_SUB_VIEWS,
  VIEWS,
  buildScreenUrl,
  createEmptyChpState,
  createEmptyKhoiDongState,
  createEmptyMonitorData,
  createEmptyRoundControl,
  createEmptyShowData,
  createEmptyTangTocState,
  createEmptyVcnvState,
  createEmptyVeDichState,
  getContrastTextForColors,
  getKhoiDongQuestions,
  getPlayerIndexFromScreen,
  getTangTocTimerAudio,
  getVeDichBoardAudio,
  getVeDichPointTheme,
  getVeDichQuestionAudio,
  getViewLabel,
  getViewRounds,
} from './shared/views';
import type {
  QuestionBank,
  RoomInfo,
  TangTocDurationSec,
  VeDichBoardMusic,
  VeDichClockDurationSec,
  VeDichQuestionMusic,
  ViewId,
} from './shared/views';

type PopupType =
  | 'roomInfo'
  | 'matchName'
  | 'excel'
  | 'players'
  | 'scores'
  | 'vcnvLockPlayers'
  | 'vdLockBuzzPlayers'
  | 'chpLockBuzzPlayers'
  | null;

export default function ControllerApp() {
  const clientRef = useRef<SyncClient | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(
    () => getUrlRoomParams().roomId,
  );
  const [createdRoomInfo, setCreatedRoomInfo] = useState<RoomInfo | null>(null);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [createRoomError, setCreateRoomError] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<SyncState>({
    roomId: getUrlRoomParams().roomId,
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

  const [activePopup, setActivePopup] = useState<PopupType>(null);
  const [commonSelectedPlayer, setCommonSelectedPlayer] = useState<number | null>(
    null,
  );
  const [vcnvTargetRow, setVcnvTargetRow] = useState<number>(0);
  const [ttDraftDuration, setTtDraftDuration] = useState<TangTocDurationSec>(30);
  const [vdDraftLockedBuzz, setVdDraftLockedBuzz] = useState<
    [boolean, boolean, boolean, boolean, boolean]
  >([false, false, false, false, false]);
  const [chpDraftLockedBuzz, setChpDraftLockedBuzz] = useState<
    [boolean, boolean, boolean, boolean, boolean]
  >([false, false, false, false, false]);

  // Popup 1: Nhập tên trận
  const [draftMatchName, setDraftMatchName] = useState('');

  // Popup 2: Nhập đề Excel
  const [draftQuestionBank, setDraftQuestionBank] = useState<QuestionBank | null>(null);
  const [excelError, setExcelError] = useState('');
  const [isParsingExcel, setIsParsingExcel] = useState(false);

  // Popup 3: Nhập tên 5 người chơi
  const [draftPlayers, setDraftPlayers] = useState<[string, string, string, string, string]>([
    '',
    '',
    '',
    '',
    '',
  ]);
  const [draftHasPlayer5, setDraftHasPlayer5] = useState(false);

  // Popup 4: Set điểm thủ công
  const [draftScores, setDraftScores] = useState<[number, number, number, number, number]>([
    0,
    0,
    0,
    0,
    0,
  ]);
  const [scoreInputs, setScoreInputs] = useState<[string, string, string, string, string]>([
    '',
    '',
    '',
    '',
    '',
  ]);

  useEffect(() => {
    const client = createSyncClient({
      screen: 'Controller',
      roomId: activeRoomId,
      onState: (next) => {
        setSyncState({ ...next });
      },
    });
    clientRef.current = client;

    return () => {
      client.destroy();
      clientRef.current = null;
    };
  }, [activeRoomId]);

  const handleCreateRoom = async () => {
    if (isCreatingRoom) return;
    setCreateRoomError('');
    setIsCreatingRoom(true);
    try {
      const info = await createRoomOnServer();
      setCreatedRoomInfo(info);
      setActiveRoomId(info.roomId);
      setCopiedKey(null);
      if (typeof window !== 'undefined') {
        const nextUrl = `${window.location.pathname}?roomid=${encodeURIComponent(info.roomId)}`;
        window.history.replaceState({}, '', nextUrl);
      }
      setActivePopup('roomInfo');
    } catch (err) {
      setCreateRoomError(
        err instanceof Error ? err.message : 'Không thể tạo phòng mới.',
      );
    } finally {
      setIsCreatingRoom(false);
    }
  };

  const handleCopyText = async (key: string, text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopiedKey(key);
        window.setTimeout(() => {
          setCopiedKey((prev) => (prev === key ? null : prev));
        }, 1500);
      }
    } catch {
      // Clipboard write may be denied in restricted contexts
    }
  };

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent): void {
      if (e.key === 'Escape' && activePopup !== null) {
        setActivePopup(null);
        return;
      }
      if (activePopup !== null) return;
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      const num = Number(e.key);
      if (num >= 1 && num <= VIEWS.length) {
        const targetView = VIEWS[num - 1];
        if (targetView) {
          void clientRef.current?.setView(targetView.id);
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePopup]);

  const handleSelectView = (viewId: ViewId) => {
    void clientRef.current?.setView(viewId);
  };

  const openMatchNamePopup = () => {
    setDraftMatchName(syncState.showData.matchName);
    setActivePopup('matchName');
  };

  const openExcelPopup = () => {
    setDraftQuestionBank(syncState.showData.questionBank);
    setExcelError('');
    setIsParsingExcel(false);
    setActivePopup('excel');
  };

  const openPlayersPopup = () => {
    setDraftPlayers([...syncState.showData.players] as [string, string, string, string, string]);
    setDraftHasPlayer5(syncState.showData.hasPlayer5);
    setActivePopup('players');
  };

  const openScoresPopup = () => {
    setDraftScores([...syncState.showData.scores] as [number, number, number, number, number]);
    setScoreInputs(['', '', '', '', '']);
    setActivePopup('scores');
  };

  const handleSaveMatchName = async () => {
    await clientRef.current?.updateShowData({ matchName: draftMatchName.trim() });
    setActivePopup(null);
  };

  const handleExcelFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setExcelError('');
    setIsParsingExcel(true);
    try {
      const parsed = await parseQuestionExcel(file);
      setDraftQuestionBank(parsed);
    } catch (err) {
      setDraftQuestionBank(null);
      setExcelError(
        err instanceof Error ? err.message : 'Không thể đọc file Excel.',
      );
    } finally {
      setIsParsingExcel(false);
    }
  };

  const handleSaveExcel = async () => {
    if (!draftQuestionBank) return;
    await clientRef.current?.updateShowData({ questionBank: draftQuestionBank });
    setActivePopup(null);
  };

  const handlePlayerInputChange = (index: number, value: string) => {
    setDraftPlayers((prev) => {
      const next = [...prev] as [string, string, string, string, string];
      next[index] = value;
      return next;
    });
  };

  const handleSavePlayers = async () => {
    const cleaned: [string, string, string, string, string] = [
      draftPlayers[0].trim(),
      draftPlayers[1].trim(),
      draftPlayers[2].trim(),
      draftPlayers[3].trim(),
      draftHasPlayer5 ? draftPlayers[4].trim() : '',
    ];
    await clientRef.current?.updateShowData({
      players: cleaned,
      hasPlayer5: draftHasPlayer5,
    });
    setActivePopup(null);
  };

  const handleScoreInputChange = (index: number, value: string) => {
    setScoreInputs((prev) => {
      const next = [...prev] as [string, string, string, string, string];
      next[index] = value;
      return next;
    });
  };

  const applyScoreAction = (index: number, mode: 'set' | 'add' | 'sub') => {
    const raw = scoreInputs[index].trim();
    if (raw === '') return;
    const amount = Number(raw);
    if (!Number.isFinite(amount)) return;

    setDraftScores((prev) => {
      const next = [...prev] as [number, number, number, number, number];
      if (mode === 'set') {
        next[index] = amount;
      } else if (mode === 'add') {
        next[index] = next[index] + amount;
      } else {
        next[index] = next[index] - amount;
      }
      return next;
    });
  };

  const handleSaveScores = async () => {
    await clientRef.current?.updateShowData({
      scores: [...draftScores] as [number, number, number, number, number],
    });
    setActivePopup(null);
  };

  const handleAddScore = (playerIdx: number, delta: number) => {
    const nextScores = [
      ...(syncState.showData.scores ?? [0, 0, 0, 0, 0]),
    ] as [number, number, number, number, number];
    nextScores[playerIdx] = Number(nextScores[playerIdx] ?? 0) + delta;
    void clientRef.current?.updateShowData({ scores: nextScores });
  };

  const handleRevealPlayer = (index: number) => {
    const current = syncState.showData.revealedPlayers ?? [
      false,
      false,
      false,
      false,
      false,
    ];
    const next = [...current] as [boolean, boolean, boolean, boolean, boolean];
    next[index] = true;
    void clientRef.current?.updateShowData({ revealedPlayers: next });
  };

  const handleHideAllPlayers = () => {
    void clientRef.current?.updateShowData({
      revealedPlayers: [false, false, false, false, false],
    });
  };

  const { buzzRound, answerRound } = getViewRounds(syncState.view);
  const isAnswerOpen =
    answerRound !== null && Boolean(syncState.roundControl.answerUnlocked[answerRound]);
  const isBuzzOpen =
    buzzRound !== null && Boolean(syncState.roundControl.buzzUnlocked[buzzRound]);

  const kd = syncState.khoiDongState;
  const kdDisplayMs = useCountdownMs(
    kd.timerRunning,
    kd.timerRemainingMs,
    syncState.khoiDongSyncedAtPerf,
  );
  const kdPlayerCount = syncState.showData.hasPlayer5 ? 5 : 4;
  const kdPlayerIndices = Array.from({ length: kdPlayerCount }, (_, i) => i);
  const kdActivePlayerIndex = Math.min(
    kdPlayerCount - 1,
    Math.max(0, kd.activePlayerIndex),
  );
  const kdQuestions = getKhoiDongQuestions(syncState.showData.questionBank, kd);
  const kdTotalQuestions = Math.min(KHOI_DONG_MAX_QUESTIONS, kdQuestions.length);
  const kdCurrentQuestion = kdQuestions[kd.questionIndex];
  const kdSortedBuzzes = [...syncState.monitorData.buzzes.round1].sort(
    (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
  );
  const kdFastestBuzz = kdSortedBuzzes[0];
  const kdEffectiveTarget =
    commonSelectedPlayer !== null && commonSelectedPlayer < kdPlayerCount
      ? commonSelectedPlayer
      : kdFastestBuzz !== undefined && kdFastestBuzz.playerIndex < kdPlayerCount
        ? kdFastestBuzz.playerIndex
        : null;

  useEffect(() => {
    setCommonSelectedPlayer(null);
  }, [kd.questionIndex, kd.turnType, syncState.monitorData.buzzes.round1.length]);

  const vcnv = syncState.vcnvState;
  const vcnvDisplayMs = useCountdownMs(
    vcnv.timerRunning,
    vcnv.timerRemainingMs,
    syncState.vcnvSyncedAtPerf,
  );
  const vcnvItems = syncState.showData.questionBank?.vuotChuongNgaiVat ?? [];
  const vcnvSelectedRowIdx = vcnv.selectedRowIndex;
  const vcnvSelectedItem =
    vcnvSelectedRowIdx !== null ? vcnvItems[vcnvSelectedRowIdx] : undefined;
  const vcnvSortedBuzzes = [...syncState.monitorData.buzzes.round2].sort(
    (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
  );
  const vcnvFastestBuzz = vcnvSortedBuzzes[0];
  const vcnvImageLink =
    syncState.showData.questionBank?.vcnvImageLink?.trim() ||
    vcnvItems[0]?.imageLink?.trim() ||
    '';

  const tt = syncState.tangTocState;
  const ttDisplayMs = useCountdownMs(
    tt.timerRunning,
    tt.timerRemainingMs,
    syncState.tangTocSyncedAtPerf,
  );
  const ttItems = syncState.showData.questionBank?.tangToc ?? [];
  const ttQuestionSlots = Math.max(5, ttItems.length);
  const ttSelectedItem = ttItems[tt.questionIndex];

  useEffect(() => {
    setTtDraftDuration(tt.durationSec);
  }, [tt.durationSec]);

  const ttSortedAnswers = kdPlayerIndices
    .map((idx) => ({
      idx,
      entry: syncState.monitorData.answers.round3.find(
        (a) => a.playerIndex === idx,
      ),
    }))
    .sort((a, b) => {
      if (a.entry && b.entry) {
        return (
          a.entry.timeMs - b.entry.timeMs ||
          a.entry.timestamp - b.entry.timestamp
        );
      }
      if (a.entry && !b.entry) return -1;
      if (!a.entry && b.entry) return 1;
      return a.idx - b.idx;
    });

  const vd = syncState.veDichState;
  const vdDisplayMs = useCountdownMs(
    vd.timerRunning,
    vd.timerRemainingMs,
    syncState.veDichSyncedAtPerf,
  );
  const vdItems = syncState.showData.questionBank?.veDich ?? [];
  const vdSelectedItem =
    vd.questionIndex >= 0 ? vdItems[vd.questionIndex] : undefined;
  const vdSortedBuzzes = [...syncState.monitorData.buzzes.round4].sort(
    (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
  );
  const vdScoreButtons = [
    80, 60, 40, 30, 20, 10, -5, -10, -15, -20, -30, -40, -60, -80,
  ] as const;

  const openVdLockBuzzPopup = () => {
    const current = vd.lockedBuzzPlayers ?? [false, false, false, false, false];
    setVdDraftLockedBuzz([
      Boolean(current[0]),
      Boolean(current[1]),
      Boolean(current[2]),
      Boolean(current[3]),
      Boolean(current[4]),
    ]);
    setActivePopup('vdLockBuzzPlayers');
  };

  const chp = syncState.chpState;
  const chpDisplayMs = useCountdownMs(
    chp.timerRunning,
    chp.timerRemainingMs,
    syncState.chpSyncedAtPerf,
  );
  const chpItems = syncState.showData.questionBank?.chp ?? [];
  const chpSelectedItem = chpItems[chp.questionIndex];
  const chpSortedBuzzes = [...syncState.monitorData.buzzes.chp].sort(
    (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
  );

  const openChpLockBuzzPopup = () => {
    const current = chp.lockedBuzzPlayers ?? [false, false, false, false, false];
    setChpDraftLockedBuzz([
      Boolean(current[0]),
      Boolean(current[1]),
      Boolean(current[2]),
      Boolean(current[3]),
      Boolean(current[4]),
    ]);
    setActivePopup('chpLockBuzzPlayers');
  };

  return (
    <div className="min-h-screen bg-[#0B1120] text-slate-100">
      <header className="border-b border-slate-800 bg-[#0F172A]">
        <div className="mx-auto max-w-[1440px] space-y-1.5 px-3 py-1.5">
          {/* Hàng nút chức năng + nút tắt mở các màn hình ở hàng trên cùng */}
          <div className="overflow-x-auto">
            <div
              role="group"
              aria-label="Thiết lập trận đấu và lối tắt màn hình"
              className="mx-auto flex w-max items-center justify-center gap-1"
            >
              <button
                type="button"
                disabled={isCreatingRoom}
                onClick={() => void handleCreateRoom()}
                style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                className="min-h-[30px] shrink-0 whitespace-nowrap rounded-md border border-blue-400 px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
              >
                {isCreatingRoom ? 'Đang tạo phòng...' : 'Tạo phòng'}
              </button>
              {activeRoomId && (
                <button
                  type="button"
                  onClick={() => setActivePopup('roomInfo')}
                  style={{ backgroundColor: '#0F172A', color: '#FFFFFF' }}
                  className="min-h-[30px] shrink-0 whitespace-nowrap rounded-md border border-sky-500 px-2.5 py-1 font-mono-tabular text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                >
                  Phòng: {activeRoomId}
                </button>
              )}
              <button
                type="button"
                onClick={openMatchNamePopup}
                style={{ backgroundColor: '#0F766E', color: '#FFFFFF' }}
                className="min-h-[30px] shrink-0 whitespace-nowrap rounded-md border border-teal-900 px-2.5 py-1 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                Nhập tên trận
              </button>
              <button
                type="button"
                onClick={openExcelPopup}
                style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                className="min-h-[30px] shrink-0 whitespace-nowrap rounded-md border border-emerald-900 px-2.5 py-1 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                Nhập đề Excel
              </button>
              <button
                type="button"
                onClick={openPlayersPopup}
                style={{ backgroundColor: '#3730A3', color: '#FFFFFF' }}
                className="min-h-[30px] shrink-0 whitespace-nowrap rounded-md border border-indigo-900 px-2.5 py-1 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                Nhập tên 5 người chơi
              </button>
              <button
                type="button"
                onClick={openScoresPopup}
                style={{ backgroundColor: '#FACC15', color: '#000000' }}
                className="min-h-[30px] shrink-0 whitespace-nowrap rounded-md border border-yellow-500 px-2.5 py-1 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                Set điểm thủ công
              </button>

              <span
                aria-hidden="true"
                className="mx-1 h-5 w-px shrink-0 bg-slate-700"
              />

              {DISPLAY_SCREENS.map((screen) => {
                const isConnected =
                  (syncState.connectedScreens[screen.id] || 0) > 0;
                const pIdx = getPlayerIndexFromScreen(screen.id);
                const playerAuth =
                  pIdx !== null &&
                  activeRoomId &&
                  createdRoomInfo?.roomId === activeRoomId
                    ? createdRoomInfo.playerPasswords[pIdx]
                    : null;
                const screenHref = buildScreenUrl(
                  screen.file,
                  activeRoomId,
                  playerAuth,
                );
                return (
                  <a
                    key={screen.id}
                    href={screenHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`Mở ${screen.label} (${screenHref})`}
                    className={`inline-flex min-h-[30px] shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] transition-colors duration-150 hover:border-[#EA580C] hover:bg-[#FB923C] hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      isConnected
                        ? 'border-emerald-700 bg-emerald-950/60 text-emerald-200'
                        : 'border-slate-700 bg-[#1E293B] text-slate-100'
                    }`}
                  >
                    <span>{screen.label}</span>
                  </a>
                );
              })}
            </div>
          </div>

          {/* Hàng nút View (giữ nguyên style mặc định, không đổi màu/hover) */}
          <div className="overflow-x-auto border-t border-slate-800/80 pt-1.5">
            <div
              role="group"
              aria-label="Chọn View hiển thị"
              className="mx-auto flex w-max items-center justify-center gap-1"
            >
              {VIEWS.map((view) => {
                const isActive = syncState.view === view.id;
                return (
                  <button
                    key={view.id}
                    type="button"
                    data-controller-view-btn="true"
                    onClick={() => handleSelectView(view.id)}
                    aria-pressed={isActive}
                    className={`min-h-[32px] shrink-0 whitespace-nowrap rounded-md border px-3 py-1 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      isActive
                        ? 'border-blue-500 bg-blue-600 text-white'
                        : 'border-slate-800 bg-[#111827] text-slate-300'
                    }`}
                  >
                    {view.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] space-y-2.5 p-2.5">
        {createRoomError && (
          <div className="mx-auto max-w-4xl rounded-lg border border-red-800/80 bg-red-950/50 px-4 py-2.5 text-xs text-red-200">
            {createRoomError}
          </div>
        )}

        {syncState.roomError === 'not-found' ? (
          <section className="mx-auto max-w-lg rounded-xl border border-red-800/70 bg-[#111827] p-6 text-center shadow-2xl">
            <h2 className="font-display text-xl text-white">
              Không tìm thấy phòng {activeRoomId || ''}
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Mã phòng này không tồn tại hoặc đã kết thúc. Bạn có thể tạo phòng
              mới ngay bên dưới.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                disabled={isCreatingRoom}
                onClick={() => void handleCreateRoom()}
                style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                className="min-h-[40px] rounded-lg border border-blue-400 px-4 py-2 text-xs font-medium"
              >
                Tạo phòng mới
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveRoomId(null);
                  setCreatedRoomInfo(null);
                  if (typeof window !== 'undefined') {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                }}
                style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                className="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs"
              >
                Về chế độ mặc định
              </button>
            </div>
          </section>
        ) : (
          <>
        {syncState.view === 'trong' && (
          <section
            aria-labelledby="trong-view-heading"
            className="mx-auto max-w-4xl rounded-xl border border-slate-800 bg-[#111827] p-6"
          >
            <h2
              id="trong-view-heading"
              className="font-display text-lg text-white"
            >
              View Trống
            </h2>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => clientRef.current?.playAudio(OPENING_AUDIO.intro)}
                style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                className="min-h-[42px] min-w-[110px] whitespace-nowrap rounded-lg border border-blue-900 px-5 py-2.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                Intro
              </button>
              <button
                type="button"
                onClick={() => clientRef.current?.playAudio(OPENING_AUDIO.open)}
                style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                className="min-h-[42px] min-w-[110px] whitespace-nowrap rounded-lg border border-emerald-900 px-5 py-2.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              >
                Open
              </button>
            </div>
          </section>
        )}

        {syncState.view === 'danh-sach-nguoi-choi' && (
          <section
            aria-labelledby="players-view-heading"
            className="mx-auto max-w-4xl rounded-xl border border-slate-800 bg-[#111827] p-6"
          >
            <h2
              id="players-view-heading"
              className="font-display text-lg text-white"
            >
              Danh sách người chơi
            </h2>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              {[0, 1, 2, 3, 4].map((index) => {
                const isRevealed = Boolean(
                  syncState.showData.revealedPlayers?.[index],
                );
                const theme = PLAYER_GRADIENT_THEMES[index];
                return (
                  <button
                    key={index}
                    type="button"
                    onClick={() => handleRevealPlayer(index)}
                    aria-pressed={isRevealed}
                    style={{
                      backgroundImage: `linear-gradient(135deg, ${theme.from} 0%, ${theme.to} 100%)`,
                      color: theme.textColor,
                    }}
                    className={`min-h-[42px] whitespace-nowrap rounded-lg border px-4 py-2 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      isRevealed ? 'border-white ring-2 ring-white/50' : 'border-slate-700'
                    }`}
                  >
                    Hiện Player {index + 1}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={handleHideAllPlayers}
                style={{ backgroundColor: '#9F1239', color: '#FFFFFF' }}
                className="min-h-[42px] whitespace-nowrap rounded-lg border border-rose-900 px-4 py-2 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
              >
                Ẩn tất cả
              </button>
            </div>

            <div className="mt-5 border-t border-slate-800 pt-4">
              <div className="mb-2.5 text-xs text-slate-400">Soundboard</div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(OPENING_AUDIO.introduce, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                  className="min-h-[42px] whitespace-nowrap rounded-lg border border-blue-900 px-5 py-2 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  Giới thiệu thí sinh
                </button>
              </div>
            </div>
          </section>
        )}

        {syncState.view === 'khoi-dong' && (
          <div className="mx-auto grid max-w-[1360px] grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_250px_220px]">
            {/* Bảng 1: Điều khiển Vòng 1 Khởi động */}
            <section
              aria-labelledby="khoi-dong-heading"
              className="space-y-3.5 rounded-xl border border-slate-800 bg-[#111827] p-4"
            >
              {/* Hàng 1: Tiêu đề + trạng thái gọn + nút đồ họa */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <h2
                    id="khoi-dong-heading"
                    className="font-display text-base text-white"
                  >
                    Vòng 1: Khởi động
                  </h2>
                  <span className="font-mono-tabular text-xs text-slate-400">
                    Câu {kdTotalQuestions > 0 ? kd.questionIndex + 1 : 0}/
                    {kdTotalQuestions}
                    {' · '}
                    {kd.finished
                      ? 'Đã kết thúc lượt'
                      : `${kd.graphicsVisible ? 'Đồ họa: Hiện' : 'Đồ họa: Ẩn'} · ${
                          (kd.questionVisible ?? true)
                            ? 'Câu hỏi: Hiện'
                            : 'Câu hỏi: Ẩn'
                        }`}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      clientRef.current?.animateKhoiDongGraphics();
                      clientRef.current?.playAudio(KHOI_DONG_AUDIO.openQues, {
                        channel: 'sfx',
                      });
                    }}
                    style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                    className="min-h-[36px] whitespace-nowrap rounded-lg border border-blue-900 px-3 py-1.5 text-xs transition-colors duration-150"
                  >
                    Chạy animation đồ họa
                  </button>
                  <button
                    type="button"
                    onClick={() => clientRef.current?.toggleKhoiDongGraphics()}
                    style={{
                      backgroundColor: kd.graphicsVisible
                        ? '#3730A3'
                        : '#115E59',
                      color: '#FFFFFF',
                    }}
                    className="min-h-[36px] whitespace-nowrap rounded-lg border border-slate-700 px-3 py-1.5 text-xs transition-colors duration-150"
                  >
                    {kd.graphicsVisible ? 'Ẩn đồ họa' : 'Hiện đồ họa'}
                  </button>
                  <button
                    type="button"
                    onClick={() => clientRef.current?.toggleKhoiDongQuestion()}
                    style={{
                      backgroundColor:
                        (kd.questionVisible ?? true) ? '#065F46' : '#9F1239',
                      color: '#FFFFFF',
                    }}
                    className="min-h-[36px] whitespace-nowrap rounded-lg border border-slate-700 px-3 py-1.5 text-xs transition-colors duration-150"
                  >
                    {(kd.questionVisible ?? true)
                      ? 'Ẩn câu hỏi'
                      : 'Hiện câu hỏi'}
                  </button>
                </div>
              </div>

              {/* Hàng 2: Chọn lượt chơi */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-xs text-slate-400">Lượt:</span>
                {kdPlayerIndices.map((idx) => {
                  const theme =
                    PLAYER_GRADIENT_THEMES[idx] ?? PLAYER_GRADIENT_THEMES[0];
                  const isTurnActive =
                    kd.turnType === 'individual' &&
                    kd.activePlayerIndex === idx;
                  const pName =
                    syncState.showData.players[idx]?.trim() ||
                    `Player ${idx + 1}`;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setCommonSelectedPlayer(null);
                        clientRef.current?.selectKhoiDongTurn('individual', idx);
                      }}
                      aria-pressed={isTurnActive}
                      style={{
                        backgroundImage: `linear-gradient(135deg, ${theme.from} 0%, ${theme.to} 100%)`,
                        color: theme.textColor,
                      }}
                      className={`min-h-[36px] whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs transition-colors duration-150 ${
                        isTurnActive
                          ? 'border-white ring-2 ring-white/60'
                          : 'border-slate-700 opacity-85'
                      }`}
                    >
                      {pName}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    setCommonSelectedPlayer(null);
                    clientRef.current?.selectKhoiDongTurn('common');
                  }}
                  aria-pressed={kd.turnType === 'common'}
                  style={{ backgroundColor: '#6B21A8', color: '#FFFFFF' }}
                  className={`min-h-[36px] whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs transition-colors duration-150 ${
                    kd.turnType === 'common'
                      ? 'border-white ring-2 ring-white/60'
                      : 'border-purple-900 opacity-85'
                  }`}
                >
                  Lượt chung
                </button>
              </div>

              {/* Hàng 3: Đồng hồ (cá nhân) hoặc Chuông & Thí sinh (lượt chung) */}
              <div className="space-y-2.5 border-y border-slate-800 py-3">
                {kd.turnType === 'individual' ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-xs text-slate-400">Đồng hồ:</span>
                      <span className="font-mono-tabular text-2xl text-emerald-400">
                        {(kdDisplayMs / 1000).toFixed(1)}s
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={
                          kd.timerRunning ||
                          kd.finished ||
                          kdDisplayMs <= 0 ||
                          kdTotalQuestions === 0
                        }
                        onClick={() => {
                          const isResume = kdDisplayMs < 60000 && kdDisplayMs > 0;
                          clientRef.current?.controlKhoiDongTimer('start');
                          if (isResume) {
                            const elapsedSec = Math.max(
                              0,
                              (60000 - kdDisplayMs) / 1000,
                            );
                            clientRef.current?.resumeBgm(
                              KHOI_DONG_AUDIO.timer60s,
                              elapsedSec,
                            );
                          } else {
                            clientRef.current?.playAudio(
                              KHOI_DONG_AUDIO.timer60s,
                              { channel: 'bgm' },
                            );
                          }
                        }}
                        style={
                          kd.timerRunning ||
                          kd.finished ||
                          kdDisplayMs <= 0 ||
                          kdTotalQuestions === 0
                            ? undefined
                            : { backgroundColor: '#166534', color: '#FFFFFF' }
                        }
                        className="min-h-[38px] whitespace-nowrap rounded-lg border border-emerald-900 px-3.5 py-1.5 text-xs transition-colors duration-150"
                      >
                        {kdDisplayMs < 60000 && kdDisplayMs > 0
                          ? 'Tiếp tục'
                          : 'Bắt đầu 60s'}
                      </button>
                      <button
                        type="button"
                        disabled={!kd.timerRunning}
                        onClick={() => {
                          clientRef.current?.controlKhoiDongTimer('pause');
                          clientRef.current?.pauseBgm();
                        }}
                        style={
                          !kd.timerRunning
                            ? undefined
                            : { backgroundColor: '#FACC15', color: '#000000' }
                        }
                        className="min-h-[38px] whitespace-nowrap rounded-lg border border-yellow-600 px-3.5 py-1.5 text-xs transition-colors duration-150"
                      >
                        Tạm dừng
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          clientRef.current?.controlKhoiDongTimer('reset')
                        }
                        style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                        className="min-h-[38px] whitespace-nowrap rounded-lg border border-slate-600 px-3.5 py-1.5 text-xs transition-colors duration-150"
                      >
                        Reset lượt
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBuzzOpen || kdFastestBuzz !== undefined}
                          onClick={() =>
                            clientRef.current?.controlKhoiDongBuzz('open')
                          }
                          style={
                            isBuzzOpen || kdFastestBuzz !== undefined
                              ? undefined
                              : { backgroundColor: '#6B21A8', color: '#FFFFFF' }
                          }
                          className="min-h-[36px] whitespace-nowrap rounded-lg border border-purple-900 px-3 py-1.5 text-xs transition-colors duration-150"
                        >
                          Mở chuông
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCommonSelectedPlayer(null);
                            clientRef.current?.controlKhoiDongBuzz(
                              'reset-open',
                            );
                          }}
                          style={{
                            backgroundColor: '#166534',
                            color: '#FFFFFF',
                          }}
                          className="min-h-[36px] whitespace-nowrap rounded-lg border border-emerald-900 px-3 py-1.5 text-xs transition-colors duration-150"
                        >
                          Reset và Mở
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCommonSelectedPlayer(null);
                            clientRef.current?.controlKhoiDongBuzz(
                              'reset-lock',
                            );
                          }}
                          style={{
                            backgroundColor: '#991B1B',
                            color: '#FFFFFF',
                          }}
                          className="min-h-[36px] whitespace-nowrap rounded-lg border border-red-900 px-3 py-1.5 text-xs transition-colors duration-150"
                        >
                          Reset và khóa
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCommonSelectedPlayer(null);
                            clientRef.current?.controlKhoiDongTimer('reset');
                          }}
                          style={{
                            backgroundColor: '#334155',
                            color: '#FFFFFF',
                          }}
                          className="min-h-[36px] whitespace-nowrap rounded-lg border border-slate-600 px-3 py-1.5 text-xs transition-colors duration-150"
                        >
                          Reset lượt
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const questionNumber = kd.questionIndex + 1;
                            const startSec =
                              questionNumber <= 10
                                ? 0
                                : questionNumber <= 14
                                  ? 31
                                  : 51;
                            const endSec =
                              questionNumber <= 10
                                ? 30
                                : questionNumber <= 14
                                  ? 50
                                  : undefined;
                            clientRef.current?.playAudio(
                              KHOI_DONG_AUDIO.timer60s,
                              {
                                channel: 'bgm',
                                startSec,
                                endSec,
                                loop: true,
                              },
                            );
                          }}
                          style={{
                            backgroundColor: '#0F766E',
                            color: '#FFFFFF',
                          }}
                          className="min-h-[36px] whitespace-nowrap rounded-lg border border-teal-900 px-3 py-1.5 text-xs transition-colors duration-150"
                        >
                          Chạy nhạc nền
                        </button>
                      </div>

                      <div className="text-xs">
                        {kdFastestBuzz ? (
                          <span className="font-mono-tabular text-emerald-400">
                            {syncState.showData.players[
                              kdFastestBuzz.playerIndex
                            ]?.trim() ||
                              `Player ${kdFastestBuzz.playerIndex + 1}`}{' '}
                            ({(kdFastestBuzz.timeMs / 1000).toFixed(3)}s)
                          </span>
                        ) : (
                          <span className="text-slate-400">
                            {isBuzzOpen ? 'Chuông đang mở' : 'Chuông đang khóa'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-xs text-slate-400">
                        Thí sinh:
                      </span>
                      {kdPlayerIndices.map((idx) => {
                        const theme =
                          PLAYER_GRADIENT_THEMES[idx] ??
                          PLAYER_GRADIENT_THEMES[0];
                        const pName =
                          syncState.showData.players[idx]?.trim() ||
                          `Player ${idx + 1}`;
                        const hasBuzzWinner = kdFastestBuzz !== undefined;
                        const isBuzzWinner =
                          hasBuzzWinner && kdFastestBuzz.playerIndex === idx;
                        const isOtherAfterBuzz = hasBuzzWinner && !isBuzzWinner;
                        const isSelected = kdEffectiveTarget === idx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={isOtherAfterBuzz}
                            onClick={() => setCommonSelectedPlayer(idx)}
                            aria-pressed={isSelected}
                            style={
                              isOtherAfterBuzz
                                ? undefined
                                : {
                                    backgroundImage: `linear-gradient(135deg, ${theme.from} 0%, ${theme.to} 100%)`,
                                    color: theme.textColor,
                                  }
                            }
                            className={`min-h-[36px] whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                              isSelected
                                ? 'border-white ring-2 ring-white/70'
                                : 'border-slate-700 opacity-85'
                            }`}
                          >
                            {pName} ({syncState.showData.scores[idx] ?? 0}đ)
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              {/* Hàng 4: Câu hỏi, Đáp án & Chấm điểm */}
              <div className="space-y-3">
                <div className="rounded-lg bg-[#0B1120] px-3.5 py-2.5">
                  <div className="text-sm leading-snug text-white">
                    {kdTotalQuestions === 0
                      ? 'Chưa có câu hỏi cho lượt này (hãy bấm "Nhập đề Excel").'
                      : kdCurrentQuestion?.question || '—'}
                  </div>

                  {kdCurrentQuestion?.answer && (
                    <div className="mt-1.5 text-xs text-emerald-400">
                      Đáp án: {kdCurrentQuestion.answer}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={
                      kd.finished ||
                      kdTotalQuestions === 0 ||
                      (kd.turnType === 'common' && kdEffectiveTarget === null)
                    }
                    onClick={() => {
                      clientRef.current?.judgeKhoiDong(
                        'correct',
                        kd.turnType === 'common' && kdEffectiveTarget !== null
                          ? kdEffectiveTarget
                          : undefined,
                      );
                      clientRef.current?.playAudio(KHOI_DONG_AUDIO.correct, {
                        channel: 'sfx',
                      });
                    }}
                    style={
                      kd.finished ||
                      kdTotalQuestions === 0 ||
                      (kd.turnType === 'common' && kdEffectiveTarget === null)
                        ? undefined
                        : { backgroundColor: '#166534', color: '#FFFFFF' }
                    }
                    className="min-h-[40px] min-w-[110px] whitespace-nowrap rounded-lg border border-emerald-900 px-4 py-2 text-sm transition-colors duration-150"
                  >
                    Đúng (+10)
                  </button>

                  <button
                    type="button"
                    disabled={
                      kd.finished ||
                      kdTotalQuestions === 0 ||
                      (kd.turnType === 'common' && kdEffectiveTarget === null)
                    }
                    onClick={() => {
                      clientRef.current?.judgeKhoiDong(
                        'wrong',
                        kd.turnType === 'common' && kdEffectiveTarget !== null
                          ? kdEffectiveTarget
                          : undefined,
                      );
                      clientRef.current?.playAudio(KHOI_DONG_AUDIO.wrong, {
                        channel: 'sfx',
                      });
                    }}
                    style={
                      kd.finished ||
                      kdTotalQuestions === 0 ||
                      (kd.turnType === 'common' && kdEffectiveTarget === null)
                        ? undefined
                        : { backgroundColor: '#991B1B', color: '#FFFFFF' }
                    }
                    className="min-h-[40px] min-w-[110px] whitespace-nowrap rounded-lg border border-red-900 px-4 py-2 text-sm transition-colors duration-150"
                  >
                    {kd.turnType === 'common' ? 'Sai (-5)' : 'Sai (0đ)'}
                  </button>

                  <button
                    type="button"
                    disabled={kd.finished || kdTotalQuestions === 0}
                    onClick={() => {
                      clientRef.current?.judgeKhoiDong('skip');
                      clientRef.current?.playAudio(KHOI_DONG_AUDIO.wrong, {
                        channel: 'sfx',
                      });
                    }}
                    style={
                      kd.finished || kdTotalQuestions === 0
                        ? undefined
                        : { backgroundColor: '#1E40AF', color: '#FFFFFF' }
                    }
                    className="min-h-[40px] min-w-[110px] whitespace-nowrap rounded-lg border border-blue-900 px-4 py-2 text-sm transition-colors duration-150"
                  >
                    Bỏ qua
                  </button>
                </div>
              </div>
            </section>

            {/* Cột theo dõi điểm 4/5 thí sinh theo thứ tự thi đấu */}
            <aside
              aria-labelledby="khoi-dong-scores-heading"
              className="space-y-3 rounded-xl border border-slate-800 bg-[#111827] p-4"
            >
              <h2
                id="khoi-dong-scores-heading"
                className="border-b border-slate-800 pb-2.5 font-display text-base text-white"
              >
                Điểm thí sinh
              </h2>

              <div className="flex flex-col gap-2">
                {kdPlayerIndices.map((idx) => {
                  const pName =
                    syncState.showData.players[idx]?.trim() ||
                    `Player ${idx + 1}`;
                  const pScore = Number(syncState.showData.scores[idx] ?? 0);
                  const isHighlighted =
                    (kd.turnType === 'individual' &&
                      idx === kdActivePlayerIndex) ||
                    (kd.turnType === 'common' &&
                      kdFastestBuzz?.playerIndex === idx);
                  const bgColor = isHighlighted ? '#F472B6' : '#1E40AF';
                  const textColor = getContrastTextForColors([bgColor]);

                  return (
                    <div
                      key={idx}
                      style={{ backgroundColor: bgColor, color: textColor }}
                      className={`flex min-h-[44px] items-center justify-between gap-2.5 rounded-lg border px-3.5 py-2 transition-colors duration-150 ${
                        isHighlighted
                          ? 'border-white ring-2 ring-white/50'
                          : 'border-blue-400/60'
                      }`}
                    >
                      <span className="truncate font-display text-sm">
                        {pName}
                      </span>
                      <span className="shrink-0 font-mono-tabular text-base font-semibold">
                        {pScore}
                      </span>
                    </div>
                  );
                })}
              </div>
            </aside>

            {/* Bảng 2: Soundboard Khởi động */}
            <aside
              aria-labelledby="khoi-dong-soundboard-heading"
              className="space-y-3 rounded-xl border border-slate-800 bg-[#111827] p-4"
            >
              <h2
                id="khoi-dong-soundboard-heading"
                className="border-b border-slate-800 pb-2.5 font-display text-base text-white"
              >
                Soundboard
              </h2>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(KHOI_DONG_AUDIO.kd, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                  className="min-h-[40px] w-full whitespace-nowrap rounded-lg border border-blue-900 px-4 py-2 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  KĐ
                </button>

                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(KHOI_DONG_AUDIO.start, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                  className="min-h-[40px] w-full whitespace-nowrap rounded-lg border border-emerald-900 px-4 py-2 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  Start
                </button>

                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(KHOI_DONG_AUDIO.blank, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                  className="min-h-[40px] w-full whitespace-nowrap rounded-lg border border-slate-600 px-4 py-2 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                >
                  Ô trống
                </button>

                <button
                  type="button"
                  onClick={() => clientRef.current?.stopAllAudio()}
                  style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                  className="min-h-[40px] w-full whitespace-nowrap rounded-lg border border-red-900 px-4 py-2 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                >
                  Dừng tất cả âm thanh
                </button>
              </div>
            </aside>
          </div>
        )}

        {syncState.view === 'vuot-chuong-ngai-vat' && (
          <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-start gap-3 lg:grid-cols-[1fr_350px_175px]">
            {/* Cột 1: Điều khiển VCNV gọn */}
            <section
              aria-labelledby="vcnv-heading"
              className="space-y-3 rounded-xl border border-slate-800 bg-[#111827] p-3.5"
            >
              {/* Header Vòng 2 + 4 Sub-view tabs + Đồng hồ & Trạng thái */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2
                    id="vcnv-heading"
                    className="mr-1 font-display text-sm text-white"
                  >
                    Vòng 2: VCNV
                  </h2>
                  {VCNV_SUB_VIEWS.map((sv) => {
                    const isSubActive = vcnv.subView === sv.id;
                    return (
                      <button
                        key={sv.id}
                        type="button"
                        data-controller-view-btn="true"
                        aria-pressed={isSubActive}
                        onClick={() => clientRef.current?.setVcnvSubView(sv.id)}
                        className={`min-h-[32px] whitespace-nowrap rounded-md border px-2.5 py-1 text-xs transition-colors duration-150 ${
                          isSubActive
                            ? 'border-yellow-400 bg-yellow-400 text-black'
                            : 'border-slate-700 bg-[#0B1120] text-slate-200'
                        }`}
                      >
                        {sv.label}
                      </button>
                    );
                  })}
                </div>

                {/* Đồng hồ 15s + Ô báo trạng thái đáp án & chuông */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="rounded-md border border-yellow-600 bg-yellow-950/60 px-2.5 py-1 font-mono-tabular text-xs font-semibold text-yellow-300">
                    {(vcnvDisplayMs / 1000).toFixed(1)}s
                  </div>
                  <div
                    style={{
                      backgroundColor: isAnswerOpen ? '#166534' : '#991B1B',
                      color: '#FFFFFF',
                    }}
                    className="rounded-md border border-white/20 px-2.5 py-1 text-[11px]"
                  >
                    Đáp án: {isAnswerOpen ? 'Mở' : 'Khóa'}
                  </div>
                  <div
                    style={{
                      backgroundColor: isBuzzOpen ? '#166534' : '#991B1B',
                      color: '#FFFFFF',
                    }}
                    className="rounded-md border border-white/20 px-2.5 py-1 text-[11px]"
                  >
                    Chuông: {isBuzzOpen ? 'Mở' : 'Khóa'}
                  </div>
                </div>
              </div>

              {/* Sub-view 1: Hàng ngang */}
              {vcnv.subView === 'hang-ngang' && (
                <div className="grid grid-cols-1 items-start gap-2.5 lg:grid-cols-[1fr_275px]">
                  {/* Danh sách 8 hàng ngang gọn */}
                  <div className="space-y-1 rounded-lg border border-slate-800 bg-[#0B1120] p-2.5">
                    <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                      <span>
                        8 hàng · {vcnv.rowsVisible ? 'Đang hiện' : 'Đang ẩn'}
                      </span>
                      <span>
                        {vcnvSelectedRowIdx !== null
                          ? `Đang chọn Hàng ${vcnvSelectedRowIdx + 1}`
                          : `Chọn hàng ${vcnvTargetRow + 1}`}
                      </span>
                    </div>

                    {Array.from({ length: VCNV_ROW_COUNT }, (_, rowIdx) => {
                      const item = vcnvItems[rowIdx];
                      const answerChars = (item?.answer ?? '')
                        .replace(/\s+/g, '')
                        .split('');
                      const circleCount = item
                        ? item.charCount > 0
                          ? item.charCount
                          : answerChars.length
                        : 0;
                      const status = vcnv.rowStatuses[rowIdx] ?? 'unselected';
                      const isTargeted = vcnvTargetRow === rowIdx;

                      let circleBg = '#FFFFFF';
                      let circleText = '#000000';
                      let circleBorder = '#94A3B8';
                      if (status === 'selected') {
                        circleBg = '#1E40AF';
                        circleText = '#FFFFFF';
                        circleBorder = '#93C5FD';
                      } else if (status === 'correct') {
                        circleBg = '#38BDF8';
                        circleText = '#000000';
                        circleBorder = '#0284C7';
                      } else if (status === 'wrong') {
                        circleBg = '#000000';
                        circleText = '#FFFFFF';
                        circleBorder = '#475569';
                      }

                      return (
                        <div
                          key={rowIdx}
                          onClick={() => setVcnvTargetRow(rowIdx)}
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-md border px-2 py-1 transition-colors ${
                            isTargeted
                              ? 'border-blue-400 bg-slate-900'
                              : 'border-slate-800 bg-[#111827]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-slate-700 bg-[#0B1120] font-mono-tabular text-[11px] text-slate-200">
                              {rowIdx + 1}
                            </span>
                            <div className="flex flex-wrap items-center gap-0.5">
                              {circleCount > 0 ? (
                                Array.from(
                                  { length: circleCount },
                                  (_, charIdx) => (
                                    <span
                                      key={charIdx}
                                      style={{
                                        backgroundColor: circleBg,
                                        color: circleText,
                                        borderColor: circleBorder,
                                      }}
                                      className="inline-flex h-4 w-4 items-center justify-center rounded-full border text-[9px] uppercase"
                                    >
                                      {status === 'correct'
                                        ? (answerChars[charIdx] ?? '').toUpperCase()
                                        : ''}
                                    </span>
                                  ),
                                )
                              ) : (
                                <span className="text-[11px] text-slate-500">
                                  Chưa có dữ liệu
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5 text-[11px]">
                            {circleCount > 0 && (
                              <span className="rounded bg-slate-800 px-1 py-0.5 font-mono-tabular text-[10px] text-slate-300">
                                {circleCount}
                              </span>
                            )}
                            <span className="max-w-[110px] truncate text-emerald-300">
                              {item?.answer || '—'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Cột nút điều khiển View Hàng ngang gọn */}
                  <div className="space-y-2 rounded-lg border border-slate-800 bg-[#0B1120] p-2.5">
                    <div>
                      <div className="mb-1 text-[11px] text-slate-400">
                        Hàng ngang được chọn (1–8)
                      </div>
                      <div className="grid grid-cols-8 gap-1">
                        {Array.from({ length: VCNV_ROW_COUNT }, (_, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setVcnvTargetRow(idx)}
                            style={{
                              backgroundColor:
                                vcnvTargetRow === idx ? '#1E40AF' : '#1E293B',
                              color: '#FFFFFF',
                            }}
                            className={`min-h-[28px] rounded border text-xs ${
                              vcnvTargetRow === idx
                                ? 'border-white ring-1 ring-white/60'
                                : 'border-slate-700'
                            }`}
                          >
                            {idx + 1}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          clientRef.current?.selectVcnvRow(vcnvTargetRow);
                          clientRef.current?.playAudio(VCNV_AUDIO.choose, {
                            channel: 'sfx',
                          });
                        }}
                        style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                        className="min-h-[30px] rounded-md border border-blue-900 px-2 py-1 text-[11px]"
                      >
                        Chọn hàng ngang
                      </button>
                      <button
                        type="button"
                        onClick={() => clientRef.current?.deselectVcnvRow()}
                        style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                        className="min-h-[30px] rounded-md border border-slate-600 px-2 py-1 text-[11px]"
                      >
                        Bỏ chọn hàng
                      </button>

                      <button
                        type="button"
                        disabled={vcnvSelectedRowIdx === null}
                        onClick={() => {
                          clientRef.current?.judgeVcnvRow(
                            'correct',
                            vcnvSelectedRowIdx ?? undefined,
                          );
                          clientRef.current?.playAudio(VCNV_AUDIO.correct, {
                            channel: 'sfx',
                          });
                        }}
                        style={
                          vcnvSelectedRowIdx === null
                            ? undefined
                            : { backgroundColor: '#166534', color: '#FFFFFF' }
                        }
                        className="min-h-[30px] rounded-md border border-emerald-900 px-2 py-1 text-xs"
                      >
                        Đúng
                      </button>
                      <button
                        type="button"
                        disabled={vcnvSelectedRowIdx === null}
                        onClick={() => {
                          clientRef.current?.judgeVcnvRow(
                            'wrong',
                            vcnvSelectedRowIdx ?? undefined,
                          );
                          clientRef.current?.playAudio(VCNV_AUDIO.wrong, {
                            channel: 'sfx',
                          });
                        }}
                        style={
                          vcnvSelectedRowIdx === null
                            ? undefined
                            : { backgroundColor: '#991B1B', color: '#FFFFFF' }
                        }
                        className="min-h-[30px] rounded-md border border-red-900 px-2 py-1 text-xs"
                      >
                        Sai
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const willShow = !vcnv.rowsVisible;
                          clientRef.current?.toggleVcnvRows();
                          if (willShow) {
                            clientRef.current?.playAudio(VCNV_AUDIO.board, {
                              channel: 'sfx',
                            });
                          }
                        }}
                        style={{
                          backgroundColor: vcnv.rowsVisible
                            ? '#9F1239'
                            : '#0F766E',
                          color: '#FFFFFF',
                        }}
                        className="min-h-[30px] rounded-md border border-slate-700 px-2 py-1 text-[11px]"
                      >
                        {vcnv.rowsVisible ? 'Ẩn hàng ngang' : 'Hiện hàng ngang'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          clientRef.current?.playAudio(VCNV_AUDIO.final15s, {
                            channel: 'bgm',
                          })
                        }
                        style={{ backgroundColor: '#CA8A04', color: '#000000' }}
                        className="min-h-[30px] rounded-md border border-yellow-500 px-2 py-1 text-xs font-semibold"
                      >
                        15s cuối
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          clientRef.current?.revealAllVcnvRows();
                          clientRef.current?.playAudio(VCNV_AUDIO.openAll, {
                            channel: 'sfx',
                          });
                        }}
                        style={{ backgroundColor: '#0284C7', color: '#FFFFFF' }}
                        className="min-h-[30px] rounded-md border border-sky-900 px-2 py-1 text-[11px] leading-tight"
                      >
                        Hiện tất cả đáp án
                      </button>
                      <button
                        type="button"
                        onClick={() => clientRef.current?.resetAllVcnvRows()}
                        style={{ backgroundColor: '#475569', color: '#FFFFFF' }}
                        className="min-h-[30px] rounded-md border border-slate-600 px-2 py-1 text-[11px] leading-tight"
                      >
                        Reset hàng ngang
                      </button>

                      <button
                        type="button"
                        onClick={() => clientRef.current?.closeVcnvQuestion()}
                        style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                        className="col-span-2 min-h-[30px] rounded-md border border-slate-600 px-2 py-1 text-xs"
                      >
                        Đóng câu hỏi
                      </button>
                    </div>

                    <div className="border-t border-slate-800 pt-2">
                      <div className="mb-1 text-[11px] text-slate-400">
                        Điều khiển chuông
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            clientRef.current?.controlVcnvBuzz('open')
                          }
                          style={{ backgroundColor: '#6B21A8', color: '#FFFFFF' }}
                          className="min-h-[28px] rounded-md border border-purple-900 px-2 py-1 text-[11px]"
                        >
                          Mở chuông
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            clientRef.current?.controlVcnvBuzz('lock')
                          }
                          style={{ backgroundColor: '#7F1D1D', color: '#FFFFFF' }}
                          className="min-h-[28px] rounded-md border border-red-900 px-2 py-1 text-[11px]"
                        >
                          Khóa chuông
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            clientRef.current?.controlVcnvBuzz('reset-open')
                          }
                          style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                          className="min-h-[28px] rounded-md border border-emerald-900 px-2 py-1 text-[11px]"
                        >
                          Reset và mở
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            clientRef.current?.controlVcnvBuzz('reset-lock')
                          }
                          style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                          className="min-h-[28px] rounded-md border border-red-900 px-2 py-1 text-[11px]"
                        >
                          Reset và khóa
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-view 2: Câu hỏi */}
              {vcnv.subView === 'cau-hoi' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0B1120] p-3">
                    <div className="space-y-1">
                      <div className="text-[11px] text-slate-400">
                        {vcnvSelectedRowIdx !== null
                          ? `Hàng ngang ${vcnvSelectedRowIdx + 1}`
                          : 'Chưa chọn hàng ngang'}
                      </div>
                      <div className="text-sm text-white">
                        {vcnvSelectedItem?.question ||
                          'Chưa có câu hỏi cho hàng ngang này.'}
                      </div>
                      {vcnvSelectedItem?.answer && (
                        <div className="text-xs text-emerald-400">
                          Đáp án: {vcnvSelectedItem.answer}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs">
                        <span className="text-slate-400">
                          Trạng thái graphic câu hỏi:
                        </span>
                        <span
                          className={
                            vcnv.questionGraphicVisible
                              ? 'font-semibold text-emerald-400'
                              : 'font-semibold text-rose-400'
                          }
                        >
                          {vcnv.questionGraphicVisible
                            ? 'Đang hiện'
                            : 'Đang ẩn'}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="text-slate-400">Câu hỏi:</span>
                        <span
                          className={
                            vcnv.questionVisible
                              ? 'font-semibold text-emerald-400'
                              : 'font-semibold text-amber-400'
                          }
                        >
                          {vcnv.questionVisible ? 'Đang hiện' : 'Đang ẩn'}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-xs text-slate-400">Đồng hồ:</span>
                      <span className="rounded-lg border border-yellow-600 bg-yellow-950/60 px-3 py-1 font-mono-tabular text-lg text-yellow-300">
                        {(vcnvDisplayMs / 1000).toFixed(1)}s
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.toggleVcnvQuestionGraphic()
                      }
                      style={{
                        backgroundColor: vcnv.questionGraphicVisible
                          ? '#3730A3'
                          : '#115E59',
                        color: '#FFFFFF',
                      }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-slate-700 px-3 py-1 text-xs"
                    >
                      {vcnv.questionGraphicVisible
                        ? 'Ẩn graphic câu hỏi'
                        : 'Hiện graphic câu hỏi'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.animateVcnvQuestion();
                        clientRef.current?.playAudio(VCNV_AUDIO.openQues, {
                          channel: 'sfx',
                        });
                      }}
                      style={{ backgroundColor: '#7C3AED', color: '#FFFFFF' }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-violet-900 px-3 py-1 text-xs"
                    >
                      Chạy animation câu hỏi
                    </button>

                    <button
                      type="button"
                      onClick={() => clientRef.current?.toggleVcnvQuestion()}
                      style={{
                        backgroundColor: vcnv.questionVisible
                          ? '#065F46'
                          : '#9F1239',
                        color: '#FFFFFF',
                      }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-slate-700 px-3 py-1 text-xs"
                    >
                      {vcnv.questionVisible ? 'Ẩn câu hỏi' : 'Hiện câu hỏi'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.startVcnv15s();
                        clientRef.current?.playAudio(VCNV_AUDIO.s15, {
                          channel: 'bgm',
                        });
                      }}
                      style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-emerald-900 px-3.5 py-1 text-xs"
                    >
                      15s
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.playAudio(VCNV_AUDIO.final15s, {
                          channel: 'bgm',
                        })
                      }
                      style={{ backgroundColor: '#CA8A04', color: '#000000' }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-yellow-500 px-3 py-1 text-xs font-semibold"
                    >
                      15s cuối
                    </button>

                    <button
                      type="button"
                      onClick={() => clientRef.current?.closeVcnvQuestion()}
                      style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-slate-600 px-3 py-1 text-xs"
                    >
                      Đóng câu hỏi
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.showVcnvAnswers();
                        clientRef.current?.playAudio(VCNV_AUDIO.openAns, {
                          channel: 'sfx',
                        });
                      }}
                      style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-blue-900 px-3 py-1 text-xs"
                    >
                      Hiện đáp án
                    </button>

                    <button
                      type="button"
                      disabled={vcnvSelectedRowIdx === null}
                      onClick={() => {
                        clientRef.current?.judgeVcnvRow(
                          'correct',
                          vcnvSelectedRowIdx ?? undefined,
                        );
                        clientRef.current?.playAudio(VCNV_AUDIO.correct, {
                          channel: 'sfx',
                        });
                      }}
                      style={
                        vcnvSelectedRowIdx === null
                          ? undefined
                          : { backgroundColor: '#166534', color: '#FFFFFF' }
                      }
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-emerald-900 px-3 py-1 text-xs"
                    >
                      Đúng
                    </button>

                    <button
                      type="button"
                      disabled={vcnvSelectedRowIdx === null}
                      onClick={() => {
                        clientRef.current?.judgeVcnvRow(
                          'wrong',
                          vcnvSelectedRowIdx ?? undefined,
                        );
                        clientRef.current?.playAudio(VCNV_AUDIO.wrong, {
                          channel: 'sfx',
                        });
                      }}
                      style={
                        vcnvSelectedRowIdx === null
                          ? undefined
                          : { backgroundColor: '#991B1B', color: '#FFFFFF' }
                      }
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-red-900 px-3 py-1 text-xs"
                    >
                      Sai
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => clientRef.current?.controlVcnvBuzz('open')}
                        style={{ backgroundColor: '#6B21A8', color: '#FFFFFF' }}
                        className="min-h-[34px] whitespace-nowrap rounded-md border border-purple-900 px-3 py-1 text-xs"
                      >
                        Mở chuông
                      </button>
                      <button
                        type="button"
                        onClick={() => clientRef.current?.controlVcnvBuzz('lock')}
                        style={{ backgroundColor: '#7F1D1D', color: '#FFFFFF' }}
                        className="min-h-[34px] whitespace-nowrap rounded-md border border-red-900 px-3 py-1 text-xs"
                      >
                        Khóa chuông
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          clientRef.current?.controlVcnvBuzz('reset-open')
                        }
                        style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                        className="min-h-[34px] whitespace-nowrap rounded-md border border-emerald-900 px-3 py-1 text-xs"
                      >
                        Reset và mở
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          clientRef.current?.controlVcnvBuzz('reset-lock')
                        }
                        style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                        className="min-h-[34px] whitespace-nowrap rounded-md border border-red-900 px-3 py-1 text-xs"
                      >
                        Reset và khóa
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActivePopup('vcnvLockPlayers')}
                        style={{ backgroundColor: '#B45309', color: '#FFFFFF' }}
                        className="min-h-[34px] whitespace-nowrap rounded-md border border-amber-700 px-3 py-1 text-xs"
                      >
                        Khóa quyền gõ đáp án
                      </button>

                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-700 bg-[#0B1120] px-3 py-1.5 text-xs text-slate-100">
                        <input
                          type="checkbox"
                          checked={vcnv.lockBuzzPlayer5}
                          onChange={(e) =>
                            clientRef.current?.setVcnvLockBuzzPlayer5(
                              e.target.checked,
                            )
                          }
                          className="h-3.5 w-3.5 accent-amber-500"
                        />
                        <span>Khóa chuông P5</span>
                      </label>
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-view 3: Đáp án */}
              {vcnv.subView === 'dap-an' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => clientRef.current?.animateVcnvAnswers()}
                      style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-blue-900 px-3.5 py-1 text-xs"
                    >
                      Chạy animation trượt
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.clearMonitor('answer', 'round2')
                      }
                      style={{ backgroundColor: '#3730A3', color: '#FFFFFF' }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-indigo-900 px-3.5 py-1 text-xs"
                    >
                      Xóa đáp án vòng 2
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                    {kdPlayerIndices.map((idx) => {
                      const pName =
                        syncState.showData.players[idx]?.trim() ||
                        `Player ${idx + 1}`;
                      const ansEntry = syncState.monitorData.answers.round2.find(
                        (a) => a.playerIndex === idx,
                      );
                      return (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-800 bg-[#0B1120] p-2.5"
                        >
                          <div className="truncate text-xs text-blue-400">
                            {pName}
                          </div>
                          <div className="mt-1 break-words text-sm text-white">
                            {ansEntry ? ansEntry.answer.toUpperCase() : '—'}
                          </div>
                          <div className="mt-1 font-mono-tabular text-[11px] text-emerald-400">
                            {ansEntry
                              ? `${(ansEntry.timeMs / 1000).toFixed(3)}s`
                              : 'Chưa gửi'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Sub-view 4: Hình ảnh */}
              {vcnv.subView === 'hinh-anh' && (
                <div className="grid grid-cols-1 items-start gap-2.5 lg:grid-cols-[1fr_240px]">
                  <div className="relative mx-auto aspect-video max-h-[340px] w-full overflow-hidden rounded-lg border border-slate-700 bg-[#0B1120]">
                    {vcnvImageLink ? (
                      <img
                        src={vcnvImageLink}
                        alt="Preview ảnh VCNV"
                        className="absolute inset-0 h-full w-full bg-black object-fill"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-xs text-slate-500">
                        Chưa có link ảnh chướng ngại vật trong file Excel
                      </div>
                    )}

                    <svg
                      viewBox="0 0 160 90"
                      preserveAspectRatio="none"
                      className="absolute inset-0 h-full w-full"
                    >
                      {vcnv.pieces.slice(0, VCNV_ROW_COUNT).map((shape, idx) => {
                        const pieceIdx = Math.max(
                          0,
                          Math.min(VCNV_ROW_COUNT - 1, shape.pieceNumber - 1),
                        );
                        const isRevealed = Boolean(vcnv.revealedPieces[pieceIdx]);
                        return (
                          <path
                            key={idx}
                            role="button"
                            tabIndex={0}
                            aria-label={`Miếng ghép ${shape.pieceNumber}`}
                            onClick={() => {
                              clientRef.current?.toggleVcnvPiece(pieceIdx);
                              if (!isRevealed) {
                                clientRef.current?.playAudio(
                                  VCNV_AUDIO.openPiece,
                                  {
                                    channel: 'sfx',
                                  },
                                );
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                clientRef.current?.toggleVcnvPiece(pieceIdx);
                                if (!isRevealed) {
                                  clientRef.current?.playAudio(
                                    VCNV_AUDIO.openPiece,
                                    {
                                      channel: 'sfx',
                                    },
                                  );
                                }
                              }
                            }}
                            d={shape.path}
                            fill={isRevealed ? '#0F172A' : '#1E40AF'}
                            fillOpacity={isRevealed ? 0.2 : 1}
                            stroke="#FFFFFF"
                            strokeOpacity={isRevealed ? 0.45 : 0.85}
                            strokeWidth={1.75}
                            vectorEffect="non-scaling-stroke"
                            className="cursor-pointer transition-opacity hover:fill-orange-400"
                          />
                        );
                      })}
                    </svg>

                    <div className="pointer-events-none absolute inset-0">
                      {vcnv.pieces.slice(0, VCNV_ROW_COUNT).map((shape, idx) => {
                        const pieceIdx = Math.max(
                          0,
                          Math.min(VCNV_ROW_COUNT - 1, shape.pieceNumber - 1),
                        );
                        const isRevealed = Boolean(vcnv.revealedPieces[pieceIdx]);
                        if (isRevealed) return null;
                        return (
                          <span
                            key={idx}
                            style={{
                              left: `${shape.cx}%`,
                              top: `${shape.cy}%`,
                              transform: 'translate(-50%, -50%)',
                              color: '#FFFFFF',
                              textShadow: '0 2px 6px rgba(0, 0, 0, 0.75)',
                            }}
                            className="absolute font-display text-2xl font-black leading-none sm:text-3xl"
                          >
                            {shape.pieceNumber}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2.5 rounded-lg border border-slate-800 bg-[#0B1120] p-2.5">
                    <div className="text-[11px] text-slate-400">
                      Điều khiển 8 miếng ghép
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      {Array.from({ length: VCNV_ROW_COUNT }, (_, idx) => {
                        const isRevealed = Boolean(vcnv.revealedPieces[idx]);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              clientRef.current?.toggleVcnvPiece(idx);
                              if (!isRevealed) {
                                clientRef.current?.playAudio(
                                  VCNV_AUDIO.openPiece,
                                  {
                                    channel: 'sfx',
                                  },
                                );
                              }
                            }}
                            style={{
                              backgroundColor: isRevealed ? '#166534' : '#1E40AF',
                              color: '#FFFFFF',
                            }}
                            className="min-h-[32px] rounded-md border border-slate-700 text-xs"
                          >
                            {idx + 1}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          clientRef.current?.setAllVcnvPieces(true)
                        }
                        style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                        className="min-h-[32px] rounded-md border border-emerald-900 px-2 py-1 text-xs"
                      >
                        Mở tất cả
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          clientRef.current?.setAllVcnvPieces(false)
                        }
                        style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                        className="min-h-[32px] rounded-md border border-red-900 px-2 py-1 text-xs"
                      >
                        Đóng tất cả
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          clientRef.current?.randomizeVcnvPieces()
                        }
                        style={{ backgroundColor: '#3730A3', color: '#FFFFFF' }}
                        className="col-span-2 min-h-[32px] rounded-md border border-indigo-900 px-2 py-1 text-xs"
                      >
                        Đảo ngẫu nhiên số 1–8
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          clientRef.current?.playAudio(VCNV_AUDIO.final15s, {
                            channel: 'bgm',
                          })
                        }
                        style={{ backgroundColor: '#CA8A04', color: '#000000' }}
                        className="min-h-[34px] rounded-md border border-yellow-500 px-2 py-1 text-xs font-semibold"
                      >
                        15s cuối
                      </button>
                      <button
                        type="button"
                        onClick={() => clientRef.current?.closeVcnvQuestion()}
                        style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                        className="min-h-[34px] rounded-md border border-slate-600 px-2 py-1 text-xs"
                      >
                        Đóng câu hỏi
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Cột 2: Điểm thí sinh + Thứ tự bấm chuông */}
            <div className="space-y-3">
              <aside
                aria-labelledby="vcnv-scores-heading"
                className="space-y-2.5 rounded-xl border border-slate-800 bg-[#111827] p-3"
              >
                <h2
                  id="vcnv-scores-heading"
                  className="border-b border-slate-800 pb-2 font-display text-sm text-white"
                >
                  Điểm thí sinh
                </h2>

                <div className="flex flex-col gap-1.5">
                  {kdPlayerIndices.map((idx) => {
                    const pName =
                      syncState.showData.players[idx]?.trim() ||
                      `Player ${idx + 1}`;
                    const pScore = Number(syncState.showData.scores[idx] ?? 0);
                    const isHighlighted = vcnvFastestBuzz?.playerIndex === idx;
                    const bgColor = isHighlighted ? '#F472B6' : '#1E40AF';
                    const textColor = getContrastTextForColors([bgColor]);

                    return (
                      <div key={idx} className="flex items-center gap-1">
                        <div
                          style={{ backgroundColor: bgColor, color: textColor }}
                          className={`flex min-h-[34px] min-w-0 flex-1 items-center justify-between gap-1.5 rounded-md border px-2.5 py-1 transition-colors duration-150 ${
                            isHighlighted
                              ? 'border-white ring-2 ring-white/50'
                              : 'border-blue-400/60'
                          }`}
                        >
                          <span className="truncate font-display text-xs">
                            {pName}
                          </span>
                          <span className="shrink-0 font-mono-tabular text-xs font-semibold">
                            {pScore}
                          </span>
                        </div>

                        <div className="flex shrink-0 items-center gap-0.5">
                          {[80, 50, 30, 15, 10].map((pts) => (
                            <button
                              key={pts}
                              type="button"
                              onClick={() => handleAddScore(idx, pts)}
                              style={{
                                backgroundColor: '#166534',
                                color: '#FFFFFF',
                              }}
                              className="min-h-[34px] min-w-[32px] rounded-md border border-emerald-900 px-1 py-0.5 font-mono-tabular text-[11px] transition-colors"
                            >
                              +{pts}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </aside>

              {/* Thứ tự bấm chuông (số giây ít hơn hiện lên trước) */}
              <aside
                aria-labelledby="vcnv-buzz-order-heading"
                className="space-y-2 rounded-xl border border-slate-800 bg-[#111827] p-3"
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
                  <h2
                    id="vcnv-buzz-order-heading"
                    className="font-display text-sm text-white"
                  >
                    Thứ tự bấm chuông
                  </h2>
                  <span className="font-mono-tabular text-[11px] text-slate-400">
                    {vcnvSortedBuzzes.length} lượt
                  </span>
                </div>

                {vcnvSortedBuzzes.length === 0 ? (
                  <div className="rounded-md border border-slate-800 bg-[#0B1120] px-2.5 py-2 text-xs text-slate-400">
                    Chưa có thí sinh bấm chuông
                  </div>
                ) : (
                  <ol className="space-y-1">
                    {vcnvSortedBuzzes.map((entry, rankIdx) => {
                      const pName =
                        syncState.showData.players[entry.playerIndex]?.trim() ||
                        entry.playerName ||
                        `Player ${entry.playerIndex + 1}`;
                      const isFirst = rankIdx === 0;
                      return (
                        <li
                          key={`${entry.playerIndex}-${entry.timestamp}`}
                          className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs ${
                            isFirst
                              ? 'border-purple-500/80 bg-purple-950/50 text-white'
                              : 'border-slate-800 bg-[#0B1120] text-slate-200'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span
                              className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded font-mono-tabular text-[10px] font-semibold ${
                                isFirst
                                  ? 'bg-purple-600 text-white'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {rankIdx + 1}
                            </span>
                            <span className="truncate font-display text-xs">
                              {pName}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono-tabular text-xs font-semibold text-emerald-400">
                            {(entry.timeMs / 1000).toFixed(3)}s
                          </span>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </aside>
            </div>

            {/* Cột 3: Soundboard VCNV tách riêng */}
            <aside
              aria-labelledby="vcnv-soundboard-heading"
              className="space-y-2.5 rounded-xl border border-slate-800 bg-[#111827] p-3"
            >
              <h2
                id="vcnv-soundboard-heading"
                className="border-b border-slate-800 pb-2 font-display text-sm text-white"
              >
                Soundboard
              </h2>

              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(VCNV_AUDIO.intro, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                  className="min-h-[36px] w-full whitespace-nowrap rounded-md border border-blue-900 px-3 py-1.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  Intro
                </button>

                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(VCNV_AUDIO.intro2, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#1D4ED8', color: '#FFFFFF' }}
                  className="min-h-[36px] w-full whitespace-nowrap rounded-md border border-blue-900 px-3 py-1.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  Intro 2
                </button>

                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(VCNV_AUDIO.sub1, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#4338CA', color: '#FFFFFF' }}
                  className="min-h-[36px] w-full whitespace-nowrap rounded-md border border-indigo-900 px-3 py-1.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  Sub 1
                </button>

                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(VCNV_AUDIO.sub2, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#6D28D9', color: '#FFFFFF' }}
                  className="min-h-[36px] w-full whitespace-nowrap rounded-md border border-violet-900 px-3 py-1.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500"
                >
                  Sub 2
                </button>

                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(VCNV_AUDIO.key, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#0F766E', color: '#FFFFFF' }}
                  className="min-h-[36px] w-full whitespace-nowrap rounded-md border border-teal-900 px-3 py-1.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
                >
                  Số chữ cái
                </button>

                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(VCNV_AUDIO.dungCnv, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                  className="min-h-[36px] w-full whitespace-nowrap rounded-md border border-emerald-900 px-3 py-1.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  Đúng CNV
                </button>

                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(VCNV_AUDIO.blank, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                  className="min-h-[36px] w-full whitespace-nowrap rounded-md border border-slate-600 px-3 py-1.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                >
                  Ô trống
                </button>

                <button
                  type="button"
                  onClick={() => clientRef.current?.stopAllAudio()}
                  style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                  className="min-h-[36px] w-full whitespace-nowrap rounded-md border border-red-900 px-3 py-1.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                >
                  Dừng tất cả âm thanh
                </button>
              </div>
            </aside>
          </div>
        )}

        {syncState.view === 'tang-toc' && (
          <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-start gap-3 lg:grid-cols-[1fr_430px_170px]">
            {/* Cột 1: Điều khiển chính Tăng tốc (2 View con: Câu hỏi, Đáp án) */}
            <section
              aria-labelledby="tang-toc-heading"
              className="space-y-3 rounded-xl border border-slate-800 bg-[#111827] p-3.5"
            >
              {/* Hàng trên: Tiêu đề + 2 nút View con + Đồng hồ + Trạng thái đáp án */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2
                    id="tang-toc-heading"
                    className="mr-1 font-display text-sm text-white"
                  >
                    Vòng 3: Tăng tốc
                  </h2>
                  {TANG_TOC_SUB_VIEWS.map((sv) => {
                    const isSubActive = tt.subView === sv.id;
                    return (
                      <button
                        key={sv.id}
                        type="button"
                        data-controller-view-btn="true"
                        aria-pressed={isSubActive}
                        onClick={() => {
                          clientRef.current?.setTangTocSubView(sv.id);
                          if (sv.id === 'dap-an') {
                            clientRef.current?.playAudio(TT_AUDIO.showAns, {
                              channel: 'sfx',
                            });
                          }
                        }}
                        className={`min-h-[32px] whitespace-nowrap rounded-md border px-2.5 py-1 text-xs transition-colors duration-150 ${
                          isSubActive
                            ? 'border-purple-400 bg-purple-600 text-white'
                            : 'border-slate-700 bg-[#0B1120] text-slate-200'
                        }`}
                      >
                        {sv.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="rounded-md border border-purple-500 bg-purple-950/60 px-2.5 py-1 font-mono-tabular text-xs font-semibold text-purple-200">
                    {(ttDisplayMs / 1000).toFixed(1)}s
                  </div>
                  <div
                    style={{
                      backgroundColor: isAnswerOpen ? '#166534' : '#991B1B',
                      color: '#FFFFFF',
                    }}
                    className="rounded-md border border-white/20 px-2.5 py-1 text-[11px]"
                  >
                    Đáp án: {isAnswerOpen ? 'Mở' : 'Khóa'}
                  </div>
                </div>
              </div>

              {/* Sub-view 1: Câu hỏi */}
              {tt.subView === 'cau-hoi' && (
                <div className="space-y-3">
                  {/* Chọn câu hỏi Tăng tốc */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-xs text-slate-400">
                      Chọn câu:
                    </span>
                    {Array.from({ length: ttQuestionSlots }, (_, idx) => {
                      const isActive = tt.questionIndex === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() =>
                            clientRef.current?.selectTangTocQuestion(idx)
                          }
                          style={{
                            backgroundColor: isActive ? '#7E22CE' : '#1E293B',
                            color: '#FFFFFF',
                          }}
                          className={`min-h-[30px] rounded-md border px-3 py-1 text-xs transition-colors ${
                            isActive
                              ? 'border-purple-300 ring-1 ring-purple-300'
                              : 'border-slate-700'
                          }`}
                        >
                          Câu {idx + 1}
                        </button>
                      );
                    })}
                  </div>

                  {/* Thông tin câu hỏi đang chọn */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0B1120] p-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-[11px] text-slate-400">
                        Câu {tt.questionIndex + 1} · Thời gian đang đặt:{' '}
                        <span className="font-semibold text-purple-300">
                          {tt.durationSec} giây
                        </span>
                      </div>
                      <div className="text-sm text-white">
                        {ttSelectedItem?.question ||
                          'Chưa có câu hỏi cho lượt này.'}
                      </div>
                      {ttSelectedItem?.answer && (
                        <div className="text-xs text-emerald-400">
                          Đáp án: {ttSelectedItem.answer}
                        </div>
                      )}
                      <div className="truncate text-[11px] text-slate-400">
                        Media:{' '}
                        <span className="text-slate-200">
                          {ttSelectedItem?.mediaLink || 'Không có link media'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs">
                        <span className="text-slate-400">
                          Trạng thái graphic câu hỏi:
                        </span>
                        <span
                          className={
                            tt.questionGraphicVisible
                              ? 'font-semibold text-emerald-400'
                              : 'font-semibold text-rose-400'
                          }
                        >
                          {tt.questionGraphicVisible ? 'Đang hiện' : 'Đang ẩn'}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="text-slate-400">Nội dung:</span>
                        <span
                          className={
                            tt.questionVisible
                              ? 'font-semibold text-emerald-400'
                              : 'font-semibold text-amber-400'
                          }
                        >
                          {tt.questionVisible ? 'Đang hiện' : 'Đang ẩn'}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="text-slate-400">Media:</span>
                        <span
                          className={
                            tt.mediaVisible
                              ? 'font-semibold text-emerald-400'
                              : 'font-semibold text-amber-400'
                          }
                        >
                          {tt.mediaVisible ? 'Đang hiện' : 'Đang ẩn'}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-xs text-slate-400">Đồng hồ:</span>
                      <span className="rounded-lg border border-purple-500 bg-purple-950/60 px-3 py-1 font-mono-tabular text-lg text-purple-200">
                        {(ttDisplayMs / 1000).toFixed(1)}s
                      </span>
                    </div>
                  </div>

                  {/* Hàng nút 1: Graphic + Animation + Nội dung câu hỏi + Media */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.toggleTangTocQuestionGraphic()
                      }
                      style={{
                        backgroundColor: tt.questionGraphicVisible
                          ? '#3730A3'
                          : '#115E59',
                        color: '#FFFFFF',
                      }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-slate-700 px-3 py-1 text-xs"
                    >
                      {tt.questionGraphicVisible
                        ? 'Ẩn graphic câu hỏi'
                        : 'Hiện graphic câu hỏi'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.animateTangTocQuestion();
                        clientRef.current?.playAudio(TT_AUDIO.openQues, {
                          channel: 'sfx',
                        });
                      }}
                      style={{ backgroundColor: '#7C3AED', color: '#FFFFFF' }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-violet-900 px-3 py-1 text-xs"
                    >
                      Chạy animation câu hỏi
                    </button>

                    <button
                      type="button"
                      onClick={() => clientRef.current?.toggleTangTocQuestion()}
                      style={{
                        backgroundColor: tt.questionVisible
                          ? '#92400E'
                          : '#0F766E',
                        color: '#FFFFFF',
                      }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-slate-700 px-3 py-1 text-xs"
                    >
                      {tt.questionVisible
                        ? 'Ẩn nội dung câu hỏi'
                        : 'Hiện nội dung câu hỏi'}
                    </button>

                    <button
                      type="button"
                      onClick={() => clientRef.current?.toggleTangTocMedia()}
                      style={{
                        backgroundColor: tt.mediaVisible
                          ? '#065F46'
                          : '#9F1239',
                        color: '#FFFFFF',
                      }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-slate-700 px-3 py-1 text-xs"
                    >
                      {tt.mediaVisible ? 'Ẩn Media' : 'Hiện Media'}
                    </button>
                  </div>

                  {/* Hàng nút 2: Dropdown thời gian + Set + Chạy Media và tính giờ + Tính giờ */}
                  <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-800 pt-2.5">
                    <label
                      htmlFor="tt-duration-select"
                      className="text-xs text-slate-300"
                    >
                      Thời gian trả lời:
                    </label>
                    <select
                      id="tt-duration-select"
                      value={ttDraftDuration}
                      onChange={(e) =>
                        setTtDraftDuration(
                          Number(e.target.value) as TangTocDurationSec,
                        )
                      }
                      className="min-h-[34px] rounded-md border border-slate-700 bg-[#0B1120] px-2.5 py-1 text-xs text-white focus:border-purple-400 focus:outline-none"
                    >
                      <option value={20}>20 giây</option>
                      <option value={30}>30 giây</option>
                      <option value={40}>40 giây</option>
                    </select>

                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.setTangTocDuration(ttDraftDuration)
                      }
                      style={{ backgroundColor: '#0F766E', color: '#FFFFFF' }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-teal-900 px-3 py-1 text-xs"
                    >
                      Set
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.runTangTocMediaAndTimer();
                        clientRef.current?.playAudio(
                          getTangTocTimerAudio(tt.durationSec),
                          {
                            channel: 'bgm',
                          },
                        );
                      }}
                      style={{ backgroundColor: '#6B21A8', color: '#FFFFFF' }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-purple-500 px-3 py-1 text-xs"
                    >
                      Chạy Media và tính giờ
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.startTangTocTimer();
                        clientRef.current?.playAudio(
                          getTangTocTimerAudio(tt.durationSec),
                          {
                            channel: 'bgm',
                          },
                        );
                      }}
                      style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-emerald-900 px-3 py-1 text-xs"
                    >
                      Tính giờ
                    </button>
                  </div>

                  {/* Hàng nút 3: Hiện đáp án + Đúng/Sai + Mở/Khóa/Xóa đáp án */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          clientRef.current?.showTangTocAnswers();
                          clientRef.current?.playAudio(TT_AUDIO.showAns, {
                            channel: 'sfx',
                          });
                        }}
                        style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                        className="min-h-[34px] whitespace-nowrap rounded-md border border-blue-900 px-3 py-1 text-xs"
                      >
                        Hiện đáp án
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          clientRef.current?.playAudio(TT_AUDIO.correct, {
                            channel: 'sfx',
                          })
                        }
                        style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                        className="min-h-[34px] whitespace-nowrap rounded-md border border-emerald-900 px-3 py-1 text-xs"
                      >
                        Đúng
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          clientRef.current?.playAudio(TT_AUDIO.wrong, {
                            channel: 'sfx',
                          })
                        }
                        style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                        className="min-h-[34px] whitespace-nowrap rounded-md border border-red-900 px-3 py-1 text-xs"
                      >
                        Sai
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          clientRef.current?.setRoundLock(
                            'answer',
                            'round3',
                            !isAnswerOpen,
                          )
                        }
                        style={{
                          backgroundColor: isAnswerOpen ? '#991B1B' : '#166534',
                          color: '#FFFFFF',
                        }}
                        className="min-h-[34px] whitespace-nowrap rounded-md border border-slate-700 px-3 py-1 text-xs"
                      >
                        {isAnswerOpen ? 'Khóa đáp án' : 'Mở đáp án'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          clientRef.current?.clearMonitor('answer', 'round3')
                        }
                        style={{ backgroundColor: '#3730A3', color: '#FFFFFF' }}
                        className="min-h-[34px] whitespace-nowrap rounded-md border border-indigo-900 px-3 py-1 text-xs"
                      >
                        Xóa đáp án
                      </button>
                      <button
                        type="button"
                        onClick={() => clientRef.current?.closeTangTocQuestion()}
                        style={{ backgroundColor: '#475569', color: '#FFFFFF' }}
                        className="min-h-[34px] whitespace-nowrap rounded-md border border-slate-500 px-3 py-1 text-xs"
                      >
                        Đóng câu hỏi
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-view 2: Đáp án */}
              {tt.subView === 'dap-an' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => clientRef.current?.animateTangTocAnswers()}
                      style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-blue-900 px-3.5 py-1 text-xs"
                    >
                      Chạy animation trượt
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.clearMonitor('answer', 'round3')
                      }
                      style={{ backgroundColor: '#3730A3', color: '#FFFFFF' }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-indigo-900 px-3.5 py-1 text-xs"
                    >
                      Xóa đáp án vòng 3
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.playAudio(TT_AUDIO.correct, {
                          channel: 'sfx',
                        })
                      }
                      style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-emerald-900 px-3 py-1 text-xs"
                    >
                      Đúng
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.playAudio(TT_AUDIO.wrong, {
                          channel: 'sfx',
                        })
                      }
                      style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-red-900 px-3 py-1 text-xs"
                    >
                      Sai
                    </button>
                    <button
                      type="button"
                      onClick={() => clientRef.current?.closeTangTocQuestion()}
                      style={{ backgroundColor: '#475569', color: '#FFFFFF' }}
                      className="min-h-[34px] whitespace-nowrap rounded-md border border-slate-500 px-3 py-1 text-xs"
                    >
                      Đóng câu hỏi
                    </button>
                  </div>

                  <div className="rounded-lg border border-emerald-900/60 bg-emerald-950/30 px-3 py-2 text-xs">
                    <span className="text-emerald-400">Đáp án chính thức: </span>
                    <span className="font-display text-sm text-emerald-200">
                      {ttSelectedItem?.answer || '—'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                    {ttSortedAnswers.map(({ idx, entry }, rankIdx) => {
                      const pName =
                        syncState.showData.players[idx]?.trim() ||
                        `Player ${idx + 1}`;
                      return (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-800 bg-[#0B1120] p-2.5"
                        >
                          <div className="flex items-center justify-between gap-1 text-xs text-purple-300">
                            <span className="truncate">{pName}</span>
                            {entry && (
                              <span className="shrink-0 font-mono-tabular text-[10px] text-slate-400">
                                #{rankIdx + 1}
                              </span>
                            )}
                          </div>
                          <div className="mt-1 break-words text-sm text-white">
                            {entry ? entry.answer.toUpperCase() : '—'}
                          </div>
                          <div className="mt-1 font-mono-tabular text-[11px] text-emerald-400">
                            {entry
                              ? `${(entry.timeMs / 1000).toFixed(3)}s`
                              : 'Chưa gửi'}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Cột 2: Điểm thí sinh (+40, +30, +25, +20, +15, +10) */}
            <aside
              aria-labelledby="tt-scores-heading"
              className="space-y-2.5 rounded-xl border border-slate-800 bg-[#111827] p-3"
            >
              <h2
                id="tt-scores-heading"
                className="border-b border-slate-800 pb-2 font-display text-sm text-white"
              >
                Điểm số
              </h2>

              <div className="flex flex-col gap-1.5">
                {kdPlayerIndices.map((idx) => {
                  const pName =
                    syncState.showData.players[idx]?.trim() ||
                    `Player ${idx + 1}`;
                  const pScore = Number(syncState.showData.scores[idx] ?? 0);
                  const bgColor = '#581C87';
                  const textColor = getContrastTextForColors([bgColor]);

                  return (
                    <div key={idx} className="flex items-center gap-1">
                      <div
                        style={{ backgroundColor: bgColor, color: textColor }}
                        className="flex min-h-[34px] min-w-0 flex-1 items-center justify-between gap-1.5 rounded-md border border-purple-400/70 px-2.5 py-1"
                      >
                        <span className="truncate font-display text-xs">
                          {pName}
                        </span>
                        <span className="shrink-0 font-mono-tabular text-xs font-semibold">
                          {pScore}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-0.5">
                        {[40, 30, 25, 20, 15, 10].map((pts) => (
                          <button
                            key={pts}
                            type="button"
                            onClick={() => handleAddScore(idx, pts)}
                            style={{
                              backgroundColor: '#166534',
                              color: '#FFFFFF',
                            }}
                            className="min-h-[34px] min-w-[30px] rounded-md border border-emerald-900 px-1 py-0.5 font-mono-tabular text-[11px] transition-colors"
                          >
                            +{pts}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </aside>

            {/* Cột 3: Soundboard Tăng tốc */}
            <aside
              aria-labelledby="tt-soundboard-heading"
              className="space-y-2.5 rounded-xl border border-slate-800 bg-[#111827] p-3"
            >
              <h2
                id="tt-soundboard-heading"
                className="border-b border-slate-800 pb-2 font-display text-sm text-white"
              >
                Soundboard
              </h2>

              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(TT_AUDIO.intro, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#6B21A8', color: '#FFFFFF' }}
                  className="min-h-[38px] w-full whitespace-nowrap rounded-md border border-purple-400 px-3 py-1.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                >
                  Intro
                </button>

                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(TT_AUDIO.sub, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#4C1D95', color: '#FFFFFF' }}
                  className="min-h-[38px] w-full whitespace-nowrap rounded-md border border-violet-500 px-3 py-1.5 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
                >
                  Sub
                </button>
              </div>
            </aside>
          </div>
        )}

        {syncState.view === 've-dich' && (
          <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-start gap-2.5 xl:grid-cols-[minmax(0,1fr)_480px_170px]">
            {/* Cột 1: Điều khiển chính Về đích (3 View con: Bảng, Câu hỏi, Đáp án) */}
            <section
              aria-labelledby="ve-dich-heading"
              className="space-y-2 rounded-xl border border-slate-800 bg-[#111827] p-2.5"
            >
              {/* Hàng trên: Tiêu đề + 3 nút View con + Đồng hồ + Trạng thái Đáp án / Chuông */}
              <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-800 pb-2">
                <div className="flex flex-wrap items-center gap-1">
                  <h2
                    id="ve-dich-heading"
                    className="mr-1 font-display text-sm text-white"
                  >
                    Vòng 4: Về đích
                  </h2>
                  {VE_DICH_SUB_VIEWS.map((sv) => {
                    const isSubActive = vd.subView === sv.id;
                    return (
                      <button
                        key={sv.id}
                        type="button"
                        data-controller-view-btn="true"
                        aria-pressed={isSubActive}
                        onClick={() => {
                          clientRef.current?.setVeDichSubView(sv.id);
                          if (sv.id === 'dap-an') {
                            clientRef.current?.playAudio(VD_AUDIO.showAns, {
                              channel: 'sfx',
                            });
                          }
                        }}
                        className={`min-h-[28px] whitespace-nowrap rounded-md border px-2.5 py-0.5 text-xs transition-colors duration-150 ${
                          isSubActive
                            ? 'border-red-400 bg-red-700 text-white'
                            : 'border-slate-700 bg-[#0B1120] text-slate-200'
                        }`}
                      >
                        {sv.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-1">
                  <div
                    style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}
                    className="rounded border border-slate-600 px-2 py-0.5 font-mono-tabular text-[11px]"
                  >
                    {(vdDisplayMs / 1000).toFixed(2)}s
                  </div>
                  <div
                    style={{
                      backgroundColor: isAnswerOpen ? '#166534' : '#991B1B',
                      color: '#FFFFFF',
                    }}
                    className="rounded border border-white/20 px-2 py-0.5 text-[11px]"
                  >
                    Đáp án: {isAnswerOpen ? 'Mở' : 'Khóa'}
                  </div>
                  <div
                    style={{
                      backgroundColor: isBuzzOpen ? '#6B21A8' : '#334155',
                      color: '#FFFFFF',
                    }}
                    className="rounded border border-white/20 px-2 py-0.5 text-[11px]"
                  >
                    Chuông: {isBuzzOpen ? 'Mở' : 'Khóa'}
                  </div>
                </div>
              </div>

              {/* Luôn hiện ở cả 3 View: Thí sinh lượt về đích + Chế độ Tấn công/Phòng thủ + Chọn nhạc Hiện bảng / Hiện graphic câu hỏi */}
              <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#0B1120] p-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-slate-400">Lượt về đích:</span>
                  {kdPlayerIndices.map((idx) => {
                    const pName =
                      syncState.showData.players[idx]?.trim() ||
                      `Player ${idx + 1}`;
                    const pScore = Number(syncState.showData.scores[idx] ?? 0);
                    const isSelected = vd.selectedPlayerIndex === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() =>
                          clientRef.current?.selectVeDichPlayer(idx)
                        }
                        style={{
                          backgroundColor: isSelected ? '#991B1B' : '#1E293B',
                          color: '#FFFFFF',
                        }}
                        className={`min-h-[28px] whitespace-nowrap rounded border px-2 py-0.5 text-[11px] transition-colors ${
                          isSelected
                            ? 'border-red-300 ring-1 ring-red-300'
                            : 'border-slate-700'
                        }`}
                      >
                        {pName} ({pScore})
                      </button>
                    );
                  })}
                  <span className="ml-auto text-[11px] text-slate-500">
                    {vdItems.length} câu
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-2 border-t border-slate-800/80 pt-1.5 md:grid-cols-2">
                  {/* Chọn chế độ Tấn công / Phòng thủ */}
                  <div className="flex items-center gap-1">
                    <span className="shrink-0 text-[11px] text-slate-400">
                      Chế độ:
                    </span>
                    <button
                      type="button"
                      aria-pressed={vd.mode === 'tan-cong'}
                      onClick={() =>
                        clientRef.current?.setVeDichMode('tan-cong')
                      }
                      style={{
                        backgroundColor:
                          vd.mode === 'tan-cong' ? '#991B1B' : '#1E293B',
                        color: '#FFFFFF',
                      }}
                      className={`min-h-[28px] flex-1 whitespace-nowrap rounded border px-2 py-0.5 text-[11px] transition-colors ${
                        vd.mode === 'tan-cong'
                          ? 'border-red-300 ring-1 ring-red-300'
                          : 'border-slate-700'
                      }`}
                    >
                      Tấn công
                    </button>
                    <button
                      type="button"
                      aria-pressed={vd.mode === 'phong-thu'}
                      onClick={() =>
                        clientRef.current?.setVeDichMode('phong-thu')
                      }
                      style={{
                        backgroundColor:
                          vd.mode === 'phong-thu' ? '#1E40AF' : '#1E293B',
                        color: '#FFFFFF',
                      }}
                      className={`min-h-[28px] flex-1 whitespace-nowrap rounded border px-2 py-0.5 text-[11px] transition-colors ${
                        vd.mode === 'phong-thu'
                          ? 'border-blue-300 ring-1 ring-blue-300'
                          : 'border-slate-700'
                      }`}
                    >
                      Phòng thủ
                    </button>
                  </div>

                  {/* Set đồng hồ (10 giây, 15 giây, 20 giây, 30 giây) */}
                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor="vd-clock-duration-select"
                      className="shrink-0 text-[11px] text-slate-400"
                    >
                      Set đồng hồ:
                    </label>
                    <select
                      id="vd-clock-duration-select"
                      aria-label="Set đồng hồ"
                      value={vd.clockDurationSec ?? 15}
                      onChange={(e) =>
                        clientRef.current?.setVeDichClockDuration(
                          Number(e.target.value) as VeDichClockDurationSec,
                        )
                      }
                      className="min-h-[28px] min-w-0 flex-1 rounded border border-slate-700 bg-[#111827] px-2 py-0.5 text-[11px] text-slate-100 focus:border-red-400 focus:outline-none"
                    >
                      <option value={10}>10 giây</option>
                      <option value={15}>15 giây</option>
                      <option value={20}>20 giây</option>
                      <option value={30}>30 giây</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.setVeDichClockDuration(
                          (vd.clockDurationSec ?? 15) as VeDichClockDurationSec,
                        )
                      }
                      style={{ backgroundColor: '#0F766E', color: '#FFFFFF' }}
                      className="min-h-[28px] shrink-0 whitespace-nowrap rounded border border-teal-700 px-2.5 py-0.5 text-[11px]"
                    >
                      Set
                    </button>
                  </div>

                  {/* Chọn nhạc Hiện bảng */}
                  <label className="flex items-center gap-1.5">
                    <span className="shrink-0 text-[11px] text-slate-400">
                      Nhạc bảng:
                    </span>
                    <select
                      aria-label="Chọn nhạc Hiện bảng"
                      value={vd.boardMusic}
                      onChange={(e) =>
                        clientRef.current?.setVeDichBoardMusic(
                          e.target.value as VeDichBoardMusic,
                        )
                      }
                      className="min-h-[28px] min-w-0 flex-1 rounded border border-slate-700 bg-[#111827] px-2 py-0.5 text-[11px] text-slate-100 focus:border-red-400 focus:outline-none"
                    >
                      <option value="music1">Nhạc 1 (VĐ/ShowBoard.ogg)</option>
                      <option value="music2">Nhạc 2 (VĐ/ShowBoard2.ogg)</option>
                    </select>
                  </label>

                  {/* Chọn nhạc Hiện graphic câu hỏi */}
                  <label className="flex items-center gap-1.5">
                    <span className="shrink-0 text-[11px] text-slate-400">
                      Nhạc câu hỏi:
                    </span>
                    <select
                      aria-label="Chọn nhạc Hiện graphic câu hỏi"
                      value={vd.questionMusic}
                      onChange={(e) =>
                        clientRef.current?.setVeDichQuestionMusic(
                          e.target.value as VeDichQuestionMusic,
                        )
                      }
                      className="min-h-[28px] min-w-0 flex-1 rounded border border-slate-700 bg-[#111827] px-2 py-0.5 text-[11px] text-slate-100 focus:border-red-400 focus:outline-none"
                    >
                      <option value="music1">Nhạc 1 (VĐ/OpenQues.mpeg)</option>
                      <option value="music2">Nhạc 2 (VĐ/OpenQues.ogg)</option>
                    </select>
                  </label>
                </div>
              </div>

              {/* Sub-view 1: Bảng (36 câu hỏi 6×6) */}
              {vd.subView === 'bang' && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B1120] px-2.5 py-1.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          clientRef.current?.toggleVeDichBoardGraphic()
                        }
                        style={{
                          backgroundColor: vd.boardGraphicVisible
                            ? '#166534'
                            : '#334155',
                          color: '#FFFFFF',
                        }}
                        className="min-h-[28px] whitespace-nowrap rounded border border-white/20 px-2.5 py-0.5 text-xs"
                      >
                        {vd.boardGraphicVisible ? 'Ẩn bảng' : 'Hiện bảng'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          clientRef.current?.animateVeDichBoard();
                          clientRef.current?.playAudio(
                            getVeDichBoardAudio(vd.boardMusic),
                            { channel: 'bgm' },
                          );
                        }}
                        style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                        className="min-h-[28px] whitespace-nowrap rounded border border-red-400 px-2.5 py-0.5 text-xs"
                      >
                        Chạy animation bảng
                      </button>

                      <button
                        type="button"
                        onClick={() => clientRef.current?.resetVeDichBoard()}
                        style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                        className="min-h-[28px] whitespace-nowrap rounded border border-slate-600 px-2.5 py-0.5 text-xs"
                      >
                        Reset bảng
                      </button>
                    </div>

                    {vdSelectedItem && (
                      <div className="text-[11px] text-slate-300">
                        Đang chọn:{' '}
                        <span className="text-red-300">
                          Câu {vd.questionIndex + 1}
                        </span>{' '}
                        · {vdSelectedItem.category || 'Chung'} ·{' '}
                        {vdSelectedItem.points ? `${vdSelectedItem.points}đ` : '—'}
                      </div>
                    )}
                  </div>

                  {/* Lưới 6x6 đánh số từ 1 đến 36 */}
                  <div className="grid grid-cols-6 gap-1 rounded-lg border border-slate-800 bg-[#0B1120] p-2">
                    {Array.from(
                      { length: VE_DICH_BOARD_CELL_COUNT },
                      (_, cellIdx) => {
                        const item = vdItems[cellIdx];
                        const isRevealed = Boolean(
                          vd.revealedBoardCells?.[cellIdx],
                        );
                        const isSelected = vd.questionIndex === cellIdx;
                        const pointTheme = getVeDichPointTheme(
                          item?.points ?? '',
                        );
                        const bgColor = isRevealed ? pointTheme.bg : '#1E293B';
                        const textColor = isRevealed
                          ? pointTheme.text
                          : '#FFFFFF';

                        return (
                          <button
                            key={cellIdx}
                            type="button"
                            onClick={() => {
                              clientRef.current?.selectVeDichBoardCell(cellIdx);
                              clientRef.current?.playAudio(VD_AUDIO.choose, {
                                channel: 'sfx',
                              });
                            }}
                            style={{
                              backgroundColor: bgColor,
                              color: textColor,
                              borderColor: isSelected
                                ? '#FFFFFF'
                                : isRevealed
                                  ? pointTheme.border
                                  : '#475569',
                            }}
                            className={`flex min-h-[42px] flex-col items-center justify-center rounded border px-1 py-0.5 text-center transition-colors ${
                              isSelected ? 'ring-2 ring-white' : ''
                            }`}
                          >
                            <span className="font-mono-tabular text-[11px] font-bold leading-tight">
                              {isRevealed
                                ? item?.points
                                  ? `${item.points} điểm`
                                  : '—'
                                : cellIdx + 1}
                            </span>
                            {isRevealed && (
                              <span className="line-clamp-1 w-full text-[10px] leading-tight">
                                {item?.category || '—'}
                              </span>
                            )}
                          </button>
                        );
                      },
                    )}
                  </div>

                  {/* Nhóm nút Hiện đáp án, Đúng/Sai, Khóa chuông đối với, Đóng câu hỏi + Mở/Khóa thủ công */}
                  <div className="flex flex-wrap items-center gap-1 border-t border-slate-800 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.showVeDichAnswers();
                        clientRef.current?.playAudio(VD_AUDIO.showAns, {
                          channel: 'sfx',
                        });
                      }}
                      style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-red-400 px-2.5 py-0.5 text-[11px]"
                    >
                      Hiện đáp án
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.playAudio(VD_AUDIO.correct, {
                          channel: 'sfx',
                        })
                      }
                      style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-emerald-700 px-2.5 py-0.5 text-[11px]"
                    >
                      Đúng
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.playAudio(VD_AUDIO.wrong, {
                          channel: 'sfx',
                        })
                      }
                      style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-red-800 px-2.5 py-0.5 text-[11px]"
                    >
                      Sai
                    </button>

                    <button
                      type="button"
                      onClick={openVdLockBuzzPopup}
                      style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-slate-500 px-2.5 py-0.5 text-[11px]"
                    >
                      Khóa chuông đối với
                    </button>

                    <button
                      type="button"
                      onClick={() => clientRef.current?.closeVeDichQuestion()}
                      style={{ backgroundColor: '#475569', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-slate-500 px-2.5 py-0.5 text-[11px]"
                    >
                      Đóng câu hỏi
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.setRoundLock(
                          'answer',
                          'round4',
                          !isAnswerOpen,
                        )
                      }
                      style={{
                        backgroundColor: isAnswerOpen ? '#991B1B' : '#166534',
                        color: '#FFFFFF',
                      }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-slate-700 px-2 py-0.5 text-[11px]"
                    >
                      {isAnswerOpen ? 'Khóa đáp án' : 'Mở đáp án'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.clearMonitor('answer', 'round4')
                      }
                      style={{ backgroundColor: '#3730A3', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-indigo-900 px-2 py-0.5 text-[11px]"
                    >
                      Xóa đáp án
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.setRoundLock(
                          'buzz',
                          'round4',
                          !isBuzzOpen,
                        )
                      }
                      style={{
                        backgroundColor: isBuzzOpen ? '#991B1B' : '#6B21A8',
                        color: '#FFFFFF',
                      }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-slate-700 px-2 py-0.5 text-[11px]"
                    >
                      {isBuzzOpen ? 'Khóa chuông' : 'Mở chuông'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.clearMonitor('buzz', 'round4')
                      }
                      style={{ backgroundColor: '#115E59', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-teal-900 px-2 py-0.5 text-[11px]"
                    >
                      Xóa chuông
                    </button>
                  </div>
                </div>
              )}

              {/* Sub-view 2: Câu hỏi */}
              {vd.subView === 'cau-hoi' && (
                <div className="space-y-2">
                  {/* Chọn câu hỏi & Preview đặt cạnh nhau cho gọn */}
                  <div className="grid grid-cols-1 gap-2 lg:grid-cols-[270px_1fr]">
                    <div className="rounded-lg border border-slate-800 bg-[#0B1120] p-2">
                      <div className="mb-1 flex items-center justify-between gap-1 text-[11px] text-slate-400">
                        <span>Chọn câu ({vdItems.length})</span>
                        {vdSelectedItem && (
                          <span className="truncate text-red-300">
                            #{vdSelectedItem.questionNumber || vd.questionIndex + 1}{' '}
                            · {vdSelectedItem.points || '—'}đ
                          </span>
                        )}
                      </div>

                      {vdItems.length > 0 ? (
                        <div className="grid max-h-[104px] grid-cols-4 gap-1 overflow-y-auto pr-0.5">
                          {vdItems.map((item, idx) => {
                            const isActive = vd.questionIndex === idx;
                            return (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => {
                                  clientRef.current?.selectVeDichQuestion(idx);
                                  clientRef.current?.playAudio(VD_AUDIO.choose, {
                                    channel: 'sfx',
                                  });
                                }}
                                style={{
                                  backgroundColor: isActive ? '#991B1B' : '#1E293B',
                                  color: '#FFFFFF',
                                }}
                                className={`min-h-[24px] whitespace-nowrap rounded border px-1 py-0.5 text-[10px] transition-colors ${
                                  isActive
                                    ? 'border-red-300 ring-1 ring-red-300'
                                    : 'border-slate-700'
                                }`}
                              >
                                #{item.questionNumber || idx + 1}·
                                {item.points || '—'}
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-xs text-slate-500">
                          Chưa có đề Về đích.
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col justify-between space-y-1 rounded-lg border border-slate-800 bg-[#0B1120] p-2">
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-400">
                        <span>
                          {vdSelectedItem
                            ? `Câu ${vdSelectedItem.questionNumber || vd.questionIndex + 1} · ${vdSelectedItem.category || 'Chung'} · ${vdSelectedItem.points || '—'}đ`
                            : 'Chưa chọn câu hỏi'}
                        </span>
                        <span className="text-amber-300">
                          {!vd.questionGraphicVisible
                            ? 'Graphic: Ẩn'
                            : !vd.questionVisible
                              ? 'Nội dung: Ẩn'
                              : 'Đang hiện'}
                        </span>
                      </div>
                      <div className="line-clamp-3 text-xs leading-snug text-white">
                        {vdSelectedItem?.question || '—'}
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        {vdSelectedItem?.answer ? (
                          <span className="text-emerald-400">
                            ĐA: {vdSelectedItem.answer}
                          </span>
                        ) : (
                          <span />
                        )}
                        {vdSelectedItem?.mediaLink && (
                          <span className="max-w-[200px] truncate text-slate-400">
                            Media: {vdSelectedItem.mediaLink}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Nhóm nút Graphic & Animation câu hỏi */}
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.toggleVeDichQuestionGraphic()
                      }
                      style={{
                        backgroundColor: vd.questionGraphicVisible
                          ? '#166534'
                          : '#334155',
                        color: '#FFFFFF',
                      }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-white/20 px-2.5 py-0.5 text-[11px]"
                    >
                      {vd.questionGraphicVisible
                        ? 'Ẩn graphic câu hỏi'
                        : 'Hiện graphic câu hỏi'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.animateVeDichQuestion();
                        clientRef.current?.playAudio(
                          getVeDichQuestionAudio(vd.questionMusic),
                          { channel: 'sfx' },
                        );
                      }}
                      style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-red-400 px-2.5 py-0.5 text-[11px]"
                    >
                      Chạy animation câu hỏi
                    </button>

                    <button
                      type="button"
                      onClick={() => clientRef.current?.toggleVeDichQuestion()}
                      style={{
                        backgroundColor: vd.questionVisible
                          ? '#1E40AF'
                          : '#475569',
                        color: '#FFFFFF',
                      }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-white/20 px-2.5 py-0.5 text-[11px]"
                    >
                      {vd.questionVisible
                        ? 'Ẩn nội dung câu hỏi'
                        : 'Hiện nội dung câu hỏi'}
                    </button>

                    <button
                      type="button"
                      aria-pressed={vd.starSelected}
                      onClick={() => {
                        const nextStar = !vd.starSelected;
                        clientRef.current?.toggleVeDichStar(nextStar);
                        if (nextStar) {
                          clientRef.current?.playAudio(VD_AUDIO.star, {
                            channel: 'sfx',
                          });
                        }
                      }}
                      style={{
                        backgroundColor: vd.starSelected ? '#FACC15' : '#78350F',
                        color: vd.starSelected ? '#000000' : '#FFFFFF',
                      }}
                      className={`min-h-[28px] whitespace-nowrap rounded border px-2.5 py-0.5 text-[11px] font-semibold ${
                        vd.starSelected ? 'border-yellow-200 ring-1 ring-yellow-200' : 'border-amber-500'
                      }`}
                    >
                      {vd.starSelected ? 'Bỏ chọn sao' : 'Chọn sao'}
                    </button>
                  </div>

                  {/* Nhóm nút Thời gian suy nghĩ / trả lời / 5 giây bấm chuông */}
                  <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#0B1120] p-2">
                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.startVeDichCountdown(10, 'think');
                        clientRef.current?.playAudio(VD_AUDIO.s10, {
                          channel: 'bgm',
                        });
                      }}
                      style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-slate-600 px-2 py-0.5 text-[11px]"
                    >
                      10 giây suy nghĩ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.startVeDichCountdown(10, 'answer');
                        clientRef.current?.playAudio(VD_AUDIO.s10_1, {
                          channel: 'bgm',
                        });
                      }}
                      style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-blue-400 px-2 py-0.5 text-[11px]"
                    >
                      10 giây trả lời
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.startVeDichCountdown(15, 'think');
                        clientRef.current?.playAudio(VD_AUDIO.s15, {
                          channel: 'bgm',
                        });
                      }}
                      style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-slate-600 px-2 py-0.5 text-[11px]"
                    >
                      15 giây suy nghĩ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.startVeDichCountdown(15, 'answer');
                        clientRef.current?.playAudio(VD_AUDIO.s15_1, {
                          channel: 'bgm',
                        });
                      }}
                      style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-blue-400 px-2 py-0.5 text-[11px]"
                    >
                      15 giây trả lời
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.startVeDichCountdown(20, 'think');
                        clientRef.current?.playAudio(VD_AUDIO.s20, {
                          channel: 'bgm',
                        });
                      }}
                      style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-slate-600 px-2 py-0.5 text-[11px]"
                    >
                      20 giây suy nghĩ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.startVeDichCountdown(20, 'answer');
                        clientRef.current?.playAudio(VD_AUDIO.s20, {
                          channel: 'bgm',
                        });
                      }}
                      style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-blue-400 px-2 py-0.5 text-[11px]"
                    >
                      20 giây trả lời
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.startVeDichCountdown(30, 'think');
                        clientRef.current?.playAudio(VD_AUDIO.s30, {
                          channel: 'bgm',
                        });
                      }}
                      style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-slate-600 px-2 py-0.5 text-[11px]"
                    >
                      30 giây suy nghĩ
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.startVeDichCountdown(30, 'answer');
                        clientRef.current?.playAudio(VD_AUDIO.s30, {
                          channel: 'bgm',
                        });
                      }}
                      style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-blue-400 px-2 py-0.5 text-[11px]"
                    >
                      30 giây trả lời
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.startVeDichCountdown(5, 'buzz');
                        clientRef.current?.playAudio(VD_AUDIO.s5, {
                          channel: 'bgm',
                        });
                      }}
                      style={{ backgroundColor: '#6B21A8', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-purple-400 px-2 py-0.5 text-[11px]"
                    >
                      5 giây bấm chuông
                    </button>
                  </div>

                  {/* Nhóm nút Hiện đáp án, Đúng/Sai, Khóa chuông đối với, Đóng câu hỏi + Mở/Khóa thủ công */}
                  <div className="flex flex-wrap items-center gap-1 border-t border-slate-800 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.showVeDichAnswers();
                        clientRef.current?.playAudio(VD_AUDIO.showAns, {
                          channel: 'sfx',
                        });
                      }}
                      style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-red-400 px-2.5 py-0.5 text-[11px]"
                    >
                      Hiện đáp án
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.playAudio(VD_AUDIO.correct, {
                          channel: 'sfx',
                        })
                      }
                      style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-emerald-700 px-2.5 py-0.5 text-[11px]"
                    >
                      Đúng
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.playAudio(VD_AUDIO.wrong, {
                          channel: 'sfx',
                        })
                      }
                      style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-red-800 px-2.5 py-0.5 text-[11px]"
                    >
                      Sai
                    </button>

                    <button
                      type="button"
                      onClick={openVdLockBuzzPopup}
                      style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-slate-500 px-2.5 py-0.5 text-[11px]"
                    >
                      Khóa chuông đối với
                    </button>

                    <button
                      type="button"
                      onClick={() => clientRef.current?.closeVeDichQuestion()}
                      style={{ backgroundColor: '#475569', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-slate-500 px-2.5 py-0.5 text-[11px]"
                    >
                      Đóng câu hỏi
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.setRoundLock(
                          'answer',
                          'round4',
                          !isAnswerOpen,
                        )
                      }
                      style={{
                        backgroundColor: isAnswerOpen ? '#991B1B' : '#166534',
                        color: '#FFFFFF',
                      }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-slate-700 px-2 py-0.5 text-[11px]"
                    >
                      {isAnswerOpen ? 'Khóa đáp án' : 'Mở đáp án'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.clearMonitor('answer', 'round4')
                      }
                      style={{ backgroundColor: '#3730A3', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-indigo-900 px-2 py-0.5 text-[11px]"
                    >
                      Xóa đáp án
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.setRoundLock(
                          'buzz',
                          'round4',
                          !isBuzzOpen,
                        )
                      }
                      style={{
                        backgroundColor: isBuzzOpen ? '#991B1B' : '#6B21A8',
                        color: '#FFFFFF',
                      }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-slate-700 px-2 py-0.5 text-[11px]"
                    >
                      {isBuzzOpen ? 'Khóa chuông' : 'Mở chuông'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.clearMonitor('buzz', 'round4')
                      }
                      style={{ backgroundColor: '#115E59', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-teal-900 px-2 py-0.5 text-[11px]"
                    >
                      Xóa chuông
                    </button>
                  </div>

                  {vdSortedBuzzes.length > 0 && (
                    <div className="rounded border border-purple-700/60 bg-purple-950/30 px-2.5 py-1 text-[11px] text-purple-200">
                      Giành quyền trả lời:{' '}
                      <span className="font-semibold text-white">
                        {syncState.showData.players[
                          vdSortedBuzzes[0].playerIndex
                        ]?.trim() ||
                          vdSortedBuzzes[0].playerName ||
                          `Player ${vdSortedBuzzes[0].playerIndex + 1}`}
                      </span>{' '}
                      ({(vdSortedBuzzes[0].timeMs / 1000).toFixed(3)}s)
                    </div>
                  )}
                </div>
              )}

              {/* Sub-view 3: Media */}
              {vd.subView === 'media' && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B1120] px-2.5 py-2">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="text-[11px] text-slate-400">
                        {vdSelectedItem
                          ? `Câu ${vdSelectedItem.questionNumber || vd.questionIndex + 1} · ${vdSelectedItem.category || 'Chung'} · ${vdSelectedItem.points || '—'} điểm`
                          : 'Chưa chọn câu hỏi'}
                      </div>
                      <div className="truncate text-[11px] text-slate-300">
                        Media:{' '}
                        <span className="text-slate-100">
                          {vdSelectedItem?.mediaLink?.trim() ||
                            'Không có link media'}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => clientRef.current?.toggleVeDichMedia()}
                        style={{
                          backgroundColor: vd.mediaVisible
                            ? '#166534'
                            : '#334155',
                          color: '#FFFFFF',
                        }}
                        className="min-h-[30px] whitespace-nowrap rounded border border-white/20 px-3 py-1 text-xs"
                      >
                        {vd.mediaVisible ? 'Ẩn media' : 'Hiện media'}
                      </button>

                      <button
                        type="button"
                        disabled={!vdSelectedItem?.mediaLink?.trim()}
                        onClick={() => clientRef.current?.playVeDichMedia()}
                        style={{
                          backgroundColor: vdSelectedItem?.mediaLink?.trim()
                            ? '#991B1B'
                            : '#1E293B',
                          color: '#FFFFFF',
                        }}
                        className="min-h-[30px] whitespace-nowrap rounded border border-red-400 px-3 py-1 text-xs disabled:cursor-not-allowed disabled:border-slate-700 disabled:opacity-50"
                      >
                        Phát media
                      </button>
                    </div>
                  </div>

                  <div className="flex h-52 w-full items-center justify-center overflow-hidden rounded-lg border border-red-800/70 bg-[#0B1120] p-2">
                    {vdSelectedItem?.mediaLink?.trim() ? (
                      vd.mediaVisible ? (
                        <TangTocMediaView
                          src={vdSelectedItem.mediaLink}
                          visible={vd.mediaVisible}
                          playNonce={vd.mediaPlayNonce}
                          playing={vd.mediaPlaying}
                          positionMs={vd.mediaPositionMs}
                          syncedAtPerf={syncState.veDichSyncedAtPerf}
                          muted
                        />
                      ) : (
                        <span className="text-xs text-amber-300">
                          Media đang ẩn trên các màn hình (bấm &quot;Hiện media&quot; hoặc &quot;Phát media&quot;)
                        </span>
                      )
                    ) : (
                      <span className="text-xs text-slate-500">
                        Câu hỏi hiện tại chưa có link media.
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Sub-view 4: Đáp án */}
              {vd.subView === 'dap-an' && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        clientRef.current?.animateVeDichAnswers();
                        clientRef.current?.playAudio(VD_AUDIO.showAns, {
                          channel: 'sfx',
                        });
                      }}
                      style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-red-400 px-2.5 py-0.5 text-[11px]"
                    >
                      Chạy animation trượt
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.playAudio(VD_AUDIO.correct, {
                          channel: 'sfx',
                        })
                      }
                      style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-emerald-700 px-2.5 py-0.5 text-[11px]"
                    >
                      Đúng
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.playAudio(VD_AUDIO.wrong, {
                          channel: 'sfx',
                        })
                      }
                      style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-red-800 px-2.5 py-0.5 text-[11px]"
                    >
                      Sai
                    </button>
                    <button
                      type="button"
                      onClick={openVdLockBuzzPopup}
                      style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-slate-500 px-2.5 py-0.5 text-[11px]"
                    >
                      Khóa chuông đối với
                    </button>
                    <button
                      type="button"
                      onClick={() => clientRef.current?.closeVeDichQuestion()}
                      style={{ backgroundColor: '#475569', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-slate-500 px-2.5 py-0.5 text-[11px]"
                    >
                      Đóng câu hỏi
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.setRoundLock(
                          'answer',
                          'round4',
                          !isAnswerOpen,
                        )
                      }
                      style={{
                        backgroundColor: isAnswerOpen ? '#991B1B' : '#166534',
                        color: '#FFFFFF',
                      }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-slate-700 px-2 py-0.5 text-[11px]"
                    >
                      {isAnswerOpen ? 'Khóa đáp án' : 'Mở đáp án'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.clearMonitor('answer', 'round4')
                      }
                      style={{ backgroundColor: '#3730A3', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-indigo-900 px-2.5 py-0.5 text-[11px]"
                    >
                      Xóa đáp án
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.setRoundLock(
                          'buzz',
                          'round4',
                          !isBuzzOpen,
                        )
                      }
                      style={{
                        backgroundColor: isBuzzOpen ? '#991B1B' : '#6B21A8',
                        color: '#FFFFFF',
                      }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-slate-700 px-2 py-0.5 text-[11px]"
                    >
                      {isBuzzOpen ? 'Khóa chuông' : 'Mở chuông'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.clearMonitor('buzz', 'round4')
                      }
                      style={{ backgroundColor: '#115E59', color: '#FFFFFF' }}
                      className="min-h-[28px] whitespace-nowrap rounded border border-teal-900 px-2.5 py-0.5 text-[11px]"
                    >
                      Xóa chuông
                    </button>
                  </div>

                  <div className="rounded-lg border border-emerald-900/60 bg-emerald-950/30 px-2.5 py-1.5 text-xs">
                    <span className="text-emerald-400">Đáp án chính thức: </span>
                    <span className="font-display text-sm text-emerald-200">
                      {vdSelectedItem?.answer || '—'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-5">
                    {kdPlayerIndices.map((idx) => {
                      const pName =
                        syncState.showData.players[idx]?.trim() ||
                        `Player ${idx + 1}`;
                      const entry = syncState.monitorData.answers.round4.find(
                        (a) => a.playerIndex === idx,
                      );
                      return (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-800 bg-[#0B1120] p-2"
                        >
                          <div className="truncate text-[11px] text-red-300">
                            {pName}
                          </div>
                          <div className="mt-0.5 break-words text-xs text-white">
                            {entry && entry.answer !== ''
                              ? entry.answer.toUpperCase()
                              : '—'}
                          </div>
                          <div className="mt-0.5 font-mono-tabular text-[10px] text-emerald-400">
                            {entry
                              ? `${(entry.timeMs / 1000).toFixed(3)}s`
                              : 'Chưa gửi'}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {vdSortedBuzzes.length > 0 && (
                    <div className="rounded-lg border border-slate-800 bg-[#0B1120] p-2">
                      <div className="mb-1 text-[11px] text-slate-400">
                        Thứ tự bấm chuông:
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {vdSortedBuzzes.map((buzz, rankIdx) => {
                          const bName =
                            syncState.showData.players[buzz.playerIndex]?.trim() ||
                            buzz.playerName ||
                            `Player ${buzz.playerIndex + 1}`;
                          return (
                            <span
                              key={`${buzz.playerIndex}-${buzz.timestamp}`}
                              className="rounded border border-purple-700 bg-purple-950/60 px-2 py-0.5 font-mono-tabular text-[11px] text-purple-200"
                            >
                              #{rankIdx + 1} {bName} (
                              {(buzz.timeMs / 1000).toFixed(3)}s)
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Cột 2: Điểm thí sinh (+80, +60, +40, +30, +20, +10, -5, -10, -15, -20, -30, -40, -60, -80) */}
            <aside
              aria-labelledby="vd-scores-heading"
              className="space-y-2 rounded-xl border border-slate-800 bg-[#111827] p-2.5"
            >
              <h2
                id="vd-scores-heading"
                className="border-b border-slate-800 pb-1.5 font-display text-sm text-white"
              >
                Điểm
              </h2>

              <div className="flex flex-col gap-1.5">
                {kdPlayerIndices.map((idx) => {
                  const pName =
                    syncState.showData.players[idx]?.trim() ||
                    `Player ${idx + 1}`;
                  const pScore = Number(syncState.showData.scores[idx] ?? 0);
                  const bgColor = '#7F1D1D';
                  const textColor = getContrastTextForColors([bgColor]);

                  return (
                    <div key={idx} className="flex items-center gap-1">
                      <div
                        style={{ backgroundColor: bgColor, color: textColor }}
                        className="flex min-h-[54px] min-w-0 flex-1 items-center justify-between gap-1 rounded border border-red-400/70 px-2 py-0.5"
                      >
                        <span className="truncate font-display text-xs">
                          {pName}
                        </span>
                        <span className="shrink-0 font-mono-tabular text-xs font-semibold">
                          {pScore}
                        </span>
                      </div>

                      <div className="grid shrink-0 grid-cols-7 gap-0.5">
                        {vdScoreButtons.map((pts) => {
                          const isPositive = pts > 0;
                          return (
                            <button
                              key={pts}
                              type="button"
                              onClick={() => handleAddScore(idx, pts)}
                              style={{
                                backgroundColor: isPositive
                                  ? '#166534'
                                  : '#991B1B',
                                color: '#FFFFFF',
                              }}
                              className={`min-h-[26px] min-w-[36px] rounded border px-1 py-0.5 font-mono-tabular text-[10px] transition-colors ${
                                isPositive
                                  ? 'border-emerald-900'
                                  : 'border-red-900'
                              }`}
                            >
                              {isPositive ? `+${pts}` : pts}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </aside>

            {/* Cột 3: Soundboard Về đích */}
            <aside
              aria-labelledby="vd-soundboard-heading"
              className="space-y-2 rounded-xl border border-slate-800 bg-[#111827] p-2.5"
            >
              <h2
                id="vd-soundboard-heading"
                className="border-b border-slate-800 pb-1.5 font-display text-sm text-white"
              >
                Soundboard
              </h2>

              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(VD_AUDIO.intro, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                  className="min-h-[30px] w-full whitespace-nowrap rounded border border-red-400 px-2.5 py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                >
                  Intro
                </button>

                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(VD_AUDIO.intro2, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#7F1D1D', color: '#FFFFFF' }}
                  className="min-h-[30px] w-full whitespace-nowrap rounded border border-red-400 px-2.5 py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                >
                  Intro 2
                </button>

                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(VD_AUDIO.showBoard, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                  className="min-h-[30px] w-full whitespace-nowrap rounded border border-blue-400 px-2.5 py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  Hiện bảng
                </button>

                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(VD_AUDIO.showBoard2, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#1E3A8A', color: '#FFFFFF' }}
                  className="min-h-[30px] w-full whitespace-nowrap rounded border border-blue-400 px-2.5 py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  Hiện bảng 2
                </button>

                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(VD_AUDIO.openQues, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#0F766E', color: '#FFFFFF' }}
                  className="min-h-[30px] w-full whitespace-nowrap rounded border border-teal-400 px-2.5 py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
                >
                  Hiện câu hỏi
                </button>

                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(VD_AUDIO.openQues2, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#115E59', color: '#FFFFFF' }}
                  className="min-h-[30px] w-full whitespace-nowrap rounded border border-teal-400 px-2.5 py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
                >
                  Hiện câu hỏi 2
                </button>
              </div>
            </aside>
          </div>
        )}

        {syncState.view === 'bang-diem' && (
          <div className="mx-auto grid max-w-[1440px] grid-cols-1 items-start gap-2.5 xl:grid-cols-[minmax(0,1fr)_220px]">
            <section
              aria-labelledby="bang-diem-heading"
              className="space-y-3 rounded-xl border border-slate-800 bg-[#111827] p-4"
            >
              <h2
                id="bang-diem-heading"
                className="border-b border-slate-800 pb-2 font-display text-sm text-white"
              >
                Bảng điểm tổng kết
              </h2>

              <div
                className={`grid gap-3 ${
                  syncState.showData.hasPlayer5 ? 'grid-cols-5' : 'grid-cols-4'
                }`}
              >
                {kdPlayerIndices.map((idx) => {
                  const pName =
                    syncState.showData.players[idx]?.trim() ||
                    `Player ${idx + 1}`;
                  const pScore = Number(syncState.showData.scores[idx] ?? 0);
                  return (
                    <div
                      key={idx}
                      className="flex flex-col overflow-hidden border border-sky-400/70"
                    >
                      <div
                        style={{ backgroundColor: '#1E3A8A', color: '#FFFFFF' }}
                        className="flex h-11 items-center justify-center border-b border-sky-400/70 px-2 text-center"
                      >
                        <span className="truncate font-display text-xs sm:text-sm">
                          {pName}
                        </span>
                      </div>
                      <div
                        style={{ backgroundColor: '#38BDF8', color: '#000000' }}
                        className="flex h-16 items-center justify-center px-2 text-center"
                      >
                        <span className="font-mono-tabular text-2xl font-black">
                          {pScore}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <aside
              aria-labelledby="tkd-soundboard-heading"
              className="space-y-2 rounded-xl border border-slate-800 bg-[#111827] p-2.5"
            >
              <h2
                id="tkd-soundboard-heading"
                className="border-b border-slate-800 pb-1.5 font-display text-sm text-white"
              >
                Soundboard
              </h2>

              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(TKD_AUDIO.tkd, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                  className="min-h-[34px] w-full whitespace-nowrap rounded border border-blue-400 px-3 py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
                >
                  Tổng kết điểm
                </button>

                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(TKD_AUDIO.first, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                  className="min-h-[34px] w-full whitespace-nowrap rounded border border-red-400 px-3 py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                >
                  Nhất
                </button>

                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(TKD_AUDIO.second, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#6B21A8', color: '#FFFFFF' }}
                  className="min-h-[34px] w-full whitespace-nowrap rounded border border-purple-400 px-3 py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
                >
                  Nhì
                </button>

                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(TKD_AUDIO.third, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                  className="min-h-[34px] w-full whitespace-nowrap rounded border border-emerald-400 px-3 py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  Ba
                </button>

                <button
                  type="button"
                  onClick={() =>
                    clientRef.current?.playAudio(TKD_AUDIO.fourth, {
                      channel: 'bgm',
                    })
                  }
                  style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                  className="min-h-[34px] w-full whitespace-nowrap rounded border border-slate-400 px-3 py-1 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
                >
                  Tư
                </button>
              </div>
            </aside>
          </div>
        )}

        {syncState.view === 'cau-hoi-phu' && (
          <section
            aria-labelledby="chp-heading"
            className="mx-auto max-w-5xl space-y-2.5 rounded-xl border border-slate-800 bg-[#111827] p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h2
                  id="chp-heading"
                  className="font-display text-base text-white"
                >
                  Câu hỏi phụ
                </h2>
                <span className="font-mono-tabular text-xs text-slate-300">
                  Câu {chpItems.length > 0 ? chp.questionIndex + 1 : 0}/
                  {chpItems.length}
                </span>
                <span className="text-[11px] text-slate-400">
                  {chp.questionGraphicVisible ? 'Graphic: Hiện' : 'Graphic: Ẩn'} ·{' '}
                  {chp.questionVisible ? 'Nội dung: Hiện' : 'Nội dung: Ẩn'} ·{' '}
                  {isBuzzOpen ? 'Chuông: Mở' : 'Chuông: Khóa'}
                </span>
              </div>

              <div className="rounded border border-blue-500 bg-blue-950/70 px-3 py-1 font-mono-tabular text-lg font-bold text-blue-200">
                {(chpDisplayMs / 1000).toFixed(1)}s
              </div>
            </div>

            {/* Nhóm nút điều khiển chính của Câu hỏi phụ */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const willShow = !chp.questionGraphicVisible;
                  clientRef.current?.toggleChpQuestionGraphic(willShow);
                  if (willShow) {
                    clientRef.current?.playAudio(CHP_AUDIO.openQues, {
                      channel: 'sfx',
                    });
                  }
                }}
                style={{
                  backgroundColor: chp.questionGraphicVisible
                    ? '#1E40AF'
                    : '#0F766E',
                  color: '#FFFFFF',
                }}
                className="min-h-[34px] whitespace-nowrap rounded border border-white/20 px-3 py-1 text-xs"
              >
                {chp.questionGraphicVisible
                  ? 'Ẩn graphic câu hỏi'
                  : 'Hiện graphic câu hỏi'}
              </button>

              <button
                type="button"
                onClick={() => clientRef.current?.toggleChpQuestion()}
                style={{
                  backgroundColor: chp.questionVisible ? '#065F46' : '#334155',
                  color: '#FFFFFF',
                }}
                className="min-h-[34px] whitespace-nowrap rounded border border-white/20 px-3 py-1 text-xs"
              >
                {chp.questionVisible
                  ? 'Ẩn nội dung câu hỏi'
                  : 'Hiện nội dung câu hỏi'}
              </button>

              <button
                type="button"
                onClick={() => {
                  clientRef.current?.controlChpTimer('start15s');
                  clientRef.current?.playAudio(CHP_AUDIO.s15, {
                    channel: 'bgm',
                  });
                }}
                style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                className="min-h-[34px] whitespace-nowrap rounded border border-emerald-400 px-3.5 py-1 text-xs font-semibold"
              >
                15s
              </button>

              <button
                type="button"
                onClick={() => {
                  clientRef.current?.controlChpTimer('pause');
                  clientRef.current?.pauseBgm();
                }}
                style={{ backgroundColor: '#FACC15', color: '#000000' }}
                className="min-h-[34px] whitespace-nowrap rounded border border-yellow-600 px-3 py-1 text-xs font-semibold"
              >
                Dừng
              </button>

              <button
                type="button"
                onClick={() => {
                  const elapsedSec = Math.max(
                    0,
                    (CHP_TIMER_MS - chpDisplayMs) / 1000,
                  );
                  clientRef.current?.controlChpTimer('resume');
                  if (chpDisplayMs > 0) {
                    clientRef.current?.resumeBgm(CHP_AUDIO.s15, elapsedSec);
                  }
                }}
                style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                className="min-h-[34px] whitespace-nowrap rounded border border-blue-400 px-3 py-1 text-xs font-semibold"
              >
                Tiếp tục
              </button>

              <button
                type="button"
                onClick={() => {
                  clientRef.current?.closeChpQuestion();
                  clientRef.current?.pauseBgm();
                }}
                style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                className="min-h-[34px] whitespace-nowrap rounded border border-red-400 px-3 py-1 text-xs"
              >
                Đóng câu hỏi
              </button>

              <button
                type="button"
                onClick={() => {
                  clientRef.current?.nextChpQuestion();
                  clientRef.current?.pauseBgm();
                }}
                style={{ backgroundColor: '#6B21A8', color: '#FFFFFF' }}
                className="min-h-[34px] whitespace-nowrap rounded border border-purple-400 px-3 py-1 text-xs"
              >
                Câu hỏi mới
              </button>

              <button
                type="button"
                onClick={openChpLockBuzzPopup}
                style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                className="min-h-[34px] whitespace-nowrap rounded border border-slate-500 px-3 py-1 text-xs"
              >
                Khóa chuông đối với
              </button>
            </div>

            {/* Ẩn/Hiện đồ họa cho từng Player + chọn câu nhanh */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-400">
                  Đồ họa Player:
                </span>
                {kdPlayerIndices.map((idx) => {
                  const pName =
                    syncState.showData.players[idx]?.trim() ||
                    `Player ${idx + 1}`;
                  const isVisible = chp.visiblePlayers?.[idx] ?? true;
                  const isLockedBuzz = Boolean(chp.lockedBuzzPlayers?.[idx]);
                  const hasAttempted = Boolean(chp.attemptedBuzzPlayers?.[idx]);
                  const isActiveBuzz = chp.activeBuzzPlayerIndex === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        const next = [
                          ...(chp.visiblePlayers ?? [true, true, true, true, true]),
                        ];
                        next[idx] = !isVisible;
                        clientRef.current?.setChpVisiblePlayers(next);
                      }}
                      aria-pressed={isVisible}
                      style={{
                        backgroundColor: isActiveBuzz
                          ? '#F472B6'
                          : isVisible
                            ? '#1E40AF'
                            : '#1E293B',
                        color: isActiveBuzz ? '#000000' : '#FFFFFF',
                      }}
                      className={`min-h-[30px] whitespace-nowrap rounded border px-2.5 py-1 text-[11px] ${
                        isVisible ? 'border-blue-400' : 'border-slate-700 opacity-70'
                      }`}
                    >
                      {isVisible ? 'Hiện' : 'Ẩn'}: {pName}
                      {isLockedBuzz ? ' (Khóa)' : hasAttempted ? ' (Đã bấm)' : ''}
                    </button>
                  );
                })}
              </div>

              {chpItems.length > 1 && (
                <div className="flex flex-wrap items-center gap-1">
                  {chpItems.map((_, qIdx) => {
                    const isSelected = chp.questionIndex === qIdx;
                    return (
                      <button
                        key={qIdx}
                        type="button"
                        onClick={() => {
                          clientRef.current?.nextChpQuestion(qIdx);
                          clientRef.current?.pauseBgm();
                        }}
                        style={{
                          backgroundColor: isSelected ? '#1E40AF' : '#1E293B',
                          color: '#FFFFFF',
                        }}
                        className={`min-h-[28px] rounded border px-2 py-0.5 font-mono-tabular text-[11px] ${
                          isSelected ? 'border-blue-300' : 'border-slate-700'
                        }`}
                      >
                        Câu {qIdx + 1}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Nội dung câu hỏi, đáp án & trạng thái chuông */}
            <div className="grid grid-cols-1 gap-2 border-t border-slate-800 pt-2 md:grid-cols-[1fr_280px]">
              <div className="space-y-1.5 rounded-lg bg-[#0B1120] px-3 py-2">
                <div className="text-xs leading-snug text-white">
                  {chpSelectedItem?.question ||
                    'Chưa có câu hỏi phụ (hãy bấm "Nhập đề Excel").'}
                </div>
                {chpSelectedItem?.answer && (
                  <div className="text-[11px] text-emerald-400">
                    Đáp án: {chpSelectedItem.answer}
                  </div>
                )}
              </div>

              <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#0B1120] p-2.5">
                <div className="text-[11px] text-slate-300">
                  {chp.activeBuzzPlayerIndex !== null ? (
                    <span className="font-semibold text-pink-300">
                      Đang giữ chuông:{' '}
                      {syncState.showData.players[chp.activeBuzzPlayerIndex]?.trim() ||
                        `Player ${chp.activeBuzzPlayerIndex + 1}`}
                    </span>
                  ) : (
                    <span>Chưa có người giữ chuông</span>
                  )}
                </div>

                {chpSortedBuzzes.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {chpSortedBuzzes.map((buzz, rankIdx) => {
                      const bName =
                        syncState.showData.players[buzz.playerIndex]?.trim() ||
                        buzz.playerName ||
                        `Player ${buzz.playerIndex + 1}`;
                      return (
                        <span
                          key={`${buzz.playerIndex}-${buzz.timestamp}`}
                          className="rounded border border-purple-700 bg-purple-950/60 px-1.5 py-0.5 font-mono-tabular text-[10px] text-purple-200"
                        >
                          #{rankIdx + 1} {bName} ({(buzz.timeMs / 1000).toFixed(3)}s)
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {syncState.view !== 'khoi-dong' &&
          syncState.view !== 'vuot-chuong-ngai-vat' &&
          syncState.view !== 'tang-toc' &&
          syncState.view !== 've-dich' &&
          syncState.view !== 'cau-hoi-phu' &&
          (answerRound !== null || buzzRound !== null) && (
            <section
              aria-labelledby="round-control-heading"
              className="mx-auto max-w-4xl rounded-xl border border-slate-800 bg-[#111827] p-6"
            >
              <h2
                id="round-control-heading"
                className="font-display text-lg text-white"
              >
                Điều khiển vòng: {getViewLabel(syncState.view)}
              </h2>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                {answerRound !== null && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.setRoundLock(
                          'answer',
                          answerRound,
                          !isAnswerOpen,
                        )
                      }
                      style={{
                        backgroundColor: isAnswerOpen ? '#991B1B' : '#166534',
                        color: '#FFFFFF',
                      }}
                      className="min-h-[42px] whitespace-nowrap rounded-lg border border-slate-700 px-4 py-2 text-xs transition-colors duration-150"
                    >
                      {isAnswerOpen ? 'Khóa đáp án' : 'Mở đáp án'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.clearMonitor('answer', answerRound)
                      }
                      style={{ backgroundColor: '#3730A3', color: '#FFFFFF' }}
                      className="min-h-[42px] whitespace-nowrap rounded-lg border border-indigo-900 px-4 py-2 text-xs transition-colors duration-150"
                    >
                      Xóa đáp án vòng này
                    </button>
                  </>
                )}

                {buzzRound !== null && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.setRoundLock(
                          'buzz',
                          buzzRound,
                          !isBuzzOpen,
                        )
                      }
                      style={{
                        backgroundColor: isBuzzOpen ? '#991B1B' : '#6B21A8',
                        color: '#FFFFFF',
                      }}
                      className="min-h-[42px] whitespace-nowrap rounded-lg border border-slate-700 px-4 py-2 text-xs transition-colors duration-150"
                    >
                      {isBuzzOpen ? 'Khóa chuông' : 'Mở chuông'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        clientRef.current?.clearMonitor('buzz', buzzRound)
                      }
                      style={{ backgroundColor: '#115E59', color: '#FFFFFF' }}
                      className="min-h-[42px] whitespace-nowrap rounded-lg border border-teal-900 px-4 py-2 text-xs transition-colors duration-150"
                    >
                      Xóa chuông vòng này
                    </button>
                  </>
                )}
              </div>
            </section>
          )}
          </>
        )}
      </main>

      {/* Popup 1: Nhập tên trận */}
      {activePopup === 'matchName' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setActivePopup(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="popup-match-title"
            className="w-full max-w-md rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="popup-match-title"
              className="font-display text-lg text-white"
            >
              Nhập tên trận
            </h2>

            <div className="mt-4">
              <input
                type="text"
                value={draftMatchName}
                onChange={(e) => setDraftMatchName(e.target.value)}
                placeholder="Nhập tên trận..."
                autoFocus
                className="w-full rounded-lg border border-slate-700 bg-[#0B1120] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setActivePopup(null)}
                style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                className="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs transition-colors"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => void handleSaveMatchName()}
                style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                className="min-h-[40px] rounded-lg border border-blue-900 px-4 py-2 text-xs transition-colors"
              >
                Lưu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup 2: Nhập đề Excel */}
      {activePopup === 'excel' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setActivePopup(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="popup-excel-title"
            className="w-full max-w-lg rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="popup-excel-title"
              className="font-display text-lg text-white"
            >
              Nhập đề Excel
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Chọn file .xlsx theo mẫu 5 sheet: Khởi động, Vượt chướng ngại vật,
              Tăng tốc, Về đích, CHP.
            </p>

            <div className="mt-4">
              <input
                type="file"
                accept=".xlsx,.xls"
                onChange={(e) => void handleExcelFileChange(e)}
                className="block w-full cursor-pointer rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-2.5 text-xs text-slate-200 file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-blue-600 file:px-3 file:py-1.5 file:text-xs file:text-white hover:file:bg-blue-500"
              />
            </div>

            {isParsingExcel && (
              <p className="mt-3 text-xs text-blue-400">Đang đọc dữ liệu Excel...</p>
            )}

            {excelError && (
              <p className="mt-3 rounded-lg border border-red-800/70 bg-red-950/40 px-3 py-2 text-xs text-red-300">
                {excelError}
              </p>
            )}

            {draftQuestionBank && (
              <div className="mt-4 space-y-2 rounded-lg border border-slate-800 bg-[#0B1120] p-3.5 text-xs text-slate-300">
                <div className="text-white">
                  File: {draftQuestionBank.fileName}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 font-mono-tabular text-slate-400">
                  <div className="col-span-2">
                    Khởi động: TS1 ({draftQuestionBank.khoiDong.player1.length}), TS2 (
                    {draftQuestionBank.khoiDong.player2.length}), TS3 (
                    {draftQuestionBank.khoiDong.player3.length}), TS4 (
                    {draftQuestionBank.khoiDong.player4.length})
                    {draftQuestionBank.khoiDong.player5?.length
                      ? `, TS5 (${draftQuestionBank.khoiDong.player5.length})`
                      : ''}
                    , Chung ({draftQuestionBank.khoiDong.common.length})
                  </div>
                  <div>
                    Vượt chướng ngại vật: {draftQuestionBank.vuotChuongNgaiVat.length} câu
                  </div>
                  <div>Tăng tốc: {draftQuestionBank.tangToc.length} câu</div>
                  <div>Về đích: {draftQuestionBank.veDich.length} câu</div>
                  <div>CHP (Câu hỏi phụ): {draftQuestionBank.chp?.length ?? 0} câu</div>
                </div>
              </div>
            )}

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setActivePopup(null)}
                style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                className="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs transition-colors"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={!draftQuestionBank || isParsingExcel}
                onClick={() => void handleSaveExcel()}
                style={
                  !draftQuestionBank || isParsingExcel
                    ? undefined
                    : { backgroundColor: '#166534', color: '#FFFFFF' }
                }
                className="min-h-[40px] rounded-lg border border-emerald-900 px-4 py-2 text-xs transition-colors"
              >
                Lưu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup 3: Nhập tên 5 người chơi */}
      {activePopup === 'players' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setActivePopup(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="popup-players-title"
            className="w-full max-w-md rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="popup-players-title"
              className="font-display text-lg text-white"
            >
              Nhập tên 5 người chơi
            </h2>

            <div className="mt-4">
              <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs text-slate-200 select-none">
                <input
                  type="checkbox"
                  checked={draftHasPlayer5}
                  onChange={(e) => setDraftHasPlayer5(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-600 bg-[#0B1120] accent-blue-600"
                />
                <span>Có người chơi thứ 5</span>
              </label>
            </div>

            <div className="mt-4 space-y-3">
              {draftPlayers.map((name, idx) => {
                const isFifth = idx === 4;
                const isDisabled = isFifth && !draftHasPlayer5;
                return (
                  <div key={idx}>
                    <label
                      htmlFor={`player-name-input-${idx}`}
                      className="mb-1 block text-xs text-slate-400"
                    >
                      Người chơi {idx + 1}
                      {isFifth ? ' (tùy chọn)' : ''}
                    </label>
                    <input
                      id={`player-name-input-${idx}`}
                      type="text"
                      value={name}
                      disabled={isDisabled}
                      onChange={(e) => handlePlayerInputChange(idx, e.target.value)}
                      placeholder={`Nhập tên người chơi ${idx + 1}...`}
                      className="w-full rounded-lg border border-slate-700 bg-[#0B1120] px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                    />
                  </div>
                );
              })}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setActivePopup(null)}
                style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                className="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs transition-colors"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => void handleSavePlayers()}
                style={{ backgroundColor: '#3730A3', color: '#FFFFFF' }}
                className="min-h-[40px] rounded-lg border border-indigo-900 px-4 py-2 text-xs transition-colors"
              >
                Lưu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup 4: Set điểm thủ công */}
      {activePopup === 'scores' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setActivePopup(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="popup-scores-title"
            className="w-full max-w-xl rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="popup-scores-title"
              className="font-display text-lg text-white"
            >
              Set điểm thủ công
            </h2>

            <div className="mt-4 space-y-3">
              {draftScores.map((score, idx) => {
                const playerName = syncState.showData.players[idx];
                const label = playerName
                  ? `Người chơi ${idx + 1} (${playerName})`
                  : `Người chơi ${idx + 1}`;
                return (
                  <div
                    key={idx}
                    className="flex flex-col gap-2 rounded-lg border border-slate-800 bg-[#0B1120] p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs text-slate-300">
                        {label}
                      </div>
                      <div className="mt-0.5 font-mono-tabular text-sm text-blue-400">
                        Điểm hiện tại: {score}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        value={scoreInputs[idx]}
                        onChange={(e) => handleScoreInputChange(idx, e.target.value)}
                        placeholder="0"
                        aria-label={`Nhập điểm cho ${label}`}
                        className="w-24 rounded-md border border-slate-700 bg-[#111827] px-2.5 py-2 text-sm font-mono-tabular text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => applyScoreAction(idx, 'set')}
                        style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                        className="min-h-[38px] rounded-md border border-blue-900 px-3 py-1.5 text-xs transition-colors"
                      >
                        Set
                      </button>
                      <button
                        type="button"
                        onClick={() => applyScoreAction(idx, 'add')}
                        style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                        className="min-h-[38px] rounded-md border border-emerald-900 px-3 py-1.5 text-xs transition-colors"
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => applyScoreAction(idx, 'sub')}
                        style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                        className="min-h-[38px] rounded-md border border-red-900 px-3 py-1.5 text-xs transition-colors"
                      >
                        -
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setActivePopup(null)}
                style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                className="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs transition-colors"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => void handleSaveScores()}
                style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                className="min-h-[40px] rounded-lg border border-blue-900 px-4 py-2 text-xs transition-colors"
              >
                Lưu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup 5: Khóa quyền gõ đáp án cho 5 Player (Vòng 2 VCNV) */}
      {activePopup === 'vcnvLockPlayers' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setActivePopup(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="popup-vcnv-lock-title"
            className="w-full max-w-md rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="popup-vcnv-lock-title"
              className="font-display text-lg text-white"
            >
              Khóa quyền gõ đáp án
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Chọn thí sinh bị khóa quyền nhập đáp án ở Vòng 2.
            </p>

            <div className="mt-4 space-y-2.5">
              {[0, 1, 2, 3, 4].map((idx) => {
                const pName =
                  syncState.showData.players[idx]?.trim() ||
                  `Player ${idx + 1}`;
                const isLocked = Boolean(vcnv.lockedAnswerPlayers?.[idx]);
                return (
                  <label
                    key={idx}
                    className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-[#0B1120] px-4 py-2.5 text-sm text-slate-100"
                  >
                    <span className="truncate">
                      Player {idx + 1}
                      {syncState.showData.players[idx]?.trim()
                        ? ` — ${pName}`
                        : ''}
                    </span>
                    <input
                      type="checkbox"
                      checked={isLocked}
                      onChange={(e) => {
                        const next = [...(vcnv.lockedAnswerPlayers ?? [false, false, false, false, false])];
                        next[idx] = e.target.checked;
                        clientRef.current?.setVcnvLockedPlayers(next);
                      }}
                      className="h-4 w-4 accent-red-500"
                    />
                  </label>
                );
              })}
            </div>

            <div className="mt-6 flex items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() =>
                  clientRef.current?.setVcnvLockedPlayers([
                    false,
                    false,
                    false,
                    false,
                    false,
                  ])
                }
                style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                className="min-h-[40px] rounded-lg border border-emerald-900 px-4 py-2 text-xs transition-colors"
              >
                Mở khóa tất cả
              </button>

              <button
                type="button"
                onClick={() => setActivePopup(null)}
                style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                className="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs transition-colors"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup 6: Khóa chuông đối với người chơi (Vòng 4 Về đích) */}
      {activePopup === 'vdLockBuzzPlayers' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setActivePopup(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="popup-vd-lock-title"
            className="w-full max-w-md rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="popup-vd-lock-title"
              className="font-display text-lg text-white"
            >
              Khóa chuông đối với
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Chọn các thí sinh không thể bấm chuông khi Controller mở chuông ở Vòng 4.
            </p>

            <div className="mt-4 space-y-2.5">
              {kdPlayerIndices.map((idx) => {
                const pName =
                  syncState.showData.players[idx]?.trim() ||
                  `Player ${idx + 1}`;
                const isChecked = Boolean(vdDraftLockedBuzz[idx]);
                return (
                  <label
                    key={idx}
                    className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-[#0B1120] px-4 py-2.5 text-sm text-slate-100"
                  >
                    <span className="truncate">
                      Player {idx + 1}
                      {syncState.showData.players[idx]?.trim()
                        ? ` — ${pName}`
                        : ''}
                    </span>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setVdDraftLockedBuzz((prev) => {
                          const next = [...prev] as [
                            boolean,
                            boolean,
                            boolean,
                            boolean,
                            boolean,
                          ];
                          next[idx] = checked;
                          return next;
                        });
                      }}
                      className="h-4 w-4 accent-red-500"
                    />
                  </label>
                );
              })}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setActivePopup(null)}
                style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                className="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs transition-colors"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => {
                  clientRef.current?.setVeDichLockedBuzzPlayers(
                    vdDraftLockedBuzz,
                  );
                  setActivePopup(null);
                }}
                style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                className="min-h-[40px] rounded-lg border border-red-400 px-4 py-2 text-xs transition-colors"
              >
                Lưu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup 7: Khóa chuông đối với người chơi (Câu hỏi phụ) */}
      {activePopup === 'chpLockBuzzPlayers' && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setActivePopup(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="popup-chp-lock-title"
            className="w-full max-w-md rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="popup-chp-lock-title"
              className="font-display text-lg text-white"
            >
              Khóa chuông đối với
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Chọn các thí sinh không thể bấm chuông ở phần Câu hỏi phụ.
            </p>

            <div className="mt-4 space-y-2.5">
              {kdPlayerIndices.map((idx) => {
                const pName =
                  syncState.showData.players[idx]?.trim() ||
                  `Player ${idx + 1}`;
                const isChecked = Boolean(chpDraftLockedBuzz[idx]);
                return (
                  <label
                    key={idx}
                    className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-[#0B1120] px-4 py-2.5 text-sm text-slate-100"
                  >
                    <span className="truncate">
                      Player {idx + 1}
                      {syncState.showData.players[idx]?.trim()
                        ? ` — ${pName}`
                        : ''}
                    </span>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setChpDraftLockedBuzz((prev) => {
                          const next = [...prev] as [
                            boolean,
                            boolean,
                            boolean,
                            boolean,
                            boolean,
                          ];
                          next[idx] = checked;
                          return next;
                        });
                      }}
                      className="h-4 w-4 accent-blue-500"
                    />
                  </label>
                );
              })}
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setActivePopup(null)}
                style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                className="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs transition-colors"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => {
                  clientRef.current?.setChpLockedBuzzPlayers(
                    chpDraftLockedBuzz,
                  );
                  setActivePopup(null);
                }}
                style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                className="min-h-[40px] rounded-lg border border-blue-400 px-4 py-2 text-xs transition-colors"
              >
                Lưu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Popup 8: Thông tin phòng & Link tham gia */}
      {activePopup === 'roomInfo' && activeRoomId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setActivePopup(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="popup-room-info-title"
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h2
                  id="popup-room-info-title"
                  className="font-display text-lg text-white"
                >
                  Thông tin phòng chơi
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  Mọi thao tác, đồng hồ, chuông và âm thanh chỉ đồng bộ trong phạm vi phòng này.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="rounded-lg border border-sky-500 bg-[#0B1120] px-3.5 py-1.5 font-mono-tabular text-base font-bold text-white">
                  {activeRoomId}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyText('roomId', activeRoomId)}
                  style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
                  className="min-h-[34px] rounded-md border border-blue-400 px-3 py-1 text-xs"
                >
                  {copiedKey === 'roomId' ? 'Đã chép' : 'Chép mã'}
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              {DISPLAY_SCREENS.map((screen) => {
                const pIdx = getPlayerIndexFromScreen(screen.id);
                const hasRoomPasswords =
                  createdRoomInfo?.roomId === activeRoomId;
                const playerAuth =
                  pIdx !== null && hasRoomPasswords
                    ? createdRoomInfo.playerPasswords[pIdx]
                    : null;
                const relativeUrl = buildScreenUrl(
                  screen.file,
                  activeRoomId,
                  playerAuth,
                );
                const fullUrl =
                  typeof window !== 'undefined'
                    ? new URL(relativeUrl, window.location.href).toString()
                    : relativeUrl;

                return (
                  <div
                    key={screen.id}
                    className="flex flex-col gap-2 rounded-lg border border-slate-800 bg-[#0B1120] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-sm font-semibold text-white">
                          {screen.label}
                        </span>
                        {playerAuth && (
                          <span className="rounded border border-amber-400 bg-[#FACC15] px-2 py-0.5 font-mono-tabular text-xs font-bold text-black">
                            MK: {playerAuth}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 truncate font-mono-tabular text-[11px] text-slate-300">
                        {relativeUrl}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyText(screen.id, fullUrl)}
                        style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                        className="min-h-[34px] rounded-md border border-slate-600 px-3 py-1 text-xs"
                      >
                        {copiedKey === screen.id ? 'Đã chép' : 'Chép link'}
                      </button>
                      <a
                        href={relativeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
                        className="inline-flex min-h-[34px] items-center rounded-md border border-emerald-700 px-3 py-1 text-xs"
                      >
                        Mở
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>

            {createdRoomInfo?.roomId !== activeRoomId && (
              <p className="mt-3 rounded-lg border border-amber-800/70 bg-amber-950/40 px-3 py-2 text-xs text-amber-200">
                Mật khẩu 4 chữ số của 5 Player chỉ hiển thị tại trình duyệt vừa tạo phòng này.
              </p>
            )}

            <div className="mt-6 flex items-center justify-end">
              <button
                type="button"
                onClick={() => setActivePopup(null)}
                style={{ backgroundColor: '#334155', color: '#FFFFFF' }}
                className="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs transition-colors"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
