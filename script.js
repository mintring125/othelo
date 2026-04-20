const SIZE = 8;
const EMPTY = 0;
const BLACK = 1;
const WHITE = -1;
const LETTERS = "ABCDEFGH";
const DIRECTIONS = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

const POSITION_WEIGHTS = [
  [120, -20, 20, 5, 5, 20, -20, 120],
  [-20, -40, -5, -5, -5, -5, -40, -20],
  [20, -5, 15, 3, 3, 15, -5, 20],
  [5, -5, 3, 3, 3, 3, -5, 5],
  [5, -5, 3, 3, 3, 3, -5, 5],
  [20, -5, 15, 3, 3, 15, -5, 20],
  [-20, -40, -5, -5, -5, -5, -40, -20],
  [120, -20, 20, 5, 5, 20, -20, 120],
];

const AI_DEPTH = {
  easy: 1,
  normal: 3,
  hard: 4,
};

const dom = {};

const state = {
  board: createInitialBoard(),
  currentPlayer: BLACK,
  mode: "ai",
  humanColor: BLACK,
  difficulty: "normal",
  validMoves: [],
  lastMove: null,
  gameOver: false,
  passMessage: "",
  aiTimer: null,
};

function createInitialBoard() {
  const board = Array.from({ length: SIZE }, () => Array(SIZE).fill(EMPTY));
  board[3][3] = WHITE;
  board[3][4] = BLACK;
  board[4][3] = BLACK;
  board[4][4] = WHITE;
  return board;
}

function cloneBoard(board) {
  return board.map((row) => [...row]);
}

function inBounds(row, col) {
  return row >= 0 && row < SIZE && col >= 0 && col < SIZE;
}

function playerName(player) {
  return player === BLACK ? "흑" : "백";
}

function formatMove(row, col) {
  return `${LETTERS[col]}${row + 1}`;
}

function getFlips(board, row, col, player) {
  if (!inBounds(row, col) || board[row][col] !== EMPTY) {
    return [];
  }

  const flips = [];

  for (const [dr, dc] of DIRECTIONS) {
    let nextRow = row + dr;
    let nextCol = col + dc;
    const candidates = [];

    while (inBounds(nextRow, nextCol) && board[nextRow][nextCol] === -player) {
      candidates.push([nextRow, nextCol]);
      nextRow += dr;
      nextCol += dc;
    }

    if (
      candidates.length > 0 &&
      inBounds(nextRow, nextCol) &&
      board[nextRow][nextCol] === player
    ) {
      flips.push(...candidates);
    }
  }

  return flips;
}

function getValidMoves(board, player) {
  const moves = [];

  for (let row = 0; row < SIZE; row += 1) {
    for (let col = 0; col < SIZE; col += 1) {
      const flips = getFlips(board, row, col, player);
      if (flips.length > 0) {
        moves.push({ row, col, flips });
      }
    }
  }

  return moves;
}

function applyMove(board, move, player) {
  const nextBoard = cloneBoard(board);
  nextBoard[move.row][move.col] = player;

  for (const [row, col] of move.flips) {
    nextBoard[row][col] = player;
  }

  return nextBoard;
}

function countDiscs(board) {
  let black = 0;
  let white = 0;

  for (const row of board) {
    for (const cell of row) {
      if (cell === BLACK) {
        black += 1;
      } else if (cell === WHITE) {
        white += 1;
      }
    }
  }

  return { black, white };
}

function countEmpty(board) {
  let empty = 0;

  for (const row of board) {
    for (const cell of row) {
      if (cell === EMPTY) {
        empty += 1;
      }
    }
  }

  return empty;
}

function evaluateBoard(board, player) {
  const counts = countDiscs(board);
  const myDiscs = player === BLACK ? counts.black : counts.white;
  const oppDiscs = player === BLACK ? counts.white : counts.black;
  const remaining = countEmpty(board);

  let positionScore = 0;
  for (let row = 0; row < SIZE; row += 1) {
    for (let col = 0; col < SIZE; col += 1) {
      const cell = board[row][col];
      if (cell === EMPTY) {
        continue;
      }

      const weight = POSITION_WEIGHTS[row][col];
      if (cell === player) {
        positionScore += weight;
      } else {
        positionScore -= weight;
      }
    }
  }

  const myMoves = getValidMoves(board, player).length;
  const oppMoves = getValidMoves(board, -player).length;
  const mobilityScore = (myMoves - oppMoves) * 12;
  const parityWeight = remaining <= 12 ? 8 : 2;
  const parityScore = (myDiscs - oppDiscs) * parityWeight;

  let cornerScore = 0;
  for (const [row, col] of [
    [0, 0],
    [0, 7],
    [7, 0],
    [7, 7],
  ]) {
    if (board[row][col] === player) {
      cornerScore += 40;
    } else if (board[row][col] === -player) {
      cornerScore -= 40;
    }
  }

  return positionScore + mobilityScore + parityScore + cornerScore;
}

function terminalScore(board, player) {
  const counts = countDiscs(board);
  const diff =
    player === BLACK
      ? counts.black - counts.white
      : counts.white - counts.black;
  return diff * 1000;
}

function orderMoves(moves) {
  return [...moves].sort((left, right) => {
    const leftWeight = POSITION_WEIGHTS[left.row][left.col] + left.flips.length;
    const rightWeight =
      POSITION_WEIGHTS[right.row][right.col] + right.flips.length;
    return rightWeight - leftWeight;
  });
}

function search(board, player, depth, alpha, beta) {
  const moves = getValidMoves(board, player);
  const opponentMoves = getValidMoves(board, -player);

  if (moves.length === 0 && opponentMoves.length === 0) {
    return terminalScore(board, player);
  }

  if (depth === 0) {
    return evaluateBoard(board, player);
  }

  if (moves.length === 0) {
    return -search(board, -player, depth - 1, -beta, -alpha);
  }

  let bestScore = -Infinity;

  for (const move of orderMoves(moves)) {
    const score = -search(
      applyMove(board, move, player),
      -player,
      depth - 1,
      -beta,
      -alpha,
    );
    if (score > bestScore) {
      bestScore = score;
    }
    if (score > alpha) {
      alpha = score;
    }
    if (alpha >= beta) {
      break;
    }
  }

  return bestScore;
}

function chooseAiMove(board, player, difficulty) {
  const moves = getValidMoves(board, player);
  if (moves.length === 0) {
    return null;
  }

  const depth = AI_DEPTH[difficulty] ?? AI_DEPTH.normal;
  let bestScore = -Infinity;
  const bestMoves = [];

  for (const move of orderMoves(moves)) {
    const nextBoard = applyMove(board, move, player);
    const score = -search(nextBoard, -player, depth - 1, -Infinity, Infinity);

    if (score > bestScore) {
      bestScore = score;
      bestMoves.length = 0;
      bestMoves.push(move);
    } else if (score === bestScore) {
      bestMoves.push(move);
    }
  }

  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}

function isAiTurn() {
  return (
    !state.gameOver &&
    state.mode === "ai" &&
    state.currentPlayer !== state.humanColor
  );
}

function clearAiTimer() {
  if (state.aiTimer) {
    clearTimeout(state.aiTimer);
    state.aiTimer = null;
  }
}

function updateDerivedState() {
  state.validMoves = getValidMoves(state.board, state.currentPlayer);

  if (state.validMoves.length > 0) {
    return;
  }

  const opponent = -state.currentPlayer;
  const opponentMoves = getValidMoves(state.board, opponent);

  if (opponentMoves.length === 0) {
    state.gameOver = true;
    state.passMessage = "양쪽 모두 둘 수 있는 자리가 없어 게임이 종료되었습니다.";
    state.validMoves = [];
    return;
  }

  state.passMessage = `${playerName(state.currentPlayer)}은(는) 둘 수 있는 자리가 없어 차례를 넘깁니다.`;
  state.currentPlayer = opponent;
  state.validMoves = opponentMoves;
}

function getStatusText() {
  if (state.gameOver) {
    const { black, white } = countDiscs(state.board);
    if (black === white) {
      return "무승부입니다. 두 색의 돌 개수가 같습니다.";
    }
    return `${black > white ? "흑" : "백"} 승리입니다.`;
  }

  if (state.passMessage) {
    return `${state.passMessage} 이제 ${playerName(state.currentPlayer)} 차례입니다.`;
  }

  if (isAiTurn()) {
    return `AI가 ${playerName(state.currentPlayer)} 차례를 계산 중입니다.`;
  }

  if (state.lastMove) {
    return `직전 수는 ${state.lastMove.notation}이며 ${state.lastMove.flipped}개의 돌이 뒤집혔습니다.`;
  }

  return `${playerName(state.currentPlayer)}이 먼저 시작합니다.`;
}

function getResultText() {
  if (!state.gameOver) {
    return "진행 중";
  }

  const { black, white } = countDiscs(state.board);
  if (black === white) {
    return "무승부";
  }

  return black > white ? "흑 승리" : "백 승리";
}

function createBoardCells() {
  const fragment = document.createDocumentFragment();
  dom.cells = [];

  for (let row = 0; row < SIZE; row += 1) {
    for (let col = 0; col < SIZE; col += 1) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "cell";
      button.dataset.row = String(row);
      button.dataset.col = String(col);
      button.setAttribute("role", "gridcell");
      button.setAttribute("aria-label", `${formatMove(row, col)} 칸`);
      button.addEventListener("click", () => handleCellClick(row, col));
      fragment.append(button);
      dom.cells.push(button);
    }
  }

  dom.board.append(fragment);
}

function renderBoard() {
  const validMoveMap = new Map(
    state.validMoves.map((move) => [`${move.row},${move.col}`, move]),
  );

  for (const button of dom.cells) {
    const row = Number(button.dataset.row);
    const col = Number(button.dataset.col);
    const cell = state.board[row][col];
    const moveKey = `${row},${col}`;
    const validMove = validMoveMap.get(moveKey);

    button.className = "cell";
    button.replaceChildren();

    if (
      state.lastMove &&
      state.lastMove.row === row &&
      state.lastMove.col === col
    ) {
      button.classList.add("last-move");
    }

    if (cell !== EMPTY) {
      const disc = document.createElement("span");
      disc.className = `disc ${cell === BLACK ? "black" : "white"}`;
      button.append(disc);
      button.disabled = true;
      continue;
    }

    if (validMove) {
      button.classList.add("playable");
      const hint = document.createElement("span");
      hint.className = "hint";
      button.append(hint);
      button.disabled = !(!state.gameOver && (!isAiTurn() || state.mode === "human"));
      continue;
    }

    button.disabled = true;
  }
}

function renderStatus() {
  const counts = countDiscs(state.board);
  dom.turnIndicator.textContent = state.gameOver
    ? getResultText()
    : playerName(state.currentPlayer);
  dom.moveCount.textContent = String(state.validMoves.length);
  dom.blackScore.textContent = String(counts.black);
  dom.whiteScore.textContent = String(counts.white);
  dom.statusMessage.textContent = getStatusText();
  dom.lastMove.textContent = state.lastMove
    ? `${state.lastMove.playerName} ${state.lastMove.notation}`
    : "없음";
  dom.resultText.textContent = getResultText();

  const aiControlsDisabled = state.mode !== "ai";
  dom.colorSelect.disabled = aiControlsDisabled;
  dom.difficultySelect.disabled = aiControlsDisabled;
}

function render() {
  renderBoard();
  renderStatus();
}

function scheduleAiTurn() {
  clearAiTimer();
  if (!isAiTurn()) {
    return;
  }

  state.aiTimer = setTimeout(() => {
    const move = chooseAiMove(state.board, state.currentPlayer, state.difficulty);
    if (!move) {
      return;
    }
    performMove(move, state.currentPlayer);
  }, 420);
}

function syncGameState() {
  updateDerivedState();
  render();
  scheduleAiTurn();
}

function performMove(move, player) {
  clearAiTimer();
  state.board = applyMove(state.board, move, player);
  state.lastMove = {
    row: move.row,
    col: move.col,
    notation: formatMove(move.row, move.col),
    flipped: move.flips.length,
    playerName: playerName(player),
  };
  state.currentPlayer = -player;
  state.gameOver = false;
  state.passMessage = "";
  syncGameState();
}

function handleCellClick(row, col) {
  if (state.gameOver || isAiTurn()) {
    return;
  }

  const move = state.validMoves.find(
    (candidate) => candidate.row === row && candidate.col === col,
  );

  if (!move) {
    return;
  }

  performMove(move, state.currentPlayer);
}

function resetGame() {
  clearAiTimer();
  state.board = createInitialBoard();
  state.currentPlayer = BLACK;
  state.validMoves = [];
  state.lastMove = null;
  state.gameOver = false;
  state.passMessage = "";
  syncGameState();
}

function bindControls() {
  dom.modeSelect.addEventListener("change", (event) => {
    state.mode = event.target.value;
    resetGame();
  });

  dom.colorSelect.addEventListener("change", (event) => {
    state.humanColor = event.target.value === "black" ? BLACK : WHITE;
    resetGame();
  });

  dom.difficultySelect.addEventListener("change", (event) => {
    state.difficulty = event.target.value;
    if (isAiTurn()) {
      scheduleAiTurn();
    }
  });

  dom.restartButton.addEventListener("click", resetGame);
}

function init() {
  dom.board = document.querySelector("#board");
  dom.turnIndicator = document.querySelector("#turn-indicator");
  dom.moveCount = document.querySelector("#move-count");
  dom.blackScore = document.querySelector("#black-score");
  dom.whiteScore = document.querySelector("#white-score");
  dom.statusMessage = document.querySelector("#status-message");
  dom.lastMove = document.querySelector("#last-move");
  dom.resultText = document.querySelector("#result-text");
  dom.modeSelect = document.querySelector("#mode-select");
  dom.colorSelect = document.querySelector("#color-select");
  dom.difficultySelect = document.querySelector("#difficulty-select");
  dom.restartButton = document.querySelector("#restart-button");

  if (!dom.board) {
    return;
  }

  createBoardCells();
  bindControls();
  syncGameState();
}

if (typeof document !== "undefined") {
  window.addEventListener("DOMContentLoaded", init);
}

if (typeof module !== "undefined") {
  module.exports = {
    AI_DEPTH,
    BLACK,
    EMPTY,
    SIZE,
    WHITE,
    applyMove,
    chooseAiMove,
    countDiscs,
    createInitialBoard,
    evaluateBoard,
    formatMove,
    getFlips,
    getValidMoves,
  };
}
