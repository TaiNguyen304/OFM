import { escapeHtml } from './views.js';

export function renderRoomErrorScreen(root, roomError, roomId, playerIndex, onSubmitPin) {
  if (roomError === 'not-found') {
    root.innerHTML = `
      <main class="flex min-h-screen w-full items-center justify-center bg-[#0B1120] p-6 text-slate-100">
        <div class="w-full max-w-md rounded-xl border border-red-800/70 bg-[#111827] p-6 text-center shadow-2xl">
          <h1 class="font-display text-xl text-white">Không tìm thấy phòng</h1>
          <p class="mt-2 text-sm text-slate-300">
            Mã phòng ${escapeHtml(roomId || 'không hợp lệ')} không tồn tại hoặc đã kết thúc.
          </p>
        </div>
      </main>
    `;
    return true;
  }

  if (roomError === 'auth-required' || roomError === 'invalid-auth') {
    root.innerHTML = `
      <main class="flex min-h-screen w-full items-center justify-center bg-[#0B1120] p-6 text-slate-100">
        <form id="player-pin-form" class="w-full max-w-sm rounded-xl border border-slate-800 bg-[#111827] p-6 shadow-2xl">
          <div class="text-xs text-slate-400">
            Phòng ${escapeHtml(roomId || '')} · Player ${Number(playerIndex) + 1}
          </div>
          <h1 class="mt-1 font-display text-xl text-white">Nhập mật khẩu thí sinh</h1>
          <p class="mt-1.5 text-xs text-slate-400">
            Vui lòng nhập mật khẩu 4 chữ số do Controller cung cấp để vào phòng.
          </p>
          ${
            roomError === 'invalid-auth'
              ? '<div class="mt-3 rounded-lg border border-red-800/80 bg-red-950/50 px-3 py-2 text-xs text-red-200">Mật khẩu không đúng. Vui lòng thử lại.</div>'
              : ''
          }
          <div class="mt-4">
            <input
              id="player-pin-input"
              type="text"
              inputmode="numeric"
              maxlength="4"
              placeholder="Nhập 4 chữ số..."
              autofocus
              aria-label="Mật khẩu 4 chữ số"
              class="w-full rounded-lg border border-slate-700 bg-[#0B1120] px-3.5 py-2.5 text-center font-mono-tabular text-lg tracking-widest text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>
          <button
            id="player-pin-submit"
            type="submit"
            disabled
            class="mt-4 min-h-[42px] w-full rounded-lg border border-blue-900 px-4 py-2 text-sm font-medium transition-colors"
          >
            Vào phòng
          </button>
        </form>
      </main>
    `;

    const form = root.querySelector('#player-pin-form');
    const input = root.querySelector('#player-pin-input');
    const submitBtn = root.querySelector('#player-pin-submit');

    const updateBtn = () => {
      const clean = input.value.replace(/\D/g, '').slice(0, 4);
      if (input.value !== clean) input.value = clean;
      const valid = /^\d{4}$/.test(clean);
      submitBtn.disabled = !valid;
      if (valid) {
        submitBtn.style.backgroundColor = '#1E40AF';
        submitBtn.style.color = '#FFFFFF';
      } else {
        submitBtn.style.backgroundColor = '';
        submitBtn.style.color = '';
      }
    };

    input.addEventListener('input', updateBtn);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const clean = input.value.trim();
      if (/^\d{4}$/.test(clean) && typeof onSubmitPin === 'function') {
        onSubmitPin(clean);
      }
    });
    return true;
  }

  return false;
}
