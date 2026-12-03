import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import AutoFitStatus from './components/AutoFitStatus';
import ViewerStage from './components/ViewerStage';
import { createSyncClient, getUrlRoomParams } from './realtime-client';
import type { SyncClient, SyncState } from './realtime-client';
import {
  DEFAULT_VIEW,
  PLAYER_GRADIENT_THEMES,
  VIEW_BORDER_COLORS,
  createEmptyKhoiDongState,
  createEmptyMonitorData,
  createEmptyRoundControl,
  createEmptyShowData,
  createEmptyTangTocState,
  createEmptyVcnvState,
  createEmptyVeDichState,
  createEmptyChpState,
  getViewLabel,
  getViewRounds,
} from './shared/views';
import type { ScreenId } from './shared/views';

interface PlayerAppProps {
  playerIndex: number;
}

function formatTimeMs(ms: number): string {
  return `${(ms / 1000).toFixed(3)}s`;
}

export default function PlayerApp({ playerIndex }: PlayerAppProps) {
  const clientRef = useRef<SyncClient | null>(null);
  const isComposingRef = useRef(false);
  const [initialParams] = useState(() => getUrlRoomParams());
  const activeRoomId = initialParams.roomId;
  const [activeAuth, setActiveAuth] = useState<string | null>(initialParams.auth);
  const [pinInput, setPinInput] = useState(initialParams.auth ?? '');
  const [answerInput, setAnswerInput] = useState('');
  const [syncState, setSyncState] = useState<SyncState>({
    roomId: activeRoomId,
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

  const screenId = `Player${playerIndex + 1}` as ScreenId;

  useEffect(() => {
    const client = createSyncClient({
      screen: screenId,
      roomId: activeRoomId,
      auth: activeAuth,
      onState: (next) => {
        setSyncState({ ...next });
      },
    });
    clientRef.current = client;
    return () => {
      client.destroy();
      clientRef.current = null;
    };
  }, [screenId, activeRoomId, activeAuth]);

  // Reset typed draft when round view changes so drafts never leak across rounds
  useEffect(() => {
    setAnswerInput('');
  }, [syncState.view]);

  const {
    view,
    showData,
    monitorData,
    roundControl,
    vcnvState,
    veDichState,
    chpState,
  } = syncState;
  const { buzzRound, answerRound } = getViewRounds(view);

  const theme =
    PLAYER_GRADIENT_THEMES[playerIndex] ?? PLAYER_GRADIENT_THEMES[0];
  const viewBorderColor = VIEW_BORDER_COLORS[view] ?? VIEW_BORDER_COLORS.trong;
  const playerName =
    showData.players[playerIndex]?.trim() || `Player ${playerIndex + 1}`;
  const roundName = getViewLabel(view);

  const isVcnvAnswerLocked =
    view === 'vuot-chuong-ngai-vat' &&
    Boolean(vcnvState.lockedAnswerPlayers?.[playerIndex]);
  const isVcnvP5BuzzLocked =
    view === 'vuot-chuong-ngai-vat' &&
    playerIndex === 4 &&
    Boolean(vcnvState.lockBuzzPlayer5);
  const isVeDichBuzzLocked =
    view === 've-dich' && Boolean(veDichState.lockedBuzzPlayers?.[playerIndex]);
  const isChpBuzzLocked =
    view === 'cau-hoi-phu' && Boolean(chpState.lockedBuzzPlayers?.[playerIndex]);

  const isAnswerOpen =
    answerRound !== null &&
    Boolean(roundControl.answerUnlocked[answerRound]) &&
    !isVcnvAnswerLocked;
  const isBuzzOpen =
    buzzRound !== null &&
    Boolean(roundControl.buzzUnlocked[buzzRound]) &&
    !isVcnvP5BuzzLocked &&
    !isVeDichBuzzLocked &&
    !isChpBuzzLocked;

  const myAnswerEntry =
    answerRound !== null
      ? monitorData.answers[answerRound].find(
          (a) => a.playerIndex === playerIndex,
        )
      : undefined;

  useEffect(() => {
    if (!isAnswerOpen && myAnswerEntry === undefined) {
      setAnswerInput('');
    }
  }, [isAnswerOpen, myAnswerEntry]);

  const roundBuzzes =
    buzzRound !== null
      ? [...monitorData.buzzes[buzzRound]].sort(
          (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
        )
      : [];

  const myBuzzEntry = roundBuzzes.find((b) => b.playerIndex === playerIndex);
  const fastestBuzz = roundBuzzes[0];
  const isSingleBuzzLockedByWinner =
    (buzzRound === 'round1' || buzzRound === 'round4') &&
    roundBuzzes.length > 0 &&
    !myBuzzEntry;
  const hasChpAttempted =
    view === 'cau-hoi-phu' &&
    Boolean(chpState.attemptedBuzzPlayers?.[playerIndex]);
  const isChpLockedByActiveBuzz =
    view === 'cau-hoi-phu' &&
    chpState.activeBuzzPlayerIndex !== null &&
    chpState.activeBuzzPlayerIndex !== playerIndex;

  const canPressBuzz =
    isBuzzOpen &&
    !myBuzzEntry &&
    !isSingleBuzzLockedByWinner &&
    !hasChpAttempted &&
    !isChpLockedByActiveBuzz;

  const handleSendAnswer = () => {
    if (!answerRound || !isAnswerOpen) return;
    const upperString = String(answerInput).toUpperCase();
    clientRef.current?.submitAnswer(answerRound, playerIndex, upperString);
    setAnswerInput('');
  };

  const handleInputKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendAnswer();
    }
  };

  const handlePressBuzz = () => {
    if (!buzzRound || !canPressBuzz) return;
    clientRef.current?.pressBuzz(buzzRound, playerIndex);
  };

  const answerStatusLines: string[] = [];
  if (answerRound === null) {
    answerStatusLines.push('Trạng thái: Đang khóa');
  } else if (isVcnvAnswerLocked) {
    answerStatusLines.push('Trạng thái: Đã bị khóa quyền trả lời');
    if (myAnswerEntry !== undefined) {
      answerStatusLines.push(`Đã gửi: ${myAnswerEntry.answer.toUpperCase()}`);
      answerStatusLines.push(`Thời gian: ${formatTimeMs(myAnswerEntry.timeMs)}`);
    }
  } else {
    answerStatusLines.push(
      isAnswerOpen ? 'Trạng thái: Đang mở' : 'Trạng thái: Đang khóa',
    );
    if (myAnswerEntry !== undefined) {
      answerStatusLines.push(`Đã gửi: ${myAnswerEntry.answer.toUpperCase()}`);
      answerStatusLines.push(`Thời gian: ${formatTimeMs(myAnswerEntry.timeMs)}`);
    }
  }

  const bellStatusLines: string[] = [];
  if (buzzRound === null) {
    bellStatusLines.push('Chuông đang khóa');
  } else if (isVcnvP5BuzzLocked) {
    bellStatusLines.push('Chuông đang khóa (Player 5)');
  } else if (isVeDichBuzzLocked || isChpBuzzLocked) {
    bellStatusLines.push('Chuông đang khóa');
  } else if (hasChpAttempted) {
    bellStatusLines.push('Bạn đã bấm chuông ở câu này');
  } else if (isChpLockedByActiveBuzz) {
    const holderIdx = chpState.activeBuzzPlayerIndex;
    const holderName =
      holderIdx !== null
        ? showData.players[holderIdx]?.trim() || `Player ${holderIdx + 1}`
        : '';
    bellStatusLines.push(
      holderName ? `Đã có người bấm: ${holderName}` : 'Đã có người bấm chuông',
    );
  } else {
    bellStatusLines.push(isBuzzOpen ? 'Chuông đang mở' : 'Chuông đang khóa');
    if (myBuzzEntry) {
      bellStatusLines.push(
        `Bạn đã bấm (${formatTimeMs(myBuzzEntry.timeMs)})`,
      );
    } else if (buzzRound === 'round2') {
      if (isBuzzOpen) {
        bellStatusLines.push('Chưa bấm (1 lần/lượt)');
      }
    } else if (fastestBuzz) {
      const buzzerName =
        showData.players[fastestBuzz.playerIndex]?.trim() ||
        fastestBuzz.playerName ||
        `Player ${fastestBuzz.playerIndex + 1}`;
      bellStatusLines.push(`Đã có người bấm: ${buzzerName}`);
    }
  }

  if (syncState.roomError === 'not-found') {
    return (
      <main className="flex min-h-screen w-full items-center justify-center bg-[#0B1120] p-6 text-slate-100">
        <div className="w-full max-w-md rounded-xl border border-red-800/70 bg-[#111827] p-6 text-center shadow-2xl">
          <h1 className="font-display text-xl text-white">Không tìm thấy phòng</h1>
          <p className="mt-2 text-sm text-slate-300">
            Mã phòng {activeRoomId || 'không hợp lệ'} không tồn tại hoặc đã kết thúc.
          </p>
        </div>
      </main>
    );
  }

  if (
    syncState.roomError === 'auth-required' ||
    syncState.roomError === 'invalid-auth'
  ) {
    return (
      <main className="flex min-h-screen w-full items-center justify-center bg-[#0B1120] p-6 text-slate-100">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = pinInput.trim();
            if (/^\d{4}$/.test(trimmed)) {
              setActiveAuth(trimmed);
            }
          }}
          className="w-full max-w-sm rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl"
        >
          <div className="text-xs text-slate-400">
            Phòng {activeRoomId} · Player {playerIndex + 1}
          </div>
          <h1 className="mt-1 font-display text-xl text-white">
            Nhập mật khẩu thí sinh
          </h1>
          <p className="mt-1.5 text-xs text-slate-400">
            Vui lòng nhập mật khẩu 4 chữ số do Controller cung cấp để vào phòng.
          </p>

          {syncState.roomError === 'invalid-auth' && (
            <div className="mt-3 rounded-lg border border-red-800/80 bg-red-950/50 px-3 py-2 text-xs text-red-200">
              Mật khẩu không đúng. Vui lòng thử lại.
            </div>
          )}

          <div className="mt-4">
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="Nhập 4 chữ số..."
              autoFocus
              aria-label="Mật khẩu 4 chữ số"
              className="w-full rounded-lg border border-slate-700 bg-[#0B1120] px-3.5 py-2.5 text-center font-mono-tabular text-lg tracking-widest text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={!/^\d{4}$/.test(pinInput.trim())}
            style={
              /^\d{4}$/.test(pinInput.trim())
                ? { backgroundColor: '#1E40AF', color: '#FFFFFF' }
                : undefined
            }
            className="mt-4 min-h-[42px] w-full rounded-lg border border-blue-900 px-4 py-2 text-sm font-medium transition-colors"
          >
            Vào phòng
          </button>
        </form>
      </main>
    );
  }

  return (
    <div className="flex min-h-screen w-full flex-col bg-[#0B1120] text-slate-100 lg:h-screen lg:flex-row lg:overflow-hidden">
      {/* 80% bên trái: đồng bộ hoàn toàn với màn Viewer */}
      <section
        aria-label="Màn hình hiển thị Viewer"
        style={{ borderColor: viewBorderColor }}
        className="viewer-stage-root flex min-h-[50vh] w-full flex-col overflow-hidden border-b-4 lg:h-full lg:w-[80%] lg:border-b-0 lg:border-r-4"
      >
        <ViewerStage
          view={view}
          showData={showData}
          khoiDongState={syncState.khoiDongState}
          khoiDongSyncedAtPerf={syncState.khoiDongSyncedAtPerf}
          vcnvState={syncState.vcnvState}
          vcnvSyncedAtPerf={syncState.vcnvSyncedAtPerf}
          tangTocState={syncState.tangTocState}
          tangTocSyncedAtPerf={syncState.tangTocSyncedAtPerf}
          veDichState={syncState.veDichState}
          veDichSyncedAtPerf={syncState.veDichSyncedAtPerf}
          chpState={syncState.chpState}
          chpSyncedAtPerf={syncState.chpSyncedAtPerf}
          monitorData={monitorData}
        />
      </section>

      {/* 20% bên phải: bảng điều khiển của thí sinh */}
      <aside
        aria-label={`Khu vực điều khiển ${playerName}`}
        className="flex w-full flex-col justify-between overflow-y-auto bg-[#0F172A] p-4 lg:h-full lg:w-[20%] lg:min-w-[260px]"
      >
        {/* Ô tên người chơi và tên vòng */}
        <div
          style={{
            backgroundImage: `linear-gradient(135deg, ${theme.from} 0%, ${theme.to} 100%)`,
            color: theme.textColor,
            borderColor: viewBorderColor,
            boxShadow: `inset 0 0 0 2px rgba(11, 17, 32, 0.85), 0 0 0 1px rgba(11, 17, 32, 0.9), 0 0 14px ${viewBorderColor}66`,
          }}
          className="rounded-lg border-[3px] px-4 py-3.5"
        >
          <div className="truncate font-display text-lg leading-tight">
            {playerName}
          </div>
          <div className="mt-1 truncate text-xs opacity-95">{roundName}</div>
        </div>

        {/* Khu vực nhập đáp án + trạng thái (vị trí cố định) */}
        <div className="mt-4 flex flex-col">
          <textarea
            rows={5}
            value={answerInput}
            onCompositionStart={() => {
              isComposingRef.current = true;
            }}
            onCompositionEnd={(e) => {
              isComposingRef.current = false;
              setAnswerInput(e.currentTarget.value.toUpperCase());
            }}
            onChange={(e) =>
              setAnswerInput(
                isComposingRef.current
                  ? e.target.value
                  : e.target.value.toUpperCase(),
              )
            }
            onKeyDown={handleInputKeyDown}
            disabled={!isAnswerOpen}
            placeholder={isAnswerOpen ? 'Nhập đáp án...' : 'Đáp án đang khóa'}
            aria-label="Nhập đáp án"
            className="w-full resize-none overflow-y-auto break-words rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-2.5 text-sm uppercase leading-snug text-white placeholder-slate-500 placeholder:normal-case focus:border-blue-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          />

          <button
            type="button"
            disabled={!isAnswerOpen}
            onClick={handleSendAnswer}
            style={
              isAnswerOpen
                ? { backgroundColor: '#166534', color: '#FFFFFF' }
                : undefined
            }
            className="mt-3 min-h-[46px] w-full rounded-lg border border-emerald-900 px-4 py-2.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            Gửi đáp án
          </button>

          <AutoFitStatus
            lines={answerStatusLines}
            className="mt-3 rounded-md border border-slate-800 bg-[#0B1120] px-3 py-2 text-slate-200"
          />
        </div>

        {/* Khoảng cách rõ ràng giữa nút Gửi đáp án và nút Chuông */}
        <div className="mt-8 flex flex-col border-t border-slate-800 pt-6">
          <button
            type="button"
            disabled={!canPressBuzz}
            onClick={handlePressBuzz}
            style={
              canPressBuzz
                ? { backgroundColor: '#6B21A8', color: '#FFFFFF' }
                : undefined
            }
            className="min-h-[54px] w-full rounded-lg border border-purple-900 px-4 py-3 text-base transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400"
          >
            Chuông
          </button>

          <AutoFitStatus
            lines={bellStatusLines}
            className="mt-3 rounded-md border border-slate-800 bg-[#0B1120] px-3 py-2 text-slate-200"
          />
        </div>
      </aside>
    </div>
  );
}
