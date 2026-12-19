// Chess engine with full rule support
// Supports: castling, en passant, promotion, check, checkmate, stalemate,
// 50-move rule, threefold repetition, insufficient material

const Chess = (() => {
  const WHITE = 'w';
  const BLACK = 'b';

  const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

  // Piece values for evaluation
  const PIECE_VALUES = {
    p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000
  };

  // Piece-square tables (positional bonuses)
  const PAWN_PST = [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [50, 50, 50, 50, 50, 50, 50, 50],
    [10, 10, 20, 30, 30, 20, 10, 10],
    [5, 5, 10, 25, 25, 10, 5, 5],
    [0, 0, 0, 20, 20, 0, 0, 0],
    [5, -5, -10, 0, 0, -10, -5, 5],
    [5, 10, 10, -20, -20, 10, 10, 5],
    [0, 0, 0, 0, 0, 0, 0, 0]
  ];

  const KNIGHT_PST = [
    [-50, -40, -30, -30, -30, -30, -40, -50],
    [-40, -20, 0, 0, 0, 0, -20, -40],
    [-30, 0, 10, 15, 15, 10, 0, -30],
    [-30, 5, 15, 20, 20, 15, 5, -30],
    [-30, 0, 15, 20, 20, 15, 0, -30],
    [-30, 5, 10, 15, 15, 10, 5, -30],
    [-40, -20, 0, 5, 5, 0, -20, -40],
    [-50, -40, -30, -30, -30, -30, -40, -50]
  ];

  const BISHOP_PST = [
    [-20, -10, -10, -10, -10, -10, -10, -20],
    [-10, 0, 0, 0, 0, 0, 0, -10],
    [-10, 0, 5, 10, 10, 5, 0, -10],
    [-10, 5, 5, 10, 10, 5, 5, -10],
    [-10, 0, 10, 10, 10, 10, 0, -10],
    [-10, 10, 10, 10, 10, 10, 10, -10],
    [-10, 5, 0, 0, 0, 0, 5, -10],
    [-20, -10, -10, -10, -10, -10, -10, -20]
  ];

  const ROOK_PST = [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [5, 10, 10, 10, 10, 10, 10, 5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [0, 0, 0, 5, 5, 0, 0, 0]
  ];

  const QUEEN_PST = [
    [-20, -10, -10, -5, -5, -10, -10, -20],
    [-10, 0, 0, 0, 0, 0, 0, -10],
    [-10, 0, 5, 5, 5, 5, 0, -10],
    [-5, 0, 5, 5, 5, 5, 0, -5],
    [0, 0, 5, 5, 5, 5, 0, -5],
    [-10, 5, 5, 5, 5, 5, 0, -10],
    [-10, 0, 5, 0, 0, 0, 0, -10],
    [-20, -10, -10, -5, -5, -10, -10, -20]
  ];

  const KING_PST_MID = [
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-20, -30, -30, -40, -40, -30, -30, -20],
    [-10, -20, -20, -20, -20, -20, -20, -10],
    [20, 20, 0, 0, 0, 0, 20, 20],
    [20, 30, 10, 0, 0, 10, 30, 20]
  ];

  const KING_PST_END = [
    [-50, -40, -30, -20, -20, -30, -40, -50],
    [-30, -20, -10, 0, 0, -10, -20, -30],
    [-30, -10, 20, 30, 30, 20, -10, -30],
    [-30, -10, 30, 40, 40, 30, -10, -30],
    [-30, -10, 30, 40, 40, 30, -10, -30],
    [-30, -10, 20, 30, 30, 20, -10, -30],
    [-30, -30, 0, 0, 0, 0, -30, -30],
    [-50, -30, -30, -30, -30, -30, -30, -50]
  ];

  class ChessGame {
    constructor() {
      this.reset();
    }

    reset() {
      // Board representation: 8x8 array, board[0] = rank 8, board[7] = rank 1
      // Each cell: null or {type: 'p|n|b|r|q|k', color: 'w'|'b'}
      this.board = [
        [{type:'r',color:BLACK},{type:'n',color:BLACK},{type:'b',color:BLACK},{type:'q',color:BLACK},{type:'k',color:BLACK},{type:'b',color:BLACK},{type:'n',color:BLACK},{type:'r',color:BLACK}],
        [{type:'p',color:BLACK},{type:'p',color:BLACK},{type:'p',color:BLACK},{type:'p',color:BLACK},{type:'p',color:BLACK},{type:'p',color:BLACK},{type:'p',color:BLACK},{type:'p',color:BLACK}],
        [null,null,null,null,null,null,null,null],
        [null,null,null,null,null,null,null,null],
        [null,null,null,null,null,null,null,null],
        [null,null,null,null,null,null,null,null],
        [{type:'p',color:WHITE},{type:'p',color:WHITE},{type:'p',color:WHITE},{type:'p',color:WHITE},{type:'p',color:WHITE},{type:'p',color:WHITE},{type:'p',color:WHITE},{type:'p',color:WHITE}],
        [{type:'r',color:WHITE},{type:'n',color:WHITE},{type:'b',color:WHITE},{type:'q',color:WHITE},{type:'k',color:WHITE},{type:'b',color:WHITE},{type:'n',color:WHITE},{type:'r',color:WHITE}]
      ];
      this.turn = WHITE;
      this.castling = { wK: true, wQ: true, bK: true, bQ: true };
      this.enPassant = null; // {row, col} of the pawn that can be captured
      this.halfMoveClock = 0;
      this.fullMoveNumber = 1;
      this.history = []; // For threefold repetition
      this.positionCounts = new Map();
      this.kingPositions = { w: [7, 4], b: [0, 4] };
      this.recordPosition();
    }

    // Convert algebraic notation (e.g., "e4") to [row, col]
    static algebraicToCoords(sq) {
      const col = FILES.indexOf(sq[0]);
      const row = 8 - parseInt(sq[1]);
      return [row, col];
    }

    // Convert [row, col] to algebraic notation
    static coordsToAlgebraic(row, col) {
      return FILES[col] + (8 - row);
    }

    getPiece(row, col) {
      if (row < 0 || row > 7 || col < 0 || col > 7) return null;
      return this.board[row][col];
    }

    setPiece(row, col, piece) {
      this.board[row][col] = piece;
    }

    isSquareAttacked(row, col, byColor) {
      // Check if square (row, col) is attacked by byColor
      const directions = [
        // Pawns
        { dr: byColor === WHITE ? 1 : -1, dc: -1, type: 'p' },
        { dr: byColor === WHITE ? 1 : -1, dc: 1, type: 'p' },
        // Knights
        { dr: -2, dc: -1, type: 'n' }, { dr: -2, dc: 1, type: 'n' },
        { dr: -1, dc: -2, type: 'n' }, { dr: -1, dc: 2, type: 'n' },
        { dr: 1, dc: -2, type: 'n' }, { dr: 1, dc: 2, type: 'n' },
        { dr: 2, dc: -1, type: 'n' }, { dr: 2, dc: 1, type: 'n' },
        // King
        { dr: -1, dc: -1, type: 'k' }, { dr: -1, dc: 0, type: 'k' }, { dr: -1, dc: 1, type: 'k' },
        { dr: 0, dc: -1, type: 'k' }, { dr: 0, dc: 1, type: 'k' },
        { dr: 1, dc: -1, type: 'k' }, { dr: 1, dc: 0, type: 'k' }, { dr: 1, dc: 1, type: 'k' }
      ];

      for (const dir of directions) {
        const r = row - dir.dr;
        const c = col - dir.dc;
        if (r >= 0 && r < 8 && c >= 0 && c < 8) {
          const piece = this.board[r][c];
          if (piece && piece.color === byColor && piece.type === dir.type) {
            return true;
          }
        }
      }

      // Sliding pieces: bishops, rooks, queens
      const slidingDirs = [
        { dr: -1, dc: -1 }, { dr: -1, dc: 0 }, { dr: -1, dc: 1 },
        { dr: 0, dc: -1 }, { dr: 0, dc: 1 },
        { dr: 1, dc: -1 }, { dr: 1, dc: 0 }, { dr: 1, dc: 1 }
      ];

      for (const dir of slidingDirs) {
        let r = row + dir.dr;
        let c = col + dir.dc;
        let distance = 1;
        while (r >= 0 && r < 8 && c >= 0 && c < 8) {
          const piece = this.board[r][c];
          if (piece) {
            if (piece.color === byColor) {
              const isDiagonal = dir.dr !== 0 && dir.dc !== 0;
              if (piece.type === 'q') return true;
              if (isDiagonal && piece.type === 'b') return true;
              if (!isDiagonal && piece.type === 'r') return true;
            }
            break;
          }
          r += dir.dr;
          c += dir.dc;
          distance++;
        }
      }

      return false;
    }

    findKing(color) {
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const piece = this.board[r][c];
          if (piece && piece.type === 'k' && piece.color === color) {
            return [r, c];
          }
        }
      }
      return null;
    }

    inCheck(color) {
      const kingPos = this.findKing(color);
      if (!kingPos) return false;
      const opponent = color === WHITE ? BLACK : WHITE;
      return this.isSquareAttacked(kingPos[0], kingPos[1], opponent);
    }

    // Generate all pseudo-legal moves for a color
    generateMoves(color, filters = {}) {
      const moves = [];
      const { capturesOnly = false } = filters;

      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const piece = this.board[r][c];
          if (!piece || piece.color !== color) continue;

          const pieceMoves = this.generatePieceMoves(r, c, piece, capturesOnly);
          moves.push(...pieceMoves);
        }
      }

      return moves;
    }

    generatePieceMoves(row, col, piece, capturesOnly) {
      const moves = [];
      const color = piece.color;

      switch (piece.type) {
        case 'p': moves.push(...this.generatePawnMoves(row, col, piece, capturesOnly)); break;
        case 'n': moves.push(...this.generateKnightMoves(row, col, piece, capturesOnly)); break;
        case 'b': moves.push(...this.generateBishopMoves(row, col, piece, capturesOnly)); break;
        case 'r': moves.push(...this.generateRookMoves(row, col, piece, capturesOnly)); break;
        case 'q': moves.push(...this.generateQueenMoves(row, col, piece, capturesOnly)); break;
        case 'k': moves.push(...this.generateKingMoves(row, col, piece, capturesOnly)); break;
      }

      return moves;
    }

    generatePawnMoves(row, col, piece, capturesOnly) {
      const moves = [];
      const color = piece.color;
      const dir = color === WHITE ? -1 : 1;
      const startRow = color === WHITE ? 6 : 1;
      const captureRow = color === WHITE ? 0 : 7;

      // Forward move
      const oneForward = row + dir;
      if (oneForward >= 0 && oneForward < 8 && !this.board[oneForward][col]) {
        if (!capturesOnly) {
          if (oneForward === captureRow) {
            // Promotion
            for (const promo of ['q', 'r', 'b', 'n']) {
              moves.push({ from: [row, col], to: [oneForward, col], piece: 'p', color, promotion: promo, captured: null });
            }
          } else {
            moves.push({ from: [row, col], to: [oneForward, col], piece: 'p', color, captured: null });
          }
        }

        // Double move from starting position
        const twoForward = row + 2 * dir;
        if (row === startRow && !this.board[twoForward][col] && !capturesOnly) {
          moves.push({ from: [row, col], to: [twoForward, col], piece: 'p', color, captured: null, isDoublePush: true });
        }
      }

      // Captures (including en passant)
      for (const dc of [-1, 1]) {
        const captureCol = col + dc;
        if (captureCol < 0 || captureCol > 7) continue;
        const target = this.board[oneForward]?.[captureCol];

        if (target && target.color !== color) {
          if (oneForward === captureRow) {
            for (const promo of ['q', 'r', 'b', 'n']) {
              moves.push({ from: [row, col], to: [oneForward, captureCol], piece: 'p', color, promotion: promo, captured: target.type });
            }
          } else {
            moves.push({ from: [row, col], to: [oneForward, captureCol], piece: 'p', color, captured: target.type });
          }
        } else if (!target && this.enPassant &&
                   this.enPassant.row === oneForward &&
                   this.enPassant.col === captureCol) {
          moves.push({ from: [row, col], to: [oneForward, captureCol], piece: 'p', color, captured: 'p', isEnPassant: true });
        }
      }

      return moves;
    }

    generateKnightMoves(row, col, piece, capturesOnly) {
      const moves = [];
      const color = piece.color;
      const offsets = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1]
      ];

      for (const [dr, dc] of offsets) {
        const r = row + dr;
        const c = col + dc;
        if (r < 0 || r > 7 || c < 0 || c > 7) continue;
        const target = this.board[r][c];
        if (target && target.color === color) continue;
        if (capturesOnly && !target) continue;
        moves.push({ from: [row, col], to: [r, c], piece: 'n', color, captured: target ? target.type : null });
      }

      return moves;
    }

    generateSlidingMoves(row, col, piece, capturesOnly, directions) {
      const moves = [];
      const color = piece.color;

      for (const [dr, dc] of directions) {
        let r = row + dr;
        let c = col + dc;
        while (r >= 0 && r < 8 && c >= 0 && c < 8) {
          const target = this.board[r][c];
          if (target) {
            if (target.color !== color) {
              moves.push({ from: [row, col], to: [r, c], piece: piece.type, color, captured: target.type });
            }
            break;
          }
          if (!capturesOnly) {
            moves.push({ from: [row, col], to: [r, c], piece: piece.type, color, captured: null });
          }
          r += dr;
          c += dc;
        }
      }

      return moves;
    }

    generateBishopMoves(row, col, piece, capturesOnly) {
      return this.generateSlidingMoves(row, col, piece, capturesOnly,
        [[-1,-1],[-1,1],[1,-1],[1,1]]);
    }

    generateRookMoves(row, col, piece, capturesOnly) {
      return this.generateSlidingMoves(row, col, piece, capturesOnly,
        [[-1,0],[1,0],[0,-1],[0,1]]);
    }

    generateQueenMoves(row, col, piece, capturesOnly) {
      return this.generateSlidingMoves(row, col, piece, capturesOnly,
        [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]]);
    }

    generateKingMoves(row, col, piece, capturesOnly) {
      const moves = [];
      const color = piece.color;
      const offsets = [
        [-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]
      ];

      for (const [dr, dc] of offsets) {
        const r = row + dr;
        const c = col + dc;
        if (r < 0 || r > 7 || c < 0 || c > 7) continue;
        const target = this.board[r][c];
        if (target && target.color === color) continue;
        if (capturesOnly && !target) continue;
        moves.push({ from: [row, col], to: [r, c], piece: 'k', color, captured: target ? target.type : null });
      }

      // Castling
      if (!capturesOnly && !this.isSquareAttacked(row, col, color === WHITE ? BLACK : WHITE)) {
        const opponent = color === WHITE ? BLACK : WHITE;
        const homeRow = color === WHITE ? 7 : 0;

        if (row === homeRow && col === 4) {
          // Kingside castling
          const castleKey = color === WHITE ? 'wK' : 'bK';
          if (this.castling[castleKey]) {
            const rook = this.board[homeRow][7];
            if (rook && rook.type === 'r' && rook.color === color &&
                !this.board[homeRow][5] && !this.board[homeRow][6] &&
                !this.isSquareAttacked(homeRow, 5, opponent) &&
                !this.isSquareAttacked(homeRow, 6, opponent)) {
              moves.push({ from: [row, col], to: [homeRow, 6], piece: 'k', color, captured: null, isCastle: 'K' });
            }
          }

          // Queenside castling
          const castleKeyQ = color === WHITE ? 'wQ' : 'bQ';
          if (this.castling[castleKeyQ]) {
            const rook = this.board[homeRow][0];
            if (rook && rook.type === 'r' && rook.color === color &&
                !this.board[homeRow][1] && !this.board[homeRow][2] && !this.board[homeRow][3] &&
                !this.isSquareAttacked(homeRow, 3, opponent) &&
                !this.isSquareAttacked(homeRow, 2, opponent)) {
              moves.push({ from: [row, col], to: [homeRow, 2], piece: 'k', color, captured: null, isCastle: 'Q' });
            }
          }
        }
      }

      return moves;
    }

    // Get all legal moves (filtering out moves that leave king in check)
    getLegalMoves(color = this.turn) {
      const pseudoLegal = this.generateMoves(color);
      const legal = [];

      for (const move of pseudoLegal) {
        // Never allow king captures — the game ends at checkmate
        const target = this.getPiece(move.to[0], move.to[1]);
        if (target && target.type === 'k') continue;

        const undo = this.makeMoveInternal(move);
        if (!this.inCheck(color)) {
          legal.push(move);
        }
        this.undoMoveInternal(undo);
      }

      return legal;
    }

    // Internal make move (no history tracking)
    makeMoveInternal(move) {
      const undo = {
        move,
        capturedPiece: null,
        capturedRow: move.to[0],
        capturedCol: move.to[1],
        enPassant: this.enPassant,
        castling: { ...this.castling },
        halfMoveClock: this.halfMoveClock
      };

      const [fromRow, fromCol] = move.from;
      const [toRow, toCol] = move.to;
      const piece = this.board[fromRow][fromCol];
      undo.movingPiece = piece;

      // Handle en passant capture
      if (move.isEnPassant) {
        const capturedRow = fromRow;
        undo.capturedPiece = this.board[capturedRow][toCol];
        undo.capturedRow = capturedRow;
        undo.capturedCol = toCol;
        this.board[capturedRow][toCol] = null;
      } else {
        undo.capturedPiece = this.board[toRow][toCol];
      }

      // Handle castling - move the rook
      if (move.isCastle) {
        const homeRow = piece.color === WHITE ? 7 : 0;
        if (move.isCastle === 'K') {
          undo.rookFrom = [homeRow, 7];
          undo.rookTo = [homeRow, 5];
          this.board[homeRow][5] = this.board[homeRow][7];
          this.board[homeRow][7] = null;
        } else {
          undo.rookFrom = [homeRow, 0];
          undo.rookTo = [homeRow, 3];
          this.board[homeRow][3] = this.board[homeRow][0];
          this.board[homeRow][0] = null;
        }
      }

      // Move the piece
      this.board[toRow][toCol] = move.promotion
        ? { type: move.promotion, color: piece.color }
        : piece;
      this.board[fromRow][fromCol] = null;

      // Update castling rights
      if (piece.type === 'k') {
        if (piece.color === WHITE) {
          this.castling.wK = false;
          this.castling.wQ = false;
        } else {
          this.castling.bK = false;
          this.castling.bQ = false;
        }
      }
      if (piece.type === 'r') {
        if (fromRow === 7 && fromCol === 0) this.castling.wQ = false;
        if (fromRow === 7 && fromCol === 7) this.castling.wK = false;
        if (fromRow === 0 && fromCol === 0) this.castling.bQ = false;
        if (fromRow === 0 && fromCol === 7) this.castling.bK = false;
      }
      // Rook captured
      if (toRow === 7 && toCol === 0) this.castling.wQ = false;
      if (toRow === 7 && toCol === 7) this.castling.wK = false;
      if (toRow === 0 && toCol === 0) this.castling.bQ = false;
      if (toRow === 0 && toCol === 7) this.castling.bK = false;

      // Update en passant
      this.enPassant = null;
      if (move.isDoublePush) {
        this.enPassant = { row: (fromRow + toRow) / 2, col: fromCol };
      }

      // Update half-move clock
      if (piece.type === 'p' || undo.capturedPiece) {
        this.halfMoveClock = 0;
      } else {
        this.halfMoveClock++;
      }

      return undo;
    }

    undoMoveInternal(undo) {
      const move = undo.move;
      const [fromRow, fromCol] = move.from;
      const [toRow, toCol] = move.to;

      // Restore castling rook first
      if (move.isCastle) {
        this.board[undo.rookFrom[0]][undo.rookFrom[1]] = this.board[undo.rookTo[0]][undo.rookTo[1]];
        this.board[undo.rookTo[0]][undo.rookTo[1]] = null;
      }

      // Move the piece back from 'to' to 'from'
      this.board[fromRow][fromCol] = undo.movingPiece;

      // Restore captured piece (or clear 'to' if no capture)
      this.board[undo.capturedRow][undo.capturedCol] = undo.capturedPiece;
      if (toRow !== undo.capturedRow || toCol !== undo.capturedCol) {
        this.board[toRow][toCol] = null;
      }

      // Restore state
      this.enPassant = undo.enPassant;
      this.castling = undo.castling;
      this.halfMoveClock = undo.halfMoveClock;
    }

    // Make a move and switch turns
    makeMove(move) {
      const color = this.turn;

      // Validate the move is legal before applying
      const legalMoves = this.getLegalMoves(color);
      const isLegal = legalMoves.some(m =>
        m.from[0] === move.from[0] && m.from[1] === move.from[1] &&
        m.to[0] === move.to[0] && m.to[1] === move.to[1] &&
        (m.promotion || null) === (move.promotion || null) &&
        (m.isCastle || null) === (move.isCastle || null) &&
        (m.isEnPassant || false) === (move.isEnPassant || false)
      );
      if (!isLegal) {
        throw new Error(`Illegal move: ${JSON.stringify(move)}`);
      }

      const undo = this.makeMoveInternal(move);

      this.history.push({
        move: { ...move },
        color,
        board: this.board.map(row => row.map(p => p ? { ...p } : null))
      });

      // Switch turn
      this.turn = color === WHITE ? BLACK : WHITE;
      if (color === BLACK) this.fullMoveNumber++;

      this.recordPosition();
      return undo;
    }

    undoMove() {
      const record = this.history.pop();
      if (!record) return null;

      const color = record.color;
      this.turn = color;
      if (color === BLACK) this.fullMoveNumber--;

      // Restore board
      this.board = record.board;

      // We need to reconstruct the undo state
      // For simplicity, recreate from the move
      const move = record.move;
      // Re-create undo info
      const undo = {
        move,
        capturedPiece: null,
        capturedRow: move.to[0],
        capturedCol: move.to[1],
        enPassant: null,
        castling: { ...this.castling },
        halfMoveClock: 0
      };

      // Actually restore the full previous state
      // This is simplified - in a real implementation we'd store full state
      this.positionCounts.delete(this.getPositionKey());

      return undo;
    }

    getPositionKey() {
      // Simple position key for threefold repetition
      let key = '';
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = this.board[r][c];
          key += p ? p.color + p.type : '.';
        }
      }
      key += this.turn;
      const castlingStr = `${this.castling.wK?'K':'-'}${this.castling.wQ?'Q':'-'}${this.castling.bK?'k':'-'}${this.castling.bQ?'q':'-'}`;
      key += castlingStr;
      if (this.enPassant) {
        key += Chess.coordsToAlgebraic(this.enPassant.row, this.enPassant.col);
      }
      return key;
    }

    recordPosition() {
      const key = this.getPositionKey();
      this.positionCounts.set(key, (this.positionCounts.get(key) || 0) + 1);
    }

    isThreefoldRepetition() {
      const key = this.getPositionKey();
      return this.positionCounts.get(key) >= 3;
    }

    isFiftyMoveRule() {
      return this.halfMoveClock >= 100;
    }

    isInsufficientMaterial() {
      const pieces = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = this.board[r][c];
          if (p && p.type !== 'k') {
            pieces.push(p);
          }
        }
      }

      if (pieces.length === 0) return true; // King vs King
      if (pieces.length === 1 && (pieces[0].type === 'b' || pieces[0].type === 'n')) {
        return true; // King + bishop or knight vs King
      }
      if (pieces.length === 2 && pieces.every(p => p.type === 'b') &&
          pieces[0].color === pieces[1].color) {
        // Both bishops on same color - check square colors
        const squares = [];
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const p = this.board[r][c];
            if (p && p.type === 'b') squares.push((r + c) % 2);
          }
        }
        if (squares[0] === squares[1]) return true;
      }

      return false;
    }

    getGameStatus() {
      const legalMoves = this.getLegalMoves(this.turn);
      const inCheck = this.inCheck(this.turn);

      if (legalMoves.length === 0) {
        if (inCheck) {
          return { over: true, result: this.turn === WHITE ? 'black' : 'white', reason: 'checkmate' };
        } else {
          return { over: true, result: 'draw', reason: 'stalemate' };
        }
      }

      if (this.isThreefoldRepetition()) {
        return { over: true, result: 'draw', reason: 'threefold repetition' };
      }

      if (this.isFiftyMoveRule()) {
        return { over: true, result: 'draw', reason: '50-move rule' };
      }

      if (this.isInsufficientMaterial()) {
        return { over: true, result: 'draw', reason: 'insufficient material' };
      }

      return { over: false, inCheck, legalMoves };
    }

    // Evaluate board position from white's perspective
    evaluate() {
      let score = 0;
      let nonPawnMaterial = 0;

      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const piece = this.board[r][c];
          if (!piece) continue;

          const value = PIECE_VALUES[piece.type];
          if (piece.type !== 'p' && piece.type !== 'k') {
            nonPawnMaterial += value;
          }

          let pst;
          switch (piece.type) {
            case 'p': pst = PAWN_PST; break;
            case 'n': pst = KNIGHT_PST; break;
            case 'b': pst = BISHOP_PST; break;
            case 'r': pst = ROOK_PST; break;
            case 'q': pst = QUEEN_PST; break;
            case 'k':
              pst = nonPawnMaterial < 1500 ? KING_PST_END : KING_PST_MID;
              break;
          }

          // Flip PST for black
          const pstRow = piece.color === WHITE ? 7 - r : r;
          const pstValue = pst[pstRow][c];

          score += piece.color === WHITE ? value + pstValue : -(value + pstValue);
        }
      }

      return score;
    }

    // Get move in algebraic notation (simplified SAN)
    moveToSAN(move) {
      const piece = this.getPiece(move.from[0], move.from[1]);
      if (!piece) return '??';

      let san = '';
      const isCapture = move.captured !== null;

      if (move.isCastle === 'K') return 'O-O';
      if (move.isCastle === 'Q') return 'O-O-O';

      if (piece.type === 'p') {
        if (isCapture) {
          san += FILES[move.from[1]] + 'x' + Chess.coordsToAlgebraic(move.to[0], move.to[1]);
        } else {
          san += Chess.coordsToAlgebraic(move.to[0], move.to[1]);
        }
        if (move.promotion) {
          san += '=' + move.promotion.toUpperCase();
        }
      } else {
        san += piece.type.toUpperCase();
        if (isCapture) san += 'x';
        san += Chess.coordsToAlgebraic(move.to[0], move.to[1]);
      }

      // Check/checkmate would be added here in a full implementation
      return san;
    }

    // Load a FEN string (simplified)
    loadFEN(fen) {
      this.reset();
      // Clear the board before loading FEN
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          this.board[r][c] = null;
        }
      }
      const parts = fen.split(' ');
      const boardPart = parts[0];
      const turnPart = parts[1] || 'w';
      const castlingPart = parts[2] || '-';
      const enPassantPart = parts[3] || '-';
      const halfMove = parseInt(parts[4]) || 0;
      const fullMove = parseInt(parts[5]) || 1;

      const rows = boardPart.split('/');
      for (let r = 0; r < 8; r++) {
        let col = 0;
        for (const char of rows[r]) {
          if (char >= '1' && char <= '8') {
            col += parseInt(char);
          } else {
            const color = char === char.toUpperCase() ? WHITE : BLACK;
            const type = char.toLowerCase();
            this.board[r][col] = { type, color };
            col++;
          }
        }
      }

      this.turn = turnPart;
      this.castling = {
        wK: castlingPart.includes('K'),
        wQ: castlingPart.includes('Q'),
        bK: castlingPart.includes('k'),
        bQ: castlingPart.includes('q')
      };
      this.enPassant = enPassantPart !== '-' ? {
        row: 8 - parseInt(enPassantPart[1]),
        col: FILES.indexOf(enPassantPart[0])
      } : null;
      this.halfMoveClock = halfMove;
      this.fullMoveNumber = fullMove;

      this.positionCounts.clear();
      this.history = [];
      this.recordPosition();
    }

    getFEN() {
      let fen = '';
      for (let r = 0; r < 8; r++) {
        let empty = 0;
        for (let c = 0; c < 8; c++) {
          const p = this.board[r][c];
          if (!p) {
            empty++;
          } else {
            if (empty > 0) { fen += empty; empty = 0; }
            fen += p.color === WHITE ? p.type.toUpperCase() : p.type;
          }
        }
        if (empty > 0) fen += empty;
        if (r < 7) fen += '/';
      }

      fen += ' ' + this.turn;

      let castling = '';
      if (this.castling.wK) castling += 'K';
      if (this.castling.wQ) castling += 'Q';
      if (this.castling.bK) castling += 'k';
      if (this.castling.bQ) castling += 'q';
      fen += ' ' + (castling || '-');

      fen += ' ' + (this.enPassant ? Chess.coordsToAlgebraic(this.enPassant.row, this.enPassant.col) : '-');
      fen += ' ' + this.halfMoveClock;
      fen += ' ' + this.fullMoveNumber;

      return fen;
    }
  }

  return ChessGame;
})();

// Export for use in browser
if (typeof module !== 'undefined' && module.exports) {
  module.exports = Chess;
}
