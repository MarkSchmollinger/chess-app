#!/usr/bin/env python3
"""
Chess App — Python desktop version
Full chess rules via python-chess. Stockfish support with fallback bot.
Features: Undo, Flip, Hint, Resign, Draw offer, PGN export/import,
eval bar, 2-player mode, move sounds.
"""

import sys
import threading
import queue
import webbrowser
import os

try:
    import chess
    import chess.engine
    import chess.pgn
except ImportError:
    print("Missing dependency. Installing python-chess...")
    import subprocess
    subprocess.check_call([sys.executable, "-m", "pip", "install", "python-chess"])
    import chess
    import chess.engine
    import chess.pgn

import tkinter as tk
from tkinter import ttk, messagebox, filedialog

PIECE_SYMBOLS = {
    chess.PAWN: {"w": "\u2659", "b": "\u265F"},
    chess.KNIGHT: {"w": "\u2658", "b": "\u265E"},
    chess.BISHOP: {"w": "\u2657", "b": "\u265D"},
    chess.ROOK: {"w": "\u2656", "b": "\u265C"},
    chess.QUEEN: {"w": "\u2655", "b": "\u265B"},
    chess.KING: {"w": "\u2654", "b": "\u265A"},
}


class SimpleBot:
    """Fallback bot: minimax with alpha-beta pruning."""

    PIECE_VALUES = {
        chess.PAWN: 100, chess.KNIGHT: 320, chess.BISHOP: 330,
        chess.ROOK: 500, chess.QUEEN: 900, chess.KING: 0,
    }

    def __init__(self, difficulty="medium"):
        self.difficulty = difficulty
        self.depths = {"easy": 1, "medium": 2, "hard": 3}

    def get_move(self, board):
        legal_moves = list(board.legal_moves)
        if not legal_moves:
            return None
        if self.difficulty == "easy":
            import random
            return random.choice(legal_moves)
        depth = self.depths.get(self.difficulty, 2)
        return self._search_root(board, legal_moves, depth)

    def evaluate(self, board):
        score = 0
        for square, piece in board.piece_map().items():
            value = self.PIECE_VALUES[piece.piece_type]
            score += value if piece.color == chess.WHITE else -value
        return score

    def _search_root(self, board, moves, depth):
        maximizing = board.turn == chess.WHITE
        best_score = float("-inf") if maximizing else float("inf")
        best_moves = []
        for move in moves:
            board.push(move)
            score = self._minimax(board, depth - 1, float("-inf"), float("inf"), not maximizing)
            board.pop()
            if maximizing:
                if score > best_score:
                    best_score = score; best_moves = [move]
                elif score == best_score:
                    best_moves.append(move)
            else:
                if score < best_score:
                    best_score = score; best_moves = [move]
                elif score == best_score:
                    best_moves.append(move)
        import random
        return random.choice(best_moves) if best_moves else moves[0]

    def _minimax(self, board, depth, alpha, beta, maximizing):
        if depth == 0 or board.is_game_over():
            return self.evaluate(board)
        if maximizing:
            max_eval = float("-inf")
            for move in board.legal_moves:
                board.push(move)
                max_eval = max(max_eval, self._minimax(board, depth - 1, alpha, beta, False))
                board.pop()
                alpha = max(alpha, max_eval)
                if beta <= alpha: break
            return max_eval
        else:
            min_eval = float("inf")
            for move in board.legal_moves:
                board.push(move)
                min_eval = min(min_eval, self._minimax(board, depth - 1, alpha, beta, True))
                board.pop()
                beta = min(beta, min_eval)
                if beta <= alpha: break
            return min_eval


class ChessApp:
    def __init__(self, root):
        self.root = root
        self.root.title("Chess App")
        self.root.geometry("1100x850")
        self.root.minsize(900, 700)
        self.root.configure(bg="#1a1a2e")

        self.board = chess.Board()
        self.player_color = chess.WHITE
        self.bot_color = chess.BLACK
        self.selected_square = None
        self.legal_moves = []
        self.game_active = False
        self.thinking = False
        self.move_queue = queue.Queue()
        self.flipped = False
        self.two_player_mode = False
        self.sound_enabled = True
        self.hint_move = None

        self.stockfish_engine = None
        self.simple_bot = SimpleBot("medium")
        self.use_stockfish = False
        self.difficulty = "medium"

        self._setup_ui()
        self._check_stockfish()
        self._create_board()
        self._update_board()

    # ============ UI SETUP ============

    def _setup_ui(self):
        main = ttk.Frame(self.root, padding=10)
        main.pack(fill=tk.BOTH, expand=True)

        # Header
        header = tk.Frame(main, bg="#1a1a2e")
        header.pack(fill=tk.X, pady=(0, 8))
        tk.Label(header, text="♔ Chess App", font=("Segoe UI", 26, "bold"),
                 bg="#1a1a2e", fg="#e94560").pack()
        tk.Label(header, text="Play against the computer or a friend",
                 font=("Segoe UI", 10), bg="#1a1a2e", fg="#a0a0a0").pack()

        # Engine status
        status_frame = tk.Frame(main, bg="#1a1a2e")
        status_frame.pack(fill=tk.X, pady=(0, 8))
        self.engine_status_label = tk.Label(status_frame, text="Checking for Stockfish...",
                                            font=("Segoe UI", 9), bg="#1a1a2e", fg="#ff9800")
        self.engine_status_label.pack(side=tk.LEFT)
        self.stockfish_link = tk.Label(status_frame, text="  [Download Stockfish]",
                                        font=("Segoe UI", 9, "underline"), bg="#1a1a2e",
                                        fg="#4da6ff", cursor="hand2")
        self.stockfish_link.pack(side=tk.LEFT)
        self.stockfish_link.bind("<Button-1>", lambda e: self._open_stockfish_download())
        self.stockfish_link.pack_forget()

        # Game area
        game_frame = tk.Frame(main, bg="#1a1a2e")
        game_frame.pack(fill=tk.BOTH, expand=True)

        # Eval bar (left of board)
        self.eval_bar_container = tk.Frame(game_frame, bg="#1a1a2e", width=20)
        self.eval_bar_container.pack(side=tk.LEFT, fill=tk.Y, padx=(0, 5))
        self.eval_bar_container.pack_propagate(False)
        self.eval_white = tk.Frame(self.eval_bar_container, bg="#ffffff", height=100)
        self.eval_white.pack(fill=tk.BOTH, expand=True)
        self.eval_black = tk.Frame(self.eval_bar_container, bg="#000000", height=100)
        self.eval_black.pack(fill=tk.BOTH, expand=True)

        # Board container
        board_container = tk.Frame(game_frame, bg="#3d2817", padx=4, pady=4)
        board_container.pack(side=tk.LEFT, fill=tk.BOTH, expand=True, padx=(0, 10))

        self.board_frame = tk.Frame(board_container, bg="#3d2817")
        self.board_frame.pack(fill=tk.BOTH, expand=True)

        # Sidebar
        sidebar = tk.Frame(game_frame, bg="#1a1a2e", width=280)
        sidebar.pack(side=tk.RIGHT, fill=tk.Y)
        sidebar.pack_propagate(False)
        self._create_sidebar(sidebar)

        # Action buttons toolbar
        toolbar = tk.Frame(main, bg="#1a1a2e")
        toolbar.pack(fill=tk.X, pady=(8, 0))

        btn_style = {"bg": "#16213e", "fg": "#eaeaea", "font": ("Segoe UI", 9),
                     "relief": tk.FLAT, "cursor": "hand2", "padx": 10, "pady": 5}

        tk.Button(toolbar, text="↶ Undo", command=self._undo_move, **btn_style).pack(side=tk.LEFT, padx=2)
        tk.Button(toolbar, text="⇅ Flip", command=self._flip_board, **btn_style).pack(side=tk.LEFT, padx=2)
        tk.Button(toolbar, text="💡 Hint", command=self._show_hint, **btn_style).pack(side=tk.LEFT, padx=2)
        tk.Button(toolbar, text="🏳 Resign", command=self._resign, **btn_style).pack(side=tk.LEFT, padx=2)
        tk.Button(toolbar, text="🤝 Draw", command=self._offer_draw, **btn_style).pack(side=tk.LEFT, padx=2)
        tk.Button(toolbar, text="💾 Export", command=self._export_pgn, **btn_style).pack(side=tk.LEFT, padx=2)
        tk.Button(toolbar, text="📂 Import", command=self._import_pgn, **btn_style).pack(side=tk.LEFT, padx=2)

        # Toggles
        self.sound_var = tk.BooleanVar(value=True)
        tk.Checkbutton(toolbar, text="🔊 Sound", variable=self.sound_var,
                       bg="#1a1a2e", fg="#a0a0a0", selectcolor="#1a1a2e",
                       font=("Segoe UI", 9), activebackground="#1a1a2e",
                       command=self._on_sound_toggle).pack(side=tk.LEFT, padx=10)

        self.two_player_var = tk.BooleanVar(value=False)
        tk.Checkbutton(toolbar, text="👥 2-Player", variable=self.two_player_var,
                       bg="#1a1a2e", fg="#a0a0a0", selectcolor="#1a1a2e",
                       font=("Segoe UI", 9), activebackground="#1a1a2e",
                       command=self._on_two_player_toggle).pack(side=tk.LEFT, padx=10)

        # Bottom controls
        controls = tk.Frame(main, bg="#1a1a2e")
        controls.pack(fill=tk.X, pady=(8, 0))

        tk.Label(controls, text="Difficulty:", bg="#1a1a2e", fg="#a0a0a0",
                 font=("Segoe UI", 10)).pack(side=tk.LEFT, padx=(0, 5))
        self.difficulty_var = tk.StringVar(value="medium")
        diff_menu = ttk.Combobox(controls, textvariable=self.difficulty_var,
                                  values=["easy", "medium", "hard"], state="readonly", width=10)
        diff_menu.pack(side=tk.LEFT, padx=(0, 15))
        diff_menu.bind("<<ComboboxSelected>>", self._on_difficulty_change)

        tk.Label(controls, text="Play as:", bg="#1a1a2e", fg="#a0a0a0",
                 font=("Segoe UI", 10)).pack(side=tk.LEFT, padx=(0, 5))
        self.color_var = tk.StringVar(value="White")
        color_menu = ttk.Combobox(controls, textvariable=self.color_var,
                                   values=["White", "Black"], state="readonly", width=10)
        color_menu.pack(side=tk.LEFT, padx=(0, 15))

        tk.Button(controls, text="Start New Game", command=self._start_new_game,
                  bg="#e94560", fg="white", font=("Segoe UI", 10, "bold"),
                  relief=tk.FLAT, padx=20, pady=8, cursor="hand2").pack(side=tk.RIGHT)

    def _create_sidebar(self, parent):
        status_frame = tk.Frame(parent, bg="#0f3460", padx=12, pady=10)
        status_frame.pack(fill=tk.X, pady=(0, 10))
        tk.Label(status_frame, text="GAME STATUS", font=("Segoe UI", 9, "bold"),
                 bg="#0f3460", fg="#a0a0a0").pack(anchor=tk.W)
        self.status_label = tk.Label(status_frame, text="Click 'Start New Game' to begin",
                                      font=("Segoe UI", 11), bg="#16213e", fg="#eaeaea",
                                      padx=8, pady=6)
        self.status_label.pack(fill=tk.X, pady=(5, 0))

        moves_frame = tk.Frame(parent, bg="#0f3460", padx=12, pady=10)
        moves_frame.pack(fill=tk.BOTH, expand=True, pady=(0, 10))
        tk.Label(moves_frame, text="MOVES", font=("Segoe UI", 9, "bold"),
                 bg="#0f3460", fg="#a0a0a0").pack(anchor=tk.W)
        self.move_text = tk.Text(moves_frame, bg="#16213e", fg="#eaeaea",
                                  font=("Courier", 10), relief=tk.FLAT, wrap=tk.WORD)
        self.move_text.pack(fill=tk.BOTH, expand=True, pady=(5, 0))

        captured_frame = tk.Frame(parent, bg="#0f3460", padx=12, pady=10)
        captured_frame.pack(fill=tk.X)
        tk.Label(captured_frame, text="CAPTURED", font=("Segoe UI", 9, "bold"),
                 bg="#0f3460", fg="#a0a0a0").pack(anchor=tk.W)
        self.captured_user_label = tk.Label(captured_frame, text="By you: ",
                                             font=("Segoe UI", 12), bg="#0f3460", fg="#eaeaea")
        self.captured_user_label.pack(anchor=tk.W, pady=(5, 0))
        self.captured_bot_label = tk.Label(captured_frame, text="By bot: ",
                                            font=("Segoe UI", 12), bg="#0f3460", fg="#eaeaea")
        self.captured_bot_label.pack(anchor=tk.W, pady=(2, 0))

    # ============ BOARD ============

    def _create_board(self):
        for row in self.board_frame.winfo_children():
            row.destroy()

        for display_row in range(8):
            row_frame = tk.Frame(self.board_frame, bg="#3d2817")
            row_frame.pack(fill=tk.BOTH, expand=True)
            for display_col in range(8):
                # Map display position to actual board position (accounting for flip)
                if self.flipped:
                    row = display_row
                    col = 7 - display_col
                else:
                    row = display_row
                    col = display_col

                is_light = (row + col) % 2 == 0
                bg = "#f0d9b5" if is_light else "#b58863"
                sq_name = chess.square_name(chess.square(col, 7 - row))
                btn = tk.Button(row_frame, text="", width=7, height=3,
                                bg=bg, fg="#000000", font=("Segoe UI Symbol", 32),
                                relief=tk.FLAT, cursor="hand2",
                                command=lambda r=row, c=col: self._on_square_click(r, c))
                btn.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
                btn.sq_row = row
                btn.sq_col = col
                btn.sq_name = sq_name

    def _on_square_click(self, row, col):
        if not self.game_active or self.thinking:
            return

        # In 2-player mode, both colors can move
        if not self.two_player_mode and self.board.turn != self.player_color:
            return

        square = chess.square(col, 7 - row)
        piece = self.board.piece_at(square)

        if self.selected_square is not None:
            for move in self.legal_moves:
                if move.to_square == square:
                    if move.promotion:
                        self._show_promotion_dialog(move)
                    else:
                        self._make_user_move(move)
                    return

            if piece and piece.color == self.board.turn:
                self.selected_square = square
                self.legal_moves = [m for m in self.board.legal_moves if m.from_square == square]
                self._update_board()
                return

            self.selected_square = None
            self.legal_moves = []
            self._update_board()
            return

        if piece and piece.color == self.board.turn:
            self.selected_square = square
            self.legal_moves = [m for m in self.board.legal_moves if m.from_square == square]
            self._update_board()

    def _show_promotion_dialog(self, move):
        dialog = tk.Toplevel(self.root)
        dialog.title("Promote Pawn")
        dialog.geometry("350x140")
        dialog.configure(bg="#0f3460")
        dialog.transient(self.root)
        dialog.grab_set()

        tk.Label(dialog, text="Promote to:", font=("Segoe UI", 14, "bold"),
                 bg="#0f3460", fg="#eaeaea").pack(pady=15)

        btn_frame = tk.Frame(dialog, bg="#0f3460")
        btn_frame.pack(pady=10)

        for piece_type, symbol in [("q", "♕"), ("r", "♖"), ("b", "♗"), ("n", "♘")]:
            btn = tk.Button(btn_frame, text=symbol, font=("Segoe UI Symbol", 32),
                            bg="#16213e", fg="#eaeaea", width=4, height=2,
                            relief=tk.FLAT, cursor="hand2",
                            command=lambda pt=piece_type: self._handle_promotion(move, pt, dialog))
            btn.pack(side=tk.LEFT, padx=8)

    def _handle_promotion(self, move, piece_type, dialog):
        dialog.destroy()
        promotion_map = {"q": chess.QUEEN, "r": chess.ROOK, "b": chess.BISHOP, "n": chess.KNIGHT}
        move.promotion = promotion_map[piece_type]
        self._make_user_move(move)

    # ============ MOVE HANDLING ============

    def _make_user_move(self, move):
        try:
            self.board.push(move)
        except Exception:
            return

        self._play_sound()
        self.selected_square = None
        self.legal_moves = []
        self.hint_move = None
        self._update_board()
        self._update_move_list()
        self._update_captured()
        self._update_eval_bar()
        self._update_status()

        if self.board.is_game_over():
            self._end_game()
            return

        if not self.two_player_mode:
            self.thinking = True
            self._update_status()
            threading.Thread(target=self._bot_turn, daemon=True).start()

    def _bot_turn(self):
        move = None

        if self.use_stockfish and self.stockfish_engine:
            try:
                depth_map = {"easy": 8, "medium": 14, "hard": 18}
                depth = depth_map.get(self.difficulty, 14)
                info = self.stockfish_engine.analyse(self.board, chess.engine.Limit(depth=depth))
                move = info["pv"][0] if info.get("pv") else None
            except Exception:
                self.use_stockfish = False
                self.root.after(0, lambda: self.engine_status_label.config(
                    text="⚠ Stockfish error — using built-in engine", fg="#ff9800"))
                self.root.after(0, lambda: self.stockfish_link.pack(side=tk.LEFT))

        if move is None:
            self.simple_bot.difficulty = self.difficulty
            move = self.simple_bot.get_move(self.board)

        self.move_queue.put(move)
        self.root.after(100, self._process_bot_move)

    def _process_bot_move(self):
        try:
            move = self.move_queue.get_nowait()
        except queue.Empty:
            self.thinking = False
            self._update_status()
            return

        self.thinking = False
        if move is None:
            self._update_status()
            return

        try:
            self.board.push(move)
        except Exception:
            self._update_status()
            return

        self._play_sound()
        self._update_board()
        self._update_move_list()
        self._update_captured()
        self._update_eval_bar()
        self._update_status()

        if self.board.is_game_over():
            self._end_game()

    # ============ FEATURE 1: UNDO ============

    def _undo_move(self):
        if not self.game_active or self.thinking:
            return
        if not self.board.move_stack:
            return

        moves_to_pop = 1
        if not self.two_player_mode:
            # Pop bot's move + user's move (2 plies) if possible
            if len(self.board.move_stack) >= 2:
                moves_to_pop = 2
            elif len(self.board.move_stack) == 1:
                moves_to_pop = 1

        for _ in range(moves_to_pop):
            if self.board.move_stack:
                self.board.pop()

        self.selected_square = None
        self.legal_moves = []
        self.hint_move = None
        self._update_board()
        self._update_move_list()
        self._update_captured()
        self._update_eval_bar()
        self._update_status()

    # ============ FEATURE 2: FLIP BOARD ============

    def _flip_board(self):
        self.flipped = not self.flipped
        self._create_board()
        self._update_board()

    # ============ FEATURE 3: HINT ============

    def _show_hint(self):
        if not self.game_active or self.thinking:
            return
        if self.two_player_mode:
            messagebox.showinfo("Hint", "Hints are only available in single-player mode.")
            return

        def get_hint():
            move = None
            if self.use_stockfish and self.stockfish_engine:
                try:
                    info = self.stockfish_engine.analyse(self.board, chess.engine.Limit(depth=12))
                    move = info["pv"][0] if info.get("pv") else None
                except Exception:
                    pass
            if move is None:
                self.simple_bot.difficulty = "hard"
                move = self.simple_bot.get_move(self.board)
            self.move_queue.put(move)
            self.root.after(100, self._process_hint)

        threading.Thread(target=get_hint, daemon=True).start()

    def _process_hint(self):
        try:
            move = self.move_queue.get_nowait()
        except queue.Empty:
            return

        if move:
            self.hint_move = move
            san = self.board.san(move)
            self.status_label.config(text=f"💡 Hint: {san}", fg="#4da6ff")
            # Highlight the hint move
            self._update_board()

    # ============ FEATURE 4: RESIGN ============

    def _resign(self):
        if not self.game_active:
            return
        if self.two_player_mode:
            messagebox.showinfo("Resign", "In 2-player mode, the losing player should start a new game.")
            return

        if messagebox.askyesno("Resign", "Are you sure you want to resign?"):
            self.game_active = False
            winner = "Bot" if self.player_color == chess.WHITE else "Bot"
            messagebox.showinfo("Game Over", f"You resigned. {winner} wins!")
            self._update_status()
            self.status_label.config(text="You resigned", fg="#e94560")

    # ============ FEATURE 5: OFFER DRAW ============

    def _offer_draw(self):
        if not self.game_active or self.thinking:
            return
        if self.two_player_mode:
            messagebox.showinfo("Draw Offer", "In 2-player mode, agree on a draw verbally.")
            return

        # Bot evaluates position — accepts if roughly equal or bot is losing
        evaluation = self.simple_bot.evaluate(self.board)
        # evaluation is from White's perspective
        if self.player_color == chess.WHITE:
            bot_eval = -evaluation
        else:
            bot_eval = evaluation

        # Bot accepts if it's losing (eval < -50) or position is equal (|eval| < 50)
        if bot_eval < 50:
            self.game_active = False
            messagebox.showinfo("Draw Offer", "Bot accepted! Game is a draw.")
            self.status_label.config(text="Draw (agreement)", fg="#4caf50")
        else:
            messagebox.showinfo("Draw Offer", "Bot declined the draw offer.")

    # ============ FEATURE 6 & 7: PGN EXPORT/IMPORT ============

    def _export_pgn(self):
        if not self.board.move_stack:
            messagebox.showwarning("Export", "No moves to export yet.")
            return

        filepath = filedialog.asksaveasfilename(
            defaultextension=".pgn",
            filetypes=[("PGN files", "*.pgn"), ("All files", "*.*")],
            title="Export Game as PGN"
        )
        if not filepath:
            return

        try:
            game = chess.pgn.Game()
            game.headers["White"] = "You" if self.player_color == chess.WHITE else "Bot"
            game.headers["Black"] = "Bot" if self.player_color == chess.WHITE else "You"
            game.headers["Result"] = self.board.result()

            node = game
            temp_board = chess.Board()
            for move in self.board.move_stack:
                node = node.add_variation(move)
                temp_board.push(move)

            with open(filepath, "w") as f:
                exporter = chess.pgn.FileExporter(f)
                game.accept(exporter)

            messagebox.showinfo("Export", f"Game exported to:\n{filepath}")
        except Exception as e:
            messagebox.showerror("Export Error", str(e))

    def _import_pgn(self):
        filepath = filedialog.askopenfilename(
            filetypes=[("PGN files", "*.pgn"), ("All files", "*.*")],
            title="Import Game from PGN"
        )
        if not filepath:
            return

        try:
            with open(filepath) as f:
                game = chess.pgn.read_game(f)

            if game is None:
                messagebox.showerror("Import Error", "Could not read PGN file.")
                return

            self.board = game.board()
            for move in game.mainline_moves():
                self.board.push(move)

            self.game_active = True
            self.thinking = False
            self.selected_square = None
            self.legal_moves = []
            self.hint_move = None

            self._update_board()
            self._update_move_list()
            self._update_captured()
            self._update_eval_bar()
            self._update_status()

            messagebox.showinfo("Import", "Game loaded successfully!")

            if self.board.is_game_over():
                self._end_game()
        except Exception as e:
            messagebox.showerror("Import Error", str(e))

    # ============ FEATURE 8: EVAL BAR ============

    def _update_eval_bar(self):
        # Calculate material advantage
        white_material = 0
        black_material = 0
        values = {chess.PAWN: 1, chess.KNIGHT: 3, chess.BISHOP: 3, chess.ROOK: 5, chess.QUEEN: 9}

        for square, piece in self.board.piece_map().items():
            if piece.piece_type in values:
                if piece.color == chess.WHITE:
                    white_material += values[piece.piece_type]
                else:
                    black_material += values[piece.piece_type]

        total = white_material + black_material
        if total == 0:
            white_pct = 50
        else:
            white_pct = int((white_material / total) * 100)

        # Update eval bar heights (white on top, black on bottom)
        bar_height = self.eval_bar_container.winfo_height()
        if bar_height <= 1:
            bar_height = 400  # fallback

        white_height = int(bar_height * white_pct / 100)
        black_height = bar_height - white_height

        self.eval_white.config(height=white_height)
        self.eval_black.config(height=black_height)

    # ============ FEATURE 9: TWO-PLAYER MODE ============

    def _on_two_player_toggle(self):
        self.two_player_mode = self.two_player_var.get()
        if self.two_player_mode:
            self.thinking = False
            self.status_label.config(text="2-Player mode — both players can move", fg="#4da6ff")
        else:
            self._update_status()

    # ============ FEATURE 10: MOVE SOUNDS ============

    def _play_sound(self):
        if self.sound_enabled:
            try:
                self.root.bell()
            except Exception:
                pass

    def _on_sound_toggle(self):
        self.sound_enabled = self.sound_var.get()

    # ============ COMMON UPDATES ============

    def _update_board(self):
        for row in self.board_frame.winfo_children():
            for btn in row.winfo_children():
                r, c = btn.sq_row, btn.sq_col
                square = chess.square(c, 7 - r)
                piece = self.board.piece_at(square)
                is_light = (r + c) % 2 == 0
                bg = "#f0d9b5" if is_light else "#b58863"

                if self.board.move_stack:
                    last = self.board.move_stack[-1]
                    if square in (last.from_square, last.to_square):
                        bg = "#f7ec74"

                if self.selected_square == square:
                    bg = "#ffd700"

                is_valid = any(m.to_square == square for m in self.legal_moves)
                if is_valid:
                    bg = "#a8d08d" if not piece else "#e57373"

                # Hint highlight
                if self.hint_move:
                    if square in (self.hint_move.from_square, self.hint_move.to_square):
                        bg = "#4da6ff"

                if self.board.is_check() and piece and piece.piece_type == chess.KING:
                    bg = "#ff6b6b"

                btn.config(bg=bg)

                if piece:
                    symbol = PIECE_SYMBOLS[piece.piece_type]["w" if piece.color == chess.WHITE else "b"]
                    fg = "#ffffff" if piece.color == chess.WHITE else "#1a1a1a"
                    btn.config(text=symbol, fg=fg, activeforeground=fg)
                else:
                    btn.config(text="", fg="#000000")

    def _update_status(self):
        if self.thinking:
            self.status_label.config(text="Bot is thinking...", fg="#ffd700")
            return

        if self.board.is_checkmate():
            winner = "Black" if self.board.turn == chess.WHITE else "White"
            self.status_label.config(text=f"Checkmate! {winner} wins", fg="#4caf50")
        elif self.board.is_stalemate():
            self.status_label.config(text="Draw (stalemate)", fg="#4caf50")
        elif self.board.is_insufficient_material():
            self.status_label.config(text="Draw (insufficient material)", fg="#4caf50")
        elif self.board.is_threefold_repetition():
            self.status_label.config(text="Draw (threefold repetition)", fg="#4caf50")
        elif self.board.can_claim_fifty_moves():
            self.status_label.config(text="Draw (50-move rule)", fg="#4caf50")
        elif self.board.is_check():
            if self.two_player_mode:
                turn_text = "White" if self.board.turn == chess.WHITE else "Black"
            else:
                turn_text = "Your turn" if self.board.turn == self.player_color else "Bot turn"
            self.status_label.config(text=f"{turn_text} — Check!", fg="#e94560")
        else:
            if self.two_player_mode:
                turn_text = "White" if self.board.turn == chess.WHITE else "Black"
            else:
                turn_text = "Your turn" if self.board.turn == self.player_color else "Bot turn"
            self.status_label.config(text=turn_text, fg="#eaeaea")

    def _update_move_list(self):
        self.move_text.config(state=tk.NORMAL)
        self.move_text.delete(1.0, tk.END)

        if not self.board.move_stack:
            self.move_text.insert(tk.END, "No moves yet")
        else:
            for i in range(0, len(self.board.move_stack), 2):
                move_num = i // 2 + 1
                white_san = self.board.san(self.board.move_stack[i])
                line = f"{move_num}. {white_san}"
                if i + 1 < len(self.board.move_stack):
                    black_san = self.board.san(self.board.move_stack[i + 1])
                    line += f"  {black_san}"
                self.move_text.insert(tk.END, line + "\n")
            self.move_text.see(tk.END)

        self.move_text.config(state=tk.DISABLED)

    def _update_captured(self):
        captured_white = []
        captured_black = []

        temp_board = chess.Board()
        for move in self.board.move_stack:
            captured = temp_board.piece_at(move.to_square)
            if captured and not temp_board.is_en_passant(move):
                if captured.color == chess.WHITE:
                    captured_white.append(captured.piece_type)
                else:
                    captured_black.append(captured.piece_type)
            temp_board.push(move)

        if self.player_color == chess.WHITE:
            user_captured = captured_black
            bot_captured = captured_white
        else:
            user_captured = captured_white
            bot_captured = captured_black

        user_syms = "".join(PIECE_SYMBOLS[pt]["b" if self.player_color == chess.WHITE else "w"] for pt in user_captured)
        bot_syms = "".join(PIECE_SYMBOLS[pt]["w" if self.player_color == chess.WHITE else "b"] for pt in bot_captured)

        self.captured_user_label.config(text=f"By you:  {user_syms}")
        self.captured_bot_label.config(text=f"By bot:  {bot_syms}")

    # ============ GAME CONTROL ============

    def _start_new_game(self):
        self.difficulty = self.difficulty_var.get()
        self.player_color = chess.WHITE if self.color_var.get() == "White" else chess.BLACK
        self.bot_color = chess.BLACK if self.player_color == chess.WHITE else chess.WHITE

        self.board = chess.Board()
        self.selected_square = None
        self.legal_moves = []
        self.game_active = True
        self.thinking = False
        self.hint_move = None
        self.simple_bot.difficulty = self.difficulty

        self._create_board()
        self._update_board()
        self._update_move_list()
        self._update_captured()
        self._update_eval_bar()
        self._update_status()

        if not self.two_player_mode and self.board.turn == self.bot_color:
            self.thinking = True
            self._update_status()
            threading.Thread(target=self._bot_turn, daemon=True).start()

    def _on_difficulty_change(self, event):
        self.simple_bot.difficulty = self.difficulty_var.get()

    def _end_game(self):
        self.game_active = False
        result = self.board.result()
        if self.two_player_mode:
            if result == "1-0":
                messagebox.showinfo("Game Over", "White wins by checkmate!")
            elif result == "0-1":
                messagebox.showinfo("Game Over", "Black wins by checkmate!")
            else:
                messagebox.showinfo("Game Over", "Game ended in a draw!")
        else:
            if result == "1-0":
                winner = "You" if self.player_color == chess.WHITE else "Bot"
            elif result == "0-1":
                winner = "You" if self.player_color == chess.BLACK else "Bot"
            else:
                winner = None

            if winner:
                messagebox.showinfo("Game Over", f"{winner} wins by checkmate!")
            else:
                messagebox.showinfo("Game Over", "Game ended in a draw!")

    # ============ STOCKFISH ============

    def _open_stockfish_download(self):
        import platform
        system = platform.system()
        if system == "Darwin":
            url = "https://formulae.brew.sh/formula/stockfish"
        else:
            url = "https://stockfishchess.org/download/"
        webbrowser.open(url)

    def _check_stockfish(self):
        def check():
            import shutil
            import os
            candidates = [
                "stockfish", "/usr/games/stockfish", "/usr/local/bin/stockfish",
                "/opt/homebrew/bin/stockfish", "/usr/bin/stockfish",
            ]
            if sys.platform == "win32":
                candidates.append("C:\\stockfish\\stockfish.exe")

            for path in candidates:
                resolved = shutil.which(path) if not path.startswith(("/", "C:")) else path
                if resolved and (os.path.exists(resolved) or shutil.which(resolved)):
                    try:
                        engine = chess.engine.SimpleEngine.popen_uci(resolved)
                        self.stockfish_engine = engine
                        self.use_stockfish = True
                        self.root.after(0, lambda: self.engine_status_label.config(
                            text="✓ Stockfish ready", fg="#4caf50"))
                        return
                    except Exception:
                        pass

            def show_not_found():
                self.engine_status_label.config(
                    text="⚠ Stockfish not found — using built-in engine", fg="#ff9800")
                self.stockfish_link.pack(side=tk.LEFT)

            self.root.after(0, show_not_found)

        threading.Thread(target=check, daemon=True).start()

    def on_close(self):
        if self.stockfish_engine:
            try:
                self.stockfish_engine.quit()
            except Exception:
                pass
        self.root.destroy()


def main():
    root = tk.Tk()
    app = ChessApp(root)
    root.protocol("WM_DELETE_WINDOW", app.on_close)
    root.mainloop()


if __name__ == "__main__":
    main()
