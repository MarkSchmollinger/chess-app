# chess-app

A chess game with AI bot opponents. Available in two versions:

## Python Desktop App (recommended)

A native desktop application with a windowed GUI. Uses **python-chess** for full rule support and **Stockfish** for strong bot moves (with a built-in fallback engine).

### Setup

```bash
pip install -r requirements.txt
python chess_app.py
```

### Optional: Stockfish

For the strongest moves, download the Stockfish binary:
- **Windows**: https://stockfishchess.org/download/ (or `winget install Stockfish.Stockfish`)
- **macOS**: `brew install stockfish`
- **Linux**: `sudo apt install stockfish` (or `sudo apt install stockfish` on Debian/Ubuntu)

If Stockfish is not found, the app automatically falls back to a built-in minimax engine.

### Features

- All chess rules: castling, en passant, promotion, check/checkmate, stalemate, 50-move rule, threefold repetition, insufficient material
- Three difficulty levels: Easy, Medium, Hard
- Stockfish integration for expert-level play
- Clean tkinter GUI with move history and captured pieces
- Play as White or Black

## Web Version

A self-contained HTML file (`chess.html`) that runs in any browser. No dependencies, no server needed. Includes a strong built-in bot with opening book.

Open `chess.html` in your browser and click "Start New Game".

## Project Structure

```
chess-app/
├── chess_app.py      # Python desktop app (tkinter GUI)
├── chess.html        # Self-contained web version
├── requirements.txt  # Python dependencies
├── index.html        # Web version (multi-file)
├── css/              # Web version styles
├── js/               # Web version scripts
└── README.md
```
