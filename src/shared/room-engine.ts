import {
  CHP_TIMER_MS,
  KHOI_DONG_MAX_QUESTIONS,
  KHOI_DONG_TIMER_MS,
  VCNV_ROW_COUNT,
  VCNV_TIMER_MS,
  VE_DICH_BOARD_CELL_COUNT,
  createEmptyChpState,
  createEmptyKhoiDongState,
  createEmptyMonitorData,
  createEmptyRoundControl,
  createEmptyShowData,
  createEmptyTangTocState,
  createEmptyVcnvState,
  createEmptyVeDichState,
  generateRandomVcnvPieces,
  getKhoiDongQuestions,
  isValidViewId,
} from './views';
import type {
  AnswerRoundKey,
  BuzzRoundKey,
  ChpState,
  KhoiDongState,
  KhoiDongTurnType,
  MonitorData,
  QuestionBank,
  RoundControlState,
  ShowData,
  TangTocDurationSec,
  TangTocState,
  TangTocSubView,
  VcnvState,
  VcnvSubView,
  VeDichBoardMusic,
  VeDichClockDurationSec,
  VeDichMode,
  VeDichQuestionMusic,
  VeDichState,
  VeDichSubView,
  ViewId,
} from './views';

export interface RoomSnapshot {
  view: ViewId;
  showData: ShowData;
  monitorData: MonitorData;
  roundControl: RoundControlState;
  khoiDongState: KhoiDongState;
  vcnvState: VcnvState;
  tangTocState: TangTocState;
  veDichState: VeDichState;
  chpState: ChpState;
  updatedAt: number;
}

const VALID_BUZZ_ROUNDS = new Set<BuzzRoundKey>([
  'round1',
  'round2',
  'round4',
  'chp',
]);
const VALID_ANSWER_ROUNDS = new Set<AnswerRoundKey>([
  'round2',
  'round3',
  'round4',
]);
const VALID_VCNV_SUBVIEWS = new Set<VcnvSubView>([
  'hang-ngang',
  'cau-hoi',
  'dap-an',
  'hinh-anh',
]);
const VALID_TANG_TOC_SUBVIEWS = new Set<TangTocSubView>(['cau-hoi', 'dap-an']);
const VALID_VE_DICH_SUBVIEWS = new Set<VeDichSubView>([
  'bang',
  'cau-hoi',
  'media',
  'dap-an',
]);

export function createEmptyRoomSnapshot(nowMs = Date.now()): RoomSnapshot {
  return {
    view: 'trong',
    showData: createEmptyShowData(),
    monitorData: createEmptyMonitorData(),
    roundControl: createEmptyRoundControl(),
    khoiDongState: createEmptyKhoiDongState(),
    vcnvState: createEmptyVcnvState(),
    tangTocState: createEmptyTangTocState(),
    veDichState: createEmptyVeDichState(),
    chpState: createEmptyChpState(),
    updatedAt: nowMs,
  };
}

function getLiveRemaining(
  timerRunning: boolean,
  timerRemainingMs: number,
  timerEndsAt: number | null | undefined,
  nowMs: number,
): number {
  if (timerRunning && typeof timerEndsAt === 'number' && Number.isFinite(timerEndsAt)) {
    return Math.max(0, Math.round(timerEndsAt - nowMs));
  }
  return Math.max(0, Math.round(timerRemainingMs));
}

export function normalizeRoomSnapshot(
  raw: Partial<{
    view: unknown;
    showData: unknown;
    monitorData: unknown;
    roundControl: unknown;
    khoiDongState: unknown;
    vcnvState: unknown;
    tangTocState: unknown;
    veDichState: unknown;
    chpState: unknown;
    updatedAt: unknown;
  }>,
  fallback?: RoomSnapshot,
): RoomSnapshot {
  const base = fallback ?? createEmptyRoomSnapshot();

  const emptyShow = createEmptyShowData();
  const rawShow =
    raw.showData && typeof raw.showData === 'object'
      ? (raw.showData as Partial<ShowData>)
      : base.showData;
  const showData: ShowData = {
    matchName: typeof rawShow.matchName === 'string' ? rawShow.matchName : emptyShow.matchName,
    players:
      Array.isArray(rawShow.players) && rawShow.players.length === 5
        ? [
            String(rawShow.players[0] ?? ''),
            String(rawShow.players[1] ?? ''),
            String(rawShow.players[2] ?? ''),
            String(rawShow.players[3] ?? ''),
            String(rawShow.players[4] ?? ''),
          ]
        : base.showData.players,
    hasPlayer5:
      typeof rawShow.hasPlayer5 === 'boolean'
        ? rawShow.hasPlayer5
        : base.showData.hasPlayer5,
    revealedPlayers:
      Array.isArray(rawShow.revealedPlayers) && rawShow.revealedPlayers.length === 5
        ? [
            Boolean(rawShow.revealedPlayers[0]),
            Boolean(rawShow.revealedPlayers[1]),
            Boolean(rawShow.revealedPlayers[2]),
            Boolean(rawShow.revealedPlayers[3]),
            Boolean(rawShow.revealedPlayers[4]),
          ]
        : base.showData.revealedPlayers,
    scores:
      Array.isArray(rawShow.scores) && rawShow.scores.length === 5
        ? [
            Number(rawShow.scores[0]) || 0,
            Number(rawShow.scores[1]) || 0,
            Number(rawShow.scores[2]) || 0,
            Number(rawShow.scores[3]) || 0,
            Number(rawShow.scores[4]) || 0,
          ]
        : base.showData.scores,
    questionBank:
      rawShow.questionBank !== undefined
        ? (rawShow.questionBank as QuestionBank | null)
        : base.showData.questionBank,
  };

  const emptyMon = createEmptyMonitorData();
  const rawMon =
    raw.monitorData && typeof raw.monitorData === 'object'
      ? (raw.monitorData as Partial<MonitorData>)
      : base.monitorData;
  const monitorData: MonitorData = {
    buzzes: {
      round1: Array.isArray(rawMon.buzzes?.round1) ? rawMon.buzzes.round1 : emptyMon.buzzes.round1,
      round2: Array.isArray(rawMon.buzzes?.round2) ? rawMon.buzzes.round2 : emptyMon.buzzes.round2,
      round4: Array.isArray(rawMon.buzzes?.round4) ? rawMon.buzzes.round4 : emptyMon.buzzes.round4,
      chp: Array.isArray(rawMon.buzzes?.chp) ? rawMon.buzzes.chp : emptyMon.buzzes.chp,
    },
    answers: {
      round2: Array.isArray(rawMon.answers?.round2) ? rawMon.answers.round2 : emptyMon.answers.round2,
      round3: Array.isArray(rawMon.answers?.round3) ? rawMon.answers.round3 : emptyMon.answers.round3,
      round4: Array.isArray(rawMon.answers?.round4) ? rawMon.answers.round4 : emptyMon.answers.round4,
    },
  };

  const emptyCtrl = createEmptyRoundControl();
  const rawCtrl =
    raw.roundControl && typeof raw.roundControl === 'object'
      ? (raw.roundControl as Partial<RoundControlState>)
      : base.roundControl;
  const roundControl: RoundControlState = {
    answerUnlocked: {
      round2: Boolean(rawCtrl.answerUnlocked?.round2 ?? emptyCtrl.answerUnlocked.round2),
      round3: Boolean(rawCtrl.answerUnlocked?.round3 ?? emptyCtrl.answerUnlocked.round3),
      round4: Boolean(rawCtrl.answerUnlocked?.round4 ?? emptyCtrl.answerUnlocked.round4),
    },
    answerOpenedAt: {
      round2: rawCtrl.answerOpenedAt?.round2 ?? null,
      round3: rawCtrl.answerOpenedAt?.round3 ?? null,
      round4: rawCtrl.answerOpenedAt?.round4 ?? null,
    },
    buzzUnlocked: {
      round1: Boolean(rawCtrl.buzzUnlocked?.round1 ?? emptyCtrl.buzzUnlocked.round1),
      round2: Boolean(rawCtrl.buzzUnlocked?.round2 ?? emptyCtrl.buzzUnlocked.round2),
      round4: Boolean(rawCtrl.buzzUnlocked?.round4 ?? emptyCtrl.buzzUnlocked.round4),
      chp: Boolean(rawCtrl.buzzUnlocked?.chp ?? emptyCtrl.buzzUnlocked.chp),
    },
    buzzOpenedAt: {
      round1: rawCtrl.buzzOpenedAt?.round1 ?? null,
      round2: rawCtrl.buzzOpenedAt?.round2 ?? null,
      round4: rawCtrl.buzzOpenedAt?.round4 ?? null,
      chp: rawCtrl.buzzOpenedAt?.chp ?? null,
    },
  };

  const rawKd =
    raw.khoiDongState && typeof raw.khoiDongState === 'object'
      ? (raw.khoiDongState as Partial<KhoiDongState>)
      : {};
  const khoiDongState: KhoiDongState = {
    ...createEmptyKhoiDongState(),
    ...rawKd,
  };

  const rawVcnv =
    raw.vcnvState && typeof raw.vcnvState === 'object'
      ? (raw.vcnvState as Partial<VcnvState>)
      : {};
  const fallbackPieces =
    base.vcnvState.pieces.length === VCNV_ROW_COUNT
      ? base.vcnvState.pieces
      : generateRandomVcnvPieces();
  const vcnvState: VcnvState = {
    ...createEmptyVcnvState(),
    ...rawVcnv,
    pieces:
      Array.isArray(rawVcnv.pieces) && rawVcnv.pieces.length === VCNV_ROW_COUNT
        ? rawVcnv.pieces
        : fallbackPieces,
  };

  const rawTt =
    raw.tangTocState && typeof raw.tangTocState === 'object'
      ? (raw.tangTocState as Partial<TangTocState>)
      : {};
  const tangTocState: TangTocState = {
    ...createEmptyTangTocState(),
    ...rawTt,
  };

  const rawVd =
    raw.veDichState && typeof raw.veDichState === 'object'
      ? (raw.veDichState as Partial<VeDichState>)
      : {};
  const defaultVd = createEmptyVeDichState();
  const veDichState: VeDichState = {
    ...defaultVd,
    ...rawVd,
    revealedBoardCells:
      Array.isArray(rawVd.revealedBoardCells) &&
      rawVd.revealedBoardCells.length === VE_DICH_BOARD_CELL_COUNT
        ? rawVd.revealedBoardCells.map((c) => Boolean(c))
        : defaultVd.revealedBoardCells,
  };

  const rawChp =
    raw.chpState && typeof raw.chpState === 'object'
      ? (raw.chpState as Partial<ChpState>)
      : {};
  const chpState: ChpState = {
    ...createEmptyChpState(),
    ...rawChp,
  };

  return {
    view: isValidViewId(raw.view) ? raw.view : base.view,
    showData,
    monitorData,
    roundControl,
    khoiDongState,
    vcnvState,
    tangTocState,
    veDichState,
    chpState,
    updatedAt:
      typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt)
        ? raw.updatedAt
        : Date.now(),
  };
}

export function hydrateLiveSnapshot(
  snapshot: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  const kdRemaining = getLiveRemaining(
    snapshot.khoiDongState.timerRunning,
    snapshot.khoiDongState.timerRemainingMs,
    snapshot.khoiDongState.timerEndsAt,
    nowMs,
  );
  const vcnvRemaining = getLiveRemaining(
    snapshot.vcnvState.timerRunning,
    snapshot.vcnvState.timerRemainingMs,
    snapshot.vcnvState.timerEndsAt,
    nowMs,
  );
  const ttRemaining = getLiveRemaining(
    snapshot.tangTocState.timerRunning,
    snapshot.tangTocState.timerRemainingMs,
    snapshot.tangTocState.timerEndsAt,
    nowMs,
  );
  const vdRemaining = getLiveRemaining(
    snapshot.veDichState.timerRunning,
    snapshot.veDichState.timerRemainingMs,
    snapshot.veDichState.timerEndsAt,
    nowMs,
  );
  const vdMediaPos =
    snapshot.veDichState.mediaPlaying &&
    typeof snapshot.veDichState.mediaStartedAt === 'number' &&
    Number.isFinite(snapshot.veDichState.mediaStartedAt)
      ? Math.max(0, Math.round(nowMs - snapshot.veDichState.mediaStartedAt))
      : snapshot.veDichState.mediaPositionMs;
  const chpRemaining = getLiveRemaining(
    snapshot.chpState.timerRunning,
    snapshot.chpState.timerRemainingMs,
    snapshot.chpState.timerEndsAt,
    nowMs,
  );

  return {
    ...snapshot,
    khoiDongState: {
      ...snapshot.khoiDongState,
      timerRemainingMs: kdRemaining,
    },
    vcnvState: {
      ...snapshot.vcnvState,
      timerRemainingMs: vcnvRemaining,
    },
    tangTocState: {
      ...snapshot.tangTocState,
      timerRemainingMs: ttRemaining,
    },
    veDichState: {
      ...snapshot.veDichState,
      timerRemainingMs: vdRemaining,
      mediaPositionMs: vdMediaPos,
    },
    chpState: {
      ...snapshot.chpState,
      timerRemainingMs: chpRemaining,
    },
  };
}

export function sanitizeShowDataPatch(
  current: ShowData,
  patch: Partial<ShowData>,
): ShowData {
  return {
    matchName:
      typeof patch.matchName === 'string'
        ? patch.matchName.slice(0, 200)
        : current.matchName,
    players:
      Array.isArray(patch.players) && patch.players.length === 5
        ? [
            String(patch.players[0] ?? '').slice(0, 100),
            String(patch.players[1] ?? '').slice(0, 100),
            String(patch.players[2] ?? '').slice(0, 100),
            String(patch.players[3] ?? '').slice(0, 100),
            String(patch.players[4] ?? '').slice(0, 100),
          ]
        : current.players,
    hasPlayer5:
      typeof patch.hasPlayer5 === 'boolean' ? patch.hasPlayer5 : current.hasPlayer5,
    revealedPlayers:
      Array.isArray(patch.revealedPlayers) && patch.revealedPlayers.length === 5
        ? [
            Boolean(patch.revealedPlayers[0]),
            Boolean(patch.revealedPlayers[1]),
            Boolean(patch.revealedPlayers[2]),
            Boolean(patch.revealedPlayers[3]),
            Boolean(patch.revealedPlayers[4]),
          ]
        : current.revealedPlayers,
    scores:
      Array.isArray(patch.scores) && patch.scores.length === 5
        ? [
            Number.isFinite(Number(patch.scores[0])) ? Number(patch.scores[0]) : 0,
            Number.isFinite(Number(patch.scores[1])) ? Number(patch.scores[1]) : 0,
            Number.isFinite(Number(patch.scores[2])) ? Number(patch.scores[2]) : 0,
            Number.isFinite(Number(patch.scores[3])) ? Number(patch.scores[3]) : 0,
            Number.isFinite(Number(patch.scores[4])) ? Number(patch.scores[4]) : 0,
          ]
        : current.scores,
    questionBank:
      patch.questionBank !== undefined
        ? (patch.questionBank as QuestionBank | null)
        : current.questionBank,
  };
}

export function applyViewChange(
  room: RoomSnapshot,
  nextView: ViewId,
  nowMs = Date.now(),
): RoomSnapshot {
  if (!isValidViewId(nextView)) return room;

  let next = { ...room };

  if (
    next.view === 'khoi-dong' &&
    nextView !== 'khoi-dong' &&
    next.khoiDongState.timerRunning
  ) {
    next = {
      ...next,
      khoiDongState: {
        ...next.khoiDongState,
        timerRunning: false,
        timerRemainingMs: getLiveRemaining(
          true,
          next.khoiDongState.timerRemainingMs,
          next.khoiDongState.timerEndsAt,
          nowMs,
        ),
        timerEndsAt: null,
      },
    };
  }

  if (
    next.view === 'vuot-chuong-ngai-vat' &&
    nextView !== 'vuot-chuong-ngai-vat' &&
    next.vcnvState.timerRunning
  ) {
    next = {
      ...next,
      vcnvState: {
        ...next.vcnvState,
        timerRunning: false,
        timerRemainingMs: getLiveRemaining(
          true,
          next.vcnvState.timerRemainingMs,
          next.vcnvState.timerEndsAt,
          nowMs,
        ),
        timerEndsAt: null,
      },
    };
  }

  if (
    next.view === 'tang-toc' &&
    nextView !== 'tang-toc' &&
    next.tangTocState.timerRunning
  ) {
    next = {
      ...next,
      tangTocState: {
        ...next.tangTocState,
        timerRunning: false,
        timerRemainingMs: getLiveRemaining(
          true,
          next.tangTocState.timerRemainingMs,
          next.tangTocState.timerEndsAt,
          nowMs,
        ),
        timerEndsAt: null,
      },
    };
  }

  if (
    next.view === 've-dich' &&
    nextView !== 've-dich' &&
    (next.veDichState.timerRunning || next.veDichState.mediaPlaying)
  ) {
    next = {
      ...next,
      veDichState: {
        ...next.veDichState,
        mediaPlaying: false,
        mediaPositionMs: 0,
        mediaStartedAt: null,
        timerRunning: false,
        timerRemainingMs: getLiveRemaining(
          next.veDichState.timerRunning,
          next.veDichState.timerRemainingMs,
          next.veDichState.timerEndsAt,
          nowMs,
        ),
        timerEndsAt: null,
        timerMode: null,
      },
    };
  }

  if (
    next.view === 'cau-hoi-phu' &&
    nextView !== 'cau-hoi-phu' &&
    next.chpState.timerRunning
  ) {
    next = {
      ...next,
      chpState: {
        ...next.chpState,
        timerRunning: false,
        timerRemainingMs: getLiveRemaining(
          true,
          next.chpState.timerRemainingMs,
          next.chpState.timerEndsAt,
          nowMs,
        ),
        timerEndsAt: null,
      },
      roundControl: {
        ...next.roundControl,
        buzzUnlocked: {
          ...next.roundControl.buzzUnlocked,
          chp: false,
        },
        buzzOpenedAt: {
          ...next.roundControl.buzzOpenedAt,
          chp: null,
        },
      },
    };
  }

  return {
    ...next,
    view: nextView,
    updatedAt: nowMs,
  };
}

export function applyShowDataPatch(
  room: RoomSnapshot,
  patch: Partial<ShowData>,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    showData: sanitizeShowDataPatch(room.showData, patch),
    updatedAt: nowMs,
  };
}

export function applyRoundLock(
  room: RoomSnapshot,
  kind: 'answer' | 'buzz',
  round: string,
  unlocked: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  if (kind === 'answer' && VALID_ANSWER_ROUNDS.has(round as AnswerRoundKey)) {
    const key = round as AnswerRoundKey;
    return {
      ...room,
      roundControl: {
        ...room.roundControl,
        answerUnlocked: { ...room.roundControl.answerUnlocked, [key]: unlocked },
        answerOpenedAt: {
          ...room.roundControl.answerOpenedAt,
          [key]: unlocked ? nowMs : null,
        },
      },
      updatedAt: nowMs,
    };
  }
  if (kind === 'buzz' && VALID_BUZZ_ROUNDS.has(round as BuzzRoundKey)) {
    const key = round as BuzzRoundKey;
    return {
      ...room,
      roundControl: {
        ...room.roundControl,
        buzzUnlocked: { ...room.roundControl.buzzUnlocked, [key]: unlocked },
        buzzOpenedAt: {
          ...room.roundControl.buzzOpenedAt,
          [key]: unlocked ? nowMs : null,
        },
      },
      updatedAt: nowMs,
    };
  }
  return room;
}

export function applyClearMonitor(
  room: RoomSnapshot,
  target: 'buzz' | 'answer' | 'all',
  round?: string,
  nowMs = Date.now(),
): RoomSnapshot {
  if (target === 'all') {
    return {
      ...room,
      monitorData: createEmptyMonitorData(),
      updatedAt: nowMs,
    };
  }
  if (target === 'buzz' && round && VALID_BUZZ_ROUNDS.has(round as BuzzRoundKey)) {
    const key = round as BuzzRoundKey;
    return {
      ...room,
      monitorData: {
        ...room.monitorData,
        buzzes: { ...room.monitorData.buzzes, [key]: [] },
      },
      roundControl: room.roundControl.buzzUnlocked[key]
        ? {
            ...room.roundControl,
            buzzOpenedAt: { ...room.roundControl.buzzOpenedAt, [key]: nowMs },
          }
        : room.roundControl,
      updatedAt: nowMs,
    };
  }
  if (target === 'answer' && round && VALID_ANSWER_ROUNDS.has(round as AnswerRoundKey)) {
    const key = round as AnswerRoundKey;
    return {
      ...room,
      monitorData: {
        ...room.monitorData,
        answers: { ...room.monitorData.answers, [key]: [] },
      },
      roundControl: room.roundControl.answerUnlocked[key]
        ? {
            ...room.roundControl,
            answerOpenedAt: { ...room.roundControl.answerOpenedAt, [key]: nowMs },
          }
        : room.roundControl,
      updatedAt: nowMs,
    };
  }
  return room;
}

export function applyKhoiDongSelectTurn(
  room: RoomSnapshot,
  turnType: KhoiDongTurnType,
  playerIndex?: number,
  nowMs = Date.now(),
): RoomSnapshot {
  const maxPlayerIdx = room.showData.hasPlayer5 ? 4 : 3;
  const safePlayerIndex =
    typeof playerIndex === 'number' &&
    Number.isInteger(playerIndex) &&
    playerIndex >= 0 &&
    playerIndex <= maxPlayerIdx
      ? playerIndex
      : 0;

  return {
    ...room,
    khoiDongState: {
      ...room.khoiDongState,
      turnType,
      activePlayerIndex:
        turnType === 'individual'
          ? safePlayerIndex
          : room.khoiDongState.activePlayerIndex,
      questionIndex: 0,
      finished: false,
      timerRunning: false,
      timerRemainingMs: KHOI_DONG_TIMER_MS,
      timerEndsAt: null,
    },
    monitorData: {
      ...room.monitorData,
      buzzes: { ...room.monitorData.buzzes, round1: [] },
    },
    roundControl: {
      ...room.roundControl,
      buzzUnlocked: { ...room.roundControl.buzzUnlocked, round1: false },
      buzzOpenedAt: { ...room.roundControl.buzzOpenedAt, round1: null },
    },
    updatedAt: nowMs,
  };
}

export function applyKhoiDongTimer(
  room: RoomSnapshot,
  action: 'start' | 'pause' | 'reset',
  nowMs = Date.now(),
): RoomSnapshot {
  if (action === 'start') {
    if (
      room.khoiDongState.turnType !== 'individual' ||
      room.khoiDongState.finished ||
      room.khoiDongState.timerRunning ||
      room.khoiDongState.timerRemainingMs <= 0
    ) {
      return room;
    }
    return {
      ...room,
      khoiDongState: {
        ...room.khoiDongState,
        timerRunning: true,
        timerEndsAt: nowMs + room.khoiDongState.timerRemainingMs,
      },
      updatedAt: nowMs,
    };
  }

  if (action === 'pause') {
    if (!room.khoiDongState.timerRunning) return room;
    const remaining = getLiveRemaining(
      true,
      room.khoiDongState.timerRemainingMs,
      room.khoiDongState.timerEndsAt,
      nowMs,
    );
    return {
      ...room,
      khoiDongState: {
        ...room.khoiDongState,
        timerRunning: false,
        timerRemainingMs: remaining,
        timerEndsAt: null,
      },
      updatedAt: nowMs,
    };
  }

  if (action === 'reset') {
    return {
      ...room,
      khoiDongState: {
        ...room.khoiDongState,
        questionIndex: 0,
        finished: false,
        timerRunning: false,
        timerRemainingMs: KHOI_DONG_TIMER_MS,
        timerEndsAt: null,
      },
      monitorData: {
        ...room.monitorData,
        buzzes: { ...room.monitorData.buzzes, round1: [] },
      },
      roundControl: {
        ...room.roundControl,
        buzzUnlocked: { ...room.roundControl.buzzUnlocked, round1: false },
        buzzOpenedAt: { ...room.roundControl.buzzOpenedAt, round1: null },
      },
      updatedAt: nowMs,
    };
  }

  return room;
}

export function applyKhoiDongJudge(
  room: RoomSnapshot,
  action: 'correct' | 'wrong' | 'skip',
  targetPlayerIndex?: number,
  nowMs = Date.now(),
): RoomSnapshot {
  const questions = getKhoiDongQuestions(
    room.showData.questionBank,
    room.khoiDongState,
  );
  const totalQuestions = Math.min(KHOI_DONG_MAX_QUESTIONS, questions.length);
  if (room.khoiDongState.finished || totalQuestions === 0) return room;

  const maxPlayerIdx = room.showData.hasPlayer5 ? 4 : 3;
  let nextShowData = room.showData;

  if (room.khoiDongState.turnType === 'individual') {
    const idx = Math.min(
      maxPlayerIdx,
      Math.max(0, room.khoiDongState.activePlayerIndex),
    );
    if (action === 'correct') {
      const nextScores = [...room.showData.scores] as ShowData['scores'];
      nextScores[idx] = Number(nextScores[idx] ?? 0) + 10;
      nextShowData = { ...nextShowData, scores: nextScores };
    }

    const nextIndex = room.khoiDongState.questionIndex + 1;
    if (nextIndex < totalQuestions) {
      return {
        ...room,
        showData: nextShowData,
        khoiDongState: {
          ...room.khoiDongState,
          questionIndex: nextIndex,
        },
        updatedAt: nowMs,
      };
    }
    const remaining = getLiveRemaining(
      room.khoiDongState.timerRunning,
      room.khoiDongState.timerRemainingMs,
      room.khoiDongState.timerEndsAt,
      nowMs,
    );
    return {
      ...room,
      showData: nextShowData,
      khoiDongState: {
        ...room.khoiDongState,
        finished: true,
        timerRunning: false,
        timerRemainingMs: remaining,
        timerEndsAt: null,
      },
      updatedAt: nowMs,
    };
  }

  if (action === 'correct' || action === 'wrong') {
    let winnerIdx: number | null = null;
    if (
      typeof targetPlayerIndex === 'number' &&
      Number.isInteger(targetPlayerIndex) &&
      targetPlayerIndex >= 0 &&
      targetPlayerIndex <= maxPlayerIdx
    ) {
      winnerIdx = targetPlayerIndex;
    } else if (room.monitorData.buzzes.round1.length > 0) {
      const sorted = [...room.monitorData.buzzes.round1].sort(
        (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
      );
      const candidate = sorted[0]?.playerIndex;
      if (
        typeof candidate === 'number' &&
        candidate >= 0 &&
        candidate <= maxPlayerIdx
      ) {
        winnerIdx = candidate;
      }
    }

    if (winnerIdx === null) return room;

    const delta = action === 'correct' ? 10 : -5;
    const nextScores = [...room.showData.scores] as ShowData['scores'];
    nextScores[winnerIdx] = Number(nextScores[winnerIdx] ?? 0) + delta;
    nextShowData = { ...nextShowData, scores: nextScores };
  }

  const nextIndex = room.khoiDongState.questionIndex + 1;
  return {
    ...room,
    showData: nextShowData,
    monitorData: {
      ...room.monitorData,
      buzzes: { ...room.monitorData.buzzes, round1: [] },
    },
    roundControl: {
      ...room.roundControl,
      buzzUnlocked: { ...room.roundControl.buzzUnlocked, round1: false },
      buzzOpenedAt: { ...room.roundControl.buzzOpenedAt, round1: null },
    },
    khoiDongState:
      nextIndex < totalQuestions
        ? { ...room.khoiDongState, questionIndex: nextIndex }
        : { ...room.khoiDongState, finished: true },
    updatedAt: nowMs,
  };
}

export function applyKhoiDongToggleGraphics(
  room: RoomSnapshot,
  visible?: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    khoiDongState: {
      ...room.khoiDongState,
      graphicsVisible:
        typeof visible === 'boolean'
          ? visible
          : !room.khoiDongState.graphicsVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyKhoiDongToggleQuestion(
  room: RoomSnapshot,
  visible?: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    khoiDongState: {
      ...room.khoiDongState,
      questionVisible:
        typeof visible === 'boolean'
          ? visible
          : !room.khoiDongState.questionVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyKhoiDongAnimateGraphics(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    khoiDongState: {
      ...room.khoiDongState,
      graphicsVisible: true,
      animationNonce: room.khoiDongState.animationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyKhoiDongBuzz(
  room: RoomSnapshot,
  action: 'open' | 'reset-open' | 'reset-lock',
  nowMs = Date.now(),
): RoomSnapshot {
  if (action === 'open') {
    if (room.monitorData.buzzes.round1.length > 0) return room;
    return {
      ...room,
      roundControl: {
        ...room.roundControl,
        buzzUnlocked: { ...room.roundControl.buzzUnlocked, round1: true },
        buzzOpenedAt: { ...room.roundControl.buzzOpenedAt, round1: nowMs },
      },
      updatedAt: nowMs,
    };
  }
  if (action === 'reset-open') {
    return {
      ...room,
      monitorData: {
        ...room.monitorData,
        buzzes: { ...room.monitorData.buzzes, round1: [] },
      },
      roundControl: {
        ...room.roundControl,
        buzzUnlocked: { ...room.roundControl.buzzUnlocked, round1: true },
        buzzOpenedAt: { ...room.roundControl.buzzOpenedAt, round1: nowMs },
      },
      updatedAt: nowMs,
    };
  }
  if (action === 'reset-lock') {
    return {
      ...room,
      monitorData: {
        ...room.monitorData,
        buzzes: { ...room.monitorData.buzzes, round1: [] },
      },
      roundControl: {
        ...room.roundControl,
        buzzUnlocked: { ...room.roundControl.buzzUnlocked, round1: false },
        buzzOpenedAt: { ...room.roundControl.buzzOpenedAt, round1: null },
      },
      updatedAt: nowMs,
    };
  }
  return room;
}

export function applyVcnvSubView(
  room: RoomSnapshot,
  subView: VcnvSubView,
  nowMs = Date.now(),
): RoomSnapshot {
  if (!VALID_VCNV_SUBVIEWS.has(subView)) return room;
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      subView,
      answersAnimationNonce:
        subView === 'dap-an'
          ? room.vcnvState.answersAnimationNonce + 1
          : room.vcnvState.answersAnimationNonce,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvToggleRows(
  room: RoomSnapshot,
  visible?: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      rowsVisible:
        typeof visible === 'boolean' ? visible : !room.vcnvState.rowsVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvSelectRow(
  room: RoomSnapshot,
  rowIndex: number,
  nowMs = Date.now(),
): RoomSnapshot {
  if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex >= VCNV_ROW_COUNT) {
    return room;
  }
  const nextStatuses = [...room.vcnvState.rowStatuses] as VcnvState['rowStatuses'];
  for (let i = 0; i < nextStatuses.length; i += 1) {
    if (nextStatuses[i] === 'selected') {
      nextStatuses[i] = 'unselected';
    }
  }
  nextStatuses[rowIndex] = 'selected';
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      selectedRowIndex: rowIndex,
      rowStatuses: nextStatuses,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvDeselectRow(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  const nextStatuses = [...room.vcnvState.rowStatuses] as VcnvState['rowStatuses'];
  for (let i = 0; i < nextStatuses.length; i += 1) {
    if (nextStatuses[i] === 'selected') {
      nextStatuses[i] = 'unselected';
    }
  }
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      selectedRowIndex: null,
      rowStatuses: nextStatuses,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvJudgeRow(
  room: RoomSnapshot,
  action: 'correct' | 'wrong',
  rowIndex?: number,
  nowMs = Date.now(),
): RoomSnapshot {
  const targetIdx =
    typeof rowIndex === 'number' &&
    Number.isInteger(rowIndex) &&
    rowIndex >= 0 &&
    rowIndex < VCNV_ROW_COUNT
      ? rowIndex
      : room.vcnvState.selectedRowIndex;
  if (targetIdx === null || targetIdx < 0 || targetIdx >= VCNV_ROW_COUNT) {
    return room;
  }
  const nextStatuses = [...room.vcnvState.rowStatuses] as VcnvState['rowStatuses'];
  nextStatuses[targetIdx] = action;
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      rowStatuses: nextStatuses,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvRevealAllRows(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      selectedRowIndex: null,
      rowStatuses: [
        'correct',
        'correct',
        'correct',
        'correct',
        'correct',
        'correct',
        'correct',
        'correct',
      ],
      revealedPieces: [true, true, true, true, true, true, true, true],
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvResetAllRows(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      selectedRowIndex: null,
      rowStatuses: [
        'unselected',
        'unselected',
        'unselected',
        'unselected',
        'unselected',
        'unselected',
        'unselected',
        'unselected',
      ],
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvToggleQuestionGraphic(
  room: RoomSnapshot,
  visible?: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      questionGraphicVisible:
        typeof visible === 'boolean'
          ? visible
          : !room.vcnvState.questionGraphicVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvAnimateQuestion(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      questionGraphicVisible: true,
      questionAnimationNonce: room.vcnvState.questionAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvToggleQuestion(
  room: RoomSnapshot,
  visible?: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      questionVisible:
        typeof visible === 'boolean'
          ? visible
          : !room.vcnvState.questionVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvStart15s(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      questionGraphicVisible: true,
      timerRunning: true,
      timerRemainingMs: VCNV_TIMER_MS,
      timerEndsAt: nowMs + VCNV_TIMER_MS,
    },
    roundControl: {
      ...room.roundControl,
      answerUnlocked: { ...room.roundControl.answerUnlocked, round2: true },
      answerOpenedAt: { ...room.roundControl.answerOpenedAt, round2: nowMs },
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvStartFinal15s(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      timerRunning: true,
      timerRemainingMs: VCNV_TIMER_MS,
      timerEndsAt: nowMs + VCNV_TIMER_MS,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvCloseQuestion(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      questionGraphicVisible: false,
      questionVisible: false,
      timerRunning: false,
      timerRemainingMs: VCNV_TIMER_MS,
      timerEndsAt: null,
    },
    monitorData: {
      ...room.monitorData,
      answers: { ...room.monitorData.answers, round2: [] },
    },
    roundControl: {
      ...room.roundControl,
      answerUnlocked: { ...room.roundControl.answerUnlocked, round2: false },
      answerOpenedAt: { ...room.roundControl.answerOpenedAt, round2: null },
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvShowAnswers(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      subView: 'dap-an',
      answersAnimationNonce: room.vcnvState.answersAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvAnimateAnswers(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      answersAnimationNonce: room.vcnvState.answersAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvLockedPlayers(
  room: RoomSnapshot,
  lockedPlayers: boolean[],
  nowMs = Date.now(),
): RoomSnapshot {
  if (!Array.isArray(lockedPlayers) || lockedPlayers.length !== 5) return room;
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      lockedAnswerPlayers: [
        Boolean(lockedPlayers[0]),
        Boolean(lockedPlayers[1]),
        Boolean(lockedPlayers[2]),
        Boolean(lockedPlayers[3]),
        Boolean(lockedPlayers[4]),
      ],
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvLockBuzzPlayer5(
  room: RoomSnapshot,
  locked: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      lockBuzzPlayer5: Boolean(locked),
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvTogglePiece(
  room: RoomSnapshot,
  pieceIndex: number,
  nowMs = Date.now(),
): RoomSnapshot {
  if (
    !Number.isInteger(pieceIndex) ||
    pieceIndex < 0 ||
    pieceIndex >= VCNV_ROW_COUNT
  ) {
    return room;
  }
  const nextPieces = [...room.vcnvState.revealedPieces] as VcnvState['revealedPieces'];
  nextPieces[pieceIndex] = !nextPieces[pieceIndex];
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      revealedPieces: nextPieces,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvSetAllPieces(
  room: RoomSnapshot,
  revealed: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  const val = Boolean(revealed);
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      revealedPieces: [val, val, val, val, val, val, val, val],
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvRandomizePieces(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    vcnvState: {
      ...room.vcnvState,
      pieces: generateRandomVcnvPieces(),
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvBuzz(
  room: RoomSnapshot,
  action: 'open' | 'lock' | 'reset-open' | 'reset-lock',
  nowMs = Date.now(),
): RoomSnapshot {
  if (action === 'open') {
    return {
      ...room,
      roundControl: {
        ...room.roundControl,
        buzzUnlocked: { ...room.roundControl.buzzUnlocked, round2: true },
        buzzOpenedAt: { ...room.roundControl.buzzOpenedAt, round2: nowMs },
      },
      updatedAt: nowMs,
    };
  }
  if (action === 'lock') {
    return {
      ...room,
      roundControl: {
        ...room.roundControl,
        buzzUnlocked: { ...room.roundControl.buzzUnlocked, round2: false },
        buzzOpenedAt: { ...room.roundControl.buzzOpenedAt, round2: null },
      },
      updatedAt: nowMs,
    };
  }
  if (action === 'reset-open') {
    return {
      ...room,
      monitorData: {
        ...room.monitorData,
        buzzes: { ...room.monitorData.buzzes, round2: [] },
      },
      roundControl: {
        ...room.roundControl,
        buzzUnlocked: { ...room.roundControl.buzzUnlocked, round2: true },
        buzzOpenedAt: { ...room.roundControl.buzzOpenedAt, round2: nowMs },
      },
      updatedAt: nowMs,
    };
  }
  if (action === 'reset-lock') {
    return {
      ...room,
      monitorData: {
        ...room.monitorData,
        buzzes: { ...room.monitorData.buzzes, round2: [] },
      },
      roundControl: {
        ...room.roundControl,
        buzzUnlocked: { ...room.roundControl.buzzUnlocked, round2: false },
        buzzOpenedAt: { ...room.roundControl.buzzOpenedAt, round2: null },
      },
      updatedAt: nowMs,
    };
  }
  return room;
}

export function applyTangTocSubView(
  room: RoomSnapshot,
  subView: TangTocSubView,
  nowMs = Date.now(),
): RoomSnapshot {
  if (!VALID_TANG_TOC_SUBVIEWS.has(subView)) return room;
  return {
    ...room,
    tangTocState: {
      ...room.tangTocState,
      subView,
      answersAnimationNonce:
        subView === 'dap-an'
          ? room.tangTocState.answersAnimationNonce + 1
          : room.tangTocState.answersAnimationNonce,
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocSelectQuestion(
  room: RoomSnapshot,
  questionIndex: number,
  nowMs = Date.now(),
): RoomSnapshot {
  if (!Number.isInteger(questionIndex) || questionIndex < 0) return room;
  return {
    ...room,
    tangTocState: {
      ...room.tangTocState,
      questionIndex,
      questionVisible: true,
      mediaVisible: false,
      timerRunning: false,
      timerRemainingMs: room.tangTocState.durationSec * 1000,
      timerEndsAt: null,
    },
    monitorData: {
      ...room.monitorData,
      answers: { ...room.monitorData.answers, round3: [] },
    },
    roundControl: {
      ...room.roundControl,
      answerUnlocked: { ...room.roundControl.answerUnlocked, round3: false },
      answerOpenedAt: { ...room.roundControl.answerOpenedAt, round3: null },
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocSetDuration(
  room: RoomSnapshot,
  durationSec: TangTocDurationSec,
  nowMs = Date.now(),
): RoomSnapshot {
  if (durationSec !== 20 && durationSec !== 30 && durationSec !== 40) return room;
  return {
    ...room,
    tangTocState: {
      ...room.tangTocState,
      durationSec,
      timerRunning: false,
      timerRemainingMs: durationSec * 1000,
      timerEndsAt: null,
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocToggleQuestionGraphic(
  room: RoomSnapshot,
  visible?: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    tangTocState: {
      ...room.tangTocState,
      questionGraphicVisible:
        typeof visible === 'boolean'
          ? visible
          : !room.tangTocState.questionGraphicVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocAnimateQuestion(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    tangTocState: {
      ...room.tangTocState,
      questionGraphicVisible: true,
      questionAnimationNonce: room.tangTocState.questionAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocToggleQuestion(
  room: RoomSnapshot,
  visible?: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    tangTocState: {
      ...room.tangTocState,
      questionVisible:
        typeof visible === 'boolean'
          ? visible
          : !room.tangTocState.questionVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocToggleMedia(
  room: RoomSnapshot,
  visible?: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    tangTocState: {
      ...room.tangTocState,
      mediaVisible:
        typeof visible === 'boolean' ? visible : !room.tangTocState.mediaVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocStartCountdown(
  room: RoomSnapshot,
  showAndPlayMedia: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  const durationMs = room.tangTocState.durationSec * 1000;
  return {
    ...room,
    tangTocState: {
      ...room.tangTocState,
      questionGraphicVisible: true,
      questionVisible: showAndPlayMedia ? true : room.tangTocState.questionVisible,
      mediaVisible: showAndPlayMedia ? true : room.tangTocState.mediaVisible,
      mediaPlayNonce: showAndPlayMedia
        ? room.tangTocState.mediaPlayNonce + 1
        : room.tangTocState.mediaPlayNonce,
      timerRunning: true,
      timerRemainingMs: durationMs,
      timerEndsAt: nowMs + durationMs,
    },
    roundControl: {
      ...room.roundControl,
      answerUnlocked: { ...room.roundControl.answerUnlocked, round3: true },
      answerOpenedAt: { ...room.roundControl.answerOpenedAt, round3: nowMs },
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocCloseQuestion(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    tangTocState: {
      ...room.tangTocState,
      questionGraphicVisible: false,
      questionVisible: false,
      mediaVisible: false,
      timerRunning: false,
      timerRemainingMs: room.tangTocState.durationSec * 1000,
      timerEndsAt: null,
    },
    monitorData: {
      ...room.monitorData,
      answers: { ...room.monitorData.answers, round3: [] },
    },
    roundControl: {
      ...room.roundControl,
      answerUnlocked: { ...room.roundControl.answerUnlocked, round3: false },
      answerOpenedAt: { ...room.roundControl.answerOpenedAt, round3: null },
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocShowAnswers(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    tangTocState: {
      ...room.tangTocState,
      subView: 'dap-an',
      answersAnimationNonce: room.tangTocState.answersAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocAnimateAnswers(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    tangTocState: {
      ...room.tangTocState,
      answersAnimationNonce: room.tangTocState.answersAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichSubView(
  room: RoomSnapshot,
  subView: VeDichSubView,
  nowMs = Date.now(),
): RoomSnapshot {
  if (!VALID_VE_DICH_SUBVIEWS.has(subView)) return room;
  return {
    ...room,
    veDichState: {
      ...room.veDichState,
      subView,
      mediaPlaying: subView === 'media' ? room.veDichState.mediaPlaying : false,
      mediaPositionMs: subView === 'media' ? room.veDichState.mediaPositionMs : 0,
      mediaStartedAt: subView === 'media' ? room.veDichState.mediaStartedAt ?? null : null,
      answersAnimationNonce:
        subView === 'dap-an'
          ? room.veDichState.answersAnimationNonce + 1
          : room.veDichState.answersAnimationNonce,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichMode(
  room: RoomSnapshot,
  mode: VeDichMode,
  nowMs = Date.now(),
): RoomSnapshot {
  if (mode !== 'tan-cong' && mode !== 'phong-thu') return room;
  return {
    ...room,
    veDichState: { ...room.veDichState, mode },
    updatedAt: nowMs,
  };
}

export function applyVeDichBoardMusic(
  room: RoomSnapshot,
  boardMusic: VeDichBoardMusic,
  nowMs = Date.now(),
): RoomSnapshot {
  if (boardMusic !== 'music1' && boardMusic !== 'music2') return room;
  return {
    ...room,
    veDichState: { ...room.veDichState, boardMusic },
    updatedAt: nowMs,
  };
}

export function applyVeDichQuestionMusic(
  room: RoomSnapshot,
  questionMusic: VeDichQuestionMusic,
  nowMs = Date.now(),
): RoomSnapshot {
  if (questionMusic !== 'music1' && questionMusic !== 'music2') return room;
  return {
    ...room,
    veDichState: { ...room.veDichState, questionMusic },
    updatedAt: nowMs,
  };
}

export function applyVeDichSelectPlayer(
  room: RoomSnapshot,
  playerIndex: number,
  nowMs = Date.now(),
): RoomSnapshot {
  if (!Number.isInteger(playerIndex) || playerIndex < 0 || playerIndex > 4) {
    return room;
  }
  return {
    ...room,
    veDichState: {
      ...room.veDichState,
      selectedPlayerIndex: playerIndex,
      starSelected: false,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichSelectBoardCell(
  room: RoomSnapshot,
  cellIndex: number,
  nowMs = Date.now(),
): RoomSnapshot {
  if (
    !Number.isInteger(cellIndex) ||
    cellIndex < 0 ||
    cellIndex >= VE_DICH_BOARD_CELL_COUNT
  ) {
    return room;
  }
  const nextRevealed = [...room.veDichState.revealedBoardCells];
  nextRevealed[cellIndex] = true;
  return {
    ...room,
    veDichState: {
      ...room.veDichState,
      questionIndex: cellIndex,
      questionVisible: true,
      mediaVisible: false,
      mediaPlaying: false,
      mediaPositionMs: 0,
      mediaStartedAt: null,
      revealedBoardCells: nextRevealed,
      timerRunning: false,
      timerRemainingMs: (room.veDichState.clockDurationSec ?? 15) * 1000,
      timerEndsAt: null,
      timerMode: null,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichResetBoard(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    veDichState: {
      ...room.veDichState,
      questionIndex: -1,
      starSelected: false,
      revealedBoardCells: Array.from(
        { length: VE_DICH_BOARD_CELL_COUNT },
        () => false,
      ),
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichToggleBoardGraphic(
  room: RoomSnapshot,
  visible?: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    veDichState: {
      ...room.veDichState,
      boardGraphicVisible:
        typeof visible === 'boolean'
          ? visible
          : !room.veDichState.boardGraphicVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichAnimateBoard(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    veDichState: {
      ...room.veDichState,
      boardGraphicVisible: true,
      boardAnimationNonce: room.veDichState.boardAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichSelectQuestion(
  room: RoomSnapshot,
  questionIndex: number,
  nowMs = Date.now(),
): RoomSnapshot {
  if (!Number.isInteger(questionIndex) || questionIndex < 0) return room;
  return {
    ...room,
    veDichState: {
      ...room.veDichState,
      questionIndex,
      questionVisible: true,
      mediaVisible: false,
      mediaPlaying: false,
      mediaPositionMs: 0,
      mediaStartedAt: null,
      timerRunning: false,
      timerRemainingMs: (room.veDichState.clockDurationSec ?? 15) * 1000,
      timerEndsAt: null,
      timerMode: null,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichToggleQuestionGraphic(
  room: RoomSnapshot,
  visible?: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    veDichState: {
      ...room.veDichState,
      questionGraphicVisible:
        typeof visible === 'boolean'
          ? visible
          : !room.veDichState.questionGraphicVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichAnimateQuestion(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    veDichState: {
      ...room.veDichState,
      questionGraphicVisible: true,
      questionAnimationNonce: room.veDichState.questionAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichToggleQuestion(
  room: RoomSnapshot,
  visible?: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    veDichState: {
      ...room.veDichState,
      questionVisible:
        typeof visible === 'boolean'
          ? visible
          : !room.veDichState.questionVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichToggleMedia(
  room: RoomSnapshot,
  visible?: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  const nextVisible =
    typeof visible === 'boolean' ? visible : !room.veDichState.mediaVisible;
  return {
    ...room,
    veDichState: {
      ...room.veDichState,
      mediaVisible: nextVisible,
      mediaPlaying: nextVisible ? room.veDichState.mediaPlaying : false,
      mediaPositionMs: nextVisible ? room.veDichState.mediaPositionMs : 0,
      mediaStartedAt: nextVisible ? room.veDichState.mediaStartedAt ?? null : null,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichPlayMedia(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    veDichState: {
      ...room.veDichState,
      mediaVisible: true,
      mediaPlaying: true,
      mediaPlayNonce: room.veDichState.mediaPlayNonce + 1,
      mediaPositionMs: 0,
      mediaStartedAt: nowMs,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichStartCountdown(
  room: RoomSnapshot,
  durationSec: 5 | 10 | 15 | 20 | 30,
  mode: 'think' | 'answer' | 'buzz',
  nowMs = Date.now(),
): RoomSnapshot {
  if (
    durationSec !== 5 &&
    durationSec !== 10 &&
    durationSec !== 15 &&
    durationSec !== 20 &&
    durationSec !== 30
  ) {
    return room;
  }
  const durationMs = durationSec * 1000;
  let nextMonitor = room.monitorData;
  let nextRoundControl = room.roundControl;

  if (mode === 'answer') {
    nextRoundControl = {
      ...nextRoundControl,
      answerUnlocked: { ...nextRoundControl.answerUnlocked, round4: true },
      answerOpenedAt: { ...nextRoundControl.answerOpenedAt, round4: nowMs },
    };
  } else if (mode === 'buzz') {
    nextMonitor = {
      ...nextMonitor,
      buzzes: { ...nextMonitor.buzzes, round4: [] },
    };
    nextRoundControl = {
      ...nextRoundControl,
      buzzUnlocked: { ...nextRoundControl.buzzUnlocked, round4: true },
      buzzOpenedAt: { ...nextRoundControl.buzzOpenedAt, round4: nowMs },
    };
  }

  return {
    ...room,
    monitorData: nextMonitor,
    roundControl: nextRoundControl,
    veDichState: {
      ...room.veDichState,
      questionGraphicVisible: true,
      timerRunning: true,
      timerRemainingMs: durationMs,
      timerEndsAt: nowMs + durationMs,
      timerMode: mode,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichSetClockDuration(
  room: RoomSnapshot,
  durationSec: VeDichClockDurationSec,
  nowMs = Date.now(),
): RoomSnapshot {
  if (
    durationSec !== 10 &&
    durationSec !== 15 &&
    durationSec !== 20 &&
    durationSec !== 30
  ) {
    return room;
  }
  return {
    ...room,
    veDichState: {
      ...room.veDichState,
      clockDurationSec: durationSec,
      timerRunning: false,
      timerRemainingMs: durationSec * 1000,
      timerEndsAt: null,
      timerMode: null,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichLockedBuzzPlayers(
  room: RoomSnapshot,
  lockedPlayers: boolean[],
  nowMs = Date.now(),
): RoomSnapshot {
  if (!Array.isArray(lockedPlayers) || lockedPlayers.length !== 5) return room;
  return {
    ...room,
    veDichState: {
      ...room.veDichState,
      lockedBuzzPlayers: [
        Boolean(lockedPlayers[0]),
        Boolean(lockedPlayers[1]),
        Boolean(lockedPlayers[2]),
        Boolean(lockedPlayers[3]),
        Boolean(lockedPlayers[4]),
      ],
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichToggleStar(
  room: RoomSnapshot,
  selected?: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    veDichState: {
      ...room.veDichState,
      starSelected:
        typeof selected === 'boolean' ? selected : !room.veDichState.starSelected,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichCloseQuestion(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    veDichState: {
      ...room.veDichState,
      questionGraphicVisible: false,
      questionVisible: false,
      mediaVisible: false,
      mediaPlaying: false,
      mediaPositionMs: 0,
      mediaStartedAt: null,
      starSelected: false,
      timerRunning: false,
      timerRemainingMs: (room.veDichState.clockDurationSec ?? 15) * 1000,
      timerEndsAt: null,
      timerMode: null,
    },
    monitorData: {
      ...room.monitorData,
      answers: { ...room.monitorData.answers, round4: [] },
      buzzes: { ...room.monitorData.buzzes, round4: [] },
    },
    roundControl: {
      ...room.roundControl,
      answerUnlocked: { ...room.roundControl.answerUnlocked, round4: false },
      answerOpenedAt: { ...room.roundControl.answerOpenedAt, round4: null },
      buzzUnlocked: { ...room.roundControl.buzzUnlocked, round4: false },
      buzzOpenedAt: { ...room.roundControl.buzzOpenedAt, round4: null },
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichShowAnswers(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    veDichState: {
      ...room.veDichState,
      subView: 'dap-an',
      answersAnimationNonce: room.veDichState.answersAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichAnimateAnswers(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    veDichState: {
      ...room.veDichState,
      answersAnimationNonce: room.veDichState.answersAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyChpToggleQuestionGraphic(
  room: RoomSnapshot,
  visible?: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  const nextVisible =
    typeof visible === 'boolean'
      ? visible
      : !room.chpState.questionGraphicVisible;
  return {
    ...room,
    chpState: {
      ...room.chpState,
      questionGraphicVisible: nextVisible,
      questionAnimationNonce:
        nextVisible && !room.chpState.questionGraphicVisible
          ? room.chpState.questionAnimationNonce + 1
          : room.chpState.questionAnimationNonce,
    },
    updatedAt: nowMs,
  };
}

export function applyChpToggleQuestion(
  room: RoomSnapshot,
  visible?: boolean,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    chpState: {
      ...room.chpState,
      questionVisible:
        typeof visible === 'boolean'
          ? visible
          : !room.chpState.questionVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyChpVisiblePlayers(
  room: RoomSnapshot,
  visiblePlayers: boolean[],
  nowMs = Date.now(),
): RoomSnapshot {
  if (!Array.isArray(visiblePlayers) || visiblePlayers.length !== 5) return room;
  return {
    ...room,
    chpState: {
      ...room.chpState,
      visiblePlayers: [
        Boolean(visiblePlayers[0]),
        Boolean(visiblePlayers[1]),
        Boolean(visiblePlayers[2]),
        Boolean(visiblePlayers[3]),
        Boolean(visiblePlayers[4]),
      ],
    },
    updatedAt: nowMs,
  };
}

export function applyChpLockedBuzzPlayers(
  room: RoomSnapshot,
  lockedPlayers: boolean[],
  nowMs = Date.now(),
): RoomSnapshot {
  if (!Array.isArray(lockedPlayers) || lockedPlayers.length !== 5) return room;
  return {
    ...room,
    chpState: {
      ...room.chpState,
      lockedBuzzPlayers: [
        Boolean(lockedPlayers[0]),
        Boolean(lockedPlayers[1]),
        Boolean(lockedPlayers[2]),
        Boolean(lockedPlayers[3]),
        Boolean(lockedPlayers[4]),
      ],
    },
    updatedAt: nowMs,
  };
}

export function applyChpControlTimer(
  room: RoomSnapshot,
  action: 'start15s' | 'pause' | 'resume',
  nowMs = Date.now(),
): RoomSnapshot {
  if (action === 'start15s') {
    return {
      ...room,
      chpState: {
        ...room.chpState,
        questionGraphicVisible: true,
        attemptedBuzzPlayers: [false, false, false, false, false],
        activeBuzzPlayerIndex: null,
        timerRunning: true,
        timerRemainingMs: CHP_TIMER_MS,
        timerEndsAt: nowMs + CHP_TIMER_MS,
      },
      monitorData: {
        ...room.monitorData,
        buzzes: { ...room.monitorData.buzzes, chp: [] },
      },
      roundControl: {
        ...room.roundControl,
        buzzUnlocked: { ...room.roundControl.buzzUnlocked, chp: true },
        buzzOpenedAt: { ...room.roundControl.buzzOpenedAt, chp: nowMs },
      },
      updatedAt: nowMs,
    };
  }

  if (action === 'pause') {
    const remaining = getLiveRemaining(
      room.chpState.timerRunning,
      room.chpState.timerRemainingMs,
      room.chpState.timerEndsAt,
      nowMs,
    );
    return {
      ...room,
      chpState: {
        ...room.chpState,
        timerRunning: false,
        timerRemainingMs: remaining,
        timerEndsAt: null,
      },
      roundControl: {
        ...room.roundControl,
        buzzUnlocked: { ...room.roundControl.buzzUnlocked, chp: false },
        buzzOpenedAt: { ...room.roundControl.buzzOpenedAt, chp: null },
      },
      updatedAt: nowMs,
    };
  }

  if (action === 'resume') {
    const hasRemaining = room.chpState.timerRemainingMs > 0;
    return {
      ...room,
      chpState: {
        ...room.chpState,
        activeBuzzPlayerIndex: null,
        timerRunning: hasRemaining,
        timerEndsAt: hasRemaining ? nowMs + room.chpState.timerRemainingMs : null,
      },
      roundControl: {
        ...room.roundControl,
        buzzUnlocked: { ...room.roundControl.buzzUnlocked, chp: true },
        buzzOpenedAt: { ...room.roundControl.buzzOpenedAt, chp: nowMs },
      },
      updatedAt: nowMs,
    };
  }

  return room;
}

export function applyChpCloseQuestion(
  room: RoomSnapshot,
  nowMs = Date.now(),
): RoomSnapshot {
  return {
    ...room,
    chpState: {
      ...room.chpState,
      questionGraphicVisible: false,
      questionVisible: false,
      attemptedBuzzPlayers: [false, false, false, false, false],
      activeBuzzPlayerIndex: null,
      timerRunning: false,
      timerRemainingMs: CHP_TIMER_MS,
      timerEndsAt: null,
    },
    monitorData: {
      ...room.monitorData,
      buzzes: { ...room.monitorData.buzzes, chp: [] },
    },
    roundControl: {
      ...room.roundControl,
      buzzUnlocked: { ...room.roundControl.buzzUnlocked, chp: false },
      buzzOpenedAt: { ...room.roundControl.buzzOpenedAt, chp: null },
    },
    updatedAt: nowMs,
  };
}

export function applyChpNextQuestion(
  room: RoomSnapshot,
  questionIndex?: number,
  nowMs = Date.now(),
): RoomSnapshot {
  const total = room.showData.questionBank?.chp?.length ?? 0;
  let nextIdx = room.chpState.questionIndex + 1;
  if (
    typeof questionIndex === 'number' &&
    Number.isInteger(questionIndex) &&
    questionIndex >= 0
  ) {
    nextIdx = total > 0 ? Math.min(total - 1, questionIndex) : questionIndex;
  } else if (total > 0) {
    nextIdx = (room.chpState.questionIndex + 1) % total;
  }

  return {
    ...room,
    chpState: {
      ...room.chpState,
      questionIndex: nextIdx,
      questionVisible: false,
      attemptedBuzzPlayers: [false, false, false, false, false],
      activeBuzzPlayerIndex: null,
      timerRunning: false,
      timerRemainingMs: CHP_TIMER_MS,
      timerEndsAt: null,
    },
    monitorData: {
      ...room.monitorData,
      buzzes: { ...room.monitorData.buzzes, chp: [] },
    },
    roundControl: {
      ...room.roundControl,
      buzzUnlocked: { ...room.roundControl.buzzUnlocked, chp: false },
      buzzOpenedAt: { ...room.roundControl.buzzOpenedAt, chp: null },
    },
    updatedAt: nowMs,
  };
}

export function applyExpiredTimers(
  room: RoomSnapshot,
  nowMs = Date.now(),
): { changed: boolean; next: RoomSnapshot } {
  let changed = false;
  let next = room;

  if (
    next.khoiDongState.timerRunning &&
    typeof next.khoiDongState.timerEndsAt === 'number' &&
    next.khoiDongState.timerEndsAt <= nowMs
  ) {
    changed = true;
    next = {
      ...next,
      khoiDongState: {
        ...next.khoiDongState,
        timerRunning: false,
        timerRemainingMs: 0,
        timerEndsAt: null,
      },
      updatedAt: nowMs,
    };
  }

  if (
    next.vcnvState.timerRunning &&
    typeof next.vcnvState.timerEndsAt === 'number' &&
    next.vcnvState.timerEndsAt <= nowMs
  ) {
    changed = true;
    next = {
      ...next,
      vcnvState: {
        ...next.vcnvState,
        timerRunning: false,
        timerRemainingMs: 0,
        timerEndsAt: null,
      },
      roundControl: {
        ...next.roundControl,
        answerUnlocked: { ...next.roundControl.answerUnlocked, round2: false },
        answerOpenedAt: { ...next.roundControl.answerOpenedAt, round2: null },
      },
      updatedAt: nowMs,
    };
  }

  if (
    next.tangTocState.timerRunning &&
    typeof next.tangTocState.timerEndsAt === 'number' &&
    next.tangTocState.timerEndsAt <= nowMs
  ) {
    changed = true;
    next = {
      ...next,
      tangTocState: {
        ...next.tangTocState,
        timerRunning: false,
        timerRemainingMs: 0,
        timerEndsAt: null,
      },
      roundControl: {
        ...next.roundControl,
        answerUnlocked: { ...next.roundControl.answerUnlocked, round3: false },
        answerOpenedAt: { ...next.roundControl.answerOpenedAt, round3: null },
      },
      updatedAt: nowMs,
    };
  }

  if (
    next.veDichState.timerRunning &&
    typeof next.veDichState.timerEndsAt === 'number' &&
    next.veDichState.timerEndsAt <= nowMs
  ) {
    changed = true;
    const finishedMode = next.veDichState.timerMode;
    let nextCtrl = next.roundControl;
    if (finishedMode === 'answer') {
      nextCtrl = {
        ...nextCtrl,
        answerUnlocked: { ...nextCtrl.answerUnlocked, round4: false },
        answerOpenedAt: { ...nextCtrl.answerOpenedAt, round4: null },
      };
    } else if (finishedMode === 'buzz') {
      nextCtrl = {
        ...nextCtrl,
        buzzUnlocked: { ...nextCtrl.buzzUnlocked, round4: false },
        buzzOpenedAt: { ...nextCtrl.buzzOpenedAt, round4: null },
      };
    }
    next = {
      ...next,
      veDichState: {
        ...next.veDichState,
        timerRunning: false,
        timerRemainingMs: 0,
        timerEndsAt: null,
        timerMode: null,
      },
      roundControl: nextCtrl,
      updatedAt: nowMs,
    };
  }

  if (
    next.chpState.timerRunning &&
    typeof next.chpState.timerEndsAt === 'number' &&
    next.chpState.timerEndsAt <= nowMs
  ) {
    changed = true;
    next = {
      ...next,
      chpState: {
        ...next.chpState,
        timerRunning: false,
        timerRemainingMs: 0,
        timerEndsAt: null,
      },
      roundControl: {
        ...next.roundControl,
        buzzUnlocked: { ...next.roundControl.buzzUnlocked, chp: false },
        buzzOpenedAt: { ...next.roundControl.buzzOpenedAt, chp: null },
      },
      updatedAt: nowMs,
    };
  }

  return { changed, next };
}
