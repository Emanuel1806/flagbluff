(function (app) {
  const { CARD_ORDER, CARDS, resolvePair, runnerSVG, sfx, audio, chooseAIMove, online } = app;

  const state = {
    mode: 'ai',      // 'ai' | 'local' | 'online'
    diff: 'smart',
    goal: 2,
    round: 1,
    phase: 'pick1',  // 'pick1' | 'pass' | 'pick2' | 'waiting' | 'reveal' | 'over'
    pendingCapture: false,
    p1: { pos: 0, score: 0, lastCard: null, picked: null, history: [] },
    p2: { pos: 0, score: 0, lastCard: null, picked: null, history: [] },
    selected: null
  };

  // Used strictly by Host during online mode to keep both picks secret until reveal
  const net = {
    hostPicked: null,
    guestPicked: null,
    roomGoal: 2
  };

  const el = (id) => document.getElementById(id);

  function syncAudioUI() {
    const sfxMuted = audio.isSfxMuted();
    const musicMuted = audio.isMusicMuted();
    el('iconSoundOn').classList.toggle('hidden', sfxMuted);
    el('iconSoundOff').classList.toggle('hidden', !sfxMuted);
    el('iconMusic').classList.toggle('is-muted', musicMuted);
    el('homeMusicLabel').textContent = musicMuted ? 'Music Off' : 'Music On';
    el('btnHomeMusic').classList.toggle('is-muted', musicMuted);
    el('btnMusic').classList.toggle('is-muted', musicMuted);
  }

  function unlockAudio() {
    audio.unlock();
    syncAudioUI();
  }

  function posToLeftPct(pos) {
    return 9 + (Math.max(0, Math.min(8, pos)) / 8) * 82;
  }

  function spawnPopup(actorId, text, bgColor) {
    const pop = document.createElement('div');
    pop.className = 'float-popup';
    pop.textContent = text;
    pop.style.background = bgColor;
    el(actorId).appendChild(pop);
    setTimeout(() => pop.remove(), 1250);
  }

  function spawnConfetti(yPct) {
    const pitch = el('arenaPitch');
    const colors = ['#facc15', '#60a5fa', '#f87171', '#34d399', '#22d3ee', '#ffffff'];
    for (let i = 0; i < 20; i++) {
      const bit = document.createElement('span');
      bit.className = 'confetti-bit';
      bit.style.left = '88%';
      bit.style.top = `${yPct}%`;
      bit.style.background = colors[i % colors.length];
      bit.style.setProperty('--dx', `${-Math.random() * 140 - 10}px`);
      bit.style.setProperty('--dy', `${(Math.random() - 0.5) * 120}px`);
      pitch.appendChild(bit);
      setTimeout(() => bit.remove(), 1150);
    }
  }

  function updateActor(who, fx = null, animClass = '') {
    const p = state[who];
    const actor = el(`${who}Actor`);
    const pole = el(`${who}FlagPole`);
    const hasFlag = p.pos >= 4;
    const team = who === 'p1' ? 'blue' : 'red';

    actor.innerHTML = runnerSVG(team, hasFlag, fx);
    actor.style.left = `${posToLeftPct(p.pos)}%`;

    actor.classList.remove('char-run', 'char-hit', 'char-jump', 'char-sneak', 'char-sprint');
    actor.classList.add('char-idle');
    if (fx === 'sneak') actor.classList.add('char-sneak');
    if (fx === 'sprint') actor.classList.add('char-sprint');
    if (animClass) {
      void actor.offsetWidth;
      actor.classList.add(animClass);
    }

    pole.style.opacity = hasFlag ? '0.2' : '1';
  }

  function renderMiniCard(cardId) {
    const c = CARDS[cardId];
    return `
      <div class="mini-card-inner ${c.colorClass}">
        <div class="card-icon mini-card-icon">${c.icon}</div>
        <div class="mini-card-name">${c.name}</div>
      </div>
    `;
  }

  function renderHand() {
    const active = state.phase === 'pick2' ? state.p2 : state.p1;
    const locked = state.phase === 'reveal' || state.phase === 'pass' || state.phase === 'waiting' || state.phase === 'over';
    const grid = el('handGrid');

    grid.innerHTML = CARD_ORDER.map((id) => {
      const c = CARDS[id];
      const rested = active.lastCard === id;
      const isSel = state.selected === id;
      return `
        <button type="button" data-card="${id}" ${rested || locked ? 'disabled' : ''}
          class="card-btn ${c.colorClass} ${isSel ? 'is-selected' : ''}">
          <div class="card-icon hand-icon">${c.icon}</div>
          <div class="hand-name">${c.name}</div>
          <span class="card-pill">${rested ? 'Rest' : c.tag}</span>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('button[data-card]').forEach((b) => {
      b.addEventListener('click', () => onCardTap(b.dataset.card));
    });
  }

  function renderPlayButton() {
    const btn = el('btnPlayCard');
    const txt = el('btnPlayText');

    if (state.phase === 'waiting') {
      btn.disabled = true;
      btn.classList.remove('play-glow');
      txt.textContent = 'WAITING FOR FRIEND…';
      return;
    }
    if (state.phase === 'reveal') {
      btn.disabled = false;
      btn.classList.add('play-glow');
      txt.textContent = state.pendingCapture ? 'NEXT FLAG RACE ▶' : 'NEXT ROUND ▶';
      return;
    }
    if (state.phase === 'over') {
      btn.disabled = true;
      btn.classList.remove('play-glow');
      txt.textContent = 'MATCH OVER';
      return;
    }
    if (!state.selected) {
      btn.disabled = true;
      btn.classList.remove('play-glow');
      txt.textContent = 'TAP A CARD ABOVE';
      return;
    }
    btn.disabled = false;
    btn.classList.add('play-glow');
    txt.textContent = `PLAY ${CARDS[state.selected].name.toUpperCase()} ▶`;
  }

  function renderAll(previewFx = null) {
    const local = state.mode === 'local';
    const isOnline = state.mode === 'online';

    el('scoreP1Label').textContent = local ? 'P1' : 'YOU';
    el('scoreP2Label').textContent = local ? 'P2' : (isOnline ? 'FRIEND' : 'AI');
    el('scoreText').textContent = `${state.p1.score} – ${state.p2.score}`;
    el('roundBadge').textContent = `Round ${state.round}`;

    const rivalName = local ? 'P2' : (isOnline ? 'FRIEND' : 'RIVAL');
    el('laneRivalTag').textContent = `${rivalName} · ${state.p2.pos}/8${state.p2.pos >= 4 ? ' ⚑' : ''}`;
    el('laneYouTag').textContent = `${local ? 'P1' : 'YOU'} · ${state.p1.pos}/8${state.p1.pos >= 4 ? ' ⚑' : ''}`;

    el('onlineRoomBanner').classList.toggle('hidden', !isOnline);
    if (isOnline) {
      const code = online.state.code || '----';
      el('onlineRoomLabel').textContent = `Live Room · ${code}`;
    }

    const showingP1 = local && state.phase === 'pick2';
    const restCard = showingP1 ? state.p1.lastCard : state.p2.lastCard;
    const notice = el('restingNotice');
    if (restCard) {
      notice.classList.remove('hidden');
      const label = local ? (showingP1 ? 'P1' : 'P2') : (isOnline ? 'Friend' : 'Rival');
      el('restingText').innerHTML = `${label} can’t play <strong>${CARDS[restCard].name}</strong> this turn`;
    } else {
      notice.classList.add('hidden');
    }

    if (state.phase !== 'reveal') {
      updateActor('p1', state.phase === 'pick1' ? previewFx : null);
      updateActor('p2', state.phase === 'pick2' ? previewFx : null);
    }

    renderHand();
    renderPlayButton();
  }

  function onCardTap(cardId) {
    unlockAudio();
    if (state.phase !== 'pick1' && state.phase !== 'pick2') return;
    const active = state.phase === 'pick2' ? state.p2 : state.p1;
    if (active.lastCard === cardId) return;

    if (state.selected === cardId) {
      onPlayButton();
      return;
    }
    state.selected = cardId;
    sfx.tap();

    const c = CARDS[cardId];
    el('verdictTitle').textContent = `${c.name} selected`;
    el('verdictDetail').textContent = `Beats ${c.beats.map((id) => CARDS[id].name).join(' & ')} · Loses to ${c.loses.map((id) => CARDS[id].name).join(' & ')}`;
    renderAll(cardId);
  }

  function onPlayButton() {
    unlockAudio();
    if (state.phase === 'reveal') {
      if (state.mode === 'online') {
        online.send({ type: 'nextRound', round: state.round });
      }
      startNextRound();
      return;
    }
    if (!state.selected) return;
    sfx.play();

    if (state.mode === 'online') {
      const card = state.selected;
      state.selected = null;
      state.p1.picked = card;
      state.phase = 'waiting';
      el('p1ReadyDot').classList.remove('hidden');
      el('verdictTitle').textContent = 'Move locked in!';
      el('verdictDetail').textContent = 'Waiting for your friend to pick…';

      if (online.state.role === 'host') {
        net.hostPicked = card;
        if (net.guestPicked) {
          tryHostReveal();
        } else {
          online.send({ type: 'rivalReady' });
          renderHand();
          renderPlayButton();
        }
      } else {
        online.send({ type: 'pick', card });
        renderHand();
        renderPlayButton();
      }
      return;
    }

    if (state.phase === 'pick1') {
      state.p1.picked = state.selected;
      state.selected = null;
      el('p1ReadyDot').classList.remove('hidden');
      if (state.mode === 'local') {
        state.phase = 'pass';
        el('passCurtain').classList.remove('hidden');
        renderAll();
      } else {
        state.p2.picked = chooseAIMove(state);
        el('p2ReadyDot').classList.remove('hidden');
        setTimeout(() => applyReveal(state.p1.picked, state.p2.picked), 180);
        renderHand();
        renderPlayButton();
      }
    } else if (state.phase === 'pick2') {
      state.p2.picked = state.selected;
      state.selected = null;
      el('p2ReadyDot').classList.remove('hidden');
      setTimeout(() => applyReveal(state.p1.picked, state.p2.picked), 160);
    }
  }

  function tryHostReveal() {
    if (!net.hostPicked || !net.guestPicked) return;
    const hCard = net.hostPicked;
    const gCard = net.guestPicked;
    net.hostPicked = null;
    net.guestPicked = null;

    // Host broadcasts both cards so both phones reveal simultaneously
    online.send({
      type: 'reveal',
      hostCard: hCard,
      guestCard: gCard,
      round: state.round
    });
    applyReveal(hCard, gCard);
  }

  // `myCard` is always rendered in the bottom (Blue) lane, `rivalCard` in the top (Red) lane
  function applyReveal(myCard, rivalCard) {
    state.phase = 'reveal';
    const res = resolvePair(myCard, rivalCard);

    state.p1.lastCard = myCard;
    state.p2.lastCard = rivalCard;
    state.p1.history.push(myCard);
    state.p2.history.push(rivalCard);

    const p1Back = el('p1CardBack');
    const p2Back = el('p2CardBack');
    p1Back.className = `flip-face flip-back ${res.winner === 'a' ? 'win-ring' : res.winner === 'b' ? 'lose-ring' : ''}`;
    p2Back.className = `flip-face flip-back ${res.winner === 'b' ? 'win-ring' : res.winner === 'a' ? 'lose-ring' : ''}`;
    p1Back.innerHTML = renderMiniCard(myCard);
    p2Back.innerHTML = renderMiniCard(rivalCard);
    sfx.flip();
    el('p1FlipCard').classList.add('is-revealed');
    el('p2FlipCard').classList.add('is-revealed');

    const p1Before = state.p1.pos;
    const p2Before = state.p2.pos;
    state.p1.pos = Math.max(0, Math.min(8, state.p1.pos + res.aDelta));
    state.p2.pos = Math.max(0, Math.min(8, state.p2.pos + res.bDelta));

    const p1Grab = p1Before < 4 && state.p1.pos >= 4;
    const p2Grab = p2Before < 4 && state.p2.pos >= 4;
    const p1Drop = p1Before >= 4 && state.p1.pos < 4;
    const p2Drop = p2Before >= 4 && state.p2.pos < 4;

    const p1Anim = res.aDelta < 0 ? 'char-hit' : (state.p1.pos >= 8 ? 'char-jump' : (res.aDelta > 0 ? 'char-run' : ''));
    const p2Anim = res.bDelta < 0 ? 'char-hit' : (state.p2.pos >= 8 ? 'char-jump' : (res.bDelta > 0 ? 'char-run' : ''));
    updateActor('p1', myCard, p1Anim);
    updateActor('p2', rivalCard, p2Anim);

    setTimeout(() => {
      el('p1Actor').classList.remove('char-run');
      el('p2Actor').classList.remove('char-run');
    }, 580);

    if (p1Drop) spawnPopup('p1Actor', 'DROPPED FLAG!', '#dc2626');
    else if (p1Grab) spawnPopup('p1Actor', 'FLAG GRABBED!', '#ca8a04');
    else if (res.aDelta > 0) spawnPopup('p1Actor', `+${res.aDelta}!`, '#16a34a');
    else if (res.aDelta < 0) spawnPopup('p1Actor', `${res.aDelta}!`, '#dc2626');
    else spawnPopup('p1Actor', 'BLOCKED', '#475569');

    if (p2Drop) spawnPopup('p2Actor', 'DROPPED FLAG!', '#16a34a');
    else if (p2Grab) spawnPopup('p2Actor', 'FLAG GRABBED!', '#dc2626');
    else if (res.bDelta > 0) spawnPopup('p2Actor', `+${res.bDelta}!`, '#dc2626');
    else if (res.bDelta < 0) spawnPopup('p2Actor', `${res.bDelta}!`, '#16a34a');
    else spawnPopup('p2Actor', 'BLOCKED', '#475569');

    const p1Scored = state.p1.pos >= 8;
    const p2Scored = state.p2.pos >= 8;
    state.pendingCapture = p1Scored || p2Scored;

    let title = res.headline;
    let detail = res.sub;
    const rivalLabel = state.mode === 'online' ? 'Friend' : 'Rival';

    if (p1Scored && p2Scored) {
      state.p1.score++;
      state.p2.score++;
      title = 'DOUBLE CAPTURE!';
      detail = 'Both runners scored!';
      spawnConfetti(27);
      spawnConfetti(75);
      sfx.score();
    } else if (p1Scored) {
      state.p1.score++;
      title = state.mode === 'local' ? 'PLAYER 1 SCORES!' : 'FLAG CAPTURED!';
      detail = 'New flag race next';
      spawnConfetti(75);
      sfx.score();
    } else if (p2Scored) {
      state.p2.score++;
      title = state.mode === 'local' ? 'PLAYER 2 SCORES!' : `${rivalLabel.toUpperCase()} SCORED!`;
      detail = 'New flag race next';
      spawnConfetti(27);
      sfx.lose();
    } else if (p1Drop || p2Drop) sfx.drop();
    else if (p1Grab || p2Grab) sfx.flag();
    else if (res.winner === 'a') sfx.win();
    else if (res.winner === 'b') sfx.lose();
    else sfx.tie();

    el('verdictTitle').textContent = title;
    el('verdictDetail').textContent = detail;
    renderAll();

    if (state.p1.score >= state.goal || state.p2.score >= state.goal) {
      setTimeout(showMatchOver, 950);
    }
  }

  function startNextRound() {
    if (state.phase === 'pick1' || state.phase === 'over') return;
    if (state.pendingCapture) {
      state.p1.pos = 0;
      state.p2.pos = 0;
      state.p1.lastCard = null;
      state.p2.lastCard = null;
      state.pendingCapture = false;
    }
    state.round++;
    state.phase = 'pick1';
    state.selected = null;
    state.p1.picked = null;
    state.p2.picked = null;
    net.hostPicked = null;
    net.guestPicked = null;

    el('p1FlipCard').classList.remove('is-revealed');
    el('p2FlipCard').classList.remove('is-revealed');
    el('p1ReadyDot').classList.add('hidden');
    el('p2ReadyDot').classList.add('hidden');
    el('verdictTitle').textContent = state.mode === 'local' ? 'Player 1: pick a card' : 'Pick a card below';
    el('verdictDetail').textContent = state.p1.pos >= 4 ? 'Carrying flag — dodge Guard & Trap!' : 'Tap a move to preview on your runner';
    renderAll();
  }

  function showMatchOver() {
    state.phase = 'over';
    const tie = state.p1.score === state.p2.score;
    const p1Won = state.p1.score > state.p2.score;
    const otherName = state.mode === 'online' ? 'FRIEND WINS' : 'RIVAL WINS';
    el('matchTitle').textContent = tie
      ? 'DRAW!'
      : state.mode === 'local'
        ? (p1Won ? 'PLAYER 1 WINS!' : 'PLAYER 2 WINS!')
        : (p1Won ? 'YOU WIN!' : otherName);
    el('matchStats').textContent = `${state.p1.score} – ${state.p2.score} captures in ${state.round} rounds`;
    el('matchModal').classList.remove('hidden');
    renderPlayButton();
  }

  function beginMatchScreen() {
    state.round = 1;
    state.phase = 'pick1';
    state.pendingCapture = false;
    state.selected = null;
    state.p1 = { pos: 0, score: 0, lastCard: null, picked: null, history: [] };
    state.p2 = { pos: 0, score: 0, lastCard: null, picked: null, history: [] };
    net.hostPicked = null;
    net.guestPicked = null;

    el('homeScreen').classList.add('hidden');
    el('gameScreen').classList.remove('hidden');
    el('onlineModal').classList.add('hidden');
    el('matchModal').classList.add('hidden');
    el('passCurtain').classList.add('hidden');
    el('disconnectModal').classList.add('hidden');
    el('p1FlipCard').classList.remove('is-revealed');
    el('p2FlipCard').classList.remove('is-revealed');
    el('p1ReadyDot').classList.add('hidden');
    el('p2ReadyDot').classList.add('hidden');
    el('p1SlotLabel').textContent = state.mode === 'local' ? 'P1' : 'YOU';
    el('p2SlotLabel').textContent = state.mode === 'local' ? 'P2' : (state.mode === 'online' ? 'FRIEND' : 'AI');
    el('verdictTitle').textContent = state.mode === 'local' ? 'Player 1: pick a card' : 'Pick a card below';
    el('verdictDetail').textContent = 'Tap a move to preview on your runner';
    sfx.play();
    renderAll();
  }

  function startLocalOrAI() {
    unlockAudio();
    if (online.state.connected) online.leave();
    // Restore selected offline mode from home buttons
    const activeBtn = document.querySelector('.home-mode.is-active');
    state.mode = activeBtn ? activeBtn.dataset.homeMode : 'ai';
    beginMatchScreen();
  }

  function goHome(leaveOnline = true) {
    if (leaveOnline) online.leave();
    el('gameScreen').classList.add('hidden');
    el('matchModal').classList.add('hidden');
    el('passCurtain').classList.add('hidden');
    el('disconnectModal').classList.add('hidden');
    el('homeScreen').classList.remove('hidden');
    syncHomePills();
  }

  function syncHomePills() {
    const modeForPills = state.mode === 'online' ? 'ai' : state.mode;
    document.querySelectorAll('.home-mode').forEach((b) => b.classList.toggle('is-active', b.dataset.homeMode === modeForPills));
    document.querySelectorAll('.home-diff').forEach((b) => b.classList.toggle('is-active', b.dataset.homeDiff === state.diff));
    document.querySelectorAll('.home-goal').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.homeGoal) === state.goal));
    el('homeDiffRow').classList.toggle('hidden', modeForPills !== 'ai');
  }

  function setOnlineStatus(text, kind = '') {
    const node = el('onlineStatus');
    node.textContent = text;
    node.className = 'online-status' + (kind ? ` is-${kind}` : '');
  }

  function buildGuide() {
    el('guideList').innerHTML = CARD_ORDER.map((id) => {
      const c = CARDS[id];
      return `
        <div class="guide-item ${c.colorClass}">
          <div class="card-icon guide-icon">${c.icon}</div>
          <div class="guide-body">
            <div class="guide-head">
              <span>${c.name}</span>
              <span class="card-pill">${c.tag}</span>
            </div>
            <div class="guide-desc">${c.summary}</div>
          </div>
        </div>
      `;
    }).join('');
  }

  // ---------- PeerJS Online Callbacks ----------
  online.setHandlers({
    status({ text }) {
      setOnlineStatus(text);
    },
    hosting({ code }) {
      el('hostPanel').classList.remove('hidden');
      el('roomCodeDisplay').textContent = code;
      el('hostWaitText').textContent = 'Waiting for your friend to join…';
      el('btnShareRoom').classList.toggle('hidden', typeof navigator.share !== 'function');
      setOnlineStatus(`Room ${code} is live! Share the link or code.`, 'ok');
    },
    connected({ role, code }) {
      state.mode = 'online';
      setOnlineStatus(`Connected in room ${code}! Starting…`, 'ok');
      if (role === 'host') {
        net.roomGoal = state.goal;
        online.send({ type: 'start', goal: state.goal });
        beginMatchScreen();
      }
      // Guest waits briefly for host's 'start' packet so goal count matches
    },
    message(msg) {
      if (msg.type === 'full') {
        setOnlineStatus('That room already has 2 players.', 'error');
        online.leave();
        return;
      }
      if (msg.type === 'start') {
        state.mode = 'online';
        state.goal = Number(msg.goal) || 2;
        beginMatchScreen();
        return;
      }
      if (msg.type === 'rivalReady') {
        el('p2ReadyDot').classList.remove('hidden');
        if (state.phase === 'pick1') {
          el('verdictDetail').textContent = 'Friend is ready — pick your card!';
        }
        return;
      }
      if (msg.type === 'pick' && online.state.role === 'host') {
        net.guestPicked = msg.card;
        el('p2ReadyDot').classList.remove('hidden');
        if (net.hostPicked) {
          tryHostReveal();
        } else {
          el('verdictDetail').textContent = 'Friend is ready — pick your card!';
        }
        return;
      }
      if (msg.type === 'reveal' && online.state.role === 'guest') {
        // Guest sees its own card at bottom (p1) and Host's card at top (p2)
        applyReveal(msg.guestCard, msg.hostCard);
        return;
      }
      if (msg.type === 'nextRound') {
        if (state.phase === 'reveal' && state.round === msg.round) {
          startNextRound();
        }
        return;
      }
      if (msg.type === 'rematch') {
        beginMatchScreen();
      }
    },
    disconnected({ reason }) {
      if (!el('gameScreen').classList.contains('hidden') && state.mode === 'online') {
        el('disconnectText').textContent = reason || 'Your friend left the match.';
        el('disconnectModal').classList.remove('hidden');
      } else {
        setOnlineStatus(reason || 'Disconnected.', 'error');
      }
    },
    error({ message }) {
      setOnlineStatus(message, 'error');
    }
  });

  // ---------- Event Listeners ----------
  el('btnStartGame').addEventListener('click', startLocalOrAI);
  el('btnBackHome').addEventListener('click', () => goHome(true));
  el('btnMatchMenu').addEventListener('click', () => goHome(true));
  el('btnDisconnectMenu').addEventListener('click', () => goHome(true));

  el('btnRematch').addEventListener('click', () => {
    unlockAudio();
    if (state.mode === 'online') {
      online.send({ type: 'rematch' });
    }
    beginMatchScreen();
  });

  el('btnPlayCard').addEventListener('click', onPlayButton);

  el('btnPassReady').addEventListener('click', () => {
    el('passCurtain').classList.add('hidden');
    state.phase = 'pick2';
    state.selected = null;
    el('verdictTitle').textContent = 'Player 2: pick a card';
    el('verdictDetail').textContent = 'Tap PLAY to flip both!';
    sfx.tap();
    renderAll();
  });

  document.querySelectorAll('.home-mode').forEach((b) => {
    b.addEventListener('click', () => {
      unlockAudio();
      state.mode = b.dataset.homeMode;
      syncHomePills();
      sfx.tap();
    });
  });
  document.querySelectorAll('.home-diff').forEach((b) => {
    b.addEventListener('click', () => {
      unlockAudio();
      state.diff = b.dataset.homeDiff;
      syncHomePills();
      sfx.tap();
    });
  });
  document.querySelectorAll('.home-goal').forEach((b) => {
    b.addEventListener('click', () => {
      unlockAudio();
      state.goal = Number(b.dataset.homeGoal);
      syncHomePills();
      sfx.tap();
    });
  });

  // Independent SFX & Music toggles
  el('btnMute').addEventListener('click', () => {
    audio.toggleMute();
    syncAudioUI();
  });
  el('btnMusic').addEventListener('click', () => {
    audio.toggleMusic();
    syncAudioUI();
  });
  el('btnHomeMusic').addEventListener('click', () => {
    audio.toggleMusic();
    syncAudioUI();
  });

  // Rules Modal
  const openGuide = () => { unlockAudio(); el('guideModal').classList.remove('hidden'); };
  el('btnGuide').addEventListener('click', openGuide);
  el('btnHomeGuide').addEventListener('click', openGuide);
  el('btnCloseGuide').addEventListener('click', () => el('guideModal').classList.add('hidden'));
  el('guideModal').addEventListener('click', (e) => { if (e.target === el('guideModal')) el('guideModal').classList.add('hidden'); });

  // Online Modal
  el('btnHomeOnline').addEventListener('click', () => {
    unlockAudio();
    el('onlineModal').classList.remove('hidden');
  });
  el('btnCloseOnline').addEventListener('click', () => {
    el('onlineModal').classList.add('hidden');
    if (online.state.role === 'host' && !online.state.connected) {
      online.leave();
      el('hostPanel').classList.add('hidden');
      setOnlineStatus('Peer-to-peer WebRTC via PeerJS · Keep this tab open while playing');
    }
  });
  el('onlineModal').addEventListener('click', (e) => {
    if (e.target === el('onlineModal')) el('btnCloseOnline').click();
  });

  el('btnCreateRoom').addEventListener('click', () => {
    unlockAudio();
    online.createRoom();
  });

  el('btnCopyCode').addEventListener('click', () => {
    const link = online.getInviteUrl();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(link).then(() => {
        setOnlineStatus('Invite link copied! Paste & text it to your friend.', 'ok');
      }).catch(() => {
        setOnlineStatus(`Share this link: ${link}`, 'ok');
      });
    } else {
      setOnlineStatus(`Share this link: ${link}`, 'ok');
    }
    sfx.tap();
  });

  el('btnShareRoom').addEventListener('click', () => {
    const link = online.getInviteUrl();
    if (navigator.share) {
      navigator.share({
        title: 'Flagbluff — Join my match!',
        text: `Play Flagbluff with me! Room code: ${online.state.code}`,
        url: link
      }).catch(() => {});
    }
  });

  el('btnJoinRoom').addEventListener('click', () => {
    unlockAudio();
    const code = el('joinInput').value;
    online.joinRoom(code);
  });

  el('joinInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') el('btnJoinRoom').click();
  });

  // Auto-open & prefill Join modal when someone taps a texted ?room=CODE link
  function checkInviteParam() {
    const params = new URLSearchParams(window.location.search);
    const roomParam = online.cleanCode(params.get('room'));
    if (roomParam.length === 4) {
      el('joinInput').value = roomParam;
      el('onlineModal').classList.remove('hidden');
      setOnlineStatus(`Invite detected for room ${roomParam}! Tap JOIN to play.`, 'ok');
    }
  }

  // Boot
  el('heroBlue').innerHTML = runnerSVG('blue', false, 'sprint');
  el('heroRed').innerHTML = runnerSVG('red', false, 'guard');
  buildGuide();
  syncHomePills();
  syncAudioUI();
  checkInviteParam();
})(window.Flagbluff);
