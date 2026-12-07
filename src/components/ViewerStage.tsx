import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useCountdownMs } from '../hooks/useCountdownMs';
import AutoFitQuestionText from './AutoFitQuestionText';
import TangTocMediaView from './TangTocMediaView';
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
  getContrastTextForColors,
  getKhoiDongQuestions,
  getVeDichPointTheme,
  getViewLabel,
} from '../shared/views';
import type {
  ChpState,
  KhoiDongState,
  MonitorData,
  ShowData,
  TangTocState,
  VcnvState,
  VeDichState,
  ViewId,
} from '../shared/views';

interface ViewerStageProps {
  view: ViewId;
  showData: ShowData;
  khoiDongState?: KhoiDongState;
  khoiDongSyncedAtPerf?: number;
  vcnvState?: VcnvState;
  vcnvSyncedAtPerf?: number;
  tangTocState?: TangTocState;
  tangTocSyncedAtPerf?: number;
  veDichState?: VeDichState;
  veDichSyncedAtPerf?: number;
  chpState?: ChpState;
  chpSyncedAtPerf?: number;
  monitorData?: MonitorData;
  isPrimaryViewer?: boolean;
}

const SINGLE_LINE_SIZES = [22, 20, 18, 16, 15, 14, 13, 12, 11, 10, 9];

function AutoFitSingleLineText({
  text,
  className = '',
}: {
  text: string;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [fontSize, setFontSize] = useState<number>(SINGLE_LINE_SIZES[0]);

  useLayoutEffect(() => {
    const container = containerRef.current;
    const span = textRef.current;
    if (!container || !span) return;

    const fit = () => {
      const availW = container.clientWidth;
      if (availW <= 0) return;
      for (const size of SINGLE_LINE_SIZES) {
        span.style.fontSize = `${size}px`;
        if (span.scrollWidth <= availW) {
          setFontSize(size);
          return;
        }
      }
      setFontSize(SINGLE_LINE_SIZES[SINGLE_LINE_SIZES.length - 1]);
    };

    fit();
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : null;
    observer?.observe(container);
    return () => observer?.disconnect();
  }, [text]);

  return (
    <div
      ref={containerRef}
      className={`flex w-full items-center overflow-hidden ${className}`}
    >
      <span
        ref={textRef}
        style={{ fontSize: `${fontSize}px`, lineHeight: 1.25 }}
        className="whitespace-nowrap"
      >
        {text}
      </span>
    </div>
  );
}

export default function ViewerStage({
  view,
  showData,
  khoiDongState,
  khoiDongSyncedAtPerf,
  vcnvState,
  vcnvSyncedAtPerf,
  tangTocState,
  tangTocSyncedAtPerf,
  veDichState,
  veDichSyncedAtPerf,
  chpState,
  monitorData,
  isPrimaryViewer = false,
}: ViewerStageProps) {
  const kd = khoiDongState ?? createEmptyKhoiDongState();
  const vcnv = vcnvState ?? createEmptyVcnvState();
  const tt = tangTocState ?? createEmptyTangTocState();
  const vd = veDichState ?? createEmptyVeDichState();
  const chp = chpState ?? createEmptyChpState();
  const mon = monitorData ?? createEmptyMonitorData();
  const displayMs = useCountdownMs(
    kd.timerRunning,
    kd.timerRemainingMs,
    khoiDongSyncedAtPerf ?? performance.now(),
  );
  const vcnvDisplayMs = useCountdownMs(
    vcnv.timerRunning,
    vcnv.timerRemainingMs,
    vcnvSyncedAtPerf ?? performance.now(),
  );
  const ttDisplayMs = useCountdownMs(
    tt.timerRunning,
    tt.timerRemainingMs,
    tangTocSyncedAtPerf ?? performance.now(),
  );
  const vdDisplayMs = useCountdownMs(
    vd.timerRunning,
    vd.timerRemainingMs,
    veDichSyncedAtPerf ?? performance.now(),
  );

  const [kdSlidePhase, setKdSlidePhase] = useState<'idle' | 'offscreen' | 'entering'>('idle');
  const lastAnimationNonceRef = useRef<number>(kd.animationNonce ?? 0);

  useEffect(() => {
    const nextNonce = kd.animationNonce ?? 0;
    if (nextNonce === lastAnimationNonceRef.current) return;
    lastAnimationNonceRef.current = nextNonce;
    if (!kd.graphicsVisible) return;

    setKdSlidePhase('offscreen');
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setKdSlidePhase('entering');
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [kd.animationNonce, kd.graphicsVisible]);

  const [vcnvAnsPhase, setVcnvAnsPhase] = useState<'offscreen' | 'entering'>('entering');
  const lastVcnvAnsNonceRef = useRef<number>(vcnv.answersAnimationNonce ?? 0);
  const lastVcnvSubViewRef = useRef<string>(vcnv.subView);

  useEffect(() => {
    const enteringDapAn =
      view === 'vuot-chuong-ngai-vat' && vcnv.subView === 'dap-an';
    const subViewChanged = lastVcnvSubViewRef.current !== vcnv.subView;
    const nonceChanged =
      lastVcnvAnsNonceRef.current !== (vcnv.answersAnimationNonce ?? 0);

    lastVcnvSubViewRef.current = vcnv.subView;
    lastVcnvAnsNonceRef.current = vcnv.answersAnimationNonce ?? 0;

    if (!enteringDapAn) return;
    if (!subViewChanged && !nonceChanged) return;

    setVcnvAnsPhase('offscreen');
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setVcnvAnsPhase('entering');
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [view, vcnv.subView, vcnv.answersAnimationNonce]);

  const [vcnvQuesPhase, setVcnvQuesPhase] = useState<'idle' | 'offscreen' | 'entering'>('idle');
  const lastVcnvQuesNonceRef = useRef<number>(vcnv.questionAnimationNonce ?? 0);

  useEffect(() => {
    const nextNonce = vcnv.questionAnimationNonce ?? 0;
    if (nextNonce === lastVcnvQuesNonceRef.current) return;
    lastVcnvQuesNonceRef.current = nextNonce;
    if (!vcnv.questionGraphicVisible) return;

    setVcnvQuesPhase('offscreen');
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setVcnvQuesPhase('entering');
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [vcnv.questionAnimationNonce, vcnv.questionGraphicVisible]);

  const [ttAnsPhase, setTtAnsPhase] = useState<'offscreen' | 'entering'>('entering');
  const lastTtAnsNonceRef = useRef<number>(tt.answersAnimationNonce ?? 0);
  const lastTtSubViewRef = useRef<string>(tt.subView);

  useEffect(() => {
    const enteringDapAn = view === 'tang-toc' && tt.subView === 'dap-an';
    const subViewChanged = lastTtSubViewRef.current !== tt.subView;
    const nonceChanged =
      lastTtAnsNonceRef.current !== (tt.answersAnimationNonce ?? 0);

    lastTtSubViewRef.current = tt.subView;
    lastTtAnsNonceRef.current = tt.answersAnimationNonce ?? 0;

    if (!enteringDapAn) return;
    if (!subViewChanged && !nonceChanged) return;

    setTtAnsPhase('offscreen');
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setTtAnsPhase('entering');
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [view, tt.subView, tt.answersAnimationNonce]);

  const [ttQuesPhase, setTtQuesPhase] = useState<'idle' | 'offscreen' | 'entering'>('idle');
  const lastTtQuesNonceRef = useRef<number>(tt.questionAnimationNonce ?? 0);

  useEffect(() => {
    const nextNonce = tt.questionAnimationNonce ?? 0;
    if (nextNonce === lastTtQuesNonceRef.current) return;
    lastTtQuesNonceRef.current = nextNonce;
    if (!tt.questionGraphicVisible) return;

    setTtQuesPhase('offscreen');
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setTtQuesPhase('entering');
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [tt.questionAnimationNonce, tt.questionGraphicVisible]);

  const [vdBoardPhase, setVdBoardPhase] = useState<'idle' | 'offscreen' | 'entering'>('idle');
  const lastVdBoardNonceRef = useRef<number>(vd.boardAnimationNonce ?? 0);

  useEffect(() => {
    const nextNonce = vd.boardAnimationNonce ?? 0;
    if (nextNonce === lastVdBoardNonceRef.current) return;
    lastVdBoardNonceRef.current = nextNonce;
    if (!vd.boardGraphicVisible) return;

    setVdBoardPhase('offscreen');
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setVdBoardPhase('entering');
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [vd.boardAnimationNonce, vd.boardGraphicVisible]);

  const [vdQuesPhase, setVdQuesPhase] = useState<'idle' | 'offscreen' | 'entering'>('idle');
  const lastVdQuesNonceRef = useRef<number>(vd.questionAnimationNonce ?? 0);

  useEffect(() => {
    const nextNonce = vd.questionAnimationNonce ?? 0;
    if (nextNonce === lastVdQuesNonceRef.current) return;
    lastVdQuesNonceRef.current = nextNonce;
    if (!vd.questionGraphicVisible) return;

    setVdQuesPhase('offscreen');
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setVdQuesPhase('entering');
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [vd.questionAnimationNonce, vd.questionGraphicVisible]);

  const [vdAnsPhase, setVdAnsPhase] = useState<'offscreen' | 'entering'>('entering');
  const lastVdAnsNonceRef = useRef<number>(vd.answersAnimationNonce ?? 0);
  const lastVdSubViewRef = useRef<string>(vd.subView);

  useEffect(() => {
    const enteringDapAn = view === 've-dich' && vd.subView === 'dap-an';
    const subViewChanged = lastVdSubViewRef.current !== vd.subView;
    const nonceChanged =
      lastVdAnsNonceRef.current !== (vd.answersAnimationNonce ?? 0);

    lastVdSubViewRef.current = vd.subView;
    lastVdAnsNonceRef.current = vd.answersAnimationNonce ?? 0;

    if (!enteringDapAn) return;
    if (!subViewChanged && !nonceChanged) return;

    setVdAnsPhase('offscreen');
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setVdAnsPhase('entering');
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [view, vd.subView, vd.answersAnimationNonce]);

  const [chpSlidePhase, setChpSlidePhase] = useState<'idle' | 'offscreen' | 'entering'>('idle');
  const lastChpNonceRef = useRef<number>(chp.questionAnimationNonce ?? 0);

  useEffect(() => {
    const nextNonce = chp.questionAnimationNonce ?? 0;
    if (nextNonce === lastChpNonceRef.current) return;
    lastChpNonceRef.current = nextNonce;
    if (!chp.questionGraphicVisible) return;

    setChpSlidePhase('offscreen');
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        setChpSlidePhase('entering');
      });
    });

    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [chp.questionAnimationNonce, chp.questionGraphicVisible]);

  const revealedPlayers = showData.revealedPlayers ?? [
    false,
    false,
    false,
    false,
    false,
  ];
  const matchName = showData.matchName?.trim() || '';
  const slotCount = showData.hasPlayer5 ? 5 : 4;
  const playerSlots = Array.from({ length: slotCount }, (_, i) => i);

  if (view === 'trong') {
    return <div className="w-full flex-1 bg-[#0B1120]" />;
  }

  if (view === 'danh-sach-nguoi-choi') {
    return (
      <div className="grid w-full flex-1 grid-rows-[minmax(3.5rem,1fr)_auto_minmax(3.5rem,1fr)] justify-items-center overflow-x-hidden bg-[#0B1120] px-6 py-4 text-slate-100">
        <div className="flex w-full max-w-2xl items-center justify-center self-center text-center">
          {matchName && (
            <h1 className="font-display text-3xl tracking-wide text-blue-400">
              {matchName}
            </h1>
          )}
        </div>

        <div className="flex w-full max-w-2xl flex-col items-center justify-center gap-4 self-center">
          {playerSlots.map((index) => {
            const isRevealed = Boolean(revealedPlayers[index]);
            const fromLeft = index % 2 === 0;
            const slideClass = isRevealed
              ? 'viewer-player-slot-visible'
              : fromLeft
                ? 'viewer-player-slot-left-hidden pointer-events-none'
                : 'viewer-player-slot-right-hidden pointer-events-none';
            const playerName = showData.players[index]?.trim() || '';

            return (
              <div
                key={index}
                aria-hidden={!isRevealed}
                style={{ borderRadius: 0 }}
                className={`viewer-player-slot flex h-[4.25rem] w-full items-center justify-center border-2 border-blue-500/80 bg-[#0F172A] px-8 shadow-lg ${slideClass}`}
              >
                <span className="truncate font-display text-2xl text-white">
                  {playerName}
                </span>
              </div>
            );
          })}
        </div>

        <div aria-hidden="true" />
      </div>
    );
  }

  if (view === 'khoi-dong') {
    if (!kd.graphicsVisible) {
      return <div className="w-full flex-1 bg-[#0B1120]" />;
    }

    const questions = getKhoiDongQuestions(showData.questionBank, kd);
    const totalQuestions = Math.min(KHOI_DONG_MAX_QUESTIONS, questions.length);
    const currentQuestion = questions[kd.questionIndex];
    const activePlayerIdx = Math.min(slotCount - 1, Math.max(0, kd.activePlayerIndex));

    const sortedBuzzes = [...mon.buzzes.round1].sort(
      (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
    );
    const fastestBuzz = sortedBuzzes[0];
    const fastestBuzzIdx = fastestBuzz?.playerIndex ?? null;

    const timerSec = Math.ceil(displayMs / 1000);
    const isQuestionVisible = kd.questionVisible ?? true;

    const leftSlideClass =
      kdSlidePhase === 'offscreen'
        ? 'kd-slide-panel kd-slide-left-offscreen'
        : 'kd-slide-panel kd-slide-center';
    const rightSlideClass =
      kdSlidePhase === 'offscreen'
        ? 'kd-slide-panel kd-slide-right-offscreen'
        : 'kd-slide-panel kd-slide-center';

    return (
      <div className="flex w-full flex-1 flex-col justify-end overflow-x-hidden bg-[#0B1120] p-6 text-slate-100">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-stretch gap-3 md:grid-cols-[1fr_290px] lg:grid-cols-[1fr_330px]">
          {/* Khối bên trái (trượt từ bên trái vào): CÂU X/Y + Ô câu hỏi màu xanh lá */}
          <div className={`flex flex-col ${leftSlideClass}`}>
            <div className="mb-2.5 flex h-10 items-center">
              <span className="border-2 border-slate-700 bg-[#0F172A] px-3 py-1 font-mono-tabular text-xs text-slate-200">
                CÂU {totalQuestions > 0 ? kd.questionIndex + 1 : 0} / {totalQuestions}
              </span>
            </div>

            <div
              style={{ backgroundColor: '#166534', color: '#FFFFFF' }}
              className="flex min-h-[245px] flex-1 flex-col items-start justify-start border-2 border-[#22C55E] p-5 text-left shadow-xl"
            >
              {isQuestionVisible ? (
                currentQuestion ? (
                  <AutoFitQuestionText
                    text={currentQuestion.question}
                    maxLines={6}
                    className="w-full text-left font-display text-white"
                  />
                ) : (
                  <div className="font-display text-xl text-emerald-100">
                    Chưa có câu hỏi cho lượt này
                  </div>
                )
              ) : null}
            </div>
          </div>

          {/* Khối bên phải (trượt từ bên phải vào): Ô đồng hồ 60 + Cột dọc 4 hoặc 5 ô điểm */}
          <div className={`flex flex-col ${rightSlideClass}`}>
            <div className="mb-2.5 flex h-10 items-center justify-end">
              {kd.turnType === 'individual' && (
                <div className="flex h-10 w-[68px] shrink-0 items-center justify-center border-2 border-emerald-500 bg-[#0F172A] font-mono-tabular text-lg text-emerald-300">
                  {timerSec}
                </div>
              )}
            </div>

            <div className="flex flex-1 flex-col justify-between gap-2">
              {playerSlots.map((idx) => {
                const pName =
                  showData.players[idx]?.trim() || `Player ${idx + 1}`;
                const pScore = Number(showData.scores[idx] ?? 0);
                const isHighlighted =
                  (kd.turnType === 'individual' && idx === activePlayerIdx) ||
                  (kd.turnType === 'common' && idx === fastestBuzzIdx);

                return (
                  <div
                    key={idx}
                    style={
                      isHighlighted
                        ? { backgroundColor: '#F472B6', color: '#000000' }
                        : { backgroundColor: '#1E40AF', color: '#FFFFFF' }
                    }
                    className={`flex flex-1 items-center justify-between gap-3 border-2 px-4 py-2.5 ${
                      isHighlighted ? 'border-white' : 'border-blue-400/70'
                    }`}
                  >
                    <span className="truncate text-left font-display text-sm md:text-base">
                      {pName}
                    </span>
                    <span className="shrink-0 text-right font-mono-tabular text-lg md:text-xl">
                      {pScore}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (view === 'vuot-chuong-ngai-vat') {
    const vcnvItems = showData.questionBank?.vuotChuongNgaiVat ?? [];
    const vcnvSortedBuzzes = [...(mon.buzzes.round2 ?? [])].sort(
      (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
    );
    const renderVcnvBuzzRow = (extraClassName: string, maxWidthStyle?: string) => {
      if (vcnvSortedBuzzes.length === 0) return null;
      return (
        <div
          style={maxWidthStyle ? { maxWidth: maxWidthStyle } : undefined}
          className={`mx-auto flex w-full flex-nowrap items-center justify-start gap-3 ${extraClassName}`}
        >
          {vcnvSortedBuzzes.map((entry, rankIdx) => {
            const pName =
              showData.players[entry.playerIndex]?.trim() ||
              entry.playerName ||
              `Player ${entry.playerIndex + 1}`;
            return (
              <div
                key={`${entry.playerIndex}-${entry.timestamp}`}
                style={{ backgroundColor: '#F472B6', color: '#000000' }}
                className="flex h-11 min-w-0 max-w-[240px] flex-1 items-center justify-center gap-1.5 border-2 border-white px-3 text-center shadow-lg"
              >
                <span className="shrink-0 font-mono-tabular text-xs opacity-80">
                  {rankIdx + 1}.
                </span>
                <span className="truncate font-display text-sm sm:text-base">
                  {pName}
                </span>
              </div>
            );
          })}
        </div>
      );
    };

    // 1. Sub-view Hàng ngang: 8 hàng ngang gồm các ô tròn theo số ký tự đáp án
    if (vcnv.subView === 'hang-ngang') {
      if (!vcnv.rowsVisible) {
        return <div className="w-full flex-1 bg-[#0B1120]" />;
      }

      const skyBlueText = getContrastTextForColors(['#38BDF8']);
      const blueText = getContrastTextForColors(['#1E40AF']);

      return (
        <div className="flex w-full flex-1 flex-col items-center justify-center overflow-x-hidden bg-[#0B1120] px-8 py-6 text-slate-100">
          <div className="flex w-full flex-col justify-center gap-3">
            {Array.from({ length: VCNV_ROW_COUNT }, (_, rowIdx) => {
              const item = vcnvItems[rowIdx];
              const answerChars = (item?.answer ?? '')
                .replace(/\s+/g, '')
                .split('');
              const circleCount = item
                ? item.charCount > 0
                  ? item.charCount
                  : answerChars.length
                : 0;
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

              return (
                <div
                  key={rowIdx}
                  className="grid w-full grid-cols-[2.75rem_1fr_2.75rem] items-center gap-4 py-0.5"
                >
                  <div aria-hidden="true" className="h-10 w-11 shrink-0" />

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {circleCount > 0 ? (
                      Array.from({ length: circleCount }, (_, charIdx) => {
                        const letter =
                          status === 'correct'
                            ? (answerChars[charIdx] ?? '').toUpperCase()
                            : '';
                        return (
                          <div
                            key={charIdx}
                            data-vcnv-circle="true"
                            style={{
                              backgroundColor: circleBg,
                              color: circleText,
                              borderColor: circleBorder,
                            }}
                            className="flex h-10 w-10 items-center justify-center border-2 font-display text-lg uppercase shadow-sm"
                          >
                            {letter}
                          </div>
                        );
                      })
                    ) : (
                      <span className="text-xs text-slate-500">
                        Chưa có dữ liệu hàng ngang {rowIdx + 1}
                      </span>
                    )}
                  </div>

                  <div className="flex h-10 w-11 shrink-0 items-center justify-center bg-[#0F172A] font-mono-tabular text-base text-slate-100">
                    {rowIdx + 1}
                  </div>
                </div>
              );
            })}
          </div>
          {renderVcnvBuzzRow('mt-5 max-w-6xl')}
        </div>
      );
    }

    // 2. Sub-view Câu hỏi: Graphic câu hỏi màu vàng (trái, trượt từ trái) + ô đồng hồ tròn đen chữ trắng (phải, trượt từ phải)
    if (vcnv.subView === 'cau-hoi') {
      if (!vcnv.questionGraphicVisible) {
        return <div className="w-full flex-1 bg-[#0B1120]" />;
      }

      const selectedIdx = vcnv.selectedRowIndex;
      const selectedItem =
        selectedIdx !== null ? vcnvItems[selectedIdx] : undefined;
      const timerSec = Math.ceil(vcnvDisplayMs / 1000);
      const questionBoxBg = '#FACC15';
      const questionBoxText = getContrastTextForColors([questionBoxBg]);
      const questionSlideClass =
        vcnvQuesPhase === 'offscreen'
          ? 'kd-slide-panel kd-slide-left-offscreen'
          : 'kd-slide-panel kd-slide-center';
      const timerSlideClass =
        vcnvQuesPhase === 'offscreen'
          ? 'kd-slide-panel kd-slide-right-offscreen'
          : 'kd-slide-panel kd-slide-center';

      return (
        <div className="flex w-full flex-1 flex-col justify-end overflow-x-hidden bg-[#0B1120] p-6 text-slate-100">
          {renderVcnvBuzzRow('mb-4 max-w-6xl')}
          <div className="mx-auto flex w-full max-w-6xl items-center gap-5">
            <div
              style={{ backgroundColor: questionBoxBg, color: questionBoxText }}
              className={`flex min-h-[200px] flex-1 flex-col items-start justify-center border-2 border-[#FEF08A] p-6 text-left shadow-xl ${questionSlideClass}`}
            >
              {vcnv.questionVisible && selectedItem?.question ? (
                <AutoFitQuestionText
                  text={selectedItem.question}
                  maxLines={6}
                  className="w-full text-left font-display text-black"
                />
              ) : null}
            </div>

            <div
              data-vcnv-circle="true"
              style={{ backgroundColor: '#000000', color: '#FFFFFF' }}
              className={`flex h-32 w-32 shrink-0 items-center justify-center border-4 border-[#FACC15] font-mono-tabular text-5xl font-black shadow-xl sm:h-36 sm:w-36 ${timerSlideClass}`}
            >
              {timerSec}
            </div>
          </div>
        </div>
      );
    }

    // 3. Sub-view Đáp án: 4 hoặc 5 cụm ô (tùy có Player 5 hay không), căn giữa ngang & dọc
    if (vcnv.subView === 'dap-an') {
      const nameBg = '#1E40AF';
      const nameText = getContrastTextForColors([nameBg]);
      const ansBg = '#38BDF8';
      const ansText = getContrastTextForColors([ansBg]);

      return (
        <div className="flex w-full flex-1 flex-col items-center justify-center overflow-x-hidden bg-[#0B1120] px-6 py-5 text-slate-100">
          <div className="flex w-full max-w-4xl flex-col items-center justify-center gap-3.5">
            {playerSlots.map((idx) => {
              const pName =
                showData.players[idx]?.trim() || `Player ${idx + 1}`;
              const ansEntry = mon.answers.round2.find(
                (a) => a.playerIndex === idx,
              );
              const ansTextValue = ansEntry ? ansEntry.answer.toUpperCase() : '';
              const fromLeft = idx % 2 === 0; // Player 1, 3, 5 (idx 0, 2, 4) từ trái; Player 2, 4 (idx 1, 3) từ phải
              const slideClass =
                vcnvAnsPhase === 'offscreen'
                  ? fromLeft
                    ? 'vcnv-ans-slide vcnv-ans-left-offscreen'
                    : 'vcnv-ans-slide vcnv-ans-right-offscreen'
                  : 'vcnv-ans-slide vcnv-ans-center';

              return (
                <div
                  key={idx}
                  className={`flex w-full flex-col items-start ${slideClass}`}
                >
                  {/* Ô trên: tên thí sinh (chiều dài = 1/3 ô đáp án), căn giữa ngang & dọc */}
                  <div
                    style={{ backgroundColor: nameBg, color: nameText }}
                    className="flex h-9 w-1/3 items-center justify-center border-2 border-b-0 border-white/80 px-3 text-center"
                  >
                    <span className="w-full truncate text-center font-display text-sm leading-none">
                      {pName}
                    </span>
                  </div>

                  {/* Ô dưới: đáp án (chiều dài gấp 3 lần ô tên, căn giữa ngang & dọc) */}
                  <div
                    style={{ backgroundColor: ansBg, color: ansText }}
                    className="flex h-12 w-full items-center justify-center border-2 border-white/80 px-4 text-center shadow-md"
                  >
                    <AutoFitSingleLineText
                      text={ansTextValue}
                      className="justify-center text-center font-display"
                    />
                  </div>
                </div>
              );
            })}
          </div>
          {renderVcnvBuzzRow('mt-4 max-w-4xl')}
        </div>
      );
    }

    // 4. Sub-view Hình ảnh: 1 bức ảnh (ô E2 sheet VCNV) gồm 8 miếng ghép
    const obstacleImage =
      showData.questionBank?.vcnvImageLink?.trim() ||
      vcnvItems[0]?.imageLink?.trim() ||
      '';
    const imageMaxWidth = 'min(56rem, calc((100vh - 9.5rem) * 16 / 9))';

    return (
      <div className="flex w-full flex-1 flex-col items-center justify-center overflow-hidden bg-[#0B1120] p-6 text-slate-100">
        <div
          style={{ maxWidth: imageMaxWidth }}
          className="relative aspect-video w-full overflow-hidden border-2 border-[#FDE047] bg-[#0F172A] shadow-2xl"
        >
          {obstacleImage ? (
            <img
              src={obstacleImage}
              alt="Hình ảnh Vượt chướng ngại vật"
              className="absolute inset-0 h-full w-full bg-black object-fill"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-slate-900 font-display text-lg text-slate-500">
              Chưa có link ảnh chướng ngại vật
            </div>
          )}

          {/* 8 miếng ghép jigsaw (2 hàng x 4 cột) phủ lên ảnh */}
          <svg
            viewBox="0 0 160 90"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
          >
            {vcnv.pieces.slice(0, VCNV_ROW_COUNT).map((shape, idx) => {
              const pieceIdx = Math.max(
                0,
                Math.min(VCNV_ROW_COUNT - 1, shape.pieceNumber - 1),
              );
              const isRevealed = Boolean(vcnv.revealedPieces[pieceIdx]);
              if (isRevealed) return null;
              return (
                <path
                  key={idx}
                  d={shape.path}
                  fill="#1E40AF"
                  stroke="#FFFFFF"
                  strokeOpacity={0.9}
                  strokeWidth={2.5}
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </svg>

          {/* Số thứ tự 1..8 cỡ lớn căn giữa từng miếng, ẩn hoàn toàn khi đã mở */}
          <div className="pointer-events-none absolute inset-0">
            {vcnv.pieces.slice(0, VCNV_ROW_COUNT).map((shape, idx) => {
              const pieceIdx = Math.max(
                0,
                Math.min(VCNV_ROW_COUNT - 1, shape.pieceNumber - 1),
              );
              const isRevealed = Boolean(vcnv.revealedPieces[pieceIdx]);
              if (isRevealed) return null;
              return (
                <div
                  key={idx}
                  style={{
                    left: `${shape.cx}%`,
                    top: `${shape.cy}%`,
                    transform: 'translate(-50%, -50%)',
                    color: '#FFFFFF',
                    textShadow: '0 3px 10px rgba(0, 0, 0, 0.75)',
                  }}
                  className="absolute font-display text-5xl font-black leading-none sm:text-6xl lg:text-7xl"
                >
                  {shape.pieceNumber}
                </div>
              );
            })}
          </div>
        </div>
        {renderVcnvBuzzRow('mt-4', imageMaxWidth)}
      </div>
    );
  }

  if (view === 'tang-toc') {
    const ttItems = showData.questionBank?.tangToc ?? [];
    const currentTtItem = ttItems[tt.questionIndex];

    // 1. Sub-view Câu hỏi: Trái gồm 2 ô dọc (trên: text tối đa 2 dòng; dưới: media cao gấp 2.5 lần ô trên); Phải: đồng hồ ngang ô text, cách 15px
    if (tt.subView === 'cau-hoi') {
      if (!tt.questionGraphicVisible) {
        return <div className="w-full flex-1 bg-[#0B1120]" />;
      }

      const timerSec = Math.ceil(ttDisplayMs / 1000);
      const boxBg = '#6B21A8';
      const boxText = '#FFFFFF';
      const leftSlideClass =
        ttQuesPhase === 'offscreen'
          ? 'kd-slide-panel kd-slide-left-offscreen'
          : 'kd-slide-panel kd-slide-center';
      const rightSlideClass =
        ttQuesPhase === 'offscreen'
          ? 'kd-slide-panel kd-slide-right-offscreen'
          : 'kd-slide-panel kd-slide-center';

      return (
        <div className="flex w-full flex-1 flex-col items-center justify-center overflow-x-hidden bg-[#0B1120] p-6 text-white">
          <div
            style={{ maxHeight: '780px' }}
            className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-[1fr_auto] grid-rows-[minmax(0,1fr)_minmax(0,2.5fr)] gap-x-[15px] gap-y-3"
          >
            {/* Ô trên (trái): Text câu hỏi tối đa 2 dòng */}
            <div
              style={{ backgroundColor: boxBg, color: boxText }}
              className={`flex h-full min-h-0 flex-col items-start justify-center border-2 border-[#C084FC] px-6 py-3 text-left shadow-xl ${leftSlideClass}`}
            >
              {tt.questionVisible && currentTtItem?.question ? (
                <AutoFitQuestionText
                  text={currentTtItem.question}
                  maxLines={2}
                  fontSizes={[28, 26, 24, 22, 20, 18, 16, 15, 14, 13, 12, 11, 10, 9, 8]}
                  className="w-full text-left font-display text-white"
                />
              ) : null}
            </div>

            {/* Ô đồng hồ tròn (phải), ngang với ô text câu hỏi, cách 15px */}
            <div
              data-vcnv-circle="true"
              style={{ backgroundColor: boxBg, color: boxText }}
              className={`flex h-28 w-28 shrink-0 items-center justify-center self-center justify-self-center rounded-full border-2 border-[#C084FC] font-mono-tabular text-5xl font-black shadow-xl sm:h-32 sm:w-32 sm:text-6xl lg:h-36 lg:w-36 ${rightSlideClass}`}
            >
              {timerSec}
            </div>

            {/* Ô dưới (trái): Chứa media câu hỏi, chiều cao gấp 2.5 lần ô trên */}
            <div
              style={{ backgroundColor: boxBg, color: boxText }}
              className={`flex h-full min-h-0 w-full items-center justify-center overflow-hidden border-2 border-[#C084FC] p-3 shadow-xl ${leftSlideClass}`}
            >
              <TangTocMediaView
                src={currentTtItem?.mediaLink ?? ''}
                visible={tt.questionVisible && tt.mediaVisible}
                playNonce={tt.mediaPlayNonce}
                muted={!isPrimaryViewer}
              />
            </div>

            <div aria-hidden="true" />
          </div>
        </div>
      );
    }

    // 2. Sub-view Đáp án: Animation trượt trái/phải tương tự vòng 2 (4 hoặc 5 ô thí sinh, sắp xếp theo thời gian nhanh nhất)
    const nameBg = '#581C87';
    const timeBg = '#4C1D95';
    const ansBg = '#7E22CE';
    const sortedRows = playerSlots
      .map((idx) => {
        const entry = mon.answers.round3.find((a) => a.playerIndex === idx);
        return { idx, entry };
      })
      .sort((a, b) => {
        if (a.entry && b.entry) {
          return (
            a.entry.timeMs - b.entry.timeMs ||
            a.entry.timestamp - b.entry.timestamp
          );
        }
        if (a.entry && !b.entry) return -1;
        if (!a.entry && b.entry) return 1;
        return a.idx - b.idx;
      });

    return (
      <div className="flex w-full flex-1 flex-col items-center justify-center overflow-x-hidden bg-[#0B1120] px-6 py-5 text-white">
        <div className="flex w-full max-w-4xl flex-col items-center justify-center gap-3.5">
          {sortedRows.map(({ idx, entry }, renderIdx) => {
            const pName =
              showData.players[idx]?.trim() || `Player ${idx + 1}`;
            const ansTextValue = entry ? entry.answer.toUpperCase() : '';
            const fromLeft = renderIdx % 2 === 0;
            const slideClass =
              ttAnsPhase === 'offscreen'
                ? fromLeft
                  ? 'vcnv-ans-slide vcnv-ans-left-offscreen'
                  : 'vcnv-ans-slide vcnv-ans-right-offscreen'
                : 'vcnv-ans-slide vcnv-ans-center';

            return (
              <div
                key={idx}
                className={`flex w-full flex-col items-start ${slideClass}`}
              >
                <div className="flex w-full items-stretch justify-between">
                  <div
                    style={{ backgroundColor: nameBg, color: '#FFFFFF' }}
                    className="flex h-9 w-1/3 items-center justify-center border-2 border-b-0 border-[#C084FC] px-3 text-center"
                  >
                    <span className="w-full truncate text-center font-display text-sm leading-none">
                      {pName}
                    </span>
                  </div>

                  {entry && (
                    <div
                      style={{ backgroundColor: timeBg, color: '#FFFFFF' }}
                      className="flex h-9 w-24 shrink-0 items-center justify-center border-2 border-b-0 border-[#C084FC] font-mono-tabular text-sm leading-none"
                    >
                      {(entry.timeMs / 1000).toFixed(2)}
                    </div>
                  )}
                </div>

                <div
                  style={{ backgroundColor: ansBg, color: '#FFFFFF' }}
                  className="flex h-12 w-full items-center justify-center border-2 border-[#C084FC] px-4 text-center shadow-md"
                >
                  <AutoFitSingleLineText
                    text={ansTextValue}
                    className="justify-center text-center font-display text-white"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (view === 've-dich') {
    const vdItems = showData.questionBank?.veDich ?? [];
    const currentVdItem =
      vd.questionIndex >= 0 ? vdItems[vd.questionIndex] : undefined;
    const activePlayerIdx = Math.min(
      slotCount - 1,
      Math.max(0, vd.selectedPlayerIndex),
    );
    const activePlayerName =
      showData.players[activePlayerIdx]?.trim() ||
      `Player ${activePlayerIdx + 1}`;
    const activePlayerScore = Number(showData.scores[activePlayerIdx] ?? 0);

    if (vd.subView === 'bang') {
      if (!vd.boardGraphicVisible) {
        return <div className="w-full flex-1 bg-[#0B1120]" />;
      }

      const boardSlideClass =
        vdBoardPhase === 'offscreen'
          ? 'kd-slide-panel kd-slide-left-offscreen'
          : 'kd-slide-panel kd-slide-center';

      return (
        <div className="flex w-full flex-1 flex-col items-center justify-center overflow-x-hidden bg-[#0B1120] p-6 text-white">
          <div
            className={`grid w-full max-w-5xl grid-cols-6 gap-2.5 ${boardSlideClass}`}
          >
            {Array.from({ length: VE_DICH_BOARD_CELL_COUNT }, (_, idx) => {
              const item = vdItems[idx];
              const isRevealed = Boolean(vd.revealedBoardCells?.[idx]);
              const isCurrent = vd.questionIndex === idx;
              const pointTheme = getVeDichPointTheme(item?.points ?? '');

              if (!isRevealed) {
                return (
                  <div
                    key={idx}
                    style={{ backgroundColor: '#1E293B', color: '#FFFFFF' }}
                    className={`flex h-20 flex-col items-center justify-center border-2 px-2 text-center shadow-lg sm:h-24 ${
                      isCurrent ? 'border-[#FDE047]' : 'border-[#F87171]'
                    }`}
                  >
                    <span className="font-mono-tabular text-2xl font-black sm:text-3xl">
                      {idx + 1}
                    </span>
                  </div>
                );
              }

              return (
                <div
                  key={idx}
                  style={{
                    backgroundColor: pointTheme.bg,
                    borderColor: isCurrent ? '#FFFFFF' : pointTheme.border,
                    color: pointTheme.text,
                  }}
                  className="flex h-20 flex-col items-center justify-center border-2 px-2 py-1.5 text-center shadow-lg sm:h-24"
                >
                  <span className="font-mono-tabular text-sm font-black leading-tight sm:text-base">
                    {item?.points ? `${item.points} điểm` : '—'}
                  </span>
                  <span className="mt-1 line-clamp-2 w-full break-words font-display text-xs leading-tight sm:text-sm">
                    {item?.category || '—'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if (vd.subView === 'cau-hoi') {
      if (!vd.questionGraphicVisible) {
        return <div className="w-full flex-1 bg-[#0B1120]" />;
      }

      const timerSec = Math.ceil(vdDisplayMs / 1000);
      const redBg = '#991B1B';
      const redDarkBg = '#7F1D1D';
      const grayBg = '#334155';
      const starActive = Boolean(vd.starSelected);
      const mainPlayerBg = starActive ? '#FACC15' : grayBg;
      const mainPlayerBorder = starActive ? '#FEF08A' : '#94A3B8';
      const mainPlayerText = getContrastTextForColors([mainPlayerBg]);
      const modePointsBg = vd.mode === 'phong-thu' ? '#1E40AF' : '#991B1B';
      const modePointsBorder = vd.mode === 'phong-thu' ? '#60A5FA' : '#F87171';
      const otherPlayers = playerSlots.filter((idx) => idx !== activePlayerIdx);
      const vdWinnerBuzz = [...mon.buzzes.round4].sort(
        (a, b) => a.timeMs - b.timeMs || a.timestamp - b.timestamp,
      )[0];

      const leftSlideClass =
        vdQuesPhase === 'offscreen'
          ? 'kd-slide-panel kd-slide-left-offscreen'
          : 'kd-slide-panel kd-slide-center';
      const rightSlideClass =
        vdQuesPhase === 'offscreen'
          ? 'kd-slide-panel kd-slide-right-offscreen'
          : 'kd-slide-panel kd-slide-center';

      return (
        <div className="flex w-full flex-1 items-stretch justify-between gap-5 overflow-x-hidden bg-[#0B1120] py-6 pl-6 pr-0 text-white">
          {/* Cột trái (đặt xuống dưới): 2 ô trên (tên thí sinh xám/vàng + điểm câu hỏi đỏ/xanh) + shape text câu hỏi màu đỏ */}
          <div className={`flex min-w-0 flex-1 flex-col justify-end ${leftSlideClass}`}>
            <div className="flex w-full items-stretch gap-2">
              <div
                style={{
                  backgroundColor: mainPlayerBg,
                  borderColor: mainPlayerBorder,
                  color: mainPlayerText,
                }}
                className="flex h-11 min-w-0 flex-1 items-center justify-center border-2 border-b-0 px-4 text-center"
              >
                <span className="truncate font-display text-base font-bold">
                  {activePlayerName}
                </span>
              </div>
              <div
                style={{
                  backgroundColor: modePointsBg,
                  borderColor: modePointsBorder,
                  color: '#FFFFFF',
                }}
                className="flex h-11 min-w-[140px] shrink-0 items-center justify-center border-2 border-b-0 px-4 text-center"
              >
                <span className="font-mono-tabular text-base font-black">
                  {currentVdItem?.points
                    ? `${currentVdItem.points} ĐIỂM`
                    : '—'}
                </span>
              </div>
            </div>

            <div
              style={{ backgroundColor: redBg, color: '#FFFFFF' }}
              className="flex min-h-[235px] w-full flex-col items-center justify-center gap-3 border-2 border-[#F87171] px-7 py-5 text-center shadow-2xl"
            >
              {vd.questionVisible && currentVdItem?.question ? (
                <AutoFitQuestionText
                  text={currentVdItem.question}
                  maxLines={6}
                  fontSizes={[26, 24, 22, 20, 18, 16, 15, 14, 13, 12, 11, 10, 9, 8]}
                  className="w-full font-display text-white"
                />
              ) : null}
            </div>
          </div>

          {/* Cột phải (cùng cột): Trên/giữa sát mép phải là 3 (hoặc 4) ô thí sinh còn lại; Dưới là ô đồng hồ ở trên ô điểm hình tròn */}
          <div
            className={`flex w-52 shrink-0 flex-col items-end justify-between gap-4 sm:w-60 ${rightSlideClass}`}
          >
            <div className="my-auto flex w-full flex-col items-end gap-2">
              {otherPlayers.map((idx) => {
                const pName =
                  showData.players[idx]?.trim() || `Player ${idx + 1}`;
                const pScore = Number(showData.scores[idx] ?? 0);
                const isWinner =
                  vdWinnerBuzz !== undefined && vdWinnerBuzz.playerIndex === idx;
                const cardBg = isWinner ? '#6B21A8' : '#334155';
                const cardBorder = isWinner ? '#C084FC' : '#94A3B8';
                const cardText = getContrastTextForColors([cardBg]);

                return (
                  <div
                    key={idx}
                    style={{
                      backgroundColor: cardBg,
                      borderColor: cardBorder,
                      color: cardText,
                    }}
                    className="flex min-h-[48px] w-full items-center justify-center border-2 border-r-0 px-3.5 py-1.5 text-center shadow-lg"
                  >
                    <span className="w-full truncate font-display text-sm sm:text-base">
                      {`${pName}(${pScore})`}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex w-full flex-col items-center justify-end gap-3 pr-6">
              <div
                style={{ backgroundColor: redDarkBg, color: '#FFFFFF' }}
                className="flex h-16 w-28 items-center justify-center border-2 border-[#F87171] font-mono-tabular text-4xl font-black shadow-xl sm:w-32"
              >
                {timerSec}
              </div>

              <div
                data-vcnv-circle="true"
                style={{ backgroundColor: redBg, color: '#FFFFFF' }}
                className="flex h-28 w-28 items-center justify-center rounded-full border-2 border-[#F87171] font-mono-tabular text-4xl font-black shadow-xl sm:h-32 sm:w-32 sm:text-5xl"
              >
                {activePlayerScore}
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (vd.subView === 'media') {
      if (!vd.mediaVisible) {
        return <div className="w-full flex-1 bg-[#0B1120]" />;
      }

      return (
        <div className="flex w-full flex-1 flex-col items-center justify-center overflow-hidden bg-[#0B1120] p-6 text-white">
          <div className="flex h-[78vh] w-full max-w-6xl items-center justify-center overflow-hidden border-2 border-[#F87171] bg-[#450A0A]/40 p-3 shadow-2xl">
            <TangTocMediaView
              src={currentVdItem?.mediaLink ?? ''}
              visible={vd.mediaVisible}
              playNonce={vd.mediaPlayNonce}
              playing={vd.mediaPlaying}
              positionMs={vd.mediaPositionMs}
              syncedAtPerf={veDichSyncedAtPerf}
              muted={!isPrimaryViewer}
            />
          </div>
        </div>
      );
    }

    // Sub-view Đáp án: Animation như vòng 2, graphic màu đỏ
    return (
      <div className="flex w-full flex-1 flex-col items-center justify-center overflow-x-hidden bg-[#0B1120] px-6 py-5 text-white">
        <div className="flex w-full max-w-4xl flex-col items-center justify-center gap-3.5">
          {playerSlots.map((idx) => {
            const pName =
              showData.players[idx]?.trim() || `Player ${idx + 1}`;
            const entry = mon.answers.round4.find((a) => a.playerIndex === idx);
            const ansTextValue = entry ? entry.answer.toUpperCase() : '';
            const fromLeft = idx % 2 === 0;
            const slideClass =
              vdAnsPhase === 'offscreen'
                ? fromLeft
                  ? 'vcnv-ans-slide vcnv-ans-left-offscreen'
                  : 'vcnv-ans-slide vcnv-ans-right-offscreen'
                : 'vcnv-ans-slide vcnv-ans-center';

            return (
              <div
                key={idx}
                className={`flex w-full flex-col items-start ${slideClass}`}
              >
                <div
                  style={{ backgroundColor: '#7F1D1D', color: '#FFFFFF' }}
                  className="flex h-9 w-1/3 items-center justify-center border-2 border-b-0 border-[#F87171] px-3 text-center"
                >
                  <span className="w-full truncate text-center font-display text-sm leading-none">
                    {pName}
                  </span>
                </div>
                <div
                  style={{ backgroundColor: '#991B1B', color: '#FFFFFF' }}
                  className="flex h-12 w-full items-center justify-center border-2 border-[#F87171] px-4 text-center shadow-md"
                >
                  <AutoFitSingleLineText
                    text={ansTextValue}
                    className="justify-center text-center font-display text-white"
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (view === 'bang-diem') {
    const darkBlueBg = '#1E3A8A';
    const skyBlueBg = '#38BDF8';

    return (
      <div className="flex w-full flex-1 flex-col items-center justify-center overflow-x-hidden bg-[#0B1120] px-6 py-8 text-white">
        <div
          className={`grid w-full max-w-6xl gap-4 ${
            slotCount === 5 ? 'grid-cols-5' : 'grid-cols-4'
          }`}
        >
          {playerSlots.map((idx) => {
            const pName =
              showData.players[idx]?.trim() || `Player ${idx + 1}`;
            const pScore = Number(showData.scores[idx] ?? 0);

            return (
              <div
                key={idx}
                style={{ borderRadius: 0 }}
                className="flex flex-col shadow-2xl"
              >
                <div
                  style={{
                    backgroundColor: darkBlueBg,
                    color: '#FFFFFF',
                    borderRadius: 0,
                  }}
                  className="flex h-16 items-center justify-center border-2 border-b-0 border-[#93C5FD] px-3 text-center"
                >
                  <AutoFitSingleLineText
                    text={pName}
                    className="justify-center text-center font-display text-white"
                  />
                </div>
                <div
                  style={{
                    backgroundColor: skyBlueBg,
                    color: '#000000',
                    borderRadius: 0,
                  }}
                  className="flex h-32 items-center justify-center border-2 border-[#93C5FD] px-3 text-center"
                >
                  <span className="font-mono-tabular text-4xl font-black leading-none sm:text-5xl">
                    {pScore}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (view === 'cau-hoi-phu') {
    if (!chp.questionGraphicVisible) {
      return <div className="w-full flex-1 bg-[#0B1120]" />;
    }

    const chpItems = showData.questionBank?.chp ?? [];
    const currentChpItem = chpItems[chp.questionIndex];
    const visibleSlots = playerSlots.filter(
      (idx) => chp.visiblePlayers?.[idx] ?? true,
    );

    const leftSlideClass =
      chpSlidePhase === 'offscreen'
        ? 'kd-slide-panel kd-slide-left-offscreen'
        : 'kd-slide-panel kd-slide-center';
    const rightSlideClass =
      chpSlidePhase === 'offscreen'
        ? 'kd-slide-panel kd-slide-right-offscreen'
        : 'kd-slide-panel kd-slide-center';

    return (
      <div className="flex w-full flex-1 flex-col justify-end overflow-x-hidden bg-[#0B1120] p-6 text-slate-100">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-end gap-3 md:grid-cols-[1fr_290px] lg:grid-cols-[1fr_330px]">
          {/* Khối bên trái: Graphic giống Khởi động nhưng không có Câu x/x, nền xanh dương */}
          <div className={`flex flex-col ${leftSlideClass}`}>
            <div
              style={{ backgroundColor: '#1E40AF', color: '#FFFFFF' }}
              className="flex h-[244px] w-full flex-col items-start justify-start border-2 border-[#60A5FA] p-5 text-left shadow-xl"
            >
              {chp.questionVisible ? (
                currentChpItem?.question ? (
                  <AutoFitQuestionText
                    text={currentChpItem.question}
                    maxLines={6}
                    className="w-full text-left font-display text-white"
                  />
                ) : (
                  <div className="font-display text-xl text-blue-100">
                    Chưa có câu hỏi phụ
                  </div>
                )
              ) : null}
            </div>
          </div>

          {/* Khối bên phải: Kích thước ô từng Player cố định (w-full 290/330px, h-[55px]), ẩn Player không đổi kích thước các ô còn lại */}
          <div className={`flex flex-col justify-end ${rightSlideClass}`}>
            <div className="flex w-full flex-col justify-end gap-2">
              {visibleSlots.map((idx) => {
                const pName =
                  showData.players[idx]?.trim() || `Player ${idx + 1}`;
                const pScore = Number(showData.scores[idx] ?? 0);
                const isHighlighted = chp.activeBuzzPlayerIndex === idx;

                return (
                  <div
                    key={idx}
                    style={
                      isHighlighted
                        ? { backgroundColor: '#F472B6', color: '#000000' }
                        : { backgroundColor: '#1E40AF', color: '#FFFFFF' }
                    }
                    className={`flex h-[55px] w-full shrink-0 items-center justify-between gap-3 border-2 px-4 ${
                      isHighlighted ? 'border-white' : 'border-blue-400/70'
                    }`}
                  >
                    <span className="truncate text-left font-display text-sm md:text-base">
                      {pName}
                    </span>
                    <span className="shrink-0 text-right font-mono-tabular text-lg md:text-xl">
                      {pScore}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-1 items-center justify-center bg-[#0B1120] p-6 text-slate-100">
      <div className="text-center">
        <div className="text-xs tracking-wide text-slate-500">Viewer</div>
        <h1 className="mt-2 font-display text-3xl text-slate-100">
          {getViewLabel(view)}
        </h1>
      </div>
    </div>
  );
}
