import './page-guard.js';
import { computeLiveCountdownMs } from './autofit.js';
import { MediaViewController, syncDriveImageElement } from './media-view.js';
import { createSyncClient, getUrlRoomParams } from './realtime-client.js';
import { renderRoomErrorScreen } from './room-error-overlay.js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase-config.js';
import {
  DEFAULT_VIEW,
  KHOI_DONG_MAX_QUESTIONS,
  PLAYER_GRADIENT_THEMES,
  TANG_TOC_SUB_VIEWS,
  VCNV_ROW_COUNT,
  VCNV_SUB_VIEWS,
  VE_DICH_SUB_VIEWS,
  createEmptyChpState,
  createEmptyKhoiDongState,
  createEmptyMonitorData,
  createEmptyRoundControl,
  createEmptyShowData,
  createEmptyTangTocState,
  createEmptyVcnvState,
  createEmptyVeDichState,
  escapeHtml,
  getKhoiDongQuestions,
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
const initialRoomId = getUrlRoomParams().roomId;

let syncState = {
  roomId: initialRoomId,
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

let shellMounted = false;
let headerEl = null;
let mainEl = null;
let hostMediaCtrl = null;
let activeMediaKey = '';
let lastHeaderSig = '';
let lastMainSig = '';

function getLiveMs() {
  const { view } = syncState;
  if (view === 'khoi-dong') {
    const kd = syncState.khoiDongState;
    return computeLiveCountdownMs(kd.timerRunning, kd.timerRemainingMs, syncState.khoiDongSyncedAtPerf);
  }
  if (view === 'vuot-chuong-ngai-vat') {
    const v = syncState.vcnvState;
    return computeLiveCountdownMs(v.timerRunning, v.timerRemainingMs, syncState.vcnvSyncedAtPerf);
  }
  if (view === 'tang-toc') {
    const t = syncState.tangTocState;
    return computeLiveCountdownMs(t.timerRunning, t.timerRemainingMs, syncState.tangTocSyncedAtPerf);
  }
  if (view === 've-dich') {
    const vd = syncState.veDichState;
    return computeLiveCountdownMs(vd.timerRunning, vd.timerRemainingMs, syncState.veDichSyncedAtPerf);
  }
  if (view === 'cau-hoi-phu') {
    const chp = syncState.chpState;
    return computeLiveCountdownMs(chp.timerRunning, chp.timerRemainingMs, syncState.chpSyncedAtPerf);
  }
  return 0;
}

function updateLiveTimers() {
  if (!mainEl) return;
  const timerEl = mainEl.querySelector('[data-role="host-timer"]');
  if (timerEl) {
    timerEl.textContent = `${Math.ceil(getLiveMs() / 1000)}s`;
  }
}

function destroyMediaCtrl() {
  if (hostMediaCtrl) {
    hostMediaCtrl.destroy();
    hostMediaCtrl = null;
  }
  activeMediaKey = '';
}

function ensureShell() {
  if (shellMounted && headerEl && mainEl && root.contains(headerEl) && root.contains(mainEl)) {
    return;
  }
  destroyMediaCtrl();
  root.innerHTML = '';
  const wrapper = document.createElement('div');
  wrapper.className = 'flex min-h-screen w-full flex-col bg-[#0B1120] text-slate-100';

  headerEl = document.createElement('header');
  headerEl.setAttribute('aria-label', 'Thông tin thí sinh');
  headerEl.className = 'w-full border-b border-slate-800 bg-[#0F172A] px-4 py-3';

  mainEl = document.createElement('main');
  mainEl.id = 'views-root';
  mainEl.className = 'flex w-full flex-1 flex-col';

  wrapper.appendChild(headerEl);
  wrapper.appendChild(mainEl);
  root.appendChild(wrapper);
  shellMounted = true;
  lastHeaderSig = '';
  lastMainSig = '';
}

function renderHeader() {
  const { view, showData, monitorData } = syncState;
  const playerCount = showData.hasPlayer5 ? 5 : 4;
  const playerIndices = Array.from({ length: playerCount }, (_, i) => i);
  const activeRounds = getViewRounds(view);

  const cardsData = playerIndices.map((index) => {
    const playerName = showData.players[index]?.trim() || `Player ${index + 1}`;
    const score = Number(showData.scores[index] ?? 0);
    const answerEntry = activeRounds.answerRound
      ? monitorData.answers[activeRounds.answerRound].find((a) => a.playerIndex === index)
      : undefined;
    const buzzEntry = activeRounds.buzzRound
      ? monitorData.buzzes[activeRounds.buzzRound].find((b) => b.playerIndex === index)
      : undefined;
    return { index, playerName, score, answerEntry, buzzEntry };
  });

  const sig = JSON.stringify({ hasPlayer5: showData.hasPlayer5, cardsData });
  if (sig === lastHeaderSig) return;
  lastHeaderSig = sig;

  headerEl.innerHTML = `
    <div class="mx-auto grid w-full max-w-[1440px] grid-cols-2 gap-3 ${
      showData.hasPlayer5 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'
    }">
      ${cardsData
        .map(({ index, playerName, score, answerEntry, buzzEntry }) => {
          const theme = PLAYER_GRADIENT_THEMES[index] ?? PLAYER_GRADIENT_THEMES[0];
          const ansText =
            answerEntry && answerEntry.answer !== ''
              ? answerEntry.answer.toUpperCase()
              : '—';
          const ansTime = answerEntry ? `${(answerEntry.timeMs / 1000).toFixed(3)}s` : '—';
          const buzzTime = buzzEntry ? `${(buzzEntry.timeMs / 1000).toFixed(3)}s` : '—';
          return `
            <div
              style="background-image: linear-gradient(135deg, ${theme.from} 0%, ${theme.to} 100%); color: ${theme.textColor};"
              class="flex flex-col justify-between gap-2 rounded-lg border border-black/25 px-3.5 py-2.5 shadow-md"
            >
              <div class="flex items-baseline justify-between gap-2">
                <div class="truncate font-display text-sm leading-tight">${escapeHtml(playerName)}</div>
                <div class="shrink-0 font-mono-tabular text-xl leading-none">${escapeHtml(String(score))}</div>
              </div>
              <div class="space-y-1 rounded bg-black/45 px-2.5 py-1.5 text-xs text-white">
                <div class="flex items-start justify-between gap-2">
                  <span class="shrink-0 text-slate-300">Trả lời:</span>
                  <span title="${escapeHtml(answerEntry?.answer ?? '')}" class="truncate text-right text-white">${escapeHtml(ansText)}</span>
                </div>
                <div class="flex items-center justify-between gap-2">
                  <span class="text-slate-300">TG trả lời:</span>
                  <span class="font-mono-tabular text-emerald-300">${escapeHtml(ansTime)}</span>
                </div>
                <div class="flex items-center justify-between gap-2">
                  <span class="text-slate-300">TG chuông:</span>
                  <span class="font-mono-tabular text-amber-300">${escapeHtml(buzzTime)}</span>
                </div>
              </div>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

function renderMain() {
  const { view, showData, monitorData, khoiDongState, vcnvState, tangTocState, veDichState, chpState } =
    syncState;
  mainEl.dataset.activeView = view;

  const playerCount = showData.hasPlayer5 ? 5 : 4;
  const playerIndices = Array.from({ length: playerCount }, (_, i) => i);

  // Structural signature excluding ephemeral timer ticks / mediaPlaying position updates
  let structuralSig = '';
  if (view === 'trong') {
    structuralSig = 'trong';
  } else if (view === 'khoi-dong') {
    const kdQuestions = getKhoiDongQuestions(showData.questionBank, khoiDongState);
    const kdTotal = Math.min(KHOI_DONG_MAX_QUESTIONS, kdQuestions.length);
    const kdCurrentQuestion = kdQuestions[khoiDongState.questionIndex];
    const kdFastestBuzz = [...monitorData.buzzes.round1].sort(
      (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
    )[0];
    structuralSig = JSON.stringify({
      view,
      turnType: khoiDongState.turnType,
      activePlayerIndex: khoiDongState.activePlayerIndex,
      questionIndex: khoiDongState.questionIndex,
      questionVisible: khoiDongState.questionVisible,
      kdTotal,
      kdCurrentQuestion,
      kdFastestBuzz,
      players: showData.players,
      hasPlayer5: showData.hasPlayer5,
    });
  } else if (view === 'vuot-chuong-ngai-vat') {
    const vcnvItems = showData.questionBank?.vuotChuongNgaiVat ?? [];
    const vcnvObstacleImage =
      showData.questionBank?.vcnvImageLink?.trim() || vcnvItems[0]?.imageLink?.trim() || '';
    structuralSig = JSON.stringify({
      view,
      subView: vcnvState.subView,
      selectedRowIndex: vcnvState.selectedRowIndex,
      rowsVisible: vcnvState.rowsVisible,
      rowStatuses: vcnvState.rowStatuses,
      questionGraphicVisible: vcnvState.questionGraphicVisible,
      questionVisible: vcnvState.questionVisible,
      lockedAnswerPlayers: vcnvState.lockedAnswerPlayers,
      revealedPieces: vcnvState.revealedPieces,
      pieces: vcnvState.pieces,
      vcnvItems,
      vcnvObstacleImage,
      buzzes: monitorData.buzzes.round2,
      answers: vcnvState.subView === 'dap-an' ? monitorData.answers.round2 : null,
      players: showData.players,
      hasPlayer5: showData.hasPlayer5,
    });
  } else if (view === 'tang-toc') {
    const ttItems = showData.questionBank?.tangToc ?? [];
    structuralSig = JSON.stringify({
      view,
      subView: tangTocState.subView,
      questionIndex: tangTocState.questionIndex,
      durationSec: tangTocState.durationSec,
      questionGraphicVisible: tangTocState.questionGraphicVisible,
      questionVisible: tangTocState.questionVisible,
      mediaVisible: tangTocState.mediaVisible,
      ttItems,
      answers: tangTocState.subView === 'dap-an' ? monitorData.answers.round3 : null,
      players: showData.players,
      hasPlayer5: showData.hasPlayer5,
    });
  } else if (view === 've-dich') {
    const vdItems = showData.questionBank?.veDich ?? [];
    structuralSig = JSON.stringify({
      view,
      subView: veDichState.subView,
      starSelected: veDichState.starSelected,
      mode: veDichState.mode,
      selectedPlayerIndex: veDichState.selectedPlayerIndex,
      questionIndex: veDichState.questionIndex,
      mediaVisible: veDichState.mediaVisible,
      mediaPlaying: veDichState.mediaPlaying,
      vdItems,
      scores: veDichState.subView === 'bang' ? showData.scores : null,
      buzzes: monitorData.buzzes.round4,
      answers: veDichState.subView === 'dap-an' ? monitorData.answers.round4 : null,
      players: showData.players,
      hasPlayer5: showData.hasPlayer5,
    });
  } else if (view === 'cau-hoi-phu') {
    const chpItems = showData.questionBank?.chp ?? [];
    structuralSig = JSON.stringify({
      view,
      questionIndex: chpState.questionIndex,
      questionGraphicVisible: chpState.questionGraphicVisible,
      questionVisible: chpState.questionVisible,
      activeBuzzPlayerIndex: chpState.activeBuzzPlayerIndex,
      chpItems,
      players: showData.players,
    });
  } else {
    structuralSig = `fallback:${view}`;
  }

  // Handle persistent media updates without re-mounting DOM
  const isMediaView =
    (view === 'tang-toc' && tangTocState.subView === 'cau-hoi') ||
    (view === 've-dich' && veDichState.subView === 'media');

  if (structuralSig === lastMainSig) {
    if (isMediaView && hostMediaCtrl) {
      if (view === 'tang-toc') {
        const ttCurrentItem = (showData.questionBank?.tangToc ?? [])[tangTocState.questionIndex];
        hostMediaCtrl.update({
          src: ttCurrentItem?.mediaLink || '',
          visible: true,
          playNonce: tangTocState.mediaPlayNonce,
          muted: true,
        });
      } else if (view === 've-dich') {
        const vdItems = showData.questionBank?.veDich ?? [];
        const vdCurrentItem =
          veDichState.questionIndex >= 0 ? vdItems[veDichState.questionIndex] : undefined;
        hostMediaCtrl.update({
          src: vdCurrentItem?.mediaLink || '',
          visible: veDichState.mediaVisible,
          playNonce: veDichState.mediaPlayNonce,
          playing: veDichState.mediaPlaying,
          positionMs: veDichState.mediaPositionMs,
          syncedAtPerf: syncState.veDichSyncedAtPerf,
          muted: true,
        });
      }
    }
    updateLiveTimers();
    return;
  }

  // Check if we can preserve an existing MediaViewController across non-destructive updates (e.g., mediaPlaying toggle or buzz updates)
  const desiredMediaKey =
    view === 'tang-toc' && tangTocState.subView === 'cau-hoi'
      ? 'tt-media'
      : view === 've-dich' && veDichState.subView === 'media'
        ? 'vd-media'
        : '';

  // Also check if VCNV hinh-anh img container can be preserved across piece toggles
  let preservedVcnvImgNode = null;
  if (view === 'vuot-chuong-ngai-vat' && vcnvState.subView === 'hinh-anh') {
    preservedVcnvImgNode = mainEl.querySelector('#host-vcnv-img-wrap');
  }

  if (!desiredMediaKey || desiredMediaKey !== activeMediaKey) {
    destroyMediaCtrl();
  }

  lastMainSig = structuralSig;

  if (view === 'trong') {
    mainEl.innerHTML = `<section data-view="trong" class="w-full flex-1"></section>`;
    return;
  }

  if (view === 'khoi-dong') {
    const kdQuestions = getKhoiDongQuestions(showData.questionBank, khoiDongState);
    const kdTotal = Math.min(KHOI_DONG_MAX_QUESTIONS, kdQuestions.length);
    const kdCurrentQuestion = kdQuestions[khoiDongState.questionIndex];
    const kdActiveIdx = Math.min(playerCount - 1, Math.max(0, khoiDongState.activePlayerIndex));
    const kdActiveName = showData.players[kdActiveIdx]?.trim() || `Player ${kdActiveIdx + 1}`;
    const kdFastestBuzz = [...monitorData.buzzes.round1].sort(
      (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
    )[0];
    const kdFastestName =
      kdFastestBuzz !== undefined
        ? showData.players[kdFastestBuzz.playerIndex]?.trim() ||
          kdFastestBuzz.playerName ||
          `Player ${kdFastestBuzz.playerIndex + 1}`
        : null;

    mainEl.innerHTML = `
      <section data-view="khoi-dong" class="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-6 p-6">
        <div class="rounded-xl border border-slate-800 bg-[#111827] p-6">
          <div class="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div class="text-xs text-slate-400">Host — Vòng 1</div>
              <h1 class="font-display text-2xl text-white">
                Khởi động — ${escapeHtml(
                  khoiDongState.turnType === 'individual'
                    ? `Lượt cá nhân: ${kdActiveName}`
                    : 'Lượt chung',
                )}
              </h1>
            </div>
            <div class="flex items-center gap-3">
              <div class="rounded-lg border border-slate-700 bg-[#0B1120] px-4 py-2 font-mono-tabular text-sm text-slate-200">
                Câu ${kdTotal > 0 ? khoiDongState.questionIndex + 1 : 0} / ${kdTotal}
              </div>
              ${
                khoiDongState.turnType === 'individual'
                  ? `<div data-role="host-timer" class="rounded-lg border border-emerald-700 bg-emerald-950 px-4 py-2 font-mono-tabular text-xl text-emerald-300">${Math.ceil(
                      getLiveMs() / 1000,
                    )}s</div>`
                  : ''
              }
            </div>
          </div>
          ${
            khoiDongState.turnType === 'common'
              ? `<div class="mt-4 rounded-lg border border-purple-800/70 bg-purple-950/40 px-4 py-2.5 text-sm text-purple-200">${escapeHtml(
                  kdFastestName && kdFastestBuzz
                    ? `Người bấm chuông nhanh nhất: ${kdFastestName} (${(kdFastestBuzz.timeMs / 1000).toFixed(3)}s)`
                    : 'Chưa có thí sinh bấm chuông',
                )}</div>`
              : ''
          }
          <div class="mt-6 space-y-4">
            <div class="rounded-lg border border-slate-800 bg-[#0B1120] p-5">
              <div class="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span>Câu hỏi</span>
                ${
                  khoiDongState.questionVisible === false
                    ? '<span class="text-amber-300">(Đang ẩn trên Viewer)</span>'
                    : ''
                }
              </div>
              <div class="mt-2 font-display text-2xl leading-relaxed text-white">
                ${escapeHtml(kdCurrentQuestion?.question || 'Chưa có câu hỏi.')}
              </div>
            </div>
            <div class="rounded-lg border border-emerald-900/60 bg-emerald-950/30 p-5">
              <div class="text-xs text-emerald-400">Đáp án</div>
              <div class="mt-1.5 font-display text-xl text-emerald-200">
                ${escapeHtml(kdCurrentQuestion?.answer || '—')}
              </div>
            </div>
          </div>
        </div>
      </section>
    `;
    return;
  }

  if (view === 'vuot-chuong-ngai-vat') {
    const vcnvItems = showData.questionBank?.vuotChuongNgaiVat ?? [];
    const vcnvSelectedItem =
      vcnvState.selectedRowIndex !== null ? vcnvItems[vcnvState.selectedRowIndex] : undefined;
    const vcnvSelectedCharCount = vcnvSelectedItem
      ? vcnvSelectedItem.charCount > 0
        ? vcnvSelectedItem.charCount
        : vcnvSelectedItem.answer.replace(/\s+/g, '').length
      : 0;
    const vcnvSubViewLabel =
      VCNV_SUB_VIEWS.find((s) => s.id === vcnvState.subView)?.label ?? vcnvState.subView;
    const vcnvSortedBuzzes = [...monitorData.buzzes.round2].sort(
      (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
    );
    const vcnvObstacleImage =
      showData.questionBank?.vcnvImageLink?.trim() || vcnvItems[0]?.imageLink?.trim() || '';

    let bodyHtml = '';
    if (vcnvState.subView === 'hang-ngang') {
      const rowsHtml = Array.from({ length: VCNV_ROW_COUNT }, (_, rowIdx) => {
        const item = vcnvItems[rowIdx];
        const cleanLen = (item?.answer ?? '').replace(/\s+/g, '').length;
        const letterCount = item ? (item.charCount > 0 ? item.charCount : cleanLen) : 0;
        const status = vcnvState.rowStatuses[rowIdx] ?? 'unselected';
        const isSelected = vcnvState.selectedRowIndex === rowIdx;

        let statusLabel = 'Chưa chọn';
        let statusBadgeClass = 'border-slate-600 bg-slate-800 text-slate-200';
        if (status === 'selected') {
          statusLabel = 'Đang chọn';
          statusBadgeClass = 'border-blue-500 bg-blue-900/70 text-blue-100';
        } else if (status === 'correct') {
          statusLabel = 'Đúng';
          statusBadgeClass = 'border-sky-400 bg-sky-400 text-black';
        } else if (status === 'wrong') {
          statusLabel = 'Sai';
          statusBadgeClass = 'border-slate-700 bg-black text-white';
        }

        return `
          <div class="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
            isSelected ? 'border-blue-400 bg-slate-900' : 'border-slate-800 bg-[#0B1120]'
          }">
            <div class="flex min-w-0 items-center gap-2">
              <span class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded border border-slate-700 bg-[#111827] font-mono-tabular text-xs text-white">
                ${rowIdx + 1}
              </span>
              <span class="shrink-0 rounded border border-sky-700/70 bg-sky-950/60 px-2 py-0.5 font-mono-tabular text-[11px] text-sky-200">
                ${letterCount > 0 ? `${letterCount} chữ` : '—'}
              </span>
              <span class="shrink-0 rounded border px-2 py-0.5 text-[11px] ${statusBadgeClass}">
                ${statusLabel}
              </span>
            </div>
            <span title="${escapeHtml(item?.answer || '')}" class="truncate text-right font-display text-sm text-emerald-300">
              ${escapeHtml(item?.answer || '—')}
            </span>
          </div>
        `;
      }).join('');

      bodyHtml = `
        <div class="mt-4 space-y-2">
          <div class="flex items-center justify-between text-xs text-slate-400">
            <span>8 hàng ngang & số chữ cái</span>
            <span>Viewer: ${vcnvState.rowsVisible ? 'Đang hiện' : 'Đang ẩn'}</span>
          </div>
          <div class="grid grid-cols-1 gap-2 md:grid-flow-col md:grid-cols-2 md:grid-rows-4">
            ${rowsHtml}
          </div>
        </div>
      `;
    } else if (vcnvState.subView === 'cau-hoi') {
      bodyHtml = `
        <div class="mt-5 space-y-4">
          <div class="rounded-lg border border-slate-800 bg-[#0B1120] p-5">
            <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <span>Câu hỏi hàng ngang${vcnvSelectedCharCount > 0 ? ` (${vcnvSelectedCharCount} chữ cái)` : ''}</span>
              ${
                !vcnvState.questionGraphicVisible || !vcnvState.questionVisible
                  ? '<span class="text-amber-300">(Đang ẩn trên Viewer)</span>'
                  : ''
              }
            </div>
            <div class="mt-2 font-display text-2xl leading-relaxed text-white">
              ${escapeHtml(vcnvSelectedItem?.question || 'Chưa chọn câu hỏi hàng ngang.')}
            </div>
          </div>
          <div class="rounded-lg border border-emerald-900/60 bg-emerald-950/30 p-5">
            <div class="text-xs text-emerald-400">Đáp án hàng ngang</div>
            <div class="mt-1.5 font-display text-xl text-emerald-200">
              ${escapeHtml(vcnvSelectedItem?.answer || '—')}
            </div>
          </div>
        </div>
      `;
    } else if (vcnvState.subView === 'dap-an') {
      bodyHtml = `
        <div class="mt-5 space-y-4">
          <div class="rounded-lg border border-emerald-900/60 bg-emerald-950/30 px-4 py-3">
            <span class="text-xs text-emerald-400">Đáp án chính thức: </span>
            <span class="font-display text-lg text-emerald-200">${escapeHtml(vcnvSelectedItem?.answer || '—')}</span>
          </div>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            ${playerIndices
              .map((idx) => {
                const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
                const ansEntry = monitorData.answers.round2.find((a) => a.playerIndex === idx);
                const isLocked = Boolean(vcnvState.lockedAnswerPlayers[idx]);
                return `
                  <div class="rounded-lg border border-slate-800 bg-[#0B1120] p-3.5">
                    <div class="flex items-center justify-between gap-2 text-xs text-slate-400">
                      <span class="truncate">${escapeHtml(pName)}</span>
                      ${isLocked ? '<span class="text-red-400">Khóa</span>' : ''}
                    </div>
                    <div class="mt-1.5 break-words font-display text-base text-white">
                      ${escapeHtml(ansEntry && ansEntry.answer !== '' ? ansEntry.answer.toUpperCase() : '—')}
                    </div>
                    <div class="mt-1.5 font-mono-tabular text-xs text-emerald-400">
                      ${ansEntry ? `${(ansEntry.timeMs / 1000).toFixed(3)}s` : 'Chưa gửi'}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `;
    } else if (vcnvState.subView === 'hinh-anh') {
      const piecesPathsHtml = vcnvState.pieces
        .slice(0, VCNV_ROW_COUNT)
        .map((shape) => {
          const pieceIdx = Math.max(0, Math.min(VCNV_ROW_COUNT - 1, shape.pieceNumber - 1));
          const isRevealed = Boolean(vcnvState.revealedPieces[pieceIdx]);
          return `<path d="${escapeHtml(shape.path)}" fill="${isRevealed ? '#0F172A' : '#1E40AF'}" fill-opacity="${
            isRevealed ? '0.15' : '0.92'
          }" stroke="#FFFFFF" stroke-opacity="${
            isRevealed ? '0.35' : '0.85'
          }" stroke-width="2" vector-effect="non-scaling-stroke" />`;
        })
        .join('');

      const pieceLabelsHtml = vcnvState.pieces
        .slice(0, VCNV_ROW_COUNT)
        .map((shape) => {
          const pieceIdx = Math.max(0, Math.min(VCNV_ROW_COUNT - 1, shape.pieceNumber - 1));
          const isRevealed = Boolean(vcnvState.revealedPieces[pieceIdx]);
          if (isRevealed) return '';
          return `
            <div style="left: ${shape.cx}%; top: ${shape.cy}%; transform: translate(-50%, -50%); color: #FFFFFF; text-shadow: 0 2px 8px rgba(0, 0, 0, 0.75);" class="absolute font-display text-4xl font-black leading-none">
              ${shape.pieceNumber}
            </div>
          `;
        })
        .join('');

      bodyHtml = `
        <div class="mt-5">
          <div id="host-vcnv-board" class="relative mx-auto aspect-video w-full max-w-3xl overflow-hidden rounded-lg border border-slate-700 bg-[#0B1120]">
            <div id="host-vcnv-img-wrap" class="absolute inset-0 h-full w-full"></div>
            <svg viewBox="0 0 160 90" preserveAspectRatio="none" class="absolute inset-0 h-full w-full">
              ${piecesPathsHtml}
            </svg>
            <div class="pointer-events-none absolute inset-0">${pieceLabelsHtml}</div>
          </div>
        </div>
      `;
    }

    mainEl.innerHTML = `
      <section data-view="vuot-chuong-ngai-vat" class="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-4 p-4">
        <div class="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <div class="text-xs text-slate-400">Host — Vòng 2</div>
              <h1 class="font-display text-xl text-white sm:text-2xl">
                Vượt chướng ngại vật — ${escapeHtml(vcnvSubViewLabel)}
              </h1>
            </div>
            <div class="flex items-center gap-2.5">
              <div class="rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-1.5 font-mono-tabular text-xs text-slate-200">
                ${
                  vcnvState.selectedRowIndex !== null
                    ? `Hàng ngang ${vcnvState.selectedRowIndex + 1}`
                    : 'Chưa chọn hàng ngang'
                }
              </div>
              <div data-role="host-timer" class="rounded-lg border border-yellow-600 bg-yellow-950/60 px-3.5 py-1.5 font-mono-tabular text-lg text-yellow-300">
                ${Math.ceil(getLiveMs() / 1000)}s
              </div>
            </div>
          </div>
          ${
            vcnvSortedBuzzes.length > 0
              ? `<div class="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-pink-400/60 bg-pink-950/30 px-3.5 py-2 text-xs text-slate-100">
                  <span class="shrink-0 font-semibold text-pink-300">Thứ tự bấm chuông:</span>
                  ${vcnvSortedBuzzes
                    .map((buzz, rankIdx) => {
                      const bName =
                        showData.players[buzz.playerIndex]?.trim() ||
                        buzz.playerName ||
                        `Player ${buzz.playerIndex + 1}`;
                      return `<span style="background-color:#F472B6;color:#000000;" class="inline-flex items-center gap-1 rounded border border-white px-2 py-0.5 font-mono-tabular text-xs">${rankIdx + 1}. ${escapeHtml(bName)} (${(buzz.timeMs / 1000).toFixed(3)}s)</span>`;
                    })
                    .join('')}
                </div>`
              : ''
          }
          ${bodyHtml}
        </div>
      </section>
    `;

    if (vcnvState.subView === 'hinh-anh') {
      const board = mainEl.querySelector('#host-vcnv-board');
      const slot = mainEl.querySelector('#host-vcnv-img-wrap');
      if (preservedVcnvImgNode && board && slot) {
        board.replaceChild(preservedVcnvImgNode, slot);
        syncDriveImageElement(
          preservedVcnvImgNode,
          vcnvObstacleImage,
          'Hình ảnh Vượt chướng ngại vật',
          'h-full w-full bg-black object-fill',
          'Chưa có link ảnh chướng ngại vật',
        );
      } else if (slot) {
        syncDriveImageElement(
          slot,
          vcnvObstacleImage,
          'Hình ảnh Vượt chướng ngại vật',
          'h-full w-full bg-black object-fill',
          'Chưa có link ảnh chướng ngại vật',
        );
      }
    }
    return;
  }

  if (view === 'tang-toc') {
    const ttItems = showData.questionBank?.tangToc ?? [];
    const ttCurrentItem = ttItems[tangTocState.questionIndex];
    const ttSubViewLabel =
      TANG_TOC_SUB_VIEWS.find((s) => s.id === tangTocState.subView)?.label ?? tangTocState.subView;

    if (tangTocState.subView === 'cau-hoi') {
      const existingMediaNode = activeMediaKey === 'tt-media' ? hostMediaCtrl?.root : null;
      if (existingMediaNode && existingMediaNode.parentNode) {
        existingMediaNode.parentNode.removeChild(existingMediaNode);
      }

      const statusText = !tangTocState.questionGraphicVisible
        ? '(Graphic đang ẩn trên Viewer)'
        : !tangTocState.questionVisible
          ? '(Nội dung câu hỏi & media đang ẩn trên Viewer)'
          : !tangTocState.mediaVisible
            ? '(Media đang ẩn trên Viewer)'
            : '';

      mainEl.innerHTML = `
        <section data-view="tang-toc" class="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-4 p-4">
          <div class="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div>
                <div class="text-xs text-slate-400">Host — Vòng 3</div>
                <h1 class="font-display text-xl text-white sm:text-2xl">Tăng tốc — ${escapeHtml(ttSubViewLabel)}</h1>
              </div>
              <div class="flex items-center gap-2.5">
                <div class="rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-1.5 font-mono-tabular text-xs text-slate-200">
                  Câu ${ttItems.length > 0 ? tangTocState.questionIndex + 1 : 0} / ${ttItems.length} (${tangTocState.durationSec}s)
                </div>
                <div data-role="host-timer" class="rounded-lg border border-purple-500 bg-purple-950/60 px-3.5 py-1.5 font-mono-tabular text-lg text-purple-200">
                  ${Math.ceil(getLiveMs() / 1000)}s
                </div>
              </div>
            </div>
            <div class="mt-4 space-y-4">
              <div class="rounded-lg border border-slate-800 bg-[#0B1120] p-4">
                <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span>Câu hỏi Tăng tốc</span>
                  <span class="text-amber-300">${escapeHtml(statusText)}</span>
                </div>
                <div class="mt-2 font-display text-2xl leading-relaxed text-white">
                  ${escapeHtml(ttCurrentItem?.question || 'Chưa có câu hỏi.')}
                </div>
              </div>
              <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div class="rounded-lg border border-emerald-900/60 bg-emerald-950/30 p-4">
                  <div class="text-xs text-emerald-400">Đáp án</div>
                  <div class="mt-1.5 font-display text-xl text-emerald-200">
                    ${escapeHtml(ttCurrentItem?.answer || '—')}
                  </div>
                </div>
                <div id="host-tt-media-slot" class="flex h-48 flex-col items-center justify-center overflow-hidden rounded-lg border border-purple-700/60 bg-[#0B1120] p-2"></div>
              </div>
            </div>
          </div>
        </section>
      `;

      const slot = mainEl.querySelector('#host-tt-media-slot');
      if (slot) {
        if (!hostMediaCtrl || activeMediaKey !== 'tt-media') {
          destroyMediaCtrl();
          hostMediaCtrl = new MediaViewController(slot, {
            emptyLabel: 'Không có media',
            muted: true,
          });
          activeMediaKey = 'tt-media';
        } else {
          slot.appendChild(hostMediaCtrl.root);
        }
        hostMediaCtrl.update({
          src: ttCurrentItem?.mediaLink || '',
          visible: true,
          playNonce: tangTocState.mediaPlayNonce,
          muted: true,
        });
      }
      return;
    }

    const sortedAnswers = playerIndices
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

    mainEl.innerHTML = `
      <section data-view="tang-toc" class="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-4 p-4">
        <div class="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <div class="text-xs text-slate-400">Host — Vòng 3</div>
              <h1 class="font-display text-xl text-white sm:text-2xl">Tăng tốc — ${escapeHtml(ttSubViewLabel)}</h1>
            </div>
            <div class="flex items-center gap-2.5">
              <div class="rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-1.5 font-mono-tabular text-xs text-slate-200">
                Câu ${ttItems.length > 0 ? tangTocState.questionIndex + 1 : 0} / ${ttItems.length} (${tangTocState.durationSec}s)
              </div>
              <div data-role="host-timer" class="rounded-lg border border-purple-500 bg-purple-950/60 px-3.5 py-1.5 font-mono-tabular text-lg text-purple-200">
                ${Math.ceil(getLiveMs() / 1000)}s
              </div>
            </div>
          </div>
          <div class="mt-4 space-y-4">
            <div class="rounded-lg border border-emerald-900/60 bg-emerald-950/30 px-4 py-3">
              <span class="text-xs text-emerald-400">Đáp án chính thức: </span>
              <span class="font-display text-lg text-emerald-200">${escapeHtml(ttCurrentItem?.answer || '—')}</span>
            </div>
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              ${sortedAnswers
                .map(({ idx, entry }) => {
                  const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
                  return `
                    <div class="rounded-lg border border-slate-800 bg-[#0B1120] p-3.5">
                      <div class="truncate text-xs text-purple-300">${escapeHtml(pName)}</div>
                      <div class="mt-1.5 break-words font-display text-base text-white">
                        ${escapeHtml(entry && entry.answer !== '' ? entry.answer.toUpperCase() : '—')}
                      </div>
                      <div class="mt-1.5 font-mono-tabular text-xs text-emerald-400">
                        ${entry ? `${(entry.timeMs / 1000).toFixed(3)}s` : 'Chưa gửi'}
                      </div>
                    </div>
                  `;
                })
                .join('')}
            </div>
          </div>
        </div>
      </section>
    `;
    return;
  }

  if (view === 've-dich') {
    const vdItems = showData.questionBank?.veDich ?? [];
    const vdCurrentItem =
      veDichState.questionIndex >= 0 ? vdItems[veDichState.questionIndex] : undefined;
    const vdSubViewLabel =
      VE_DICH_SUB_VIEWS.find((s) => s.id === veDichState.subView)?.label ?? veDichState.subView;
    const vdActivePlayerName =
      showData.players[veDichState.selectedPlayerIndex]?.trim() ||
      `Player ${veDichState.selectedPlayerIndex + 1}`;
    const vdFirstBuzz = [...monitorData.buzzes.round4].sort(
      (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
    )[0];

    let existingMediaNode = null;
    if (veDichState.subView === 'media' && activeMediaKey === 'vd-media' && hostMediaCtrl) {
      existingMediaNode = hostMediaCtrl.root;
      if (existingMediaNode.parentNode) {
        existingMediaNode.parentNode.removeChild(existingMediaNode);
      }
    }

    let bodyHtml = '';
    if (veDichState.subView === 'bang') {
      bodyHtml = `
        <div class="mt-4 grid grid-cols-2 gap-3 ${showData.hasPlayer5 ? 'sm:grid-cols-5' : 'sm:grid-cols-4'}">
          ${playerIndices
            .map((idx) => {
              const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
              const pScore = Number(showData.scores[idx] ?? 0);
              const isSelected = veDichState.selectedPlayerIndex === idx;
              return `
                <div class="rounded-lg border p-3 text-center ${
                  isSelected ? 'border-red-400 bg-red-950/40' : 'border-slate-800 bg-[#0B1120]'
                }">
                  <div class="truncate font-display text-sm text-white">${escapeHtml(pName)}</div>
                  <div class="mt-1 font-mono-tabular text-2xl font-bold text-red-200">${pScore}</div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;
    } else if (veDichState.subView === 'cau-hoi') {
      bodyHtml = `
        <div class="mt-4 space-y-4">
          <div class="rounded-lg border border-slate-800 bg-[#0B1120] p-4">
            <div class="text-xs text-slate-400">
              ${escapeHtml(
                vdCurrentItem
                  ? `Câu ${vdCurrentItem.questionNumber} · ${vdCurrentItem.category || 'Chung'} · ${vdCurrentItem.points || '—'} điểm`
                  : 'Chưa chọn câu hỏi',
              )}
            </div>
            <div class="mt-2 font-display text-2xl leading-relaxed text-white">
              ${escapeHtml(vdCurrentItem?.question || 'Chưa có câu hỏi.')}
            </div>
          </div>
          <div class="rounded-lg border border-emerald-900/60 bg-emerald-950/30 p-4">
            <div class="text-xs text-emerald-400">Đáp án</div>
            <div class="mt-1.5 font-display text-xl text-emerald-200">${escapeHtml(vdCurrentItem?.answer || '—')}</div>
          </div>
        </div>
      `;
    } else if (veDichState.subView === 'media') {
      const mediaStatus = veDichState.mediaVisible
        ? veDichState.mediaPlaying
          ? 'Media: Đang phát'
          : 'Media: Đang hiện'
        : 'Media: Đang ẩn';

      bodyHtml = `
        <div class="mt-4 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0B1120] px-4 py-2.5 text-xs text-slate-300">
            <span>${escapeHtml(
              vdCurrentItem
                ? `Câu ${vdCurrentItem.questionNumber} · ${vdCurrentItem.category || 'Chung'} · ${vdCurrentItem.points || '—'} điểm`
                : 'Chưa chọn câu hỏi',
            )}</span>
            <span class="text-amber-300">${mediaStatus}</span>
          </div>
          <div id="host-vd-media-slot" class="flex h-72 flex-col items-center justify-center overflow-hidden rounded-lg border border-red-700/60 bg-[#0B1120] p-3"></div>
          <div class="rounded-lg border border-emerald-900/60 bg-emerald-950/30 p-4">
            <div class="text-xs text-emerald-400">Đáp án</div>
            <div class="mt-1.5 font-display text-xl text-emerald-200">${escapeHtml(vdCurrentItem?.answer || '—')}</div>
          </div>
        </div>
      `;
    } else if (veDichState.subView === 'dap-an') {
      bodyHtml = `
        <div class="mt-4 space-y-4">
          <div class="rounded-lg border border-emerald-900/60 bg-emerald-950/30 px-4 py-3">
            <span class="text-xs text-emerald-400">Đáp án chính thức: </span>
            <span class="font-display text-lg text-emerald-200">${escapeHtml(vdCurrentItem?.answer || '—')}</span>
          </div>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            ${playerIndices
              .map((idx) => {
                const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
                const entry = monitorData.answers.round4.find((a) => a.playerIndex === idx);
                return `
                  <div class="rounded-lg border border-slate-800 bg-[#0B1120] p-3.5">
                    <div class="truncate text-xs text-red-300">${escapeHtml(pName)}</div>
                    <div class="mt-1.5 break-words font-display text-base text-white">
                      ${escapeHtml(entry && entry.answer !== '' ? entry.answer.toUpperCase() : '—')}
                    </div>
                    <div class="mt-1.5 font-mono-tabular text-xs text-emerald-400">
                      ${entry ? `${(entry.timeMs / 1000).toFixed(3)}s` : 'Chưa gửi'}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `;
    }

    mainEl.innerHTML = `
      <section data-view="ve-dich" class="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center gap-4 p-4">
        <div class="rounded-xl border border-slate-800 bg-[#111827] p-4 sm:p-5">
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <div class="text-xs text-slate-400">Host — Vòng 4</div>
              <h1 class="font-display text-xl text-white sm:text-2xl">Về đích — ${escapeHtml(vdSubViewLabel)}</h1>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              ${
                veDichState.starSelected
                  ? '<div class="rounded-lg border border-yellow-300 bg-yellow-400 px-3 py-1.5 text-xs font-bold text-black">Ngôi sao hy vọng</div>'
                  : ''
              }
              <div class="rounded-lg border px-3 py-1.5 text-xs ${
                veDichState.mode === 'phong-thu'
                  ? 'border-blue-500/70 bg-blue-950/60 text-blue-200'
                  : 'border-red-500/70 bg-red-950/60 text-red-200'
              }">
                ${veDichState.mode === 'phong-thu' ? 'Phòng thủ' : 'Tấn công'}
              </div>
              <div class="rounded-lg border border-red-500/60 bg-red-950/40 px-3 py-1.5 text-xs text-red-200">
                Lượt: ${escapeHtml(vdActivePlayerName)}
              </div>
              <div class="rounded-lg border border-slate-700 bg-[#0B1120] px-3 py-1.5 font-mono-tabular text-xs text-slate-200">
                Câu ${vdItems.length > 0 && veDichState.questionIndex >= 0 ? veDichState.questionIndex + 1 : 0} / ${vdItems.length}
              </div>
              <div data-role="host-timer" class="rounded-lg border border-red-500 bg-red-950/60 px-3.5 py-1.5 font-mono-tabular text-lg text-red-200">
                ${Math.ceil(getLiveMs() / 1000)}s
              </div>
            </div>
          </div>
          ${
            vdFirstBuzz
              ? `<div class="mt-3 rounded-lg border border-purple-700/70 bg-purple-950/40 px-3.5 py-2 text-xs text-purple-200">
                  Giành quyền trả lời: ${escapeHtml(
                    showData.players[vdFirstBuzz.playerIndex]?.trim() ||
                      vdFirstBuzz.playerName ||
                      `Player ${vdFirstBuzz.playerIndex + 1}`,
                  )} (${(vdFirstBuzz.timeMs / 1000).toFixed(3)}s)
                </div>`
              : ''
          }
          ${bodyHtml}
        </div>
      </section>
    `;

    if (veDichState.subView === 'media') {
      const slot = mainEl.querySelector('#host-vd-media-slot');
      if (slot) {
        if (!hostMediaCtrl || activeMediaKey !== 'vd-media') {
          destroyMediaCtrl();
          hostMediaCtrl = new MediaViewController(slot, {
            emptyLabel: 'Không có media cho câu hỏi này',
            muted: true,
          });
          activeMediaKey = 'vd-media';
        } else if (existingMediaNode) {
          slot.appendChild(existingMediaNode);
        }
        hostMediaCtrl.update({
          src: vdCurrentItem?.mediaLink || '',
          visible: veDichState.mediaVisible,
          playNonce: veDichState.mediaPlayNonce,
          playing: veDichState.mediaPlaying,
          positionMs: veDichState.mediaPositionMs,
          syncedAtPerf: syncState.veDichSyncedAtPerf,
          muted: true,
        });
      }
    }
    return;
  }

  if (view === 'cau-hoi-phu') {
    const chpItems = showData.questionBank?.chp ?? [];
    const chpCurrentItem = chpItems[chpState.questionIndex];
    const chpActiveBuzzName =
      chpState.activeBuzzPlayerIndex !== null
        ? showData.players[chpState.activeBuzzPlayerIndex]?.trim() ||
          `Player ${chpState.activeBuzzPlayerIndex + 1}`
        : null;

    mainEl.innerHTML = `
      <section data-view="cau-hoi-phu" class="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-6 p-6">
        <div class="rounded-xl border border-slate-800 bg-[#111827] p-6">
          <div class="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <div class="text-xs text-slate-400">Host — Phần thi phụ</div>
              <h1 class="font-display text-2xl text-white">Câu hỏi phụ</h1>
            </div>
            <div class="flex items-center gap-3">
              <div class="rounded-lg border border-slate-700 bg-[#0B1120] px-4 py-2 font-mono-tabular text-sm text-slate-200">
                Câu ${chpItems.length > 0 ? chpState.questionIndex + 1 : 0} / ${chpItems.length}
              </div>
              <div data-role="host-timer" class="rounded-lg border border-blue-500 bg-blue-950/70 px-4 py-2 font-mono-tabular text-xl text-blue-200">
                ${Math.ceil(getLiveMs() / 1000)}s
              </div>
            </div>
          </div>
          <div class="mt-4 rounded-lg border border-purple-800/70 bg-purple-950/40 px-4 py-2.5 text-sm text-purple-200">
            ${escapeHtml(
              chpActiveBuzzName
                ? `Người đang bấm chuông: ${chpActiveBuzzName}`
                : 'Chưa có thí sinh đang giữ chuông',
            )}
          </div>
          <div class="mt-6 space-y-4">
            <div class="rounded-lg border border-slate-800 bg-[#0B1120] p-5">
              <div class="flex items-center justify-between gap-2 text-xs text-slate-400">
                <span>Câu hỏi</span>
                ${
                  !chpState.questionGraphicVisible || !chpState.questionVisible
                    ? '<span class="text-amber-300">(Đang ẩn trên Viewer)</span>'
                    : ''
                }
              </div>
              <div class="mt-2 font-display text-2xl leading-relaxed text-white">
                ${escapeHtml(chpCurrentItem?.question || 'Chưa có câu hỏi phụ.')}
              </div>
            </div>
            <div class="rounded-lg border border-emerald-900/60 bg-emerald-950/30 p-5">
              <div class="text-xs text-emerald-400">Đáp án</div>
              <div class="mt-1.5 font-display text-xl text-emerald-200">
                ${escapeHtml(chpCurrentItem?.answer || '—')}
              </div>
            </div>
          </div>
        </div>
      </section>
    `;
    return;
  }

  mainEl.innerHTML = `
    <section data-view="${escapeHtml(view)}" class="flex w-full flex-1 items-center justify-center p-6">
      <div class="text-center">
        <div class="text-xs tracking-wide text-slate-500">Host</div>
        <h1 class="mt-2 font-display text-3xl text-slate-100">${escapeHtml(getViewLabel(view))}</h1>
      </div>
    </section>
  `;
}

function render() {
  if (syncState.roomError === 'not-found') {
    shellMounted = false;
    destroyMediaCtrl();
    renderRoomErrorScreen(root, syncState.roomError, initialRoomId, 0);
    return;
  }
  ensureShell();
  renderHeader();
  renderMain();
}

const timerInterval = window.setInterval(updateLiveTimers, 50);

const client = createSyncClient({
  screen: 'Host',
  roomId: initialRoomId,
  onState: (next) => {
    syncState = { ...next };
    render();
  },
});

render();

window.addEventListener('beforeunload', () => {
  window.clearInterval(timerInterval);
  destroyMediaCtrl();
  client.destroy();
});
