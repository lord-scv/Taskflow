/**
 * Notification Center
 */
const Notifications = {
  _panel: null,

  async init(bellEl) {
    bellEl.addEventListener('click', (e) => {
      e.stopPropagation();
      this._toggle(bellEl);
    });
    await this._loadCount();
  },

  async _loadCount() {
    try {
      const data = await Api.notifications.list();
      State.set('notifications', data.notifications);
      State.set('unreadCount', data.unread_count);
      this._updateBadge(data.unread_count);
    } catch (e) {}
  },

  _updateBadge(count) {
    const badge = document.getElementById('notif-badge');
    if (badge) {
      badge.textContent = count > 99 ? '99+' : count;
      badge.style.display = count > 0 ? 'flex' : 'none';
    }
  },

  _toggle(bellEl) {
    if (this._panel) {
      this._panel.remove();
      this._panel = null;
      return;
    }
    this._panel = this._renderPanel();
    bellEl.closest('.notif-bell').appendChild(this._panel);

    const close = (e) => {
      if (!this._panel?.contains(e.target)) {
        this._panel?.remove();
        this._panel = null;
        document.removeEventListener('click', close);
      }
    };
    setTimeout(() => document.addEventListener('click', close), 0);
  },

  _renderPanel() {
    const notifications = State.get('notifications') || [];
    const itemsHtml = notifications.slice(0, 20).map(n => `
      <div class="notif-item${n.is_read ? '' : ' unread'}" onclick="Notifications._open('${n.id}', '${n.project_slug}', '${n.task_id}')">
        <div class="avatar avatar-sm" style="background:#6366f1">${n.actor?.initials || '?'}</div>
        <div style="flex:1;min-width:0">
          <div style="font-size:var(--text-xs);font-weight:var(--font-medium);color:var(--text-primary)">${n.message}</div>
          <div style="font-size:10px;color:var(--text-muted)">${this._relTime(n.created_at)}</div>
        </div>
        ${n.is_read ? '' : '<div style="width:8px;height:8px;border-radius:50%;background:var(--color-info);flex-shrink:0"></div>'}
      </div>
    `).join('');

    const panel = document.createElement('div');
    panel.className = 'notif-panel';
    panel.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:var(--space-3) var(--space-4);border-bottom:1px solid var(--border-subtle)">
        <span style="font-size:var(--text-sm);font-weight:var(--font-semibold)">Notifications</span>
        <button class="btn btn-ghost btn-sm" onclick="Notifications._markAllRead()">Mark all read</button>
      </div>
      <div style="overflow-y:auto;max-height:400px">
        ${itemsHtml || '<div class="empty-state" style="padding:var(--space-8)"><span style="font-size:2rem">🔔</span><p class="text-muted" style="font-size:var(--text-sm)">No notifications yet</p></div>'}
      </div>
    `;
    return panel;
  },

  async _markAllRead() {
    try {
      await Api.notifications.markAllRead();
      State.set('unreadCount', 0);
      this._updateBadge(0);
      // Update items
      const items = document.querySelectorAll('.notif-item.unread');
      items.forEach(el => el.classList.remove('unread'));
    } catch (e) {}
  },

  async _open(id, projectSlug, taskId) {
    try {
      await Api.notifications.markRead(id);
      this._loadCount();
      if (taskId && taskId !== 'null') {
        this._panel?.remove();
        this._panel = null;
        TaskModal.open(taskId);
      } else if (projectSlug && projectSlug !== 'null') {
        Router.navigate(`/projects/${projectSlug}/board`);
      }
    } catch (e) {}
  },

  // Subscribe to WebSocket notifications
  subscribeSocket() {
    Socket.on('notification', (msg) => {
      const notifications = State.get('notifications') || [];
      notifications.unshift(msg.payload);
      State.set('notifications', notifications);
      const count = State.get('unreadCount') + 1;
      State.set('unreadCount', count);
      this._updateBadge(count);
      // High-priority toast
      if (['mention', 'task_assigned'].includes(msg.payload.type)) {
        Toast.info(msg.payload.message || 'New notification');
      }
    });
  },

  _relTime(dateStr) {
    if (!dateStr) return '';
    const diff = Date.now() - new Date(dateStr).getTime();
    if (diff < 60000) return 'just now';
    if (diff < 3600000) return `${Math.floor(diff/60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff/3600000)}h ago`;
    return `${Math.floor(diff/86400000)}d ago`;
  },
};
