// ===== PURE SCORING =====
const r2 = (number) => Math.round(number * 100) / 100;
const validScore = (value) => /^\d+$/.test(String(value).trim());

function validateRoundScores(round, ids) {
  const errors = {};
  ids.forEach((id) => {
    const bid = round.bids?.[id] ?? "";
    const tricks = round.tricks?.[id] ?? "";
    if (!validScore(bid) || Number(bid) > 13)
      errors[id] = "Enter a bid from 0 to 13";
    else if (!validScore(tricks) || Number(tricks) > 13)
      errors[id] = "Enter tricks won from 0 to 13";
  });
  return errors;
}

function calculateBidAdjustment(session, roundNumber, playerId) {
  let accumulatedBonus = 0;
  [1, 2, 3, 4, 5]
    .filter((round) => round < roundNumber)
    .forEach((round) => {
      const result = roundResult(session, round, playerId);
      if (!result) return;
      const bonus =
        result.effectiveBid == null
          ? result.points - Math.trunc(result.points)
          : result.missed
            ? 0
            : result.points - result.effectiveBid;
      accumulatedBonus = r2(accumulatedBonus + Math.max(0, bonus));
    });
  return Math.floor(accumulatedBonus);
}

function calculateBidScore(bid, tricks, adjustment = 0) {
  const effectiveBid = Number(bid) + adjustment;
  if (Number(tricks) < effectiveBid) return -effectiveBid;
  return r2(effectiveBid + (Number(tricks) - effectiveBid) / 10);
}

function roundResult(session, roundNumber, playerId) {
  const round = session.rounds[roundNumber];
  if (!round || round.status !== "completed") return null;
  const hasBid =
    round.bids && Object.prototype.hasOwnProperty.call(round.bids, playerId);
  const hasTricks =
    round.tricks &&
    Object.prototype.hasOwnProperty.call(round.tricks, playerId);
  if (hasBid && hasTricks) {
    const bid = Number(round.bids[playerId]);
    const tricks = Number(round.tricks[playerId]);
    const adjustment = calculateBidAdjustment(session, roundNumber, playerId);
    return {
      bid,
      adjustment,
      effectiveBid: bid + adjustment,
      tricks,
      points: calculateBidScore(bid, tricks, adjustment),
      missed: tricks < bid + adjustment,
    };
  }
  const legacyScore = round.scores?.[playerId];
  return legacyScore == null
    ? null
    : {
        bid: null,
        adjustment: 0,
        effectiveBid: null,
        tricks: null,
        points: Number(legacyScore),
        missed: Number(legacyScore) < 0,
      };
}

function roundScore(session, roundNumber, playerId) {
  return roundResult(session, roundNumber, playerId)?.points ?? null;
}

const calculateFirstSubtotal = (session, playerId) =>
  r2(
    [1, 2, 3, 4].reduce(
      (total, round) => total + (roundScore(session, round, playerId) || 0),
      0,
    ),
  );
const calculateFinalScore = (subtotal, roundFive) => r2(subtotal + roundFive);

function calculateAllPlayerTotals(session) {
  return session.players.map((player) => {
    const subtotal = calculateFirstSubtotal(session, player.id);
    const roundFive = roundScore(session, 5, player.id);
    return {
      ...player,
      sub: subtotal,
      r5: roundFive,
      total:
        roundFive == null ? subtotal : calculateFinalScore(subtotal, roundFive),
    };
  });
}

function calculateRankings(rows) {
  const sorted = [...rows].sort((a, b) => b.total - a.total);
  return sorted.map((row) => ({
    ...row,
    rank: 1 + sorted.filter((other) => other.total > row.total).length,
  }));
}

const identifyWinners = (rankings) =>
  rankings.filter((player) => player.rank === 1);
const res = (session) => calculateRankings(calculateAllPlayerTotals(session));
