window.Flagbluff = window.Flagbluff || {};

(function (app) {
  const CARD_ORDER = ['sprint', 'sneak', 'guard', 'trap', 'decoy'];

  const CARDS = {
    sprint: {
      id: 'sprint',
      name: 'Sprint',
      tag: '+2',
      colorClass: 'c-sprint',
      beats: ['sneak', 'decoy'],
      loses: ['guard', 'trap'],
      icon: `<svg viewBox="0 0 24 24" fill="currentColor" width="100%" height="100%"><path d="M13 2L4 14h6l-1 8 9-12h-6l1-8z"/></svg>`,
      summary: 'Outruns Sneak & smashes Decoy (+2). Stopped by Guard & Trap.'
    },
    sneak: {
      id: 'sneak',
      name: 'Sneak',
      tag: '+1',
      colorClass: 'c-sneak',
      beats: ['trap', 'decoy'],
      loses: ['sprint', 'guard'],
      icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" width="100%" height="100%"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg>`,
      summary: 'Disarms Trap & bypasses Decoy (+1). Caught by Sprint & Guard.'
    },
    guard: {
      id: 'guard',
      name: 'Guard',
      tag: 'DEF',
      colorClass: 'c-guard',
      beats: ['sprint', 'sneak'],
      loses: ['decoy', 'trap'],
      icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" width="100%" height="100%"><path d="M12 3l8 3v6c0 5-3.4 8.5-8 9.8C7.4 20.5 4 17 4 12V6l8-3z" fill="currentColor" fill-opacity="0.22"/><path d="M12 3l8 3v6c0 5-3.4 8.5-8 9.8C7.4 20.5 4 17 4 12V6l8-3z"/></svg>`,
      summary: 'Tackles Sprint (−1) & stops Sneak. Fooled by Decoy & Trap.'
    },
    trap: {
      id: 'trap',
      name: 'Trap',
      tag: '−2',
      colorClass: 'c-trap',
      beats: ['sprint', 'guard'],
      loses: ['sneak', 'decoy'],
      icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" width="100%" height="100%"><circle cx="12" cy="12" r="8"/><path d="M12 4v3M12 17v3M4 12h3M17 12h3"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/></svg>`,
      summary: 'Snares Sprint (−2!) & sabotages Guard (−1). Disarmed by Sneak & Decoy.'
    },
    decoy: {
      id: 'decoy',
      name: 'Decoy',
      tag: 'FAKE',
      colorClass: 'c-decoy',
      beats: ['guard', 'trap'],
      loses: ['sprint', 'sneak'],
      icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" width="100%" height="100%"><rect x="4" y="6" width="11" height="14" rx="2"/><path d="M9 6V4a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-3"/><path d="M7.5 11.5h4M7.5 15h2.5"/></svg>`,
      summary: 'Fools Guard (+2!) & baits Trap (+1). Ignored by Sprint & Sneak.'
    }
  };

  function resolvePair(a, b) {
    if (a === b) {
      if (a === 'sprint') return { aDelta: 1, bDelta: 1, winner: 'tie', headline: 'Sprint clash!', sub: 'Both dash +1' };
      if (a === 'sneak') return { aDelta: 1, bDelta: 1, winner: 'tie', headline: 'Silent crossing', sub: 'Both slip +1' };
      if (a === 'guard') return { aDelta: 0, bDelta: 0, winner: 'tie', headline: 'Double Guard', sub: 'Standoff — 0 move' };
      if (a === 'trap') return { aDelta: 0, bDelta: 0, winner: 'tie', headline: 'Empty traps', sub: 'Both miss' };
      return { aDelta: 0, bDelta: 0, winner: 'tie', headline: 'Double Decoy', sub: 'Fakes cancel out' };
    }

    const outcomes = {
      sprint_sneak: { aDelta: 2, bDelta: 0, winner: 'a', headline: 'Sprint outruns Sneak!', sub: 'You +2' },
      sprint_decoy: { aDelta: 2, bDelta: 0, winner: 'a', headline: 'Sprint smashes Decoy!', sub: 'You +2' },
      sneak_trap:   { aDelta: 1, bDelta: 0, winner: 'a', headline: 'Sneak disarms Trap!', sub: 'You +1' },
      sneak_decoy:  { aDelta: 1, bDelta: 0, winner: 'a', headline: 'Sneak bypasses Decoy!', sub: 'You +1' },
      guard_sprint: { aDelta: 1, bDelta: -1, winner: 'a', headline: 'Guard tackles Sprint!', sub: 'Rival −1' },
      guard_sneak:  { aDelta: 1, bDelta: 0, winner: 'a', headline: 'Guard catches Sneak!', sub: 'Blocked!' },
      trap_sprint:  { aDelta: 1, bDelta: -2, winner: 'a', headline: 'Trap snares Sprint!', sub: 'Rival −2!' },
      trap_guard:   { aDelta: 1, bDelta: -1, winner: 'a', headline: 'Trap sabotages Guard!', sub: 'Rival −1' },
      decoy_guard:  { aDelta: 2, bDelta: 0, winner: 'a', headline: 'Decoy fools Guard!', sub: 'Fake-out +2!' },
      decoy_trap:   { aDelta: 1, bDelta: 0, winner: 'a', headline: 'Decoy baits Trap!', sub: 'Safe +1' }
    };

    const key = `${a}_${b}`;
    if (outcomes[key]) return outcomes[key];

    const rev = outcomes[`${b}_${a}`];
    return {
      aDelta: rev.bDelta,
      bDelta: rev.aDelta,
      winner: rev.winner === 'a' ? 'b' : 'a',
      headline: rev.headline,
      sub: rev.winner === 'a' ? 'Rival wins clash' : 'You win clash'
    };
  }

  function runnerSVG(team, hasFlag = false, fx = null) {
    const isBlue = team === 'blue';
    const suit = isBlue ? '#3b82f6' : '#ef4444';
    const suitDark = isBlue ? '#1d4ed8' : '#b91c1c';
    const cape = isBlue ? '#60a5fa' : '#f87171';
    const visor = isBlue ? '#bfdbfe' : '#fecaca';
    const flagFill = isBlue ? '#facc15' : '#fef08a';
    const flagStroke = isBlue ? '#ca8a04' : '#eab308';

    const carriedFlag = hasFlag ? `
      <g transform="translate(8, -12)">
        <line x1="8" y1="6" x2="8" y2="42" stroke="#f8fafc" stroke-width="2.6" stroke-linecap="round"/>
        <circle cx="8" cy="6" r="2.5" fill="#facc15"/>
        <path class="flag-cloth" d="M9.5 8 H28 L23 14 L28 20 H9.5 Z" fill="${flagFill}" stroke="${flagStroke}" stroke-width="1.2"/>
      </g>
    ` : '';

    const fxLayer = fx === 'guard'
      ? '<div class="shield-fx"></div>'
      : fx === 'sprint'
        ? '<div class="speed-fx"><span></span><span></span><span></span></div>'
        : fx === 'trap'
          ? '<div class="trap-fx"></div>'
          : fx === 'decoy'
            ? '<div class="decoy-fx"><svg width="34" height="44" viewBox="0 0 58 68"><circle cx="30" cy="20" r="12" fill="#22d3ee"/><rect x="20" y="31" width="20" height="20" rx="8" fill="#06b6d4"/></svg></div>'
            : '';

    return `
      <div class="char-bob">
        <svg class="char-body" viewBox="0 0 58 68" overflow="visible">
          <ellipse cx="29" cy="61" rx="14" ry="4.5" fill="rgba(0,0,0,0.34)"/>
          ${carriedFlag}
          <path class="char-cape" d="M21 31 Q8 34 6 44 Q16 42 23 39 Z" fill="${cape}" stroke="#ffffff" stroke-width="1.4" stroke-linejoin="round"/>
          <g class="leg-l">
            <rect x="21" y="45" width="7" height="13" rx="3.5" fill="${suitDark}" stroke="#ffffff" stroke-width="1.3"/>
            <rect x="21" y="54" width="10" height="5" rx="2.5" fill="#f8fafc"/>
          </g>
          <g class="leg-r">
            <rect x="30" y="45" width="7" height="13" rx="3.5" fill="${suit}" stroke="#ffffff" stroke-width="1.3"/>
            <rect x="30" y="54" width="10" height="5" rx="2.5" fill="#f8fafc"/>
          </g>
          <rect x="19" y="29" width="20" height="19" rx="8" fill="${suit}" stroke="#ffffff" stroke-width="1.8"/>
          <rect x="20" y="40" width="18" height="4" rx="2" fill="rgba(255,255,255,0.35)"/>
          <circle cx="29" cy="19" r="12" fill="${suit}" stroke="#ffffff" stroke-width="1.8"/>
          <path d="M18 15 Q29 10 40 15" fill="none" stroke="#facc15" stroke-width="3" stroke-linecap="round"/>
          <rect x="23" y="16" width="16" height="9" rx="4.5" fill="#0f172a"/>
          <circle cx="28" cy="20.5" r="2.1" fill="${visor}"/>
          <circle cx="35" cy="20.5" r="2.1" fill="${visor}"/>
          <path d="M35 34 Q43 38 44 43" fill="none" stroke="#f8fafc" stroke-width="4.5" stroke-linecap="round"/>
          <path d="M35 34 Q43 38 44 43" fill="none" stroke="${suit}" stroke-width="2.5" stroke-linecap="round"/>
        </svg>
        ${fxLayer}
      </div>
    `;
  }

  app.CARD_ORDER = CARD_ORDER;
  app.CARDS = CARDS;
  app.resolvePair = resolvePair;
  app.runnerSVG = runnerSVG;
})(window.Flagbluff);
