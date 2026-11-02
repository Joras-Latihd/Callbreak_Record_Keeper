// ===== STATE =====
let sessions = loadSessions();
let active = loadActiveSession();
let showLatestResult = false;
let setupPlayerCount = 4;
if (active) {
  [1, 2, 3, 4, 5].forEach(roundNumber => {
    const round = active.rounds[roundNumber];
    if (!round.bids) round.bids = {};
    if (!round.tricks) round.tricks = {};
  });
}

const $ = selector => document.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const completedRounds = session => [1, 2, 3, 4, 5].filter(round => session.rounds[round].status === 'completed').length;
const roundIsLocked = (session, round) => round > 1 && session.rounds[round - 1].status !== 'completed';
const currentRound = session => [1, 2, 3, 4, 5].find(round => session.rounds[round].status !== 'completed') || 5;
const formatScore = value => value == null ? '—' : r2(value);
let focusedRound = active ? currentRound(active) : 1;

function toast(message) {
  const element = $('#toast');
  element.textContent = message;
  element.classList.add('show');
  setTimeout(() => element.classList.remove('show'), 2200);
}

function persist() {
  saveActiveSession(active);
}

function focusRoundSection() {
  if (!window.matchMedia('(max-width: 680px)').matches) return;
  requestAnimationFrame(() => $('#round-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
}

function renderSetup() {
  const latest = sessions[0];
  const suggested = latest?.players || [];
  return `<section class="intro">
      <p class="eyebrow">3 OR 4 PLAYERS · FIVE ROUNDS · ONE WINNER</p>
      <h1>Keep the table<br><span>in the game.</span></h1>
      <p class="intro-copy">A simple scorecard for your Callbreak night. Enter each bid and tricks won round by round; the table keeps the running score.</p>
    </section>
    <section class="setup-card">
      <div class="section-heading"><div><p class="eyebrow">START A GAME</p><h2>Who's playing?</h2></div></div>
      <form id="setup-form">
        <label class="field session-field">Game name <span class="optional">OPTIONAL</span>
          <input name="name" placeholder="Friday night Callbreak" autocomplete="off">
        </label>
        <fieldset class="player-count">
          <legend>Players at the table</legend>
          <label class="count-option"><input type="radio" name="playerCount" value="3" ${setupPlayerCount === 3 ? 'checked' : ''}><span>3 players</span></label>
          <label class="count-option"><input type="radio" name="playerCount" value="4" ${setupPlayerCount === 4 ? 'checked' : ''}><span>4 players</span></label>
        </fieldset>
        <div class="player-fields">${[0, 1, 2, 3].map(index => `<label class="field ${index === 3 && setupPlayerCount === 3 ? 'field-hidden' : ''}" data-player-index="${index}">
          <span class="player-label"><span class="player-number">0${index + 1}</span> Player ${index + 1}</span>
          <input name="player${index}" value="${esc(suggested[index]?.name || '')}" placeholder="Enter player name" ${index < setupPlayerCount ? 'required' : ''} maxlength="40" autocomplete="off">
        </label>`).join('')}</div>
        <button class="primary-button" type="submit">Start the game <span aria-hidden="true">→</span></button>
      </form>
      <p class="privacy-note"><span aria-hidden="true">◉</span> Your scorecard stays in this browser and saves as you play.</p>
    </section>
    <p class="score-rules"><strong>Scoring</strong><span>Make your bid to score it · each extra trick adds 0.1 · miss your bid and it’s negative (circled)</span></p>
    ${latest ? renderPreviousResult(latest) : ''}`;
}

function renderPreviousResult(session) {
  const winners = identifyWinners(res(session));
  if (!winners.length) return '';
  return `<section class="previous-result">
    <span class="trophy" aria-hidden="true">♛</span>
    <div><p class="eyebrow">LAST GAME · ${esc(session.date)}</p><strong>${winners.map(player => esc(player.name)).join(' & ')}</strong><span>Won with ${formatScore(winners[0].total)} points</span></div>
  </section>`;
}

function renderPlayerEntry(session, roundNumber, player) {
  const round = session.rounds[roundNumber];
  const adjustment = calculateBidAdjustment(session, roundNumber, player.id);
  const bid = round.bids?.[player.id] ?? '';
  const tricks = round.tricks?.[player.id] ?? '';
  const result = roundResult(session, roundNumber, player.id);
  const bidDisplay = result?.effectiveBid == null ? '—' : result.effectiveBid;
  const pointsDisplay = result ? formatScore(result.points) : '—';

  if (round.status === 'completed') {
    return `<div class="round-player-row">
      <span class="round-player-name"><span class="avatar">${esc(player.name.trim().charAt(0).toUpperCase())}</span><span>${esc(player.name)}</span></span>
      <span class="round-stat"><strong>${result?.bid == null ? '—' : `${result.bid}${result.adjustment ? ` (+${result.adjustment})` : ''}`}</strong><small>BID</small></span>
      <span class="round-stat"><strong>${result?.tricks == null ? '—' : result.tricks}</strong><small>TRICKS</small></span>
      <span class="round-stat round-points ${result?.missed ? 'negative' : ''}">${result?.missed ? `<span class="circled-bid">${bidDisplay}</span>` : ''}<strong>${pointsDisplay}</strong><small>POINTS</small></span>
    </div>`;
  }

  if (roundIsLocked(session, roundNumber)) {
    return `<div class="round-player-row">
      <span class="round-player-name"><span class="avatar">${esc(player.name.trim().charAt(0).toUpperCase())}</span><span>${esc(player.name)}</span></span>
      <span class="locked-round-note">Complete the previous round first</span>
    </div>`;
  }

  const previewReady = /^\d+$/.test(String(bid)) && /^\d+$/.test(String(tricks))
    && Number(bid) <= 13 && Number(tricks) <= 13;
  const previewMissed = previewReady && Number(tricks) < Number(bid) + adjustment;
  const previewPoints = previewReady ? formatScore(calculateBidScore(bid, tricks, adjustment)) : '—';
  return `<div class="round-player-row entry-player-row">
    <span class="round-player-name"><span class="avatar">${esc(player.name.trim().charAt(0).toUpperCase())}</span><span>${esc(player.name)}</span></span>
    <label class="round-input"><span>YOUR BID${adjustment ? ` <b class="bid-adjustment">+${adjustment}</b>` : ''}</span>
      <input class="score-input" data-kind="bid" data-round="${roundNumber}" data-player="${esc(player.id)}" value="${esc(bid)}" inputmode="numeric" pattern="[0-9]*" aria-label="Round ${roundNumber} bid for ${esc(player.name)}" placeholder="0" maxlength="2">
    </label>
    <label class="round-input"><span>TRICKS WON</span>
      <input class="score-input" data-kind="tricks" data-round="${roundNumber}" data-player="${esc(player.id)}" value="${esc(tricks)}" inputmode="numeric" pattern="[0-9]*" aria-label="Round ${roundNumber} tricks won by ${esc(player.name)}" placeholder="0" maxlength="2">
    </label>
    <span class="round-stat round-points ${previewMissed ? 'negative' : ''}" id="preview-${esc(player.id)}">
      ${previewMissed ? `<span class="circled-bid">${Number(bid) + adjustment}</span>` : ''}<strong>${previewPoints}</strong><small>POINTS</small>
    </span>
  </div>`;
}

function renderRoundCard(session, roundNumber) {
  const round = session.rounds[roundNumber];
  const complete = round.status === 'completed';
  const locked = roundIsLocked(session, roundNumber);
  const activeRound = !complete && !locked;
  const adjustmentReached = hasBidAdjustment(session, roundNumber);
  const status = complete ? 'COMPLETE' : locked ? 'LOCKED' : 'IN PLAY';
  const progressLabel = roundNumber === 5 ? 'ADDITIONAL ROUND' : `INITIAL ROUND ${roundNumber} OF 4`;
  const playersMarkup = session.players.map(player => renderPlayerEntry(session, roundNumber, player)).join('');

  return `<article class="round-card ${activeRound ? 'round-active' : ''} ${locked ? 'round-locked' : ''} ${focusedRound === roundNumber ? 'round-focused' : ''}" id="round-${roundNumber}">
    <header class="round-card-header">
      <span class="round-number">0${roundNumber}</span>
      <div class="round-title"><p class="eyebrow">${progressLabel}</p><h3>${roundNumber === 5 ? 'The additional round' : `Round ${roundNumber}`}</h3></div>
      <span class="round-status ${complete ? 'status-complete' : locked ? 'status-locked' : 'status-active'}">${status}</span>
    </header>
    ${roundNumber === 5 ? '<p class="round-hint">The first four rounds make your subtotal. Your bid increases by 1 for every 10 points earned before this round.</p>' : ''}
    ${!complete && !locked && adjustmentReached ? '<p class="threshold-hint">Each +1 shown beside a bid is earned for every 10 cumulative points reached.</p>' : ''}
    <div class="round-players">${playersMarkup}</div>
    ${activeRound ? `<footer class="round-card-footer"><span class="autosave-note">Saved automatically · Exact bid scores the bid · Extra tricks add 0.1 each · Missed bid is negative</span><button class="primary-button compact" type="button" data-action="complete" data-round="${roundNumber}">Complete round <span aria-hidden="true">→</span></button></footer>` : ''}
    ${complete ? `<p class="completed-note"><span>✓</span> Round recorded</p>` : ''}
  </article>`;
}

function hasBidAdjustment(session, roundNumber) {
  return session.players.some(player => calculateBidAdjustment(session, roundNumber, player.id) > 0);
}

function renderRounds(session) {
  return [1, 2, 3, 4, 5].map(round => renderRoundCard(session, round)).join('');
}

function renderMobileRoundNav(session) {
  const activeRound = currentRound(session);
  const previousDisabled = focusedRound <= 1;
  const nextDisabled = focusedRound >= activeRound;
  const state = session.rounds[focusedRound].status === 'completed' ? 'Completed round'
    : roundIsLocked(session, focusedRound) ? 'Locked until earlier rounds are complete'
      : 'Current round';
  return `<nav class="mobile-round-nav" aria-label="Round navigation">
    <button class="round-nav-button" type="button" data-action="previous-round" ${previousDisabled ? 'disabled' : ''} aria-label="View previous round">← <span>Previous</span></button>
    <span class="round-nav-current"><strong>Round ${focusedRound} <i>/ 5</i></strong><small>${state}</small></span>
    <button class="round-nav-button" type="button" data-action="next-round" ${nextDisabled ? 'disabled' : ''} aria-label="View next round"><span>Next</span> →</button>
  </nav>`;
}

function renderScoreboard(session) {
  const ranked = res(session);
  return `<div class="leaderboard">${ranked.map(player => {
    const leader = player.rank === 1 && completedRounds(session) > 0;
    const roundBreakdown = [1, 2, 3, 4, 5].map(round => {
      const result = roundResult(session, round, player.id);
      return `<div class="breakdown-row">
        <span>${round === 5 ? 'Additional' : `Round ${round}`}</span>
        <span>${result?.bid == null ? 'Bid —' : `Bid ${result.bid}${result.adjustment ? ` (+${result.adjustment})` : ''}`}</span>
        <span>${result?.tricks == null ? 'Tricks —' : `${result.tricks} tricks`}</span>
        <strong class="${result?.missed ? 'negative' : ''}">${formatScore(result?.points)}</strong>
      </div>`;
    }).join('');
    return `<details class="leaderboard-player" ${leader ? 'open' : ''}>
      <summary><span class="rank-player">${leader ? '<span class="leader-crown">♛</span>' : `<span class="rank-number">${player.rank < 10 ? `0${player.rank}` : player.rank}</span>`}<span>${esc(player.name)}</span></span>
        <span class="leader-total">${formatScore(player.total)}<small>${session.status === 'Completed' ? 'FINAL' : 'POINTS'}</small></span></summary>
      <div class="player-breakdown">${roundBreakdown}</div>
    </details>`;
  }).join('')}</div>`;
}

function renderGame(session) {
  const count = completedRounds(session);
  const progress = count * 20;
  const isFinished = session.status === 'Completed';
  const winners = identifyWinners(res(session));
  return `<section class="game-header">
      <div><p class="eyebrow">${isFinished ? 'GAME COMPLETE' : 'YOUR SCORECARD'}</p><h1>${esc(session.name)}</h1><p class="game-date">${esc(session.date)} <span>·</span> ${isFinished ? 'Final results' : `${session.players.length} players · Round ${currentRound(session)} of 5`}</p></div>
      <button class="text-button" type="button" data-action="new-game">＋ New game</button>
    </section>
    ${isFinished ? `<section class="winner-banner"><span class="winner-icon" aria-hidden="true">♛</span><div><p class="eyebrow">${winners.length > 1 ? 'A TIE AT THE TOP' : 'CALLBREAK CHAMPION'}</p><h2>${winners.map(player => esc(player.name)).join(' & ')}</h2></div><strong>${formatScore(winners[0]?.total)}<small>POINTS</small></strong></section>` : ''}
    <section class="progress-card">
      <div class="progress-top"><span><strong>${count}</strong> of 5 rounds complete</span><span>${count === 4 ? 'FINAL ROUND UNLOCKED' : `${100 - progress}% TO GO`}</span></div>
      <div class="progress-track"><span style="width:${progress}%"></span></div>
    </section>
    ${!isFinished ? `<section class="round-section" id="round-section"><div class="section-heading"><div><p class="eyebrow">THE GAME</p><h2>Rounds, one by one</h2></div></div><p class="score-rules"><strong>Scoring</strong><span>Bid points for an exact match · +0.1 per extra trick · missed bid = negative bid (circled). Every 10 cumulative points permanently adds +1 to your next bid.</span></p>${renderMobileRoundNav(session)}<div class="round-list">${renderRounds(session)}</div></section>` : ''}
    <section class="board-section">
      <details class="scoreboard-details" ${window.matchMedia('(min-width: 681px)').matches ? 'open' : ''}>
        <summary><span class="scoreboard-title"><span class="eyebrow">${isFinished ? 'FINAL STANDINGS' : 'LIVE STANDINGS'}</span><strong>${isFinished ? 'The final table' : 'Scoreboard'}</strong></span><span class="board-toggle">${isFinished ? 'View final scores' : 'View standings'}</span></summary>
        <div class="board-content"><span class="board-note">Highest score wins</span><div id="scoreboard">${renderScoreboard(session)}</div></div>
      </details>
    </section>`;
}

function render() {
  const root = $('#main');
  root.innerHTML = active ? renderGame(active) : showLatestResult && sessions[0] ? renderGame(sessions[0]) : renderSetup();
}

function createGame(form) {
  const data = new FormData(form);
  const playerCount = Number(data.get('playerCount'));
  const names = Array.from({ length: playerCount }, (_, index) => String(data.get(`player${index}`) || '').trim());
  if (playerCount !== 3 && playerCount !== 4) {
    toast('Choose 3 or 4 players to start.');
    return;
  }
  if (names.some(name => !name)) {
    toast('Enter a name for each player.');
    return;
  }
  const rounds = {};
  [1, 2, 3, 4, 5].forEach(round => {
    rounds[round] = { bids: {}, tricks: {}, status: 'open' };
  });
  active = {
    name: String(data.get('name') || '').trim() || 'Callbreak game',
    date: new Date().toISOString().slice(0, 10),
    players: names.map(name => ({ id: uid(), name })),
    status: 'In Progress',
    rounds
  };
  showLatestResult = false;
  focusedRound = 1;
  persist();
  render();
  focusRoundSection();
}

function updateEntry(input) {
  const { player, round: roundNumber, kind } = input.dataset;
  const round = active.rounds[roundNumber];
  round[kind === 'bid' ? 'bids' : 'tricks'][player] = input.value;
  persist();
  const valid = /^\d+$/.test(input.value) && Number(input.value) <= 13;
  input.classList.toggle('invalid', input.value !== '' && !valid);
  const playerData = active.players.find(item => item.id === player);
  const row = input.closest('.round-player-row');
  const bidInput = row.querySelector('[data-kind="bid"]');
  const tricksInput = row.querySelector('[data-kind="tricks"]');
  const adjustment = calculateBidAdjustment(active, Number(roundNumber), player);
  const ready = /^\d+$/.test(bidInput.value) && Number(bidInput.value) <= 13
    && /^\d+$/.test(tricksInput.value) && Number(tricksInput.value) <= 13;
  const missed = ready && Number(tricksInput.value) < Number(bidInput.value) + adjustment;
  const points = ready ? formatScore(calculateBidScore(bidInput.value, tricksInput.value, adjustment)) : '—';
  const preview = $(`#preview-${CSS.escape(playerData.id)}`);
  preview.classList.toggle('negative', missed);
  preview.innerHTML = `${missed ? `<span class="circled-bid">${Number(bidInput.value) + adjustment}</span>` : ''}<strong>${points}</strong><small>POINTS</small>`;
  $('#scoreboard').innerHTML = renderScoreboard(active);
}

function completeRound(roundNumber) {
  const round = active.rounds[roundNumber];
  const ids = active.players.map(player => player.id);
  const errors = validateRoundScores(round, ids);
  if (Object.keys(errors).length) {
    const firstInvalid = ids.find(id => errors[id]);
    const field = errors[firstInvalid].includes('bid') ? 'bid' : 'tricks';
    const input = $(`.score-input[data-kind="${field}"][data-round="${roundNumber}"][data-player="${CSS.escape(firstInvalid)}"]`);
    input?.classList.add('invalid');
    input?.focus();
    toast('Enter a bid and tricks won from 0 to 13 for every player.');
    return;
  }
  ids.forEach(id => {
    round.bids[id] = Number(round.bids[id]);
    round.tricks[id] = Number(round.tricks[id]);
  });
  round.status = 'completed';
  if (roundNumber === 5) {
    active.status = 'Completed';
    sessions.unshift(active);
    saveSessions(sessions);
    showLatestResult = true;
    active = null;
    persist();
    render();
    return;
  }
  active.status = roundNumber === 4 ? 'Awaiting Round 5' : 'In Progress';
  focusedRound = roundNumber + 1;
  persist();
  render();
  toast(`Round ${roundNumber} complete.`);
  if (window.matchMedia('(max-width: 680px)').matches) {
    focusRoundSection();
  } else {
    document.querySelector(`#round-${roundNumber + 1}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function startNewGame() {
  if (active && !confirm('Start a new game? The current scorecard will be discarded.')) return;
  if (active) {
    active = null;
    persist();
  }
  showLatestResult = false;
  focusedRound = 1;
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

document.addEventListener('submit', event => {
  if (event.target.id !== 'setup-form') return;
  event.preventDefault();
  createGame(event.target);
});

document.addEventListener('input', event => {
  if (event.target.matches('.score-input') && active) updateEntry(event.target);
});

document.addEventListener('change', event => {
  if (!event.target.matches('input[name="playerCount"]')) return;
  setupPlayerCount = Number(event.target.value);
  const fourthPlayer = $('[data-player-index="3"]');
  const fourthInput = fourthPlayer.querySelector('input');
  fourthPlayer.classList.toggle('field-hidden', setupPlayerCount === 3);
  fourthInput.required = setupPlayerCount === 4;
});

document.addEventListener('click', event => {
  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (button.dataset.action === 'complete' && active) completeRound(Number(button.dataset.round));
  if (button.dataset.action === 'previous-round' && active && focusedRound > 1) {
    focusedRound -= 1;
    render();
    focusRoundSection();
  }
  if (button.dataset.action === 'next-round' && active && focusedRound < currentRound(active)) {
    focusedRound += 1;
    render();
    focusRoundSection();
  }
  if (button.dataset.action === 'new-game') startNewGame();
});

render();
if (active) focusRoundSection();
