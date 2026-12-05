import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import {
  handleAudioCommand,
  initAudioUnlock,
  playAudioTrack,
} from './audio-player';
import { getSupabaseClientAsync, getSupabaseConfigSync } from './lib/supabase';
import type { SupabaseConfigMeta } from './lib/supabase';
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
} from './shared/room-engine';
import type { RoomSnapshot } from './shared/room-engine';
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
} from './shared/views';
import type {
  AnswerRoundKey,
  AudioChannel,
  AudioCommandPayload,
  BuzzRoundKey,
  ChpState,
  KhoiDongState,
  KhoiDongTurnType,
  MonitorData,
  RoomInfo,
  RoundControlState,
  ScreenId,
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
} from './shared/views';

export type RoomErrorKind = 'not-found' | 'auth-required' | 'invalid-auth' | null;

export interface SyncState {
  roomId: string | null;
  roomError: RoomErrorKind;
  view: ViewId;
  showData: ShowData;
  monitorData: MonitorData;
  roundControl: RoundControlState;
  khoiDongState: KhoiDongState;
  khoiDongSyncedAtPerf: number;
  vcnvState: VcnvState;
  vcnvSyncedAtPerf: number;
  tangTocState: TangTocState;
  tangTocSyncedAtPerf: number;
  veDichState: VeDichState;
  veDichSyncedAtPerf: number;
  chpState: ChpState;
  chpSyncedAtPerf: number;
  updatedAt: number;
  connectedScreens: Record<string, number>;
  connected: boolean;
}

export interface SyncClientOptions {
  screen: ScreenId;
  roomId?: string | null;
  auth?: string | null;
  onState: (state: SyncState) => void;
}

interface SupabaseRoomRow {
  room_id: string;
  current_view: string;
  show_data: unknown;
  monitor_data: unknown;
  round_control: unknown;
  khoi_dong_state: unknown;
  vcnv_state: unknown;
  tang_toc_state: unknown;
  ve_dich_state: unknown;
  chp_state: unknown;
  updated_at: string;
}

export function getUrlRoomParams(): {
  roomId: string | null;
  auth: string | null;
} {
  if (typeof window === 'undefined') {
    return { roomId: null, auth: null };
  }
  const params = new URLSearchParams(window.location.search);
  const rawRoomId = params.get('roomid')?.trim() ?? '';
  const rawAuth = params.get('auth')?.trim() ?? '';
  return {
    roomId: rawRoomId || null,
    auth: rawAuth || null,
  };
}

function isStaticBrowserHost(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.location.protocol === 'file:') return true;
  const host = window.location.hostname.toLowerCase();
  return (
    host.endsWith('.github.io') ||
    host.endsWith('.pages.dev') ||
    host.endsWith('.netlify.app')
  );
}

function randomDigitsInt(min: number, max: number): number {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return min + (arr[0] % (max - min));
}

const serverClockState = {
  calibrated: false,
  minOff: -Infinity,
  maxOff: Infinity,
  perfOffset: 0,
  wallOffset: 0,
  lastSyncPerf: 0,
};
let clockSyncInFlight: Promise<void> | null = null;

async function probeSupabaseServerClockOnce(cfg: SupabaseConfigMeta): Promise<boolean> {
  if (!cfg.url || !cfg.anonKey || typeof fetch !== 'function') {
    return false;
  }
  const probeUrl = `${cfg.url.replace(/\/+$/, '')}/rest/v1/olympia_rooms?select=room_id&limit=1`;
  const p0 = performance.now();
  const w0 = Date.now();
  let res: Response;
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

function scheduleServerClockRecalibration(
  cfg: SupabaseConfigMeta | null,
  forceReset = false,
): Promise<void> {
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

function getServerNowMs(): number {
  if (!serverClockState.calibrated) {
    return Date.now();
  }
  const perfNow = performance.now();
  const wallNow = Date.now();
  const fromPerf = perfNow + serverClockState.perfOffset;
  const fromWall = wallNow + serverClockState.wallOffset;
  if (Math.abs(fromWall - fromPerf) > 1500) {
    const cfg = getSupabaseConfigSync();
    if (cfg) {
      void scheduleServerClockRecalibration(cfg, true);
    }
    return Math.round(fromWall);
  }
  if (perfNow - serverClockState.lastSyncPerf > 60000) {
    const cfg = getSupabaseConfigSync();
    if (cfg) {
      void scheduleServerClockRecalibration(cfg, false);
    }
  }
  return Math.round(fromPerf);
}

export async function createRoomOnServer(): Promise<RoomInfo> {
  const supabase = await getSupabaseClientAsync();
  if (supabase) {
    const { data, error } = await supabase.rpc('create_olympia_room');
    if (error || !data || typeof data !== 'object') {
      throw new Error('Không thể tạo phòng mới trên Supabase.');
    }
    const payload = data as {
      roomId?: unknown;
      playerPasswords?: unknown;
    };
    if (
      !isValidRoomId(payload.roomId) ||
      !Array.isArray(payload.playerPasswords) ||
      payload.playerPasswords.length !== 5 ||
      !payload.playerPasswords.every((pin) => isValidPlayerAuth(String(pin)))
    ) {
      throw new Error('Dữ liệu phòng trả về từ Supabase không hợp lệ.');
    }
    return {
      roomId: payload.roomId,
      playerPasswords: [
        String(payload.playerPasswords[0]),
        String(payload.playerPasswords[1]),
        String(payload.playerPasswords[2]),
        String(payload.playerPasswords[3]),
        String(payload.playerPasswords[4]),
      ],
    };
  }

  if (isStaticBrowserHost()) {
    return {
      roomId: String(randomDigitsInt(100000, 1000000)),
      playerPasswords: [
        String(randomDigitsInt(1000, 10000)),
        String(randomDigitsInt(1000, 10000)),
        String(randomDigitsInt(1000, 10000)),
        String(randomDigitsInt(1000, 10000)),
        String(randomDigitsInt(1000, 10000)),
      ],
    };
  }

  const res = await fetch('./api/rooms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    throw new Error('Không thể tạo phòng mới.');
  }
  const data = (await res.json()) as {
    roomId?: unknown;
    playerPasswords?: unknown;
  };
  if (
    !isValidRoomId(data.roomId) ||
    !Array.isArray(data.playerPasswords) ||
    data.playerPasswords.length !== 5
  ) {
    throw new Error('Dữ liệu phòng trả về không hợp lệ.');
  }
  return {
    roomId: data.roomId,
    playerPasswords: [
      String(data.playerPasswords[0]),
      String(data.playerPasswords[1]),
      String(data.playerPasswords[2]),
      String(data.playerPasswords[3]),
      String(data.playerPasswords[4]),
    ],
  };
}

export interface SyncClient {
  setView: (view: ViewId) => Promise<void>;
  updateShowData: (patch: Partial<ShowData>) => Promise<void>;
  setRoundLock: (
    kind: 'answer' | 'buzz',
    round: AnswerRoundKey | BuzzRoundKey,
    unlocked: boolean,
  ) => void;
  submitAnswer: (
    round: AnswerRoundKey,
    playerIndex: number,
    answer: string,
  ) => void;
  pressBuzz: (round: BuzzRoundKey, playerIndex: number) => void;
  clearMonitor: (target: 'buzz' | 'answer' | 'all', round?: string) => void;
  selectKhoiDongTurn: (turnType: KhoiDongTurnType, playerIndex?: number) => void;
  controlKhoiDongTimer: (action: 'start' | 'pause' | 'reset') => void;
  judgeKhoiDong: (
    action: 'correct' | 'wrong' | 'skip',
    targetPlayerIndex?: number,
  ) => void;
  toggleKhoiDongGraphics: (visible?: boolean) => void;
  toggleKhoiDongQuestion: (visible?: boolean) => void;
  animateKhoiDongGraphics: () => void;
  controlKhoiDongBuzz: (action: 'open' | 'reset-open' | 'reset-lock') => void;
  setVcnvSubView: (subView: VcnvSubView) => void;
  toggleVcnvRows: (visible?: boolean) => void;
  selectVcnvRow: (rowIndex: number) => void;
  deselectVcnvRow: () => void;
  judgeVcnvRow: (action: 'correct' | 'wrong', rowIndex?: number) => void;
  revealAllVcnvRows: () => void;
  resetAllVcnvRows: () => void;
  toggleVcnvQuestionGraphic: (visible?: boolean) => void;
  animateVcnvQuestion: () => void;
  toggleVcnvQuestion: (visible?: boolean) => void;
  startVcnv15s: () => void;
  startVcnvFinal15s: () => void;
  closeVcnvQuestion: () => void;
  showVcnvAnswers: () => void;
  animateVcnvAnswers: () => void;
  setVcnvLockedPlayers: (lockedPlayers: boolean[]) => void;
  setVcnvLockBuzzPlayer5: (locked: boolean) => void;
  toggleVcnvPiece: (pieceIndex: number) => void;
  setAllVcnvPieces: (revealed: boolean) => void;
  randomizeVcnvPieces: () => void;
  controlVcnvBuzz: (
    action: 'open' | 'lock' | 'reset-open' | 'reset-lock',
  ) => void;
  setTangTocSubView: (subView: TangTocSubView) => void;
  selectTangTocQuestion: (questionIndex: number) => void;
  setTangTocDuration: (durationSec: TangTocDurationSec) => void;
  toggleTangTocQuestionGraphic: (visible?: boolean) => void;
  animateTangTocQuestion: () => void;
  toggleTangTocQuestion: (visible?: boolean) => void;
  toggleTangTocMedia: (visible?: boolean) => void;
  runTangTocMediaAndTimer: () => void;
  startTangTocTimer: () => void;
  closeTangTocQuestion: () => void;
  showTangTocAnswers: () => void;
  animateTangTocAnswers: () => void;
  setVeDichSubView: (subView: VeDichSubView) => void;
  setVeDichMode: (mode: VeDichMode) => void;
  setVeDichBoardMusic: (boardMusic: VeDichBoardMusic) => void;
  setVeDichQuestionMusic: (questionMusic: VeDichQuestionMusic) => void;
  selectVeDichPlayer: (playerIndex: number) => void;
  selectVeDichBoardCell: (cellIndex: number) => void;
  resetVeDichBoard: () => void;
  toggleVeDichBoardGraphic: (visible?: boolean) => void;
  animateVeDichBoard: () => void;
  selectVeDichQuestion: (questionIndex: number) => void;
  toggleVeDichQuestionGraphic: (visible?: boolean) => void;
  animateVeDichQuestion: () => void;
  toggleVeDichQuestion: (visible?: boolean) => void;
  toggleVeDichMedia: (visible?: boolean) => void;
  playVeDichMedia: () => void;
  startVeDichCountdown: (
    durationSec: 5 | 10 | 15 | 20 | 30,
    mode: 'think' | 'answer' | 'buzz',
  ) => void;
  setVeDichClockDuration: (durationSec: VeDichClockDurationSec) => void;
  setVeDichLockedBuzzPlayers: (lockedPlayers: boolean[]) => void;
  toggleVeDichStar: (selected?: boolean) => void;
  closeVeDichQuestion: () => void;
  showVeDichAnswers: () => void;
  animateVeDichAnswers: () => void;
  toggleChpQuestionGraphic: (visible?: boolean) => void;
  toggleChpQuestion: (visible?: boolean) => void;
  setChpVisiblePlayers: (visiblePlayers: boolean[]) => void;
  setChpLockedBuzzPlayers: (lockedPlayers: boolean[]) => void;
  controlChpTimer: (action: 'start15s' | 'pause' | 'resume') => void;
  closeChpQuestion: () => void;
  nextChpQuestion: (questionIndex?: number) => void;
  playAudio: (
    src: string,
    options?: {
      channel?: AudioChannel;
      startSec?: number;
      endSec?: number;
      loop?: boolean;
    },
  ) => void;
  pauseBgm: () => void;
  resumeBgm: (fallbackSrc?: string, fallbackStartSec?: number) => void;
  stopAllAudio: () => void;
  destroy: () => void;
}

export function createSyncClient(options: SyncClientOptions): SyncClient {
  const { screen, onState } = options;
  const activeRoomId = options.roomId?.trim() || null;
  const activeAuth = options.auth?.trim() || null;
  const roomChannelKey = activeRoomId ?? 'default';
  const isController = screen === 'Controller';

  const canPlayAudio = shouldScreenPlayAudio(screen);
  if (canPlayAudio) {
    initAudioUnlock();
  }

  let currentState: SyncState = {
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

  let ws: WebSocket | null = null;
  let reconnectTimer: number | null = null;
  let heartbeatTimer: number | null = null;
  let supabaseClient: SupabaseClient | null = null;
  let staticBroadcastMode = false;
  let supabaseChannel: RealtimeChannel | null = null;
  let supabaseJoined = false;
  let supabaseExpiryTimer: number | null = null;
  let visibilityHandler: (() => void) | null = null;
  let pendingAudioQueue: AudioCommandPayload[] = [];
  let inFlightMutations = 0;
  let mutationChain: Promise<void> = Promise.resolve();
  let latestRawSnapshot: RoomSnapshot = createEmptyRoomSnapshot();
  let destroyed = false;
  let reconnectAttempt = 0;

  function useEngineMode(): boolean {
    return Boolean(supabaseClient || staticBroadcastMode);
  }

  function getEngineNowMs(): number {
    if (supabaseClient && getSupabaseConfigSync()) {
      return getServerNowMs();
    }
    return Date.now();
  }

  const channel =
    typeof BroadcastChannel !== 'undefined'
      ? new BroadcastChannel(`olympia-show-view-sync:${roomChannelKey}`)
      : null;

  function emitState(patch: Partial<SyncState>): void {
    currentState = { ...currentState, ...patch };
    onState(currentState);
  }

  function rowToSnapshot(
    row: SupabaseRoomRow,
    fallback?: RoomSnapshot,
  ): RoomSnapshot {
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

  function clearSupabaseExpiryTimer(): void {
    if (supabaseExpiryTimer !== null) {
      window.clearTimeout(supabaseExpiryTimer);
      supabaseExpiryTimer = null;
    }
  }

  function scheduleSupabaseExpiry(snapshot: RoomSnapshot): void {
    clearSupabaseExpiryTimer();
    if (!isController || !useEngineMode() || destroyed) return;

    const candidates: number[] = [];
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
      void queueSupabaseMutation((prev, nowMs) => {
        const res = applyExpiredTimers(prev, nowMs);
        return res.next;
      });
    }, delayMs);
  }

  function applyHydratedSnapshot(snapshot: RoomSnapshot): void {
    latestRawSnapshot = snapshot;
    const nowMs = getEngineNowMs();
    const live = hydrateLiveSnapshot(snapshot, nowMs);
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

  function buildSupabasePatch(
    prev: RoomSnapshot,
    next: RoomSnapshot,
  ): Record<string, unknown> {
    const prevMs =
      typeof prev.updatedAt === 'number' && Number.isFinite(prev.updatedAt) ? prev.updatedAt : 0;
    const nextMs = Math.max(getEngineNowMs(), prevMs + 1);
    const patch: Record<string, unknown> = {
      updated_at: new Date(nextMs).toISOString(),
    };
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

  async function queueSupabaseMutation(
    reducer: (prev: RoomSnapshot, nowMs: number) => RoomSnapshot,
  ): Promise<void> {
    const sb = supabaseClient;
    if ((!sb && !staticBroadcastMode) || destroyed) return;

    mutationChain = mutationChain.then(async () => {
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

      inFlightMutations += 1;
      applyHydratedSnapshot(next);
      try {
        const { error } = await sb
          .from('olympia_rooms')
          .update(patch)
          .eq('room_id', roomChannelKey);
        if (error) {
          console.error('Supabase update failed:', error.message);
        }
      } finally {
        inFlightMutations = Math.max(0, inFlightMutations - 1);
      }
    });

    await mutationChain;
  }

  function broadcastSupabaseAudio(command: AudioCommandPayload): void {
    channel?.postMessage({ type: 'audio:command', command });
    if (canPlayAudio) {
      handleAudioCommand(command);
    }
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

  function computePresenceCounts(
    rtChannel: RealtimeChannel,
  ): Record<string, number> {
    const counts: Record<string, number> = {};
    const stateMap = rtChannel.presenceState<{ screen?: unknown }>();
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

  async function startSupabaseTransport(sb: SupabaseClient): Promise<void> {
    if (destroyed) return;
    supabaseClient = sb;

    if (activeRoomId && !isValidRoomId(activeRoomId)) {
      emitState({ roomError: 'not-found', connected: false });
      return;
    }

    const sbConfig = getSupabaseConfigSync();
    const initialClockPromise = sbConfig
      ? probeSupabaseServerClockOnce(sbConfig).catch(() => false)
      : Promise.resolve(false);

    const playerIndex = getPlayerIndexFromScreen(screen);
    if (playerIndex !== null && roomChannelKey !== 'default') {
      const { data: authData, error: authError } = await sb.rpc(
        'verify_player_auth',
        {
          p_room_id: roomChannelKey,
          p_player_index: playerIndex,
          p_pin: activeAuth ?? '',
        },
      );
      if (destroyed) return;
      if (authError || !authData || typeof authData !== 'object') {
        emitState({ roomError: 'not-found', connected: false });
        return;
      }
      const res = authData as { ok?: unknown; error?: unknown };
      if (!res.ok) {
        const errKind =
          res.error === 'auth-required'
            ? 'auth-required'
            : res.error === 'invalid-auth'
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
      await sb.from('olympia_rooms').upsert(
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
        },
        { onConflict: 'room_id' },
      );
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

    const typedRow = rowData as SupabaseRoomRow;
    const rawPieces =
      typedRow.vcnv_state && typeof typedRow.vcnv_state === 'object'
        ? (typedRow.vcnv_state as { pieces?: unknown }).pieces
        : null;
    const rawCells =
      typedRow.ve_dich_state && typeof typedRow.ve_dich_state === 'object'
        ? (typedRow.ve_dich_state as { revealedBoardCells?: unknown })
            .revealedBoardCells
        : null;

    const needsPieceSeed =
      isController &&
      (!Array.isArray(rawPieces) || rawPieces.length !== VCNV_ROW_COUNT);
    const needsCellSeed =
      isController &&
      (!Array.isArray(rawCells) ||
        rawCells.length !== VE_DICH_BOARD_CELL_COUNT);

    await initialClockPromise;
    if (destroyed) return;
    if (sbConfig) {
      void scheduleServerClockRecalibration(sbConfig, false);
    }

    let snapshot = rowToSnapshot(typedRow);
    if (isController) {
      const expired = applyExpiredTimers(snapshot, getEngineNowMs());
      snapshot = expired.next;
      if (expired.changed || needsPieceSeed || needsCellSeed) {
        const seedPatch: Record<string, unknown> = {
          updated_at: new Date(getEngineNowMs()).toISOString(),
        };
        if (needsPieceSeed || expired.changed) {
          seedPatch.vcnv_state = snapshot.vcnvState;
        }
        if (needsCellSeed || expired.changed) {
          seedPatch.ve_dich_state = snapshot.veDichState;
        }
        if (expired.changed) {
          seedPatch.khoi_dong_state = snapshot.khoiDongState;
          seedPatch.tang_toc_state = snapshot.tangTocState;
          seedPatch.chp_state = snapshot.chpState;
          seedPatch.round_control = snapshot.roundControl;
        }
        void sb.from('olympia_rooms').update(seedPatch).eq('room_id', roomChannelKey);
      }
    }

    applyHydratedSnapshot(snapshot);

    if (typeof document !== 'undefined') {
      visibilityHandler = () => {
        if (!document.hidden && !destroyed) {
          const cfg = getSupabaseConfigSync();
          if (cfg) {
            void scheduleServerClockRecalibration(cfg, true);
          }
        }
      };
      document.addEventListener('visibilitychange', visibilityHandler);
    }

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
          if (destroyed || !payload.new || inFlightMutations > 0) return;
          const nextSnapshot = rowToSnapshot(
            payload.new as SupabaseRoomRow,
            latestRawSnapshot,
          );
          applyHydratedSnapshot(nextSnapshot);
        },
      )
      .on('broadcast', { event: 'audio:command' }, ({ payload }) => {
        if (destroyed || !canPlayAudio || !payload || typeof payload !== 'object') {
          return;
        }
        const maybeCmd = (payload as { command?: unknown }).command;
        if (maybeCmd && typeof maybeCmd === 'object') {
          handleAudioCommand(maybeCmd as AudioCommandPayload);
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
          emitState({ connected: true });
          await rtChannel.track({ screen });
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
        } else if (
          status === 'CHANNEL_ERROR' ||
          status === 'TIMED_OUT' ||
          status === 'CLOSED'
        ) {
          supabaseJoined = false;
          emitState({ connected: false });
        }
      });
  }

  function applyRemoteView(view: unknown, updatedAt?: unknown): void {
    if (!isValidViewId(view)) return;
    const ts = typeof updatedAt === 'number' ? updatedAt : Date.now();
    if (ts >= currentState.updatedAt || view !== currentState.view) {
      emitState({ view, updatedAt: ts });
    }
  }

  function applyRemoteShowData(nextData: unknown, updatedAt?: unknown): void {
    if (!nextData || typeof nextData !== 'object') return;
    const ts = typeof updatedAt === 'number' ? updatedAt : Date.now();
    emitState({
      showData: nextData as ShowData,
      updatedAt: ts,
    });
  }

  function applyRemoteMonitorUpdate(
    nextMonitorData: unknown,
    nextRoundControl: unknown,
    updatedAt?: unknown,
  ): void {
    const patch: Partial<SyncState> = {
      updatedAt: typeof updatedAt === 'number' ? updatedAt : Date.now(),
    };
    if (nextMonitorData && typeof nextMonitorData === 'object') {
      patch.monitorData = nextMonitorData as MonitorData;
    }
    if (nextRoundControl && typeof nextRoundControl === 'object') {
      patch.roundControl = nextRoundControl as RoundControlState;
    }
    emitState(patch);
  }

  function applyRemoteKhoiDong(
    nextKhoiDong: unknown,
    updatedAt?: unknown,
  ): void {
    if (!nextKhoiDong || typeof nextKhoiDong !== 'object') return;
    emitState({
      khoiDongState: nextKhoiDong as KhoiDongState,
      khoiDongSyncedAtPerf: performance.now(),
      updatedAt: typeof updatedAt === 'number' ? updatedAt : Date.now(),
    });
  }

  function applyRemoteVcnv(nextVcnv: unknown, updatedAt?: unknown): void {
    if (!nextVcnv || typeof nextVcnv !== 'object') return;
    emitState({
      vcnvState: nextVcnv as VcnvState,
      vcnvSyncedAtPerf: performance.now(),
      updatedAt: typeof updatedAt === 'number' ? updatedAt : Date.now(),
    });
  }

  function applyRemoteTangToc(nextTangToc: unknown, updatedAt?: unknown): void {
    if (!nextTangToc || typeof nextTangToc !== 'object') return;
    emitState({
      tangTocState: nextTangToc as TangTocState,
      tangTocSyncedAtPerf: performance.now(),
      updatedAt: typeof updatedAt === 'number' ? updatedAt : Date.now(),
    });
  }

  function applyRemoteVeDich(nextVeDich: unknown, updatedAt?: unknown): void {
    if (!nextVeDich || typeof nextVeDich !== 'object') return;
    emitState({
      veDichState: nextVeDich as VeDichState,
      veDichSyncedAtPerf: performance.now(),
      updatedAt: typeof updatedAt === 'number' ? updatedAt : Date.now(),
    });
  }

  function applyRemoteChp(nextChp: unknown, updatedAt?: unknown): void {
    if (!nextChp || typeof nextChp !== 'object') return;
    emitState({
      chpState: nextChp as ChpState,
      chpSyncedAtPerf: performance.now(),
      updatedAt: typeof updatedAt === 'number' ? updatedAt : Date.now(),
    });
  }

  function buildRoomApiUrl(path: string, extraParams?: Record<string, string>): string {
    const params = new URLSearchParams();
    if (activeRoomId) {
      params.set('roomid', activeRoomId);
    }
    if (extraParams) {
      for (const [k, v] of Object.entries(extraParams)) {
        params.set(k, v);
      }
    }
    const qs = params.toString();
    return qs ? `${path}?${qs}` : path;
  }

  async function fetchInitialState(): Promise<void> {
    try {
      const headers: Record<string, string> = {};
      if (activeAuth) {
        headers['X-Player-Auth'] = activeAuth;
      }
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
      const data = (await res.json()) as {
        view?: unknown;
        showData?: ShowData;
        monitorData?: MonitorData;
        roundControl?: RoundControlState;
        khoiDongState?: KhoiDongState;
        vcnvState?: VcnvState;
        tangTocState?: TangTocState;
        veDichState?: VeDichState;
        chpState?: ChpState;
        updatedAt?: unknown;
        connectedScreens?: Record<string, number>;
      };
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
      // Initial HTTP fallback is best-effort while WebSocket connects
    }
  }

  function clearTimers(): void {
    if (reconnectTimer !== null) {
      window.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (heartbeatTimer !== null) {
      window.clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  function scheduleReconnect(): void {
    if (destroyed) return;
    clearTimers();
    const delay = Math.min(4000, 400 * Math.pow(1.5, reconnectAttempt));
    reconnectAttempt += 1;
    reconnectTimer = window.setTimeout(connectWs, delay);
  }

  function connectWs(): void {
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
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data)) as Record<string, unknown>;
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
          msg.connectedScreens && typeof msg.connectedScreens === 'object'
            ? (msg.connectedScreens as Record<string, number>)
            : {};
        emitState({
          roomError: null,
          view: isValidViewId(msg.view) ? msg.view : currentState.view,
          showData:
            msg.showData && typeof msg.showData === 'object'
              ? (msg.showData as ShowData)
              : currentState.showData,
          monitorData:
            msg.monitorData && typeof msg.monitorData === 'object'
              ? (msg.monitorData as MonitorData)
              : currentState.monitorData,
          roundControl:
            msg.roundControl && typeof msg.roundControl === 'object'
              ? (msg.roundControl as RoundControlState)
              : currentState.roundControl,
          khoiDongState:
            msg.khoiDongState && typeof msg.khoiDongState === 'object'
              ? (msg.khoiDongState as KhoiDongState)
              : currentState.khoiDongState,
          khoiDongSyncedAtPerf: performance.now(),
          vcnvState:
            msg.vcnvState && typeof msg.vcnvState === 'object'
              ? (msg.vcnvState as VcnvState)
              : currentState.vcnvState,
          vcnvSyncedAtPerf: performance.now(),
          tangTocState:
            msg.tangTocState && typeof msg.tangTocState === 'object'
              ? (msg.tangTocState as TangTocState)
              : currentState.tangTocState,
          tangTocSyncedAtPerf: performance.now(),
          veDichState:
            msg.veDichState && typeof msg.veDichState === 'object'
              ? (msg.veDichState as VeDichState)
              : currentState.veDichState,
          veDichSyncedAtPerf: performance.now(),
          chpState:
            msg.chpState && typeof msg.chpState === 'object'
              ? (msg.chpState as ChpState)
              : currentState.chpState,
          chpSyncedAtPerf: performance.now(),
          updatedAt: typeof msg.updatedAt === 'number' ? msg.updatedAt : Date.now(),
          connectedScreens: screens,
        });
        return;
      }

      if (msg.type === 'view:changed') {
        applyRemoteView(msg.view, msg.updatedAt);
        return;
      }

      if (msg.type === 'data:updated') {
        applyRemoteShowData(msg.showData, msg.updatedAt);
        return;
      }

      if (msg.type === 'monitor:updated') {
        applyRemoteMonitorUpdate(
          msg.monitorData,
          msg.roundControl,
          msg.updatedAt,
        );
        return;
      }

      if (msg.type === 'khoiDong:updated') {
        applyRemoteKhoiDong(msg.khoiDongState, msg.updatedAt);
        return;
      }

      if (msg.type === 'vcnv:updated') {
        applyRemoteVcnv(msg.vcnvState, msg.updatedAt);
        return;
      }

      if (msg.type === 'tangToc:updated') {
        applyRemoteTangToc(msg.tangTocState, msg.updatedAt);
        return;
      }

      if (msg.type === 'veDich:updated') {
        applyRemoteVeDich(msg.veDichState, msg.updatedAt);
        return;
      }

      if (msg.type === 'chp:updated') {
        applyRemoteChp(msg.chpState, msg.updatedAt);
        return;
      }

      if (
        msg.type === 'audio:command' &&
        msg.command &&
        typeof msg.command === 'object'
      ) {
        if (canPlayAudio) {
          handleAudioCommand(msg.command as AudioCommandPayload);
        }
        return;
      }

      if (msg.type === 'audio:play' && typeof msg.src === 'string') {
        if (canPlayAudio) {
          const playbackId =
            typeof msg.playbackId === 'string' ? msg.playbackId : '';
          playAudioTrack(msg.src, playbackId);
        }
        return;
      }

      if (
        msg.type === 'presence:update' &&
        msg.connectedScreens &&
        typeof msg.connectedScreens === 'object'
      ) {
        emitState({
          connectedScreens: msg.connectedScreens as Record<string, number>,
        });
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
      const payload = event.data as {
        type?: string;
        view?: unknown;
        showData?: unknown;
        monitorData?: unknown;
        roundControl?: unknown;
        updatedAt?: unknown;
        src?: unknown;
        playbackId?: unknown;
        command?: unknown;
      };
      if (payload?.type === 'snapshot:update' && (payload as { snapshot?: unknown }).snapshot) {
        const incoming = normalizeRoomSnapshot(
          (payload as { snapshot: Record<string, unknown> }).snapshot,
          latestRawSnapshot,
        );
        applyHydratedSnapshot(incoming);
      } else if (payload?.type === 'snapshot:request' && isController && staticBroadcastMode) {
        channel?.postMessage({ type: 'snapshot:update', snapshot: latestRawSnapshot });
      } else if (payload?.type === 'view:changed') {
        applyRemoteView(payload.view, payload.updatedAt);
      } else if (payload?.type === 'data:updated') {
        applyRemoteShowData(payload.showData, payload.updatedAt);
      } else if (payload?.type === 'monitor:updated') {
        applyRemoteMonitorUpdate(
          payload.monitorData,
          payload.roundControl,
          payload.updatedAt,
        );
      } else if (
        payload?.type === 'audio:command' &&
        payload.command &&
        typeof payload.command === 'object' &&
        canPlayAudio
      ) {
        handleAudioCommand(payload.command as AudioCommandPayload);
      } else if (
        payload?.type === 'audio:play' &&
        typeof payload.src === 'string' &&
        canPlayAudio
      ) {
        const playbackId =
          typeof payload.playbackId === 'string' ? payload.playbackId : '';
        playAudioTrack(payload.src, playbackId);
      }
    });
  }

  async function initTransport(): Promise<void> {
    const sb = await getSupabaseClientAsync();
    if (destroyed) return;
    if (sb) {
      await startSupabaseTransport(sb);
      return;
    }
    if (isStaticBrowserHost()) {
      staticBroadcastMode = true;
      emitState({ connected: true });
      if (!isController) {
        channel?.postMessage({ type: 'snapshot:request' });
      }
      return;
    }
    void fetchInitialState();
    connectWs();
  }

  void initTransport();

  async function setView(view: ViewId): Promise<void> {
    if (useEngineMode()) {
      if (!isController) return;
      await queueSupabaseMutation((prev, nowMs) => applyViewChange(prev, view, nowMs));
      return;
    }

    const now = Date.now();
    emitState({ view, updatedAt: now });
    channel?.postMessage({ type: 'view:changed', view, updatedAt: now });

    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'view:set', view }));
      return;
    }

    await fetch(buildRoomApiUrl('./api/view'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ view, roomId: activeRoomId }),
    });
  }

  async function updateShowData(patch: Partial<ShowData>): Promise<void> {
    if (useEngineMode()) {
      if (!isController) return;
      await queueSupabaseMutation((prev, nowMs) => applyShowDataPatch(prev, patch, nowMs));
      return;
    }

    const now = Date.now();
    const merged: ShowData = {
      ...currentState.showData,
      ...patch,
    };
    emitState({ showData: merged, updatedAt: now });
    channel?.postMessage({ type: 'data:updated', showData: merged, updatedAt: now });

    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'data:update', patch }));
      return;
    }

    await fetch(buildRoomApiUrl('./api/show-data'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...patch, roomId: activeRoomId }),
    });
  }

  function setRoundLock(
    kind: 'answer' | 'buzz',
    round: AnswerRoundKey | BuzzRoundKey,
    unlocked: boolean,
  ): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyRoundLock(prev, kind, round, unlocked, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'monitor:set-lock', kind, round, unlocked }));
    }
  }

  function submitAnswer(
    round: AnswerRoundKey,
    playerIndex: number,
    answer: string,
  ): void {
    const upperStr = (typeof answer === 'string' ? answer : String(answer ?? '')).toUpperCase();
    if (supabaseClient) {
      const boundPlayerIdx = getPlayerIndexFromScreen(screen);
      const targetIndex = boundPlayerIdx !== null ? boundPlayerIdx : playerIndex;
      void supabaseClient.rpc('submit_player_answer', {
        p_room_id: roomChannelKey,
        p_player_index: targetIndex,
        p_pin: activeAuth ?? '',
        p_round: round,
        p_answer: upperStr,
      });
      return;
    }
    if (staticBroadcastMode) {
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'monitor:answer',
          round,
          playerIndex,
          answer: upperStr,
        }),
      );
    }
  }

  function pressBuzz(round: BuzzRoundKey, playerIndex: number): void {
    if (supabaseClient) {
      const sb = supabaseClient;
      const boundPlayerIdx = getPlayerIndexFromScreen(screen);
      const targetIndex = boundPlayerIdx !== null ? boundPlayerIdx : playerIndex;
      void sb
        .rpc('press_player_buzz', {
          p_room_id: roomChannelKey,
          p_player_index: targetIndex,
          p_pin: activeAuth ?? '',
          p_round: round,
        })
        .then(({ data }) => {
          if (!data || typeof data !== 'object') return;
          const result = data as { ok?: unknown; audioCommands?: unknown };
          if (!result.ok || !Array.isArray(result.audioCommands)) return;
          for (const rawCmd of result.audioCommands) {
            if (rawCmd && typeof rawCmd === 'object') {
              broadcastSupabaseAudio(rawCmd as AudioCommandPayload);
            }
          }
        });
      return;
    }
    if (staticBroadcastMode) {
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'monitor:buzz',
          round,
          playerIndex,
        }),
      );
    }
  }

  function clearMonitor(target: 'buzz' | 'answer' | 'all', round?: string): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyClearMonitor(prev, target, round, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'monitor:clear', target, round }));
    }
  }

  function selectKhoiDongTurn(
    turnType: KhoiDongTurnType,
    playerIndex?: number,
  ): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyKhoiDongSelectTurn(prev, turnType, playerIndex, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'khoiDong:select-turn',
          turnType,
          playerIndex,
        }),
      );
    }
  }

  function controlKhoiDongTimer(action: 'start' | 'pause' | 'reset'): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyKhoiDongTimer(prev, action, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'khoiDong:timer', action }));
    }
  }

  function judgeKhoiDong(
    action: 'correct' | 'wrong' | 'skip',
    targetPlayerIndex?: number,
  ): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyKhoiDongJudge(prev, action, targetPlayerIndex, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'khoiDong:judge',
          action,
          targetPlayerIndex,
        }),
      );
    }
  }

  function toggleKhoiDongGraphics(visible?: boolean): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyKhoiDongToggleGraphics(prev, visible, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'khoiDong:toggle-graphics', visible }));
    }
  }

  function toggleKhoiDongQuestion(visible?: boolean): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyKhoiDongToggleQuestion(prev, visible, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'khoiDong:toggle-question', visible }));
    }
  }

  function animateKhoiDongGraphics(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyKhoiDongAnimateGraphics(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'khoiDong:animate-graphics' }));
    }
  }

  function controlKhoiDongBuzz(
    action: 'open' | 'reset-open' | 'reset-lock',
  ): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyKhoiDongBuzz(prev, action, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'khoiDong:buzz', action }));
    }
  }

  function setVcnvSubView(subView: VcnvSubView): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvSubView(prev, subView, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:set-subview', subView }));
    }
  }

  function toggleVcnvRows(visible?: boolean): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvToggleRows(prev, visible, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:toggle-rows', visible }));
    }
  }

  function selectVcnvRow(rowIndex: number): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvSelectRow(prev, rowIndex, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:select-row', rowIndex }));
    }
  }

  function deselectVcnvRow(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvDeselectRow(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:deselect-row' }));
    }
  }

  function judgeVcnvRow(action: 'correct' | 'wrong', rowIndex?: number): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvJudgeRow(prev, action, rowIndex, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:judge-row', action, rowIndex }));
    }
  }

  function revealAllVcnvRows(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvRevealAllRows(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:reveal-all-rows' }));
    }
  }

  function resetAllVcnvRows(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvResetAllRows(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:reset-all-rows' }));
    }
  }

  function toggleVcnvQuestionGraphic(visible?: boolean): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvToggleQuestionGraphic(prev, visible, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({ type: 'vcnv:toggle-question-graphic', visible }),
      );
    }
  }

  function animateVcnvQuestion(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvAnimateQuestion(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:animate-question' }));
    }
  }

  function toggleVcnvQuestion(visible?: boolean): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvToggleQuestion(prev, visible, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:toggle-question', visible }));
    }
  }

  function startVcnv15s(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvStart15s(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:start-15s' }));
    }
  }

  function startVcnvFinal15s(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvStartFinal15s(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:start-final-15s' }));
    }
  }

  function closeVcnvQuestion(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvCloseQuestion(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:close-question' }));
    }
  }

  function showVcnvAnswers(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvShowAnswers(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:show-answers' }));
    }
  }

  function animateVcnvAnswers(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvAnimateAnswers(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:animate-answers' }));
    }
  }

  function setVcnvLockedPlayers(lockedPlayers: boolean[]): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvLockedPlayers(prev, lockedPlayers, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({ type: 'vcnv:set-locked-players', lockedPlayers }),
      );
    }
  }

  function setVcnvLockBuzzPlayer5(locked: boolean): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvLockBuzzPlayer5(prev, locked, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:set-lock-buzz-p5', locked }));
    }
  }

  function toggleVcnvPiece(pieceIndex: number): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvTogglePiece(prev, pieceIndex, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:toggle-piece', pieceIndex }));
    }
  }

  function setAllVcnvPieces(revealed: boolean): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvSetAllPieces(prev, revealed, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:set-all-pieces', revealed }));
    }
  }

  function randomizeVcnvPieces(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvRandomizePieces(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:randomize-pieces' }));
    }
  }

  function controlVcnvBuzz(
    action: 'open' | 'lock' | 'reset-open' | 'reset-lock',
  ): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVcnvBuzz(prev, action, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'vcnv:buzz', action }));
    }
  }

  function setTangTocSubView(subView: TangTocSubView): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyTangTocSubView(prev, subView, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'tangToc:set-subview', subView }));
    }
  }

  function selectTangTocQuestion(questionIndex: number): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyTangTocSelectQuestion(prev, questionIndex, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({ type: 'tangToc:select-question', questionIndex }),
      );
    }
  }

  function setTangTocDuration(durationSec: TangTocDurationSec): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyTangTocSetDuration(prev, durationSec, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'tangToc:set-duration', durationSec }));
    }
  }

  function toggleTangTocQuestionGraphic(visible?: boolean): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyTangTocToggleQuestionGraphic(prev, visible, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({ type: 'tangToc:toggle-question-graphic', visible }),
      );
    }
  }

  function animateTangTocQuestion(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyTangTocAnimateQuestion(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'tangToc:animate-question' }));
    }
  }

  function toggleTangTocQuestion(visible?: boolean): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyTangTocToggleQuestion(prev, visible, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'tangToc:toggle-question', visible }));
    }
  }

  function toggleTangTocMedia(visible?: boolean): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyTangTocToggleMedia(prev, visible, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'tangToc:toggle-media', visible }));
    }
  }

  function runTangTocMediaAndTimer(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyTangTocStartCountdown(prev, true, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'tangToc:run-media-and-timer' }));
    }
  }

  function startTangTocTimer(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyTangTocStartCountdown(prev, false, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'tangToc:start-timer' }));
    }
  }

  function closeTangTocQuestion(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyTangTocCloseQuestion(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'tangToc:close-question' }));
    }
  }

  function showTangTocAnswers(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyTangTocShowAnswers(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'tangToc:show-answers' }));
    }
  }

  function animateTangTocAnswers(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyTangTocAnimateAnswers(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'tangToc:animate-answers' }));
    }
  }

  function setVeDichSubView(subView: VeDichSubView): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichSubView(prev, subView, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'veDich:set-subview', subView }));
    }
  }

  function setVeDichMode(mode: VeDichMode): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichMode(prev, mode, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'veDich:set-mode', mode }));
    }
  }

  function setVeDichBoardMusic(boardMusic: VeDichBoardMusic): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichBoardMusic(prev, boardMusic, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'veDich:set-board-music', boardMusic }));
    }
  }

  function setVeDichQuestionMusic(questionMusic: VeDichQuestionMusic): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichQuestionMusic(prev, questionMusic, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({ type: 'veDich:set-question-music', questionMusic }),
      );
    }
  }

  function selectVeDichPlayer(playerIndex: number): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichSelectPlayer(prev, playerIndex, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'veDich:select-player', playerIndex }));
    }
  }

  function selectVeDichBoardCell(cellIndex: number): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichSelectBoardCell(prev, cellIndex, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'veDich:select-board-cell', cellIndex }));
    }
  }

  function resetVeDichBoard(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichResetBoard(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'veDich:reset-board' }));
    }
  }

  function toggleVeDichBoardGraphic(visible?: boolean): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichToggleBoardGraphic(prev, visible, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({ type: 'veDich:toggle-board-graphic', visible }),
      );
    }
  }

  function animateVeDichBoard(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichAnimateBoard(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'veDich:animate-board' }));
    }
  }

  function selectVeDichQuestion(questionIndex: number): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichSelectQuestion(prev, questionIndex, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({ type: 'veDich:select-question', questionIndex }),
      );
    }
  }

  function toggleVeDichQuestionGraphic(visible?: boolean): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichToggleQuestionGraphic(prev, visible, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({ type: 'veDich:toggle-question-graphic', visible }),
      );
    }
  }

  function animateVeDichQuestion(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichAnimateQuestion(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'veDich:animate-question' }));
    }
  }

  function toggleVeDichQuestion(visible?: boolean): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichToggleQuestion(prev, visible, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'veDich:toggle-question', visible }));
    }
  }

  function toggleVeDichMedia(visible?: boolean): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichToggleMedia(prev, visible, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'veDich:toggle-media', visible }));
    }
  }

  function playVeDichMedia(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichPlayMedia(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'veDich:play-media' }));
    }
  }

  function startVeDichCountdown(
    durationSec: 5 | 10 | 15 | 20 | 30,
    mode: 'think' | 'answer' | 'buzz',
  ): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichStartCountdown(prev, durationSec, mode, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({ type: 'veDich:start-countdown', durationSec, mode }),
      );
    }
  }

  function setVeDichClockDuration(durationSec: VeDichClockDurationSec): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichSetClockDuration(prev, durationSec, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({ type: 'veDich:set-clock-duration', durationSec }),
      );
    }
  }

  function setVeDichLockedBuzzPlayers(lockedPlayers: boolean[]): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichLockedBuzzPlayers(prev, lockedPlayers, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'veDich:set-locked-buzz-players',
          lockedPlayers,
        }),
      );
    }
  }

  function toggleVeDichStar(selected?: boolean): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichToggleStar(prev, selected, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'veDich:toggle-star', selected }));
    }
  }

  function closeVeDichQuestion(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichCloseQuestion(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'veDich:close-question' }));
    }
  }

  function showVeDichAnswers(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichShowAnswers(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'veDich:show-answers' }));
    }
  }

  function animateVeDichAnswers(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyVeDichAnimateAnswers(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'veDich:animate-answers' }));
    }
  }

  function toggleChpQuestionGraphic(visible?: boolean): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyChpToggleQuestionGraphic(prev, visible, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({ type: 'chp:toggle-question-graphic', visible }),
      );
    }
  }

  function toggleChpQuestion(visible?: boolean): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyChpToggleQuestion(prev, visible, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'chp:toggle-question', visible }));
    }
  }

  function setChpVisiblePlayers(visiblePlayers: boolean[]): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyChpVisiblePlayers(prev, visiblePlayers, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({ type: 'chp:set-visible-players', visiblePlayers }),
      );
    }
  }

  function setChpLockedBuzzPlayers(lockedPlayers: boolean[]): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyChpLockedBuzzPlayers(prev, lockedPlayers, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(
        JSON.stringify({
          type: 'chp:set-locked-buzz-players',
          lockedPlayers,
        }),
      );
    }
  }

  function controlChpTimer(action: 'start15s' | 'pause' | 'resume'): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyChpControlTimer(prev, action, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'chp:timer', action }));
    }
  }

  function closeChpQuestion(): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyChpCloseQuestion(prev, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'chp:close-question' }));
    }
  }

  function nextChpQuestion(questionIndex?: number): void {
    if (useEngineMode()) {
      if (!isController) return;
      void queueSupabaseMutation((prev, nowMs) =>
        applyChpNextQuestion(prev, questionIndex, nowMs),
      );
      return;
    }
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'chp:next-question', questionIndex }));
    }
  }

  function sendAudioCommand(command: AudioCommandPayload): void {
    if (useEngineMode()) {
      broadcastSupabaseAudio(command);
      return;
    }

    channel?.postMessage({ type: 'audio:command', command });

    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'audio:command', command }));
      return;
    }

    void fetch(buildRoomApiUrl('./api/audio/command'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(command),
    }).catch(() => {});
  }

  function nextPlaybackId(): string {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  }

  function playAudio(
    src: string,
    playOptions?: {
      channel?: AudioChannel;
      startSec?: number;
      endSec?: number;
      loop?: boolean;
    },
  ): void {
    sendAudioCommand({
      action: 'play',
      src,
      channel: playOptions?.channel ?? 'bgm',
      playbackId: nextPlaybackId(),
      startSec: playOptions?.startSec,
      endSec: playOptions?.endSec,
      loop: playOptions?.loop,
    });
  }

  function pauseBgm(): void {
    sendAudioCommand({
      action: 'pause-bgm',
      playbackId: nextPlaybackId(),
    });
  }

  function resumeBgm(fallbackSrc?: string, fallbackStartSec?: number): void {
    sendAudioCommand({
      action: 'resume-bgm',
      playbackId: nextPlaybackId(),
      fallbackSrc,
      fallbackStartSec,
    });
  }

  function stopAllAudio(): void {
    sendAudioCommand({
      action: 'stop-all',
      playbackId: nextPlaybackId(),
    });
  }

  function destroy(): void {
    destroyed = true;
    clearTimers();
    clearSupabaseExpiryTimer();
    if (visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', visibilityHandler);
      visibilityHandler = null;
    }
    if (supabaseClient && supabaseChannel) {
      void supabaseClient.removeChannel(supabaseChannel);
      supabaseChannel = null;
    }
    ws?.close();
    channel?.close();
  }

  return {
    setView,
    updateShowData,
    setRoundLock,
    submitAnswer,
    pressBuzz,
    clearMonitor,
    selectKhoiDongTurn,
    controlKhoiDongTimer,
    judgeKhoiDong,
    toggleKhoiDongGraphics,
    toggleKhoiDongQuestion,
    animateKhoiDongGraphics,
    controlKhoiDongBuzz,
    setVcnvSubView,
    toggleVcnvRows,
    selectVcnvRow,
    deselectVcnvRow,
    judgeVcnvRow,
    revealAllVcnvRows,
    resetAllVcnvRows,
    toggleVcnvQuestionGraphic,
    animateVcnvQuestion,
    toggleVcnvQuestion,
    startVcnv15s,
    startVcnvFinal15s,
    closeVcnvQuestion,
    showVcnvAnswers,
    animateVcnvAnswers,
    setVcnvLockedPlayers,
    setVcnvLockBuzzPlayer5,
    toggleVcnvPiece,
    setAllVcnvPieces,
    randomizeVcnvPieces,
    controlVcnvBuzz,
    setTangTocSubView,
    selectTangTocQuestion,
    setTangTocDuration,
    toggleTangTocQuestionGraphic,
    animateTangTocQuestion,
    toggleTangTocQuestion,
    toggleTangTocMedia,
    runTangTocMediaAndTimer,
    startTangTocTimer,
    closeTangTocQuestion,
    showTangTocAnswers,
    animateTangTocAnswers,
    setVeDichSubView,
    setVeDichMode,
    setVeDichBoardMusic,
    setVeDichQuestionMusic,
    selectVeDichPlayer,
    selectVeDichBoardCell,
    resetVeDichBoard,
    toggleVeDichBoardGraphic,
    animateVeDichBoard,
    selectVeDichQuestion,
    toggleVeDichQuestionGraphic,
    animateVeDichQuestion,
    toggleVeDichQuestion,
    toggleVeDichMedia,
    playVeDichMedia,
    startVeDichCountdown,
    setVeDichClockDuration,
    setVeDichLockedBuzzPlayers,
    toggleVeDichStar,
    closeVeDichQuestion,
    showVeDichAnswers,
    animateVeDichAnswers,
    toggleChpQuestionGraphic,
    toggleChpQuestion,
    setChpVisiblePlayers,
    setChpLockedBuzzPlayers,
    controlChpTimer,
    closeChpQuestion,
    nextChpQuestion,
    playAudio,
    pauseBgm,
    resumeBgm,
    stopAllAudio,
    destroy,
  };
}
