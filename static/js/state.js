/**
 * Taskflow Global State — Observable store.
 */
const State = (() => {
  let _state = {
    user: null,
    currentWorkspace: null,
    currentProject: null,
    board: null,
    notifications: [],
    unreadCount: 0,
    presenceUsers: [],
  };

  const _listeners = {};

  function get(key) {
    return key ? _state[key] : { ..._state };
  }

  function set(key, value) {
    _state[key] = value;
    ((_listeners[key] || []).concat(_listeners['*'] || [])).forEach(fn => fn(value, key));
  }

  function on(key, fn) {
    if (!_listeners[key]) _listeners[key] = [];
    _listeners[key].push(fn);
    return () => off(key, fn);
  }

  function off(key, fn) {
    if (_listeners[key]) {
      _listeners[key] = _listeners[key].filter(f => f !== fn);
    }
  }

  return { get, set, on, off };
})();
