import {
  CHP_AUDIO,
  CHP_TIMER_MS,
  DEFAULT_VIEW,
  KHOI_DONG_AUDIO,
  KHOI_DONG_MAX_QUESTIONS,
  KHOI_DONG_TIMER_MS,
  VCNV_AUDIO,
  VCNV_ROW_COUNT,
  VCNV_TIMER_MS,
  VD_AUDIO,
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
  getViewRounds,
  isValidViewId,
} from './views.js';

export function createEmptyRoomSnapshot() {
  return {
    view: DEFAULT_VIEW,
    showData: createEmptyShowData(),
    monitorData: createEmptyMonitorData(),
    roundControl: createEmptyRoundControl(),
    khoiDongState: createEmptyKhoiDongState(),
    vcnvState: createEmptyVcnvState(),
    tangTocState: createEmptyTangTocState(),
    veDichState: createEmptyVeDichState(),
    chpState: createEmptyChpState(),
    updatedAt: Date.now(),
  };
}

function normalize5Strings(arr, fallback) {
  const out = [...fallback];
  if (Array.isArray(arr)) {
    for (let i = 0; i < 5; i += 1) {
      if (arr[i] !== undefined) out[i] = String(arr[i] ?? '');
    }
  }
  return out;
}

function normalize5Booleans(arr, fallback) {
  const out = [...fallback];
  if (Array.isArray(arr)) {
    for (let i = 0; i < 5; i += 1) {
      if (arr[i] !== undefined) out[i] = Boolean(arr[i]);
    }
  }
  return out;
}

function normalize5Numbers(arr, fallback) {
  const out = [...fallback];
  if (Array.isArray(arr)) {
    for (let i = 0; i < 5; i += 1) {
      if (arr[i] !== undefined) {
        const n = Number(arr[i]);
        out[i] = Number.isFinite(n) ? n : 0;
      }
    }
  }
  return out;
}

function computeRemainingFromEndsAt(running, endsAt, fallbackMs, nowMs = Date.now()) {
  if (running && typeof endsAt === 'number' && Number.isFinite(endsAt)) {
    return Math.max(0, Math.round(endsAt - nowMs));
  }
  return fallbackMs;
}

function normalizeBuzzEntries(arr) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const pIdx = Number(item.playerIndex ?? item.player_index);
    if (!Number.isInteger(pIdx) || pIdx < 0 || pIdx > 4) continue;
    const rawName = item.playerName ?? item.player_name;
    const timeMs = Number(item.timeMs ?? item.time_ms);
    const timestamp = Number(item.timestamp);
    out.push({
      playerIndex: pIdx,
      playerName: typeof rawName === 'string' && rawName.trim() ? rawName : undefined,
      timeMs: Number.isFinite(timeMs) && timeMs >= 0 ? Math.round(timeMs) : 0,
      timestamp: Number.isFinite(timestamp) ? timestamp : 0,
    });
  }
  return out;
}

function normalizeAnswerEntries(arr) {
  if (!Array.isArray(arr)) return [];
  const out = [];
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const pIdx = Number(item.playerIndex ?? item.player_index);
    if (!Number.isInteger(pIdx) || pIdx < 0 || pIdx > 4) continue;
    const rawName = item.playerName ?? item.player_name;
    const timeMs = Number(item.timeMs ?? item.time_ms);
    const timestamp = Number(item.timestamp);
    out.push({
      playerIndex: pIdx,
      playerName: typeof rawName === 'string' && rawName.trim() ? rawName : undefined,
      answer: String(item.answer ?? '').toUpperCase(),
      timeMs: Number.isFinite(timeMs) && timeMs >= 0 ? Math.round(timeMs) : 0,
      timestamp: Number.isFinite(timestamp) ? timestamp : 0,
    });
  }
  return out;
}

export function normalizeRoomSnapshot(raw, prevFallback) {
  const base = prevFallback ?? createEmptyRoomSnapshot();
  const src = raw && typeof raw === 'object' ? raw : {};

  const view = isValidViewId(src.view) ? src.view : base.view;

  const rawShow = src.showData && typeof src.showData === 'object' ? src.showData : {};
  const showData = {
    matchName:
      rawShow.matchName !== undefined ? String(rawShow.matchName ?? '') : base.showData.matchName,
    players: normalize5Strings(rawShow.players, base.showData.players),
    hasPlayer5:
      rawShow.hasPlayer5 !== undefined ? Boolean(rawShow.hasPlayer5) : base.showData.hasPlayer5,
    revealedPlayers: normalize5Booleans(rawShow.revealedPlayers, base.showData.revealedPlayers),
    scores: normalize5Numbers(rawShow.scores, base.showData.scores),
    questionBank:
      rawShow.questionBank !== undefined ? rawShow.questionBank : base.showData.questionBank,
  };

  const rawMonitor = src.monitorData && typeof src.monitorData === 'object' ? src.monitorData : {};
  const rawBuzzes = rawMonitor.buzzes && typeof rawMonitor.buzzes === 'object' ? rawMonitor.buzzes : {};
  const rawAnswers = rawMonitor.answers && typeof rawMonitor.answers === 'object' ? rawMonitor.answers : {};
  const monitorData = {
    buzzes: {
      round1: Array.isArray(rawBuzzes.round1) ? normalizeBuzzEntries(rawBuzzes.round1) : base.monitorData.buzzes.round1,
      round2: Array.isArray(rawBuzzes.round2) ? normalizeBuzzEntries(rawBuzzes.round2) : base.monitorData.buzzes.round2,
      round4: Array.isArray(rawBuzzes.round4) ? normalizeBuzzEntries(rawBuzzes.round4) : base.monitorData.buzzes.round4,
      chp: Array.isArray(rawBuzzes.chp) ? normalizeBuzzEntries(rawBuzzes.chp) : base.monitorData.buzzes.chp,
    },
    answers: {
      round2: Array.isArray(rawAnswers.round2) ? normalizeAnswerEntries(rawAnswers.round2) : base.monitorData.answers.round2,
      round3: Array.isArray(rawAnswers.round3) ? normalizeAnswerEntries(rawAnswers.round3) : base.monitorData.answers.round3,
      round4: Array.isArray(rawAnswers.round4) ? normalizeAnswerEntries(rawAnswers.round4) : base.monitorData.answers.round4,
    },
  };

  const rawRc = src.roundControl && typeof src.roundControl === 'object' ? src.roundControl : {};
  const rawAnsUnl = rawRc.answerUnlocked && typeof rawRc.answerUnlocked === 'object' ? rawRc.answerUnlocked : {};
  const rawAnsOp = rawRc.answerOpenedAt && typeof rawRc.answerOpenedAt === 'object' ? rawRc.answerOpenedAt : {};
  const rawBuzzUnl = rawRc.buzzUnlocked && typeof rawRc.buzzUnlocked === 'object' ? rawRc.buzzUnlocked : {};
  const rawBuzzOp = rawRc.buzzOpenedAt && typeof rawRc.buzzOpenedAt === 'object' ? rawRc.buzzOpenedAt : {};
  const roundControl = {
    answerUnlocked: {
      round2:
        rawAnsUnl.round2 !== undefined ? Boolean(rawAnsUnl.round2) : base.roundControl.answerUnlocked.round2,
      round3:
        rawAnsUnl.round3 !== undefined ? Boolean(rawAnsUnl.round3) : base.roundControl.answerUnlocked.round3,
      round4:
        rawAnsUnl.round4 !== undefined ? Boolean(rawAnsUnl.round4) : base.roundControl.answerUnlocked.round4,
    },
    answerOpenedAt: {
      round2:
        typeof rawAnsOp.round2 === 'number'
          ? rawAnsOp.round2
          : rawAnsOp.round2 === null
            ? null
            : base.roundControl.answerOpenedAt.round2,
      round3:
        typeof rawAnsOp.round3 === 'number'
          ? rawAnsOp.round3
          : rawAnsOp.round3 === null
            ? null
            : base.roundControl.answerOpenedAt.round3,
      round4:
        typeof rawAnsOp.round4 === 'number'
          ? rawAnsOp.round4
          : rawAnsOp.round4 === null
            ? null
            : base.roundControl.answerOpenedAt.round4,
    },
    buzzUnlocked: {
      round1:
        rawBuzzUnl.round1 !== undefined ? Boolean(rawBuzzUnl.round1) : base.roundControl.buzzUnlocked.round1,
      round2:
        rawBuzzUnl.round2 !== undefined ? Boolean(rawBuzzUnl.round2) : base.roundControl.buzzUnlocked.round2,
      round4:
        rawBuzzUnl.round4 !== undefined ? Boolean(rawBuzzUnl.round4) : base.roundControl.buzzUnlocked.round4,
      chp:
        rawBuzzUnl.chp !== undefined ? Boolean(rawBuzzUnl.chp) : base.roundControl.buzzUnlocked.chp,
    },
    buzzOpenedAt: {
      round1:
        typeof rawBuzzOp.round1 === 'number'
          ? rawBuzzOp.round1
          : rawBuzzOp.round1 === null
            ? null
            : base.roundControl.buzzOpenedAt.round1,
      round2:
        typeof rawBuzzOp.round2 === 'number'
          ? rawBuzzOp.round2
          : rawBuzzOp.round2 === null
            ? null
            : base.roundControl.buzzOpenedAt.round2,
      round4:
        typeof rawBuzzOp.round4 === 'number'
          ? rawBuzzOp.round4
          : rawBuzzOp.round4 === null
            ? null
            : base.roundControl.buzzOpenedAt.round4,
      chp:
        typeof rawBuzzOp.chp === 'number'
          ? rawBuzzOp.chp
          : rawBuzzOp.chp === null
            ? null
            : base.roundControl.buzzOpenedAt.chp,
    },
  };

  const rawKd = src.khoiDongState && typeof src.khoiDongState === 'object' ? src.khoiDongState : {};
  const khoiDongState = {
    ...base.khoiDongState,
    ...rawKd,
    turnType: rawKd.turnType === 'common' ? 'common' : rawKd.turnType === 'individual' ? 'individual' : base.khoiDongState.turnType,
    activePlayerIndex:
      typeof rawKd.activePlayerIndex === 'number' ? rawKd.activePlayerIndex : base.khoiDongState.activePlayerIndex,
    questionIndex:
      typeof rawKd.questionIndex === 'number' ? rawKd.questionIndex : base.khoiDongState.questionIndex,
    finished: rawKd.finished !== undefined ? Boolean(rawKd.finished) : base.khoiDongState.finished,
    graphicsVisible:
      rawKd.graphicsVisible !== undefined ? Boolean(rawKd.graphicsVisible) : base.khoiDongState.graphicsVisible,
    questionVisible:
      rawKd.questionVisible !== undefined ? Boolean(rawKd.questionVisible) : base.khoiDongState.questionVisible,
    animationNonce:
      typeof rawKd.animationNonce === 'number' ? rawKd.animationNonce : base.khoiDongState.animationNonce,
    timerRunning: rawKd.timerRunning !== undefined ? Boolean(rawKd.timerRunning) : base.khoiDongState.timerRunning,
    timerRemainingMs:
      typeof rawKd.timerRemainingMs === 'number' ? rawKd.timerRemainingMs : base.khoiDongState.timerRemainingMs,
    timerEndsAt:
      typeof rawKd.timerEndsAt === 'number'
        ? rawKd.timerEndsAt
        : rawKd.timerEndsAt === null
          ? null
          : base.khoiDongState.timerEndsAt,
  };

  const rawVcnv = src.vcnvState && typeof src.vcnvState === 'object' ? src.vcnvState : {};
  const rawRowStatuses = Array.isArray(rawVcnv.rowStatuses) && rawVcnv.rowStatuses.length === VCNV_ROW_COUNT
    ? rawVcnv.rowStatuses
    : base.vcnvState.rowStatuses;
  const rawRevealedPieces =
    Array.isArray(rawVcnv.revealedPieces) && rawVcnv.revealedPieces.length === VCNV_ROW_COUNT
      ? rawVcnv.revealedPieces.map(Boolean)
      : base.vcnvState.revealedPieces;
  const rawPieces =
    Array.isArray(rawVcnv.pieces) && rawVcnv.pieces.length === VCNV_ROW_COUNT
      ? rawVcnv.pieces
      : base.vcnvState.pieces;

  const vcnvState = {
    ...base.vcnvState,
    ...rawVcnv,
    subView:
      rawVcnv.subView === 'hang-ngang' ||
      rawVcnv.subView === 'cau-hoi' ||
      rawVcnv.subView === 'dap-an' ||
      rawVcnv.subView === 'hinh-anh'
        ? rawVcnv.subView
        : base.vcnvState.subView,
    rowsVisible: rawVcnv.rowsVisible !== undefined ? Boolean(rawVcnv.rowsVisible) : base.vcnvState.rowsVisible,
    selectedRowIndex:
      typeof rawVcnv.selectedRowIndex === 'number'
        ? rawVcnv.selectedRowIndex
        : rawVcnv.selectedRowIndex === null
          ? null
          : base.vcnvState.selectedRowIndex,
    rowStatuses: rawRowStatuses,
    lockedAnswerPlayers: normalize5Booleans(rawVcnv.lockedAnswerPlayers, base.vcnvState.lockedAnswerPlayers),
    lockBuzzPlayer5:
      rawVcnv.lockBuzzPlayer5 !== undefined ? Boolean(rawVcnv.lockBuzzPlayer5) : base.vcnvState.lockBuzzPlayer5,
    revealedPieces: rawRevealedPieces,
    pieces: rawPieces,
  };

  const rawTt = src.tangTocState && typeof src.tangTocState === 'object' ? src.tangTocState : {};
  const tangTocState = {
    ...base.tangTocState,
    ...rawTt,
    subView: rawTt.subView === 'dap-an' ? 'dap-an' : rawTt.subView === 'cau-hoi' ? 'cau-hoi' : base.tangTocState.subView,
    durationSec:
      rawTt.durationSec === 20 || rawTt.durationSec === 30 || rawTt.durationSec === 40
        ? rawTt.durationSec
        : base.tangTocState.durationSec,
  };

  const rawVd = src.veDichState && typeof src.veDichState === 'object' ? src.veDichState : {};
  const revealedBoardCells =
    Array.isArray(rawVd.revealedBoardCells) && rawVd.revealedBoardCells.length === VE_DICH_BOARD_CELL_COUNT
      ? rawVd.revealedBoardCells.map(Boolean)
      : base.veDichState.revealedBoardCells;
  const veDichState = {
    ...base.veDichState,
    ...rawVd,
    revealedBoardCells,
    lockedBuzzPlayers: normalize5Booleans(rawVd.lockedBuzzPlayers, base.veDichState.lockedBuzzPlayers),
  };

  const rawChp = src.chpState && typeof src.chpState === 'object' ? src.chpState : {};
  const chpState = {
    ...base.chpState,
    ...rawChp,
    visiblePlayers: normalize5Booleans(rawChp.visiblePlayers, base.chpState.visiblePlayers),
    lockedBuzzPlayers: normalize5Booleans(rawChp.lockedBuzzPlayers, base.chpState.lockedBuzzPlayers),
    attemptedBuzzPlayers: normalize5Booleans(rawChp.attemptedBuzzPlayers, base.chpState.attemptedBuzzPlayers),
  };

  return {
    view,
    showData,
    monitorData,
    roundControl,
    khoiDongState,
    vcnvState,
    tangTocState,
    veDichState,
    chpState,
    updatedAt: typeof src.updatedAt === 'number' ? src.updatedAt : Date.now(),
  };
}

export function hydrateLiveSnapshot(snapshot, nowMs = Date.now()) {
  const kdRem =
    snapshot.khoiDongState.timerRunning && snapshot.khoiDongState.timerEndsAt
      ? Math.max(0, Math.round(snapshot.khoiDongState.timerEndsAt - nowMs))
      : snapshot.khoiDongState.timerRemainingMs;
  const vcnvRem =
    snapshot.vcnvState.timerRunning && snapshot.vcnvState.timerEndsAt
      ? Math.max(0, Math.round(snapshot.vcnvState.timerEndsAt - nowMs))
      : snapshot.vcnvState.timerRemainingMs;
  const ttRem =
    snapshot.tangTocState.timerRunning && snapshot.tangTocState.timerEndsAt
      ? Math.max(0, Math.round(snapshot.tangTocState.timerEndsAt - nowMs))
      : snapshot.tangTocState.timerRemainingMs;
  const vdRem =
    snapshot.veDichState.timerRunning && snapshot.veDichState.timerEndsAt
      ? Math.max(0, Math.round(snapshot.veDichState.timerEndsAt - nowMs))
      : snapshot.veDichState.timerRemainingMs;
  const vdMediaPos =
    snapshot.veDichState.mediaPlaying && snapshot.veDichState.mediaStartedAt
      ? Math.max(0, Math.round(nowMs - snapshot.veDichState.mediaStartedAt))
      : snapshot.veDichState.mediaPositionMs;
  const chpRem =
    snapshot.chpState.timerRunning && snapshot.chpState.timerEndsAt
      ? Math.max(0, Math.round(snapshot.chpState.timerEndsAt - nowMs))
      : snapshot.chpState.timerRemainingMs;

  return {
    ...snapshot,
    khoiDongState: {
      ...snapshot.khoiDongState,
      timerRemainingMs: kdRem,
      timerEndsAt: snapshot.khoiDongState.timerRunning ? snapshot.khoiDongState.timerEndsAt : null,
    },
    vcnvState: {
      ...snapshot.vcnvState,
      timerRemainingMs: vcnvRem,
      timerEndsAt: snapshot.vcnvState.timerRunning ? snapshot.vcnvState.timerEndsAt : null,
    },
    tangTocState: {
      ...snapshot.tangTocState,
      timerRemainingMs: ttRem,
      timerEndsAt: snapshot.tangTocState.timerRunning ? snapshot.tangTocState.timerEndsAt : null,
    },
    veDichState: {
      ...snapshot.veDichState,
      timerRemainingMs: vdRem,
      timerEndsAt: snapshot.veDichState.timerRunning ? snapshot.veDichState.timerEndsAt : null,
      mediaPositionMs: vdMediaPos,
    },
    chpState: {
      ...snapshot.chpState,
      timerRemainingMs: chpRem,
      timerEndsAt: snapshot.chpState.timerRunning ? snapshot.chpState.timerEndsAt : null,
    },
  };
}

export function applyExpiredTimers(snapshot, nowMs = Date.now()) {
  let changed = false;
  let { khoiDongState, vcnvState, tangTocState, veDichState, chpState, roundControl } = snapshot;

  if (khoiDongState.timerRunning && khoiDongState.timerEndsAt && nowMs >= khoiDongState.timerEndsAt) {
    changed = true;
    khoiDongState = {
      ...khoiDongState,
      finished: true,
      timerRunning: false,
      timerRemainingMs: 0,
      timerEndsAt: null,
    };
  }

  if (vcnvState.timerRunning && vcnvState.timerEndsAt && nowMs >= vcnvState.timerEndsAt) {
    changed = true;
    vcnvState = {
      ...vcnvState,
      timerRunning: false,
      timerRemainingMs: 0,
      timerEndsAt: null,
    };
    roundControl = {
      ...roundControl,
      answerUnlocked: { ...roundControl.answerUnlocked, round2: false },
      answerOpenedAt: { ...roundControl.answerOpenedAt, round2: null },
    };
  }

  if (tangTocState.timerRunning && tangTocState.timerEndsAt && nowMs >= tangTocState.timerEndsAt) {
    changed = true;
    tangTocState = {
      ...tangTocState,
      timerRunning: false,
      timerRemainingMs: 0,
      timerEndsAt: null,
    };
    roundControl = {
      ...roundControl,
      answerUnlocked: { ...roundControl.answerUnlocked, round3: false },
      answerOpenedAt: { ...roundControl.answerOpenedAt, round3: null },
    };
  }

  if (veDichState.timerRunning && veDichState.timerEndsAt && nowMs >= veDichState.timerEndsAt) {
    changed = true;
    const mode = veDichState.timerMode;
    veDichState = {
      ...veDichState,
      timerRunning: false,
      timerRemainingMs: 0,
      timerEndsAt: null,
      timerMode: null,
    };
    if (mode === 'answer') {
      roundControl = {
        ...roundControl,
        answerUnlocked: { ...roundControl.answerUnlocked, round4: false },
        answerOpenedAt: { ...roundControl.answerOpenedAt, round4: null },
      };
    } else if (mode === 'buzz') {
      roundControl = {
        ...roundControl,
        buzzUnlocked: { ...roundControl.buzzUnlocked, round4: false },
        buzzOpenedAt: { ...roundControl.buzzOpenedAt, round4: null },
      };
    }
  }

  if (chpState.timerRunning && chpState.timerEndsAt && nowMs >= chpState.timerEndsAt) {
    changed = true;
    chpState = {
      ...chpState,
      timerRunning: false,
      timerRemainingMs: 0,
      timerEndsAt: null,
    };
    roundControl = {
      ...roundControl,
      buzzUnlocked: { ...roundControl.buzzUnlocked, chp: false },
      buzzOpenedAt: { ...roundControl.buzzOpenedAt, chp: null },
    };
  }

  if (!changed) return { changed: false, next: snapshot };
  return {
    changed: true,
    next: {
      ...snapshot,
      roundControl,
      khoiDongState,
      vcnvState,
      tangTocState,
      veDichState,
      chpState,
      updatedAt: nowMs,
    },
  };
}

export function applyViewChange(prev, view, nowMs = Date.now()) {
  if (!isValidViewId(view)) return prev;
  return { ...prev, view, updatedAt: nowMs };
}

export function applyShowDataPatch(prev, patch, nowMs = Date.now()) {
  if (!patch || typeof patch !== 'object') return prev;
  const nextShowData = { ...prev.showData, ...patch };
  return { ...prev, showData: nextShowData, updatedAt: nowMs };
}

export function applyRoundLock(prev, kind, round, unlocked, nowMs = Date.now()) {
  const rc = prev.roundControl;
  if (kind === 'answer' && (round === 'round2' || round === 'round3' || round === 'round4')) {
    return {
      ...prev,
      roundControl: {
        ...rc,
        answerUnlocked: { ...rc.answerUnlocked, [round]: unlocked },
        answerOpenedAt: { ...rc.answerOpenedAt, [round]: unlocked ? nowMs : null },
      },
      updatedAt: nowMs,
    };
  }
  if (kind === 'buzz' && (round === 'round1' || round === 'round2' || round === 'round4' || round === 'chp')) {
    return {
      ...prev,
      roundControl: {
        ...rc,
        buzzUnlocked: { ...rc.buzzUnlocked, [round]: unlocked },
        buzzOpenedAt: { ...rc.buzzOpenedAt, [round]: unlocked ? nowMs : null },
      },
      updatedAt: nowMs,
    };
  }
  return prev;
}

export function applyClearMonitor(prev, target, round, nowMs = Date.now()) {
  if (target === 'all') {
    return { ...prev, monitorData: createEmptyMonitorData(), updatedAt: nowMs };
  }
  if (target === 'buzz' && round && round in prev.monitorData.buzzes) {
    return {
      ...prev,
      monitorData: {
        ...prev.monitorData,
        buzzes: { ...prev.monitorData.buzzes, [round]: [] },
      },
      roundControl: {
        ...prev.roundControl,
        buzzOpenedAt: {
          ...prev.roundControl.buzzOpenedAt,
          [round]: prev.roundControl.buzzUnlocked[round] ? nowMs : prev.roundControl.buzzOpenedAt[round],
        },
      },
      updatedAt: nowMs,
    };
  }
  if (target === 'answer' && round && round in prev.monitorData.answers) {
    return {
      ...prev,
      monitorData: {
        ...prev.monitorData,
        answers: { ...prev.monitorData.answers, [round]: [] },
      },
      roundControl: {
        ...prev.roundControl,
        answerOpenedAt: {
          ...prev.roundControl.answerOpenedAt,
          [round]: prev.roundControl.answerUnlocked[round] ? nowMs : prev.roundControl.answerOpenedAt[round],
        },
      },
      updatedAt: nowMs,
    };
  }
  return prev;
}

export function applyKhoiDongSelectTurn(prev, turnType, playerIndex, nowMs = Date.now()) {
  const maxPlayerIdx = prev.showData.hasPlayer5 ? 4 : 3;
  const safeIdx =
    typeof playerIndex === 'number' && Number.isInteger(playerIndex) && playerIndex >= 0 && playerIndex <= maxPlayerIdx
      ? playerIndex
      : 0;
  return {
    ...prev,
    khoiDongState: {
      ...prev.khoiDongState,
      turnType,
      activePlayerIndex: turnType === 'individual' ? safeIdx : prev.khoiDongState.activePlayerIndex,
      questionIndex: 0,
      finished: false,
      timerRunning: false,
      timerRemainingMs: KHOI_DONG_TIMER_MS,
      timerEndsAt: null,
    },
    monitorData: {
      ...prev.monitorData,
      buzzes: { ...prev.monitorData.buzzes, round1: [] },
    },
    roundControl: {
      ...prev.roundControl,
      buzzUnlocked: { ...prev.roundControl.buzzUnlocked, round1: false },
      buzzOpenedAt: { ...prev.roundControl.buzzOpenedAt, round1: null },
    },
    updatedAt: nowMs,
  };
}

export function applyKhoiDongTimer(prev, action, nowMs = Date.now()) {
  const kd = prev.khoiDongState;
  if (action === 'start') {
    if (kd.turnType !== 'individual' || kd.finished || kd.timerRunning || kd.timerRemainingMs <= 0) {
      return prev;
    }
    return {
      ...prev,
      khoiDongState: {
        ...kd,
        timerRunning: true,
        timerEndsAt: nowMs + kd.timerRemainingMs,
      },
      updatedAt: nowMs,
    };
  }
  if (action === 'pause') {
    if (!kd.timerRunning) return prev;
    const remaining = computeRemainingFromEndsAt(
      kd.timerRunning,
      kd.timerEndsAt,
      kd.timerRemainingMs,
      nowMs,
    );
    return {
      ...prev,
      khoiDongState: {
        ...kd,
        timerRunning: false,
        timerRemainingMs: remaining,
        timerEndsAt: null,
      },
      updatedAt: nowMs,
    };
  }
  if (action === 'reset') {
    return {
      ...prev,
      khoiDongState: {
        ...kd,
        questionIndex: 0,
        finished: false,
        timerRunning: false,
        timerRemainingMs: KHOI_DONG_TIMER_MS,
        timerEndsAt: null,
      },
      monitorData: {
        ...prev.monitorData,
        buzzes: { ...prev.monitorData.buzzes, round1: [] },
      },
      roundControl: {
        ...prev.roundControl,
        buzzUnlocked: { ...prev.roundControl.buzzUnlocked, round1: false },
        buzzOpenedAt: { ...prev.roundControl.buzzOpenedAt, round1: null },
      },
      updatedAt: nowMs,
    };
  }
  return prev;
}

export function applyKhoiDongJudge(prev, action, targetPlayerIndex, nowMs = Date.now()) {
  const questions = getKhoiDongQuestions(prev.showData.questionBank, prev.khoiDongState);
  const totalQuestions = Math.min(KHOI_DONG_MAX_QUESTIONS, questions.length);
  if (prev.khoiDongState.finished || totalQuestions === 0) return prev;
  const maxPlayerIdx = prev.showData.hasPlayer5 ? 4 : 3;

  let nextScores = [...prev.showData.scores];
  if (prev.khoiDongState.turnType === 'individual') {
    const idx = Math.min(maxPlayerIdx, Math.max(0, prev.khoiDongState.activePlayerIndex));
    if (action === 'correct') {
      nextScores[idx] = Number(nextScores[idx] ?? 0) + 10;
    }
    const nextIdx = prev.khoiDongState.questionIndex + 1;
    const remaining = computeRemainingFromEndsAt(
      prev.khoiDongState.timerRunning,
      prev.khoiDongState.timerEndsAt,
      prev.khoiDongState.timerRemainingMs,
      nowMs,
    );
    return {
      ...prev,
      showData: { ...prev.showData, scores: nextScores },
      khoiDongState:
        nextIdx < totalQuestions
          ? { ...prev.khoiDongState, questionIndex: nextIdx }
          : {
              ...prev.khoiDongState,
              finished: true,
              timerRunning: false,
              timerRemainingMs: remaining,
              timerEndsAt: null,
            },
      updatedAt: nowMs,
    };
  }

  if (action === 'correct' || action === 'wrong') {
    let winnerIdx = null;
    if (
      typeof targetPlayerIndex === 'number' &&
      Number.isInteger(targetPlayerIndex) &&
      targetPlayerIndex >= 0 &&
      targetPlayerIndex <= maxPlayerIdx
    ) {
      winnerIdx = targetPlayerIndex;
    } else if (prev.monitorData.buzzes.round1.length > 0) {
      const sorted = [...prev.monitorData.buzzes.round1].sort(
        (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
      );
      const candidate = sorted[0]?.playerIndex;
      if (typeof candidate === 'number' && candidate >= 0 && candidate <= maxPlayerIdx) {
        winnerIdx = candidate;
      }
    }
    if (winnerIdx === null) return prev;
    nextScores[winnerIdx] = Number(nextScores[winnerIdx] ?? 0) + (action === 'correct' ? 10 : -5);
  }

  const nextIdx = prev.khoiDongState.questionIndex + 1;
  return {
    ...prev,
    showData: { ...prev.showData, scores: nextScores },
    monitorData: {
      ...prev.monitorData,
      buzzes: { ...prev.monitorData.buzzes, round1: [] },
    },
    roundControl: {
      ...prev.roundControl,
      buzzUnlocked: { ...prev.roundControl.buzzUnlocked, round1: false },
      buzzOpenedAt: { ...prev.roundControl.buzzOpenedAt, round1: null },
    },
    khoiDongState:
      nextIdx < totalQuestions
        ? { ...prev.khoiDongState, questionIndex: nextIdx }
        : { ...prev.khoiDongState, finished: true },
    updatedAt: nowMs,
  };
}

export function applyKhoiDongToggleGraphics(prev, visible, nowMs = Date.now()) {
  return {
    ...prev,
    khoiDongState: {
      ...prev.khoiDongState,
      graphicsVisible: typeof visible === 'boolean' ? visible : !prev.khoiDongState.graphicsVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyKhoiDongToggleQuestion(prev, visible, nowMs = Date.now()) {
  return {
    ...prev,
    khoiDongState: {
      ...prev.khoiDongState,
      questionVisible: typeof visible === 'boolean' ? visible : !prev.khoiDongState.questionVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyKhoiDongAnimateGraphics(prev, nowMs = Date.now()) {
  return {
    ...prev,
    khoiDongState: {
      ...prev.khoiDongState,
      graphicsVisible: true,
      animationNonce: prev.khoiDongState.animationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyKhoiDongBuzz(prev, action, nowMs = Date.now()) {
  if (action === 'open') {
    if (prev.monitorData.buzzes.round1.length > 0) return prev;
    return applyRoundLock(prev, 'buzz', 'round1', true, nowMs);
  }
  if (action === 'reset-open') {
    return {
      ...prev,
      monitorData: { ...prev.monitorData, buzzes: { ...prev.monitorData.buzzes, round1: [] } },
      roundControl: {
        ...prev.roundControl,
        buzzUnlocked: { ...prev.roundControl.buzzUnlocked, round1: true },
        buzzOpenedAt: { ...prev.roundControl.buzzOpenedAt, round1: nowMs },
      },
      updatedAt: nowMs,
    };
  }
  if (action === 'reset-lock') {
    return {
      ...prev,
      monitorData: { ...prev.monitorData, buzzes: { ...prev.monitorData.buzzes, round1: [] } },
      roundControl: {
        ...prev.roundControl,
        buzzUnlocked: { ...prev.roundControl.buzzUnlocked, round1: false },
        buzzOpenedAt: { ...prev.roundControl.buzzOpenedAt, round1: null },
      },
      updatedAt: nowMs,
    };
  }
  return prev;
}

export function applyVcnvSubView(prev, subView, nowMs = Date.now()) {
  return {
    ...prev,
    vcnvState: {
      ...prev.vcnvState,
      subView,
      answersAnimationNonce:
        subView === 'dap-an' ? prev.vcnvState.answersAnimationNonce + 1 : prev.vcnvState.answersAnimationNonce,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvToggleRows(prev, visible, nowMs = Date.now()) {
  return {
    ...prev,
    vcnvState: {
      ...prev.vcnvState,
      rowsVisible: typeof visible === 'boolean' ? visible : !prev.vcnvState.rowsVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvSelectRow(prev, rowIndex, nowMs = Date.now()) {
  if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex >= VCNV_ROW_COUNT) return prev;
  const nextStatuses = prev.vcnvState.rowStatuses.map((s) => (s === 'selected' ? 'unselected' : s));
  nextStatuses[rowIndex] = 'selected';
  return {
    ...prev,
    vcnvState: { ...prev.vcnvState, selectedRowIndex: rowIndex, rowStatuses: nextStatuses },
    updatedAt: nowMs,
  };
}

export function applyVcnvDeselectRow(prev, nowMs = Date.now()) {
  const nextStatuses = prev.vcnvState.rowStatuses.map((s) => (s === 'selected' ? 'unselected' : s));
  return {
    ...prev,
    vcnvState: { ...prev.vcnvState, selectedRowIndex: null, rowStatuses: nextStatuses },
    updatedAt: nowMs,
  };
}

export function applyVcnvJudgeRow(prev, action, rowIndex, nowMs = Date.now()) {
  const idx =
    typeof rowIndex === 'number' && Number.isInteger(rowIndex) && rowIndex >= 0 && rowIndex < VCNV_ROW_COUNT
      ? rowIndex
      : prev.vcnvState.selectedRowIndex;
  if (idx === null || idx < 0 || idx >= VCNV_ROW_COUNT) return prev;
  const nextStatuses = [...prev.vcnvState.rowStatuses];
  nextStatuses[idx] = action;
  return {
    ...prev,
    vcnvState: { ...prev.vcnvState, rowStatuses: nextStatuses },
    updatedAt: nowMs,
  };
}

export function applyVcnvRevealAllRows(prev, nowMs = Date.now()) {
  return {
    ...prev,
    vcnvState: {
      ...prev.vcnvState,
      selectedRowIndex: null,
      rowStatuses: Array(8).fill('correct'),
      revealedPieces: Array(8).fill(true),
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvResetAllRows(prev, nowMs = Date.now()) {
  return {
    ...prev,
    vcnvState: {
      ...prev.vcnvState,
      selectedRowIndex: null,
      rowStatuses: Array(8).fill('unselected'),
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvToggleQuestionGraphic(prev, visible, nowMs = Date.now()) {
  return {
    ...prev,
    vcnvState: {
      ...prev.vcnvState,
      questionGraphicVisible:
        typeof visible === 'boolean' ? visible : !prev.vcnvState.questionGraphicVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvAnimateQuestion(prev, nowMs = Date.now()) {
  return {
    ...prev,
    vcnvState: {
      ...prev.vcnvState,
      questionGraphicVisible: true,
      questionAnimationNonce: prev.vcnvState.questionAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvToggleQuestion(prev, visible, nowMs = Date.now()) {
  return {
    ...prev,
    vcnvState: {
      ...prev.vcnvState,
      questionVisible: typeof visible === 'boolean' ? visible : !prev.vcnvState.questionVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvStart15s(prev, nowMs = Date.now()) {
  return {
    ...prev,
    vcnvState: {
      ...prev.vcnvState,
      questionGraphicVisible: true,
      timerRunning: true,
      timerRemainingMs: VCNV_TIMER_MS,
      timerEndsAt: nowMs + VCNV_TIMER_MS,
    },
    roundControl: {
      ...prev.roundControl,
      answerUnlocked: { ...prev.roundControl.answerUnlocked, round2: true },
      answerOpenedAt: { ...prev.roundControl.answerOpenedAt, round2: nowMs },
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvStartFinal15s(prev, nowMs = Date.now()) {
  return {
    ...prev,
    vcnvState: {
      ...prev.vcnvState,
      timerRunning: true,
      timerRemainingMs: VCNV_TIMER_MS,
      timerEndsAt: nowMs + VCNV_TIMER_MS,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvCloseQuestion(prev, nowMs = Date.now()) {
  return {
    ...prev,
    vcnvState: {
      ...prev.vcnvState,
      questionGraphicVisible: false,
      questionVisible: false,
      timerRunning: false,
      timerRemainingMs: VCNV_TIMER_MS,
      timerEndsAt: null,
    },
    monitorData: {
      ...prev.monitorData,
      answers: { ...prev.monitorData.answers, round2: [] },
    },
    roundControl: {
      ...prev.roundControl,
      answerUnlocked: { ...prev.roundControl.answerUnlocked, round2: false },
      answerOpenedAt: { ...prev.roundControl.answerOpenedAt, round2: null },
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvShowAnswers(prev, nowMs = Date.now()) {
  return {
    ...prev,
    vcnvState: {
      ...prev.vcnvState,
      subView: 'dap-an',
      answersAnimationNonce: prev.vcnvState.answersAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvAnimateAnswers(prev, nowMs = Date.now()) {
  return {
    ...prev,
    vcnvState: {
      ...prev.vcnvState,
      answersAnimationNonce: prev.vcnvState.answersAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvLockedPlayers(prev, lockedPlayers, nowMs = Date.now()) {
  if (!Array.isArray(lockedPlayers) || lockedPlayers.length !== 5) return prev;
  return {
    ...prev,
    vcnvState: {
      ...prev.vcnvState,
      lockedAnswerPlayers: lockedPlayers.map(Boolean),
    },
    updatedAt: nowMs,
  };
}

export function applyVcnvLockBuzzPlayer5(prev, locked, nowMs = Date.now()) {
  return {
    ...prev,
    vcnvState: { ...prev.vcnvState, lockBuzzPlayer5: Boolean(locked) },
    updatedAt: nowMs,
  };
}

export function applyVcnvTogglePiece(prev, pieceIndex, nowMs = Date.now()) {
  if (!Number.isInteger(pieceIndex) || pieceIndex < 0 || pieceIndex >= VCNV_ROW_COUNT) return prev;
  const nextPieces = [...prev.vcnvState.revealedPieces];
  nextPieces[pieceIndex] = !nextPieces[pieceIndex];
  return {
    ...prev,
    vcnvState: { ...prev.vcnvState, revealedPieces: nextPieces },
    updatedAt: nowMs,
  };
}

export function applyVcnvSetAllPieces(prev, revealed, nowMs = Date.now()) {
  const val = Boolean(revealed);
  return {
    ...prev,
    vcnvState: { ...prev.vcnvState, revealedPieces: Array(8).fill(val) },
    updatedAt: nowMs,
  };
}

export function applyVcnvRandomizePieces(prev, nowMs = Date.now()) {
  return {
    ...prev,
    vcnvState: { ...prev.vcnvState, pieces: generateRandomVcnvPieces() },
    updatedAt: nowMs,
  };
}

export function applyVcnvBuzz(prev, action, nowMs = Date.now()) {
  if (action === 'open') return applyRoundLock(prev, 'buzz', 'round2', true, nowMs);
  if (action === 'lock') return applyRoundLock(prev, 'buzz', 'round2', false, nowMs);
  if (action === 'reset-open') {
    return {
      ...prev,
      monitorData: { ...prev.monitorData, buzzes: { ...prev.monitorData.buzzes, round2: [] } },
      roundControl: {
        ...prev.roundControl,
        buzzUnlocked: { ...prev.roundControl.buzzUnlocked, round2: true },
        buzzOpenedAt: { ...prev.roundControl.buzzOpenedAt, round2: nowMs },
      },
      updatedAt: nowMs,
    };
  }
  if (action === 'reset-lock') {
    return {
      ...prev,
      monitorData: { ...prev.monitorData, buzzes: { ...prev.monitorData.buzzes, round2: [] } },
      roundControl: {
        ...prev.roundControl,
        buzzUnlocked: { ...prev.roundControl.buzzUnlocked, round2: false },
        buzzOpenedAt: { ...prev.roundControl.buzzOpenedAt, round2: null },
      },
      updatedAt: nowMs,
    };
  }
  return prev;
}

export function applyTangTocSubView(prev, subView, nowMs = Date.now()) {
  return {
    ...prev,
    tangTocState: {
      ...prev.tangTocState,
      subView,
      answersAnimationNonce:
        subView === 'dap-an'
          ? prev.tangTocState.answersAnimationNonce + 1
          : prev.tangTocState.answersAnimationNonce,
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocSelectQuestion(prev, questionIndex, nowMs = Date.now()) {
  if (!Number.isInteger(questionIndex) || questionIndex < 0) return prev;
  return {
    ...prev,
    tangTocState: {
      ...prev.tangTocState,
      questionIndex,
      questionVisible: true,
      mediaVisible: false,
      timerRunning: false,
      timerRemainingMs: prev.tangTocState.durationSec * 1000,
      timerEndsAt: null,
    },
    monitorData: {
      ...prev.monitorData,
      answers: { ...prev.monitorData.answers, round3: [] },
    },
    roundControl: {
      ...prev.roundControl,
      answerUnlocked: { ...prev.roundControl.answerUnlocked, round3: false },
      answerOpenedAt: { ...prev.roundControl.answerOpenedAt, round3: null },
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocSetDuration(prev, durationSec, nowMs = Date.now()) {
  if (durationSec !== 20 && durationSec !== 30 && durationSec !== 40) return prev;
  return {
    ...prev,
    tangTocState: {
      ...prev.tangTocState,
      durationSec,
      timerRunning: false,
      timerRemainingMs: durationSec * 1000,
      timerEndsAt: null,
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocToggleQuestionGraphic(prev, visible, nowMs = Date.now()) {
  return {
    ...prev,
    tangTocState: {
      ...prev.tangTocState,
      questionGraphicVisible:
        typeof visible === 'boolean' ? visible : !prev.tangTocState.questionGraphicVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocAnimateQuestion(prev, nowMs = Date.now()) {
  return {
    ...prev,
    tangTocState: {
      ...prev.tangTocState,
      questionGraphicVisible: true,
      questionAnimationNonce: prev.tangTocState.questionAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocToggleQuestion(prev, visible, nowMs = Date.now()) {
  return {
    ...prev,
    tangTocState: {
      ...prev.tangTocState,
      questionVisible: typeof visible === 'boolean' ? visible : !prev.tangTocState.questionVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocToggleMedia(prev, visible, nowMs = Date.now()) {
  return {
    ...prev,
    tangTocState: {
      ...prev.tangTocState,
      mediaVisible: typeof visible === 'boolean' ? visible : !prev.tangTocState.mediaVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocStartCountdown(prev, showAndPlayMedia, nowMs = Date.now()) {
  const durationMs = prev.tangTocState.durationSec * 1000;
  return {
    ...prev,
    tangTocState: {
      ...prev.tangTocState,
      questionGraphicVisible: true,
      questionVisible: showAndPlayMedia ? true : prev.tangTocState.questionVisible,
      mediaVisible: showAndPlayMedia ? true : prev.tangTocState.mediaVisible,
      mediaPlayNonce: showAndPlayMedia
        ? prev.tangTocState.mediaPlayNonce + 1
        : prev.tangTocState.mediaPlayNonce,
      timerRunning: true,
      timerRemainingMs: durationMs,
      timerEndsAt: nowMs + durationMs,
    },
    roundControl: {
      ...prev.roundControl,
      answerUnlocked: { ...prev.roundControl.answerUnlocked, round3: true },
      answerOpenedAt: { ...prev.roundControl.answerOpenedAt, round3: nowMs },
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocCloseQuestion(prev, nowMs = Date.now()) {
  return {
    ...prev,
    tangTocState: {
      ...prev.tangTocState,
      questionGraphicVisible: false,
      questionVisible: false,
      mediaVisible: false,
      timerRunning: false,
      timerRemainingMs: prev.tangTocState.durationSec * 1000,
      timerEndsAt: null,
    },
    monitorData: {
      ...prev.monitorData,
      answers: { ...prev.monitorData.answers, round3: [] },
    },
    roundControl: {
      ...prev.roundControl,
      answerUnlocked: { ...prev.roundControl.answerUnlocked, round3: false },
      answerOpenedAt: { ...prev.roundControl.answerOpenedAt, round3: null },
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocShowAnswers(prev, nowMs = Date.now()) {
  return {
    ...prev,
    tangTocState: {
      ...prev.tangTocState,
      subView: 'dap-an',
      answersAnimationNonce: prev.tangTocState.answersAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyTangTocAnimateAnswers(prev, nowMs = Date.now()) {
  return {
    ...prev,
    tangTocState: {
      ...prev.tangTocState,
      answersAnimationNonce: prev.tangTocState.answersAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichSubView(prev, subView, nowMs = Date.now()) {
  return {
    ...prev,
    veDichState: {
      ...prev.veDichState,
      subView,
      mediaPlaying: subView === 'media' ? prev.veDichState.mediaPlaying : false,
      mediaPositionMs: subView === 'media' ? prev.veDichState.mediaPositionMs : 0,
      mediaStartedAt: subView === 'media' ? prev.veDichState.mediaStartedAt ?? null : null,
      answersAnimationNonce:
        subView === 'dap-an'
          ? prev.veDichState.answersAnimationNonce + 1
          : prev.veDichState.answersAnimationNonce,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichMode(prev, mode, nowMs = Date.now()) {
  return { ...prev, veDichState: { ...prev.veDichState, mode }, updatedAt: nowMs };
}

export function applyVeDichBoardMusic(prev, boardMusic, nowMs = Date.now()) {
  return { ...prev, veDichState: { ...prev.veDichState, boardMusic }, updatedAt: nowMs };
}

export function applyVeDichQuestionMusic(prev, questionMusic, nowMs = Date.now()) {
  return { ...prev, veDichState: { ...prev.veDichState, questionMusic }, updatedAt: nowMs };
}

export function applyVeDichSelectPlayer(prev, playerIndex, nowMs = Date.now()) {
  if (!Number.isInteger(playerIndex) || playerIndex < 0 || playerIndex > 4) return prev;
  return {
    ...prev,
    veDichState: { ...prev.veDichState, selectedPlayerIndex: playerIndex, starSelected: false },
    updatedAt: nowMs,
  };
}

export function applyVeDichSelectBoardCell(prev, cellIndex, nowMs = Date.now()) {
  if (!Number.isInteger(cellIndex) || cellIndex < 0 || cellIndex >= VE_DICH_BOARD_CELL_COUNT) return prev;
  const nextRevealed = [...prev.veDichState.revealedBoardCells];
  nextRevealed[cellIndex] = true;
  return {
    ...prev,
    veDichState: {
      ...prev.veDichState,
      questionIndex: cellIndex,
      questionVisible: true,
      mediaVisible: false,
      mediaPlaying: false,
      mediaPositionMs: 0,
      mediaStartedAt: null,
      revealedBoardCells: nextRevealed,
      timerRunning: false,
      timerRemainingMs: (prev.veDichState.clockDurationSec ?? 15) * 1000,
      timerEndsAt: null,
      timerMode: null,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichResetBoard(prev, nowMs = Date.now()) {
  return {
    ...prev,
    veDichState: {
      ...prev.veDichState,
      questionIndex: -1,
      starSelected: false,
      revealedBoardCells: Array.from({ length: VE_DICH_BOARD_CELL_COUNT }, () => false),
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichToggleBoardGraphic(prev, visible, nowMs = Date.now()) {
  return {
    ...prev,
    veDichState: {
      ...prev.veDichState,
      boardGraphicVisible:
        typeof visible === 'boolean' ? visible : !prev.veDichState.boardGraphicVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichAnimateBoard(prev, nowMs = Date.now()) {
  return {
    ...prev,
    veDichState: {
      ...prev.veDichState,
      boardGraphicVisible: true,
      boardAnimationNonce: prev.veDichState.boardAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichSelectQuestion(prev, questionIndex, nowMs = Date.now()) {
  if (!Number.isInteger(questionIndex) || questionIndex < 0) return prev;
  return {
    ...prev,
    veDichState: {
      ...prev.veDichState,
      questionIndex,
      questionVisible: true,
      mediaVisible: false,
      mediaPlaying: false,
      mediaPositionMs: 0,
      mediaStartedAt: null,
      timerRunning: false,
      timerRemainingMs: (prev.veDichState.clockDurationSec ?? 15) * 1000,
      timerEndsAt: null,
      timerMode: null,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichToggleQuestionGraphic(prev, visible, nowMs = Date.now()) {
  return {
    ...prev,
    veDichState: {
      ...prev.veDichState,
      questionGraphicVisible:
        typeof visible === 'boolean' ? visible : !prev.veDichState.questionGraphicVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichAnimateQuestion(prev, nowMs = Date.now()) {
  return {
    ...prev,
    veDichState: {
      ...prev.veDichState,
      questionGraphicVisible: true,
      questionAnimationNonce: prev.veDichState.questionAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichToggleQuestion(prev, visible, nowMs = Date.now()) {
  return {
    ...prev,
    veDichState: {
      ...prev.veDichState,
      questionVisible: typeof visible === 'boolean' ? visible : !prev.veDichState.questionVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichToggleMedia(prev, visible, nowMs = Date.now()) {
  const nextVisible = typeof visible === 'boolean' ? visible : !prev.veDichState.mediaVisible;
  return {
    ...prev,
    veDichState: {
      ...prev.veDichState,
      mediaVisible: nextVisible,
      mediaPlaying: nextVisible ? prev.veDichState.mediaPlaying : false,
      mediaPositionMs: nextVisible ? prev.veDichState.mediaPositionMs : 0,
      mediaStartedAt: nextVisible ? prev.veDichState.mediaStartedAt ?? null : null,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichPlayMedia(prev, nowMs = Date.now()) {
  return {
    ...prev,
    veDichState: {
      ...prev.veDichState,
      mediaVisible: true,
      mediaPlaying: true,
      mediaPlayNonce: prev.veDichState.mediaPlayNonce + 1,
      mediaPositionMs: 0,
      mediaStartedAt: nowMs,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichStartCountdown(prev, durationSec, mode, nowMs = Date.now()) {
  const durationMs = durationSec * 1000;
  let rc = prev.roundControl;
  let monitorData = prev.monitorData;
  if (mode === 'answer') {
    rc = {
      ...rc,
      answerUnlocked: { ...rc.answerUnlocked, round4: true },
      answerOpenedAt: { ...rc.answerOpenedAt, round4: nowMs },
    };
  } else if (mode === 'buzz') {
    monitorData = { ...monitorData, buzzes: { ...monitorData.buzzes, round4: [] } };
    rc = {
      ...rc,
      buzzUnlocked: { ...rc.buzzUnlocked, round4: true },
      buzzOpenedAt: { ...rc.buzzOpenedAt, round4: nowMs },
    };
  }
  return {
    ...prev,
    monitorData,
    roundControl: rc,
    veDichState: {
      ...prev.veDichState,
      questionGraphicVisible: true,
      timerRunning: true,
      timerRemainingMs: durationMs,
      timerEndsAt: nowMs + durationMs,
      timerMode: mode,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichSetClockDuration(prev, durationSec, nowMs = Date.now()) {
  return {
    ...prev,
    veDichState: {
      ...prev.veDichState,
      clockDurationSec: durationSec,
      timerRunning: false,
      timerRemainingMs: durationSec * 1000,
      timerEndsAt: null,
      timerMode: null,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichLockedBuzzPlayers(prev, lockedPlayers, nowMs = Date.now()) {
  if (!Array.isArray(lockedPlayers) || lockedPlayers.length !== 5) return prev;
  return {
    ...prev,
    veDichState: { ...prev.veDichState, lockedBuzzPlayers: lockedPlayers.map(Boolean) },
    updatedAt: nowMs,
  };
}

export function applyVeDichToggleStar(prev, selected, nowMs = Date.now()) {
  return {
    ...prev,
    veDichState: {
      ...prev.veDichState,
      starSelected: typeof selected === 'boolean' ? selected : !prev.veDichState.starSelected,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichCloseQuestion(prev, nowMs = Date.now()) {
  return {
    ...prev,
    veDichState: {
      ...prev.veDichState,
      questionGraphicVisible: false,
      questionVisible: false,
      mediaVisible: false,
      mediaPlaying: false,
      mediaPositionMs: 0,
      mediaStartedAt: null,
      starSelected: false,
      timerRunning: false,
      timerRemainingMs: (prev.veDichState.clockDurationSec ?? 15) * 1000,
      timerEndsAt: null,
      timerMode: null,
    },
    monitorData: {
      ...prev.monitorData,
      answers: { ...prev.monitorData.answers, round4: [] },
      buzzes: { ...prev.monitorData.buzzes, round4: [] },
    },
    roundControl: {
      ...prev.roundControl,
      answerUnlocked: { ...prev.roundControl.answerUnlocked, round4: false },
      answerOpenedAt: { ...prev.roundControl.answerOpenedAt, round4: null },
      buzzUnlocked: { ...prev.roundControl.buzzUnlocked, round4: false },
      buzzOpenedAt: { ...prev.roundControl.buzzOpenedAt, round4: null },
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichShowAnswers(prev, nowMs = Date.now()) {
  return {
    ...prev,
    veDichState: {
      ...prev.veDichState,
      subView: 'dap-an',
      answersAnimationNonce: prev.veDichState.answersAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyVeDichAnimateAnswers(prev, nowMs = Date.now()) {
  return {
    ...prev,
    veDichState: {
      ...prev.veDichState,
      answersAnimationNonce: prev.veDichState.answersAnimationNonce + 1,
    },
    updatedAt: nowMs,
  };
}

export function applyChpToggleQuestionGraphic(prev, visible, nowMs = Date.now()) {
  const nextVisible = typeof visible === 'boolean' ? visible : !prev.chpState.questionGraphicVisible;
  return {
    ...prev,
    chpState: {
      ...prev.chpState,
      questionGraphicVisible: nextVisible,
      questionAnimationNonce:
        nextVisible && !prev.chpState.questionGraphicVisible
          ? prev.chpState.questionAnimationNonce + 1
          : prev.chpState.questionAnimationNonce,
    },
    updatedAt: nowMs,
  };
}

export function applyChpToggleQuestion(prev, visible, nowMs = Date.now()) {
  return {
    ...prev,
    chpState: {
      ...prev.chpState,
      questionVisible: typeof visible === 'boolean' ? visible : !prev.chpState.questionVisible,
    },
    updatedAt: nowMs,
  };
}

export function applyChpVisiblePlayers(prev, visiblePlayers, nowMs = Date.now()) {
  if (!Array.isArray(visiblePlayers) || visiblePlayers.length !== 5) return prev;
  return {
    ...prev,
    chpState: { ...prev.chpState, visiblePlayers: visiblePlayers.map(Boolean) },
    updatedAt: nowMs,
  };
}

export function applyChpLockedBuzzPlayers(prev, lockedPlayers, nowMs = Date.now()) {
  if (!Array.isArray(lockedPlayers) || lockedPlayers.length !== 5) return prev;
  return {
    ...prev,
    chpState: { ...prev.chpState, lockedBuzzPlayers: lockedPlayers.map(Boolean) },
    updatedAt: nowMs,
  };
}

export function applyChpControlTimer(prev, action, nowMs = Date.now()) {
  if (action === 'start15s') {
    return {
      ...prev,
      chpState: {
        ...prev.chpState,
        questionGraphicVisible: true,
        attemptedBuzzPlayers: [false, false, false, false, false],
        activeBuzzPlayerIndex: null,
        timerRunning: true,
        timerRemainingMs: CHP_TIMER_MS,
        timerEndsAt: nowMs + CHP_TIMER_MS,
      },
      monitorData: { ...prev.monitorData, buzzes: { ...prev.monitorData.buzzes, chp: [] } },
      roundControl: {
        ...prev.roundControl,
        buzzUnlocked: { ...prev.roundControl.buzzUnlocked, chp: true },
        buzzOpenedAt: { ...prev.roundControl.buzzOpenedAt, chp: nowMs },
      },
      updatedAt: nowMs,
    };
  }
  if (action === 'pause') {
    const remaining = computeRemainingFromEndsAt(
      prev.chpState.timerRunning,
      prev.chpState.timerEndsAt,
      prev.chpState.timerRemainingMs,
      nowMs,
    );
    return {
      ...prev,
      chpState: {
        ...prev.chpState,
        timerRunning: false,
        timerRemainingMs: remaining,
        timerEndsAt: null,
      },
      roundControl: {
        ...prev.roundControl,
        buzzUnlocked: { ...prev.roundControl.buzzUnlocked, chp: false },
        buzzOpenedAt: { ...prev.roundControl.buzzOpenedAt, chp: null },
      },
      updatedAt: nowMs,
    };
  }
  if (action === 'resume') {
    const hasRemaining = prev.chpState.timerRemainingMs > 0;
    return {
      ...prev,
      chpState: {
        ...prev.chpState,
        activeBuzzPlayerIndex: null,
        timerRunning: hasRemaining,
        timerEndsAt: hasRemaining ? nowMs + prev.chpState.timerRemainingMs : null,
      },
      roundControl: {
        ...prev.roundControl,
        buzzUnlocked: { ...prev.roundControl.buzzUnlocked, chp: true },
        buzzOpenedAt: { ...prev.roundControl.buzzOpenedAt, chp: nowMs },
      },
      updatedAt: nowMs,
    };
  }
  return prev;
}

export function applyChpCloseQuestion(prev, nowMs = Date.now()) {
  return {
    ...prev,
    chpState: {
      ...prev.chpState,
      questionGraphicVisible: false,
      questionVisible: false,
      attemptedBuzzPlayers: [false, false, false, false, false],
      activeBuzzPlayerIndex: null,
      timerRunning: false,
      timerRemainingMs: CHP_TIMER_MS,
      timerEndsAt: null,
    },
    monitorData: { ...prev.monitorData, buzzes: { ...prev.monitorData.buzzes, chp: [] } },
    roundControl: {
      ...prev.roundControl,
      buzzUnlocked: { ...prev.roundControl.buzzUnlocked, chp: false },
      buzzOpenedAt: { ...prev.roundControl.buzzOpenedAt, chp: null },
    },
    updatedAt: nowMs,
  };
}

export function applyChpNextQuestion(prev, questionIndex, nowMs = Date.now()) {
  const total = prev.showData.questionBank?.chp?.length ?? 0;
  let nextIdx = prev.chpState.questionIndex + 1;
  if (typeof questionIndex === 'number' && Number.isInteger(questionIndex) && questionIndex >= 0) {
    nextIdx = total > 0 ? Math.min(total - 1, questionIndex) : questionIndex;
  } else if (total > 0) {
    nextIdx = (prev.chpState.questionIndex + 1) % total;
  }
  return {
    ...prev,
    chpState: {
      ...prev.chpState,
      questionIndex: nextIdx,
      questionVisible: false,
      attemptedBuzzPlayers: [false, false, false, false, false],
      activeBuzzPlayerIndex: null,
      timerRunning: false,
      timerRemainingMs: CHP_TIMER_MS,
      timerEndsAt: null,
    },
    monitorData: { ...prev.monitorData, buzzes: { ...prev.monitorData.buzzes, chp: [] } },
    roundControl: {
      ...prev.roundControl,
      buzzUnlocked: { ...prev.roundControl.buzzUnlocked, chp: false },
      buzzOpenedAt: { ...prev.roundControl.buzzOpenedAt, chp: null },
    },
    updatedAt: nowMs,
  };
}

export function applyPlayerBuzz(prev, round, playerIndex, clientTimeMs, nowMs = Date.now()) {
  if (round !== 'round1' && round !== 'round2' && round !== 'round4' && round !== 'chp') {
    return { next: prev, changed: false, audioCommands: [] };
  }
  if (!Number.isInteger(playerIndex) || playerIndex < 0 || playerIndex > 4) {
    return { next: prev, changed: false, audioCommands: [] };
  }
  const activeRounds = getViewRounds(prev.view);
  if (activeRounds.buzzRound !== round) {
    return { next: prev, changed: false, audioCommands: [] };
  }
  if (!prev.roundControl.buzzUnlocked[round]) {
    return { next: prev, changed: false, audioCommands: [] };
  }
  if (round === 'round2' && playerIndex === 4 && prev.vcnvState.lockBuzzPlayer5) {
    return { next: prev, changed: false, audioCommands: [] };
  }
  if (round === 'round4' && prev.veDichState.lockedBuzzPlayers?.[playerIndex]) {
    return { next: prev, changed: false, audioCommands: [] };
  }
  if (round === 'chp') {
    if (prev.chpState.lockedBuzzPlayers?.[playerIndex]) {
      return { next: prev, changed: false, audioCommands: [] };
    }
    if (prev.chpState.attemptedBuzzPlayers?.[playerIndex]) {
      return { next: prev, changed: false, audioCommands: [] };
    }
    if (prev.chpState.activeBuzzPlayerIndex !== null) {
      return { next: prev, changed: false, audioCommands: [] };
    }
  }

  const list = prev.monitorData.buzzes[round] ?? [];
  if ((round === 'round1' || round === 'round4') && list.length >= 1) {
    return { next: prev, changed: false, audioCommands: [] };
  }
  if (list.some((b) => b.playerIndex === playerIndex)) {
    return { next: prev, changed: false, audioCommands: [] };
  }

  const openedAt = prev.roundControl.buzzOpenedAt?.[round];
  const computedTimeMs =
    typeof openedAt === 'number' && Number.isFinite(openedAt)
      ? Math.max(0, Math.round(nowMs - openedAt))
      : typeof clientTimeMs === 'number' && Number.isFinite(clientTimeMs) && clientTimeMs >= 0
        ? Math.round(clientTimeMs)
        : 0;

  const entry = {
    playerIndex,
    playerName: prev.showData.players[playerIndex]?.trim() || undefined,
    timeMs: computedTimeMs,
    timestamp: nowMs,
  };

  let nextRoundControl = prev.roundControl;
  let nextVeDichState = prev.veDichState;
  let nextChpState = prev.chpState;
  const audioCommands = [];
  const randSuffix = Math.random().toString(36).slice(2, 7);

  if (round === 'round1') {
    nextRoundControl = {
      ...nextRoundControl,
      buzzUnlocked: { ...nextRoundControl.buzzUnlocked, round1: false },
      buzzOpenedAt: { ...nextRoundControl.buzzOpenedAt, round1: null },
    };
    audioCommands.push({
      action: 'play',
      src: KHOI_DONG_AUDIO.buzzer,
      channel: 'sfx',
      playbackId: `kd-buzz-${nowMs}-${playerIndex}-${randSuffix}`,
    });
  } else if (round === 'round2') {
    audioCommands.push({
      action: 'play',
      src: VCNV_AUDIO.buzzer,
      channel: 'sfx',
      playbackId: `vcnv-buzz-${nowMs}-${playerIndex}-${randSuffix}`,
    });
  } else if (round === 'round4') {
    nextRoundControl = {
      ...nextRoundControl,
      buzzUnlocked: { ...nextRoundControl.buzzUnlocked, round4: false },
      buzzOpenedAt: { ...nextRoundControl.buzzOpenedAt, round4: null },
    };
    if (prev.veDichState.timerRunning && prev.veDichState.timerMode === 'buzz') {
      const remaining = computeRemainingFromEndsAt(
        prev.veDichState.timerRunning,
        prev.veDichState.timerEndsAt,
        prev.veDichState.timerRemainingMs,
        nowMs,
      );
      nextVeDichState = {
        ...prev.veDichState,
        timerRunning: false,
        timerRemainingMs: remaining,
        timerEndsAt: null,
        timerMode: null,
      };
    }
    audioCommands.push({
      action: 'play',
      src: VD_AUDIO.buzzer,
      channel: 'sfx',
      playbackId: `vd-buzz-${nowMs}-${playerIndex}-${randSuffix}`,
    });
  } else if (round === 'chp') {
    nextRoundControl = {
      ...nextRoundControl,
      buzzUnlocked: { ...nextRoundControl.buzzUnlocked, chp: false },
      buzzOpenedAt: { ...nextRoundControl.buzzOpenedAt, chp: null },
    };
    const remaining =
      prev.chpState.timerRunning && typeof prev.chpState.timerEndsAt === 'number'
        ? Math.max(0, Math.round(prev.chpState.timerEndsAt - nowMs))
        : prev.chpState.timerRemainingMs;
    const nextAttempted = [...(prev.chpState.attemptedBuzzPlayers ?? [false, false, false, false, false])];
    nextAttempted[playerIndex] = true;
    nextChpState = {
      ...prev.chpState,
      attemptedBuzzPlayers: nextAttempted,
      activeBuzzPlayerIndex: playerIndex,
      timerRunning: false,
      timerRemainingMs: remaining,
      timerEndsAt: null,
    };
    audioCommands.push({
      action: 'pause-bgm',
      playbackId: `chp-pause-${nowMs}-${playerIndex}-${randSuffix}`,
    });
    audioCommands.push({
      action: 'play',
      src: CHP_AUDIO.buzzer,
      channel: 'sfx',
      playbackId: `chp-buzz-${nowMs}-${playerIndex}-${randSuffix}`,
    });
  }

  return {
    changed: true,
    audioCommands,
    next: {
      ...prev,
      monitorData: {
        ...prev.monitorData,
        buzzes: {
          ...prev.monitorData.buzzes,
          [round]: [...list, entry],
        },
      },
      roundControl: nextRoundControl,
      veDichState: nextVeDichState,
      chpState: nextChpState,
      updatedAt: nowMs,
    },
  };
}

export function applyPlayerAnswer(prev, round, playerIndex, rawAnswer, clientTimeMs, nowMs = Date.now()) {
  if (round !== 'round2' && round !== 'round3' && round !== 'round4') {
    return { next: prev, changed: false };
  }
  if (!Number.isInteger(playerIndex) || playerIndex < 0 || playerIndex > 4) {
    return { next: prev, changed: false };
  }
  const activeRounds = getViewRounds(prev.view);
  if (activeRounds.answerRound !== round) {
    return { next: prev, changed: false };
  }
  if (!prev.roundControl.answerUnlocked[round]) {
    return { next: prev, changed: false };
  }
  if (round === 'round2' && prev.vcnvState.lockedAnswerPlayers?.[playerIndex]) {
    return { next: prev, changed: false };
  }

  const answerStr = String(rawAnswer ?? '').toUpperCase();
  const openedAt = prev.roundControl.answerOpenedAt?.[round];
  const computedTimeMs =
    typeof openedAt === 'number' && Number.isFinite(openedAt)
      ? Math.max(0, Math.round(nowMs - openedAt))
      : typeof clientTimeMs === 'number' && Number.isFinite(clientTimeMs) && clientTimeMs >= 0
        ? Math.round(clientTimeMs)
        : 0;

  const list = [...(prev.monitorData.answers[round] ?? [])];
  const existingIdx = list.findIndex((a) => a.playerIndex === playerIndex);
  const entry = {
    playerIndex,
    playerName: prev.showData.players[playerIndex]?.trim() || undefined,
    answer: answerStr,
    timeMs: computedTimeMs,
    timestamp: nowMs,
  };
  if (existingIdx >= 0) {
    list[existingIdx] = entry;
  } else {
    list.push(entry);
  }

  return {
    changed: true,
    next: {
      ...prev,
      monitorData: {
        ...prev.monitorData,
        answers: {
          ...prev.monitorData.answers,
          [round]: list,
        },
      },
      updatedAt: nowMs,
    },
  };
}

