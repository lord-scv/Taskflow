/**
 * Client-side Router — SPA navigation using History API.
 */
const Router = (() => {
  const _routes = [];
  let _currentPath = null;

  function define(pattern, handler) {
    _routes.push({ pattern, handler });
  }

  function navigate(path, replace = false) {
    if (replace) {
      history.replaceState({}, '', path);
    } else {
      history.pushState({}, '', path);
    }
    _route(path);
  }

  function back() {
    history.back();
  }

  function _route(path) {
    _currentPath = path;
    const root = document.getElementById('page-root');

    for (const { pattern, handler } of _routes) {
      const match = _match(pattern, path);
      if (match) {
        Modal.closeAll?.();
        Board.destroy?.();
        root.innerHTML = '';
        handler(root, match.params);
        return;
      }
    }

    // 404
    root.innerHTML = `
      <div class="empty-state" style="height:100vh">
        <div class="empty-state-icon">🔍</div>
        <div class="empty-state-title">Page not found</div>
        <button class="btn btn-primary" onclick="Router.navigate('/')">Go Home</button>
      </div>
    `;
  }

  function _match(pattern, path) {
    const patternParts = pattern.split('/');
    const pathParts = path.split('?')[0].split('/');
    if (patternParts.length !== pathParts.length) return null;
    const params = {};
    for (let i = 0; i < patternParts.length; i++) {
      if (patternParts[i].startsWith(':')) {
        params[patternParts[i].slice(1)] = decodeURIComponent(pathParts[i]);
      } else if (patternParts[i] !== pathParts[i]) {
        return null;
      }
    }
    return { params };
  }

  function init() {
    window.addEventListener('popstate', () => _route(location.pathname));
    _route(location.pathname);
  }

  function current() { return _currentPath; }

  return { define, navigate, back, init, current };
})();
