// pieces.js
export const COLORS = {
  I: "#00FFFF",
  J: "#3b6cff",
  L: "#ff9b35",
  O: "#ffe04a",
  S: "#39ff6b",
  T: "#b04cff",
  Z: "#ff3b3b",
};

export const SHAPES = {
  I: [[1, 1, 1, 1]],
  J: [[1, 0, 0], [1, 1, 1]],
  L: [[0, 0, 1], [1, 1, 1]],
  O: [[1, 1], [1, 1]],
  S: [[0, 1, 1], [1, 1, 0]],
  T: [[0, 1, 0], [1, 1, 1]],
  Z: [[1, 1, 0], [0, 1, 1]],
};

export function cloneShape(shape) {
  return shape.map(r => r.slice());
}

export function makePiece(type) {
  return { type, shape: cloneShape(SHAPES[type]), x: 3, y: 0 };
}

export function randomPiece() {
  const keys = Object.keys(SHAPES);
  const type = keys[Math.floor(Math.random() * keys.length)];
  return makePiece(type);
}

export function clonePiece(p) {
  return { type: p.type, shape: cloneShape(p.shape), x: p.x, y: p.y };
}

export function rotate(matrix) {
  return matrix[0].map((_, i) => matrix.map(r => r[i])).reverse();
}
