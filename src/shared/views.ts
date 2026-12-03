export const VIEWS = [
  { id: 'trong', label: 'Trống' },
  { id: 'danh-sach-nguoi-choi', label: 'Danh sách người chơi' },
  { id: 'khoi-dong', label: 'Khởi động' },
  { id: 'vuot-chuong-ngai-vat', label: 'Vượt chướng ngại vật' },
  { id: 'tang-toc', label: 'Tăng tốc' },
  { id: 've-dich', label: 'Về đích' },
  { id: 'cau-hoi-phu', label: 'Câu hỏi phụ' },
  { id: 'bang-diem', label: 'Bảng điểm' },
] as const;

export type ViewId = (typeof VIEWS)[number]['id'];

export const DEFAULT_VIEW: ViewId = 'trong';

export const VIEW_ID_SET = new Set<string>(VIEWS.map((v) => v.id));

export function isValidViewId(value: unknown): value is ViewId {
  return typeof value === 'string' && VIEW_ID_SET.has(value);
}

export function getViewLabel(viewId: ViewId): string {
  return VIEWS.find((v) => v.id === viewId)?.label ?? viewId;
}

export const MONITOR_VIEWS = [
  { id: 'bell-round-1', label: 'View chuông vòng 1' },
  { id: 'answer-bell-round-2', label: 'View đáp án và chuông vòng 2' },
  { id: 'answer-round-3', label: 'View đáp án vòng 3' },
  { id: 'answer-bell-round-4', label: 'View Đáp án và chuông vòng 4' },
  { id: 'bell-chp', label: 'View chuông CHP' },
] as const;

export type MonitorViewId = (typeof MONITOR_VIEWS)[number]['id'];

export const DISPLAY_SCREENS = [
  { id: 'Host', label: 'Host', file: '/Host.html', role: 'MC / Dẫn chương trình' },
  { id: 'Monitor', label: 'Monitor', file: '/Monitor.html', role: 'Màn hình trình chiếu' },
  { id: 'Player1', label: 'Player 1', file: '/Player1.html', role: 'Thí sinh 1' },
  { id: 'Player2', label: 'Player 2', file: '/Player2.html', role: 'Thí sinh 2' },
  { id: 'Player3', label: 'Player 3', file: '/Player3.html', role: 'Thí sinh 3' },
  { id: 'Player4', label: 'Player 4', file: '/Player4.html', role: 'Thí sinh 4' },
  { id: 'Player5', label: 'Player 5', file: '/Player5.html', role: 'Thí sinh 5' },
  { id: 'Viewer', label: 'Viewer', file: '/Viewer.html', role: 'Khán giả' },
] as const;

export type ScreenId = 'Controller' | 'Portal' | (typeof DISPLAY_SCREENS)[number]['id'];

export interface RoomInfo {
  roomId: string;
  playerPasswords: [string, string, string, string, string];
}

export function isValidRoomId(value: unknown): value is string {
  return typeof value === 'string' && /^\d{6}$/.test(value.trim());
}

export function isValidPlayerAuth(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}$/.test(value.trim());
}

export function getPlayerIndexFromScreen(screen: string): number | null {
  const match = /^Player([1-5])$/.exec(screen);
  if (!match) return null;
  return Number(match[1]) - 1;
}

export function buildScreenUrl(
  file: string,
  roomId: string | null,
  playerAuth?: string | null,
): string {
  if (!roomId || !isValidRoomId(roomId)) {
    return file;
  }
  const params = new URLSearchParams();
  params.set('roomid', roomId.trim());
  if (playerAuth && isValidPlayerAuth(playerAuth)) {
    params.set('auth', playerAuth.trim());
  }
  return `${file}?${params.toString()}`;
}

export function shouldScreenPlayAudio(screen: ScreenId): boolean {
  return screen !== 'Controller' && screen !== 'Monitor';
}

export const MEDIA_DIRECTORIES = [
  'Mở đầu',
  'KĐ',
  'VCNV',
  'TT',
  'VĐ',
  'CHP',
  'TKĐ',
] as const;

export const ROOT_MEDIA_FILES = ['Blank.ogg'] as const;

export const OPENING_AUDIO = {
  intro: '/Mở đầu/Intro.ogg',
  open: '/Mở đầu/Open.mpeg',
  introduce: '/Mở đầu/Introduce.mpeg',
} as const;

export const KHOI_DONG_AUDIO = {
  kd: '/KĐ/KĐ.ogg',
  start: '/KĐ/Start.ogg',
  openQues: '/KĐ/OpenQues.mpeg',
  timer60s: '/KĐ/60s.mpeg',
  correct: '/KĐ/Đúng.mpeg',
  wrong: '/KĐ/Sai.mpeg',
  buzzer: '/KĐ/Buzzer.mpeg',
  blank: '/Blank.ogg',
} as const;

export const VCNV_AUDIO = {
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

export const TT_AUDIO = {
  intro: '/TT/Open.mpeg',
  sub: '/TT/OpenQues.ogg',
  openQues: '/TT/OpenQues.mpeg',
  s20: '/TT/20s.ogg',
  s30: '/TT/30s.ogg',
  s40: '/TT/40s.mp3',
  showAns: '/TT/ShowAns.ogg',
  correct: '/TT/Đúng.mpeg',
  wrong: '/TT/Sai.mpeg',
} as const;

export const VD_AUDIO = {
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

export const CHP_AUDIO = {
  openQues: '/CHP/OpenQues.mpeg',
  s15: '/CHP/15s.mpeg',
  buzzer: '/CHP/Buzzer.mpeg',
} as const;

export const TKD_AUDIO = {
  tkd: '/TKĐ/TKĐ.mpeg',
  first: '/TKĐ/1st.mpeg',
  second: '/TKĐ/2nd.ogg',
  third: '/TKĐ/3rd.ogg',
  fourth: '/TKĐ/4th.ogg',
} as const;

export type AudioChannel = 'bgm' | 'sfx';

export type AudioCommandPayload =
  | {
      action: 'play';
      src: string;
      channel: AudioChannel;
      playbackId: string;
      startSec?: number;
      endSec?: number;
      loop?: boolean;
    }
  | {
      action: 'pause-bgm';
      playbackId: string;
    }
  | {
      action: 'resume-bgm';
      playbackId: string;
      fallbackSrc?: string;
      fallbackStartSec?: number;
    }
  | {
      action: 'stop-all';
      playbackId: string;
    };

export function isAllowedMediaPath(rawSrc: unknown): rawSrc is string {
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

export interface BasicQuestion {
  question: string;
  answer: string;
}

export interface KhoiDongBank {
  player1: BasicQuestion[];
  player2: BasicQuestion[];
  player3: BasicQuestion[];
  player4: BasicQuestion[];
  player5?: BasicQuestion[];
  common: BasicQuestion[];
}

export interface VuotChuongNgaiVatItem {
  questionNumber: string;
  charCount: number;
  question: string;
  answer: string;
  imageLink: string;
}

export interface TangTocItem {
  questionNumber: string;
  question: string;
  answer: string;
  mediaLink: string;
}

export interface VeDichItem {
  questionNumber: string;
  category: string;
  points: string;
  question: string;
  answer: string;
  mediaLink: string;
}

export interface QuestionBank {
  fileName: string;
  importedAt: number;
  khoiDong: KhoiDongBank;
  vuotChuongNgaiVat: VuotChuongNgaiVatItem[];
  vcnvImageLink?: string;
  tangToc: TangTocItem[];
  veDich: VeDichItem[];
  chp: BasicQuestion[];
}

export interface BuzzEntry {
  playerIndex: number;
  playerName?: string;
  timeMs: number;
  timestamp: number;
}

export interface AnswerEntry {
  playerIndex: number;
  playerName?: string;
  answer: string;
  timeMs: number;
  timestamp: number;
}

export type BuzzRoundKey = 'round1' | 'round2' | 'round4' | 'chp';
export type AnswerRoundKey = 'round2' | 'round3' | 'round4';

export interface RoundControlState {
  answerUnlocked: Record<AnswerRoundKey, boolean>;
  answerOpenedAt: Record<AnswerRoundKey, number | null>;
  buzzUnlocked: Record<BuzzRoundKey, boolean>;
  buzzOpenedAt: Record<BuzzRoundKey, number | null>;
}

export function createEmptyRoundControl(): RoundControlState {
  return {
    answerUnlocked: {
      round2: false,
      round3: false,
      round4: false,
    },
    answerOpenedAt: {
      round2: null,
      round3: null,
      round4: null,
    },
    buzzUnlocked: {
      round1: false,
      round2: false,
      round4: false,
      chp: false,
    },
    buzzOpenedAt: {
      round1: null,
      round2: null,
      round4: null,
      chp: null,
    },
  };
}

export function getViewRounds(view: ViewId): {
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

export interface MonitorData {
  buzzes: Record<BuzzRoundKey, BuzzEntry[]>;
  answers: Record<AnswerRoundKey, AnswerEntry[]>;
}

export function createEmptyMonitorData(): MonitorData {
  return {
    buzzes: {
      round1: [],
      round2: [],
      round4: [],
      chp: [],
    },
    answers: {
      round2: [],
      round3: [],
      round4: [],
    },
  };
}

export interface ShowData {
  matchName: string;
  players: [string, string, string, string, string];
  hasPlayer5: boolean;
  revealedPlayers: [boolean, boolean, boolean, boolean, boolean];
  scores: [number, number, number, number, number];
  questionBank: QuestionBank | null;
}

export function createEmptyShowData(): ShowData {
  return {
    matchName: '',
    players: ['', '', '', '', ''],
    hasPlayer5: false,
    revealedPlayers: [false, false, false, false, false],
    scores: [0, 0, 0, 0, 0],
    questionBank: null,
  };
}

export type KhoiDongTurnType = 'individual' | 'common';

export const KHOI_DONG_MAX_QUESTIONS = 15;
export const KHOI_DONG_TIMER_MS = 60000;

export interface KhoiDongState {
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

export function createEmptyKhoiDongState(): KhoiDongState {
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

export function getKhoiDongQuestions(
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

export const VCNV_SUB_VIEWS = [
  { id: 'hang-ngang', label: 'Hàng ngang' },
  { id: 'cau-hoi', label: 'Câu hỏi' },
  { id: 'dap-an', label: 'Đáp án' },
  { id: 'hinh-anh', label: 'Hình ảnh' },
] as const;

export type VcnvSubView = (typeof VCNV_SUB_VIEWS)[number]['id'];

export type VcnvRowStatus = 'unselected' | 'selected' | 'correct' | 'wrong';

export interface VcnvPieceShape {
  pieceNumber: number;
  path: string;
  cx: number;
  cy: number;
}

export const VCNV_ROW_COUNT = 8;
export const VCNV_TIMER_MS = 15000;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Generates symmetric cubic-Bezier SVG path commands (`C ...`) from A=(ax,ay) to B=(bx,by)
 * forming an interlocking jigsaw tab/slot protruding along `dir` (+1 or -1) of the left-hand normal.
 * Reversing (A <-> B) with `-dir` produces the exact reversed edge with zero gap.
 */
function jigsawSegment(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  dir: 1 | -1,
): string {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return `L ${round2(bx)},${round2(by)}`;

  // Leftward unit normal in SVG coords: (-dy/len, dx/len)
  // Horizontal left->right: (0, +1) = DOWN (+dir goes DOWN, -dir goes UP)
  // Vertical top->bottom: (-1, 0) = LEFT (+dir goes LEFT, -dir goes RIGHT)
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

export function generateRandomVcnvPieces(): VcnvPieceShape[] {
  // ViewBox 160x90 (16:9) -> 4 cols x 2 rows, each cell 40 x 45 units
  const colX = [0, 40, 80, 120, 160];
  const rowY = [0, 45, 90];

  // Tab directions matching the 2x4 jigsaw layout:
  // Horizontal boundary (y=45, left->right): Up, Down, Up, Down
  const hDirs: Array<1 | -1> = [-1, 1, -1, 1];
  // Vertical boundaries (x=40,80,120, top->bottom): Right, Left, Right per row
  const vDirs: Array<Array<1 | -1>> = [
    [-1, 1, -1],
    [-1, 1, -1],
  ];

  // Fisher-Yates shuffle numbers 1..8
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

      const topCmd =
        r === 0 ? `L ${x1},${y0}` : jigsawSegment(x0, y0, x1, y0, hDirs[c]);
      const rightCmd =
        c === 3 ? `L ${x1},${y1}` : jigsawSegment(x1, y0, x1, y1, vDirs[r][c]);
      const bottomCmd =
        r === 1 ? `L ${x0},${y1}` : jigsawSegment(x1, y1, x0, y1, (-hDirs[c]) as 1 | -1);
      const leftCmd =
        c === 0 ? `L ${x0},${y0}` : jigsawSegment(x0, y1, x0, y0, (-vDirs[r][c - 1]) as 1 | -1);

      const path = `M ${x0},${y0} ${topCmd} ${rightCmd} ${bottomCmd} ${leftCmd} Z`;
      const pieceNumber = numbers[r * 4 + c];

      shapes.push({
        pieceNumber,
        path,
        cx: round2(((x0 + x1) / 2 / 160) * 100),
        cy: round2(((y0 + y1) / 2 / 90) * 100),
      });
    }
  }

  return shapes;
}


export interface VcnvState {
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
  revealedPieces: [
    boolean,
    boolean,
    boolean,
    boolean,
    boolean,
    boolean,
    boolean,
    boolean,
  ];
  pieces: VcnvPieceShape[];
}

export function createEmptyVcnvState(): VcnvState {
  return {
    subView: 'hang-ngang',
    rowsVisible: false,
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
    questionGraphicVisible: true,
    questionVisible: false,
    timerRunning: false,
    timerRemainingMs: VCNV_TIMER_MS,
    timerEndsAt: null,
    lockedAnswerPlayers: [false, false, false, false, false],
    lockBuzzPlayer5: false,
    questionAnimationNonce: 0,
    answersAnimationNonce: 0,
    revealedPieces: [
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
    ],
    pieces: generateRandomVcnvPieces(),
  };
}

export const TANG_TOC_SUB_VIEWS = [
  { id: 'cau-hoi', label: 'Câu hỏi' },
  { id: 'dap-an', label: 'Đáp án' },
] as const;

export type TangTocSubView = (typeof TANG_TOC_SUB_VIEWS)[number]['id'];
export type TangTocDurationSec = 20 | 30 | 40;

export function getTangTocTimerAudio(durationSec: TangTocDurationSec): string {
  if (durationSec === 20) return TT_AUDIO.s20;
  if (durationSec === 40) return TT_AUDIO.s40;
  return TT_AUDIO.s30;
}

export interface TangTocState {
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

export function createEmptyTangTocState(): TangTocState {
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

export const VE_DICH_SUB_VIEWS = [
  { id: 'bang', label: 'Bảng' },
  { id: 'cau-hoi', label: 'Câu hỏi' },
  { id: 'media', label: 'Media' },
  { id: 'dap-an', label: 'Đáp án' },
] as const;

export type VeDichSubView = (typeof VE_DICH_SUB_VIEWS)[number]['id'];
export type VeDichMode = 'tan-cong' | 'phong-thu';
export type VeDichBoardMusic = 'music1' | 'music2';
export type VeDichQuestionMusic = 'music1' | 'music2';
export type VeDichClockDurationSec = 10 | 15 | 20 | 30;

export const VE_DICH_BOARD_CELL_COUNT = 36;

export function getVeDichBoardAudio(music: VeDichBoardMusic): string {
  return music === 'music2' ? VD_AUDIO.showBoard2 : VD_AUDIO.showBoard;
}

export function getVeDichQuestionAudio(music: VeDichQuestionMusic): string {
  return music === 'music2' ? VD_AUDIO.openQues2 : VD_AUDIO.openQues;
}

export function getVeDichPointTheme(pointsRaw: string): {
  bg: string;
  border: string;
  text: '#FFFFFF' | '#000000';
} {
  const num = parseInt(String(pointsRaw).trim(), 10);
  if (num === 10) {
    return { bg: '#166534', border: '#4ADE80', text: '#FFFFFF' };
  }
  if (num === 20) {
    return { bg: '#FACC15', border: '#FEF08A', text: '#000000' };
  }
  if (num === 30) {
    return { bg: '#6B21A8', border: '#C084FC', text: '#FFFFFF' };
  }
  if (num === 40) {
    return { bg: '#991B1B', border: '#F87171', text: '#FFFFFF' };
  }
  return { bg: '#334155', border: '#94A3B8', text: '#FFFFFF' };
}

export interface VeDichState {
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

export function createEmptyVeDichState(): VeDichState {
  return {
    subView: 'bang',
    mode: 'tan-cong',
    boardMusic: 'music1',
    questionMusic: 'music1',
    selectedPlayerIndex: 0,
    questionIndex: -1,
    revealedBoardCells: Array.from(
      { length: VE_DICH_BOARD_CELL_COUNT },
      () => false,
    ),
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

export const CHP_TIMER_MS = 15000;

export interface ChpState {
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

export function createEmptyChpState(): ChpState {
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

function linearizeChannel(c255: number): number {
  const s = c255 / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function getRelativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (
    0.2126 * linearizeChannel(r) +
    0.7152 * linearizeChannel(g) +
    0.0722 * linearizeChannel(b)
  );
}

export function getContrastRatio(hex1: string, hex2: string): number {
  const l1 = getRelativeLuminance(hex1);
  const l2 = getRelativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Picks #FFFFFF or #000000 based on whichever gives higher contrast (targeting >= 7.00:1)
 * against all gradient stops.
 */
export function getContrastTextForColors(hexStops: string[]): '#FFFFFF' | '#000000' {
  let minWhiteContrast = Infinity;
  let minBlackContrast = Infinity;
  for (const hex of hexStops) {
    minWhiteContrast = Math.min(minWhiteContrast, getContrastRatio(hex, '#FFFFFF'));
    minBlackContrast = Math.min(minBlackContrast, getContrastRatio(hex, '#000000'));
  }
  return minWhiteContrast >= minBlackContrast ? '#FFFFFF' : '#000000';
}

export const HOVER_ORANGE_HEX = '#FB923C';
export const HOVER_ORANGE_TEXT = getContrastTextForColors([HOVER_ORANGE_HEX]);

export const PLAYER_GRADIENT_THEMES: Array<{
  from: string;
  to: string;
  textColor: '#FFFFFF' | '#000000';
}> = [
  // Player 1: Gradient đỏ (contrast >= 8.07:1 với chữ trắng)
  {
    from: '#991B1B',
    to: '#7F1D1D',
    textColor: getContrastTextForColors(['#991B1B', '#7F1D1D']),
  },
  // Player 2: Gradient xanh dương (contrast >= 8.90:1 với chữ trắng)
  {
    from: '#1E40AF',
    to: '#1E3A8A',
    textColor: getContrastTextForColors(['#1E40AF', '#1E3A8A']),
  },
  // Player 3: Gradient xanh lá (contrast >= 7.14:1 với chữ trắng)
  {
    from: '#166534',
    to: '#14532D',
    textColor: getContrastTextForColors(['#166534', '#14532D']),
  },
  // Player 4: Gradient tím hồng (contrast >= 7.77:1 với chữ trắng)
  {
    from: '#86198F',
    to: '#701A75',
    textColor: getContrastTextForColors(['#86198F', '#701A75']),
  },
  // Player 5: Gradient vàng (contrast >= 10.68:1 với chữ đen)
  {
    from: '#FACC15',
    to: '#EAB308',
    textColor: getContrastTextForColors(['#FACC15', '#EAB308']),
  },
];

export const VIEW_BORDER_COLORS: Record<ViewId, string> = {
  trong: '#3B82F6', // Xanh dương
  'danh-sach-nguoi-choi': '#3B82F6', // Xanh dương
  'bang-diem': '#3B82F6', // Xanh dương
  'khoi-dong': '#22C55E', // Xanh lá
  'vuot-chuong-ngai-vat': '#FDE047', // Vàng
  'tang-toc': '#A855F7', // Tím
  've-dich': '#EF4444', // Đỏ
  'cau-hoi-phu': '#F97316', // Cam
};
