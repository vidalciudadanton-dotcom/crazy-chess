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

import {
  RPG_PLAYER_BASE,
  computeEffectiveSpellStats,
  getEnemyScalingForLevel,
  getRpgArenaPreset,
  getRpgBiomeDef,
  getRpgBossDef,
  getRpgEnemyDef,
  getRpgLevelDef,
  getRpgSpellDef,
} from './rpgData.js';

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
    this.currentLevel = null; // levelDef when playing campaign level, null in Free Arena
    this.biomeId = 'field';
    this.playerOverrides = options.playerStats ? { ...options.playerStats } : {};
    this.equippedSpellIds = Array.isArray(options.equippedSpells)
      ? [0, 1, 2].map((i) => options.equippedSpells[i] || null)
      : [null, null, null];

    this.status = 'playing'; // 'playing' | 'paused' | 'victory' | 'defeat'
    this.elapsedSec = 0;
    this.kills = 0;
    this.player = null;
    this.spellSlots = [null, null, null];
    this.enemies = [];
    this.boss = null;
    this.frozenTiles = new Map(); // "r,c" -> { r, c, ttl }
    this.playerEmberTiles = new Map(); // "r,c" -> { r, c, ttl, tickTimer, dmg } from Erupción Sísmica
    this.iceBlocks = []; // { uid, r, c, hp, maxHp, ttl }
    this.pendingDetonations = []; // { uid, r, c, timer, duration } from Peón Detonador
    this.hazardState = null; // Biome 4/5/6 periodic board hazards
    this.effects = [];

    if (options.levelNumber) {
      this.loadLevel(options.levelNumber);
    } else {
      this.loadArena(this.arenaId);
    }
  }

  loadLevel(levelNumber, playerStatsOverride = null, equippedSpellsOverride = null) {
    const levelDef = getRpgLevelDef(levelNumber);
    this.currentLevel = levelDef;
    this.biomeId = levelDef.biomeId;
    if (Array.isArray(equippedSpellsOverride)) {
      this.equippedSpellIds = [0, 1, 2].map((i) => equippedSpellsOverride[i] || null);
    }
    const statsOverride = playerStatsOverride ? { ...playerStatsOverride } : this.playerOverrides;
    const scaling = getEnemyScalingForLevel(levelDef.level);
    this.enemyScaling = scaling;
    this._setupEncounter({
      playerStart: levelDef.playerStart,
      spawns: levelDef.spawns,
      bossId: levelDef.bossId,
      statsOverride,
      scaling,
    });
    this.onEvent({ type: 'levelLoaded', level: levelDef.level, biomeId: levelDef.biomeId, hasBoss: Boolean(this.boss) });
  }

  loadArena(arenaId = this.arenaId) {
    const preset = getRpgArenaPreset(arenaId);
    this.arenaId = preset.id;
    this.arenaPreset = preset;
    this.currentLevel = null;
    const bDef = preset.bossId ? getRpgBossDef(preset.bossId) : null;
    this.biomeId = bDef ? bDef.biomeId : 'field';
    const scaling = { bossesCleared: 0, hpMultiplier: 1, cadenceMultiplier: 1 };
    this.enemyScaling = scaling;
    this._setupEncounter({
      playerStart: preset.playerStart,
      spawns: preset.spawns,
      bossId: preset.bossId || null,
      statsOverride: { ...(preset.testPlayerStats || {}), ...this.playerOverrides },
      scaling,
    });
    this.onEvent({ type: 'arenaLoaded', arenaId: preset.id, hasBoss: Boolean(this.boss) });
  }

  _setupEncounter({ playerStart, spawns = [], bossId = null, statsOverride = {}, scaling = null }) {
    this.status = 'playing';
    this.elapsedSec = 0;
    this.kills = 0;
    this.effects = [];
    this.frozenTiles = new Map();
    this.playerEmberTiles = new Map();
    this.iceBlocks = [];
    this.pendingDetonations = [];
    this.hazardState = this._createInitialHazardState(this.biomeId);
    this.boss = null;

    const effScaling = scaling || { bossesCleared: 0, hpMultiplier: 1, cadenceMultiplier: 1 };
    const stats = {
      ...RPG_PLAYER_BASE,
      ...statsOverride,
    };
    this.player = {
      pieceType: stats.pieceType,
      name: stats.name,
      r: playerStart.r,
      c: playerStart.c,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      atk: stats.atk,
      knockback: 1,
      cooldownSec: Math.max(0.25, Number(stats.cooldownSec) || RPG_PLAYER_BASE.cooldownSec),
      cooldownTimer: 0,
      comboCharges: stats.comboCharges,
      comboChargesLeft: 0,
      comboWindowSec: stats.comboWindowSec,
      comboWindowTimer: 0,
      comboMicroPauseSec: Math.max(0.05, Number(stats.comboMicroPauseSec) || RPG_PLAYER_BASE.comboMicroPauseSec),
      microPauseTimer: 0,
      moveDurationSec: stats.moveDurationSec,
      inputBufferWindowSec: stats.inputBufferWindowSec,
      hurtInvulnSec: stats.hurtInvulnSec,
      orthoRange: Number(stats.orthoRange) >= 3 ? 3 : Number(stats.orthoRange) >= 2 ? 2 : 1,
      diagRange: Number(stats.diagRange) >= 2 ? 2 : 1,
      camelJump: Boolean(stats.camelJump),
      iceImmune: Boolean(stats.iceImmune),
      magmaImmune: Boolean(stats.magmaImmune),
      relicFrostCombo: Boolean(stats.relicFrostCombo),
      relicMagmaPulse: Boolean(stats.relicMagmaPulse),
      comboFinishCdRefundSec: Math.max(0, Number(stats.comboFinishCdRefundSec) || 0),
      comboFinishSpellCdRefundSec: Math.max(0, Number(stats.comboFinishSpellCdRefundSec) || 0),
      spellRefundsComboCharge: Boolean(stats.spellRefundsComboCharge),
      spellCastsReduceOtherCdSec: Math.max(0, Number(stats.spellCastsReduceOtherCdSec) || 0),
      comboHitsInChain: 0,
      comboRefundApplied: false,
      aegisTimer: 0,
      castPoseTimer: 0,
      castPoseColor: '#38bdf8',
      invulnTimer: 0,
      moveAnim: null,
      bufferedTarget: null,
    };

    // Build 3 Active Spell Slots with live scaled damage & cooldown
    this.spellSlots = [0, 1, 2].map((slotIndex) => {
      const spellId = this.equippedSpellIds[slotIndex];
      const def = spellId ? getRpgSpellDef(spellId) : null;
      if (!def) return null;
      const eff = computeEffectiveSpellStats(def, stats);
      return {
        slotIndex,
        id: def.id,
        def,
        damage: eff.damage,
        atkPct: eff.atkPct,
        cooldownSec: eff.cooldownSec,
        cooldownTimer: 0,
      };
    });

    this.enemies = [];
    const usedSquares = new Set([`${this.player.r},${this.player.c}`]);

    spawns.forEach((sp) => {
      if (!inBounds(sp.r, sp.c)) return;
      const key = `${sp.r},${sp.c}`;
      if (usedSquares.has(key)) return;
      usedSquares.add(key);

      const def = getRpgEnemyDef(sp.id);
      const scaledHp = Math.max(1, Math.round(def.hp * effScaling.hpMultiplier));
      const scaledCadence = Number(Math.max(0.65, def.cadenceSec * effScaling.cadenceMultiplier).toFixed(3));
      // Randomized initial desynchronization between 0.3s and 100% of effective attack cadence
      const initialDelay = 0.3 + Math.random() * Math.max(0.2, scaledCadence - 0.3);

      this.enemies.push({
        uid: `e_${this._uidSeq++}`,
        defId: def.id,
        name: def.name,
        pieceType: def.pieceType,
        r: sp.r,
        c: sp.c,
        hp: scaledHp,
        maxHp: scaledHp,
        atk: def.atk,
        cadenceSec: scaledCadence,
        telegraphSec: def.telegraphSec,
        travelSec: def.travelSec,
        travelDuration: def.travelSec,
        hitPlayerThisMove: false,
        knockbackImmune: Boolean(def.knockbackImmune),
        onDeathExplode: Boolean(def.onDeathExplode),
        pattern: def.pattern,
        telegraphStyle: def.telegraphStyle,
        griffinStepIndex: 0,
        state: 'idle',
        stateTimer: initialDelay,
        fromR: sp.r,
        fromC: sp.c,
        toR: sp.r,
        toC: sp.c,
        pathSquares: [],
        kbAnim: null,
        hitFlashTimer: 0,
        stunTimer: 0,
        chillTimer: 0,
      });
    });

    if (bossId) {
      const bDef = getRpgBossDef(bossId);
      const biome = getRpgBiomeDef(bDef.biomeId);
      this.boss = {
        uid: `boss_${this._uidSeq++}`,
        defId: bDef.id,
        name: bDef.name,
        weaponName: bDef.weaponName,
        level: bDef.level,
        tier: bDef.tier,
        biomeId: bDef.biomeId,
        warnColor: bDef.warnColor || biome.warnColor,
        warnBg: bDef.warnBg || biome.warnBg,
        hp: bDef.hp,
        maxHp: bDef.hp,
        atk: bDef.atk,
        width: bDef.width,
        height: bDef.height,
        cells: bDef.cells,
        shieldCells: bDef.shieldCells || [],
        x: bDef.startPos.c,
        y: bDef.startPos.r,
        roamMode: bDef.roamMode,
        roamSpeed: bDef.roamSpeed,
        roamDurationSec: bDef.roamDurationSec,
        roamDirX: 1,
        roamDirY: 1,
        roamTeleportTimer: 1.15,
        visualTheme: bDef.visualTheme,
        attacks: bDef.attacks,
        attackIndex: 0,
        phase: 'roam',
        phaseTimer: Math.min(1.6, bDef.roamDurationSec * 0.7),
        bodyCollisionActive: true,
        activeAttack: null,
        dangerSquares: [],
        leapTarget: null,
        ramTarget: null,
        strikeApplied: false,
        weaponProgress: 0,
        hitFlashTimer: 0,
        stunTimer: 0,
        clockAngleIndex: 0,
        pendingChainSteps: [],
        extraRoamPauseSec: 0,
      };
    }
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

  getPlayerValidTargets(fromR = null, fromC = null) {
    if (!this.player) return [];
    const baseR = fromR !== null ? fromR : this.player.moveAnim ? this.player.moveAnim.toR : this.player.r;
    const baseC = fromC !== null ? fromC : this.player.moveAnim ? this.player.moveAnim.toC : this.player.c;
    const out = [];
    for (const [dr, dc] of KING_DELTAS) {
      const nr = baseR + dr;
      const nc = baseC + dc;
      if (inBounds(nr, nc)) out.push({ r: nr, c: nc });
    }
    // Unlocked 2-square & 3-square orthogonal jumps (Zancada Real / Embiste de Torre)
    if (this.player.orthoRange >= 2) {
      for (let dist = 2; dist <= this.player.orthoRange; dist++) {
        for (const [dr, dc] of ORTHO_DIRS) {
          const nr = baseR + dr * dist;
          const nc = baseC + dc * dist;
          if (inBounds(nr, nc)) out.push({ r: nr, c: nc });
        }
      }
    }
    // Unlocked 2-square diagonal jumps (Corte Diagonal)
    if (this.player.diagRange >= 2) {
      for (const [dr, dc] of DIAG_DIRS) {
        const nr = baseR + dr * 2;
        const nc = baseC + dc * 2;
        if (inBounds(nr, nc)) out.push({ r: nr, c: nc });
      }
    }
    // Unlocked Camel jump 3x1 (Salto de Camello)
    if (this.player.camelJump) {
      for (const [dr, dc] of CAMEL_DELTAS) {
        const nr = baseR + dr;
        const nc = baseC + dc;
        if (inBounds(nr, nc)) out.push({ r: nr, c: nc });
      }
    }
    return out;
  }

  _isTargetReachableFrom(refR, refC, toR, toC) {
    if (!inBounds(toR, toC) || (refR === toR && refC === toC)) return false;
    const dr = Math.abs(toR - refR);
    const dc = Math.abs(toC - refC);
    if (Math.max(dr, dc) === 1) return true;
    const oRange = this.player?.orthoRange || 1;
    if (oRange >= 2 && ((dc === 0 && dr >= 2 && dr <= oRange) || (dr === 0 && dc >= 2 && dc <= oRange))) {
      return true;
    }
    if (this.player?.diagRange >= 2 && dr === 2 && dc === 2) {
      return true;
    }
    if (this.player?.camelJump && ((dr === 3 && dc === 1) || (dr === 1 && dc === 3))) {
      return true;
    }
    return false;
  }

  isValidPlayerTarget(r, c) {
    if (!this.player) return false;
    return this._isTargetReachableFrom(this.player.r, this.player.c, r, c);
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

    // Allow selecting a target reachable from either current square or landing square if mid-move
    const refR = p.moveAnim ? p.moveAnim.toR : p.r;
    const refC = p.moveAnim ? p.moveAnim.toC : p.c;
    if (!this._isTargetReachableFrom(refR, refC, toR, toC)) {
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

    // Clean Combo Window vs Base Cooldown state machine:
    // While comboWindowTimer is active with charges left, base cooldown stays PAUSED.
    // Once all combo charges are spent (or the combo window expires), base cooldown starts automatically.
    if (p.comboWindowTimer > 0 && p.comboChargesLeft > 0) {
      p.comboChargesLeft--;
      if (p.comboChargesLeft > 0) {
        p.microPauseTimer = p.comboMicroPauseSec;
      } else {
        p.comboWindowTimer = 0;
        p.microPauseTimer = 0;
        p.cooldownTimer = p.cooldownSec;
        this._tryApplyComboFinishRefund(toR, toC);
      }
    } else {
      p.comboHitsInChain = 0;
      p.comboRefundApplied = false;
      const remaining = Math.max(0, p.comboCharges - 1);
      if (remaining > 0) {
        p.comboChargesLeft = remaining;
        p.comboWindowTimer = p.comboWindowSec;
        p.microPauseTimer = p.comboMicroPauseSec;
        p.cooldownTimer = 0; // Paused during active combo window
      } else {
        p.comboChargesLeft = 0;
        p.comboWindowTimer = 0;
        p.microPauseTimer = 0;
        p.cooldownTimer = p.cooldownSec;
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

    // 1. Check 1-hit breakable Ice Blocks first
    const iceIdx = this.iceBlocks.findIndex((b) => b.r === toR && b.c === toC);
    if (iceIdx !== -1) {
      this.iceBlocks.splice(iceIdx, 1);
      p.r = toR;
      p.c = toC;
      this._addEffect('hit_spark', { r: toR, c: toC, duration: 0.28 });
      this._addEffect('floating_text', {
        r: toR,
        c: toC,
        text: '¡Hielo roto!',
        color: '#7dd3fc',
        duration: 0.6,
      });
      this.onEvent({ type: 'iceBreak', r: toR, c: toC });
      // Check Volcano active magma tile damage on player arrival
      if (this._isMagmaActiveAt(p.r, p.c)) {
        this._damagePlayerFromHazard(p.r, p.c, '🌋 Magma');
      }
      return;
    }

    // 2. Check Boss body / shield hit (jumping onto exposed Boss cells deals ATK & allows combo chaining)
    if (this.boss && this.boss.hp > 0) {
      const hitKind = this._getBossCellKindAt(toR, toC);
      if (hitKind === 'shield') {
        // Tower Shield deflects jump for 0 damage & safe rebound to origin
        p.r = fromR;
        p.c = fromC;
        this._addEffect('hit_spark', { r: toR, c: toC, duration: 0.26 });
        this._addEffect('floating_text', {
          r: toR,
          c: toC,
          text: '¡Escudo! 0',
          color: '#fbbf24',
          duration: 0.65,
        });
        this.onEvent({ type: 'bossShieldDeflect', boss: this.boss, r: toR, c: toC });
        return;
      }
      if (hitKind === 'body') {
        // Exposed Boss cell: deal ATK × cumulative combo multiplier (+25% per consecutive hit in chain)
        p.comboHitsInChain++;
        this._tryApplyComboFinishRefund(toR, toC);
        const comboMult = 1 + (p.comboHitsInChain - 1) * 0.25;
        const bossDmg = Math.max(1, Math.round(p.atk * comboMult));
        this.boss.hp = Math.max(0, this.boss.hp - bossDmg);
        this.boss.hitFlashTimer = 0.2;
        p.r = toR;
        p.c = toC;
        this._addEffect('hit_spark', { r: toR, c: toC, duration: 0.28 });
        this._addEffect('floating_text', {
          r: toR,
          c: toC,
          text: p.comboHitsInChain > 1 ? `-${bossDmg} (×${comboMult.toFixed(2)})` : `-${bossDmg}`,
          color: p.comboHitsInChain > 1 ? '#fbbf24' : '#fde047',
          duration: 0.7,
        });
        this.onEvent({ type: 'bossHit', boss: this.boss, dmg: bossDmg, r: toR, c: toC });

        if (this.boss.hp <= 0) {
          this.kills++;
          this._addEffect('kill_burst', { r: toR, c: toC, duration: 0.55 });
          this.boss.dangerSquares = [];
          this.boss = null;
          this.onEvent({ type: 'enemyKilled', r: toR, c: toC });
          if (this.enemies.length === 0) {
            this.pendingDetonations = [];
            this.status = 'victory';
            this.onEvent({ type: 'victory', elapsedSec: this.elapsedSec, kills: this.kills });
          }
        }
        return;
      }
    }

    const targetEnemy = this._getEnemyAt(toR, toC);

    if (!targetEnemy) {
      p.r = toR;
      p.c = toC;

      // Frozen tile slip: slides player 1 extra square unless immune (Escudo Glacial)
      if (!p.iceImmune && this.frozenTiles.has(`${toR},${toC}`)) {
        const dr = Math.sign(toR - fromR);
        const dc = Math.sign(toC - fromC);
        const sr = toR + dr;
        const sc = toC + dc;
        if (
          inBounds(sr, sc) &&
          !this._getEnemyAt(sr, sc) &&
          !this.iceBlocks.some((b) => b.r === sr && b.c === sc) &&
          this._getBossCellKindAt(sr, sc) !== 'shield'
        ) {
          p.r = sr;
          p.c = sc;
          this._addEffect('floating_text', {
            r: sr,
            c: sc,
            text: '¡Resbala!',
            color: '#7dd3fc',
            duration: 0.55,
          });
        }
      }
      // Check Volcano active magma tile damage on player arrival
      if (this._isMagmaActiveAt(p.r, p.c)) {
        this._damagePlayerFromHazard(p.r, p.c, '🌋 Magma');
      }
      return;
    }

    // Apply player ATK damage
    p.comboHitsInChain++;
    this._tryApplyComboFinishRefund(toR, toC);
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

      if (this.enemies.length === 0 && !this.boss) {
        this.pendingDetonations = [];
        this.status = 'victory';
        this.onEvent({ type: 'victory', elapsedSec: this.elapsedSec, kills: this.kills });
        return;
      }
      if (targetEnemy.onDeathExplode) {
        this._spawnDetonatorBomb(toR, toC);
      }
      // Check Volcano active magma tile damage on player arrival
      if (this._isMagmaActiveAt(p.r, p.c)) {
        this._damagePlayerFromHazard(p.r, p.c, '🌋 Magma');
      }
      return;
    }

    // Standard Enemy survived! Fixed Knockback = 1 square (0 for knockback-immune Superpawns; Bosses always immune)
    const effectiveKb = targetEnemy.knockbackImmune ? 0 : 1;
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
      if (this.iceBlocks.some((b) => b.r === nr && b.c === nc)) break;
      destR = nr;
      destC = nc;
    }

    const applyFrostChill = Boolean(
      p.relicFrostCombo && (p.comboWindowTimer > 0 || p.comboHitsInChain >= 2)
    );

    if (destR !== toR || destC !== toC) {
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
      targetEnemy.stateTimer = Math.max(0.65, targetEnemy.cadenceSec * 0.5) + (applyFrostChill ? 0.65 : 0);
      targetEnemy.pathSquares = [];

      p.r = toR;
      p.c = toC;

      this._addEffect('floating_text', {
        r: destR,
        c: destC,
        text: applyFrostChill ? '❄️ KB!' : 'KB!',
        color: applyFrostChill ? '#7dd3fc' : '#38bdf8',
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
      // Blocked by board edge, another enemy, ice block, or knockback-immune Superpawn: player safely rebounds to origin
      if (applyFrostChill && targetEnemy.state !== 'moving') {
        targetEnemy.stateTimer += 0.65;
      }
      p.r = fromR;
      p.c = fromC;
      const blockedLabel = targetEnemy.knockbackImmune
        ? (applyFrostChill ? '❄️ ¡Inamovible!' : '¡Inamovible!')
        : (applyFrostChill ? '❄️ Escarcha!' : '¡Bloqueado!');
      this._addEffect('floating_text', {
        r: toR,
        c: toC,
        text: blockedLabel,
        color: applyFrostChill ? '#7dd3fc' : '#fbbf24',
        duration: 0.65,
      });
      this.onEvent({ type: 'playerHitRebound', enemy: targetEnemy, r: toR, c: toC });
    }
  }

  _tryApplyComboFinishRefund(r, c) {
    const p = this.player;
    if (!p || p.comboRefundApplied || p.comboWindowTimer > 0 || p.cooldownTimer <= 0) {
      return;
    }

    let triggered = false;

    // 1. Movement CD refund on combo 2+ (Amuleto del Espejismo / Núcleo de Escarcha Eterna)
    if (p.comboFinishCdRefundSec > 0 && p.comboHitsInChain >= 2) {
      p.cooldownTimer = Math.max(0.25, Number((p.cooldownTimer - p.comboFinishCdRefundSec).toFixed(3)));
      triggered = true;
      this._addEffect('floating_text', {
        r,
        c,
        text: `-${p.comboFinishCdRefundSec.toFixed(2)}s CD`,
        color: '#7dd3fc',
        duration: 0.65,
      });
    }

    // 2. Corazón de Magma Forjado: fiery 3x3 pulse when closing a combo of 3+ hits
    if (p.relicMagmaPulse && p.comboHitsInChain >= 3) {
      const pulseDmg = Math.max(1, Math.ceil(p.atk * 0.5));
      triggered = true;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = p.r + dr;
          const nc = p.c + dc;
          if (!inBounds(nr, nc) || (dr === 0 && dc === 0)) continue;
          this._addEffect('spell_cell_fx', { r: nr, c: nc, color: '#f97316', duration: 0.34 });
          const e = this._getEnemyAt(nr, nc);
          if (e) {
            e.hp -= pulseDmg;
            e.hitFlashTimer = 0.2;
            this._addEffect('floating_text', { r: nr, c: nc, text: `🔥-${pulseDmg}`, color: '#fb923c', duration: 0.6 });
            if (e.hp <= 0) {
              this.enemies = this.enemies.filter((x) => x.uid !== e.uid);
              this.kills++;
              this._addEffect('kill_burst', { r: nr, c: nc, duration: 0.38 });
              if (e.onDeathExplode) this._spawnDetonatorBomb(nr, nc);
              this.onEvent({ type: 'enemyKilled', enemy: e, r: nr, c: nc });
            }
          }
        }
      }
      if (this.boss && this.boss.hp > 0) {
        const nearBoss = Math.hypot(p.c - (this.boss.x + this.boss.width / 2), p.r - (this.boss.y + this.boss.height / 2)) <= Math.max(this.boss.width, this.boss.height) + 0.6;
        if (nearBoss) {
          this.boss.hp = Math.max(0, this.boss.hp - pulseDmg);
          this.boss.hitFlashTimer = 0.2;
          this._addEffect('floating_text', { r, c, text: `🔥-${pulseDmg}`, color: '#fb923c', duration: 0.65 });
          if (this.boss.hp <= 0) {
            this.kills++;
            this.boss.dangerSquares = [];
            this.boss = null;
            this.onEvent({ type: 'enemyKilled', r, c });
          }
        }
      }
      if (this.enemies.length === 0 && !this.boss) {
        this.pendingDetonations = [];
        this.status = 'victory';
        this.onEvent({ type: 'victory', elapsedSec: this.elapsedSec, kills: this.kills });
      }
    }

    // 3. Cronómetro Perpetuo del Arquitecto: reduce active spell cooldowns by 0.5s on combo close
    if (p.comboFinishSpellCdRefundSec > 0 && p.comboHitsInChain >= 2) {
      let reduced = false;
      for (let i = 0; i < this.spellSlots.length; i++) {
        const s = this.spellSlots[i];
        if (s && s.cooldownTimer > 0) {
          s.cooldownTimer = Math.max(0, s.cooldownTimer - p.comboFinishSpellCdRefundSec);
          reduced = true;
        }
      }
      if (reduced) {
        triggered = true;
        this._addEffect('floating_text', {
          r,
          c,
          text: `⏳ -${p.comboFinishSpellCdRefundSec.toFixed(1)}s Hech.`,
          color: '#fde047',
          duration: 0.65,
        });
      }
    }

    if (triggered) {
      p.comboRefundApplied = true;
    }
  }

  /* ========================================================================
     Active Spells — Geometry Preview & Real-Time Casting
     ======================================================================== */

  canCastSpellSlot(slotIndex) {
    if (this.status !== 'playing' || !this.player) return false;
    const slot = this.spellSlots[slotIndex];
    return Boolean(slot && slot.cooldownTimer <= 0);
  }

  getSpellValidTargets(slotIndex) {
    const slot = this.spellSlots[slotIndex];
    if (!slot || !this.player) return [];
    const p = this.player;
    const mode = slot.def.targetMode;
    const out = [];

    if (mode === 'line_dir' || mode === 'adjacent_dir') {
      for (const [dr, dc] of KING_DELTAS) {
        let nr = p.r + dr;
        let nc = p.c + dc;
        while (inBounds(nr, nc)) {
          out.push({ r: nr, c: nc });
          nr += dr;
          nc += dc;
        }
      }
    } else if (mode === 'self') {
      out.push({ r: p.r, c: p.c });
    } else if (mode === 'self_3x3') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = p.r + dr;
          const nc = p.c + dc;
          if (inBounds(nr, nc)) out.push({ r: nr, c: nc });
        }
      }
    } else if (mode === 'self_5x5') {
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const nr = p.r + dr;
          const nc = p.c + dc;
          if (inBounds(nr, nc)) out.push({ r: nr, c: nc });
        }
      }
    } else if (mode === 'free_range_3') {
      for (let r = Math.max(0, p.r - 3); r <= Math.min(7, p.r + 3); r++) {
        for (let c = Math.max(0, p.c - 3); c <= Math.min(7, p.c + 3); c++) {
          if (r === p.r && c === p.c) continue;
          if (this._isSquareFreeForTeleport(r, c)) out.push({ r, c });
        }
      }
    } else if (mode === 'single_target') {
      for (let i = 0; i < this.enemies.length; i++) {
        out.push({ r: this.enemies[i].r, c: this.enemies[i].c });
      }
      if (this.boss && this.boss.hp > 0) {
        const seen = new Set(out.map((sq) => `${sq.r},${sq.c}`));
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            if (!seen.has(`${r},${c}`) && this._getBossCellKindAt(r, c) === 'body') {
              out.push({ r, c });
            }
          }
        }
      }
    }
    return out;
  }

  _isSquareFreeForTeleport(r, c) {
    if (!inBounds(r, c)) return false;
    if (this._getEnemyAt(r, c)) return false;
    if (this.iceBlocks.some((b) => b.r === r && b.c === c)) return false;
    // Allow teleporting onto exposed Boss body cells, only block solid Boss shield columns
    if (this.boss && this.boss.hp > 0 && this._getBossCellKindAt(r, c) === 'shield') return false;
    return true;
  }

  /**
   * Computes exact AoE preview geometry for a spell hovered/touched at (targetR, targetC).
   */
  getSpellPreview(slotIndex, targetR, targetC) {
    const slot = this.spellSlots[slotIndex];
    if (!slot || !this.player || !inBounds(targetR, targetC)) return null;
    const p = this.player;
    const def = slot.def;
    const affected = [];
    const pullSquares = [];
    let valid = false;

    if (def.id === 'fireball') {
      valid = true;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = targetR + dr;
          const nc = targetC + dc;
          if (inBounds(nr, nc)) affected.push({ r: nr, c: nc });
        }
      }
    } else if (def.id === 'dimensional_slash') {
      const dr = targetR - p.r;
      const dc = targetC - p.c;
      valid = !(dr === 0 && dc === 0) && (dr === 0 || dc === 0 || Math.abs(dr) === Math.abs(dc));
      if (valid) {
        const stepR = Math.sign(dr);
        const stepC = Math.sign(dc);
        let nr = p.r + stepR;
        let nc = p.c + stepC;
        while (inBounds(nr, nc)) {
          affected.push({ r: nr, c: nc });
          nr += stepR;
          nc += stepC;
        }
      } else {
        affected.push({ r: targetR, c: targetC });
      }
    } else if (def.id === 'repulse_wave') {
      valid = Math.max(Math.abs(targetR - p.r), Math.abs(targetC - p.c)) <= 1;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = p.r + dr;
          const nc = p.c + dc;
          if (inBounds(nr, nc)) affected.push({ r: nr, c: nc });
        }
      }
    } else if (def.id === 'frost_lance') {
      valid = true;
      affected.push({ r: targetR, c: targetC });
      for (const [dr, dc] of ORTHO_DIRS) {
        const nr = targetR + dr;
        const nc = targetC + dc;
        if (inBounds(nr, nc)) affected.push({ r: nr, c: nc });
      }
    } else if (def.id === 'ethereal_step') {
      const dist = Math.max(Math.abs(targetR - p.r), Math.abs(targetC - p.c));
      valid = dist >= 1 && dist <= 3 && this._isSquareFreeForTeleport(targetR, targetC);
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = targetR + dr;
          const nc = targetC + dc;
          if (inBounds(nr, nc)) affected.push({ r: nr, c: nc });
        }
      }
    } else if (def.id === 'solar_judgment') {
      valid = true;
      affected.push({ r: targetR, c: targetC });
      for (const [dr, dc] of ORTHO_DIRS) {
        for (let step = 1; step <= 3; step++) {
          const nr = targetR + dr * step;
          const nc = targetC + dc * step;
          if (inBounds(nr, nc)) affected.push({ r: nr, c: nc });
        }
      }
    } else if (def.id === 'seismic_eruption') {
      // 3x3 + extended orthogonal cross (±2) = up to 13 squares
      valid = true;
      const seen = new Set();
      const pushUnique = (r, c) => {
        if (inBounds(r, c) && !seen.has(`${r},${c}`)) {
          seen.add(`${r},${c}`);
          affected.push({ r, c });
        }
      };
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) pushUnique(targetR + dr, targetC + dc);
      }
      for (const [dr, dc] of ORTHO_DIRS) pushUnique(targetR + dr * 2, targetC + dc * 2);
    } else if (def.id === 'leviathan_tide') {
      // Full row (1x8) or full column (8x1) based on cursor alignment relative to player
      valid = true;
      const chooseRow = Math.abs(targetR - p.r) >= Math.abs(targetC - p.c);
      if (chooseRow) {
        for (let c = 0; c < 8; c++) affected.push({ r: targetR, c });
      } else {
        for (let r = 0; r < 8; r++) affected.push({ r, c: targetC });
      }
    } else if (def.id === 'temporal_paradox') {
      // 5x5 chrono pulse centered on player, castable from any square inside the 5x5
      valid = Math.max(Math.abs(targetR - p.r), Math.abs(targetC - p.c)) <= 2;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const nr = p.r + dr;
          const nc = p.c + dc;
          if (inBounds(nr, nc)) affected.push({ r: nr, c: nc });
        }
      }
    } else if (def.id === 'crystal_aegis') {
      // Cast on player's own square; previews crystalline shield aura on player + 3x3 counter ring
      valid = targetR === p.r && targetC === p.c;
      affected.push({ r: p.r, c: p.c });
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = p.r + dr;
          const nc = p.c + dc;
          if (inBounds(nr, nc)) pullSquares.push({ r: nr, c: nc });
        }
      }
    } else if (def.id === 'x_discharge') {
      // 5-cell diagonal X (center + 4 adjacent diagonals)
      valid = true;
      affected.push({ r: targetR, c: targetC });
      for (const [dr, dc] of DIAG_DIRS) {
        const nr = targetR + dr;
        const nc = targetC + dc;
        if (inBounds(nr, nc)) affected.push({ r: nr, c: nc });
      }
    } else if (def.id === 'arcane_singularity') {
      // 3x3 detonation core (intense) + 5x5 outer gravity pull ring (soft)
      valid = true;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const nr = targetR + dr;
          const nc = targetC + dc;
          if (!inBounds(nr, nc)) continue;
          if (Math.max(Math.abs(dr), Math.abs(dc)) <= 1) {
            affected.push({ r: nr, c: nc });
          } else {
            pullSquares.push({ r: nr, c: nc });
          }
        }
      }
    }

    return {
      slot,
      spellDef: def,
      valid,
      targetR,
      targetC,
      affectedSquares: affected,
      pullSquares,
    };
  }

  castSpell(slotIndex, targetR, targetC) {
    if (!this.canCastSpellSlot(slotIndex)) return false;
    const preview = this.getSpellPreview(slotIndex, targetR, targetC);
    if (!preview || !preview.valid) return false;

    const slot = preview.slot;
    const def = slot.def;
    const dmg = slot.damage;
    const p = this.player;

    // Start individual spell cooldown (does NOT consume combo charges or trigger movement cooldown)
    slot.cooldownTimer = slot.cooldownSec;

    // Trigger 0.25s Hero Cast Pose with elemental pixel aura
    p.castPoseTimer = 0.25;
    p.castPoseColor = def.color || '#38bdf8';

    // Capture player origin before any teleport (Paso Etéreo)
    const castFromR = p.r;
    const castFromC = p.c;

    // Emit bespoke pixel-art spell VFX
    if (def.id === 'fireball') {
      this._addEffect('spell_fireball', { fromR: castFromR, fromC: castFromC, toR: targetR, toC: targetC, duration: 0.48 });
    } else if (def.id === 'frost_lance') {
      this._addEffect('spell_frost_lance', { r: targetR, c: targetC, duration: 0.46 });
    } else if (def.id === 'dimensional_slash' || def.id === 'x_discharge') {
      this._addEffect('spell_slash', {
        spellId: def.id,
        fromR: castFromR,
        fromC: castFromC,
        toR: targetR,
        toC: targetC,
        affectedSquares: preview.affectedSquares,
        color: def.color,
        duration: 0.38,
      });
    } else if (def.id === 'ethereal_step') {
      this._addEffect('spell_ethereal_ghost', { fromR: castFromR, fromC: castFromC, toR: targetR, toC: targetC, duration: 0.35 });
    } else if (def.id === 'repulse_wave') {
      this._addEffect('spell_repulse_ring', { r: p.r, c: p.c, duration: 0.4 });
    } else if (def.id === 'solar_judgment') {
      this._addEffect('spell_solar_pillar', { r: targetR, c: targetC, affectedSquares: preview.affectedSquares, duration: 0.5 });
    } else if (def.id === 'arcane_singularity') {
      this._addEffect('spell_singularity', { r: targetR, c: targetC, duration: 0.56 });
    } else if (def.id === 'leviathan_tide') {
      const isRow = Math.abs(targetR - castFromR) >= Math.abs(targetC - castFromC);
      this._addEffect('spell_leviathan_wave', { isRow, index: isRow ? targetR : targetC, duration: 0.48 });
    } else if (def.id === 'temporal_paradox') {
      this._addEffect('spell_repulse_ring', { r: p.r, c: p.c, color: '#60a5fa', scale: 2.2, duration: 0.48 });
    }

    // Visual spell AoE flash on every affected square
    for (let i = 0; i < preview.affectedSquares.length; i++) {
      const sq = preview.affectedSquares[i];
      this._addEffect('spell_cell_fx', {
        r: sq.r,
        c: sq.c,
        color: def.color,
        duration: 0.42,
      });
    }

    // Special pre-damage action for Paso Etéreo: instant teleport without touching combo or movement CD
    if (def.id === 'ethereal_step') {
      p.moveAnim = null;
      p.bufferedTarget = null;
      p.r = targetR;
      p.c = targetC;
      this._ensurePlayerNotTrapped();
      this._addEffect('floating_text', {
        r: targetR,
        c: targetC,
        text: '✨ Paso Etéreo',
        color: def.color,
        duration: 0.65,
      });
    }

    // Determine damage squares (crystal_aegis is a defensive buff; repulse_wave & temporal_paradox exclude player's square)
    const hitSquares =
      def.id === 'crystal_aegis'
        ? []
        : def.id === 'repulse_wave' || def.id === 'temporal_paradox'
          ? preview.affectedSquares.filter((sq) => !(sq.r === p.r && sq.c === p.c))
          : def.id === 'ethereal_step'
            ? preview.affectedSquares.filter(
                (sq) =>
                  !(sq.r === targetR && sq.c === targetC) ||
                  (this.boss && this.boss.hp > 0 && this._getBossCellKindAt(sq.r, sq.c) === 'body')
              )
            : preview.affectedSquares;

    // Égida Cristalina: activates 3.0s crystalline shield that absorbs next hit & counter-bursts 3x3
    if (def.id === 'crystal_aegis') {
      p.aegisTimer = 3.0;
      this._addEffect('floating_text', {
        r: p.r,
        c: p.c,
        text: '🛡️ Égida 3s',
        color: '#7dd3fc',
        duration: 0.75,
      });
    }

    // Singularidad Arcana: pull movable enemies in 5x5 one square toward center (closest-first to prevent overlap)
    if (def.id === 'arcane_singularity') {
      const candidates = this.enemies
        .filter(
          (e) =>
            !e.knockbackImmune &&
            e.state !== 'moving' &&
            Math.max(Math.abs(e.r - targetR), Math.abs(e.c - targetC)) <= 2 &&
            !(e.r === targetR && e.c === targetC)
        )
        .sort(
          (a, b) =>
            Math.hypot(a.r - targetR, a.c - targetC) - Math.hypot(b.r - targetR, b.c - targetC)
        );

      for (let i = 0; i < candidates.length; i++) {
        const e = candidates[i];
        const nr = e.r + Math.sign(targetR - e.r);
        const nc = e.c + Math.sign(targetC - e.c);
        if (
          inBounds(nr, nc) &&
          !(nr === p.r && nc === p.c) &&
          !this._isSquareOccupiedByOtherEnemy(nr, nc, e.uid) &&
          !this.iceBlocks.some((b) => b.r === nr && b.c === nc) &&
          !(this.boss && this.boss.hp > 0 && this._getBossCellKindAt(nr, nc))
        ) {
          e.kbAnim = { fromR: e.r, fromC: e.c, toR: nr, toC: nc, elapsed: 0, duration: 0.16 };
          e.r = nr;
          e.c = nc;
          if (e.state === 'telegraph') {
            e.state = 'idle';
            e.stateTimer = Math.max(0.45, e.stateTimer);
            e.pathSquares = [];
          }
        }
      }
      if (preview.pullSquares) {
        for (let i = 0; i < preview.pullSquares.length; i++) {
          const sq = preview.pullSquares[i];
          this._addEffect('spell_cell_fx', { r: sq.r, c: sq.c, color: '#7e22ce', duration: 0.3 });
        }
      }
    }

    const hitKeys = new Set(hitSquares.map((sq) => `${sq.r},${sq.c}`));
    const outerEruptionDmg = Math.max(1, Math.ceil(p.atk * (def.outerAtkMult || 1.0)));

    // Erupción Sísmica leaves 2.0s friendly ember tiles that burn enemies
    if (def.id === 'seismic_eruption') {
      const emberDmg = Math.max(1, Math.ceil(p.atk * 0.5));
      for (let i = 0; i < preview.affectedSquares.length; i++) {
        const sq = preview.affectedSquares[i];
        this.playerEmberTiles.set(`${sq.r},${sq.c}`, {
          r: sq.r,
          c: sq.c,
          ttl: 2.0,
          tickTimer: 0.65,
          dmg: emberDmg,
        });
      }
    }

    // Paradoja Temporal resets Combo Charges to full immediately
    if (def.id === 'temporal_paradox') {
      p.comboChargesLeft = p.comboCharges;
      p.comboWindowTimer = p.comboWindowSec;
      p.cooldownTimer = 0;
      p.microPauseTimer = 0;
      this._addEffect('floating_text', {
        r: p.r,
        c: p.c,
        text: '⏳ Combo Reset!',
        color: '#93c5fd',
        duration: 0.75,
      });
    }

    // Arcane Tree Passive 1: Resonancia de Combo (+1 combo charge on spell cast)
    if (p.spellRefundsComboCharge && def.id !== 'temporal_paradox') {
      p.comboChargesLeft = Math.min(p.comboCharges, (p.comboChargesLeft || 0) + 1);
      p.comboWindowTimer = Math.max(p.comboWindowTimer, p.comboWindowSec);
      p.cooldownTimer = 0;
      this._addEffect('floating_text', {
        r: p.r,
        c: p.c,
        text: '⚡ +1 Combo',
        color: '#fde047',
        duration: 0.65,
      });
    }

    // Arcane Tree Passive 2: Sinergia Arcana (-1.0s CD on other spell slots)
    if (p.spellCastsReduceOtherCdSec > 0) {
      for (let i = 0; i < this.spellSlots.length; i++) {
        if (i === slotIndex) continue;
        const other = this.spellSlots[i];
        if (other && other.cooldownTimer > 0) {
          other.cooldownTimer = Math.max(0, other.cooldownTimer - p.spellCastsReduceOtherCdSec);
        }
      }
    }

    // Break any Ice Blocks caught in spell AoE
    for (let i = this.iceBlocks.length - 1; i >= 0; i--) {
      const blk = this.iceBlocks[i];
      if (hitKeys.has(`${blk.r},${blk.c}`)) {
        this.iceBlocks.splice(i, 1);
        this._addEffect('hit_spark', { r: blk.r, c: blk.c, duration: 0.28 });
      }
    }

    // Damage standard enemies in affected squares
    const enemiesToHit = this.enemies.filter((e) => hitKeys.has(`${e.r},${e.c}`));
    for (let i = 0; i < enemiesToHit.length; i++) {
      const e = enemiesToHit[i];
      const appliedDmg =
        def.id === 'seismic_eruption' && !(e.r === targetR && e.c === targetC)
          ? outerEruptionDmg
          : dmg;
      e.hp -= appliedDmg;
      e.hitFlashTimer = 0.24;
      this._addEffect('hit_spark', { r: e.r, c: e.c, duration: 0.28 });
      this._addEffect('floating_text', {
        r: e.r,
        c: e.c,
        text: `-${appliedDmg}`,
        color: def.color,
        duration: 0.68,
      });

      if (e.hp <= 0) {
        this.enemies = this.enemies.filter((x) => x.uid !== e.uid);
        this.kills++;
        this._addEffect('kill_burst', { r: e.r, c: e.c, duration: 0.42 });
        if (e.onDeathExplode) {
          this._spawnDetonatorBomb(e.r, e.c);
        }
        this.onEvent({ type: 'enemyKilled', enemy: e, r: e.r, c: e.c });
      } else {
        // Spell secondary effects on surviving enemies
        if (def.id === 'frost_lance') {
          if (e.state !== 'moving') {
            e.stateTimer += 1.5;
          }
          e.chillTimer = Math.max(e.chillTimer || 0, 1.8);
          this._addEffect('floating_text', {
            r: e.r,
            c: e.c,
            text: '❄️ +1.5s',
            color: '#7dd3fc',
            duration: 0.7,
          });
        } else if (def.id === 'repulse_wave') {
          // 1.0s Stun on all enemies hit (including knockback-immune Superpawns)
          e.stunTimer = Math.max(e.stunTimer || 0, 1.0);
          let kbApplied = false;
          if (!e.knockbackImmune) {
            const dr = Math.sign(e.r - p.r);
            const dc = Math.sign(e.c - p.c);
            const nr = e.r + dr;
            const nc = e.c + dc;
            if (
              inBounds(nr, nc) &&
              !this._isSquareOccupiedByOtherEnemy(nr, nc, e.uid) &&
              !this._isSquareReservedByOtherEnemy(nr, nc, e.uid) &&
              !this.iceBlocks.some((b) => b.r === nr && b.c === nc)
            ) {
              e.kbAnim = {
                fromR: e.r,
                fromC: e.c,
                toR: nr,
                toC: nc,
                elapsed: 0,
                duration: 0.16,
              };
              e.r = nr;
              e.c = nc;
              e.state = 'idle';
              e.stateTimer = Math.max(0.65, e.cadenceSec * 0.5);
              e.pathSquares = [];
              kbApplied = true;
            }
          }
          this._addEffect('floating_text', {
            r: e.r,
            c: e.c,
            text: kbApplied ? '💫 KB + Stun!' : '💫 Stun 1s!',
            color: '#fde047',
            duration: 0.72,
          });
        } else if (def.id === 'leviathan_tide' && !e.knockbackImmune) {
          const isRowSweep = Math.abs(targetR - p.r) >= Math.abs(targetC - p.c);
          const dr = isRowSweep ? (e.r >= p.r ? 1 : -1) : 0;
          const dc = isRowSweep ? 0 : (e.c >= p.c ? 1 : -1);
          const nr = e.r + dr;
          const nc = e.c + dc;
          if (
            inBounds(nr, nc) &&
            !this._isSquareOccupiedByOtherEnemy(nr, nc, e.uid) &&
            !this._isSquareReservedByOtherEnemy(nr, nc, e.uid) &&
            !this.iceBlocks.some((b) => b.r === nr && b.c === nc)
          ) {
            e.kbAnim = { fromR: e.r, fromC: e.c, toR: nr, toC: nc, elapsed: 0, duration: 0.16 };
            e.r = nr;
            e.c = nc;
            e.state = 'idle';
            e.stateTimer = Math.max(0.65, e.cadenceSec * 0.5);
            e.pathSquares = [];
            this._addEffect('floating_text', { r: nr, c: nc, text: '🌊 KB!', color: '#22d3ee', duration: 0.6 });
          }
        } else if (def.id === 'temporal_paradox') {
          e.stunTimer = Math.max(e.stunTimer || 0, 1.5);
          this._addEffect('floating_text', { r: e.r, c: e.c, text: '⏳ Stun 1.5s!', color: '#93c5fd', duration: 0.75 });
        }
      }
    }

    // Damage Boss exposed body cells caught in spell AoE
    // Multi-cell spells deal full damage for the 1st Boss cell + 50% (rounded up) per extra cell hit
    if (this.boss && this.boss.hp > 0) {
      const bossHitCells = hitSquares.filter((sq) => this._getBossCellKindAt(sq.r, sq.c) === 'body');
      if (bossHitCells.length > 0) {
        const extraCells = bossHitCells.length - 1;
        const totalBossDmg = dmg + extraCells * Math.ceil(dmg * 0.5);
        this.boss.hp = Math.max(0, this.boss.hp - totalBossDmg);
        this.boss.hitFlashTimer = 0.24;
        const anchor = bossHitCells[0];
        this._addEffect('hit_spark', { r: anchor.r, c: anchor.c, duration: 0.3 });
        this._addEffect('floating_text', {
          r: anchor.r,
          c: anchor.c,
          text: bossHitCells.length > 1 ? `-${totalBossDmg} (×${bossHitCells.length})` : `-${totalBossDmg}`,
          color: def.color,
          duration: 0.75,
        });
        if (def.id === 'frost_lance' && this.boss.phase === 'roam') {
          this.boss.phaseTimer += 0.8;
        }
        if (def.id === 'repulse_wave' && this.boss.hp > 0) {
          this.boss.stunTimer = Math.max(this.boss.stunTimer || 0, 1.0);
          this._addEffect('floating_text', {
            r: anchor.r,
            c: anchor.c,
            text: '💫 Stun 1s!',
            color: '#fde047',
            duration: 0.75,
          });
        } else if (def.id === 'temporal_paradox' && this.boss.hp > 0) {
          this.boss.stunTimer = Math.max(this.boss.stunTimer || 0, 1.5);
          this._addEffect('floating_text', {
            r: anchor.r,
            c: anchor.c,
            text: '⏳ Stun 1.5s!',
            color: '#93c5fd',
            duration: 0.8,
          });
        }
        this.onEvent({ type: 'bossHit', boss: this.boss, dmg: totalBossDmg, r: anchor.r, c: anchor.c });

        if (this.boss.hp <= 0) {
          this.kills++;
          this._addEffect('kill_burst', { r: anchor.r, c: anchor.c, duration: 0.55 });
          this.boss.dangerSquares = [];
          this.boss = null;
          this.onEvent({ type: 'enemyKilled', r: anchor.r, c: anchor.c });
        }
      }
    }

    this.onEvent({
      type: 'spellCast',
      spellId: def.id,
      slotIndex,
      targetR,
      targetC,
      affectedSquares: preview.affectedSquares,
    });

    if (this.enemies.length === 0 && !this.boss) {
      this.pendingDetonations = [];
      this.status = 'victory';
      this.onEvent({ type: 'victory', elapsedSec: this.elapsedSec, kills: this.kills });
    }
    return true;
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

    // 1. Update player timers (Base Cooldown is paused during active Combo Window)
    if (p.comboWindowTimer > 0) {
      p.comboWindowTimer = Math.max(0, p.comboWindowTimer - dt);
      if (p.comboWindowTimer === 0) {
        // Combo window expired -> clear leftover combo charges and auto-start base cooldown
        p.comboChargesLeft = 0;
        p.microPauseTimer = 0;
        p.cooldownTimer = p.cooldownSec;
        this._tryApplyComboFinishRefund(p.r, p.c);
      }
    } else if (p.cooldownTimer > 0) {
      p.cooldownTimer = Math.max(0, p.cooldownTimer - dt);
    }
    if (p.microPauseTimer > 0) {
      p.microPauseTimer = Math.max(0, p.microPauseTimer - dt);
    }
    if (p.invulnTimer > 0) {
      p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    }
    if (p.aegisTimer > 0) {
      p.aegisTimer = Math.max(0, p.aegisTimer - dt);
    }
    if (p.castPoseTimer > 0) {
      p.castPoseTimer = Math.max(0, p.castPoseTimer - dt);
    }

    // 1B. Tick active spell cooldowns
    for (let i = 0; i < this.spellSlots.length; i++) {
      const slot = this.spellSlots[i];
      if (slot && slot.cooldownTimer > 0) {
        slot.cooldownTimer = Math.max(0, slot.cooldownTimer - dt);
      }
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
      if (e.chillTimer > 0) {
        e.chillTimer = Math.max(0, e.chillTimer - dt);
      }
      if (e.kbAnim) {
        e.kbAnim.elapsed += dt;
        if (e.kbAnim.elapsed >= e.kbAnim.duration) {
          e.kbAnim = null;
        }
      }

      // 1.0s Stun from Onda Repulsora: freezes idle & telegraph timers cleanly
      if (e.stunTimer > 0) {
        e.stunTimer = Math.max(0, e.stunTimer - dt);
        if (e.state !== 'moving') continue;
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
            // Distance-scaled travel time (~0.16s per square traversed for multi-square movers)
            const distSq = Math.max(Math.abs(e.toR - e.fromR), Math.abs(e.toC - e.fromC));
            const travelDur =
              distSq <= 1 ? e.travelSec : Number(Math.max(e.travelSec, distSq * 0.16).toFixed(3));
            e.state = 'moving';
            e.travelDuration = travelDur;
            e.stateTimer = travelDur;
            e.hitPlayerThisMove = false;
            this._addEffect('move_frame', {
              owner: 'enemy',
              fromR: e.fromR,
              fromC: e.fromC,
              toR: e.toR,
              toC: e.toC,
              duration: Math.max(0.34, travelDur + 0.1),
            });
            this.onEvent({ type: 'enemyMoveStart', enemy: e });
          }
        }
      } else if (e.state === 'moving') {
        // Continuous path hitbox for all linear sliding moves (Rook, Bishop, Dragon Bishop, Chancellor slide, Queen, Emperor slide, Wraith 2-sq dash)
        const isLinearSlide = e.pathSquares && e.pathSquares.length > 1;
        if (!e.hitPlayerThisMove && isLinearSlide) {
          const prog = Math.max(0, Math.min(1, 1 - e.stateTimer / Math.max(0.01, e.travelDuration || e.travelSec)));
          const eased = 1 - (1 - prog) ** 3;
          const curR = e.fromR + (e.toR - e.fromR) * eased;
          const curC = e.fromC + (e.toC - e.fromC) * eased;

          let pCurR = p.r;
          let pCurC = p.c;
          if (p.moveAnim) {
            const pt = Math.max(0, Math.min(1, p.moveAnim.elapsed / p.moveAnim.duration));
            const pe = 1 - (1 - pt) ** 3;
            pCurR = p.moveAnim.fromR + (p.moveAnim.toR - p.moveAnim.fromR) * pe;
            pCurC = p.moveAnim.fromC + (p.moveAnim.toC - p.moveAnim.fromC) * pe;
          }

          if (Math.hypot(curR - pCurR, curC - pCurC) <= 0.52) {
            e.hitPlayerThisMove = true;
            this._damagePlayerFromEnemy(e, Math.round(pCurR), Math.round(pCurC));
            if (this.status !== 'playing') return;
          }
        }

        if (e.stateTimer <= 0) {
          this._resolveEnemyLanding(e);
          if (this.status !== 'playing') return;
        }
      }
    }

    // 5. Update Boss 3-phase cycle & board hazards (frozen tiles + ice blocks)
    if (this.boss && this.boss.hp > 0) {
      this._updateBoss(dt);
      if (this.status !== 'playing') return;
    }

    for (const [key, tile] of this.frozenTiles.entries()) {
      tile.ttl -= dt;
      if (tile.ttl <= 0) this.frozenTiles.delete(key);
    }
    for (const [key, ember] of this.playerEmberTiles.entries()) {
      ember.ttl -= dt;
      ember.tickTimer -= dt;
      if (ember.tickTimer <= 0) {
        ember.tickTimer = 0.65;
        const e = this._getEnemyAt(ember.r, ember.c);
        if (e) {
          e.hp -= ember.dmg;
          e.hitFlashTimer = 0.16;
          this._addEffect('floating_text', { r: e.r, c: e.c, text: `🔥-${ember.dmg}`, color: '#fb923c', duration: 0.55 });
          if (e.hp <= 0) {
            this.enemies = this.enemies.filter((x) => x.uid !== e.uid);
            this.kills++;
            this._addEffect('kill_burst', { r: e.r, c: e.c, duration: 0.38 });
            if (e.onDeathExplode) this._spawnDetonatorBomb(e.r, e.c);
            this.onEvent({ type: 'enemyKilled', enemy: e, r: e.r, c: e.c });
            if (this.enemies.length === 0 && !this.boss) {
              this.pendingDetonations = [];
              this.status = 'victory';
              this.onEvent({ type: 'victory', elapsedSec: this.elapsedSec, kills: this.kills });
              return;
            }
          }
        }
      }
      if (ember.ttl <= 0) this.playerEmberTiles.delete(key);
    }
    for (let i = this.iceBlocks.length - 1; i >= 0; i--) {
      this.iceBlocks[i].ttl -= dt;
      if (this.iceBlocks[i].ttl <= 0) this.iceBlocks.splice(i, 1);
    }

    // 5B. Update Peón Detonador bombs (0.65s countdown -> 3x3 blast)
    this._updateDetonatorBombs(dt);
    if (this.status !== 'playing') return;

    // 5C. Update Biome 4/5/6 Periodic Environmental Hazards
    this._updateBiomeHazards(dt);
    if (this.status !== 'playing') return;

    // 6. Tick ephemeral visual effects
    for (let i = this.effects.length - 1; i >= 0; i--) {
      this.effects[i].elapsed += dt;
      if (this.effects[i].elapsed >= this.effects[i].duration) {
        this.effects.splice(i, 1);
      }
    }
  }

  /* ========================================================================
     Peón Detonador Bombs & Biome 4 / 5 / 6 Periodic Environmental Hazards
     ======================================================================== */

  _spawnDetonatorBomb(r, c) {
    if (this.status !== 'playing') return;
    this.pendingDetonations.push({
      uid: `det_${this._uidSeq++}`,
      r,
      c,
      timer: 0.65,
      duration: 0.65,
    });
  }

  _updateDetonatorBombs(dt) {
    if (!this.pendingDetonations || this.pendingDetonations.length === 0) return;
    for (let i = this.pendingDetonations.length - 1; i >= 0; i--) {
      const bomb = this.pendingDetonations[i];
      bomb.timer -= dt;
      if (bomb.timer > 0) continue;

      this.pendingDetonations.splice(i, 1);
      const blastCells = [];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = bomb.r + dr;
          const nc = bomb.c + dc;
          if (inBounds(nr, nc)) {
            blastCells.push({ r: nr, c: nc });
            this._addEffect('spell_cell_fx', { r: nr, c: nc, color: '#f97316', duration: 0.38 });
          }
        }
      }
      this._addEffect('kill_burst', { r: bomb.r, c: bomb.c, duration: 0.45 });
      const blastKeys = new Set(blastCells.map((sq) => `${sq.r},${sq.c}`));

      // Damage nearby standard enemies (2 DMG)
      const hitEnemies = this.enemies.filter((e) => blastKeys.has(`${e.r},${e.c}`));
      for (let k = 0; k < hitEnemies.length; k++) {
        const e = hitEnemies[k];
        e.hp -= 2;
        e.hitFlashTimer = 0.22;
        this._addEffect('floating_text', { r: e.r, c: e.c, text: '-2 💥', color: '#fb923c', duration: 0.65 });
        if (e.hp <= 0) {
          this.enemies = this.enemies.filter((x) => x.uid !== e.uid);
          this.kills++;
          this._addEffect('kill_burst', { r: e.r, c: e.c, duration: 0.4 });
          if (e.onDeathExplode) {
            this._spawnDetonatorBomb(e.r, e.c);
          }
          this.onEvent({ type: 'enemyKilled', enemy: e, r: e.r, c: e.c });
        }
      }

      // Check victory before damaging player if all enemies died
      if (this.enemies.length === 0 && !this.boss) {
        this.pendingDetonations = [];
        this.status = 'victory';
        this.onEvent({ type: 'victory', elapsedSec: this.elapsedSec, kills: this.kills });
        return;
      }

      // Damage player if inside 3x3 blast
      const p = this.player;
      if (p && !p.moveAnim && blastKeys.has(`${p.r},${p.c}`)) {
        this._damagePlayerFromHazard(p.r, p.c, '💥 Detonación');
        if (this.status !== 'playing') return;
      }
    }
  }

  _createInitialHazardState(biomeId) {
    if (biomeId === 'volcano') {
      return { type: 'volcano', phase: 'idle', timer: 3.4, squares: [] };
    }
    if (biomeId === 'abyss') {
      return { type: 'abyss', phase: 'idle', timer: 4.5, dir: 1 };
    }
    if (biomeId === 'clockwork') {
      return {
        type: 'clockwork',
        phase: 'idle',
        timer: 4.2,
        cells: [
          { r: 3, c: 3 },
          { r: 3, c: 4 },
          { r: 4, c: 4 },
          { r: 4, c: 3 },
        ],
      };
    }
    return null;
  }

  _isMagmaActiveAt(r, c) {
    if (this.player?.magmaImmune) return false;
    const hz = this.hazardState;
    if (!hz || hz.type !== 'volcano' || hz.phase !== 'active') return false;
    return hz.squares.some((sq) => sq.r === r && sq.c === c);
  }

  _tryConsumeAegisShield(hitR, hitC) {
    const p = this.player;
    if (!p || !(p.aegisTimer > 0)) return false;

    // Absorb 100% of incoming hit, consume shield, grant brief i-frames, and counter-burst 3x3 for 100% ATK
    p.aegisTimer = 0;
    p.invulnTimer = p.hurtInvulnSec;
    const dmg = Math.max(1, p.atk);

    this._addEffect('floating_text', {
      r: p.r,
      c: p.c,
      text: '🛡️ ¡Égida!',
      color: '#7dd3fc',
      duration: 0.75,
    });

    const bossHitCells = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nr = p.r + dr;
        const nc = p.c + dc;
        if (!inBounds(nr, nc)) continue;
        this._addEffect('spell_cell_fx', { r: nr, c: nc, color: '#38bdf8', duration: 0.38 });
        if (dr === 0 && dc === 0) continue;

        const e = this._getEnemyAt(nr, nc);
        if (e) {
          e.hp -= dmg;
          e.hitFlashTimer = 0.22;
          this._addEffect('floating_text', { r: nr, c: nc, text: `-${dmg}`, color: '#7dd3fc', duration: 0.65 });
          if (e.hp <= 0) {
            this.enemies = this.enemies.filter((x) => x.uid !== e.uid);
            this.kills++;
            this._addEffect('kill_burst', { r: nr, c: nc, duration: 0.4 });
            if (e.onDeathExplode) this._spawnDetonatorBomb(nr, nc);
            this.onEvent({ type: 'enemyKilled', enemy: e, r: nr, c: nc });
          }
        }
        if (this.boss && this.boss.hp > 0 && this._getBossCellKindAt(nr, nc) === 'body') {
          bossHitCells.push({ r: nr, c: nc });
        }
      }
    }

    if (this.boss && this.boss.hp > 0 && bossHitCells.length > 0) {
      this.boss.hp = Math.max(0, this.boss.hp - dmg);
      this.boss.hitFlashTimer = 0.22;
      const anchor = bossHitCells[0];
      this._addEffect('floating_text', { r: anchor.r, c: anchor.c, text: `-${dmg}`, color: '#7dd3fc', duration: 0.65 });
      this.onEvent({ type: 'bossHit', boss: this.boss, dmg, r: anchor.r, c: anchor.c });
      if (this.boss.hp <= 0) {
        this.kills++;
        this.boss.dangerSquares = [];
        this.boss = null;
        this.onEvent({ type: 'enemyKilled', r: anchor.r, c: anchor.c });
      }
    }

    this._addEffect('spell_aegis_shatter', { r: p.r, c: p.c, duration: 0.42 });
    this.onEvent({ type: 'aegisBreak', r: hitR, c: hitC });
    this._ensurePlayerNotTrapped();

    if (this.enemies.length === 0 && !this.boss) {
      this.pendingDetonations = [];
      this.status = 'victory';
      this.onEvent({ type: 'victory', elapsedSec: this.elapsedSec, kills: this.kills });
    }
    return true;
  }

  _damagePlayerFromHazard(hitR, hitC, label = '-1 HP') {
    const p = this.player;
    if (!p || p.invulnTimer > 0) return false;
    if (this._tryConsumeAegisShield(hitR, hitC)) return false;
    p.hp = Math.max(0, p.hp - 1);
    p.invulnTimer = p.hurtInvulnSec;
    this._addEffect('hit_spark', { r: hitR, c: hitC, duration: 0.35 });
    this._addEffect('floating_text', { r: hitR, c: hitC, text: `${label} -1`, color: '#f87171', duration: 0.78 });
    this.onEvent({ type: 'playerHurt', r: hitR, c: hitC, hpLeft: p.hp });
    if (p.hp <= 0) {
      this.pendingDetonations = [];
      this.status = 'defeat';
      this.onEvent({ type: 'defeat', killer: null });
    }
    return true;
  }

  _updateBiomeHazards(dt) {
    const hz = this.hazardState;
    if (!hz) return;
    hz.timer -= dt;

    if (hz.type === 'volcano') {
      if (hz.phase === 'idle' && hz.timer <= 0) {
        // Pick 2 to 4 random squares to warn before erupting
        const count = 2 + Math.floor(Math.random() * 3);
        const picked = [];
        const used = new Set();
        let guard = 0;
        while (picked.length < count && guard < 40) {
          guard++;
          const r = Math.floor(Math.random() * 8);
          const c = Math.floor(Math.random() * 8);
          const key = `${r},${c}`;
          if (used.has(key)) continue;
          used.add(key);
          picked.push({ r, c });
        }
        hz.squares = picked;
        hz.phase = 'warn';
        hz.timer = 1.3;
      } else if (hz.phase === 'warn' && hz.timer <= 0) {
        hz.phase = 'active';
        hz.timer = 3.0;
        const p = this.player;
        if (p && !p.moveAnim && this._isMagmaActiveAt(p.r, p.c)) {
          this._damagePlayerFromHazard(p.r, p.c, '🌋 Magma');
        }
      } else if (hz.phase === 'active' && hz.timer <= 0) {
        hz.phase = 'idle';
        hz.squares = [];
        hz.timer = 4.2;
      }
    } else if (hz.type === 'abyss') {
      if (hz.phase === 'idle' && hz.timer <= 0) {
        hz.phase = 'warn';
        hz.timer = 1.4;
      } else if (hz.phase === 'warn' && hz.timer <= 0) {
        this._applyAbyssCurrent(hz.dir);
        hz.dir = -hz.dir; // Alternate right / left
        hz.phase = 'idle';
        hz.timer = 5.4;
      }
    } else if (hz.type === 'clockwork') {
      if (hz.phase === 'idle' && hz.timer <= 0) {
        hz.phase = 'warn';
        hz.timer = 1.3;
      } else if (hz.phase === 'warn' && hz.timer <= 0) {
        this._applyClockworkRotation();
        hz.phase = 'idle';
        hz.timer = 5.0;
      }
    }
  }

  _applyAbyssCurrent(dir) {
    // Shift all standard units (player + standard enemies, never Bosses) 1 square laterally without overlap or OOB
    const p = this.player;
    const colOrder = dir > 0 ? [6, 5, 4, 3, 2, 1, 0] : [1, 2, 3, 4, 5, 6, 7];

    const isBlockedForShift = (r, c, ignoreEnemyUid = null, ignorePlayer = false) => {
      if (!inBounds(r, c)) return true;
      if (this.iceBlocks.some((b) => b.r === r && b.c === c)) return true;
      if (this.boss && this.boss.hp > 0 && this._getBossCellKindAt(r, c) === 'shield') return true;
      if (!ignorePlayer && p && !p.moveAnim && p.r === r && p.c === c) return true;
      if (this._getEnemyAt(r, c, ignoreEnemyUid)) return true;
      return false;
    };

    for (let r = 0; r < 8; r++) {
      for (let ci = 0; ci < colOrder.length; ci++) {
        const c = colOrder[ci];
        const nc = c + dir;
        if (!inBounds(r, nc)) continue;

        if (p && !p.moveAnim && p.r === r && p.c === c) {
          if (!isBlockedForShift(r, nc, null, true)) {
            p.c = nc;
            this._addEffect('floating_text', { r, c: nc, text: dir > 0 ? '🌊→' : '←🌊', color: '#2dd4bf', duration: 0.55 });
          }
          continue;
        }

        const e = this._getEnemyAt(r, c);
        if (e && e.state !== 'moving' && !e.kbAnim) {
          if (!isBlockedForShift(r, nc, e.uid, false)) {
            e.kbAnim = { fromR: r, fromC: c, toR: r, toC: nc, elapsed: 0, duration: 0.18 };
            e.c = nc;
            if (e.state === 'telegraph') {
              e.state = 'idle';
              e.stateTimer = Math.max(0.45, e.stateTimer);
              e.pathSquares = [];
            }
          }
        }
      }
    }
  }

  _applyClockworkRotation() {
    // Atomic 90° clockwise rotation of central 2x2: (3,3)->(3,4)->(4,4)->(4,3)->(3,3)
    const mapNext = (r, c) => {
      if (r === 3 && c === 3) return { r: 3, c: 4 };
      if (r === 3 && c === 4) return { r: 4, c: 4 };
      if (r === 4 && c === 4) return { r: 4, c: 3 };
      if (r === 4 && c === 3) return { r: 3, c: 3 };
      return null;
    };

    const p = this.player;
    const pTarget = p && !p.moveAnim ? mapNext(p.r, p.c) : null;
    const movingEnemies = [];

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.state === 'moving') continue;
      const dest = mapNext(e.r, e.c);
      if (dest) movingEnemies.push({ e, fromR: e.r, fromC: e.c, toR: dest.r, toC: dest.c });
    }

    // Abort if any rotated unit would land on an ice block or Boss shield column
    const checkSafe = (r, c) =>
      !this.iceBlocks.some((b) => b.r === r && b.c === c) &&
      !(this.boss && this.boss.hp > 0 && this._getBossCellKindAt(r, c) === 'shield');

    if (pTarget && !checkSafe(pTarget.r, pTarget.c)) return;
    for (let i = 0; i < movingEnemies.length; i++) {
      if (!checkSafe(movingEnemies[i].toR, movingEnemies[i].toC)) return;
    }

    // Apply bijective rotation atomically (zero possibility of overlap)
    if (pTarget) {
      p.r = pTarget.r;
      p.c = pTarget.c;
      this._addEffect('floating_text', { r: p.r, c: p.c, text: '⚙️↻', color: '#facc15', duration: 0.55 });
    }
    for (let i = 0; i < movingEnemies.length; i++) {
      const m = movingEnemies[i];
      m.e.kbAnim = { fromR: m.fromR, fromC: m.fromC, toR: m.toR, toC: m.toC, elapsed: 0, duration: 0.2 };
      m.e.r = m.toR;
      m.e.c = m.toC;
      if (m.e.state === 'telegraph') {
        m.e.state = 'idle';
        m.e.stateTimer = Math.max(0.45, m.e.stateTimer);
        m.e.pathSquares = [];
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
    } else if (enemy.pattern === 'dragon_bishop') {
      // Diagonal Bishop slides + 1-square orthogonal cross step to adjust angle
      for (const [dr, dc] of DIAG_DIRS) {
        const ray = [];
        let nr = enemy.r + dr;
        let nc = enemy.c + dc;
        while (inBounds(nr, nc)) {
          if (this._isSquareOccupiedByOtherEnemy(nr, nc, enemy.uid)) break;
          ray.push({ r: nr, c: nc });
          if (!this._isSquareReservedByOtherEnemy(nr, nc, enemy.uid)) {
            addIfFree(nr, nc, ray.slice());
          }
          if (nr === pr && nc === pc) break;
          nr += dr;
          nc += dc;
        }
      }
      for (const [dr, dc] of ORTHO_DIRS) {
        const nr = enemy.r + dr;
        const nc = enemy.c + dc;
        addIfFree(nr, nc, [{ r: nr, c: nc }]);
      }
    } else if (enemy.pattern === 'chancellor_alt') {
      // Alternates Rook straight charge (0) and Knight L-jump (1)
      if (enemy.griffinStepIndex === 0) {
        for (const [dr, dc] of ORTHO_DIRS) {
          const ray = [];
          let nr = enemy.r + dr;
          let nc = enemy.c + dc;
          while (inBounds(nr, nc)) {
            if (this._isSquareOccupiedByOtherEnemy(nr, nc, enemy.uid)) break;
            ray.push({ r: nr, c: nc });
            if (!this._isSquareReservedByOtherEnemy(nr, nc, enemy.uid)) {
              addIfFree(nr, nc, ray.slice());
            }
            if (nr === pr && nc === pc) break;
            nr += dr;
            nc += dc;
          }
        }
      } else {
        for (const [dr, dc] of KNIGHT_DELTAS) {
          const nr = enemy.r + dr;
          const nc = enemy.c + dc;
          addIfFree(nr, nc, [{ r: nr, c: nc }]);
        }
      }
    } else if (enemy.pattern === 'queen_line') {
      // Straight line in all 8 directions without jumping
      for (const [dr, dc] of KING_DELTAS) {
        const ray = [];
        let nr = enemy.r + dr;
        let nc = enemy.c + dc;
        while (inBounds(nr, nc)) {
          if (this._isSquareOccupiedByOtherEnemy(nr, nc, enemy.uid)) break;
          ray.push({ r: nr, c: nc });
          if (!this._isSquareReservedByOtherEnemy(nr, nc, enemy.uid)) {
            addIfFree(nr, nc, ray.slice());
          }
          if (nr === pr && nc === pc) break;
          nr += dr;
          nc += dc;
        }
      }
    } else if (enemy.pattern === 'emperor_combo') {
      // Queen straight lines + Camel long jump (3x1)
      for (const [dr, dc] of KING_DELTAS) {
        const ray = [];
        let nr = enemy.r + dr;
        let nc = enemy.c + dc;
        while (inBounds(nr, nc)) {
          if (this._isSquareOccupiedByOtherEnemy(nr, nc, enemy.uid)) break;
          ray.push({ r: nr, c: nc });
          if (!this._isSquareReservedByOtherEnemy(nr, nc, enemy.uid)) {
            addIfFree(nr, nc, ray.slice());
          }
          if (nr === pr && nc === pc) break;
          nr += dr;
          nc += dc;
        }
      }
      for (const [dr, dc] of CAMEL_DELTAS) {
        const nr = enemy.r + dr;
        const nc = enemy.c + dc;
        addIfFree(nr, nc, [{ r: nr, c: nc }]);
      }
    } else if (enemy.pattern === 'wraith_step') {
      // 1-square step in 8 dirs OR 2-square straight orthogonal dash
      for (const [dr, dc] of KING_DELTAS) {
        const nr = enemy.r + dr;
        const nc = enemy.c + dc;
        addIfFree(nr, nc, [{ r: nr, c: nc }]);
      }
      for (const [dr, dc] of ORTHO_DIRS) {
        const m1r = enemy.r + dr;
        const m1c = enemy.c + dc;
        const m2r = enemy.r + dr * 2;
        const m2c = enemy.c + dc * 2;
        if (inBounds(m2r, m2c) && !this._isSquareOccupiedByOtherEnemy(m1r, m1c, enemy.uid)) {
          addIfFree(m2r, m2c, [{ r: m1r, c: m1c }, { r: m2r, c: m2c }]);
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

  _damagePlayerFromEnemy(enemy, hitR, hitC) {
    const p = this.player;
    if (!p || p.invulnTimer > 0) return false;
    if (this._tryConsumeAegisShield(hitR, hitC)) return false;
    p.hp = Math.max(0, p.hp - enemy.atk);
    p.invulnTimer = p.hurtInvulnSec;
    this._addEffect('hit_spark', { r: hitR, c: hitC, duration: 0.35 });
    this._addEffect('floating_text', {
      r: hitR,
      c: hitC,
      text: `-${enemy.atk} HP`,
      color: '#f87171',
      duration: 0.75,
    });
    this.onEvent({ type: 'playerHurt', enemy, r: hitR, c: hitC, hpLeft: p.hp });

    if (p.hp <= 0) {
      this.status = 'defeat';
      this.onEvent({ type: 'defeat', killer: enemy });
    }
    return true;
  }

  _resolveEnemyLanding(enemy) {
    const destR = enemy.toR;
    const destC = enemy.toC;
    const fromR = enemy.fromR;
    const fromC = enemy.fromC;

    // Advance alternating patterns (Grifo Errante & Canciller Devastador)
    if (enemy.pattern === 'griffin_alt' || enemy.pattern === 'chancellor_alt') {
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
      // Only deal damage on landing if continuous path hitbox hasn't already struck this move
      if (!enemy.hitPlayerThisMove) {
        enemy.hitPlayerThisMove = true;
        this._damagePlayerFromEnemy(enemy, destR, destC);
        if (this.status !== 'playing') {
          enemy.r = destR;
          enemy.c = destC;
          enemy.state = 'idle';
          enemy.stateTimer = enemy.cadenceSec;
          enemy.pathSquares = [];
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

  /* ========================================================================
     Modular Boss 3-Phase Engine (Roam -> Warn (!) -> Execute)
     ======================================================================== */

  getBossAnchor() {
    if (!this.boss) return { r: 0, c: 0 };
    return {
      r: Math.max(0, Math.min(8 - this.boss.height, Math.round(this.boss.y))),
      c: Math.max(0, Math.min(8 - this.boss.width, Math.round(this.boss.x))),
    };
  }

  _getBossCellKindAt(r, c) {
    if (!this.boss || this.boss.hp <= 0) return null;
    const anchor = this.getBossAnchor();
    const dr = r - anchor.r;
    const dc = c - anchor.c;
    // Check shielded column first (e.g., El Goliat Ajedrezado's 1x3 left Tower Shield)
    if (this.boss.bodyCollisionActive && this.boss.shieldCells.length > 0) {
      for (let i = 0; i < this.boss.shieldCells.length; i++) {
        if (this.boss.shieldCells[i][0] === dr && this.boss.shieldCells[i][1] === dc) {
          return 'shield';
        }
      }
    }
    for (let i = 0; i < this.boss.cells.length; i++) {
      if (this.boss.cells[i][0] === dr && this.boss.cells[i][1] === dc) {
        return 'body';
      }
    }
    return null;
  }

  _ensurePlayerNotTrapped() {
    const p = this.player;
    if (!p) return;
    p.r = Math.max(0, Math.min(7, p.r));
    p.c = Math.max(0, Math.min(7, p.c));

    // Only eject if player ended up inside a solid ice block or shielded column
    const blockedByIce = this.iceBlocks.some((b) => b.r === p.r && b.c === p.c);
    const blockedByShield = this._getBossCellKindAt(p.r, p.c) === 'shield';
    if (!blockedByIce && !blockedByShield) return;

    // BFS outward to nearest safe in-bounds square
    const queue = [{ r: p.r, c: p.c }];
    const visited = new Set([`${p.r},${p.c}`]);
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const [dr, dc] of KING_DELTAS) {
        const nr = cur.r + dr;
        const nc = cur.c + dc;
        if (!inBounds(nr, nc)) continue;
        const key = `${nr},${nc}`;
        if (visited.has(key)) continue;
        visited.add(key);
        const isSafe =
          !this.iceBlocks.some((b) => b.r === nr && b.c === nc) &&
          this._getBossCellKindAt(nr, nc) !== 'shield' &&
          !this._getEnemyAt(nr, nc);
        if (isSafe) {
          p.r = nr;
          p.c = nc;
          return;
        }
        queue.push({ r: nr, c: nc });
      }
    }
  }

  _updateBoss(dt) {
    const b = this.boss;
    if (!b || b.hp <= 0) return;

    if (b.hitFlashTimer > 0) {
      b.hitFlashTimer = Math.max(0, b.hitFlashTimer - dt);
    }

    // 1.0s Stun from Onda Repulsora: pauses Boss roam/warn/execute timers cleanly without breaking '!' warnings
    if (b.stunTimer > 0) {
      b.stunTimer = Math.max(0, b.stunTimer - dt);
      return;
    }

    b.phaseTimer -= dt;

    if (b.phase === 'roam') {
      b.bodyCollisionActive = true;
      b.weaponProgress = 0;
      this._stepBossRoam(b, dt);

      if (b.phaseTimer <= 0) {
        // Transition to Phase 2: Warn (!) — disable body collision so player is never trapped
        const attack = b.attacks[b.attackIndex % b.attacks.length];
        b.attackIndex = (b.attackIndex + 1) % b.attacks.length;
        const plan = this._buildBossAttackPlan(b, attack);

        b.phase = 'warn';
        b.bodyCollisionActive = false;
        b.activeAttack = attack;
        b.dangerSquares = plan.dangerSquares;
        b.leapTarget = plan.leapTarget || null;
        b.ramTarget = plan.ramTarget || null;
        b.pendingChainSteps = plan.chainSteps || [];
        b.extraRoamPauseSec = plan.extraRoamPauseSec || 0;
        b.strikeApplied = false;
        b.phaseTimer = attack.telegraphSec;
        b.weaponProgress = 0;

        // Leviatán's Rejilla de Marea triggers a lateral current shift before impact
        if (attack.pattern === 'tide_grid') {
          const dir = this.hazardState?.type === 'abyss' ? this.hazardState.dir : 1;
          this._applyAbyssCurrent(dir);
        }

        this.onEvent({ type: 'bossWarn', boss: b, attack });
      }
    } else if (b.phase === 'warn') {
      // Wind-up weapon visual progress during telegraph
      const total = b.activeAttack?.telegraphSec || 1.2;
      b.weaponProgress = Math.min(1, 1 - Math.max(0, b.phaseTimer) / total);

      if (b.phaseTimer <= 0) {
        // Transition to Phase 3: Execute
        b.phase = 'execute';
        b.phaseTimer = b.activeAttack?.executeSec || 0.42;
        b.strikeApplied = false;
        b.weaponProgress = 0;
        this.onEvent({ type: 'bossExecute', boss: b, attack: b.activeAttack });
      }
    } else if (b.phase === 'execute') {
      const total = b.activeAttack?.executeSec || 0.42;
      b.weaponProgress = Math.min(1, 1 - Math.max(0, b.phaseTimer) / total);

      // Smooth ram/leap movement during execute phase
      if (b.ramTarget) {
        b.y += (b.ramTarget.y - b.y) * Math.min(1, dt * 10);
        b.x += (b.ramTarget.x - b.x) * Math.min(1, dt * 10);
      }
      if (b.leapTarget && b.weaponProgress >= 0.45) {
        b.x = b.leapTarget.x;
        b.y = b.leapTarget.y;
      }

      // Apply damage ONLY on squares marked with '!'
      if (!b.strikeApplied && b.weaponProgress >= 0.35) {
        b.strikeApplied = true;
        this._applyBossStrike(b);
        if (this.status !== 'playing') return;
      }

      if (b.phaseTimer <= 0) {
        if (b.ramTarget) {
          b.x = b.ramTarget.x;
          b.y = b.ramTarget.y;
        }
        if (b.leapTarget) {
          b.x = b.leapTarget.x;
          b.y = b.leapTarget.y;
        }

        // Continue multi-step Boss chains (Doble Salto, División del Compás, Sobrecarga Crono)
        if (b.pendingChainSteps && b.pendingChainSteps.length > 0) {
          const nextStep = b.pendingChainSteps.shift();
          b.phase = 'warn';
          b.bodyCollisionActive = false;
          b.dangerSquares = nextStep.dangerSquares || [];
          b.leapTarget = nextStep.leapTarget || null;
          b.ramTarget = nextStep.ramTarget || null;
          b.strikeApplied = false;
          b.phaseTimer = nextStep.telegraphSec || 0.7;
          b.weaponProgress = 0;
          if (b.activeAttack && nextStep.executeSec) {
            b.activeAttack = { ...b.activeAttack, executeSec: nextStep.executeSec };
          }
          this.onEvent({ type: 'bossWarn', boss: b, attack: b.activeAttack });
          return;
        }

        b.phase = 'roam';
        b.bodyCollisionActive = true;
        b.activeAttack = null;
        b.dangerSquares = [];
        b.leapTarget = null;
        b.ramTarget = null;
        b.weaponProgress = 0;
        b.phaseTimer = b.roamDurationSec + (b.extraRoamPauseSec || 0);
        b.extraRoamPauseSec = 0;
        this._ensurePlayerNotTrapped();
      }
    }
  }

  _stepBossRoam(b, dt) {
    const maxX = 8 - b.width;
    const maxY = 8 - b.height;

    if (b.roamMode === 'vertical') {
      // El Muro de Asedio: patrols smoothly up/down (kept in upper/mid area)
      const capY = Math.min(maxY, 3);
      b.y += b.roamDirY * b.roamSpeed * dt;
      if (b.y >= capY) {
        b.y = capY;
        b.roamDirY = -1;
      } else if (b.y <= 0) {
        b.y = 0;
        b.roamDirY = 1;
      }
      // Subtle horizontal drift toward player
      const desiredX = Math.max(0, Math.min(maxX, this.player.c - Math.floor(b.width / 2)));
      b.x += Math.sign(desiredX - b.x) * Math.min(Math.abs(desiredX - b.x), b.roamSpeed * 0.45 * dt);
    } else if (b.roamMode === 'horizontal') {
      // El Péndulo Solar: swings horizontally across upper half
      b.x += b.roamDirX * b.roamSpeed * dt;
      if (b.x >= maxX) {
        b.x = maxX;
        b.roamDirX = -1;
      } else if (b.x <= 0) {
        b.x = 0;
        b.roamDirX = 1;
      }
    } else if (b.roamMode === 'columns') {
      // El Acechador de las Dunas: glides swiftly along columns
      b.x += b.roamDirX * b.roamSpeed * dt;
      if (b.x >= maxX) {
        b.x = maxX;
        b.roamDirX = -1;
      } else if (b.x <= 0) {
        b.x = 0;
        b.roamDirX = 1;
      }
      b.y = Math.max(0, Math.min(maxY, 1 + Math.sin(this.elapsedSec * 1.4) * 1.2));
    } else if (b.roamMode === 'teleport') {
      // La Aguja de Escarcha: short-distance teleports
      b.roamTeleportTimer -= dt;
      if (b.roamTeleportTimer <= 0) {
        b.roamTeleportTimer = 1.15;
        const stepX = (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * 2));
        const stepY = (Math.random() < 0.5 ? -1 : 1) * (1 + Math.floor(Math.random() * 2));
        b.x = Math.max(0, Math.min(maxX, Math.round(b.x) + stepX));
        b.y = Math.max(0, Math.min(maxY, Math.round(b.y) + stepY));
        this._addEffect('hit_spark', { r: b.y + 1, c: b.x + 1, duration: 0.3 });
      }
    } else {
      // 'orbit': smooth figure-8 / patrolling motion
      b.x += b.roamDirX * b.roamSpeed * dt;
      if (b.x >= maxX) {
        b.x = maxX;
        b.roamDirX = -1;
      } else if (b.x <= 0) {
        b.x = 0;
        b.roamDirX = 1;
      }
      const capY = Math.min(maxY, 2.5);
      b.y += b.roamDirY * b.roamSpeed * 0.55 * dt;
      if (b.y >= capY) {
        b.y = capY;
        b.roamDirY = -1;
      } else if (b.y <= 0) {
        b.y = 0;
        b.roamDirY = 1;
      }
    }
  }

  _buildBossAttackPlan(b, attack) {
    const anchor = this.getBossAnchor();
    const pr = this.player.r;
    const pc = this.player.c;
    const sqMap = new Map();
    const addSq = (r, c, label = null) => {
      if (inBounds(r, c)) sqMap.set(`${r},${c}`, label ? { r, c, label } : { r, c });
    };

    let leapTarget = null;
    let ramTarget = null;
    let chainSteps = [];
    let extraRoamPauseSec = 0;

    switch (attack.pattern) {
      case 'corridor_4x5': {
        // Nvl 5 — El Muro de Asedio: 4x5 vertical corridor straight toward player's side
        const startC = Math.max(0, Math.min(4, anchor.c));
        const goingDown = pr >= anchor.r;
        const startR = goingDown ? Math.min(3, anchor.r + b.height) : Math.max(0, anchor.r - 5);
        for (let r = startR; r < startR + 5; r++) {
          for (let c = startC; c < startC + 4; c++) addSq(r, c);
        }
        ramTarget = {
          x: startC,
          y: goingDown ? Math.min(8 - b.height, startR + 2) : Math.max(0, startR),
        };
        break;
      }

      case 'trident_diag_2x6': {
        // Nvl 10 — El Goliat Ajedrezado: 2x6 diagonal trident thrust toward player
        const dirR = pr >= anchor.r + 1 ? 1 : -1;
        const dirC = pc >= anchor.c + 1 ? 1 : -1;
        const startR = dirR > 0 ? anchor.r + 2 : anchor.r + 1;
        const startC = dirC > 0 ? anchor.c + 2 : anchor.c;
        for (let step = 0; step < 6; step++) {
          const r = startR + dirR * step;
          const c = startC + dirC * step;
          addSq(r, c);
          addSq(r, c - dirC);
        }
        break;
      }

      case 'trident_arc_sweep': {
        // Nvl 10 — El Goliat Ajedrezado: wide crescent arc sweep below/in front of Boss
        const baseR = Math.min(7, anchor.r + b.height);
        for (let c = anchor.c - 1; c <= anchor.c + b.width; c++) {
          addSq(baseR, c);
          if (c >= anchor.c && c < anchor.c + b.width) {
            addSq(baseR + 1, c);
          } else {
            addSq(baseR - 1, c);
          }
        }
        break;
      }

      case 'khopesh_l_3x2':
      case 'khopesh_l_4x2': {
        // Nvl 15 — El Acechador de las Dunas: giant L-shaped chain whip (3x2 or 4x2)
        const armLen = attack.pattern === 'khopesh_l_4x2' ? 4 : 3;
        const dirC = pc >= anchor.c + 1 ? 1 : -1;
        const startC = dirC > 0 ? anchor.c + b.width : anchor.c - 1;
        const baseR = Math.max(0, Math.min(5, pr - 1));
        // Vertical shaft of the L (armLen rows x 2 cols)
        for (let r = baseR; r < baseR + armLen; r++) {
          addSq(r, startC);
          addSq(r, startC + dirC);
        }
        // Horizontal hook of the L (2 rows x 3 cols)
        const hookR = Math.min(6, baseR + armLen - 1);
        for (let dc = 0; dc < 3; dc++) {
          addSq(hookR, startC + dirC * (dc + 1));
          addSq(hookR + 1, startC + dirC * (dc + 1));
        }
        break;
      }

      case 'solar_bottom_waves': {
        // Nvl 20 — El Péndulo Solar: sweeps the 4 bottom rows (rows 4..7), forcing player onto its body
        for (let r = 4; r <= 7; r++) {
          for (let c = 0; c < 8; c++) addSq(r, c);
        }
        break;
      }

      case 'solar_corner_cross': {
        // Nvl 20 — El Péndulo Solar: 2-square-wide diagonal crosses toward all 4 corners
        for (let i = 0; i < 8; i++) {
          addSq(i, i);
          addSq(i, i + 1);
          addSq(i, 7 - i);
          addSq(i, 6 - i);
        }
        break;
      }

      case 'frost_x_beams': {
        // Nvl 25 — La Aguja de Escarcha: full diagonal X beams from its center
        const cr = anchor.r + 1;
        const cc = anchor.c + 1;
        for (const [dr, dc] of DIAG_DIRS) {
          let r = cr + dr;
          let c = cc + dc;
          while (inBounds(r, c)) {
            addSq(r, c);
            r += dr;
            c += dc;
          }
        }
        break;
      }

      case 'avalanche_split_2x8': {
        // Nvl 30 — El Soberano de la Avalancha: 2x8 vertical column splitting the board
        const col = Math.max(0, Math.min(6, pc));
        for (let r = 0; r < 8; r++) {
          addSq(r, col);
          addSq(r, col + 1);
        }
        break;
      }

      case 'avalanche_leap_4x3': {
        // Nvl 30 — El Soberano de la Avalancha: 4x3 leap impact + 1-square shockwave ring
        const lx = Math.max(0, Math.min(8 - b.width, pc - 1));
        const ly = Math.max(0, Math.min(8 - b.height, pr - 1));
        leapTarget = { x: lx, y: ly };
        for (let r = ly - 1; r <= ly + b.height; r++) {
          for (let c = lx - 1; c <= lx + b.width; c++) {
            addSq(r, c);
          }
        }
        break;
      }

      /* ---- Biomes 4-6 Bespoke Boss Attacks (Levels 35, 40, 45, 50, 55, 60) ---- */

      case 'seismic_forge': {
        // Nvl 35 — El Crisol de Escoria: 3x2 crater in front of Boss leaving 3s embers
        const baseR = anchor.r + b.height <= 6 ? anchor.r + b.height : Math.max(0, anchor.r - 2);
        const startC = Math.max(0, Math.min(5, anchor.c));
        for (let r = baseR; r < baseR + 2; r++) {
          for (let c = startC; c < startC + 3; c++) addSq(r, c);
        }
        break;
      }

      case 'star_sparks': {
        // Nvl 35 — El Crisol de Escoria: 8 alternating squares around its body (leaving safe diagonal corridors)
        const bodySet = new Set(b.cells.map(([dr, dc]) => `${anchor.r + dr},${anchor.c + dc}`));
        const ring = [];
        for (let r = anchor.r - 1; r <= anchor.r + b.height; r++) {
          for (let c = anchor.c - 1; c <= anchor.c + b.width; c++) {
            if (!inBounds(r, c) || bodySet.has(`${r},${c}`)) continue;
            // Alternating parity leaves clean diagonal safe corridors
            if ((r + c) % 2 === 0) ring.push({ r, c });
          }
        }
        for (let i = 0; i < Math.min(8, ring.length); i++) {
          addSq(ring[i].r, ring[i].c);
        }
        break;
      }

      case 'flail_outer_ring': {
        // Nvl 40 — Ignis: 1-square outer ring around its 4x3 body (forces jumping ONTO Ignis!)
        const bodySet = new Set(b.cells.map(([dr, dc]) => `${anchor.r + dr},${anchor.c + dc}`));
        for (let r = anchor.r - 1; r <= anchor.r + b.height; r++) {
          for (let c = anchor.c - 1; c <= anchor.c + b.width; c++) {
            if (inBounds(r, c) && !bodySet.has(`${r},${c}`)) addSq(r, c);
          }
        }
        break;
      }

      case 'volcanic_double_leap': {
        // Nvl 40 — Ignis: Two consecutive 3x3 L-offset leaps marked with numbered '1' and '2'
        const x1 = Math.max(0, Math.min(8 - b.width, pc - 1));
        const y1 = Math.max(0, Math.min(8 - b.height, pr - 1));
        const x2 = Math.max(0, Math.min(8 - b.width, x1 + (x1 < 2 ? 2 : -2)));
        const y2 = Math.max(0, Math.min(8 - b.height, y1 + (y1 < 3 ? 2 : -2)));
        leapTarget = { x: x1, y: y1 };
        for (let r = y1; r < y1 + 3; r++) {
          for (let c = x1; c < x1 + 3; c++) addSq(r, c, '1');
        }
        const step2Squares = [];
        for (let r = y2; r < y2 + 3; r++) {
          for (let c = x2; c < x2 + 3; c++) {
            if (inBounds(r, c)) step2Squares.push({ r, c, label: '2' });
          }
        }
        chainSteps.push({
          dangerSquares: step2Squares,
          leapTarget: { x: x2, y: y2 },
          telegraphSec: 0.78,
          executeSec: 0.36,
        });
        break;
      }

      case 'anchor_harpoon': {
        // Nvl 45 — El Vigía del Abismo: 2-wide straight harpoon beam to edge, then reels Boss rapidly to impact
        const horiz = Math.abs(pc - (anchor.c + 1)) >= Math.abs(pr - (anchor.r + 1));
        if (horiz) {
          const dir = pc >= anchor.c + 1 ? 1 : -1;
          const baseR = Math.max(0, Math.min(6, anchor.r + 1));
          for (let c = anchor.c + (dir > 0 ? b.width : -1); inBounds(baseR, c); c += dir) {
            addSq(baseR, c);
            addSq(baseR + 1, c);
          }
          ramTarget = { x: dir > 0 ? 8 - b.width : 0, y: anchor.r };
        } else {
          const dir = pr >= anchor.r + 1 ? 1 : -1;
          const baseC = Math.max(0, Math.min(6, anchor.c + 1));
          for (let r = anchor.r + (dir > 0 ? b.height : -1); inBounds(r, baseC); r += dir) {
            addSq(r, baseC);
            addSq(r, baseC + 1);
          }
          ramTarget = { x: anchor.c, y: dir > 0 ? 8 - b.height : 0 };
        }
        break;
      }

      case 'abyssal_pressure': {
        // Nvl 45 — El Vigía del Abismo: floods entire board EXCEPT its hollow center eye (anchor.r+1, anchor.c+1)!
        const eyeR = anchor.r + 1;
        const eyeC = anchor.c + 1;
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            if (r === eyeR && c === eyeC) continue;
            addSq(r, c);
          }
        }
        break;
      }

      case 'tide_grid': {
        // Nvl 50 — Leviatán: alternating grid rows & columns lit with '!'
        const parity = (this.boss?.attackIndex || 0) % 2;
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            if (r % 2 === parity || c % 2 === parity) addSq(r, c);
          }
        }
        break;
      }

      case 'abyssal_trident_arc': {
        // Nvl 50 — Leviatán: sweeps half the arena (180° semicircle) forcing crossing over its L-body
        const sweepBottom = pr >= 4;
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const dist = Math.hypot(r - 3.5, c - 3.5);
            if (dist <= 4.4 && (sweepBottom ? r >= 4 : r <= 3)) {
              addSq(r, c);
            }
          }
        }
        break;
      }

      case 'clock_hands_sweep': {
        // Nvl 55 — El Autómata Pendular: two rotating rays stepping 45° each pulse around its torso
        const DIRS_8 = [
          [-1, 0], [-1, 1], [0, 1], [1, 1],
          [1, 0], [1, -1], [0, -1], [-1, -1],
        ];
        const cr = Math.min(7, anchor.r + 1);
        const cc = Math.min(7, anchor.c + 1);
        const idx1 = (b.clockAngleIndex || 0) % 8;
        const idx2 = (idx1 + 3) % 8; // Minute & Hour hands at distinct angles
        b.clockAngleIndex = (idx1 + 1) % 8;
        for (const [dr, dc] of [DIRS_8[idx1], DIRS_8[idx2]]) {
          let r = cr + dr;
          let c = cc + dc;
          while (inBounds(r, c)) {
            addSq(r, c);
            r += dr;
            c += dc;
          }
        }
        break;
      }

      case 'escape_leap_2x4': {
        // Nvl 55 — El Autómata Pendular: fast mechanical leap onto a marked 2x4 zone
        const lx = Math.max(0, Math.min(8 - b.width, pc));
        const ly = Math.max(0, Math.min(8 - b.height, pr - 1));
        leapTarget = { x: lx, y: ly };
        for (let r = ly; r < ly + b.height; r++) {
          for (let c = lx; c < lx + b.width; c++) addSq(r, c);
        }
        break;
      }

      case 'compass_division': {
        // Nvl 60 — Chronos: 2-wide crossed diagonals dividing board into 4 sectors, then detonating 3 of 4 sectors
        for (let i = 0; i < 8; i++) {
          addSq(i, i);
          addSq(i, i + 1);
          addSq(i, 7 - i);
          addSq(i, 6 - i);
        }
        const safeSector = Math.floor(Math.random() * 4);
        const sectors = [
          (r, c) => r < 4 && c < 4,
          (r, c) => r < 4 && c >= 4,
          (r, c) => r >= 4 && c < 4,
          (r, c) => r >= 4 && c >= 4,
        ];
        const sectorSquares = [];
        for (let s = 0; s < 4; s++) {
          if (s === safeSector) continue;
          for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
              if (sectors[s](r, c)) sectorSquares.push({ r, c });
            }
          }
        }
        chainSteps.push({
          dangerSquares: sectorSquares,
          telegraphSec: 1.05,
          executeSec: 0.4,
        });
        break;
      }

      case 'chrono_overdrive': {
        // Nvl 60 — Chronos: 3 rapid thrusts followed by a long vulnerable cooldown pause (+1.8s)
        const buildThrust = (rowTarget, colTarget) => {
          const arr = [];
          for (let c = Math.max(0, colTarget - 1); c <= Math.min(7, colTarget + 1); c++) {
            for (let r = Math.max(0, rowTarget - 1); r <= Math.min(7, rowTarget + 1); r++) {
              arr.push({ r, c });
            }
          }
          return arr;
        };
        const t1 = buildThrust(pr, pc);
        t1.forEach((sq) => addSq(sq.r, sq.c, '1'));
        chainSteps.push({
          dangerSquares: buildThrust(Math.max(1, Math.min(6, pr)), Math.max(1, Math.min(6, pc + (pc < 4 ? 2 : -2)))).map((sq) => ({ ...sq, label: '2' })),
          telegraphSec: 0.65,
          executeSec: 0.3,
        });
        chainSteps.push({
          dangerSquares: buildThrust(Math.max(1, Math.min(6, pr + (pr < 4 ? 2 : -2))), pc).map((sq) => ({ ...sq, label: '3' })),
          telegraphSec: 0.65,
          executeSec: 0.3,
        });
        extraRoamPauseSec = 1.8;
        break;
      }

      default:
        break;
    }

    return {
      dangerSquares: Array.from(sqMap.values()),
      leapTarget,
      ramTarget,
      chainSteps,
      extraRoamPauseSec,
    };
  }

  _applyBossStrike(b) {
    const p = this.player;
    const attack = b.activeAttack;
    if (!attack) return;

    // 1. Check if player is inside any '!' danger square
    const playerHit = b.dangerSquares.some((sq) => sq.r === p.r && sq.c === p.c);
    if (playerHit && p.invulnTimer <= 0 && !this._tryConsumeAegisShield(p.r, p.c)) {
      p.hp = Math.max(0, p.hp - b.atk);
      p.invulnTimer = p.hurtInvulnSec;
      this._addEffect('hit_spark', { r: p.r, c: p.c, duration: 0.36 });
      this._addEffect('floating_text', {
        r: p.r,
        c: p.c,
        text: `-${b.atk} HP`,
        color: '#f87171',
        duration: 0.75,
      });
      this.onEvent({ type: 'playerHurt', boss: b, r: p.r, c: p.c, hpLeft: p.hp });

      if (p.hp <= 0) {
        this.status = 'defeat';
        this.onEvent({ type: 'defeat', killer: b });
        return;
      }
    }

    // 2. Apply special biome post-effects
    if (attack.pattern === 'seismic_forge') {
      // Crisol de Escoria leaves 3s active magma embers in its 3x2 crater
      if (this.hazardState && this.hazardState.type === 'volcano') {
        this.hazardState.phase = 'active';
        this.hazardState.squares = b.dangerSquares.map((sq) => ({ r: sq.r, c: sq.c }));
        this.hazardState.timer = attack.emberDurationSec || 3.0;
      }
    } else if (attack.pattern === 'frost_x_beams') {
      const dur = attack.freezeDurationSec || 3.0;
      for (let i = 0; i < b.dangerSquares.length; i++) {
        const sq = b.dangerSquares[i];
        this.frozenTiles.set(`${sq.r},${sq.c}`, { r: sq.r, c: sq.c, ttl: dur });
      }
      this.onEvent({ type: 'iceFreeze', count: b.dangerSquares.length });
    } else if (attack.pattern === 'avalanche_split_2x8') {
      const dur = attack.iceWallDurationSec || 7.5;
      // Leave a temporary wall of 1-hit breakable ice blocks (never trapping player on their square)
      this.iceBlocks = [];
      for (let i = 0; i < b.dangerSquares.length; i++) {
        const sq = b.dangerSquares[i];
        if (sq.r === p.r && sq.c === p.c) continue;
        // Leave alternating crystal wall clusters so player can either break through or flank
        if ((sq.r + sq.c) % 2 === 0) {
          this.iceBlocks.push({
            uid: `ice_${this._uidSeq++}`,
            r: sq.r,
            c: sq.c,
            hp: 1,
            maxHp: 1,
            ttl: dur,
          });
        }
      }
      this.onEvent({ type: 'iceFreeze', count: this.iceBlocks.length });
    }
  }
}
