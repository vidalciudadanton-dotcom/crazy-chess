/**
 * aiWorker.js
 * High-speed Minimax + Alpha-Beta Web Worker with:
 * - Iterative Deepening with strict per-tier time budgets (300ms / 800ms / 1500ms)
 * - Fast Zobrist-style Transposition Table (TT) with best-move ordering
 * - Capture Quiescence Search for Grandmaster / Advanced levels
 * - Smart AoE target filtering (Fuga, Dismantle, Shrine, Gojo Red/Blue/Purple/RCT)
 * - Grandmaster tactical evaluation: +350cp active shield, energy economy,
 *   multi-hit & shield-break prioritization, threatened shieldless penalty,
 *   and persistent zone King-escape control.
 */

import { ChessEngine, oppositeColor, squareToCoords } from './chessEngine.js';
import {
  GOJO_ABILITIES,
  NECROMANCER_ABILITIES,
  PIECE_REGISTRY,
  SOVEREIGN_ABILITIES,
  SUKUNA_ABILITIES,
  getAiValue,
  getEnergyReward,
} from './pieces.js';

/* ==========================================================================
   Piece-Square Tables (from White's perspective; mirrored for Black)
   ========================================================================== */

const PST = {
  P: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [50, 50, 50, 50, 50, 50, 50, 50],
    [10, 10, 20, 30, 30, 20, 10, 10],
    [5, 5, 10, 27, 27, 10, 5, 5],
    [0, 0, 0, 24, 24, 0, 0, 0],
    [5, -5, -10, 0, 0, -10, -5, 5],
    [5, 10, 10, -22, -22, 10, 10, 5],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ],
  N: [
    [-50, -40, -30, -30, -30, -30, -40, -50],
    [-40, -20, 0, 0, 0, 0, -20, -40],
    [-30, 0, 10, 15, 15, 10, 0, -30],
    [-30, 5, 15, 20, 20, 15, 5, -30],
    [-30, 0, 15, 20, 20, 15, 0, -30],
    [-30, 5, 10, 15, 15, 10, 5, -30],
    [-40, -20, 0, 5, 5, 0, -20, -40],
    [-50, -40, -30, -30, -30, -30, -40, -50],
  ],
  B: [
    [-20, -10, -10, -10, -10, -10, -10, -20],
    [-10, 0, 0, 0, 0, 0, 0, -10],
    [-10, 0, 8, 12, 12, 8, 0, -10],
    [-10, 5, 8, 14, 14, 8, 5, -10],
    [-10, 0, 10, 14, 14, 10, 0, -10],
    [-10, 10, 10, 10, 10, 10, 10, -10],
    [-10, 5, 0, 0, 0, 0, 5, -10],
    [-20, -10, -10, -10, -10, -10, -10, -20],
  ],
  R: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [6, 12, 12, 12, 12, 12, 12, 6],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [-5, 0, 0, 0, 0, 0, 0, -5],
    [0, 0, 0, 6, 6, 0, 0, 0],
  ],
  Q: [
    [-20, -10, -10, -5, -5, -10, -10, -20],
    [-10, 0, 0, 0, 0, 0, 0, -10],
    [-10, 0, 5, 5, 5, 5, 0, -10],
    [-5, 0, 5, 5, 5, 5, 0, -5],
    [0, 0, 5, 5, 5, 5, 0, -5],
    [-10, 5, 5, 5, 5, 5, 0, -10],
    [-10, 0, 5, 0, 0, 0, 0, -10],
    [-20, -10, -10, -5, -5, -10, -10, -20],
  ],
  K: [
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-30, -40, -40, -50, -50, -40, -40, -30],
    [-20, -30, -30, -40, -40, -30, -30, -20],
    [-10, -20, -20, -20, -20, -20, -20, -10],
    [20, 20, 0, 0, 0, 0, 20, 20],
    [20, 30, 10, 0, 0, 10, 30, 20],
  ],
  SK_ENDGAME: [
    [-25, -15, -10, -5, -5, -10, -15, -25],
    [-15, 0, 10, 16, 16, 10, 0, -15],
    [-10, 10, 22, 30, 30, 22, 10, -10],
    [-5, 16, 30, 38, 38, 30, 16, -5],
    [-5, 16, 30, 38, 38, 30, 16, -5],
    [-10, 10, 22, 30, 30, 22, 10, -10],
    [-15, 0, 10, 16, 16, 10, 0, -15],
    [-25, -15, -10, -5, -5, -10, -15, -25],
  ],
  SP: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [80, 85, 90, 95, 95, 90, 85, 80],
    [32, 38, 48, 56, 56, 48, 38, 32],
    [16, 22, 30, 40, 40, 30, 22, 16],
    [8, 12, 20, 30, 30, 20, 12, 8],
    [4, 8, 12, 18, 18, 12, 8, 4],
    [0, 4, 6, 8, 8, 6, 4, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ],
  JG: [
    [-45, -30, -20, -15, -15, -20, -30, -45],
    [-30, -10, 5, 12, 12, 5, -10, -30],
    [-20, 8, 24, 34, 34, 24, 8, -20],
    [-15, 14, 34, 44, 44, 34, 14, -15],
    [-15, 14, 34, 44, 44, 34, 14, -15],
    [-20, 8, 24, 34, 34, 24, 8, -20],
    [-30, -10, 5, 12, 12, 5, -10, -30],
    [-45, -30, -20, -15, -15, -20, -30, -45],
  ],
  DB: [
    [-20, -10, -8, -6, -6, -8, -10, -20],
    [-10, 6, 8, 10, 10, 8, 6, -10],
    [-8, 10, 18, 24, 24, 18, 10, -8],
    [-6, 12, 22, 28, 28, 22, 12, -6],
    [-6, 12, 22, 28, 28, 22, 12, -6],
    [-8, 10, 18, 22, 22, 18, 10, -8],
    [-10, 6, 8, 8, 8, 8, 6, -10],
    [-20, -10, -8, -6, -6, -8, -10, -20],
  ],
  CH: [
    [-15, -5, 0, 5, 5, 0, -5, -15],
    [5, 14, 20, 24, 24, 20, 14, 5],
    [-5, 10, 20, 26, 26, 20, 10, -5],
    [-5, 12, 22, 30, 30, 22, 12, -5],
    [-5, 12, 22, 30, 30, 22, 12, -5],
    [-5, 10, 18, 24, 24, 18, 10, -5],
    [-5, 5, 10, 14, 14, 10, 5, -5],
    [-15, -5, 0, 8, 8, 0, -5, -15],
  ],
  EM: [
    [-25, -12, -8, -4, -4, -8, -12, -25],
    [-12, 6, 12, 16, 16, 12, 6, -12],
    [-8, 12, 24, 30, 30, 24, 12, -8],
    [-4, 16, 30, 38, 38, 30, 16, -4],
    [-4, 16, 30, 38, 38, 30, 16, -4],
    [-8, 12, 24, 30, 30, 24, 12, -8],
    [-12, 6, 12, 14, 14, 12, 6, -12],
    [-25, -12, -8, -4, -4, -8, -12, -25],
  ],
  DEFAULT: [
    [-10, -5, 0, 5, 5, 0, -5, -10],
    [-5, 5, 10, 14, 14, 10, 5, -5],
    [0, 10, 20, 24, 24, 20, 10, 0],
    [5, 14, 24, 30, 30, 24, 14, 5],
    [5, 14, 24, 30, 30, 24, 14, 5],
    [0, 10, 20, 24, 24, 20, 10, 0],
    [-5, 5, 10, 14, 14, 10, 5, -5],
    [-10, -5, 0, 5, 5, 0, -5, -10],
  ],
};

const COMPASS_DIRS = [
  { dr: -1, dc: 0 }, { dr: 1, dc: 0 }, { dr: 0, dc: -1 }, { dr: 0, dc: 1 },
  { dr: -1, dc: -1 }, { dr: -1, dc: 1 }, { dr: 1, dc: -1 }, { dr: 1, dc: 1 },
];

/* ==========================================================================
   Fast Transposition Table (TT) & Zobrist-Style Hashing
   ========================================================================== */

const TT_EXACT = 0;
const TT_LOWER = 1;
const TT_UPPER = 2;
const TT_MAX_SIZE = 65536;

const transpositionTable = new Map();

function computePositionHash(engine) {
  let h1 = 2166136261 >>> 0;
  let h2 = 33554467 >>> 0;
  const mix = (v) => {
    h1 = Math.imul(h1 ^ v, 16777619) >>> 0;
    h2 = Math.imul(h2 ^ (v + 0x9e3779b9), 2246822519) >>> 0;
  };

  mix(engine.turn === 'w' ? 1 : 2);
  mix(
    (engine.castling.wK ? 1 : 0) |
      (engine.castling.wQ ? 2 : 0) |
      (engine.castling.bK ? 4 : 0) |
      (engine.castling.bQ ? 8 : 0)
  );
  if (engine.enPassant) mix((engine.enPassant.r << 3) | engine.enPassant.c);

  const board = engine.board;
  for (let r = 0; r < 8; r++) {
    const row = board[r];
    for (let c = 0; c < 8; c++) {
      const p = row[c];
      if (!p) continue;
      const fenCharCode =
        (PIECE_REGISTRY[p.type]?.fenChar?.charCodeAt(0) || p.type.charCodeAt(0)) & 127;
      const code =
        (r << 12) |
        (c << 9) |
        (p.color === 'w' ? 256 : 0) |
        fenCharCode;
      mix(code);
      const st = p.state;
      if (st) {
        const hp = engine.getPieceShieldHp(p);
        if (hp > 0) mix(code ^ (0x55aa11 * hp));
        if (st.fingers) mix((code << 5) ^ st.fingers);
        if (st.cursedEnergy) mix((code << 6) ^ st.cursedEnergy);
        if (st.magic) mix((code << 7) ^ st.magic);
        if (st.authority) mix((code << 8) ^ st.authority);
        if (st.isExalted) mix(code ^ 0x33cc77);
        if (st.fractureStacks) mix(code ^ (0x771199 * st.fractureStacks));
      }
    }
  }

  if (engine.anomalyState) {
    const an = engine.anomalyState;
    mix(
      (an.r << 9) |
        (an.c << 6) |
        ((an.movesSinceAct || 0) << 4) |
        ((an.frequency === 2 ? 2 : 1) << 2) |
        (an.type === 'anomaly_weight' ? 1 : an.type === 'anomaly_sight' ? 2 : 3)
    );
  }

  for (let i = 0; i < engine.tileEffects.length; i++) {
    const eff = engine.tileEffects[i];
    mix((eff.square.charCodeAt(0) << 8) ^ eff.square.charCodeAt(1) ^ (eff.turnsLeft || 0));
  }
  for (let i = 0; i < engine.zoneEffects.length; i++) {
    const z = engine.zoneEffects[i];
    mix((z.slashesRemaining || 0) * 31 + (z.squares?.length || 0));
  }

  return `${h1.toString(36)}_${h2.toString(36)}`;
}

function ttStore(hash, depth, flag, score, bestKey) {
  if (transpositionTable.size >= TT_MAX_SIZE) {
    transpositionTable.clear();
  }
  transpositionTable.set(hash, { depth, flag, score, bestKey });
}

/* ==========================================================================
   Grandmaster Tactical Evaluator (`evaluateState`)
   ========================================================================== */

function evaluateState(engine, usePst = true, gmTactics = true) {
  if (engine.status === 'checkmate' || engine.status === 'anomaly_kill') {
    return engine.winner === 'w' ? 99999 : -99999;
  }
  if (engine.status === 'stalemate' || engine.status === 'draw') {
    return 0;
  }

  let score = 0;
  const board = engine.board;
  const wKing = engine.findKing('w', board);
  const bKing = engine.findKing('b', board);

  // Measure non-royal material & pawn file presence for endgame / open-file heuristics
  let nonRoyalMaterialCp = 0;
  let wPawnFiles = 0;
  let bPawnFiles = 0;
  for (let r = 0; r < 8; r++) {
    const row = board[r];
    for (let c = 0; c < 8; c++) {
      const p = row[c];
      if (!p || p.color === 'neutral' || p.invulnerable) continue;
      const def = PIECE_REGISTRY[p.type];
      if (!def?.isRoyal) {
        nonRoyalMaterialCp += getAiValue(p.type);
      }
      if (p.type === 'P' || p.type === 'SP') {
        if (p.color === 'w') wPawnFiles |= 1 << c;
        else bPawnFiles |= 1 << c;
      }
    }
  }
  const isEndgame = nonRoyalMaterialCp <= 2400;

  for (let r = 0; r < 8; r++) {
    const row = board[r];
    for (let c = 0; c < 8; c++) {
      const piece = row[c];
      if (!piece || piece.color === 'neutral' || piece.invulnerable) continue;

      const def = PIECE_REGISTRY[piece.type];
      const baseValue = def?.isRoyal ? 0 : getAiValue(piece.type);

      let pstBonus = 0;
      if (usePst) {
        let table;
        if (piece.type === 'SK') {
          table = isEndgame ? PST.SK_ENDGAME : PST.K;
        } else {
          table = PST[piece.type] || PST.DEFAULT;
        }
        const pr = piece.color === 'w' ? r : 7 - r;
        pstBonus = table[pr][c];
      }

      let abilityBonus = 0;
      const st = piece.state || {};
      const hasShieldCap = Boolean(def?.hasShield);
      const enemyKing = piece.color === 'w' ? bKing : wKing;

      const shieldHp = engine.getPieceShieldHp(piece);
      if (hasShieldCap) {
        // Strategic Shield Preservation weight: +320 cp per 1 HP of active shield
        if (shieldHp > 0) {
          abilityBonus += shieldHp * 320;
        } else {
          // Shieldless Super Piece under enemy attack = severe survival danger across all bot levels!
          const enemy = oppositeColor(piece.color);
          const underAttack = engine.isSquareAttacked(r, c, enemy, board);
          if (underAttack) {
            abilityBonus -= gmTactics ? 340 : 250;
          }
        }

        // Energy / Fingers / Magic economy value
        const resource =
          piece.type === 'S'
            ? Number(st.fingers) || 0
            : piece.type === 'G'
              ? Number(st.cursedEnergy) || 0
              : piece.type === 'M'
                ? Number(st.magic) || 0
                : piece.type === 'V'
                  ? Number(st.authority) || 0
                  : 0;
        if (resource > 0) {
          abilityBonus += resource * 25;
          if (resource >= 20) abilityBonus += 180;
          else if (resource >= 10) abilityBonus += 95;
          else if (resource >= 5) abilityBonus += 45;
        }
      } else {
        if (typeof def?.aiAbilityBonus === 'number') {
          abilityBonus += def.aiAbilityBonus;
        }
        // Granted 1 HP Shield on Vanilla / Variant allies (+320 cp per HP)
        if (shieldHp > 0) {
          abilityBonus += shieldHp * 320;
        }
      }
      // Penalize pieces cracked by Fracture Anomaly (1 more stack = instant destruction!)
      if (Number(st.fractureStacks) >= 1) {
        abilityBonus -= def?.isRoyal ? 450 : Math.round(baseValue * 0.35);
      }

      // Shield Exposure & Royal Shield-Bypass Threat (`shieldThreatPenalty` + `kingThreatPenalty`)
      if (!def?.isRoyal && shieldHp > 0) {
        const enemy = oppositeColor(piece.color);
        const defendedByAlly = engine.isSquareAttacked(r, c, piece.color, board);
        const attackedByEnemyKing = Boolean(
          enemyKing && engine.isPieceAttackingSquare(enemyKing.r, enemyKing.c, r, c, board)
        );

        if (attackedByEnemyKing) {
          // Enemy King (Classic / Swift King) ignores shields completely -> lethal capture threat!
          abilityBonus -= defendedByAlly ? 120 : Math.max(1050, Math.round(baseValue * 0.85));
        } else if (engine.isSquareAttacked(r, c, enemy, board)) {
          // Immediate penalty for exposing an active shield to free enemy hits (e.g. cheap Pawn/minor piece)
          abilityBonus -= defendedByAlly ? 180 : 280;
          // Extra Knockback disruption penalty if holding a central/offensive square that gets pushed back
          if (r >= 2 && r <= 5 && c >= 2 && c <= 5) {
            abilityBonus -= 35;
          }
        }
      }

      // Bonus for Exalted allied pieces (+65 cp)
      if (st.isExalted) {
        abilityBonus += 65;
      }

      // Bonus for controlled Zombie units on the board
      if (st.isZombie) {
        abilityBonus += 45;
      }

      // Necromancer Graveyard / Soul Vault latent threat & critical 2x1 square evaluation (O(8))
      if (piece.type === 'M') {
        const magic = Number(st.magic) || 0;
        let maxSummonAiValue = 0;
        let bestThreatType = null;

        const vault = engine.soulVault?.[piece.color] || [];
        for (let vi = 0; vi < vault.length; vi++) {
          const s = vault[vi];
          if (s.cost <= magic) {
            const val = getAiValue(s.type);
            if (val > maxSummonAiValue) {
              maxSummonAiValue = val;
              bestThreatType = s.type;
            }
          }
        }

        if (magic >= NECROMANCER_ABILITIES.revive.cost && engine.fallenPieces?.length > 0) {
          for (let fi = 0; fi < engine.fallenPieces.length; fi++) {
            const f = engine.fallenPieces[fi];
            const val = getAiValue(f.type);
            if (val > maxSummonAiValue) {
              maxSummonAiValue = val;
              bestThreatType = f.type;
            }
          }
        }

        if (maxSummonAiValue > 0) {
          // Latent threat proportional to best summonable/revivable piece (0.35x aiValue)
          abilityBonus += Math.round(maxSummonAiValue * 0.35);

          // O(8) scan of empty 2x1 Knight-jump squares around Necromancer
          const knightDeltas = [
            [-2, -1], [-2, 1], [-1, -2], [-1, 2],
            [1, -2], [1, 2], [2, -1], [2, 1],
          ];
          let givesCheckThreat = false;
          let nearEnemyKingCount = 0;
          const enemy = oppositeColor(piece.color);

          for (let di = 0; di < 8; di++) {
            const sr = r + knightDeltas[di][0];
            const sc = c + knightDeltas[di][1];
            if (sr < 0 || sr > 7 || sc < 0 || sc > 7 || board[sr][sc]) continue;
            if (enemyKing) {
              const distK = Math.max(Math.abs(sr - enemyKing.r), Math.abs(sc - enemyKing.c));
              if (distK <= 2) nearEnemyKingCount++;
              if (!givesCheckThreat && bestThreatType) {
                board[sr][sc] = { type: bestThreatType, color: piece.color, state: {} };
                if (engine.isPieceAttackingSquare(sr, sc, enemyKing.r, enemyKing.c, board)) {
                  givesCheckThreat = true;
                }
                board[sr][sc] = null;
              }
            }
          }

          if (givesCheckThreat) abilityBonus += 135;
          if (nearEnemyKingCount > 0) abilityBonus += Math.min(2, nearEnemyKingCount) * 45;
          if (maxSummonAiValue >= 480 && !engine.isSquareAttacked(r, c, enemy, board)) {
            abilityBonus += 45; // Unpressured Necromancer holding a deadly summon
          }
        }
      }

      // Variant-specific tactical heuristics
      if (gmTactics) {
        if (piece.type === 'SP') {
          // Reward open frontal lane ahead of Superpeón (penalizes opponent leaving lane open)
          const fwdR = r + (piece.color === 'w' ? -1 : 1);
          if (fwdR >= 0 && fwdR < 8 && !board[fwdR][c]) {
            abilityBonus += 18;
          }
        } else if (piece.type === 'JG' || piece.type === 'EM') {
          // 3x1 / 2x1 jump threat proximity to enemy King
          if (enemyKing) {
            const dist = Math.max(Math.abs(r - enemyKing.r), Math.abs(c - enemyKing.c));
            if (dist <= 3) abilityBonus += 24;
          }
        } else if (piece.type === 'CH' || piece.type === 'DB') {
          // Open file bonus for Chancellor; King-attack coordination for Chancellor & Dragon Bishop
          if (piece.type === 'CH') {
            const ownFiles = piece.color === 'w' ? wPawnFiles : bPawnFiles;
            if ((ownFiles & (1 << c)) === 0) abilityBonus += 22;
          }
          if (enemyKing) {
            const dist = Math.max(Math.abs(r - enemyKing.r), Math.abs(c - enemyKing.c));
            if (dist <= 3) abilityBonus += 18;
          }
        } else if (piece.type === 'SK') {
          // Swift King: value 2-square orthogonal mobility in endgame; penalize exposed files in middlegame
          if (isEndgame) {
            let doubleSteps = 0;
            const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
            for (let d = 0; d < 4; d++) {
              const mr = r + dirs[d][0];
              const mc = c + dirs[d][1];
              const tr = r + dirs[d][0] * 2;
              const tc = c + dirs[d][1] * 2;
              if (tr >= 0 && tr < 8 && tc >= 0 && tc < 8 && !board[mr][mc] && !board[tr][tc]) {
                doubleSteps++;
              }
            }
            abilityBonus += doubleSteps * 10;
          }
        }
      }

      const total = baseValue + pstBonus + abilityBonus;
      score += piece.color === 'w' ? total : -total;
    }
  }

  // Persistent Tile Effects (Fuga fire: burns ANY non-King piece ending turn inside flames)
  for (let i = 0; i < engine.tileEffects.length; i++) {
    const eff = engine.tileEffects[i];
    if (eff.type !== 'fire' && eff.type !== 'hazard') continue;
    const sq = squareToCoords(eff.square);
    if (!sq) continue;

    // Small territorial control bonus for the caster
    score += (eff.owner === 'w' ? 1 : -1) * 14;

    // Danger evaluation: penalize any non-King piece standing on a burning square
    const occupant = board[sq.r][sq.c];
    if (occupant && !PIECE_REGISTRY[occupant.type]?.isRoyal) {
      const hasShield = engine.hasActiveShield(occupant);
      const dangerCp = hasShield
        ? 260
        : Math.max(140, Math.round(getAiValue(occupant.type) * 0.72));
      score += occupant.color === 'w' ? -dangerCp : dangerCp;
    }
  }

  // Persistent Zone Effects (Malevolent Shrine 5x5)
  for (let i = 0; i < engine.zoneEffects.length; i++) {
    const z = engine.zoneEffects[i];
    const sign = z.owner === 'w' ? 1 : -1;
    let bonus = z.type === 'shrine' ? 160 : 20;

    if (gmTactics && z.squares) {
      const enemyKing = z.owner === 'w' ? bKing : wKing;
      for (let j = 0; j < z.squares.length; j++) {
        const sq = squareToCoords(z.squares[j]);
        if (!sq) continue;
        if (
          enemyKing &&
          Math.abs(sq.r - enemyKing.r) <= 1 &&
          Math.abs(sq.c - enemyKing.c) <= 1
        ) {
          bonus += 55; // Shrine cuts enemy King escape routes
        }
        const occupant = board[sq.r][sq.c];
        if (occupant && occupant.color !== z.owner && !PIECE_REGISTRY[occupant.type]?.isRoyal) {
          bonus += 45;
        }
      }
    }

    score += sign * bonus;
  }

  // Party Anomaly Mode: specialized tactical awareness for all 3 SCP anomalies
  if (engine.anomalyState) {
    score += evaluateAnomalyTactics(engine, wKing, bKing);
  }

  return score;
}

/**
 * Evaluates tactical threats and opportunities created by the active neutral Anomaly.
 * Positive values favor White, negative values favor Black.
 */
function evaluateAnomalyTactics(engine, wKing, bKing) {
  const st = engine.anomalyState;
  if (!st) return 0;
  const board = engine.board;
  const ar = st.r;
  const ac = st.c;
  if (ar < 0 || ar > 7 || ac < 0 || ac > 7) return 0;

  // Frequency awareness:
  // If frequency === 2 and anomaly JUST acted (movesSinceAct === 0), it sleeps through the
  // next move (only waking after the move after that), giving a 1-move tactical window.
  // When it WILL act on the very next move (movesSinceAct + 1 >= frequency), apply full urgency.
  const freq = st.frequency === 2 ? 2 : 1;
  const willActNextMove = (st.movesSinceAct || 0) + 1 >= freq;
  const urgency = willActNextMove ? 1.0 : 0.38;

  let delta = 0;

  if (st.type === 'anomaly_weight') {
    // 1. Rastreadora de Valor: predict next target & step square
    const cands = [];
    for (const side of ['w', 'b']) {
      const rec = st.lastMoved?.[side];
      if (!rec) continue;
      let found = rec.pieceId ? engine._findPieceById(rec.pieceId, board) : null;
      if (!found) {
        const atSq = board[rec.r]?.[rec.c];
        if (atSq && atSq.color === side) found = { piece: atSq, r: rec.r, c: rec.c };
      }
      if (found) {
        cands.push({
          r: found.r,
          c: found.c,
          value: engine._getAnomalyClassicValue(found.piece.type),
          cheb: Math.max(Math.abs(found.r - ar), Math.abs(found.c - ac)),
          euclSq: (found.r - ar) ** 2 + (found.c - ac) ** 2,
          moveSeq: rec.moveSeq || 0,
        });
      }
    }

    let nextR = ar;
    let nextC = ac;
    if (cands.length > 0) {
      cands.sort((a, b) => {
        if (b.value !== a.value) return b.value - a.value;
        if (a.cheb !== b.cheb) return a.cheb - b.cheb;
        if (a.euclSq !== b.euclSq) return a.euclSq - b.euclSq;
        return b.moveSeq - a.moveSeq;
      });
      const tgt = cands[0];
      nextR = ar + Math.sign(tgt.r - ar);
      nextC = ac + Math.sign(tgt.c - ac);

      // Direct collision threat on the anomaly's next step
      if (nextR >= 0 && nextR <= 7 && nextC >= 0 && nextC <= 7 && (nextR !== ar || nextC !== ac)) {
        const victim = board[nextR][nextC];
        if (victim && victim.color !== 'neutral' && !victim.invulnerable) {
          const isRoyal = Boolean(PIECE_REGISTRY[victim.type]?.isRoyal);
          const pen = isRoyal ? 2000 : Math.max(500, Math.round(getAiValue(victim.type) * 1.15));
          delta += victim.color === 'w' ? -pen : pen;
        }
      }
    }

    // Penalize Kings & heavy pieces lingering close to the predator or castling toward its flank
    for (let r = 0; r < 8; r++) {
      const row = board[r];
      for (let c = 0; c < 8; c++) {
        const p = row[c];
        if (!p || p.color === 'neutral' || p.invulnerable) continue;
        const isRoyal = Boolean(PIECE_REGISTRY[p.type]?.isRoyal);
        const distNow = Math.max(Math.abs(r - ar), Math.abs(c - ac));
        const distNext = Math.max(Math.abs(r - nextR), Math.abs(c - nextC));
        const minDist = Math.min(distNow, distNext);

        if (isRoyal) {
          let pen = 0;
          if (minDist === 1) pen = 1400;
          else if (minDist === 2) pen = 520;
          // Castling / King sitting on same flank as anomaly in opening/middlegame
          if (engine.fullmoveNumber <= 16 && Math.abs(c - ac) <= 1 && Math.abs(r - ar) <= 3) {
            pen += 140;
          }
          if (pen > 0) delta += p.color === 'w' ? -pen : pen;
        } else if (p.type === 'Q' || p.type === 'R') {
          if (minDist === 1) {
            const pen = p.type === 'Q' ? 580 : 420;
            delta += p.color === 'w' ? -pen : pen;
          } else if (engine.fullmoveNumber <= 10 && p.type === 'Q' && distNow <= 2) {
            delta += p.color === 'w' ? -240 : 240;
          }
        }
      }
    }
  } else if (st.type === 'anomaly_sight') {
    // 2. Monstruo Tímido (SCP-096): unlimited chain with uniform random selection among ALL observing pieces
    const observers = [];
    for (let r = 0; r < 8; r++) {
      const row = board[r];
      for (let c = 0; c < 8; c++) {
        const p = row[c];
        if (!p || p.color === 'neutral' || p.invulnerable) continue;
        if (engine.isPieceAttackingSquare(r, c, ar, ac, board, engine.tileEffects)) {
          observers.push({ r, c, p });
        }
      }
    }

    if (observers.length > 0) {
      // Expected risk per observer under uniform probability (1 / N), plus chain-cascade danger
      // since SCP-096 continues jumping without any cap as long as any piece observes its new square.
      const prob = 1 / observers.length;
      for (let i = 0; i < observers.length; i++) {
        const { r: or, c: oc, p } = observers[i];
        const isRoyal = Boolean(PIECE_REGISTRY[p.type]?.isRoyal);
        const basePen = isRoyal ? 2600 : Math.max(500, Math.round(getAiValue(p.type) * 1.15));
        const pen = Math.round(basePen * (isRoyal ? Math.max(0.65, prob) : prob));
        delta += p.color === 'w' ? -pen : pen;

        // Secondary cascade risk: if a piece defends/observes the victim square, SCP-096 can chain into it too
        if (wKing && engine.isPieceAttackingSquare(wKing.r, wKing.c, or, oc, board, engine.tileEffects)) {
          delta -= Math.round(900 * prob);
        }
        if (bKing && engine.isPieceAttackingSquare(bKing.r, bKing.c, or, oc, board, engine.tileEffects)) {
          delta += Math.round(900 * prob);
        }
      }
    }
  } else if (st.type === 'anomaly_fracture') {
    // 3. Entidad de Fisura: probabilistic 3x3 risk across all valid next anomaly squares
    const emptyAdj = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = ar + dr;
        const nc = ac + dc;
        if (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7 && !board[nr][nc]) {
          emptyAdj.push({ r: nr, c: nc });
        }
      }
    }
    let nextSquares;
    if (emptyAdj.length === 0) {
      nextSquares = [{ r: ar, c: ac }];
    } else {
      const nonPrev = emptyAdj.filter((sq) => sq.r !== st.prevR || sq.c !== st.prevC);
      nextSquares = nonPrev.length > 0 ? nonPrev : emptyAdj;
    }

    const totalOutcomes = nextSquares.length;
    for (let r = 0; r < 8; r++) {
      const row = board[r];
      for (let c = 0; c < 8; c++) {
        const p = row[c];
        if (!p || p.color === 'neutral' || p.invulnerable) continue;
        const frac = Number(p.state?.fractureStacks) || 0;
        const isRoyal = Boolean(PIECE_REGISTRY[p.type]?.isRoyal);

        // Count how many next anomaly positions place this piece in its 3x3 aura
        let hits = 0;
        for (let k = 0; k < totalOutcomes; k++) {
          const nr = nextSquares[k].r;
          const nc = nextSquares[k].c;
          if (Math.abs(r - nr) <= 1 && Math.abs(c - nc) <= 1 && (r !== nr || c !== nc)) {
            hits++;
          }
        }
        const risk = hits / totalOutcomes;

        if (frac >= 1 && risk > 0) {
          // Cracked piece in lethal fracture zone -> evacuate urgently!
          const lethalPen = isRoyal
            ? Math.round(2000 * risk)
            : Math.round(Math.max(450, getAiValue(p.type) * 0.95) * risk);
          delta += p.color === 'w' ? -lethalPen : lethalPen;
        } else if (frac === 0 && risk > 0) {
          if (isRoyal) {
            delta += p.color === 'w' ? -Math.round(320 * risk) : Math.round(320 * risk);
          } else if (p.type === 'Q' || p.type === 'R') {
            delta += p.color === 'w' ? -Math.round(110 * risk) : Math.round(110 * risk);
          } else if (p.type === 'P') {
            // Healthy pawns can safely act as a physical buffer blocking the anomaly away from own King
            const ownKing = p.color === 'w' ? wKing : bKing;
            if (ownKing) {
              const pawnToAnom = Math.max(Math.abs(r - ar), Math.abs(c - ac));
              const kingToAnom = Math.max(Math.abs(ownKing.r - ar), Math.abs(ownKing.c - ac));
              if (pawnToAnom === 1 && kingToAnom >= 2) {
                delta += p.color === 'w' ? 25 : -25;
              }
            }
          }
        }
      }
    }
  }

  return Math.round(delta * urgency);
}

/* ==========================================================================
   Smart AoE Impact Analysis & Candidate Action Generation
   ========================================================================== */

function analyzeAreaImpact(engine, squares, casterColor, affectAllies = false) {
  let kills = 0;
  let shieldBreaks = 0;
  let valueGainCp = 0;
  let kingEscapesBlocked = 0;
  const enemyKing = engine.findKing(oppositeColor(casterColor), engine.board);

  for (let i = 0; i < squares.length; i++) {
    const sq = squares[i];
    if (
      enemyKing &&
      Math.abs(sq.r - enemyKing.r) <= 1 &&
      Math.abs(sq.c - enemyKing.c) <= 1 &&
      !(sq.r === enemyKing.r && sq.c === enemyKing.c)
    ) {
      kingEscapesBlocked++;
    }

    const victim = engine.board[sq.r][sq.c];
    if (!victim || PIECE_REGISTRY[victim.type]?.isRoyal) continue;

    if (victim.color === casterColor) {
      if (!affectAllies) continue;
      // Friendly fire penalty (protects Sukuna and allies from self-destruction)
      if (engine.hasActiveShield(victim)) {
        valueGainCp -= 380;
      } else {
        valueGainCp -= getAiValue(victim.type) + (victim.type === 'S' ? 400 : 40);
      }
      continue;
    }

    if (engine.hasActiveShield(victim)) {
      shieldBreaks++;
      // Extra bonus if another friendly piece can follow up on the broken shield!
      const followedUp = engine.isSquareAttacked(sq.r, sq.c, casterColor, engine.board);
      valueGainCp += followedUp ? 520 : 360;
    } else {
      kills++;
      valueGainCp += getAiValue(victim.type);
    }
  }

  return { kills, shieldBreaks, valueGainCp, kingEscapesBlocked, totalHits: kills + shieldBreaks };
}

function getActionKey(action) {
  if (action.kind === 'move') {
    const m = action.move;
    return `m:${m.fromR}${m.fromC}${m.toR}${m.toC}${m.promotion || ''}`;
  }
  if (action.kind === 'gojoCombo') {
    const m = action.move;
    return `g:${m.fromR}${m.fromC}${m.toR}${m.toC}:${action.techId}:${action.hoverR}${action.hoverC}`;
  }
  if (action.kind === 'gojoDirectRed') {
    const t = action.target || {};
    return `gr:${action.pieceR}${action.pieceC}:${t.dr ?? 0},${t.dc ?? 0}`;
  }
  if (action.kind === 'necroSummon') {
    return `ns:${action.pieceR}${action.pieceC}:${action.soulUid}:${action.targetR}${action.targetC}`;
  }
  if (action.kind === 'necroRevive') {
    return `nr:${action.pieceR}${action.pieceC}:${action.fallenUid}:${action.targetR}${action.targetC}`;
  }
  if (action.kind === 'necroDarkSphere') {
    const t = action.target || {};
    return `nd:${action.pieceR}${action.pieceC}:${t.dr ?? 0},${t.dc ?? 0}`;
  }
  if (action.kind === 'necroLaunch') {
    return `nl:${action.zombieR}${action.zombieC}:${action.dir?.dr ?? 0},${action.dir?.dc ?? 0}`;
  }
  if (action.kind === 'necroMagicShield') {
    return `nm:${action.pieceR}${action.pieceC}`;
  }
  if (action.kind === 'sovAscension') {
    return `sa:${action.pieceR}${action.pieceC}:${action.targetR}${action.targetC}`;
  }
  if (action.kind === 'sovGlory') {
    return `sg:${action.pieceR}${action.pieceC}`;
  }
  if (action.kind === 'sovSelfAegis') {
    return `ssa:${action.pieceR}${action.pieceC}`;
  }
  if (action.kind === 'sovAegisCombo') {
    const m = action.move;
    return `sae:${m.fromR}${m.fromC}${m.toR}${m.toC}:${action.targetR}${action.targetC}`;
  }
  if (action.kind === 'sovAssaultCombo') {
    const m = action.move;
    return `sas:${m.fromR}${m.fromC}${m.toR}${m.toC}:${action.uFromR}${action.uFromC}${action.uToR}${action.uToC}`;
  }
  if (action.kind === 'sovDirectAssault') {
    return `sda:${action.pieceR}${action.pieceC}:${action.uFromR}${action.uFromC}${action.uToR}${action.uToC}`;
  }
  const t = action.target || {};
  return `s:${action.pieceR}${action.pieceC}:${action.abilityId}:${t.dr ?? t.r ?? 0},${t.dc ?? t.c ?? 0}`;
}

function generateSmartSovereignActions(engine, inCheck) {
  const color = engine.turn;
  const enemy = oppositeColor(color);
  const board = engine.board;
  const actions = [];

  if (inCheck) {
    // Check-escape via Orden de Asalto (10 PTS): command an Exalted ally to capture checker or block check
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p.color !== color || p.type !== 'V') continue;
        const pts = Number(p.state?.authority) || 0;
        if (pts < SOVEREIGN_ABILITIES.assaultOrder.cost) continue;
        const units = engine.getSovereignAssaultUnits(r, c, color, board);
        for (let i = 0; i < units.length; i++) {
          const u = units[i];
          for (let j = 0; j < u.moves.length; j++) {
            const um = u.moves[j];
            actions.push({
              kind: 'sovDirectAssault',
              pieceR: r,
              pieceC: c,
              uFromR: um.fromR,
              uFromC: um.fromC,
              uToR: um.toR,
              uToC: um.toC,
              uPromo: um.promotion || null,
              orderScore: 3400 + (um.capture ? getAiValue(board[um.toR]?.[um.toC]?.type) : 0),
            });
          }
        }
      }
    }
    return actions;
  }

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.color !== color || p.type !== 'V') continue;
      const pts = Number(p.state?.authority) || 0;

      // 1. Gloria del Imperio (20 PTS): priority when >= 3 allies in 5x5 or shield broken & threatened
      if (pts >= SOVEREIGN_ABILITIES.gloryOfEmpire.cost) {
        const area = ChessEngine.getGloryAreaSquares(r, c);
        let allyCount = 0;
        for (let i = 0; i < area.length; i++) {
          const ap = board[area[i].r][area[i].c];
          if (ap && ap.color === color && !PIECE_REGISTRY[ap.type]?.isRoyal) allyCount++;
        }
        const shieldBrokenThreat =
          engine.specialPiecesHaveShield &&
          engine.getPieceShieldHp(p) === 0 &&
          engine.isSquareAttacked(r, c, enemy, board);
        if (allyCount >= 3 || shieldBrokenThreat) {
          actions.push({
            kind: 'sovGlory',
            pieceR: r,
            pieceC: c,
            orderScore: 3600 + allyCount * 220 + (shieldBrokenThreat ? 900 : 0),
          });
        }
      }

      // 2. Ascensión (5 PTS): prioritize Q->EM, R->CH, or advanced pawns
      if (pts >= SOVEREIGN_ABILITIES.ascension.cost) {
        const targets = engine.getSovereignAscensionTargets(r, c, color, board);
        if (targets.length > 0) {
          targets.sort((a, b) => {
            const pa = board[a.r][a.c];
            const pb = board[b.r][b.c];
            return getAiValue(pb.type) - getAiValue(pa.type);
          });
          const best = targets[0];
          const bp = board[best.r][best.c];
          actions.push({
            kind: 'sovAscension',
            pieceR: r,
            pieceC: c,
            targetR: best.r,
            targetC: best.c,
            orderScore: 2450 + getAiValue(bp.type),
          });
        }
      }

      // 3. Égida Real directa (8 PTS, pre_move): preventive self-shield recharge when broken
      if (
        engine.specialPiecesHaveShield &&
        pts >= SOVEREIGN_ABILITIES.royalAegis.cost &&
        engine.getPieceShieldHp(p) === 0
      ) {
        const threatened = engine.isSquareAttacked(r, c, enemy, board);
        actions.push({
          kind: 'sovSelfAegis',
          pieceR: r,
          pieceC: c,
          orderScore: threatened ? 3650 : 2850,
        });
      }
    }
  }

  return actions;
}

function generateSovereignPostMoveCombos(engine, move) {
  const board = engine.board;
  const sov = board[move.fromR]?.[move.fromC];
  if (!sov || sov.type !== 'V') return [];
  const color = sov.color;
  let pts = Number(sov.state?.authority) || 0;
  if (move.capture) {
    const cap = board[move.toR]?.[move.toC];
    if (cap && !engine.hasActiveShield(cap)) {
      pts = Math.min(20, pts + (PIECE_REGISTRY[cap.type]?.capturePoints || 0));
    }
  }
  const combos = [];

  // 1. Égida Real (8 PTS, post_move): grant shield + Exalted ONLY to highest-value adjacent ally in 3x3
  if (engine.specialPiecesHaveShield && pts >= SOVEREIGN_ABILITIES.royalAegis.cost) {
    let bestAlly = null;
    let bestVal = 250;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const ar = move.toR + dr;
        const ac = move.toC + dc;
        if (ar < 0 || ar >= 8 || ac < 0 || ac >= 8) continue;
        if (ar === move.fromR && ac === move.fromC) continue;
        const ap = board[ar][ac];
        if (!ap || ap.color !== color || PIECE_REGISTRY[ap.type]?.isRoyal) continue;
        const maxHp = Math.max(PIECE_REGISTRY[ap.type]?.shieldMaxHp || 1, ap.state?.shieldMaxHp || 1);
        if (engine.getPieceShieldHp(ap) >= maxHp) continue;
        const val = getAiValue(ap.type);
        if (val > bestVal) {
          bestVal = val;
          bestAlly = { r: ar, c: ac };
        }
      }
    }
    if (bestAlly) {
      combos.push({
        kind: 'sovAegisCombo',
        move,
        targetR: bestAlly.r,
        targetC: bestAlly.c,
        orderScore: 2500 + Math.round(bestVal * 0.4),
      });
    }
  }

  // 2. Orden de Asalto (10 PTS): command an Exalted ally in command range to make a high-value capture
  if (pts >= SOVEREIGN_ABILITIES.assaultOrder.cost) {
    const cmdSquares = ChessEngine.getCommandRangeSquares(move.toR, move.toC);
    let bestAssault = null;
    let bestScore = 150;
    for (let i = 0; i < cmdSquares.length; i++) {
      const sq = cmdSquares[i];
      if (sq.r === move.fromR && sq.c === move.fromC) continue;
      const ap = board[sq.r][sq.c];
      if (!ap || ap.color !== color || !ap.state?.isExalted) continue;
      const uMoves = engine.getLegalMovesForSquare(sq.r, sq.c);
      for (let j = 0; j < uMoves.length; j++) {
        const um = uMoves[j];
        if (!um.capture || (um.toR === move.toR && um.toC === move.toC)) continue;
        const victim = board[um.toR]?.[um.toC];
        if (!victim || victim.color === color) continue;
        const sc = getAiValue(victim.type);
        if (sc > bestScore) {
          bestScore = sc;
          bestAssault = um;
        }
      }
    }
    if (bestAssault) {
      combos.push({
        kind: 'sovAssaultCombo',
        move,
        uFromR: bestAssault.fromR,
        uFromC: bestAssault.fromC,
        uToR: bestAssault.toR,
        uToC: bestAssault.toC,
        uPromo: bestAssault.promotion || null,
        orderScore: 3100 + bestScore,
      });
    }
  }

  return combos;
}

function chooseBestMindControlMove(engine, mcMoves) {
  if (!mcMoves || mcMoves.length === 0) return null;
  const mc = engine.pendingMindControl;
  if (!mc) return mcMoves[0];
  const controller = mc.controllerColor;
  const origKing = engine.findKing(mc.originalColor, engine.board);

  let best = mcMoves[0];
  let bestScore = -Infinity;
  for (let i = 0; i < mcMoves.length; i++) {
    const m = mcMoves[i];
    let sc = 0;
    // Moving stripped enemy piece onto a square attacked by our side = huge tactical gain!
    if (engine.isSquareAttacked(m.toR, m.toC, controller, engine.board)) {
      sc += 350;
    }
    // Pulling enemy piece away from its own King weakens its defense
    if (origKing) {
      const distBefore = Math.max(Math.abs(m.fromR - origKing.r), Math.abs(m.fromC - origKing.c));
      const distAfter = Math.max(Math.abs(m.toR - origKing.r), Math.abs(m.toC - origKing.c));
      sc += (distAfter - distBefore) * 45;
    }
    // Push toward board edges/corners (reduced mobility)
    const edgeDist = Math.min(m.toR, 7 - m.toR, m.toC, 7 - m.toC);
    sc += (3 - edgeDist) * 20;
    if (sc > bestScore) {
      bestScore = sc;
      best = m;
    }
  }
  return best;
}

function selectTopSummonSquares(engine, pieceType, color, summonSquares, magic) {
  const enemy = oppositeColor(color);
  const board = engine.board;
  const enemyKing = engine.findKing(enemy, board);
  const pieceVal = getAiValue(pieceType);
  const scored = [];

  for (let i = 0; i < summonSquares.length; i++) {
    const sq = summonSquares[i];
    const attackedByEnemy = engine.isSquareAttacked(sq.r, sq.c, enemy, board);
    const defendedByAlly = engine.isSquareAttacked(sq.r, sq.c, color, board);

    // Check if summoning here gives direct check to enemy King
    let givesCheck = false;
    if (enemyKing) {
      board[sq.r][sq.c] = { type: pieceType, color, state: {} };
      givesCheck = engine.isPieceAttackingSquare(sq.r, sq.c, enemyKing.r, enemyKing.c, board);
      board[sq.r][sq.c] = null;
    }

    // Discard suicidal squares where a valuable summoned piece dies for free (unless giving check or cheap Launch fodder)
    const isCheapLaunchFodder = pieceVal <= 250 && magic >= NECROMANCER_ABILITIES.launch.cost;
    if (attackedByEnemy && !defendedByAlly && !givesCheck && !isCheapLaunchFodder && pieceVal >= 300) {
      continue;
    }

    let score = 0;
    if (givesCheck) score += 600;
    if (!attackedByEnemy) score += 220;
    else if (defendedByAlly) score += 60;
    else score -= 180;

    // Centralization bonus
    const centerDist = Math.abs(sq.r - 3.5) + Math.abs(sq.c - 3.5);
    score += Math.round((7 - centerDist) * 10);

    scored.push({ sq, score, givesCheck });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3); // Strict Top-3 destination squares
}

function pickTopDistinctCandidates(list, maxCount = 2) {
  const sorted = [...list].sort((a, b) => getAiValue(b.type) - getAiValue(a.type));
  const hasStrong = sorted.some((item) => getAiValue(item.type) >= 300);
  const seen = new Set();
  const out = [];
  for (let i = 0; i < sorted.length && out.length < maxCount; i++) {
    const item = sorted[i];
    if (seen.has(item.type)) continue;
    if (hasStrong && getAiValue(item.type) <= 100) continue; // Skip plain pawns when strong pieces exist
    seen.add(item.type);
    out.push(item);
  }
  return out;
}

function generateSmartNecromancerActions(engine, inCheck, abilitySkill) {
  const color = engine.turn;
  const enemy = oppositeColor(color);
  const board = engine.board;
  const actions = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.color !== color || p.type !== 'M') continue;
      const magic = Number(p.state?.magic) || 0;
      const hp = engine.getPieceShieldHp(p);
      const summonSquares = engine.getLegalNecromancerSummonSquares(r, c, color, board);

      // 1. Magic Shield (10 PTS): preventive shield recharge when broken (0/1 HP)
      if (
        !inCheck &&
        engine.specialPiecesHaveShield &&
        hp < 1 &&
        magic >= NECROMANCER_ABILITIES.magicShield.cost
      ) {
        const threatened = engine.isSquareAttacked(r, c, enemy, board);
        actions.push({
          kind: 'necroMagicShield',
          pieceR: r,
          pieceC: c,
          orderScore: threatened ? 3650 : 2850,
        });
      }

      // 2. Dark Sphere (5 PTS): prioritize shielded enemy Super Pieces (strip shield + Mind Control!)
      if (magic >= NECROMANCER_ABILITIES.darkSphere.cost) {
        const rays = ChessEngine.getAllDarkSphereRays(r, c, board);
        for (let i = 0; i < rays.length; i++) {
          const ray = rays[i];
          const victim = ray.hitPiece;
          if (!victim || victim.color === color) continue;
          const vHp = engine.getPieceShieldHp(victim);
          if (inCheck && !engine._doesDarkSphereResolveCheck(r, c, ray, color, board)) continue;

          const vVal = getAiValue(victim.type);
          const isShieldedSuper = vHp > 0 && PIECE_REGISTRY[victim.type]?.category === 'super';
          const valCp = isShieldedSuper
            ? 1450 + vHp * 220 + Math.round(vVal * 0.25)
            : vHp > 0
              ? 600 + Math.round(vVal * 0.25)
              : vVal;
          if (!inCheck && valCp < 220) continue;

          actions.push({
            kind: 'necroDarkSphere',
            pieceR: r,
            pieceC: c,
            target: ray.dir,
            orderScore: (isShieldedSuper ? 3800 : 2650) + valCp,
          });
        }
      }

      // 3. Soul Vault Summon (Strictly pruned: Top-2 distinct pieces × Top-3 scored 2x1 squares)
      if (!inCheck && summonSquares.length > 0) {
        const affordableVault = (engine.soulVault?.[color] || []).filter((s) => magic >= s.cost);
        const topSouls = pickTopDistinctCandidates(affordableVault, 2);
        for (let si = 0; si < topSouls.length; si++) {
          const soul = topSouls[si];
          const topSquares = selectTopSummonSquares(engine, soul.type, color, summonSquares, magic);
          for (let qi = 0; qi < topSquares.length; qi++) {
            const cand = topSquares[qi];
            actions.push({
              kind: 'necroSummon',
              pieceR: r,
              pieceC: c,
              soulUid: soul.uid,
              targetR: cand.sq.r,
              targetC: cand.sq.c,
              orderScore: 2500 + getAiValue(soul.type) + (cand.givesCheck ? 400 : 0) + cand.score,
            });
          }
        }
      }

      // 4. Revive (10 PTS): Strictly pruned Top-2 distinct fallen pieces × Top-3 scored 2x1 squares
      if (
        !inCheck &&
        magic >= NECROMANCER_ABILITIES.revive.cost &&
        summonSquares.length > 0 &&
        engine.fallenPieces.length > 0
      ) {
        const strongFallen = engine.fallenPieces.filter((f) => getAiValue(f.type) >= 450);
        const topFallen = pickTopDistinctCandidates(strongFallen, 2);
        for (let fi = 0; fi < topFallen.length; fi++) {
          const fallen = topFallen[fi];
          const topSquares = selectTopSummonSquares(engine, fallen.type, color, summonSquares, magic);
          for (let qi = 0; qi < topSquares.length; qi++) {
            const cand = topSquares[qi];
            actions.push({
              kind: 'necroRevive',
              pieceR: r,
              pieceC: c,
              fallenUid: fallen.uid,
              targetR: cand.sq.r,
              targetC: cand.sq.c,
              orderScore: 2550 + getAiValue(fallen.type) + (cand.givesCheck ? 400 : 0) + cand.score,
            });
          }
        }
      }

      // 5. Launch (10 PTS): sacrifice adjacent Zombie for 3x3 blast when net gain is positive
      if (magic >= NECROMANCER_ABILITIES.launch.cost) {
        const adjZombies = engine.getNecromancerAdjacentZombies(r, c, color, board);
        for (let zi = 0; zi < adjZombies.length; zi++) {
          const z = adjZombies[zi];
          const zPiece = board[z.r][z.c];
          const zVal = zPiece ? getAiValue(zPiece.type) : 200;
          const rays = ChessEngine.getAllLaunchRays(z.r, z.c, board);
          for (let ri = 0; ri < rays.length; ri++) {
            const ray = rays[ri];
            const impact = analyzeAreaImpact(engine, ray.area, color, true);
            const netGain = impact.valueGainCp - zVal;
            if (!inCheck && netGain < (abilitySkill === 'low' ? 100 : 280)) continue;
            actions.push({
              kind: 'necroLaunch',
              pieceR: r,
              pieceC: c,
              zombieR: z.r,
              zombieC: z.c,
              dir: ray.dir,
              orderScore: 2600 + netGain + (impact.totalHits >= 2 ? 700 : 0),
            });
          }
        }
      }
    }
  }

  return actions;
}

function generateSmartGojoDirectRedActions(engine, inCheck, abilitySkill) {
  const color = engine.turn;
  const board = engine.board;
  const actions = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.color !== color || p.type !== 'G') continue;
      const energy = Number(p.state?.cursedEnergy) || 0;
      if (energy < GOJO_ABILITIES.red.cost) continue;

      const rays = ChessEngine.getAllGojoRedRays(r, c, board);
      for (let i = 0; i < rays.length; i++) {
        const ray = rays[i];
        const impact = analyzeAreaImpact(engine, ray.area, color);
        if (impact.totalHits === 0) continue;
        if (inCheck && !engine._doesAbilityResolveCheck(board, color, ray.area)) continue;

        if (
          !inCheck &&
          abilitySkill === 'gm' &&
          impact.totalHits === 1 &&
          impact.valueGainCp < 220
        ) {
          continue;
        }

        actions.push({
          kind: 'gojoDirectRed',
          pieceR: r,
          pieceC: c,
          target: ray.dir,
          orderScore:
            2550 +
            impact.valueGainCp +
            (impact.totalHits >= 2 ? 750 : 0) +
            impact.shieldBreaks * 480,
        });
      }
    }
  }

  return actions;
}

function generateSmartSukunaActions(engine, inCheck, abilitySkill) {
  const color = engine.turn;
  const board = engine.board;
  const actions = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.color !== color || p.type !== 'S') continue;
      const fingers = Number(p.state?.fingers) || 0;
      if (fingers < SUKUNA_ABILITIES.dismantle.cost) continue;

      // 1. Dismantle (5 fingers): only directions that hit >= 1 enemy or break a shield
      for (let d = 0; d < COMPASS_DIRS.length; d++) {
        const dir = COMPASS_DIRS[d];
        const area = ChessEngine.getAbilitySquares(r, c, 'dismantle', dir);
        if (area.length === 0) continue;
        const impact = analyzeAreaImpact(engine, area, color);
        if (impact.totalHits === 0) continue;
        if (inCheck && !engine._doesAbilityResolveCheck(board, color, area)) continue;

        // Economy check for GM / High: don't waste 5 fingers on a single undefended pawn unless multi-hit/shield/check-save
        if (
          !inCheck &&
          abilitySkill === 'gm' &&
          impact.totalHits === 1 &&
          impact.valueGainCp < 250
        ) {
          continue;
        }

        actions.push({
          kind: 'sukunaAbility',
          pieceR: r,
          pieceC: c,
          abilityId: 'dismantle',
          target: dir,
          orderScore:
            2400 +
            impact.valueGainCp +
            (impact.totalHits >= 2 ? 700 : 0) +
            impact.shieldBreaks * 450,
        });
      }

      // 2. Fuga (10 fingers): 8 Queen-ray directions, stopping at first piece or edge -> 3x3 blast + 2-turn flames
      if (fingers >= SUKUNA_ABILITIES.fuga.cost) {
        const rays = ChessEngine.getAllFugaRays(r, c, board);
        const fugaCandidates = [];

        for (let i = 0; i < rays.length; i++) {
          const ray = rays[i];
          const impact = analyzeAreaImpact(engine, ray.area, color, true);
          if (impact.totalHits === 0) continue;
          if (
            inCheck &&
            !engine._doesAbilityResolveCheck(board, color, ray.area, { affectAllies: true })
          ) {
            continue;
          }

          // Economy & friendly-fire filter: never cast Fuga for negative net value unless saving King
          if (!inCheck && impact.valueGainCp < (abilitySkill === 'low' ? 100 : 280)) {
            continue;
          }

          fugaCandidates.push({
            kind: 'sukunaAbility',
            pieceR: r,
            pieceC: c,
            abilityId: 'fuga',
            target: ray.dir,
            orderScore:
              2650 +
              impact.valueGainCp +
              (impact.totalHits >= 2 ? 900 : 0) +
              impact.shieldBreaks * 520,
          });
        }

        fugaCandidates.sort((a, b) => b.orderScore - a.orderScore);
        const maxFuga = abilitySkill === 'gm' ? 4 : 2;
        for (let i = 0; i < Math.min(maxFuga, fugaCandidates.length); i++) {
          actions.push(fugaCandidates[i]);
        }
      }

      // 3. Malevolent Shrine (20 fingers): multi-hit, shield-restore when threatened, or King-trap
      if (fingers >= SUKUNA_ABILITIES.shrine.cost) {
        const area = ChessEngine.getAbilitySquares(r, c, 'shrine');
        const impact = analyzeAreaImpact(engine, area, color);
        const shieldBrokenAndThreatened =
          engine.specialPiecesHaveShield &&
          !p.state?.shield &&
          engine.isSquareAttacked(r, c, oppositeColor(color), board);

        if (
          (!inCheck || engine._doesAbilityResolveCheck(board, color, area)) &&
          (impact.totalHits >= 2 ||
            impact.valueGainCp >= 500 ||
            impact.shieldBreaks >= 1 ||
            shieldBrokenAndThreatened ||
            impact.kingEscapesBlocked >= 2 ||
            inCheck)
        ) {
          actions.push({
            kind: 'sukunaAbility',
            pieceR: r,
            pieceC: c,
            abilityId: 'shrine',
            target: { r, c },
            orderScore:
              3200 +
              impact.valueGainCp +
              (shieldBrokenAndThreatened ? 1200 : 0) +
              (impact.totalHits >= 2 ? 1100 : 0) +
              impact.kingEscapesBlocked * 100,
          });
        }
      }
    }
  }

  return actions;
}

function generateGojoOffensiveCombos(engine, move, abilitySkill) {
  const board = engine.board;
  const gojo = board[move.fromR]?.[move.fromC];
  if (!gojo || gojo.type !== 'G' || !move.capture) return [];

  const captured = move.isEnPassant
    ? board[move.fromR]?.[move.toC]
    : board[move.toR]?.[move.toC];
  if (!captured) return [];

  const curEnergy = Number(gojo.state?.cursedEnergy) || 0;
  const maxCap = Number(gojo.state?.maxCursedEnergy) || 20;
  const postEnergy = Math.min(maxCap, curEnergy + getEnergyReward(captured.type));
  const hasShield = Boolean(gojo.state?.shield);
  const combos = [];

  // 1. Defensive RCT Heal if shield is broken & Gojo would be threatened on landing square
  if (
    engine.specialPiecesHaveShield &&
    !hasShield &&
    postEnergy >= GOJO_ABILITIES.rct.cost
  ) {
    const threatened = engine.isSquareAttacked(
      move.toR,
      move.toC,
      oppositeColor(gojo.color),
      board
    );
    if (threatened || abilitySkill === 'gm') {
      combos.push({
        kind: 'gojoCombo',
        move,
        techId: 'rct',
        hoverR: move.toR,
        hoverC: move.toC,
        orderScore: threatened ? 3400 : 2100,
      });
    }
  }

  // 2. Offensive Post-Capture AoE follow-ups: Blue (3x3, 10 PTS) & Purple (5x5, 20 PTS)
  // Evaluate all King-adjacent centers (up to 9 squares around Gojo's landing square)
  const techList = [];
  if (postEnergy >= GOJO_ABILITIES.purple.cost) techList.push('purple');
  if (postEnergy >= GOJO_ABILITIES.blue.cost) techList.push('blue');

  const candidateCenters = ChessEngine.getGojoAdjacentCenters(move.toR, move.toC);

  for (const techId of techList) {
    const def = GOJO_ABILITIES[techId];
    let bestCenter = null;
    let bestImpact = null;

    for (let i = 0; i < candidateCenters.length; i++) {
      const center = candidateCenters[i];
      const area = ChessEngine.getGojoAreaSquares(move.toR, move.toC, def.size, center.r, center.c);
      const filteredArea = area.filter((sq) => !(sq.r === move.toR && sq.c === move.toC));
      const impact = analyzeAreaImpact(engine, filteredArea, gojo.color);
      if (impact.totalHits === 0) continue;

      const minThreshold =
        abilitySkill === 'low' ? 100 : def.cost >= 20 ? 500 : 300;
      if (
        impact.valueGainCp < minThreshold &&
        impact.totalHits < 2 &&
        impact.shieldBreaks === 0
      ) {
        continue;
      }

      if (!bestImpact || impact.valueGainCp > bestImpact.valueGainCp) {
        bestImpact = impact;
        bestCenter = center;
      }
    }

    if (bestCenter && bestImpact) {
      combos.push({
        kind: 'gojoCombo',
        move,
        techId,
        hoverR: bestCenter.r,
        hoverC: bestCenter.c,
        orderScore:
          2900 +
          bestImpact.valueGainCp +
          (bestImpact.totalHits >= 2 ? 900 : 0) +
          bestImpact.shieldBreaks * 550,
      });
    }
  }

  return combos;
}

function scoreMoveOrdering(engine, move) {
  let s = 0;
  if (move.capture) {
    const attacker = engine.board[move.fromR][move.fromC];
    const victim = move.isEnPassant
      ? engine.board[move.fromR][move.toC]
      : engine.board[move.toR][move.toC];
    const vVal = victim ? getAiValue(victim.type) : 100;
    const aVal = attacker ? Math.round(getAiValue(attacker.type) / 10) : 10;
    s += 1200 + vVal - aVal;
    if (engine.alliedCapturesGrantPoints && victim) {
      s += 60; // Captures also charge all live allied Super Pieces
    }
    if (victim && engine.hasActiveShield(victim)) {
      if (attacker && PIECE_REGISTRY[attacker.type]?.isRoyal) {
        s += 950 + vVal; // Kings ignore shields completely and destroy shielded targets directly!
      } else {
        s += 250; // Breaking a shield can be tactically valuable
      }
    }
  }
  if (move.promotion) {
    s += 900 + Math.round(getAiValue(move.promotion) * 0.6);
  }
  if (move.isCastle) {
    s += 140;
  }
  // Prioritize safe retreat of a threatened shielded piece to preserve its shield
  const mover = engine.board[move.fromR]?.[move.fromC];
  if (mover && engine.getPieceShieldHp(mover) > 0) {
    const enemy = oppositeColor(mover.color);
    if (
      engine.isSquareAttacked(move.fromR, move.fromC, enemy, engine.board) &&
      !engine.isSquareAttacked(move.toR, move.toC, enemy, engine.board)
    ) {
      s += 420;
    }
  }
  return s;
}

function collectSearchActions(engine, ttBestKey, abilitySkill, includeAbilities = true) {
  const legalMoves = engine.getAllLegalMoves(engine.turn);
  const inCheck = engine.isKingInCheck(engine.turn);
  const actions = [];

  for (let i = 0; i < legalMoves.length; i++) {
    const move = legalMoves[i];
    if (move.requiresSavingAoE && move.savingCombo) {
      actions.push({
        kind: 'gojoCombo',
        move,
        techId: move.savingCombo.techId,
        hoverR: move.savingCombo.hoverR,
        hoverC: move.savingCombo.hoverC,
        orderScore: 4500,
      });
    } else {
      actions.push({
        kind: 'move',
        move,
        orderScore: scoreMoveOrdering(engine, move),
      });

      // Generate smart offensive Gojo Capture+AoE/RCT combos & Sovereign Post-Move combos
      if (includeAbilities) {
        const piece = engine.board[move.fromR]?.[move.fromC];
        if (move.capture && piece?.type === 'G') {
          const combos = generateGojoOffensiveCombos(engine, move, abilitySkill);
          for (let j = 0; j < combos.length; j++) actions.push(combos[j]);
        } else if (piece?.type === 'V') {
          const combos = generateSovereignPostMoveCombos(engine, move);
          for (let j = 0; j < combos.length; j++) actions.push(combos[j]);
        }
      }
    }
  }

  // Generate smart direct abilities (Sukuna + Gojo Direct Red; always when in check, or offensively)
  if (includeAbilities || inCheck) {
    const sukunaActions = generateSmartSukunaActions(engine, inCheck, abilitySkill);
    for (let i = 0; i < sukunaActions.length; i++) actions.push(sukunaActions[i]);
    const gojoRedActions = generateSmartGojoDirectRedActions(engine, inCheck, abilitySkill);
    for (let i = 0; i < gojoRedActions.length; i++) actions.push(gojoRedActions[i]);
    const necroActions = generateSmartNecromancerActions(engine, inCheck, abilitySkill);
    for (let i = 0; i < necroActions.length; i++) actions.push(necroActions[i]);
    const sovActions = generateSmartSovereignActions(engine, inCheck);
    for (let i = 0; i < sovActions.length; i++) actions.push(sovActions[i]);
  }

  // Boost Transposition Table best move to top for optimal Alpha-Beta cutoff
  if (ttBestKey) {
    for (let i = 0; i < actions.length; i++) {
      if (getActionKey(actions[i]) === ttBestKey) {
        actions[i].orderScore = 100000;
        break;
      }
    }
  }

  actions.sort((a, b) => b.orderScore - a.orderScore);
  return actions;
}

/* ==========================================================================
   Fast Action Execution & Undo
   ========================================================================== */

function applySearchAction(engine, action) {
  if (action.kind === 'gojoCombo') {
    const m = action.move;
    const res1 = engine.makeMove(m.fromR, m.fromC, m.toR, m.toC, m.promotion || null, {
      skipPostCapture: false,
      fastSearch: true,
      prevalidatedMove: m,
    });
    if (!res1) return 0;
    const res2 = engine.castGojoTechnique(action.techId, action.hoverR, action.hoverC);
    if (!res2 || !res2.ok) {
      engine.undo();
      return 0;
    }
    return 2;
  }

  if (action.kind === 'sovAscension') {
    const res = engine.castSovereignAscension(action.pieceR, action.pieceC, action.targetR, action.targetC);
    return res && res.ok ? 1 : 0;
  }
  if (action.kind === 'sovGlory') {
    const res = engine.castSovereignGloryOfEmpire(action.pieceR, action.pieceC);
    return res && res.ok ? 1 : 0;
  }
  if (action.kind === 'sovSelfAegis') {
    const res = engine.castSovereignRoyalAegis(action.pieceR, action.pieceC, action.pieceR, action.pieceC);
    return res && res.ok ? 1 : 0;
  }
  if (action.kind === 'sovAegisCombo') {
    const m = action.move;
    const res1 = engine.makeMove(m.fromR, m.fromC, m.toR, m.toC, m.promotion || null, {
      skipPostCapture: false,
      fastSearch: true,
      prevalidatedMove: m,
    });
    if (!res1 || !res1.awaitingSovereignPostMove) {
      if (res1) engine.undo();
      return 0;
    }
    const res2 = engine.castSovereignRoyalAegis(m.toR, m.toC, action.targetR, action.targetC);
    if (!res2 || !res2.ok) {
      engine.undo();
      return 0;
    }
    return 2;
  }
  if (action.kind === 'sovDirectAssault') {
    if (!engine.activateSovereignCheckAssault(action.pieceR, action.pieceC)) return 0;
    const res = engine.executeSovereignAssaultOrder(
      action.uFromR,
      action.uFromC,
      action.uToR,
      action.uToC,
      action.uPromo || null
    );
    if (!res) {
      engine.pendingSovereignPostMove = null;
      return 0;
    }
    return 1;
  }
  if (action.kind === 'sovAssaultCombo') {
    const m = action.move;
    const res1 = engine.makeMove(m.fromR, m.fromC, m.toR, m.toC, m.promotion || null, {
      skipPostCapture: false,
      fastSearch: true,
      prevalidatedMove: m,
    });
    if (!res1 || !res1.awaitingSovereignPostMove) {
      if (res1) engine.undo();
      return 0;
    }
    const res2 = engine.executeSovereignAssaultOrder(
      action.uFromR,
      action.uFromC,
      action.uToR,
      action.uToC,
      action.uPromo || null
    );
    if (!res2) {
      engine.undo();
      return 0;
    }
    return 2;
  }
  if (action.kind === 'necroSummon') {
    const res = engine.castNecromancerSummon(
      action.pieceR,
      action.pieceC,
      action.soulUid,
      action.targetR,
      action.targetC
    );
    return res && res.ok ? 1 : 0;
  }
  if (action.kind === 'necroRevive') {
    const res = engine.castNecromancerRevive(
      action.pieceR,
      action.pieceC,
      action.fallenUid,
      action.targetR,
      action.targetC
    );
    return res && res.ok ? 1 : 0;
  }
  if (action.kind === 'necroMagicShield') {
    const res = engine.castNecromancerMagicShield(action.pieceR, action.pieceC);
    return res && res.ok ? 1 : 0;
  }
  if (action.kind === 'necroDarkSphere') {
    const res = engine.castNecromancerDarkSphere(action.pieceR, action.pieceC, action.target);
    if (!res || !res.ok) return 0;
    if (res.awaitingMindControl) {
      const mcMoves = engine.getMindControlLegalMoves();
      const chosenMc = chooseBestMindControlMove(engine, mcMoves);
      if (chosenMc) {
        engine.executeMindControlMove(
          chosenMc.fromR,
          chosenMc.fromC,
          chosenMc.toR,
          chosenMc.toC,
          chosenMc.promotion || null
        );
        return 2;
      }
      engine.finishMindControlTurn();
      return 2;
    }
    return 1;
  }
  if (action.kind === 'necroLaunch') {
    const res = engine.castNecromancerLaunch(
      action.pieceR,
      action.pieceC,
      action.zombieR,
      action.zombieC,
      action.dir
    );
    return res && res.ok ? 1 : 0;
  }
  if (action.kind === 'gojoDirectRed') {
    const res = engine.castGojoDirectRed(action.pieceR, action.pieceC, action.target);
    return res && res.ok ? 1 : 0;
  }

  if (action.kind === 'sukunaAbility') {
    const res = engine.castAbility(action.pieceR, action.pieceC, action.abilityId, action.target);
    return res && res.ok ? 1 : 0;
  }

  const m = action.move;
  const res = engine.makeMove(m.fromR, m.fromC, m.toR, m.toC, m.promotion || null, {
    skipPostCapture: true,
    fastSearch: true,
    prevalidatedMove: m,
  });
  return res ? 1 : 0;
}

function undoSearchAction(engine, undoCount) {
  for (let i = 0; i < undoCount; i++) {
    engine.undo();
  }
}

/* ==========================================================================
   Quiescence Search & Alpha-Beta with Iterative Deepening
   ========================================================================== */

function quiescence(engine, qDepth, alpha, beta, maximizingWhite, ctx) {
  ctx.nodes++;
  if ((ctx.nodes & 511) === 0 && performance.now() >= ctx.deadline) {
    ctx.aborted = true;
    return 0;
  }

  const standPat = evaluateState(engine, ctx.usePst, ctx.gmTactics);
  if (qDepth <= 0 || engine.status !== 'playing') {
    return standPat;
  }

  if (maximizingWhite) {
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
  } else {
    if (standPat <= alpha) return alpha;
    if (standPat < beta) beta = standPat;
  }

  const tacticalMoves = engine
    .getAllLegalMoves(engine.turn)
    .filter((m) => (m.capture || m.promotion) && !m.requiresSavingAoE);
  if (tacticalMoves.length === 0) return standPat;

  tacticalMoves.sort((a, b) => scoreMoveOrdering(engine, b) - scoreMoveOrdering(engine, a));

  if (maximizingWhite) {
    let best = standPat;
    for (let i = 0; i < tacticalMoves.length; i++) {
      const m = tacticalMoves[i];
      const res = engine.makeMove(m.fromR, m.fromC, m.toR, m.toC, m.promotion || null, {
        skipPostCapture: true,
        fastSearch: true,
        prevalidatedMove: m,
      });
      if (!res) continue;
      const val = quiescence(engine, qDepth - 1, alpha, beta, false, ctx);
      engine.undo();
      if (ctx.aborted) return 0;
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = standPat;
    for (let i = 0; i < tacticalMoves.length; i++) {
      const m = tacticalMoves[i];
      const res = engine.makeMove(m.fromR, m.fromC, m.toR, m.toC, m.promotion || null, {
        skipPostCapture: true,
        fastSearch: true,
        prevalidatedMove: m,
      });
      if (!res) continue;
      const val = quiescence(engine, qDepth - 1, alpha, beta, true, ctx);
      engine.undo();
      if (ctx.aborted) return 0;
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    return best;
  }
}

function alphaBeta(engine, depth, alpha, beta, maximizingWhite, ctx) {
  ctx.nodes++;
  if ((ctx.nodes & 511) === 0 && performance.now() >= ctx.deadline) {
    ctx.aborted = true;
    return 0;
  }

  if (engine.status !== 'playing') {
    if (engine.status === 'draw' || engine.status === 'stalemate') {
      // Contempt anti-draw: if the root side is ahead (> +150 cp), strongly penalize draws (-300 cp)
      const rootAdv = ctx.rootColor === 'w' ? ctx.rootEvalWhite : -ctx.rootEvalWhite;
      if (rootAdv > 150) {
        return ctx.rootColor === 'w' ? -300 : 300;
      }
      return 0;
    }
    const evalCp = evaluateState(engine, ctx.usePst, ctx.gmTactics);
    if (evalCp > 90000) return evalCp + depth * 10;
    if (evalCp < -90000) return evalCp - depth * 10;
    return evalCp;
  }

  // Contempt penalty on 2-fold repetition when winning (> +150 cp) so AI plays to win instead of repeating
  const posKey = engine.getPositionKey();
  if ((engine.positionCounts[posKey] || 0) >= 2) {
    const rootAdv = ctx.rootColor === 'w' ? ctx.rootEvalWhite : -ctx.rootEvalWhite;
    if (rootAdv > 150) {
      return ctx.rootColor === 'w' ? -300 : 300;
    }
  }

  if (depth <= 0) {
    if (ctx.useQuiescence) {
      return quiescence(engine, 2, alpha, beta, maximizingWhite, ctx);
    }
    return evaluateState(engine, ctx.usePst, ctx.gmTactics);
  }

  const origAlpha = alpha;
  const origBeta = beta;
  const hash = computePositionHash(engine);
  const ttEntry = transpositionTable.get(hash);
  if (ttEntry && ttEntry.depth >= depth) {
    if (ttEntry.flag === TT_EXACT) return ttEntry.score;
    if (ttEntry.flag === TT_LOWER && ttEntry.score > alpha) alpha = ttEntry.score;
    else if (ttEntry.flag === TT_UPPER && ttEntry.score < beta) beta = ttEntry.score;
    if (alpha >= beta) return ttEntry.score;
  }

  // Only expand full offensive abilities on upper plies to keep branching factor crisp
  const includeAbilities = depth >= 2 || ctx.abilitySkill === 'gm';
  const actions = collectSearchActions(
    engine,
    ttEntry?.bestKey || null,
    ctx.abilitySkill,
    includeAbilities
  );
  if (actions.length === 0) {
    return evaluateState(engine, ctx.usePst, ctx.gmTactics);
  }

  let bestKey = null;
  if (maximizingWhite) {
    let best = -Infinity;
    for (let i = 0; i < actions.length; i++) {
      const action = actions[i];
      const steps = applySearchAction(engine, action);
      if (steps === 0) continue;
      const val = alphaBeta(engine, depth - 1, alpha, beta, false, ctx);
      undoSearchAction(engine, steps);
      if (ctx.aborted) return 0;
      if (val > best) {
        best = val;
        bestKey = getActionKey(action);
      }
      if (best > alpha) alpha = best;
      if (beta <= alpha) break;
    }
    if (best === -Infinity) return evaluateState(engine, ctx.usePst, ctx.gmTactics);
    const flag = best <= origAlpha ? TT_UPPER : best >= origBeta ? TT_LOWER : TT_EXACT;
    ttStore(hash, depth, flag, best, bestKey);
    return best;
  } else {
    let best = Infinity;
    for (let i = 0; i < actions.length; i++) {
      const action = actions[i];
      const steps = applySearchAction(engine, action);
      if (steps === 0) continue;
      const val = alphaBeta(engine, depth - 1, alpha, beta, true, ctx);
      undoSearchAction(engine, steps);
      if (ctx.aborted) return 0;
      if (val < best) {
        best = val;
        bestKey = getActionKey(action);
      }
      if (best < beta) beta = best;
      if (beta <= alpha) break;
    }
    if (best === Infinity) return evaluateState(engine, ctx.usePst, ctx.gmTactics);
    const flag = best <= origAlpha ? TT_UPPER : best >= origBeta ? TT_LOWER : TT_EXACT;
    ttStore(hash, depth, flag, best, bestKey);
    return best;
  }
}

function serializeActionToBestMove(act) {
  if (!act) return null;
  if (act.kind === 'gojoCombo') {
    return {
      kind: 'gojoCombo',
      fromR: act.move.fromR,
      fromC: act.move.fromC,
      toR: act.move.toR,
      toC: act.move.toC,
      promotion: act.move.promotion || null,
      techId: act.techId,
      hoverR: act.hoverR,
      hoverC: act.hoverC,
    };
  }
  if (act.kind === 'sovAscension') {
    return {
      kind: 'sovAscension',
      pieceR: act.pieceR,
      pieceC: act.pieceC,
      targetR: act.targetR,
      targetC: act.targetC,
    };
  }
  if (act.kind === 'sovGlory') {
    return { kind: 'sovGlory', pieceR: act.pieceR, pieceC: act.pieceC };
  }
  if (act.kind === 'sovSelfAegis') {
    return { kind: 'sovSelfAegis', pieceR: act.pieceR, pieceC: act.pieceC };
  }
  if (act.kind === 'sovAegisCombo') {
    return {
      kind: 'sovAegisCombo',
      fromR: act.move.fromR,
      fromC: act.move.fromC,
      toR: act.move.toR,
      toC: act.move.toC,
      promotion: act.move.promotion || null,
      targetR: act.targetR,
      targetC: act.targetC,
    };
  }
  if (act.kind === 'sovDirectAssault') {
    return {
      kind: 'sovDirectAssault',
      pieceR: act.pieceR,
      pieceC: act.pieceC,
      uFromR: act.uFromR,
      uFromC: act.uFromC,
      uToR: act.uToR,
      uToC: act.uToC,
      uPromo: act.uPromo || null,
    };
  }
  if (act.kind === 'sovAssaultCombo') {
    return {
      kind: 'sovAssaultCombo',
      fromR: act.move.fromR,
      fromC: act.move.fromC,
      toR: act.move.toR,
      toC: act.move.toC,
      promotion: act.move.promotion || null,
      uFromR: act.uFromR,
      uFromC: act.uFromC,
      uToR: act.uToR,
      uToC: act.uToC,
      uPromo: act.uPromo || null,
    };
  }
  if (act.kind === 'necroSummon') {
    return {
      kind: 'necroSummon',
      pieceR: act.pieceR,
      pieceC: act.pieceC,
      soulUid: act.soulUid,
      targetR: act.targetR,
      targetC: act.targetC,
    };
  }
  if (act.kind === 'necroRevive') {
    return {
      kind: 'necroRevive',
      pieceR: act.pieceR,
      pieceC: act.pieceC,
      fallenUid: act.fallenUid,
      targetR: act.targetR,
      targetC: act.targetC,
    };
  }
  if (act.kind === 'necroMagicShield') {
    return { kind: 'necroMagicShield', pieceR: act.pieceR, pieceC: act.pieceC };
  }
  if (act.kind === 'necroDarkSphere') {
    return { kind: 'necroDarkSphere', pieceR: act.pieceR, pieceC: act.pieceC, target: act.target };
  }
  if (act.kind === 'necroLaunch') {
    return {
      kind: 'necroLaunch',
      pieceR: act.pieceR,
      pieceC: act.pieceC,
      zombieR: act.zombieR,
      zombieC: act.zombieC,
      dir: act.dir,
    };
  }
  if (act.kind === 'gojoDirectRed') {
    return {
      kind: 'gojoDirectRed',
      pieceR: act.pieceR,
      pieceC: act.pieceC,
      target: act.target,
    };
  }
  if (act.kind === 'sukunaAbility') {
    return {
      kind: 'sukunaAbility',
      pieceR: act.pieceR,
      pieceC: act.pieceC,
      abilityId: act.abilityId,
      target: act.target,
    };
  }
  return {
    kind: 'move',
    fromR: act.move.fromR,
    fromC: act.move.fromC,
    toR: act.move.toR,
    toC: act.move.toC,
    promotion: act.move.promotion || null,
  };
}

function searchBestMove(engine, profile) {
  const maxDepth = profile.depth || 2;
  const timeLimitMs = profile.timeLimitMs || 300;
  const usePst = profile.usePst !== false;
  const noiseCp = profile.noiseCp || 0;
  const blunderChance = profile.blunderChance || 0;
  const abilitySkill = profile.abilitySkill || 'medium';
  const useQuiescence = Boolean(profile.useQuiescence);
  const gmTactics = abilitySkill === 'gm' || abilitySkill === 'high';

  const rootHash = computePositionHash(engine);
  const rootTt = transpositionTable.get(rootHash);
  const rootActions = collectSearchActions(engine, rootTt?.bestKey || null, abilitySkill, true);
  if (rootActions.length === 0) {
    return { bestMove: null, scoreCp: evaluateState(engine, true, true), mateIn: null, depth: 0 };
  }

  const maximizingWhite = engine.turn === 'w';
  const rootColor = engine.turn;
  const rootEvalWhite = evaluateState(engine, usePst, gmTactics);
  const deadline = performance.now() + timeLimitMs;

  let completedScored = null;
  let completedDepth = 0;
  let bestKeySoFar = rootTt?.bestKey || null;

  // Iterative Deepening: depth = 1 .. maxDepth within time budget
  for (let currentDepth = 1; currentDepth <= maxDepth; currentDepth++) {
    if (currentDepth > 1 && performance.now() >= deadline) break;

    // Re-order root actions putting previous iteration's best move first
    if (bestKeySoFar) {
      rootActions.sort((a, b) => {
        const ka = getActionKey(a) === bestKeySoFar ? 1 : 0;
        const kb = getActionKey(b) === bestKeySoFar ? 1 : 0;
        if (ka !== kb) return kb - ka;
        return b.orderScore - a.orderScore;
      });
    }

    const ctx = {
      deadline: currentDepth === 1 ? Infinity : deadline,
      aborted: false,
      nodes: 0,
      usePst,
      useQuiescence: useQuiescence && currentDepth >= 2,
      rootColor,
      rootEvalWhite,
      abilitySkill,
      gmTactics,
    };

    const scored = [];
    let alpha = -Infinity;
    let beta = Infinity;

    for (let i = 0; i < rootActions.length; i++) {
      const action = rootActions[i];
      const steps = applySearchAction(engine, action);
      if (steps === 0) continue;

      const exactScore = alphaBeta(
        engine,
        currentDepth - 1,
        alpha,
        beta,
        !maximizingWhite,
        ctx
      );
      undoSearchAction(engine, steps);

      if (ctx.aborted) break;

      scored.push({ action, exactScore });
      if (maximizingWhite && exactScore > alpha) alpha = exactScore;
      if (!maximizingWhite && exactScore < beta) beta = exactScore;
    }

    if (!ctx.aborted && scored.length > 0) {
      scored.sort((a, b) =>
        maximizingWhite ? b.exactScore - a.exactScore : a.exactScore - b.exactScore
      );
      completedScored = scored;
      completedDepth = currentDepth;
      bestKeySoFar = getActionKey(scored[0].action);
      ttStore(rootHash, currentDepth, TT_EXACT, scored[0].exactScore, bestKeySoFar);

      // Stop early if forced checkmate found
      if (Math.abs(scored[0].exactScore) > 90000) break;
    } else {
      break;
    }
  }

  if (!completedScored || completedScored.length === 0) {
    return { bestMove: null, scoreCp: evaluateState(engine, true, true), mateIn: null, depth: 0 };
  }

  // Apply controlled inaccuracy for lower-Elo tiers
  const withNoise = completedScored.map((entry) => ({
    ...entry,
    noisyScore: entry.exactScore + (noiseCp > 0 ? (Math.random() * 2 - 1) * noiseCp : 0),
  }));
  withNoise.sort((a, b) =>
    maximizingWhite ? b.noisyScore - a.noisyScore : a.noisyScore - b.noisyScore
  );

  let picked = withNoise[0];
  if (blunderChance > 0 && withNoise.length > 1 && Math.random() < blunderChance) {
    const maxIdx = Math.min(withNoise.length - 1, Math.max(1, Math.floor(withNoise.length * 0.45)));
    const randomIdx = 1 + Math.floor(Math.random() * maxIdx);
    picked = withNoise[randomIdx];
  }

  const topExact = completedScored[0].exactScore;
  const mateIn = Math.abs(topExact) > 90000 ? (topExact > 0 ? 1 : -1) : null;

  return {
    bestMove: serializeActionToBestMove(picked.action),
    scoreCp: topExact,
    mateIn,
    depth: completedDepth,
  };
}

/* ==========================================================================
   Worker Message Handler
   ========================================================================== */

self.onmessage = (event) => {
  const { id, action, stateJson, profile } = event.data || {};
  try {
    const engine = ChessEngine.fromStateJson(stateJson);
    if (!engine) {
      self.postMessage({ id, error: 'Estado inválido para aiWorker.' });
      return;
    }

    if (action === 'bestMove' || action === 'hint') {
      const defaultProfile =
        action === 'hint'
          ? {
              depth: 4,
              timeLimitMs: 800,
              usePst: true,
              noiseCp: 0,
              blunderChance: 0,
              abilitySkill: 'gm',
              useQuiescence: true,
            }
          : {
              depth: 3,
              timeLimitMs: 800,
              usePst: true,
              noiseCp: 0,
              blunderChance: 0,
              abilitySkill: 'high',
              useQuiescence: false,
            };
      const result = searchBestMove(engine, profile || defaultProfile);
      self.postMessage({ id, result });
      return;
    }

    if (action === 'evaluate') {
      const result = searchBestMove(engine, {
        depth: 3,
        timeLimitMs: 350,
        usePst: true,
        noiseCp: 0,
        blunderChance: 0,
        abilitySkill: 'gm',
        useQuiescence: false,
      });
      self.postMessage({
        id,
        result: {
          scoreCp: result.scoreCp,
          mateIn: result.mateIn,
          bestMove: result.bestMove,
          depth: result.depth,
          engineName: 'Minimax-AB',
        },
      });
      return;
    }

    self.postMessage({ id, error: `Acción desconocida: ${action}` });
  } catch (err) {
    self.postMessage({ id, error: err?.message || String(err) });
  }
};
