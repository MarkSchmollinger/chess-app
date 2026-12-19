// Chess bot AI with multiple difficulty levels
// Easy: Random moves
// Medium: One-ply heuristic (material + position)
// Hard: Minimax with alpha-beta pruning (depth 2-3)

class ChessBot {
  constructor(difficulty = 'medium') {
    this.difficulty = difficulty;
  }

  // Main entry point: get the best move for the current position
  getMove(game) {
    const legalMoves = game.getLegalMoves(game.turn);
    if (legalMoves.length === 0) return null;

    switch (this.difficulty) {
      case 'easy':
        return this.getRandomMove(legalMoves);
      case 'medium':
        return this.getMediumMove(game, legalMoves);
      case 'hard':
        return this.getHardMove(game, legalMoves);
      default:
        return this.getRandomMove(legalMoves);
    }
  }

  getRandomMove(moves) {
    return moves[Math.floor(Math.random() * moves.length)];
  }

  // Simple one-ply evaluation: try each move, pick the one with best resulting position
  getMediumMove(game, legalMoves) {
    let bestMove = null;
    let bestScore = -Infinity;
    const maximizingColor = game.turn;

    // Add slight randomization among near-equal moves
    const scoredMoves = [];

    for (const move of legalMoves) {
      const undo = game.makeMoveInternal(move);
      const score = game.evaluate();
      game.undoMoveInternal(undo);

      // Negate score since evaluate() is from White's perspective
      const adjustedScore = maximizingColor === 'w' ? score : -score;
      scoredMoves.push({ move, score: adjustedScore });
    }

    // Sort by score
    scoredMoves.sort((a, b) => b.score - a.score);

    // Pick randomly among top 3 moves for variety
    const topN = Math.min(3, scoredMoves.length);
    const pick = scoredMoves[Math.floor(Math.random() * topN)];
    return pick.move;
  }

  // Minimax with alpha-beta pruning
  getHardMove(game, legalMoves) {
    const maximizingColor = game.turn;
    let bestMove = null;
    let bestScore = -Infinity;
    const depth = 2; // Depth 2 = good balance of speed and strength

    // Add slight randomization among top moves
    const scoredMoves = [];

    for (const move of legalMoves) {
      const undo = game.makeMoveInternal(move);
      game.turn = game.turn === 'w' ? 'b' : 'w';
      const score = this.minimax(game, depth - 1, -Infinity, Infinity, false, maximizingColor);
      game.undoMoveInternal(undo);
      game.turn = maximizingColor;

      scoredMoves.push({ move, score });
    }

    scoredMoves.sort((a, b) => {
      if (maximizingColor === 'w') return b.score - a.score;
      return a.score - b.score;
    });

    // Pick randomly among top 2 for variety
    const topN = Math.min(2, scoredMoves.length);
    return scoredMoves[Math.floor(Math.random() * topN)].move;
  }

  minimax(game, depth, alpha, beta, maximizing, maximizingColor) {
    if (depth === 0) {
      const score = game.evaluate();
      return maximizingColor === 'w' ? score : -score;
    }

    const legalMoves = game.getLegalMoves(game.turn);

    // Check for checkmate/stalemate
    if (legalMoves.length === 0) {
      if (game.inCheck(game.turn)) {
        // Checkmate: bad for the side that can't move
        return game.turn === maximizingColor ? -100000 + depth : 100000 - depth;
      } else {
        return 0; // Stalemate
      }
    }

    if (maximizing) {
      let maxEval = -Infinity;
      for (const move of legalMoves) {
        const undo = game.makeMoveInternal(move);
        game.turn = game.turn === 'w' ? 'b' : 'w';
        const evalScore = this.minimax(game, depth - 1, alpha, beta, false, maximizingColor);
        game.undoMoveInternal(undo);
        game.turn = game.turn === 'w' ? 'b' : 'w';
        maxEval = Math.max(maxEval, evalScore);
        alpha = Math.max(alpha, evalScore);
        if (beta <= alpha) break;
      }
      return maxEval;
    } else {
      let minEval = Infinity;
      for (const move of legalMoves) {
        const undo = game.makeMoveInternal(move);
        game.turn = game.turn === 'w' ? 'b' : 'w';
        const evalScore = this.minimax(game, depth - 1, alpha, beta, true, maximizingColor);
        game.undoMoveInternal(undo);
        game.turn = game.turn === 'w' ? 'b' : 'w';
        minEval = Math.min(minEval, evalScore);
        beta = Math.min(beta, evalScore);
        if (beta <= alpha) break;
      }
      return minEval;
    }
  }
}

// Export for Node.js
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ChessBot;
}
