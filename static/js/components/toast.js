/**
 * Toast Notification System
 */
const Toast = (() => {
  const ICONS = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
  const DURATION = { success: 3000, error: 5000, warning: 4000, info: 3000 };

  function _show(type, title, body = '') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
      <span class="toast-icon">${ICONS[type]}</span>
      <div class="toast-content">
        <div class="toast-title">${title}</div>
        ${body ? `<div class="toast-body">${body}</div>` : ''}
      </div>
      <button onclick="this.parentElement.remove()" style="color:var(--text-muted);font-size:18px;padding:0 4px;background:none;border:none;cursor:pointer;">×</button>
    `;

    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(20px)';
      toast.style.transition = '0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, DURATION[type] || 3000);
  }

  return {
    success: (title, body) => _show('success', title, body),
    error: (title, body) => _show('error', title, body),
    warning: (title, body) => _show('warning', title, body),
    info: (title, body) => _show('info', title, body),
  };
})();
