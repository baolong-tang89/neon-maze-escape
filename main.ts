/**
 * Maze Runner — game logic entry point (TypeScript).
 *
 * A complete browser maze game: procedurally generated mazes
 * (recursive backtracker + extra loops), endless level progression,
 * coins, hints (BFS solver), timer, star rating and WebAudio sound.
 *
 * The pure logic (maze generation, solver, game state) is exported so it
 * can be unit-tested outside the browser. When loaded in a browser it
 * boots the same game that ships in index.html.
 *
 * License: MIT (see LICENSE).
 */

export type Direction = "up" | "down" | "left" | "right";

export interface Pos {
  x: number;
  y: number;
}

export interface Cell extends Pos {
  walls: Record<Direction, boolean>;
  seen: boolean;
}

export const DIRS: Record<Direction, readonly [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

export const OPPOSITE: Record<Direction, Direction> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};

const DIRECTIONS = Object.keys(DIRS) as Direction[];

/** Maze size for a level: 9, 11, 13, ... capped at 31. */
export function levelSize(level: number): number {
  return Math.min(9 + (level - 1) * 2, 31);
}

/**
 * Generate a maze with the recursive-backtracker algorithm, then knock
 * down a few extra walls to create loops (more fun, less dead-end
 * frustration). `rng` is injectable for deterministic tests.
 */
export function genMaze(
  cols: number,
  rows: number,
  rng: () => number = Math.random,
): Cell[] {
  const grid: Cell[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      grid.push({
        x,
        y,
        walls: { up: true, down: true, left: true, right: true },
        seen: false,
      });
    }
  }
  const at = (x: number, y: number): Cell | null =>
    x < 0 || y < 0 || x >= cols || y >= rows ? null : grid[y * cols + x];

  const stack: Cell[] = [grid[0]];
  grid[0].seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const opts = DIRECTIONS.filter((d) => {
      const n = at(cur.x + DIRS[d][0], cur.y + DIRS[d][1]);
      return n !== null && !n.seen;
    });
    if (!opts.length) {
      stack.pop();
      continue;
    }
    const d = opts[Math.floor(rng() * opts.length)];
    const nxt = at(cur.x + DIRS[d][0], cur.y + DIRS[d][1]) as Cell;
    cur.walls[d] = false;
    nxt.walls[OPPOSITE[d]] = false;
    nxt.seen = true;
    stack.push(nxt);
  }

  const extra = Math.floor(cols * rows * 0.06);
  for (let i = 0; i < extra; i++) {
    const cell = grid[Math.floor(rng() * grid.length)];
    const d = DIRECTIONS[Math.floor(rng() * 4)];
    const n = at(cell.x + DIRS[d][0], cell.y + DIRS[d][1]);
    if (n) {
      cell.walls[d] = false;
      n.walls[OPPOSITE[d]] = false;
    }
  }
  return grid;
}

/** BFS shortest path from (sx, sy) to (tx, ty); [] if unreachable. */
export function solve(
  cells: Cell[],
  cols: number,
  sx: number,
  sy: number,
  tx: number,
  ty: number,
): Pos[] {
  const cellAt = (x: number, y: number): Cell => cells[y * cols + x];
  const key = (x: number, y: number): number => y * cols + x;
  const prev = new Map<number, number | null>();
  const queue: Pos[] = [{ x: sx, y: sy }];
  prev.set(key(sx, sy), null);

  while (queue.length) {
    const { x, y } = queue.shift() as Pos;
    if (x === tx && y === ty) {
      const path: Pos[] = [];
      let k: number | null = key(x, y);
      while (k !== null) {
        path.push({ x: k % cols, y: Math.floor(k / cols) });
        k = prev.get(k) ?? null;
      }
      return path.reverse();
    }
    for (const d of DIRECTIONS) {
      if (cellAt(x, y).walls[d]) continue;
      const nx = x + DIRS[d][0];
      const ny = y + DIRS[d][1];
      if (!prev.has(key(nx, ny))) {
        prev.set(key(nx, ny), key(x, y));
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return [];
}

export type MoveResult = "moved" | "wall" | "coin" | "win" | "idle";

/** Headless game state: one level of Maze Runner. */
export class MazeGame {
  level: number;
  cols: number;
  rows: number;
  cells: Cell[];
  player: Pos = { x: 0, y: 0 };
  goal: Pos;
  coins: Set<number> = new Set();
  coinTotal = 0;
  steps = 0;
  hintsLeft = 3;
  playing = true;
  paused = false;

  constructor(level = 1, rng: () => number = Math.random) {
    this.level = level;
    const size = levelSize(level);
    this.cols = size;
    this.rows = size;
    this.cells = genMaze(this.cols, this.rows, rng);
    this.goal = { x: this.cols - 1, y: this.rows - 1 };

    const want = Math.min(3 + level, 12);
    while (this.coins.size < want) {
      const x = Math.floor(rng() * this.cols);
      const y = Math.floor(rng() * this.rows);
      if ((x === 0 && y === 0) || (x === this.goal.x && y === this.goal.y)) {
        continue;
      }
      this.coins.add(y * this.cols + x);
    }
    this.coinTotal = this.coins.size;
  }

  cellAt(x: number, y: number): Cell {
    return this.cells[y * this.cols + x];
  }

  /** Attempt to move; returns what happened. */
  move(dir: Direction): MoveResult {
    if (!this.playing || this.paused) return "idle";
    if (this.cellAt(this.player.x, this.player.y).walls[dir]) return "wall";
    this.player.x += DIRS[dir][0];
    this.player.y += DIRS[dir][1];
    this.steps++;
    const k = this.player.y * this.cols + this.player.x;
    const gotCoin = this.coins.delete(k);
    if (this.player.x === this.goal.x && this.player.y === this.goal.y) {
      this.playing = false;
      return "win";
    }
    return gotCoin ? "coin" : "moved";
  }

  /** Shortest path from the player to the goal (for hints / par time). */
  hintPath(): Pos[] {
    return solve(
      this.cells,
      this.cols,
      this.player.x,
      this.player.y,
      this.goal.x,
      this.goal.y,
    );
  }

  /** 1-3 star rating: finish + beat par time + collect every coin. */
  stars(elapsedSeconds: number): number {
    const par = solve(
      this.cells,
      this.cols,
      0,
      0,
      this.goal.x,
      this.goal.y,
    ).length;
    let stars = 1;
    if (elapsedSeconds <= par * 0.9) stars++;
    if (this.coins.size === 0) stars++;
    return stars;
  }
}

/* ------------------------------------------------------------------ */
/* Browser bootstrap: canvas rendering, input and sound.               */
/* index.html ships the same game as a zero-dependency single file.    */
/* ------------------------------------------------------------------ */

function boot(): void {
  const cv = document.getElementById("game") as HTMLCanvasElement | null;
  if (!cv) return;
  const ctx = cv.getContext("2d") as CanvasRenderingContext2D;
  const $ = (id: string): HTMLElement =>
    document.getElementById(id) as HTMLElement;

  let game = new MazeGame(1);
  let elapsed = 0;
  let startTime = performance.now();
  let timer: ReturnType<typeof setInterval> | null = null;
  let hintUntil = 0;
  let hintPath: Pos[] = [];
  let soundOn = true;
  let px = 0; // smooth render position
  let py = 0;

  // ----- audio -----
  let ac: AudioContext | null = null;
  function beep(
    freq: number,
    dur = 0.09,
    type: OscillatorType = "sine",
    gain = 0.12,
  ): void {
    if (!soundOn) return;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      ac = ac || new AC();
      const osc = ac.createOscillator();
      const gn = ac.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gn.gain.setValueAtTime(gain, ac.currentTime);
      gn.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
      osc.connect(gn).connect(ac.destination);
      osc.start();
      osc.stop(ac.currentTime + dur);
    } catch {
      /* audio unavailable */
    }
  }
  const sStep = (): void => beep(320, 0.05, "triangle", 0.05);
  const sCoin = (): void => {
    beep(880, 0.09);
    setTimeout(() => beep(1320, 0.14), 70);
  };
  const sWall = (): void => beep(140, 0.08, "square", 0.06);
  const sWin = (): void => {
    [523, 659, 784, 1047].forEach((f, i) =>
      setTimeout(() => beep(f, 0.22, "triangle", 0.15), i * 130),
    );
  };

  function updateHUD(): void {
    $("level").textContent = String(game.level);
    $("steps").textContent = String(game.steps);
    $("hints").textContent = String(game.hintsLeft);
    $("coins").textContent =
      `${game.coinTotal - game.coins.size}/${game.coinTotal}`;
    const best = localStorage.getItem("mazeBest" + game.level);
    $("best").textContent = best ? Number(best).toFixed(1) + "s" : "—";
  }

  function startTimer(): void {
    if (timer) clearInterval(timer);
    timer = setInterval(() => {
      if (game.playing && !game.paused) {
        elapsed = (performance.now() - startTime) / 1000;
        $("time").textContent = elapsed.toFixed(1) + "s";
      }
    }, 100);
  }

  function startLevel(level: number): void {
    game = new MazeGame(level);
    px = 0;
    py = 0;
    elapsed = 0;
    hintUntil = 0;
    $("winBox").classList.remove("show");
    $("pauseBox").classList.remove("show");
    $("time").textContent = "0.0s";
    updateHUD();
    startTime = performance.now();
    startTimer();
  }

  function win(): void {
    if (timer) clearInterval(timer);
    sWin();
    const stars = game.stars(elapsed);
    const allCoins = game.coins.size === 0;
    $("stars").textContent = "★".repeat(stars) + "☆".repeat(3 - stars);
    $("winInfo").innerHTML =
      `Level ${game.level} cleared in <b>${elapsed.toFixed(1)}s</b> ` +
      `with ${game.steps} steps.<br>Coins: ` +
      `${game.coinTotal - game.coins.size}/${game.coinTotal}` +
      (allCoins ? " — perfect run! 🏆" : "");
    const best = localStorage.getItem("mazeBest" + game.level);
    if (!best || elapsed < Number(best)) {
      localStorage.setItem("mazeBest" + game.level, String(elapsed));
    }
    setTimeout(() => $("winBox").classList.add("show"), 350);
  }

  function move(dir: Direction): void {
    const result = game.move(dir);
    if (result === "wall") sWall();
    else if (result === "coin") {
      sStep();
      sCoin();
    } else if (result === "moved" || result === "win") sStep();
    if (result !== "idle") updateHUD();
    if (result === "win") win();
  }

  function useHint(): void {
    if (!game.playing || game.paused || game.hintsLeft <= 0) return;
    game.hintsLeft--;
    hintPath = game.hintPath();
    hintUntil = performance.now() + 2000;
    beep(660, 0.12, "triangle", 0.1);
    updateHUD();
  }

  function togglePause(): void {
    if (!game.playing) return;
    game.paused = !game.paused;
    if (game.paused) {
      if (timer) clearInterval(timer);
      $("pauseBox").classList.add("show");
    } else {
      $("pauseBox").classList.remove("show");
      startTime = performance.now() - elapsed * 1000;
      startTimer();
    }
  }

  // ----- rendering -----
  function draw(now: number): void {
    const { cols, rows, cells, goal, coins, player } = game;
    const W = cv.width;
    const cs = W / cols;
    ctx.clearRect(0, 0, W, W);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        ctx.fillStyle = (x + y) % 2 ? "#1d1940" : "#221d4d";
        ctx.fillRect(x * cs, y * cs, cs, cs);
      }
    }
    if (now < hintUntil && hintPath.length) {
      ctx.strokeStyle = "rgba(255,210,0,.85)";
      ctx.lineWidth = cs * 0.28;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      hintPath.forEach((p, i) => {
        const cx = (p.x + 0.5) * cs;
        const cy = (p.y + 0.5) * cs;
        if (i) ctx.lineTo(cx, cy);
        else ctx.moveTo(cx, cy);
      });
      ctx.stroke();
    }
    const pulse = 1 + Math.sin(now / 280) * 0.12;
    ctx.save();
    ctx.translate((goal.x + 0.5) * cs, (goal.y + 0.5) * cs);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = "rgba(46,213,115,.25)";
    ctx.beginPath();
    ctx.arc(0, 0, cs * 0.46, 0, 7);
    ctx.fill();
    ctx.font = `${cs * 0.72}px serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("🏁", 0, cs * 0.04);
    ctx.restore();

    coins.forEach((k) => {
      const x = k % cols;
      const y = Math.floor(k / cols);
      const sq = Math.abs(Math.cos(now / 320 + x + y));
      ctx.save();
      ctx.translate((x + 0.5) * cs, (y + 0.5) * cs);
      ctx.scale(Math.max(sq, 0.18), 1);
      ctx.fillStyle = "#ffd200";
      ctx.strokeStyle = "#e0a800";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, cs * 0.26, 0, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#8a6400";
      ctx.font = `bold ${cs * 0.34}px sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("$", 0, 1);
      ctx.restore();
    });

    ctx.strokeStyle = "#7b6fd6";
    ctx.lineWidth = Math.max(3, cs * 0.14);
    ctx.lineCap = "round";
    ctx.shadowColor = "rgba(123,111,214,.8)";
    ctx.shadowBlur = 6;
    ctx.beginPath();
    for (const c of cells) {
      const x = c.x * cs;
      const y = c.y * cs;
      if (c.walls.up) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + cs, y);
      }
      if (c.walls.left) {
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + cs);
      }
      if (c.y === rows - 1 && c.walls.down) {
        ctx.moveTo(x, y + cs);
        ctx.lineTo(x + cs, y + cs);
      }
      if (c.x === cols - 1 && c.walls.right) {
        ctx.moveTo(x + cs, y);
        ctx.lineTo(x + cs, y + cs);
      }
    }
    ctx.stroke();
    ctx.shadowBlur = 0;

    px += (player.x - px) * 0.35;
    py += (player.y - py) * 0.35;
    const cx = (px + 0.5) * cs;
    const cy = (py + 0.5) * cs;
    const grad = ctx.createRadialGradient(
      cx - cs * 0.12,
      cy - cs * 0.12,
      cs * 0.05,
      cx,
      cy,
      cs * 0.38,
    );
    grad.addColorStop(0, "#ffe9a8");
    grad.addColorStop(0.55, "#ffb347");
    grad.addColorStop(1, "#f7971e");
    ctx.shadowColor = "rgba(247,151,30,.9)";
    ctx.shadowBlur = 18;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, cs * 0.34, 0, 7);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#1a1430";
    ctx.beginPath();
    ctx.arc(cx - cs * 0.12, cy - cs * 0.06, cs * 0.055, 0, 7);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx + cs * 0.12, cy - cs * 0.06, cs * 0.055, 0, 7);
    ctx.fill();
    ctx.strokeStyle = "#1a1430";
    ctx.lineWidth = Math.max(2, cs * 0.05);
    ctx.beginPath();
    ctx.arc(cx, cy + cs * 0.05, cs * 0.15, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  function loop(now: number): void {
    draw(now || performance.now());
    requestAnimationFrame(loop);
  }

  // ----- input -----
  const KEYMAP: Record<string, Direction> = {
    ArrowUp: "up",
    KeyW: "up",
    ArrowDown: "down",
    KeyS: "down",
    ArrowLeft: "left",
    KeyA: "left",
    ArrowRight: "right",
    KeyD: "right",
  };
  window.addEventListener("keydown", (e: KeyboardEvent) => {
    const dir = KEYMAP[e.code];
    if (dir) {
      e.preventDefault();
      move(dir);
    }
    if (e.code === "KeyP" || e.code === "Escape") togglePause();
    if (e.code === "KeyR") startLevel(game.level);
    if (e.code === "KeyH") useHint();
    if (
      e.code === "Enter" &&
      !game.playing &&
      $("winBox").classList.contains("show")
    ) {
      startLevel(game.level + 1);
    }
  });

  let touchX = 0;
  let touchY = 0;
  cv.addEventListener(
    "touchstart",
    (e: TouchEvent) => {
      touchX = e.touches[0].clientX;
      touchY = e.touches[0].clientY;
    },
    { passive: true },
  );
  cv.addEventListener(
    "touchend",
    (e: TouchEvent) => {
      const dx = e.changedTouches[0].clientX - touchX;
      const dy = e.changedTouches[0].clientY - touchY;
      if (Math.hypot(dx, dy) < 24) return;
      move(
        Math.abs(dx) > Math.abs(dy)
          ? dx > 0
            ? "right"
            : "left"
          : dy > 0
            ? "down"
            : "up",
      );
    },
    { passive: true },
  );
  document.querySelectorAll<HTMLButtonElement>(".dpad button").forEach((b) => {
    b.addEventListener("click", () => move(b.dataset.dir as Direction));
  });

  $("newBtn").onclick = () => startLevel(game.level);
  $("hintBtn").onclick = useHint;
  $("pauseBtn").onclick = togglePause;
  $("resumeBtn").onclick = togglePause;
  $("nextBtn").onclick = () => startLevel(game.level + 1);
  $("replayBtn").onclick = () => startLevel(game.level);
  $("soundBtn").onclick = (e: Event) => {
    soundOn = !soundOn;
    (e.target as HTMLElement).textContent = soundOn
      ? "🔊 Sound"
      : "🔇 Muted";
  };

  startLevel(1);
  requestAnimationFrame(loop);
}

if (typeof document !== "undefined") {
  boot();
}
