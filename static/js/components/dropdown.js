/**
 * Dropdown helper — positions and toggles dropdown menus.
 */
const Dropdown = (() => {
  let _active = null;

  document.addEventListener('click', (e) => {
    if (_active && !_active.contains(e.target)) {
      _hideActive();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && _active) _hideActive();
  });

  function _hideActive() {
    if (_active) {
      const menu = _active.querySelector('.dropdown-menu');
      if (menu) menu.remove();
      _active = null;
    }
  }

  function toggle(triggerEl, items, opts = {}) {
    if (_active === triggerEl.closest('.dropdown')) {
      _hideActive();
      return;
    }
    _hideActive();

    const wrapper = triggerEl.closest('.dropdown') || triggerEl.parentElement;
    _active = wrapper;

    const menu = document.createElement('div');
    menu.className = `dropdown-menu ${opts.left ? 'dropdown-left' : ''} ${opts.up ? 'dropdown-up' : ''}`;
    menu.style.minWidth = opts.width || '200px';

    items.forEach(item => {
      if (item === 'divider') {
        menu.innerHTML += '<div class="dropdown-divider"></div>';
        return;
      }
      const el = document.createElement('div');
      el.className = `dropdown-item${item.danger ? ' danger' : ''}${item.disabled ? ' disabled' : ''}`;
      el.innerHTML = `${item.icon ? `<span>${item.icon}</span>` : ''}<span>${item.label}</span>`;
      if (!item.disabled) {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          _hideActive();
          item.action && item.action();
        });
      }
      menu.appendChild(el);
    });

    wrapper.appendChild(menu);
  }

  return { toggle, hide: _hideActive };
})();
