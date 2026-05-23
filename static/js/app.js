/**
 * Taskflow App Entry Point
 * Defines routes and bootstraps the application.
 */

// ---- ROUTE DEFINITIONS ----

// Auth routes
Router.define('/login', (root) => Auth.renderLogin(root));
Router.define('/register', (root) => Auth.renderRegister(root));

// Home — workspace project list
Router.define('/', (root) => App.renderHome(root));
Router.define('/projects', (root) => App.renderHome(root));

// Project views
Router.define('/projects/:slug/board', (root, params) => App.renderProject(root, params.slug, 'board'));
Router.define('/projects/:slug/list', (root, params) => App.renderProject(root, params.slug, 'list'));
Router.define('/projects/:slug/timeline', (root, params) => App.renderProject(root, params.slug, 'timeline'));
Router.define('/projects/:slug/members', (root, params) => App.renderProject(root, params.slug, 'members'));

// ---- APP CONTROLLER ----

const App = {
  async init() {
    // Check auth
    const token = localStorage.getItem('tf_access_token');
    if (token) {
      try {
        const user = await Api.auth.profile();
        State.set('user', user);
      } catch (e) {
        localStorage.removeItem('tf_access_token');
        localStorage.removeItem('tf_refresh_token');
      }
    }

    // Initialize router
    Router.init();

    // If not logged in and not on auth pages, redirect
    const path = location.pathname;
    const publicPaths = ['/login', '/register', '/reset-password'];
    if (!State.get('user') && !publicPaths.some(p => path.startsWith(p))) {
      Router.navigate('/login', true);
    }
  },

  async renderHome(root) {
    if (!State.get('user')) { Router.navigate('/login'); return; }

    root.innerHTML = `
      <div style="display:flex;height:100vh;flex-direction:column">
        ${this._renderNavbar()}
        <div style="display:flex;flex:1;overflow:hidden;padding-top:var(--navbar-height)">
          ${this._renderSidebar()}
          <div style="flex:1;overflow-y:auto">
            <div class="page-header">
              <div>
                <h1 class="page-title">Projects</h1>
                <p class="page-subtitle">All your active projects</p>
              </div>
              <button class="btn btn-primary" onclick="App._showNewProject()">+ New Project</button>
            </div>
            <div class="project-grid" id="project-grid">
              <div class="empty-state" style="grid-column:1/-1"><div class="spinner spinner-lg"></div></div>
            </div>
          </div>
        </div>
      </div>
    `;

    this._initNavbar();
    await this._loadProjects();
  },

  async _loadProjects() {
    try {
      const projects = await Api.projects.list();
      const grid = document.getElementById('project-grid');
      if (!projects.length) {
        grid.innerHTML = `
          <div class="empty-state" style="grid-column:1/-1">
            <div class="empty-state-icon">📋</div>
            <div class="empty-state-title">No projects yet</div>
            <div class="empty-state-body">Create your first project to get started.</div>
            <button class="btn btn-primary" onclick="App._showNewProject()">+ New Project</button>
          </div>
        `;
        return;
      }
      grid.innerHTML = projects.map(p => `
        <div class="project-card" style="--project-color:${p.color}" onclick="Router.navigate('/projects/${p.slug}/board')">
          <div class="project-card-header">
            <div>
              <div class="project-card-name">${p.name}</div>
              <div class="project-card-meta">
                <span>👥 ${p.member_count}</span>
                ${p.due_date ? `<span>📅 ${new Date(p.due_date).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}</span>` : ''}
              </div>
            </div>
            <div class="project-color-dot" style="background:${p.color}"></div>
          </div>
          <div class="progress" style="margin-bottom:var(--space-3)">
            <div class="progress-bar${p.completion_percentage === 100 ? ' success' : ''}" style="width:${p.completion_percentage}%"></div>
          </div>
          <div style="display:flex;align-items:center;justify-content:space-between">
            <div class="avatar-group">
              ${(p.member_avatars || []).slice(0,4).map(a =>
                `<div class="avatar avatar-sm" title="${a.name}" style="background:#6366f1">${a.initials}</div>`
              ).join('')}
            </div>
            <span class="text-xs text-muted">${p.completion_percentage}% complete</span>
          </div>
        </div>
      `).join('');
    } catch (e) {
      document.getElementById('project-grid').innerHTML = '<p class="text-muted" style="grid-column:1/-1;text-align:center">Failed to load projects.</p>';
    }
  },

  async renderProject(root, slug, view) {
    if (!State.get('user')) { Router.navigate('/login'); return; }

    // Load project into state
    try {
      const [project, board] = await Promise.all([
        Api.projects.get(slug),
        view === 'board' ? Api.board.get(slug) : Promise.resolve(null),
      ]);
      State.set('currentProject', project);
      if (board) State.set('board', board);
    } catch (e) {
      root.innerHTML = `<div class="empty-state" style="height:100vh"><p class="text-muted">Project not found.</p></div>`;
      return;
    }

    root.innerHTML = `
      <div style="display:flex;height:100vh;flex-direction:column">
        ${this._renderNavbar()}
        <div style="flex:1;overflow:hidden;padding-top:var(--navbar-height)" id="project-view-container">
        </div>
      </div>
    `;

    this._initNavbar();
    const viewContainer = document.getElementById('project-view-container');

    if (view === 'board') {
      await Board.render(slug, viewContainer);
    } else if (view === 'list') {
      await ListView.render(slug, viewContainer);
    } else if (view === 'timeline') {
      await TimelineView.render(slug, viewContainer);
    } else if (view === 'members') {
      await this._renderMembers(slug, viewContainer);
    }
  },

  async _renderMembers(slug, container) {
    container.innerHTML = `
      <div style="display:flex;flex-direction:column">
        <div class="board-header">
          <button class="btn btn-ghost btn-sm" onclick="Router.back()">← Back</button>
          <div style="font-size:var(--text-lg);font-weight:var(--font-bold)">${State.get('currentProject')?.name || ''}</div>
          <div class="flex-1"></div>
          <button class="btn btn-primary btn-sm" onclick="App._showInviteMember('${slug}')">+ Invite Member</button>
        </div>
        <div class="tabs" id="mem-tabs"></div>
        <div class="members-grid" id="members-list"><div class="empty-state"><div class="spinner spinner-lg"></div></div></div>
      </div>
    `;

    // Tabs
    const tabsEl = document.getElementById('mem-tabs');
    const tabs = [
      { id: 'board', label: '📋 Board', href: `/projects/${slug}/board` },
      { id: 'list', label: '≡ List', href: `/projects/${slug}/list` },
      { id: 'timeline', label: '📅 Timeline', href: `/projects/${slug}/timeline` },
      { id: 'members', label: '👥 Members', href: `/projects/${slug}/members` },
    ];
    tabsEl.innerHTML = tabs.map(t =>
      `<button class="tab${t.id === 'members' ? ' active' : ''}" onclick="Router.navigate('${t.href}')">${t.label}</button>`
    ).join('');

    try {
      const members = await Api.projects.members(slug);
      const list = document.getElementById('members-list');
      list.innerHTML = members.map(m => `
        <div class="member-card">
          <div class="avatar avatar-lg" style="background:linear-gradient(135deg,#6366f1,#8b5cf6)">${m.user.initials}</div>
          <div class="member-info">
            <div class="member-name">${m.user.full_name}</div>
            <div class="member-email">${m.user.email}</div>
            <div class="member-joined">Joined ${new Date(m.joined_at).toLocaleDateString()}</div>
          </div>
          <span class="role-badge role-${m.role.toLowerCase()}">${m.role}</span>
        </div>
      `).join('');
    } catch (e) {
      document.getElementById('members-list').innerHTML = '<p class="text-muted">Failed to load members.</p>';
    }
  },

  _showNewProject() {
    Modal.open({
      id: 'new-project',
      title: 'New Project',
      size: 'sm',
      content: `
        <div class="input-group" style="margin-bottom:var(--space-4)">
          <label class="input-label">Project Name</label>
          <input class="input" id="np-name" placeholder="My Awesome Project" autofocus>
        </div>
        <div class="input-group" style="margin-bottom:var(--space-4)">
          <label class="input-label">Description (optional)</label>
          <textarea class="input" id="np-desc" style="height:80px" placeholder="What is this project about?"></textarea>
        </div>
        <div class="input-group" style="margin-bottom:var(--space-4)">
          <label class="input-label">Workspace</label>
          <input class="input" id="np-workspace" placeholder="workspace-slug">
        </div>
        <div class="input-group">
          <label class="input-label">Color</label>
          <input type="color" id="np-color" value="#6366f1" style="height:38px;width:100%;border-radius:var(--radius-md);cursor:pointer;border:1px solid var(--border-default);background:var(--bg-elevated)">
        </div>
      `,
      footer: `
        <button class="btn btn-secondary" onclick="Modal.close('new-project')">Cancel</button>
        <button class="btn btn-primary" onclick="App._createProject()">Create Project</button>
      `,
    });
  },

  async _createProject() {
    const name = document.getElementById('np-name')?.value?.trim();
    const desc = document.getElementById('np-desc')?.value?.trim();
    const workspace = document.getElementById('np-workspace')?.value?.trim();
    const color = document.getElementById('np-color')?.value;
    if (!name || !workspace) { Toast.warning('Project name and workspace are required.'); return; }
    try {
      const p = await Api.projects.create({ name, description: desc, color, workspace_slug: workspace });
      Modal.close('new-project');
      Toast.success('Project created!');
      Router.navigate(`/projects/${p.slug}/board`);
    } catch (e) {}
  },

  _showInviteMember(slug) {
    Modal.open({
      id: 'invite-member',
      title: 'Invite Member',
      size: 'sm',
      content: `
        <div class="input-group" style="margin-bottom:var(--space-4)">
          <label class="input-label">Email Address</label>
          <input class="input" id="invite-email" type="email" placeholder="teammate@company.com" autofocus>
        </div>
        <div class="input-group">
          <label class="input-label">Role</label>
          <select class="sidebar-select" id="invite-role">
            <option value="MEMBER">Member</option>
            <option value="ADMIN">Admin</option>
            <option value="VIEWER">Viewer</option>
          </select>
        </div>
      `,
      footer: `
        <button class="btn btn-secondary" onclick="Modal.close('invite-member')">Cancel</button>
        <button class="btn btn-primary" onclick="App._sendInvite('${slug}')">Send Invite</button>
      `,
    });
  },

  async _sendInvite(slug) {
    const email = document.getElementById('invite-email')?.value?.trim();
    const role = document.getElementById('invite-role')?.value;
    if (!email) return;
    try {
      await Api.projects.invite(slug, { email, role });
      Modal.close('invite-member');
      Toast.success('Invite sent!');
    } catch (e) {}
  },

  _renderNavbar() {
    const user = State.get('user');
    return `
      <nav class="navbar" id="app-navbar">
        <div class="navbar-brand" onclick="Router.navigate('/')" style="cursor:pointer">
          <div class="brand-icon">⚡</div>
          Taskflow
        </div>
        <div class="navbar-center"></div>
        <div class="navbar-actions">
          <div class="notif-bell dropdown" id="notif-bell-wrap">
            <button class="btn btn-ghost btn-icon" id="notif-bell-btn" aria-label="Notifications">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
              <span class="badge-count" id="notif-badge" style="display:none">0</span>
            </button>
          </div>
          <div class="dropdown" id="user-menu-wrap">
            <div class="avatar" style="cursor:pointer;background:linear-gradient(135deg,#6366f1,#8b5cf6)" id="user-avatar-btn" title="${user?.full_name || ''}">${user?.initials || '?'}</div>
          </div>
        </div>
      </nav>
    `;
  },

  _initNavbar() {
    const bellBtn = document.getElementById('notif-bell-btn');
    if (bellBtn) Notifications.init(bellBtn);

    const userBtn = document.getElementById('user-avatar-btn');
    if (userBtn) {
      const user = State.get('user');
      userBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        Dropdown.toggle(userBtn, [
          { icon: '👤', label: user?.full_name || 'Profile', disabled: true },
          'divider',
          { icon: '🏠', label: 'Home', action: () => Router.navigate('/') },
          'divider',
          { icon: '🚪', label: 'Sign Out', danger: true, action: () => App._logout() },
        ]);
      });
    }
  },

  _renderSidebar() {
    return `
      <aside class="sidebar">
        <div class="sidebar-section-title">Navigation</div>
        <div class="sidebar-link active" onclick="Router.navigate('/')">
          <svg class="link-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>
          All Projects
        </div>
        <div class="sidebar-link" onclick="Router.navigate('/?archived=true')">
          <svg class="link-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 8v13H3V8"/><path d="M1 3h22v5H1z"/><path d="M10 12h4"/></svg>
          Archived
        </div>
        <div class="sidebar-section-title" style="margin-top:var(--space-4)">Workspace</div>
        <div class="sidebar-link" onclick="App._showNewProject()">
          <svg class="link-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>
          New Project
        </div>
      </aside>
    `;
  },

  async _logout() {
    const refresh = localStorage.getItem('tf_refresh_token');
    try { await Api.auth.logout(refresh); } catch (e) {}
    localStorage.removeItem('tf_access_token');
    localStorage.removeItem('tf_refresh_token');
    State.set('user', null);
    Router.navigate('/login');
  },
};

// ---- BOOTSTRAP ----
document.addEventListener('DOMContentLoaded', () => App.init());
