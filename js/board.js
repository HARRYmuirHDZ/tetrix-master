// board.js
export const COLS = 10;
export const ROWS = 20;
export const BLOCK = 30;
export const MINI_BLOCK = 20; // mini canvases: 120px => 6*20

export function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }

export function createEmptyBoard() {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0));
}

export function boardIsEmpty(board) {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (board[y][x]) return false;
    }
  }
  return true;
}

export function findFullRows(board) {
  const rows = [];
  for (let y = 0; y < ROWS; y++) {
    if (board[y].every(c => c)) rows.push(y);
  }
  return rows;
}

export function applyClearRowsToBoard(board, rows) {
  // returns new board
  let next = board.filter((_, idx) => !rows.includes(idx));
  while (next.length < ROWS) next.unshift(Array(COLS).fill(0));
  return next;
}

export function collision(board, piece) {
  return piece.shape.some((row, ry) =>
    row.some((v, rx) => {
      if (!v) return false;
      const nx = piece.x + rx;
      const ny = piece.y + ry;
      return (
        nx < 0 || nx >= COLS || ny >= ROWS ||
        (board[ny] && board[ny][nx])
      );
    })
  );
}

export function merge(board, piece, COLORS) {
  piece.shape.forEach((row, ry) => {
    row.forEach((v, rx) => {
      if (!v) return;
      const y = piece.y + ry;
      const x = piece.x + rx;
      if (y >= 0 && y < ROWS && x >= 0 && x < COLS) {
        board[y][x] = COLORS[piece.type];
      }
    });
  });
}

export function drawBlock(ctx, x, y, color, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.fillRect(x * BLOCK, y * BLOCK, BLOCK, BLOCK);
  ctx.strokeStyle = "#111";
  ctx.strokeRect(x * BLOCK, y * BLOCK, BLOCK, BLOCK);
  ctx.globalAlpha = 1;
}

export function drawBoard(ctx, canvas, board) {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const val = board[y][x];
      if (val) drawBlock(ctx, x, y, val, 1);
    }
  }
}

export function drawPiece(ctx, piece, COLORS, ghost = false) {
  if (!piece) return;
  const a = ghost ? 0.22 : 1;
  piece.shape.forEach((row, ry) => {
    row.forEach((v, rx) => {
      if (!v) return;
      drawBlock(ctx, piece.x + rx, piece.y + ry, COLORS[piece.type], a);
    });
  });
}
