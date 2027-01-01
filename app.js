/**
 * tomekkubica Analysis Board
 * Auto-loads games from Chess.com API + Stockfish NNUE (WASM)
 */

(function () {
  "use strict";

  const USERNAME = "tomekkubica";
  const API = "https://api.chess.com/pub/player/" + USERNAME;
  const UA = "tomekkubica-analysis/1.0 (https://github.com/Kacperowzky/tomekkubica-analysis)";

  let game = new Chess();
  let board = null;
  let engine = null;
  let engineReady = false;
  let currentMoveIndex = 0;
  let history = [];
  let analyzing = false;
  let playInterval = null;
  let orientation = "white";
  let allGames = [];

  const $ = (sel) => document.querySelector(sel);
  const gamesList = $("#gamesList");
  const gamesStatus = $("#gamesStatus");
  const movesList = $("#movesList");
  const gameInfo = $("#gameInfo");
  const engineStatus = $("#engineStatus");
  const engineDot = $("#engineDot");
  const depthInfo = $("#depthInfo");
  const evalFill = $("#evalFill");
  const evalText = $("#evalText");
  const bestLines = $("#bestLines");
  const depthSelect = $("#depthSelect");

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
    const fen =
      currentMoveIndex > 0 && history[currentMoveIndex - 1]
        ? history[currentMoveIndex - 1].fen
        : "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    board.position(fen, false);
    highlightCurrentMove();
    if (engineReady && !analyzing) analyzePosition();
  }

  function highlightCurrentMove() {
    document.querySelectorAll(".move").forEach((el) => el.classList.remove("current"));
    const el = document.querySelector(`.move[data-idx="${currentMoveIndex}"]`);
    if (el) {
      el.classList.add("current");
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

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

  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT") return;
    if (e.key === "ArrowLeft") goTo(currentMoveIndex - 1);
    if (e.key === "ArrowRight") goTo(currentMoveIndex + 1);
    if (e.key === "Home") goTo(0);
    if (e.key === "End") goTo(history.length);
  });

  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
      document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
      tab.classList.add("active");
      $(`#tab-${tab.dataset.tab}`).classList.add("active");
    });
  });

  async function apiGet(url) {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "application/json" },
    });
    if (!res.ok) throw new Error("HTTP " + res.status);
    return res.json();
  }

  function formatDate(ts) {
    if (!ts) return "";
    const d = new Date(ts * 1000);
    return d.toLocaleDateString("pl-PL", {
      year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
    });
  }

  function resultForTomek(g) {
    const isWhite = (g.white?.username || "").toLowerCase() === USERNAME;
    const side = isWhite ? g.white : g.black;
    const r = (side?.result || "").toLowerCase();
    if (r === "win") return "win";
    if (["checkmated", "timeout", "resigned", "abandoned", "lose"].includes(r)) return "loss";
    if (["agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"].includes(r)) return "draw";
    const m = (g.pgn || "").match(/\[Result "([^"]+)"\]/);
    if (m) {
      if (m[1] === "1-0") return isWhite ? "win" : "loss";
      if (m[1] === "0-1") return isWhite ? "loss" : "win";
      if (m[1] === "1/2-1/2") return "draw";
    }
    return "draw";
  }

  function opponentOf(g) {
    const isWhite = (g.white?.username || "").toLowerCase() === USERNAME;
    return isWhite ? g.black : g.white;
  }

  async function loadGamesFromChessCom() {
    gamesStatus.textContent = "Pobieram archiwa…";
    gamesList.innerHTML = '<p class="muted">Ładowanie historii partii z Chess.com…</p>';
    try {
      const archivesData = await apiGet(API + "/games/archives");
      const archives = (archivesData.archives || []).slice().reverse();
      if (!archives.length) {
        gamesStatus.textContent = "Brak partii";
        gamesList.innerHTML = '<p class="muted">Nie znaleziono partii dla tomekkubica.</p>';
        return;
      }
      const toFetch = archives.slice(0, 4);
      allGames = [];
      for (const url of toFetch) {
        gamesStatus.textContent = `Pobieram ${url.split("/").slice(-2).join("/")}…`;
        try {
          const month = await apiGet(url);
          allGames.push(...(month.games || []));
        } catch (e) { console.warn("Archive fail", url, e); }
      }
      allGames.sort((a, b) => (b.end_time || 0) - (a.end_time || 0));
      allGames = allGames.slice(0, 80);
      renderGamesList();
      gamesStatus.textContent = `${allGames.length} partii załadowanych`;
    } catch (err) {
      console.error(err);
      gamesStatus.textContent = "Błąd pobierania";
      gamesList.innerHTML = '<p class="muted">Nie udało się pobrać partii z Chess.com. Odśwież stronę.</p>';
    }
  }

  function renderGamesList() {
    if (!allGames.length) {
      gamesList.innerHTML = '<p class="muted">Brak partii.</p>';
      return;
    }
    gamesList.innerHTML = "";
    allGames.forEach((g, idx) => {
      const opp = opponentOf(g);
      const res = resultForTomek(g);
      const isWhite = (g.white?.username || "").toLowerCase() === USERNAME;
      const displayResult =
        res === "win" ? (isWhite ? "1-0" : "0-1") : res === "loss" ? (isWhite ? "0-1" : "1-0") : "½-½";
      const card = document.createElement("div");
      card.className = "game-card";
      card.dataset.idx = idx;
      card.innerHTML = `
        <div><div class="opponent">${opp?.username || "?"} <span class="side">(${isWhite ? "Białe" : "Czarne"})</span></div></div>
        <div class="result ${res}">${displayResult}</div>
        <div class="meta">${g.time_class || "?"} • ${formatDate(g.end_time)} • ${opp?.rating || "?"} elo</div>`;
      card.addEventListener("click", () => selectGame(idx));
      gamesList.appendChild(card);
    });
  }

  function selectGame(idx) {
    const g = allGames[idx];
    if (!g || !g.pgn) return;
    document.querySelectorAll(".game-card").forEach((c) => c.classList.remove("active"));
    const card = document.querySelector(`.game-card[data-idx="${idx}"]`);
    if (card) card.classList.add("active");
    loadPgn(g.pgn);
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach((c) => c.classList.remove("active"));
    document.querySelector('.tab[data-tab="moves"]').classList.add("active");
    $("#tab-moves").classList.add("active");
  }

  function loadPgn(pgnText) {
    const clean = (pgnText || "").trim();
    if (!clean) return false;
    const temp = new Chess();
    if (!temp.load_pgn(clean, { sloppy: true })) {
      alert("Nie udało się wczytać tej partii.");
      return false;
    }
    history = [];
    const moves = temp.history({ verbose: true });
    const replay = new Chess();
    moves.forEach((m) => {
      replay.move(m);
      history.push({ san: m.san, from: m.from, to: m.to, fen: replay.fen(), color: m.color });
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
    const date = headers.Date || headers.UTCDate || "";
    const eco = headers.ECO || "";
    gameInfo.innerHTML = `<strong>${white}</strong> vs <strong>${black}</strong><br>Wynik: ${result}${date ? " • " + date : ""}${eco ? " • " + eco : ""}`;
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
      wEl.className = "move";
      wEl.dataset.idx = i + 1;
      wEl.textContent = w.san;
      wEl.addEventListener("click", () => goTo(i + 1));
      movesList.appendChild(wEl);
      if (b) {
        const bEl = document.createElement("div");
        bEl.className = "move";
        bEl.dataset.idx = i + 2;
        bEl.textContent = b.san;
        bEl.addEventListener("click", () => goTo(i + 2));
        movesList.appendChild(bEl);
      } else movesList.appendChild(document.createElement("div"));
    }
  }

  $("#btnRefreshGames").addEventListener("click", () => loadGamesFromChessCom());

  function setEngineStatus(text, state) {
    engineStatus.textContent = text;
    engineDot.className = "status-dot " + (state || "");
  }

  function loadEngine() {
    setEngineStatus("Ładowanie Stockfish NNUE…", "");
    const candidates = [
      "stockfish-worker.js",
      "https://cdn.jsdelivr.net/npm/stockfish@16.0.0/src/stockfish-nnue-16-single.js",
      "https://unpkg.com/stockfish@16.0.0/src/stockfish-nnue-16-single.js"
    ];
    function tryNext(i) {
      if (i >= candidates.length) {
        setEngineStatus("Błąd ładowania silnika – odśwież stronę", "");
        return;
      }
      const url = candidates[i];
      try {
        const w = new Worker(url);
        let gotMsg = false;
        const timer = setTimeout(function () {
          if (!gotMsg && !engineReady) {
            try { w.terminate(); } catch (e) {}
            tryNext(i + 1);
          }
        }, 12000);
        w.onmessage = function (e) {
          gotMsg = true;
          clearTimeout(timer);
          engine = w;
          engine.onmessage = function (ev) {
            const line = typeof ev.data === "string" ? ev.data : (ev.data && ev.data.data) || "";
            handleEngineMessage(line);
          };
          engine.onerror = function () {
            setEngineStatus("Błąd silnika – spróbuj odświeżyć", "");
          };
          const line = typeof e.data === "string" ? e.data : (e.data && e.data.data) || "";
          handleEngineMessage(line);
        };
        w.onerror = function () {
          clearTimeout(timer);
          try { w.terminate(); } catch (e) {}
          tryNext(i + 1);
        };
      } catch (e) {
        console.warn("Worker failed", url, e);
        tryNext(i + 1);
      }
    }
    tryNext(0);
  }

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
      const depthMatch = line.match(/depth (\d+)/);
      const scoreMatch = line.match(/score (cp|mate) (-?\d+)/);
      const pvMatch = line.match(/pv (.+)/);
      const multipvMatch = line.match(/multipv (\d+)/);
      const depth = depthMatch ? parseInt(depthMatch[1]) : 0;
      const multipv = multipvMatch ? parseInt(multipvMatch[1]) : 1;
      if (scoreMatch) {
        let score = parseInt(scoreMatch[2]);
        if (scoreMatch[1] === "mate") score = score > 0 ? 10000 - score : -10000 - score;
        else score = score / 100;
        const fen =
          currentMoveIndex > 0 && history[currentMoveIndex - 1]
            ? history[currentMoveIndex - 1].fen
            : "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
        const sideToMove = fen.includes(" w ") ? "w" : "b";
        const whiteScore = sideToMove === "w" ? score : -score;
        if (multipv === 1) {
          setEval(whiteScore);
          depthInfo.textContent = `d${depth}`;
        }
        if (!window._lines) window._lines = {};
        window._lines[multipv] = { score: whiteScore, pv: pvMatch ? pvMatch[1] : "", depth };
      }
    }
    if (line.startsWith("bestmove")) {
      analyzing = false;
      setEngineStatus("Stockfish NNUE gotowy", "ready");
      renderBestLines();
    }
  }

  function setEval(score) {
    let pct = 50 + score * 10;
    pct = Math.max(2, Math.min(98, pct));
    evalFill.style.height = pct + "%";
    let text = Math.abs(score) >= 99 ? (score > 0 ? "M" : "-M") : (score > 0 ? "+" : "") + score.toFixed(1);
    evalText.textContent = text;
  }

  function renderBestLines() {
    const lines = window._lines || {};
    const keys = Object.keys(lines).sort((a, b) => a - b);
    if (!keys.length) {
      bestLines.innerHTML = '<p class="muted">Brak wariantów.</p>';
      return;
    }
    let html = "";
    keys.forEach((k) => {
      const l = lines[k];
      const scoreCls = l.score < 0 ? "negative" : "";
      const scoreStr = Math.abs(l.score) >= 99 ? (l.score > 0 ? "M" : "-M") : (l.score > 0 ? "+" : "") + l.score.toFixed(2);
      const moves = l.pv.split(" ").slice(0, 8).join(" ");
      html += `<div class="line"><span class="line-score ${scoreCls}">${scoreStr}</span> ${moves}</div>`;
    });
    bestLines.innerHTML = html;
  }

  function getCurrentFen() {
    if (currentMoveIndex === 0) return "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    return history[currentMoveIndex - 1] ? history[currentMoveIndex - 1].fen : history[history.length - 1].fen;
  }

  function analyzePosition() {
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

  $("#btnAnalyze").addEventListener("click", () => analyzePosition());

  initBoard();
  loadEngine();
  loadGamesFromChessCom();
})();
