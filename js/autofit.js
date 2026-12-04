// Tiện ích tự động co giãn cỡ chữ vừa khít khung chứa và bộ đếm thời gian mượt 60fps/50ms.

export function attachAutoFitQuestionText(container, options = {}) {
  const minPx = options.minPx ?? 10;
  const maxPx = options.maxPx ?? 64;
  const singleLine = Boolean(options.singleLine);
  const textEl = document.createElement('div');
  textEl.style.width = '100%';
  textEl.style.maxHeight = '100%';
  textEl.style.overflow = 'hidden';
  textEl.style.overflowWrap = 'break-word';
  textEl.style.wordBreak = 'break-word';
  textEl.style.lineHeight = singleLine ? '1.15' : '1.35';
  if (singleLine) {
    textEl.style.whiteSpace = 'nowrap';
  }
  container.appendChild(textEl);

  let currentText = '';

  const recompute = () => {
    const availH = container.clientHeight;
    const availW = container.clientWidth;
    if (availH <= 4 || availW <= 4) return;

    const fitsAt = (sizePx) => {
      textEl.style.fontSize = `${sizePx}px`;
      if (singleLine) {
        return textEl.scrollWidth <= availW && textEl.scrollHeight <= availH;
      }
      return textEl.scrollHeight <= availH && textEl.scrollWidth <= availW;
    };

    const effectiveMax = Math.min(maxPx, Math.max(minPx, Math.floor(availH * 0.72)));
    let lo = minPx;
    let hi = effectiveMax;
    let best = minPx;

    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (fitsAt(mid)) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    textEl.style.fontSize = `${best}px`;
  };

  let observer = null;
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(recompute);
    observer.observe(container);
  }
  window.addEventListener('resize', recompute);

  return {
    el: textEl,
    update(text, extraClassName = '', extraColor = '') {
      textEl.className = extraClassName;
      if (extraColor) textEl.style.color = extraColor;
      const next = String(text ?? '');
      if (next !== currentText) {
        currentText = next;
        textEl.textContent = next;
      }
      recompute();
    },
    recompute,
    destroy() {
      observer?.disconnect();
      window.removeEventListener('resize', recompute);
    },
  };
}

export function attachAutoFitStatus(container, minPx = 10, maxPx = 18) {
  const inner = document.createElement('div');
  inner.style.width = '100%';
  container.appendChild(inner);

  const recompute = () => {
    const availW = container.clientWidth;
    const availH = container.clientHeight;
    if (availW <= 4 || availH <= 4) return;
    let best = minPx;
    for (let px = maxPx; px >= minPx; px -= 1) {
      inner.style.fontSize = `${px}px`;
      inner.style.lineHeight = '1.35';
      if (inner.scrollWidth <= availW && inner.scrollHeight <= availH) {
        best = px;
        break;
      }
    }
    inner.style.fontSize = `${best}px`;
  };

  let observer = null;
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(recompute);
    observer.observe(container);
  }
  window.addEventListener('resize', recompute);

  let lastSignature = '';

  return {
    update(lines) {
      const sig = JSON.stringify(lines);
      if (sig === lastSignature) return;
      lastSignature = sig;
      inner.innerHTML = '';
      for (const line of lines) {
        const row = document.createElement('div');
        row.className = 'truncate';
        row.title = line;
        row.textContent = line;
        inner.appendChild(row);
      }
      recompute();
    },
    destroy() {
      observer?.disconnect();
      window.removeEventListener('resize', recompute);
    },
  };
}

export function computeLiveCountdownMs(running, remainingMs, syncedAtPerf) {
  if (!running) return Math.max(0, remainingMs);
  const elapsed = Math.max(0, performance.now() - syncedAtPerf);
  return Math.max(0, remainingMs - elapsed);
}
