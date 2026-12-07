import { useEffect, useState } from 'react';
import TangTocMediaView from './components/TangTocMediaView';
import { useCountdownMs } from './hooks/useCountdownMs';
import { createSyncClient, getUrlRoomParams } from './realtime-client';
import type { SyncState } from './realtime-client';
import {
  DEFAULT_VIEW,
  KHOI_DONG_MAX_QUESTIONS,
  PLAYER_GRADIENT_THEMES,
  TANG_TOC_SUB_VIEWS,
  VCNV_ROW_COUNT,
  VCNV_SUB_VIEWS,
  VE_DICH_SUB_VIEWS,
  createEmptyChpState,
  createEmptyKhoiDongState,
  createEmptyMonitorData,
  createEmptyRoundControl,
  createEmptyShowData,
  createEmptyTangTocState,
  createEmptyVcnvState,
  createEmptyVeDichState,
  getKhoiDongQuestions,
  getViewLabel,
  getViewRounds,
} from './shared/views';

export default function HostApp() {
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
      screen: 'Host',
      roomId: initialRoomId,
      onState: (next) => {
        setSyncState({ ...next });
      },
    });
    return () => client.destroy();
  }, [initialRoomId]);

  const {
    view,
    showData,
    monitorData,
    khoiDongState,
    khoiDongSyncedAtPerf,
    vcnvState,
    vcnvSyncedAtPerf,
    tangTocState,
    tangTocSyncedAtPerf,
    veDichState,
    veDichSyncedAtPerf,
    chpState,
    chpSyncedAtPerf,
  } = syncState;
  const displayMs = useCountdownMs(
    khoiDongState.timerRunning,
    khoiDongState.timerRemainingMs,
    khoiDongSyncedAtPerf,
  );
  const vcnvDisplayMs = useCountdownMs(
    vcnvState.timerRunning,
    vcnvState.timerRemainingMs,
    vcnvSyncedAtPerf,
  );
  const ttDisplayMs = useCountdownMs(
    tangTocState.timerRunning,
    tangTocState.timerRemainingMs,
    tangTocSyncedAtPerf,
  );
  const vdDisplayMs = useCountdownMs(
    veDichState.timerRunning,
    veDichState.timerRemainingMs,
    veDichSyncedAtPerf,
  );
  const chpDisplayMs = useCountdownMs(
    chpState.timerRunning,
    chpState.timerRemainingMs,
    chpSyncedAtPerf,
  );
  const playerCount = showData.hasPlayer5 ? 5 : 4;
  const playerIndices = Array.from({ length: playerCount }, (_, i) => i);
  const activeRounds = getViewRounds(view);

  const kdQuestions = getKhoiDongQuestions(showData.questionBank, khoiDongState);
  const kdTotal = Math.min(KHOI_DONG_MAX_QUESTIONS, kdQuestions.length);
  const kdCurrentQuestion = kdQuestions[khoiDongState.questionIndex];
  const kdActiveIdx = Math.min(
    playerCount - 1,
    Math.max(0, khoiDongState.activePlayerIndex),
  );
  const kdActiveName =
    showData.players[kdActiveIdx]?.trim() || `Player ${kdActiveIdx + 1}`;
  const kdFastestBuzz = [...monitorData.buzzes.round1].sort(
    (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
  )[0];
  const kdFastestName =
    kdFastestBuzz !== undefined
      ? showData.players[kdFastestBuzz.playerIndex]?.trim() ||
        kdFastestBuzz.playerName ||
        `Player ${kdFastestBuzz.playerIndex + 1}`
      : null;

  const vcnvItems = showData.questionBank?.vuotChuongNgaiVat ?? [];
  const vcnvSelectedItem =
    vcnvState.selectedRowIndex !== null
      ? vcnvItems[vcnvState.selectedRowIndex]
      : undefined;
  const vcnvSelectedCharCount = vcnvSelectedItem
    ? vcnvSelectedItem.charCount > 0
      ? vcnvSelectedItem.charCount
      : vcnvSelectedItem.answer.replace(/\s+/g, '').length
    : 0;
  const vcnvSubViewLabel =
    VCNV_SUB_VIEWS.find((s) => s.id === vcnvState.subView)?.label ??
    vcnvState.subView;
  const vcnvSortedBuzzes = [...monitorData.buzzes.round2].sort(
    (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
  );
  const vcnvObstacleImage =
    showData.questionBank?.vcnvImageLink?.trim() ||
    vcnvItems[0]?.imageLink?.trim() ||
    '';

  const ttItems = showData.questionBank?.tangToc ?? [];
  const ttCurrentItem = ttItems[tangTocState.questionIndex];
  const ttSubViewLabel =
    TANG_TOC_SUB_VIEWS.find((s) => s.id === tangTocState.subView)?.label ??
    tangTocState.subView;

  const vdItems = showData.questionBank?.veDich ?? [];
  const vdCurrentItem =
    veDichState.questionIndex >= 0
      ? vdItems[veDichState.questionIndex]
      : undefined;
  const vdSubViewLabel =
    VE_DICH_SUB_VIEWS.find((s) => s.id === veDichState.subView)?.label ??
    veDichState.subView;
  const vdActivePlayerName =
    showData.players[veDichState.selectedPlayerIndex]?.trim() ||
    `Player ${veDichState.selectedPlayerIndex + 1}`;
  const vdFirstBuzz = [...monitorData.buzzes.round4].sort(
    (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
  )[0];

  const chpItems = showData.questionBank?.chp ?? [];
  const chpCurrentItem = chpItems[chpState.questionIndex];
  const chpActiveBuzzName =
    chpState.activeBuzzPlayerIndex !== null
      ? showData.players[chpState.activeBuzzPlayerIndex]?.trim() ||
        `Player ${chpState.activeBuzzPlayerIndex + 1}`
      : null;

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
    <div className="flex min-h-screen w-full flex-col bg-[#0B1120] text-slate-100">
      {/* Trên cùng luôn hiển thị 4 hoặc 5 ô thí sinh: Tên, Điểm, Câu trả lời, Thời gian trả lời, Thời gian bấm chuông */}
      <header
        aria-label="Thông tin thí sinh"
        className="w-full border-b border-slate-800 bg-[#0F172A] px-4 py-3"
      >
        <div
          className={`mx-auto grid w-full max-w-[1440px] grid-cols-2 gap-3 ${
            showData.hasPlayer5 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'
          }`}
        >
          {playerIndices.map((index) => {
            const theme = PLAYER_GRADIENT_THEMES[index] ?? PLAYER_GRADIENT_THEMES[0];
            const playerName =
              showData.players[index]?.trim() || `Player ${index + 1}`;
            const score = Number(showData.scores[index] ?? 0);
            const answerEntry = activeRounds.answerRound
              ? monitorData.answers[activeRounds.answerRound].find(
                  (a) => a.playerIndex === index,
                )
              : undefined;
            const buzzEntry = activeRounds.buzzRound
              ? monitorData.buzzes[activeRounds.buzzRound].find(
                  (b) => b.playerIndex === index,
                )
              : undefined;

            return (
              <div
                key={index}
                style={{
                  backgroundImage: `linear-gradient(135deg, ${theme.from} 0%, ${theme.to} 100%)`,
                  color: theme.textColor,
                }}
                className="flex flex-col justify-between gap-2 rounded-lg border border-black/25 px-3.5 py-2.5 shadow-md"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <div className="truncate font-display text-sm leading-tight">
                    {playerName}
                  </div>
                  <div className="shrink-0 font-mono-tabular text-xl leading-none">
                    {score}
                  </div>
                </div>

                <div className="space-y-1 rounded bg-black/45 px-2.5 py-1.5 text-xs text-white">
                  <div className="flex items-start justify-between gap-2">
                    <span className="shrink-0 text-slate-300">Trả lời:</span>
                    <span
                      title={answerEntry?.answer ?? ''}
                      className="truncate text-right text-white"
                    >
                      {answerEntry && answerEntry.answer !== ''
                        ? answerEntry.answer.toUpperCase()
                        : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-300">TG trả lời:</span>
                    <span className="font-mono-tabular text-emerald-300">
                      {answerEntry
                        ? `${(answerEntry.timeMs / 1000).toFixed(3)}s`
                        : '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-300">TG chuông:</span>
                    <span className="font-mono-tabular text-amber-300">
                      {buzzEntry
                        ? `${(buzzEntry.timeMs / 1000).toFixed(3)}s`
                        : '—'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </header>

      {/* Khu vực chuyển View đồng bộ theo Controller */}
      <main
        id="views-root"
        data-active-view={view}
        className="flex w-full flex-1 flex-col"
      >
        {view === 'trong' ? (
          <section data-view="trong" className="w-full flex-1" />
        ) : view === 'khoi-dong' ? (
          <section
            data-view="khoi-dong"
            className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-6 p-6"
          >
            <div className="rounded-xl border border-slate-800 bg-[#111827] p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <div className="text-xs text-slate-400">Host — Vòng 1</div>
                  <h1 className="font-display text-2xl text-white">
                    Khởi động —{' '}
                    {khoiDongState.turnType === 'individual'
                      ? `Lượt cá nhân: ${kdActiveName}`
                      : 'Lượt chung'}
                  </h1>
                </div>

                <div className="flex items-center gap-3">
                  <div className="rounded-lg border border-slate-700 bg-[#0B1120] px-4 py-2 font-mono-tabular text-sm text-slate-200">
                    Câu {kdTotal > 0 ? khoiDongState.questionIndex + 1 : 0} / {kdTotal}
                  </div>
                  {khoiDongState.turnType === 'individual' && (
                    <div className="rounded-lg border border-emerald-700 bg-emerald-950 px-4 py-2 font-mono-tabular text-xl text-emerald-300">
                      {Math.ceil(displayMs / 1000)}s
                    </div>
                  )}
                </div>
              </div>

              {khoiDongState.turnType === 'common' && (
                <div className="mt-4 rounded-lg border border-purple-800/70 bg-purple-950/40 px-4 py-2.5 text-sm text-purple-200">
                  {kdFastestName && kdFastestBuzz
                    ? `Người bấm chuông nhanh nhất: ${kdFastestName} (${(kdFastestBuzz.timeMs / 1000).toFixed(3)}s)`
                    : 'Chưa có thí sinh bấm chuông'}
                </div>
              )}

              <div className="mt-6 space-y-4">
                <div className="rounded-lg border border-slate-800 bg-[#0B1120] p-5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                    <span>Câu hỏi</span>
                    {khoiDongState.questionVisible === false && (
                      <span className="text-amber-300">(Đang ẩn trên Viewer)</span>
                    )}
                  </div>
                  <div className="mt-2 font-display text-2xl leading-relaxed text-white">
                    {kdCurrentQuestion?.question || 'Chưa có câu hỏi.'}
                  </div>
                </div>

                <div className="rounded-lg border border-emerald-900/60 bg-emerald-950/30 p-5">
                  <div className="text-xs text-emerald-400">Đáp án</div>
                  <div className="mt-1.5 font-display text-xl text-emerald-200">
                    {kdCurrentQuestion?.answer || '—'}
                  </div>
                </div>
              </div>
            </div>
          </section>
        ) : view === 'vuot-chuong-ngai-vat' ? (
          <section
            data-view="vuot-chuong-ngai-vat"
            className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-4 p-4"
          >
            <div className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <div className="text-xs text-slate-400">Host — Vòng 2</div>
                  <h1 className="font-display text-xl text-white sm:text-2xl">
                    Vượt chướng ngại vật — {vcnvSubViewLabel}
                  </h1>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-1.5 font-mono-tabular text-xs text-slate-200">
                    {vcnvState.selectedRowIndex !== null
                      ? `Hàng ngang ${vcnvState.selectedRowIndex + 1}`
                      : 'Chưa chọn hàng ngang'}
                  </div>
                  <div className="rounded-lg border border-yellow-600 bg-yellow-950/60 px-3.5 py-1.5 font-mono-tabular text-lg text-yellow-300">
                    {Math.ceil(vcnvDisplayMs / 1000)}s
                  </div>
                </div>
              </div>

              {vcnvSortedBuzzes.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-pink-400/60 bg-pink-950/30 px-3.5 py-2 text-xs text-slate-100">
                  <span className="shrink-0 font-semibold text-pink-300">
                    Thứ tự bấm chuông:
                  </span>
                  {vcnvSortedBuzzes.map((buzz, rankIdx) => {
                    const bName =
                      showData.players[buzz.playerIndex]?.trim() ||
                      buzz.playerName ||
                      `Player ${buzz.playerIndex + 1}`;
                    return (
                      <span
                        key={`${buzz.playerIndex}-${buzz.timestamp}`}
                        style={{ backgroundColor: '#F472B6', color: '#000000' }}
                        className="inline-flex items-center gap-1 rounded border border-white px-2 py-0.5 font-mono-tabular text-xs"
                      >
                        {rankIdx + 1}. {bName} ({(buzz.timeMs / 1000).toFixed(3)}s)
                      </span>
                    );
                  })}
                </div>
              )}

              {/* Sub-view 1: Hàng ngang — Bố cục gọn 2 cột (1–4 trái, 5–8 phải) */}
              {vcnvState.subView === 'hang-ngang' && (
                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>8 hàng ngang & số chữ cái</span>
                    <span>
                      Viewer: {vcnvState.rowsVisible ? 'Đang hiện' : 'Đang ẩn'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 md:grid-flow-col md:grid-cols-2 md:grid-rows-4">
                    {Array.from({ length: VCNV_ROW_COUNT }, (_, rowIdx) => {
                      const item = vcnvItems[rowIdx];
                      const cleanLen = (item?.answer ?? '').replace(/\s+/g, '').length;
                      const letterCount = item
                        ? item.charCount > 0
                          ? item.charCount
                          : cleanLen
                        : 0;
                      const status = vcnvState.rowStatuses[rowIdx] ?? 'unselected';
                      const isSelected = vcnvState.selectedRowIndex === rowIdx;

                      let statusLabel = 'Chưa chọn';
                      let statusBadgeClass =
                        'border-slate-600 bg-slate-800 text-slate-200';
                      if (status === 'selected') {
                        statusLabel = 'Đang chọn';
                        statusBadgeClass =
                          'border-blue-500 bg-blue-900/70 text-blue-100';
                      } else if (status === 'correct') {
                        statusLabel = 'Đúng';
                        statusBadgeClass =
                          'border-sky-400 bg-sky-400 text-black';
                      } else if (status === 'wrong') {
                        statusLabel = 'Sai';
                        statusBadgeClass =
                          'border-slate-700 bg-black text-white';
                      }

                      return (
                        <div
                          key={rowIdx}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                            isSelected
                              ? 'border-blue-400 bg-slate-900'
                              : 'border-slate-800 bg-[#0B1120]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-700 bg-[#111827] font-mono-tabular text-xs text-white">
                              {rowIdx + 1}
                            </span>
                            <span className="shrink-0 rounded border border-sky-700/70 bg-sky-950/60 px-2 py-0.5 font-mono-tabular text-[11px] text-sky-200">
                              {letterCount > 0 ? `${letterCount} chữ` : '—'}
                            </span>
                            <span
                              className={`shrink-0 rounded border px-2 py-0.5 text-[11px] ${statusBadgeClass}`}
                            >
                              {statusLabel}
                            </span>
                          </div>

                          <span
                            title={item?.answer || ''}
                            className="truncate text-right font-display text-sm text-emerald-300"
                          >
                            {item?.answer || '—'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Sub-view 2: Câu hỏi */}
              {vcnvState.subView === 'cau-hoi' && (
                <div className="mt-5 space-y-4">
                  <div className="rounded-lg border border-slate-800 bg-[#0B1120] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                      <span>
                        Câu hỏi hàng ngang
                        {vcnvSelectedCharCount > 0
                          ? ` (${vcnvSelectedCharCount} chữ cái)`
                          : ''}
                      </span>
                      {(!vcnvState.questionGraphicVisible ||
                        !vcnvState.questionVisible) && (
                        <span className="text-amber-300">(Đang ẩn trên Viewer)</span>
                      )}
                    </div>
                    <div className="mt-2 font-display text-2xl leading-relaxed text-white">
                      {vcnvSelectedItem?.question ||
                        'Chưa chọn câu hỏi hàng ngang.'}
                    </div>
                  </div>

                  <div className="rounded-lg border border-emerald-900/60 bg-emerald-950/30 p-5">
                    <div className="text-xs text-emerald-400">Đáp án hàng ngang</div>
                    <div className="mt-1.5 font-display text-xl text-emerald-200">
                      {vcnvSelectedItem?.answer || '—'}
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-view 3: Đáp án thí sinh */}
              {vcnvState.subView === 'dap-an' && (
                <div className="mt-5 space-y-4">
                  <div className="rounded-lg border border-emerald-900/60 bg-emerald-950/30 px-4 py-3">
                    <span className="text-xs text-emerald-400">
                      Đáp án chính thức:{' '}
                    </span>
                    <span className="font-display text-lg text-emerald-200">
                      {vcnvSelectedItem?.answer || '—'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    {playerIndices.map((idx) => {
                      const pName =
                        showData.players[idx]?.trim() || `Player ${idx + 1}`;
                      const ansEntry = monitorData.answers.round2.find(
                        (a) => a.playerIndex === idx,
                      );
                      const isLocked = Boolean(vcnvState.lockedAnswerPlayers[idx]);

                      return (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-800 bg-[#0B1120] p-3.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                            <span className="truncate">{pName}</span>
                            {isLocked && (
                              <span className="text-red-400">Khóa</span>
                            )}
                          </div>
                          <div className="mt-1.5 break-words font-display text-base text-white">
                            {ansEntry && ansEntry.answer !== ''
                              ? ansEntry.answer.toUpperCase()
                              : '—'}
                          </div>
                          <div className="mt-1.5 font-mono-tabular text-xs text-emerald-400">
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
              {vcnvState.subView === 'hinh-anh' && (
                <div className="mt-5">
                  <div className="relative mx-auto aspect-video w-full max-w-3xl overflow-hidden rounded-lg border border-slate-700 bg-[#0B1120]">
                    {vcnvObstacleImage ? (
                      <img
                        src={vcnvObstacleImage}
                        alt="Hình ảnh Vượt chướng ngại vật"
                        className="absolute inset-0 h-full w-full bg-black object-fill"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-sm text-slate-500">
                        Chưa có link ảnh chướng ngại vật
                      </div>
                    )}

                    <svg
                      viewBox="0 0 160 90"
                      preserveAspectRatio="none"
                      className="absolute inset-0 h-full w-full"
                    >
                      {vcnvState.pieces
                        .slice(0, VCNV_ROW_COUNT)
                        .map((shape, idx) => {
                          const pieceIdx = Math.max(
                            0,
                            Math.min(VCNV_ROW_COUNT - 1, shape.pieceNumber - 1),
                          );
                          const isRevealed = Boolean(
                            vcnvState.revealedPieces[pieceIdx],
                          );
                          return (
                            <path
                              key={idx}
                              d={shape.path}
                              fill={isRevealed ? '#0F172A' : '#1E40AF'}
                              fillOpacity={isRevealed ? 0.15 : 0.92}
                              stroke="#FFFFFF"
                              strokeOpacity={isRevealed ? 0.35 : 0.85}
                              strokeWidth={2}
                              vectorEffect="non-scaling-stroke"
                            />
                          );
                        })}
                    </svg>

                    <div className="pointer-events-none absolute inset-0">
                      {vcnvState.pieces
                        .slice(0, VCNV_ROW_COUNT)
                        .map((shape, idx) => {
                          const pieceIdx = Math.max(
                            0,
                            Math.min(VCNV_ROW_COUNT - 1, shape.pieceNumber - 1),
                          );
                          const isRevealed = Boolean(
                            vcnvState.revealedPieces[pieceIdx],
                          );
                          if (isRevealed) return null;
                          return (
                            <div
                              key={idx}
                              style={{
                                left: `${shape.cx}%`,
                                top: `${shape.cy}%`,
                                transform: 'translate(-50%, -50%)',
                                color: '#FFFFFF',
                                textShadow: '0 2px 8px rgba(0, 0, 0, 0.75)',
                              }}
                              className="absolute font-display text-4xl font-black leading-none"
                            >
                              {shape.pieceNumber}
                            </div>
                          );
                        })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        ) : view === 'tang-toc' ? (
          <section
            data-view="tang-toc"
            className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-4 p-4"
          >
            <div className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <div className="text-xs text-slate-400">Host — Vòng 3</div>
                  <h1 className="font-display text-xl text-white sm:text-2xl">
                    Tăng tốc — {ttSubViewLabel}
                  </h1>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-1.5 font-mono-tabular text-xs text-slate-200">
                    Câu {ttItems.length > 0 ? tangTocState.questionIndex + 1 : 0} /{' '}
                    {ttItems.length} ({tangTocState.durationSec}s)
                  </div>
                  <div className="rounded-lg border border-purple-500 bg-purple-950/60 px-3.5 py-1.5 font-mono-tabular text-lg text-purple-200">
                    {Math.ceil(ttDisplayMs / 1000)}s
                  </div>
                </div>
              </div>

              {tangTocState.subView === 'cau-hoi' ? (
                <div className="mt-4 space-y-4">
                  <div className="rounded-lg border border-slate-800 bg-[#0B1120] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                      <span>Câu hỏi Tăng tốc</span>
                      <span className="text-amber-300">
                        {!tangTocState.questionGraphicVisible
                          ? '(Graphic đang ẩn trên Viewer)'
                          : !tangTocState.questionVisible
                            ? '(Nội dung câu hỏi & media đang ẩn trên Viewer)'
                            : !tangTocState.mediaVisible
                              ? '(Media đang ẩn trên Viewer)'
                              : ''}
                      </span>
                    </div>
                    <div className="mt-2 font-display text-2xl leading-relaxed text-white">
                      {ttCurrentItem?.question || 'Chưa có câu hỏi.'}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="rounded-lg border border-emerald-900/60 bg-emerald-950/30 p-4">
                      <div className="text-xs text-emerald-400">Đáp án</div>
                      <div className="mt-1.5 font-display text-xl text-emerald-200">
                        {ttCurrentItem?.answer || '—'}
                      </div>
                    </div>

                    <div className="flex h-48 flex-col items-center justify-center overflow-hidden rounded-lg border border-purple-700/60 bg-[#0B1120] p-2">
                      {ttCurrentItem?.mediaLink ? (
                        <TangTocMediaView
                          src={ttCurrentItem.mediaLink}
                          visible
                          playNonce={tangTocState.mediaPlayNonce}
                          muted
                          emptyLabel="Không có media"
                        />
                      ) : (
                        <span className="text-xs text-slate-500">
                          Không có media
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  <div className="rounded-lg border border-emerald-900/60 bg-emerald-950/30 px-4 py-3">
                    <span className="text-xs text-emerald-400">
                      Đáp án chính thức:{' '}
                    </span>
                    <span className="font-display text-lg text-emerald-200">
                      {ttCurrentItem?.answer || '—'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    {playerIndices
                      .map((idx) => ({
                        idx,
                        entry: monitorData.answers.round3.find(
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
                      })
                      .map(({ idx, entry }) => {
                        const pName =
                          showData.players[idx]?.trim() || `Player ${idx + 1}`;
                        return (
                          <div
                            key={idx}
                            className="rounded-lg border border-slate-800 bg-[#0B1120] p-3.5"
                          >
                            <div className="truncate text-xs text-purple-300">
                              {pName}
                            </div>
                            <div className="mt-1.5 break-words font-display text-base text-white">
                              {entry && entry.answer !== ''
                                ? entry.answer.toUpperCase()
                                : '—'}
                            </div>
                            <div className="mt-1.5 font-mono-tabular text-xs text-emerald-400">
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
            </div>
          </section>
        ) : view === 've-dich' ? (
          <section
            data-view="ve-dich"
            className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-4 p-4"
          >
            <div className="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                <div>
                  <div className="text-xs text-slate-400">Host — Vòng 4</div>
                  <h1 className="font-display text-xl text-white sm:text-2xl">
                    Về đích — {vdSubViewLabel}
                  </h1>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {veDichState.starSelected && (
                    <div className="rounded-lg border border-yellow-300 bg-yellow-400 px-3 py-1.5 text-xs font-bold text-black">
                      Ngôi sao hy vọng
                    </div>
                  )}
                  <div
                    className={`rounded-lg border px-3 py-1.5 text-xs ${
                      veDichState.mode === 'phong-thu'
                        ? 'border-blue-500/70 bg-blue-950/60 text-blue-200'
                        : 'border-red-500/70 bg-red-950/60 text-red-200'
                    }`}
                  >
                    {veDichState.mode === 'phong-thu' ? 'Phòng thủ' : 'Tấn công'}
                  </div>
                  <div className="rounded-lg border border-red-500/60 bg-red-950/40 px-3 py-1.5 text-xs text-red-200">
                    Lượt: {vdActivePlayerName}
                  </div>
                  <div className="rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-1.5 font-mono-tabular text-xs text-slate-200">
                    Câu{' '}
                    {vdItems.length > 0 && veDichState.questionIndex >= 0
                      ? veDichState.questionIndex + 1
                      : 0}{' '}
                    / {vdItems.length}
                  </div>
                  <div className="rounded-lg border border-red-500 bg-red-950/60 px-3.5 py-1.5 font-mono-tabular text-lg text-red-200">
                    {Math.ceil(vdDisplayMs / 1000)}s
                  </div>
                </div>
              </div>

              {vdFirstBuzz && (
                <div className="mt-3 rounded-lg border border-purple-700/70 bg-purple-950/40 px-3.5 py-2 text-xs text-purple-200">
                  Giành quyền trả lời:{' '}
                  {showData.players[vdFirstBuzz.playerIndex]?.trim() ||
                    vdFirstBuzz.playerName ||
                    `Player ${vdFirstBuzz.playerIndex + 1}`}{' '}
                  ({(vdFirstBuzz.timeMs / 1000).toFixed(3)}s)
                </div>
              )}

              {veDichState.subView === 'bang' && (
                <div
                  className={`mt-4 grid grid-cols-2 gap-3 ${
                    showData.hasPlayer5 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'
                  }`}
                >
                  {playerIndices.map((idx) => {
                    const pName =
                      showData.players[idx]?.trim() || `Player ${idx + 1}`;
                    const pScore = Number(showData.scores[idx] ?? 0);
                    const isSelected = veDichState.selectedPlayerIndex === idx;
                    return (
                      <div
                        key={idx}
                        className={`rounded-lg border p-3 text-center ${
                          isSelected
                            ? 'border-red-400 bg-red-950/40'
                            : 'border-slate-800 bg-[#0B1120]'
                        }`}
                      >
                        <div className="truncate font-display text-sm text-white">
                          {pName}
                        </div>
                        <div className="mt-1 font-mono-tabular text-2xl font-bold text-red-200">
                          {pScore}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {veDichState.subView === 'cau-hoi' && (
                <div className="mt-4 space-y-4">
                  <div className="rounded-lg border border-slate-800 bg-[#0B1120] p-4">
                    <div className="text-xs text-slate-400">
                      {vdCurrentItem
                        ? `Câu ${vdCurrentItem.questionNumber} · ${vdCurrentItem.category || 'Chung'} · ${vdCurrentItem.points || '—'} điểm`
                        : 'Chưa chọn câu hỏi'}
                    </div>
                    <div className="mt-2 font-display text-2xl leading-relaxed text-white">
                      {vdCurrentItem?.question || 'Chưa có câu hỏi.'}
                    </div>
                  </div>

                  <div className="rounded-lg border border-emerald-900/60 bg-emerald-950/30 p-4">
                    <div className="text-xs text-emerald-400">Đáp án</div>
                    <div className="mt-1.5 font-display text-xl text-emerald-200">
                      {vdCurrentItem?.answer || '—'}
                    </div>
                  </div>
                </div>
              )}

              {veDichState.subView === 'media' && (
                <div className="mt-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B1120] px-4 py-2.5 text-xs text-slate-300">
                    <span>
                      {vdCurrentItem
                        ? `Câu ${vdCurrentItem.questionNumber} · ${vdCurrentItem.category || 'Chung'} · ${vdCurrentItem.points || '—'} điểm`
                        : 'Chưa chọn câu hỏi'}
                    </span>
                    <span className="text-amber-300">
                      {veDichState.mediaVisible
                        ? veDichState.mediaPlaying
                          ? 'Media: Đang phát'
                          : 'Media: Đang hiện'
                        : 'Media: Đang ẩn'}
                    </span>
                  </div>

                  <div className="flex h-72 flex-col items-center justify-center overflow-hidden rounded-lg border border-red-700/60 bg-[#0B1120] p-3">
                    {vdCurrentItem?.mediaLink?.trim() ? (
                      <TangTocMediaView
                        src={vdCurrentItem.mediaLink}
                        visible={veDichState.mediaVisible}
                        playNonce={veDichState.mediaPlayNonce}
                        playing={veDichState.mediaPlaying}
                        positionMs={veDichState.mediaPositionMs}
                        syncedAtPerf={veDichSyncedAtPerf}
                        muted
                        emptyLabel="Không có media"
                      />
                    ) : (
                      <span className="text-xs text-slate-500">
                        Không có media cho câu hỏi này
                      </span>
                    )}
                  </div>

                  <div className="rounded-lg border border-emerald-900/60 bg-emerald-950/30 p-4">
                    <div className="text-xs text-emerald-400">Đáp án</div>
                    <div className="mt-1.5 font-display text-xl text-emerald-200">
                      {vdCurrentItem?.answer || '—'}
                    </div>
                  </div>
                </div>
              )}

              {veDichState.subView === 'dap-an' && (
                <div className="mt-4 space-y-4">
                  <div className="rounded-lg border border-emerald-900/60 bg-emerald-950/30 px-4 py-3">
                    <span className="text-xs text-emerald-400">
                      Đáp án chính thức:{' '}
                    </span>
                    <span className="font-display text-lg text-emerald-200">
                      {vdCurrentItem?.answer || '—'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    {playerIndices.map((idx) => {
                      const pName =
                        showData.players[idx]?.trim() || `Player ${idx + 1}`;
                      const entry = monitorData.answers.round4.find(
                        (a) => a.playerIndex === idx,
                      );
                      return (
                        <div
                          key={idx}
                          className="rounded-lg border border-slate-800 bg-[#0B1120] p-3.5"
                        >
                          <div className="truncate text-xs text-red-300">
                            {pName}
                          </div>
                          <div className="mt-1.5 break-words font-display text-base text-white">
                            {entry && entry.answer !== ''
                              ? entry.answer.toUpperCase()
                              : '—'}
                          </div>
                          <div className="mt-1.5 font-mono-tabular text-xs text-emerald-400">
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
            </div>
          </section>
        ) : view === 'cau-hoi-phu' ? (
          <section
            data-view="cau-hoi-phu"
            className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-6 p-6"
          >
            <div className="rounded-xl border border-slate-800 bg-[#111827] p-6">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <div className="text-xs text-slate-400">Host — Phần thi phụ</div>
                  <h1 className="font-display text-2xl text-white">
                    Câu hỏi phụ
                  </h1>
                </div>

                <div className="flex items-center gap-3">
                  <div className="rounded-lg border border-slate-700 bg-[#0B1120] px-4 py-2 font-mono-tabular text-sm text-slate-200">
                    Câu {chpItems.length > 0 ? chpState.questionIndex + 1 : 0} /{' '}
                    {chpItems.length}
                  </div>
                  <div className="rounded-lg border border-blue-500 bg-blue-950/70 px-4 py-2 font-mono-tabular text-xl text-blue-200">
                    {Math.ceil(chpDisplayMs / 1000)}s
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-lg border border-purple-800/70 bg-purple-950/40 px-4 py-2.5 text-sm text-purple-200">
                {chpActiveBuzzName
                  ? `Người đang bấm chuông: ${chpActiveBuzzName}`
                  : 'Chưa có thí sinh đang giữ chuông'}
              </div>

              <div className="mt-6 space-y-4">
                <div className="rounded-lg border border-slate-800 bg-[#0B1120] p-5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                    <span>Câu hỏi</span>
                    {(!chpState.questionGraphicVisible ||
                      !chpState.questionVisible) && (
                      <span className="text-amber-300">(Đang ẩn trên Viewer)</span>
                    )}
                  </div>
                  <div className="mt-2 font-display text-2xl leading-relaxed text-white">
                    {chpCurrentItem?.question || 'Chưa có câu hỏi phụ.'}
                  </div>
                </div>

                <div className="rounded-lg border border-emerald-900/60 bg-emerald-950/30 p-5">
                  <div className="text-xs text-emerald-400">Đáp án</div>
                  <div className="mt-1.5 font-display text-xl text-emerald-200">
                    {chpCurrentItem?.answer || '—'}
                  </div>
                </div>
              </div>
            </div>
          </section>
        ) : (
          <section
            data-view={view}
            className="flex w-full flex-1 items-center justify-center p-6"
          >
            <div className="text-center">
              <div className="text-xs tracking-wide text-slate-500">Host</div>
              <h1 className="mt-2 font-display text-3xl text-slate-100">
                {getViewLabel(view)}
              </h1>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
