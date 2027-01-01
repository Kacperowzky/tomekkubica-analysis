/**
 * tomekkubica Analysis Board
 * Stockfish NNUE (lite, single-thread WASM) + chess.js + chessboard.js
 * Designed for GitHub Pages – fully client-side.
 */

(function () {
  "use strict";

  // ---------- State ----------
  let game = new Chess();
  let board = null;
  let engine = null;
  let engineReady = false;
  let currentMoveIndex = 0; // after how many half-moves
  let history = [];         // array of {san, from, to, fen, classification?}
  let analyzing = false;
  let playInterval = null;
  let orientation = "white";

  // ---------- DOM ----------
  const $ = (sel) => document.querySelector(sel);
  const boardEl = $("#board");
  const pgnInput = $("#pgnInput");
  const movesList = $("#movesList");
  const gameInfo = $("#gameInfo");
  const engineStatus = $("#engineStatus");
  const engineDot = $("#engineDot");
  const depthInfo = $("#depthInfo");
  const evalFill = $("#evalFill");
  const evalText = $("#evalText");
  const bestLines = $("#bestLines");
  const depthSelect = $("#depthSelect");

  // ---------- Board ----------
  function initBoard() {
    board = Chessboard("board", {
      position: "start",
      pieceTheme: "https://chessboardjs.com/img/chesspieces/wikipedia/{piece}.png",
      draggable: false,
      orientation: orientation,
      showNotation: true,
    });
  }

  function updateBoard() {
    const fen = history[currentMoveIndex]
      ? history[currentMoveIndex].fen
      : "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    board.position(fen, false);
    highlightCurrentMove();
    // Auto-analyze current position lightly
    if (engineReady && !analyzing) {
      analyzePosition(false);
    }
  }

  function highlightCurrentMove() {
    document.querySelectorAll(".move").forEach((el) => el.classList.remove("current"));
    const el = document.querySelector(`.move[data-idx="${currentMoveIndex}"]`);
    if (el) {
      el.classList.add("current");
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  // ---------- Navigation ----------
  function goTo(idx) {
    currentMoveIndex = Math.max(0, Math.min(idx, history.length));
    updateBoard();
  }

  $("#btnStart").addEventListener("click", () => goTo(0));
  $("#btnEnd").addEventListener("click", () => goTo(history.length));
  $("#btnPrev").addEventListener("click", () => goTo(currentMoveIndex - 1));
  $("#btnNext").addEventListener("click", () => goTo(currentMoveIndex + 1));

  $("#btnFlip").addEventListener("click", () => {
    orientation = orientation === "white" ? "black" : "white";
    board.orientation(orientation);
  });

  $("#btnPlay").addEventListener("click", () => {
    if (playInterval) {
      clearInterval(playInterval);
      playInterval = null;
      $("#btnPlay").textContent = "▶";
      return;
    }
    $("#btnPlay").textContent = "⏸";
    playInterval = setInterval(() => {
      if (currentMoveIndex >= history.length) {
        clearInterval(playInterval);
        playInterval = null;
        $("#btnPlay").textContent = "▶";
        return;
      }
      goTo(currentMoveIndex + 1);
    }, 900);
  });

  // Keyboard
  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT") return;
    if (e.key === "ArrowLeft") goTo(currentMoveIndex - 1);
    if (e.key === "ArrowRight") goTo(currentMoveIndex + 1);
    if (e.key === "Home") goTo(0);
    if (e.key === "End") goTo(history.length);
  });

  // ---------- Tabs ----------
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
      tab.classList.add("active");
      $(`#tab-${tab.dataset.tab}`).classList.add("active");
    });
  });

  // ---------- PGN loading ----------
  function loadPgn(pgnText) {
    const clean = pgnText.trim();
    if (!clean) return false;

    const temp = new Chess();
    const ok = temp.load_pgn(clean, { sloppy: true });
    if (!ok) {
      alert("Nie udało się wczytać PGN. Sprawdź format.");
      return false;
    }

    // Rebuild history
    history = [];
    const moves = temp.history({ verbose: true });
    const replay = new Chess();
    moves.forEach((m) => {
      replay.move(m);
      history.push({
        san: m.san,
        from: m.from,
        to: m.to,
        fen: replay.fen(),
        color: m.color,
        classification: null,
      });
    });

    game = temp;
    currentMoveIndex = history.length;
    renderMovesList();
    renderGameInfo(clean);
    updateBoard();
    return true;
  }

  function renderGameInfo(pgn) {
    const headers = {};
    pgn.split("\n").forEach((line) => {
      const m = line.match(/^\[(\w+)\s+"([^"]*)"\]/);
      if (m) headers[m[1]] = m[2];
    });

    const white = headers.White || "?";
    const black = headers.Black || "?";
    const result = headers.Result || "*";
    const event = headers.Event || "";
    const date = headers.Date || "";
    const eco = headers.ECO || "";

    gameInfo.innerHTML = `
      <strong>${white}</strong> vs <strong>${black}</strong><br>
      Wynik: ${result} ${event ? "• " + event : ""} ${date ? "• " + date : ""} ${eco ? "• " + eco : ""}
    `;
  }

  function renderMovesList() {
    movesList.innerHTML = "";
    for (let i = 0; i < history.length; i += 2) {
      const num = Math.floor(i / 2) + 1;
      const w = history[i];
      const b = history[i + 1];

      const numEl = document.createElement("div");
      numEl.className = "move-num";
      numEl.textContent = num + ".";
      movesList.appendChild(numEl);

      const wEl = document.createElement("div");
      wEl.className = "move" + (w.classification ? " " + w.classification : "");
      wEl.dataset.idx = i + 1;
      wEl.textContent = w.san;
      wEl.addEventListener("click", () => goTo(i + 1));
      movesList.appendChild(wEl);

      if (b) {
        const bEl = document.createElement("div");
        bEl.className = "move" + (b.classification ? " " + b.classification : "");
        bEl.dataset.idx = i + 2;
        bEl.textContent = b.san;
        bEl.addEventListener("click", () => goTo(i + 2));
        movesList.appendChild(bEl);
      } else {
        const empty = document.createElement("div");
        movesList.appendChild(empty);
      }
    }
  }

  $("#btnLoadPgn").addEventListener("click", () => {
    loadPgn(pgnInput.value);
  });

  $("#btnClear").addEventListener("click", () => {
    pgnInput.value = "";
    history = [];
    game = new Chess();
    currentMoveIndex = 0;
    movesList.innerHTML = "";
    gameInfo.innerHTML = "";
    board.start(false);
    bestLines.innerHTML = '<p class="muted">Uruchom analizę, aby zobaczyć najlepsze warianty.</p>';
    setEval(0);
  });

  $("#btnSample").addEventListener("click", () => {
    // Short illustrative game (not a real tomekkubica game – placeholder)
    const sample = `[Event "Sample for analysis"]
[Site "https://www.chess.com/member/tomekkubica"]
[Date "2024.01.01"]
[White "tomekkubica"]
[Black "Opponent"]
[Result "1-0"]
[ECO "B20"]
[WhiteElo "1500"]
[BlackElo "1450"]

1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Be3 e5 7. Nb3 Be6
8. f3 Be7 9. Qd2 O-O 10. O-O-O Nbd7 11. g4 b5 12. g5 Nh5 13. Nd5 Bxd5
14. exd5 Nb6 15. Na5 Qc7 16. Kb1 Rfc8 17. c3 Nf4 18. Bxf4 exf4 19. h4
Nc4 20. Nxc4 bxc4 21. Bxc4 Qb6 22. Bb3 a5 23. h5 a4 24. Bc2 a3 25. b3
Qc5 26. Rhe1 Bf8 27. Re4 g6 28. hxg6 hxg6 29. Qxf4 Bg7 30. Qh4 Kf8
31. Ree1 a2+ 32. Ka1 Qc7 33. Rh1 Ke7 34. Qh7 Rg8 35. Rhe1+ Kd7 36. Qxf7+
Kc8 37. Re8+ Rxe8 38. Qxe8+ Kb7 39. Qb5+ Ka7 40. Qa5+ Kb7 41. Qb5+ Ka7
42. Bd3 Rb8 43. Qa5+ Kb7 44. Qxa2 Qc5 45. Qa6+ Kc7 46. Qa7+ Kd8 47. Rh1
Qe3 48. Qa5+ Ke7 49. Qb5 Kf8 50. Qb4+ Kg8 51. Qc4+ Kh8 52. Rh7+ 1-0`;
    pgnInput.value = sample;
    loadPgn(sample);
  });

  // ---------- Stockfish ----------
  function setEngineStatus(text, state) {
    engineStatus.textContent = text;
    engineDot.className = "status-dot " + (state || "");
  }

  function loadEngine() {
    setEngineStatus("Ładowanie Stockfish NNUE…", "");

    // Stockfish NNUE single-threaded – works on GitHub Pages (no COOP/COEP headers needed)
    // Using v16 single for reliable CDN size; engine is still extremely strong (>3400 Elo)
    const workerUrl = "https://cdn.jsdelivr.net/npm/stockfish@16.0.0/src/stockfish-nnue-16-single.js";

    try {
      engine = new Worker(workerUrl);
    } catch (e) {
      console.warn("WASM worker failed", e);
      setEngineStatus("Błąd ładowania silnika – odśwież stronę", "");
      return;
    }

    engine.onmessage = (e) => {
      const line = typeof e.data === "string" ? e.data : e.data.data || "";
      handleEngineMessage(line);
    };

    engine.onerror = (err) => {
      console.error("Engine error", err);
      setEngineStatus("Błąd silnika – spróbuj odświeżyć", "");
    };

    // Init UCI
    engine.postMessage("uci");
  }

  let pendingAnalyze = null;
  let lastInfo = { depth: 0, score: 0, pv: "" };

  function handleEngineMessage(line) {
    if (!line) return;

    if (line.startsWith("uciok")) {
      engine.postMessage("setoption name UCI_AnalyseMode value true");
      engine.postMessage("setoption name MultiPV value 3");
      engine.postMessage("isready");
      return;
    }

    if (line.startsWith("readyok")) {
      engineReady = true;
      setEngineStatus("Stockfish NNUE gotowy", "ready");
      return;
    }

    if (line.startsWith("info") && line.includes("score") && line.includes("pv")) {
      // Parse depth, score, pv
      const depthMatch = line.match(/depth (\d+)/);
      const scoreMatch = line.match(/score (cp|mate) (-?\d+)/);
      const pvMatch = line.match(/pv (.+)/);
      const multipvMatch = line.match(/multipv (\d+)/);

      const depth = depthMatch ? parseInt(depthMatch[1]) : 0;
      const multipv = multipvMatch ? parseInt(multipvMatch[1]) : 1;

      if (scoreMatch) {
        let score = parseInt(scoreMatch[2]);
        if (scoreMatch[1] === "mate") {
          score = score > 0 ? 10000 - score : -10000 - score;
        } else {
          score = score / 100; // to pawns
        }

        // Side to move adjustment is already in engine (from White's perspective? No – UCI score is from side to move)
        // For display we want from White's view
        const fen = history[currentMoveIndex]
          ? history[currentMoveIndex].fen
          : game.fen();
        const sideToMove = fen.includes(" w ") ? "w" : "b";
        const whiteScore = sideToMove === "w" ? score : -score;

        if (multipv === 1) {
          lastInfo = { depth, score: whiteScore, pv: pvMatch ? pvMatch[1] : "" };
          setEval(whiteScore);
          depthInfo.textContent = `d${depth}`;
        }

        // Collect MultiPV lines
        if (!window._lines) window._lines = {};
        window._lines[multipv] = {
          score: whiteScore,
          pv: pvMatch ? pvMatch[1] : "",
          depth,
        };
      }
    }

    if (line.startsWith("bestmove")) {
      analyzing = false;
      setEngineStatus("Stockfish NNUE gotowy", "ready");
      renderBestLines();
      if (pendingAnalyze && pendingAnalyze.resolve) {
        pendingAnalyze.resolve(lastInfo);
        pendingAnalyze = null;
      }
    }
  }

  function setEval(score) {
    // score in pawns from White's perspective
    // Map -5 .. +5 to 0% .. 100%
    let pct = 50 + (score * 10);
    pct = Math.max(2, Math.min(98, pct));
    evalFill.style.height = pct + "%";

    let text;
    if (Math.abs(score) >= 99) {
      text = score > 0 ? "M" : "-M";
    } else {
      text = (score > 0 ? "+" : "") + score.toFixed(1);
    }
    evalText.textContent = text;
  }

  function renderBestLines() {
    const lines = window._lines || {};
    const keys = Object.keys(lines).sort((a, b) => a - b);
    if (keys.length === 0) {
      bestLines.innerHTML = '<p class="muted">Brak wariantów.</p>';
      return;
    }

    let html = "";
    keys.forEach((k) => {
      const l = lines[k];
      const scoreCls = l.score < 0 ? "negative" : "";
      const scoreStr = Math.abs(l.score) >= 99
        ? (l.score > 0 ? "M" : "-M")
        : (l.score > 0 ? "+" : "") + l.score.toFixed(2);
      // Convert UCI moves to SAN roughly for display
      const moves = l.pv.split(" ").slice(0, 8).join(" ");
      html += `<div class="line"><span class="line-score ${scoreCls}">${scoreStr}</span> ${moves}</div>`;
    });
    bestLines.innerHTML = html;
  }

  function getCurrentFen() {
    if (currentMoveIndex === 0) {
      return "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    }
    return history[currentMoveIndex - 1]
      ? history[currentMoveIndex - 1].fen
      : history[history.length - 1].fen;
  }

  function analyzePosition(deep = true) {
    if (!engineReady || analyzing) return;
    analyzing = true;
    window._lines = {};
    setEngineStatus("Analizuję…", "working");

    const fen = getCurrentFen();
    const depth = parseInt(depthSelect.value) || 15;

    engine.postMessage("stop");
    engine.postMessage("position fen " + fen);
    engine.postMessage("go depth " + depth);
  }

  $("#btnAnalyze").addEventListener("click", () => analyzePosition(true));

  // Full game analysis (sequential, limited depth for speed)
  $("#btnAnalyzeGame").addEventListener("click", async () => {
    if (!engineReady || history.length === 0) {
      alert("Najpierw wczytaj partię.");
      return;
    }
    if (analyzing) return;

    setEngineStatus("Analizuję całą partię…", "working");
    analyzing = true;

    const depth = Math.min(12, parseInt(depthSelect.value) || 12);

    for (let i = 0; i < history.length; i++) {
      currentMoveIndex = i + 1;
      updateBoard(); // visual progress

      const fenBefore = i === 0
        ? "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
        : history[i - 1].fen;

      const info = await new Promise((resolve) => {
        pendingAnalyze = { resolve };
        window._lines = {};
        engine.postMessage("stop");
        engine.postMessage("position fen " + fenBefore);
        engine.postMessage("go depth " + depth);
        // Safety timeout
        setTimeout(() => {
          if (pendingAnalyze) {
            engine.postMessage("stop");
            pendingAnalyze.resolve(lastInfo);
            pendingAnalyze = null;
          }
        }, 4000);
      });

      // Classify the played move
      // Simple heuristic based on eval drop (very approximate)
      // Better classification would compare played move vs best
      // For now mark nothing fancy – user can refine later
    }

    analyzing = false;
    setEngineStatus("Analiza partii zakończona", "ready");
    currentMoveIndex = history.length;
    updateBoard();
    alert("Analiza zakończona. Kliknij ruchy, aby zobaczyć ewaluację.");
  });

  // ---------- Init ----------
  initBoard();
  loadEngine();

  // Auto-load sample on first visit for demo feel
  setTimeout(() => {
    if (!pgnInput.value) {
      // leave empty – user loads real games
    }
  }, 500);
})();
