const cells = Array.from(document.querySelectorAll(".cell"));
const statusEl = document.getElementById("status");
const restartBtn = document.getElementById("restart");
const playerXEl = document.getElementById("playerX");
const playerOEl = document.getElementById("playerO");
const confettiEl = document.getElementById("confetti");
const popupEl = document.getElementById("popup");
const popupTextEl = document.getElementById("popupText");
const winnerMarqueeEl = document.getElementById("winnerMarquee");
const winnerMarqueeTextEl = document.getElementById("winnerMarqueeText");

const winningLines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

let board = Array(9).fill("");
let currentPlayer = "X";
let isGameOver = false;
let winningLine = null;
let countdownTimeoutId = null;
let countdownIntervalId = null;
let popupTimeoutId = null;
let clickToRestartEnabled = false;
let enableClickToRestartTimeoutId = null;
let nextStartingPlayer = "X";

/**
 * Update the text in the status line under the title.
 * @param {string} text
 */
function setStatus(text) {
  statusEl.textContent = text;
}

/**
 * Clear any pending timeouts/intervals used for countdowns and click-to-restart.
 * Safe to call multiple times.
 */
function clearTimers() {
  if (popupTimeoutId) window.clearTimeout(popupTimeoutId);
  if (countdownIntervalId) window.clearInterval(countdownIntervalId);
  if (enableClickToRestartTimeoutId) window.clearTimeout(enableClickToRestartTimeoutId);
  popupTimeoutId = null;
  countdownIntervalId = null;
  enableClickToRestartTimeoutId = null;
}

/**
 * Remove all confetti pieces from the confetti layer.
 */
function clearConfetti() {
  confettiEl.replaceChildren();
}

/**
 * Hide the "New game in X seconds" popup.
 */
function hidePopup() {
  popupEl.classList.remove("is-visible");
  popupEl.setAttribute("aria-hidden", "true");
}

/**
 * Hide the winner banner (marquee line).
 */
function hideWinnerMarquee() {
  winnerMarqueeEl?.classList.remove("is-visible");
  winnerMarqueeEl?.setAttribute("aria-hidden", "true");
}

/**
 * Show the winner banner (marquee line) with the provided winner (X/O).
 * @param {"X"|"O"} winner
 */
function showWinnerMarquee(winner) {
  if (!winnerMarqueeEl || !winnerMarqueeTextEl) return;
  winnerMarqueeTextEl.textContent = `${winner} WINS!`;
  winnerMarqueeEl.classList.add("is-visible");
  winnerMarqueeEl.setAttribute("aria-hidden", "false");
}

/**
 * Show the "New game in X seconds" popup.
 */
function showPopup() {
  popupEl.classList.add("is-visible");
  popupEl.setAttribute("aria-hidden", "false");
}

/**
 * Pick a random element from a list.
 * @template T
 * @param {T[]} list
 * @returns {T}
 */
function randomFrom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

/**
 * Create a falling "snow" confetti overlay using X or O glyphs.
 * @param {"X"|"O"} winner
 */
function spawnConfetti(winner) {
  clearConfetti();

  const glyph = winner === "X" ? "X" : "O";
  const colors =
    winner === "X"
      ? ["#60a5fa", "#a78bfa", "#f472b6", "#34d399", "#fbbf24"]
      : ["#34d399", "#22c55e", "#60a5fa", "#fbbf24", "#fb7185"];

  const pieces = 140;
  const width = window.innerWidth || confettiEl.clientWidth || 360;

  for (let i = 0; i < pieces; i += 1) {
    const el = document.createElement("div");
    el.className = "confettiPiece";
    el.textContent = glyph;
    el.style.left = `${Math.random() * width}px`;
    el.style.color = randomFrom(colors);
    el.style.setProperty("--dur", `${6000 + Math.random() * 6000}ms`);
    el.style.setProperty("--delay", `${-(Math.random() * 9000)}ms`);
    el.style.setProperty("--rot", `${360 + Math.random() * 1440}deg`);
    el.style.setProperty("--drift1", `${-80 + Math.random() * 160}px`);
    el.style.setProperty("--drift2", `${-160 + Math.random() * 320}px`);
    confettiEl.appendChild(el);
  }
}

/**
 * After a win, show a popup and countdown from 5..1, then auto-reset the game.
 */
function startAutoNewGameCountdown() {
  showPopup();

  let secondsLeft = 5;
  popupTextEl.textContent = `New game in ${secondsLeft} seconds`;

  countdownIntervalId = window.setInterval(() => {
    secondsLeft -= 1;
    if (secondsLeft <= 0) {
      window.clearInterval(countdownIntervalId);
      countdownIntervalId = null;
      hidePopup();
      resetGame();
      return;
    }
    popupTextEl.textContent = `New game in ${secondsLeft} seconds`;
  }, 1000);
}

/**
 * Toggle the "active player" UI (dancing + strobe) on the player badges.
 */
function setActivePlayerUI() {
  playerXEl.classList.toggle("player--active", !isGameOver && currentPlayer === "X");
  playerOEl.classList.toggle("player--active", !isGameOver && currentPlayer === "O");
}

/**
 * Check whether a given board state has a winner.
 * @param {string[]} state
 * @returns {{player: "X"|"O", line: number[]} | null}
 */
function getWinner(state) {
  for (const [a, b, c] of winningLines) {
    if (state[a] && state[a] === state[b] && state[a] === state[c]) {
      return { player: state[a], line: [a, b, c] };
    }
  }
  return null;
}

/**
 * Render the board UI from `board`, update disabled states, win highlights,
 * aria-labels, and the active player badges.
 */
function render() {
  for (let i = 0; i < cells.length; i += 1) {
    cells[i].textContent = board[i];
    cells[i].disabled = isGameOver || board[i] !== "";
    cells[i].classList.toggle("cell--win", Boolean(winningLine?.includes(i)));
    cells[i].setAttribute(
      "aria-label",
      `Cell ${i + 1}${board[i] ? `: ${board[i]}` : ""}`,
    );
  }
  setActivePlayerUI();
}

/**
 * End the game (no more moves) and update the status line.
 * @param {string} message
 */
function endGame(message) {
  isGameOver = true;
  setStatus(message);
  render();
}

/**
 * Handle a single move (place current player's mark, then win/draw/next turn).
 * @param {number} index
 */
function handleMove(index) {
  if (isGameOver) return;
  if (board[index] !== "") return;

  board[index] = currentPlayer;

  const winner = getWinner(board);
  if (winner) {
    winningLine = winner.line;
    nextStartingPlayer = winner.player;
    endGame(`Player ${winner.player} wins!`);
    spawnConfetti(winner.player);
    showWinnerMarquee(winner.player);
    clearTimers();
    clickToRestartEnabled = false;
    enableClickToRestartTimeoutId = window.setTimeout(() => {
      clickToRestartEnabled = true;
    }, 250);
    popupTimeoutId = window.setTimeout(() => {
      startAutoNewGameCountdown();
    }, 5000);
    return;
  }

  const isDraw = board.every((cell) => cell !== "");
  if (isDraw) {
    endGame("It's a draw!");
    return;
  }

  currentPlayer = currentPlayer === "X" ? "O" : "X";
  setStatus(`Player ${currentPlayer}'s turn`);
  render();
}

/**
 * Reset everything to a brand-new game:
 * clears timers/overlays, empties the board, and sets player X to start.
 */
function resetGame() {
  clearTimers();
  clearConfetti();
  hidePopup();
  hideWinnerMarquee();
  clickToRestartEnabled = false;
  board = Array(9).fill("");
  currentPlayer = nextStartingPlayer;
  isGameOver = false;
  winningLine = null;
  setStatus(`Player ${currentPlayer}'s turn`);
  render();
}

cells.forEach((cell) => {
  cell.addEventListener("click", () => {
    const index = Number(cell.dataset.index);
    if (Number.isNaN(index)) return;
    handleMove(index);
  });
});

restartBtn.addEventListener("click", resetGame);

document.addEventListener(
  "click",
  (event) => {
    if (!isGameOver) return;
    if (!clickToRestartEnabled) return;
    event.preventDefault();
    resetGame();
  },
  true,
);

resetGame();

