window.Flagbluff = window.Flagbluff || {};

(function (app) {
  app.chooseAIMove = function chooseAIMove(state) {
    const { CARD_ORDER, resolvePair } = app;
    const available = CARD_ORDER.filter((c) => c !== state.p2.lastCard);
    if (state.diff === 'easy') {
      return available[Math.floor(Math.random() * available.length)];
    }

    const pLegal = CARD_ORDER.filter((c) => c !== state.p1.lastCard);
    const weights = {};
    pLegal.forEach((c) => { weights[c] = 1; });

    if (state.p1.pos >= 6) {
      if (weights.sprint) weights.sprint += 1.2;
      if (weights.decoy) weights.decoy += 0.8;
    } else if (state.p1.pos <= 1 && state.p2.pos >= 5) {
      if (weights.guard) weights.guard += 1.2;
      if (weights.trap) weights.trap += 1.0;
    }

    if (state.diff === 'ruthless') {
      state.p1.history.slice(-5).forEach((c, i) => {
        if (weights[c] !== undefined) weights[c] += (i + 1) * 0.25;
      });
    }

    const sumW = Object.values(weights).reduce((a, b) => a + b, 0);
    const scored = available.map((aiCard) => {
      let ev = 0;
      for (const pCard of pLegal) {
        const res = resolvePair(pCard, aiCard);
        let value = res.bDelta - res.aDelta * 1.05;
        if (state.p2.pos + res.bDelta >= 8) value += 3.5;
        if (state.p1.pos + res.aDelta >= 8) value -= 3.5;
        if (state.p1.pos >= 4 && state.p1.pos + res.aDelta < 4) value += 2.2;
        ev += (weights[pCard] / sumW) * value;
      }
      return { card: aiCard, ev };
    });

    const temp = state.diff === 'ruthless' ? 0.55 : 0.95;
    const maxEv = Math.max(...scored.map((s) => s.ev));
    const exps = scored.map((s) => ({ card: s.card, v: Math.exp((s.ev - maxEv) / temp) }));
    const total = exps.reduce((a, b) => a + b.v, 0);
    let r = Math.random() * total;
    for (const item of exps) {
      r -= item.v;
      if (r <= 0) return item.card;
    }
    return scored[0].card;
  };
})(window.Flagbluff);
