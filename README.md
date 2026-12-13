# Maze Runner

A complete browser maze game in a single `index.html` — no build step, no dependencies. Just open the file.

## How to play
- Move with **arrow keys / WASD**, **swipe** on touch screens, or the on-screen D-pad (mobile).
- Reach the 🏁 flag to escape. Collect every coin for a perfect run.
- **H** = hint (shows the solution path for 2s, 3 per level), **P/Esc** = pause, **R** = new maze, **Enter** = next level after winning.

## Features
- Procedurally generated mazes (recursive backtracker + extra loops so it's never a boring single path)
- Endless level progression: maze grows from 9×9 up to 31×31
- Timer, step counter, coin counter, per-level best time (localStorage)
- 1–3 star rating based on speed vs. optimal path and coin collection
- Smooth player glide animation, pulsing goal, spinning coins, glowing walls
- WebAudio sound effects (step / coin / wall / win fanfare), mutable
- Fully responsive, mobile-friendly, dark neon UI

## Tech
Vanilla HTML/CSS/JS, Canvas 2D rendering, BFS solver for hints and par time.

## Repository layout
- `main.ts` — TypeScript game-logic entry point: maze generation
  (recursive backtracker + loops), BFS solver, headless `MazeGame` state
  (movement, coins, hints, star rating), plus the browser bootstrap
  (canvas rendering, keyboard/touch input, WebAudio sound). The pure
  logic is exported for testing outside the browser.
- `index.html` — the playable game as a single zero-dependency file;
  open it in any browser, no build step.
- `LICENSE` — MIT.

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/baolong-tang89/neon-maze-escape/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/baolong-tang89/neon-maze-escape/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
