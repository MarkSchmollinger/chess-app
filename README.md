# chess-app

A clean, modern chess game with AI bot opponents. Built with vanilla HTML, CSS, and JavaScript — no dependencies required.

## Features

- **All chess rules implemented**: castling, en passant, pawn promotion, check, checkmate, stalemate, 50-move rule, threefold repetition, and insufficient material
- **Three bot difficulties**: Easy (random), Medium (positional heuristic), Hard (minimax with alpha-beta pruning)
- **Clean interface**: Modern dark theme, intuitive board, move history, captured pieces display
- **Play as White or Black**
- **FEN support** for loading/saving positions

## How to Play

1. Open `index.html` in any modern web browser
2. Select your difficulty and color
3. Click **Start New Game**
4. Click a piece to select it, then click a highlighted square to move

## Project Structure

```
chess-app/
├── index.html      # Main page
├── css/
│   └── style.css   # Styles
├── js/
│   ├── chess.js    # Chess engine (all rules)
│   ├── bot.js      # AI bot with 3 difficulties
│   └── app.js      # UI logic
└── README.md
```

## Bot Difficulties

| Difficulty | Strategy |
|-----------|----------|
| Easy | Random legal moves |
| Medium | One-ply search with material + positional evaluation |
| Hard | Minimax with alpha-beta pruning (depth 2) |

## Rules Implemented

- ✅ Legal move validation (no self-check)
- ✅ Castling (kingside and queenside)
- ✅ En passant capture
- ✅ Pawn promotion (choose Q, R, B, or N)
- ✅ Check and checkmate detection
- ✅ Stalemate detection
- ✅ Threefold repetition draw
- ✅ 50-move rule draw
- ✅ Insufficient material draw
