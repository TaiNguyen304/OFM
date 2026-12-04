import './page-guard.js';
import { attachAutoFitStatus } from './autofit.js';
import { createSyncClient, getUrlRoomParams } from './realtime-client.js';
import { renderRoomErrorScreen } from './room-error-overlay.js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase-config.js';
import { ViewerStageController } from './viewer-stage.js';
import {
  DEFAULT_VIEW,
  PLAYER_GRADIENT_THEMES,
  VIEW_BORDER_COLORS,
  createEmptyChpState,
  createEmptyKhoiDongState,
  createEmptyMonitorData,
  createEmptyRoundControl,
  createEmptyShowData,
  createEmptyTangTocState,
  createEmptyVcnvState,
  createEmptyVeDichState,
  getViewLabel,
  getViewRounds,
} from './views.js';

if (typeof window !== 'undefined' && SUPABASE_URL && SUPABASE_ANON_KEY) {
  window.__OLYMPIA_SUPABASE__ = window.__OLYMPIA_SUPABASE__ || {
    url: SUPABASE_URL,
    anonKey: SUPABASE_ANON_KEY,
  };
}

const playerIndex = Math.max(0, Math.min(4, Number(document.body.dataset.playerIndex || '0') || 0));
const screenId = `Player${playerIndex + 1}`;
const root = document.getElementById('app');
const initialParams = getUrlRoomParams();
const activeRoomId = initialParams.roomId;
let activeAuth = initialParams.auth;

let client = null;
let stageCtrl = null;
let answerStatusCtrl = null;
let bellStatusCtrl = null;

// Persistent DOM references (NEVER re-created on background state updates so typing & IME stay uninterrupted)
let layoutMounted = false;
let stageSectionEl = null;
let asideEl = null;
let cardEl = null;
let cardNameEl = null;
let cardRoundEl = null;
let answerInputEl = null;
let sendBtnEl = null;
let buzzBtnEl = null;

let isComposing = false;
let prevView = null;
let prevIsAnswerOpen = false;
let prevMyAnswerSubmitted = false;
let currentIsAnswerOpen = false;
let currentAnswerRound = null;
let currentBuzzRound = null;
let currentCanPressBuzz = false;
let answerSubmitPending = false;
let answerSubmitError = '';
let answerSubmitToken = 0;
let buzzSubmitPending = false;
let buzzSubmitError = '';
let buzzSubmitToken = 0;

let syncState = {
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

function formatTimeMs(ms) {
  return `${(ms / 1000).toFixed(3)}s`;
}

function handleSendAnswer() {
  if (!currentAnswerRound || !currentIsAnswerOpen || !answerInputEl) return;
  isComposing = false;
  const targetRound = currentAnswerRound;
  const upperString = String(answerInputEl.value || '').toUpperCase();
  answerInputEl.value = '';
  answerSubmitError = '';
  answerSubmitPending = true;
  answerSubmitToken += 1;
  const token = answerSubmitToken;
  const pendingTimer = window.setTimeout(() => {
    if (answerSubmitToken === token && answerSubmitPending) {
      updateUi();
    }
  }, 90);
  const resPromise = client?.submitAnswer(targetRound, playerIndex, upperString);
  if (resPromise && typeof resPromise.then === 'function') {
    void resPromise
      .then((res) => {
        window.clearTimeout(pendingTimer);
        if (answerSubmitToken !== token) return;
        answerSubmitPending = false;
        if (res && res.ok === false) {
          answerSubmitError = res.error || 'Không gửi được đáp án';
          if (
            answerInputEl &&
            answerInputEl.value === '' &&
            currentIsAnswerOpen &&
            currentAnswerRound === targetRound &&
            upperString
          ) {
            answerInputEl.value = upperString;
          }
        } else {
          answerSubmitError = '';
        }
        updateUi();
      })
      .catch(() => {
        window.clearTimeout(pendingTimer);
        if (answerSubmitToken !== token) return;
        answerSubmitPending = false;
        answerSubmitError = 'Lỗi kết nối khi gửi đáp án';
        updateUi();
      });
  } else {
    window.clearTimeout(pendingTimer);
    answerSubmitPending = false;
  }
}

function handlePressBuzz() {
  if (!currentBuzzRound || !currentCanPressBuzz) return;
  const targetRound = currentBuzzRound;
  buzzSubmitError = '';
  buzzSubmitPending = true;
  buzzSubmitToken += 1;
  const token = buzzSubmitToken;
  const resPromise = client?.pressBuzz(targetRound, playerIndex);
  if (resPromise && typeof resPromise.then === 'function') {
    void resPromise
      .then((res) => {
        if (buzzSubmitToken !== token) return;
        buzzSubmitPending = false;
        if (res && res.ok === false) {
          buzzSubmitError = res.error || 'Không bấm được chuông';
        } else {
          buzzSubmitError = '';
        }
        updateUi();
      })
      .catch(() => {
        if (buzzSubmitToken !== token) return;
        buzzSubmitPending = false;
        buzzSubmitError = 'Lỗi kết nối khi bấm chuông';
        updateUi();
      });
  } else {
    buzzSubmitPending = false;
  }
}

function unmountLayout() {
  if (stageCtrl) {
    stageCtrl.destroy();
    stageCtrl = null;
  }
  if (answerStatusCtrl) {
    answerStatusCtrl.destroy();
    answerStatusCtrl = null;
  }
  if (bellStatusCtrl) {
    bellStatusCtrl.destroy();
    bellStatusCtrl = null;
  }
  layoutMounted = false;
  stageSectionEl = null;
  asideEl = null;
  cardEl = null;
  cardNameEl = null;
  cardRoundEl = null;
  answerInputEl = null;
  sendBtnEl = null;
  buzzBtnEl = null;
}

function mountLayout() {
  if (layoutMounted && stageSectionEl && root.firstChild) return;
  unmountLayout();
  root.innerHTML = '';

  const theme = PLAYER_GRADIENT_THEMES[playerIndex] ?? PLAYER_GRADIENT_THEMES[0];

  const outer = document.createElement('div');
  outer.className = 'flex min-h-screen w-full flex-col bg-[#0B1120] text-slate-100 lg:h-screen lg:flex-row lg:overflow-hidden';

  stageSectionEl = document.createElement('section');
  stageSectionEl.setAttribute('aria-label', 'Màn hình hiển thị Viewer');
  stageSectionEl.className = 'viewer-stage-root flex min-h-[50vh] w-full flex-col overflow-hidden border-b-4 lg:h-full lg:w-[80%] lg:border-b-0 lg:border-r-4';
  stageCtrl = new ViewerStageController(stageSectionEl, { isPrimaryViewer: false });

  asideEl = document.createElement('aside');
  asideEl.className = 'flex w-full flex-col justify-between overflow-y-auto bg-[#0F172A] p-4 lg:h-full lg:w-[20%] lg:min-w-[260px]';

  // Top player card
  cardEl = document.createElement('div');
  cardEl.className = 'rounded-lg border-[3px] px-4 py-3.5';
  cardEl.style.backgroundImage = `linear-gradient(135deg, ${theme.from} 0%, ${theme.to} 100%)`;
  cardEl.style.color = theme.textColor;

  cardNameEl = document.createElement('div');
  cardNameEl.className = 'truncate font-display text-lg leading-tight';

  cardRoundEl = document.createElement('div');
  cardRoundEl.className = 'mt-1 truncate text-xs opacity-95';

  cardEl.appendChild(cardNameEl);
  cardEl.appendChild(cardRoundEl);

  // Answer input section
  const answerWrap = document.createElement('div');
  answerWrap.className = 'mt-4 flex flex-col';

  answerInputEl = document.createElement('textarea');
  answerInputEl.id = 'player-answer-input';
  answerInputEl.rows = 5;
  answerInputEl.setAttribute('aria-label', 'Nhập đáp án');
  answerInputEl.className =
    'w-full resize-none overflow-y-auto break-words rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-2.5 text-sm uppercase leading-snug text-white placeholder-slate-500 placeholder:normal-case focus:border-blue-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60';

  answerInputEl.addEventListener('compositionstart', () => {
    isComposing = true;
  });
  answerInputEl.addEventListener('compositionend', () => {
    isComposing = false;
    const pos = answerInputEl.selectionStart;
    const upper = answerInputEl.value.toUpperCase();
    if (answerInputEl.value !== upper) {
      answerInputEl.value = upper;
      if (typeof pos === 'number') {
        try {
          answerInputEl.setSelectionRange(pos, pos);
        } catch {
          // ignore
        }
      }
    }
  });
  answerInputEl.addEventListener('blur', () => {
    isComposing = false;
  });
  answerInputEl.addEventListener('input', () => {
    if (answerSubmitError) {
      answerSubmitError = '';
    }
    if (isComposing) return;
    const start = answerInputEl.selectionStart;
    const end = answerInputEl.selectionEnd;
    const upper = answerInputEl.value.toUpperCase();
    if (answerInputEl.value !== upper) {
      answerInputEl.value = upper;
      if (typeof start === 'number' && typeof end === 'number') {
        try {
          answerInputEl.setSelectionRange(start, end);
        } catch {
          // ignore
        }
      }
    }
  });
  answerInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      // Do not submit while Vietnamese IME composition is active (Enter commits candidate)
      if (e.isComposing || isComposing || e.keyCode === 229) return;
      e.preventDefault();
      handleSendAnswer();
    }
  });

  sendBtnEl = document.createElement('button');
  sendBtnEl.type = 'button';
  sendBtnEl.id = 'player-send-btn';
  sendBtnEl.textContent = 'Gửi đáp án';
  sendBtnEl.className =
    'mt-3 min-h-[46px] w-full rounded-lg border border-emerald-900 px-4 py-2.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400';
  sendBtnEl.addEventListener('click', handleSendAnswer);

  const answerStatusContainer = document.createElement('div');
  answerStatusContainer.className = 'mt-3 rounded-md border border-slate-800 bg-[#0B1120] px-3 py-2 text-slate-200';
  answerStatusCtrl = attachAutoFitStatus(answerStatusContainer);

  answerWrap.appendChild(answerInputEl);
  answerWrap.appendChild(sendBtnEl);
  answerWrap.appendChild(answerStatusContainer);

  // Bell section
  const bellWrap = document.createElement('div');
  bellWrap.className = 'mt-8 flex flex-col border-t border-slate-800 pt-6';

  buzzBtnEl = document.createElement('button');
  buzzBtnEl.type = 'button';
  buzzBtnEl.id = 'player-buzz-btn';
  buzzBtnEl.textContent = 'Chuông';
  buzzBtnEl.className =
    'min-h-[54px] w-full rounded-lg border border-purple-900 px-4 py-3 text-base transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-400';
  buzzBtnEl.addEventListener('click', handlePressBuzz);

  const bellStatusContainer = document.createElement('div');
  bellStatusContainer.className = 'mt-3 rounded-md border border-slate-800 bg-[#0B1120] px-3 py-2 text-slate-200';
  bellStatusCtrl = attachAutoFitStatus(bellStatusContainer);

  bellWrap.appendChild(buzzBtnEl);
  bellWrap.appendChild(bellStatusContainer);

  asideEl.appendChild(cardEl);
  asideEl.appendChild(answerWrap);
  asideEl.appendChild(bellWrap);

  outer.appendChild(stageSectionEl);
  outer.appendChild(asideEl);
  root.appendChild(outer);

  layoutMounted = true;
}

function updateUi() {
  if (syncState.roomError) {
    unmountLayout();
    renderRoomErrorScreen(root, syncState.roomError, activeRoomId, playerIndex, (pin) => {
      activeAuth = pin;
      if (typeof window !== 'undefined' && activeRoomId) {
        const params = new URLSearchParams(window.location.search);
        params.set('roomid', activeRoomId);
        params.set('auth', pin);
        window.history.replaceState({}, '', `${window.location.pathname}?${params.toString()}`);
      }
      connectClient();
    });
    return;
  }

  mountLayout();

  const { view, showData, monitorData, roundControl, vcnvState, veDichState, chpState } = syncState;
  const { buzzRound, answerRound } = getViewRounds(view);
  currentAnswerRound = answerRound;
  currentBuzzRound = buzzRound;

  const viewBorderColor = VIEW_BORDER_COLORS[view] ?? VIEW_BORDER_COLORS.trong;
  const playerName = showData.players[playerIndex]?.trim() || `Player ${playerIndex + 1}`;
  const roundName = getViewLabel(view);

  const isVcnvAnswerLocked =
    view === 'vuot-chuong-ngai-vat' && Boolean(vcnvState.lockedAnswerPlayers?.[playerIndex]);
  const isVcnvP5BuzzLocked =
    view === 'vuot-chuong-ngai-vat' && playerIndex === 4 && Boolean(vcnvState.lockBuzzPlayer5);
  const isVeDichBuzzLocked =
    view === 've-dich' && Boolean(veDichState.lockedBuzzPlayers?.[playerIndex]);
  const isChpBuzzLocked =
    view === 'cau-hoi-phu' && Boolean(chpState.lockedBuzzPlayers?.[playerIndex]);

  const isAnswerOpen =
    answerRound !== null && Boolean(roundControl.answerUnlocked[answerRound]) && !isVcnvAnswerLocked;
  const isBuzzOpen =
    buzzRound !== null &&
    Boolean(roundControl.buzzUnlocked[buzzRound]) &&
    !isVcnvP5BuzzLocked &&
    !isVeDichBuzzLocked &&
    !isChpBuzzLocked;

  currentIsAnswerOpen = isAnswerOpen;

  const myAnswerEntry =
    answerRound !== null
      ? monitorData.answers[answerRound].find((a) => a.playerIndex === playerIndex)
      : undefined;

  // Reset draft ONLY on view change or when answer input locks with no stored answer
  if (prevView !== null && prevView !== view) {
    answerInputEl.value = '';
    isComposing = false;
    answerSubmitError = '';
    buzzSubmitError = '';
  } else if (!isAnswerOpen && myAnswerEntry === undefined && (prevIsAnswerOpen || prevMyAnswerSubmitted)) {
    answerInputEl.value = '';
    isComposing = false;
  } else if (!isAnswerOpen && myAnswerEntry === undefined && answerInputEl.value !== '') {
    answerInputEl.value = '';
  }
  prevView = view;
  prevIsAnswerOpen = isAnswerOpen;
  prevMyAnswerSubmitted = myAnswerEntry !== undefined;

  const roundBuzzes =
    buzzRound !== null
      ? [...monitorData.buzzes[buzzRound]].sort((a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp)
      : [];

  const myBuzzEntry = roundBuzzes.find((b) => b.playerIndex === playerIndex);
  const fastestBuzz = roundBuzzes[0];
  const isSingleBuzzLockedByWinner =
    (buzzRound === 'round1' || buzzRound === 'round4') && roundBuzzes.length > 0 && !myBuzzEntry;
  const hasChpAttempted =
    view === 'cau-hoi-phu' && Boolean(chpState.attemptedBuzzPlayers?.[playerIndex]);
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
  currentCanPressBuzz = canPressBuzz;

  // Update border & player card
  stageSectionEl.style.borderColor = viewBorderColor;
  asideEl.setAttribute('aria-label', `Khu vực điều khiển ${playerName}`);
  cardEl.style.borderColor = viewBorderColor;
  cardEl.style.boxShadow = `inset 0 0 0 2px rgba(11, 17, 32, 0.85), 0 0 0 1px rgba(11, 17, 32, 0.9), 0 0 14px ${viewBorderColor}66`;
  cardNameEl.textContent = playerName;
  cardRoundEl.textContent = roundName;

  // Update answer textarea & send button without touching value unless cleared above
  answerInputEl.disabled = !isAnswerOpen;
  answerInputEl.placeholder = isAnswerOpen ? 'Nhập đáp án...' : 'Đáp án đang khóa';
  sendBtnEl.disabled = !isAnswerOpen;
  sendBtnEl.style.backgroundColor = isAnswerOpen ? '#166534' : '';
  sendBtnEl.style.color = isAnswerOpen ? '#FFFFFF' : '';

  // Update buzz button
  buzzBtnEl.disabled = !canPressBuzz;
  buzzBtnEl.style.backgroundColor = canPressBuzz ? '#6B21A8' : '';
  buzzBtnEl.style.color = canPressBuzz ? '#FFFFFF' : '';

  // Update answer status lines
  const answerStatusLines = [];
  if (answerRound === null) {
    answerStatusLines.push('Trạng thái: Đang khóa');
  } else if (isVcnvAnswerLocked) {
    answerStatusLines.push('Trạng thái: Đã bị khóa quyền trả lời');
    if (myAnswerEntry !== undefined) {
      answerStatusLines.push(`Đã gửi: ${myAnswerEntry.answer.toUpperCase()}`);
      answerStatusLines.push(`Thời gian: ${formatTimeMs(myAnswerEntry.timeMs)}`);
    }
  } else {
    answerStatusLines.push(isAnswerOpen ? 'Trạng thái: Đang mở' : 'Trạng thái: Đang khóa');
    if (answerSubmitPending) {
      answerStatusLines.push('Đang gửi đáp án...');
    } else if (answerSubmitError) {
      answerStatusLines.push(`Lỗi: ${answerSubmitError}`);
    }
    if (myAnswerEntry !== undefined) {
      answerStatusLines.push(`Đã gửi: ${myAnswerEntry.answer.toUpperCase()}`);
      answerStatusLines.push(`Thời gian: ${formatTimeMs(myAnswerEntry.timeMs)}`);
    }
  }
  answerStatusCtrl.update(answerStatusLines);

  // Update bell status lines
  const bellStatusLines = [];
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
      holderIdx !== null ? showData.players[holderIdx]?.trim() || `Player ${holderIdx + 1}` : '';
    bellStatusLines.push(holderName ? `Đã có người bấm: ${holderName}` : 'Đã có người bấm chuông');
  } else {
    bellStatusLines.push(isBuzzOpen ? 'Chuông đang mở' : 'Chuông đang khóa');
    if (buzzSubmitError && !myBuzzEntry) {
      bellStatusLines.push(`Lỗi: ${buzzSubmitError}`);
    }
    if (myBuzzEntry) {
      bellStatusLines.push(`Bạn đã bấm (${formatTimeMs(myBuzzEntry.timeMs)})`);
    } else if (buzzRound === 'round2') {
      if (isBuzzOpen) bellStatusLines.push('Chưa bấm (1 lần/lượt)');
    } else if (fastestBuzz) {
      const buzzerName =
        showData.players[fastestBuzz.playerIndex]?.trim() ||
        fastestBuzz.playerName ||
        `Player ${fastestBuzz.playerIndex + 1}`;
      bellStatusLines.push(`Đã có người bấm: ${buzzerName}`);
    }
  }
  bellStatusCtrl.update(bellStatusLines);

  // Update mirrored Viewer stage
  stageCtrl.update(syncState);
}

function connectClient() {
  if (client) {
    client.destroy();
    client = null;
  }
  client = createSyncClient({
    screen: screenId,
    roomId: activeRoomId,
    auth: activeAuth,
    onState: (next) => {
      syncState = { ...next };
      updateUi();
    },
  });
}

connectClient();
updateUi();

window.addEventListener('beforeunload', () => {
  unmountLayout();
  client?.destroy();
});
