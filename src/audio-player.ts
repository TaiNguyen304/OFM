import type { AudioCommandPayload } from './shared/views';

const seenPlaybackIds = new Set<string>();
const seenOrder: string[] = [];
const MAX_SEEN_IDS = 150;

interface ActiveBgmState {
  audio: HTMLAudioElement;
  src: string;
  startSec: number;
  endSec: number | null;
  loop: boolean;
  isLoopSeeking: boolean;
  endTimer: number | null;
  cleanup: () => void;
}

let activeBgm: ActiveBgmState | null = null;
const activeSfx = new Set<HTMLAudioElement>();
let pendingCommand: { command: AudioCommandPayload; queuedAt: number } | null =
  null;
const pendingSfxCommands: Array<{
  command: AudioCommandPayload;
  queuedAt: number;
}> = [];
let unlockAttached = false;
let audioCtx: AudioContext | null = null;

function rememberPlaybackId(playbackId: string): boolean {
  if (!playbackId) return true;
  if (seenPlaybackIds.has(playbackId)) return false;
  seenPlaybackIds.add(playbackId);
  seenOrder.push(playbackId);
  if (seenOrder.length > MAX_SEEN_IDS) {
    const oldest = seenOrder.shift();
    if (oldest) seenPlaybackIds.delete(oldest);
  }
  return true;
}

function encodeMediaUrl(rawSrc: string): string {
  const parts = rawSrc.split('/').filter((segment) => segment.length > 0);
  return './' + parts.map((segment) => encodeURIComponent(segment)).join('/');
}

function clearBgmTimer(state: ActiveBgmState): void {
  if (state.endTimer !== null) {
    window.clearTimeout(state.endTimer);
    state.endTimer = null;
  }
}

function handleSegmentBoundary(state: ActiveBgmState): void {
  if (activeBgm !== state) return;
  clearBgmTimer(state);
  if (state.loop) {
    state.isLoopSeeking = true;
    try {
      state.audio.currentTime = state.startSec;
    } catch {
      state.isLoopSeeking = false;
    }
    if (state.audio.paused) {
      void state.audio.play().catch(() => {});
    }
    return;
  }
  stopBgm();
}

function armBgmEndTimer(state: ActiveBgmState): void {
  clearBgmTimer(state);
  if (state.endSec === null || state.isLoopSeeking) return;
  const remainingSec = state.endSec - state.audio.currentTime;
  if (remainingSec <= 0.02) {
    handleSegmentBoundary(state);
    return;
  }
  state.endTimer = window.setTimeout(() => {
    handleSegmentBoundary(state);
  }, Math.max(0, Math.round(remainingSec * 1000)));
}

function stopBgm(): void {
  if (!activeBgm) return;
  const current = activeBgm;
  activeBgm = null;
  clearBgmTimer(current);
  current.cleanup();
  try {
    current.audio.pause();
    current.audio.currentTime = 0;
  } catch {
    // Ignore audio stop errors
  }
}

function stopAllSfx(): void {
  for (const el of activeSfx) {
    try {
      el.pause();
      el.currentTime = 0;
    } catch {
      // Ignore audio stop errors
    }
  }
  activeSfx.clear();
}

function attemptUnlock(): void {
  if (typeof window === 'undefined') return;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (Ctx) {
      try {
        audioCtx = new Ctx();
      } catch {
        // Ignore AudioContext creation failure
      }
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }

  const now = Date.now();
  if (pendingCommand && now - pendingCommand.queuedAt < 30000) {
    const next = pendingCommand;
    pendingCommand = null;
    executeAudioCommand(next.command, false);
  }
  if (pendingSfxCommands.length > 0) {
    const queued = pendingSfxCommands.splice(0, pendingSfxCommands.length);
    for (const item of queued) {
      if (now - item.queuedAt < 30000) {
        executeAudioCommand(item.command, false);
      }
    }
  }
}

export function initAudioUnlock(): void {
  if (typeof window === 'undefined' || unlockAttached) return;
  unlockAttached = true;

  const handler = () => {
    attemptUnlock();
  };

  window.addEventListener('pointerdown', handler, {
    capture: true,
    passive: true,
  });
  window.addEventListener('keydown', handler, {
    capture: true,
    passive: true,
  });
  window.addEventListener('touchstart', handler, {
    capture: true,
    passive: true,
  });
}

function startBgm(
  src: string,
  commandForRetry: AudioCommandPayload,
  queueOnBlock: boolean,
  startSec = 0,
  endSec: number | null = null,
  loop = false,
): void {
  if (typeof Audio === 'undefined') return;
  initAudioUnlock();
  stopBgm();

  const audio = new Audio(encodeMediaUrl(src));
  audio.preload = 'auto';

  const safeStartSec = Number.isFinite(startSec) && startSec > 0 ? startSec : 0;
  const safeEndSec =
    endSec !== null && Number.isFinite(endSec) && endSec > safeStartSec
      ? endSec
      : null;

  const state: ActiveBgmState = {
    audio,
    src,
    startSec: safeStartSec,
    endSec: safeEndSec,
    loop,
    isLoopSeeking: false,
    endTimer: null,
    cleanup: () => {},
  };
  activeBgm = state;

  let seekRequested = false;
  let seekCompleted = safeStartSec === 0;

  if (safeStartSec > 0) {
    audio.muted = true;
  }

  const applyInitialSeek = () => {
    if (safeStartSec <= 0 || seekRequested) return;
    seekRequested = true;
    try {
      audio.currentTime = safeStartSec;
    } catch {
      seekCompleted = true;
      audio.muted = false;
    }
  };

  const onLoadedMetadata = () => {
    applyInitialSeek();
  };

  const onSeeked = () => {
    if (activeBgm !== state) return;
    seekCompleted = true;
    state.isLoopSeeking = false;
    audio.muted = false;
    if (!audio.paused && state.endSec !== null) {
      armBgmEndTimer(state);
    }
  };

  const onPlaying = () => {
    if (activeBgm !== state) return;
    if (seekCompleted) {
      audio.muted = false;
      if (state.endSec !== null) {
        armBgmEndTimer(state);
      }
    }
  };

  const onTimeUpdate = () => {
    if (
      activeBgm !== state ||
      state.endSec === null ||
      state.isLoopSeeking ||
      !seekCompleted
    ) {
      return;
    }
    if (audio.currentTime >= state.endSec) {
      handleSegmentBoundary(state);
    }
  };

  const onEnded = () => {
    if (activeBgm !== state) return;
    if (state.loop) {
      clearBgmTimer(state);
      state.isLoopSeeking = true;
      try {
        audio.currentTime = state.startSec;
      } catch {
        state.isLoopSeeking = false;
      }
      void audio.play().catch(() => {});
      return;
    }
    clearBgmTimer(state);
    state.cleanup();
    activeBgm = null;
  };

  state.cleanup = () => {
    audio.removeEventListener('loadedmetadata', onLoadedMetadata);
    audio.removeEventListener('seeked', onSeeked);
    audio.removeEventListener('playing', onPlaying);
    audio.removeEventListener('timeupdate', onTimeUpdate);
    audio.removeEventListener('ended', onEnded);
  };

  audio.addEventListener('loadedmetadata', onLoadedMetadata);
  audio.addEventListener('seeked', onSeeked);
  audio.addEventListener('playing', onPlaying);
  audio.addEventListener('timeupdate', onTimeUpdate);
  audio.addEventListener('ended', onEnded);

  if (safeStartSec > 0 && audio.readyState >= 1) {
    applyInitialSeek();
  }

  const playPromise = audio.play();
  if (playPromise && typeof playPromise.catch === 'function') {
    playPromise.catch((err: unknown) => {
      if (
        queueOnBlock &&
        err instanceof DOMException &&
        err.name === 'NotAllowedError'
      ) {
        pendingCommand = { command: commandForRetry, queuedAt: Date.now() };
      }
    });
  }
}

function startSfx(
  src: string,
  commandForRetry: AudioCommandPayload,
  queueOnBlock: boolean,
): void {
  if (typeof Audio === 'undefined') return;
  initAudioUnlock();

  const audio = new Audio(encodeMediaUrl(src));
  audio.preload = 'auto';
  activeSfx.add(audio);

  const removeSelf = () => {
    activeSfx.delete(audio);
    audio.removeEventListener('ended', removeSelf);
    audio.removeEventListener('error', removeSelf);
  };

  audio.addEventListener('ended', removeSelf);
  audio.addEventListener('error', removeSelf);

  const playPromise = audio.play();
  if (playPromise && typeof playPromise.catch === 'function') {
    playPromise.catch((err: unknown) => {
      activeSfx.delete(audio);
      if (
        queueOnBlock &&
        err instanceof DOMException &&
        err.name === 'NotAllowedError'
      ) {
        if (pendingSfxCommands.length >= 16) {
          pendingSfxCommands.shift();
        }
        pendingSfxCommands.push({
          command: commandForRetry,
          queuedAt: Date.now(),
        });
      }
    });
  }
}

function executeAudioCommand(
  command: AudioCommandPayload,
  queueOnBlock: boolean,
): void {
  if (command.action === 'stop-all') {
    pendingCommand = null;
    pendingSfxCommands.length = 0;
    stopBgm();
    stopAllSfx();
    return;
  }

  if (command.action === 'pause-bgm') {
    pendingCommand = null;
    if (!activeBgm) return;
    clearBgmTimer(activeBgm);
    try {
      activeBgm.audio.pause();
    } catch {
      // Ignore pause errors
    }
    return;
  }

  if (command.action === 'resume-bgm') {
    pendingCommand = null;
    if (activeBgm) {
      activeBgm.audio.muted = false;
      const playPromise = activeBgm.audio.play();
      if (activeBgm.endSec !== null) {
        armBgmEndTimer(activeBgm);
      }
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err: unknown) => {
          if (
            queueOnBlock &&
            err instanceof DOMException &&
            err.name === 'NotAllowedError'
          ) {
            pendingCommand = { command, queuedAt: Date.now() };
          }
        });
      }
      return;
    }

    if (command.fallbackSrc) {
      startBgm(
        command.fallbackSrc,
        command,
        queueOnBlock,
        command.fallbackStartSec ?? 0,
        null,
        false,
      );
    }
    return;
  }

  if (command.action === 'play') {
    if (command.channel === 'sfx') {
      startSfx(command.src, command, queueOnBlock);
    } else {
      pendingCommand = null;
      startBgm(
        command.src,
        command,
        queueOnBlock,
        command.startSec ?? 0,
        command.endSec ?? null,
        Boolean(command.loop),
      );
    }
  }
}

export function handleAudioCommand(command: AudioCommandPayload): void {
  if (!rememberPlaybackId(command.playbackId)) return;
  executeAudioCommand(command, true);
}

export function playAudioTrack(src: string, playbackId: string): void {
  if (!src) return;
  handleAudioCommand({
    action: 'play',
    src,
    channel: 'bgm',
    playbackId,
  });
}
