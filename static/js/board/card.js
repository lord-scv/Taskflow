/**
 * Task Card Renderer
 */
const Card = {
  PRIORITY_COLORS: {
    NONE: '#64748b',
    LOW: '#22c55e',
    MEDIUM: '#f59e0b',
    HIGH: '#ef4444',
    CRITICAL: '#7c3aed',
  },

  PRIORITY_ICONS: {
    NONE: '○',
    LOW: '▼',
    MEDIUM: '●',
    HIGH: '▲',
    CRITICAL: '⚡',
  },

  render(task) {
    const el = document.createElement('div');
    el.className = `task-card priority-${task.priority?.toLowerCase() || 'none'}${task.is_completed ? ' completed' : ''}`;
    el.dataset.taskId = task.id;
    el.dataset.columnId = task.column;
    el.setAttribute('role', 'button');
    el.setAttribute('tabindex', '0');
    el.setAttribute('aria-label', task.title);

    const labelsHtml = (task.labels || []).map(l =>
      `<span class="task-label" style="background:${l.color}" title="${l.name}"></span>`
    ).join('');

    const assigneesHtml = (task.assignees || []).slice(0, 3).map(a =>
      `<div class="avatar avatar-sm" title="${a.full_name}" style="background:${this._avatarColor(a.id)}">${a.avatar_url ? `<img src="${a.avatar_url}" alt="${a.full_name}">` : a.initials}</div>`
    ).join('');

    const dueDate = task.due_date ? this._formatDue(task.due_date, task.is_overdue) : '';
    const checklist = task.checklist_progress?.total > 0
      ? `<span class="task-checklist-progress${task.checklist_progress.checked === task.checklist_progress.total ? ' complete' : ''}">✓ ${task.checklist_progress.checked}/${task.checklist_progress.total}</span>`
      : '';

    el.innerHTML = `
      ${labelsHtml ? `<div class="task-labels">${labelsHtml}</div>` : ''}
      <div class="task-title">${this._escape(task.title)}</div>
      <div class="task-card-footer">
        <div class="task-assignees-row">${assigneesHtml}</div>
        <div class="task-meta-icons">
          ${dueDate}
          ${task.comment_count > 0 ? `<span class="task-meta-icon">💬 ${task.comment_count}</span>` : ''}
          ${task.attachment_count > 0 ? `<span class="task-meta-icon">📎 ${task.attachment_count}</span>` : ''}
          ${checklist}
        </div>
      </div>
    `;

    // Click → open task modal
    el.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      TaskModal.open(task.id);
    });

    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        TaskModal.open(task.id);
      }
    });

    return el;
  },

  _formatDue(dateStr, isOverdue) {
    const d = new Date(dateStr);
    const now = new Date();
    const diff = d - now;
    const dueSoon = diff > 0 && diff < 86400000;
    const cls = isOverdue ? 'overdue' : dueSoon ? 'due-soon' : '';
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `<span class="task-due-date ${cls}">📅 ${label}</span>`;
  },

  _avatarColor(id) {
    const colors = ['#6366f1','#8b5cf6','#ec4899','#f59e0b','#10b981','#3b82f6','#ef4444'];
    const hash = String(id).split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);
    return colors[hash % colors.length];
  },

  _escape(str) {
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  },
};
