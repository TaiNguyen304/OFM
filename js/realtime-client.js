import { handleAudioCommand, initAudioUnlock, playAudioTrack } from './audio-player.js';
import {
  applyChpCloseQuestion,
  applyChpControlTimer,
  applyChpLockedBuzzPlayers,
  applyChpNextQuestion,
  applyChpToggleQuestion,
  applyChpToggleQuestionGraphic,
  applyChpVisiblePlayers,
  applyClearMonitor,
  applyExpiredTimers,
  applyKhoiDongAnimateGraphics,
  applyKhoiDongBuzz,
  applyKhoiDongJudge,
  applyKhoiDongSelectTurn,
  applyKhoiDongTimer,
  applyKhoiDongToggleGraphics,
  applyKhoiDongToggleQuestion,
  applyPlayerAnswer,
  applyPlayerBuzz,
  applyRoundLock,
  applyShowDataPatch,
  applyTangTocAnimateAnswers,
  applyTangTocAnimateQuestion,
  applyTangTocCloseQuestion,
  applyTangTocSelectQuestion,
  applyTangTocSetDuration,
  applyTangTocShowAnswers,
  applyTangTocStartCountdown,
  applyTangTocSubView,
  applyTangTocToggleMedia,
  applyTangTocToggleQuestion,
  applyTangTocToggleQuestionGraphic,
  applyVcnvAnimateAnswers,
  applyVcnvAnimateQuestion,
  applyVcnvBuzz,
  applyVcnvCloseQuestion,
  applyVcnvDeselectRow,
  applyVcnvJudgeRow,
  applyVcnvLockBuzzPlayer5,
  applyVcnvLockedPlayers,
  applyVcnvRandomizePieces,
  applyVcnvResetAllRows,
  applyVcnvRevealAllRows,
  applyVcnvSelectRow,
  applyVcnvSetAllPieces,
  applyVcnvShowAnswers,
  applyVcnvStart15s,
  applyVcnvStartFinal15s,
  applyVcnvSubView,
  applyVcnvTogglePiece,
  applyVcnvToggleQuestion,
  applyVcnvToggleQuestionGraphic,
  applyVcnvToggleRows,
  applyVeDichAnimateAnswers,
  applyVeDichAnimateBoard,
  applyVeDichAnimateQuestion,
  applyVeDichBoardMusic,
  applyVeDichCloseQuestion,
  applyVeDichLockedBuzzPlayers,
  applyVeDichMode,
  applyVeDichPlayMedia,
  applyVeDichQuestionMusic,
  applyVeDichResetBoard,
  applyVeDichSelectBoardCell,
  applyVeDichSelectPlayer,
  applyVeDichSelectQuestion,
  applyVeDichSetClockDuration,
  applyVeDichShowAnswers,
  applyVeDichStartCountdown,
  applyVeDichSubView,
  applyVeDichToggleBoardGraphic,
  applyVeDichToggleMedia,
  applyVeDichToggleQuestion,
  applyVeDichToggleQuestionGraphic,
  applyVeDichToggleStar,
  applyViewChange,
  createEmptyRoomSnapshot,
  hydrateLiveSnapshot,
  normalizeRoomSnapshot,
} from './room-engine.js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase-config.js';
import {
  DEFAULT_VIEW,
  VCNV_ROW_COUNT,
  VE_DICH_BOARD_CELL_COUNT,
  createEmptyChpState,
  createEmptyKhoiDongState,
  createEmptyMonitorData,
  createEmptyRoundControl,
  createEmptyShowData,
  createEmptyTangTocState,
  createEmptyVcnvState,
  createEmptyVeDichState,
  getPlayerIndexFromScreen,
  isValidPlayerAuth,
  isValidRoomId,
  isValidViewId,
  shouldScreenPlayAudio,
} from './views.js';

let cachedSupabase = undefined;
let supabaseInitPromise = null;
let resolvedSupabaseConfig = null;

const serverClockState = {
  calibrated: false,
  minOff: -Infinity,
  maxOff: Infinity,
  perfOffset: 0,
  wallOffset: 0,
  lastSyncPerf: 0,
};
let clockSyncInFlight = null;

function isStaticOnlyHost() {
  if (typeof window === 'undefined') return false;
  if (window.location.protocol === 'file:') return true;
  const host = window.location.hostname.toLowerCase();
  return (
    host.endsWith('.github.io') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.netlify.app')
  );
}

function isValidHttpUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function resolveStaticSupabaseConfig() {
  const globalObj =
    typeof window !== 'undefined'
      ? window.__OLYMPIA_SUPABASE__ || window.__SUPABASE_CONFIG__ || null
      : null;
  const url = String(globalObj?.url ?? SUPABASE_URL ?? '').trim();
  const anonKey = String(globalObj?.anonKey ?? SUPABASE_ANON_KEY ?? '').trim();
  if (url && anonKey && isValidHttpUrl(url)) {
    return { url, anonKey };
  }
  return null;
}

function createTypedSupabaseClient(url, anonKey) {
  const cleanUrl = String(url || '').trim();
  const cleanKey = String(anonKey || '').trim();
  const factory = window.supabase && typeof window.supabase.createClient === 'function'
    ? window.supabase.createClient
    : null;
  if (!factory || !cleanUrl || !cleanKey || !isValidHttpUrl(cleanUrl)) {
    return null;
  }
  return factory(cleanUrl, cleanKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    realtime: {
      params: { eventsPerSecond: 20 },
    },
  });
}

async function probeSupabaseServerClockOnce(cfg) {
  if (!cfg || !cfg.url || !cfg.anonKey || typeof fetch !== 'function') {
    return false;
  }
  const probeUrl = `${cfg.url.replace(/\/+$/, '')}/rest/v1/olympia_rooms?select=room_id&limit=1`;
  const p0 = performance.now();
  const w0 = Date.now();
  let res;
  try {
    res = await fetch(probeUrl, {
      method: 'HEAD',
      cache: 'no-store',
      headers: {
        apikey: cfg.anonKey,
        Authorization: `Bearer ${cfg.anonKey}`,
      },
    });
  } catch {
    return false;
  }
  const p1 = performance.now();
  const w1 = Date.now();
  const dateHeader = res.headers.get('date');
  if (!dateHeader) return false;
  const secMs = Date.parse(dateHeader);
  if (!Number.isFinite(secMs)) return false;

  const rtt = p1 - p0;
  if (serverClockState.calibrated && rtt > 2500) {
    return false;
  }

  const lo = secMs - p1;
  const hi = secMs + 999 - p0;
  const wallDrift = serverClockState.calibrated
    ? Math.abs(p0 + serverClockState.perfOffset - (w0 + serverClockState.wallOffset))
    : 0;

  if (!serverClockState.calibrated || wallDrift > 1500) {
    serverClockState.minOff = lo;
    serverClockState.maxOff = hi;
  } else {
    const nextLo = Math.max(serverClockState.minOff, lo);
    const nextHi = Math.min(serverClockState.maxOff, hi);
    if (nextLo <= nextHi) {
      serverClockState.minOff = nextLo;
      serverClockState.maxOff = nextHi;
    } else {
      serverClockState.minOff = lo;
      serverClockState.maxOff = hi;
    }
  }

  serverClockState.perfOffset = (serverClockState.minOff + serverClockState.maxOff) / 2;
  serverClockState.wallOffset =
    serverClockState.perfOffset + (p0 + p1) / 2 - (w0 + w1) / 2;
  serverClockState.calibrated = true;
  serverClockState.lastSyncPerf = p1;
  return true;
}

function scheduleServerClockRecalibration(cfg, forceReset = false) {
  if (!cfg || !cfg.url || !cfg.anonKey) return Promise.resolve();
  if (clockSyncInFlight) return clockSyncInFlight;

  clockSyncInFlight = (async () => {
    try {
      if (forceReset) {
        serverClockState.minOff = -Infinity;
        serverClockState.maxOff = Infinity;
        serverClockState.calibrated = false;
      }
      for (let i = 0; i < 6; i += 1) {
        await probeSupabaseServerClockOnce(cfg);
        const spread = serverClockState.maxOff - serverClockState.minOff;
        if (serverClockState.calibrated && Number.isFinite(spread) && spread <= 220) {
          break;
        }
        if (i < 5) {
          await new Promise((resolve) => setTimeout(resolve, 140));
        }
      }
    } finally {
      clockSyncInFlight = null;
    }
  })();

  return clockSyncInFlight;
}

function getServerNowMs() {
  if (!serverClockState.calibrated) {
    return Date.now();
  }
  const perfNow = performance.now();
  const wallNow = Date.now();
  const fromPerf = perfNow + serverClockState.perfOffset;
  const fromWall = wallNow + serverClockState.wallOffset;
  if (Math.abs(fromWall - fromPerf) > 1500) {
    if (resolvedSupabaseConfig) {
      void scheduleServerClockRecalibration(resolvedSupabaseConfig, true);
    }
    return Math.round(fromWall);
  }
  if (perfNow - serverClockState.lastSyncPerf > 60000 && resolvedSupabaseConfig) {
    void scheduleServerClockRecalibration(resolvedSupabaseConfig, false);
  }
  return Math.round(fromPerf);
}

let supabaseScriptPromise = null;

function loadSupabaseScriptAsync() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(false);
  }
  if (window.supabase && typeof window.supabase.createClient === 'function') {
    return Promise.resolve(true);
  }
  if (!supabaseScriptPromise) {
    supabaseScriptPromise = new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = './js/vendor/supabase.js';
      script.async = true;
      script.onload = () => {
        resolve(Boolean(window.supabase && typeof window.supabase.createClient === 'function'));
      };
      script.onerror = () => resolve(false);
      document.head.appendChild(script);
    });
  }
  return supabaseScriptPromise;
}

async function getSupabaseClientAsync() {
  if (cachedSupabase !== undefined) return cachedSupabase;
  if (!supabaseInitPromise) {
    supabaseInitPromise = (async () => {
      const staticCfg = resolveStaticSupabaseConfig();
      if (staticCfg) {
        await loadSupabaseScriptAsync();
        cachedSupabase = createTypedSupabaseClient(staticCfg.url, staticCfg.anonKey);
        if (cachedSupabase) {
          resolvedSupabaseConfig = staticCfg;
          return cachedSupabase;
        }
      }
      if (isStaticOnlyHost()) {
        cachedSupabase = null;
        return null;
      }
      try {
        const res = await fetch('./api/supabase-config', { cache: 'no-store' });
        if (!res.ok) {
          cachedSupabase = null;
          return null;
        }
        const data = await res.json();
        if (typeof data?.url === 'string' && typeof data?.anonKey === 'string') {
          await loadSupabaseScriptAsync();
          const client = createTypedSupabaseClient(data.url, data.anonKey);
          cachedSupabase = client;
          if (client) {
            resolvedSupabaseConfig = {
              url: data.url.trim(),
              anonKey: data.anonKey.trim(),
            };
          }
          return cachedSupabase;
        }
      } catch {
        // Optional Supabase endpoint not configured
      }
      cachedSupabase = null;
      return null;
    })();
  }
  return supabaseInitPromise;
}

export function getUrlRoomParams() {
  if (typeof window === 'undefined') return { roomId: null, auth: null };
  const params = new URLSearchParams(window.location.search);
  const rawRoomId = params.get('roomid')?.trim() ?? '';
  const rawAuth = params.get('auth')?.trim() ?? '';
  return {
    roomId: rawRoomId || null,
    auth: rawAuth || null,
  };
}

function randomDigitsInt(min, max) {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return min + (arr[0] % (max - min));
}

export async function createRoomOnServer() {
  const supabase = await getSupabaseClientAsync();
  if (supabase) {
    const { data, error } = await supabase.rpc('create_olympia_room');
    if (error || !data || typeof data !== 'object') {
      throw new Error('Không thể tạo phòng mới trên Supabase.');
    }
    if (
      !isValidRoomId(data.roomId) ||
      !Array.isArray(data.playerPasswords) ||
      data.playerPasswords.length !== 5 ||
      !data.playerPasswords.every((pin) => isValidPlayerAuth(String(pin)))
    ) {
      throw new Error('Dữ liệu phòng trả về từ Supabase không hợp lệ.');
    }
    return {
      roomId: data.roomId,
      playerPasswords: data.playerPasswords.map((p) => String(p)),
    };
  }

  if (isStaticOnlyHost()) {
    return {
      roomId: String(randomDigitsInt(100000, 1000000)),
      playerPasswords: Array.from({ length: 5 }, () => String(randomDigitsInt(1000, 10000))),
    };
  }

  const res = await fetch('./api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    throw new Error('Không thể tạo phòng mới.');
  }
  const data = await res.json();
  if (
    !isValidRoomId(data.roomId) ||
    !Array.isArray(data.playerPasswords) ||
    data.playerPasswords.length !== 5
  ) {
    throw new Error('Dữ liệu phòng trả về không hợp lệ.');
  }
  return {
    roomId: data.roomId,
    playerPasswords: data.playerPasswords.map((p) => String(p)),
  };
}

export function createSyncClient(options) {
  const { screen, onState } = options;
  const activeRoomId = options.roomId?.trim() || null;
  const activeAuth = options.auth?.trim() || null;
  const roomChannelKey = activeRoomId ?? 'default';
  const isController = screen === 'Controller';

  const canPlayAudio = shouldScreenPlayAudio(screen);
  if (canPlayAudio) {
    initAudioUnlock();
  }

  let currentState = {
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
  };

  let ws = null;
  let reconnectTimer = null;
  let heartbeatTimer = null;
  let supabaseClient = null;
  let staticBroadcastMode = false;
  let supabaseChannel = null;
  let supabaseJoined = false;
  let supabaseExpiryTimer = null;
  let supabasePollTimer = null;
  let visibilityHandler = null;
  let lastRealtimeMsgAt = Date.now();
  let lastMonitorSyncAt = Date.now();
  let lastPollAt = 0;
  let fastReconcileTimer = null;
  let reconcileFn = null;
  let pendingAudioQueue = [];
  let pendingBroadcastQueue = [];
  const knownDbUpdatedAtIsos = new Set();
  let inFlightMutations = 0;
  let mutationChain = Promise.resolve();
  let latestRawSnapshot = createEmptyRoomSnapshot();
  let destroyed = false;
  let reconnectAttempt = 0;

  function useEngineMode() {
    return Boolean(supabaseClient || staticBroadcastMode);
  }

  function getEngineNowMs() {
    if (supabaseClient && resolvedSupabaseConfig) {
      return getServerNowMs();
    }
    return Date.now();
  }

  function scheduleFastReconcile(delayMs = 220) {
    if (destroyed || !supabaseClient || !reconcileFn) return;
    if (fastReconcileTimer !== null) {
      window.clearTimeout(fastReconcileTimer);
    }
    fastReconcileTimer = window.setTimeout(() => {
      fastReconcileTimer = null;
      if (!destroyed && reconcileFn) {
        void reconcileFn(false);
      }
    }, delayMs);
  }

  function hasSnapshotDiff(a, b, includeShowData = false) {
    if (!a || !b) return true;
    if (a.view !== b.view) return true;
    if (JSON.stringify(a.monitorData) !== JSON.stringify(b.monitorData)) return true;
    if (JSON.stringify(a.roundControl) !== JSON.stringify(b.roundControl)) return true;
    if (JSON.stringify(a.khoiDongState) !== JSON.stringify(b.khoiDongState)) return true;
    if (JSON.stringify(a.vcnvState) !== JSON.stringify(b.vcnvState)) return true;
    if (JSON.stringify(a.tangTocState) !== JSON.stringify(b.tangTocState)) return true;
    if (JSON.stringify(a.veDichState) !== JSON.stringify(b.veDichState)) return true;
    if (JSON.stringify(a.chpState) !== JSON.stringify(b.chpState)) return true;
    if (includeShowData && JSON.stringify(a.showData) !== JSON.stringify(b.showData)) return true;
    return false;
  }

  function rememberDbUpdatedIso(iso) {
    if (typeof iso !== 'string' || !iso) return;
    if (knownDbUpdatedAtIsos.size > 60) {
      const first = knownDbUpdatedAtIsos.values().next().value;
      if (first !== undefined) knownDbUpdatedAtIsos.delete(first);
    }
    knownDbUpdatedAtIsos.add(iso);
  }

  const channel =
    typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel(`olympia-show-view-sync:${roomChannelKey}`)
      : null;

  function emitState(patch) {
    currentState = { ...currentState, ...patch };
    onState(currentState);
  }

  function rowToSnapshot(row, fallback) {
    const parsedUpdated = Date.parse(row.updated_at);
    return normalizeRoomSnapshot(
      {
        view: row.current_view,
        showData: row.show_data,
        monitorData: row.monitor_data,
        roundControl: row.round_control,
        khoiDongState: row.khoi_dong_state,
        vcnvState: row.vcnv_state,
        tangTocState: row.tang_toc_state,
        veDichState: row.ve_dich_state,
        chpState: row.chp_state,
        updatedAt: Number.isFinite(parsedUpdated) ? parsedUpdated : getEngineNowMs(),
      },
      fallback,
    );
  }

  function clearSupabaseExpiryTimer() {
    if (supabaseExpiryTimer !== null) {
      window.clearTimeout(supabaseExpiryTimer);
      supabaseExpiryTimer = null;
    }
  }

  function clearSupabasePollTimer() {
    if (supabasePollTimer !== null) {
      window.clearInterval(supabasePollTimer);
      supabasePollTimer = null;
    }
    if (visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', visibilityHandler);
      visibilityHandler = null;
    }
  }

  function scheduleSupabaseExpiry(snapshot) {
    clearSupabaseExpiryTimer();
    if (!isController || !useEngineMode() || destroyed) return;

    const candidates = [];
    if (snapshot.khoiDongState.timerRunning && snapshot.khoiDongState.timerEndsAt) {
      candidates.push(snapshot.khoiDongState.timerEndsAt);
    }
    if (snapshot.vcnvState.timerRunning && snapshot.vcnvState.timerEndsAt) {
      candidates.push(snapshot.vcnvState.timerEndsAt);
    }
    if (snapshot.tangTocState.timerRunning && snapshot.tangTocState.timerEndsAt) {
      candidates.push(snapshot.tangTocState.timerEndsAt);
    }
    if (snapshot.veDichState.timerRunning && snapshot.veDichState.timerEndsAt) {
      candidates.push(snapshot.veDichState.timerEndsAt);
    }
    if (snapshot.chpState.timerRunning && snapshot.chpState.timerEndsAt) {
      candidates.push(snapshot.chpState.timerEndsAt);
    }

    if (candidates.length === 0) return;
    const earliest = Math.min(...candidates);
    const delayMs = Math.max(15, earliest - getEngineNowMs());
    supabaseExpiryTimer = window.setTimeout(() => {
      void queueSupabaseMutation((prev, nowMs) => applyExpiredTimers(prev, nowMs).next);
    }, delayMs);
  }

  function applyHydratedSnapshot(snapshot) {
    latestRawSnapshot = snapshot;
    const live = hydrateLiveSnapshot(snapshot, getEngineNowMs());
    const perfNow = performance.now();
    emitState({
      roomError: null,
      view: live.view,
      showData: live.showData,
      monitorData: live.monitorData,
      roundControl: live.roundControl,
      khoiDongState: live.khoiDongState,
      khoiDongSyncedAtPerf: perfNow,
      vcnvState: live.vcnvState,
      vcnvSyncedAtPerf: perfNow,
      tangTocState: live.tangTocState,
      tangTocSyncedAtPerf: perfNow,
      veDichState: live.veDichState,
      veDichSyncedAtPerf: perfNow,
      chpState: live.chpState,
      chpSyncedAtPerf: perfNow,
      updatedAt: live.updatedAt,
    });
    scheduleSupabaseExpiry(snapshot);
  }

  function mergeAnswerLists(prevList, incomingList) {
    const map = new Map();
    for (const item of Array.isArray(prevList) ? prevList : []) {
      if (item && typeof item === 'object') map.set(Number(item.playerIndex), item);
    }
    for (const item of Array.isArray(incomingList) ? incomingList : []) {
      if (!item || typeof item !== 'object') continue;
      const pIdx = Number(item.playerIndex);
      const existing = map.get(pIdx);
      if (!existing || Number(item.timestamp || 0) >= Number(existing.timestamp || 0)) {
        map.set(pIdx, item);
      }
    }
    return [...map.values()];
  }

  function mergeBuzzLists(prevList, incomingList) {
    const map = new Map();
    for (const item of Array.isArray(prevList) ? prevList : []) {
      if (item && typeof item === 'object') map.set(Number(item.playerIndex), item);
    }
    for (const item of Array.isArray(incomingList) ? incomingList : []) {
      if (!item || typeof item !== 'object') continue;
      const pIdx = Number(item.playerIndex);
      if (!map.has(pIdx)) {
        map.set(pIdx, item);
      }
    }
    return [...map.values()];
  }

  function applyIncomingMonitorPatch(payload) {
    if (!payload || typeof payload !== 'object') return;
    lastRealtimeMsgAt = Date.now();
    lastMonitorSyncAt = Date.now();
    rememberDbUpdatedIso(payload.updated_at);

    if (payload.snapshot && typeof payload.snapshot === 'object') {
      const prev = latestRawSnapshot;
      const incoming = payload.snapshot;
      const mergedRaw = {
        ...prev,
        monitorData: incoming.monitorData ?? prev.monitorData,
        roundControl: incoming.roundControl ?? prev.roundControl,
        veDichState: incoming.veDichState ?? prev.veDichState,
        chpState: incoming.chpState ?? prev.chpState,
        updatedAt: Math.max(prev.updatedAt || 0, Number(incoming.updatedAt) || getEngineNowMs()),
      };
      applyHydratedSnapshot(normalizeRoomSnapshot(mergedRaw, prev));
      return;
    }

    const prev = latestRawSnapshot;
    const parsedTs =
      typeof payload.updatedAt === 'number'
        ? payload.updatedAt
        : Date.parse(payload.updated_at);
    const nextUpdatedAt = Number.isFinite(parsedTs) ? parsedTs : getEngineNowMs();
    const incomingRc = payload.round_control ?? payload.roundControl ?? prev.roundControl;
    const incomingMon = payload.monitor_data ?? payload.monitorData;
    let nextMonitorData = incomingMon ?? prev.monitorData;

    if (payload.kind === 'answer' && payload.round && payload.entry && typeof payload.entry === 'object') {
      const r = payload.round;
      if (r === 'round2' || r === 'round3' || r === 'round4') {
        const sameSession =
          prev.roundControl?.answerOpenedAt?.[r] === incomingRc?.answerOpenedAt?.[r];
        const baseList = sameSession
          ? mergeAnswerLists(prev.monitorData?.answers?.[r], incomingMon?.answers?.[r])
          : [...(incomingMon?.answers?.[r] ?? prev.monitorData?.answers?.[r] ?? [])];
        const curList = [...baseList];
        const eIdx = curList.findIndex((a) => Number(a.playerIndex) === Number(payload.entry.playerIndex));
        if (eIdx >= 0) curList[eIdx] = payload.entry;
        else curList.push(payload.entry);
        nextMonitorData = {
          ...(nextMonitorData || prev.monitorData),
          answers: { ...(nextMonitorData?.answers || prev.monitorData?.answers), [r]: curList },
        };
      }
    } else if (payload.kind === 'buzz' && payload.round && payload.entry && typeof payload.entry === 'object') {
      const r = payload.round;
      if (r === 'round1' || r === 'round2' || r === 'round4' || r === 'chp') {
        const sameSession =
          prev.roundControl?.buzzOpenedAt?.[r] === incomingRc?.buzzOpenedAt?.[r];
        const baseList = sameSession
          ? mergeBuzzLists(prev.monitorData?.buzzes?.[r], incomingMon?.buzzes?.[r])
          : [...(incomingMon?.buzzes?.[r] ?? prev.monitorData?.buzzes?.[r] ?? [])];
        const curList = [...baseList];
        if (!curList.some((b) => Number(b.playerIndex) === Number(payload.entry.playerIndex))) {
          curList.push(payload.entry);
        }
        nextMonitorData = {
          ...(nextMonitorData || prev.monitorData),
          buzzes: { ...(nextMonitorData?.buzzes || prev.monitorData?.buzzes), [r]: curList },
        };
      }
    }

    const mergedRaw = {
      ...prev,
      monitorData: nextMonitorData,
      roundControl: incomingRc,
      veDichState: payload.ve_dich_state ?? payload.veDichState ?? prev.veDichState,
      chpState: payload.chp_state ?? payload.chpState ?? prev.chpState,
      updatedAt: Math.max(prev.updatedAt || 0, nextUpdatedAt),
    };

    applyHydratedSnapshot(normalizeRoomSnapshot(mergedRaw, prev));
  }

  function applyIncomingStateSync(payload) {
    if (!payload || typeof payload !== 'object' || isController) return;
    lastRealtimeMsgAt = Date.now();
    if (payload.monitor_data !== undefined) {
      lastMonitorSyncAt = Date.now();
    }
    rememberDbUpdatedIso(payload.updated_at);
    const prev = latestRawSnapshot;
    const rowLike = {
      current_view: payload.current_view ?? prev.view,
      show_data: payload.show_data ?? prev.showData,
      monitor_data: payload.monitor_data ?? prev.monitorData,
      round_control: payload.round_control ?? prev.roundControl,
      khoi_dong_state: payload.khoi_dong_state ?? prev.khoiDongState,
      vcnv_state: payload.vcnv_state ?? prev.vcnvState,
      tang_toc_state: payload.tang_toc_state ?? prev.tangTocState,
      ve_dich_state: payload.ve_dich_state ?? prev.veDichState,
      chp_state: payload.chp_state ?? prev.chpState,
      updated_at: payload.updated_at ?? new Date(getEngineNowMs()).toISOString(),
    };
    applyHydratedSnapshot(rowToSnapshot(rowLike, prev));
    if (payload.show_data_changed && supabaseClient) {
      void supabaseClient
        .from('olympia_rooms')
        .select('show_data,updated_at')
        .eq('room_id', roomChannelKey)
        .maybeSingle()
        .then(({ data }) => {
          if (destroyed || !data || !data.show_data) return;
          applyHydratedSnapshot(
            normalizeRoomSnapshot(
              {
                ...latestRawSnapshot,
                showData: data.show_data,
                updatedAt: Date.parse(data.updated_at) || getEngineNowMs(),
              },
              latestRawSnapshot,
            ),
          );
        });
    }
  }

  function buildSupabasePatch(prev, next) {
    const prevMs =
      typeof prev?.updatedAt === 'number' && Number.isFinite(prev.updatedAt) ? prev.updatedAt : 0;
    const nextMs = Math.max(getEngineNowMs(), prevMs + 1);
    const patch = { updated_at: new Date(nextMs).toISOString() };
    if (prev.view !== next.view) patch.current_view = next.view;
    if (prev.showData !== next.showData) patch.show_data = next.showData;
    if (prev.monitorData !== next.monitorData) patch.monitor_data = next.monitorData;
    if (prev.roundControl !== next.roundControl) patch.round_control = next.roundControl;
    if (prev.khoiDongState !== next.khoiDongState) patch.khoi_dong_state = next.khoiDongState;
    if (prev.vcnvState !== next.vcnvState) patch.vcnv_state = next.vcnvState;
    if (prev.tangTocState !== next.tangTocState) patch.tang_toc_state = next.tangTocState;
    if (prev.veDichState !== next.veDichState) patch.ve_dich_state = next.veDichState;
    if (prev.chpState !== next.chpState) patch.chp_state = next.chpState;
    return patch;
  }

  function buildBroadcastStateSync(patch) {
    const syncPayload = { updated_at: patch.updated_at };
    if ('current_view' in patch) syncPayload.current_view = patch.current_view;
    if ('monitor_data' in patch) syncPayload.monitor_data = patch.monitor_data;
    if ('round_control' in patch) syncPayload.round_control = patch.round_control;
    if ('khoi_dong_state' in patch) syncPayload.khoi_dong_state = patch.khoi_dong_state;
    if ('vcnv_state' in patch) syncPayload.vcnv_state = patch.vcnv_state;
    if ('tang_toc_state' in patch) syncPayload.tang_toc_state = patch.tang_toc_state;
    if ('ve_dich_state' in patch) syncPayload.ve_dich_state = patch.ve_dich_state;
    if ('chp_state' in patch) syncPayload.chp_state = patch.chp_state;
    if ('show_data' in patch) {
      try {
        const serialized = JSON.stringify(patch.show_data);
        if (serialized.length <= 90000) {
          syncPayload.show_data = patch.show_data;
        } else {
          syncPayload.show_data_changed = true;
        }
      } catch {
        syncPayload.show_data_changed = true;
      }
    }
    return syncPayload;
  }

  function sendSupabaseBroadcast(event, payload) {
    if (supabaseChannel && supabaseJoined) {
      void supabaseChannel.send({
        type: 'broadcast',
        event,
        payload,
      });
    } else if (supabaseClient) {
      pendingBroadcastQueue = [...pendingBroadcastQueue.slice(-15), { event, payload }];
    }
  }

  async function queueSupabaseMutation(reducer) {
    const sb = supabaseClient;
    if ((!sb && !staticBroadcastMode) || destroyed) return;

    const task = mutationChain.then(async () => {
      if (destroyed) return;
      const nowMs = getEngineNowMs();
      const prev = latestRawSnapshot;
      const next = reducer(prev, nowMs);
      if (next === prev) return;

      if (!sb && staticBroadcastMode) {
        applyHydratedSnapshot(next);
        channel?.postMessage({ type: 'snapshot:update', snapshot: next });
        return;
      }

      if (!sb) return;
      const patch = buildSupabasePatch(prev, next);
      if (Object.keys(patch).length <= 1) return;

      const updatedTs = Date.parse(patch.updated_at);
      const nextWithTs = Number.isFinite(updatedTs) ? { ...next, updatedAt: updatedTs } : next;
      rememberDbUpdatedIso(patch.updated_at);
      inFlightMutations += 1;
      applyHydratedSnapshot(nextWithTs);
      const syncPayload = buildBroadcastStateSync(patch);
      try {
        const { error } = await sb
          .from('olympia_rooms')
          .update(patch)
          .eq('room_id', roomChannelKey);
        if (error) {
          console.error('Supabase update failed:', error.message);
        } else {
          sendSupabaseBroadcast('state:sync', syncPayload);
          const lockedNow =
            (prev.roundControl?.answerUnlocked?.round2 && !next.roundControl?.answerUnlocked?.round2) ||
            (prev.roundControl?.answerUnlocked?.round3 && !next.roundControl?.answerUnlocked?.round3) ||
            (prev.roundControl?.answerUnlocked?.round4 && !next.roundControl?.answerUnlocked?.round4);
          const enteredAnswerReview =
            (next.view === 'vuot-chuong-ngai-vat' &&
              next.vcnvState?.subView === 'dap-an' &&
              prev.vcnvState?.subView !== 'dap-an') ||
            (next.view === 'tang-toc' &&
              next.tangTocState?.subView === 'dap-an' &&
              prev.tangTocState?.subView !== 'dap-an') ||
            (next.view === 've-dich' &&
              next.veDichState?.subView === 'dap-an' &&
              prev.veDichState?.subView !== 'dap-an');
          if (lockedNow || enteredAnswerReview) {
            scheduleFastReconcile(220);
          }
        }
      } finally {
        inFlightMutations = Math.max(0, inFlightMutations - 1);
      }
    });

    mutationChain = task.catch((err) => {
      console.error('Supabase mutation failed:', err);
    });

    await task;
  }

  function broadcastSupabaseAudio(command) {
    channel?.postMessage({ type: 'audio:command', command });
    if (canPlayAudio) handleAudioCommand(command);
    if (supabaseChannel && supabaseJoined) {
      void supabaseChannel.send({
        type: 'broadcast',
        event: 'audio:command',
        payload: { command },
      });
    } else if (supabaseClient) {
      pendingAudioQueue = [...pendingAudioQueue.slice(-15), command];
    }
  }

  function computePresenceCounts(rtChannel) {
    const counts = {};
    const stateMap = rtChannel.presenceState();
    for (const metas of Object.values(stateMap)) {
      if (!Array.isArray(metas)) continue;
      for (const meta of metas) {
        if (meta && typeof meta.screen === 'string' && meta.screen.trim()) {
          const s = meta.screen.trim();
          counts[s] = (counts[s] || 0) + 1;
        }
      }
    }
    return counts;
  }

  async function startSupabaseTransport(sb) {
    if (destroyed) return;
    supabaseClient = sb;

    if (activeRoomId && !isValidRoomId(activeRoomId)) {
      emitState({ roomError: 'not-found', connected: false });
      return;
    }

    const initialClockPromise = resolvedSupabaseConfig
      ? probeSupabaseServerClockOnce(resolvedSupabaseConfig).catch(() => false)
      : Promise.resolve(false);

    const playerIndex = getPlayerIndexFromScreen(screen);
    if (playerIndex !== null && roomChannelKey !== 'default') {
      const { data: authData, error: authError } = await sb.rpc('verify_player_auth', {
        p_room_id: roomChannelKey,
        p_player_index: playerIndex,
        p_pin: activeAuth ?? '',
      });
      if (destroyed) return;
      if (authError || !authData || typeof authData !== 'object') {
        emitState({ roomError: 'not-found', connected: false });
        return;
      }
      if (!authData.ok) {
        const errKind =
          authData.error === 'auth-required'
            ? 'auth-required'
            : authData.error === 'invalid-auth'
              ? 'invalid-auth'
              : 'not-found';
        emitState({ roomError: errKind, connected: false });
        return;
      }
    }

    let { data: rowData, error: rowError } = await sb
      .from('olympia_rooms')
      .select('*')
      .eq('room_id', roomChannelKey)
      .maybeSingle();

    if (destroyed) return;

    if (!rowData && !rowError && roomChannelKey === 'default') {
      const defaults = createEmptyRoomSnapshot();
      const { error: upsertErr } = await sb.from('olympia_rooms').upsert(
        {
          room_id: 'default',
          current_view: defaults.view,
          show_data: defaults.showData,
          monitor_data: defaults.monitorData,
          round_control: defaults.roundControl,
          khoi_dong_state: defaults.khoiDongState,
          vcnv_state: defaults.vcnvState,
          tang_toc_state: defaults.tangTocState,
          ve_dich_state: defaults.veDichState,
          chp_state: defaults.chpState,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'room_id', ignoreDuplicates: true },
      );
      if (upsertErr) {
        console.warn('Default room upsert warning:', upsertErr.message);
      }
      const retry = await sb
        .from('olympia_rooms')
        .select('*')
        .eq('room_id', 'default')
        .maybeSingle();
      rowData = retry.data;
      rowError = retry.error;
    }

    if (destroyed) return;
    if (rowError || !rowData) {
      emitState({ roomError: 'not-found', connected: false });
      return;
    }

    const rawPieces = rowData.vcnv_state?.pieces ?? null;
    const rawCells = rowData.ve_dich_state?.revealedBoardCells ?? null;
    const needsPieceSeed = isController && (!Array.isArray(rawPieces) || rawPieces.length !== VCNV_ROW_COUNT);
    const needsCellSeed =
      isController && (!Array.isArray(rawCells) || rawCells.length !== VE_DICH_BOARD_CELL_COUNT);

    await initialClockPromise;
    if (destroyed) return;
    if (resolvedSupabaseConfig) {
      void scheduleServerClockRecalibration(resolvedSupabaseConfig, false);
    }

    let snapshot = rowToSnapshot(rowData);
    if (isController) {
      const expired = applyExpiredTimers(snapshot, getEngineNowMs());
      snapshot = expired.next;
      if (expired.changed || needsPieceSeed || needsCellSeed) {
        const seedPatch = { updated_at: new Date(getEngineNowMs()).toISOString() };
        if (needsPieceSeed || expired.changed) seedPatch.vcnv_state = snapshot.vcnvState;
        if (needsCellSeed || expired.changed) seedPatch.ve_dich_state = snapshot.veDichState;
        if (expired.changed) {
          seedPatch.khoi_dong_state = snapshot.khoiDongState;
          seedPatch.tang_toc_state = snapshot.tangTocState;
          seedPatch.chp_state = snapshot.chpState;
          seedPatch.round_control = snapshot.roundControl;
        }
        void sb.from('olympia_rooms').update(seedPatch).eq('room_id', roomChannelKey);
      }
    }

    rememberDbUpdatedIso(rowData.updated_at);
    applyHydratedSnapshot(snapshot);

    async function reconcileSupabaseRow(includeShowData = false) {
      if (destroyed || !supabaseClient || inFlightMutations > 0) return;
      lastPollAt = Date.now();
      const cols = includeShowData
        ? '*'
        : 'current_view,monitor_data,round_control,khoi_dong_state,vcnv_state,tang_toc_state,ve_dich_state,chp_state,updated_at';
      const { data: latestRow, error: pollError } = await sb
        .from('olympia_rooms')
        .select(cols)
        .eq('room_id', roomChannelKey)
        .maybeSingle();
      if (destroyed || pollError || !latestRow || inFlightMutations > 0) return;
      const candidate = rowToSnapshot(latestRow, latestRawSnapshot);
      const changed = hasSnapshotDiff(candidate, latestRawSnapshot, includeShowData);
      if (!changed && latestRow.updated_at && knownDbUpdatedAtIsos.has(latestRow.updated_at)) {
        return;
      }
      rememberDbUpdatedIso(latestRow.updated_at);
      if (changed) {
        const monitorChanged =
          JSON.stringify(candidate.monitorData) !== JSON.stringify(latestRawSnapshot.monitorData);
        lastMonitorSyncAt = Date.now();
        applyHydratedSnapshot(candidate);
        if (isController && monitorChanged) {
          sendSupabaseBroadcast('monitor:sync', {
            monitor_data: candidate.monitorData,
            round_control: candidate.roundControl,
            ve_dich_state: candidate.veDichState,
            chp_state: candidate.chpState,
            updated_at: latestRow.updated_at || new Date().toISOString(),
          });
        }
      }
    }
    reconcileFn = reconcileSupabaseRow;

    const presenceKey = `${screen}-${Math.random().toString(36).slice(2, 10)}`;
    const rtChannel = sb.channel(`olympia-room:${roomChannelKey}`, {
      config: {
        presence: { key: presenceKey },
        broadcast: { ack: false, self: false },
      },
    });
    supabaseChannel = rtChannel;

    rtChannel
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'olympia_rooms',
          filter: `room_id=eq.${roomChannelKey}`,
        },
        (payload) => {
          if (destroyed || !payload.new) return;
          lastRealtimeMsgAt = Date.now();
          const candidate = rowToSnapshot(payload.new, latestRawSnapshot);
          const changed = hasSnapshotDiff(candidate, latestRawSnapshot, true);
          if (!changed && payload.new.updated_at && knownDbUpdatedAtIsos.has(payload.new.updated_at)) {
            return;
          }
          rememberDbUpdatedIso(payload.new.updated_at);
          lastMonitorSyncAt = Date.now();
          if (inFlightMutations > 0) {
            applyIncomingMonitorPatch({
              monitor_data: payload.new.monitor_data,
              round_control: payload.new.round_control,
              updated_at: payload.new.updated_at,
            });
            return;
          }
          if (changed) {
            applyHydratedSnapshot(candidate);
          }
        },
      )
      .on('broadcast', { event: 'state:sync' }, ({ payload }) => {
        if (destroyed) return;
        applyIncomingStateSync(payload);
      })
      .on('broadcast', { event: 'monitor:sync' }, ({ payload }) => {
        if (destroyed) return;
        applyIncomingMonitorPatch(payload);
      })
      .on('broadcast', { event: 'audio:command' }, ({ payload }) => {
        if (destroyed || !canPlayAudio || !payload || typeof payload !== 'object') return;
        if (payload.command && typeof payload.command === 'object') {
          handleAudioCommand(payload.command);
        }
      })
      .on('presence', { event: 'sync' }, () => {
        if (destroyed) return;
        emitState({ connectedScreens: computePresenceCounts(rtChannel) });
      })
      .subscribe(async (status) => {
        if (destroyed) return;
        if (status === 'SUBSCRIBED') {
          supabaseJoined = true;
          lastRealtimeMsgAt = Date.now();
          emitState({ connected: true });
          await rtChannel.track({ screen });
          if (pendingBroadcastQueue.length > 0) {
            const flushSync = [...pendingBroadcastQueue];
            pendingBroadcastQueue = [];
            for (const item of flushSync) {
              void rtChannel.send({
                type: 'broadcast',
                event: item.event,
                payload: item.payload,
              });
            }
          }
          if (pendingAudioQueue.length > 0) {
            const flush = [...pendingAudioQueue];
            pendingAudioQueue = [];
            for (const cmd of flush) {
              void rtChannel.send({
                type: 'broadcast',
                event: 'audio:command',
                payload: { command: cmd },
              });
            }
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          supabaseJoined = false;
          emitState({ connected: false });
        }
      });

    clearSupabasePollTimer();
    supabasePollTimer = window.setInterval(() => {
      if (destroyed || inFlightMutations > 0) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      const now = Date.now();
      const rc = latestRawSnapshot.roundControl;
      const anyRoundOpen = Boolean(
        rc?.answerUnlocked?.round2 ||
        rc?.answerUnlocked?.round3 ||
        rc?.answerUnlocked?.round4 ||
        rc?.buzzUnlocked?.round1 ||
        rc?.buzzUnlocked?.round2 ||
        rc?.buzzUnlocked?.round4 ||
        rc?.buzzUnlocked?.chp,
      );
      const inAnswerReview =
        (latestRawSnapshot.view === 'vuot-chuong-ngai-vat' &&
          latestRawSnapshot.vcnvState?.subView === 'dap-an') ||
        (latestRawSnapshot.view === 'tang-toc' &&
          latestRawSnapshot.tangTocState?.subView === 'dap-an') ||
        (latestRawSnapshot.view === 've-dich' &&
          latestRawSnapshot.veDichState?.subView === 'dap-an');
      const staleMs = !supabaseJoined ? 1200 : anyRoundOpen || inAnswerReview ? 1200 : 3500;
      if (
        (now - lastMonitorSyncAt >= staleMs || now - lastRealtimeMsgAt >= staleMs) &&
        now - lastPollAt >= staleMs
      ) {
        void reconcileSupabaseRow(!supabaseJoined);
      }
    }, 800);

    if (typeof document !== 'undefined') {
      visibilityHandler = () => {
        if (!document.hidden && !destroyed) {
          if (resolvedSupabaseConfig) {
            void scheduleServerClockRecalibration(resolvedSupabaseConfig, true);
          }
          void reconcileSupabaseRow(false);
        }
      };
      document.addEventListener('visibilitychange', visibilityHandler);
    }
  }

  function applyRemoteView(view, updatedAt) {
    if (!isValidViewId(view)) return;
    const ts = typeof updatedAt === 'number' ? updatedAt : Date.now();
    if (ts >= currentState.updatedAt || view !== currentState.view) {
      emitState({ view, updatedAt: ts });
    }
  }

  function applyRemoteShowData(nextData, updatedAt) {
    if (!nextData || typeof nextData !== 'object') return;
    emitState({
      showData: nextData,
      updatedAt: typeof updatedAt === 'number' ? updatedAt : Date.now(),
    });
  }

  function applyRemoteMonitorUpdate(nextMonitorData, nextRoundControl, updatedAt) {
    const patch = {
      updatedAt: typeof updatedAt === 'number' ? updatedAt : Date.now(),
    };
    if (nextMonitorData && typeof nextMonitorData === 'object') patch.monitorData = nextMonitorData;
    if (nextRoundControl && typeof nextRoundControl === 'object') patch.roundControl = nextRoundControl;
    emitState(patch);
  }

  function applyRemoteKhoiDong(nextKhoiDong, updatedAt) {
    if (!nextKhoiDong || typeof nextKhoiDong !== 'object') return;
    emitState({
      khoiDongState: nextKhoiDong,
      khoiDongSyncedAtPerf: performance.now(),
      updatedAt: typeof updatedAt === 'number' ? updatedAt : Date.now(),
    });
  }

  function applyRemoteVcnv(nextVcnv, updatedAt) {
    if (!nextVcnv || typeof nextVcnv !== 'object') return;
    emitState({
      vcnvState: nextVcnv,
      vcnvSyncedAtPerf: performance.now(),
      updatedAt: typeof updatedAt === 'number' ? updatedAt : Date.now(),
    });
  }

  function applyRemoteTangToc(nextTangToc, updatedAt) {
    if (!nextTangToc || typeof nextTangToc !== 'object') return;
    emitState({
      tangTocState: nextTangToc,
      tangTocSyncedAtPerf: performance.now(),
      updatedAt: typeof updatedAt === 'number' ? updatedAt : Date.now(),
    });
  }

  function applyRemoteVeDich(nextVeDich, updatedAt) {
    if (!nextVeDich || typeof nextVeDich !== 'object') return;
    emitState({
      veDichState: nextVeDich,
      veDichSyncedAtPerf: performance.now(),
      updatedAt: typeof updatedAt === 'number' ? updatedAt : Date.now(),
    });
  }

  function applyRemoteChp(nextChp, updatedAt) {
    if (!nextChp || typeof nextChp !== 'object') return;
    emitState({
      chpState: nextChp,
      chpSyncedAtPerf: performance.now(),
      updatedAt: typeof updatedAt === 'number' ? updatedAt : Date.now(),
    });
  }

  function buildRoomApiUrl(path, extraParams) {
    const params = new URLSearchParams();
    if (activeRoomId) params.set('roomid', activeRoomId);
    if (extraParams) {
      for (const [k, v] of Object.entries(extraParams)) {
        params.set(k, v);
      }
    }
    const qs = params.toString();
    return qs ? `${path}?${qs}` : path;
  }

  async function fetchInitialState() {
    try {
      const headers = {};
      if (activeAuth) headers['X-Player-Auth'] = activeAuth;
      const res = await fetch(buildRoomApiUrl('./api/state', { screen }), {
        cache: 'no-store',
        headers,
      });
      if (res.status === 404 || res.status === 400) {
        emitState({ roomError: 'not-found' });
        return;
      }
      if (res.status === 401 || res.status === 403) {
        emitState({ roomError: activeAuth ? 'invalid-auth' : 'auth-required' });
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      emitState({
        roomError: null,
        view: isValidViewId(data.view) ? data.view : currentState.view,
        showData: data.showData ?? currentState.showData,
        monitorData: data.monitorData ?? currentState.monitorData,
        roundControl: data.roundControl ?? currentState.roundControl,
        khoiDongState: data.khoiDongState ?? currentState.khoiDongState,
        khoiDongSyncedAtPerf: performance.now(),
        vcnvState: data.vcnvState ?? currentState.vcnvState,
        vcnvSyncedAtPerf: performance.now(),
        tangTocState: data.tangTocState ?? currentState.tangTocState,
        tangTocSyncedAtPerf: performance.now(),
        veDichState: data.veDichState ?? currentState.veDichState,
        veDichSyncedAtPerf: performance.now(),
        chpState: data.chpState ?? currentState.chpState,
        chpSyncedAtPerf: performance.now(),
        updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : Date.now(),
        connectedScreens: data.connectedScreens ?? currentState.connectedScreens,
      });
    } catch {
      // Best-effort initial fetch while WS connects
    }
  }

  function clearTimers() {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (heartbeatTimer !== null) {
      window.clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  function scheduleReconnect() {
    if (destroyed) return;
    clearTimers();
    const delay = Math.min(4000, 400 * Math.pow(1.5, reconnectAttempt));
    reconnectAttempt += 1;
    reconnectTimer = window.setTimeout(connectWs, delay);
  }

  function connectWs() {
    if (destroyed) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    try {
      ws = new WebSocket(wsUrl);
    } catch {
      emitState({ connected: false });
      scheduleReconnect();
      return;
    }

    ws.addEventListener('open', () => {
      reconnectAttempt = 0;
      emitState({ connected: true });
      ws?.send(
        JSON.stringify({
          type: 'client:register',
          screen,
          roomId: activeRoomId ?? '',
          auth: activeAuth ?? '',
        }),
      );

      heartbeatTimer = window.setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 20000);
    });

    ws.addEventListener('message', (event) => {
      let msg;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }

      if (msg.type === 'room:not-found') {
        emitState({ roomError: 'not-found' });
        return;
      }

      if (msg.type === 'auth:error') {
        emitState({ roomError: activeAuth ? 'invalid-auth' : 'auth-required' });
        return;
      }

      if (msg.type === 'state:init') {
        const screens =
          msg.connectedScreens && typeof msg.connectedScreens === 'object' ? msg.connectedScreens : {};
        emitState({
          roomError: null,
          view: isValidViewId(msg.view) ? msg.view : currentState.view,
          showData:
            msg.showData && typeof msg.showData === 'object' ? msg.showData : currentState.showData,
          monitorData:
            msg.monitorData && typeof msg.monitorData === 'object'
              ? msg.monitorData
              : currentState.monitorData,
          roundControl:
            msg.roundControl && typeof msg.roundControl === 'object'
              ? msg.roundControl
              : currentState.roundControl,
          khoiDongState:
            msg.khoiDongState && typeof msg.khoiDongState === 'object'
              ? msg.khoiDongState
              : currentState.khoiDongState,
          khoiDongSyncedAtPerf: performance.now(),
          vcnvState:
            msg.vcnvState && typeof msg.vcnvState === 'object'
              ? msg.vcnvState
              : currentState.vcnvState,
          vcnvSyncedAtPerf: performance.now(),
          tangTocState:
            msg.tangTocState && typeof msg.tangTocState === 'object'
              ? msg.tangTocState
              : currentState.tangTocState,
          tangTocSyncedAtPerf: performance.now(),
          veDichState:
            msg.veDichState && typeof msg.veDichState === 'object'
              ? msg.veDichState
              : currentState.veDichState,
          veDichSyncedAtPerf: performance.now(),
          chpState:
            msg.chpState && typeof msg.chpState === 'object' ? msg.chpState : currentState.chpState,
          chpSyncedAtPerf: performance.now(),
          updatedAt: typeof msg.updatedAt === 'number' ? msg.updatedAt : Date.now(),
          connectedScreens: screens,
        });
        return;
      }

      if (msg.type === 'view:changed') {
        applyRemoteView(msg.view, msg.updatedAt);
      } else if (msg.type === 'data:updated') {
        applyRemoteShowData(msg.showData, msg.updatedAt);
      } else if (msg.type === 'monitor:updated') {
        applyRemoteMonitorUpdate(msg.monitorData, msg.roundControl, msg.updatedAt);
      } else if (msg.type === 'khoiDong:updated') {
        applyRemoteKhoiDong(msg.khoiDongState, msg.updatedAt);
      } else if (msg.type === 'vcnv:updated') {
        applyRemoteVcnv(msg.vcnvState, msg.updatedAt);
      } else if (msg.type === 'tangToc:updated') {
        applyRemoteTangToc(msg.tangTocState, msg.updatedAt);
      } else if (msg.type === 'veDich:updated') {
        applyRemoteVeDich(msg.veDichState, msg.updatedAt);
      } else if (msg.type === 'chp:updated') {
        applyRemoteChp(msg.chpState, msg.updatedAt);
      } else if (msg.type === 'audio:command' && msg.command && typeof msg.command === 'object') {
        if (canPlayAudio) handleAudioCommand(msg.command);
      } else if (msg.type === 'audio:play' && typeof msg.src === 'string') {
        if (canPlayAudio) playAudioTrack(msg.src, typeof msg.playbackId === 'string' ? msg.playbackId : '');
      } else if (
        msg.type === 'presence:update' &&
        msg.connectedScreens &&
        typeof msg.connectedScreens === 'object'
      ) {
        emitState({ connectedScreens: msg.connectedScreens });
      }
    });

    ws.addEventListener('close', () => {
      emitState({ connected: false });
      clearTimers();
      scheduleReconnect();
    });

    ws.addEventListener('error', () => {
      ws?.close();
    });
  }

  if (channel) {
    channel.addEventListener('message', (event) => {
      const payload = event.data;
      if (payload?.type === 'snapshot:update' && payload.snapshot) {
        applyHydratedSnapshot(normalizeRoomSnapshot(payload.snapshot, latestRawSnapshot));
      } else if (payload?.type === 'monitor:sync') {
        applyIncomingMonitorPatch(payload);
      } else if (payload?.type === 'snapshot:request' && isController && staticBroadcastMode) {
        channel?.postMessage({ type: 'snapshot:update', snapshot: latestRawSnapshot });
      } else if (payload?.type === 'view:changed') {
        applyRemoteView(payload.view, payload.updatedAt);
      } else if (payload?.type === 'data:updated') {
        applyRemoteShowData(payload.showData, payload.updatedAt);
      } else if (payload?.type === 'monitor:updated') {
        applyRemoteMonitorUpdate(payload.monitorData, payload.roundControl, payload.updatedAt);
      } else if (payload?.type === 'audio:command' && payload.command && typeof payload.command === 'object' && canPlayAudio) {
        handleAudioCommand(payload.command);
      } else if (payload?.type === 'audio:play' && typeof payload.src === 'string' && canPlayAudio) {
        playAudioTrack(payload.src, typeof payload.playbackId === 'string' ? payload.playbackId : '');
      }
    });
  }

  async function initTransport() {
    const sb = await getSupabaseClientAsync();
    if (destroyed) return;
    if (sb) {
      await startSupabaseTransport(sb);
      return;
    }
    if (isStaticOnlyHost()) {
      staticBroadcastMode = true;
      emitState({ connected: true });
      if (!isController) channel?.postMessage({ type: 'snapshot:request' });
      return;
    }
    void fetchInitialState();
    connectWs();
  }

  void initTransport();

  function sendWs(payload) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }

  function nextPlaybackId() {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function sendAudioCommand(command) {
    if (useEngineMode()) {
      broadcastSupabaseAudio(command);
      return;
    }
    channel?.postMessage({ type: 'audio:command', command });
    if (sendWs({ type: 'audio:command', command })) return;
    void fetch(buildRoomApiUrl('./api/audio/command'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(command),
    }).catch(() => {});
  }

  return {
    async setView(view) {
      if (useEngineMode()) {
        if (!isController) return;
        await queueSupabaseMutation((prev, nowMs) => applyViewChange(prev, view, nowMs));
        return;
      }
      const now = Date.now();
      emitState({ view, updatedAt: now });
      channel?.postMessage({ type: 'view:changed', view, updatedAt: now });
      if (sendWs({ type: 'view:set', view })) return;
      await fetch(buildRoomApiUrl('./api/view'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ view, roomId: activeRoomId }),
      });
    },
    async updateShowData(patch) {
      if (useEngineMode()) {
        if (!isController) return;
        await queueSupabaseMutation((prev, nowMs) => applyShowDataPatch(prev, patch, nowMs));
        return;
      }
      const now = Date.now();
      const merged = { ...currentState.showData, ...patch };
      emitState({ showData: merged, updatedAt: now });
      channel?.postMessage({ type: 'data:updated', showData: merged, updatedAt: now });
      if (sendWs({ type: 'data:update', patch })) return;
      await fetch(buildRoomApiUrl('./api/show-data'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...patch, roomId: activeRoomId }),
      });
    },
    setRoundLock(kind, round, unlocked) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyRoundLock(p, kind, round, unlocked, n));
        return;
      }
      sendWs({ type: 'monitor:set-lock', kind, round, unlocked });
    },
    submitAnswer(round, playerIndex, answer) {
      const upperStr = String(answer ?? '').toUpperCase();
      const boundIdx = getPlayerIndexFromScreen(screen);
      const targetIndex = boundIdx !== null ? boundIdx : playerIndex;
      if (supabaseClient) {
        const sb = supabaseClient;
        const task = mutationChain.then(async () => {
          if (destroyed) return { ok: false, error: 'Đã ngắt kết nối.' };
          const startedAt = getEngineNowMs();
          const openedAt = latestRawSnapshot.roundControl?.answerOpenedAt?.[round];
          const clientTimeMs =
            typeof openedAt === 'number' && Number.isFinite(openedAt)
              ? Math.max(0, Math.round(startedAt - openedAt))
              : 0;

          inFlightMutations += 1;
          try {
            let rpcOk = false;
            let shouldFallbackDirect = false;
            const { data: rpcData, error: rpcError } = await sb.rpc('submit_player_answer', {
              p_room_id: roomChannelKey,
              p_player_index: targetIndex,
              p_pin: activeAuth ?? '',
              p_round: round,
              p_answer: upperStr,
            });

            if (rpcError) {
              shouldFallbackDirect = true;
            } else if (rpcData && typeof rpcData === 'object') {
              if (rpcData.ok === true) {
                rpcOk = true;
              } else if (rpcData.ok === false) {
                const errCode = String(rpcData.error || '');
                if (
                  roomChannelKey !== 'default' &&
                  (errCode === 'auth-required' || errCode === 'invalid-auth')
                ) {
                  const { data: authCheck, error: authErr } = await sb.rpc('verify_player_auth', {
                    p_room_id: roomChannelKey,
                    p_player_index: targetIndex,
                    p_pin: activeAuth ?? '',
                  });
                  if (
                    !authErr &&
                    authCheck &&
                    authCheck.ok === false &&
                    (authCheck.error === 'auth-required' || authCheck.error === 'invalid-auth')
                  ) {
                    emitState({ roomError: authCheck.error, connected: false });
                    return { ok: false, error: 'Xác thực thí sinh không hợp lệ.' };
                  }
                }
                shouldFallbackDirect = true;
              } else {
                shouldFallbackDirect = true;
              }
            } else {
              shouldFallbackDirect = true;
            }

            const { data: freshRow, error: fetchError } = await sb
              .from('olympia_rooms')
              .select(
                'current_view,show_data,monitor_data,round_control,khoi_dong_state,vcnv_state,tang_toc_state,ve_dich_state,chp_state,updated_at',
              )
              .eq('room_id', roomChannelKey)
              .maybeSingle();

            if (destroyed) return { ok: false, error: 'Đã ngắt kết nối.' };

            const baseSnap =
              !fetchError && freshRow
                ? rowToSnapshot(freshRow, latestRawSnapshot)
                : latestRawSnapshot;

            if (rpcOk && !fetchError && freshRow) {
              const stored = baseSnap.monitorData?.answers?.[round]?.find(
                (a) => a.playerIndex === targetIndex,
              );
              if (stored && stored.answer.trim() === upperStr.trim()) {
                rememberDbUpdatedIso(freshRow.updated_at);
                lastMonitorSyncAt = Date.now();
                applyHydratedSnapshot(baseSnap);
                const syncPayload = {
                  kind: 'answer',
                  round,
                  entry: stored,
                  monitor_data: baseSnap.monitorData,
                  round_control: baseSnap.roundControl,
                  updated_at: freshRow.updated_at || new Date().toISOString(),
                };
                sendSupabaseBroadcast('monitor:sync', syncPayload);
                channel?.postMessage({ type: 'monitor:sync', ...syncPayload });
                return { ok: true };
              }
              shouldFallbackDirect = true;
            }

            if (shouldFallbackDirect) {
              const fallbackNowMs = getEngineNowMs();
              const res = applyPlayerAnswer(baseSnap, round, targetIndex, upperStr, clientTimeMs, fallbackNowMs);
              if (!res.changed) {
                if (!fetchError && freshRow) applyHydratedSnapshot(baseSnap);
                return { ok: false, error: 'Chưa mở khóa đáp án hoặc không hợp lệ.' };
              }
              const prevDbMs = freshRow?.updated_at ? Date.parse(freshRow.updated_at) : 0;
              const monotonicMs = Math.max(
                fallbackNowMs,
                Number.isFinite(prevDbMs) ? prevDbMs + 1 : 0,
                (baseSnap.updatedAt || 0) + 1,
              );
              const updatedIso = new Date(monotonicMs).toISOString();
              const nextSnapshot = { ...res.next, updatedAt: monotonicMs };
              const patch = {
                monitor_data: nextSnapshot.monitorData,
                updated_at: updatedIso,
              };
              const { error: updErr } = await sb
                .from('olympia_rooms')
                .update(patch)
                .eq('room_id', roomChannelKey);
              if (!updErr) {
                rememberDbUpdatedIso(updatedIso);
                lastMonitorSyncAt = Date.now();
                applyHydratedSnapshot(nextSnapshot);
                const entry = nextSnapshot.monitorData.answers[round]?.find(
                  (a) => a.playerIndex === targetIndex,
                );
                const syncPayload = {
                  kind: 'answer',
                  round,
                  entry,
                  monitor_data: nextSnapshot.monitorData,
                  round_control: nextSnapshot.roundControl,
                  updated_at: updatedIso,
                };
                sendSupabaseBroadcast('monitor:sync', syncPayload);
                channel?.postMessage({ type: 'monitor:sync', ...syncPayload });
                return { ok: true };
              }
              console.error('Supabase answer update failed:', updErr.message);
              return { ok: false, error: 'Không thể lưu đáp án lên Supabase.' };
            }
            return { ok: false, error: 'Không thể gửi đáp án.' };
          } finally {
            inFlightMutations = Math.max(0, inFlightMutations - 1);
          }
        });
        mutationChain = task.catch((err) => {
          console.error('submitAnswer error:', err);
        });
        return task.catch(() => ({ ok: false, error: 'Lỗi kết nối khi gửi đáp án.' }));
      }
      if (staticBroadcastMode) {
        const task = mutationChain.then(() => {
          if (destroyed) return { ok: false, error: 'Đã ngắt kết nối.' };
          const res = applyPlayerAnswer(
            latestRawSnapshot,
            round,
            targetIndex,
            upperStr,
            undefined,
            Date.now(),
          );
          if (!res.changed) return { ok: false, error: 'Chưa mở khóa đáp án.' };
          applyHydratedSnapshot(res.next);
          const entry = res.next.monitorData.answers[round]?.find(
            (a) => a.playerIndex === targetIndex,
          );
          channel?.postMessage({
            type: 'monitor:sync',
            kind: 'answer',
            round,
            entry,
            round_control: res.next.roundControl,
            updated_at: new Date(res.next.updatedAt).toISOString(),
          });
          return { ok: true };
        });
        mutationChain = task.catch((err) => {
          console.error('static submitAnswer error:', err);
        });
        return task.catch(() => ({ ok: false, error: 'Lỗi gửi đáp án.' }));
      }
      const sent = sendWs({ type: 'monitor:answer', round, playerIndex, answer: upperStr });
      return Promise.resolve(sent ? { ok: true } : { ok: false, error: 'Mất kết nối máy chủ.' });
    },
    pressBuzz(round, playerIndex) {
      const boundIdx = getPlayerIndexFromScreen(screen);
      const targetIndex = boundIdx !== null ? boundIdx : playerIndex;
      if (supabaseClient) {
        const sb = supabaseClient;
        const task = mutationChain.then(async () => {
          if (destroyed) return { ok: false, error: 'Đã ngắt kết nối.' };
          const startedAt = getEngineNowMs();
          const openedAt = latestRawSnapshot.roundControl?.buzzOpenedAt?.[round];
          const clientTimeMs =
            typeof openedAt === 'number' && Number.isFinite(openedAt)
              ? Math.max(0, Math.round(startedAt - openedAt))
              : 0;

          inFlightMutations += 1;
          try {
            let rpcOk = false;
            let shouldFallbackDirect = false;
            const { data: rpcData, error: rpcError } = await sb.rpc('press_player_buzz', {
              p_room_id: roomChannelKey,
              p_player_index: targetIndex,
              p_pin: activeAuth ?? '',
              p_round: round,
            });

            if (rpcError) {
              shouldFallbackDirect = true;
            } else if (rpcData && typeof rpcData === 'object') {
              if (rpcData.ok === true) {
                rpcOk = true;
              } else if (rpcData.ok === false) {
                const errCode = String(rpcData.error || '');
                if (
                  roomChannelKey !== 'default' &&
                  (errCode === 'auth-required' || errCode === 'invalid-auth')
                ) {
                  const { data: authCheck, error: authErr } = await sb.rpc('verify_player_auth', {
                    p_room_id: roomChannelKey,
                    p_player_index: targetIndex,
                    p_pin: activeAuth ?? '',
                  });
                  if (
                    !authErr &&
                    authCheck &&
                    authCheck.ok === false &&
                    (authCheck.error === 'auth-required' || authCheck.error === 'invalid-auth')
                  ) {
                    emitState({ roomError: authCheck.error, connected: false });
                    return { ok: false, error: 'Xác thực thí sinh không hợp lệ.' };
                  }
                }
                shouldFallbackDirect = true;
              } else {
                shouldFallbackDirect = true;
              }
            } else {
              shouldFallbackDirect = true;
            }

            if (rpcOk && Array.isArray(rpcData?.audioCommands)) {
              for (const cmd of rpcData.audioCommands) {
                if (cmd && typeof cmd === 'object') broadcastSupabaseAudio(cmd);
              }
            }

            const { data: freshRow, error: fetchError } = await sb
              .from('olympia_rooms')
              .select(
                'current_view,show_data,monitor_data,round_control,khoi_dong_state,vcnv_state,tang_toc_state,ve_dich_state,chp_state,updated_at',
              )
              .eq('room_id', roomChannelKey)
              .maybeSingle();

            if (destroyed) return { ok: false, error: 'Đã ngắt kết nối.' };

            const baseSnap =
              !fetchError && freshRow
                ? rowToSnapshot(freshRow, latestRawSnapshot)
                : latestRawSnapshot;

            if (rpcOk && !fetchError && freshRow) {
              const stored = baseSnap.monitorData?.buzzes?.[round]?.find(
                (b) => b.playerIndex === targetIndex,
              );
              if (stored) {
                rememberDbUpdatedIso(freshRow.updated_at);
                lastMonitorSyncAt = Date.now();
                applyHydratedSnapshot(baseSnap);
                const syncPayload = {
                  kind: 'buzz',
                  round,
                  entry: stored,
                  monitor_data: baseSnap.monitorData,
                  round_control: baseSnap.roundControl,
                  ve_dich_state: baseSnap.veDichState,
                  chp_state: baseSnap.chpState,
                  updated_at: freshRow.updated_at || new Date().toISOString(),
                };
                sendSupabaseBroadcast('monitor:sync', syncPayload);
                channel?.postMessage({ type: 'monitor:sync', ...syncPayload });
                return { ok: true };
              }
              shouldFallbackDirect = true;
            }

            if (shouldFallbackDirect) {
              const fallbackNowMs = getEngineNowMs();
              const res = applyPlayerBuzz(baseSnap, round, targetIndex, clientTimeMs, fallbackNowMs);
              if (!res.changed) {
                if (!fetchError && freshRow) applyHydratedSnapshot(baseSnap);
                return { ok: false, error: 'Chuông đang khóa hoặc đã có thí sinh bấm.' };
              }
              const prevDbMs = freshRow?.updated_at ? Date.parse(freshRow.updated_at) : 0;
              const monotonicMs = Math.max(
                fallbackNowMs,
                Number.isFinite(prevDbMs) ? prevDbMs + 1 : 0,
                (baseSnap.updatedAt || 0) + 1,
              );
              const updatedIso = new Date(monotonicMs).toISOString();
              const nextSnapshot = { ...res.next, updatedAt: monotonicMs };
              const patch = {
                monitor_data: nextSnapshot.monitorData,
                round_control: nextSnapshot.roundControl,
                updated_at: updatedIso,
              };
              if (nextSnapshot.veDichState !== baseSnap.veDichState) {
                patch.ve_dich_state = nextSnapshot.veDichState;
              }
              if (nextSnapshot.chpState !== baseSnap.chpState) {
                patch.chp_state = nextSnapshot.chpState;
              }
              const { error: updErr } = await sb
                .from('olympia_rooms')
                .update(patch)
                .eq('room_id', roomChannelKey);
              if (!updErr) {
                rememberDbUpdatedIso(updatedIso);
                lastMonitorSyncAt = Date.now();
                applyHydratedSnapshot(nextSnapshot);
                const entry = nextSnapshot.monitorData.buzzes[round]?.find(
                  (b) => b.playerIndex === targetIndex,
                );
                const syncPayload = {
                  kind: 'buzz',
                  round,
                  entry,
                  monitor_data: nextSnapshot.monitorData,
                  round_control: nextSnapshot.roundControl,
                  ve_dich_state: nextSnapshot.veDichState,
                  chp_state: nextSnapshot.chpState,
                  updated_at: updatedIso,
                };
                sendSupabaseBroadcast('monitor:sync', syncPayload);
                channel?.postMessage({ type: 'monitor:sync', ...syncPayload });
                for (const cmd of res.audioCommands) {
                  broadcastSupabaseAudio(cmd);
                }
                return { ok: true };
              }
              console.error('Supabase buzz update failed:', updErr.message);
              return { ok: false, error: 'Không thể lưu chuông lên Supabase.' };
            }
            return { ok: false, error: 'Không thể bấm chuông.' };
          } finally {
            inFlightMutations = Math.max(0, inFlightMutations - 1);
          }
        });
        mutationChain = task.catch((err) => {
          console.error('pressBuzz error:', err);
        });
        return task.catch(() => ({ ok: false, error: 'Lỗi kết nối khi bấm chuông.' }));
      }
      if (staticBroadcastMode) {
        const task = mutationChain.then(() => {
          if (destroyed) return { ok: false, error: 'Đã ngắt kết nối.' };
          const res = applyPlayerBuzz(
            latestRawSnapshot,
            round,
            targetIndex,
            undefined,
            Date.now(),
          );
          if (!res.changed) return { ok: false, error: 'Chuông đang khóa.' };
          applyHydratedSnapshot(res.next);
          const entry = res.next.monitorData.buzzes[round]?.find(
            (b) => b.playerIndex === targetIndex,
          );
          channel?.postMessage({
            type: 'monitor:sync',
            kind: 'buzz',
            round,
            entry,
            round_control: res.next.roundControl,
            ve_dich_state: res.next.veDichState,
            chp_state: res.next.chpState,
            updated_at: new Date(res.next.updatedAt).toISOString(),
          });
          for (const cmd of res.audioCommands) {
            broadcastSupabaseAudio(cmd);
          }
          return { ok: true };
        });
        mutationChain = task.catch((err) => {
          console.error('static pressBuzz error:', err);
        });
        return task.catch(() => ({ ok: false, error: 'Lỗi bấm chuông.' }));
      }
      const sent = sendWs({ type: 'monitor:buzz', round, playerIndex });
      return Promise.resolve(sent ? { ok: true } : { ok: false, error: 'Mất kết nối máy chủ.' });
    },
    clearMonitor(target, round) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyClearMonitor(p, target, round, n));
        return;
      }
      sendWs({ type: 'monitor:clear', target, round });
    },
    selectKhoiDongTurn(turnType, playerIndex) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyKhoiDongSelectTurn(p, turnType, playerIndex, n));
        return;
      }
      sendWs({ type: 'khoiDong:select-turn', turnType, playerIndex });
    },
    controlKhoiDongTimer(action) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyKhoiDongTimer(p, action, n));
        return;
      }
      sendWs({ type: 'khoiDong:timer', action });
    },
    judgeKhoiDong(action, targetPlayerIndex) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyKhoiDongJudge(p, action, targetPlayerIndex, n));
        return;
      }
      sendWs({ type: 'khoiDong:judge', action, targetPlayerIndex });
    },
    toggleKhoiDongGraphics(visible) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyKhoiDongToggleGraphics(p, visible, n));
        return;
      }
      sendWs({ type: 'khoiDong:toggle-graphics', visible });
    },
    toggleKhoiDongQuestion(visible) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyKhoiDongToggleQuestion(p, visible, n));
        return;
      }
      sendWs({ type: 'khoiDong:toggle-question', visible });
    },
    animateKhoiDongGraphics() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyKhoiDongAnimateGraphics(p, n));
        return;
      }
      sendWs({ type: 'khoiDong:animate-graphics' });
    },
    controlKhoiDongBuzz(action) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyKhoiDongBuzz(p, action, n));
        return;
      }
      sendWs({ type: 'khoiDong:buzz', action });
    },
    setVcnvSubView(subView) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvSubView(p, subView, n));
        return;
      }
      sendWs({ type: 'vcnv:set-subview', subView });
    },
    toggleVcnvRows(visible) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvToggleRows(p, visible, n));
        return;
      }
      sendWs({ type: 'vcnv:toggle-rows', visible });
    },
    selectVcnvRow(rowIndex) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvSelectRow(p, rowIndex, n));
        return;
      }
      sendWs({ type: 'vcnv:select-row', rowIndex });
    },
    deselectVcnvRow() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvDeselectRow(p, n));
        return;
      }
      sendWs({ type: 'vcnv:deselect-row' });
    },
    judgeVcnvRow(action, rowIndex) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvJudgeRow(p, action, rowIndex, n));
        return;
      }
      sendWs({ type: 'vcnv:judge-row', action, rowIndex });
    },
    revealAllVcnvRows() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvRevealAllRows(p, n));
        return;
      }
      sendWs({ type: 'vcnv:reveal-all-rows' });
    },
    resetAllVcnvRows() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvResetAllRows(p, n));
        return;
      }
      sendWs({ type: 'vcnv:reset-all-rows' });
    },
    toggleVcnvQuestionGraphic(visible) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvToggleQuestionGraphic(p, visible, n));
        return;
      }
      sendWs({ type: 'vcnv:toggle-question-graphic', visible });
    },
    animateVcnvQuestion() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvAnimateQuestion(p, n));
        return;
      }
      sendWs({ type: 'vcnv:animate-question' });
    },
    toggleVcnvQuestion(visible) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvToggleQuestion(p, visible, n));
        return;
      }
      sendWs({ type: 'vcnv:toggle-question', visible });
    },
    startVcnv15s() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvStart15s(p, n));
        return;
      }
      sendWs({ type: 'vcnv:start-15s' });
    },
    startVcnvFinal15s() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvStartFinal15s(p, n));
        return;
      }
      sendWs({ type: 'vcnv:start-final-15s' });
    },
    closeVcnvQuestion() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvCloseQuestion(p, n));
        return;
      }
      sendWs({ type: 'vcnv:close-question' });
    },
    showVcnvAnswers() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvShowAnswers(p, n));
        return;
      }
      sendWs({ type: 'vcnv:show-answers' });
    },
    animateVcnvAnswers() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvAnimateAnswers(p, n));
        return;
      }
      sendWs({ type: 'vcnv:animate-answers' });
    },
    setVcnvLockedPlayers(lockedPlayers) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvLockedPlayers(p, lockedPlayers, n));
        return;
      }
      sendWs({ type: 'vcnv:set-locked-players', lockedPlayers });
    },
    setVcnvLockBuzzPlayer5(locked) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvLockBuzzPlayer5(p, locked, n));
        return;
      }
      sendWs({ type: 'vcnv:set-lock-buzz-p5', locked });
    },
    toggleVcnvPiece(pieceIndex) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvTogglePiece(p, pieceIndex, n));
        return;
      }
      sendWs({ type: 'vcnv:toggle-piece', pieceIndex });
    },
    setAllVcnvPieces(revealed) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvSetAllPieces(p, revealed, n));
        return;
      }
      sendWs({ type: 'vcnv:set-all-pieces', revealed });
    },
    randomizeVcnvPieces() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvRandomizePieces(p, n));
        return;
      }
      sendWs({ type: 'vcnv:randomize-pieces' });
    },
    controlVcnvBuzz(action) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVcnvBuzz(p, action, n));
        return;
      }
      sendWs({ type: 'vcnv:buzz', action });
    },
    setTangTocSubView(subView) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyTangTocSubView(p, subView, n));
        return;
      }
      sendWs({ type: 'tangToc:set-subview', subView });
    },
    selectTangTocQuestion(questionIndex) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyTangTocSelectQuestion(p, questionIndex, n));
        return;
      }
      sendWs({ type: 'tangToc:select-question', questionIndex });
    },
    setTangTocDuration(durationSec) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyTangTocSetDuration(p, durationSec, n));
        return;
      }
      sendWs({ type: 'tangToc:set-duration', durationSec });
    },
    toggleTangTocQuestionGraphic(visible) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyTangTocToggleQuestionGraphic(p, visible, n));
        return;
      }
      sendWs({ type: 'tangToc:toggle-question-graphic', visible });
    },
    animateTangTocQuestion() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyTangTocAnimateQuestion(p, n));
        return;
      }
      sendWs({ type: 'tangToc:animate-question' });
    },
    toggleTangTocQuestion(visible) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyTangTocToggleQuestion(p, visible, n));
        return;
      }
      sendWs({ type: 'tangToc:toggle-question', visible });
    },
    toggleTangTocMedia(visible) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyTangTocToggleMedia(p, visible, n));
        return;
      }
      sendWs({ type: 'tangToc:toggle-media', visible });
    },
    runTangTocMediaAndTimer() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyTangTocStartCountdown(p, true, n));
        return;
      }
      sendWs({ type: 'tangToc:run-media-and-timer' });
    },
    startTangTocTimer() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyTangTocStartCountdown(p, false, n));
        return;
      }
      sendWs({ type: 'tangToc:start-timer' });
    },
    closeTangTocQuestion() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyTangTocCloseQuestion(p, n));
        return;
      }
      sendWs({ type: 'tangToc:close-question' });
    },
    showTangTocAnswers() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyTangTocShowAnswers(p, n));
        return;
      }
      sendWs({ type: 'tangToc:show-answers' });
    },
    animateTangTocAnswers() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyTangTocAnimateAnswers(p, n));
        return;
      }
      sendWs({ type: 'tangToc:animate-answers' });
    },
    setVeDichSubView(subView) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichSubView(p, subView, n));
        return;
      }
      sendWs({ type: 'veDich:set-subview', subView });
    },
    setVeDichMode(mode) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichMode(p, mode, n));
        return;
      }
      sendWs({ type: 'veDich:set-mode', mode });
    },
    setVeDichBoardMusic(boardMusic) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichBoardMusic(p, boardMusic, n));
        return;
      }
      sendWs({ type: 'veDich:set-board-music', boardMusic });
    },
    setVeDichQuestionMusic(questionMusic) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichQuestionMusic(p, questionMusic, n));
        return;
      }
      sendWs({ type: 'veDich:set-question-music', questionMusic });
    },
    selectVeDichPlayer(playerIndex) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichSelectPlayer(p, playerIndex, n));
        return;
      }
      sendWs({ type: 'veDich:select-player', playerIndex });
    },
    selectVeDichBoardCell(cellIndex) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichSelectBoardCell(p, cellIndex, n));
        return;
      }
      sendWs({ type: 'veDich:select-board-cell', cellIndex });
    },
    resetVeDichBoard() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichResetBoard(p, n));
        return;
      }
      sendWs({ type: 'veDich:reset-board' });
    },
    toggleVeDichBoardGraphic(visible) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichToggleBoardGraphic(p, visible, n));
        return;
      }
      sendWs({ type: 'veDich:toggle-board-graphic', visible });
    },
    animateVeDichBoard() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichAnimateBoard(p, n));
        return;
      }
      sendWs({ type: 'veDich:animate-board' });
    },
    selectVeDichQuestion(questionIndex) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichSelectQuestion(p, questionIndex, n));
        return;
      }
      sendWs({ type: 'veDich:select-question', questionIndex });
    },
    toggleVeDichQuestionGraphic(visible) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichToggleQuestionGraphic(p, visible, n));
        return;
      }
      sendWs({ type: 'veDich:toggle-question-graphic', visible });
    },
    animateVeDichQuestion() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichAnimateQuestion(p, n));
        return;
      }
      sendWs({ type: 'veDich:animate-question' });
    },
    toggleVeDichQuestion(visible) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichToggleQuestion(p, visible, n));
        return;
      }
      sendWs({ type: 'veDich:toggle-question', visible });
    },
    toggleVeDichMedia(visible) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichToggleMedia(p, visible, n));
        return;
      }
      sendWs({ type: 'veDich:toggle-media', visible });
    },
    playVeDichMedia() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichPlayMedia(p, n));
        return;
      }
      sendWs({ type: 'veDich:play-media' });
    },
    startVeDichCountdown(durationSec, mode) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichStartCountdown(p, durationSec, mode, n));
        return;
      }
      sendWs({ type: 'veDich:start-countdown', durationSec, mode });
    },
    setVeDichClockDuration(durationSec) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichSetClockDuration(p, durationSec, n));
        return;
      }
      sendWs({ type: 'veDich:set-clock-duration', durationSec });
    },
    setVeDichLockedBuzzPlayers(lockedPlayers) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichLockedBuzzPlayers(p, lockedPlayers, n));
        return;
      }
      sendWs({ type: 'veDich:set-locked-buzz-players', lockedPlayers });
    },
    toggleVeDichStar(selected) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichToggleStar(p, selected, n));
        return;
      }
      sendWs({ type: 'veDich:toggle-star', selected });
    },
    closeVeDichQuestion() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichCloseQuestion(p, n));
        return;
      }
      sendWs({ type: 'veDich:close-question' });
    },
    showVeDichAnswers() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichShowAnswers(p, n));
        return;
      }
      sendWs({ type: 'veDich:show-answers' });
    },
    animateVeDichAnswers() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyVeDichAnimateAnswers(p, n));
        return;
      }
      sendWs({ type: 'veDich:animate-answers' });
    },
    toggleChpQuestionGraphic(visible) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyChpToggleQuestionGraphic(p, visible, n));
        return;
      }
      sendWs({ type: 'chp:toggle-question-graphic', visible });
    },
    toggleChpQuestion(visible) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyChpToggleQuestion(p, visible, n));
        return;
      }
      sendWs({ type: 'chp:toggle-question', visible });
    },
    setChpVisiblePlayers(visiblePlayers) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyChpVisiblePlayers(p, visiblePlayers, n));
        return;
      }
      sendWs({ type: 'chp:set-visible-players', visiblePlayers });
    },
    setChpLockedBuzzPlayers(lockedPlayers) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyChpLockedBuzzPlayers(p, lockedPlayers, n));
        return;
      }
      sendWs({ type: 'chp:set-locked-buzz-players', lockedPlayers });
    },
    controlChpTimer(action) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyChpControlTimer(p, action, n));
        return;
      }
      sendWs({ type: 'chp:timer', action });
    },
    closeChpQuestion() {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyChpCloseQuestion(p, n));
        return;
      }
      sendWs({ type: 'chp:close-question' });
    },
    nextChpQuestion(questionIndex) {
      if (useEngineMode()) {
        if (isController) void queueSupabaseMutation((p, n) => applyChpNextQuestion(p, questionIndex, n));
        return;
      }
      sendWs({ type: 'chp:next-question', questionIndex });
    },
    playAudio(src, playOptions) {
      sendAudioCommand({
        action: 'play',
        src,
        channel: playOptions?.channel ?? 'bgm',
        playbackId: nextPlaybackId(),
        startSec: playOptions?.startSec,
        endSec: playOptions?.endSec,
        loop: playOptions?.loop,
      });
    },
    pauseBgm() {
      sendAudioCommand({ action: 'pause-bgm', playbackId: nextPlaybackId() });
    },
    resumeBgm(fallbackSrc, fallbackStartSec) {
      sendAudioCommand({
        action: 'resume-bgm',
        playbackId: nextPlaybackId(),
        fallbackSrc,
        fallbackStartSec,
      });
    },
    stopAllAudio() {
      sendAudioCommand({ action: 'stop-all', playbackId: nextPlaybackId() });
    },
    destroy() {
      destroyed = true;
      clearTimers();
      clearSupabaseExpiryTimer();
      clearSupabasePollTimer();
      if (fastReconcileTimer !== null) {
        window.clearTimeout(fastReconcileTimer);
        fastReconcileTimer = null;
      }
      reconcileFn = null;
      if (supabaseClient && supabaseChannel) {
        void supabaseClient.removeChannel(supabaseChannel);
        supabaseChannel = null;
      }
      ws?.close();
      channel?.close();
    },
  };
}
