/**
 * Modal Manager
 */
const Modal = (() => {
  let _stack = [];

  function open({ id, title, content, size = 'md', footer = '', onClose }) {
    const root = document.getElementById('modal-root');
    const sizeClass = `modal-${size}`;

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.id = `modal-backdrop-${id}`;
    backdrop.innerHTML = `
      <div class="modal ${sizeClass}" id="modal-${id}" role="dialog" aria-modal="true" aria-labelledby="modal-title-${id}">
        <div class="modal-header">
          <h2 class="modal-title" id="modal-title-${id}">${title}</h2>
          <button class="btn btn-ghost btn-icon" id="modal-close-${id}" aria-label="Close">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
          </button>
        </div>
        <div class="modal-body" id="modal-body-${id}">${content}</div>
        ${footer ? `<div class="modal-footer">${footer}</div>` : ''}
      </div>
    `;

    root.appendChild(backdrop);
    _stack.push({ id, backdrop, onClose });

    document.getElementById(`modal-close-${id}`).addEventListener('click', () => close(id));
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) close(id);
    });

    // Escape key
    const onKeyDown = (e) => { if (e.key === 'Escape') close(id); };
    backdrop.dataset.keyHandler = 'true';
    document.addEventListener('keydown', onKeyDown);
    backdrop._onKeyDown = onKeyDown;

    return id;
  }

  function close(id) {
    const idx = _stack.findIndex(m => m.id === id);
    if (idx === -1) return;
    const { backdrop, onClose } = _stack.splice(idx, 1)[0];
    if (backdrop._onKeyDown) document.removeEventListener('keydown', backdrop._onKeyDown);
    backdrop.style.opacity = '0';
    backdrop.style.transition = '0.15s ease';
    setTimeout(() => backdrop.remove(), 150);
    if (onClose) onClose();
  }

  function closeAll() {
    [..._stack].forEach(m => close(m.id));
  }

  function updateBody(id, content) {
    const el = document.getElementById(`modal-body-${id}`);
    if (el) el.innerHTML = content;
  }

  function confirm({ title, message, confirmText = 'Confirm', danger = false, onConfirm }) {
    const id = 'confirm-' + Date.now();
    open({
      id,
      title,
      size: 'sm',
      content: `<p style="color:var(--text-secondary);font-size:var(--text-sm)">${message}</p>`,
      footer: `
        <button class="btn btn-secondary" onclick="Modal.close('${id}')">Cancel</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="modal-confirm-${id}">${confirmText}</button>
      `,
    });
    document.getElementById(`modal-confirm-${id}`).addEventListener('click', () => {
      close(id);
      if (onConfirm) onConfirm();
    });
  }

  return { open, close, closeAll, updateBody, confirm };
})();
