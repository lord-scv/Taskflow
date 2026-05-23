/**
 * Taskflow API Client
 * Centralized fetch wrapper with JWT auth, error handling, and request helpers.
 */
const API_BASE = '/api/v1';

const Api = {
  _getToken() {
    return localStorage.getItem('tf_access_token');
  },

  _getHeaders(isFormData = false) {
    const headers = {};
    const token = this._getToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (!isFormData) headers['Content-Type'] = 'application/json';
    return headers;
  },

  async _request(method, path, body = null, isFormData = false) {
    const opts = {
      method,
      headers: this._getHeaders(isFormData),
    };
    if (body) {
      opts.body = isFormData ? body : JSON.stringify(body);
    }
    try {
      const res = await fetch(`${API_BASE}${path}`, opts);
      // Handle token refresh on 401
      if (res.status === 401) {
        const refreshed = await this._refreshToken();
        if (refreshed) {
          opts.headers = this._getHeaders(isFormData);
          const retry = await fetch(`${API_BASE}${path}`, opts);
          return this._handleResponse(retry);
        } else {
          State.set('user', null);
          localStorage.removeItem('tf_access_token');
          localStorage.removeItem('tf_refresh_token');
          Router.navigate('/login');
          return;
        }
      }
      return this._handleResponse(res);
    } catch (err) {
      Toast.error('Network error. Please check your connection.');
      throw err;
    }
  },

  async _handleResponse(res) {
    const text = await res.text();
    let data;
    try { data = JSON.parse(text); } catch { data = text; }
    if (!res.ok) {
      const msg = data?.message || data?.detail || 'An error occurred';
      Toast.error(msg);
      throw { status: res.status, data };
    }
    return data;
  },

  async _refreshToken() {
    const refresh = localStorage.getItem('tf_refresh_token');
    if (!refresh) return false;
    try {
      const res = await fetch(`${API_BASE}/auth/refresh/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh }),
      });
      if (res.ok) {
        const data = await res.json();
        localStorage.setItem('tf_access_token', data.access);
        return true;
      }
      return false;
    } catch { return false; }
  },

  get: (path) => Api._request('GET', path),
  post: (path, body) => Api._request('POST', path, body),
  patch: (path, body) => Api._request('PATCH', path, body),
  delete: (path) => Api._request('DELETE', path),
  upload: (path, formData) => Api._request('POST', path, formData, true),

  // Auth
  auth: {
    register: (data) => Api.post('/auth/register/', data),
    login: (data) => Api.post('/auth/login/', data),
    logout: (refresh) => Api.post('/auth/logout/', { refresh }),
    profile: () => Api.get('/auth/profile/'),
    checkEmail: (email) => Api.get(`/auth/check-email/?email=${encodeURIComponent(email)}`),
    resetRequest: (email) => Api.post('/auth/password/reset/', { email }),
    resetConfirm: (data) => Api.post('/auth/password/reset/confirm/', data),
  },

  // Workspaces
  workspaces: {
    list: () => Api.get('/workspaces/'),
    create: (data) => Api.post('/workspaces/', data),
    get: (id) => Api.get(`/workspaces/${id}/`),
    update: (id, data) => Api.patch(`/workspaces/${id}/`, data),
    members: (id) => Api.get(`/workspaces/${id}/members/`),
    addMember: (id, data) => Api.post(`/workspaces/${id}/members/`, data),
  },

  // Projects
  projects: {
    list: (archived = false) => Api.get(`/projects/?archived=${archived}`),
    create: (data) => Api.post('/projects/', data),
    get: (slug) => Api.get(`/projects/${slug}/`),
    update: (slug, data) => Api.patch(`/projects/${slug}/`, data),
    delete: (slug) => Api.delete(`/projects/${slug}/`),
    archive: (slug) => Api.post(`/projects/${slug}/archive/`, {}),
    members: (slug) => Api.get(`/projects/${slug}/members/`),
    invite: (slug, data) => Api.post(`/projects/${slug}/members/`, data),
    updateMember: (slug, memberId, data) => Api.patch(`/projects/${slug}/members/${memberId}/`, data),
    removeMember: (slug, memberId) => Api.delete(`/projects/${slug}/members/${memberId}/`),
  },

  // Board
  board: {
    get: (slug) => Api.get(`/projects/${slug}/board/`),
    createColumn: (slug, data) => Api.post(`/projects/${slug}/columns/`, data),
    updateColumn: (id, data) => Api.patch(`/boards/columns/${id}/`, data),
    deleteColumn: (id, force = false) => Api.delete(`/boards/columns/${id}/?force=${force}`),
    reorderColumns: (order) => Api.post('/boards/columns/reorder/', { order }),
  },

  // Tasks
  tasks: {
    list: (slug, params = {}) => {
      const q = new URLSearchParams(params).toString();
      return Api.get(`/projects/${slug}/tasks/${q ? '?' + q : ''}`);
    },
    create: (slug, data) => Api.post(`/projects/${slug}/tasks/`, data),
    get: (id) => Api.get(`/tasks/${id}/`),
    update: (id, data) => Api.patch(`/tasks/${id}/`, data),
    delete: (id) => Api.delete(`/tasks/${id}/`),
    move: (id, data) => Api.post(`/tasks/${id}/move/`, data),
    reorder: (order) => Api.post('/tasks/reorder/', { order }),
    addAssignee: (id, userId) => Api.post(`/tasks/${id}/assignees/`, { user_id: userId }),
    removeAssignee: (id, userId) => Api.delete(`/tasks/${id}/assignees/`, { user_id: userId }),
    addChecklist: (id, title) => Api.post(`/tasks/${id}/checklists/`, { title }),
    addChecklistItem: (checklistId, text) => Api.post(`/tasks/checklists/${checklistId}/items/`, { text }),
    updateChecklistItem: (itemId, data) => Api.patch(`/tasks/checklist-items/${itemId}/`, data),
    uploadAttachment: (id, formData) => Api.upload(`/tasks/${id}/attachments/`, formData),
    labels: (workspace) => Api.get(`/tasks/labels/?workspace=${workspace}`),
    createLabel: (workspace, data) => Api.post('/tasks/labels/', { workspace, ...data }),
  },

  // Comments
  comments: {
    list: (taskId) => Api.get(`/tasks/${taskId}/comments/`),
    create: (taskId, data) => Api.post(`/tasks/${taskId}/comments/`, data),
    update: (id, body) => Api.patch(`/comments/${id}/`, { body }),
    delete: (id) => Api.delete(`/comments/${id}/`),
    react: (id, emoji) => Api.post(`/comments/${id}/reactions/`, { emoji }),
  },

  // Notifications
  notifications: {
    list: () => Api.get('/notifications/'),
    markAllRead: () => Api.post('/notifications/read-all/', {}),
    markRead: (id) => Api.patch(`/notifications/${id}/`, {}),
  },
};
