function disableDialog(name: 'alert' | 'confirm' | 'prompt', fallbackReturn: unknown): void {
  const noop = () => fallbackReturn;
  try {
    Object.defineProperty(window, name, {
      value: noop,
      writable: false,
      configurable: false,
    });
  } catch {
    try {
      (window as unknown as Record<string, unknown>)[name] = noop;
    } catch {
      // Ignore if environment locks global property
    }
  }
}

disableDialog('alert', undefined);
disableDialog('confirm', false);
disableDialog('prompt', null);

window.addEventListener(
  'contextmenu',
  (event) => {
    event.preventDefault();
  },
  { capture: true },
);

window.addEventListener(
  'keydown',
  (event) => {
    const key = event.key.toLowerCase();
    const hasCtrlOrMeta = event.ctrlKey || event.metaKey;

    const isF12 = event.key === 'F12';
    const isShiftF10 = event.shiftKey && event.key === 'F10';
    const isDevToolsCombo =
      hasCtrlOrMeta &&
      event.shiftKey &&
      (key === 'i' || key === 'j' || key === 'c' || key === 'k');
    const isMacDevToolsCombo =
      event.metaKey &&
      event.altKey &&
      (key === 'i' || key === 'j' || key === 'c' || key === 'u');
    const isViewSource = hasCtrlOrMeta && !event.shiftKey && key === 'u';

    if (
      isF12 ||
      isShiftF10 ||
      isDevToolsCombo ||
      isMacDevToolsCombo ||
      isViewSource
    ) {
      event.preventDefault();
      event.stopPropagation();
    }
  },
  { capture: true },
);
