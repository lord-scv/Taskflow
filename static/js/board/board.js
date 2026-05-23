/**
 * Board View — Kanban board rendering and management.
 */
const Board = (() => {
  let _projectSlug = null;
  let _boardData = null;
  let _socketHandlers = [];

  async function render(projectSlug, container) {
    _projectSlug = projectSlug;
    container.innerHTML = `
      <div class="board-wrapper" id="board-wrapper">
        <div class="board-header">
          <button class="btn btn-ghost btn-sm" onclick="Router.back()">← Back</button>
          <div id="board-project-title" style="font-size:var(--text-lg);font-weight:var(--font-bold)"></div>
          <div class="flex-1"></div>
          <div class="board-presence" id="board-presence"></div>
          <button class="btn btn-primary btn-sm" id="btn-new-task">+ New Task</button>
        </div>
        <!-- Tabs -->
        <div class="tabs" id="project-tabs"></div>
        <div class="board-scroll-container" id="board-columns"></div>
      </div>
    `;

    await _load();
    _setupSocket();
    _renderTabs(container, projectSlug, 'board');
  }

  async function _load() {
    const wrapper = document.getElementById('board-columns');
    wrapper.innerHTML = `<div class="empty-state"><div class="spinner spinner-lg"></div></div>`;
    try {
      _boardData = await Api.board.get(_projectSlug);
      document.getElementById('board-project-title').textContent = _boardData.project.name;
      _renderBoard();
    } catch (e) {
      wrapper.innerHTML = `<div class="empty-state"><p class="text-muted">Failed to load board.</p></div>`;
    }
  }

  function _renderBoard() {
    const wrapper = document.getElementById('board-columns');
    wrapper.innerHTML = '';

    DragDrop.init(_handleCardDrop);

    (_boardData.columns || []).forEach(col => {
      wrapper.appendChild(_renderColumn(col));
    });

    // Add Column button
    const addBtn = document.createElement('button');
    addBtn.className = 'add-column-btn';
    addBtn.title = 'Add Column';
    addBtn.innerHTML = '+';
    addBtn.addEventListener('click', _promptAddColumn);
    wrapper.appendChild(addBtn);
  }

  function _renderColumn(col) {
    const taskCount = col.tasks?.length || 0;
    const wipBadge = col.wip_limit
      ? `<span class="column-wip-badge column-wip-${col.wip_status}">${taskCount}/${col.wip_limit}</span>`
      : `<span class="column-task-count">${taskCount}</span>`;

    const colEl = document.createElement('div');
    colEl.className = 'board-column';
    colEl.dataset.columnId = col.id;
    colEl.innerHTML = `
      <div class="column-header">
        <span class="column-color-bar" style="background:${col.color}"></span>
        <span class="column-name" contenteditable="true" spellcheck="false">${col.name}</span>
        ${wipBadge}
        <button class="btn btn-ghost btn-icon btn-sm column-menu-btn" title="Column menu">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>
        </button>
      </div>
      <div class="column-tasks" data-column-id="${col.id}"></div>
      <div class="column-footer">
        <button class="quick-add-btn" data-column-id="${col.id}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>
          Add task
        </button>
      </div>
    `;

    // Render tasks
    const tasksEl = colEl.querySelector('.column-tasks');
    (col.tasks || []).forEach(task => {
      task.columnId = col.id;
      const cardEl = Card.render(task);
      DragDrop.makeDraggable(cardEl, { id: task.id, columnId: col.id });
      tasksEl.appendChild(cardEl);
    });

    // Column name inline edit
    const nameEl = colEl.querySelector('.column-name');
    nameEl.addEventListener('blur', () => _renameColumn(col.id, nameEl.textContent.trim()));
    nameEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); nameEl.blur(); }
      if (e.key === 'Escape') { nameEl.textContent = col.name; nameEl.blur(); }
    });

    // Column menu
    colEl.querySelector('.column-menu-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      Dropdown.toggle(e.currentTarget, [
        { icon: '✏️', label: 'Rename', action: () => nameEl.focus() },
        { icon: '🔢', label: 'Set WIP Limit', action: () => _setWipLimit(col) },
        'divider',
        { icon: '🗑️', label: 'Delete Column', danger: true, action: () => _deleteColumn(col) },
      ]);
    });

    // Quick add
    colEl.querySelector('.quick-add-btn').addEventListener('click', (e) => _quickAdd(e, col.id));

    return colEl;
  }

  async function _handleCardDrop({ taskId, fromColumnId, toColumnId, position }) {
    // Optimistic: update DOM immediately
    const card = document.querySelector(`[data-task-id="${taskId}"]`);
    const targetList = document.querySelector(`.column-tasks[data-column-id="${toColumnId}"]`);
    if (card && targetList) {
      const children = [...targetList.querySelectorAll('.task-card')];
      if (position >= children.length) {
        targetList.appendChild(card);
      } else {
        targetList.insertBefore(card, children[position]);
      }
      card.dataset.columnId = toColumnId;
    }

    try {
      await Api.tasks.move(taskId, { column_id: toColumnId, position });
      // Broadcast to socket
      Socket.send('task.moved', { task_id: taskId, from_column_id: fromColumnId, to_column_id: toColumnId, position });
    } catch (e) {
      Toast.error('Failed to move task. Reloading board.');
      _load();
    }
  }

  async function _renameColumn(id, name) {
    if (!name) return;
    try {
      await Api.board.updateColumn(id, { name });
    } catch (e) { }
  }

  async function _deleteColumn(col) {
    Modal.confirm({
      title: 'Delete Column',
      message: `Delete "${col.name}"? All tasks in this column will also be removed.`,
      confirmText: 'Delete',
      danger: true,
      onConfirm: async () => {
        try {
          await Api.board.deleteColumn(col.id, true);
          document.querySelector(`[data-column-id="${col.id}"].board-column`)?.remove();
          Toast.success('Column deleted.');
        } catch (e) { }
      }
    });
  }

  async function _setWipLimit(col) {
    const limit = prompt('Set WIP limit (leave blank to remove):', col.wip_limit || '');
    if (limit === null) return;
    await Api.board.updateColumn(col.id, { wip_limit: limit ? parseInt(limit) : null });
    _load();
  }

  async function _promptAddColumn() {
    const name = prompt('New column name:');
    if (!name) return;
    try {
      const col = await Api.board.createColumn(_projectSlug, { name, color: '#6366f1' });
      if (_boardData) _boardData.columns.push({ ...col, tasks: [] });
      _renderBoard();
      Toast.success('Column added.');
    } catch (e) { }
  }

  async function _quickAdd(e, columnId) {
    const footer = e.currentTarget.closest('.column-footer');
    const btn = footer.querySelector('.quick-add-btn');
    btn.style.display = 'none';

    const input = document.createElement('input');
    input.className = 'quick-add-input';
    input.placeholder = 'Task title...';
    footer.appendChild(input);
    input.focus();

    async function submit() {
      const title = input.value.trim();
      input.remove();
      btn.style.display = '';
      if (!title) return;
      try {
        const task = await Api.tasks.create(_projectSlug, { title, column_id: columnId });
        const taskList = document.querySelector(`.column-tasks[data-column-id="${columnId}"]`);
        task.columnId = columnId;
        const cardEl = Card.render(task);
        DragDrop.makeDraggable(cardEl, { id: task.id, columnId });
        taskList.appendChild(cardEl);
        Toast.success('Task created.');
        Socket.send('task.created', { task });
      } catch (e) { }
    }

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submit();
      if (e.key === 'Escape') { input.remove(); btn.style.display = ''; }
    });
    input.addEventListener('blur', submit);
  }

  function _renderTabs(container, slug, active) {
    const tabsEl = document.getElementById('project-tabs');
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
  }

  function _setupSocket() {
    // Clear old handlers
    _socketHandlers.forEach(h => h());
    _socketHandlers = [];

    Socket.connect(_projectSlug);

    // Handle incoming task.moved from other users
    _socketHandlers.push(Socket.on('task.moved', (msg) => {
      const { payload, actor } = msg;
      const card = document.querySelector(`[data-task-id="${payload.task_id}"]`);
      const targetList = document.querySelector(`.column-tasks[data-column-id="${payload.to_column_id}"]`);
      const myId = State.get('user')?.id;
      if (actor?.id !== myId && card && targetList) {
        targetList.appendChild(card);
      }
    }));

    _socketHandlers.push(Socket.on('user.presence', (msg) => {
      const { payload } = msg;
      _updatePresence(payload);
    }));
  }

  function _updatePresence(payload) {
    const el = document.getElementById('board-presence');
    if (!el) return;
    const presenceList = State.get('presenceUsers') || [];
    if (payload.event === 'join') {
      if (!presenceList.find(u => u.id === payload.user.id)) {
        presenceList.push(payload.user);
      }
    } else if (payload.event === 'leave') {
      const idx = presenceList.findIndex(u => u.id === payload.user?.id);
      if (idx >= 0) presenceList.splice(idx, 1);
    }
    State.set('presenceUsers', presenceList);
    el.innerHTML = presenceList.slice(0, 5).map(u =>
      `<div class="avatar avatar-sm" title="${u.name}" style="background:linear-gradient(135deg,#6366f1,#8b5cf6)">${u.initials}</div>`
    ).join('');
  }

  function destroy() {
    _socketHandlers.forEach(h => h());
    _socketHandlers = [];
    Socket.disconnect();
  }

  return { render, destroy };
})();
