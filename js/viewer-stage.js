import { attachAutoFitQuestionText, computeLiveCountdownMs } from './autofit.js';
import { MediaViewController, syncDriveImageElement } from './media-view.js';
import {
  KHOI_DONG_MAX_QUESTIONS,
  VCNV_ROW_COUNT,
  VE_DICH_BOARD_CELL_COUNT,
  createEmptyChpState,
  createEmptyKhoiDongState,
  createEmptyMonitorData,
  createEmptyTangTocState,
  createEmptyVcnvState,
  createEmptyVeDichState,
  escapeHtml,
  getContrastTextForColors,
  getKhoiDongQuestions,
  getVeDichPointTheme,
  getViewLabel,
} from './views.js';

const SINGLE_LINE_SIZES = [22, 20, 18, 16, 15, 14, 13, 12, 11, 10, 9];

function createSingleLineFitBox(text, className = '', color = '') {
  const wrap = document.createElement('div');
  wrap.className = `flex w-full items-center overflow-hidden ${className}`;
  const span = document.createElement('span');
  span.style.lineHeight = '1.25';
  span.className = 'whitespace-nowrap';
  if (color) span.style.color = color;
  span.textContent = text;
  wrap.appendChild(span);

  const fit = () => {
    const availW = wrap.clientWidth;
    if (availW <= 4) return;
    for (const size of SINGLE_LINE_SIZES) {
      span.style.fontSize = `${size}px`;
      if (span.scrollWidth <= availW) return;
    }
    span.style.fontSize = `${SINGLE_LINE_SIZES[SINGLE_LINE_SIZES.length - 1]}px`;
  };

  let obs = null;
  if (typeof ResizeObserver !== 'undefined') {
    obs = new ResizeObserver(fit);
    obs.observe(wrap);
  }
  window.setTimeout(fit, 0);
  return {
    el: wrap,
    update(nextText) {
      if (span.textContent !== nextText) span.textContent = nextText;
      fit();
    },
    destroy() {
      obs?.disconnect();
    },
  };
}

export class ViewerStageController {
  constructor(rootEl, options = {}) {
    this.rootEl = rootEl;
    this.isPrimaryViewer = Boolean(options.isPrimaryViewer);
    this.state = null;
    this.activeKey = '';

    // Active sub-controllers / DOM refs for incremental updates
    this.cleanups = [];
    this.liveTimerUpdater = null;
    this.tickerId = null;

    this.lastKdAnimNonce = null;
    this.lastVcnvAnsSig = '';
    this.lastVcnvQuesNonce = null;
    this.lastTtAnsSig = '';
    this.lastTtQuesNonce = null;
    this.lastVdBoardNonce = null;
    this.lastVdQuesNonce = null;
    this.lastVdAnsSig = '';
    this.lastChpNonce = null;

    this.ttMediaCtrl = null;
    this.vdMediaCtrl = null;
  }

  _clearView() {
    if (this.tickerId !== null) {
      window.clearInterval(this.tickerId);
      this.tickerId = null;
    }
    this.liveTimerUpdater = null;
    for (const fn of this.cleanups) {
      try {
        fn();
      } catch {
        // ignore
      }
    }
    this.cleanups = [];
    if (this.ttMediaCtrl) {
      this.ttMediaCtrl.destroy();
      this.ttMediaCtrl = null;
    }
    if (this.vdMediaCtrl) {
      this.vdMediaCtrl.destroy();
      this.vdMediaCtrl = null;
    }
    this.rootEl.innerHTML = '';
  }

  _triggerSlide(elements, offscreenClasses, centerClass = 'kd-slide-center') {
    for (let i = 0; i < elements.length; i += 1) {
      const el = elements[i];
      const offCls = offscreenClasses[i];
      if (!el) continue;
      el.classList.remove(centerClass);
      el.classList.add(offCls);
    }
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        for (let i = 0; i < elements.length; i += 1) {
          const el = elements[i];
          const offCls = offscreenClasses[i];
          if (!el) continue;
          el.classList.remove(offCls);
          el.classList.add(centerClass);
        }
      });
    });
  }

  _startTickerIfNeeded(running) {
    if (running && this.tickerId === null && this.liveTimerUpdater) {
      this.tickerId = window.setInterval(() => {
        this.liveTimerUpdater?.();
      }, 50);
    } else if (!running && this.tickerId !== null) {
      window.clearInterval(this.tickerId);
      this.tickerId = null;
    }
    this.liveTimerUpdater?.();
  }

  update(nextState) {
    this.state = nextState;
    const view = nextState.view;
    const showData = nextState.showData;
    const kd = nextState.khoiDongState ?? createEmptyKhoiDongState();
    const vcnv = nextState.vcnvState ?? createEmptyVcnvState();
    const tt = nextState.tangTocState ?? createEmptyTangTocState();
    const vd = nextState.veDichState ?? createEmptyVeDichState();
    const chp = nextState.chpState ?? createEmptyChpState();
    const mon = nextState.monitorData ?? createEmptyMonitorData();
    const slotCount = showData.hasPlayer5 ? 5 : 4;
    const playerSlots = Array.from({ length: slotCount }, (_, i) => i);

    let structuralKey = view;
    if (view === 'danh-sach-nguoi-choi') {
      structuralKey = `dsnc:${slotCount}`;
    } else if (view === 'khoi-dong') {
      structuralKey = `kd:${kd.graphicsVisible ? 1 : 0}:${slotCount}`;
    } else if (view === 'vuot-chuong-ngai-vat') {
      structuralKey = `vcnv:${vcnv.subView}:${
        vcnv.subView === 'hang-ngang'
          ? vcnv.rowsVisible
            ? 1
            : 0
          : vcnv.subView === 'cau-hoi'
            ? vcnv.questionGraphicVisible
              ? 1
              : 0
            : slotCount
      }`;
    } else if (view === 'tang-toc') {
      structuralKey = `tt:${tt.subView}:${
        tt.subView === 'cau-hoi' ? (tt.questionGraphicVisible ? 1 : 0) : slotCount
      }`;
    } else if (view === 've-dich') {
      structuralKey = `vd:${vd.subView}:${
        vd.subView === 'bang'
          ? vd.boardGraphicVisible
            ? 1
            : 0
          : vd.subView === 'cau-hoi'
            ? vd.questionGraphicVisible
              ? 1
              : 0
            : vd.subView === 'media'
              ? vd.mediaVisible
                ? 1
                : 0
              : slotCount
      }`;
    } else if (view === 'bang-diem') {
      structuralKey = `bd:${slotCount}`;
    } else if (view === 'cau-hoi-phu') {
      structuralKey = `chp:${chp.questionGraphicVisible ? 1 : 0}`;
    }

    const rebuilt = structuralKey !== this.activeKey;
    if (rebuilt) {
      this._clearView();
      this.activeKey = structuralKey;
    }

    if (view === 'trong') {
      if (rebuilt) {
        this.rootEl.innerHTML = '<div class="w-full flex-1 bg-[#0B1120]"></div>';
      }
      return;
    }

    if (view === 'danh-sach-nguoi-choi') {
      this._renderDanhSachNguoiChoi(showData, playerSlots, rebuilt);
      return;
    }

    if (view === 'khoi-dong') {
      this._renderKhoiDong(nextState, kd, mon, showData, playerSlots, rebuilt);
      return;
    }

    if (view === 'vuot-chuong-ngai-vat') {
      this._renderVcnv(nextState, vcnv, mon, showData, playerSlots, rebuilt);
      return;
    }

    if (view === 'tang-toc') {
      this._renderTangToc(nextState, tt, mon, showData, playerSlots, rebuilt);
      return;
    }

    if (view === 've-dich') {
      this._renderVeDich(nextState, vd, mon, showData, playerSlots, rebuilt);
      return;
    }

    if (view === 'bang-diem') {
      this._renderBangDiem(showData, playerSlots, rebuilt);
      return;
    }

    if (view === 'cau-hoi-phu') {
      this._renderChp(chp, showData, playerSlots, rebuilt);
      return;
    }

    if (rebuilt) {
      this.rootEl.innerHTML = `
        <div class="flex w-full flex-1 items-center justify-center bg-[#0B1120] p-6 text-slate-100">
          <div class="text-center">
            <div class="text-xs tracking-wide text-slate-500">Viewer</div>
            <h1 class="mt-2 font-display text-3xl text-slate-100">${escapeHtml(getViewLabel(view))}</h1>
          </div>
        </div>
      `;
    }
  }

  _renderDanhSachNguoiChoi(showData, playerSlots, rebuilt) {
    if (rebuilt) {
      const wrap = document.createElement('div');
      wrap.className =
        'grid w-full flex-1 grid-rows-[minmax(3.5rem,1fr)_auto_minmax(3.5rem,1fr)] justify-items-center overflow-x-hidden bg-[#0B1120] px-6 py-4 text-slate-100';
      const titleHost = document.createElement('div');
      titleHost.className = 'flex w-full max-w-2xl items-center justify-center self-center text-center';
      titleHost.dataset.role = 'match-title';

      const listHost = document.createElement('div');
      listHost.className = 'flex w-full max-w-2xl flex-col items-center justify-center gap-4 self-center';
      for (const idx of playerSlots) {
        const slot = document.createElement('div');
        slot.dataset.slotIdx = String(idx);
        slot.style.borderRadius = '0';
        slot.className =
          'viewer-player-slot flex h-[4.25rem] w-full items-center justify-center border-2 border-blue-500/80 bg-[#0F172A] px-8 shadow-lg';
        const span = document.createElement('span');
        span.className = 'truncate font-display text-2xl text-white';
        slot.appendChild(span);
        listHost.appendChild(slot);
      }
      const spacer = document.createElement('div');
      spacer.setAttribute('aria-hidden', 'true');
      wrap.append(titleHost, listHost, spacer);
      this.rootEl.appendChild(wrap);
    }

    const matchName = showData.matchName?.trim() || '';
    const titleHost = this.rootEl.querySelector('[data-role="match-title"]');
    if (titleHost) {
      titleHost.innerHTML = matchName
        ? `<h1 class="font-display text-3xl tracking-wide text-blue-400">${escapeHtml(matchName)}</h1>`
        : '';
    }

    const revealed = showData.revealedPlayers ?? [];
    for (const idx of playerSlots) {
      const slot = this.rootEl.querySelector(`[data-slot-idx="${idx}"]`);
      if (!slot) continue;
      const isRev = Boolean(revealed[idx]);
      const fromLeft = idx % 2 === 0;
      slot.setAttribute('aria-hidden', isRev ? 'false' : 'true');
      slot.classList.remove(
        'viewer-player-slot-visible',
        'viewer-player-slot-left-hidden',
        'viewer-player-slot-right-hidden',
        'pointer-events-none',
      );
      if (isRev) {
        slot.classList.add('viewer-player-slot-visible');
      } else {
        slot.classList.add(
          fromLeft ? 'viewer-player-slot-left-hidden' : 'viewer-player-slot-right-hidden',
          'pointer-events-none',
        );
      }
      const span = slot.querySelector('span');
      const pName = showData.players[idx]?.trim() || '';
      if (span && span.textContent !== pName) span.textContent = pName;
    }
  }

  _renderKhoiDong(state, kd, mon, showData, playerSlots, rebuilt) {
    if (!kd.graphicsVisible) {
      if (rebuilt) {
        this.rootEl.innerHTML = '<div class="w-full flex-1 bg-[#0B1120]"></div>';
      }
      this._startTickerIfNeeded(false);
      return;
    }

    if (rebuilt) {
      const wrap = document.createElement('div');
      wrap.className =
        'flex w-full flex-1 flex-col justify-end overflow-x-hidden bg-[#0B1120] p-6 text-slate-100';
      const grid = document.createElement('div');
      grid.className =
        'mx-auto grid w-full max-w-6xl grid-cols-1 items-stretch gap-3 md:grid-cols-[1fr_290px] lg:grid-cols-[1fr_330px]';

      const leftCol = document.createElement('div');
      leftCol.dataset.role = 'kd-left';
      leftCol.className = 'flex flex-col kd-slide-panel kd-slide-center';
      leftCol.innerHTML = `
        <div class="mb-2.5 flex h-10 items-center">
          <span data-role="kd-counter" class="border-2 border-slate-700 bg-[#0F172A] px-3 py-1 font-mono-tabular text-xs text-slate-200"></span>
        </div>
        <div data-role="kd-qbox" style="background-color:#166534;color:#FFFFFF;" class="flex min-h-[245px] flex-1 flex-col items-start justify-start border-2 border-[#22C55E] p-5 text-left shadow-xl"></div>
      `;

      const rightCol = document.createElement('div');
      rightCol.dataset.role = 'kd-right';
      rightCol.className = 'flex flex-col kd-slide-panel kd-slide-center';
      rightCol.innerHTML = `
        <div class="mb-2.5 flex h-10 items-center justify-end">
          <div data-role="kd-timer" class="flex h-10 w-[68px] shrink-0 items-center justify-center border-2 border-emerald-500 bg-[#0F172A] font-mono-tabular text-lg text-emerald-300"></div>
        </div>
        <div data-role="kd-players" class="flex flex-1 flex-col justify-between gap-2"></div>
      `;

      const playersCol = rightCol.querySelector('[data-role="kd-players"]');
      for (const idx of playerSlots) {
        const card = document.createElement('div');
        card.dataset.kdPlayer = String(idx);
        card.className = 'flex flex-1 items-center justify-between gap-3 border-2 px-4 py-2.5';
        card.innerHTML = `
          <span data-role="name" class="truncate text-left font-display text-sm md:text-base"></span>
          <span data-role="score" class="shrink-0 text-right font-mono-tabular text-lg md:text-xl"></span>
        `;
        playersCol.appendChild(card);
      }

      grid.append(leftCol, rightCol);
      wrap.appendChild(grid);
      this.rootEl.appendChild(wrap);

      const qBox = leftCol.querySelector('[data-role="kd-qbox"]');
      const fitCtrl = attachAutoFitQuestionText(qBox, { maxPx: 52 });
      this._kdFitCtrl = fitCtrl;
      this.cleanups.push(() => {
        fitCtrl.destroy();
        this._kdFitCtrl = null;
      });
    }

    const nextNonce = kd.animationNonce ?? 0;
    if (this.lastKdAnimNonce !== null && nextNonce !== this.lastKdAnimNonce) {
      const leftCol = this.rootEl.querySelector('[data-role="kd-left"]');
      const rightCol = this.rootEl.querySelector('[data-role="kd-right"]');
      this._triggerSlide(
        [leftCol, rightCol],
        ['kd-slide-left-offscreen', 'kd-slide-right-offscreen'],
        'kd-slide-center',
      );
    }
    this.lastKdAnimNonce = nextNonce;

    const questions = getKhoiDongQuestions(showData.questionBank, kd);
    const total = Math.min(KHOI_DONG_MAX_QUESTIONS, questions.length);
    const currentQ = questions[kd.questionIndex];
    const activePlayerIdx = Math.min(playerSlots.length - 1, Math.max(0, kd.activePlayerIndex));
    const fastestBuzz = [...mon.buzzes.round1].sort(
      (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
    )[0];
    const fastestIdx = fastestBuzz?.playerIndex ?? null;

    const counterEl = this.rootEl.querySelector('[data-role="kd-counter"]');
    if (counterEl) {
      counterEl.textContent = `CÂU ${total > 0 ? kd.questionIndex + 1 : 0} / ${total}`;
    }

    if (this._kdFitCtrl) {
      const visible = kd.questionVisible ?? true;
      if (!visible) {
        this._kdFitCtrl.update('', 'w-full text-left font-display text-white');
      } else if (currentQ) {
        this._kdFitCtrl.update(currentQ.question, 'w-full text-left font-display text-white');
      } else {
        this._kdFitCtrl.update('Chưa có câu hỏi cho lượt này', 'w-full text-left font-display text-emerald-100');
      }
    }

    const timerEl = this.rootEl.querySelector('[data-role="kd-timer"]');
    if (timerEl) {
      timerEl.style.display = kd.turnType === 'individual' ? 'flex' : 'none';
      this.liveTimerUpdater = () => {
        const ms = computeLiveCountdownMs(kd.timerRunning, kd.timerRemainingMs, state.khoiDongSyncedAtPerf);
        timerEl.textContent = String(Math.ceil(ms / 1000));
      };
      this._startTickerIfNeeded(kd.timerRunning);
    }

    for (const idx of playerSlots) {
      const card = this.rootEl.querySelector(`[data-kd-player="${idx}"]`);
      if (!card) continue;
      const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
      const pScore = Number(showData.scores[idx] ?? 0);
      const isHi =
        (kd.turnType === 'individual' && idx === activePlayerIdx) ||
        (kd.turnType === 'common' && idx === fastestIdx);
      card.style.backgroundColor = isHi ? '#F472B6' : '#1E40AF';
      card.style.color = isHi ? '#000000' : '#FFFFFF';
      card.style.borderColor = isHi ? '#FFFFFF' : 'rgba(96, 165, 250, 0.7)';
      const nameEl = card.querySelector('[data-role="name"]');
      const scoreEl = card.querySelector('[data-role="score"]');
      if (nameEl && nameEl.textContent !== pName) nameEl.textContent = pName;
      if (scoreEl && scoreEl.textContent !== String(pScore)) scoreEl.textContent = String(pScore);
    }
  }

  _updateVcnvBuzzRow(mon, showData) {
    const host = this.rootEl.querySelector('[data-role="vcnv-buzz-row"]');
    if (!host) return;
    const sortedBuzzes = [...(mon.buzzes?.round2 ?? [])].sort(
      (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
    );
    if (sortedBuzzes.length === 0) {
      host.style.display = 'none';
      if (host.dataset.buzzHtml !== '') {
        host.dataset.buzzHtml = '';
        host.innerHTML = '';
      }
      return;
    }
    host.style.display = 'flex';
    const nextHtml = sortedBuzzes
      .map((entry, rankIdx) => {
        const pName =
          showData.players[entry.playerIndex]?.trim() ||
          entry.playerName ||
          `Player ${entry.playerIndex + 1}`;
        return `
          <div style="background-color:#F472B6;color:#000000;" class="flex h-11 min-w-0 flex-1 max-w-[240px] items-center justify-center gap-1.5 border-2 border-white px-3 text-center shadow-lg">
            <span class="shrink-0 font-mono-tabular text-xs opacity-80">${rankIdx + 1}.</span>
            <span class="truncate font-display text-sm sm:text-base">${escapeHtml(pName)}</span>
          </div>
        `;
      })
      .join('');
    if (host.dataset.buzzHtml !== nextHtml) {
      host.dataset.buzzHtml = nextHtml;
      host.innerHTML = nextHtml;
    }
  }

  _renderVcnv(state, vcnv, mon, showData, playerSlots, rebuilt) {
    const vcnvItems = showData.questionBank?.vuotChuongNgaiVat ?? [];

    if (vcnv.subView === 'hang-ngang') {
      if (!vcnv.rowsVisible) {
        if (rebuilt) this.rootEl.innerHTML = '<div class="w-full flex-1 bg-[#0B1120]"></div>';
        return;
      }
      const skyBlueText = getContrastTextForColors(['#38BDF8']);
      const blueText = getContrastTextForColors(['#1E40AF']);

      const sig = JSON.stringify({
        statuses: vcnv.rowStatuses,
        rows: vcnvItems.slice(0, VCNV_ROW_COUNT).map((it) => `${it?.charCount ?? 0}|${it?.answer ?? ''}`),
      });
      if (!rebuilt && sig === this._lastVcnvRowsSig) {
        this._updateVcnvBuzzRow(mon, showData);
        return;
      }
      this._lastVcnvRowsSig = sig;
      this.cleanups.push(() => {
        this._lastVcnvRowsSig = '';
      });

      const rowsHtml = Array.from({ length: VCNV_ROW_COUNT }, (_, rowIdx) => {
        const item = vcnvItems[rowIdx];
        const answerChars = (item?.answer ?? '').replace(/\s+/g, '').split('');
        const circleCount = item ? (item.charCount > 0 ? item.charCount : answerChars.length) : 0;
        const status = vcnv.rowStatuses[rowIdx] ?? 'unselected';

        let circleBg = '#FFFFFF';
        let circleText = '#000000';
        let circleBorder = '#94A3B8';
        if (status === 'selected') {
          circleBg = '#1E40AF';
          circleText = blueText;
          circleBorder = '#93C5FD';
        } else if (status === 'correct') {
          circleBg = '#38BDF8';
          circleText = skyBlueText;
          circleBorder = '#0284C7';
        } else if (status === 'wrong') {
          circleBg = '#000000';
          circleText = '#FFFFFF';
          circleBorder = '#475569';
        }

        const circlesHtml =
          circleCount > 0
            ? Array.from({ length: circleCount }, (_, cIdx) => {
                const letter = status === 'correct' ? (answerChars[cIdx] ?? '').toUpperCase() : '';
                return `<div data-vcnv-circle="true" style="background-color:${circleBg};color:${circleText};border-color:${circleBorder};" class="flex h-10 w-10 items-center justify-center border-2 font-display text-lg uppercase shadow-sm">${escapeHtml(letter)}</div>`;
              }).join('')
            : `<span class="text-xs text-slate-500">Chưa có dữ liệu hàng ngang ${rowIdx + 1}</span>`;

        return `
          <div class="grid w-full grid-cols-[2.75rem_1fr_2.75rem] items-center gap-4 py-0.5">
            <div aria-hidden="true" class="h-10 w-11 shrink-0"></div>
            <div class="flex flex-wrap items-center justify-center gap-2">${circlesHtml}</div>
            <div class="flex h-10 w-11 shrink-0 items-center justify-center bg-[#0F172A] font-mono-tabular text-base text-slate-100">${rowIdx + 1}</div>
          </div>
        `;
      }).join('');

      this.rootEl.innerHTML = `
        <div class="flex w-full flex-1 flex-col items-center justify-center overflow-x-hidden bg-[#0B1120] px-8 py-6 text-slate-100">
          <div class="flex w-full flex-col justify-center gap-3">${rowsHtml}</div>
          <div data-role="vcnv-buzz-row" class="mx-auto mt-5 hidden w-full max-w-6xl flex-nowrap items-center justify-start gap-3"></div>
        </div>
      `;
      this._updateVcnvBuzzRow(mon, showData);
      return;
    }

    if (vcnv.subView === 'cau-hoi') {
      if (!vcnv.questionGraphicVisible) {
        if (rebuilt) this.rootEl.innerHTML = '<div class="w-full flex-1 bg-[#0B1120]"></div>';
        this._startTickerIfNeeded(false);
        return;
      }

      if (rebuilt) {
        const questionBoxBg = '#FACC15';
        const questionBoxText = getContrastTextForColors([questionBoxBg]);
        this.rootEl.innerHTML = `
          <div class="flex w-full flex-1 flex-col justify-end overflow-x-hidden bg-[#0B1120] p-6 text-slate-100">
            <div data-role="vcnv-buzz-row" class="mx-auto mb-4 hidden w-full max-w-6xl flex-nowrap items-center justify-start gap-3"></div>
            <div class="mx-auto flex w-full max-w-6xl items-center gap-5">
              <div data-role="vcnv-qbox" style="background-color:${questionBoxBg};color:${questionBoxText};" class="kd-slide-panel kd-slide-center flex min-h-[200px] flex-1 flex-col items-start justify-center border-2 border-[#FEF08A] p-6 text-left shadow-xl"></div>
              <div data-role="vcnv-timer" data-vcnv-circle="true" style="background-color:#000000;color:#FFFFFF;" class="kd-slide-panel kd-slide-center flex h-32 w-32 shrink-0 items-center justify-center border-4 border-[#FACC15] font-mono-tabular text-5xl font-black shadow-xl sm:h-36 sm:w-36"></div>
            </div>
          </div>
        `;
        const qBox = this.rootEl.querySelector('[data-role="vcnv-qbox"]');
        const fitCtrl = attachAutoFitQuestionText(qBox, { maxPx: 52 });
        this._vcnvFitCtrl = fitCtrl;
        this.cleanups.push(() => {
          fitCtrl.destroy();
          this._vcnvFitCtrl = null;
        });
      }

      const nextNonce = vcnv.questionAnimationNonce ?? 0;
      if (this.lastVcnvQuesNonce !== null && nextNonce !== this.lastVcnvQuesNonce) {
        const qBox = this.rootEl.querySelector('[data-role="vcnv-qbox"]');
        const tBox = this.rootEl.querySelector('[data-role="vcnv-timer"]');
        this._triggerSlide(
          [qBox, tBox],
          ['kd-slide-left-offscreen', 'kd-slide-right-offscreen'],
          'kd-slide-center',
        );
      }
      this.lastVcnvQuesNonce = nextNonce;

      const selectedItem =
        vcnv.selectedRowIndex !== null ? vcnvItems[vcnv.selectedRowIndex] : undefined;
      if (this._vcnvFitCtrl) {
        const text = vcnv.questionVisible && selectedItem?.question ? selectedItem.question : '';
        this._vcnvFitCtrl.update(text, 'w-full text-left font-display text-black');
      }

      const timerEl = this.rootEl.querySelector('[data-role="vcnv-timer"]');
      if (timerEl) {
        this.liveTimerUpdater = () => {
          const ms = computeLiveCountdownMs(vcnv.timerRunning, vcnv.timerRemainingMs, state.vcnvSyncedAtPerf);
          timerEl.textContent = String(Math.ceil(ms / 1000));
        };
        this._startTickerIfNeeded(vcnv.timerRunning);
      }
      this._updateVcnvBuzzRow(mon, showData);
      return;
    }

    if (vcnv.subView === 'dap-an') {
      const nameBg = '#1E40AF';
      const nameText = getContrastTextForColors([nameBg]);
      const ansBg = '#38BDF8';
      const ansText = getContrastTextForColors([ansBg]);

      if (rebuilt) {
        const wrap = document.createElement('div');
        wrap.className =
          'flex w-full flex-1 flex-col items-center justify-center overflow-x-hidden bg-[#0B1120] px-6 py-5 text-slate-100';
        const stack = document.createElement('div');
        stack.className = 'flex w-full max-w-4xl flex-col items-center justify-center gap-3.5';
        this._vcnvAnsBoxes = [];

        for (const idx of playerSlots) {
          const row = document.createElement('div');
          row.dataset.vcnvAnsRow = String(idx);
          row.className = 'vcnv-ans-slide vcnv-ans-center flex w-full flex-col items-start';

          const nameBox = document.createElement('div');
          nameBox.style.backgroundColor = nameBg;
          nameBox.style.color = nameText;
          nameBox.className =
            'flex h-9 w-1/3 items-center justify-center border-2 border-b-0 border-white/80 px-3 text-center';
          nameBox.innerHTML = `<span data-role="name" class="w-full truncate text-center font-display text-sm leading-none"></span>`;

          const ansBox = document.createElement('div');
          ansBox.style.backgroundColor = ansBg;
          ansBox.style.color = ansText;
          ansBox.className =
            'flex h-12 w-full items-center justify-center border-2 border-white/80 px-4 text-center shadow-md';

          const fit = createSingleLineFitBox('', 'justify-center text-center font-display');
          ansBox.appendChild(fit.el);
          this._vcnvAnsBoxes.push(fit);
          row.append(nameBox, ansBox);
          stack.appendChild(row);
        }
        const buzzRow = document.createElement('div');
        buzzRow.dataset.role = 'vcnv-buzz-row';
        buzzRow.className =
          'mx-auto mt-4 hidden w-full max-w-4xl flex-nowrap items-center justify-start gap-3';
        wrap.append(stack, buzzRow);
        this.rootEl.appendChild(wrap);
        this.cleanups.push(() => {
          for (const b of this._vcnvAnsBoxes ?? []) b.destroy();
          this._vcnvAnsBoxes = [];
        });
      }

      const animSig = `${vcnv.answersAnimationNonce ?? 0}`;
      if (rebuilt || (this.lastVcnvAnsSig !== '' && this.lastVcnvAnsSig !== animSig)) {
        const els = [];
        const cls = [];
        for (const idx of playerSlots) {
          els.push(this.rootEl.querySelector(`[data-vcnv-ans-row="${idx}"]`));
          cls.push(idx % 2 === 0 ? 'vcnv-ans-left-offscreen' : 'vcnv-ans-right-offscreen');
        }
        this._triggerSlide(els, cls, 'vcnv-ans-center');
      }
      this.lastVcnvAnsSig = animSig;

      playerSlots.forEach((idx, pos) => {
        const row = this.rootEl.querySelector(`[data-vcnv-ans-row="${idx}"]`);
        if (!row) return;
        const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
        const ansEntry = mon.answers.round2.find((a) => a.playerIndex === idx);
        const val = ansEntry ? ansEntry.answer.toUpperCase() : '';
        const nameEl = row.querySelector('[data-role="name"]');
        if (nameEl && nameEl.textContent !== pName) nameEl.textContent = pName;
        this._vcnvAnsBoxes?.[pos]?.update(val);
      });
      this._updateVcnvBuzzRow(mon, showData);
      return;
    }

    // Sub-view Hình ảnh
    const obstacleImage =
      showData.questionBank?.vcnvImageLink?.trim() || vcnvItems[0]?.imageLink?.trim() || '';

    if (rebuilt) {
      this.rootEl.innerHTML = `
        <div class="flex w-full flex-1 flex-col items-center justify-center overflow-hidden bg-[#0B1120] p-6 text-slate-100">
          <div style="max-width:min(56rem,calc((100vh - 9.5rem) * 16 / 9));" class="relative aspect-video w-full overflow-hidden border-2 border-[#FDE047] bg-[#0F172A] shadow-2xl">
            <div data-role="vcnv-img-host" class="absolute inset-0 h-full w-full"></div>
            <svg data-role="vcnv-svg" viewBox="0 0 160 90" preserveAspectRatio="none" class="absolute inset-0 h-full w-full"></svg>
            <div data-role="vcnv-nums" class="pointer-events-none absolute inset-0"></div>
          </div>
          <div data-role="vcnv-buzz-row" style="max-width:min(56rem,calc((100vh - 9.5rem) * 16 / 9));" class="mx-auto mt-4 hidden w-full flex-nowrap items-center justify-start gap-3"></div>
        </div>
      `;
    }

    const imgHost = this.rootEl.querySelector('[data-role="vcnv-img-host"]');
    if (imgHost) {
      syncDriveImageElement(
        imgHost,
        obstacleImage,
        'Hình ảnh Vượt chướng ngại vật',
        'absolute inset-0 h-full w-full bg-black object-fill',
        'Chưa có link ảnh chướng ngại vật',
      );
    }

    const piecesSig = JSON.stringify({
      rev: vcnv.revealedPieces,
      nums: vcnv.pieces.slice(0, VCNV_ROW_COUNT).map((p) => p.pieceNumber),
    });
    if (rebuilt || piecesSig !== this._lastVcnvPiecesSig) {
      this._lastVcnvPiecesSig = piecesSig;
      const svg = this.rootEl.querySelector('[data-role="vcnv-svg"]');
      const nums = this.rootEl.querySelector('[data-role="vcnv-nums"]');
      if (svg && nums) {
        let pathsHtml = '';
        let numsHtml = '';
        for (const shape of vcnv.pieces.slice(0, VCNV_ROW_COUNT)) {
          const pieceIdx = Math.max(0, Math.min(VCNV_ROW_COUNT - 1, shape.pieceNumber - 1));
          const isRev = Boolean(vcnv.revealedPieces[pieceIdx]);
          if (isRev) continue;
          pathsHtml += `<path d="${escapeHtml(shape.path)}" fill="#1E40AF" stroke="#FFFFFF" stroke-opacity="0.9" stroke-width="2.5" vector-effect="non-scaling-stroke" />`;
          numsHtml += `
            <div style="left:${shape.cx}%;top:${shape.cy}%;transform:translate(-50%,-50%);color:#FFFFFF;text-shadow:0 3px 10px rgba(0,0,0,0.75);" class="absolute font-display text-5xl font-black leading-none sm:text-6xl lg:text-7xl">${shape.pieceNumber}</div>
          `;
        }
        svg.innerHTML = pathsHtml;
        nums.innerHTML = numsHtml;
      }
    }
    this._updateVcnvBuzzRow(mon, showData);
  }

  _renderTangToc(state, tt, mon, showData, playerSlots, rebuilt) {
    const ttItems = showData.questionBank?.tangToc ?? [];
    const currentTtItem = ttItems[tt.questionIndex];

    if (tt.subView === 'cau-hoi') {
      if (!tt.questionGraphicVisible) {
        if (rebuilt) this.rootEl.innerHTML = '<div class="w-full flex-1 bg-[#0B1120]"></div>';
        this._startTickerIfNeeded(false);
        return;
      }

      const boxBg = '#6B21A8';
      const boxText = '#FFFFFF';
      if (rebuilt) {
        this.rootEl.innerHTML = `
          <div class="flex w-full flex-1 flex-col items-center justify-center overflow-x-hidden bg-[#0B1120] p-6 text-white">
            <div style="max-height:780px;" class="mx-auto grid w-full max-w-6xl flex-1 grid-cols-[1fr_auto] grid-rows-[minmax(0,1fr)_minmax(0,2.5fr)] gap-x-[15px] gap-y-3">
              <div data-role="tt-qbox" style="background-color:${boxBg};color:${boxText};" class="kd-slide-panel kd-slide-center flex h-full min-h-0 flex-col items-start justify-center border-2 border-[#C084FC] px-6 py-3 text-left shadow-xl"></div>
              <div data-role="tt-timer" data-vcnv-circle="true" style="background-color:${boxBg};color:${boxText};" class="kd-slide-panel kd-slide-center flex h-28 w-28 shrink-0 items-center justify-center self-center justify-self-center rounded-full border-2 border-[#C084FC] font-mono-tabular text-5xl font-black shadow-xl sm:h-32 sm:w-32 sm:text-6xl lg:h-36 lg:w-36"></div>
              <div data-role="tt-mbox" style="background-color:${boxBg};color:${boxText};" class="kd-slide-panel kd-slide-center flex h-full min-h-0 w-full items-center justify-center overflow-hidden border-2 border-[#C084FC] p-3 shadow-xl"></div>
              <div aria-hidden="true"></div>
            </div>
          </div>
        `;
        const qBox = this.rootEl.querySelector('[data-role="tt-qbox"]');
        const mBox = this.rootEl.querySelector('[data-role="tt-mbox"]');
        const fitCtrl = attachAutoFitQuestionText(qBox, { maxPx: 28, minPx: 8 });
        this._ttFitCtrl = fitCtrl;
        this.ttMediaCtrl = new MediaViewController(mBox, {
          emptyLabel: 'Không có media',
          muted: !this.isPrimaryViewer,
        });
        this.cleanups.push(() => {
          fitCtrl.destroy();
          this._ttFitCtrl = null;
        });
      }

      const nextNonce = tt.questionAnimationNonce ?? 0;
      if (this.lastTtQuesNonce !== null && nextNonce !== this.lastTtQuesNonce) {
        const qBox = this.rootEl.querySelector('[data-role="tt-qbox"]');
        const mBox = this.rootEl.querySelector('[data-role="tt-mbox"]');
        const tBox = this.rootEl.querySelector('[data-role="tt-timer"]');
        this._triggerSlide(
          [qBox, mBox, tBox],
          ['kd-slide-left-offscreen', 'kd-slide-left-offscreen', 'kd-slide-right-offscreen'],
          'kd-slide-center',
        );
      }
      this.lastTtQuesNonce = nextNonce;

      if (this._ttFitCtrl) {
        const text = tt.questionVisible && currentTtItem?.question ? currentTtItem.question : '';
        this._ttFitCtrl.update(text, 'w-full text-left font-display text-white');
      }

      this.ttMediaCtrl?.update({
        src: currentTtItem?.mediaLink ?? '',
        visible: Boolean(tt.questionVisible && tt.mediaVisible),
        playNonce: tt.mediaPlayNonce,
        muted: !this.isPrimaryViewer,
      });

      const timerEl = this.rootEl.querySelector('[data-role="tt-timer"]');
      if (timerEl) {
        this.liveTimerUpdater = () => {
          const ms = computeLiveCountdownMs(tt.timerRunning, tt.timerRemainingMs, state.tangTocSyncedAtPerf);
          timerEl.textContent = String(Math.ceil(ms / 1000));
        };
        this._startTickerIfNeeded(tt.timerRunning);
      }
      return;
    }

    // Sub-view Đáp án Tăng tốc
    const nameBg = '#581C87';
    const timeBg = '#4C1D95';
    const ansBg = '#7E22CE';

    if (rebuilt) {
      const wrap = document.createElement('div');
      wrap.className =
        'flex w-full flex-1 flex-col items-center justify-center overflow-x-hidden bg-[#0B1120] px-6 py-5 text-white';
      const stack = document.createElement('div');
      stack.className = 'flex w-full max-w-4xl flex-col items-center justify-center gap-3.5';
      this._ttAnsBoxes = [];

      for (let pos = 0; pos < playerSlots.length; pos += 1) {
        const row = document.createElement('div');
        row.dataset.ttAnsPos = String(pos);
        row.className = 'vcnv-ans-slide vcnv-ans-center flex w-full flex-col items-start';

        row.innerHTML = `
          <div class="flex w-full items-stretch justify-between">
            <div style="background-color:${nameBg};color:#FFFFFF;" class="flex h-9 w-1/3 items-center justify-center border-2 border-b-0 border-[#C084FC] px-3 text-center">
              <span data-role="name" class="w-full truncate text-center font-display text-sm leading-none"></span>
            </div>
            <div data-role="time" style="background-color:${timeBg};color:#FFFFFF;" class="flex h-9 w-24 shrink-0 items-center justify-center border-2 border-b-0 border-[#C084FC] font-mono-tabular text-sm leading-none"></div>
          </div>
          <div data-role="ans-box" style="background-color:${ansBg};color:#FFFFFF;" class="flex h-12 w-full items-center justify-center border-2 border-[#C084FC] px-4 text-center shadow-md"></div>
        `;
        const fit = createSingleLineFitBox('', 'justify-center text-center font-display text-white');
        row.querySelector('[data-role="ans-box"]').appendChild(fit.el);
        this._ttAnsBoxes.push(fit);
        stack.appendChild(row);
      }
      wrap.appendChild(stack);
      this.rootEl.appendChild(wrap);
      this.cleanups.push(() => {
        for (const b of this._ttAnsBoxes ?? []) b.destroy();
        this._ttAnsBoxes = [];
      });
    }

    const animSig = `${tt.answersAnimationNonce ?? 0}`;
    if (rebuilt || (this.lastTtAnsSig !== '' && this.lastTtAnsSig !== animSig)) {
      const els = [];
      const cls = [];
      for (let pos = 0; pos < playerSlots.length; pos += 1) {
        els.push(this.rootEl.querySelector(`[data-tt-ans-pos="${pos}"]`));
        cls.push(pos % 2 === 0 ? 'vcnv-ans-left-offscreen' : 'vcnv-ans-right-offscreen');
      }
      this._triggerSlide(els, cls, 'vcnv-ans-center');
    }
    this.lastTtAnsSig = animSig;

    const sortedRows = playerSlots
      .map((idx) => ({
        idx,
        entry: mon.answers.round3.find((a) => a.playerIndex === idx),
      }))
      .sort((a, b) => {
        if (a.entry && b.entry) {
          return a.entry.timeMs - b.entry.timeMs || a.entry.timestamp - b.entry.timestamp;
        }
        if (a.entry && !b.entry) return -1;
        if (!a.entry && b.entry) return 1;
        return a.idx - b.idx;
      });

    sortedRows.forEach(({ idx, entry }, pos) => {
      const row = this.rootEl.querySelector(`[data-tt-ans-pos="${pos}"]`);
      if (!row) return;
      const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
      const nameEl = row.querySelector('[data-role="name"]');
      const timeEl = row.querySelector('[data-role="time"]');
      if (nameEl && nameEl.textContent !== pName) nameEl.textContent = pName;
      if (timeEl) {
        if (entry) {
          timeEl.style.display = 'flex';
          timeEl.textContent = (entry.timeMs / 1000).toFixed(2);
        } else {
          timeEl.style.display = 'none';
        }
      }
      this._ttAnsBoxes?.[pos]?.update(entry ? entry.answer.toUpperCase() : '');
    });
  }

  _renderVeDich(state, vd, mon, showData, playerSlots, rebuilt) {
    const vdItems = showData.questionBank?.veDich ?? [];
    const currentVdItem = vd.questionIndex >= 0 ? vdItems[vd.questionIndex] : undefined;
    const activePlayerIdx = Math.min(playerSlots.length - 1, Math.max(0, vd.selectedPlayerIndex));
    const activePlayerName = showData.players[activePlayerIdx]?.trim() || `Player ${activePlayerIdx + 1}`;
    const activePlayerScore = Number(showData.scores[activePlayerIdx] ?? 0);

    if (vd.subView === 'bang') {
      if (!vd.boardGraphicVisible) {
        if (rebuilt) this.rootEl.innerHTML = '<div class="w-full flex-1 bg-[#0B1120]"></div>';
        this._startTickerIfNeeded(false);
        return;
      }

      if (rebuilt) {
        const wrap = document.createElement('div');
        wrap.className =
          'flex w-full flex-1 flex-col items-center justify-center overflow-x-hidden bg-[#0B1120] p-6 text-white';
        const grid = document.createElement('div');
        grid.dataset.role = 'vd-board-grid';
        grid.className = 'kd-slide-panel kd-slide-center grid w-full max-w-5xl grid-cols-6 gap-2.5';
        wrap.appendChild(grid);
        this.rootEl.appendChild(wrap);
      }

      const nextNonce = vd.boardAnimationNonce ?? 0;
      if (this.lastVdBoardNonce !== null && nextNonce !== this.lastVdBoardNonce) {
        const grid = this.rootEl.querySelector('[data-role="vd-board-grid"]');
        this._triggerSlide([grid], ['kd-slide-left-offscreen'], 'kd-slide-center');
      }
      this.lastVdBoardNonce = nextNonce;

      const boardSig = JSON.stringify({
        rev: vd.revealedBoardCells,
        q: vd.questionIndex,
        items: vdItems.slice(0, VE_DICH_BOARD_CELL_COUNT).map((it) => `${it?.points ?? ''}|${it?.category ?? ''}`),
      });
      if (rebuilt || boardSig !== this._lastVdBoardSig) {
        this._lastVdBoardSig = boardSig;
        const grid = this.rootEl.querySelector('[data-role="vd-board-grid"]');
        if (grid) {
          grid.innerHTML = Array.from({ length: VE_DICH_BOARD_CELL_COUNT }, (_, idx) => {
            const item = vdItems[idx];
            const isRev = Boolean(vd.revealedBoardCells?.[idx]);
            const isCurrent = vd.questionIndex === idx;
            const ptTheme = getVeDichPointTheme(item?.points ?? '');
            if (!isRev) {
              return `
                <div style="background-color:#1E293B;color:#FFFFFF;" class="flex h-20 flex-col items-center justify-center border-2 px-2 text-center shadow-lg sm:h-24 ${isCurrent ? 'border-[#FDE047]' : 'border-[#F87171]'}">
                  <span class="font-mono-tabular text-2xl font-black sm:text-3xl">${idx + 1}</span>
                </div>
              `;
            }
            return `
              <div style="background-color:${ptTheme.bg};border-color:${isCurrent ? '#FFFFFF' : ptTheme.border};color:${ptTheme.text};" class="flex h-20 flex-col items-center justify-center border-2 px-2 py-1.5 text-center shadow-lg sm:h-24">
                <span class="font-mono-tabular text-sm font-black leading-tight sm:text-base">${escapeHtml(item?.points ? `${item.points} điểm` : '—')}</span>
                <span class="mt-1 line-clamp-2 w-full break-words font-display text-xs leading-tight sm:text-sm">${escapeHtml(item?.category || '—')}</span>
              </div>
            `;
          }).join('');
        }
      }
      return;
    }

    if (vd.subView === 'cau-hoi') {
      if (!vd.questionGraphicVisible) {
        if (rebuilt) this.rootEl.innerHTML = '<div class="w-full flex-1 bg-[#0B1120]"></div>';
        this._startTickerIfNeeded(false);
        return;
      }

      if (rebuilt) {
        this.rootEl.innerHTML = `
          <div class="flex w-full flex-1 items-stretch justify-between gap-5 overflow-x-hidden bg-[#0B1120] py-6 pl-6 pr-0 text-white">
            <div data-role="vd-left" class="kd-slide-panel kd-slide-center flex min-w-0 flex-1 flex-col justify-end">
              <div class="flex w-full items-stretch gap-2">
                <div data-role="vd-main-player" class="flex h-11 min-w-0 flex-1 items-center justify-center border-2 border-b-0 px-4 text-center">
                  <span class="truncate font-display text-base font-bold"></span>
                </div>
                <div data-role="vd-points" class="flex h-11 min-w-[140px] shrink-0 items-center justify-center border-2 border-b-0 px-4 text-center">
                  <span class="font-mono-tabular text-base font-black"></span>
                </div>
              </div>
              <div data-role="vd-qbox" style="background-color:#991B1B;color:#FFFFFF;" class="flex min-h-[235px] w-full flex-col items-center justify-center gap-3 border-2 border-[#F87171] px-7 py-5 text-center shadow-2xl"></div>
            </div>
            <div data-role="vd-right" class="kd-slide-panel kd-slide-center flex w-52 shrink-0 flex-col items-end justify-between gap-4 sm:w-60">
              <div data-role="vd-others" class="my-auto flex w-full flex-col items-end gap-2"></div>
              <div class="flex w-full flex-col items-center justify-end gap-3 pr-6">
                <div data-role="vd-timer" style="background-color:#7F1D1D;color:#FFFFFF;" class="flex h-16 w-28 items-center justify-center border-2 border-[#F87171] font-mono-tabular text-4xl font-black shadow-xl sm:w-32"></div>
                <div data-role="vd-score" data-vcnv-circle="true" style="background-color:#991B1B;color:#FFFFFF;" class="flex h-28 w-28 items-center justify-center rounded-full border-2 border-[#F87171] font-mono-tabular text-4xl font-black shadow-xl sm:h-32 sm:w-32 sm:text-5xl"></div>
              </div>
            </div>
          </div>
        `;
        const qBox = this.rootEl.querySelector('[data-role="vd-qbox"]');
        const fitCtrl = attachAutoFitQuestionText(qBox, { maxPx: 26, minPx: 8 });
        this._vdFitCtrl = fitCtrl;
        this.cleanups.push(() => {
          fitCtrl.destroy();
          this._vdFitCtrl = null;
        });
      }

      const nextNonce = vd.questionAnimationNonce ?? 0;
      if (this.lastVdQuesNonce !== null && nextNonce !== this.lastVdQuesNonce) {
        const lCol = this.rootEl.querySelector('[data-role="vd-left"]');
        const rCol = this.rootEl.querySelector('[data-role="vd-right"]');
        this._triggerSlide(
          [lCol, rCol],
          ['kd-slide-left-offscreen', 'kd-slide-right-offscreen'],
          'kd-slide-center',
        );
      }
      this.lastVdQuesNonce = nextNonce;

      const starActive = Boolean(vd.starSelected);
      const mainBg = starActive ? '#FACC15' : '#334155';
      const mainBorder = starActive ? '#FEF08A' : '#94A3B8';
      const mainText = getContrastTextForColors([mainBg]);
      const mainEl = this.rootEl.querySelector('[data-role="vd-main-player"]');
      if (mainEl) {
        mainEl.style.backgroundColor = mainBg;
        mainEl.style.borderColor = mainBorder;
        mainEl.style.color = mainText;
        const s = mainEl.querySelector('span');
        if (s && s.textContent !== activePlayerName) s.textContent = activePlayerName;
      }

      const ptsEl = this.rootEl.querySelector('[data-role="vd-points"]');
      if (ptsEl) {
        ptsEl.style.backgroundColor = vd.mode === 'phong-thu' ? '#1E40AF' : '#991B1B';
        ptsEl.style.borderColor = vd.mode === 'phong-thu' ? '#60A5FA' : '#F87171';
        ptsEl.style.color = '#FFFFFF';
        const s = ptsEl.querySelector('span');
        const txt = currentVdItem?.points ? `${currentVdItem.points} ĐIỂM` : '—';
        if (s && s.textContent !== txt) s.textContent = txt;
      }

      if (this._vdFitCtrl) {
        const text = vd.questionVisible && currentVdItem?.question ? currentVdItem.question : '';
        this._vdFitCtrl.update(text, 'w-full font-display text-white');
      }

      const vdWinnerBuzz = [...mon.buzzes.round4].sort(
        (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
      )[0];
      const othersEl = this.rootEl.querySelector('[data-role="vd-others"]');
      if (othersEl) {
        const otherPlayers = playerSlots.filter((idx) => idx !== activePlayerIdx);
        othersEl.innerHTML = otherPlayers
          .map((idx) => {
            const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
            const pScore = Number(showData.scores[idx] ?? 0);
            const isWin = vdWinnerBuzz !== undefined && vdWinnerBuzz.playerIndex === idx;
            const bg = isWin ? '#6B21A8' : '#334155';
            const border = isWin ? '#C084FC' : '#94A3B8';
            const text = getContrastTextForColors([bg]);
            return `
              <div style="background-color:${bg};border-color:${border};color:${text};" class="flex min-h-[48px] w-full items-center justify-center border-2 border-r-0 px-3.5 py-1.5 text-center shadow-lg">
                <span class="w-full truncate font-display text-sm sm:text-base">${escapeHtml(`${pName}(${pScore})`)}</span>
              </div>
            `;
          })
          .join('');
      }

      const scoreEl = this.rootEl.querySelector('[data-role="vd-score"]');
      if (scoreEl && scoreEl.textContent !== String(activePlayerScore)) {
        scoreEl.textContent = String(activePlayerScore);
      }

      const timerEl = this.rootEl.querySelector('[data-role="vd-timer"]');
      if (timerEl) {
        this.liveTimerUpdater = () => {
          const ms = computeLiveCountdownMs(vd.timerRunning, vd.timerRemainingMs, state.veDichSyncedAtPerf);
          timerEl.textContent = String(Math.ceil(ms / 1000));
        };
        this._startTickerIfNeeded(vd.timerRunning);
      }
      return;
    }

    if (vd.subView === 'media') {
      if (!vd.mediaVisible) {
        if (rebuilt) this.rootEl.innerHTML = '<div class="w-full flex-1 bg-[#0B1120]"></div>';
        return;
      }
      if (rebuilt) {
        this.rootEl.innerHTML = `
          <div class="flex w-full flex-1 flex-col items-center justify-center overflow-hidden bg-[#0B1120] p-6 text-white">
            <div data-role="vd-mbox" class="flex h-[78vh] w-full max-w-6xl items-center justify-center overflow-hidden border-2 border-[#F87171] bg-[#450A0A]/40 p-3 shadow-2xl"></div>
          </div>
        `;
        const mBox = this.rootEl.querySelector('[data-role="vd-mbox"]');
        this.vdMediaCtrl = new MediaViewController(mBox, {
          emptyLabel: 'Không có media',
          muted: !this.isPrimaryViewer,
        });
      }
      this.vdMediaCtrl?.update({
        src: currentVdItem?.mediaLink ?? '',
        visible: vd.mediaVisible,
        playNonce: vd.mediaPlayNonce,
        playing: vd.mediaPlaying,
        positionMs: vd.mediaPositionMs,
        syncedAtPerf: state.veDichSyncedAtPerf,
        muted: !this.isPrimaryViewer,
      });
      return;
    }

    // Sub-view Đáp án Về đích
    if (rebuilt) {
      const wrap = document.createElement('div');
      wrap.className =
        'flex w-full flex-1 flex-col items-center justify-center overflow-x-hidden bg-[#0B1120] px-6 py-5 text-white';
      const stack = document.createElement('div');
      stack.className = 'flex w-full max-w-4xl flex-col items-center justify-center gap-3.5';
      this._vdAnsBoxes = [];

      for (const idx of playerSlots) {
        const row = document.createElement('div');
        row.dataset.vdAnsRow = String(idx);
        row.className = 'vcnv-ans-slide vcnv-ans-center flex w-full flex-col items-start';
        row.innerHTML = `
          <div style="background-color:#7F1D1D;color:#FFFFFF;" class="flex h-9 w-1/3 items-center justify-center border-2 border-b-0 border-[#F87171] px-3 text-center">
            <span data-role="name" class="w-full truncate text-center font-display text-sm leading-none"></span>
          </div>
          <div data-role="ans-box" style="background-color:#991B1B;color:#FFFFFF;" class="flex h-12 w-full items-center justify-center border-2 border-[#F87171] px-4 text-center shadow-md"></div>
        `;
        const fit = createSingleLineFitBox('', 'justify-center text-center font-display text-white');
        row.querySelector('[data-role="ans-box"]').appendChild(fit.el);
        this._vdAnsBoxes.push(fit);
        stack.appendChild(row);
      }
      wrap.appendChild(stack);
      this.rootEl.appendChild(wrap);
      this.cleanups.push(() => {
        for (const b of this._vdAnsBoxes ?? []) b.destroy();
        this._vdAnsBoxes = [];
      });
    }

    const animSig = `${vd.answersAnimationNonce ?? 0}`;
    if (rebuilt || (this.lastVdAnsSig !== '' && this.lastVdAnsSig !== animSig)) {
      const els = [];
      const cls = [];
      for (const idx of playerSlots) {
        els.push(this.rootEl.querySelector(`[data-vd-ans-row="${idx}"]`));
        cls.push(idx % 2 === 0 ? 'vcnv-ans-left-offscreen' : 'vcnv-ans-right-offscreen');
      }
      this._triggerSlide(els, cls, 'vcnv-ans-center');
    }
    this.lastVdAnsSig = animSig;

    playerSlots.forEach((idx, pos) => {
      const row = this.rootEl.querySelector(`[data-vd-ans-row="${idx}"]`);
      if (!row) return;
      const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
      const entry = mon.answers.round4.find((a) => a.playerIndex === idx);
      const nameEl = row.querySelector('[data-role="name"]');
      if (nameEl && nameEl.textContent !== pName) nameEl.textContent = pName;
      this._vdAnsBoxes?.[pos]?.update(entry ? entry.answer.toUpperCase() : '');
    });
  }

  _renderBangDiem(showData, playerSlots, rebuilt) {
    if (rebuilt) {
      const wrap = document.createElement('div');
      wrap.className =
        'flex w-full flex-1 flex-col items-center justify-center overflow-x-hidden bg-[#0B1120] px-6 py-8 text-white';
      const grid = document.createElement('div');
      grid.className = `grid w-full max-w-6xl gap-4 ${playerSlots.length === 5 ? 'grid-cols-5' : 'grid-cols-4'}`;
      this._bdNameBoxes = [];

      for (const idx of playerSlots) {
        const col = document.createElement('div');
        col.dataset.bdSlot = String(idx);
        col.style.borderRadius = '0';
        col.className = 'flex flex-col shadow-2xl';
        col.innerHTML = `
          <div data-role="name-box" style="background-color:#1E3A8A;color:#FFFFFF;border-radius:0;" class="flex h-16 items-center justify-center border-2 border-b-0 border-[#93C5FD] px-3 text-center"></div>
          <div style="background-color:#38BDF8;color:#000000;border-radius:0;" class="flex h-32 items-center justify-center border-2 border-[#93C5FD] px-3 text-center">
            <span data-role="score" class="font-mono-tabular text-4xl font-black leading-none sm:text-5xl"></span>
          </div>
        `;
        const fit = createSingleLineFitBox('', 'justify-center text-center font-display text-white');
        col.querySelector('[data-role="name-box"]').appendChild(fit.el);
        this._bdNameBoxes.push(fit);
        grid.appendChild(col);
      }
      wrap.appendChild(grid);
      this.rootEl.appendChild(wrap);
      this.cleanups.push(() => {
        for (const b of this._bdNameBoxes ?? []) b.destroy();
        this._bdNameBoxes = [];
      });
    }

    playerSlots.forEach((idx, pos) => {
      const col = this.rootEl.querySelector(`[data-bd-slot="${idx}"]`);
      if (!col) return;
      const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
      const pScore = Number(showData.scores[idx] ?? 0);
      this._bdNameBoxes?.[pos]?.update(pName);
      const scoreEl = col.querySelector('[data-role="score"]');
      if (scoreEl && scoreEl.textContent !== String(pScore)) {
        scoreEl.textContent = String(pScore);
      }
    });
  }

  _renderChp(chp, showData, playerSlots, rebuilt) {
    if (!chp.questionGraphicVisible) {
      if (rebuilt) this.rootEl.innerHTML = '<div class="w-full flex-1 bg-[#0B1120]"></div>';
      return;
    }

    if (rebuilt) {
      this.rootEl.innerHTML = `
        <div class="flex w-full flex-1 flex-col justify-end overflow-x-hidden bg-[#0B1120] p-6 text-slate-100">
          <div class="mx-auto grid w-full max-w-6xl grid-cols-1 items-end gap-3 md:grid-cols-[1fr_290px] lg:grid-cols-[1fr_330px]">
            <div data-role="chp-left" class="kd-slide-panel kd-slide-center flex flex-col">
              <div data-role="chp-qbox" style="background-color:#1E40AF;color:#FFFFFF;" class="flex h-[244px] w-full flex-col items-start justify-start border-2 border-[#60A5FA] p-5 text-left shadow-xl"></div>
            </div>
            <div data-role="chp-right" class="kd-slide-panel kd-slide-center flex flex-col justify-end">
              <div data-role="chp-players" class="flex w-full flex-col justify-end gap-2"></div>
            </div>
          </div>
        </div>
      `;
      const qBox = this.rootEl.querySelector('[data-role="chp-qbox"]');
      const fitCtrl = attachAutoFitQuestionText(qBox, { maxPx: 52 });
      this._chpFitCtrl = fitCtrl;
      this.cleanups.push(() => {
        fitCtrl.destroy();
        this._chpFitCtrl = null;
      });
    }

    const nextNonce = chp.questionAnimationNonce ?? 0;
    if (this.lastChpNonce !== null && nextNonce !== this.lastChpNonce) {
      const lCol = this.rootEl.querySelector('[data-role="chp-left"]');
      const rCol = this.rootEl.querySelector('[data-role="chp-right"]');
      this._triggerSlide(
        [lCol, rCol],
        ['kd-slide-left-offscreen', 'kd-slide-right-offscreen'],
        'kd-slide-center',
      );
    }
    this.lastChpNonce = nextNonce;

    const chpItems = showData.questionBank?.chp ?? [];
    const currentChpItem = chpItems[chp.questionIndex];
    if (this._chpFitCtrl) {
      if (!chp.questionVisible) {
        this._chpFitCtrl.update('', 'w-full text-left font-display text-white');
      } else if (currentChpItem?.question) {
        this._chpFitCtrl.update(currentChpItem.question, 'w-full text-left font-display text-white');
      } else {
        this._chpFitCtrl.update('Chưa có câu hỏi phụ', 'w-full text-left font-display text-blue-100');
      }
    }

    const visibleSlots = playerSlots.filter((idx) => chp.visiblePlayers?.[idx] ?? true);
    const playersHost = this.rootEl.querySelector('[data-role="chp-players"]');
    if (playersHost) {
      playersHost.innerHTML = visibleSlots
        .map((idx) => {
          const pName = showData.players[idx]?.trim() || `Player ${idx + 1}`;
          const pScore = Number(showData.scores[idx] ?? 0);
          const isHi = chp.activeBuzzPlayerIndex === idx;
          return `
            <div style="${isHi ? 'background-color:#F472B6;color:#000000;' : 'background-color:#1E40AF;color:#FFFFFF;'}" class="flex h-[55px] w-full shrink-0 items-center justify-between gap-3 border-2 px-4 ${isHi ? 'border-white' : 'border-blue-400/70'}">
              <span class="truncate text-left font-display text-sm md:text-base">${escapeHtml(pName)}</span>
              <span class="shrink-0 text-right font-mono-tabular text-lg md:text-xl">${pScore}</span>
            </div>
          `;
        })
        .join('');
    }
  }

  destroy() {
    this._clearView();
  }
}
