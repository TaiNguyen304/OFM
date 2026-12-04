const recentPlaybackIds = new Set();
const playbackIdQueue = [];
const MAX_TRACKED_IDS = 150;

let activeBgm = null;
const activeSfxSet = new Set();

let pendingBgmCommand = null;
let pendingSfxCommands = [];
let unlockListenersAttached = false;
let audioCtx = null;

function markPlaybackId(playbackId) {
  if (!playbackId) return true;
  if (recentPlaybackIds.has(playbackId)) return false;
  recentPlaybackIds.add(playbackId);
  playbackIdQueue.push(playbackId);
  if (playbackIdQueue.length > MAX_TRACKED_IDS) {
    const oldest = playbackIdQueue.shift();
    if (oldest) recentPlaybackIds.delete(oldest);
  }
  return true;
}

function encodeMediaUrl(rawPath) {
  return (
    './' +
    String(rawPath || '')
      .split('/')
      .filter((s) => s.length > 0)
      .map((s) => encodeURIComponent(s))
      .join('/')
  );
}

function clearBgmEndTimer(track) {
  if (track.endTimer !== null) {
    window.clearTimeout(track.endTimer);
    track.endTimer = null;
  }
}

function handleSegmentEnd(track) {
  if (activeBgm !== track) return;
  clearBgmEndTimer(track);
  if (track.loop) {
    track.isLoopSeeking = true;
    try {
      track.audio.currentTime = track.startSec;
    } catch {
      track.isLoopSeeking = false;
    }
    if (track.audio.paused) {
      track.audio.play().catch(() => {});
    }
    return;
  }
  stopBgm();
}

function armSegmentEndTimer(track) {
  clearBgmEndTimer(track);
  if (track.endSec === null || track.isLoopSeeking) return;
  const remainingSec = track.endSec - track.audio.currentTime;
  if (remainingSec <= 0.02) {
    handleSegmentEnd(track);
    return;
  }
  track.endTimer = window.setTimeout(() => {
    handleSegmentEnd(track);
  }, Math.max(0, Math.round(remainingSec * 1000)));
}

function stopBgm() {
  if (!activeBgm) return;
  const prev = activeBgm;
  activeBgm = null;
  clearBgmEndTimer(prev);
  prev.cleanup();
  try {
    prev.audio.pause();
    prev.audio.currentTime = 0;
  } catch {
    // ignore
  }
}

function stopAllSfx() {
  for (const sfx of activeSfxSet) {
    try {
      sfx.pause();
      sfx.currentTime = 0;
    } catch {
      // ignore
    }
  }
  activeSfxSet.clear();
}

function unlockAndFlushPending() {
  if (typeof window === 'undefined') return;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      try {
        audioCtx = new AudioContextClass();
      } catch {
        // ignore
      }
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }

  const now = Date.now();
  if (pendingBgmCommand && now - pendingBgmCommand.queuedAt < 30000) {
    const cmd = pendingBgmCommand;
    pendingBgmCommand = null;
    executeCommand(cmd.command, false);
  }
  if (pendingSfxCommands.length > 0) {
    const list = pendingSfxCommands.splice(0, pendingSfxCommands.length);
    for (const item of list) {
      if (now - item.queuedAt < 30000) {
        executeCommand(item.command, false);
      }
    }
  }
}

export function initAudioUnlock() {
  if (typeof window === 'undefined' || unlockListenersAttached) return;
  unlockListenersAttached = true;
  const onGesture = () => {
    unlockAndFlushPending();
  };
  window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
  window.addEventListener('keydown', onGesture, { capture: true, passive: true });
  window.addEventListener('touchstart', onGesture, { capture: true, passive: true });
}

function startBgmTrack(src, allowQueueOnBlock, commandForRetry, startSec = 0, endSec = null, loop = false) {
  if (typeof Audio === 'undefined') return;
  initAudioUnlock();
  stopBgm();

  const audio = new Audio(encodeMediaUrl(src));
  audio.preload = 'auto';

  const safeStartSec = Number.isFinite(startSec) && startSec > 0 ? startSec : 0;
  const safeEndSec =
    endSec !== null && Number.isFinite(endSec) && endSec > safeStartSec ? endSec : null;

  const track = {
    audio,
    src,
    startSec: safeStartSec,
    endSec: safeEndSec,
    loop,
    isLoopSeeking: false,
    endTimer: null,
    cleanup: () => {},
  };
  activeBgm = track;

  let initialSeekDone = false;
  let readyForEndMonitor = safeStartSec === 0;
  if (safeStartSec > 0) {
    audio.muted = true;
  }

  const performInitialSeek = () => {
    if (safeStartSec <= 0 || initialSeekDone) return;
    initialSeekDone = true;
    try {
      audio.currentTime = safeStartSec;
    } catch {
      readyForEndMonitor = true;
      audio.muted = false;
    }
  };

  const onLoadedMetadata = () => {
    performInitialSeek();
  };

  const onSeeked = () => {
    if (activeBgm !== track) return;
    readyForEndMonitor = true;
    track.isLoopSeeking = false;
    audio.muted = false;
    if (!audio.paused && track.endSec !== null) {
      armSegmentEndTimer(track);
    }
  };

  const onPlaying = () => {
    if (activeBgm !== track) return;
    if (readyForEndMonitor) {
      audio.muted = false;
      if (track.endSec !== null) {
        armSegmentEndTimer(track);
      }
    }
  };

  const onTimeUpdate = () => {
    if (activeBgm !== track || track.endSec === null || track.isLoopSeeking || !readyForEndMonitor) {
      return;
    }
    if (audio.currentTime >= track.endSec) {
      handleSegmentEnd(track);
    }
  };

  const onEnded = () => {
    if (activeBgm === track) {
      if (track.loop) {
        clearBgmEndTimer(track);
        track.isLoopSeeking = true;
        try {
          audio.currentTime = track.startSec;
        } catch {
          track.isLoopSeeking = false;
        }
        audio.play().catch(() => {});
        return;
      }
      clearBgmEndTimer(track);
      track.cleanup();
      activeBgm = null;
    }
  };

  track.cleanup = () => {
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

  if (audio.readyState >= 1) {
    performInitialSeek();
  }

  const playPromise = audio.play();
  if (playPromise && typeof playPromise.catch === 'function') {
    playPromise.catch((err) => {
      if (allowQueueOnBlock && err && err.name === 'NotAllowedError') {
        if (activeBgm === track) {
          stopBgm();
        }
        pendingBgmCommand = { command: commandForRetry, queuedAt: Date.now() };
      }
    });
  }
}

function startSfxTrack(src, allowQueueOnBlock, commandForRetry) {
  if (typeof Audio === 'undefined') return;
  initAudioUnlock();

  const audio = new Audio(encodeMediaUrl(src));
  audio.preload = 'auto';
  activeSfxSet.add(audio);

  const cleanup = () => {
    activeSfxSet.delete(audio);
  };
  audio.addEventListener('ended', cleanup, { once: true });
  audio.addEventListener('error', cleanup, { once: true });

  const playPromise = audio.play();
  if (playPromise && typeof playPromise.catch === 'function') {
    playPromise.catch((err) => {
      cleanup();
      if (allowQueueOnBlock && err && err.name === 'NotAllowedError') {
        pendingSfxCommands.push({ command: commandForRetry, queuedAt: Date.now() });
      }
    });
  }
}

function pauseActiveBgm() {
  pendingBgmCommand = null;
  if (!activeBgm) return;
  clearBgmEndTimer(activeBgm);
  try {
    activeBgm.audio.pause();
  } catch {
    // ignore
  }
}

function resumeActiveBgm(allowQueueOnBlock, commandForRetry, fallbackSrc, fallbackStartSec) {
  if (!activeBgm) {
    if (fallbackSrc) {
      startBgmTrack(fallbackSrc, allowQueueOnBlock, commandForRetry, fallbackStartSec ?? 0);
    }
    return;
  }
  const track = activeBgm;
  if (!track.audio.paused) return;

  if (
    track.endSec !== null &&
    track.audio.currentTime >= track.endSec &&
    !track.loop
  ) {
    stopBgm();
    return;
  }

  const playPromise = track.audio.play();
  if (playPromise && typeof playPromise.then === 'function') {
    playPromise
      .then(() => {
        if (activeBgm === track && track.endSec !== null) {
          armSegmentEndTimer(track);
        }
      })
      .catch((err) => {
        if (allowQueueOnBlock && err && err.name === 'NotAllowedError') {
          pendingBgmCommand = { command: commandForRetry, queuedAt: Date.now() };
        }
      });
  }
}

function executeCommand(command, allowQueueOnBlock) {
  if (!command || typeof command !== 'object') return;
  if (command.action === 'stop-all') {
    pendingBgmCommand = null;
    pendingSfxCommands = [];
    stopBgm();
    stopAllSfx();
    return;
  }

  if (command.action === 'pause-bgm') {
    pauseActiveBgm();
    return;
  }

  if (command.action === 'resume-bgm') {
    resumeActiveBgm(allowQueueOnBlock, command, command.fallbackSrc, command.fallbackStartSec);
    return;
  }

  if (command.action === 'play') {
    if (command.channel === 'sfx') {
      startSfxTrack(command.src, allowQueueOnBlock, command);
    } else {
      startBgmTrack(
        command.src,
        allowQueueOnBlock,
        command,
        command.startSec ?? 0,
        command.endSec ?? null,
        Boolean(command.loop),
      );
    }
  }
}

export function handleAudioCommand(command) {
  if (!command || !markPlaybackId(command.playbackId)) return;
  executeCommand(command, true);
}

export function playAudioTrack(src, playbackId, channel = 'bgm') {
  handleAudioCommand({
    action: 'play',
    src,
    channel,
    playbackId,
  });
}
