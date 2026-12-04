import {
  getDriveVideoUrl,
  looksLikeVideoUrl,
  normalizeDriveImageCandidates,
} from './views.js';

/**
 * Điều khiển media ổn định DOM cho Tăng tốc & Về đích & Hình ảnh VCNV.
 * Giữ nguyên thẻ <img>/<video> qua các nhịp cập nhật timer để không bao giờ bị giật/nháy,
 * đồng thời hỗ trợ tự động chuyển đổi ảnh Google Drive -> video nếu link Drive là video.
 */
export class MediaViewController {
  constructor(container, options = {}) {
    this.container = container;
    this.emptyLabel = options.emptyLabel ?? 'Không có media';
    this.muted = Boolean(options.muted);
    this.wrapperClass = options.wrapperClass ?? 'h-full w-full flex items-center justify-center';
    this.mediaClass = options.mediaClass ?? 'max-h-full max-w-full w-auto h-auto object-contain';

    this.currentSrc = '';
    this.currentVisible = false;
    this.currentAspect = 'video';
    this.kind = 'image'; // 'image' | 'video' | 'error'
    this.imageCandidates = [];
    this.imageCandidateIdx = 0;
    this.pendingPlay = false;
    this.lastTriggeredPlayNonce = -1;
    this.imgEl = null;
    this.videoEl = null;
    this.emptyEl = null;
    this.lastPlayingProp = false;
    this.lastPosMs = 0;

    this.root = document.createElement('div');
    this.root.className = this.wrapperClass;
    this.container.appendChild(this.root);
  }

  _clearDom() {
    if (this.videoEl) {
      try {
        this.videoEl.pause();
        this.videoEl.removeAttribute('src');
        this.videoEl.load();
      } catch {
        // ignore
      }
      this.videoEl = null;
    }
    this.imgEl = null;
    this.emptyEl = null;
    this.root.innerHTML = '';
  }

  _renderEmpty(text) {
    if (this.emptyEl && this.root.firstChild === this.emptyEl) {
      this.emptyEl.textContent = text;
      return;
    }
    this._clearDom();
    const span = document.createElement('span');
    span.className = 'text-xs text-slate-400';
    span.textContent = text;
    this.emptyEl = span;
    this.root.appendChild(span);
  }

  _mountImage() {
    this._clearDom();
    const img = document.createElement('img');
    img.alt = 'Media câu hỏi';
    img.className = this.mediaClass;
    img.referrerPolicy = 'no-referrer';

    const url = this.imageCandidates[this.imageCandidateIdx] ?? this.currentSrc;
    img.src = url;

    img.addEventListener('error', () => {
      if (this.imgEl !== img) return;
      if (this.imageCandidateIdx + 1 < this.imageCandidates.length) {
        this.imageCandidateIdx += 1;
        img.src = this.imageCandidates[this.imageCandidateIdx];
        return;
      }
      // Fallback sang video (rất hữu ích khi link Google Drive không có đuôi .mp4/.jpg)
      this.kind = 'video';
      this._mountVideo();
    });

    this.imgEl = img;
    this.root.appendChild(img);
  }

  _syncVideoPlaybackState() {
    const vid = this.videoEl;
    if (!vid) return;
    vid.muted = this.muted;

    if (this.pendingPlay) {
      this.pendingPlay = false;
      try {
        vid.currentTime = 0;
      } catch {
        // ignore
      }
      vid.play().catch(() => {});
      return;
    }

    if (this.lastPlayingProp) {
      if (vid.paused) {
        vid.play().catch(() => {});
      }
    }
  }

  _mountVideo() {
    this._clearDom();
    const vid = document.createElement('video');
    vid.src = getDriveVideoUrl(this.currentSrc);
    vid.className = this.mediaClass;
    vid.playsInline = true;
    vid.preload = 'auto';
    vid.muted = this.muted;
    vid.controls = false;

    const trySyncOnReady = () => {
      if (this.videoEl !== vid) return;
      if (this.lastPlayingProp && this.lastPosMs > 300) {
        const expectedSec = this.lastPosMs / 1000;
        if (Math.abs(vid.currentTime - expectedSec) > 0.6) {
          try {
            vid.currentTime = expectedSec;
          } catch {
            // ignore
          }
        }
      }
      if (this.lastPlayingProp && vid.paused) {
        vid.play().catch(() => {});
      }
    };

    vid.addEventListener('loadeddata', trySyncOnReady);
    vid.addEventListener('error', () => {
      if (this.videoEl !== vid) return;
      this.kind = 'error';
      this._renderEmpty('Không tải được media');
    });

    this.videoEl = vid;
    this.root.appendChild(vid);
    this._syncVideoPlaybackState();
  }

  update(props) {
    const src = String(props.src || '').trim();
    const visible = Boolean(props.visible);
    const playNonce = Number(props.playNonce ?? 0);
    const playing = Boolean(props.playing);
    const positionMs = Number(props.positionMs ?? 0);
    const syncedAtPerf = Number(props.syncedAtPerf ?? performance.now());

    this.muted = Boolean(props.muted ?? this.muted);
    this.lastPlayingProp = playing;
    this.lastPosMs = playing ? positionMs + Math.max(0, performance.now() - syncedAtPerf) : positionMs;

    if (playNonce > this.lastTriggeredPlayNonce) {
      this.lastTriggeredPlayNonce = playNonce;
      if (playNonce > 0) {
        this.pendingPlay = true;
      }
    }

    const srcChanged = src !== this.currentSrc;
    const visChanged = visible !== this.currentVisible;

    if (!visible || !src) {
      this.currentSrc = src;
      this.currentVisible = visible;
      if (!src) {
        this._renderEmpty(this.emptyLabel);
      } else {
        this._clearDom();
      }
      return;
    }

    if (srcChanged || visChanged) {
      this.currentSrc = src;
      this.currentVisible = visible;
      this.imageCandidates = normalizeDriveImageCandidates(src);
      this.imageCandidateIdx = 0;
      this.kind = looksLikeVideoUrl(src) ? 'video' : 'image';
      if (this.kind === 'video') {
        this._mountVideo();
      } else {
        this._mountImage();
      }
      return;
    }

    // Nếu đang có video mounted và playNonce mới hoặc playing=false->true
    if (this.kind === 'video' && this.videoEl) {
      if (this.pendingPlay) {
        this._syncVideoPlaybackState();
      } else if (!playing && !this.videoEl.paused) {
        this.videoEl.pause();
        try {
          this.videoEl.currentTime = 0;
        } catch {
          // ignore
        }
      } else if (playing && this.videoEl.paused) {
        this.videoEl.play().catch(() => {});
      }
    }
  }

  destroy() {
    this._clearDom();
    this.root.remove();
  }
}

export function syncDriveImageElement(container, rawUrl, altText, imgClassName, fallbackLabel) {
  const cleanUrl = String(rawUrl || '').trim();
  const prevUrl = container.dataset.driveSrc || '';

  if (!cleanUrl) {
    if (prevUrl !== '' || !container.firstChild) {
      container.dataset.driveSrc = '';
      container.innerHTML = `<div class="flex h-full w-full items-center justify-center text-sm text-slate-500">${fallbackLabel}</div>`;
    }
    return;
  }

  if (prevUrl === cleanUrl && container.querySelector('img')) {
    return;
  }

  container.dataset.driveSrc = cleanUrl;
  container.innerHTML = '';
  const candidates = normalizeDriveImageCandidates(cleanUrl);
  let idx = 0;

  const img = document.createElement('img');
  img.alt = altText;
  img.className = imgClassName;
  img.referrerPolicy = 'no-referrer';
  img.src = candidates[idx] ?? cleanUrl;

  img.addEventListener('error', () => {
    if (idx + 1 < candidates.length) {
      idx += 1;
      img.src = candidates[idx];
    }
  });

  container.appendChild(img);
}
