// Bảo vệ giao diện hiển thị: vô hiệu hóa popup trình duyệt, chuột phải và phím tắt DevTools.
(function initPageGuard() {
  const blockDialog = (name, returnValue) => {
    const fn = () => returnValue;
    try {
      Object.defineProperty(window, name, {
        value: fn,
        writable: false,
        configurable: false,
      });
    } catch {
      try {
        window[name] = fn;
      } catch {
        // Ignore read-only globals
      }
    }
  };

  blockDialog('alert', undefined);
  blockDialog('confirm', false);
  blockDialog('prompt', null);

  window.addEventListener(
    'contextmenu',
    (e) => {
      e.preventDefault();
    },
    { capture: true },
  );

  window.addEventListener(
    'keydown',
    (e) => {
      const key = String(e.key || '').toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      const isF12 = e.key === 'F12';
      const isShiftF10 = e.shiftKey && e.key === 'F10';
      const isDevToolsShortcut =
        ctrlOrMeta && e.shiftKey && (key === 'i' || key === 'j' || key === 'c' || key === 'k');
      const isMacDevToolsShortcut =
        e.metaKey && e.altKey && (key === 'i' || key === 'j' || key === 'c' || key === 'u');
      const isViewSource = ctrlOrMeta && !e.shiftKey && key === 'u';

      if (isF12 || isShiftF10 || isDevToolsShortcut || isMacDevToolsShortcut || isViewSource) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    { capture: true },
  );
})();
