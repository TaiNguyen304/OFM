import { useEffect, useRef, useState } from 'react';

interface TangTocMediaViewProps {
  src: string;
  visible: boolean;
  playNonce: number;
  playing?: boolean;
  positionMs?: number;
  syncedAtPerf?: number;
  muted?: boolean;
  emptyLabel?: string;
  className?: string;
}

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|ogv|mkv|avi)(\?|#|$)/i;
const IMAGE_EXT_RE = /\.(jpe?g|png|gif|webp|svg|bmp|avif)(\?|#|$)/i;

function normalizeMediaUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const driveFileMatch = trimmed.match(
    /drive\.google\.com\/file\/d\/([^/?#]+)/i,
  );
  if (driveFileMatch?.[1]) {
    return `https://drive.google.com/uc?export=download&id=${driveFileMatch[1]}`;
  }
  const driveOpenMatch = trimmed.match(
    /drive\.google\.com\/open\?id=([^&#]+)/i,
  );
  if (driveOpenMatch?.[1]) {
    return `https://drive.google.com/uc?export=download&id=${driveOpenMatch[1]}`;
  }
  return trimmed;
}

function detectInitialMediaKind(url: string): 'video' | 'image' {
  if (VIDEO_EXT_RE.test(url)) return 'video';
  if (IMAGE_EXT_RE.test(url)) return 'image';
  return 'image';
}

export default function TangTocMediaView({
  src,
  visible,
  playNonce,
  playing,
  positionMs = 0,
  syncedAtPerf,
  muted = true,
  emptyLabel = '',
  className = '',
}: TangTocMediaViewProps) {
  const normalizedSrc = normalizeMediaUrl(src);
  const [kind, setKind] = useState<'video' | 'image'>(() =>
    detectInitialMediaKind(normalizedSrc),
  );
  const [failed, setFailed] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastPlayedNonceRef = useRef<number>(playNonce);
  const isSyncedMode = playing !== undefined;

  useEffect(() => {
    setKind(detectInitialMediaKind(normalizedSrc));
    setFailed(false);
  }, [normalizedSrc]);

  // Legacy Tăng tốc edge-triggered mode
  useEffect(() => {
    if (isSyncedMode) return;
    if (!visible || kind !== 'video') {
      lastPlayedNonceRef.current = playNonce;
      return;
    }
    if (lastPlayedNonceRef.current === playNonce) return;
    lastPlayedNonceRef.current = playNonce;

    const video = videoRef.current;
    if (!video) return;

    video.currentTime = 0;
    video.muted = muted;
    void video.play().catch(() => {
      video.muted = true;
      void video.play().catch(() => {});
    });
  }, [isSyncedMode, playNonce, visible, kind, muted, normalizedSrc]);

  // Server-synchronized continuous video playback mode (Về đích Media)
  useEffect(() => {
    if (!isSyncedMode) return;
    const video = videoRef.current;
    if (!video || kind !== 'video') return;

    const getExpectedSec = () => {
      const baseMs = Math.max(0, positionMs);
      const elapsedMs =
        playing && syncedAtPerf !== undefined
          ? Math.max(0, performance.now() - syncedAtPerf)
          : 0;
      return (baseMs + elapsedMs) / 1000;
    };

    const attemptPlay = () => {
      video.muted = muted;
      void video.play().catch(() => {
        video.muted = true;
        void video.play().catch(() => {});
      });
    };

    const syncNow = (forceSeek = false) => {
      if (!visible || !playing) {
        if (!video.paused) {
          video.pause();
        }
        video.playbackRate = 1;
        if (video.readyState >= 1 && Math.abs(video.currentTime) > 0.05) {
          video.currentTime = 0;
        }
        return;
      }

      if (video.readyState < 1) {
        attemptPlay();
        return;
      }

      const expectedSec = getExpectedSec();
      const duration = video.duration;
      if (Number.isFinite(duration) && duration > 0 && expectedSec >= duration) {
        if (!video.paused) {
          video.pause();
        }
        video.playbackRate = 1;
        if (Math.abs(video.currentTime - duration) > 0.1) {
          video.currentTime = duration;
        }
        return;
      }

      if (video.paused && !video.ended) {
        attemptPlay();
      }

      const drift = video.currentTime - expectedSec;
      if (forceSeek || Math.abs(drift) > 0.3) {
        video.currentTime = expectedSec;
        video.playbackRate = 1;
      } else if (Math.abs(drift) > 0.08) {
        video.playbackRate = drift > 0 ? 0.96 : 1.04;
      } else if (video.playbackRate !== 1) {
        video.playbackRate = 1;
      }
    };

    if (!visible || !playing) {
      syncNow();
      return;
    }

    syncNow(true);

    const onReadyOrBuffer = () => syncNow(false);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncNow(true);
      }
    };
    const onUserUnlock = () => {
      if (!muted && video.muted) {
        video.muted = false;
      }
    };

    video.addEventListener('loadedmetadata', onReadyOrBuffer);
    video.addEventListener('canplay', onReadyOrBuffer);
    video.addEventListener('playing', onReadyOrBuffer);
    video.addEventListener('waiting', onReadyOrBuffer);
    video.addEventListener('stalled', onReadyOrBuffer);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pointerdown', onUserUnlock, { passive: true });
    window.addEventListener('keydown', onUserUnlock, { passive: true });

    const intervalId = window.setInterval(() => {
      syncNow(false);
    }, 250);

    return () => {
      window.clearInterval(intervalId);
      video.removeEventListener('loadedmetadata', onReadyOrBuffer);
      video.removeEventListener('canplay', onReadyOrBuffer);
      video.removeEventListener('playing', onReadyOrBuffer);
      video.removeEventListener('waiting', onReadyOrBuffer);
      video.removeEventListener('stalled', onReadyOrBuffer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pointerdown', onUserUnlock);
      window.removeEventListener('keydown', onUserUnlock);
    };
  }, [
    isSyncedMode,
    visible,
    playing,
    playNonce,
    positionMs,
    syncedAtPerf,
    kind,
    muted,
    normalizedSrc,
  ]);

  if (!visible) {
    return null;
  }

  if (!normalizedSrc) {
    return emptyLabel ? (
      <div className="flex h-full w-full items-center justify-center text-sm text-white/75">
        {emptyLabel}
      </div>
    ) : null;
  }

  if (failed) {
    return (
      <div className="flex h-full w-full items-center justify-center px-4 text-center text-sm text-white/80">
        Không thể hiển thị media
      </div>
    );
  }

  if (kind === 'video') {
    return (
      <video
        ref={videoRef}
        src={normalizedSrc}
        playsInline
        preload="auto"
        muted={muted}
        onError={() => setFailed(true)}
        className={`h-full w-full object-contain ${className}`}
      />
    );
  }

  return (
    <img
      src={normalizedSrc}
      alt="Media câu hỏi"
      onError={() => {
        if (!IMAGE_EXT_RE.test(normalizedSrc)) {
          setKind('video');
        } else {
          setFailed(true);
        }
      }}
      className={`h-full w-full object-contain ${className}`}
    />
  );
}
