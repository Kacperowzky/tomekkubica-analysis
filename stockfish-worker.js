/* Same-origin worker bootstrap – loads Stockfish NNUE from CDN */
try {
  importScripts("https://cdn.jsdelivr.net/npm/stockfish@16.0.0/src/stockfish-nnue-16-single.js");
} catch (e) {
  try {
    importScripts("https://unpkg.com/stockfish@16.0.0/src/stockfish-nnue-16-single.js");
  } catch (e2) {
    self.postMessage("info string engine load failed: " + e2);
  }
}
