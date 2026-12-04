import crypto from 'node:crypto';
import fs from 'node:fs';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
const HTML_ENTRY_FILES = new Set<string>([
  'index.html',
  'Controller.html',
  'Host.html',
  'Monitor.html',
  'Viewer.html',
  'Player1.html',
  'Player2.html',
  'Player3.html',
  'Player4.html',
  'Player5.html',
]);

const VIEWS = [
  { id: 'trong', label: 'Trống' },
  { id: 'danh-sach-nguoi-choi', label: 'Danh sách người chơi' },
  { id: 'khoi-dong', label: 'Khởi động' },
  { id: 'vuot-chuong-ngai-vat', label: 'Vượt chướng ngại vật' },
  { id: 'tang-toc', label: 'Tăng tốc' },
  { id: 've-dich', label: 'Về đích' },
  { id: 'cau-hoi-phu', label: 'Câu hỏi phụ' },
  { id: 'bang-diem', label: 'Bảng điểm' },
] as const;

type ViewId = (typeof VIEWS)[number]['id'];
const DEFAULT_VIEW: ViewId = 'trong';
const VIEW_ID_SET = new Set<string>(VIEWS.map((v) => v.id));

function isValidViewId(value: unknown): value is ViewId {
  return typeof value === 'string' && VIEW_ID_SET.has(value);
}

const DISPLAY_SCREENS = [
  'Host',
  'Monitor',
  'Player1',
  'Player2',
  'Player3',
  'Player4',
  'Player5',
  'Viewer',
] as const;

type ScreenId = 'Controller' | 'Portal' | (typeof DISPLAY_SCREENS)[number];

function isValidRoomId(value: unknown): value is string {
  return typeof value === 'string' && /^\d{6}$/.test(value.trim());
}

function isValidPlayerAuth(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}$/.test(value.trim());
}

function getPlayerIndexFromScreen(screen: string): number | null {
  const match = /^Player([1-5])$/.exec(screen);
  if (!match) return null;
  return Number(match[1]) - 1;
}

function shouldScreenPlayAudio(screen: ScreenId): boolean {
  return screen !== 'Controller' && screen !== 'Monitor';
}

const MEDIA_DIRECTORIES = ['Mở đầu', 'KĐ', 'VCNV', 'TT', 'VĐ', 'CHP', 'TKĐ'] as const;
const ROOT_MEDIA_FILES = ['Blank.ogg'] as const;

const KHOI_DONG_AUDIO = {
  kd: '/KĐ/KĐ.ogg',
  start: '/KĐ/Start.ogg',
  openQues: '/KĐ/OpenQues.mpeg',
  timer60s: '/KĐ/60s.mpeg',
  correct: '/KĐ/Đúng.mpeg',
  wrong: '/KĐ/Sai.mpeg',
  buzzer: '/KĐ/Buzzer.mpeg',
  blank: '/Blank.ogg',
} as const;

const VCNV_AUDIO = {
  intro: '/VCNV/VCNV.mpeg',
  intro2: '/VCNV/VCNV.ogg',
  sub1: '/VCNV/Sub1.ogg',
  sub2: '/VCNV/Sub2.ogg',
  key: '/VCNV/Key.ogg',
  dungCnv: '/VCNV/Đúng CNV.ogg',
  final15s: '/VCNV/Final15s.ogg',
  board: '/VCNV/Board.ogg',
  choose: '/VCNV/Choose.mpeg',
  openAll: '/VCNV/OpenAll.mpeg',
  openQues: '/VCNV/OpenQues.mpeg',
  s15: '/VCNV/15s.mpeg',
  openAns: '/VCNV/OpenAns.ogg',
  correct: '/VCNV/Đúng.mpeg',
  wrong: '/VCNV/Sai.mpeg',
  openPiece: '/VCNV/OpenPiece.mpeg',
  buzzer: '/VCNV/Buzzer.mpeg',
  blank: '/Blank.ogg',
} as const;

const VD_AUDIO = {
  intro: '/VĐ/Open.ogg',
  intro2: '/VĐ/Open2.ogg',
  showBoard: '/VĐ/ShowBoard.ogg',
  showBoard2: '/VĐ/ShowBoard2.ogg',
  openQues: '/VĐ/OpenQues.mpeg',
  openQues2: '/VĐ/OpenQues.ogg',
  choose: '/VĐ/Choose.ogg',
  start: '/VĐ/Start.mpeg',
  star: '/VĐ/Star.mpeg',
  correct: '/VĐ/Đúng.mpeg',
  wrong: '/VĐ/Sai.ogg',
  buzzer: '/VĐ/Buzzer.mpeg',
  showAns: '/VĐ/ShowAns.ogg',
  complete: '/VĐ/Complete.mpeg',
  s5: '/VĐ/5s.mpeg',
  s10: '/VĐ/10s.mpeg',
  s10_1: '/VĐ/10s_1.ogg',
  s15: '/VĐ/15s.ogg',
  s15_1: '/VĐ/15s_1.mpeg',
  s20: '/VĐ/20s.mpeg',
  s30: '/VĐ/30s.ogg',
} as const;

const CHP_AUDIO = {
  openQues: '/CHP/OpenQues.mpeg',
  s15: '/CHP/15s.mpeg',
  buzzer: '/CHP/Buzzer.mpeg',
} as const;

type AudioChannel = 'bgm' | 'sfx';

type AudioCommandPayload =
  | {
      action: 'play';
      src: string;
      channel: AudioChannel;
      playbackId: string;
      startSec?: number;
      endSec?: number;
      loop?: boolean;
    }
  | { action: 'pause-bgm'; playbackId: string }
  | { action: 'resume-bgm'; playbackId: string; fallbackSrc?: string; fallbackStartSec?: number }
  | { action: 'stop-all'; playbackId: string };

function isAllowedMediaPath(rawSrc: unknown): rawSrc is string {
  if (typeof rawSrc !== 'string' || !rawSrc.startsWith('/')) return false;
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawSrc);
  } catch {
    return false;
  }
  const normalized = decoded.replace(/\\/g, '/');
  if (normalized.includes('..') || normalized.includes('\0')) return false;
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 1) {
    return (ROOT_MEDIA_FILES as readonly string[]).includes(parts[0]);
  }
  if (parts.length < 2) return false;
  return (MEDIA_DIRECTORIES as readonly string[]).includes(parts[0]);
}

interface BasicQuestion {
  question: string;
  answer: string;
}

interface KhoiDongBank {
  player1: BasicQuestion[];
  player2: BasicQuestion[];
  player3: BasicQuestion[];
  player4: BasicQuestion[];
  player5?: BasicQuestion[];
  common: BasicQuestion[];
}

interface VuotChuongNgaiVatItem {
  questionNumber: string;
  charCount: number;
  question: string;
  answer: string;
  imageLink: string;
}

interface TangTocItem {
  questionNumber: string;
  question: string;
  answer: string;
  mediaLink: string;
}

interface VeDichItem {
  questionNumber: string;
  category: string;
  points: string;
  question: string;
  answer: string;
  mediaLink: string;
}

interface QuestionBank {
  fileName: string;
  importedAt: number;
  khoiDong: KhoiDongBank;
  vuotChuongNgaiVat: VuotChuongNgaiVatItem[];
  vcnvImageLink?: string;
  tangToc: TangTocItem[];
  veDich: VeDichItem[];
  chp: BasicQuestion[];
}

interface BuzzEntry {
  playerIndex: number;
  playerName?: string;
  timeMs: number;
  timestamp: number;
}

interface AnswerEntry {
  playerIndex: number;
  playerName?: string;
  answer: string;
  timeMs: number;
  timestamp: number;
}

type BuzzRoundKey = 'round1' | 'round2' | 'round4' | 'chp';
type AnswerRoundKey = 'round2' | 'round3' | 'round4';

interface RoundControlState {
  answerUnlocked: Record<AnswerRoundKey, boolean>;
  answerOpenedAt: Record<AnswerRoundKey, number | null>;
  buzzUnlocked: Record<BuzzRoundKey, boolean>;
  buzzOpenedAt: Record<BuzzRoundKey, number | null>;
}

function createEmptyRoundControl(): RoundControlState {
  return {
    answerUnlocked: { round2: false, round3: false, round4: false },
    answerOpenedAt: { round2: null, round3: null, round4: null },
    buzzUnlocked: { round1: false, round2: false, round4: false, chp: false },
    buzzOpenedAt: { round1: null, round2: null, round4: null, chp: null },
  };
}

function getViewRounds(view: ViewId): {
  buzzRound: BuzzRoundKey | null;
  answerRound: AnswerRoundKey | null;
} {
  switch (view) {
    case 'khoi-dong':
      return { buzzRound: 'round1', answerRound: null };
    case 'vuot-chuong-ngai-vat':
      return { buzzRound: 'round2', answerRound: 'round2' };
    case 'tang-toc':
      return { buzzRound: null, answerRound: 'round3' };
    case 've-dich':
      return { buzzRound: 'round4', answerRound: 'round4' };
    case 'cau-hoi-phu':
      return { buzzRound: 'chp', answerRound: null };
    default:
      return { buzzRound: null, answerRound: null };
  }
}

interface MonitorData {
  buzzes: Record<BuzzRoundKey, BuzzEntry[]>;
  answers: Record<AnswerRoundKey, AnswerEntry[]>;
}

function createEmptyMonitorData(): MonitorData {
  return {
    buzzes: { round1: [], round2: [], round4: [], chp: [] },
    answers: { round2: [], round3: [], round4: [] },
  };
}

interface ShowData {
  matchName: string;
  players: [string, string, string, string, string];
  hasPlayer5: boolean;
  revealedPlayers: [boolean, boolean, boolean, boolean, boolean];
  scores: [number, number, number, number, number];
  questionBank: QuestionBank | null;
}

function createEmptyShowData(): ShowData {
  return {
    matchName: '',
    players: ['', '', '', '', ''],
    hasPlayer5: false,
    revealedPlayers: [false, false, false, false, false],
    scores: [0, 0, 0, 0, 0],
    questionBank: null,
  };
}

type KhoiDongTurnType = 'individual' | 'common';
const KHOI_DONG_MAX_QUESTIONS = 15;
const KHOI_DONG_TIMER_MS = 60000;

interface KhoiDongState {
  turnType: KhoiDongTurnType;
  activePlayerIndex: number;
  questionIndex: number;
  finished: boolean;
  graphicsVisible: boolean;
  questionVisible: boolean;
  animationNonce: number;
  timerRunning: boolean;
  timerRemainingMs: number;
  timerEndsAt: number | null;
}

function createEmptyKhoiDongState(): KhoiDongState {
  return {
    turnType: 'individual',
    activePlayerIndex: 0,
    questionIndex: 0,
    finished: false,
    graphicsVisible: true,
    questionVisible: true,
    animationNonce: 0,
    timerRunning: false,
    timerRemainingMs: KHOI_DONG_TIMER_MS,
    timerEndsAt: null,
  };
}

function getKhoiDongQuestions(
  questionBank: QuestionBank | null,
  state: Pick<KhoiDongState, 'turnType' | 'activePlayerIndex'>,
): BasicQuestion[] {
  if (!questionBank?.khoiDong) return [];
  const kd = questionBank.khoiDong;
  if (state.turnType === 'common') {
    return (kd.common ?? []).slice(0, KHOI_DONG_MAX_QUESTIONS);
  }
  const idx = state.activePlayerIndex;
  const list =
    idx === 0
      ? kd.player1
      : idx === 1
        ? kd.player2
        : idx === 2
          ? kd.player3
          : idx === 3
            ? kd.player4
            : (kd.player5 ?? []);
  return (list ?? []).slice(0, KHOI_DONG_MAX_QUESTIONS);
}

type VcnvSubView = 'hang-ngang' | 'cau-hoi' | 'dap-an' | 'hinh-anh';
type VcnvRowStatus = 'unselected' | 'selected' | 'correct' | 'wrong';

interface VcnvPieceShape {
  pieceNumber: number;
  path: string;
  cx: number;
  cy: number;
}

const VCNV_ROW_COUNT = 8;
const VCNV_TIMER_MS = 15000;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function jigsawSegment(ax: number, ay: number, bx: number, by: number, dir: 1 | -1): string {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return `L ${round2(bx)},${round2(by)}`;
  const nx = (-dy / len) * dir;
  const ny = (dx / len) * dir;
  const pt = (t: number, dNorm: number): string => {
    const d = dNorm * len;
    return `${round2(ax + dx * t + nx * d)},${round2(ay + dy * t + ny * d)}`;
  };
  return [
    `C ${pt(0.2, 0)} ${pt(0.41, 0.01)} ${pt(0.39, 0.06)}`,
    `C ${pt(0.37, 0.11)} ${pt(0.3, 0.24)} ${pt(0.5, 0.24)}`,
    `C ${pt(0.7, 0.24)} ${pt(0.63, 0.11)} ${pt(0.61, 0.06)}`,
    `C ${pt(0.59, 0.01)} ${pt(0.8, 0)} ${pt(1, 0)}`,
  ].join(' ');
}

function generateRandomVcnvPieces(): VcnvPieceShape[] {
  const colX = [0, 40, 80, 120, 160];
  const rowY = [0, 45, 90];
  const hDirs: Array<1 | -1> = [-1, 1, -1, 1];
  const vDirs: Array<Array<1 | -1>> = [[-1, 1, -1], [-1, 1, -1]];
  const numbers = [1, 2, 3, 4, 5, 6, 7, 8];
  for (let i = numbers.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [numbers[i], numbers[j]] = [numbers[j], numbers[i]];
  }
  const shapes: VcnvPieceShape[] = [];
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      const x0 = colX[c];
      const x1 = colX[c + 1];
      const y0 = rowY[r];
      const y1 = rowY[r + 1];
      const topCmd = r === 0 ? `L ${x1},${y0}` : jigsawSegment(x0, y0, x1, y0, hDirs[c]);
      const rightCmd = c === 3 ? `L ${x1},${y1}` : jigsawSegment(x1, y0, x1, y1, vDirs[r][c]);
      const bottomCmd = r === 1 ? `L ${x0},${y1}` : jigsawSegment(x1, y1, x0, y1, (-hDirs[c]) as 1 | -1);
      const leftCmd = c === 0 ? `L ${x0},${y0}` : jigsawSegment(x0, y1, x0, y0, (-vDirs[r][c - 1]) as 1 | -1);
      shapes.push({
        pieceNumber: numbers[r * 4 + c],
        path: `M ${x0},${y0} ${topCmd} ${rightCmd} ${bottomCmd} ${leftCmd} Z`,
        cx: round2(((x0 + x1) / 2 / 160) * 100),
        cy: round2(((y0 + y1) / 2 / 90) * 100),
      });
    }
  }
  return shapes;
}

interface VcnvState {
  subView: VcnvSubView;
  rowsVisible: boolean;
  selectedRowIndex: number | null;
  rowStatuses: [
    VcnvRowStatus,
    VcnvRowStatus,
    VcnvRowStatus,
    VcnvRowStatus,
    VcnvRowStatus,
    VcnvRowStatus,
    VcnvRowStatus,
    VcnvRowStatus,
  ];
  questionGraphicVisible: boolean;
  questionVisible: boolean;
  timerRunning: boolean;
  timerRemainingMs: number;
  timerEndsAt: number | null;
  lockedAnswerPlayers: [boolean, boolean, boolean, boolean, boolean];
  lockBuzzPlayer5: boolean;
  questionAnimationNonce: number;
  answersAnimationNonce: number;
  revealedPieces: [boolean, boolean, boolean, boolean, boolean, boolean, boolean, boolean];
  pieces: VcnvPieceShape[];
}

function createEmptyVcnvState(): VcnvState {
  return {
    subView: 'hang-ngang',
    rowsVisible: false,
    selectedRowIndex: null,
    rowStatuses: ['unselected', 'unselected', 'unselected', 'unselected', 'unselected', 'unselected', 'unselected', 'unselected'],
    questionGraphicVisible: true,
    questionVisible: false,
    timerRunning: false,
    timerRemainingMs: VCNV_TIMER_MS,
    timerEndsAt: null,
    lockedAnswerPlayers: [false, false, false, false, false],
    lockBuzzPlayer5: false,
    questionAnimationNonce: 0,
    answersAnimationNonce: 0,
    revealedPieces: [false, false, false, false, false, false, false, false],
    pieces: generateRandomVcnvPieces(),
  };
}

type TangTocSubView = 'cau-hoi' | 'dap-an';
type TangTocDurationSec = 20 | 30 | 40;

interface TangTocState {
  subView: TangTocSubView;
  questionIndex: number;
  durationSec: TangTocDurationSec;
  questionGraphicVisible: boolean;
  questionVisible: boolean;
  mediaVisible: boolean;
  questionAnimationNonce: number;
  answersAnimationNonce: number;
  mediaPlayNonce: number;
  timerRunning: boolean;
  timerRemainingMs: number;
  timerEndsAt: number | null;
}

function createEmptyTangTocState(): TangTocState {
  return {
    subView: 'cau-hoi',
    questionIndex: 0,
    durationSec: 30,
    questionGraphicVisible: true,
    questionVisible: true,
    mediaVisible: false,
    questionAnimationNonce: 0,
    answersAnimationNonce: 0,
    mediaPlayNonce: 0,
    timerRunning: false,
    timerRemainingMs: 30000,
    timerEndsAt: null,
  };
}

type VeDichSubView = 'bang' | 'cau-hoi' | 'media' | 'dap-an';
type VeDichMode = 'tan-cong' | 'phong-thu';
type VeDichBoardMusic = 'music1' | 'music2';
type VeDichQuestionMusic = 'music1' | 'music2';
type VeDichClockDurationSec = 10 | 15 | 20 | 30;
const VE_DICH_BOARD_CELL_COUNT = 36;

interface VeDichState {
  subView: VeDichSubView;
  mode: VeDichMode;
  boardMusic: VeDichBoardMusic;
  questionMusic: VeDichQuestionMusic;
  selectedPlayerIndex: number;
  questionIndex: number;
  revealedBoardCells: boolean[];
  boardGraphicVisible: boolean;
  boardAnimationNonce: number;
  questionGraphicVisible: boolean;
  questionVisible: boolean;
  questionAnimationNonce: number;
  mediaVisible: boolean;
  mediaPlaying: boolean;
  mediaPlayNonce: number;
  mediaPositionMs: number;
  answersAnimationNonce: number;
  lockedBuzzPlayers: [boolean, boolean, boolean, boolean, boolean];
  clockDurationSec: VeDichClockDurationSec;
  starSelected: boolean;
  timerRunning: boolean;
  timerRemainingMs: number;
  timerEndsAt: number | null;
  timerMode?: 'think' | 'answer' | 'buzz' | null;
  mediaStartedAt?: number | null;
}

function createEmptyVeDichState(): VeDichState {
  return {
    subView: 'bang',
    mode: 'tan-cong',
    boardMusic: 'music1',
    questionMusic: 'music1',
    selectedPlayerIndex: 0,
    questionIndex: -1,
    revealedBoardCells: Array.from({ length: VE_DICH_BOARD_CELL_COUNT }, () => false),
    boardGraphicVisible: true,
    boardAnimationNonce: 0,
    questionGraphicVisible: true,
    questionVisible: true,
    questionAnimationNonce: 0,
    mediaVisible: false,
    mediaPlaying: false,
    mediaPlayNonce: 0,
    mediaPositionMs: 0,
    answersAnimationNonce: 0,
    lockedBuzzPlayers: [false, false, false, false, false],
    clockDurationSec: 15,
    starSelected: false,
    timerRunning: false,
    timerRemainingMs: 15000,
    timerEndsAt: null,
    timerMode: null,
    mediaStartedAt: null,
  };
}

const CHP_TIMER_MS = 15000;

interface ChpState {
  questionIndex: number;
  questionGraphicVisible: boolean;
  questionVisible: boolean;
  questionAnimationNonce: number;
  visiblePlayers: [boolean, boolean, boolean, boolean, boolean];
  lockedBuzzPlayers: [boolean, boolean, boolean, boolean, boolean];
  attemptedBuzzPlayers: [boolean, boolean, boolean, boolean, boolean];
  activeBuzzPlayerIndex: number | null;
  timerRunning: boolean;
  timerRemainingMs: number;
  timerEndsAt: number | null;
}

function createEmptyChpState(): ChpState {
  return {
    questionIndex: 0,
    questionGraphicVisible: false,
    questionVisible: false,
    questionAnimationNonce: 0,
    visiblePlayers: [true, true, true, true, true],
    lockedBuzzPlayers: [false, false, false, false, false],
    attemptedBuzzPlayers: [false, false, false, false, false],
    activeBuzzPlayerIndex: null,
    timerRunning: false,
    timerRemainingMs: CHP_TIMER_MS,
    timerEndsAt: null,
  };
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const DEFAULT_ROOM_ID = 'default';
const MAX_ROOMS = 200;

interface ClientMeta {
  screen: string;
  roomId: string;
  playerIndex: number | null;
  authenticated: boolean;
}

interface RoomSession {
  roomId: string;
  createdAt: number;
  lastActivityAt: number;
  playerPasswords: [string, string, string, string, string] | null;
  currentView: ViewId;
  showData: ShowData;
  monitorData: MonitorData;
  roundControl: RoundControlState;
  khoiDongState: KhoiDongState;
  khoiDongTimerHandle: ReturnType<typeof setTimeout> | null;
  khoiDongTickHandle: ReturnType<typeof setInterval> | null;
  khoiDongEndsPerf: number | null;
  vcnvState: VcnvState;
  vcnvTimerHandle: ReturnType<typeof setTimeout> | null;
  vcnvTickHandle: ReturnType<typeof setInterval> | null;
  vcnvEndsPerf: number | null;
  tangTocState: TangTocState;
  tangTocTimerHandle: ReturnType<typeof setTimeout> | null;
  tangTocTickHandle: ReturnType<typeof setInterval> | null;
  tangTocEndsPerf: number | null;
  veDichState: VeDichState;
  veDichTimerHandle: ReturnType<typeof setTimeout> | null;
  veDichTickHandle: ReturnType<typeof setInterval> | null;
  veDichEndsPerf: number | null;
  veDichTimerMode: 'think' | 'answer' | 'buzz' | null;
  veDichMediaStartedPerf: number | null;
  chpState: ChpState;
  chpTimerHandle: ReturnType<typeof setTimeout> | null;
  chpTickHandle: ReturnType<typeof setInterval> | null;
  chpEndsPerf: number | null;
  buzzOpenedPerf: Record<BuzzRoundKey, number | null>;
  answerOpenedPerf: Record<AnswerRoundKey, number | null>;
  buzzAudioSeq: number;
  updatedAt: number;
  clients: Map<WebSocket, ClientMeta>;
}

function createRoomSession(
  roomId: string,
  playerPasswords: [string, string, string, string, string] | null,
): RoomSession {
  const now = Date.now();
  return {
    roomId,
    createdAt: now,
    lastActivityAt: now,
    playerPasswords,
    currentView: DEFAULT_VIEW,
    showData: createEmptyShowData(),
    monitorData: createEmptyMonitorData(),
    roundControl: createEmptyRoundControl(),
    khoiDongState: createEmptyKhoiDongState(),
    khoiDongTimerHandle: null,
    khoiDongTickHandle: null,
    khoiDongEndsPerf: null,
    vcnvState: createEmptyVcnvState(),
    vcnvTimerHandle: null,
    vcnvTickHandle: null,
    vcnvEndsPerf: null,
    tangTocState: createEmptyTangTocState(),
    tangTocTimerHandle: null,
    tangTocTickHandle: null,
    tangTocEndsPerf: null,
    veDichState: createEmptyVeDichState(),
    veDichTimerHandle: null,
    veDichTickHandle: null,
    veDichEndsPerf: null,
    veDichTimerMode: null,
    veDichMediaStartedPerf: null,
    chpState: createEmptyChpState(),
    chpTimerHandle: null,
    chpTickHandle: null,
    chpEndsPerf: null,
    buzzOpenedPerf: {
      round1: null,
      round2: null,
      round4: null,
      chp: null,
    },
    answerOpenedPerf: {
      round2: null,
      round3: null,
      round4: null,
    },
    buzzAudioSeq: 0,
    updatedAt: now,
    clients: new Map<WebSocket, ClientMeta>(),
  };
}

const app = express();
app.use(express.json({ limit: '10mb' }));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

const rooms = new Map<string, RoomSession>();
rooms.set(DEFAULT_ROOM_ID, createRoomSession(DEFAULT_ROOM_ID, null));
const wsToRoom = new Map<WebSocket, RoomSession>();

function clearRoomTimers(room: RoomSession): void {
  clearKhoiDongTimer(room);
  clearVcnvTimer(room);
  clearTangTocTimer(room);
  clearVeDichTimer(room);
  clearChpTimer(room);
}

function evictIdleRoomIfNeeded(): void {
  if (rooms.size < MAX_ROOMS) return;
  let oldestIdle: RoomSession | null = null;
  for (const room of rooms.values()) {
    if (room.roomId === DEFAULT_ROOM_ID) continue;
    if (room.clients.size > 0) continue;
    if (!oldestIdle || room.lastActivityAt < oldestIdle.lastActivityAt) {
      oldestIdle = room;
    }
  }
  if (oldestIdle) {
    clearRoomTimers(oldestIdle);
    rooms.delete(oldestIdle.roomId);
  }
}

function generateUniqueRoomId(): string {
  for (let i = 0; i < 100; i += 1) {
    const candidate = crypto.randomInt(100000, 1000000).toString();
    if (!rooms.has(candidate)) {
      return candidate;
    }
  }
  throw new Error('Could not allocate unique room id');
}

function generatePlayerPasswords(): [string, string, string, string, string] {
  return [
    crypto.randomInt(1000, 10000).toString(),
    crypto.randomInt(1000, 10000).toString(),
    crypto.randomInt(1000, 10000).toString(),
    crypto.randomInt(1000, 10000).toString(),
    crypto.randomInt(1000, 10000).toString(),
  ];
}

function resolveRoom(rawRoomId: unknown): RoomSession | null {
  if (rawRoomId === undefined || rawRoomId === null) {
    return rooms.get(DEFAULT_ROOM_ID) ?? null;
  }
  const str = String(rawRoomId).trim();
  if (str === '') {
    return rooms.get(DEFAULT_ROOM_ID) ?? null;
  }
  if (!isValidRoomId(str)) {
    return null;
  }
  return rooms.get(str) ?? null;
}

function verifyPlayerAuth(
  room: RoomSession,
  screen: string,
  providedAuth: unknown,
): boolean {
  if (room.roomId === DEFAULT_ROOM_ID || !room.playerPasswords) {
    return true;
  }
  const playerIndex = getPlayerIndexFromScreen(screen);
  if (playerIndex === null) {
    return true;
  }
  if (!isValidPlayerAuth(providedAuth)) {
    return false;
  }
  const expected = room.playerPasswords[playerIndex];
  const providedBuf = Buffer.from(providedAuth.trim(), 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

function getConnectedScreens(room: RoomSession): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const meta of room.clients.values()) {
    if (meta.authenticated && meta.screen) {
      counts[meta.screen] = (counts[meta.screen] || 0) + 1;
    }
  }
  return counts;
}

function broadcastToRoom(room: RoomSession, payload: unknown): void {
  const serialized = JSON.stringify(payload);
  for (const [ws, meta] of room.clients.entries()) {
    if (meta.authenticated && ws.readyState === WebSocket.OPEN) {
      ws.send(serialized);
    }
  }
}

function sanitizeAudioCommand(raw: unknown): AudioCommandPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const playbackId =
    typeof obj.playbackId === 'string' && obj.playbackId.trim()
      ? obj.playbackId.trim().slice(0, 100)
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  if (obj.action === 'pause-bgm') {
    return { action: 'pause-bgm', playbackId };
  }
  if (obj.action === 'stop-all') {
    return { action: 'stop-all', playbackId };
  }
  if (obj.action === 'resume-bgm') {
    const fallbackSrc = isAllowedMediaPath(obj.fallbackSrc)
      ? obj.fallbackSrc
      : undefined;
    const fallbackStartSec =
      typeof obj.fallbackStartSec === 'number' &&
      Number.isFinite(obj.fallbackStartSec) &&
      obj.fallbackStartSec >= 0
        ? obj.fallbackStartSec
        : undefined;
    return {
      action: 'resume-bgm',
      playbackId,
      fallbackSrc,
      fallbackStartSec,
    };
  }
  if (obj.action === 'play' && isAllowedMediaPath(obj.src)) {
    const channel = obj.channel === 'sfx' ? 'sfx' : 'bgm';
    const startSec =
      typeof obj.startSec === 'number' &&
      Number.isFinite(obj.startSec) &&
      obj.startSec >= 0
        ? obj.startSec
        : undefined;
    const endSec =
      typeof obj.endSec === 'number' &&
      Number.isFinite(obj.endSec) &&
      obj.endSec > 0
        ? obj.endSec
        : undefined;
    return {
      action: 'play',
      src: obj.src,
      channel,
      playbackId,
      startSec,
      endSec,
      loop: typeof obj.loop === 'boolean' ? obj.loop : undefined,
    };
  }
  return null;
}

function broadcastAudioCommand(
  room: RoomSession,
  command: AudioCommandPayload,
): void {
  const serialized = JSON.stringify({
    type: 'audio:command',
    command,
    sentAt: Date.now(),
  });
  for (const [ws, meta] of room.clients.entries()) {
    if (!meta.authenticated || ws.readyState !== WebSocket.OPEN) continue;
    if (!shouldScreenPlayAudio(meta.screen as ScreenId)) continue;
    ws.send(serialized);
  }
}

function broadcastAudioPlay(
  room: RoomSession,
  src: string,
  playbackId: string,
): void {
  if (!isAllowedMediaPath(src)) return;
  broadcastAudioCommand(room, {
    action: 'play',
    src,
    channel: 'bgm',
    playbackId,
  });
}

function clearKhoiDongTimer(room: RoomSession): void {
  if (room.khoiDongTimerHandle !== null) {
    clearTimeout(room.khoiDongTimerHandle);
    room.khoiDongTimerHandle = null;
  }
  if (room.khoiDongTickHandle !== null) {
    clearInterval(room.khoiDongTickHandle);
    room.khoiDongTickHandle = null;
  }
}

function getLiveKhoiDongState(room: RoomSession): KhoiDongState {
  if (room.khoiDongState.timerRunning && room.khoiDongEndsPerf !== null) {
    return {
      ...room.khoiDongState,
      timerRemainingMs: Math.max(
        0,
        Math.round(room.khoiDongEndsPerf - performance.now()),
      ),
      timerEndsAt: null,
    };
  }
  return room.khoiDongState;
}

function broadcastKhoiDong(room: RoomSession): void {
  room.updatedAt = Date.now();
  broadcastToRoom(room, {
    type: 'khoiDong:updated',
    khoiDongState: getLiveKhoiDongState(room),
    updatedAt: room.updatedAt,
  });
}

function scheduleKhoiDongExpiry(room: RoomSession): void {
  clearKhoiDongTimer(room);
  if (!room.khoiDongState.timerRunning || room.khoiDongEndsPerf === null) {
    return;
  }
  const delay = Math.max(0, room.khoiDongEndsPerf - performance.now());
  room.khoiDongTimerHandle = setTimeout(() => {
    clearKhoiDongTimer(room);
    room.khoiDongEndsPerf = null;
    if (!room.khoiDongState.timerRunning) return;
    room.khoiDongState = {
      ...room.khoiDongState,
      timerRunning: false,
      timerRemainingMs: 0,
      timerEndsAt: null,
    };
    broadcastKhoiDong(room);
  }, delay);

  room.khoiDongTickHandle = setInterval(() => {
    if (!room.khoiDongState.timerRunning || room.khoiDongEndsPerf === null) {
      clearKhoiDongTimer(room);
      return;
    }
    const remaining = Math.max(
      0,
      Math.round(room.khoiDongEndsPerf - performance.now()),
    );
    if (remaining <= 0) {
      clearKhoiDongTimer(room);
      room.khoiDongEndsPerf = null;
      room.khoiDongState = {
        ...room.khoiDongState,
        timerRunning: false,
        timerRemainingMs: 0,
        timerEndsAt: null,
      };
    }
    broadcastKhoiDong(room);
  }, 1000);
}

function setCurrentView(room: RoomSession, nextView: ViewId): void {
  if (
    room.currentView === 'khoi-dong' &&
    nextView !== 'khoi-dong' &&
    room.khoiDongState.timerRunning
  ) {
    clearKhoiDongTimer(room);
    const remaining =
      room.khoiDongEndsPerf !== null
        ? Math.max(0, Math.round(room.khoiDongEndsPerf - performance.now()))
        : room.khoiDongState.timerRemainingMs;
    room.khoiDongEndsPerf = null;
    room.khoiDongState = {
      ...room.khoiDongState,
      timerRunning: false,
      timerRemainingMs: remaining,
      timerEndsAt: null,
    };
    broadcastKhoiDong(room);
  }
  if (
    room.currentView === 'vuot-chuong-ngai-vat' &&
    nextView !== 'vuot-chuong-ngai-vat' &&
    room.vcnvState.timerRunning
  ) {
    clearVcnvTimer(room);
    const remaining =
      room.vcnvEndsPerf !== null
        ? Math.max(0, Math.round(room.vcnvEndsPerf - performance.now()))
        : room.vcnvState.timerRemainingMs;
    room.vcnvEndsPerf = null;
    room.vcnvState = {
      ...room.vcnvState,
      timerRunning: false,
      timerRemainingMs: remaining,
      timerEndsAt: null,
    };
    broadcastVcnv(room);
  }
  if (
    room.currentView === 'tang-toc' &&
    nextView !== 'tang-toc' &&
    room.tangTocState.timerRunning
  ) {
    clearTangTocTimer(room);
    const remaining =
      room.tangTocEndsPerf !== null
        ? Math.max(0, Math.round(room.tangTocEndsPerf - performance.now()))
        : room.tangTocState.timerRemainingMs;
    room.tangTocEndsPerf = null;
    room.tangTocState = {
      ...room.tangTocState,
      timerRunning: false,
      timerRemainingMs: remaining,
      timerEndsAt: null,
    };
    broadcastTangToc(room);
  }
  if (
    room.currentView === 've-dich' &&
    nextView !== 've-dich' &&
    (room.veDichState.timerRunning || room.veDichState.mediaPlaying)
  ) {
    clearVeDichTimer(room);
    const remaining =
      room.veDichEndsPerf !== null
        ? Math.max(0, Math.round(room.veDichEndsPerf - performance.now()))
        : room.veDichState.timerRemainingMs;
    room.veDichEndsPerf = null;
    room.veDichTimerMode = null;
    room.veDichMediaStartedPerf = null;
    room.veDichState = {
      ...room.veDichState,
      mediaPlaying: false,
      mediaPositionMs: 0,
      timerRunning: false,
      timerRemainingMs: remaining,
      timerEndsAt: null,
    };
    broadcastVeDich(room);
  }
  if (
    room.currentView === 'cau-hoi-phu' &&
    nextView !== 'cau-hoi-phu' &&
    room.chpState.timerRunning
  ) {
    clearChpTimer(room);
    const remaining =
      room.chpEndsPerf !== null
        ? Math.max(0, Math.round(room.chpEndsPerf - performance.now()))
        : room.chpState.timerRemainingMs;
    room.chpEndsPerf = null;
    room.chpState = {
      ...room.chpState,
      timerRunning: false,
      timerRemainingMs: remaining,
      timerEndsAt: null,
    };
    room.roundControl.buzzUnlocked.chp = false;
    room.roundControl.buzzOpenedAt.chp = null;
    room.buzzOpenedPerf.chp = null;
    broadcastMonitorUpdate(room);
    broadcastChp(room);
  }
  room.currentView = nextView;
  room.updatedAt = Date.now();
  broadcastToRoom(room, {
    type: 'view:changed',
    view: room.currentView,
    updatedAt: room.updatedAt,
  });
}

function sanitizeShowDataPatch(
  room: RoomSession,
  patch: Partial<ShowData>,
): ShowData {
  const next: ShowData = {
    matchName:
      typeof patch.matchName === 'string'
        ? patch.matchName.slice(0, 200)
        : room.showData.matchName,
    players:
      Array.isArray(patch.players) && patch.players.length === 5
        ? [
            String(patch.players[0] ?? '').slice(0, 100),
            String(patch.players[1] ?? '').slice(0, 100),
            String(patch.players[2] ?? '').slice(0, 100),
            String(patch.players[3] ?? '').slice(0, 100),
            String(patch.players[4] ?? '').slice(0, 100),
          ]
        : room.showData.players,
    hasPlayer5:
      typeof patch.hasPlayer5 === 'boolean'
        ? patch.hasPlayer5
        : room.showData.hasPlayer5,
    revealedPlayers:
      Array.isArray(patch.revealedPlayers) && patch.revealedPlayers.length === 5
        ? [
            Boolean(patch.revealedPlayers[0]),
            Boolean(patch.revealedPlayers[1]),
            Boolean(patch.revealedPlayers[2]),
            Boolean(patch.revealedPlayers[3]),
            Boolean(patch.revealedPlayers[4]),
          ]
        : room.showData.revealedPlayers,
    scores:
      Array.isArray(patch.scores) && patch.scores.length === 5
        ? [
            Number.isFinite(Number(patch.scores[0])) ? Number(patch.scores[0]) : 0,
            Number.isFinite(Number(patch.scores[1])) ? Number(patch.scores[1]) : 0,
            Number.isFinite(Number(patch.scores[2])) ? Number(patch.scores[2]) : 0,
            Number.isFinite(Number(patch.scores[3])) ? Number(patch.scores[3]) : 0,
            Number.isFinite(Number(patch.scores[4])) ? Number(patch.scores[4]) : 0,
          ]
        : room.showData.scores,
    questionBank:
      patch.questionBank !== undefined
        ? (patch.questionBank as QuestionBank | null)
        : room.showData.questionBank,
  };
  return next;
}

function updateShowData(room: RoomSession, patch: Partial<ShowData>): void {
  room.showData = sanitizeShowDataPatch(room, patch);
  room.updatedAt = Date.now();
  broadcastToRoom(room, {
    type: 'data:updated',
    showData: room.showData,
    updatedAt: room.updatedAt,
  });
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

function setRoundLock(
  room: RoomSession,
  kind: 'answer' | 'buzz',
  round: string,
  unlocked: boolean,
): void {
  const now = Date.now();
  const perfNow = performance.now();
  if (kind === 'answer' && VALID_ANSWER_ROUNDS.has(round as AnswerRoundKey)) {
    const key = round as AnswerRoundKey;
    room.roundControl.answerUnlocked[key] = unlocked;
    room.roundControl.answerOpenedAt[key] = unlocked ? now : null;
    room.answerOpenedPerf[key] = unlocked ? perfNow : null;
  } else if (kind === 'buzz' && VALID_BUZZ_ROUNDS.has(round as BuzzRoundKey)) {
    const key = round as BuzzRoundKey;
    room.roundControl.buzzUnlocked[key] = unlocked;
    room.roundControl.buzzOpenedAt[key] = unlocked ? now : null;
    room.buzzOpenedPerf[key] = unlocked ? perfNow : null;
  } else {
    return;
  }

  room.updatedAt = now;
  broadcastToRoom(room, {
    type: 'monitor:updated',
    monitorData: room.monitorData,
    roundControl: room.roundControl,
    updatedAt: room.updatedAt,
  });
}

function recordBuzz(
  room: RoomSession,
  round: BuzzRoundKey,
  playerIndex: number,
  clientTimeMs?: number,
): void {
  if (!VALID_BUZZ_ROUNDS.has(round)) return;
  if (!Number.isInteger(playerIndex) || playerIndex < 0 || playerIndex > 4) return;

  const activeRounds = getViewRounds(room.currentView);
  if (activeRounds.buzzRound !== round) return;
  if (!room.roundControl.buzzUnlocked[round]) return;
  if (round === 'round2' && playerIndex === 4 && room.vcnvState.lockBuzzPlayer5) return;
  if (round === 'round4' && room.veDichState.lockedBuzzPlayers[playerIndex]) return;
  if (round === 'chp') {
    if (room.chpState.lockedBuzzPlayers[playerIndex]) return;
    if (room.chpState.attemptedBuzzPlayers[playerIndex]) return;
    if (room.chpState.activeBuzzPlayerIndex !== null) return;
  }

  const list = room.monitorData.buzzes[round];
  if ((round === 'round1' || round === 'round4') && list.length >= 1) return;
  if (list.some((b) => b.playerIndex === playerIndex)) return;

  const now = Date.now();
  const perfNow = performance.now();
  const openedPerf = room.buzzOpenedPerf[round];
  const computedTimeMs =
    openedPerf !== null
      ? Math.max(0, Math.round(perfNow - openedPerf))
      : Number.isFinite(clientTimeMs) && (clientTimeMs as number) >= 0
        ? (clientTimeMs as number)
        : 0;

  list.push({
    playerIndex,
    playerName: room.showData.players[playerIndex] || undefined,
    timeMs: computedTimeMs,
    timestamp: now,
  });

  if (round === 'round1') {
    room.roundControl.buzzUnlocked.round1 = false;
    room.roundControl.buzzOpenedAt.round1 = null;
    room.buzzOpenedPerf.round1 = null;
    room.buzzAudioSeq += 1;
    broadcastAudioCommand(room, {
      action: 'play',
      src: KHOI_DONG_AUDIO.buzzer,
      channel: 'sfx',
      playbackId: `kd-buzz-${now}-${playerIndex}-${room.buzzAudioSeq}`,
    });
  }

  if (round === 'round2') {
    room.buzzAudioSeq += 1;
    broadcastAudioCommand(room, {
      action: 'play',
      src: VCNV_AUDIO.buzzer,
      channel: 'sfx',
      playbackId: `vcnv-buzz-${now}-${playerIndex}-${room.buzzAudioSeq}`,
    });
  }

  if (round === 'round4') {
    room.roundControl.buzzUnlocked.round4 = false;
    room.roundControl.buzzOpenedAt.round4 = null;
    room.buzzOpenedPerf.round4 = null;
    if (room.veDichState.timerRunning && room.veDichTimerMode === 'buzz') {
      clearVeDichTimer(room);
      const remaining =
        room.veDichEndsPerf !== null
          ? Math.max(0, Math.round(room.veDichEndsPerf - perfNow))
          : room.veDichState.timerRemainingMs;
      room.veDichEndsPerf = null;
      room.veDichTimerMode = null;
      room.veDichState = {
        ...room.veDichState,
        timerRunning: false,
        timerRemainingMs: remaining,
        timerEndsAt: null,
      };
      broadcastVeDich(room);
    }
    room.buzzAudioSeq += 1;
    broadcastAudioCommand(room, {
      action: 'play',
      src: VD_AUDIO.buzzer,
      channel: 'sfx',
      playbackId: `vd-buzz-${now}-${playerIndex}-${room.buzzAudioSeq}`,
    });
  }

  if (round === 'chp') {
    room.roundControl.buzzUnlocked.chp = false;
    room.roundControl.buzzOpenedAt.chp = null;
    room.buzzOpenedPerf.chp = null;
    clearChpTimer(room);
    const remaining =
      room.chpState.timerRunning && room.chpEndsPerf !== null
        ? Math.max(0, Math.round(room.chpEndsPerf - perfNow))
        : room.chpState.timerRemainingMs;
    room.chpEndsPerf = null;
    const nextAttempted = [
      ...room.chpState.attemptedBuzzPlayers,
    ] as ChpState['attemptedBuzzPlayers'];
    nextAttempted[playerIndex] = true;
    room.chpState = {
      ...room.chpState,
      attemptedBuzzPlayers: nextAttempted,
      activeBuzzPlayerIndex: playerIndex,
      timerRunning: false,
      timerRemainingMs: remaining,
      timerEndsAt: null,
    };
    broadcastChp(room);

    room.buzzAudioSeq += 1;
    broadcastAudioCommand(room, {
      action: 'pause-bgm',
      playbackId: `chp-pause-${now}-${playerIndex}-${room.buzzAudioSeq}`,
    });
    broadcastAudioCommand(room, {
      action: 'play',
      src: CHP_AUDIO.buzzer,
      channel: 'sfx',
      playbackId: `chp-buzz-${now}-${playerIndex}-${room.buzzAudioSeq}`,
    });
  }

  room.updatedAt = now;
  broadcastToRoom(room, {
    type: 'monitor:updated',
    monitorData: room.monitorData,
    roundControl: room.roundControl,
    updatedAt: room.updatedAt,
  });
}

function recordAnswer(
  room: RoomSession,
  round: AnswerRoundKey,
  playerIndex: number,
  rawAnswer: unknown,
  clientTimeMs?: number,
): void {
  if (!VALID_ANSWER_ROUNDS.has(round)) return;
  if (!Number.isInteger(playerIndex) || playerIndex < 0 || playerIndex > 4) return;

  const activeRounds = getViewRounds(room.currentView);
  if (activeRounds.answerRound !== round) return;
  if (!room.roundControl.answerUnlocked[round]) return;
  if (round === 'round2' && room.vcnvState.lockedAnswerPlayers[playerIndex]) return;

  const answerStr = (
    typeof rawAnswer === 'string' ? rawAnswer : String(rawAnswer ?? '')
  ).toUpperCase();

  const now = Date.now();
  const perfNow = performance.now();
  const openedPerf = room.answerOpenedPerf[round];
  const computedTimeMs =
    openedPerf !== null
      ? Math.max(0, Math.round(perfNow - openedPerf))
      : Number.isFinite(clientTimeMs) && (clientTimeMs as number) >= 0
        ? (clientTimeMs as number)
        : 0;

  const list = room.monitorData.answers[round];
  const existingIdx = list.findIndex((a) => a.playerIndex === playerIndex);
  const entry = {
    playerIndex,
    playerName: room.showData.players[playerIndex] || undefined,
    answer: answerStr,
    timeMs: computedTimeMs,
    timestamp: now,
  };

  if (existingIdx >= 0) {
    list[existingIdx] = entry;
  } else {
    list.push(entry);
  }
  room.updatedAt = now;
  broadcastToRoom(room, {
    type: 'monitor:updated',
    monitorData: room.monitorData,
    roundControl: room.roundControl,
    updatedAt: room.updatedAt,
  });
}

function clearMonitorRound(
  room: RoomSession,
  target: 'buzz' | 'answer' | 'all',
  round?: string,
): void {
  const now = Date.now();
  const perfNow = performance.now();
  if (target === 'all') {
    room.monitorData = createEmptyMonitorData();
  } else if (
    target === 'buzz' &&
    round &&
    VALID_BUZZ_ROUNDS.has(round as BuzzRoundKey)
  ) {
    const key = round as BuzzRoundKey;
    room.monitorData.buzzes[key] = [];
    if (room.roundControl.buzzUnlocked[key]) {
      room.roundControl.buzzOpenedAt[key] = now;
      room.buzzOpenedPerf[key] = perfNow;
    }
  } else if (
    target === 'answer' &&
    round &&
    VALID_ANSWER_ROUNDS.has(round as AnswerRoundKey)
  ) {
    const key = round as AnswerRoundKey;
    room.monitorData.answers[key] = [];
    if (room.roundControl.answerUnlocked[key]) {
      room.roundControl.answerOpenedAt[key] = now;
      room.answerOpenedPerf[key] = perfNow;
    }
  }
  room.updatedAt = now;
  broadcastToRoom(room, {
    type: 'monitor:updated',
    monitorData: room.monitorData,
    roundControl: room.roundControl,
    updatedAt: room.updatedAt,
  });
}

function selectKhoiDongTurn(
  room: RoomSession,
  turnType: KhoiDongTurnType,
  playerIndex?: number,
): void {
  clearKhoiDongTimer(room);
  room.khoiDongEndsPerf = null;
  const maxPlayerIdx = room.showData.hasPlayer5 ? 4 : 3;
  const safePlayerIndex =
    typeof playerIndex === 'number' &&
    Number.isInteger(playerIndex) &&
    playerIndex >= 0 &&
    playerIndex <= maxPlayerIdx
      ? playerIndex
      : 0;

  room.khoiDongState = {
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
  };

  room.monitorData.buzzes.round1 = [];
  room.roundControl.buzzUnlocked.round1 = false;
  room.roundControl.buzzOpenedAt.round1 = null;
  room.buzzOpenedPerf.round1 = null;

  room.updatedAt = Date.now();
  broadcastToRoom(room, {
    type: 'monitor:updated',
    monitorData: room.monitorData,
    roundControl: room.roundControl,
    updatedAt: room.updatedAt,
  });
  broadcastKhoiDong(room);
}

function controlKhoiDongTimer(
  room: RoomSession,
  action: 'start' | 'pause' | 'reset',
): void {
  const now = Date.now();
  const perfNow = performance.now();
  if (action === 'start') {
    if (
      room.khoiDongState.turnType !== 'individual' ||
      room.khoiDongState.finished ||
      room.khoiDongState.timerRunning ||
      room.khoiDongState.timerRemainingMs <= 0
    ) {
      return;
    }
    room.khoiDongEndsPerf = perfNow + room.khoiDongState.timerRemainingMs;
    room.khoiDongState = {
      ...room.khoiDongState,
      timerRunning: true,
      timerEndsAt: null,
    };
    scheduleKhoiDongExpiry(room);
    broadcastKhoiDong(room);
    return;
  }

  if (action === 'pause') {
    if (!room.khoiDongState.timerRunning) return;
    clearKhoiDongTimer(room);
    const remaining =
      room.khoiDongEndsPerf !== null
        ? Math.max(0, Math.round(room.khoiDongEndsPerf - perfNow))
        : room.khoiDongState.timerRemainingMs;
    room.khoiDongEndsPerf = null;
    room.khoiDongState = {
      ...room.khoiDongState,
      timerRunning: false,
      timerRemainingMs: remaining,
      timerEndsAt: null,
    };
    broadcastKhoiDong(room);
    return;
  }

  if (action === 'reset') {
    clearKhoiDongTimer(room);
    room.khoiDongEndsPerf = null;
    room.khoiDongState = {
      ...room.khoiDongState,
      questionIndex: 0,
      finished: false,
      timerRunning: false,
      timerRemainingMs: KHOI_DONG_TIMER_MS,
      timerEndsAt: null,
    };
    room.monitorData.buzzes.round1 = [];
    room.roundControl.buzzUnlocked.round1 = false;
    room.roundControl.buzzOpenedAt.round1 = null;
    room.buzzOpenedPerf.round1 = null;
    room.updatedAt = now;
    broadcastToRoom(room, {
      type: 'monitor:updated',
      monitorData: room.monitorData,
      roundControl: room.roundControl,
      updatedAt: room.updatedAt,
    });
    broadcastKhoiDong(room);
  }
}

function judgeKhoiDong(
  room: RoomSession,
  action: 'correct' | 'wrong' | 'skip',
  targetPlayerIndex?: number,
): void {
  const questions = getKhoiDongQuestions(
    room.showData.questionBank,
    room.khoiDongState,
  );
  const totalQuestions = Math.min(KHOI_DONG_MAX_QUESTIONS, questions.length);
  if (room.khoiDongState.finished || totalQuestions === 0) return;

  const now = Date.now();
  const perfNow = performance.now();
  const maxPlayerIdx = room.showData.hasPlayer5 ? 4 : 3;

  if (room.khoiDongState.turnType === 'individual') {
    const idx = Math.min(
      maxPlayerIdx,
      Math.max(0, room.khoiDongState.activePlayerIndex),
    );
    if (action === 'correct') {
      const nextScores = [...room.showData.scores] as [
        number,
        number,
        number,
        number,
        number,
      ];
      nextScores[idx] = Number(nextScores[idx] ?? 0) + 10;
      updateShowData(room, { scores: nextScores });
    }

    const nextIndex = room.khoiDongState.questionIndex + 1;
    if (nextIndex < totalQuestions) {
      room.khoiDongState = {
        ...room.khoiDongState,
        questionIndex: nextIndex,
      };
    } else {
      clearKhoiDongTimer(room);
      const remaining =
        room.khoiDongState.timerRunning && room.khoiDongEndsPerf !== null
          ? Math.max(0, Math.round(room.khoiDongEndsPerf - perfNow))
          : room.khoiDongState.timerRemainingMs;
      room.khoiDongEndsPerf = null;
      room.khoiDongState = {
        ...room.khoiDongState,
        finished: true,
        timerRunning: false,
        timerRemainingMs: remaining,
        timerEndsAt: null,
      };
    }
    broadcastKhoiDong(room);
    return;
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

    if (winnerIdx === null) return;

    const delta = action === 'correct' ? 10 : -5;
    const nextScores = [...room.showData.scores] as [
      number,
      number,
      number,
      number,
      number,
    ];
    nextScores[winnerIdx] = Number(nextScores[winnerIdx] ?? 0) + delta;
    updateShowData(room, { scores: nextScores });
  }

  room.monitorData.buzzes.round1 = [];
  room.roundControl.buzzUnlocked.round1 = false;
  room.roundControl.buzzOpenedAt.round1 = null;
  room.buzzOpenedPerf.round1 = null;
  room.updatedAt = now;
  broadcastToRoom(room, {
    type: 'monitor:updated',
    monitorData: room.monitorData,
    roundControl: room.roundControl,
    updatedAt: room.updatedAt,
  });

  const nextIndex = room.khoiDongState.questionIndex + 1;
  if (nextIndex < totalQuestions) {
    room.khoiDongState = {
      ...room.khoiDongState,
      questionIndex: nextIndex,
    };
  } else {
    room.khoiDongState = {
      ...room.khoiDongState,
      finished: true,
    };
  }
  broadcastKhoiDong(room);
}

function toggleKhoiDongGraphics(room: RoomSession, visible?: boolean): void {
  room.khoiDongState = {
    ...room.khoiDongState,
    graphicsVisible:
      typeof visible === 'boolean'
        ? visible
        : !room.khoiDongState.graphicsVisible,
  };
  broadcastKhoiDong(room);
}

function toggleKhoiDongQuestion(room: RoomSession, visible?: boolean): void {
  room.khoiDongState = {
    ...room.khoiDongState,
    questionVisible:
      typeof visible === 'boolean'
        ? visible
        : !room.khoiDongState.questionVisible,
  };
  broadcastKhoiDong(room);
}

function animateKhoiDongGraphics(room: RoomSession): void {
  room.khoiDongState = {
    ...room.khoiDongState,
    graphicsVisible: true,
    animationNonce: room.khoiDongState.animationNonce + 1,
  };
  broadcastKhoiDong(room);
}

function controlKhoiDongBuzz(
  room: RoomSession,
  action: 'open' | 'reset-open' | 'reset-lock',
): void {
  const now = Date.now();
  const perfNow = performance.now();
  if (action === 'open') {
    if (room.monitorData.buzzes.round1.length > 0) return;
    room.roundControl.buzzUnlocked.round1 = true;
    room.roundControl.buzzOpenedAt.round1 = now;
    room.buzzOpenedPerf.round1 = perfNow;
  } else if (action === 'reset-open') {
    room.monitorData.buzzes.round1 = [];
    room.roundControl.buzzUnlocked.round1 = true;
    room.roundControl.buzzOpenedAt.round1 = now;
    room.buzzOpenedPerf.round1 = perfNow;
  } else if (action === 'reset-lock') {
    room.monitorData.buzzes.round1 = [];
    room.roundControl.buzzUnlocked.round1 = false;
    room.roundControl.buzzOpenedAt.round1 = null;
    room.buzzOpenedPerf.round1 = null;
  } else {
    return;
  }

  room.updatedAt = now;
  broadcastToRoom(room, {
    type: 'monitor:updated',
    monitorData: room.monitorData,
    roundControl: room.roundControl,
    updatedAt: room.updatedAt,
  });
}

function clearVcnvTimer(room: RoomSession): void {
  if (room.vcnvTimerHandle !== null) {
    clearTimeout(room.vcnvTimerHandle);
    room.vcnvTimerHandle = null;
  }
  if (room.vcnvTickHandle !== null) {
    clearInterval(room.vcnvTickHandle);
    room.vcnvTickHandle = null;
  }
}

function getLiveVcnvState(room: RoomSession): VcnvState {
  if (room.vcnvState.timerRunning && room.vcnvEndsPerf !== null) {
    return {
      ...room.vcnvState,
      timerRemainingMs: Math.max(
        0,
        Math.round(room.vcnvEndsPerf - performance.now()),
      ),
      timerEndsAt: null,
    };
  }
  return room.vcnvState;
}

function broadcastVcnv(room: RoomSession): void {
  room.updatedAt = Date.now();
  broadcastToRoom(room, {
    type: 'vcnv:updated',
    vcnvState: getLiveVcnvState(room),
    updatedAt: room.updatedAt,
  });
}

function broadcastMonitorUpdate(room: RoomSession): void {
  room.updatedAt = Date.now();
  broadcastToRoom(room, {
    type: 'monitor:updated',
    monitorData: room.monitorData,
    roundControl: room.roundControl,
    updatedAt: room.updatedAt,
  });
}

function scheduleVcnvExpiry(room: RoomSession): void {
  clearVcnvTimer(room);
  if (!room.vcnvState.timerRunning || room.vcnvEndsPerf === null) {
    return;
  }
  const delay = Math.max(0, room.vcnvEndsPerf - performance.now());
  room.vcnvTimerHandle = setTimeout(() => {
    clearVcnvTimer(room);
    room.vcnvEndsPerf = null;
    if (!room.vcnvState.timerRunning) return;
    room.vcnvState = {
      ...room.vcnvState,
      timerRunning: false,
      timerRemainingMs: 0,
      timerEndsAt: null,
    };
    room.roundControl.answerUnlocked.round2 = false;
    room.roundControl.answerOpenedAt.round2 = null;
    room.answerOpenedPerf.round2 = null;
    broadcastMonitorUpdate(room);
    broadcastVcnv(room);
  }, delay);

  room.vcnvTickHandle = setInterval(() => {
    if (!room.vcnvState.timerRunning || room.vcnvEndsPerf === null) {
      clearVcnvTimer(room);
      return;
    }
    const remaining = Math.max(
      0,
      Math.round(room.vcnvEndsPerf - performance.now()),
    );
    if (remaining <= 0) {
      clearVcnvTimer(room);
      room.vcnvEndsPerf = null;
      room.vcnvState = {
        ...room.vcnvState,
        timerRunning: false,
        timerRemainingMs: 0,
        timerEndsAt: null,
      };
      room.roundControl.answerUnlocked.round2 = false;
      room.roundControl.answerOpenedAt.round2 = null;
      room.answerOpenedPerf.round2 = null;
      broadcastMonitorUpdate(room);
    }
    broadcastVcnv(room);
  }, 1000);
}

const VALID_VCNV_SUBVIEWS = new Set<VcnvSubView>([
  'hang-ngang',
  'cau-hoi',
  'dap-an',
  'hinh-anh',
]);

function setVcnvSubView(room: RoomSession, subView: VcnvSubView): void {
  if (!VALID_VCNV_SUBVIEWS.has(subView)) return;
  room.vcnvState = {
    ...room.vcnvState,
    subView,
    answersAnimationNonce:
      subView === 'dap-an'
        ? room.vcnvState.answersAnimationNonce + 1
        : room.vcnvState.answersAnimationNonce,
  };
  broadcastVcnv(room);
}

function toggleVcnvRowsVisible(room: RoomSession, visible?: boolean): void {
  room.vcnvState = {
    ...room.vcnvState,
    rowsVisible:
      typeof visible === 'boolean' ? visible : !room.vcnvState.rowsVisible,
  };
  broadcastVcnv(room);
}

function selectVcnvRow(room: RoomSession, rowIndex: number): void {
  if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex >= VCNV_ROW_COUNT) {
    return;
  }
  const nextStatuses = [...room.vcnvState.rowStatuses] as VcnvState['rowStatuses'];
  for (let i = 0; i < nextStatuses.length; i += 1) {
    if (nextStatuses[i] === 'selected') {
      nextStatuses[i] = 'unselected';
    }
  }
  nextStatuses[rowIndex] = 'selected';
  room.vcnvState = {
    ...room.vcnvState,
    selectedRowIndex: rowIndex,
    rowStatuses: nextStatuses,
  };
  broadcastVcnv(room);
}

function deselectVcnvRow(room: RoomSession): void {
  const idx = room.vcnvState.selectedRowIndex;
  const nextStatuses = [...room.vcnvState.rowStatuses] as VcnvState['rowStatuses'];
  if (idx !== null && idx >= 0 && idx < VCNV_ROW_COUNT) {
    if (nextStatuses[idx] === 'selected') {
      nextStatuses[idx] = 'unselected';
    }
  }
  for (let i = 0; i < nextStatuses.length; i += 1) {
    if (nextStatuses[i] === 'selected') {
      nextStatuses[i] = 'unselected';
    }
  }
  room.vcnvState = {
    ...room.vcnvState,
    selectedRowIndex: null,
    rowStatuses: nextStatuses,
  };
  broadcastVcnv(room);
}

function judgeVcnvRow(
  room: RoomSession,
  action: 'correct' | 'wrong',
  rowIndex?: number,
): void {
  const targetIdx =
    typeof rowIndex === 'number' &&
    Number.isInteger(rowIndex) &&
    rowIndex >= 0 &&
    rowIndex < VCNV_ROW_COUNT
      ? rowIndex
      : room.vcnvState.selectedRowIndex;
  if (targetIdx === null || targetIdx < 0 || targetIdx >= VCNV_ROW_COUNT) return;
  const nextStatuses = [...room.vcnvState.rowStatuses] as VcnvState['rowStatuses'];
  nextStatuses[targetIdx] = action;
  room.vcnvState = {
    ...room.vcnvState,
    rowStatuses: nextStatuses,
  };
  broadcastVcnv(room);
}

function revealAllVcnvRows(room: RoomSession): void {
  room.vcnvState = {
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
  };
  broadcastVcnv(room);
}

function resetAllVcnvRows(room: RoomSession): void {
  room.vcnvState = {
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
  };
  broadcastVcnv(room);
}

function toggleVcnvQuestionGraphic(room: RoomSession, visible?: boolean): void {
  room.vcnvState = {
    ...room.vcnvState,
    questionGraphicVisible:
      typeof visible === 'boolean'
        ? visible
        : !room.vcnvState.questionGraphicVisible,
  };
  broadcastVcnv(room);
}

function animateVcnvQuestion(room: RoomSession): void {
  room.vcnvState = {
    ...room.vcnvState,
    questionGraphicVisible: true,
    questionAnimationNonce: room.vcnvState.questionAnimationNonce + 1,
  };
  broadcastVcnv(room);
}

function toggleVcnvQuestion(room: RoomSession, visible?: boolean): void {
  room.vcnvState = {
    ...room.vcnvState,
    questionVisible:
      typeof visible === 'boolean' ? visible : !room.vcnvState.questionVisible,
  };
  broadcastVcnv(room);
}

function startVcnvTimer15s(room: RoomSession): void {
  const now = Date.now();
  const perfNow = performance.now();
  clearVcnvTimer(room);
  room.vcnvEndsPerf = perfNow + VCNV_TIMER_MS;
  room.vcnvState = {
    ...room.vcnvState,
    questionGraphicVisible: true,
    timerRunning: true,
    timerRemainingMs: VCNV_TIMER_MS,
    timerEndsAt: null,
  };
  room.roundControl.answerUnlocked.round2 = true;
  room.roundControl.answerOpenedAt.round2 = now;
  room.answerOpenedPerf.round2 = perfNow;
  broadcastMonitorUpdate(room);
  scheduleVcnvExpiry(room);
  broadcastVcnv(room);
}

function startVcnvFinal15s(room: RoomSession): void {
  const perfNow = performance.now();
  clearVcnvTimer(room);
  room.vcnvEndsPerf = perfNow + VCNV_TIMER_MS;
  room.vcnvState = {
    ...room.vcnvState,
    timerRunning: true,
    timerRemainingMs: VCNV_TIMER_MS,
    timerEndsAt: null,
  };
  scheduleVcnvExpiry(room);
  broadcastVcnv(room);
}

function closeVcnvQuestion(room: RoomSession): void {
  clearVcnvTimer(room);
  room.vcnvEndsPerf = null;
  room.vcnvState = {
    ...room.vcnvState,
    questionGraphicVisible: false,
    questionVisible: false,
    timerRunning: false,
    timerRemainingMs: VCNV_TIMER_MS,
    timerEndsAt: null,
  };
  room.monitorData.answers.round2 = [];
  room.roundControl.answerUnlocked.round2 = false;
  room.roundControl.answerOpenedAt.round2 = null;
  room.answerOpenedPerf.round2 = null;
  broadcastMonitorUpdate(room);
  broadcastVcnv(room);
}

function showVcnvAnswers(room: RoomSession): void {
  room.vcnvState = {
    ...room.vcnvState,
    subView: 'dap-an',
    answersAnimationNonce: room.vcnvState.answersAnimationNonce + 1,
  };
  broadcastVcnv(room);
}

function setVcnvLockedPlayers(
  room: RoomSession,
  lockedPlayers: boolean[],
): void {
  if (!Array.isArray(lockedPlayers) || lockedPlayers.length !== 5) return;
  room.vcnvState = {
    ...room.vcnvState,
    lockedAnswerPlayers: [
      Boolean(lockedPlayers[0]),
      Boolean(lockedPlayers[1]),
      Boolean(lockedPlayers[2]),
      Boolean(lockedPlayers[3]),
      Boolean(lockedPlayers[4]),
    ],
  };
  broadcastVcnv(room);
}

function setVcnvLockBuzzPlayer5(room: RoomSession, locked: boolean): void {
  room.vcnvState = {
    ...room.vcnvState,
    lockBuzzPlayer5: Boolean(locked),
  };
  broadcastVcnv(room);
}

function toggleVcnvPiece(room: RoomSession, pieceIndex: number): void {
  if (
    !Number.isInteger(pieceIndex) ||
    pieceIndex < 0 ||
    pieceIndex >= VCNV_ROW_COUNT
  ) {
    return;
  }
  const nextPieces = [
    ...room.vcnvState.revealedPieces,
  ] as VcnvState['revealedPieces'];
  nextPieces[pieceIndex] = !nextPieces[pieceIndex];
  room.vcnvState = {
    ...room.vcnvState,
    revealedPieces: nextPieces,
  };
  broadcastVcnv(room);
}

function setAllVcnvPieces(room: RoomSession, revealed: boolean): void {
  const val = Boolean(revealed);
  room.vcnvState = {
    ...room.vcnvState,
    revealedPieces: [val, val, val, val, val, val, val, val],
  };
  broadcastVcnv(room);
}

function randomizeVcnvPieces(room: RoomSession): void {
  room.vcnvState = {
    ...room.vcnvState,
    pieces: generateRandomVcnvPieces(),
  };
  broadcastVcnv(room);
}

function controlVcnvBuzz(
  room: RoomSession,
  action: 'open' | 'lock' | 'reset-open' | 'reset-lock',
): void {
  const now = Date.now();
  const perfNow = performance.now();
  if (action === 'open') {
    room.roundControl.buzzUnlocked.round2 = true;
    room.roundControl.buzzOpenedAt.round2 = now;
    room.buzzOpenedPerf.round2 = perfNow;
  } else if (action === 'lock') {
    room.roundControl.buzzUnlocked.round2 = false;
    room.roundControl.buzzOpenedAt.round2 = null;
    room.buzzOpenedPerf.round2 = null;
  } else if (action === 'reset-open') {
    room.monitorData.buzzes.round2 = [];
    room.roundControl.buzzUnlocked.round2 = true;
    room.roundControl.buzzOpenedAt.round2 = now;
    room.buzzOpenedPerf.round2 = perfNow;
  } else if (action === 'reset-lock') {
    room.monitorData.buzzes.round2 = [];
    room.roundControl.buzzUnlocked.round2 = false;
    room.roundControl.buzzOpenedAt.round2 = null;
    room.buzzOpenedPerf.round2 = null;
  } else {
    return;
  }
  broadcastMonitorUpdate(room);
}

function clearTangTocTimer(room: RoomSession): void {
  if (room.tangTocTimerHandle !== null) {
    clearTimeout(room.tangTocTimerHandle);
    room.tangTocTimerHandle = null;
  }
  if (room.tangTocTickHandle !== null) {
    clearInterval(room.tangTocTickHandle);
    room.tangTocTickHandle = null;
  }
}

function getLiveTangTocState(room: RoomSession): TangTocState {
  if (room.tangTocState.timerRunning && room.tangTocEndsPerf !== null) {
    return {
      ...room.tangTocState,
      timerRemainingMs: Math.max(
        0,
        Math.round(room.tangTocEndsPerf - performance.now()),
      ),
      timerEndsAt: null,
    };
  }
  return room.tangTocState;
}

function broadcastTangToc(room: RoomSession): void {
  room.updatedAt = Date.now();
  broadcastToRoom(room, {
    type: 'tangToc:updated',
    tangTocState: getLiveTangTocState(room),
    updatedAt: room.updatedAt,
  });
}

function scheduleTangTocExpiry(room: RoomSession): void {
  clearTangTocTimer(room);
  if (!room.tangTocState.timerRunning || room.tangTocEndsPerf === null) {
    return;
  }
  const delay = Math.max(0, room.tangTocEndsPerf - performance.now());
  room.tangTocTimerHandle = setTimeout(() => {
    clearTangTocTimer(room);
    room.tangTocEndsPerf = null;
    if (!room.tangTocState.timerRunning) return;
    room.tangTocState = {
      ...room.tangTocState,
      timerRunning: false,
      timerRemainingMs: 0,
      timerEndsAt: null,
    };
    room.roundControl.answerUnlocked.round3 = false;
    room.roundControl.answerOpenedAt.round3 = null;
    room.answerOpenedPerf.round3 = null;
    broadcastMonitorUpdate(room);
    broadcastTangToc(room);
  }, delay);

  room.tangTocTickHandle = setInterval(() => {
    if (!room.tangTocState.timerRunning || room.tangTocEndsPerf === null) {
      clearTangTocTimer(room);
      return;
    }
    const remaining = Math.max(
      0,
      Math.round(room.tangTocEndsPerf - performance.now()),
    );
    if (remaining <= 0) {
      clearTangTocTimer(room);
      room.tangTocEndsPerf = null;
      room.tangTocState = {
        ...room.tangTocState,
        timerRunning: false,
        timerRemainingMs: 0,
        timerEndsAt: null,
      };
      room.roundControl.answerUnlocked.round3 = false;
      room.roundControl.answerOpenedAt.round3 = null;
      room.answerOpenedPerf.round3 = null;
      broadcastMonitorUpdate(room);
    }
    broadcastTangToc(room);
  }, 1000);
}

const VALID_TANG_TOC_SUBVIEWS = new Set<TangTocSubView>(['cau-hoi', 'dap-an']);

function setTangTocSubView(room: RoomSession, subView: TangTocSubView): void {
  if (!VALID_TANG_TOC_SUBVIEWS.has(subView)) return;
  room.tangTocState = {
    ...room.tangTocState,
    subView,
    answersAnimationNonce:
      subView === 'dap-an'
        ? room.tangTocState.answersAnimationNonce + 1
        : room.tangTocState.answersAnimationNonce,
  };
  broadcastTangToc(room);
}

function selectTangTocQuestion(
  room: RoomSession,
  questionIndex: number,
): void {
  if (!Number.isInteger(questionIndex) || questionIndex < 0) return;
  clearTangTocTimer(room);
  room.tangTocEndsPerf = null;
  room.tangTocState = {
    ...room.tangTocState,
    questionIndex,
    questionVisible: true,
    mediaVisible: false,
    timerRunning: false,
    timerRemainingMs: room.tangTocState.durationSec * 1000,
    timerEndsAt: null,
  };
  room.monitorData.answers.round3 = [];
  room.roundControl.answerUnlocked.round3 = false;
  room.roundControl.answerOpenedAt.round3 = null;
  room.answerOpenedPerf.round3 = null;
  broadcastMonitorUpdate(room);
  broadcastTangToc(room);
}

function setTangTocDuration(
  room: RoomSession,
  durationSec: TangTocDurationSec,
): void {
  if (durationSec !== 20 && durationSec !== 30 && durationSec !== 40) return;
  clearTangTocTimer(room);
  room.tangTocEndsPerf = null;
  room.tangTocState = {
    ...room.tangTocState,
    durationSec,
    timerRunning: false,
    timerRemainingMs: durationSec * 1000,
    timerEndsAt: null,
  };
  broadcastTangToc(room);
}

function toggleTangTocQuestionGraphic(
  room: RoomSession,
  visible?: boolean,
): void {
  room.tangTocState = {
    ...room.tangTocState,
    questionGraphicVisible:
      typeof visible === 'boolean'
        ? visible
        : !room.tangTocState.questionGraphicVisible,
  };
  broadcastTangToc(room);
}

function animateTangTocQuestion(room: RoomSession): void {
  room.tangTocState = {
    ...room.tangTocState,
    questionGraphicVisible: true,
    questionAnimationNonce: room.tangTocState.questionAnimationNonce + 1,
  };
  broadcastTangToc(room);
}

function toggleTangTocQuestion(room: RoomSession, visible?: boolean): void {
  room.tangTocState = {
    ...room.tangTocState,
    questionVisible:
      typeof visible === 'boolean'
        ? visible
        : !room.tangTocState.questionVisible,
  };
  broadcastTangToc(room);
}

function toggleTangTocMedia(room: RoomSession, visible?: boolean): void {
  room.tangTocState = {
    ...room.tangTocState,
    mediaVisible:
      typeof visible === 'boolean' ? visible : !room.tangTocState.mediaVisible,
  };
  broadcastTangToc(room);
}

function startTangTocCountdown(
  room: RoomSession,
  showAndPlayMedia: boolean,
): void {
  const now = Date.now();
  const perfNow = performance.now();
  const durationMs = room.tangTocState.durationSec * 1000;
  clearTangTocTimer(room);
  room.tangTocEndsPerf = perfNow + durationMs;
  room.tangTocState = {
    ...room.tangTocState,
    questionGraphicVisible: true,
    questionVisible: showAndPlayMedia ? true : room.tangTocState.questionVisible,
    mediaVisible: showAndPlayMedia ? true : room.tangTocState.mediaVisible,
    mediaPlayNonce: showAndPlayMedia
      ? room.tangTocState.mediaPlayNonce + 1
      : room.tangTocState.mediaPlayNonce,
    timerRunning: true,
    timerRemainingMs: durationMs,
    timerEndsAt: null,
  };
  room.roundControl.answerUnlocked.round3 = true;
  room.roundControl.answerOpenedAt.round3 = now;
  room.answerOpenedPerf.round3 = perfNow;
  broadcastMonitorUpdate(room);
  scheduleTangTocExpiry(room);
  broadcastTangToc(room);
}

function closeTangTocQuestion(room: RoomSession): void {
  clearTangTocTimer(room);
  room.tangTocEndsPerf = null;
  room.tangTocState = {
    ...room.tangTocState,
    questionGraphicVisible: false,
    questionVisible: false,
    mediaVisible: false,
    timerRunning: false,
    timerRemainingMs: room.tangTocState.durationSec * 1000,
    timerEndsAt: null,
  };
  room.monitorData.answers.round3 = [];
  room.roundControl.answerUnlocked.round3 = false;
  room.roundControl.answerOpenedAt.round3 = null;
  room.answerOpenedPerf.round3 = null;
  broadcastMonitorUpdate(room);
  broadcastTangToc(room);
}

function showTangTocAnswers(room: RoomSession): void {
  room.tangTocState = {
    ...room.tangTocState,
    subView: 'dap-an',
    answersAnimationNonce: room.tangTocState.answersAnimationNonce + 1,
  };
  broadcastTangToc(room);
}

function clearVeDichTimer(room: RoomSession): void {
  if (room.veDichTimerHandle) {
    clearTimeout(room.veDichTimerHandle);
    room.veDichTimerHandle = null;
  }
  if (room.veDichTickHandle) {
    clearInterval(room.veDichTickHandle);
    room.veDichTickHandle = null;
  }
}

function getLiveVeDichState(room: RoomSession): VeDichState {
  const timerRemainingMs =
    room.veDichState.timerRunning && room.veDichEndsPerf !== null
      ? Math.max(0, Math.round(room.veDichEndsPerf - performance.now()))
      : room.veDichState.timerRemainingMs;
  const mediaPositionMs =
    room.veDichState.mediaPlaying && room.veDichMediaStartedPerf !== null
      ? Math.max(0, Math.round(performance.now() - room.veDichMediaStartedPerf))
      : room.veDichState.mediaPositionMs;

  if (
    (room.veDichState.timerRunning && room.veDichEndsPerf !== null) ||
    (room.veDichState.mediaPlaying && room.veDichMediaStartedPerf !== null)
  ) {
    return {
      ...room.veDichState,
      mediaPositionMs,
      timerRemainingMs,
      timerEndsAt: null,
    };
  }
  return room.veDichState;
}

function broadcastVeDich(room: RoomSession): void {
  room.updatedAt = Date.now();
  broadcastToRoom(room, {
    type: 'veDich:updated',
    veDichState: getLiveVeDichState(room),
    updatedAt: room.updatedAt,
  });
}

function scheduleVeDichExpiry(room: RoomSession): void {
  clearVeDichTimer(room);
  if (!room.veDichState.timerRunning || room.veDichEndsPerf === null) {
    return;
  }
  const delay = Math.max(0, room.veDichEndsPerf - performance.now());
  room.veDichTimerHandle = setTimeout(() => {
    if (!room.veDichState.timerRunning) return;
    const finishedMode = room.veDichTimerMode;
    clearVeDichTimer(room);
    room.veDichEndsPerf = null;
    room.veDichTimerMode = null;
    room.veDichState = {
      ...room.veDichState,
      timerRunning: false,
      timerRemainingMs: 0,
      timerEndsAt: null,
    };
    if (finishedMode === 'answer') {
      room.roundControl.answerUnlocked.round4 = false;
      room.roundControl.answerOpenedAt.round4 = null;
      room.answerOpenedPerf.round4 = null;
      broadcastMonitorUpdate(room);
    } else if (finishedMode === 'buzz') {
      room.roundControl.buzzUnlocked.round4 = false;
      room.roundControl.buzzOpenedAt.round4 = null;
      room.buzzOpenedPerf.round4 = null;
      broadcastMonitorUpdate(room);
    }
    broadcastVeDich(room);
  }, delay);

  room.veDichTickHandle = setInterval(() => {
    if (!room.veDichState.timerRunning || room.veDichEndsPerf === null) {
      clearVeDichTimer(room);
      return;
    }
    const remaining = Math.max(
      0,
      Math.round(room.veDichEndsPerf - performance.now()),
    );
    if (remaining <= 0) {
      const finishedMode = room.veDichTimerMode;
      clearVeDichTimer(room);
      room.veDichEndsPerf = null;
      room.veDichTimerMode = null;
      room.veDichState = {
        ...room.veDichState,
        timerRunning: false,
        timerRemainingMs: 0,
        timerEndsAt: null,
      };
      if (finishedMode === 'answer') {
        room.roundControl.answerUnlocked.round4 = false;
        room.roundControl.answerOpenedAt.round4 = null;
        room.answerOpenedPerf.round4 = null;
        broadcastMonitorUpdate(room);
      } else if (finishedMode === 'buzz') {
        room.roundControl.buzzUnlocked.round4 = false;
        room.roundControl.buzzOpenedAt.round4 = null;
        room.buzzOpenedPerf.round4 = null;
        broadcastMonitorUpdate(room);
      }
    }
    broadcastVeDich(room);
  }, 1000);
}

const VALID_VE_DICH_SUBVIEWS = new Set<VeDichSubView>([
  'bang',
  'cau-hoi',
  'media',
  'dap-an',
]);

function setVeDichSubView(room: RoomSession, subView: VeDichSubView): void {
  if (!VALID_VE_DICH_SUBVIEWS.has(subView)) return;
  if (subView !== 'media') {
    room.veDichMediaStartedPerf = null;
  }
  room.veDichState = {
    ...room.veDichState,
    subView,
    mediaPlaying: subView === 'media' ? room.veDichState.mediaPlaying : false,
    mediaPositionMs:
      subView === 'media' ? room.veDichState.mediaPositionMs : 0,
    answersAnimationNonce:
      subView === 'dap-an'
        ? room.veDichState.answersAnimationNonce + 1
        : room.veDichState.answersAnimationNonce,
  };
  broadcastVeDich(room);
}

function setVeDichMode(room: RoomSession, mode: VeDichMode): void {
  if (mode !== 'tan-cong' && mode !== 'phong-thu') return;
  room.veDichState = {
    ...room.veDichState,
    mode,
  };
  broadcastVeDich(room);
}

function setVeDichBoardMusic(
  room: RoomSession,
  boardMusic: VeDichBoardMusic,
): void {
  if (boardMusic !== 'music1' && boardMusic !== 'music2') return;
  room.veDichState = {
    ...room.veDichState,
    boardMusic,
  };
  broadcastVeDich(room);
}

function setVeDichQuestionMusic(
  room: RoomSession,
  questionMusic: VeDichQuestionMusic,
): void {
  if (questionMusic !== 'music1' && questionMusic !== 'music2') return;
  room.veDichState = {
    ...room.veDichState,
    questionMusic,
  };
  broadcastVeDich(room);
}

function selectVeDichPlayer(room: RoomSession, playerIndex: number): void {
  if (!Number.isInteger(playerIndex) || playerIndex < 0 || playerIndex > 4) {
    return;
  }
  room.veDichState = {
    ...room.veDichState,
    selectedPlayerIndex: playerIndex,
    starSelected: false,
  };
  broadcastVeDich(room);
}

function selectVeDichBoardCell(room: RoomSession, cellIndex: number): void {
  if (
    !Number.isInteger(cellIndex) ||
    cellIndex < 0 ||
    cellIndex >= VE_DICH_BOARD_CELL_COUNT
  ) {
    return;
  }
  clearVeDichTimer(room);
  room.veDichEndsPerf = null;
  room.veDichTimerMode = null;
  room.veDichMediaStartedPerf = null;
  const nextRevealed = [...room.veDichState.revealedBoardCells];
  nextRevealed[cellIndex] = true;
  room.veDichState = {
    ...room.veDichState,
    questionIndex: cellIndex,
    questionVisible: true,
    mediaVisible: false,
    mediaPlaying: false,
    mediaPositionMs: 0,
    revealedBoardCells: nextRevealed,
    timerRunning: false,
    timerRemainingMs: (room.veDichState.clockDurationSec ?? 15) * 1000,
    timerEndsAt: null,
  };
  broadcastVeDich(room);
}

function resetVeDichBoard(room: RoomSession): void {
  room.veDichState = {
    ...room.veDichState,
    questionIndex: -1,
    starSelected: false,
    revealedBoardCells: Array.from(
      { length: VE_DICH_BOARD_CELL_COUNT },
      () => false,
    ),
  };
  broadcastVeDich(room);
}

function toggleVeDichBoardGraphic(room: RoomSession, visible?: boolean): void {
  room.veDichState = {
    ...room.veDichState,
    boardGraphicVisible:
      typeof visible === 'boolean'
        ? visible
        : !room.veDichState.boardGraphicVisible,
  };
  broadcastVeDich(room);
}

function animateVeDichBoard(room: RoomSession): void {
  room.veDichState = {
    ...room.veDichState,
    boardGraphicVisible: true,
    boardAnimationNonce: room.veDichState.boardAnimationNonce + 1,
  };
  broadcastVeDich(room);
}

function selectVeDichQuestion(room: RoomSession, questionIndex: number): void {
  if (!Number.isInteger(questionIndex) || questionIndex < 0) return;
  clearVeDichTimer(room);
  room.veDichEndsPerf = null;
  room.veDichTimerMode = null;
  room.veDichMediaStartedPerf = null;
  room.veDichState = {
    ...room.veDichState,
    questionIndex,
    questionVisible: true,
    mediaVisible: false,
    mediaPlaying: false,
    mediaPositionMs: 0,
    timerRunning: false,
    timerRemainingMs: (room.veDichState.clockDurationSec ?? 15) * 1000,
    timerEndsAt: null,
  };
  broadcastVeDich(room);
}

function toggleVeDichQuestionGraphic(
  room: RoomSession,
  visible?: boolean,
): void {
  room.veDichState = {
    ...room.veDichState,
    questionGraphicVisible:
      typeof visible === 'boolean'
        ? visible
        : !room.veDichState.questionGraphicVisible,
  };
  broadcastVeDich(room);
}

function animateVeDichQuestion(room: RoomSession): void {
  room.veDichState = {
    ...room.veDichState,
    questionGraphicVisible: true,
    questionAnimationNonce: room.veDichState.questionAnimationNonce + 1,
  };
  broadcastVeDich(room);
}

function toggleVeDichQuestion(room: RoomSession, visible?: boolean): void {
  room.veDichState = {
    ...room.veDichState,
    questionVisible:
      typeof visible === 'boolean'
        ? visible
        : !room.veDichState.questionVisible,
  };
  broadcastVeDich(room);
}

function toggleVeDichMedia(room: RoomSession, visible?: boolean): void {
  const nextVisible =
    typeof visible === 'boolean' ? visible : !room.veDichState.mediaVisible;
  if (!nextVisible) {
    room.veDichMediaStartedPerf = null;
  }
  room.veDichState = {
    ...room.veDichState,
    mediaVisible: nextVisible,
    mediaPlaying: nextVisible ? room.veDichState.mediaPlaying : false,
    mediaPositionMs: nextVisible ? room.veDichState.mediaPositionMs : 0,
  };
  broadcastVeDich(room);
}

function playVeDichMedia(room: RoomSession): void {
  room.veDichMediaStartedPerf = performance.now();
  room.veDichState = {
    ...room.veDichState,
    mediaVisible: true,
    mediaPlaying: true,
    mediaPlayNonce: room.veDichState.mediaPlayNonce + 1,
    mediaPositionMs: 0,
  };
  broadcastVeDich(room);
}

function startVeDichCountdown(
  room: RoomSession,
  durationSec: 5 | 10 | 15 | 20 | 30,
  mode: 'think' | 'answer' | 'buzz',
): void {
  if (
    durationSec !== 5 &&
    durationSec !== 10 &&
    durationSec !== 15 &&
    durationSec !== 20 &&
    durationSec !== 30
  ) {
    return;
  }
  const now = Date.now();
  const perfNow = performance.now();
  const durationMs = durationSec * 1000;
  clearVeDichTimer(room);
  room.veDichEndsPerf = perfNow + durationMs;
  room.veDichTimerMode = mode;
  room.veDichState = {
    ...room.veDichState,
    questionGraphicVisible: true,
    timerRunning: true,
    timerRemainingMs: durationMs,
    timerEndsAt: null,
  };
  if (mode === 'answer') {
    room.roundControl.answerUnlocked.round4 = true;
    room.roundControl.answerOpenedAt.round4 = now;
    room.answerOpenedPerf.round4 = perfNow;
    broadcastMonitorUpdate(room);
  } else if (mode === 'buzz') {
    room.monitorData.buzzes.round4 = [];
    room.roundControl.buzzUnlocked.round4 = true;
    room.roundControl.buzzOpenedAt.round4 = now;
    room.buzzOpenedPerf.round4 = perfNow;
    broadcastMonitorUpdate(room);
  }
  scheduleVeDichExpiry(room);
  broadcastVeDich(room);
}

function setVeDichClockDuration(
  room: RoomSession,
  durationSec: VeDichClockDurationSec,
): void {
  if (
    durationSec !== 10 &&
    durationSec !== 15 &&
    durationSec !== 20 &&
    durationSec !== 30
  ) {
    return;
  }
  clearVeDichTimer(room);
  room.veDichEndsPerf = null;
  room.veDichTimerMode = null;
  room.veDichState = {
    ...room.veDichState,
    clockDurationSec: durationSec,
    timerRunning: false,
    timerRemainingMs: durationSec * 1000,
    timerEndsAt: null,
  };
  broadcastVeDich(room);
}

function setVeDichLockedBuzzPlayers(
  room: RoomSession,
  lockedPlayers: boolean[],
): void {
  if (!Array.isArray(lockedPlayers) || lockedPlayers.length !== 5) return;
  room.veDichState = {
    ...room.veDichState,
    lockedBuzzPlayers: [
      Boolean(lockedPlayers[0]),
      Boolean(lockedPlayers[1]),
      Boolean(lockedPlayers[2]),
      Boolean(lockedPlayers[3]),
      Boolean(lockedPlayers[4]),
    ],
  };
  broadcastVeDich(room);
}

function toggleVeDichStar(room: RoomSession, selected?: boolean): void {
  room.veDichState = {
    ...room.veDichState,
    starSelected:
      typeof selected === 'boolean' ? selected : !room.veDichState.starSelected,
  };
  broadcastVeDich(room);
}

function closeVeDichQuestion(room: RoomSession): void {
  clearVeDichTimer(room);
  room.veDichEndsPerf = null;
  room.veDichTimerMode = null;
  room.veDichMediaStartedPerf = null;
  room.veDichState = {
    ...room.veDichState,
    questionGraphicVisible: false,
    questionVisible: false,
    mediaVisible: false,
    mediaPlaying: false,
    mediaPositionMs: 0,
    starSelected: false,
    timerRunning: false,
    timerRemainingMs: (room.veDichState.clockDurationSec ?? 15) * 1000,
    timerEndsAt: null,
  };
  room.monitorData.answers.round4 = [];
  room.roundControl.answerUnlocked.round4 = false;
  room.roundControl.answerOpenedAt.round4 = null;
  room.answerOpenedPerf.round4 = null;
  room.monitorData.buzzes.round4 = [];
  room.roundControl.buzzUnlocked.round4 = false;
  room.roundControl.buzzOpenedAt.round4 = null;
  room.buzzOpenedPerf.round4 = null;
  broadcastMonitorUpdate(room);
  broadcastVeDich(room);
}

function showVeDichAnswers(room: RoomSession): void {
  room.veDichState = {
    ...room.veDichState,
    subView: 'dap-an',
    answersAnimationNonce: room.veDichState.answersAnimationNonce + 1,
  };
  broadcastVeDich(room);
}

function clearChpTimer(room: RoomSession): void {
  if (room.chpTimerHandle !== null) {
    clearTimeout(room.chpTimerHandle);
    room.chpTimerHandle = null;
  }
  if (room.chpTickHandle !== null) {
    clearInterval(room.chpTickHandle);
    room.chpTickHandle = null;
  }
}

function getLiveChpState(room: RoomSession): ChpState {
  if (room.chpState.timerRunning && room.chpEndsPerf !== null) {
    return {
      ...room.chpState,
      timerRemainingMs: Math.max(
        0,
        Math.round(room.chpEndsPerf - performance.now()),
      ),
      timerEndsAt: null,
    };
  }
  return room.chpState;
}

function broadcastChp(room: RoomSession): void {
  room.updatedAt = Date.now();
  broadcastToRoom(room, {
    type: 'chp:updated',
    chpState: getLiveChpState(room),
    updatedAt: room.updatedAt,
  });
}

function scheduleChpExpiry(room: RoomSession): void {
  clearChpTimer(room);
  if (!room.chpState.timerRunning || room.chpEndsPerf === null) {
    return;
  }
  const delay = Math.max(0, room.chpEndsPerf - performance.now());
  room.chpTimerHandle = setTimeout(() => {
    clearChpTimer(room);
    room.chpEndsPerf = null;
    if (!room.chpState.timerRunning) return;
    room.chpState = {
      ...room.chpState,
      timerRunning: false,
      timerRemainingMs: 0,
      timerEndsAt: null,
    };
    room.roundControl.buzzUnlocked.chp = false;
    room.roundControl.buzzOpenedAt.chp = null;
    room.buzzOpenedPerf.chp = null;
    broadcastMonitorUpdate(room);
    broadcastChp(room);
  }, delay);

  room.chpTickHandle = setInterval(() => {
    if (!room.chpState.timerRunning || room.chpEndsPerf === null) {
      clearChpTimer(room);
      return;
    }
    const remaining = Math.max(
      0,
      Math.round(room.chpEndsPerf - performance.now()),
    );
    if (remaining <= 0) {
      clearChpTimer(room);
      room.chpEndsPerf = null;
      room.chpState = {
        ...room.chpState,
        timerRunning: false,
        timerRemainingMs: 0,
        timerEndsAt: null,
      };
      room.roundControl.buzzUnlocked.chp = false;
      room.roundControl.buzzOpenedAt.chp = null;
      room.buzzOpenedPerf.chp = null;
      broadcastMonitorUpdate(room);
    }
    broadcastChp(room);
  }, 1000);
}

function toggleChpQuestionGraphic(room: RoomSession, visible?: boolean): void {
  const nextVisible =
    typeof visible === 'boolean'
      ? visible
      : !room.chpState.questionGraphicVisible;
  room.chpState = {
    ...room.chpState,
    questionGraphicVisible: nextVisible,
    questionAnimationNonce:
      nextVisible && !room.chpState.questionGraphicVisible
        ? room.chpState.questionAnimationNonce + 1
        : room.chpState.questionAnimationNonce,
  };
  broadcastChp(room);
}

function toggleChpQuestion(room: RoomSession, visible?: boolean): void {
  room.chpState = {
    ...room.chpState,
    questionVisible:
      typeof visible === 'boolean' ? visible : !room.chpState.questionVisible,
  };
  broadcastChp(room);
}

function setChpVisiblePlayers(
  room: RoomSession,
  visiblePlayers: boolean[],
): void {
  if (!Array.isArray(visiblePlayers) || visiblePlayers.length !== 5) return;
  room.chpState = {
    ...room.chpState,
    visiblePlayers: [
      Boolean(visiblePlayers[0]),
      Boolean(visiblePlayers[1]),
      Boolean(visiblePlayers[2]),
      Boolean(visiblePlayers[3]),
      Boolean(visiblePlayers[4]),
    ],
  };
  broadcastChp(room);
}

function setChpLockedBuzzPlayers(
  room: RoomSession,
  lockedPlayers: boolean[],
): void {
  if (!Array.isArray(lockedPlayers) || lockedPlayers.length !== 5) return;
  room.chpState = {
    ...room.chpState,
    lockedBuzzPlayers: [
      Boolean(lockedPlayers[0]),
      Boolean(lockedPlayers[1]),
      Boolean(lockedPlayers[2]),
      Boolean(lockedPlayers[3]),
      Boolean(lockedPlayers[4]),
    ],
  };
  broadcastChp(room);
}

function controlChpTimer(
  room: RoomSession,
  action: 'start15s' | 'pause' | 'resume',
): void {
  const now = Date.now();
  const perfNow = performance.now();

  if (action === 'start15s') {
    clearChpTimer(room);
    room.chpEndsPerf = perfNow + CHP_TIMER_MS;
    room.chpState = {
      ...room.chpState,
      questionGraphicVisible: true,
      attemptedBuzzPlayers: [false, false, false, false, false],
      activeBuzzPlayerIndex: null,
      timerRunning: true,
      timerRemainingMs: CHP_TIMER_MS,
      timerEndsAt: null,
    };
    room.monitorData.buzzes.chp = [];
    room.roundControl.buzzUnlocked.chp = true;
    room.roundControl.buzzOpenedAt.chp = now;
    room.buzzOpenedPerf.chp = perfNow;
    broadcastMonitorUpdate(room);
    scheduleChpExpiry(room);
    broadcastChp(room);
    return;
  }

  if (action === 'pause') {
    clearChpTimer(room);
    const remaining =
      room.chpState.timerRunning && room.chpEndsPerf !== null
        ? Math.max(0, Math.round(room.chpEndsPerf - perfNow))
        : room.chpState.timerRemainingMs;
    room.chpEndsPerf = null;
    room.chpState = {
      ...room.chpState,
      timerRunning: false,
      timerRemainingMs: remaining,
      timerEndsAt: null,
    };
    room.roundControl.buzzUnlocked.chp = false;
    room.roundControl.buzzOpenedAt.chp = null;
    room.buzzOpenedPerf.chp = null;
    broadcastMonitorUpdate(room);
    broadcastChp(room);
    return;
  }

  if (action === 'resume') {
    clearChpTimer(room);
    const hasRemaining = room.chpState.timerRemainingMs > 0;
    room.chpEndsPerf = hasRemaining
      ? perfNow + room.chpState.timerRemainingMs
      : null;
    room.chpState = {
      ...room.chpState,
      activeBuzzPlayerIndex: null,
      timerRunning: hasRemaining,
      timerEndsAt: null,
    };
    room.roundControl.buzzUnlocked.chp = true;
    room.roundControl.buzzOpenedAt.chp = now;
    room.buzzOpenedPerf.chp = perfNow;
    broadcastMonitorUpdate(room);
    if (hasRemaining) {
      scheduleChpExpiry(room);
    }
    broadcastChp(room);
  }
}

function closeChpQuestion(room: RoomSession): void {
  clearChpTimer(room);
  room.chpEndsPerf = null;
  room.chpState = {
    ...room.chpState,
    questionGraphicVisible: false,
    questionVisible: false,
    attemptedBuzzPlayers: [false, false, false, false, false],
    activeBuzzPlayerIndex: null,
    timerRunning: false,
    timerRemainingMs: CHP_TIMER_MS,
    timerEndsAt: null,
  };
  room.monitorData.buzzes.chp = [];
  room.roundControl.buzzUnlocked.chp = false;
  room.roundControl.buzzOpenedAt.chp = null;
  room.buzzOpenedPerf.chp = null;
  broadcastMonitorUpdate(room);
  broadcastChp(room);
}

function nextChpQuestion(room: RoomSession, questionIndex?: number): void {
  clearChpTimer(room);
  room.chpEndsPerf = null;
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
  room.chpState = {
    ...room.chpState,
    questionIndex: nextIdx,
    questionVisible: false,
    attemptedBuzzPlayers: [false, false, false, false, false],
    activeBuzzPlayerIndex: null,
    timerRunning: false,
    timerRemainingMs: CHP_TIMER_MS,
    timerEndsAt: null,
  };
  room.monitorData.buzzes.chp = [];
  room.roundControl.buzzUnlocked.chp = false;
  room.roundControl.buzzOpenedAt.chp = null;
  room.buzzOpenedPerf.chp = null;
  broadcastMonitorUpdate(room);
  broadcastChp(room);
}

app.get('/api/supabase-config', (_req, res) => {
  const rawUrl = (
    process.env.VITE_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    ''
  ).trim();
  const rawAnonKey = (
    process.env.VITE_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();
  let validUrl: string | null = null;
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        validUrl = rawUrl;
      }
    } catch {
      validUrl = null;
    }
  }
  res.json({
    url: validUrl,
    anonKey: validUrl && rawAnonKey ? rawAnonKey : null,
  });
});

app.post('/api/rooms', (_req, res) => {
  evictIdleRoomIfNeeded();
  const roomId = generateUniqueRoomId();
  const playerPasswords = generatePlayerPasswords();
  const room = createRoomSession(roomId, playerPasswords);
  rooms.set(roomId, room);
  res.status(201).json({
    roomId,
    playerPasswords,
  });
});

app.get('/api/state', (req, res) => {
  const room = resolveRoom(req.query.roomid);
  if (!room) {
    res.status(404).json({ error: 'Room not found' });
    return;
  }

  const screen = typeof req.query.screen === 'string' ? req.query.screen.trim() : '';
  const providedAuth =
    req.header('x-player-auth') ??
    (typeof req.query.auth === 'string' ? req.query.auth : '');

  if (
    room.roomId !== DEFAULT_ROOM_ID &&
    getPlayerIndexFromScreen(screen) !== null &&
    !verifyPlayerAuth(room, screen, providedAuth)
  ) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  room.lastActivityAt = Date.now();
  res.json({
    roomId: room.roomId === DEFAULT_ROOM_ID ? null : room.roomId,
    view: room.currentView,
    showData: room.showData,
    monitorData: room.monitorData,
    roundControl: room.roundControl,
    khoiDongState: getLiveKhoiDongState(room),
    vcnvState: getLiveVcnvState(room),
    tangTocState: getLiveTangTocState(room),
    veDichState: getLiveVeDichState(room),
    chpState: getLiveChpState(room),
    updatedAt: room.updatedAt,
    connectedScreens: getConnectedScreens(room),
  });
});

app.post('/api/view', (req, res) => {
  const room = resolveRoom(req.body?.roomId ?? req.query.roomid);
  if (!room) {
    res.status(404).json({ error: 'Room not found' });
    return;
  }
  const nextView = req.body?.view;
  if (!isValidViewId(nextView)) {
    res.status(400).json({ error: 'Invalid view id' });
    return;
  }
  room.lastActivityAt = Date.now();
  setCurrentView(room, nextView);
  res.json({
    view: room.currentView,
    updatedAt: room.updatedAt,
  });
});

app.post('/api/show-data', (req, res) => {
  const room = resolveRoom(req.body?.roomId ?? req.query.roomid);
  if (!room) {
    res.status(404).json({ error: 'Room not found' });
    return;
  }
  const patch = req.body;
  if (!patch || typeof patch !== 'object') {
    res.status(400).json({ error: 'Invalid show data payload' });
    return;
  }
  room.lastActivityAt = Date.now();
  updateShowData(room, patch as Partial<ShowData>);
  res.json({
    showData: room.showData,
    updatedAt: room.updatedAt,
  });
});

app.post('/api/audio/play', (req, res) => {
  const room = resolveRoom(req.body?.roomId ?? req.query.roomid);
  if (!room) {
    res.status(404).json({ error: 'Room not found' });
    return;
  }
  const src = req.body?.src;
  const playbackId =
    typeof req.body?.playbackId === 'string' && req.body.playbackId.trim()
      ? req.body.playbackId.trim().slice(0, 100)
      : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  if (!isAllowedMediaPath(src)) {
    res.status(400).json({ error: 'Invalid audio path' });
    return;
  }

  room.lastActivityAt = Date.now();
  broadcastAudioPlay(room, src, playbackId);
  res.json({ ok: true, src, playbackId });
});

app.post('/api/audio/command', (req, res) => {
  const room = resolveRoom(req.body?.roomId ?? req.query.roomid);
  if (!room) {
    res.status(404).json({ error: 'Room not found' });
    return;
  }
  const cmd = sanitizeAudioCommand(req.body);
  if (!cmd) {
    res.status(400).json({ error: 'Invalid audio command' });
    return;
  }
  room.lastActivityAt = Date.now();
  broadcastAudioCommand(room, cmd);
  res.json({ ok: true, command: cmd });
});

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    next();
    return;
  }
  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(req.path);
  } catch {
    next();
    return;
  }
  const segments = decodedPath.split('/').filter(Boolean);
  let resolvedPath: string;
  if (segments.length === 1) {
    const rootFile = segments[0];
    if (!(ROOT_MEDIA_FILES as readonly string[]).includes(rootFile)) {
      next();
      return;
    }
    resolvedPath = path.resolve(__dirname, rootFile);
    const relCheck = path.relative(__dirname, resolvedPath);
    if (relCheck.startsWith('..') || path.isAbsolute(relCheck)) {
      res.status(403).end();
      return;
    }
  } else if (segments.length >= 2) {
    const rootFolder = segments[0];
    if (!(MEDIA_DIRECTORIES as readonly string[]).includes(rootFolder)) {
      next();
      return;
    }

    const folderDir = path.resolve(__dirname, rootFolder);
    const relativeFile = segments.slice(1).join('/');
    resolvedPath = path.resolve(folderDir, relativeFile);
    const relCheck = path.relative(folderDir, resolvedPath);
    if (relCheck.startsWith('..') || path.isAbsolute(relCheck)) {
      res.status(403).end();
      return;
    }
  } else {
    next();
    return;
  }

  fs.stat(resolvedPath, (err, stats) => {
    if (err || !stats.isFile()) {
      next();
      return;
    }
    const ext = path.extname(resolvedPath).toLowerCase();
    const contentType =
      ext === '.ogg'
        ? 'audio/ogg'
        : ext === '.mpeg' || ext === '.mp3'
          ? 'audio/mpeg'
          : ext === '.wav'
            ? 'audio/wav'
            : undefined;
    res.sendFile(resolvedPath, {
      headers: contentType ? { 'Content-Type': contentType } : undefined,
    });
  });
});

function detachSocketFromCurrentRoom(ws: WebSocket): void {
  const prevRoom = wsToRoom.get(ws);
  if (!prevRoom) return;
  prevRoom.clients.delete(ws);
  wsToRoom.delete(ws);
  broadcastToRoom(prevRoom, {
    type: 'presence:update',
    connectedScreens: getConnectedScreens(prevRoom),
  });
}

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw.toString()) as Record<string, unknown>;
    } catch {
      return;
    }

    if (msg.type === 'ping') {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'pong' }));
      }
      return;
    }

    if (msg.type === 'client:register' && typeof msg.screen === 'string') {
      const targetRoom = resolveRoom(msg.roomId);
      if (!targetRoom) {
        detachSocketFromCurrentRoom(ws);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'room:not-found' }));
        }
        return;
      }

      const sanitized = msg.screen.trim().slice(0, 40) || 'unknown';
      if (!verifyPlayerAuth(targetRoom, sanitized, msg.auth)) {
        detachSocketFromCurrentRoom(ws);
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'auth:error' }));
        }
        return;
      }

      const prevRoom = wsToRoom.get(ws);
      if (prevRoom && prevRoom !== targetRoom) {
        detachSocketFromCurrentRoom(ws);
      }

      const playerIndex = getPlayerIndexFromScreen(sanitized);
      targetRoom.clients.set(ws, {
        screen: sanitized,
        roomId: targetRoom.roomId,
        playerIndex,
        authenticated: true,
      });
      wsToRoom.set(ws, targetRoom);
      targetRoom.lastActivityAt = Date.now();

      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'state:init',
            roomId:
              targetRoom.roomId === DEFAULT_ROOM_ID ? null : targetRoom.roomId,
            view: targetRoom.currentView,
            showData: targetRoom.showData,
            monitorData: targetRoom.monitorData,
            roundControl: targetRoom.roundControl,
            khoiDongState: getLiveKhoiDongState(targetRoom),
            vcnvState: getLiveVcnvState(targetRoom),
            tangTocState: getLiveTangTocState(targetRoom),
            veDichState: getLiveVeDichState(targetRoom),
            chpState: getLiveChpState(targetRoom),
            updatedAt: targetRoom.updatedAt,
            connectedScreens: getConnectedScreens(targetRoom),
          }),
        );
      }

      broadcastToRoom(targetRoom, {
        type: 'presence:update',
        connectedScreens: getConnectedScreens(targetRoom),
      });
      return;
    }

    const room = wsToRoom.get(ws);
    const meta = room?.clients.get(ws);
    if (!room || !meta || !meta.authenticated) {
      return;
    }

    room.lastActivityAt = Date.now();

    // Players may only submit buzzes and answers for their own bound playerIndex
    if (meta.playerIndex !== null) {
      if (msg.type === 'monitor:buzz') {
        recordBuzz(
          room,
          msg.round as BuzzRoundKey,
          meta.playerIndex,
          msg.timeMs !== undefined ? Number(msg.timeMs) : undefined,
        );
      } else if (msg.type === 'monitor:answer') {
        recordAnswer(
          room,
          msg.round as AnswerRoundKey,
          meta.playerIndex,
          msg.answer,
          msg.timeMs !== undefined ? Number(msg.timeMs) : undefined,
        );
      }
      return;
    }

    // Only authenticated Controller sockets may mutate room state or trigger audio
    if (meta.screen !== 'Controller') {
      return;
    }

    if (msg.type === 'view:set' && isValidViewId(msg.view)) {
      setCurrentView(room, msg.view);
      return;
    }

    if (
      msg.type === 'data:update' &&
      msg.patch &&
      typeof msg.patch === 'object'
    ) {
      updateShowData(room, msg.patch as Partial<ShowData>);
      return;
    }

    if (msg.type === 'monitor:set-lock') {
      if (
        (msg.kind === 'answer' || msg.kind === 'buzz') &&
        typeof msg.round === 'string' &&
        typeof msg.unlocked === 'boolean'
      ) {
        setRoundLock(room, msg.kind, msg.round, msg.unlocked);
      }
      return;
    }

    if (msg.type === 'monitor:clear') {
      clearMonitorRound(
        room,
        (msg.target as 'buzz' | 'answer' | 'all') ?? 'all',
        typeof msg.round === 'string' ? msg.round : undefined,
      );
      return;
    }

    if (msg.type === 'khoiDong:select-turn') {
      if (msg.turnType === 'individual' || msg.turnType === 'common') {
        selectKhoiDongTurn(
          room,
          msg.turnType,
          msg.playerIndex !== undefined ? Number(msg.playerIndex) : undefined,
        );
      }
      return;
    }

    if (msg.type === 'khoiDong:timer') {
      if (
        msg.action === 'start' ||
        msg.action === 'pause' ||
        msg.action === 'reset'
      ) {
        controlKhoiDongTimer(room, msg.action);
      }
      return;
    }

    if (msg.type === 'khoiDong:judge') {
      if (
        msg.action === 'correct' ||
        msg.action === 'wrong' ||
        msg.action === 'skip'
      ) {
        judgeKhoiDong(
          room,
          msg.action,
          msg.targetPlayerIndex !== undefined
            ? Number(msg.targetPlayerIndex)
            : undefined,
        );
      }
      return;
    }

    if (msg.type === 'khoiDong:toggle-graphics') {
      toggleKhoiDongGraphics(
        room,
        typeof msg.visible === 'boolean' ? msg.visible : undefined,
      );
      return;
    }

    if (msg.type === 'khoiDong:toggle-question') {
      toggleKhoiDongQuestion(
        room,
        typeof msg.visible === 'boolean' ? msg.visible : undefined,
      );
      return;
    }

    if (msg.type === 'khoiDong:animate-graphics') {
      animateKhoiDongGraphics(room);
      return;
    }

    if (msg.type === 'khoiDong:buzz') {
      if (
        msg.action === 'open' ||
        msg.action === 'reset-open' ||
        msg.action === 'reset-lock'
      ) {
        controlKhoiDongBuzz(room, msg.action);
      }
      return;
    }

    if (msg.type === 'vcnv:set-subview' && typeof msg.subView === 'string') {
      setVcnvSubView(room, msg.subView as VcnvSubView);
      return;
    }

    if (msg.type === 'vcnv:toggle-rows') {
      toggleVcnvRowsVisible(
        room,
        typeof msg.visible === 'boolean' ? msg.visible : undefined,
      );
      return;
    }

    if (msg.type === 'vcnv:select-row' && msg.rowIndex !== undefined) {
      selectVcnvRow(room, Number(msg.rowIndex));
      return;
    }

    if (msg.type === 'vcnv:deselect-row') {
      deselectVcnvRow(room);
      return;
    }

    if (msg.type === 'vcnv:judge-row') {
      if (msg.action === 'correct' || msg.action === 'wrong') {
        judgeVcnvRow(
          room,
          msg.action,
          msg.rowIndex !== undefined ? Number(msg.rowIndex) : undefined,
        );
      }
      return;
    }

    if (msg.type === 'vcnv:reveal-all-rows') {
      revealAllVcnvRows(room);
      return;
    }

    if (msg.type === 'vcnv:reset-all-rows') {
      resetAllVcnvRows(room);
      return;
    }

    if (msg.type === 'vcnv:toggle-question-graphic') {
      toggleVcnvQuestionGraphic(
        room,
        typeof msg.visible === 'boolean' ? msg.visible : undefined,
      );
      return;
    }

    if (msg.type === 'vcnv:animate-question') {
      animateVcnvQuestion(room);
      return;
    }

    if (msg.type === 'vcnv:toggle-question') {
      toggleVcnvQuestion(
        room,
        typeof msg.visible === 'boolean' ? msg.visible : undefined,
      );
      return;
    }

    if (msg.type === 'vcnv:start-15s') {
      startVcnvTimer15s(room);
      return;
    }

    if (msg.type === 'vcnv:start-final-15s') {
      startVcnvFinal15s(room);
      return;
    }

    if (msg.type === 'vcnv:close-question') {
      closeVcnvQuestion(room);
      return;
    }

    if (msg.type === 'vcnv:show-answers') {
      showVcnvAnswers(room);
      return;
    }

    if (msg.type === 'vcnv:animate-answers') {
      room.vcnvState = {
        ...room.vcnvState,
        answersAnimationNonce: room.vcnvState.answersAnimationNonce + 1,
      };
      broadcastVcnv(room);
      return;
    }

    if (
      msg.type === 'vcnv:set-locked-players' &&
      Array.isArray(msg.lockedPlayers)
    ) {
      setVcnvLockedPlayers(room, msg.lockedPlayers as boolean[]);
      return;
    }

    if (msg.type === 'vcnv:set-lock-buzz-p5') {
      setVcnvLockBuzzPlayer5(room, Boolean(msg.locked));
      return;
    }

    if (msg.type === 'vcnv:toggle-piece' && msg.pieceIndex !== undefined) {
      toggleVcnvPiece(room, Number(msg.pieceIndex));
      return;
    }

    if (msg.type === 'vcnv:set-all-pieces') {
      setAllVcnvPieces(room, Boolean(msg.revealed));
      return;
    }

    if (msg.type === 'vcnv:randomize-pieces') {
      randomizeVcnvPieces(room);
      return;
    }

    if (msg.type === 'vcnv:buzz') {
      if (
        msg.action === 'open' ||
        msg.action === 'lock' ||
        msg.action === 'reset-open' ||
        msg.action === 'reset-lock'
      ) {
        controlVcnvBuzz(room, msg.action);
      }
      return;
    }

    if (msg.type === 'tangToc:set-subview' && typeof msg.subView === 'string') {
      setTangTocSubView(room, msg.subView as TangTocSubView);
      return;
    }

    if (
      msg.type === 'tangToc:select-question' &&
      msg.questionIndex !== undefined
    ) {
      selectTangTocQuestion(room, Number(msg.questionIndex));
      return;
    }

    if (msg.type === 'tangToc:set-duration' && msg.durationSec !== undefined) {
      setTangTocDuration(room, Number(msg.durationSec) as TangTocDurationSec);
      return;
    }

    if (msg.type === 'tangToc:toggle-question-graphic') {
      toggleTangTocQuestionGraphic(
        room,
        typeof msg.visible === 'boolean' ? msg.visible : undefined,
      );
      return;
    }

    if (msg.type === 'tangToc:animate-question') {
      animateTangTocQuestion(room);
      return;
    }

    if (msg.type === 'tangToc:toggle-question') {
      toggleTangTocQuestion(
        room,
        typeof msg.visible === 'boolean' ? msg.visible : undefined,
      );
      return;
    }

    if (msg.type === 'tangToc:toggle-media') {
      toggleTangTocMedia(
        room,
        typeof msg.visible === 'boolean' ? msg.visible : undefined,
      );
      return;
    }

    if (msg.type === 'tangToc:run-media-and-timer') {
      startTangTocCountdown(room, true);
      return;
    }

    if (msg.type === 'tangToc:start-timer') {
      startTangTocCountdown(room, false);
      return;
    }

    if (msg.type === 'tangToc:close-question') {
      closeTangTocQuestion(room);
      return;
    }

    if (msg.type === 'tangToc:show-answers') {
      showTangTocAnswers(room);
      return;
    }

    if (msg.type === 'tangToc:animate-answers') {
      room.tangTocState = {
        ...room.tangTocState,
        answersAnimationNonce: room.tangTocState.answersAnimationNonce + 1,
      };
      broadcastTangToc(room);
      return;
    }

    if (msg.type === 'veDich:set-subview' && typeof msg.subView === 'string') {
      setVeDichSubView(room, msg.subView as VeDichSubView);
      return;
    }

    if (msg.type === 'veDich:set-mode' && typeof msg.mode === 'string') {
      setVeDichMode(room, msg.mode as VeDichMode);
      return;
    }

    if (
      msg.type === 'veDich:set-board-music' &&
      typeof msg.boardMusic === 'string'
    ) {
      setVeDichBoardMusic(room, msg.boardMusic as VeDichBoardMusic);
      return;
    }

    if (
      msg.type === 'veDich:set-question-music' &&
      typeof msg.questionMusic === 'string'
    ) {
      setVeDichQuestionMusic(room, msg.questionMusic as VeDichQuestionMusic);
      return;
    }

    if (
      msg.type === 'veDich:select-player' &&
      msg.playerIndex !== undefined
    ) {
      selectVeDichPlayer(room, Number(msg.playerIndex));
      return;
    }

    if (
      msg.type === 'veDich:select-board-cell' &&
      msg.cellIndex !== undefined
    ) {
      selectVeDichBoardCell(room, Number(msg.cellIndex));
      return;
    }

    if (msg.type === 'veDich:reset-board') {
      resetVeDichBoard(room);
      return;
    }

    if (msg.type === 'veDich:toggle-board-graphic') {
      toggleVeDichBoardGraphic(
        room,
        typeof msg.visible === 'boolean' ? msg.visible : undefined,
      );
      return;
    }

    if (msg.type === 'veDich:animate-board') {
      animateVeDichBoard(room);
      return;
    }

    if (
      msg.type === 'veDich:select-question' &&
      msg.questionIndex !== undefined
    ) {
      selectVeDichQuestion(room, Number(msg.questionIndex));
      return;
    }

    if (msg.type === 'veDich:toggle-question-graphic') {
      toggleVeDichQuestionGraphic(
        room,
        typeof msg.visible === 'boolean' ? msg.visible : undefined,
      );
      return;
    }

    if (msg.type === 'veDich:animate-question') {
      animateVeDichQuestion(room);
      return;
    }

    if (msg.type === 'veDich:toggle-question') {
      toggleVeDichQuestion(
        room,
        typeof msg.visible === 'boolean' ? msg.visible : undefined,
      );
      return;
    }

    if (msg.type === 'veDich:toggle-media') {
      toggleVeDichMedia(
        room,
        typeof msg.visible === 'boolean' ? msg.visible : undefined,
      );
      return;
    }

    if (msg.type === 'veDich:play-media') {
      playVeDichMedia(room);
      return;
    }

    if (
      msg.type === 'veDich:start-countdown' &&
      msg.durationSec !== undefined &&
      (msg.mode === 'think' || msg.mode === 'answer' || msg.mode === 'buzz')
    ) {
      startVeDichCountdown(
        room,
        Number(msg.durationSec) as 5 | 10 | 15 | 20 | 30,
        msg.mode,
      );
      return;
    }

    if (
      msg.type === 'veDich:set-clock-duration' &&
      msg.durationSec !== undefined
    ) {
      setVeDichClockDuration(
        room,
        Number(msg.durationSec) as VeDichClockDurationSec,
      );
      return;
    }

    if (
      msg.type === 'veDich:set-locked-buzz-players' &&
      Array.isArray(msg.lockedPlayers)
    ) {
      setVeDichLockedBuzzPlayers(room, msg.lockedPlayers as boolean[]);
      return;
    }

    if (msg.type === 'veDich:toggle-star') {
      toggleVeDichStar(
        room,
        typeof msg.selected === 'boolean' ? msg.selected : undefined,
      );
      return;
    }

    if (msg.type === 'veDich:close-question') {
      closeVeDichQuestion(room);
      return;
    }

    if (msg.type === 'veDich:show-answers') {
      showVeDichAnswers(room);
      return;
    }

    if (msg.type === 'veDich:animate-answers') {
      room.veDichState = {
        ...room.veDichState,
        answersAnimationNonce: room.veDichState.answersAnimationNonce + 1,
      };
      broadcastVeDich(room);
      return;
    }

    if (msg.type === 'chp:toggle-question-graphic') {
      toggleChpQuestionGraphic(
        room,
        typeof msg.visible === 'boolean' ? msg.visible : undefined,
      );
      return;
    }

    if (msg.type === 'chp:toggle-question') {
      toggleChpQuestion(
        room,
        typeof msg.visible === 'boolean' ? msg.visible : undefined,
      );
      return;
    }

    if (
      msg.type === 'chp:set-visible-players' &&
      Array.isArray(msg.visiblePlayers)
    ) {
      setChpVisiblePlayers(room, msg.visiblePlayers as boolean[]);
      return;
    }

    if (
      msg.type === 'chp:set-locked-buzz-players' &&
      Array.isArray(msg.lockedPlayers)
    ) {
      setChpLockedBuzzPlayers(room, msg.lockedPlayers as boolean[]);
      return;
    }

    if (
      msg.type === 'chp:timer' &&
      (msg.action === 'start15s' ||
        msg.action === 'pause' ||
        msg.action === 'resume')
    ) {
      controlChpTimer(room, msg.action);
      return;
    }

    if (msg.type === 'chp:close-question') {
      closeChpQuestion(room);
      return;
    }

    if (msg.type === 'chp:next-question') {
      nextChpQuestion(
        room,
        msg.questionIndex !== undefined ? Number(msg.questionIndex) : undefined,
      );
      return;
    }

    if (msg.type === 'audio:command') {
      const cmd = sanitizeAudioCommand(msg.command);
      if (cmd) {
        broadcastAudioCommand(room, cmd);
      }
      return;
    }

    if (msg.type === 'audio:play' && isAllowedMediaPath(msg.src)) {
      const playbackId =
        typeof msg.playbackId === 'string' && msg.playbackId.trim()
          ? msg.playbackId.trim().slice(0, 100)
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      broadcastAudioPlay(room, msg.src, playbackId);
    }
  });

  ws.on('close', () => {
    detachSocketFromCurrentRoom(ws);
  });

  ws.on('error', () => {
    detachSocketFromCurrentRoom(ws);
  });
});

async function startServer(): Promise<void> {
  const staticRoot = IS_PRODUCTION ? path.resolve(__dirname, 'dist') : __dirname;

  app.get(['/', '/*.html'], (req, res, next) => {
    const cleanPath = req.path.replace(/^\/+/, '');
    const targetHtml = cleanPath === '' ? 'index.html' : cleanPath;
    if (!HTML_ENTRY_FILES.has(targetHtml)) {
      next();
      return;
    }
    const candidateDist = path.resolve(staticRoot, targetHtml);
    const candidateRoot = path.resolve(__dirname, targetHtml);
    const fileToServe = fs.existsSync(candidateDist) ? candidateDist : candidateRoot;
    if (!fs.existsSync(fileToServe)) {
      res.status(404).end();
      return;
    }
    res.set({
      'Cache-Control': 'no-store',
      'Content-Type': 'text/html; charset=utf-8',
    });
    res.sendFile(fileToServe);
  });

  for (const dir of ['css', 'js']) {
    app.use(`/${dir}`, express.static(path.resolve(staticRoot, dir)));
  }

  if (IS_PRODUCTION) {
    app.use(express.static(staticRoot));
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Show Control server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
