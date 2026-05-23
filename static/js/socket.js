/**
 * Taskflow WebSocket Client Manager
 * Handles connect/disconnect, event routing, and exponential backoff reconnect.
 */
const Socket = (() => {
  let _ws = null;
  let _projectSlug = null;
  let _reconnectAttempts = 0;
  let _reconnectTimer = null;
  let _handlers = {};
  let _connected = false;

  const MAX_RECONNECT_DELAY = 30000;
  const BASE_RECONNECT_DELAY = 1000;

  function connect(projectSlug) {
    _projectSlug = projectSlug;
    _reconnectAttempts = 0;
    _doConnect();
  }

  function _doConnect() {
    const token = localStorage.getItem('tf_access_token');
    if (!token || !_projectSlug) return;

    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const url = `${proto}://${location.host}/ws/projects/${_projectSlug}/board/?token=${token}`;

    _ws = new WebSocket(url);

    _ws.onopen = () => {
      _connected = true;
      _reconnectAttempts = 0;
      console.log('[Socket] Connected to board:', _projectSlug);
      _dispatch('__connected', {});
    };

    _ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        _dispatch(msg.type, msg);
      } catch (e) {
        console.warn('[Socket] Failed to parse message', event.data);
      }
    };

    _ws.onclose = (event) => {
      _connected = false;
      _dispatch('__disconnected', {});
      if (event.code !== 1000 && _projectSlug) {
        _scheduleReconnect();
      }
    };

    _ws.onerror = (err) => {
      console.warn('[Socket] Error:', err);
    };
  }

  function _scheduleReconnect() {
    if (_reconnectTimer) clearTimeout(_reconnectTimer);
    const delay = Math.min(BASE_RECONNECT_DELAY * Math.pow(2, _reconnectAttempts), MAX_RECONNECT_DELAY);
    _reconnectAttempts++;
    console.log(`[Socket] Reconnecting in ${delay}ms (attempt ${_reconnectAttempts})`);
    _reconnectTimer = setTimeout(() => {
      if (_projectSlug) _doConnect();
    }, delay);
  }

  function disconnect() {
    _projectSlug = null;
    if (_reconnectTimer) clearTimeout(_reconnectTimer);
    if (_ws) {
      _ws.close(1000);
      _ws = null;
    }
    _connected = false;
  }

  function send(type, payload) {
    if (_ws && _connected) {
      _ws.send(JSON.stringify({ type, payload }));
    }
  }

  function on(eventType, handler) {
    if (!_handlers[eventType]) _handlers[eventType] = [];
    _handlers[eventType].push(handler);
    return () => off(eventType, handler);
  }

  function off(eventType, handler) {
    if (_handlers[eventType]) {
      _handlers[eventType] = _handlers[eventType].filter(h => h !== handler);
    }
  }

  function _dispatch(type, data) {
    const handlers = _handlers[type] || [];
    const wildcards = _handlers['*'] || [];
    [...handlers, ...wildcards].forEach(fn => {
      try { fn(data); } catch (e) { console.error('[Socket] Handler error:', e); }
    });
  }

  function isConnected() { return _connected; }

  return { connect, disconnect, send, on, off, isConnected };
})();
