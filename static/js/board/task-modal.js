/**
 * Task Detail Modal — Full two-panel task editor.
 */
const TaskModal = {
  _taskId: null,
  _saveTimer: null,
  _projectMembers: [],

  async open(taskId) {
    this._taskId = taskId;
    Modal.open({
      id: 'task-detail',
      title: 'Loading...',
      size: 'xl',
      content: `<div class="flex items-center justify-center" style="height:400px"><div class="spinner spinner-lg"></div></div>`,
    });
    await this._load();
  },

  async _load() {
    try {
      const [task, comments] = await Promise.all([
        Api.tasks.get(this._taskId),
        Api.comments.list(this._taskId),
      ]);
      this._render(task, comments);
    } catch (e) {
      Modal.updateBody('task-detail', '<p class="text-muted">Failed to load task.</p>');
    }
  },

  _render(task, comments) {
    const project = State.get('currentProject');
    const priorityOptions = ['NONE','LOW','MEDIUM','HIGH','CRITICAL'].map(p =>
      `<option value="${p}"${task.priority === p ? ' selected' : ''}>${p}</option>`
    ).join('');

    const activitiesHtml = (task.activities || []).slice(0, 10).map(a => `
      <div class="activity-item">
        <div class="avatar avatar-sm" style="background:#6366f1">${a.actor?.initials || '?'}</div>
        <div class="activity-content">
          <strong>${a.actor?.full_name || 'Someone'}</strong> ${this._describeActivity(a)}
          <span class="activity-time"> · ${this._relativeTime(a.created_at)}</span>
        </div>
      </div>
    `).join('');

    const checklistsHtml = (task.checklists || []).map(cl => this._renderChecklist(cl)).join('');
    const attachmentsHtml = (task.attachments || []).map(a => this._renderAttachment(a)).join('');
    const commentsHtml = this._renderComments(comments || []);

    const subtasksHtml = (task.subtasks || []).length > 0
      ? `<div style="margin-top:var(--space-4)">
          <div class="sidebar-field-label" style="margin-bottom:var(--space-2)">Subtasks</div>
          ${task.subtasks.map(s => `
            <div style="display:flex;align-items:center;gap:var(--space-2);padding:var(--space-1) 0;font-size:var(--text-xs)">
              <span>${s.is_completed ? '✅' : '○'}</span>
              <span class="truncate" style="cursor:pointer" onclick="TaskModal.open('${s.id}')">${this._escape(s.title)}</span>
            </div>
          `).join('')}
        </div>`
      : '';

    const content = `
      <div class="task-detail-modal">
        <!-- MAIN PANEL -->
        <div class="task-main-panel">
          <div class="task-main-scroll">
            <!-- Title -->
            <div id="task-title-edit"
              class="task-title-editable"
              contenteditable="true"
              spellcheck="false"
              aria-label="Task title"
            >${this._escape(task.title)}</div>

            <!-- Description -->
            <div class="task-description-area">
              <div class="description-tabs">
                <span class="desc-tab active" id="desc-tab-edit" onclick="TaskModal._switchDescTab('edit')">Write</span>
                <span class="desc-tab" id="desc-tab-preview" onclick="TaskModal._switchDescTab('preview')">Preview</span>
              </div>
              <textarea class="task-desc-input" id="task-desc-input" placeholder="Add a description (supports Markdown)...">${task.description || ''}</textarea>
              <div class="task-desc-preview hidden" id="task-desc-preview"></div>
            </div>

            <!-- Checklists -->
            <div class="checklist-section" id="checklists-container">
              ${checklistsHtml}
              <button class="btn btn-ghost btn-sm" style="margin-top:var(--space-2)" onclick="TaskModal._addChecklist()">
                + Add Checklist
              </button>
            </div>

            <!-- Attachments -->
            <div style="margin-top:var(--space-5)">
              <div class="flex items-center justify-between" style="margin-bottom:var(--space-2)">
                <span class="sidebar-field-label">Attachments</span>
                <label class="btn btn-ghost btn-sm" style="cursor:pointer">
                  📎 Attach File
                  <input type="file" hidden multiple id="attachment-input">
                </label>
              </div>
              <div id="attachments-list">${attachmentsHtml}</div>
            </div>

            <!-- Comments -->
            <div class="comments-section">
              <div class="sidebar-field-label" style="margin-bottom:var(--space-3)">Comments</div>
              <div class="comment-input-area">
                <div class="avatar">${this._currentUserInitials()}</div>
                <div style="flex:1">
                  <textarea class="comment-textarea" id="comment-input" placeholder="Add a comment… @mention teammates"></textarea>
                  <div class="flex gap-2" style="margin-top:var(--space-2)">
                    <button class="btn btn-primary btn-sm" onclick="TaskModal._submitComment()">Comment</button>
                  </div>
                </div>
              </div>
              <div id="comments-list">${commentsHtml}</div>
            </div>
          </div>
        </div>

        <!-- SIDEBAR PANEL -->
        <div class="task-sidebar-panel">
          <!-- Assignees -->
          <div class="sidebar-field">
            <div class="sidebar-field-label">Assignees</div>
            <div class="assignee-list" id="assignee-list">${this._renderAssignees(task.assignees || [])}</div>
            <button class="btn btn-ghost btn-sm" style="margin-top:var(--space-1)" onclick="TaskModal._pickAssignee('${task.id}')">
              + Add Assignee
            </button>
          </div>

          <div class="divider"></div>

          <!-- Status / Column -->
          <div class="sidebar-field">
            <div class="sidebar-field-label">Status</div>
            <select class="sidebar-select" id="task-column-select" onchange="TaskModal._changeColumn(this.value, '${task.id}')">
              ${this._getColumnOptions(task.column)}
            </select>
          </div>

          <!-- Priority -->
          <div class="sidebar-field">
            <div class="sidebar-field-label">Priority</div>
            <select class="sidebar-select" id="task-priority-select" onchange="TaskModal._changePriority(this.value)">
              ${priorityOptions}
            </select>
          </div>

          <!-- Due Date -->
          <div class="sidebar-field">
            <div class="sidebar-field-label">Due Date</div>
            <input type="datetime-local" class="input" id="task-due-date" value="${task.due_date ? new Date(task.due_date).toISOString().slice(0,16) : ''}" onchange="TaskModal._saveDueDate(this.value)">
          </div>

          <!-- Estimated / Logged Hours -->
          <div class="sidebar-field">
            <div class="sidebar-field-label">Estimated Hours</div>
            <input type="number" class="input" id="task-estimated" value="${task.estimated_hours || ''}" min="0" step="0.5" onchange="TaskModal._saveField('estimated_hours', this.value)">
          </div>

          <div class="divider"></div>

          <!-- Completion toggle -->
          <div class="sidebar-field">
            <label style="display:flex;align-items:center;gap:var(--space-2);cursor:pointer">
              <input type="checkbox" id="task-completed" ${task.is_completed ? 'checked' : ''} onchange="TaskModal._toggleComplete(this.checked)" style="accent-color:var(--color-primary);width:16px;height:16px">
              <span class="sidebar-field-label" style="text-transform:none">Mark as Complete</span>
            </label>
          </div>

          ${subtasksHtml}

          <div class="divider"></div>

          <!-- Activity Log -->
          <div class="sidebar-field">
            <div class="sidebar-field-label" style="margin-bottom:var(--space-2)">Activity</div>
            <div class="activity-log">${activitiesHtml || '<span style="font-size:var(--text-xs);color:var(--text-muted)">No activity yet.</span>'}</div>
          </div>
        </div>
      </div>
    `;

    Modal.updateBody('task-detail', content);
    document.querySelector('#modal-task-detail .modal-title, .modal-title')?.remove?.();

    this._bindEvents(task);
  },

  _bindEvents(task) {
    // Title auto-save
    const titleEl = document.getElementById('task-title-edit');
    if (titleEl) {
      titleEl.addEventListener('input', () => {
        clearTimeout(this._saveTimer);
        this._saveTimer = setTimeout(() => {
          this._saveField('title', titleEl.textContent.trim());
        }, 1000);
      });
      titleEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); titleEl.blur(); }
        if (e.key === 'Escape') { titleEl.blur(); }
      });
    }

    // Description auto-save
    const descEl = document.getElementById('task-desc-input');
    if (descEl) {
      descEl.addEventListener('input', () => {
        clearTimeout(this._descTimer);
        this._descTimer = setTimeout(() => {
          this._saveField('description', descEl.value);
        }, 1000);
      });
    }

    // Attachment upload
    const attachInput = document.getElementById('attachment-input');
    if (attachInput) {
      attachInput.addEventListener('change', async (e) => {
        const files = e.target.files;
        for (const file of files) {
          const fd = new FormData();
          fd.append('file', file);
          try {
            const att = await Api.tasks.uploadAttachment(task.id, fd);
            document.getElementById('attachments-list').insertAdjacentHTML('beforeend', this._renderAttachment(att));
            Toast.success('File attached.');
          } catch (e) {}
        }
      });
    }
  },

  _switchDescTab(tab) {
    const input = document.getElementById('task-desc-input');
    const preview = document.getElementById('task-desc-preview');
    const editTab = document.getElementById('desc-tab-edit');
    const previewTab = document.getElementById('desc-tab-preview');
    if (tab === 'preview') {
      preview.innerHTML = typeof marked !== 'undefined' ? marked.parse(input.value || '') : input.value;
      input.classList.add('hidden');
      preview.classList.remove('hidden');
      editTab.classList.remove('active');
      previewTab.classList.add('active');
    } else {
      input.classList.remove('hidden');
      preview.classList.add('hidden');
      editTab.classList.add('active');
      previewTab.classList.remove('active');
    }
  },

  async _saveField(field, value) {
    try {
      await Api.tasks.update(this._taskId, { [field]: value });
    } catch (e) {}
  },

  async _toggleComplete(checked) {
    await this._saveField('is_completed', checked);
  },

  async _changePriority(priority) {
    await this._saveField('priority', priority);
  },

  async _saveDueDate(value) {
    await this._saveField('due_date', value || null);
  },

  async _changeColumn(columnId, taskId) {
    try {
      await Api.tasks.move(taskId, { column_id: columnId, position: 0 });
      Toast.success('Status updated.');
    } catch (e) {}
  },

  _getColumnOptions(currentColumnId) {
    const board = State.get('board');
    if (!board?.columns) return '<option>Loading...</option>';
    return board.columns.map(c =>
      `<option value="${c.id}"${c.id === currentColumnId ? ' selected' : ''}>${c.name}</option>`
    ).join('');
  },

  async _pickAssignee(taskId) {
    const project = State.get('currentProject');
    if (!project) return;
    try {
      const members = await Api.projects.members(project.slug);
      const html = members.map(m => `
        <div class="flex items-center gap-2" style="padding:var(--space-2) 0;cursor:pointer" onclick="TaskModal._addAssignee('${taskId}', '${m.user.id}', '${this._escape(m.user.full_name)}', '${m.user.initials}')" id="pick-${m.user.id}">
          <div class="avatar avatar-sm" style="background:#6366f1">${m.user.initials}</div>
          <span style="font-size:var(--text-sm)">${m.user.full_name}</span>
        </div>
      `).join('');
      Modal.open({ id: 'pick-assignee', title: 'Add Assignee', size: 'sm', content: html });
    } catch (e) {}
  },

  async _addAssignee(taskId, userId, name, initials) {
    Modal.close('pick-assignee');
    try {
      await Api.tasks.addAssignee(taskId, userId);
      const list = document.getElementById('assignee-list');
      if (list) list.insertAdjacentHTML('beforeend', `
        <div class="assignee-chip" onclick="TaskModal._removeAssignee('${taskId}', '${userId}', this)">
          <div class="avatar avatar-sm" style="background:#6366f1">${initials}</div>
          <span>${name}</span>
          <span style="color:var(--color-danger)">×</span>
        </div>
      `);
      Toast.success('Assignee added.');
    } catch (e) {}
  },

  async _removeAssignee(taskId, userId, el) {
    try {
      await Api.tasks.removeAssignee(taskId, userId);
      el.remove();
    } catch (e) {}
  },

  _renderAssignees(assignees) {
    return assignees.map(a => `
      <div class="assignee-chip" onclick="TaskModal._removeAssignee('${this._taskId}', '${a.id}', this)">
        <div class="avatar avatar-sm" style="background:#6366f1">${a.initials}</div>
        <span>${a.full_name}</span>
        <span style="color:var(--color-danger)">×</span>
      </div>
    `).join('');
  },

  async _addChecklist() {
    const title = prompt('Checklist name:');
    if (!title) return;
    try {
      const cl = await Api.tasks.addChecklist(this._taskId, title);
      document.getElementById('checklists-container').insertAdjacentHTML('afterbegin', this._renderChecklist(cl));
    } catch (e) {}
  },

  _renderChecklist(cl) {
    const prog = cl.progress || { checked: 0, total: 0, percentage: 0 };
    const itemsHtml = (cl.items || []).map(item => `
      <div class="checklist-item${item.is_checked ? ' checked' : ''}" id="cl-item-${item.id}">
        <input type="checkbox" ${item.is_checked ? 'checked' : ''} onchange="TaskModal._toggleChecklistItem('${item.id}', this.checked, this.closest('.checklist-item'))">
        <span class="checklist-item-text">${this._escape(item.text)}</span>
      </div>
    `).join('');

    return `
      <div class="checklist-block" id="checklist-${cl.id}">
        <div class="checklist-header">
          <span style="font-size:var(--text-sm);font-weight:var(--font-semibold)">${this._escape(cl.title)}</span>
          <span style="font-size:var(--text-xs);color:var(--text-muted)">${prog.checked}/${prog.total}</span>
          <div class="checklist-progress-bar">
            <div class="checklist-progress-fill" style="width:${prog.percentage}%"></div>
          </div>
        </div>
        <div class="checklist-items">${itemsHtml}</div>
        <div style="padding:var(--space-2) var(--space-4)">
          <button class="btn btn-ghost btn-sm" onclick="TaskModal._addChecklistItem('${cl.id}', this)">+ Add Item</button>
        </div>
      </div>
    `;
  },

  async _toggleChecklistItem(itemId, checked, itemEl) {
    try {
      await Api.tasks.updateChecklistItem(itemId, { is_checked: checked });
      if (checked) itemEl.classList.add('checked');
      else itemEl.classList.remove('checked');
    } catch (e) {}
  },

  async _addChecklistItem(checklistId, btn) {
    const text = prompt('Item text:');
    if (!text) return;
    try {
      const item = await Api.tasks.addChecklistItem(checklistId, text);
      const container = document.querySelector(`#checklist-${checklistId} .checklist-items`);
      if (container) {
        container.insertAdjacentHTML('beforeend', `
          <div class="checklist-item" id="cl-item-${item.id}">
            <input type="checkbox" onchange="TaskModal._toggleChecklistItem('${item.id}', this.checked, this.closest('.checklist-item'))">
            <span class="checklist-item-text">${this._escape(item.text)}</span>
          </div>
        `);
      }
    } catch (e) {}
  },

  _renderAttachment(att) {
    const size = att.file_size ? `${(att.file_size / 1024).toFixed(1)} KB` : '';
    return `
      <div class="flex items-center gap-3" style="padding:var(--space-2) 0;border-bottom:1px solid var(--border-subtle)">
        <span style="font-size:24px">${att.is_image ? '🖼️' : '📄'}</span>
        <div style="flex:1;min-width:0">
          <div style="font-size:var(--text-sm);font-weight:var(--font-medium);truncate">${this._escape(att.filename)}</div>
          <div style="font-size:var(--text-xs);color:var(--text-muted)">${size} · ${att.uploaded_by?.full_name || ''}</div>
        </div>
        ${att.url ? `<a href="${att.url}" download class="btn btn-ghost btn-sm">⬇ Download</a>` : ''}
      </div>
    `;
  },

  _renderComments(comments) {
    return comments.map(c => this._renderComment(c)).join('');
  },

  _renderComment(c) {
    const user = State.get('user');
    const isOwn = c.author?.id === user?.id;
    const reactionsHtml = (c.reactions || []).map(r =>
      `<span class="reaction-chip">${r.emoji} ${r.count}</span>`
    ).join('');

    const repliesHtml = (c.replies || []).map(r => this._renderComment(r)).join('');

    return `
      <div class="comment-item" id="comment-${c.id}">
        <div class="avatar">${c.author?.initials || '?'}</div>
        <div class="comment-body-wrapper">
          <div class="comment-header">
            <span class="comment-author">${c.author?.full_name || 'Unknown'}</span>
            <span class="comment-time">${this._relativeTime(c.created_at)}</span>
            ${c.is_edited ? '<span class="comment-edited">(edited)</span>' : ''}
          </div>
          <div class="comment-content">${c.is_deleted ? '<em style="color:var(--text-muted)">[deleted]</em>' : this._escape(c.body)}</div>
          <div class="reactions-row">${reactionsHtml}</div>
          <div class="comment-actions">
            <span class="comment-action-btn" onclick="TaskModal._addReaction('${c.id}')">😊 React</span>
            <span class="comment-action-btn" onclick="TaskModal._replyTo('${c.id}')">↩ Reply</span>
            ${isOwn ? `<span class="comment-action-btn" onclick="TaskModal._editComment('${c.id}')">Edit</span>` : ''}
            ${isOwn ? `<span class="comment-action-btn" style="color:var(--color-danger)" onclick="TaskModal._deleteComment('${c.id}')">Delete</span>` : ''}
          </div>
          ${repliesHtml ? `<div style="margin-top:var(--space-3);padding-left:var(--space-4);border-left:2px solid var(--border-subtle)">${repliesHtml}</div>` : ''}
        </div>
      </div>
    `;
  },

  async _submitComment(parentId = null) {
    const input = document.getElementById('comment-input');
    const body = input?.value?.trim();
    if (!body) return;
    try {
      const comment = await Api.comments.create(this._taskId, { body, parent_id: parentId });
      input.value = '';
      const list = document.getElementById('comments-list');
      list.insertAdjacentHTML('beforeend', this._renderComment(comment));
      Toast.success('Comment posted.');
    } catch (e) {}
  },

  async _deleteComment(commentId) {
    Modal.confirm({
      title: 'Delete Comment',
      message: 'This will permanently remove your comment.',
      confirmText: 'Delete',
      danger: true,
      onConfirm: async () => {
        try {
          await Api.comments.delete(commentId);
          document.getElementById(`comment-${commentId}`)?.remove();
          Toast.success('Comment deleted.');
        } catch (e) {}
      }
    });
  },

  async _addReaction(commentId) {
    const emojis = ['👍','👎','😄','🎉','❤️','🚀','👀','🙏'];
    const html = `<div class="flex" style="flex-wrap:wrap;gap:var(--space-2)">${emojis.map(e =>
      `<button class="btn btn-ghost" style="font-size:20px;padding:var(--space-2)" onclick="TaskModal._sendReaction('${commentId}','${e}')">${e}</button>`
    ).join('')}</div>`;
    Modal.open({ id: 'emoji-picker', title: 'Add Reaction', size: 'sm', content: html });
  },

  async _sendReaction(commentId, emoji) {
    Modal.close('emoji-picker');
    try {
      await Api.comments.react(commentId, emoji);
    } catch (e) {}
  },

  _replyTo(commentId) {
    const input = document.getElementById('comment-input');
    if (input) {
      input.focus();
      input.dataset.replyTo = commentId;
      input.placeholder = 'Write a reply...';
    }
  },

  async _editComment(commentId) {
    const el = document.getElementById(`comment-${commentId}`);
    const contentEl = el?.querySelector('.comment-content');
    if (!contentEl) return;
    const current = contentEl.textContent;
    const input = document.createElement('textarea');
    input.className = 'comment-textarea';
    input.value = current;
    input.style.minHeight = '60px';
    contentEl.replaceWith(input);
    input.focus();
    const save = async () => {
      const newBody = input.value.trim();
      if (newBody && newBody !== current) {
        try {
          const updated = await Api.comments.update(commentId, newBody);
          const newEl = document.createElement('div');
          newEl.className = 'comment-content';
          newEl.textContent = updated.body;
          input.replaceWith(newEl);
        } catch (e) { input.replaceWith(contentEl); }
      } else {
        input.replaceWith(contentEl);
      }
    };
    input.addEventListener('blur', save);
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape') input.replaceWith(contentEl); });
  },

  _currentUserInitials() {
    const user = State.get('user');
    return user?.initials || user?.full_name?.slice(0,2).toUpperCase() || '?';
  },

  _describeActivity(a) {
    const actions = {
      created: 'created this task',
      moved_column: `moved from <strong>${a.old_value}</strong> to <strong>${a.new_value}</strong>`,
      updated_title: `updated the title`,
      updated_description: 'updated the description',
      updated_priority: `changed priority to <strong>${a.new_value}</strong>`,
      assigned: `assigned <strong>${a.new_value}</strong>`,
    };
    return actions[a.action] || a.action.replace(/_/g, ' ');
  },

  _relativeTime(dateStr) {
    if (!dateStr) return '';
    const diff = Date.now() - new Date(dateStr).getTime();
    if (diff < 60000) return 'just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return `${Math.floor(diff / 86400000)}d ago`;
  },

  _escape(str) {
    return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  },
};
