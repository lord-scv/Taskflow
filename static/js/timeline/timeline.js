/**
 * Timeline / Gantt View
 */
const TimelineView = {
  _slug: null,
  _tasks: [],
  _zoom: 'week', // day | week | month
  _today: new Date(),

  async render(projectSlug, container) {
    this._slug = projectSlug;
    this._today = new Date();
    container.innerHTML = `
      <div style="display:flex;flex-direction:column;height:calc(100vh - var(--navbar-height))">
        <div class="board-header">
          <button class="btn btn-ghost btn-sm" onclick="Router.back()">← Back</button>
          <div id="tl-project-title" style="font-size:var(--text-lg);font-weight:var(--font-bold)"></div>
          <div class="flex-1"></div>
          <div class="timeline-controls">
            <button class="timeline-zoom-btn${this._zoom==='day'?' active':''}" onclick="TimelineView._setZoom('day')">Day</button>
            <button class="timeline-zoom-btn${this._zoom==='week'?' active':''}" onclick="TimelineView._setZoom('week')">Week</button>
            <button class="timeline-zoom-btn${this._zoom==='month'?' active':''}" onclick="TimelineView._setZoom('month')">Month</button>
          </div>
        </div>
        <div class="tabs" id="tl-tabs"></div>
        <div id="tl-content" style="flex:1;overflow:hidden;padding:var(--space-4) var(--space-6)">
          <div class="empty-state"><div class="spinner spinner-lg"></div></div>
        </div>
      </div>
    `;

    this._renderTabs(projectSlug, 'timeline');
    await this._load();
  },

  async _load() {
    try {
      const project = await Api.projects.get(this._slug);
      document.getElementById('tl-project-title').textContent = project.name;
      this._tasks = await Api.tasks.list(this._slug);
      this._renderGantt();
    } catch (e) {
      document.getElementById('tl-content').innerHTML = '<p class="text-muted">Failed to load timeline.</p>';
    }
  },

  _setZoom(zoom) {
    this._zoom = zoom;
    document.querySelectorAll('.timeline-zoom-btn').forEach(btn => {
      btn.classList.toggle('active', btn.textContent.toLowerCase() === zoom);
    });
    this._renderGantt();
  },

  _renderGantt() {
    const content = document.getElementById('tl-content');
    const tasksWithDates = this._tasks.filter(t => t.due_date);
    const unscheduled = this._tasks.filter(t => !t.due_date);

    if (tasksWithDates.length === 0 && unscheduled.length === 0) {
      content.innerHTML = `<div class="empty-state"><span class="empty-state-icon">📅</span><p class="empty-state-title">No tasks yet</p></div>`;
      return;
    }

    // Determine date range
    const colWidthDay = 40;
    let colWidth = this._zoom === 'day' ? colWidthDay : this._zoom === 'week' ? 120 : 200;
    const today = this._today;

    // Get min/max dates
    const allDates = tasksWithDates.flatMap(t => [
      new Date(t.start_date || t.due_date),
      new Date(t.due_date)
    ]);
    const minDate = new Date(Math.min(today.getTime(), ...allDates.map(d => d.getTime())));
    const maxDate = new Date(Math.max(today.getTime() + 7*86400000, ...allDates.map(d => d.getTime())));

    // Align to period starts
    minDate.setHours(0,0,0,0);
    maxDate.setHours(23,59,59,999);

    const totalDays = Math.ceil((maxDate - minDate) / 86400000) + 7;
    const periods = this._getPeriods(minDate, totalDays);
    const totalWidth = periods.length * colWidth;

    const dayWidth = totalWidth / totalDays;
    const todayOffset = Math.floor((today - minDate) / 86400000) * dayWidth;

    const headerHtml = periods.map(p =>
      `<div class="timeline-date-col" style="width:${colWidth}px;flex-shrink:0">${p.label}</div>`
    ).join('');

    const labelsHtml = tasksWithDates.map(t =>
      `<div class="timeline-label-row" title="${t.title}">${t.title}</div>`
    ).join('');

    const barsHtml = tasksWithDates.map((t, i) => {
      const start = new Date(t.start_date || t.due_date);
      start.setHours(0,0,0,0);
      const end = new Date(t.due_date);
      end.setHours(23,59,59,999);
      const left = ((start - minDate) / 86400000) * dayWidth;
      const width = Math.max(((end - start) / 86400000) * dayWidth, 20);
      const top = i * 40 + 8;
      const color = this._priorityColor(t.priority);
      return `<div class="timeline-bar" style="left:${left}px;width:${width}px;top:${top}px;background:${color}" onclick="TaskModal.open('${t.id}')" title="${t.title}">
        <span class="timeline-bar-text">${t.title}</span>
      </div>`;
    }).join('');

    const rowLines = tasksWithDates.map((_, i) =>
      `<div style="position:absolute;left:0;right:0;top:${i * 40}px;height:40px;border-bottom:1px solid var(--border-subtle)"></div>`
    ).join('');

    content.innerHTML = `
      <div class="timeline-view" style="height:100%">
        <div class="timeline-body" style="height:100%">
          <div class="timeline-labels" style="height:100%">
            <div style="height:36px;background:var(--bg-elevated);border-bottom:1px solid var(--border-subtle)"></div>
            ${labelsHtml}
            ${unscheduled.length > 0 ? `
              <div style="padding:var(--space-3) var(--space-4);font-size:var(--text-xs);font-weight:var(--font-semibold);color:var(--text-muted);border-top:2px dashed var(--border-default);text-transform:uppercase;letter-spacing:0.05em">Unscheduled</div>
              ${unscheduled.map(t => `<div class="timeline-label-row" onclick="TaskModal.open('${t.id}')" style="cursor:pointer;opacity:0.6">${t.title}</div>`).join('')}
            ` : ''}
          </div>
          <div class="timeline-chart" style="overflow:auto;position:relative">
            <div style="min-width:${totalWidth}px;position:relative">
              <div class="timeline-grid-header" style="width:${totalWidth}px">${headerHtml}</div>
              <div style="position:relative;width:${totalWidth}px;height:${tasksWithDates.length * 40}px">
                ${rowLines}
                <div class="timeline-today-line" style="left:${todayOffset}px"></div>
                ${barsHtml}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  _getPeriods(startDate, totalDays) {
    const periods = [];
    const d = new Date(startDate);
    if (this._zoom === 'day') {
      for (let i = 0; i < totalDays; i++) {
        periods.push({ label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) });
        d.setDate(d.getDate() + 1);
      }
    } else if (this._zoom === 'week') {
      const weeks = Math.ceil(totalDays / 7);
      for (let i = 0; i < weeks; i++) {
        periods.push({ label: `Week of ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` });
        d.setDate(d.getDate() + 7);
      }
    } else {
      const months = Math.ceil(totalDays / 30);
      for (let i = 0; i < months; i++) {
        periods.push({ label: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) });
        d.setMonth(d.getMonth() + 1);
      }
    }
    return periods;
  },

  _priorityColor(p) {
    const c = { NONE: '#6366f1', LOW: '#22c55e', MEDIUM: '#f59e0b', HIGH: '#ef4444', CRITICAL: '#7c3aed' };
    return c[p] || c.NONE;
  },

  _renderTabs(slug, active) {
    const tabsEl = document.getElementById('tl-tabs');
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
