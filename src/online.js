window.Flagbluff = window.Flagbluff || {};

(function (app) {
  const PEER_PREFIX = 'flagbluff-e1806-';
  const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  const online = {
    peer: null,
    conn: null,
    role: null,      // 'host' | 'guest' | null
    code: null,
    connected: false,
    handlers: {}
  };

  function generateCode() {
    let out = '';
    for (let i = 0; i < 4; i++) {
      out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    return out;
  }

  function cleanCode(raw) {
    return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  }

  function getInviteUrl(code) {
    const base = window.location.origin + window.location.pathname;
    return `${base}?room=${encodeURIComponent(code || online.code || '')}`;
  }

  function emit(event, payload) {
    const fn = online.handlers[event];
    if (typeof fn === 'function') fn(payload);
  }

  function teardown() {
    try { if (online.conn) online.conn.close(); } catch (_) {}
    try { if (online.peer) online.peer.destroy(); } catch (_) {}
    online.conn = null;
    online.peer = null;
    online.role = null;
    online.code = null;
    online.connected = false;
  }

  function attachConnection(conn) {
    online.conn = conn;

    conn.on('open', () => {
      online.connected = true;
      emit('connected', { role: online.role, code: online.code });
    });

    conn.on('data', (data) => {
      if (data && typeof data === 'object' && data.type) {
        emit('message', data);
      }
    });

    conn.on('close', () => {
      const wasConnected = online.connected;
      online.connected = false;
      online.conn = null;
      if (wasConnected) {
        emit('disconnected', { reason: 'Your rival disconnected.' });
      }
    });

    conn.on('error', () => {
      emit('error', { message: 'Connection lost. Please try creating a new room.' });
    });
  }

  function createRoom(requestedCode, retries = 3) {
    if (typeof window.Peer !== 'function') {
      emit('error', { message: 'Online library did not load. Check your connection and refresh.' });
      return;
    }

    teardown();
    const code = cleanCode(requestedCode) || generateCode();
    online.role = 'host';
    online.code = code;

    emit('status', { text: 'Creating room…', code });

    const peer = new window.Peer(`${PEER_PREFIX}${code}`, {
      debug: 0,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' }
        ]
      }
    });
    online.peer = peer;

    peer.on('open', () => {
      emit('hosting', { code, inviteUrl: getInviteUrl(code) });
    });

    peer.on('connection', (conn) => {
      if (online.conn && online.connected) {
        // Room already full
        conn.on('open', () => {
          conn.send({ type: 'full' });
          setTimeout(() => conn.close(), 120);
        });
        return;
      }
      attachConnection(conn);
    });

    peer.on('error', (err) => {
      if (err && err.type === 'unavailable-id' && retries > 0) {
        createRoom(generateCode(), retries - 1);
        return;
      }
      const msg = (err && err.type === 'network')
        ? 'Network issue reaching room server. Try again.'
        : 'Could not open room right now. Try again.';
      emit('error', { message: msg });
    });
  }

  function joinRoom(rawCode) {
    if (typeof window.Peer !== 'function') {
      emit('error', { message: 'Online library did not load. Check your connection and refresh.' });
      return;
    }

    const code = cleanCode(rawCode);
    if (code.length !== 4) {
      emit('error', { message: 'Enter a 4-letter room code (for example K7Q2).' });
      return;
    }

    teardown();
    online.role = 'guest';
    online.code = code;
    emit('status', { text: `Joining room ${code}…`, code });

    const peer = new window.Peer({
      debug: 0,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' }
        ]
      }
    });
    online.peer = peer;

    const timeout = setTimeout(() => {
      if (!online.connected) {
        emit('error', { message: `No response from room ${code}. Make sure the host kept the page open.` });
        teardown();
      }
    }, 12000);

    peer.on('open', () => {
      const conn = peer.connect(`${PEER_PREFIX}${code}`, { reliable: true });
      conn.on('open', () => clearTimeout(timeout));
      conn.on('error', () => clearTimeout(timeout));
      attachConnection(conn);
    });

    peer.on('error', (err) => {
      clearTimeout(timeout);
      if (err && err.type === 'peer-unavailable') {
        emit('error', { message: `Room ${code} not found. Check the code or ask the host to create a new room.` });
      } else {
        emit('error', { message: 'Could not connect to that room. Try again.' });
      }
      teardown();
    });
  }

  function send(msg) {
    if (online.conn && online.connected) {
      try {
        online.conn.send(msg);
        return true;
      } catch (_) {
        return false;
      }
    }
    return false;
  }

  app.online = {
    setHandlers(handlers) {
      online.handlers = handlers || {};
    },
    createRoom,
    joinRoom,
    send,
    leave: teardown,
    getInviteUrl,
    cleanCode,
    generateCode,
    get state() {
      return {
        role: online.role,
        code: online.code,
        connected: online.connected
      };
    }
  };
})(window.Flagbluff);
