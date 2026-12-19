// Main application logic for Chess App

class ChessApp {
  constructor() {
    this.game = new Chess();
    this.bot = null;
    this.selectedSquare = null;
    this.legalMoves = [];
    this.playerColor = 'w';
    this.botColor = 'b';
    this.gameActive = false;
    this.pendingPromotion = null;
    this.lastMove = null;

    this.pieceSymbols = {
      w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
      b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
    };

    this.init();
  }

  init() {
    this.createBoard();
    this.attachEventListeners();
    this.updateBoard();
  }

  createBoard() {
    const boardEl = document.getElementById('board');
    boardEl.innerHTML = '';

    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const square = document.createElement('div');
        square.className = `square ${(row + col) % 2 === 0 ? 'light' : 'dark'}`;
        square.dataset.row = row;
        square.dataset.col = col;
        square.dataset.square = Chess.coordsToAlgebraic(row, col);
        boardEl.appendChild(square);
      }
    }
  }

  attachEventListeners() {
    document.getElementById('board').addEventListener('click', (e) => {
      const square = e.target.closest('.square');
      if (!square || !this.gameActive) return;
      this.handleSquareClick(parseInt(square.dataset.row), parseInt(square.dataset.col));
    });

    document.getElementById('new-game-btn').addEventListener('click', () => {
      this.startNewGame();
    });

    document.getElementById('play-again-btn').addEventListener('click', () => {
      document.getElementById('gameover-dialog').classList.add('hidden');
      this.startNewGame();
    });

    document.querySelectorAll('.promotion-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.handlePromotion(btn.dataset.piece);
      });
    });
  }

  startNewGame() {
    const difficulty = document.getElementById('difficulty').value;
    this.playerColor = document.getElementById('player-color').value;
    this.botColor = this.playerColor === 'w' ? 'b' : 'w';

    this.game = new Chess();
    this.bot = new ChessBot(difficulty);
    this.selectedSquare = null;
    this.legalMoves = [];
    this.pendingPromotion = null;
    this.lastMove = null;
    this.gameActive = true;

    document.getElementById('top-player-name').textContent =
      this.botColor === 'b' ? 'Bot (Black)' : 'Bot (White)';

    document.getElementById('move-list').innerHTML = '<p class="empty-message">No moves yet</p>';
    document.getElementById('captured-by-user').textContent = '';
    document.getElementById('captured-by-bot').textContent = '';
    document.getElementById('top-captured').textContent = '';
    document.getElementById('bottom-captured').textContent = '';

    document.getElementById('gameover-dialog').classList.add('hidden');
    document.getElementById('promotion-dialog').classList.add('hidden');

    this.updateBoard();
    this.updateStatus();

    // If bot plays first (bot is white and player is black)
    if (this.game.turn === this.botColor) {
      setTimeout(() => this.makeBotMove(), 500);
    }
  }

  handleSquareClick(row, col) {
    if (!this.gameActive || this.game.turn !== this.playerColor) return;

    const piece = this.game.getPiece(row, col);

    // If a square is selected
    if (this.selectedSquare) {
      const [selRow, selCol] = this.selectedSquare;

      // Check if clicking on a valid move destination
      const move = this.legalMoves.find(m =>
        m.to[0] === row && m.to[1] === col
      );

      if (move) {
        // Check for promotion
        if (move.promotion) {
          this.pendingPromotion = move;
          document.getElementById('promotion-dialog').classList.remove('hidden');
          this.clearSelection();
          return;
        }
        this.makeUserMove(move);
        return;
      }

      // Clicking on another own piece to reselect
      if (piece && piece.color === this.playerColor) {
        this.selectedSquare = [row, col];
        this.legalMoves = this.game.getLegalMoves(this.playerColor)
          .filter(m => m.from[0] === row && m.from[1] === col);
        this.updateBoard();
        return;
      }

      // Clicking elsewhere deselects
      this.clearSelection();
      return;
    }

    // No square selected - try to select a piece
    if (piece && piece.color === this.playerColor) {
      this.selectedSquare = [row, col];
      this.legalMoves = this.game.getLegalMoves(this.playerColor)
        .filter(m => m.from[0] === row && m.from[1] === col);
      this.updateBoard();
    }
  }

  handlePromotion(pieceType) {
    document.getElementById('promotion-dialog').classList.add('hidden');
    if (this.pendingPromotion) {
      this.pendingPromotion.promotion = pieceType;
      this.makeUserMove(this.pendingPromotion);
      this.pendingPromotion = null;
    }
  }

  makeUserMove(move) {
    const san = this.game.moveToSAN(move);
    this.game.makeMove(move);
    this.lastMove = move;
    this.clearSelection();
    this.updateBoard();
    this.updateMoveList();
    this.updateCapturedPieces();
    this.updateStatus();

    const status = this.game.getGameStatus();
    if (status.over) {
      this.endGame(status);
      return;
    }

    // Bot's turn
    setTimeout(() => this.makeBotMove(), 300);
  }

  makeBotMove() {
    if (!this.gameActive || this.game.turn === this.playerColor) return;

    const move = this.bot.getMove(this.game);
    if (!move) return;

    this.game.makeMove(move);
    this.lastMove = move;
    this.updateBoard();
    this.updateMoveList();
    this.updateCapturedPieces();
    this.updateStatus();

    const status = this.game.getGameStatus();
    if (status.over) {
      this.endGame(status);
    }
  }

  clearSelection() {
    this.selectedSquare = null;
    this.legalMoves = [];
    this.updateBoard();
  }

  updateBoard() {
    const squares = document.querySelectorAll('.square');
    const status = this.game.getGameStatus();

    // Find king in check
    let checkKingPos = null;
    if (status.inCheck) {
      checkKingPos = this.game.findKing(this.game.turn);
    }

    squares.forEach(square => {
      const row = parseInt(square.dataset.row);
      const col = parseInt(square.dataset.col);
      const piece = this.game.getPiece(row, col);

      // Reset classes
      square.className = `square ${(row + col) % 2 === 0 ? 'light' : 'dark'}`;
      square.innerHTML = '';

      // Last move highlight
      if (this.lastMove &&
          ((this.lastMove.from[0] === row && this.lastMove.from[1] === col) ||
           (this.lastMove.to[0] === row && this.lastMove.to[1] === col))) {
        square.classList.add('last-move');
      }

      // Selected square
      if (this.selectedSquare &&
          this.selectedSquare[0] === row && this.selectedSquare[1] === col) {
        square.classList.add('selected');
      }

      // Valid move indicators
      const validMove = this.legalMoves.find(m => m.to[0] === row && m.to[1] === col);
      if (validMove) {
        if (validMove.captured) {
          square.classList.add('valid-capture');
        } else {
          square.classList.add('valid-move');
        }
      }

      // King in check
      if (checkKingPos && checkKingPos[0] === row && checkKingPos[1] === col) {
        square.classList.add('in-check');
      }

      // Add piece
      if (piece) {
        const pieceEl = document.createElement('span');
        pieceEl.className = `piece ${piece.color === 'w' ? 'white' : 'black'}`;
        pieceEl.textContent = this.pieceSymbols[piece.color][piece.type];
        square.appendChild(pieceEl);
      }
    });
  }

  updateStatus() {
    const statusEl = document.getElementById('game-status');
    const status = this.game.getGameStatus();

    statusEl.className = 'status-text';

    if (status.over) {
      statusEl.classList.add('game-over');
      if (status.result === 'draw') {
        statusEl.textContent = `Draw (${status.reason})`;
      } else {
        const winner = status.result === 'w' ? 'White' : 'Black';
        statusEl.textContent = `Checkmate! ${winner} wins`;
      }
    } else if (status.inCheck) {
      statusEl.classList.add('check');
      statusEl.textContent = this.game.turn === this.playerColor
        ? 'Your turn — Check!'
        : 'Bot turn — Check!';
    } else {
      statusEl.textContent = this.game.turn === this.playerColor
        ? 'Your turn'
        : 'Bot is thinking...';
    }
  }

  updateMoveList() {
    const moveListEl = document.getElementById('move-list');
    const history = this.game.history;

    if (history.length === 0) {
      moveListEl.innerHTML = '<p class="empty-message">No moves yet</p>';
      return;
    }

    let html = '';
    for (let i = 0; i < history.length; i += 2) {
      const moveNum = i / 2 + 1;
      const whiteMove = history[i];
      const blackMove = history[i + 1];

      html += `<span class="move-number">${moveNum}.</span>`;
      html += `<span class="move-item">${whiteMove ? this.game.moveToSAN(whiteMove.move) : ''}</span>`;
      html += `<span class="move-item">${blackMove ? this.game.moveToSAN(blackMove.move) : ''}</span>`;
    }

    moveListEl.innerHTML = html;
    moveListEl.scrollTop = moveListEl.scrollHeight;
  }

  updateCapturedPieces() {
    // Reconstruct captured pieces from history
    const capturedByWhite = [];
    const capturedByBlack = [];

    for (const record of this.game.history) {
      const move = record.move;
      if (move.captured) {
        if (record.color === 'w') {
          capturedByWhite.push(move.captured);
        } else {
          capturedByBlack.push(move.captured);
        }
      }
    }

    const symbols = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛' };

    const whiteCapturedEl = document.getElementById('captured-by-user');
    const blackCapturedEl = document.getElementById('captured-by-bot');
    const topCapturedEl = document.getElementById('top-captured');
    const bottomCapturedEl = document.getElementById('bottom-captured');

    // Pieces captured BY the player (black pieces if player is white)
    const playerCaptures = this.playerColor === 'w' ? capturedByWhite : capturedByBlack;
    const botCaptures = this.playerColor === 'w' ? capturedByBlack : capturedByWhite;

    whiteCapturedEl.textContent = playerCaptures.map(p => symbols[p]).join('');
    blackCapturedEl.textContent = botCaptures.map(p => symbols[p]).join('');

    // Also show in player info bars
    if (this.playerColor === 'w') {
      bottomCapturedEl.textContent = playerCaptures.map(p => symbols[p]).join('');
      topCapturedEl.textContent = botCaptures.map(p => symbols[p]).join('');
    } else {
      topCapturedEl.textContent = playerCaptures.map(p => symbols[p]).join('');
      bottomCapturedEl.textContent = botCaptures.map(p => symbols[p]).join('');
    }
  }

  endGame(status) {
    this.gameActive = false;

    const titleEl = document.getElementById('gameover-title');
    const reasonEl = document.getElementById('gameover-reason');

    if (status.result === 'draw') {
      titleEl.textContent = 'Draw';
      reasonEl.textContent = `Game ended in a draw: ${status.reason}`;
    } else {
      const winner = status.result === this.playerColor ? 'You' : 'Bot';
      titleEl.textContent = `${winner} wins!`;
      reasonEl.textContent = 'Checkmate';
    }

    document.getElementById('gameover-dialog').classList.remove('hidden');
  }
}

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  new ChessApp();
});
