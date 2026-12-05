/**
 * rpgEngine.js
 * Isolated real-time Action-RPG tactical chess engine driven by deltaTime.
 * Zero dependency on chessEngine.js or botManager.js.
 *
 * Guarantees:
 * - Clamped deltaTime (max 0.1s) to prevent tab-switch / minimize jumps.
 * - Strict square reservation so two enemies never target or land on the same square.
 * - Clamped board bounds (0..7) on all moves & knockback chains.
 * - Input Buffer for responsive cooldown-edge taps.
 * - Combo charges + combo window + 0.12s micro-pause between chained jumps.
 */

import { RPG_PLAYER_BASE, getRpgArenaPreset, getRpgEnemyDef } from './rpgData.js';

const MAX_DT = 0.1;

function inBounds(r, c) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

const KNIGHT_DELTAS = [
  [-2, -1], [-2, 1], [-1, -2], [-1, 2],
  [1, -2], [1, 2], [2, -1], [2, 1],
];

const CAMEL_DELTAS = [
  [-3, -1], [-3, 1], [-1, -3], [-1, 3],
  [1, -3], [1, 3], [3, -1], [3, 1],
];

const KING_DELTAS = [
  [-1, -1], [-1, 0], [-1, 1],
  [0, -1],           [0, 1],
  [1, -1],  [1, 0],  [1, 1],
];

const ORTHO_DIRS = [
  [-1, 0], [1, 0], [0, -1], [0, 1],
];

const DIAG_DIRS = [
  [-1, -1], [-1, 1], [1, -1], [1, 1],
];

export class RpgEngine {
  /**
   * @param {{
   *   arenaId?: string,
   *   playerStats?: Partial<typeof RPG_PLAYER_BASE>,
   *   onEvent?: (evt: { type: string, [key: string]: any }) => void,
   * }} [options]
   */
  constructor(options = {}) {
    this.onEvent = typeof options.onEvent === 'function' ? options.onEvent : () => {};
    this._uidSeq = 1;
    this._fxSeq = 1;
    this.arenaId = options.arenaId || 'arena_all_six';
    this.playerOverrides = options.playerStats ? { ...options.playerStats } : {};

    this.status = 'playing'; // 'playing' | 'paused' | 'victory' | 'defeat'
    this.elapsedSec = 0;
    this.kills = 0;
    this.player = null;
    this.enemies = [];
    this.effects = [];

    this.loadArena(this.arenaId);
  }

  loadArena(arenaId = this.arenaId) {
    const preset = getRpgArenaPreset(arenaId);
    this.arenaId = preset.id;
    this.arenaPreset = preset;
    this.status = 'playing';
    this.elapsedSec = 0;
    this.kills = 0;
    this.effects = [];

    const stats = { ...RPG_PLAYER_BASE, ...this.playerOverrides };
    this.player = {
      pieceType: stats.pieceType,
      name: stats.name,
      r: preset.playerStart.r,
      c: preset.playerStart.c,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      atk: stats.atk,
      knockback: stats.knockback,
      cooldownSec: stats.cooldownSec,
      cooldownTimer: 0,
      comboCharges: stats.comboCharges,
      comboChargesLeft: 0,
      comboWindowSec: stats.comboWindowSec,
      comboWindowTimer: 0,
      comboMicroPauseSec: stats.comboMicroPauseSec,
      microPauseTimer: 0,
      moveDurationSec: stats.moveDurationSec,
      inputBufferWindowSec: stats.inputBufferWindowSec,
      hurtInvulnSec: stats.hurtInvulnSec,
      invulnTimer: 0,
      moveAnim: null, // { fromR, fromC, toR, toC, elapsed, duration, rebound }
      bufferedTarget: null, // { r, c, ttl }
    };

    this.enemies = [];
    const usedSquares = new Set([`${this.player.r},${this.player.c}`]);

    preset.spawns.forEach((sp, idx) => {
      if (!inBounds(sp.r, sp.c)) return;
      const key = `${sp.r},${sp.c}`;
      if (usedSquares.has(key)) return;
      usedSquares.add(key);

      const def = getRpgEnemyDef(sp.id);
      // Stagger initial cadences cleanly so enemies don't all telegraph on frame 1
      const initialDelay = Math.max(0.55, def.cadenceSec * (0.45 + (idx % 4) * 0.16));
      this.enemies.push({
        uid: `e_${this._uidSeq++}`,
        defId: def.id,
        name: def.name,
        pieceType: def.pieceType,
        r: sp.r,
        c: sp.c,
        hp: def.hp,
        maxHp: def.hp,
        atk: def.atk,
        cadenceSec: def.cadenceSec,
        telegraphSec: def.telegraphSec,
        travelSec: def.travelSec, // always 0.20s for standard enemies
        knockbackResist: def.knockbackResist || 0,
        pattern: def.pattern,
        telegraphStyle: def.telegraphStyle,
        griffinStepIndex: 0, // 0 = Knight (2x1), 1 = Camel (3x1)
        state: 'idle', // 'idle' | 'telegraph' | 'moving'
        stateTimer: initialDelay,
        fromR: sp.r,
        fromC: sp.c,
        toR: sp.r,
        toC: sp.c,
        pathSquares: [],
        kbAnim: null, // { fromR, fromC, toR, toC, elapsed, duration }
        hitFlashTimer: 0,
      });
    });

    this.onEvent({ type: 'arenaLoaded', arenaId: preset.id });
  }

  togglePause() {
    if (this.status === 'playing') {
      this.status = 'paused';
    } else if (this.status === 'paused') {
      this.status = 'playing';
    }
    return this.status;
  }

  /* ========================================================================
     Player Input, Cooldown, Combo & Input Buffer
     ======================================================================== */

  getPlayerValidTargets() {
    if (!this.player) return [];
    const baseR = this.player.moveAnim ? this.player.moveAnim.toR : this.player.r;
    const baseC = this.player.moveAnim ? this.player.moveAnim.toC : this.player.c;
    const out = [];
    for (const [dr, dc] of KING_DELTAS) {
      const nr = baseR + dr;
      const nc = baseC + dc;
      if (inBounds(nr, nc)) out.push({ r: nr, c: nc });
    }
    return out;
  }

  isValidPlayerTarget(r, c) {
    if (!this.player || !inBounds(r, c)) return false;
    const dr = Math.abs(r - this.player.r);
    const dc = Math.abs(c - this.player.c);
    return Math.max(dr, dc) === 1;
  }

  canPlayerActNow() {
    const p = this.player;
    if (!p || this.status !== 'playing') return false;
    if (p.moveAnim) return false;
    if (p.microPauseTimer > 0) return false;
    if (p.cooldownTimer <= 0) return true;
    return p.comboChargesLeft > 0 && p.comboWindowTimer > 0;
  }

  /**
   * Called on click or touch of a square.
   * Executes immediately if ready; otherwise stores as a visual Input Buffer
   * if the square is a valid adjacent move and cooldown/micro-pause is nearly ready.
   */
  requestPlayerMove(toR, toC) {
    if (this.status !== 'playing' || !this.player) return false;
    const p = this.player;

    // Allow selecting a target adjacent to either current square or landing square if mid-move
    const refR = p.moveAnim ? p.moveAnim.toR : p.r;
    const refC = p.moveAnim ? p.moveAnim.toC : p.c;
    const dist = Math.max(Math.abs(toR - refR), Math.abs(toC - refC));
    if (!inBounds(toR, toC) || dist !== 1) {
      return false;
    }

    if (this.canPlayerActNow() && this.isValidPlayerTarget(toR, toC)) {
      p.bufferedTarget = null;
      this._startPlayerMove(toR, toC);
      return true;
    }

    // Input Buffer: preselect visually and fire at the exact instant cooldown/micro-pause ends
    p.bufferedTarget = {
      r: toR,
      c: toC,
      ttl: Math.max(p.inputBufferWindowSec, p.cooldownTimer + 0.15),
    };
    this.onEvent({ type: 'inputBuffered', r: toR, c: toC });
    return true;
  }

  _startPlayerMove(toR, toC) {
    const p = this.player;
    const fromR = p.r;
    const fromC = p.c;

    // Combo vs fresh cooldown handling
    if (p.cooldownTimer <= 0) {
      p.cooldownTimer = p.cooldownSec;
      p.comboChargesLeft = Math.max(0, p.comboCharges - 1);
      if (p.comboChargesLeft > 0) {
        p.comboWindowTimer = p.comboWindowSec;
        p.microPauseTimer = p.comboMicroPauseSec;
      } else {
        p.comboWindowTimer = 0;
        p.microPauseTimer = 0;
      }
    } else if (p.comboChargesLeft > 0 && p.comboWindowTimer > 0) {
      p.comboChargesLeft--;
      p.microPauseTimer = p.comboChargesLeft > 0 ? p.comboMicroPauseSec : 0;
      if (p.comboChargesLeft <= 0) {
        p.comboWindowTimer = 0;
      }
    }

    // Emit illuminated origin & destination frames before/during piece displacement
    this._addEffect('move_frame', {
      owner: 'player',
      fromR,
      fromC,
      toR,
      toC,
      duration: 0.34,
    });

    p.moveAnim = {
      fromR,
      fromC,
      toR,
      toC,
      elapsed: 0,
      duration: p.moveDurationSec,
      rebound: false,
    };

    this.onEvent({ type: 'playerMoveStart', fromR, fromC, toR, toC });
  }

  _resolvePlayerArrival(fromR, fromC, toR, toC) {
    const p = this.player;
    const targetEnemy = this._getEnemyAt(toR, toC);

    if (!targetEnemy) {
      p.r = toR;
      p.c = toC;
      return;
    }

    // Apply player ATK damage
    targetEnemy.hp -= p.atk;
    targetEnemy.hitFlashTimer = 0.22;

    this._addEffect('hit_spark', {
      r: toR,
      c: toC,
      duration: 0.28,
    });
    this._addEffect('floating_text', {
      r: toR,
      c: toC,
      text: `-${p.atk}`,
      color: '#fde047',
      duration: 0.65,
    });

    if (targetEnemy.hp <= 0) {
      // Enemy eliminated -> player takes the square
      this.enemies = this.enemies.filter((e) => e.uid !== targetEnemy.uid);
      p.r = toR;
      p.c = toC;
      this.kills++;
      this._addEffect('kill_burst', { r: toR, c: toC, duration: 0.42 });
      this.onEvent({ type: 'enemyKilled', enemy: targetEnemy, r: toR, c: toC });

      if (this.enemies.length === 0) {
        this.status = 'victory';
        this.onEvent({ type: 'victory', elapsedSec: this.elapsedSec, kills: this.kills });
      }
      return;
    }

    // Enemy survived! Never share a square: compute straight-line Knockback
    const effectiveKb = Math.max(0, p.knockback - (targetEnemy.knockbackResist || 0));
    const dr = Math.sign(toR - fromR);
    const dc = Math.sign(toC - fromC);

    let destR = toR;
    let destC = toC;
    for (let step = 1; step <= effectiveKb; step++) {
      const nr = toR + dr * step;
      const nc = toC + dc * step;
      if (!inBounds(nr, nc)) break;
      if (this._isSquareOccupiedByOtherEnemy(nr, nc, targetEnemy.uid)) break;
      if (this._isSquareReservedByOtherEnemy(nr, nc, targetEnemy.uid)) break;
      destR = nr;
      destC = nc;
    }

    if (destR !== toR || destC !== toC) {
      // Enemy pushed back cleanly; cancel its in-progress telegraph/move and give player the square
      targetEnemy.kbAnim = {
        fromR: toR,
        fromC: toC,
        toR: destR,
        toC: destC,
        elapsed: 0,
        duration: 0.16,
      };
      targetEnemy.r = destR;
      targetEnemy.c = destC;
      targetEnemy.state = 'idle';
      targetEnemy.stateTimer = Math.max(0.65, targetEnemy.cadenceSec * 0.5);
      targetEnemy.pathSquares = [];

      p.r = toR;
      p.c = toC;

      this._addEffect('floating_text', {
        r: destR,
        c: destC,
        text: 'KB!',
        color: '#38bdf8',
        duration: 0.55,
      });
      this.onEvent({
        type: 'enemyKnockback',
        enemy: targetEnemy,
        fromR: toR,
        fromC: toC,
        toR: destR,
        toC: destC,
      });
    } else {
      // Enemy resisted knockback (e.g., Superpeón Escudado) or was pinned against edge/piece:
      // Player rebounds back to (fromR, fromC) so two units NEVER overlap!
      p.r = fromR;
      p.c = fromC;
      this._addEffect('floating_text', {
        r: toR,
        c: toC,
        text: effectiveKb === 0 && targetEnemy.knockbackResist > 0 ? '¡Escudo!' : '¡Bloqueado!',
        color: '#fbbf24',
        duration: 0.65,
      });
      this.onEvent({ type: 'playerHitRebound', enemy: targetEnemy, r: toR, c: toC });
    }
  }

  /* ========================================================================
     Real-Time Update Loop (clamped deltaTime <= 0.1s)
     ======================================================================== */

  update(rawDt) {
    if (this.status !== 'playing') return;
    const dt = Math.min(Math.max(Number(rawDt) || 0, 0), MAX_DT);
    if (dt <= 0) return;

    this.elapsedSec += dt;
    const p = this.player;

    // 1. Update player timers
    if (p.cooldownTimer > 0) {
      p.cooldownTimer = Math.max(0, p.cooldownTimer - dt);
      if (p.cooldownTimer === 0) {
        p.comboChargesLeft = 0;
        p.comboWindowTimer = 0;
      }
    }
    if (p.comboWindowTimer > 0) {
      p.comboWindowTimer = Math.max(0, p.comboWindowTimer - dt);
      if (p.comboWindowTimer === 0) {
        p.comboChargesLeft = 0;
      }
    }
    if (p.microPauseTimer > 0) {
      p.microPauseTimer = Math.max(0, p.microPauseTimer - dt);
    }
    if (p.invulnTimer > 0) {
      p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    }

    // 2. Advance player movement interpolation
    if (p.moveAnim) {
      p.moveAnim.elapsed += dt;
      if (p.moveAnim.elapsed >= p.moveAnim.duration) {
        const { fromR, fromC, toR, toC } = p.moveAnim;
        p.moveAnim = null;
        this._resolvePlayerArrival(fromR, fromC, toR, toC);
        if (this.status !== 'playing') return;
      }
    }

    // 3. Fire buffered player input at the exact frame player becomes ready
    if (p.bufferedTarget) {
      p.bufferedTarget.ttl -= dt;
      if (p.bufferedTarget.ttl <= 0) {
        p.bufferedTarget = null;
      } else if (this.canPlayerActNow()) {
        const { r, c } = p.bufferedTarget;
        p.bufferedTarget = null;
        if (this.isValidPlayerTarget(r, c)) {
          this._startPlayerMove(r, c);
        }
      }
    }

    // 4. Update all enemies (idle -> telegraph -> moving [0.20s fixed])
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];

      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
      }
      if (e.kbAnim) {
        e.kbAnim.elapsed += dt;
        if (e.kbAnim.elapsed >= e.kbAnim.duration) {
          e.kbAnim = null;
        }
      }

      e.stateTimer -= dt;

      if (e.state === 'idle') {
        if (e.stateTimer <= 0 && !e.kbAnim) {
          const plan = this._chooseEnemyMove(e);
          if (plan) {
            e.state = 'telegraph';
            e.stateTimer = e.telegraphSec;
            e.fromR = e.r;
            e.fromC = e.c;
            e.toR = plan.toR;
            e.toC = plan.toC;
            e.pathSquares = plan.pathSquares || [];
          } else {
            // Completely boxed in; retry shortly
            e.stateTimer = 0.45;
          }
        }
      } else if (e.state === 'telegraph') {
        if (e.stateTimer <= 0) {
          // Final non-overlap check right before launching
          if (this._isSquareOccupiedByOtherEnemy(e.toR, e.toC, e.uid)) {
            e.state = 'idle';
            e.stateTimer = 0.4;
            e.pathSquares = [];
          } else {
            e.state = 'moving';
            e.stateTimer = e.travelSec; // fixed 0.20s
            this._addEffect('move_frame', {
              owner: 'enemy',
              fromR: e.fromR,
              fromC: e.fromC,
              toR: e.toR,
              toC: e.toC,
              duration: 0.34,
            });
            this.onEvent({ type: 'enemyMoveStart', enemy: e });
          }
        }
      } else if (e.state === 'moving') {
        if (e.stateTimer <= 0) {
          this._resolveEnemyLanding(e);
          if (this.status !== 'playing') return;
        }
      }
    }

    // 5. Tick ephemeral visual effects
    for (let i = this.effects.length - 1; i >= 0; i--) {
      this.effects[i].elapsed += dt;
      if (this.effects[i].elapsed >= this.effects[i].duration) {
        this.effects.splice(i, 1);
      }
    }
  }

  /* ========================================================================
     Enemy AI & Strict Non-Overlap / Bounds Enforcement
     ======================================================================== */

  _getEnemyAt(r, c, excludeUid = null) {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.uid === excludeUid) continue;
      if (e.r === r && e.c === c) return e;
    }
    return null;
  }

  _isSquareOccupiedByOtherEnemy(r, c, excludeUid) {
    return Boolean(this._getEnemyAt(r, c, excludeUid));
  }

  _isSquareReservedByOtherEnemy(r, c, excludeUid) {
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.uid === excludeUid) continue;
      if ((e.state === 'telegraph' || e.state === 'moving') && e.toR === r && e.toC === c) {
        return true;
      }
    }
    return false;
  }

  _isEnemySquareBlocked(r, c, excludeUid) {
    if (!inBounds(r, c)) return true;
    if (this._isSquareOccupiedByOtherEnemy(r, c, excludeUid)) return true;
    if (this._isSquareReservedByOtherEnemy(r, c, excludeUid)) return true;
    return false;
  }

  _chooseEnemyMove(enemy) {
    const pr = this.player.r;
    const pc = this.player.c;
    const candidates = [];

    const addIfFree = (toR, toC, pathSquares = []) => {
      if (this._isEnemySquareBlocked(toR, toC, enemy.uid)) return;
      const dist = Math.hypot(toR - pr, toC - pc);
      const hitsPlayer = toR === pr && toC === pc;
      candidates.push({ toR, toC, pathSquares, dist, hitsPlayer });
    };

    if (enemy.pattern === 'pawn_step') {
      // Forward (toward player's row) or forward-diagonal 1 step
      const dirR = pr === enemy.r ? (enemy.r < 4 ? 1 : -1) : Math.sign(pr - enemy.r);
      for (const dc of [-1, 0, 1]) {
        const nr = enemy.r + dirR;
        const nc = enemy.c + dc;
        addIfFree(nr, nc, [{ r: nr, c: nc }]);
      }
      // Fallback horizontal step if blocked vertically
      if (candidates.length === 0) {
        for (const dc of [-1, 1]) {
          addIfFree(enemy.r, enemy.c + dc, [{ r: enemy.r, c: enemy.c + dc }]);
        }
      }
    } else if (enemy.pattern === 'knight_l') {
      for (const [dr, dc] of KNIGHT_DELTAS) {
        const nr = enemy.r + dr;
        const nc = enemy.c + dc;
        addIfFree(nr, nc, [{ r: nr, c: nc }]);
      }
    } else if (enemy.pattern === 'griffin_alt') {
      const deltas = enemy.griffinStepIndex === 0 ? KNIGHT_DELTAS : CAMEL_DELTAS;
      for (const [dr, dc] of deltas) {
        const nr = enemy.r + dr;
        const nc = enemy.c + dc;
        addIfFree(nr, nc, [{ r: nr, c: nc }]);
      }
    } else if (enemy.pattern === 'king_1') {
      for (const [dr, dc] of KING_DELTAS) {
        const nr = enemy.r + dr;
        const nc = enemy.c + dc;
        addIfFree(nr, nc, [{ r: nr, c: nc }]);
      }
    } else if (enemy.pattern === 'rook_line' || enemy.pattern === 'bishop_diag') {
      const dirs = enemy.pattern === 'rook_line' ? ORTHO_DIRS : DIAG_DIRS;
      for (const [dr, dc] of dirs) {
        const ray = [];
        let nr = enemy.r + dr;
        let nc = enemy.c + dc;
        while (inBounds(nr, nc)) {
          // Sliders cannot pass through another enemy
          if (this._isSquareOccupiedByOtherEnemy(nr, nc, enemy.uid)) break;
          ray.push({ r: nr, c: nc });
          if (!this._isSquareReservedByOtherEnemy(nr, nc, enemy.uid)) {
            addIfFree(nr, nc, ray.slice());
          }
          // Stop ray on player square so it strikes directly rather than overshooting
          if (nr === pr && nc === pc) break;
          nr += dr;
          nc += dc;
        }
      }
    }

    if (candidates.length === 0) return null;

    // Prefer direct hit on player, otherwise closest approach to player
    candidates.sort((a, b) => {
      if (a.hitsPlayer !== b.hitsPlayer) return a.hitsPlayer ? -1 : 1;
      return a.dist - b.dist;
    });

    // Slight natural tie-break jitter among equally close squares
    const best = candidates[0];
    const tied = candidates.filter(
      (c) => c.hitsPlayer === best.hitsPlayer && Math.abs(c.dist - best.dist) < 0.05
    );
    return tied[Math.floor(Math.random() * tied.length)];
  }

  _resolveEnemyLanding(enemy) {
    const destR = enemy.toR;
    const destC = enemy.toC;
    const fromR = enemy.fromR;
    const fromC = enemy.fromC;

    // Advance Grifo Errante alternating pattern (2x1 <-> 3x1)
    if (enemy.pattern === 'griffin_alt') {
      enemy.griffinStepIndex = 1 - enemy.griffinStepIndex;
    }

    // Defensive check: never overlap another enemy
    if (this._isSquareOccupiedByOtherEnemy(destR, destC, enemy.uid)) {
      enemy.state = 'idle';
      enemy.stateTimer = enemy.cadenceSec * 0.5;
      enemy.pathSquares = [];
      return;
    }

    const p = this.player;
    const playerOnDest = !p.moveAnim && p.r === destR && p.c === destC;

    if (playerOnDest) {
      if (p.invulnTimer <= 0) {
        p.hp = Math.max(0, p.hp - enemy.atk);
        p.invulnTimer = p.hurtInvulnSec;
        this._addEffect('hit_spark', { r: destR, c: destC, duration: 0.35 });
        this._addEffect('floating_text', {
          r: destR,
          c: destC,
          text: `-${enemy.atk} HP`,
          color: '#f87171',
          duration: 0.75,
        });
        this.onEvent({ type: 'playerHurt', enemy, r: destR, c: destC, hpLeft: p.hp });

        if (p.hp <= 0) {
          enemy.r = destR;
          enemy.c = destC;
          enemy.state = 'idle';
          enemy.stateTimer = enemy.cadenceSec;
          enemy.pathSquares = [];
          this.status = 'defeat';
          this.onEvent({ type: 'defeat', killer: enemy });
          return;
        }
      }

      // Player survived hit: try to push player 1 square away; if blocked, enemy rebounds to fromR/fromC
      const pushR = destR + Math.sign(destR - fromR);
      const pushC = destC + Math.sign(destC - fromC);
      if (inBounds(pushR, pushC) && !this._getEnemyAt(pushR, pushC, enemy.uid)) {
        p.r = pushR;
        p.c = pushC;
        enemy.r = destR;
        enemy.c = destC;
      } else {
        enemy.r = fromR;
        enemy.c = fromC;
      }
    } else {
      enemy.r = destR;
      enemy.c = destC;
    }

    enemy.state = 'idle';
    enemy.stateTimer = enemy.cadenceSec;
    enemy.pathSquares = [];
  }

  _addEffect(type, payload) {
    this.effects.push({
      id: this._fxSeq++,
      type,
      elapsed: 0,
      duration: payload.duration || 0.35,
      ...payload,
    });
  }
}
