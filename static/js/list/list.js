/**
 * List View — Flat sortable task table.
 */
const ListView = {
  _slug: null,
  _tasks: [],
  _sortCol: 'updated_at',
  _sortDir: 'desc',

  async render(projectSlug, container) {
    this._slug = projectSlug;
    container.innerHTML = `
      <div style="display:flex;flex-direction:column;height:calc(100vh - var(--navbar-height))">
        <div class="board-header">
          <button class="btn btn-ghost btn-sm" onclick="Router.back()">← Back</button>
          <div id="list-project-title" style="font-size:var(--text-lg);font-weight:var(--font-bold)"></div>
          <div class="flex-1"></div>
          <button class="btn btn-primary btn-sm" onclick="ListView._newTaskModal()">+ New Task</button>
        </div>
        <div class="tabs" id="list-tabs"></div>
        <div style="flex:1;overflow:auto;padding:var(--space-4) var(--space-6)">
          <div id="list-content"><div class="empty-state"><div class="spinner spinner-lg"></div></div></div>
        </div>
      </div>
    `;

    this._renderTabs(projectSlug, 'list');
    await this._load();
  },

  async _load() {
    try {
      const project = await Api.projects.get(this._slug);
      document.getElementById('list-project-title').textContent = project.name;
      State.set('currentProject', project);
      this._tasks = await Api.tasks.list(this._slug);
      this._renderTable();
    } catch (e) {
      document.getElementById('list-content').innerHTML = '<p class="text-muted">Failed to load tasks.</p>';
    }
  },

  _renderTable() {
    const tasks = this._sortedTasks();
    const sortIcon = (col) => this._sortCol === col ? (this._sortDir === 'asc' ? ' ↑' : ' ↓') : '';

    const rows = tasks.map(t => {
      const assignees = (t.assignees || []).slice(0,3).map(a =>
        `<div class="avatar avatar-sm" title="${a.full_name}" style="background:#6366f1">${a.initials}</div>`
      ).join('');
      const labels = (t.labels || []).slice(0,2).map(l =>
        `<span class="badge" style="background:${l.color}20;color:${l.color}">${l.name}</span>`
      ).join('');
      const due = t.due_date ? new Date(t.due_date).toLocaleDateString('en-US', {month:'short',day:'numeric'}) : '—';
      const priorityColor = { NONE:'#64748b', LOW:'#22c55e', MEDIUM:'#f59e0b', HIGH:'#ef4444', CRITICAL:'#7c3aed' };
      const p = t.priority || 'NONE';

      return `
        <tr>
          <td style="width:28px">
            <input type="checkbox" style="accent-color:var(--color-primary)">
          </td>
          <td>
            <span class="list-row-title" onclick="TaskModal.open('${t.id}')">${t.title}</span>
          </td>
          <td><div class="flex gap-1">${assignees}</div></td>
          <td>
            <span class="badge" style="background:${priorityColor[p]}20;color:${priorityColor[p]}">
              <span class="priority-dot" style="background:${priorityColor[p]}"></span>${p}
            </span>
          </td>
          <td>${t.is_completed ? '<span class="badge badge-success">Done</span>' : '<span class="badge badge-muted">Open</span>'}</td>
          <td><span${t.is_overdue ? ' style="color:var(--color-danger)"' : ''}>${due}</span></td>
          <td><div class="flex gap-1 flex-wrap">${labels}</div></td>
        </tr>
      `;
    }).join('');

    document.getElementById('list-content').innerHTML = `
      <table class="list-table">
        <thead>
          <tr>
            <th style="width:28px"></th>
            <th onclick="ListView._sort('title')" style="min-width:200px">Task${sortIcon('title')}</th>
            <th onclick="ListView._sort('assignees')">Assignees${sortIcon('assignees')}</th>
            <th onclick="ListView._sort('priority')">Priority${sortIcon('priority')}</th>
            <th onclick="ListView._sort('status')">Status${sortIcon('status')}</th>
            <th onclick="ListView._sort('due_date')">Due Date${sortIcon('due_date')}</th>
            <th>Labels</th>
          </tr>
        </thead>
        <tbody>${rows || '<tr><td colspan="7" style="text-align:center;padding:var(--space-8);color:var(--text-muted)">No tasks yet.</td></tr>'}</tbody>
      </table>
    `;
  },

  _sort(col) {
    if (this._sortCol === col) {
      this._sortDir = this._sortDir === 'asc' ? 'desc' : 'asc';
    } else {
      this._sortCol = col;
      this._sortDir = 'asc';
    }
    this._renderTable();
  },

  _sortedTasks() {
    return [...this._tasks].sort((a, b) => {
      let aVal = a[this._sortCol] || '';
      let bVal = b[this._sortCol] || '';
      if (this._sortDir === 'desc') [aVal, bVal] = [bVal, aVal];
      return String(aVal).localeCompare(String(bVal));
    });
  },

  _newTaskModal() {
    const board = State.get('board');
    const columnsHtml = (board?.columns || []).map(c =>
      `<option value="${c.id}">${c.name}</option>`
    ).join('');
    Modal.open({
      id: 'new-task',
      title: 'New Task',
      size: 'sm',
      content: `
        <div class="input-group" style="margin-bottom:var(--space-4)">
          <label class="input-label">Title</label>
          <input class="input" id="new-task-title" placeholder="Task title..." autofocus>
        </div>
        <div class="input-group">
          <label class="input-label">Column</label>
          <select class="sidebar-select" id="new-task-column">${columnsHtml || '<option>No columns</option>'}</select>
        </div>
      `,
      footer: `
        <button class="btn btn-secondary" onclick="Modal.close('new-task')">Cancel</button>
        <button class="btn btn-primary" onclick="ListView._createTask()">Create Task</button>
      `,
    });
  },

  async _createTask() {
    const title = document.getElementById('new-task-title')?.value?.trim();
    const columnId = document.getElementById('new-task-column')?.value;
    if (!title) return;
    try {
      const task = await Api.tasks.create(this._slug, { title, column_id: columnId });
      Modal.close('new-task');
      this._tasks.push(task);
      this._renderTable();
      Toast.success('Task created.');
    } catch (e) {}
  },

  _renderTabs(slug, active) {
    const tabsEl = document.getElementById('list-tabs');
    if (!tabsEl) return;
    const tabs = [
      { id: 'board', label: '📋 Board', href: `/projects/${slug}/board` },
      { id: 'list', label: '≡ List', href: `/projects/${slug}/list` },
      { id: 'timeline', label: '📅 Timeline', href: `/projects/${slug}/timeline` },
      { id: 'members', label: '👥 Members', href: `/projects/${slug}/members` },
    ];
    tabsEl.innerHTML = tabs.map(t =>
      `<button class="tab${t.id === active ? ' active' : ''}" onclick="Router.navigate('${t.href}')">${t.label}</button>`
    ).join('');
  },
};
