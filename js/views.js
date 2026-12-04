export const VIEWS = [
  { id: 'trong', label: 'Trống' },
  { id: 'danh-sach-nguoi-choi', label: 'Danh sách người chơi' },
  { id: 'khoi-dong', label: 'Khởi động' },
  { id: 'vuot-chuong-ngai-vat', label: 'Vượt chướng ngại vật' },
  { id: 'tang-toc', label: 'Tăng tốc' },
  { id: 've-dich', label: 'Về đích' },
  { id: 'cau-hoi-phu', label: 'Câu hỏi phụ' },
  { id: 'bang-diem', label: 'Bảng điểm' },
];

export const DEFAULT_VIEW = 'trong';
export const VIEW_ID_SET = new Set(VIEWS.map((v) => v.id));

export function isValidViewId(value) {
  return typeof value === 'string' && VIEW_ID_SET.has(value);
}

export function getViewLabel(viewId) {
  return VIEWS.find((v) => v.id === viewId)?.label ?? viewId;
}

export const MONITOR_VIEWS = [
  { id: 'bell-round-1', label: 'View chuông vòng 1' },
  { id: 'answer-bell-round-2', label: 'View đáp án và chuông vòng 2' },
  { id: 'answer-round-3', label: 'View đáp án vòng 3' },
  { id: 'answer-bell-round-4', label: 'View Đáp án và chuông vòng 4' },
  { id: 'bell-chp', label: 'View chuông CHP' },
];

export const DISPLAY_SCREENS = [
  { id: 'Host', label: 'Host', file: 'Host.html', role: 'MC / Dẫn chương trình' },
  { id: 'Monitor', label: 'Monitor', file: 'Monitor.html', role: 'Màn hình trình chiếu' },
  { id: 'Player1', label: 'Player 1', file: 'Player1.html', role: 'Thí sinh 1' },
  { id: 'Player2', label: 'Player 2', file: 'Player2.html', role: 'Thí sinh 2' },
  { id: 'Player3', label: 'Player 3', file: 'Player3.html', role: 'Thí sinh 3' },
  { id: 'Player4', label: 'Player 4', file: 'Player4.html', role: 'Thí sinh 4' },
  { id: 'Player5', label: 'Player 5', file: 'Player5.html', role: 'Thí sinh 5' },
  { id: 'Viewer', label: 'Viewer', file: 'Viewer.html', role: 'Khán giả' },
];

export function isValidRoomId(value) {
  return typeof value === 'string' && /^\d{6}$/.test(value.trim());
}

export function isValidPlayerAuth(value) {
  return typeof value === 'string' && /^\d{4}$/.test(value.trim());
}

export function getPlayerIndexFromScreen(screen) {
  const match = /^Player([1-5])$/.exec(String(screen || ''));
  if (!match) return null;
  return Number(match[1]) - 1;
}

export function buildScreenUrl(file, roomId, playerAuth) {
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

export function shouldScreenPlayAudio(screen) {
  return screen !== 'Controller' && screen !== 'Monitor';
}

export const MEDIA_DIRECTORIES = ['Mở đầu', 'KĐ', 'VCNV', 'TT', 'VĐ', 'CHP', 'TKĐ'];
export const ROOT_MEDIA_FILES = ['Blank.ogg'];

export const OPENING_AUDIO = {
  intro: '/Mở đầu/Intro.ogg',
  open: '/Mở đầu/Open.mpeg',
  introduce: '/Mở đầu/Introduce.mpeg',
};

export const KHOI_DONG_AUDIO = {
  kd: '/KĐ/KĐ.ogg',
  start: '/KĐ/Start.ogg',
  openQues: '/KĐ/OpenQues.mpeg',
  timer60s: '/KĐ/60s.mpeg',
  correct: '/KĐ/Đúng.mpeg',
  wrong: '/KĐ/Sai.mpeg',
  buzzer: '/KĐ/Buzzer.mpeg',
  blank: '/Blank.ogg',
};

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
};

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
};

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
};

export const CHP_AUDIO = {
  openQues: '/CHP/OpenQues.mpeg',
  s15: '/CHP/15s.mpeg',
  buzzer: '/CHP/Buzzer.mpeg',
};

export const TKD_AUDIO = {
  tkd: '/TKĐ/TKĐ.mpeg',
  first: '/TKĐ/1st.mpeg',
  second: '/TKĐ/2nd.ogg',
  third: '/TKĐ/3rd.ogg',
  fourth: '/TKĐ/4th.ogg',
};

export function isAllowedMediaPath(rawSrc) {
  if (typeof rawSrc !== 'string' || !rawSrc.startsWith('/')) return false;
  let decoded;
  try {
    decoded = decodeURIComponent(rawSrc);
  } catch {
    return false;
  }
  const normalized = decoded.replace(/\\/g, '/');
  if (normalized.includes('..') || normalized.includes('\0')) return false;
  const parts = normalized.split('/').filter(Boolean);
  if (parts.length === 1) {
    return ROOT_MEDIA_FILES.includes(parts[0]);
  }
  if (parts.length < 2) return false;
  return MEDIA_DIRECTORIES.includes(parts[0]);
}

export function createEmptyRoundControl() {
  return {
    answerUnlocked: { round2: false, round3: false, round4: false },
    answerOpenedAt: { round2: null, round3: null, round4: null },
    buzzUnlocked: { round1: false, round2: false, round4: false, chp: false },
    buzzOpenedAt: { round1: null, round2: null, round4: null, chp: null },
  };
}

export function getViewRounds(view) {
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

export function createEmptyMonitorData() {
  return {
    buzzes: { round1: [], round2: [], round4: [], chp: [] },
    answers: { round2: [], round3: [], round4: [] },
  };
}

export function createEmptyShowData() {
  return {
    matchName: '',
    players: ['', '', '', '', ''],
    hasPlayer5: false,
    revealedPlayers: [false, false, false, false, false],
    scores: [0, 0, 0, 0, 0],
    questionBank: null,
  };
}

export const KHOI_DONG_MAX_QUESTIONS = 15;
export const KHOI_DONG_TIMER_MS = 60000;

export function createEmptyKhoiDongState() {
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

export function getKhoiDongQuestions(questionBank, state) {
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
];

export const VCNV_ROW_COUNT = 8;
export const VCNV_TIMER_MS = 15000;

function round2(n) {
  return Math.round(n * 100) / 100;
}

function jigsawSegment(ax, ay, bx, by, dir) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return `L ${round2(bx)},${round2(by)}`;

  const nx = (-dy / len) * dir;
  const ny = (dx / len) * dir;

  const pt = (t, dNorm) => {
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

export function generateRandomVcnvPieces() {
  const colX = [0, 40, 80, 120, 160];
  const rowY = [0, 45, 90];
  const hDirs = [-1, 1, -1, 1];
  const vDirs = [
    [-1, 1, -1],
    [-1, 1, -1],
  ];

  const numbers = [1, 2, 3, 4, 5, 6, 7, 8];
  for (let i = numbers.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [numbers[i], numbers[j]] = [numbers[j], numbers[i]];
  }

  const shapes = [];
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < 4; c += 1) {
      const x0 = colX[c];
      const x1 = colX[c + 1];
      const y0 = rowY[r];
      const y1 = rowY[r + 1];

      const topCmd = r === 0 ? `L ${x1},${y0}` : jigsawSegment(x0, y0, x1, y0, hDirs[c]);
      const rightCmd = c === 3 ? `L ${x1},${y1}` : jigsawSegment(x1, y0, x1, y1, vDirs[r][c]);
      const bottomCmd = r === 1 ? `L ${x0},${y1}` : jigsawSegment(x1, y1, x0, y1, -hDirs[c]);
      const leftCmd = c === 0 ? `L ${x0},${y0}` : jigsawSegment(x0, y1, x0, y0, -vDirs[r][c - 1]);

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

export function createEmptyVcnvState() {
  return {
    subView: 'hang-ngang',
    rowsVisible: false,
    selectedRowIndex: null,
    rowStatuses: Array(8).fill('unselected'),
    questionGraphicVisible: true,
    questionVisible: false,
    timerRunning: false,
    timerRemainingMs: VCNV_TIMER_MS,
    timerEndsAt: null,
    lockedAnswerPlayers: [false, false, false, false, false],
    lockBuzzPlayer5: false,
    questionAnimationNonce: 0,
    answersAnimationNonce: 0,
    revealedPieces: Array(8).fill(false),
    pieces: generateRandomVcnvPieces(),
  };
}

export const TANG_TOC_SUB_VIEWS = [
  { id: 'cau-hoi', label: 'Câu hỏi' },
  { id: 'dap-an', label: 'Đáp án' },
];

export function getTangTocTimerAudio(durationSec) {
  if (durationSec === 20) return TT_AUDIO.s20;
  if (durationSec === 40) return TT_AUDIO.s40;
  return TT_AUDIO.s30;
}

export function createEmptyTangTocState() {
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
];

export const VE_DICH_BOARD_CELL_COUNT = 36;

export function getVeDichBoardAudio(music) {
  return music === 'music2' ? VD_AUDIO.showBoard2 : VD_AUDIO.showBoard;
}

export function getVeDichQuestionAudio(music) {
  return music === 'music2' ? VD_AUDIO.openQues2 : VD_AUDIO.openQues;
}

export function getVeDichPointTheme(pointsRaw) {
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

export function createEmptyVeDichState() {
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

export const CHP_TIMER_MS = 15000;

export function createEmptyChpState() {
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

function linearizeChannel(c255) {
  const s = c255 / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

export function getRelativeLuminance(hex) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.2126 * linearizeChannel(r) + 0.7152 * linearizeChannel(g) + 0.0722 * linearizeChannel(b);
}

export function getContrastRatio(hex1, hex2) {
  const l1 = getRelativeLuminance(hex1);
  const l2 = getRelativeLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function getContrastTextForColors(hexStops) {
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

export const PLAYER_GRADIENT_THEMES = [
  { from: '#991B1B', to: '#7F1D1D', textColor: getContrastTextForColors(['#991B1B', '#7F1D1D']) },
  { from: '#1E40AF', to: '#1E3A8A', textColor: getContrastTextForColors(['#1E40AF', '#1E3A8A']) },
  { from: '#166534', to: '#14532D', textColor: getContrastTextForColors(['#166534', '#14532D']) },
  { from: '#86198F', to: '#701A75', textColor: getContrastTextForColors(['#86198F', '#701A75']) },
  { from: '#FACC15', to: '#EAB308', textColor: getContrastTextForColors(['#FACC15', '#EAB308']) },
];

export const VIEW_BORDER_COLORS = {
  trong: '#3B82F6',
  'danh-sach-nguoi-choi': '#3B82F6',
  'bang-diem': '#3B82F6',
  'khoi-dong': '#22C55E',
  'vuot-chuong-ngai-vat': '#FDE047',
  'tang-toc': '#A855F7',
  've-dich': '#EF4444',
  'cau-hoi-phu': '#F97316',
};

export function extractGoogleDriveFileId(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return null;
  if (!/drive\.google\.com|docs\.google\.com|googleusercontent\.com/i.test(url)) {
    return null;
  }
  const byFilePath = /\/(?:file\/)?d\/([a-zA-Z0-9_-]{10,})/.exec(url);
  if (byFilePath) return byFilePath[1];
  const byIdParam = /[?&]id=([a-zA-Z0-9_-]{10,})/.exec(url);
  if (byIdParam) return byIdParam[1];
  return null;
}

export function looksLikeVideoUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return false;
  return (
    /\.(mp4|webm|mov|m4v|ogg|ogv|mkv)(\?.*)?$/i.test(trimmed) ||
    trimmed.toLowerCase().includes('#video')
  );
}

export function normalizeDriveImageCandidates(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return [];
  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    return [
      `https://drive.google.com/thumbnail?id=${driveId}&sz=w1920`,
      `https://lh3.googleusercontent.com/d/${driveId}`,
      `https://drive.google.com/uc?export=view&id=${driveId}`,
    ];
  }
  return [trimmed];
}

export function getDriveVideoUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  const driveId = extractGoogleDriveFileId(trimmed);
  if (driveId) {
    return `https://drive.google.com/uc?export=download&id=${driveId}`;
  }
  return trimmed;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function copyToClipboard(text) {
  const str = String(text ?? '');
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(str);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = str;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
