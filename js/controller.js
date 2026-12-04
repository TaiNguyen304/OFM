import './page-guard.js';
import { computeLiveCountdownMs } from './autofit.js';
import { parseQuestionExcel } from './excel-parser.js';
import { MediaViewController, syncDriveImageElement } from './media-view.js';
import {
  createRoomOnServer,
  createSyncClient,
  getUrlRoomParams,
} from './realtime-client.js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase-config.js';
import {
  CHP_AUDIO,
  CHP_TIMER_MS,
  DEFAULT_VIEW,
  DISPLAY_SCREENS,
  KHOI_DONG_AUDIO,
  KHOI_DONG_MAX_QUESTIONS,
  OPENING_AUDIO,
  PLAYER_GRADIENT_THEMES,
  TANG_TOC_SUB_VIEWS,
  TKD_AUDIO,
  TT_AUDIO,
  VCNV_AUDIO,
  VCNV_ROW_COUNT,
  VCNV_SUB_VIEWS,
  VD_AUDIO,
  VE_DICH_BOARD_CELL_COUNT,
  VE_DICH_SUB_VIEWS,
  VIEWS,
  buildScreenUrl,
  copyToClipboard,
  createEmptyChpState,
  createEmptyKhoiDongState,
  createEmptyMonitorData,
  createEmptyRoundControl,
  createEmptyShowData,
  createEmptyTangTocState,
  createEmptyVcnvState,
  createEmptyVeDichState,
  escapeHtml,
  getContrastTextForColors,
  getKhoiDongQuestions,
  getPlayerIndexFromScreen,
  getTangTocTimerAudio,
  getVeDichBoardAudio,
  getVeDichPointTheme,
  getVeDichQuestionAudio,
  getViewLabel,
  getViewRounds,
} from './views.js';

if (typeof window !== 'undefined' && SUPABASE_URL && SUPABASE_ANON_KEY) {
  window.__OLYMPIA_SUPABASE__ = window.__OLYMPIA_SUPABASE__ || {
    url: SUPABASE_URL,
    anonKey: SUPABASE_ANON_KEY,
  };
}

const root = document.getElementById('app');

function roomInfoStorageKey(roomId) {
  return `olympia_room_info:${roomId}`;
}

function loadSavedRoomInfo(roomId) {
  if (!roomId || typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(roomInfoStorageKey(roomId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.roomId === roomId && Array.isArray(parsed.playerPasswords)) {
      return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function saveRoomInfo(info) {
  if (!info?.roomId || typeof sessionStorage === 'undefined') return;
  try {
    sessionStorage.setItem(roomInfoStorageKey(info.roomId), JSON.stringify(info));
  } catch {
    // ignore storage errors
  }
}

let activeRoomId = getUrlRoomParams().roomId;
let createdRoomInfo = loadSavedRoomInfo(activeRoomId);
let isCreatingRoom = false;
let createRoomError = '';
let copiedKey = null;
let copyResetTimer = null;

let activePopup = null;
let commonSelectedPlayer = null;
let vcnvTargetRow = 0;
let ttDraftDuration = 30;
let vdDraftLockedBuzz = [false, false, false, false, false];
let chpDraftLockedBuzz = [false, false, false, false, false];

let draftMatchName = '';
let draftQuestionBank = null;
let excelError = '';
let isParsingExcel = false;
let draftPlayers = ['', '', '', '', ''];
let draftHasPlayer5 = false;
let draftScores = [0, 0, 0, 0, 0];
let scoreInputs = ['', '', '', '', ''];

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

let client = null;
let headerEl = null;
let mainEl = null;
let modalEl = null;
let vdMediaCtrl = null;

let lastHeaderSig = '';
let lastMainSig = '';
let lastKdTrackKey = '';
let lastTtDurationSynced = null;

function destroyVdMediaCtrl() {
  if (vdMediaCtrl) {
    vdMediaCtrl.destroy();
    vdMediaCtrl = null;
  }
}

function ensureShell() {
  if (headerEl && mainEl && modalEl && root.contains(headerEl)) return;
  root.innerHTML = '';

  const outer = document.createElement('div');
  outer.className = 'min-h-screen bg-[#0B1120] text-slate-100';

  headerEl = document.createElement('header');
  headerEl.className = 'border-b border-slate-800 bg-[#0F172A]';

  mainEl = document.createElement('main');
  mainEl.className = 'mx-auto max-w-[1440px] space-y-2.5 p-2.5';

  modalEl = document.createElement('div');
  modalEl.id = 'ctrl-modal-host';

  outer.appendChild(headerEl);
  outer.appendChild(mainEl);
  outer.appendChild(modalEl);
  root.appendChild(outer);

  bindHeaderEvents();
  bindMainEvents();
  bindModalEvents();
}

function getLiveKdMs() {
  const kd = syncState.khoiDongState;
  return computeLiveCountdownMs(kd.timerRunning, kd.timerRemainingMs, syncState.khoiDongSyncedAtPerf);
}
function getLiveVcnvMs() {
  const v = syncState.vcnvState;
  return computeLiveCountdownMs(v.timerRunning, v.timerRemainingMs, syncState.vcnvSyncedAtPerf);
}
function getLiveTtMs() {
  const t = syncState.tangTocState;
  return computeLiveCountdownMs(t.timerRunning, t.timerRemainingMs, syncState.tangTocSyncedAtPerf);
}
function getLiveVdMs() {
  const vd = syncState.veDichState;
  return computeLiveCountdownMs(vd.timerRunning, vd.timerRemainingMs, syncState.veDichSyncedAtPerf);
}
function getLiveChpMs() {
  const chp = syncState.chpState;
  return computeLiveCountdownMs(chp.timerRunning, chp.timerRemainingMs, syncState.chpSyncedAtPerf);
}

function updateLiveTimers() {
  if (!mainEl) return;
  const view = syncState.view;
  if (view === 'khoi-dong') {
    const ms = getLiveKdMs();
    for (const el of mainEl.querySelectorAll('[data-role="ctrl-kd-timer"]')) {
      el.textContent = `${(ms / 1000).toFixed(1)}s`;
    }
  } else if (view === 'vuot-chuong-ngai-vat') {
    const ms = getLiveVcnvMs();
    for (const el of mainEl.querySelectorAll('[data-role="ctrl-vcnv-timer"]')) {
      el.textContent = `${(ms / 1000).toFixed(1)}s`;
    }
  } else if (view === 'tang-toc') {
    const ms = getLiveTtMs();
    for (const el of mainEl.querySelectorAll('[data-role="ctrl-tt-timer"]')) {
      el.textContent = `${(ms / 1000).toFixed(1)}s`;
    }
  } else if (view === 've-dich') {
    const ms = getLiveVdMs();
    for (const el of mainEl.querySelectorAll('[data-role="ctrl-vd-timer"]')) {
      el.textContent = `${(ms / 1000).toFixed(2)}s`;
    }
  } else if (view === 'cau-hoi-phu') {
    const ms = getLiveChpMs();
    for (const el of mainEl.querySelectorAll('[data-role="ctrl-chp-timer"]')) {
      el.textContent = `${(ms / 1000).toFixed(1)}s`;
    }
  }
}

async function handleCreateRoom() {
  if (isCreatingRoom) return;
  createRoomError = '';
  isCreatingRoom = true;
  renderHeader();
  renderMain();
  try {
    const info = await createRoomOnServer();
    createdRoomInfo = info;
    saveRoomInfo(info);
    activeRoomId = info.roomId;
    copiedKey = null;
    if (typeof window !== 'undefined') {
      const nextUrl = `${window.location.pathname}?roomid=${encodeURIComponent(info.roomId)}`;
      window.history.replaceState({}, '', nextUrl);
    }
    connectClient();
    activePopup = 'roomInfo';
    renderModal();
  } catch (err) {
    createRoomError = err instanceof Error ? err.message : 'Không thể tạo phòng mới.';
  } finally {
    isCreatingRoom = false;
    renderHeader();
    renderMain();
  }
}

async function handleCopyText(key, text) {
  const ok = await copyToClipboard(text);
  if (!ok) return;
  copiedKey = key;
  if (copyResetTimer !== null) window.clearTimeout(copyResetTimer);
  renderModal();
  copyResetTimer = window.setTimeout(() => {
    if (copiedKey === key) {
      copiedKey = null;
      renderModal();
    }
  }, 1500);
}

function handleSelectView(viewId) {
  if (syncState.view !== viewId) {
    client?.pauseBgm();
  }
  void client?.setView(viewId);
}

function openPopup(type) {
  if (type === 'matchName') {
    draftMatchName = syncState.showData.matchName || '';
  } else if (type === 'excel') {
    draftQuestionBank = syncState.showData.questionBank;
    excelError = '';
    isParsingExcel = false;
  } else if (type === 'players') {
    draftPlayers = [...syncState.showData.players];
    draftHasPlayer5 = Boolean(syncState.showData.hasPlayer5);
  } else if (type === 'scores') {
    draftScores = [...syncState.showData.scores].map((n) => Number(n ?? 0));
    scoreInputs = ['', '', '', '', ''];
  } else if (type === 'vdLockBuzzPlayers') {
    const cur = syncState.veDichState.lockedBuzzPlayers ?? [false, false, false, false, false];
    vdDraftLockedBuzz = [0, 1, 2, 3, 4].map((i) => Boolean(cur[i]));
  } else if (type === 'chpLockBuzzPlayers') {
    const cur = syncState.chpState.lockedBuzzPlayers ?? [false, false, false, false, false];
    chpDraftLockedBuzz = [0, 1, 2, 3, 4].map((i) => Boolean(cur[i]));
  }
  activePopup = type;
  renderModal();
}

function closePopup() {
  if (activePopup === null) return;
  activePopup = null;
  renderModal();
}

function handleAddScore(playerIdx, delta) {
  const nextScores = [...(syncState.showData.scores ?? [0, 0, 0, 0, 0])];
  nextScores[playerIdx] = Number(nextScores[playerIdx] ?? 0) + delta;
  void client?.updateShowData({ scores: nextScores });
}

function handleRevealPlayer(index) {
  const current = syncState.showData.revealedPlayers ?? [false, false, false, false, false];
  const next = [...current];
  next[index] = true;
  void client?.updateShowData({ revealedPlayers: next });
}

function handleHideAllPlayers() {
  void client?.updateShowData({ revealedPlayers: [false, false, false, false, false] });
}

function renderHeader() {
  const sig = JSON.stringify({
    isCreatingRoom,
    activeRoomId,
    connectedScreens: syncState.connectedScreens,
    view: syncState.view,
    hasPasswords: createdRoomInfo?.roomId === activeRoomId,
  });
  if (sig === lastHeaderSig) return;
  lastHeaderSig = sig;

  const screenLinksHtml = DISPLAY_SCREENS.map((screen) => {
    const isConnected = (syncState.connectedScreens[screen.id] || 0) > 0;
    const pIdx = getPlayerIndexFromScreen(screen.id);
    const playerAuth =
      pIdx !== null && activeRoomId && createdRoomInfo?.roomId === activeRoomId
        ? createdRoomInfo.playerPasswords[pIdx]
        : null;
    const screenHref = buildScreenUrl(screen.file, activeRoomId, playerAuth);
    return `
      <a
        href="${escapeHtml(screenHref)}"
        target="_blank"
        rel="noopener noreferrer"
        title="Mở ${escapeHtml(screen.label)} (${escapeHtml(screenHref)})"
        class="inline-flex min-h-[30px] shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] transition-colors duration-150 hover:border-[#EA580C] hover:bg-[#FB923C] hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          isConnected
            ? 'border-emerald-700 bg-emerald-950/60 text-emerald-200'
            : 'border-slate-700 bg-[#1E293B] text-slate-100'
        }"
      >
        <span>${escapeHtml(screen.label)}</span>
      </a>
    `;
  }).join('');

  const viewBtnsHtml = VIEWS.map((v) => {
    const isActive = syncState.view === v.id;
    return `
      <button
        type="button"
        data-action="select-view"
        data-view-id="${escapeHtml(v.id)}"
        data-controller-view-btn="true"
        aria-pressed="${isActive ? 'true' : 'false'}"
        class="min-h-[32px] shrink-0 whitespace-nowrap rounded-md border px-3 py-1 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
          isActive
            ? 'border-blue-500 bg-blue-600 text-white'
            : 'border-slate-800 bg-[#111827] text-slate-300'
        }"
      >
        ${escapeHtml(v.label)}
      </button>
    `;
  }).join('');

  headerEl.innerHTML = `
    <div class="mx-auto max-w-[1440px] space-y-1.5 px-3 py-1.5">
      <div class="overflow-x-auto">
        <div role="group" aria-label="Thiết lập trận đấu và lối tắt màn hình" class="mx-auto flex w-max items-center justify-center gap-1">
          <button
            type="button"
            data-action="create-room"
            ${isCreatingRoom ? 'disabled' : ''}
            style="background-color: #1E40AF; color: #FFFFFF;"
            class="min-h-[30px] shrink-0 whitespace-nowrap rounded-md border border-blue-400 px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            ${isCreatingRoom ? 'Đang tạo phòng...' : 'Tạo phòng'}
          </button>
          ${
            activeRoomId
              ? `<button
                  type="button"
                  data-action="open-popup"
                  data-popup="roomInfo"
                  style="background-color: #0F172A; color: #FFFFFF;"
                  class="min-h-[30px] shrink-0 whitespace-nowrap rounded-md border border-sky-500 px-2.5 py-1 font-mono-tabular text-[11px] font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                >Phòng: ${escapeHtml(activeRoomId)}</button>`
              : ''
          }
          <button
            type="button"
            data-action="open-popup"
            data-popup="matchName"
            style="background-color: #0F766E; color: #FFFFFF;"
            class="min-h-[30px] shrink-0 whitespace-nowrap rounded-md border border-teal-900 px-2.5 py-1 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >Nhập tên trận</button>
          <button
            type="button"
            data-action="open-popup"
            data-popup="excel"
            style="background-color: #166534; color: #FFFFFF;"
            class="min-h-[30px] shrink-0 whitespace-nowrap rounded-md border border-emerald-900 px-2.5 py-1 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >Nhập đề Excel</button>
          <button
            type="button"
            data-action="open-popup"
            data-popup="players"
            style="background-color: #3730A3; color: #FFFFFF;"
            class="min-h-[30px] shrink-0 whitespace-nowrap rounded-md border border-indigo-900 px-2.5 py-1 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >Nhập tên 5 người chơi</button>
          <button
            type="button"
            data-action="open-popup"
            data-popup="scores"
            style="background-color: #FACC15; color: #000000;"
            class="min-h-[30px] shrink-0 whitespace-nowrap rounded-md border border-yellow-500 px-2.5 py-1 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >Set điểm thủ công</button>
          <span aria-hidden="true" class="mx-1 h-5 w-px shrink-0 bg-slate-700"></span>
          ${screenLinksHtml}
        </div>
      </div>

      <div class="overflow-x-auto border-t border-slate-800/80 pt-1.5">
        <div role="group" aria-label="Chọn View hiển thị" class="mx-auto flex w-max items-center justify-center gap-1">
          ${viewBtnsHtml}
        </div>
      </div>
    </div>
  `;
}

function renderMain() {
  const { view, showData, monitorData, roundControl, khoiDongState, vcnvState, tangTocState, veDichState, chpState } =
    syncState;
  const { buzzRound, answerRound } = getViewRounds(view);
  const isAnswerOpen = answerRound !== null && Boolean(roundControl.answerUnlocked[answerRound]);
  const isBuzzOpen = buzzRound !== null && Boolean(roundControl.buzzUnlocked[buzzRound]);
  const playerCount = showData.hasPlayer5 ? 5 : 4;
  const playerIndices = Array.from({ length: playerCount }, (_, i) => i);

  // Sync Khởi động commonSelectedPlayer reset when turn/question/buzz count changes
  const kd = khoiDongState;
  const kdTrackKey = `${kd.questionIndex}|${kd.turnType}|${monitorData.buzzes.round1.length}`;
  if (kdTrackKey !== lastKdTrackKey) {
    lastKdTrackKey = kdTrackKey;
    commonSelectedPlayer = null;
  }

  // Sync Tăng tốc draft duration when server duration changes
  if (tangTocState.durationSec !== lastTtDurationSynced) {
    lastTtDurationSynced = tangTocState.durationSec;
    ttDraftDuration = tangTocState.durationSec;
  }

  const kdDisplayMs = getLiveKdMs();
  const kdIsPartial = kdDisplayMs < 60000 && kdDisplayMs > 0;
  const kdZero = kdDisplayMs <= 0;

  // Build structural signature for #ctrl-main so background ticks don't reset scroll/selects/media
  let mainSig = JSON.stringify({
    createRoomError,
    isCreatingRoom,
    roomError: syncState.roomError,
    activeRoomId,
    view,
    isAnswerOpen,
    isBuzzOpen,
    players: showData.players,
    hasPlayer5: showData.hasPlayer5,
    scores: showData.scores,
    revealedPlayers: showData.revealedPlayers,
    commonSelectedPlayer,
    vcnvTargetRow,
    ttDraftDuration,
  });

  if (view === 'khoi-dong') {
    mainSig += JSON.stringify({
      kdTurnType: kd.turnType,
      kdActivePlayerIndex: kd.activePlayerIndex,
      kdQuestionIndex: kd.questionIndex,
      kdFinished: kd.finished,
      kdGraphicsVisible: kd.graphicsVisible,
      kdQuestionVisible: kd.questionVisible,
      kdTimerRunning: kd.timerRunning,
      kdIsPartial,
      kdZero,
      kdQuestions: getKhoiDongQuestions(showData.questionBank, kd),
      buzz1: monitorData.buzzes.round1,
    });
  } else if (view === 'vuot-chuong-ngai-vat') {
    mainSig += JSON.stringify({
      vcnvSub: vcnvState.subView,
      vcnvRowsVisible: vcnvState.rowsVisible,
      vcnvSelRow: vcnvState.selectedRowIndex,
      vcnvRowStatuses: vcnvState.rowStatuses,
      vcnvQG: vcnvState.questionGraphicVisible,
      vcnvQV: vcnvState.questionVisible,
      vcnvLockP5: vcnvState.lockBuzzPlayer5,
      vcnvPieces: vcnvState.pieces,
      vcnvRevPieces: vcnvState.revealedPieces,
      vcnvItems: showData.questionBank?.vuotChuongNgaiVat,
      vcnvImageLink: showData.questionBank?.vcnvImageLink,
      ans2: monitorData.answers.round2,
      buzz2: monitorData.buzzes.round2,
    });
  } else if (view === 'tang-toc') {
    mainSig += JSON.stringify({
      ttSub: tangTocState.subView,
      ttQIdx: tangTocState.questionIndex,
      ttDur: tangTocState.durationSec,
      ttQG: tangTocState.questionGraphicVisible,
      ttQV: tangTocState.questionVisible,
      ttMV: tangTocState.mediaVisible,
      ttItems: showData.questionBank?.tangToc,
      ans3: monitorData.answers.round3,
    });
  } else if (view === 've-dich') {
    mainSig += JSON.stringify({
      vdSub: veDichState.subView,
      vdMode: veDichState.mode,
      vdBM: veDichState.boardMusic,
      vdQM: veDichState.questionMusic,
      vdSelP: veDichState.selectedPlayerIndex,
      vdQIdx: veDichState.questionIndex,
      vdCells: veDichState.revealedBoardCells,
      vdBG: veDichState.boardGraphicVisible,
      vdQG: veDichState.questionGraphicVisible,
      vdQV: veDichState.questionVisible,
      vdMV: veDichState.mediaVisible,
      vdMPlaying: veDichState.mediaPlaying,
      vdStar: veDichState.starSelected,
      vdClock: veDichState.clockDurationSec,
      vdItems: showData.questionBank?.veDich,
      ans4: monitorData.answers.round4,
      buzz4: monitorData.buzzes.round4,
    });
  } else if (view === 'cau-hoi-phu') {
    mainSig += JSON.stringify({
      chpQIdx: chpState.questionIndex,
      chpQG: chpState.questionGraphicVisible,
      chpQV: chpState.questionVisible,
      chpVisP: chpState.visiblePlayers,
      chpLockP: chpState.lockedBuzzPlayers,
      chpAttP: chpState.attemptedBuzzPlayers,
      chpActiveB: chpState.activeBuzzPlayerIndex,
      chpItems: showData.questionBank?.chp,
      buzzChp: monitorData.buzzes.chp,
    });
  }

  const isVdMediaView =
    syncState.roomError !== 'not-found' &&
    view === 've-dich' &&
    veDichState.subView === 'media' &&
    Boolean((showData.questionBank?.veDich ?? [])[veDichState.questionIndex]?.mediaLink?.trim()) &&
    veDichState.mediaVisible;

  if (mainSig === lastMainSig) {
    if (isVdMediaView && vdMediaCtrl) {
      const vdItem = (showData.questionBank?.veDich ?? [])[veDichState.questionIndex];
      vdMediaCtrl.update({
        src: vdItem?.mediaLink || '',
        visible: veDichState.mediaVisible,
        playNonce: veDichState.mediaPlayNonce,
        playing: veDichState.mediaPlaying,
        positionMs: veDichState.mediaPositionMs,
        syncedAtPerf: syncState.veDichSyncedAtPerf,
        muted: true,
      });
    }
    updateLiveTimers();
    return;
  }

  // Preserve scroll positions of scrollable lists & active Ve Dich media player
  const vdGridScrollEl = mainEl.querySelector('[data-role="vd-question-grid"]');
  const savedVdGridScroll = vdGridScrollEl ? vdGridScrollEl.scrollTop : 0;

  let preservedVdMediaNode = null;
  if (isVdMediaView && vdMediaCtrl) {
    preservedVdMediaNode = vdMediaCtrl.root;
    if (preservedVdMediaNode.parentNode) {
      preservedVdMediaNode.parentNode.removeChild(preservedVdMediaNode);
    }
  } else {
    destroyVdMediaCtrl();
  }

  let preservedVcnvImgWrap = null;
  if (view === 'vuot-chuong-ngai-vat' && vcnvState.subView === 'hinh-anh') {
    preservedVcnvImgWrap = mainEl.querySelector('#ctrl-vcnv-img-wrap');
  }

  lastMainSig = mainSig;

  const errorBannerHtml = createRoomError
    ? `<div class="mx-auto max-w-4xl rounded-lg border border-red-800/80 bg-red-950/50 px-4 py-2.5 text-xs text-red-200">${escapeHtml(
        createRoomError,
      )}</div>`
    : '';

  if (syncState.roomError === 'not-found') {
    destroyVdMediaCtrl();
    mainEl.innerHTML = `
      ${errorBannerHtml}
      <section class="mx-auto max-w-lg rounded-xl border border-red-800/70 bg-[#111827] p-6 text-center shadow-2xl">
        <h2 class="font-display text-xl text-white">Không tìm thấy phòng ${escapeHtml(activeRoomId || '')}</h2>
        <p class="mt-2 text-sm text-slate-300">
          Mã phòng này không tồn tại hoặc đã kết thúc. Bạn có thể tạo phòng mới ngay bên dưới.
        </p>
        <div class="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            data-action="create-room"
            ${isCreatingRoom ? 'disabled' : ''}
            style="background-color: #1E40AF; color: #FFFFFF;"
            class="min-h-[40px] rounded-lg border border-blue-400 px-4 py-2 text-xs font-medium"
          >Tạo phòng mới</button>
          <button
            type="button"
            data-action="reset-default-mode"
            style="background-color: #334155; color: #FFFFFF;"
            class="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs"
          >Về chế độ mặc định</button>
        </div>
      </section>
    `;
    return;
  }

  let viewHtml = '';

  if (view === 'trong') {
    viewHtml = `
      <section aria-labelledby="trong-view-heading" class="mx-auto max-w-4xl rounded-xl border border-slate-800 bg-[#111827] p-6">
        <h2 id="trong-view-heading" class="font-display text-lg text-white">View Trống</h2>
        <div class="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            data-action="play-audio"
            data-src="${escapeHtml(OPENING_AUDIO.intro)}"
            data-channel="bgm"
            style="background-color: #1E40AF; color: #FFFFFF;"
            class="min-h-[42px] min-w-[110px] whitespace-nowrap rounded-lg border border-blue-900 px-5 py-2.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >Intro</button>
          <button
            type="button"
            data-action="play-audio"
            data-src="${escapeHtml(OPENING_AUDIO.open)}"
            data-channel="bgm"
            style="background-color: #166534; color: #FFFFFF;"
            class="min-h-[42px] min-w-[110px] whitespace-nowrap rounded-lg border border-emerald-900 px-5 py-2.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >Open</button>
        </div>
      </section>
    `;
  } else if (view === 'danh-sach-nguoi-choi') {
    viewHtml = `
      <section aria-labelledby="players-view-heading" class="mx-auto max-w-4xl rounded-xl border border-slate-800 bg-[#111827] p-6">
        <h2 id="players-view-heading" class="font-display text-lg text-white">Danh sách người chơi</h2>
        <div class="mt-4 flex flex-wrap items-center gap-2.5">
          ${[0, 1, 2, 3, 4]
            .map((index) => {
              const isRevealed = Boolean(showData.revealedPlayers?.[index]);
              const theme = PLAYER_GRADIENT_THEMES[index];
              return `
                <button
                  type="button"
                  data-action="reveal-player"
                  data-index="${index}"
                  aria-pressed="${isRevealed ? 'true' : 'false'}"
                  style="background-image: linear-gradient(135deg, ${theme.from} 0%, ${theme.to} 100%); color: ${theme.textColor};"
                  class="min-h-[42px] whitespace-nowrap rounded-lg border px-4 py-2 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    isRevealed ? 'border-white ring-2 ring-white/50' : 'border-slate-700'
                  }"
                >Hiện Player ${index + 1}</button>
              `;
            })
            .join('')}
          <button
            type="button"
            data-action="hide-all-players"
            style="background-color: #9F1239; color: #FFFFFF;"
            class="min-h-[42px] whitespace-nowrap rounded-lg border border-rose-900 px-4 py-2 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >Ẩn tất cả</button>
        </div>
        <div class="mt-5 border-t border-slate-800 pt-4">
          <div class="mb-2.5 text-xs text-slate-400">Soundboard</div>
          <div class="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-action="play-audio"
              data-src="${escapeHtml(OPENING_AUDIO.introduce)}"
              data-channel="bgm"
              style="background-color: #1E40AF; color: #FFFFFF;"
              class="min-h-[42px] whitespace-nowrap rounded-lg border border-blue-900 px-5 py-2 text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >Giới thiệu thí sinh</button>
          </div>
        </div>
      </section>
    `;
  } else if (view === 'khoi-dong') {
    const kdActivePlayerIndex = Math.min(playerCount - 1, Math.max(0, kd.activePlayerIndex));
    const kdQuestions = getKhoiDongQuestions(showData.questionBank, kd);
    const kdTotalQuestions = Math.min(KHOI_DONG_MAX_QUESTIONS, kdQuestions.length);
    const kdCurrentQuestion = kdQuestions[kd.questionIndex];
    const kdSortedBuzzes = [...monitorData.buzzes.round1].sort(
      (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
    );
    const kdFastestBuzz = kdSortedBuzzes[0];
    const kdEffectiveTarget =
      commonSelectedPlayer !== null && commonSelectedPlayer < playerCount
        ? commonSelectedPlayer
        : kdFastestBuzz !== undefined && kdFastestBuzz.playerIndex < playerCount
          ? kdFastestBuzz.playerIndex
          : null;
    const startDisabled = kd.timerRunning || kd.finished || kdZero || kdTotalQuestions === 0;
    const judgeDisabled = kd.finished || kdTotalQuestions === 0 || (kd.turnType === 'common' && kdEffectiveTarget === null);
    const skipDisabled = kd.finished || kdTotalQuestions === 0;

    viewHtml = `
      <div class="mx-auto grid max-w-[1360px] grid-cols-1 items-start gap-4 lg:grid-cols-[1fr_250px_220px]">
        <section aria-labelledby="khoi-dong-heading" class="space-y-3.5 rounded-xl border border-slate-800 bg-[#111827] p-4">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div class="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
              <h2 id="khoi-dong-heading" class="font-display text-base text-white">Vòng 1: Khởi động</h2>
              <span class="font-mono-tabular text-xs text-slate-400">
                Câu ${kdTotalQuestions > 0 ? kd.questionIndex + 1 : 0}/${kdTotalQuestions} · ${
                  kd.finished
                    ? 'Đã kết thúc lượt'
                    : `${kd.graphicsVisible ? 'Đồ họa: Hiện' : 'Đồ họa: Ẩn'} · ${
                        (kd.questionVisible ?? true) ? 'Câu hỏi: Hiện' : 'Câu hỏi: Ẩn'
                      }`
                }
              </span>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-action="kd-animate-graphics"
                style="background-color: #1E40AF; color: #FFFFFF;"
                class="min-h-[36px] whitespace-nowrap rounded-lg border border-blue-900 px-3 py-1.5 text-xs transition-colors duration-150"
              >Chạy animation đồ họa</button>
              <button
                type="button"
                data-action="kd-toggle-graphics"
                style="background-color: ${kd.graphicsVisible ? '#3730A3' : '#115E59'}; color: #FFFFFF;"
                class="min-h-[36px] whitespace-nowrap rounded-lg border border-slate-700 px-3 py-1.5 text-xs transition-colors duration-150"
              >${kd.graphicsVisible ? 'Ẩn đồ họa' : 'Hiện đồ họa'}</button>
              <button
                type="button"
                data-action="kd-toggle-question"
                style="background-color: ${(kd.questionVisible ?? true) ? '#065F46' : '#9F1239'}; color: #FFFFFF;"
                class="min-h-[36px] whitespace-nowrap rounded-lg border border-slate-700 px-3 py-1.5 text-xs transition-colors duration-150"
              >${(kd.questionVisible ?? true) ? 'Ẩn câu hỏi' : 'Hiện câu hỏi'}</button>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <span class="mr-1 text-xs text-slate-400">Lượt:</span>
            ${playerIndices
              .map((idx) => {
                const theme = PLAYER_GRADIENT_THEMES[idx] ?? PLAYER_GRADIENT_THEMES[0];
                const isTurnActive = kd.turnType === 'individual' && kd.activePlayerIndex === idx;
                const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
                return `
                  <button
                    type="button"
                    data-action="kd-select-turn"
                    data-turn-type="individual"
                    data-player-index="${idx}"
                    aria-pressed="${isTurnActive ? 'true' : 'false'}"
                    style="background-image: linear-gradient(135deg, ${theme.from} 0%, ${theme.to} 100%); color: ${theme.textColor};"
                    class="min-h-[36px] whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs transition-colors duration-150 ${
                      isTurnActive ? 'border-white ring-2 ring-white/60' : 'border-slate-700 opacity-85'
                    }"
                  >${escapeHtml(pName)}</button>
                `;
              })
              .join('')}
            <button
              type="button"
              data-action="kd-select-turn"
              data-turn-type="common"
              aria-pressed="${kd.turnType === 'common' ? 'true' : 'false'}"
              style="background-color: #6B21A8; color: #FFFFFF;"
              class="min-h-[36px] whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs transition-colors duration-150 ${
                kd.turnType === 'common' ? 'border-white ring-2 ring-white/60' : 'border-purple-900 opacity-85'
              }"
            >Lượt chung</button>
          </div>

          <div class="space-y-2.5 border-y border-slate-800 py-3">
            ${
              kd.turnType === 'individual'
                ? `
                  <div class="flex flex-wrap items-center justify-between gap-3">
                    <div class="flex items-baseline gap-2.5">
                      <span class="text-xs text-slate-400">Đồng hồ:</span>
                      <span data-role="ctrl-kd-timer" class="font-mono-tabular text-2xl text-emerald-400">${(kdDisplayMs / 1000).toFixed(1)}s</span>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        data-action="kd-timer-start"
                        ${startDisabled ? 'disabled' : ''}
                        ${startDisabled ? '' : 'style="background-color: #166534; color: #FFFFFF;"'}
                        class="min-h-[38px] whitespace-nowrap rounded-lg border border-emerald-900 px-3.5 py-1.5 text-xs transition-colors duration-150"
                      >${kdIsPartial ? 'Tiếp tục' : 'Bắt đầu 60s'}</button>
                      <button
                        type="button"
                        data-action="kd-timer-pause"
                        ${!kd.timerRunning ? 'disabled' : ''}
                        ${!kd.timerRunning ? '' : 'style="background-color: #FACC15; color: #000000;"'}
                        class="min-h-[38px] whitespace-nowrap rounded-lg border border-yellow-600 px-3.5 py-1.5 text-xs transition-colors duration-150"
                      >Tạm dừng</button>
                      <button
                        type="button"
                        data-action="kd-timer-reset"
                        style="background-color: #334155; color: #FFFFFF;"
                        class="min-h-[38px] whitespace-nowrap rounded-lg border border-slate-600 px-3.5 py-1.5 text-xs transition-colors duration-150"
                      >Reset lượt</button>
                    </div>
                  </div>
                `
                : `
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        data-action="kd-buzz"
                        data-buzz-action="open"
                        ${isBuzzOpen || kdFastestBuzz !== undefined ? 'disabled' : ''}
                        ${isBuzzOpen || kdFastestBuzz !== undefined ? '' : 'style="background-color: #6B21A8; color: #FFFFFF;"'}
                        class="min-h-[36px] whitespace-nowrap rounded-lg border border-purple-900 px-3 py-1.5 text-xs transition-colors duration-150"
                      >Mở chuông</button>
                      <button
                        type="button"
                        data-action="kd-buzz"
                        data-buzz-action="reset-open"
                        style="background-color: #166534; color: #FFFFFF;"
                        class="min-h-[36px] whitespace-nowrap rounded-lg border border-emerald-900 px-3 py-1.5 text-xs transition-colors duration-150"
                      >Reset và Mở</button>
                      <button
                        type="button"
                        data-action="kd-buzz"
                        data-buzz-action="reset-lock"
                        style="background-color: #991B1B; color: #FFFFFF;"
                        class="min-h-[36px] whitespace-nowrap rounded-lg border border-red-900 px-3 py-1.5 text-xs transition-colors duration-150"
                      >Reset và khóa</button>
                      <button
                        type="button"
                        data-action="kd-timer-reset"
                        style="background-color: #334155; color: #FFFFFF;"
                        class="min-h-[36px] whitespace-nowrap rounded-lg border border-slate-600 px-3 py-1.5 text-xs transition-colors duration-150"
                      >Reset lượt</button>
                      <button
                        type="button"
                        data-action="kd-common-bgm"
                        style="background-color: #0F766E; color: #FFFFFF;"
                        class="min-h-[36px] whitespace-nowrap rounded-lg border border-teal-900 px-3 py-1.5 text-xs transition-colors duration-150"
                      >Chạy nhạc nền</button>
                    </div>
                    <div class="text-xs">
                      ${
                        kdFastestBuzz
                          ? `<span class="font-mono-tabular text-emerald-400">${escapeHtml(
                              showData.players[kdFastestBuzz.playerIndex]?.trim() ||
                                `Player ${kdFastestBuzz.playerIndex + 1}`,
                            )} (${(kdFastestBuzz.timeMs / 1000).toFixed(3)}s)</span>`
                          : `<span class="text-slate-400">${isBuzzOpen ? 'Chuông đang mở' : 'Chuông đang khóa'}</span>`
                      }
                    </div>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="mr-1 text-xs text-slate-400">Thí sinh:</span>
                    ${playerIndices
                      .map((idx) => {
                        const theme = PLAYER_GRADIENT_THEMES[idx] ?? PLAYER_GRADIENT_THEMES[0];
                        const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
                        const hasBuzzWinner = kdFastestBuzz !== undefined;
                        const isBuzzWinner = hasBuzzWinner && kdFastestBuzz.playerIndex === idx;
                        const isOtherAfterBuzz = hasBuzzWinner && !isBuzzWinner;
                        const isSelected = kdEffectiveTarget === idx;
                        return `
                          <button
                            type="button"
                            data-action="kd-select-common-player"
                            data-player-index="${idx}"
                            ${isOtherAfterBuzz ? 'disabled' : ''}
                            aria-pressed="${isSelected ? 'true' : 'false'}"
                            ${
                              isOtherAfterBuzz
                                ? ''
                                : `style="background-image: linear-gradient(135deg, ${theme.from} 0%, ${theme.to} 100%); color: ${theme.textColor};"`
                            }
                            class="min-h-[36px] whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                              isSelected ? 'border-white ring-2 ring-white/70' : 'border-slate-700 opacity-85'
                            }"
                          >${escapeHtml(pName)} (${showData.scores[idx] ?? 0}đ)</button>
                        `;
                      })
                      .join('')}
                  </div>
                `
            }
          </div>

          <div class="space-y-3">
            <div class="rounded-lg bg-[#0B1120] px-3.5 py-2.5">
              <div class="text-sm leading-snug text-white">
                ${escapeHtml(
                  kdTotalQuestions === 0
                    ? 'Chưa có câu hỏi cho lượt này (hãy bấm "Nhập đề Excel").'
                    : kdCurrentQuestion?.question || '—',
                )}
              </div>
              ${
                kdCurrentQuestion?.answer
                  ? `<div class="mt-1.5 text-xs text-emerald-400">Đáp án: ${escapeHtml(kdCurrentQuestion.answer)}</div>`
                  : ''
              }
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-action="kd-judge"
                data-result="correct"
                ${judgeDisabled ? 'disabled' : ''}
                ${judgeDisabled ? '' : 'style="background-color: #166534; color: #FFFFFF;"'}
                class="min-h-[40px] min-w-[110px] whitespace-nowrap rounded-lg border border-emerald-900 px-4 py-2 text-sm transition-colors duration-150"
              >Đúng (+10)</button>
              <button
                type="button"
                data-action="kd-judge"
                data-result="wrong"
                ${judgeDisabled ? 'disabled' : ''}
                ${judgeDisabled ? '' : 'style="background-color: #991B1B; color: #FFFFFF;"'}
                class="min-h-[40px] min-w-[110px] whitespace-nowrap rounded-lg border border-red-900 px-4 py-2 text-sm transition-colors duration-150"
              >${kd.turnType === 'common' ? 'Sai (-5)' : 'Sai (0đ)'}</button>
              <button
                type="button"
                data-action="kd-judge"
                data-result="skip"
                ${skipDisabled ? 'disabled' : ''}
                ${skipDisabled ? '' : 'style="background-color: #1E40AF; color: #FFFFFF;"'}
                class="min-h-[40px] min-w-[110px] whitespace-nowrap rounded-lg border border-blue-900 px-4 py-2 text-sm transition-colors duration-150"
              >Bỏ qua</button>
            </div>
          </div>
        </section>

        <aside aria-labelledby="khoi-dong-scores-heading" class="space-y-3 rounded-xl border border-slate-800 bg-[#111827] p-4">
          <h2 id="khoi-dong-scores-heading" class="border-b border-slate-800 pb-2.5 font-display text-base text-white">Điểm thí sinh</h2>
          <div class="flex flex-col gap-2">
            ${playerIndices
              .map((idx) => {
                const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
                const pScore = Number(showData.scores[idx] ?? 0);
                const isHighlighted =
                  (kd.turnType === 'individual' && idx === kdActivePlayerIndex) ||
                  (kd.turnType === 'common' && kdFastestBuzz?.playerIndex === idx);
                const bgColor = isHighlighted ? '#F472B6' : '#1E40AF';
                const textColor = getContrastTextForColors([bgColor]);
                return `
                  <div
                    style="background-color: ${bgColor}; color: ${textColor};"
                    class="flex min-h-[44px] items-center justify-between gap-2.5 rounded-lg border px-3.5 py-2 transition-colors duration-150 ${
                      isHighlighted ? 'border-white ring-2 ring-white/50' : 'border-blue-400/60'
                    }"
                  >
                    <span class="truncate font-display text-sm">${escapeHtml(pName)}</span>
                    <span class="shrink-0 font-mono-tabular text-base font-semibold">${pScore}</span>
                  </div>
                `;
              })
              .join('')}
          </div>
        </aside>

        <aside aria-labelledby="khoi-dong-soundboard-heading" class="space-y-3 rounded-xl border border-slate-800 bg-[#111827] p-4">
          <h2 id="khoi-dong-soundboard-heading" class="border-b border-slate-800 pb-2.5 font-display text-base text-white">Soundboard</h2>
          <div class="flex flex-col gap-2">
            <button type="button" data-action="play-audio" data-src="${escapeHtml(KHOI_DONG_AUDIO.kd)}" data-channel="bgm" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[40px] w-full whitespace-nowrap rounded-lg border border-blue-900 px-4 py-2 text-xs transition-colors duration-150">KĐ</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(KHOI_DONG_AUDIO.start)}" data-channel="bgm" style="background-color: #166534; color: #FFFFFF;" class="min-h-[40px] w-full whitespace-nowrap rounded-lg border border-emerald-900 px-4 py-2 text-xs transition-colors duration-150">Start</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(KHOI_DONG_AUDIO.blank)}" data-channel="bgm" style="background-color: #334155; color: #FFFFFF;" class="min-h-[40px] w-full whitespace-nowrap rounded-lg border border-slate-600 px-4 py-2 text-xs transition-colors duration-150">Ô trống</button>
            <button type="button" data-action="stop-all-audio" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[40px] w-full whitespace-nowrap rounded-lg border border-red-900 px-4 py-2 text-xs transition-colors duration-150">Dừng tất cả âm thanh</button>
          </div>
        </aside>
      </div>
    `;
  } else if (view === 'vuot-chuong-ngai-vat') {
    const vcnv = vcnvState;
    const vcnvDisplayMs = getLiveVcnvMs();
    const vcnvItems = showData.questionBank?.vuotChuongNgaiVat ?? [];
    const vcnvSelectedRowIdx = vcnv.selectedRowIndex;
    const vcnvSelectedItem = vcnvSelectedRowIdx !== null ? vcnvItems[vcnvSelectedRowIdx] : undefined;
    const vcnvSortedBuzzes = [...monitorData.buzzes.round2].sort(
      (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
    );
    const vcnvFastestBuzz = vcnvSortedBuzzes[0];

    let subBodyHtml = '';
    if (vcnv.subView === 'hang-ngang') {
      subBodyHtml = `
        <div class="grid grid-cols-1 items-start gap-2.5 lg:grid-cols-[1fr_275px]">
          <div class="space-y-1 rounded-lg border border-slate-800 bg-[#0B1120] p-2.5">
            <div class="mb-1 flex items-center justify-between text-[11px] text-slate-400">
              <span>8 hàng · ${vcnv.rowsVisible ? 'Đang hiện' : 'Đang ẩn'}</span>
              <span>${
                vcnvSelectedRowIdx !== null
                  ? `Đang chọn Hàng ${vcnvSelectedRowIdx + 1}`
                  : `Chọn hàng ${vcnvTargetRow + 1}`
              }</span>
            </div>
            ${Array.from({ length: VCNV_ROW_COUNT }, (_, rowIdx) => {
              const item = vcnvItems[rowIdx];
              const answerChars = (item?.answer ?? '').replace(/\s+/g, '').split('');
              const circleCount = item ? (item.charCount > 0 ? item.charCount : answerChars.length) : 0;
              const status = vcnv.rowStatuses[rowIdx] ?? 'unselected';
              const isTargeted = vcnvTargetRow === rowIdx;

              let circleBg = '#FFFFFF';
              let circleText = '#000000';
              let circleBorder = '#94A3B8';
              if (status === 'selected') {
                circleBg = '#1E40AF';
                circleText = '#FFFFFF';
                circleBorder = '#93C5FD';
              } else if (status === 'correct') {
                circleBg = '#38BDF8';
                circleText = '#000000';
                circleBorder = '#0284C7';
              } else if (status === 'wrong') {
                circleBg = '#000000';
                circleText = '#FFFFFF';
                circleBorder = '#475569';
              }

              const circlesHtml =
                circleCount > 0
                  ? Array.from({ length: circleCount }, (_, charIdx) => {
                      const ch = status === 'correct' ? (answerChars[charIdx] ?? '').toUpperCase() : '';
                      return `<span style="background-color: ${circleBg}; color: ${circleText}; border-color: ${circleBorder};" class="inline-flex h-4 w-4 items-center justify-center rounded-full border text-[9px] uppercase">${escapeHtml(ch)}</span>`;
                    }).join('')
                  : '<span class="text-[11px] text-slate-500">Chưa có dữ liệu</span>';

              return `
                <div
                  data-action="vcnv-target-row"
                  data-row-index="${rowIdx}"
                  class="flex cursor-pointer items-center justify-between gap-2 rounded-md border px-2 py-1 transition-colors ${
                    isTargeted ? 'border-blue-400 bg-slate-900' : 'border-slate-800 bg-[#111827]'
                  }"
                >
                  <div class="flex min-w-0 items-center gap-1.5">
                    <span class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-slate-700 bg-[#0B1120] font-mono-tabular text-[11px] text-slate-200">${
                      rowIdx + 1
                    }</span>
                    <div class="flex flex-wrap items-center gap-0.5">${circlesHtml}</div>
                  </div>
                  <div class="flex shrink-0 items-center gap-1.5 text-[11px]">
                    ${
                      circleCount > 0
                        ? `<span class="rounded bg-slate-800 px-1 py-0.5 font-mono-tabular text-[10px] text-slate-300">${circleCount}</span>`
                        : ''
                    }
                    <span class="max-w-[110px] truncate text-emerald-300">${escapeHtml(item?.answer || '—')}</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="space-y-2 rounded-lg border border-slate-800 bg-[#0B1120] p-2.5">
            <div>
              <div class="mb-1 text-[11px] text-slate-400">Hàng ngang được chọn (1–8)</div>
              <div class="grid grid-cols-8 gap-1">
                ${Array.from({ length: VCNV_ROW_COUNT }, (_, idx) => {
                  const isT = vcnvTargetRow === idx;
                  return `
                    <button
                      type="button"
                      data-action="vcnv-target-row"
                      data-row-index="${idx}"
                      style="background-color: ${isT ? '#1E40AF' : '#1E293B'}; color: #FFFFFF;"
                      class="min-h-[28px] rounded border text-xs ${isT ? 'border-white ring-1 ring-white/60' : 'border-slate-700'}"
                    >${idx + 1}</button>
                  `;
                }).join('')}
              </div>
            </div>
            <div class="grid grid-cols-2 gap-1.5">
              <button type="button" data-action="vcnv-select-row" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[30px] rounded-md border border-blue-900 px-2 py-1 text-[11px]">Chọn hàng ngang</button>
              <button type="button" data-action="vcnv-deselect-row" style="background-color: #334155; color: #FFFFFF;" class="min-h-[30px] rounded-md border border-slate-600 px-2 py-1 text-[11px]">Bỏ chọn hàng</button>
              <button type="button" data-action="vcnv-judge-row" data-result="correct" ${vcnvSelectedRowIdx === null ? 'disabled' : 'style="background-color: #166534; color: #FFFFFF;"'} class="min-h-[30px] rounded-md border border-emerald-900 px-2 py-1 text-xs">Đúng</button>
              <button type="button" data-action="vcnv-judge-row" data-result="wrong" ${vcnvSelectedRowIdx === null ? 'disabled' : 'style="background-color: #991B1B; color: #FFFFFF;"'} class="min-h-[30px] rounded-md border border-red-900 px-2 py-1 text-xs">Sai</button>
              <button type="button" data-action="vcnv-toggle-rows" style="background-color: ${vcnv.rowsVisible ? '#9F1239' : '#0F766E'}; color: #FFFFFF;" class="min-h-[30px] rounded-md border border-slate-700 px-2 py-1 text-[11px]">${
                vcnv.rowsVisible ? 'Ẩn hàng ngang' : 'Hiện hàng ngang'
              }</button>
              <button type="button" data-action="vcnv-final-15s" style="background-color: #CA8A04; color: #000000;" class="min-h-[30px] rounded-md border border-yellow-500 px-2 py-1 text-xs font-semibold">15s cuối</button>
              <button type="button" data-action="vcnv-reveal-all-rows" style="background-color: #0284C7; color: #FFFFFF;" class="min-h-[30px] rounded-md border border-sky-900 px-2 py-1 text-[11px] leading-tight">Hiện tất cả đáp án</button>
              <button type="button" data-action="vcnv-reset-all-rows" style="background-color: #475569; color: #FFFFFF;" class="min-h-[30px] rounded-md border border-slate-600 px-2 py-1 text-[11px] leading-tight">Reset hàng ngang</button>
              <button type="button" data-action="vcnv-close-question" style="background-color: #334155; color: #FFFFFF;" class="col-span-2 min-h-[30px] rounded-md border border-slate-600 px-2 py-1 text-xs">Đóng câu hỏi</button>
            </div>
            <div class="border-t border-slate-800 pt-2">
              <div class="mb-1 text-[11px] text-slate-400">Điều khiển chuông</div>
              <div class="grid grid-cols-2 gap-1.5">
                <button type="button" data-action="vcnv-buzz" data-buzz-action="open" style="background-color: #6B21A8; color: #FFFFFF;" class="min-h-[28px] rounded-md border border-purple-900 px-2 py-1 text-[11px]">Mở chuông</button>
                <button type="button" data-action="vcnv-buzz" data-buzz-action="lock" style="background-color: #7F1D1D; color: #FFFFFF;" class="min-h-[28px] rounded-md border border-red-900 px-2 py-1 text-[11px]">Khóa chuông</button>
                <button type="button" data-action="vcnv-buzz" data-buzz-action="reset-open" style="background-color: #166534; color: #FFFFFF;" class="min-h-[28px] rounded-md border border-emerald-900 px-2 py-1 text-[11px]">Reset và mở</button>
                <button type="button" data-action="vcnv-buzz" data-buzz-action="reset-lock" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[28px] rounded-md border border-red-900 px-2 py-1 text-[11px]">Reset và khóa</button>
              </div>
            </div>
          </div>
        </div>
      `;
    } else if (vcnv.subView === 'cau-hoi') {
      subBodyHtml = `
        <div class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0B1120] p-3">
            <div class="space-y-1">
              <div class="text-[11px] text-slate-400">${
                vcnvSelectedRowIdx !== null ? `Hàng ngang ${vcnvSelectedRowIdx + 1}` : 'Chưa chọn hàng ngang'
              }</div>
              <div class="text-sm text-white">${escapeHtml(
                vcnvSelectedItem?.question || 'Chưa có câu hỏi cho hàng ngang này.',
              )}</div>
              ${
                vcnvSelectedItem?.answer
                  ? `<div class="text-xs text-emerald-400">Đáp án: ${escapeHtml(vcnvSelectedItem.answer)}</div>`
                  : ''
              }
              <div class="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs">
                <span class="text-slate-400">Trạng thái graphic câu hỏi:</span>
                <span class="${vcnv.questionGraphicVisible ? 'font-semibold text-emerald-400' : 'font-semibold text-rose-400'}">${
                  vcnv.questionGraphicVisible ? 'Đang hiện' : 'Đang ẩn'
                }</span>
                <span class="text-slate-600">·</span>
                <span class="text-slate-400">Câu hỏi:</span>
                <span class="${vcnv.questionVisible ? 'font-semibold text-emerald-400' : 'font-semibold text-amber-400'}">${
                  vcnv.questionVisible ? 'Đang hiện' : 'Đang ẩn'
                }</span>
              </div>
            </div>
            <div class="flex shrink-0 items-center gap-2">
              <span class="text-xs text-slate-400">Đồng hồ:</span>
              <span data-role="ctrl-vcnv-timer" class="rounded-lg border border-yellow-600 bg-yellow-950/60 px-3 py-1 font-mono-tabular text-lg text-yellow-300">${(vcnvDisplayMs / 1000).toFixed(1)}s</span>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            <button type="button" data-action="vcnv-toggle-qg" style="background-color: ${vcnv.questionGraphicVisible ? '#3730A3' : '#115E59'}; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-slate-700 px-3 py-1 text-xs">${
              vcnv.questionGraphicVisible ? 'Ẩn graphic câu hỏi' : 'Hiện graphic câu hỏi'
            }</button>
            <button type="button" data-action="vcnv-animate-question" style="background-color: #7C3AED; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-violet-900 px-3 py-1 text-xs">Chạy animation câu hỏi</button>
            <button type="button" data-action="vcnv-toggle-question" style="background-color: ${vcnv.questionVisible ? '#065F46' : '#9F1239'}; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-slate-700 px-3 py-1 text-xs">${
              vcnv.questionVisible ? 'Ẩn câu hỏi' : 'Hiện câu hỏi'
            }</button>
            <button type="button" data-action="vcnv-start-15s" style="background-color: #166534; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-emerald-900 px-3.5 py-1 text-xs">15s</button>
            <button type="button" data-action="vcnv-final-15s" style="background-color: #CA8A04; color: #000000;" class="min-h-[34px] whitespace-nowrap rounded-md border border-yellow-500 px-3 py-1 text-xs font-semibold">15s cuối</button>
            <button type="button" data-action="vcnv-close-question" style="background-color: #334155; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-slate-600 px-3 py-1 text-xs">Đóng câu hỏi</button>
            <button type="button" data-action="vcnv-show-answers" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-blue-900 px-3 py-1 text-xs">Hiện đáp án</button>
            <button type="button" data-action="vcnv-judge-row" data-result="correct" ${vcnvSelectedRowIdx === null ? 'disabled' : 'style="background-color: #166534; color: #FFFFFF;"'} class="min-h-[34px] whitespace-nowrap rounded-md border border-emerald-900 px-3 py-1 text-xs">Đúng</button>
            <button type="button" data-action="vcnv-judge-row" data-result="wrong" ${vcnvSelectedRowIdx === null ? 'disabled' : 'style="background-color: #991B1B; color: #FFFFFF;"'} class="min-h-[34px] whitespace-nowrap rounded-md border border-red-900 px-3 py-1 text-xs">Sai</button>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" data-action="vcnv-buzz" data-buzz-action="open" style="background-color: #6B21A8; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-purple-900 px-3 py-1 text-xs">Mở chuông</button>
              <button type="button" data-action="vcnv-buzz" data-buzz-action="lock" style="background-color: #7F1D1D; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-red-900 px-3 py-1 text-xs">Khóa chuông</button>
              <button type="button" data-action="vcnv-buzz" data-buzz-action="reset-open" style="background-color: #166534; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-emerald-900 px-3 py-1 text-xs">Reset và mở</button>
              <button type="button" data-action="vcnv-buzz" data-buzz-action="reset-lock" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-red-900 px-3 py-1 text-xs">Reset và khóa</button>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" data-action="open-popup" data-popup="vcnvLockPlayers" style="background-color: #B45309; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-amber-700 px-3 py-1 text-xs">Khóa quyền gõ đáp án</button>
              <label class="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-700 bg-[#0B1120] px-3 py-1.5 text-xs text-slate-100">
                <input type="checkbox" data-action="vcnv-toggle-lock-p5" ${vcnv.lockBuzzPlayer5 ? 'checked' : ''} class="h-3.5 w-3.5 accent-amber-500" />
                <span>Khóa chuông P5</span>
              </label>
            </div>
          </div>
        </div>
      `;
    } else if (vcnv.subView === 'dap-an') {
      subBodyHtml = `
        <div class="space-y-3">
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" data-action="vcnv-animate-answers" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-blue-900 px-3.5 py-1 text-xs">Chạy animation trượt</button>
            <button type="button" data-action="clear-monitor" data-kind="answer" data-round="round2" style="background-color: #3730A3; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-indigo-900 px-3.5 py-1 text-xs">Xóa đáp án vòng 2</button>
          </div>
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
            ${playerIndices
              .map((idx) => {
                const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
                const ansEntry = monitorData.answers.round2.find((a) => a.playerIndex === idx);
                return `
                  <div class="rounded-lg border border-slate-800 bg-[#0B1120] p-2.5">
                    <div class="truncate text-xs text-blue-400">${escapeHtml(pName)}</div>
                    <div class="mt-1 break-words text-sm text-white">${escapeHtml(ansEntry ? ansEntry.answer.toUpperCase() : '—')}</div>
                    <div class="mt-1 font-mono-tabular text-[11px] text-emerald-400">${ansEntry ? `${(ansEntry.timeMs / 1000).toFixed(3)}s` : 'Chưa gửi'}</div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `;
    } else if (vcnv.subView === 'hinh-anh') {
      const svgPaths = vcnv.pieces
        .slice(0, VCNV_ROW_COUNT)
        .map((shape) => {
          const pieceIdx = Math.max(0, Math.min(VCNV_ROW_COUNT - 1, shape.pieceNumber - 1));
          const isRevealed = Boolean(vcnv.revealedPieces[pieceIdx]);
          return `<path data-action="vcnv-toggle-piece" data-piece-index="${pieceIdx}" role="button" tabindex="0" aria-label="Miếng ghép ${shape.pieceNumber}" d="${escapeHtml(shape.path)}" fill="${
            isRevealed ? '#0F172A' : '#1E40AF'
          }" fill-opacity="${isRevealed ? '0.2' : '1'}" stroke="#FFFFFF" stroke-opacity="${
            isRevealed ? '0.45' : '0.85'
          }" stroke-width="1.75" vector-effect="non-scaling-stroke" class="cursor-pointer transition-opacity hover:fill-orange-400" />`;
        })
        .join('');

      const numsHtml = vcnv.pieces
        .slice(0, VCNV_ROW_COUNT)
        .map((shape) => {
          const pieceIdx = Math.max(0, Math.min(VCNV_ROW_COUNT - 1, shape.pieceNumber - 1));
          if (vcnv.revealedPieces[pieceIdx]) return '';
          return `<span style="left: ${shape.cx}%; top: ${shape.cy}%; transform: translate(-50%, -50%); color: #FFFFFF; text-shadow: 0 2px 6px rgba(0, 0, 0, 0.75);" class="absolute font-display text-2xl font-black leading-none sm:text-3xl">${shape.pieceNumber}</span>`;
        })
        .join('');

      subBodyHtml = `
        <div class="grid grid-cols-1 items-start gap-2.5 lg:grid-cols-[1fr_240px]">
          <div id="ctrl-vcnv-board" class="relative mx-auto aspect-video max-h-[340px] w-full overflow-hidden rounded-lg border border-slate-700 bg-[#0B1120]">
            <div id="ctrl-vcnv-img-wrap" class="absolute inset-0 h-full w-full"></div>
            <svg viewBox="0 0 160 90" preserveAspectRatio="none" class="absolute inset-0 h-full w-full">${svgPaths}</svg>
            <div class="pointer-events-none absolute inset-0">${numsHtml}</div>
          </div>
          <div class="space-y-2.5 rounded-lg border border-slate-800 bg-[#0B1120] p-2.5">
            <div class="text-[11px] text-slate-400">Điều khiển 8 miếng ghép</div>
            <div class="grid grid-cols-4 gap-1">
              ${Array.from({ length: VCNV_ROW_COUNT }, (_, idx) => {
                const isRevealed = Boolean(vcnv.revealedPieces[idx]);
                return `<button type="button" data-action="vcnv-toggle-piece" data-piece-index="${idx}" style="background-color: ${
                  isRevealed ? '#166534' : '#1E40AF'
                }; color: #FFFFFF;" class="min-h-[32px] rounded-md border border-slate-700 text-xs">${idx + 1}</button>`;
              }).join('')}
            </div>
            <div class="grid grid-cols-2 gap-1.5">
              <button type="button" data-action="vcnv-set-all-pieces" data-revealed="true" style="background-color: #166534; color: #FFFFFF;" class="min-h-[32px] rounded-md border border-emerald-900 px-2 py-1 text-xs">Mở tất cả</button>
              <button type="button" data-action="vcnv-set-all-pieces" data-revealed="false" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[32px] rounded-md border border-red-900 px-2 py-1 text-xs">Đóng tất cả</button>
              <button type="button" data-action="vcnv-randomize-pieces" style="background-color: #3730A3; color: #FFFFFF;" class="col-span-2 min-h-[32px] rounded-md border border-indigo-900 px-2 py-1 text-xs">Đảo ngẫu nhiên số 1–8</button>
              <button type="button" data-action="vcnv-final-15s" style="background-color: #CA8A04; color: #000000;" class="min-h-[34px] rounded-md border border-yellow-500 px-2 py-1 text-xs font-semibold">15s cuối</button>
              <button type="button" data-action="vcnv-close-question" style="background-color: #334155; color: #FFFFFF;" class="min-h-[34px] rounded-md border border-slate-600 px-2 py-1 text-xs">Đóng câu hỏi</button>
            </div>
          </div>
        </div>
      `;
    }

    viewHtml = `
      <div class="mx-auto grid max-w-[1440px] grid-cols-1 items-start gap-3 lg:grid-cols-[1fr_350px_175px]">
        <section aria-labelledby="vcnv-heading" class="space-y-3 rounded-xl border border-slate-800 bg-[#111827] p-3.5">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <h2 id="vcnv-heading" class="mr-1 font-display text-sm text-white">Vòng 2: VCNV</h2>
              ${VCNV_SUB_VIEWS.map((sv) => {
                const isSubActive = vcnv.subView === sv.id;
                return `
                  <button
                    type="button"
                    data-action="vcnv-subview"
                    data-subview="${escapeHtml(sv.id)}"
                    data-controller-view-btn="true"
                    aria-pressed="${isSubActive ? 'true' : 'false'}"
                    class="min-h-[32px] whitespace-nowrap rounded-md border px-2.5 py-1 text-xs transition-colors duration-150 ${
                      isSubActive ? 'border-yellow-400 bg-yellow-400 text-black' : 'border-slate-700 bg-[#0B1120] text-slate-200'
                    }"
                  >${escapeHtml(sv.label)}</button>
                `;
              }).join('')}
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <div data-role="ctrl-vcnv-timer" class="rounded-md border border-yellow-600 bg-yellow-950/60 px-2.5 py-1 font-mono-tabular text-xs font-semibold text-yellow-300">${(vcnvDisplayMs / 1000).toFixed(1)}s</div>
              <div style="background-color: ${isAnswerOpen ? '#166534' : '#991B1B'}; color: #FFFFFF;" class="rounded-md border border-white/20 px-2.5 py-1 text-[11px]">Đáp án: ${isAnswerOpen ? 'Mở' : 'Khóa'}</div>
              <div style="background-color: ${isBuzzOpen ? '#166534' : '#991B1B'}; color: #FFFFFF;" class="rounded-md border border-white/20 px-2.5 py-1 text-[11px]">Chuông: ${isBuzzOpen ? 'Mở' : 'Khóa'}</div>
            </div>
          </div>
          ${subBodyHtml}
        </section>

        <div class="space-y-3">
          <aside aria-labelledby="vcnv-scores-heading" class="space-y-2.5 rounded-xl border border-slate-800 bg-[#111827] p-3">
            <h2 id="vcnv-scores-heading" class="border-b border-slate-800 pb-2 font-display text-sm text-white">Điểm thí sinh</h2>
            <div class="flex flex-col gap-1.5">
              ${playerIndices
                .map((idx) => {
                  const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
                  const pScore = Number(showData.scores[idx] ?? 0);
                  const isHighlighted = vcnvFastestBuzz?.playerIndex === idx;
                  const bgColor = isHighlighted ? '#F472B6' : '#1E40AF';
                  const textColor = getContrastTextForColors([bgColor]);
                  return `
                    <div class="flex items-center gap-1">
                      <div style="background-color: ${bgColor}; color: ${textColor};" class="flex min-h-[34px] min-w-0 flex-1 items-center justify-between gap-1.5 rounded-md border px-2.5 py-1 transition-colors duration-150 ${
                        isHighlighted ? 'border-white ring-2 ring-white/50' : 'border-blue-400/60'
                      }">
                        <span class="truncate font-display text-xs">${escapeHtml(pName)}</span>
                        <span class="shrink-0 font-mono-tabular text-xs font-semibold">${pScore}</span>
                      </div>
                      <div class="flex shrink-0 items-center gap-0.5">
                        ${[80, 50, 30, 15, 10]
                          .map(
                            (pts) => `<button type="button" data-action="add-score" data-player-index="${idx}" data-delta="${pts}" style="background-color: #166534; color: #FFFFFF;" class="min-h-[34px] min-w-[32px] rounded-md border border-emerald-900 px-1 py-0.5 font-mono-tabular text-[11px] transition-colors">+${pts}</button>`,
                          )
                          .join('')}
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </aside>

          <aside aria-labelledby="vcnv-buzz-order-heading" class="space-y-2 rounded-xl border border-slate-800 bg-[#111827] p-3">
            <div class="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <h2 id="vcnv-buzz-order-heading" class="font-display text-sm text-white">Thứ tự bấm chuông</h2>
              <span class="font-mono-tabular text-[11px] text-slate-400">${vcnvSortedBuzzes.length} lượt</span>
            </div>
            ${
              vcnvSortedBuzzes.length === 0
                ? '<div class="rounded-md border border-slate-800 bg-[#0B1120] px-2.5 py-2 text-xs text-slate-400">Chưa có thí sinh bấm chuông</div>'
                : `<ol class="space-y-1">${vcnvSortedBuzzes
                    .map((entry, rankIdx) => {
                      const pName =
                        showData.players[entry.playerIndex]?.trim() ||
                        entry.playerName ||
                        `Player ${entry.playerIndex + 1}`;
                      const isFirst = rankIdx === 0;
                      return `
                        <li class="flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-xs ${
                          isFirst ? 'border-purple-500/80 bg-purple-950/50 text-white' : 'border-slate-800 bg-[#0B1120] text-slate-200'
                        }">
                          <div class="flex min-w-0 items-center gap-1.5">
                            <span class="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded font-mono-tabular text-[10px] font-semibold ${
                              isFirst ? 'bg-purple-600 text-white' : 'bg-slate-800 text-slate-300'
                            }">${rankIdx + 1}</span>
                            <span class="truncate font-display text-xs">${escapeHtml(pName)}</span>
                          </div>
                          <span class="shrink-0 font-mono-tabular text-xs font-semibold text-emerald-400">${(entry.timeMs / 1000).toFixed(3)}s</span>
                        </li>
                      `;
                    })
                    .join('')}</ol>`
            }
          </aside>
        </div>

        <aside aria-labelledby="vcnv-soundboard-heading" class="space-y-2.5 rounded-xl border border-slate-800 bg-[#111827] p-3">
          <h2 id="vcnv-soundboard-heading" class="border-b border-slate-800 pb-2 font-display text-sm text-white">Soundboard</h2>
          <div class="flex flex-col gap-1.5">
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VCNV_AUDIO.intro)}" data-channel="bgm" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[36px] w-full whitespace-nowrap rounded-md border border-blue-900 px-3 py-1.5 text-xs">Intro</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VCNV_AUDIO.intro2)}" data-channel="bgm" style="background-color: #1D4ED8; color: #FFFFFF;" class="min-h-[36px] w-full whitespace-nowrap rounded-md border border-blue-900 px-3 py-1.5 text-xs">Intro 2</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VCNV_AUDIO.sub1)}" data-channel="bgm" style="background-color: #4338CA; color: #FFFFFF;" class="min-h-[36px] w-full whitespace-nowrap rounded-md border border-indigo-900 px-3 py-1.5 text-xs">Sub 1</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VCNV_AUDIO.sub2)}" data-channel="bgm" style="background-color: #6D28D9; color: #FFFFFF;" class="min-h-[36px] w-full whitespace-nowrap rounded-md border border-violet-900 px-3 py-1.5 text-xs">Sub 2</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VCNV_AUDIO.key)}" data-channel="bgm" style="background-color: #0F766E; color: #FFFFFF;" class="min-h-[36px] w-full whitespace-nowrap rounded-md border border-teal-900 px-3 py-1.5 text-xs">Số chữ cái</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VCNV_AUDIO.dungCnv)}" data-channel="bgm" style="background-color: #166534; color: #FFFFFF;" class="min-h-[36px] w-full whitespace-nowrap rounded-md border border-emerald-900 px-3 py-1.5 text-xs">Đúng CNV</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VCNV_AUDIO.blank)}" data-channel="bgm" style="background-color: #334155; color: #FFFFFF;" class="min-h-[36px] w-full whitespace-nowrap rounded-md border border-slate-600 px-3 py-1.5 text-xs">Ô trống</button>
            <button type="button" data-action="stop-all-audio" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[36px] w-full whitespace-nowrap rounded-md border border-red-900 px-3 py-1.5 text-xs">Dừng tất cả âm thanh</button>
          </div>
        </aside>
      </div>
    `;
  } else if (view === 'tang-toc') {
    const tt = tangTocState;
    const ttDisplayMs = getLiveTtMs();
    const ttItems = showData.questionBank?.tangToc ?? [];
    const ttQuestionSlots = Math.max(5, ttItems.length);
    const ttSelectedItem = ttItems[tt.questionIndex];

    const ttSortedAnswers = playerIndices
      .map((idx) => ({
        idx,
        entry: monitorData.answers.round3.find((a) => a.playerIndex === idx),
      }))
      .sort((a, b) => {
        if (a.entry && b.entry) {
          return a.entry.timeMs - b.entry.timeMs || a.entry.timestamp - b.entry.timestamp;
        }
        if (a.entry && !b.entry) return -1;
        if (!a.entry && b.entry) return 1;
        return a.idx - b.idx;
      });

    const subHtml =
      tt.subView === 'cau-hoi'
        ? `
          <div class="space-y-3">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="mr-1 text-xs text-slate-400">Chọn câu:</span>
              ${Array.from({ length: ttQuestionSlots }, (_, idx) => {
                const isA = tt.questionIndex === idx;
                return `<button type="button" data-action="tt-select-question" data-q-index="${idx}" style="background-color: ${
                  isA ? '#7E22CE' : '#1E293B'
                }; color: #FFFFFF;" class="min-h-[30px] rounded-md border px-3 py-1 text-xs transition-colors ${
                  isA ? 'border-purple-300 ring-1 ring-purple-300' : 'border-slate-700'
                }">Câu ${idx + 1}</button>`;
              }).join('')}
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#0B1120] p-3">
              <div class="min-w-0 flex-1 space-y-1">
                <div class="text-[11px] text-slate-400">
                  Câu ${tt.questionIndex + 1} · Thời gian đang đặt: <span class="font-semibold text-purple-300">${tt.durationSec} giây</span>
                </div>
                <div class="text-sm text-white">${escapeHtml(ttSelectedItem?.question || 'Chưa có câu hỏi cho lượt này.')}</div>
                ${
                  ttSelectedItem?.answer
                    ? `<div class="text-xs text-emerald-400">Đáp án: ${escapeHtml(ttSelectedItem.answer)}</div>`
                    : ''
                }
                <div class="truncate text-[11px] text-slate-400">Media: <span class="text-slate-200">${escapeHtml(
                  ttSelectedItem?.mediaLink || 'Không có link media',
                )}</span></div>
                <div class="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs">
                  <span class="text-slate-400">Trạng thái graphic câu hỏi:</span>
                  <span class="${tt.questionGraphicVisible ? 'font-semibold text-emerald-400' : 'font-semibold text-rose-400'}">${
                    tt.questionGraphicVisible ? 'Đang hiện' : 'Đang ẩn'
                  }</span>
                  <span class="text-slate-600">·</span>
                  <span class="text-slate-400">Nội dung:</span>
                  <span class="${tt.questionVisible ? 'font-semibold text-emerald-400' : 'font-semibold text-amber-400'}">${
                    tt.questionVisible ? 'Đang hiện' : 'Đang ẩn'
                  }</span>
                  <span class="text-slate-600">·</span>
                  <span class="text-slate-400">Media:</span>
                  <span class="${tt.mediaVisible ? 'font-semibold text-emerald-400' : 'font-semibold text-amber-400'}">${
                    tt.mediaVisible ? 'Đang hiện' : 'Đang ẩn'
                  }</span>
                </div>
              </div>
              <div class="flex shrink-0 items-center gap-2">
                <span class="text-xs text-slate-400">Đồng hồ:</span>
                <span data-role="ctrl-tt-timer" class="rounded-lg border border-purple-500 bg-purple-950/60 px-3 py-1 font-mono-tabular text-lg text-purple-200">${(ttDisplayMs / 1000).toFixed(1)}s</span>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" data-action="tt-toggle-qg" style="background-color: ${tt.questionGraphicVisible ? '#3730A3' : '#115E59'}; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-slate-700 px-3 py-1 text-xs">${
                tt.questionGraphicVisible ? 'Ẩn graphic câu hỏi' : 'Hiện graphic câu hỏi'
              }</button>
              <button type="button" data-action="tt-animate-question" style="background-color: #7C3AED; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-violet-900 px-3 py-1 text-xs">Chạy animation câu hỏi</button>
              <button type="button" data-action="tt-toggle-question" style="background-color: ${tt.questionVisible ? '#92400E' : '#0F766E'}; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-slate-700 px-3 py-1 text-xs">${
                tt.questionVisible ? 'Ẩn nội dung câu hỏi' : 'Hiện nội dung câu hỏi'
              }</button>
              <button type="button" data-action="tt-toggle-media" style="background-color: ${tt.mediaVisible ? '#065F46' : '#9F1239'}; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-slate-700 px-3 py-1 text-xs">${
                tt.mediaVisible ? 'Ẩn Media' : 'Hiện Media'
              }</button>
            </div>

            <div class="flex flex-wrap items-center gap-1.5 border-t border-slate-800 pt-2.5">
              <label for="tt-duration-select" class="text-xs text-slate-300">Thời gian trả lời:</label>
              <select id="tt-duration-select" data-action="tt-draft-duration" class="min-h-[34px] rounded-md border border-slate-700 bg-[#0B1120] px-2.5 py-1 text-xs text-white focus:border-purple-400 focus:outline-none">
                <option value="20" ${ttDraftDuration === 20 ? 'selected' : ''}>20 giây</option>
                <option value="30" ${ttDraftDuration === 30 ? 'selected' : ''}>30 giây</option>
                <option value="40" ${ttDraftDuration === 40 ? 'selected' : ''}>40 giây</option>
              </select>
              <button type="button" data-action="tt-set-duration" style="background-color: #0F766E; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-teal-900 px-3 py-1 text-xs">Set</button>
              <button type="button" data-action="tt-run-media-timer" style="background-color: #6B21A8; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-purple-500 px-3 py-1 text-xs">Chạy Media và tính giờ</button>
              <button type="button" data-action="tt-start-timer" style="background-color: #166534; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-emerald-900 px-3 py-1 text-xs">Tính giờ</button>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2.5">
              <div class="flex flex-wrap items-center gap-1.5">
                <button type="button" data-action="tt-show-answers" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-blue-900 px-3 py-1 text-xs">Hiện đáp án</button>
                <button type="button" data-action="play-audio" data-src="${escapeHtml(TT_AUDIO.correct)}" data-channel="sfx" style="background-color: #166534; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-emerald-900 px-3 py-1 text-xs">Đúng</button>
                <button type="button" data-action="play-audio" data-src="${escapeHtml(TT_AUDIO.wrong)}" data-channel="sfx" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-red-900 px-3 py-1 text-xs">Sai</button>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <button type="button" data-action="toggle-round-lock" data-kind="answer" data-round="round3" data-open="${!isAnswerOpen}" style="background-color: ${isAnswerOpen ? '#991B1B' : '#166534'}; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-slate-700 px-3 py-1 text-xs">${
                  isAnswerOpen ? 'Khóa đáp án' : 'Mở đáp án'
                }</button>
                <button type="button" data-action="clear-monitor" data-kind="answer" data-round="round3" style="background-color: #3730A3; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-indigo-900 px-3 py-1 text-xs">Xóa đáp án</button>
                <button type="button" data-action="tt-close-question" style="background-color: #475569; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-slate-500 px-3 py-1 text-xs">Đóng câu hỏi</button>
              </div>
            </div>
          </div>
        `
        : `
          <div class="space-y-3">
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" data-action="tt-animate-answers" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-blue-900 px-3.5 py-1 text-xs">Chạy animation trượt</button>
              <button type="button" data-action="clear-monitor" data-kind="answer" data-round="round3" style="background-color: #3730A3; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-indigo-900 px-3.5 py-1 text-xs">Xóa đáp án vòng 3</button>
              <button type="button" data-action="play-audio" data-src="${escapeHtml(TT_AUDIO.correct)}" data-channel="sfx" style="background-color: #166534; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-emerald-900 px-3 py-1 text-xs">Đúng</button>
              <button type="button" data-action="play-audio" data-src="${escapeHtml(TT_AUDIO.wrong)}" data-channel="sfx" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-red-900 px-3 py-1 text-xs">Sai</button>
              <button type="button" data-action="tt-close-question" style="background-color: #475569; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded-md border border-slate-500 px-3 py-1 text-xs">Đóng câu hỏi</button>
            </div>
            <div class="rounded-lg border border-emerald-900/60 bg-emerald-950/30 px-3 py-2 text-xs">
              <span class="text-emerald-400">Đáp án chính thức: </span>
              <span class="font-display text-sm text-emerald-200">${escapeHtml(ttSelectedItem?.answer || '—')}</span>
            </div>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
              ${ttSortedAnswers
                .map(({ idx, entry }, rankIdx) => {
                  const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
                  return `
                    <div class="rounded-lg border border-slate-800 bg-[#0B1120] p-2.5">
                      <div class="flex items-center justify-between gap-1 text-xs text-purple-300">
                        <span class="truncate">${escapeHtml(pName)}</span>
                        ${entry ? `<span class="shrink-0 font-mono-tabular text-[10px] text-slate-400">#${rankIdx + 1}</span>` : ''}
                      </div>
                      <div class="mt-1 break-words text-sm text-white">${escapeHtml(entry ? entry.answer.toUpperCase() : '—')}</div>
                      <div class="mt-1 font-mono-tabular text-[11px] text-emerald-400">${entry ? `${(entry.timeMs / 1000).toFixed(3)}s` : 'Chưa gửi'}</div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        `;

    viewHtml = `
      <div class="mx-auto grid max-w-[1440px] grid-cols-1 items-start gap-3 lg:grid-cols-[1fr_430px_170px]">
        <section aria-labelledby="tang-toc-heading" class="space-y-3 rounded-xl border border-slate-800 bg-[#111827] p-3.5">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <h2 id="tang-toc-heading" class="mr-1 font-display text-sm text-white">Vòng 3: Tăng tốc</h2>
              ${TANG_TOC_SUB_VIEWS.map((sv) => {
                const isSubActive = tt.subView === sv.id;
                return `
                  <button
                    type="button"
                    data-action="tt-subview"
                    data-subview="${escapeHtml(sv.id)}"
                    data-controller-view-btn="true"
                    aria-pressed="${isSubActive ? 'true' : 'false'}"
                    class="min-h-[32px] whitespace-nowrap rounded-md border px-2.5 py-1 text-xs transition-colors duration-150 ${
                      isSubActive ? 'border-purple-400 bg-purple-600 text-white' : 'border-slate-700 bg-[#0B1120] text-slate-200'
                    }"
                  >${escapeHtml(sv.label)}</button>
                `;
              }).join('')}
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <div data-role="ctrl-tt-timer" class="rounded-md border border-purple-500 bg-purple-950/60 px-2.5 py-1 font-mono-tabular text-xs font-semibold text-purple-200">${(ttDisplayMs / 1000).toFixed(1)}s</div>
              <div style="background-color: ${isAnswerOpen ? '#166534' : '#991B1B'}; color: #FFFFFF;" class="rounded-md border border-white/20 px-2.5 py-1 text-[11px]">Đáp án: ${isAnswerOpen ? 'Mở' : 'Khóa'}</div>
            </div>
          </div>
          ${subHtml}
        </section>

        <aside aria-labelledby="tt-scores-heading" class="space-y-2.5 rounded-xl border border-slate-800 bg-[#111827] p-3">
          <h2 id="tt-scores-heading" class="border-b border-slate-800 pb-2 font-display text-sm text-white">Điểm số</h2>
          <div class="flex flex-col gap-1.5">
            ${playerIndices
              .map((idx) => {
                const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
                const pScore = Number(showData.scores[idx] ?? 0);
                const bgColor = '#581C87';
                const textColor = getContrastTextForColors([bgColor]);
                return `
                  <div class="flex items-center gap-1">
                    <div style="background-color: ${bgColor}; color: ${textColor};" class="flex min-h-[34px] min-w-0 flex-1 items-center justify-between gap-1.5 rounded-md border border-purple-400/70 px-2.5 py-1">
                      <span class="truncate font-display text-xs">${escapeHtml(pName)}</span>
                      <span class="shrink-0 font-mono-tabular text-xs font-semibold">${pScore}</span>
                    </div>
                    <div class="flex shrink-0 items-center gap-0.5">
                      ${[40, 30, 25, 20, 15, 10]
                        .map(
                          (pts) => `<button type="button" data-action="add-score" data-player-index="${idx}" data-delta="${pts}" style="background-color: #166534; color: #FFFFFF;" class="min-h-[34px] min-w-[30px] rounded-md border border-emerald-900 px-1 py-0.5 font-mono-tabular text-[11px] transition-colors">+${pts}</button>`,
                        )
                        .join('')}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </aside>

        <aside aria-labelledby="tt-soundboard-heading" class="space-y-2.5 rounded-xl border border-slate-800 bg-[#111827] p-3">
          <h2 id="tt-soundboard-heading" class="border-b border-slate-800 pb-2 font-display text-sm text-white">Soundboard</h2>
          <div class="flex flex-col gap-1.5">
            <button type="button" data-action="play-audio" data-src="${escapeHtml(TT_AUDIO.intro)}" data-channel="bgm" style="background-color: #6B21A8; color: #FFFFFF;" class="min-h-[38px] w-full whitespace-nowrap rounded-md border border-purple-400 px-3 py-1.5 text-xs">Intro</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(TT_AUDIO.sub)}" data-channel="bgm" style="background-color: #4C1D95; color: #FFFFFF;" class="min-h-[38px] w-full whitespace-nowrap rounded-md border border-violet-500 px-3 py-1.5 text-xs">Sub</button>
          </div>
        </aside>
      </div>
    `;
  } else if (view === 've-dich') {
    const vd = veDichState;
    const vdDisplayMs = getLiveVdMs();
    const vdItems = showData.questionBank?.veDich ?? [];
    const vdSelectedItem = vd.questionIndex >= 0 ? vdItems[vd.questionIndex] : undefined;
    const vdSortedBuzzes = [...monitorData.buzzes.round4].sort(
      (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
    );
    const vdScoreButtons = [80, 60, 40, 30, 20, 10, -5, -10, -15, -20, -30, -40, -60, -80];

    let subBodyHtml = '';
    if (vd.subView === 'bang') {
      subBodyHtml = `
        <div class="space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B1120] px-2.5 py-1.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" data-action="vd-toggle-bg" style="background-color: ${vd.boardGraphicVisible ? '#166534' : '#334155'}; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-white/20 px-2.5 py-0.5 text-xs">${
                vd.boardGraphicVisible ? 'Ẩn bảng' : 'Hiện bảng'
              }</button>
              <button type="button" data-action="vd-animate-board" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-red-400 px-2.5 py-0.5 text-xs">Chạy animation bảng</button>
              <button type="button" data-action="vd-reset-board" style="background-color: #334155; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-slate-600 px-2.5 py-0.5 text-xs">Reset bảng</button>
            </div>
            ${
              vdSelectedItem
                ? `<div class="text-[11px] text-slate-300">Đang chọn: <span class="text-red-300">Câu ${vd.questionIndex + 1}</span> · ${escapeHtml(
                    vdSelectedItem.category || 'Chung',
                  )} · ${vdSelectedItem.points ? `${escapeHtml(vdSelectedItem.points)}đ` : '—'}</div>`
                : ''
            }
          </div>

          <div class="grid grid-cols-6 gap-1 rounded-lg border border-slate-800 bg-[#0B1120] p-2">
            ${Array.from({ length: VE_DICH_BOARD_CELL_COUNT }, (_, cellIdx) => {
              const item = vdItems[cellIdx];
              const isRevealed = Boolean(vd.revealedBoardCells?.[cellIdx]);
              const isSelected = vd.questionIndex === cellIdx;
              const pointTheme = getVeDichPointTheme(item?.points ?? '');
              const bgColor = isRevealed ? pointTheme.bg : '#1E293B';
              const textColor = isRevealed ? pointTheme.text : '#FFFFFF';
              const borderColor = isSelected ? '#FFFFFF' : isRevealed ? pointTheme.border : '#475569';
              return `
                <button
                  type="button"
                  data-action="vd-select-cell"
                  data-cell-index="${cellIdx}"
                  style="background-color: ${bgColor}; color: ${textColor}; border-color: ${borderColor};"
                  class="flex min-h-[42px] flex-col items-center justify-center rounded border px-1 py-0.5 text-center transition-colors ${
                    isSelected ? 'ring-2 ring-white' : ''
                  }"
                >
                  <span class="font-mono-tabular text-[11px] font-bold leading-tight">${
                    isRevealed ? (item?.points ? `${escapeHtml(item.points)} điểm` : '—') : cellIdx + 1
                  }</span>
                  ${isRevealed ? `<span class="line-clamp-1 w-full text-[10px] leading-tight">${escapeHtml(item?.category || '—')}</span>` : ''}
                </button>
              `;
            }).join('')}
          </div>

          <div class="flex flex-wrap items-center gap-1 border-t border-slate-800 pt-2">
            <button type="button" data-action="vd-show-answers" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-red-400 px-2.5 py-0.5 text-[11px]">Hiện đáp án</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VD_AUDIO.correct)}" data-channel="sfx" style="background-color: #166534; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-emerald-700 px-2.5 py-0.5 text-[11px]">Đúng</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VD_AUDIO.wrong)}" data-channel="sfx" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-red-800 px-2.5 py-0.5 text-[11px]">Sai</button>
            <button type="button" data-action="open-popup" data-popup="vdLockBuzzPlayers" style="background-color: #334155; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-slate-500 px-2.5 py-0.5 text-[11px]">Khóa chuông đối với</button>
            <button type="button" data-action="vd-close-question" style="background-color: #475569; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-slate-500 px-2.5 py-0.5 text-[11px]">Đóng câu hỏi</button>
            <button type="button" data-action="toggle-round-lock" data-kind="answer" data-round="round4" data-open="${!isAnswerOpen}" style="background-color: ${isAnswerOpen ? '#991B1B' : '#166534'}; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-slate-700 px-2 py-0.5 text-[11px]">${
              isAnswerOpen ? 'Khóa đáp án' : 'Mở đáp án'
            }</button>
            <button type="button" data-action="clear-monitor" data-kind="answer" data-round="round4" style="background-color: #3730A3; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-indigo-900 px-2 py-0.5 text-[11px]">Xóa đáp án</button>
            <button type="button" data-action="toggle-round-lock" data-kind="buzz" data-round="round4" data-open="${!isBuzzOpen}" style="background-color: ${isBuzzOpen ? '#991B1B' : '#6B21A8'}; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-slate-700 px-2 py-0.5 text-[11px]">${
              isBuzzOpen ? 'Khóa chuông' : 'Mở chuông'
            }</button>
            <button type="button" data-action="clear-monitor" data-kind="buzz" data-round="round4" style="background-color: #115E59; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-teal-900 px-2 py-0.5 text-[11px]">Xóa chuông</button>
          </div>
        </div>
      `;
    } else if (vd.subView === 'cau-hoi') {
      subBodyHtml = `
        <div class="space-y-2">
          <div class="grid grid-cols-1 gap-2 lg:grid-cols-[270px_1fr]">
            <div class="rounded-lg border border-slate-800 bg-[#0B1120] p-2">
              <div class="mb-1 flex items-center justify-between gap-1 text-[11px] text-slate-400">
                <span>Chọn câu (${vdItems.length})</span>
                ${
                  vdSelectedItem
                    ? `<span class="truncate text-red-300">#${vdSelectedItem.questionNumber || vd.questionIndex + 1} · ${escapeHtml(
                        vdSelectedItem.points || '—',
                      )}đ</span>`
                    : ''
                }
              </div>
              ${
                vdItems.length > 0
                  ? `<div data-role="vd-question-grid" class="grid max-h-[104px] grid-cols-4 gap-1 overflow-y-auto pr-0.5">
                      ${vdItems
                        .map((item, idx) => {
                          const isA = vd.questionIndex === idx;
                          return `<button type="button" data-action="vd-select-question" data-q-index="${idx}" style="background-color: ${
                            isA ? '#991B1B' : '#1E293B'
                          }; color: #FFFFFF;" class="min-h-[24px] whitespace-nowrap rounded border px-1 py-0.5 text-[10px] transition-colors ${
                            isA ? 'border-red-300 ring-1 ring-red-300' : 'border-slate-700'
                          }">#${item.questionNumber || idx + 1}·${escapeHtml(item.points || '—')}</button>`;
                        })
                        .join('')}
                    </div>`
                  : '<div class="text-xs text-slate-500">Chưa có đề Về đích.</div>'
              }
            </div>

            <div class="flex flex-col justify-between space-y-1 rounded-lg border border-slate-800 bg-[#0B1120] p-2">
              <div class="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-400">
                <span>${escapeHtml(
                  vdSelectedItem
                    ? `Câu ${vdSelectedItem.questionNumber || vd.questionIndex + 1} · ${vdSelectedItem.category || 'Chung'} · ${
                        vdSelectedItem.points || '—'
                      }đ`
                    : 'Chưa chọn câu hỏi',
                )}</span>
                <span class="text-amber-300">${
                  !vd.questionGraphicVisible ? 'Graphic: Ẩn' : !vd.questionVisible ? 'Nội dung: Ẩn' : 'Đang hiện'
                }</span>
              </div>
              <div class="line-clamp-3 text-xs leading-snug text-white">${escapeHtml(vdSelectedItem?.question || '—')}</div>
              <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                ${
                  vdSelectedItem?.answer
                    ? `<span class="text-emerald-400">ĐA: ${escapeHtml(vdSelectedItem.answer)}</span>`
                    : '<span></span>'
                }
                ${
                  vdSelectedItem?.mediaLink
                    ? `<span class="max-w-[200px] truncate text-slate-400">Media: ${escapeHtml(vdSelectedItem.mediaLink)}</span>`
                    : ''
                }
              </div>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-1">
            <button type="button" data-action="vd-toggle-qg" style="background-color: ${vd.questionGraphicVisible ? '#166534' : '#334155'}; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-white/20 px-2.5 py-0.5 text-[11px]">${
              vd.questionGraphicVisible ? 'Ẩn graphic câu hỏi' : 'Hiện graphic câu hỏi'
            }</button>
            <button type="button" data-action="vd-animate-question" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-red-400 px-2.5 py-0.5 text-[11px]">Chạy animation câu hỏi</button>
            <button type="button" data-action="vd-toggle-question" style="background-color: ${vd.questionVisible ? '#1E40AF' : '#475569'}; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-white/20 px-2.5 py-0.5 text-[11px]">${
              vd.questionVisible ? 'Ẩn nội dung câu hỏi' : 'Hiện nội dung câu hỏi'
            }</button>
            <button type="button" data-action="vd-toggle-star" aria-pressed="${vd.starSelected ? 'true' : 'false'}" style="background-color: ${
              vd.starSelected ? '#FACC15' : '#78350F'
            }; color: ${vd.starSelected ? '#000000' : '#FFFFFF'};" class="min-h-[28px] whitespace-nowrap rounded border px-2.5 py-0.5 text-[11px] font-semibold ${
              vd.starSelected ? 'border-yellow-200 ring-1 ring-yellow-200' : 'border-amber-500'
            }">${vd.starSelected ? 'Bỏ chọn sao' : 'Chọn sao'}</button>
          </div>

          <div class="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-[#0B1120] p-2">
            <button type="button" data-action="vd-countdown" data-sec="10" data-mode="think" data-audio="${escapeHtml(VD_AUDIO.s10)}" style="background-color: #1E293B; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-slate-600 px-2 py-0.5 text-[11px]">10 giây suy nghĩ</button>
            <button type="button" data-action="vd-countdown" data-sec="10" data-mode="answer" data-audio="${escapeHtml(VD_AUDIO.s10_1)}" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-blue-400 px-2 py-0.5 text-[11px]">10 giây trả lời</button>
            <button type="button" data-action="vd-countdown" data-sec="15" data-mode="think" data-audio="${escapeHtml(VD_AUDIO.s15)}" style="background-color: #1E293B; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-slate-600 px-2 py-0.5 text-[11px]">15 giây suy nghĩ</button>
            <button type="button" data-action="vd-countdown" data-sec="15" data-mode="answer" data-audio="${escapeHtml(VD_AUDIO.s15_1)}" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-blue-400 px-2 py-0.5 text-[11px]">15 giây trả lời</button>
            <button type="button" data-action="vd-countdown" data-sec="20" data-mode="think" data-audio="${escapeHtml(VD_AUDIO.s20)}" style="background-color: #1E293B; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-slate-600 px-2 py-0.5 text-[11px]">20 giây suy nghĩ</button>
            <button type="button" data-action="vd-countdown" data-sec="20" data-mode="answer" data-audio="${escapeHtml(VD_AUDIO.s20)}" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-blue-400 px-2 py-0.5 text-[11px]">20 giây trả lời</button>
            <button type="button" data-action="vd-countdown" data-sec="30" data-mode="think" data-audio="${escapeHtml(VD_AUDIO.s30)}" style="background-color: #1E293B; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-slate-600 px-2 py-0.5 text-[11px]">30 giây suy nghĩ</button>
            <button type="button" data-action="vd-countdown" data-sec="30" data-mode="answer" data-audio="${escapeHtml(VD_AUDIO.s30)}" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-blue-400 px-2 py-0.5 text-[11px]">30 giây trả lời</button>
            <button type="button" data-action="vd-countdown" data-sec="5" data-mode="buzz" data-audio="${escapeHtml(VD_AUDIO.s5)}" style="background-color: #6B21A8; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-purple-400 px-2 py-0.5 text-[11px]">5 giây bấm chuông</button>
          </div>

          <div class="flex flex-wrap items-center gap-1 border-t border-slate-800 pt-2">
            <button type="button" data-action="vd-show-answers" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-red-400 px-2.5 py-0.5 text-[11px]">Hiện đáp án</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VD_AUDIO.correct)}" data-channel="sfx" style="background-color: #166534; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-emerald-700 px-2.5 py-0.5 text-[11px]">Đúng</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VD_AUDIO.wrong)}" data-channel="sfx" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-red-800 px-2.5 py-0.5 text-[11px]">Sai</button>
            <button type="button" data-action="open-popup" data-popup="vdLockBuzzPlayers" style="background-color: #334155; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-slate-500 px-2.5 py-0.5 text-[11px]">Khóa chuông đối với</button>
            <button type="button" data-action="vd-close-question" style="background-color: #475569; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-slate-500 px-2.5 py-0.5 text-[11px]">Đóng câu hỏi</button>
            <button type="button" data-action="toggle-round-lock" data-kind="answer" data-round="round4" data-open="${!isAnswerOpen}" style="background-color: ${isAnswerOpen ? '#991B1B' : '#166534'}; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-slate-700 px-2 py-0.5 text-[11px]">${
              isAnswerOpen ? 'Khóa đáp án' : 'Mở đáp án'
            }</button>
            <button type="button" data-action="clear-monitor" data-kind="answer" data-round="round4" style="background-color: #3730A3; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-indigo-900 px-2 py-0.5 text-[11px]">Xóa đáp án</button>
            <button type="button" data-action="toggle-round-lock" data-kind="buzz" data-round="round4" data-open="${!isBuzzOpen}" style="background-color: ${isBuzzOpen ? '#991B1B' : '#6B21A8'}; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-slate-700 px-2 py-0.5 text-[11px]">${
              isBuzzOpen ? 'Khóa chuông' : 'Mở chuông'
            }</button>
            <button type="button" data-action="clear-monitor" data-kind="buzz" data-round="round4" style="background-color: #115E59; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-teal-900 px-2 py-0.5 text-[11px]">Xóa chuông</button>
          </div>
          ${
            vdSortedBuzzes.length > 0
              ? `<div class="rounded border border-purple-700/60 bg-purple-950/30 px-2.5 py-1 text-[11px] text-purple-200">
                  Giành quyền trả lời: <span class="font-semibold text-white">${escapeHtml(
                    showData.players[vdSortedBuzzes[0].playerIndex]?.trim() ||
                      vdSortedBuzzes[0].playerName ||
                      `Player ${vdSortedBuzzes[0].playerIndex + 1}`,
                  )}</span> (${(vdSortedBuzzes[0].timeMs / 1000).toFixed(3)}s)
                </div>`
              : ''
          }
        </div>
      `;
    } else if (vd.subView === 'media') {
      const hasMediaLink = Boolean(vdSelectedItem?.mediaLink?.trim());
      subBodyHtml = `
        <div class="space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B1120] px-2.5 py-2">
            <div class="min-w-0 flex-1 space-y-0.5">
              <div class="text-[11px] text-slate-400">${escapeHtml(
                vdSelectedItem
                  ? `Câu ${vdSelectedItem.questionNumber || vd.questionIndex + 1} · ${vdSelectedItem.category || 'Chung'} · ${
                      vdSelectedItem.points || '—'
                    } điểm`
                  : 'Chưa chọn câu hỏi',
              )}</div>
              <div class="truncate text-[11px] text-slate-300">Media: <span class="text-slate-100">${escapeHtml(
                vdSelectedItem?.mediaLink?.trim() || 'Không có link media',
              )}</span></div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" data-action="vd-toggle-media" style="background-color: ${vd.mediaVisible ? '#166534' : '#334155'}; color: #FFFFFF;" class="min-h-[30px] whitespace-nowrap rounded border border-white/20 px-3 py-1 text-xs">${
                vd.mediaVisible ? 'Ẩn media' : 'Hiện media'
              }</button>
              <button type="button" data-action="vd-play-media" ${hasMediaLink ? '' : 'disabled'} style="background-color: ${
                hasMediaLink ? '#991B1B' : '#1E293B'
              }; color: #FFFFFF;" class="min-h-[30px] whitespace-nowrap rounded border border-red-400 px-3 py-1 text-xs disabled:cursor-not-allowed disabled:border-slate-700 disabled:opacity-50">Phát media</button>
            </div>
          </div>
          <div id="ctrl-vd-media-slot" class="flex h-52 w-full items-center justify-center overflow-hidden rounded-lg border border-red-800/70 bg-[#0B1120] p-2">
            ${
              hasMediaLink
                ? vd.mediaVisible
                  ? ''
                  : '<span class="text-xs text-amber-300">Media đang ẩn trên các màn hình (bấm &quot;Hiện media&quot; hoặc &quot;Phát media&quot;)</span>'
                : '<span class="text-xs text-slate-500">Câu hỏi hiện tại chưa có link media.</span>'
            }
          </div>
        </div>
      `;
    } else if (vd.subView === 'dap-an') {
      subBodyHtml = `
        <div class="space-y-2">
          <div class="flex flex-wrap items-center gap-1">
            <button type="button" data-action="vd-animate-answers" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-red-400 px-2.5 py-0.5 text-[11px]">Chạy animation trượt</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VD_AUDIO.correct)}" data-channel="sfx" style="background-color: #166534; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-emerald-700 px-2.5 py-0.5 text-[11px]">Đúng</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VD_AUDIO.wrong)}" data-channel="sfx" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-red-800 px-2.5 py-0.5 text-[11px]">Sai</button>
            <button type="button" data-action="open-popup" data-popup="vdLockBuzzPlayers" style="background-color: #334155; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-slate-500 px-2.5 py-0.5 text-[11px]">Khóa chuông đối với</button>
            <button type="button" data-action="vd-close-question" style="background-color: #475569; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-slate-500 px-2.5 py-0.5 text-[11px]">Đóng câu hỏi</button>
            <button type="button" data-action="toggle-round-lock" data-kind="answer" data-round="round4" data-open="${!isAnswerOpen}" style="background-color: ${isAnswerOpen ? '#991B1B' : '#166534'}; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-slate-700 px-2 py-0.5 text-[11px]">${
              isAnswerOpen ? 'Khóa đáp án' : 'Mở đáp án'
            }</button>
            <button type="button" data-action="clear-monitor" data-kind="answer" data-round="round4" style="background-color: #3730A3; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-indigo-900 px-2.5 py-0.5 text-[11px]">Xóa đáp án</button>
            <button type="button" data-action="toggle-round-lock" data-kind="buzz" data-round="round4" data-open="${!isBuzzOpen}" style="background-color: ${isBuzzOpen ? '#991B1B' : '#6B21A8'}; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-slate-700 px-2 py-0.5 text-[11px]">${
              isBuzzOpen ? 'Khóa chuông' : 'Mở chuông'
            }</button>
            <button type="button" data-action="clear-monitor" data-kind="buzz" data-round="round4" style="background-color: #115E59; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border border-teal-900 px-2.5 py-0.5 text-[11px]">Xóa chuông</button>
          </div>
          <div class="rounded-lg border border-emerald-900/60 bg-emerald-950/30 px-2.5 py-1.5 text-xs">
            <span class="text-emerald-400">Đáp án chính thức: </span>
            <span class="font-display text-sm text-emerald-200">${escapeHtml(vdSelectedItem?.answer || '—')}</span>
          </div>
          <div class="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-5">
            ${playerIndices
              .map((idx) => {
                const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
                const entry = monitorData.answers.round4.find((a) => a.playerIndex === idx);
                return `
                  <div class="rounded-lg border border-slate-800 bg-[#0B1120] p-2">
                    <div class="truncate text-[11px] text-red-300">${escapeHtml(pName)}</div>
                    <div class="mt-0.5 break-words text-xs text-white">${escapeHtml(
                      entry && entry.answer !== '' ? entry.answer.toUpperCase() : '—',
                    )}</div>
                    <div class="mt-0.5 font-mono-tabular text-[10px] text-emerald-400">${entry ? `${(entry.timeMs / 1000).toFixed(3)}s` : 'Chưa gửi'}</div>
                  </div>
                `;
              })
              .join('')}
          </div>
          ${
            vdSortedBuzzes.length > 0
              ? `<div class="rounded-lg border border-slate-800 bg-[#0B1120] p-2">
                  <div class="mb-1 text-[11px] text-slate-400">Thứ tự bấm chuông:</div>
                  <div class="flex flex-wrap gap-1">
                    ${vdSortedBuzzes
                      .map((buzz, rankIdx) => {
                        const bName =
                          showData.players[buzz.playerIndex]?.trim() ||
                          buzz.playerName ||
                          `Player ${buzz.playerIndex + 1}`;
                        return `<span class="rounded border border-purple-700 bg-purple-950/60 px-2 py-0.5 font-mono-tabular text-[11px] text-purple-200">#${rankIdx + 1} ${escapeHtml(bName)} (${(buzz.timeMs / 1000).toFixed(3)}s)</span>`;
                      })
                      .join('')}
                  </div>
                </div>`
              : ''
          }
        </div>
      `;
    }

    viewHtml = `
      <div class="mx-auto grid max-w-[1440px] grid-cols-1 items-start gap-2.5 xl:grid-cols-[minmax(0,1fr)_480px_170px]">
        <section aria-labelledby="ve-dich-heading" class="space-y-2 rounded-xl border border-slate-800 bg-[#111827] p-2.5">
          <div class="flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-800 pb-2">
            <div class="flex flex-wrap items-center gap-1">
              <h2 id="ve-dich-heading" class="mr-1 font-display text-sm text-white">Vòng 4: Về đích</h2>
              ${VE_DICH_SUB_VIEWS.map((sv) => {
                const isSubActive = vd.subView === sv.id;
                return `<button type="button" data-action="vd-subview" data-subview="${escapeHtml(sv.id)}" data-controller-view-btn="true" aria-pressed="${
                  isSubActive ? 'true' : 'false'
                }" class="min-h-[28px] whitespace-nowrap rounded-md border px-2.5 py-0.5 text-xs transition-colors duration-150 ${
                  isSubActive ? 'border-red-400 bg-red-700 text-white' : 'border-slate-700 bg-[#0B1120] text-slate-200'
                }">${escapeHtml(sv.label)}</button>`;
              }).join('')}
            </div>
            <div class="flex flex-wrap items-center gap-1">
              <div data-role="ctrl-vd-timer" style="background-color: #1E293B; color: #FFFFFF;" class="rounded border border-slate-600 px-2 py-0.5 font-mono-tabular text-[11px]">${(vdDisplayMs / 1000).toFixed(2)}s</div>
              <div style="background-color: ${isAnswerOpen ? '#166534' : '#991B1B'}; color: #FFFFFF;" class="rounded border border-white/20 px-2 py-0.5 text-[11px]">Đáp án: ${isAnswerOpen ? 'Mở' : 'Khóa'}</div>
              <div style="background-color: ${isBuzzOpen ? '#6B21A8' : '#334155'}; color: #FFFFFF;" class="rounded border border-white/20 px-2 py-0.5 text-[11px]">Chuông: ${isBuzzOpen ? 'Mở' : 'Khóa'}</div>
            </div>
          </div>

          <div class="space-y-1.5 rounded-lg border border-slate-800 bg-[#0B1120] p-2">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-[11px] text-slate-400">Lượt về đích:</span>
              ${playerIndices
                .map((idx) => {
                  const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
                  const pScore = Number(showData.scores[idx] ?? 0);
                  const isSelected = vd.selectedPlayerIndex === idx;
                  return `<button type="button" data-action="vd-select-player" data-player-index="${idx}" style="background-color: ${
                    isSelected ? '#991B1B' : '#1E293B'
                  }; color: #FFFFFF;" class="min-h-[28px] whitespace-nowrap rounded border px-2 py-0.5 text-[11px] transition-colors ${
                    isSelected ? 'border-red-300 ring-1 ring-red-300' : 'border-slate-700'
                  }">${escapeHtml(pName)} (${pScore})</button>`;
                })
                .join('')}
              <span class="ml-auto text-[11px] text-slate-500">${vdItems.length} câu</span>
            </div>

            <div class="grid grid-cols-1 gap-2 border-t border-slate-800/80 pt-1.5 md:grid-cols-2">
              <div class="flex items-center gap-1">
                <span class="shrink-0 text-[11px] text-slate-400">Chế độ:</span>
                <button type="button" data-action="vd-set-mode" data-mode="tan-cong" aria-pressed="${vd.mode === 'tan-cong'}" style="background-color: ${
                  vd.mode === 'tan-cong' ? '#991B1B' : '#1E293B'
                }; color: #FFFFFF;" class="min-h-[28px] flex-1 whitespace-nowrap rounded border px-2 py-0.5 text-[11px] transition-colors ${
                  vd.mode === 'tan-cong' ? 'border-red-300 ring-1 ring-red-300' : 'border-slate-700'
                }">Tấn công</button>
                <button type="button" data-action="vd-set-mode" data-mode="phong-thu" aria-pressed="${vd.mode === 'phong-thu'}" style="background-color: ${
                  vd.mode === 'phong-thu' ? '#1E40AF' : '#1E293B'
                }; color: #FFFFFF;" class="min-h-[28px] flex-1 whitespace-nowrap rounded border px-2 py-0.5 text-[11px] transition-colors ${
                  vd.mode === 'phong-thu' ? 'border-blue-300 ring-1 ring-blue-300' : 'border-slate-700'
                }">Phòng thủ</button>
              </div>

              <div class="flex items-center gap-1.5">
                <label for="vd-clock-duration-select" class="shrink-0 text-[11px] text-slate-400">Set đồng hồ:</label>
                <select id="vd-clock-duration-select" data-action="vd-set-clock" aria-label="Set đồng hồ" class="min-h-[28px] min-w-0 flex-1 rounded border border-slate-700 bg-[#111827] px-2 py-0.5 text-[11px] text-slate-100 focus:border-red-400 focus:outline-none">
                  ${[10, 15, 20, 30]
                    .map((sec) => `<option value="${sec}" ${(vd.clockDurationSec ?? 15) === sec ? 'selected' : ''}>${sec} giây</option>`)
                    .join('')}
                </select>
                <button type="button" data-action="vd-apply-clock" style="background-color: #0F766E; color: #FFFFFF;" class="min-h-[28px] shrink-0 whitespace-nowrap rounded border border-teal-700 px-2.5 py-0.5 text-[11px]">Set</button>
              </div>

              <label class="flex items-center gap-1.5">
                <span class="shrink-0 text-[11px] text-slate-400">Nhạc bảng:</span>
                <select data-action="vd-set-board-music" aria-label="Chọn nhạc Hiện bảng" class="min-h-[28px] min-w-0 flex-1 rounded border border-slate-700 bg-[#111827] px-2 py-0.5 text-[11px] text-slate-100 focus:border-red-400 focus:outline-none">
                  <option value="music1" ${vd.boardMusic === 'music1' ? 'selected' : ''}>Nhạc 1 (VĐ/ShowBoard.ogg)</option>
                  <option value="music2" ${vd.boardMusic === 'music2' ? 'selected' : ''}>Nhạc 2 (VĐ/ShowBoard2.ogg)</option>
                </select>
              </label>

              <label class="flex items-center gap-1.5">
                <span class="shrink-0 text-[11px] text-slate-400">Nhạc câu hỏi:</span>
                <select data-action="vd-set-question-music" aria-label="Chọn nhạc Hiện graphic câu hỏi" class="min-h-[28px] min-w-0 flex-1 rounded border border-slate-700 bg-[#111827] px-2 py-0.5 text-[11px] text-slate-100 focus:border-red-400 focus:outline-none">
                  <option value="music1" ${vd.questionMusic === 'music1' ? 'selected' : ''}>Nhạc 1 (VĐ/OpenQues.mpeg)</option>
                  <option value="music2" ${vd.questionMusic === 'music2' ? 'selected' : ''}>Nhạc 2 (VĐ/OpenQues.ogg)</option>
                </select>
              </label>
            </div>
          </div>
          ${subBodyHtml}
        </section>

        <aside aria-labelledby="vd-scores-heading" class="space-y-2 rounded-xl border border-slate-800 bg-[#111827] p-2.5">
          <h2 id="vd-scores-heading" class="border-b border-slate-800 pb-1.5 font-display text-sm text-white">Điểm</h2>
          <div class="flex flex-col gap-1.5">
            ${playerIndices
              .map((idx) => {
                const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
                const pScore = Number(showData.scores[idx] ?? 0);
                const bgColor = '#7F1D1D';
                const textColor = getContrastTextForColors([bgColor]);
                return `
                  <div class="flex items-center gap-1">
                    <div style="background-color: ${bgColor}; color: ${textColor};" class="flex min-h-[54px] min-w-0 flex-1 items-center justify-between gap-1 rounded border border-red-400/70 px-2 py-0.5">
                      <span class="truncate font-display text-xs">${escapeHtml(pName)}</span>
                      <span class="shrink-0 font-mono-tabular text-xs font-semibold">${pScore}</span>
                    </div>
                    <div class="grid shrink-0 grid-cols-7 gap-0.5">
                      ${vdScoreButtons
                        .map((pts) => {
                          const pos = pts > 0;
                          return `<button type="button" data-action="add-score" data-player-index="${idx}" data-delta="${pts}" style="background-color: ${
                            pos ? '#166534' : '#991B1B'
                          }; color: #FFFFFF;" class="min-h-[26px] min-w-[36px] rounded border px-1 py-0.5 font-mono-tabular text-[10px] transition-colors ${
                            pos ? 'border-emerald-900' : 'border-red-900'
                          }">${pos ? `+${pts}` : pts}</button>`;
                        })
                        .join('')}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </aside>

        <aside aria-labelledby="vd-soundboard-heading" class="space-y-2 rounded-xl border border-slate-800 bg-[#111827] p-2.5">
          <h2 id="vd-soundboard-heading" class="border-b border-slate-800 pb-1.5 font-display text-sm text-white">Soundboard</h2>
          <div class="flex flex-col gap-1">
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VD_AUDIO.intro)}" data-channel="bgm" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[30px] w-full whitespace-nowrap rounded border border-red-400 px-2.5 py-1 text-xs">Intro</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VD_AUDIO.intro2)}" data-channel="bgm" style="background-color: #7F1D1D; color: #FFFFFF;" class="min-h-[30px] w-full whitespace-nowrap rounded border border-red-400 px-2.5 py-1 text-xs">Intro 2</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VD_AUDIO.showBoard)}" data-channel="bgm" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[30px] w-full whitespace-nowrap rounded border border-blue-400 px-2.5 py-1 text-xs">Hiện bảng</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VD_AUDIO.showBoard2)}" data-channel="bgm" style="background-color: #1E3A8A; color: #FFFFFF;" class="min-h-[30px] w-full whitespace-nowrap rounded border border-blue-400 px-2.5 py-1 text-xs">Hiện bảng 2</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VD_AUDIO.openQues)}" data-channel="bgm" style="background-color: #0F766E; color: #FFFFFF;" class="min-h-[30px] w-full whitespace-nowrap rounded border border-teal-400 px-2.5 py-1 text-xs">Hiện câu hỏi</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(VD_AUDIO.openQues2)}" data-channel="bgm" style="background-color: #115E59; color: #FFFFFF;" class="min-h-[30px] w-full whitespace-nowrap rounded border border-teal-400 px-2.5 py-1 text-xs">Hiện câu hỏi 2</button>
          </div>
        </aside>
      </div>
    `;
  } else if (view === 'bang-diem') {
    viewHtml = `
      <div class="mx-auto grid max-w-[1440px] grid-cols-1 items-start gap-2.5 xl:grid-cols-[minmax(0,1fr)_220px]">
        <section aria-labelledby="bang-diem-heading" class="space-y-3 rounded-xl border border-slate-800 bg-[#111827] p-4">
          <h2 id="bang-diem-heading" class="border-b border-slate-800 pb-2 font-display text-sm text-white">Bảng điểm tổng kết</h2>
          <div class="grid gap-3 ${showData.hasPlayer5 ? 'grid-cols-5' : 'grid-cols-4'}">
            ${playerIndices
              .map((idx) => {
                const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
                const pScore = Number(showData.scores[idx] ?? 0);
                return `
                  <div class="flex flex-col overflow-hidden border border-sky-400/70">
                    <div style="background-color: #1E3A8A; color: #FFFFFF;" class="flex h-11 items-center justify-center border-b border-sky-400/70 px-2 text-center">
                      <span class="truncate font-display text-xs sm:text-sm">${escapeHtml(pName)}</span>
                    </div>
                    <div style="background-color: #38BDF8; color: #000000;" class="flex h-16 items-center justify-center px-2 text-center">
                      <span class="font-mono-tabular text-2xl font-black">${pScore}</span>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </section>

        <aside aria-labelledby="tkd-soundboard-heading" class="space-y-2 rounded-xl border border-slate-800 bg-[#111827] p-2.5">
          <h2 id="tkd-soundboard-heading" class="border-b border-slate-800 pb-1.5 font-display text-sm text-white">Soundboard</h2>
          <div class="flex flex-col gap-1.5">
            <button type="button" data-action="play-audio" data-src="${escapeHtml(TKD_AUDIO.tkd)}" data-channel="bgm" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[34px] w-full whitespace-nowrap rounded border border-blue-400 px-3 py-1 text-xs">Tổng kết điểm</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(TKD_AUDIO.first)}" data-channel="bgm" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[34px] w-full whitespace-nowrap rounded border border-red-400 px-3 py-1 text-xs">Nhất</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(TKD_AUDIO.second)}" data-channel="bgm" style="background-color: #6B21A8; color: #FFFFFF;" class="min-h-[34px] w-full whitespace-nowrap rounded border border-purple-400 px-3 py-1 text-xs">Nhì</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(TKD_AUDIO.third)}" data-channel="bgm" style="background-color: #166534; color: #FFFFFF;" class="min-h-[34px] w-full whitespace-nowrap rounded border border-emerald-400 px-3 py-1 text-xs">Ba</button>
            <button type="button" data-action="play-audio" data-src="${escapeHtml(TKD_AUDIO.fourth)}" data-channel="bgm" style="background-color: #334155; color: #FFFFFF;" class="min-h-[34px] w-full whitespace-nowrap rounded border border-slate-400 px-3 py-1 text-xs">Tư</button>
          </div>
        </aside>
      </div>
    `;
  } else if (view === 'cau-hoi-phu') {
    const chp = chpState;
    const chpDisplayMs = getLiveChpMs();
    const chpItems = showData.questionBank?.chp ?? [];
    const chpSelectedItem = chpItems[chp.questionIndex];
    const chpSortedBuzzes = [...monitorData.buzzes.chp].sort(
      (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
    );

    viewHtml = `
      <section aria-labelledby="chp-heading" class="mx-auto max-w-5xl space-y-2.5 rounded-xl border border-slate-800 bg-[#111827] p-3.5">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
          <div class="flex flex-wrap items-baseline gap-2.5">
            <h2 id="chp-heading" class="font-display text-base text-white">Câu hỏi phụ</h2>
            <span class="font-mono-tabular text-xs text-slate-300">Câu ${chpItems.length > 0 ? chp.questionIndex + 1 : 0}/${chpItems.length}</span>
            <span class="text-[11px] text-slate-400">
              ${chp.questionGraphicVisible ? 'Graphic: Hiện' : 'Graphic: Ẩn'} · ${
                chp.questionVisible ? 'Nội dung: Hiện' : 'Nội dung: Ẩn'
              } · ${isBuzzOpen ? 'Chuông: Mở' : 'Chuông: Khóa'}
            </span>
          </div>
          <div data-role="ctrl-chp-timer" class="rounded border border-blue-500 bg-blue-950/70 px-3 py-1 font-mono-tabular text-lg font-bold text-blue-200">${(chpDisplayMs / 1000).toFixed(1)}s</div>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" data-action="chp-toggle-qg" style="background-color: ${chp.questionGraphicVisible ? '#1E40AF' : '#0F766E'}; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded border border-white/20 px-3 py-1 text-xs">${
            chp.questionGraphicVisible ? 'Ẩn graphic câu hỏi' : 'Hiện graphic câu hỏi'
          }</button>
          <button type="button" data-action="chp-toggle-question" style="background-color: ${chp.questionVisible ? '#065F46' : '#334155'}; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded border border-white/20 px-3 py-1 text-xs">${
            chp.questionVisible ? 'Ẩn nội dung câu hỏi' : 'Hiện nội dung câu hỏi'
          }</button>
          <button type="button" data-action="chp-start-15s" style="background-color: #166534; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded border border-emerald-400 px-3.5 py-1 text-xs font-semibold">15s</button>
          <button type="button" data-action="chp-pause" style="background-color: #FACC15; color: #000000;" class="min-h-[34px] whitespace-nowrap rounded border border-yellow-600 px-3 py-1 text-xs font-semibold">Dừng</button>
          <button type="button" data-action="chp-resume" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded border border-blue-400 px-3 py-1 text-xs font-semibold">Tiếp tục</button>
          <button type="button" data-action="chp-close" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded border border-red-400 px-3 py-1 text-xs">Đóng câu hỏi</button>
          <button type="button" data-action="chp-next" style="background-color: #6B21A8; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded border border-purple-400 px-3 py-1 text-xs">Câu hỏi mới</button>
          <button type="button" data-action="open-popup" data-popup="chpLockBuzzPlayers" style="background-color: #334155; color: #FFFFFF;" class="min-h-[34px] whitespace-nowrap rounded border border-slate-500 px-3 py-1 text-xs">Khóa chuông đối với</button>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-[11px] text-slate-400">Đồ họa Player:</span>
            ${playerIndices
              .map((idx) => {
                const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
                const isVisible = chp.visiblePlayers?.[idx] ?? true;
                const isLockedBuzz = Boolean(chp.lockedBuzzPlayers?.[idx]);
                const hasAttempted = Boolean(chp.attemptedBuzzPlayers?.[idx]);
                const isActiveBuzz = chp.activeBuzzPlayerIndex === idx;
                const bg = isActiveBuzz ? '#F472B6' : isVisible ? '#1E40AF' : '#1E293B';
                const fg = isActiveBuzz ? '#000000' : '#FFFFFF';
                return `
                  <button
                    type="button"
                    data-action="chp-toggle-visible-player"
                    data-player-index="${idx}"
                    aria-pressed="${isVisible ? 'true' : 'false'}"
                    style="background-color: ${bg}; color: ${fg};"
                    class="min-h-[30px] whitespace-nowrap rounded border px-2.5 py-1 text-[11px] ${
                      isVisible ? 'border-blue-400' : 'border-slate-700 opacity-70'
                    }"
                  >${isVisible ? 'Hiện' : 'Ẩn'}: ${escapeHtml(pName)}${isLockedBuzz ? ' (Khóa)' : hasAttempted ? ' (Đã bấm)' : ''}</button>
                `;
              })
              .join('')}
          </div>
          ${
            chpItems.length > 1
              ? `<div class="flex flex-wrap items-center gap-1">
                  ${chpItems
                    .map((_, qIdx) => {
                      const isSel = chp.questionIndex === qIdx;
                      return `<button type="button" data-action="chp-select-question" data-q-index="${qIdx}" style="background-color: ${
                        isSel ? '#1E40AF' : '#1E293B'
                      }; color: #FFFFFF;" class="min-h-[28px] rounded border px-2 py-0.5 font-mono-tabular text-[11px] ${
                        isSel ? 'border-blue-300' : 'border-slate-700'
                      }">Câu ${qIdx + 1}</button>`;
                    })
                    .join('')}
                </div>`
              : ''
          }
        </div>

        <div class="grid grid-cols-1 gap-2 border-t border-slate-800 pt-2 md:grid-cols-[1fr_280px]">
          <div class="space-y-1.5 rounded-lg bg-[#0B1120] px-3 py-2">
            <div class="text-xs leading-snug text-white">${escapeHtml(
              chpSelectedItem?.question || 'Chưa có câu hỏi phụ (hãy bấm "Nhập đề Excel").',
            )}</div>
            ${
              chpSelectedItem?.answer
                ? `<div class="text-[11px] text-emerald-400">Đáp án: ${escapeHtml(chpSelectedItem.answer)}</div>`
                : ''
            }
          </div>
          <div class="space-y-1.5 rounded-lg border border-slate-800 bg-[#0B1120] p-2.5">
            <div class="text-[11px] text-slate-300">
              ${
                chp.activeBuzzPlayerIndex !== null
                  ? `<span class="font-semibold text-pink-300">Đang giữ chuông: ${escapeHtml(
                      showData.players[chp.activeBuzzPlayerIndex]?.trim() ||
                        `Player ${chp.activeBuzzPlayerIndex + 1}`,
                    )}</span>`
                  : '<span>Chưa có người giữ chuông</span>'
              }
            </div>
            ${
              chpSortedBuzzes.length > 0
                ? `<div class="flex flex-wrap gap-1">${chpSortedBuzzes
                    .map((buzz, rankIdx) => {
                      const bName =
                        showData.players[buzz.playerIndex]?.trim() ||
                        buzz.playerName ||
                        `Player ${buzz.playerIndex + 1}`;
                      return `<span class="rounded border border-purple-700 bg-purple-950/60 px-1.5 py-0.5 font-mono-tabular text-[10px] text-purple-200">#${rankIdx + 1} ${escapeHtml(bName)} (${(buzz.timeMs / 1000).toFixed(3)}s)</span>`;
                    })
                    .join('')}</div>`
                : ''
            }
          </div>
        </div>
      </section>
    `;
  }

  mainEl.innerHTML = `${errorBannerHtml}${viewHtml}`;

  // Mount / restore VCNV obstacle preview image cleanly (supporting Google Drive links!)
  if (view === 'vuot-chuong-ngai-vat' && vcnvState.subView === 'hinh-anh') {
    const vcnvItems = showData.questionBank?.vuotChuongNgaiVat ?? [];
    const vcnvImageLink =
      showData.questionBank?.vcnvImageLink?.trim() || vcnvItems[0]?.imageLink?.trim() || '';
    const board = mainEl.querySelector('#ctrl-vcnv-board');
    const slot = mainEl.querySelector('#ctrl-vcnv-img-wrap');
    if (preservedVcnvImgWrap && board && slot) {
      board.replaceChild(preservedVcnvImgWrap, slot);
      syncDriveImageElement(
        preservedVcnvImgWrap,
        vcnvImageLink,
        'Preview ảnh VCNV',
        'h-full w-full bg-black object-fill',
        'Chưa có link ảnh chướng ngại vật trong file Excel',
      );
    } else if (slot) {
      syncDriveImageElement(
        slot,
        vcnvImageLink,
        'Preview ảnh VCNV',
        'h-full w-full bg-black object-fill',
        'Chưa có link ảnh chướng ngại vật trong file Excel',
      );
    }
  }

  // Mount / restore Ve Dich Media preview cleanly
  if (isVdMediaView) {
    const vdSlot = mainEl.querySelector('#ctrl-vd-media-slot');
    const vdItem = (showData.questionBank?.veDich ?? [])[veDichState.questionIndex];
    if (vdSlot) {
      if (!vdMediaCtrl) {
        vdMediaCtrl = new MediaViewController(vdSlot, {
          emptyLabel: 'Không có media',
          muted: true,
        });
      } else if (preservedVdMediaNode) {
        vdSlot.appendChild(preservedVdMediaNode);
      }
      vdMediaCtrl.update({
        src: vdItem?.mediaLink || '',
        visible: veDichState.mediaVisible,
        playNonce: veDichState.mediaPlayNonce,
        playing: veDichState.mediaPlaying,
        positionMs: veDichState.mediaPositionMs,
        syncedAtPerf: syncState.veDichSyncedAtPerf,
        muted: true,
      });
    }
  }

  // Restore scroll top of Ve Dich question grid
  if (savedVdGridScroll > 0) {
    const newGrid = mainEl.querySelector('[data-role="vd-question-grid"]');
    if (newGrid) newGrid.scrollTop = savedVdGridScroll;
  }
}

function renderModal() {
  if (!modalEl) return;
  if (!activePopup) {
    modalEl.innerHTML = '';
    return;
  }

  const playerCount = syncState.showData.hasPlayer5 ? 5 : 4;
  const playerIndices = Array.from({ length: playerCount }, (_, i) => i);

  if (activePopup === 'matchName') {
    modalEl.innerHTML = `
      <div data-action="close-popup" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
        <div role="dialog" aria-modal="true" aria-labelledby="popup-match-title" data-stop-prop="true" class="w-full max-w-md rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl">
          <h2 id="popup-match-title" class="font-display text-lg text-white">Nhập tên trận</h2>
          <div class="mt-4">
            <input id="popup-match-input" type="text" value="${escapeHtml(draftMatchName)}" placeholder="Nhập tên trận..." autofocus class="w-full rounded-lg border border-slate-700 bg-[#0B1120] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none" />
          </div>
          <div class="mt-6 flex items-center justify-end gap-2.5">
            <button type="button" data-action="close-popup" style="background-color: #334155; color: #FFFFFF;" class="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs transition-colors">Đóng</button>
            <button type="button" data-action="save-match-name" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[40px] rounded-lg border border-blue-900 px-4 py-2 text-xs transition-colors">Lưu</button>
          </div>
        </div>
      </div>
    `;
    modalEl.querySelector('#popup-match-input')?.focus();
    return;
  }

  if (activePopup === 'excel') {
    modalEl.innerHTML = `
      <div data-action="close-popup" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
        <div role="dialog" aria-modal="true" aria-labelledby="popup-excel-title" data-stop-prop="true" class="w-full max-w-lg rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl">
          <h2 id="popup-excel-title" class="font-display text-lg text-white">Nhập đề Excel</h2>
          <p class="mt-1 text-xs text-slate-400">Chọn file .xlsx theo mẫu 5 sheet: Khởi động, Vượt chướng ngại vật, Tăng tốc, Về đích, CHP.</p>
          <div class="mt-4">
            <input id="popup-excel-file" type="file" accept=".xlsx,.xls" class="block w-full cursor-pointer rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-2.5 text-xs text-slate-200 file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-blue-600 file:px-3 file:py-1.5 file:text-xs file:text-white hover:file:bg-blue-500" />
          </div>
          ${isParsingExcel ? '<p class="mt-3 text-xs text-blue-400">Đang đọc dữ liệu Excel...</p>' : ''}
          ${excelError ? `<p class="mt-3 rounded-lg border border-red-800/70 bg-red-950/40 px-3 py-2 text-xs text-red-300">${escapeHtml(excelError)}</p>` : ''}
          ${
            draftQuestionBank
              ? `<div class="mt-4 space-y-2 rounded-lg border border-slate-800 bg-[#0B1120] p-3.5 text-xs text-slate-300">
                  <div class="text-white">File: ${escapeHtml(draftQuestionBank.fileName)}</div>
                  <div class="grid grid-cols-2 gap-2 pt-1 font-mono-tabular text-slate-400">
                    <div class="col-span-2">
                      Khởi động: TS1 (${draftQuestionBank.khoiDong.player1.length}), TS2 (${draftQuestionBank.khoiDong.player2.length}), TS3 (${draftQuestionBank.khoiDong.player3.length}), TS4 (${draftQuestionBank.khoiDong.player4.length})${
                        draftQuestionBank.khoiDong.player5?.length ? `, TS5 (${draftQuestionBank.khoiDong.player5.length})` : ''
                      }, Chung (${draftQuestionBank.khoiDong.common.length})
                    </div>
                    <div>Vượt chướng ngại vật: ${draftQuestionBank.vuotChuongNgaiVat.length} câu</div>
                    <div>Tăng tốc: ${draftQuestionBank.tangToc.length} câu</div>
                    <div>Về đích: ${draftQuestionBank.veDich.length} câu</div>
                    <div>CHP (Câu hỏi phụ): ${draftQuestionBank.chp?.length ?? 0} câu</div>
                  </div>
                </div>`
              : ''
          }
          <div class="mt-6 flex items-center justify-end gap-2.5">
            <button type="button" data-action="close-popup" style="background-color: #334155; color: #FFFFFF;" class="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs transition-colors">Đóng</button>
            <button type="button" data-action="save-excel" ${
              !draftQuestionBank || isParsingExcel ? 'disabled' : 'style="background-color: #166534; color: #FFFFFF;"'
            } class="min-h-[40px] rounded-lg border border-emerald-900 px-4 py-2 text-xs transition-colors">Lưu</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  if (activePopup === 'players') {
    modalEl.innerHTML = `
      <div data-action="close-popup" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
        <div role="dialog" aria-modal="true" aria-labelledby="popup-players-title" data-stop-prop="true" class="w-full max-w-md rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl">
          <h2 id="popup-players-title" class="font-display text-lg text-white">Nhập tên 5 người chơi</h2>
          <div class="mt-4">
            <label class="inline-flex cursor-pointer items-center gap-2.5 text-xs text-slate-200 select-none">
              <input id="popup-has-p5" type="checkbox" ${draftHasPlayer5 ? 'checked' : ''} class="h-4 w-4 rounded border-slate-600 bg-[#0B1120] accent-blue-600" />
              <span>Có người chơi thứ 5</span>
            </label>
          </div>
          <div class="mt-4 space-y-3">
            ${draftPlayers
              .map((name, idx) => {
                const isFifth = idx === 4;
                const isDisabled = isFifth && !draftHasPlayer5;
                return `
                  <div>
                    <label for="player-name-input-${idx}" class="mb-1 block text-xs text-slate-400">
                      Người chơi ${idx + 1}${isFifth ? ' (tùy chọn)' : ''}
                    </label>
                    <input
                      id="player-name-input-${idx}"
                      data-player-name-idx="${idx}"
                      type="text"
                      value="${escapeHtml(name)}"
                      ${isDisabled ? 'disabled' : ''}
                      placeholder="Nhập tên người chơi ${idx + 1}..."
                      class="w-full rounded-lg border border-slate-700 bg-[#0B1120] px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                    />
                  </div>
                `;
              })
              .join('')}
          </div>
          <div class="mt-6 flex items-center justify-end gap-2.5">
            <button type="button" data-action="close-popup" style="background-color: #334155; color: #FFFFFF;" class="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs transition-colors">Đóng</button>
            <button type="button" data-action="save-players" style="background-color: #3730A3; color: #FFFFFF;" class="min-h-[40px] rounded-lg border border-indigo-900 px-4 py-2 text-xs transition-colors">Lưu</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  if (activePopup === 'scores') {
    modalEl.innerHTML = `
      <div data-action="close-popup" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
        <div role="dialog" aria-modal="true" aria-labelledby="popup-scores-title" data-stop-prop="true" class="w-full max-w-xl rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl">
          <h2 id="popup-scores-title" class="font-display text-lg text-white">Set điểm thủ công</h2>
          <div class="mt-4 space-y-3">
            ${draftScores
              .map((score, idx) => {
                const playerName = syncState.showData.players[idx];
                const label = playerName ? `Người chơi ${idx + 1} (${playerName})` : `Người chơi ${idx + 1}`;
                return `
                  <div class="flex flex-col gap-2 rounded-lg border border-slate-800 bg-[#0B1120] p-3 sm:flex-row sm:items-center sm:justify-between">
                    <div class="min-w-0 flex-1">
                      <div class="truncate text-xs text-slate-300">${escapeHtml(label)}</div>
                      <div data-role="draft-score-${idx}" class="mt-0.5 font-mono-tabular text-sm text-blue-400">Điểm hiện tại: ${score}</div>
                    </div>
                    <div class="flex shrink-0 items-center gap-1.5">
                      <input type="number" data-score-input-idx="${idx}" value="${escapeHtml(scoreInputs[idx])}" placeholder="0" aria-label="Nhập điểm cho ${escapeHtml(label)}" class="w-24 rounded-md border border-slate-700 bg-[#111827] px-2.5 py-2 text-sm font-mono-tabular text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none" />
                      <button type="button" data-action="apply-score-mode" data-player-index="${idx}" data-mode="set" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[38px] rounded-md border border-blue-900 px-3 py-1.5 text-xs transition-colors">Set</button>
                      <button type="button" data-action="apply-score-mode" data-player-index="${idx}" data-mode="add" style="background-color: #166534; color: #FFFFFF;" class="min-h-[38px] rounded-md border border-emerald-900 px-3 py-1.5 text-xs transition-colors">+</button>
                      <button type="button" data-action="apply-score-mode" data-player-index="${idx}" data-mode="sub" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[38px] rounded-md border border-red-900 px-3 py-1.5 text-xs transition-colors">-</button>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
          <div class="mt-6 flex items-center justify-end gap-2.5">
            <button type="button" data-action="close-popup" style="background-color: #334155; color: #FFFFFF;" class="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs transition-colors">Đóng</button>
            <button type="button" data-action="save-scores" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[40px] rounded-lg border border-blue-900 px-4 py-2 text-xs transition-colors">Lưu</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  if (activePopup === 'vcnvLockPlayers') {
    const vcnvCount = syncState.showData.hasPlayer5 || syncState.vcnvState.lockedAnswerPlayers?.[4] ? 5 : 4;
    const vcnvIndices = Array.from({ length: vcnvCount }, (_, i) => i);
    modalEl.innerHTML = `
      <div data-action="close-popup" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
        <div role="dialog" aria-modal="true" aria-labelledby="popup-vcnv-lock-title" data-stop-prop="true" class="w-full max-w-md rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl">
          <h2 id="popup-vcnv-lock-title" class="font-display text-lg text-white">Khóa quyền gõ đáp án</h2>
          <p class="mt-1 text-xs text-slate-400">Chọn thí sinh bị khóa quyền nhập đáp án ở Vòng 2.</p>
          <div class="mt-4 space-y-2.5">
            ${vcnvIndices
              .map((idx) => {
                const pName = syncState.showData.players[idx]?.trim() || `Player ${idx + 1}`;
                const isLocked = Boolean(syncState.vcnvState.lockedAnswerPlayers?.[idx]);
                return `
                  <label class="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-[#0B1120] px-4 py-2.5 text-sm text-slate-100">
                    <span class="truncate">Player ${idx + 1}${syncState.showData.players[idx]?.trim() ? ` — ${escapeHtml(pName)}` : ''}</span>
                    <input type="checkbox" data-action="vcnv-toggle-lock-player" data-player-index="${idx}" ${isLocked ? 'checked' : ''} class="h-4 w-4 accent-red-500" />
                  </label>
                `;
              })
              .join('')}
          </div>
          <div class="mt-6 flex items-center justify-between gap-2.5">
            <button type="button" data-action="vcnv-unlock-all-players" style="background-color: #166534; color: #FFFFFF;" class="min-h-[40px] rounded-lg border border-emerald-900 px-4 py-2 text-xs transition-colors">Mở khóa tất cả</button>
            <button type="button" data-action="close-popup" style="background-color: #334155; color: #FFFFFF;" class="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs transition-colors">Đóng</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  if (activePopup === 'vdLockBuzzPlayers') {
    modalEl.innerHTML = `
      <div data-action="close-popup" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
        <div role="dialog" aria-modal="true" aria-labelledby="popup-vd-lock-title" data-stop-prop="true" class="w-full max-w-md rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl">
          <h2 id="popup-vd-lock-title" class="font-display text-lg text-white">Khóa chuông đối với</h2>
          <p class="mt-1 text-xs text-slate-400">Chọn các thí sinh không thể bấm chuông khi Controller mở chuông ở Vòng 4.</p>
          <div class="mt-4 space-y-2.5">
            ${playerIndices
              .map((idx) => {
                const pName = syncState.showData.players[idx]?.trim() || `Player ${idx + 1}`;
                const isChecked = Boolean(vdDraftLockedBuzz[idx]);
                return `
                  <label class="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-[#0B1120] px-4 py-2.5 text-sm text-slate-100">
                    <span class="truncate">Player ${idx + 1}${syncState.showData.players[idx]?.trim() ? ` — ${escapeHtml(pName)}` : ''}</span>
                    <input type="checkbox" data-vd-lock-buzz-idx="${idx}" ${isChecked ? 'checked' : ''} class="h-4 w-4 accent-red-500" />
                  </label>
                `;
              })
              .join('')}
          </div>
          <div class="mt-6 flex items-center justify-end gap-2.5">
            <button type="button" data-action="close-popup" style="background-color: #334155; color: #FFFFFF;" class="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs transition-colors">Đóng</button>
            <button type="button" data-action="save-vd-lock-buzz" style="background-color: #991B1B; color: #FFFFFF;" class="min-h-[40px] rounded-lg border border-red-400 px-4 py-2 text-xs transition-colors">Lưu</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  if (activePopup === 'chpLockBuzzPlayers') {
    modalEl.innerHTML = `
      <div data-action="close-popup" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
        <div role="dialog" aria-modal="true" aria-labelledby="popup-chp-lock-title" data-stop-prop="true" class="w-full max-w-md rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl">
          <h2 id="popup-chp-lock-title" class="font-display text-lg text-white">Khóa chuông đối với</h2>
          <p class="mt-1 text-xs text-slate-400">Chọn các thí sinh không thể bấm chuông ở phần Câu hỏi phụ.</p>
          <div class="mt-4 space-y-2.5">
            ${playerIndices
              .map((idx) => {
                const pName = syncState.showData.players[idx]?.trim() || `Player ${idx + 1}`;
                const isChecked = Boolean(chpDraftLockedBuzz[idx]);
                return `
                  <label class="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-[#0B1120] px-4 py-2.5 text-sm text-slate-100">
                    <span class="truncate">Player ${idx + 1}${syncState.showData.players[idx]?.trim() ? ` — ${escapeHtml(pName)}` : ''}</span>
                    <input type="checkbox" data-chp-lock-buzz-idx="${idx}" ${isChecked ? 'checked' : ''} class="h-4 w-4 accent-blue-500" />
                  </label>
                `;
              })
              .join('')}
          </div>
          <div class="mt-6 flex items-center justify-end gap-2.5">
            <button type="button" data-action="close-popup" style="background-color: #334155; color: #FFFFFF;" class="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs transition-colors">Đóng</button>
            <button type="button" data-action="save-chp-lock-buzz" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[40px] rounded-lg border border-blue-400 px-4 py-2 text-xs transition-colors">Lưu</button>
          </div>
        </div>
      </div>
    `;
    return;
  }

  if (activePopup === 'roomInfo' && activeRoomId) {
    const hasRoomPasswords = createdRoomInfo?.roomId === activeRoomId;
    modalEl.innerHTML = `
      <div data-action="close-popup" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
        <div role="dialog" aria-modal="true" aria-labelledby="popup-room-info-title" data-stop-prop="true" class="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h2 id="popup-room-info-title" class="font-display text-lg text-white">Thông tin phòng chơi</h2>
              <p class="mt-0.5 text-xs text-slate-400">Mọi thao tác, đồng hồ, chuông và âm thanh chỉ đồng bộ trong phạm vi phòng này.</p>
            </div>
            <div class="flex items-center gap-2">
              <div class="rounded-lg border border-sky-500 bg-[#0B1120] px-3.5 py-1.5 font-mono-tabular text-base font-bold text-white">${escapeHtml(activeRoomId)}</div>
              <button type="button" data-action="copy-text" data-copy-key="roomId" data-copy-value="${escapeHtml(activeRoomId)}" style="background-color: #1E40AF; color: #FFFFFF;" class="min-h-[34px] rounded-md border border-blue-400 px-3 py-1 text-xs">${
                copiedKey === 'roomId' ? 'Đã chép' : 'Chép mã'
              }</button>
            </div>
          </div>

          <div class="mt-4 space-y-2.5">
            ${DISPLAY_SCREENS.map((screen) => {
              const pIdx = getPlayerIndexFromScreen(screen.id);
              const playerAuth = pIdx !== null && hasRoomPasswords ? createdRoomInfo.playerPasswords[pIdx] : null;
              const relativeUrl = buildScreenUrl(screen.file, activeRoomId, playerAuth);
              const fullUrl = typeof window !== 'undefined' ? new URL(relativeUrl, window.location.href).toString() : relativeUrl;
              return `
                <div class="flex flex-col gap-2 rounded-lg border border-slate-800 bg-[#0B1120] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div class="min-w-0 flex-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="font-display text-sm font-semibold text-white">${escapeHtml(screen.label)}</span>
                      ${
                        playerAuth
                          ? `<span class="rounded border border-amber-400 bg-[#FACC15] px-2 py-0.5 font-mono-tabular text-xs font-bold text-black">MK: ${escapeHtml(playerAuth)}</span>`
                          : ''
                      }
                    </div>
                    <div class="mt-1 truncate font-mono-tabular text-[11px] text-slate-300">${escapeHtml(relativeUrl)}</div>
                  </div>
                  <div class="flex shrink-0 items-center gap-1.5">
                    <button type="button" data-action="copy-text" data-copy-key="${escapeHtml(screen.id)}" data-copy-value="${escapeHtml(fullUrl)}" style="background-color: #334155; color: #FFFFFF;" class="min-h-[34px] rounded-md border border-slate-600 px-3 py-1 text-xs">${
                      copiedKey === screen.id ? 'Đã chép' : 'Chép link'
                    }</button>
                    <a href="${escapeHtml(relativeUrl)}" target="_blank" rel="noopener noreferrer" style="background-color: #166534; color: #FFFFFF;" class="inline-flex min-h-[34px] items-center rounded-md border border-emerald-700 px-3 py-1 text-xs">Mở</a>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          ${
            !hasRoomPasswords
              ? '<p class="mt-3 rounded-lg border border-amber-800/70 bg-amber-950/40 px-3 py-2 text-xs text-amber-200">Mật khẩu 4 chữ số của 5 Player chỉ hiển thị tại trình duyệt vừa tạo phòng này.</p>'
              : ''
          }
          <div class="mt-6 flex items-center justify-end">
            <button type="button" data-action="close-popup" style="background-color: #334155; color: #FFFFFF;" class="min-h-[40px] rounded-lg border border-slate-600 px-4 py-2 text-xs transition-colors">Đóng</button>
          </div>
        </div>
      </div>
    `;
  }
}

function bindHeaderEvents() {
  headerEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn || btn.disabled) return;
    const action = btn.dataset.action;
    if (action === 'create-room') {
      void handleCreateRoom();
    } else if (action === 'open-popup') {
      openPopup(btn.dataset.popup);
    } else if (action === 'select-view') {
      handleSelectView(btn.dataset.viewId);
    }
  });
}

function bindMainEvents() {
  mainEl.addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target || target.disabled) return;
    const action = target.dataset.action;

    if (action === 'create-room') {
      void handleCreateRoom();
      return;
    }
    if (action === 'reset-default-mode') {
      activeRoomId = null;
      createdRoomInfo = null;
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', window.location.pathname);
      }
      connectClient();
      renderHeader();
      renderMain();
      return;
    }
    if (action === 'open-popup') {
      openPopup(target.dataset.popup);
      return;
    }
    if (action === 'play-audio') {
      client?.playAudio(target.dataset.src, { channel: target.dataset.channel || 'bgm' });
      return;
    }
    if (action === 'stop-all-audio') {
      client?.stopAllAudio();
      return;
    }
    if (action === 'add-score') {
      handleAddScore(Number(target.dataset.playerIndex), Number(target.dataset.delta));
      return;
    }
    if (action === 'toggle-round-lock') {
      client?.setRoundLock(target.dataset.kind, target.dataset.round, target.dataset.open === 'true');
      return;
    }
    if (action === 'clear-monitor') {
      client?.clearMonitor(target.dataset.kind, target.dataset.round);
      return;
    }
    if (action === 'reveal-player') {
      handleRevealPlayer(Number(target.dataset.index));
      return;
    }
    if (action === 'hide-all-players') {
      handleHideAllPlayers();
      return;
    }

    // Khởi động
    if (action === 'kd-animate-graphics') {
      client?.animateKhoiDongGraphics();
      client?.playAudio(KHOI_DONG_AUDIO.openQues, { channel: 'sfx' });
      return;
    }
    if (action === 'kd-toggle-graphics') {
      client?.toggleKhoiDongGraphics();
      return;
    }
    if (action === 'kd-toggle-question') {
      client?.toggleKhoiDongQuestion();
      return;
    }
    if (action === 'kd-select-turn') {
      commonSelectedPlayer = null;
      client?.pauseBgm();
      const tt = target.dataset.turnType;
      client?.selectKhoiDongTurn(tt, tt === 'individual' ? Number(target.dataset.playerIndex) : undefined);
      return;
    }
    if (action === 'kd-timer-start') {
      const kdDisplayMs = getLiveKdMs();
      const isResume = kdDisplayMs < 60000 && kdDisplayMs > 0;
      client?.controlKhoiDongTimer('start');
      if (isResume) {
        const elapsedSec = Math.max(0, (60000 - kdDisplayMs) / 1000);
        client?.resumeBgm(KHOI_DONG_AUDIO.timer60s, elapsedSec);
      } else {
        client?.playAudio(KHOI_DONG_AUDIO.timer60s, { channel: 'bgm' });
      }
      return;
    }
    if (action === 'kd-timer-pause') {
      client?.controlKhoiDongTimer('pause');
      client?.pauseBgm();
      return;
    }
    if (action === 'kd-timer-reset') {
      commonSelectedPlayer = null;
      client?.controlKhoiDongTimer('reset');
      client?.pauseBgm();
      return;
    }
    if (action === 'kd-buzz') {
      commonSelectedPlayer = null;
      client?.controlKhoiDongBuzz(target.dataset.buzzAction);
      return;
    }
    if (action === 'kd-common-bgm') {
      const questionNumber = syncState.khoiDongState.questionIndex + 1;
      const startSec = questionNumber <= 10 ? 0 : questionNumber <= 14 ? 31 : 51;
      const endSec = questionNumber <= 10 ? 30 : questionNumber <= 14 ? 50 : undefined;
      client?.playAudio(KHOI_DONG_AUDIO.timer60s, { channel: 'bgm', startSec, endSec, loop: true });
      return;
    }
    if (action === 'kd-select-common-player') {
      commonSelectedPlayer = Number(target.dataset.playerIndex);
      renderMain();
      return;
    }
    if (action === 'kd-judge') {
      const kd = syncState.khoiDongState;
      const kdQuestions = getKhoiDongQuestions(syncState.showData.questionBank, kd);
      const kdTotal = Math.min(KHOI_DONG_MAX_QUESTIONS, kdQuestions.length);
      const kdFastest = [...syncState.monitorData.buzzes.round1].sort(
        (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
      )[0];
      const pCount = syncState.showData.hasPlayer5 ? 5 : 4;
      const effTarget =
        commonSelectedPlayer !== null && commonSelectedPlayer < pCount
          ? commonSelectedPlayer
          : kdFastest !== undefined && kdFastest.playerIndex < pCount
            ? kdFastest.playerIndex
            : undefined;
      const res = target.dataset.result;
      client?.judgeKhoiDong(res, res !== 'skip' && kd.turnType === 'common' ? effTarget : undefined);
      client?.playAudio(res === 'correct' ? KHOI_DONG_AUDIO.correct : KHOI_DONG_AUDIO.wrong, { channel: 'sfx' });
      if (!kd.finished && kd.questionIndex + 1 >= kdTotal) {
        client?.pauseBgm();
      }
      return;
    }

    // VCNV
    if (action === 'vcnv-subview') {
      client?.setVcnvSubView(target.dataset.subview);
      return;
    }
    if (action === 'vcnv-target-row') {
      vcnvTargetRow = Number(target.dataset.rowIndex);
      renderMain();
      return;
    }
    if (action === 'vcnv-select-row') {
      client?.selectVcnvRow(vcnvTargetRow);
      client?.playAudio(VCNV_AUDIO.choose, { channel: 'sfx' });
      return;
    }
    if (action === 'vcnv-deselect-row') {
      client?.deselectVcnvRow();
      return;
    }
    if (action === 'vcnv-judge-row') {
      const selIdx = syncState.vcnvState.selectedRowIndex;
      const res = target.dataset.result;
      client?.judgeVcnvRow(res, selIdx ?? undefined);
      client?.playAudio(res === 'correct' ? VCNV_AUDIO.correct : VCNV_AUDIO.wrong, { channel: 'sfx' });
      return;
    }
    if (action === 'vcnv-toggle-rows') {
      const willShow = !syncState.vcnvState.rowsVisible;
      client?.toggleVcnvRows();
      if (willShow) client?.playAudio(VCNV_AUDIO.board, { channel: 'sfx' });
      return;
    }
    if (action === 'vcnv-final-15s') {
      // Fix: start 15s countdown timer AND play Final15s.ogg together
      client?.startVcnvFinal15s();
      client?.playAudio(VCNV_AUDIO.final15s, { channel: 'bgm' });
      return;
    }
    if (action === 'vcnv-reveal-all-rows') {
      client?.revealAllVcnvRows();
      client?.playAudio(VCNV_AUDIO.openAll, { channel: 'sfx' });
      return;
    }
    if (action === 'vcnv-reset-all-rows') {
      client?.resetAllVcnvRows();
      return;
    }
    if (action === 'vcnv-close-question') {
      client?.closeVcnvQuestion();
      client?.pauseBgm();
      return;
    }
    if (action === 'vcnv-buzz') {
      client?.controlVcnvBuzz(target.dataset.buzzAction);
      return;
    }
    if (action === 'vcnv-toggle-qg') {
      client?.toggleVcnvQuestionGraphic();
      return;
    }
    if (action === 'vcnv-animate-question') {
      client?.animateVcnvQuestion();
      client?.playAudio(VCNV_AUDIO.openQues, { channel: 'sfx' });
      return;
    }
    if (action === 'vcnv-toggle-question') {
      client?.toggleVcnvQuestion();
      return;
    }
    if (action === 'vcnv-start-15s') {
      client?.startVcnv15s();
      client?.playAudio(VCNV_AUDIO.s15, { channel: 'bgm' });
      return;
    }
    if (action === 'vcnv-show-answers') {
      client?.showVcnvAnswers();
      client?.playAudio(VCNV_AUDIO.openAns, { channel: 'sfx' });
      return;
    }
    if (action === 'vcnv-animate-answers') {
      client?.animateVcnvAnswers();
      return;
    }
    if (action === 'vcnv-toggle-piece') {
      const pieceIdx = Number(target.dataset.pieceIndex);
      const wasRevealed = Boolean(syncState.vcnvState.revealedPieces[pieceIdx]);
      client?.toggleVcnvPiece(pieceIdx);
      if (!wasRevealed) client?.playAudio(VCNV_AUDIO.openPiece, { channel: 'sfx' });
      return;
    }
    if (action === 'vcnv-set-all-pieces') {
      client?.setAllVcnvPieces(target.dataset.revealed === 'true');
      return;
    }
    if (action === 'vcnv-randomize-pieces') {
      client?.randomizeVcnvPieces();
      return;
    }

    // Tăng tốc
    if (action === 'tt-subview') {
      const sv = target.dataset.subview;
      client?.setTangTocSubView(sv);
      if (sv === 'dap-an') client?.playAudio(TT_AUDIO.showAns, { channel: 'sfx' });
      return;
    }
    if (action === 'tt-select-question') {
      client?.selectTangTocQuestion(Number(target.dataset.qIndex));
      client?.pauseBgm();
      return;
    }
    if (action === 'tt-toggle-qg') {
      client?.toggleTangTocQuestionGraphic();
      return;
    }
    if (action === 'tt-animate-question') {
      client?.animateTangTocQuestion();
      client?.playAudio(TT_AUDIO.openQues, { channel: 'sfx' });
      return;
    }
    if (action === 'tt-toggle-question') {
      client?.toggleTangTocQuestion();
      return;
    }
    if (action === 'tt-toggle-media') {
      client?.toggleTangTocMedia();
      return;
    }
    if (action === 'tt-set-duration') {
      client?.setTangTocDuration(ttDraftDuration);
      return;
    }
    if (action === 'tt-run-media-timer') {
      client?.runTangTocMediaAndTimer();
      client?.playAudio(getTangTocTimerAudio(syncState.tangTocState.durationSec), { channel: 'bgm' });
      return;
    }
    if (action === 'tt-start-timer') {
      client?.startTangTocTimer();
      client?.playAudio(getTangTocTimerAudio(syncState.tangTocState.durationSec), { channel: 'bgm' });
      return;
    }
    if (action === 'tt-show-answers') {
      client?.showTangTocAnswers();
      client?.playAudio(TT_AUDIO.showAns, { channel: 'sfx' });
      return;
    }
    if (action === 'tt-close-question') {
      client?.closeTangTocQuestion();
      client?.pauseBgm();
      return;
    }
    if (action === 'tt-animate-answers') {
      client?.animateTangTocAnswers();
      return;
    }

    // Về đích
    if (action === 'vd-subview') {
      const sv = target.dataset.subview;
      client?.setVeDichSubView(sv);
      if (sv === 'dap-an') client?.playAudio(VD_AUDIO.showAns, { channel: 'sfx' });
      return;
    }
    if (action === 'vd-select-player') {
      client?.selectVeDichPlayer(Number(target.dataset.playerIndex));
      client?.pauseBgm();
      return;
    }
    if (action === 'vd-set-mode') {
      client?.setVeDichMode(target.dataset.mode);
      return;
    }
    if (action === 'vd-apply-clock') {
      client?.setVeDichClockDuration(syncState.veDichState.clockDurationSec ?? 15);
      return;
    }
    if (action === 'vd-toggle-bg') {
      client?.toggleVeDichBoardGraphic();
      return;
    }
    if (action === 'vd-animate-board') {
      client?.animateVeDichBoard();
      client?.playAudio(getVeDichBoardAudio(syncState.veDichState.boardMusic), { channel: 'bgm' });
      return;
    }
    if (action === 'vd-reset-board') {
      client?.resetVeDichBoard();
      return;
    }
    if (action === 'vd-select-cell') {
      client?.selectVeDichBoardCell(Number(target.dataset.cellIndex));
      client?.playAudio(VD_AUDIO.choose, { channel: 'sfx' });
      client?.pauseBgm();
      return;
    }
    if (action === 'vd-select-question') {
      client?.selectVeDichQuestion(Number(target.dataset.qIndex));
      client?.playAudio(VD_AUDIO.choose, { channel: 'sfx' });
      client?.pauseBgm();
      return;
    }
    if (action === 'vd-toggle-qg') {
      client?.toggleVeDichQuestionGraphic();
      return;
    }
    if (action === 'vd-animate-question') {
      client?.animateVeDichQuestion();
      client?.playAudio(getVeDichQuestionAudio(syncState.veDichState.questionMusic), { channel: 'sfx' });
      return;
    }
    if (action === 'vd-toggle-question') {
      client?.toggleVeDichQuestion();
      return;
    }
    if (action === 'vd-toggle-star') {
      const nextStar = !syncState.veDichState.starSelected;
      client?.toggleVeDichStar(nextStar);
      if (nextStar) client?.playAudio(VD_AUDIO.star, { channel: 'sfx' });
      return;
    }
    if (action === 'vd-countdown') {
      client?.startVeDichCountdown(Number(target.dataset.sec), target.dataset.mode);
      client?.playAudio(target.dataset.audio, { channel: 'bgm' });
      return;
    }
    if (action === 'vd-show-answers') {
      client?.showVeDichAnswers();
      client?.playAudio(VD_AUDIO.showAns, { channel: 'sfx' });
      return;
    }
    if (action === 'vd-close-question') {
      client?.closeVeDichQuestion();
      client?.pauseBgm();
      return;
    }
    if (action === 'vd-toggle-media') {
      client?.toggleVeDichMedia();
      return;
    }
    if (action === 'vd-play-media') {
      client?.playVeDichMedia();
      return;
    }
    if (action === 'vd-animate-answers') {
      client?.animateVeDichAnswers();
      client?.playAudio(VD_AUDIO.showAns, { channel: 'sfx' });
      return;
    }

    // Câu hỏi phụ
    if (action === 'chp-toggle-qg') {
      const willShow = !syncState.chpState.questionGraphicVisible;
      client?.toggleChpQuestionGraphic(willShow);
      if (willShow) client?.playAudio(CHP_AUDIO.openQues, { channel: 'sfx' });
      return;
    }
    if (action === 'chp-toggle-question') {
      client?.toggleChpQuestion();
      return;
    }
    if (action === 'chp-start-15s') {
      client?.controlChpTimer('start15s');
      client?.playAudio(CHP_AUDIO.s15, { channel: 'bgm' });
      return;
    }
    if (action === 'chp-pause') {
      client?.controlChpTimer('pause');
      client?.pauseBgm();
      return;
    }
    if (action === 'chp-resume') {
      const chpDisplayMs = getLiveChpMs();
      const elapsedSec = Math.max(0, (CHP_TIMER_MS - chpDisplayMs) / 1000);
      client?.controlChpTimer('resume');
      if (chpDisplayMs > 0) client?.resumeBgm(CHP_AUDIO.s15, elapsedSec);
      return;
    }
    if (action === 'chp-close') {
      client?.closeChpQuestion();
      client?.pauseBgm();
      return;
    }
    if (action === 'chp-next') {
      client?.nextChpQuestion();
      client?.pauseBgm();
      return;
    }
    if (action === 'chp-select-question') {
      client?.nextChpQuestion(Number(target.dataset.qIndex));
      client?.pauseBgm();
      return;
    }
    if (action === 'chp-toggle-visible-player') {
      const idx = Number(target.dataset.playerIndex);
      const next = [...(syncState.chpState.visiblePlayers ?? [true, true, true, true, true])];
      next[idx] = !(syncState.chpState.visiblePlayers?.[idx] ?? true);
      client?.setChpVisiblePlayers(next);
    }
  });

  mainEl.addEventListener('change', (e) => {
    const target = e.target;
    const action = target.dataset?.action;
    if (action === 'vcnv-toggle-lock-p5') {
      client?.setVcnvLockBuzzPlayer5(target.checked);
    } else if (action === 'tt-draft-duration') {
      ttDraftDuration = Number(target.value);
    } else if (action === 'vd-set-clock') {
      client?.setVeDichClockDuration(Number(target.value));
    } else if (action === 'vd-set-board-music') {
      client?.setVeDichBoardMusic(target.value);
    } else if (action === 'vd-set-question-music') {
      client?.setVeDichQuestionMusic(target.value);
    }
  });

  mainEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      const pathEl = e.target.closest('path[data-action="vcnv-toggle-piece"]');
      if (pathEl) {
        e.preventDefault();
        const pieceIdx = Number(pathEl.dataset.pieceIndex);
        const wasRevealed = Boolean(syncState.vcnvState.revealedPieces[pieceIdx]);
        client?.toggleVcnvPiece(pieceIdx);
        if (!wasRevealed) client?.playAudio(VCNV_AUDIO.openPiece, { channel: 'sfx' });
      }
    }
  });
}

function bindModalEvents() {
  modalEl.addEventListener('click', (e) => {
    const insideDialog = e.target.closest('[data-stop-prop="true"]');
    const btn = e.target.closest('[data-action]');
    if (!btn) {
      if (!insideDialog && e.target.dataset?.action === 'close-popup') {
        closePopup();
      }
      return;
    }
    const action = btn.dataset.action;
    if (action === 'close-popup') {
      if (btn === e.target || btn.tagName === 'BUTTON') {
        closePopup();
      }
      return;
    }
    if (action === 'save-match-name') {
      void client?.updateShowData({ matchName: draftMatchName.trim() }).then(closePopup);
      return;
    }
    if (action === 'save-excel') {
      if (!draftQuestionBank) return;
      void client?.updateShowData({ questionBank: draftQuestionBank }).then(closePopup);
      return;
    }
    if (action === 'save-players') {
      const cleaned = [
        draftPlayers[0].trim(),
        draftPlayers[1].trim(),
        draftPlayers[2].trim(),
        draftPlayers[3].trim(),
        draftHasPlayer5 ? draftPlayers[4].trim() : '',
      ];
      void client?.updateShowData({ players: cleaned, hasPlayer5: draftHasPlayer5 }).then(closePopup);
      return;
    }
    if (action === 'apply-score-mode') {
      const idx = Number(btn.dataset.playerIndex);
      const mode = btn.dataset.mode;
      const raw = (scoreInputs[idx] || '').trim();
      if (raw === '') return;
      const amount = Number(raw);
      if (!Number.isFinite(amount)) return;
      if (mode === 'set') draftScores[idx] = amount;
      else if (mode === 'add') draftScores[idx] = draftScores[idx] + amount;
      else draftScores[idx] = draftScores[idx] - amount;
      const labelEl = modalEl.querySelector(`[data-role="draft-score-${idx}"]`);
      if (labelEl) labelEl.textContent = `Điểm hiện tại: ${draftScores[idx]}`;
      return;
    }
    if (action === 'save-scores') {
      void client?.updateShowData({ scores: [...draftScores] }).then(closePopup);
      return;
    }
    if (action === 'vcnv-unlock-all-players') {
      client?.setVcnvLockedPlayers([false, false, false, false, false]);
      for (const cb of modalEl.querySelectorAll('input[data-action="vcnv-toggle-lock-player"]')) {
        cb.checked = false;
      }
      return;
    }
    if (action === 'save-vd-lock-buzz') {
      client?.setVeDichLockedBuzzPlayers([...vdDraftLockedBuzz]);
      closePopup();
      return;
    }
    if (action === 'save-chp-lock-buzz') {
      client?.setChpLockedBuzzPlayers([...chpDraftLockedBuzz]);
      closePopup();
      return;
    }
    if (action === 'copy-text') {
      void handleCopyText(btn.dataset.copyKey, btn.dataset.copyValue);
    }
  });

  modalEl.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'popup-match-input') {
      draftMatchName = t.value;
    } else if (t.dataset.playerNameIdx !== undefined) {
      draftPlayers[Number(t.dataset.playerNameIdx)] = t.value;
    } else if (t.dataset.scoreInputIdx !== undefined) {
      scoreInputs[Number(t.dataset.scoreInputIdx)] = t.value;
    }
  });

  modalEl.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'popup-has-p5') {
      draftHasPlayer5 = t.checked;
      const p5Input = modalEl.querySelector('#player-name-input-4');
      if (p5Input) p5Input.disabled = !draftHasPlayer5;
      return;
    }
    if (t.id === 'popup-excel-file') {
      const file = t.files?.[0];
      if (!file) return;
      excelError = '';
      isParsingExcel = true;
      renderModal();
      void parseQuestionExcel(file)
        .then((parsed) => {
          draftQuestionBank = parsed;
        })
        .catch((err) => {
          draftQuestionBank = null;
          excelError = err instanceof Error ? err.message : 'Không thể đọc file Excel.';
        })
        .finally(() => {
          isParsingExcel = false;
          const fileEl = modalEl.querySelector('#popup-excel-file');
          if (fileEl) fileEl.value = '';
          renderModal();
        });
      return;
    }
    if (t.dataset?.action === 'vcnv-toggle-lock-player') {
      const idx = Number(t.dataset.playerIndex);
      const next = [...(syncState.vcnvState.lockedAnswerPlayers ?? [false, false, false, false, false])];
      next[idx] = t.checked;
      client?.setVcnvLockedPlayers(next);
      return;
    }
    if (t.dataset?.vdLockBuzzIdx !== undefined) {
      vdDraftLockedBuzz[Number(t.dataset.vdLockBuzzIdx)] = t.checked;
      return;
    }
    if (t.dataset?.chpLockBuzzIdx !== undefined) {
      chpDraftLockedBuzz[Number(t.dataset.chpLockBuzzIdx)] = t.checked;
    }
  });
}

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && activePopup !== null) {
    closePopup();
    return;
  }
  if (activePopup !== null) return;
  if (
    e.target instanceof HTMLInputElement ||
    e.target instanceof HTMLTextAreaElement ||
    e.target instanceof HTMLSelectElement
  ) {
    return;
  }
  const num = Number(e.key);
  if (num >= 1 && num <= VIEWS.length) {
    const targetView = VIEWS[num - 1];
    if (targetView) {
      handleSelectView(targetView.id);
    }
  }
});

function connectClient() {
  if (client) {
    client.destroy();
    client = null;
  }
  client = createSyncClient({
    screen: 'Controller',
    roomId: activeRoomId,
    onState: (next) => {
      syncState = { ...next };
      renderHeader();
      renderMain();
      if (activePopup === 'vcnvLockPlayers' && modalEl) {
        for (const cb of modalEl.querySelectorAll('input[data-action="vcnv-toggle-lock-player"]')) {
          const idx = Number(cb.dataset.playerIndex);
          cb.checked = Boolean(syncState.vcnvState.lockedAnswerPlayers?.[idx]);
        }
      }
    },
  });
}

ensureShell();
connectClient();
renderHeader();
renderMain();

const timerInterval = window.setInterval(updateLiveTimers, 50);

window.addEventListener('beforeunload', () => {
  window.clearInterval(timerInterval);
  destroyVdMediaCtrl();
  client?.destroy();
});
