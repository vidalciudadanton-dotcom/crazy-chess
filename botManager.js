/**
 * botManager.js
 * Dual-engine AI coordinator:
 * 1. Standard / movement-only games: Single-threaded WASM UCI engine (no SharedArrayBuffer)
 *    running in a Web Worker for Gran Maestro (3200), live Eval Bar, and Hint (H).
 * 2. Active-ability / status-effect games (Modo Crazy): Automatically switches to our
 *    custom Minimax + Alpha-Beta Web Worker (aiWorker.js) reading PIECE_REGISTRY dynamically.
 * 3. Progressive bots: Novato (400), Casual (800), Intermedio (1250), Avanzado (1650).
 */

import { squareToCoords } from './chessEngine.js';
import { PIECE_REGISTRY } from './pieces.js';

export const OPPONENTS = [
  {
    id: 'local-2p',
    name: '2 Jugadores (Local)',
    shortName: '2 Jugadores',
    rating: 'Mismo dispositivo',
    isBot: false,
    profile: null,
  },
  {
    id: 'bot-400',
    name: 'Bot Novato',
    shortName: 'Bot Novato (400)',
    rating: 'Elo ~400',
    isBot: true,
    useWasmForMove: false,
    profile: {
      depth: 1,
      timeLimitMs: 300,
      usePst: false,
      noiseCp: 260,
      blunderChance: 0.35,
      abilitySkill: 'low',
      useQuiescence: false,
    },
  },
  {
    id: 'bot-800',
    name: 'Bot Casual',
    shortName: 'Bot Casual (800)',
    rating: 'Elo ~800',
    isBot: true,
    useWasmForMove: false,
    profile: {
      depth: 2,
      timeLimitMs: 300,
      usePst: false,
      noiseCp: 120,
      blunderChance: 0.14,
      abilitySkill: 'low',
      useQuiescence: false,
    },
  },
  {
    id: 'bot-1250',
    name: 'Bot Intermedio',
    shortName: 'Bot Intermedio (1250)',
    rating: 'Elo ~1250',
    isBot: true,
    useWasmForMove: false,
    profile: {
      depth: 2,
      timeLimitMs: 300,
      usePst: true,
      noiseCp: 45,
      blunderChance: 0.04,
      abilitySkill: 'medium',
      useQuiescence: false,
    },
  },
  {
    id: 'bot-1650',
    name: 'Bot Avanzado',
    shortName: 'Bot Avanzado (1650)',
    rating: 'Elo ~1650',
    isBot: true,
    useWasmForMove: false,
    profile: {
      depth: 3,
      timeLimitMs: 800,
      usePst: true,
      noiseCp: 12,
      blunderChance: 0,
      abilitySkill: 'high',
      useQuiescence: true,
    },
  },
  {
    id: 'bot-gm',
    name: 'Gran Maestro',
    shortName: 'Gran Maestro (3200)',
    rating: 'Elo 3200 (WASM / GM)',
    isBot: true,
    useWasmForMove: true,
    profile: {
      depth: 5,
      timeLimitMs: 1500,
      usePst: true,
      noiseCp: 0,
      blunderChance: 0,
      abilitySkill: 'gm',
      useQuiescence: true,
    },
  },
];

export function getOpponentById(id) {
  return OPPONENTS.find((opp) => opp.id === id) || OPPONENTS[0];
}

function isMobileOrLowEndDevice() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const isTouchPhone = navigator.maxTouchPoints > 0 && window.innerWidth <= 768;
  const isLowCoreCpu = typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;
  return isTouchPhone || isLowCoreCpu;
}

function adaptProfileForDevice(opponentId, profile) {
  const base = profile || { depth: 3, timeLimitMs: 800, usePst: true, noiseCp: 0, blunderChance: 0 };
  if (!isMobileOrLowEndDevice()) return base;

  const adjusted = { ...base };
  if (opponentId === 'bot-gm') {
    adjusted.timeLimitMs = Math.min(adjusted.timeLimitMs || 1500, 1200);
  } else if (opponentId === 'bot-1650') {
    adjusted.timeLimitMs = Math.min(adjusted.timeLimitMs || 900, 900);
  } else if (adjusted.timeLimitMs > 900) {
    adjusted.timeLimitMs = 900;
  }
  return adjusted;
}

function parseUciMove(uci) {
  if (!uci || uci.length < 4 || uci === '(none)') return null;
  const from = squareToCoords(uci.slice(0, 2));
  const to = squareToCoords(uci.slice(2, 4));
  if (!from || !to) return null;
  const promotion = uci.length >= 5 ? uci[4].toUpperCase() : null;
  return {
    fromR: from.r,
    fromC: from.c,
    toR: to.r,
    toC: to.c,
    promotion,
  };
}

/* ==========================================================================
   WASM Single-Thread UCI Worker Client (WebView2-safe, no SharedArrayBuffer)
   ========================================================================== */

class UciWasmClient {
  constructor() {
    this.worker = null;
    this.readyPromise = null;
    this.failed = false;
    this.activeSearch = null;
  }

  async ensureReady() {
    if (this.failed) return false;
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise((resolve) => {
      try {
        const worker = new Worker('./vendor/stockfish/stockfish-19-lite-single.js');
        this.worker = worker;

        let uciOk = false;
        const timeoutId = setTimeout(() => {
          if (!uciOk) {
            this.failed = true;
            resolve(false);
          }
        }, 8000);

        worker.onerror = () => {
          clearTimeout(timeoutId);
          this.failed = true;
          resolve(false);
        };

        worker.onmessage = (event) => {
          const line = typeof event.data === 'string' ? event.data : String(event.data || '');
          if (line.includes('uciok') && !uciOk) {
            uciOk = true;
            worker.postMessage('isready');
            return;
          }
          if (line.includes('readyok') && uciOk) {
            clearTimeout(timeoutId);
            worker.onmessage = (e) => this._handleUciLine(typeof e.data === 'string' ? e.data : String(e.data || ''));
            resolve(true);
          }
        };

        worker.postMessage('uci');
      } catch {
        this.failed = true;
        resolve(false);
      }
    });

    return this.readyPromise;
  }

  _handleUciLine(line) {
    const search = this.activeSearch;
    if (!search) return;

    if (line.startsWith('info ')) {
      const depthMatch = line.match(/\bdepth\s+(\d+)/);
      const cpMatch = line.match(/\bscore\s+cp\s+(-?\d+)/);
      const mateMatch = line.match(/\bscore\s+mate\s+(-?\d+)/);
      const pvMatch = line.match(/\bpv\s+([a-h][1-8][a-h][1-8][qrbn]?)/);

      const sign = search.turn === 'w' ? 1 : -1;
      if (depthMatch) search.lastDepth = Number(depthMatch[1]);
      if (cpMatch) {
        search.lastScoreCp = Number(cpMatch[1]) * sign;
        search.lastMateIn = null;
      } else if (mateMatch) {
        const rawMate = Number(mateMatch[1]);
        search.lastMateIn = rawMate * sign;
        search.lastScoreCp = search.lastMateIn > 0 ? 99999 : -99999;
      }
      if (pvMatch) {
        search.lastPvMove = parseUciMove(pvMatch[1]);
      }

      if (typeof search.onProgress === 'function' && (cpMatch || mateMatch)) {
        search.onProgress({
          scoreCp: search.lastScoreCp,
          mateIn: search.lastMateIn,
          depth: search.lastDepth,
          bestMove: search.lastPvMove,
          engineName: 'WASM UCI',
        });
      }
      return;
    }

    if (line.startsWith('bestmove ')) {
      const token = line.split(/\s+/)[1];
      const bestMove = parseUciMove(token) || search.lastPvMove;
      const done = search.resolve;
      this.activeSearch = null;
      done({
        bestMove,
        scoreCp: search.lastScoreCp,
        mateIn: search.lastMateIn,
        depth: search.lastDepth,
        engineName: 'WASM UCI',
      });
    }
  }

  stop() {
    if (this.worker && this.activeSearch) {
      const prev = this.activeSearch;
      this.activeSearch = null;
      try {
        this.worker.postMessage('stop');
      } catch {
        // Ignore
      }
      prev.resolve(null);
    }
  }

  async search(fen, turn, { depth = 13, movetimeMs = 700, onProgress = null } = {}) {
    const ok = await this.ensureReady();
    if (!ok || !this.worker) return null;

    this.stop();

    return new Promise((resolve) => {
      this.activeSearch = {
        turn,
        lastScoreCp: 0,
        lastMateIn: null,
        lastDepth: 0,
        lastPvMove: null,
        onProgress,
        resolve,
      };

      this.worker.postMessage(`position fen ${fen}`);
      this.worker.postMessage(`go depth ${depth} movetime ${movetimeMs}`);
    });
  }
}

/* ==========================================================================
   Custom Minimax + Alpha-Beta Worker Client (aiWorker.js)
   ========================================================================== */

class MinimaxWorkerClient {
  constructor() {
    this.worker = null;
    this.reqId = 1;
    this.pending = new Map();
  }

  _ensureWorker() {
    if (!this.worker) {
      this.worker = new Worker('./aiWorker.js', { type: 'module' });
      this.worker.onmessage = (e) => {
        const { id, result, error } = e.data || {};
        const entry = this.pending.get(id);
        if (!entry) return;
        this.pending.delete(id);
        if (error) entry.reject(new Error(error));
        else entry.resolve(result);
      };
      this.worker.onerror = (err) => {
        for (const entry of this.pending.values()) {
          entry.reject(err);
        }
        this.pending.clear();
      };
    }
    return this.worker;
  }

  run(action, stateJson, profile = null) {
    const worker = this._ensureWorker();
    const id = this.reqId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      worker.postMessage({ id, action, stateJson, profile });
    });
  }
}

/* ==========================================================================
   BotManager Coordinator
   ========================================================================== */

class BotManager {
  constructor() {
    this.uciClient = new UciWasmClient();
    this.minimaxClient = new MinimaxWorkerClient();
    this.evalToken = 0;
  }

  /**
   * Returns true if the current position/mode can safely use the single-thread
   * WASM UCI engine (standard chess / movement-only variants without active
   * abilities, lifecycle hooks, piece.state, tileEffects, or zoneEffects).
   */
  shouldUseWasmEngine(engine) {
    if (!engine) return false;

    // Active Party Anomaly mode has a neutral invulnerable entity & custom rules
    if (engine.config?.mode === 'party_anomaly' || engine.anomalyState) {
      return false;
    }

    // Active Crazy mode or Party Presets with non-classic teams disables WASM UCI
    if (engine.config?.mode === 'crazy' && (engine.config?.crazyPieces?.length || 0) > 0) {
      return false;
    }
    if (
      engine.config?.mode === 'party_presets' &&
      (engine.config?.whitePreset !== 'classic' || engine.config?.blackPreset !== 'classic')
    ) {
      return false;
    }
    if (typeof engine.areVariantPromotionsEnabled === 'function' && engine.areVariantPromotionsEnabled()) {
      return false;
    }

    // Active tile or zone effects require our custom engine
    if ((engine.tileEffects?.length || 0) > 0 || (engine.zoneEffects?.length || 0) > 0) {
      return false;
    }

    // Check every piece on board for custom movement, custom hooks, or non-empty piece.state
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = engine.board?.[r]?.[c];
        if (!p) continue;
        const def = PIECE_REGISTRY[p.type];
        if (def?.isCustom) {
          return false;
        }
        const hooks = def?.hooks || {};
        if (hooks.onBeforeCaptured || hooks.onKill || hooks.onTurnStart || hooks.onTurnEnd) {
          return false;
        }
        if (p.state && Object.keys(p.state).length > 0) {
          return false;
        }
      }
    }

    return true;
  }

  getActiveEngineLabel(engine) {
    return this.shouldUseWasmEngine(engine) ? 'WASM 3200' : 'Minimax-AB';
  }

  cancelPending() {
    this.evalToken++;
    this.uciClient.stop();
  }

  /**
   * Computes a bot move asynchronously in a Web Worker.
   */
  async requestBotMove(engine, opponentId) {
    const opp = getOpponentById(opponentId);
    if (!opp || !opp.isBot || !engine || engine.status !== 'playing') return null;

    const canUseWasm = this.shouldUseWasmEngine(engine);
    const isMobile = isMobileOrLowEndDevice();

    // Gran Maestro uses WASM UCI when eligible
    if (opp.useWasmForMove && canUseWasm) {
      const fen = engine.toFen();
      const res = await this.uciClient.search(fen, engine.turn, {
        depth: isMobile ? 13 : 15,
        movetimeMs: isMobile ? 900 : 850,
      });
      if (res && res.bestMove) {
        return { ...res.bestMove, engineName: res.engineName };
      }
    }

    // Progressive bots (400 / 800 / 1250 / 1650) or Crazy mode fallback
    const effectiveProfile = adaptProfileForDevice(opp.id, opp.profile);
    const res = await this.minimaxClient.run(
      'bestMove',
      engine.exportStateJson(),
      effectiveProfile
    );
    if (!res || !res.bestMove) return null;
    return { ...res.bestMove, engineName: 'Minimax-AB' };
  }

  /**
   * Computes a suggested Hint move (H button).
   */
  async requestHint(engine) {
    if (!engine || engine.status !== 'playing') return null;

    if (this.shouldUseWasmEngine(engine)) {
      const fen = engine.toFen();
      const res = await this.uciClient.search(fen, engine.turn, {
        depth: 14,
        movetimeMs: 650,
      });
      if (res && res.bestMove) {
        return res;
      }
    }

    const res = await this.minimaxClient.run('hint', engine.exportStateJson(), {
      depth: 4,
      timeLimitMs: 900,
      usePst: true,
      noiseCp: 0,
      blunderChance: 0,
      abilitySkill: 'gm',
      useQuiescence: true,
    });
    return res ? { ...res, engineName: 'Minimax-AB' } : null;
  }

  /**
   * Evaluates the current position asynchronously for the real-time Eval Bar.
   */
  async evaluatePosition(engine, onUpdate) {
    if (!engine) return null;
    const token = ++this.evalToken;
    const snap = engine.getViewedSnapshot();

    if (snap.status === 'checkmate') {
      const mateIn = snap.winner === 'w' ? 1 : -1;
      onUpdate?.({ scoreCp: mateIn > 0 ? 99999 : -99999, mateIn, depth: 0, engineName: 'Mate' });
      return null;
    }
    if (snap.status === 'stalemate' || snap.status === 'draw') {
      onUpdate?.({ scoreCp: 0, mateIn: null, depth: 0, engineName: 'Tablas' });
      return null;
    }

    if (this.shouldUseWasmEngine(engine)) {
      const fen = engine.toFen(snap.board, snap.turn, snap.castling, snap.enPassant);
      const res = await this.uciClient.search(fen, snap.turn, {
        depth: 12,
        movetimeMs: 450,
        onProgress: (info) => {
          if (token === this.evalToken) onUpdate?.(info);
        },
      });
      if (res && token === this.evalToken) {
        onUpdate?.(res);
      }
      return res;
    }

    const res = await this.minimaxClient.run('evaluate', engine.exportStateJson());
    if (res && token === this.evalToken) {
      onUpdate?.(res);
    }
    return res;
  }
}

export const botManager = new BotManager();

export async function requestBotMove(engine, opponentId) {
  return botManager.requestBotMove(engine, opponentId);
}
