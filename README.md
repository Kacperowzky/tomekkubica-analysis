# Analiza partii – tomekkubica

Profesjonalna strona do analizy partii szachowych gracza **tomekkubica** (Chess.com).

## Funkcje

- **Stockfish NNUE** (WASM, single-thread) – działa w 100% w przeglądarce, bez serwera (silnik >3400 Elo)
- Wczytywanie PGN (z Chess.com: Share → PGN)
- Pasek ewaluacji (eval bar)
- MultiPV – 3 najlepsze warianty
- Nawigacja ruchami (klawiatura: ← → Home End)
- Odwracanie szachownicy
- Ciemny, nowoczesny interfejs w stylu Chess.com / Lichess
- Gotowe do hostowania na **GitHub Pages**

## Jak uruchomić lokalnie

Po prostu otwórz `index.html` w przeglądarce **albo** uruchom prosty serwer:

```bash
npx serve .
# lub
python -m http.server 8080
```

## Publikacja na GitHub Pages

1. Settings → Pages → Source: Deploy from a branch → `main` / root
2. Strona będzie dostępna pod `https://Kacperowzky.github.io/tomekkubica-analysis/`

## Jak używać

1. Wejdź na [profil tomekkubica](https://www.chess.com/member/tomekkubica)
2. Otwórz dowolną partię
3. Kliknij **Share** → skopiuj **PGN**
4. Wklej PGN na stronie i kliknij **Wczytaj PGN**
5. Analizuj ruchy – Stockfish pokaże ewaluację i najlepsze kontynuacje

## Technologia

- chess.js – logika szachów + PGN
- chessboard.js – szachownica
- Stockfish NNUE (nmrugg/stockfish.js) – silnik WASM
- Czysty HTML/CSS/JS – zero frameworków, zero builda

## Licencja

Kod strony: MIT  
Stockfish: GPL-3.0
