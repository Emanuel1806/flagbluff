(function (app) {
  const { CARD_ORDER, CARDS, resolvePair, runnerSVG, sfx, toggleMute, chooseAIMove } = app;

  const state = {
    mode: 'ai',
    diff: 'smart',
    goal: 2,
    round: 1,
    phase: 'pick1',
    pendingCapture: false,
    p1: { pos: 0, score: 0, lastCard: null, picked: null, history: [] },
    p2: { pos: 0, score: 0, lastCard: null, picked: null, history: [] },
    selected: null
  };

  const el = (id) => document.getElementById(id);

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
    const locked = state.phase === 'reveal' || state.phase === 'pass' || state.phase === 'over';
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
    el('scoreP1Label').textContent = local ? 'P1' : 'YOU';
    el('scoreP2Label').textContent = local ? 'P2' : 'AI';
    el('scoreText').textContent = `${state.p1.score} – ${state.p2.score}`;
    el('roundBadge').textContent = `Round ${state.round}`;

    el('laneRivalTag').textContent = `${local ? 'P2' : 'RIVAL'} · ${state.p2.pos}/8${state.p2.pos >= 4 ? ' ⚑' : ''}`;
    el('laneYouTag').textContent = `${local ? 'P1' : 'YOU'} · ${state.p1.pos}/8${state.p1.pos >= 4 ? ' ⚑' : ''}`;

    const showingP1 = local && state.phase === 'pick2';
    const restCard = showingP1 ? state.p1.lastCard : state.p2.lastCard;
    const notice = el('restingNotice');
    if (restCard) {
      notice.classList.remove('hidden');
      el('restingText').innerHTML = `${local ? (showingP1 ? 'P1' : 'P2') : 'Rival'} can’t play <strong>${CARDS[restCard].name}</strong> this turn`;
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
    if (state.phase === 'reveal') {
      startNextRound();
      return;
    }
    if (!state.selected) return;
    sfx.play();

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
        setTimeout(revealClash, 180);
        renderHand();
        renderPlayButton();
      }
    } else if (state.phase === 'pick2') {
      state.p2.picked = state.selected;
      state.selected = null;
      el('p2ReadyDot').classList.remove('hidden');
      setTimeout(revealClash, 160);
    }
  }

  function revealClash() {
    state.phase = 'reveal';
    const a = state.p1.picked;
    const b = state.p2.picked;
    const res = resolvePair(a, b);

    state.p1.lastCard = a;
    state.p2.lastCard = b;
    state.p1.history.push(a);
    state.p2.history.push(b);

    const p1Back = el('p1CardBack');
    const p2Back = el('p2CardBack');
    p1Back.className = `flip-face flip-back ${res.winner === 'a' ? 'win-ring' : res.winner === 'b' ? 'lose-ring' : ''}`;
    p2Back.className = `flip-face flip-back ${res.winner === 'b' ? 'win-ring' : res.winner === 'a' ? 'lose-ring' : ''}`;
    p1Back.innerHTML = renderMiniCard(a);
    p2Back.innerHTML = renderMiniCard(b);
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
    updateActor('p1', a, p1Anim);
    updateActor('p2', b, p2Anim);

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
      title = state.mode === 'local' ? 'PLAYER 2 SCORES!' : 'RIVAL SCORED!';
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
    el('matchTitle').textContent = tie
      ? 'DRAW!'
      : state.mode === 'local'
        ? (p1Won ? 'PLAYER 1 WINS!' : 'PLAYER 2 WINS!')
        : (p1Won ? 'YOU WIN!' : 'RIVAL WINS');
    el('matchStats').textContent = `${state.p1.score} – ${state.p2.score} captures in ${state.round} rounds`;
    el('matchModal').classList.remove('hidden');
    renderPlayButton();
  }

  function startMatch() {
    state.round = 1;
    state.phase = 'pick1';
    state.pendingCapture = false;
    state.selected = null;
    state.p1 = { pos: 0, score: 0, lastCard: null, picked: null, history: [] };
    state.p2 = { pos: 0, score: 0, lastCard: null, picked: null, history: [] };

    el('homeScreen').classList.add('hidden');
    el('gameScreen').classList.remove('hidden');
    el('matchModal').classList.add('hidden');
    el('passCurtain').classList.add('hidden');
    el('p1FlipCard').classList.remove('is-revealed');
    el('p2FlipCard').classList.remove('is-revealed');
    el('p1ReadyDot').classList.add('hidden');
    el('p2ReadyDot').classList.add('hidden');
    el('p1SlotLabel').textContent = state.mode === 'local' ? 'P1' : 'YOU';
    el('p2SlotLabel').textContent = state.mode === 'local' ? 'P2' : 'AI';
    el('verdictTitle').textContent = state.mode === 'local' ? 'Player 1: pick a card' : 'Pick a card below';
    el('verdictDetail').textContent = 'Tap a move to preview on your runner';
    sfx.play();
    renderAll();
  }

  function goHome() {
    el('gameScreen').classList.add('hidden');
    el('matchModal').classList.add('hidden');
    el('passCurtain').classList.add('hidden');
    el('homeScreen').classList.remove('hidden');
    syncHomePills();
  }

  function syncHomePills() {
    document.querySelectorAll('.home-mode').forEach((b) => b.classList.toggle('is-active', b.dataset.homeMode === state.mode));
    document.querySelectorAll('.home-diff').forEach((b) => b.classList.toggle('is-active', b.dataset.homeDiff === state.diff));
    document.querySelectorAll('.home-goal').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.homeGoal) === state.goal));
    el('homeDiffRow').classList.toggle('hidden', state.mode !== 'ai');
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

  // Event bindings
  el('btnStartGame').addEventListener('click', startMatch);
  el('btnBackHome').addEventListener('click', goHome);
  el('btnMatchMenu').addEventListener('click', goHome);
  el('btnRematch').addEventListener('click', startMatch);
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
    b.addEventListener('click', () => { state.mode = b.dataset.homeMode; syncHomePills(); sfx.tap(); });
  });
  document.querySelectorAll('.home-diff').forEach((b) => {
    b.addEventListener('click', () => { state.diff = b.dataset.homeDiff; syncHomePills(); sfx.tap(); });
  });
  document.querySelectorAll('.home-goal').forEach((b) => {
    b.addEventListener('click', () => { state.goal = Number(b.dataset.homeGoal); syncHomePills(); sfx.tap(); });
  });

  el('btnMute').addEventListener('click', () => {
    const isMuted = toggleMute();
    el('iconSoundOn').classList.toggle('hidden', isMuted);
    el('iconSoundOff').classList.toggle('hidden', !isMuted);
  });

  const openGuide = () => el('guideModal').classList.remove('hidden');
  const openOnline = () => el('onlineModal').classList.remove('hidden');
  el('btnGuide').addEventListener('click', openGuide);
  el('btnHomeGuide').addEventListener('click', openGuide);
  el('btnCloseGuide').addEventListener('click', () => el('guideModal').classList.add('hidden'));
  el('guideModal').addEventListener('click', (e) => { if (e.target === el('guideModal')) el('guideModal').classList.add('hidden'); });

  el('btnHomeOnline').addEventListener('click', openOnline);
  el('btnCloseOnline').addEventListener('click', () => el('onlineModal').classList.add('hidden'));
  el('onlineModal').addEventListener('click', (e) => { if (e.target === el('onlineModal')) el('onlineModal').classList.add('hidden'); });
  el('btnNewCode').addEventListener('click', () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    el('roomCodeDisplay').textContent = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  });
  el('btnCopyCode').addEventListener('click', () => {
    const code = el('roomCodeDisplay').textContent;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(`https://flagbluff.app/room/${code}`).catch(() => {});
    }
  });

  // Boot
  el('heroBlue').innerHTML = runnerSVG('blue', false, 'sprint');
  el('heroRed').innerHTML = runnerSVG('red', false, 'guard');
  buildGuide();
  syncHomePills();
})(window.Flagbluff);
