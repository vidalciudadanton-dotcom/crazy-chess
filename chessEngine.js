/**
 * chessEngine.js
 * Complete standard chess rules engine with extensible Crazy Chess hooks
 * (onBeforeCaptured, onKill, onTurnStart, onTurnEnd), tileEffects, zoneEffects,
 * full JSON snapshot history, FEN import/export, PGN export, and static evaluation.
 */

import {
  CLASSIC_PROMOTIONS,
  EVOLUTION_MAP,
  GOJO_ABILITIES,
  NECROMANCER_ABILITIES,
  PIECE_REGISTRY,
  SOVEREIGN_ABILITIES,
  SUKUNA_ABILITIES,
  VARIANT_PROMOTIONS,
  createPieceInstance,
  getAbilityKillPoints,
  getAnomalyScenarioById,
  getCapturePoints,
  getEnergyReward,
  getFingerReward,
  getPieceTypeByFenChar,
  getSoulSummonCost,
  pieceHasShieldCapability,
} from './pieces.js';

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const TIME_CONTROLS = [
  { id: 'none', label: 'Sin límite', shortLabel: '∞', baseSeconds: 0, incrementSeconds: 0 },
  { id: '1+0', label: 'Bullet 1+0', shortLabel: '1:00', baseSeconds: 60, incrementSeconds: 0 },
  { id: '3+2', label: 'Blitz 3+2', shortLabel: '3:00', baseSeconds: 180, incrementSeconds: 2 },
  { id: '5+0', label: 'Blitz 5+0', shortLabel: '5:00', baseSeconds: 300, incrementSeconds: 0 },
  { id: '10+0', label: 'Rápida 10+0', shortLabel: '10:00', baseSeconds: 600, incrementSeconds: 0 },
  { id: '15+10', label: 'Clásica 15+10', shortLabel: '15:00', baseSeconds: 900, incrementSeconds: 10 },
];

export const TEAM_PRESETS = {
  classic: {
    id: 'classic',
    name: 'Clásico',
    description: 'Ejército oficial FIDE (Torre, Caballo, Alfil, Dama, Rey y 8 Peones).',
    backRank: ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'],
    frontRank: ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P'],
    summary: [
      { type: 'K', count: 1 },
      { type: 'Q', count: 1 },
      { type: 'R', count: 2 },
      { type: 'B', count: 2 },
      { type: 'N', count: 2 },
      { type: 'P', count: 8 },
    ],
  },
  variants_1: {
    id: 'variants_1',
    name: 'Variantes_1',
    description: 'Todas las piezas clásicas sustituidas por sus variantes mejoradas.',
    backRank: ['CH', 'JG', 'DB', 'EM', 'SK', 'DB', 'JG', 'CH'],
    frontRank: ['SP', 'SP', 'SP', 'SP', 'SP', 'SP', 'SP', 'SP'],
    summary: [
      { type: 'SK', count: 1 },
      { type: 'EM', count: 1 },
      { type: 'CH', count: 2 },
      { type: 'DB', count: 2 },
      { type: 'JG', count: 2 },
      { type: 'SP', count: 8 },
    ],
  },
  gojo_squad: {
    id: 'gojo_squad',
    name: 'Gojo-Squad',
    description: 'Satoru Gojo + Rey clásico respaldados por una línea de 8 Superpeones.',
    backRank: [null, null, null, 'G', 'K', null, null, null],
    frontRank: ['SP', 'SP', 'SP', 'SP', 'SP', 'SP', 'SP', 'SP'],
    summary: [
      { type: 'G', count: 1 },
      { type: 'K', count: 1 },
      { type: 'SP', count: 8 },
    ],
  },
  sukuna_squad: {
    id: 'sukuna_squad',
    name: 'Sukuna-Squad',
    description: 'Ryomen Sukuna + Rey clásico respaldados por una línea de 8 Superpeones.',
    backRank: [null, null, null, 'S', 'K', null, null, null],
    frontRank: ['SP', 'SP', 'SP', 'SP', 'SP', 'SP', 'SP', 'SP'],
    summary: [
      { type: 'S', count: 1 },
      { type: 'K', count: 1 },
      { type: 'SP', count: 8 },
    ],
  },
  necromancer_squad: {
    id: 'necromancer_squad',
    name: 'Necromancer-Squad',
    description: 'El Nigromante + Rey clásico respaldados por una línea de 8 Superpeones.',
    backRank: [null, null, null, 'M', 'K', null, null, null],
    frontRank: ['SP', 'SP', 'SP', 'SP', 'SP', 'SP', 'SP', 'SP'],
    summary: [
      { type: 'M', count: 1, note: 'Escudo 1 HP' },
      { type: 'K', count: 1 },
      { type: 'SP', count: 8 },
    ],
  },
  classic_necromancer: {
    id: 'classic_necromancer',
    name: 'Clásico + Nigromante',
    description: 'Ejército clásico sustituyendo la Dama por El Nigromante (con Escudo 1 HP).',
    backRank: ['R', 'N', 'B', 'M', 'K', 'B', 'N', 'R'],
    frontRank: ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P'],
    summary: [
      { type: 'M', count: 1, note: 'Escudo 1 HP' },
      { type: 'K', count: 1 },
      { type: 'R', count: 2 },
      { type: 'B', count: 2 },
      { type: 'N', count: 2 },
      { type: 'P', count: 8 },
    ],
  },
  classic_gojo: {
    id: 'classic_gojo',
    name: 'Clásico + Gojo',
    description: 'Ejército clásico sustituyendo la Dama por Satoru Gojo (empieza sin Escudo; recuperable con RCT Heal).',
    backRank: ['R', 'N', 'B', { type: 'G', forceNoShield: true }, 'K', 'B', 'N', 'R'],
    frontRank: ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P'],
    summary: [
      { type: 'G', count: 1, note: 'Sin escudo' },
      { type: 'K', count: 1 },
      { type: 'R', count: 2 },
      { type: 'B', count: 2 },
      { type: 'N', count: 2 },
      { type: 'P', count: 8 },
    ],
  },
  classic_sukuna: {
    id: 'classic_sukuna',
    name: 'Clásico + Sukuna',
    description: 'Ejército clásico sustituyendo la Dama por Ryomen Sukuna (empieza sin Escudo; recuperable con Shrine).',
    backRank: ['R', 'N', 'B', { type: 'S', forceNoShield: true }, 'K', 'B', 'N', 'R'],
    frontRank: ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P'],
    summary: [
      { type: 'S', count: 1, note: 'Sin escudo' },
      { type: 'K', count: 1 },
      { type: 'R', count: 2 },
      { type: 'B', count: 2 },
      { type: 'N', count: 2 },
      { type: 'P', count: 8 },
    ],
  },
  classic_sovereign: {
    id: 'classic_sovereign',
    name: 'Clásico + Soberano',
    description: 'Mantiene la Dama y sustituye el Alfil y el Caballo de dama por El Soberano en c1/c8 (con Escudo 1 HP).',
    backRank: ['R', null, 'V', 'Q', 'K', 'B', 'N', 'R'],
    frontRank: ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P'],
    summary: [
      { type: 'V', count: 1, note: 'Escudo 1 HP' },
      { type: 'Q', count: 1 },
      { type: 'K', count: 1 },
      { type: 'R', count: 2 },
      { type: 'B', count: 1 },
      { type: 'N', count: 1 },
      { type: 'P', count: 8 },
    ],
  },
  sovereign_squad: {
    id: 'sovereign_squad',
    name: 'Sovereign-Squad',
    description: 'El Soberano + Rey clásico liderando 8 Peones Vanilla listos para ascender.',
    backRank: [null, null, null, 'V', 'K', null, null, null],
    frontRank: ['P', 'P', 'P', 'P', 'P', 'P', 'P', 'P'],
    summary: [
      { type: 'V', count: 1, note: 'Escudo 1 HP' },
      { type: 'K', count: 1 },
      { type: 'P', count: 8 },
    ],
  },
};

export const TEAM_PRESET_LIST = Object.values(TEAM_PRESETS);

export function getTeamPresetById(id) {
  return TEAM_PRESETS[id] || TEAM_PRESETS.classic;
}

export function buildBoardFromPresets(whitePresetId, blackPresetId, { startingEnergy = 0 } = {}) {
  const board = Array.from({ length: 8 }, () => Array(8).fill(null));
  const wPreset = getTeamPresetById(whitePresetId);
  const bPreset = getTeamPresetById(blackPresetId);
  const energy = Math.max(0, Math.min(20, Number(startingEnergy) || 0));

  const spawnSlot = (slot, color) => {
    if (!slot) return null;
    const isObj = typeof slot === 'object';
    const type = isObj ? slot.type : slot;
    if (!type) return null;
    const piece = createPieceInstance(type, color, { hasMoved: false });
    if (energy > 0) {
      if (piece.type === 'S') piece.state.fingers = energy;
      if (piece.type === 'G') piece.state.cursedEnergy = energy;
      if (piece.type === 'M') piece.state.magic = energy;
      if (piece.type === 'V') piece.state.authority = energy;
    }
    if (isObj && slot.forceNoShield) {
      piece.state.shield = false;
      if ('shieldHp' in piece.state) piece.state.shieldHp = 0;
    }
    return piece;
  };

  const placeSide = (preset, color, backRow, frontRow) => {
    for (let c = 0; c < 8; c++) {
      const backPiece = spawnSlot(preset.backRank[c], color);
      if (backPiece) board[backRow][c] = backPiece;
      const frontPiece = spawnSlot(preset.frontRank[c], color);
      if (frontPiece) board[frontRow][c] = frontPiece;
    }
  };

  placeSide(wPreset, 'w', 7, 6);
  placeSide(bPreset, 'b', 0, 1);

  const isRoyalAt = (r, c, color) => {
    const p = board[r][c];
    return Boolean(p && p.color === color && PIECE_REGISTRY[p.type]?.isRoyal);
  };
  const isRookLikeAt = (r, c, color) => {
    const p = board[r][c];
    return Boolean(p && p.color === color && (p.type === 'R' || p.type === 'CH'));
  };

  const castling = {
    wK: isRoyalAt(7, 4, 'w') && isRookLikeAt(7, 7, 'w'),
    wQ: isRoyalAt(7, 4, 'w') && isRookLikeAt(7, 0, 'w'),
    bK: isRoyalAt(0, 4, 'b') && isRookLikeAt(0, 7, 'b'),
    bQ: isRoyalAt(0, 4, 'b') && isRookLikeAt(0, 0, 'b'),
  };

  return { board, castling };
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export function getTimeControlById(id, customTime = null) {
  if (id === 'custom' && customTime) {
    const mins = Math.max(0, Math.min(180, Number(customTime.minutes) || 0));
    const inc = Math.max(0, Math.min(120, Number(customTime.incrementSeconds) || 0));
    if (mins === 0 && inc === 0) {
      return { id: 'custom', label: 'Sin límite', shortLabel: '∞', baseSeconds: 0, incrementSeconds: 0 };
    }
    return {
      id: 'custom',
      label: `Personalizado ${mins}+${inc}`,
      shortLabel: `${mins}:00`,
      baseSeconds: mins * 60,
      incrementSeconds: inc,
    };
  }
  return TIME_CONTROLS.find((tc) => tc.id === id) || TIME_CONTROLS[4];
}

export function coordsToSquare(r, c) {
  return `${FILES[c]}${8 - r}`;
}

export function squareToCoords(sq) {
  if (!sq || sq.length !== 2) return null;
  const c = FILES.indexOf(sq[0]);
  const r = 8 - Number(sq[1]);
  if (c < 0 || c > 7 || Number.isNaN(r) || r < 0 || r > 7) return null;
  return { r, c };
}

export function oppositeColor(color) {
  return color === 'w' ? 'b' : 'w';
}

function inBounds(r, c) {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

/**
 * Parses FEN placement into an 8x8 matrix of stateful piece instances.
 */
export function parseFenToBoard(fen = INITIAL_FEN) {
  const placement = (fen || INITIAL_FEN).trim().split(/\s+/)[0];
  const ranks = placement.split('/');
  const board = [];

  for (let r = 0; r < 8; r++) {
    const row = [];
    const rankStr = ranks[r] || '8';
    for (const ch of rankStr) {
      if (/\d/.test(ch)) {
        const empty = Number(ch);
        for (let i = 0; i < empty; i++) row.push(null);
      } else {
        const isWhite = ch === ch.toUpperCase();
        const type = getPieceTypeByFenChar(ch);
        const color = isWhite ? 'w' : 'b';
        // Infer hasMoved for pawns/super-pawns not on starting rank
        const hasMoved =
          (type === 'P' || type === 'SP') &&
          ((color === 'w' && r !== 6) || (color === 'b' && r !== 1));
        row.push(createPieceInstance(type, color, { hasMoved }));
      }
    }
    while (row.length < 8) row.push(null);
    board.push(row.slice(0, 8));
  }
  return board;
}

function clonePieceFast(p) {
  if (!p) return null;
  const st = p.state;
  const out = {
    id: p.id,
    type: p.type,
    color: p.color,
    hasMoved: p.hasMoved,
    state: st ? { ...st } : {},
  };
  if (p.invulnerable) out.invulnerable = true;
  return out;
}

function cloneAnomalyStateFast(st) {
  if (!st) return null;
  return {
    type: st.type,
    pieceType: st.pieceType,
    r: st.r,
    c: st.c,
    prevR: st.prevR ?? null,
    prevC: st.prevC ?? null,
    moveSeq: st.moveSeq || 0,
    frequency: st.frequency === 2 ? 2 : 1,
    movesSinceAct: st.movesSinceAct || 0,
    lastMoved: {
      w: st.lastMoved?.w ? { ...st.lastMoved.w } : null,
      b: st.lastMoved?.b ? { ...st.lastMoved.b } : null,
    },
  };
}

function cloneBoard(board) {
  const out = new Array(8);
  for (let r = 0; r < 8; r++) {
    const src = board[r];
    const row = new Array(8);
    for (let c = 0; c < 8; c++) {
      row[c] = clonePieceFast(src[c]);
    }
    out[r] = row;
  }
  return out;
}

function cloneTileEffectsFast(list) {
  if (!list || list.length === 0) return [];
  const out = new Array(list.length);
  for (let i = 0; i < list.length; i++) {
    out[i] = { ...list[i] };
  }
  return out;
}

function cloneZoneEffectsFast(list) {
  if (!list || list.length === 0) return [];
  const out = new Array(list.length);
  for (let i = 0; i < list.length; i++) {
    const z = list[i];
    out[i] = {
      id: z.id,
      type: z.type,
      owner: z.owner,
      ownerPieceId: z.ownerPieceId,
      squares: z.squares ? z.squares.slice() : [],
      slashesRemaining: z.slashesRemaining,
      turnsLeft: z.turnsLeft,
      data: z.data ? { ...z.data } : {},
    };
  }
  return out;
}

export function cloneStateFast(snap) {
  return {
    board: cloneBoard(snap.board),
    turn: snap.turn,
    castling: {
      wK: snap.castling.wK,
      wQ: snap.castling.wQ,
      bK: snap.castling.bK,
      bQ: snap.castling.bQ,
    },
    enPassant: snap.enPassant ? { r: snap.enPassant.r, c: snap.enPassant.c } : null,
    halfmoveClock: snap.halfmoveClock,
    fullmoveNumber: snap.fullmoveNumber,
    tileEffects: cloneTileEffectsFast(snap.tileEffects),
    zoneEffects: cloneZoneEffectsFast(snap.zoneEffects),
    whiteTimeMs: snap.whiteTimeMs,
    blackTimeMs: snap.blackTimeMs,
    lastMove: snap.lastMove ? { ...snap.lastMove } : null,
    pendingPostCapture: snap.pendingPostCapture ? { ...snap.pendingPostCapture } : null,
    pendingPostMove: snap.pendingPostMove ? { ...snap.pendingPostMove } : null,
    pendingSovereignPostMove: snap.pendingSovereignPostMove
      ? { ...snap.pendingSovereignPostMove }
      : null,
    pendingMindControl: snap.pendingMindControl ? { ...snap.pendingMindControl } : null,
    // Copy-on-Write: share immutable graveyard & Soul Vault array references across search nodes
    fallenPieces: Array.isArray(snap.fallenPieces) ? snap.fallenPieces : [],
    soulVault: {
      w: Array.isArray(snap.soulVault?.w) ? snap.soulVault.w : [],
      b: Array.isArray(snap.soulVault?.b) ? snap.soulVault.b : [],
    },
    shieldBypassOnLastResort: snap.shieldBypassOnLastResort,
    specialPiecesHaveShield: snap.specialPiecesHaveShield,
    alliedCapturesGrantPoints: snap.alliedCapturesGrantPoints,
    allowVariantPromotion: Boolean(snap.allowVariantPromotion),
    anomalyState: cloneAnomalyStateFast(snap.anomalyState),
    status: snap.status,
    winner: snap.winner,
    statusReason: snap.statusReason,
    positionCounts: { ...(snap.positionCounts || {}) },
    moveSan: snap.moveSan ?? null,
  };
}

export class ChessEngine {
  constructor(config = {}) {
    const legacyOpp = config.opponentId && config.opponentId !== 'local-2p' ? config.opponentId : 'human';
    const whiteController =
      config.whiteController || (config.playerColor === 'b' ? legacyOpp : 'human');
    const blackController =
      config.blackController || (config.playerColor !== 'b' ? legacyOpp : 'human');

    this.config = {
      mode: config.mode || 'classic',
      fromEditor: Boolean(config.fromEditor),
      whiteController,
      blackController,
      opponentId:
        blackController !== 'human'
          ? blackController
          : whiteController !== 'human'
            ? whiteController
            : 'local-2p',
      playerColor: whiteController !== 'human' && blackController === 'human' ? 'b' : 'w',
      timeControlId: config.timeControlId || '10+0',
      customTime: config.customTime ? { ...config.customTime } : null,
      crazyPieces: Array.isArray(config.crazyPieces) ? [...config.crazyPieces] : [],
      whitePreset: config.whitePreset || 'classic',
      blackPreset: config.blackPreset || 'classic',
      anomalyType: config.anomalyType || null,
      anomalyFrequency: Number(config.anomalyFrequency) === 2 ? 2 : 1,
      startingEnergy: Math.max(0, Math.min(20, Number(config.startingEnergy) || 0)),
      shieldBypassOnLastResort: config.shieldBypassOnLastResort !== false,
      specialPiecesHaveShield: config.specialPiecesHaveShield !== false,
      alliedCapturesGrantPoints: config.alliedCapturesGrantPoints !== false,
    };

    this.shieldBypassOnLastResort = this.config.shieldBypassOnLastResort;
    this.specialPiecesHaveShield = this.config.specialPiecesHaveShield;
    this.alliedCapturesGrantPoints = this.config.alliedCapturesGrantPoints;
    this.allowVariantPromotion = false;

    const tc = getTimeControlById(this.config.timeControlId, this.config.customTime);
    this.baseTimeMs = tc.baseSeconds * 1000;
    this.incrementMs = tc.incrementSeconds * 1000;

    this.board = [];
    this.turn = 'w';
    this.castling = { wK: true, wQ: true, bK: true, bQ: true };
    this.enPassant = null; // { r, c } or null
    this.halfmoveClock = 0;
    this.fullmoveNumber = 1;
    this.tileEffects = []; // { square, type: 'blocked'|'hazard', turnsLeft, owner, label }
    this.zoneEffects = []; // { id, squares: [], type, owner, turnsLeft, data }
    this.whiteTimeMs = this.baseTimeMs;
    this.blackTimeMs = this.baseTimeMs;
    this.lastMove = null;
    this.pendingPostCapture = null; // { pieceId, r, c, color } when Gojo can choose a Capture Technique
    this.pendingPostMove = null; // { pieceId, r, c, color } when Necromancer can use Extramove / Launch
    this.pendingSovereignPostMove = null; // { pieceId, r, c, color } when Sovereign can use Royal Aegis / Assault Order
    this.pendingMindControl = null; // { necromancerId, targetR, targetC, targetId, controllerColor, originalColor }
    this.fallenPieces = []; // Global graveyard: { uid, type, originalColor, capturePoints, fromSoulVault }
    this.soulVault = { w: [], b: [] }; // Per-side defeated enemy souls for Necromancer summon
    this._fallenUidSeq = 1;
    this.status = 'playing'; // 'playing' | 'checkmate' | 'stalemate' | 'draw' | 'resigned' | 'timeout' | 'anomaly_kill'
    this.winner = null; // 'w' | 'b' | null
    this.statusReason = '';
    this.positionCounts = {};
    this.anomalyState = null;

    this.snapshots = [];
    this.viewIndex = 0;

    this.loadFen(config.fen || INITIAL_FEN);

    // In Party Anomaly mode without a custom FEN, spawn neutral invulnerable Anomaly on a4 or h5
    if (!config.fen && this.config.mode === 'party_anomaly') {
      const scenario = getAnomalyScenarioById(this.config.anomalyType || 'anomaly_weight');
      const spawnPool = [
        { r: 4, c: 0 }, // a4
        { r: 3, c: 7 }, // h5
      ];
      const spawn = spawnPool[Math.random() < 0.5 ? 0 : 1];
      const anomalyPiece = createPieceInstance(scenario.pieceType, 'neutral', {
        hasMoved: true,
        state: { invulnerable: true, anomalyId: scenario.id },
      });
      anomalyPiece.invulnerable = true;
      this.board[spawn.r][spawn.c] = anomalyPiece;
      this.anomalyState = {
        type: scenario.id,
        pieceType: scenario.pieceType,
        r: spawn.r,
        c: spawn.c,
        prevR: null,
        prevC: null,
        moveSeq: 0,
        frequency: this.config.anomalyFrequency === 2 ? 2 : 1,
        movesSinceAct: 0,
        lastMoved: { w: null, b: null },
      };
      this.positionCounts = { [this.getPositionKey()]: 1 };
      this.snapshots = [this.createSnapshot(null)];
      this.viewIndex = 0;
    }

    // In Party Presets mode without a custom FEN, build board from selected team presets
    if (!config.fen && this.config.mode === 'party_presets') {
      const built = buildBoardFromPresets(this.config.whitePreset, this.config.blackPreset, {
        startingEnergy: this.config.startingEnergy,
      });
      this.board = built.board;
      this.castling = built.castling;
      this.turn = 'w';
      this.enPassant = null;
      this.halfmoveClock = 0;
      this.fullmoveNumber = 1;
      this._applyShieldRuleToBoard(this.board);
      this.allowVariantPromotion = ChessEngine.boardHasVariantPiece(this.board);
      this.positionCounts = { [this.getPositionKey()]: 1 };
      this.snapshots = [this.createSnapshot(null)];
      this.viewIndex = 0;
    }

    // In Crazy Mode without a custom FEN, spawn selected custom / variant pieces symmetrically
    if (!config.fen && this.config.mode === 'crazy') {
      const sel = new Set(this.config.crazyPieces);
      let modified = false;

      if (sel.has('swift_king')) {
        this.board[7][4] = createPieceInstance('SK', 'w');
        this.board[0][4] = createPieceInstance('SK', 'b');
        modified = true;
      }
      if (sel.has('super_pawn')) {
        for (let c = 0; c < 8; c++) {
          this.board[6][c] = createPieceInstance('SP', 'w');
          this.board[1][c] = createPieceInstance('SP', 'b');
        }
        modified = true;
      }
      if (sel.has('jumping_griffin')) {
        this.board[7][1] = createPieceInstance('JG', 'w');
        this.board[7][6] = createPieceInstance('JG', 'w');
        this.board[0][1] = createPieceInstance('JG', 'b');
        this.board[0][6] = createPieceInstance('JG', 'b');
        modified = true;
      }
      if (sel.has('dragon_bishop')) {
        this.board[7][2] = createPieceInstance('DB', 'w');
        this.board[7][5] = createPieceInstance('DB', 'w');
        this.board[0][2] = createPieceInstance('DB', 'b');
        this.board[0][5] = createPieceInstance('DB', 'b');
        modified = true;
      }
      if (sel.has('chancellor')) {
        this.board[7][0] = createPieceInstance('CH', 'w');
        this.board[7][7] = createPieceInstance('CH', 'w');
        this.board[0][0] = createPieceInstance('CH', 'b');
        this.board[0][7] = createPieceInstance('CH', 'b');
        modified = true;
      }
      if (sel.has('emperor')) {
        this.board[7][3] = createPieceInstance('EM', 'w');
        this.board[0][3] = createPieceInstance('EM', 'b');
        modified = true;
      }

      const hasGojo = sel.has('gojo');
      const hasSukuna = sel.has('sukuna');
      const hasNecro = sel.has('necromancer');
      if (hasGojo && hasSukuna) {
        this.board[7][3] = createPieceInstance('G', 'w');
        this.board[0][3] = createPieceInstance('G', 'b');
        this.board[7][2] = createPieceInstance('S', 'w');
        this.board[0][2] = createPieceInstance('S', 'b');
        if (hasNecro) {
          this.board[7][5] = createPieceInstance('M', 'w');
          this.board[0][5] = createPieceInstance('M', 'b');
        }
        modified = true;
      } else if (hasGojo) {
        this.board[7][3] = createPieceInstance('G', 'w');
        this.board[0][3] = createPieceInstance('G', 'b');
        if (hasNecro) {
          this.board[7][2] = createPieceInstance('M', 'w');
          this.board[0][2] = createPieceInstance('M', 'b');
        }
        modified = true;
      } else if (hasSukuna) {
        this.board[7][3] = createPieceInstance('S', 'w');
        this.board[0][3] = createPieceInstance('S', 'b');
        if (hasNecro) {
          this.board[7][2] = createPieceInstance('M', 'w');
          this.board[0][2] = createPieceInstance('M', 'b');
        }
        modified = true;
      } else if (hasNecro) {
        this.board[7][3] = createPieceInstance('M', 'w');
        this.board[0][3] = createPieceInstance('M', 'b');
        modified = true;
      }
      if (sel.has('sovereign')) {
        const col = !hasGojo && !hasSukuna && !hasNecro ? 3 : 5;
        this.board[7][col] = createPieceInstance('V', 'w');
        this.board[0][col] = createPieceInstance('V', 'b');
        modified = true;
      }

      if (modified) {
        this._applyShieldRuleToBoard(this.board);
        this.allowVariantPromotion = ChessEngine.boardHasVariantPiece(this.board);
        this.positionCounts = { [this.getPositionKey()]: 1 };
        this.snapshots = [this.createSnapshot(null)];
        this.viewIndex = 0;
      }
    }
  }

  static boardHasVariantPiece(board) {
    if (!Array.isArray(board)) return false;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r]?.[c];
        if (p && PIECE_REGISTRY[p.type]?.category === 'variant') return true;
      }
    }
    return false;
  }

  areVariantPromotionsEnabled() {
    return Boolean(this.allowVariantPromotion);
  }

  getPromotionChoices() {
    return this.areVariantPromotionsEnabled() ? VARIANT_PROMOTIONS : CLASSIC_PROMOTIONS;
  }

  getPieceShieldHp(piece) {
    if (!this.specialPiecesHaveShield || !piece || PIECE_REGISTRY[piece.type]?.isRoyal) return 0;
    const st = piece.state || {};
    if (typeof st.shieldHp === 'number') return Math.max(0, st.shieldHp);
    return st.shield === true ? 1 : 0;
  }

  decrementPieceShield(piece) {
    if (!piece || !piece.state) return 0;
    if (typeof piece.state.shieldHp === 'number') {
      piece.state.shieldHp = Math.max(0, piece.state.shieldHp - 1);
      piece.state.shield = piece.state.shieldHp > 0;
      return piece.state.shieldHp;
    }
    piece.state.shield = false;
    return 0;
  }

  _applyShieldRuleToBoard(board = this.board) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r]?.[c];
        if (!p || !pieceHasShieldCapability(p.type)) continue;
        if (!p.state) p.state = {};
        const maxHp = PIECE_REGISTRY[p.type]?.shieldMaxHp || 1;
        if (!this.specialPiecesHaveShield) {
          p.state.shield = false;
          if (maxHp > 1 || 'shieldHp' in p.state) {
            p.state.shieldHp = 0;
            p.state.shieldMaxHp = maxHp;
          }
        } else {
          if (maxHp > 1) {
            p.state.shieldMaxHp = maxHp;
            if (typeof p.state.shieldHp !== 'number') p.state.shieldHp = maxHp;
            p.state.shield = p.state.shieldHp > 0;
          } else if (typeof p.state.shield !== 'boolean') {
            p.state.shield = true;
          }
        }
      }
    }
  }

  /* ========================================================================
     Snapshot & Persistence
     ======================================================================== */

  createSnapshot(moveSan = null) {
    return {
      board: cloneBoard(this.board),
      turn: this.turn,
      castling: {
        wK: this.castling.wK,
        wQ: this.castling.wQ,
        bK: this.castling.bK,
        bQ: this.castling.bQ,
      },
      enPassant: this.enPassant ? { r: this.enPassant.r, c: this.enPassant.c } : null,
      halfmoveClock: this.halfmoveClock,
      fullmoveNumber: this.fullmoveNumber,
      tileEffects: cloneTileEffectsFast(this.tileEffects),
      zoneEffects: cloneZoneEffectsFast(this.zoneEffects),
      whiteTimeMs: this.whiteTimeMs,
      blackTimeMs: this.blackTimeMs,
      lastMove: this.lastMove ? { ...this.lastMove } : null,
      pendingPostCapture: this.pendingPostCapture ? { ...this.pendingPostCapture } : null,
      pendingPostMove: this.pendingPostMove ? { ...this.pendingPostMove } : null,
      pendingSovereignPostMove: this.pendingSovereignPostMove
        ? { ...this.pendingSovereignPostMove }
        : null,
      pendingMindControl: this.pendingMindControl ? { ...this.pendingMindControl } : null,
      // Copy-on-Write references (cloned only on capture, summon, or revive)
      fallenPieces: this.fallenPieces,
      soulVault: {
        w: this.soulVault.w,
        b: this.soulVault.b,
      },
      shieldBypassOnLastResort: this.shieldBypassOnLastResort,
      specialPiecesHaveShield: this.specialPiecesHaveShield,
      alliedCapturesGrantPoints: this.alliedCapturesGrantPoints,
      allowVariantPromotion: Boolean(this.allowVariantPromotion),
      anomalyState: cloneAnomalyStateFast(this.anomalyState),
      status: this.status,
      winner: this.winner,
      statusReason: this.statusReason,
      positionCounts: { ...this.positionCounts },
      moveSan,
    };
  }

  restoreFromSnapshot(snap) {
    this.board = cloneBoard(snap.board);
    this.turn = snap.turn;
    this.castling = {
      wK: snap.castling.wK,
      wQ: snap.castling.wQ,
      bK: snap.castling.bK,
      bQ: snap.castling.bQ,
    };
    this.enPassant = snap.enPassant ? { r: snap.enPassant.r, c: snap.enPassant.c } : null;
    this.halfmoveClock = snap.halfmoveClock;
    this.fullmoveNumber = snap.fullmoveNumber;
    this.tileEffects = cloneTileEffectsFast(snap.tileEffects);
    this.zoneEffects = cloneZoneEffectsFast(snap.zoneEffects);
    this.whiteTimeMs = snap.whiteTimeMs;
    this.blackTimeMs = snap.blackTimeMs;
    this.lastMove = snap.lastMove ? { ...snap.lastMove } : null;
    this.pendingPostCapture = snap.pendingPostCapture ? { ...snap.pendingPostCapture } : null;
    this.pendingPostMove = snap.pendingPostMove ? { ...snap.pendingPostMove } : null;
    this.pendingSovereignPostMove = snap.pendingSovereignPostMove
      ? { ...snap.pendingSovereignPostMove }
      : null;
    this.pendingMindControl = snap.pendingMindControl ? { ...snap.pendingMindControl } : null;
    this.fallenPieces = Array.isArray(snap.fallenPieces) ? snap.fallenPieces : [];
    this.soulVault = {
      w: Array.isArray(snap.soulVault?.w) ? snap.soulVault.w : [],
      b: Array.isArray(snap.soulVault?.b) ? snap.soulVault.b : [],
    };
    if (typeof snap.shieldBypassOnLastResort === 'boolean') {
      this.shieldBypassOnLastResort = snap.shieldBypassOnLastResort;
      this.config.shieldBypassOnLastResort = snap.shieldBypassOnLastResort;
    }
    if (typeof snap.specialPiecesHaveShield === 'boolean') {
      this.specialPiecesHaveShield = snap.specialPiecesHaveShield;
      this.config.specialPiecesHaveShield = snap.specialPiecesHaveShield;
    }
    if (typeof snap.alliedCapturesGrantPoints === 'boolean') {
      this.alliedCapturesGrantPoints = snap.alliedCapturesGrantPoints;
      this.config.alliedCapturesGrantPoints = snap.alliedCapturesGrantPoints;
    }
    if (typeof snap.allowVariantPromotion === 'boolean') {
      this.allowVariantPromotion = snap.allowVariantPromotion;
    }
    this.anomalyState = cloneAnomalyStateFast(snap.anomalyState);
    this.status = snap.status || 'playing';
    this.winner = snap.winner || null;
    this.statusReason = snap.statusReason || '';
    this.positionCounts = { ...(snap.positionCounts || {}) };
  }

  getViewedSnapshot() {
    return this.snapshots[this.viewIndex] || this.createSnapshot(null);
  }

  isViewingLive() {
    return this.viewIndex === this.snapshots.length - 1;
  }

  setViewIndex(idx) {
    const clamped = Math.max(0, Math.min(this.snapshots.length - 1, idx));
    this.viewIndex = clamped;
    return this.getViewedSnapshot();
  }

  undo() {
    if (this.snapshots.length <= 1) return false;
    this.snapshots.pop();
    const prev = this.snapshots[this.snapshots.length - 1];
    this.restoreFromSnapshot(prev);
    this.viewIndex = this.snapshots.length - 1;
    return true;
  }

  exportStateJson() {
    // Sync current clocks into latest snapshot before exporting
    if (this.snapshots.length > 0) {
      const latest = this.snapshots[this.snapshots.length - 1];
      latest.whiteTimeMs = this.whiteTimeMs;
      latest.blackTimeMs = this.blackTimeMs;
      latest.status = this.status;
      latest.winner = this.winner;
      latest.statusReason = this.statusReason;
    }
    return {
      version: 2,
      config: structuredClone(this.config),
      snapshots: structuredClone(this.snapshots),
      updatedAt: Date.now(),
    };
  }

  static fromStateJson(data) {
    if (!data || !data.config) return null;
    const engine = new ChessEngine(data.config);
    if (Array.isArray(data.snapshots) && data.snapshots.length > 0) {
      engine.snapshots = data.snapshots.map((s) => cloneStateFast(s));
      engine.viewIndex = engine.snapshots.length - 1;
      engine.restoreFromSnapshot(engine.snapshots[engine.viewIndex]);
    } else if (data.fen) {
      engine.loadFen(data.fen);
    }
    return engine;
  }

  /* ========================================================================
     FEN Import / Export & PGN Export
     ======================================================================== */

  loadFen(fen) {
    const parts = (fen || INITIAL_FEN).trim().split(/\s+/);
    if (parts.length < 1 || parts[0].split('/').length !== 8) {
      throw new Error('FEN inválido: debe contener 8 filas separadas por "/".');
    }

    this.board = parseFenToBoard(parts[0]);
    this._applyShieldRuleToBoard(this.board);
    this.turn = parts[1] === 'b' ? 'b' : 'w';

    const castlingStr = parts[2] || '-';
    this.castling = {
      wK: castlingStr.includes('K'),
      wQ: castlingStr.includes('Q'),
      bK: castlingStr.includes('k'),
      bQ: castlingStr.includes('q'),
    };

    // Sync hasMoved for kings/rooks based on castling availability
    if (!this.castling.wK && !this.castling.wQ && this.board[7][4]?.type === 'K') {
      this.board[7][4].hasMoved = true;
    }
    if (!this.castling.bK && !this.castling.bQ && this.board[0][4]?.type === 'K') {
      this.board[0][4].hasMoved = true;
    }

    this.enPassant = parts[3] && parts[3] !== '-' ? squareToCoords(parts[3]) : null;
    this.halfmoveClock = Number.isFinite(Number(parts[4])) ? Number(parts[4]) : 0;
    this.fullmoveNumber = Number.isFinite(Number(parts[5])) && Number(parts[5]) > 0 ? Number(parts[5]) : 1;

    this.tileEffects = [];
    this.zoneEffects = [];
    this.lastMove = null;
    this.pendingPostCapture = null;
    this.pendingPostMove = null;
    this.pendingSovereignPostMove = null;
    this.pendingMindControl = null;
    this.fallenPieces = [];
    this.soulVault = { w: [], b: [] };
    this.status = 'playing';
    this.winner = null;
    this.statusReason = '';
    this.positionCounts = {};
    this.allowVariantPromotion = ChessEngine.boardHasVariantPiece(this.board);

    const key = this.getPositionKey();
    this.positionCounts[key] = 1;
    this._updateGameEndStatus();

    this.snapshots = [this.createSnapshot(null)];
    this.viewIndex = 0;
  }

  /**
   * Loads a custom board position (from the Position Editor) preserving piece
   * objects, turn, and sanitized castling rights, and creates snapshot #0.
   */
  loadCustomPosition({ board, turn = 'w', castling = {} }) {
    this.board = cloneBoard(board);
    this._applyShieldRuleToBoard(this.board);
    this.turn = turn === 'b' ? 'b' : 'w';

    // Only allow castling rights when the corresponding royal King & Rook/Chancellor are on home squares
    const wKingHome = PIECE_REGISTRY[this.board[7][4]?.type]?.isRoyal && this.board[7][4]?.color === 'w';
    const bKingHome = PIECE_REGISTRY[this.board[0][4]?.type]?.isRoyal && this.board[0][4]?.color === 'b';
    const isRookLike = (p, color) => p && p.color === color && (p.type === 'R' || p.type === 'CH');

    this.castling = {
      wK: Boolean(castling.wK && wKingHome && isRookLike(this.board[7][7], 'w')),
      wQ: Boolean(castling.wQ && wKingHome && isRookLike(this.board[7][0], 'w')),
      bK: Boolean(castling.bK && bKingHome && isRookLike(this.board[0][7], 'b')),
      bQ: Boolean(castling.bQ && bKingHome && isRookLike(this.board[0][0], 'b')),
    };

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
        if (!p) continue;
        if (p.type === 'P' || p.type === 'SP') {
          p.hasMoved = (p.color === 'w' && r !== 6) || (p.color === 'b' && r !== 1);
        } else if (PIECE_REGISTRY[p.type]?.isRoyal) {
          p.hasMoved = p.color === 'w'
            ? !(this.castling.wK || this.castling.wQ)
            : !(this.castling.bK || this.castling.bQ);
        } else if (p.type === 'R' || p.type === 'CH') {
          p.hasMoved = false;
        }
      }
    }

    this.enPassant = null;
    this.halfmoveClock = 0;
    this.fullmoveNumber = 1;
    this.tileEffects = [];
    this.zoneEffects = [];
    this.lastMove = null;
    this.pendingPostCapture = null;
    this.pendingPostMove = null;
    this.pendingSovereignPostMove = null;
    this.pendingMindControl = null;
    this.fallenPieces = [];
    this.soulVault = { w: [], b: [] };
    this.status = 'playing';
    this.winner = null;
    this.statusReason = '';
    this.positionCounts = {};
    this.allowVariantPromotion = ChessEngine.boardHasVariantPiece(this.board);

    const key = this.getPositionKey();
    this.positionCounts[key] = 1;
    this._updateGameEndStatus();

    this.snapshots = [this.createSnapshot(null)];
    this.viewIndex = 0;
  }

  /**
   * Validates a custom board position before starting a match.
   */
  static validateCustomPosition(board, turn = 'w') {
    let whiteKings = 0;
    let blackKings = 0;
    let pawnOnEdge = false;

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board?.[r]?.[c];
        if (!p) continue;
        if (PIECE_REGISTRY[p.type]?.isRoyal) {
          if (p.color === 'w') whiteKings++;
          else blackKings++;
        }
        if ((p.type === 'P' || p.type === 'SP') && (r === 0 || r === 7)) {
          pawnOnEdge = true;
        }
      }
    }

    if (whiteKings !== 1) {
      return {
        valid: false,
        error: `Las Blancas deben tener exactamente 1 Rey (actualmente hay ${whiteKings}).`,
      };
    }
    if (blackKings !== 1) {
      return {
        valid: false,
        error: `Las Negras deben tener exactamente 1 Rey (actualmente hay ${blackKings}).`,
      };
    }
    if (pawnOnEdge) {
      return {
        valid: false,
        error: 'No puede haber peones colocados en la primera ni en la octava fila.',
      };
    }

    const tempEngine = new ChessEngine();
    tempEngine.board = cloneBoard(board);
    const nonMovingColor = oppositeColor(turn === 'b' ? 'b' : 'w');
    if (tempEngine.isKingInCheck(nonMovingColor, tempEngine.board)) {
      const sideLabel = nonMovingColor === 'w' ? 'Blancas' : 'Negras';
      return {
        valid: false,
        error: `Posición ilegal: las ${sideLabel} no tienen el turno pero su Rey ya está en jaque.`,
      };
    }

    return { valid: true, error: '' };
  }

  toFen(board = this.board, turn = this.turn, castling = this.castling, enPassant = this.enPassant) {
    const rows = [];
    for (let r = 0; r < 8; r++) {
      let empty = 0;
      let str = '';
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p) {
          empty++;
        } else {
          if (empty > 0) {
            str += empty;
            empty = 0;
          }
          const ch = PIECE_REGISTRY[p.type]?.fenChar || p.type.toLowerCase();
          str += p.color === 'w' ? ch.toUpperCase() : ch.toLowerCase();
        }
      }
      if (empty > 0) str += empty;
      rows.push(str);
    }

    let cStr = '';
    if (castling.wK) cStr += 'K';
    if (castling.wQ) cStr += 'Q';
    if (castling.bK) cStr += 'k';
    if (castling.bQ) cStr += 'q';
    if (!cStr) cStr = '-';

    const epStr = enPassant ? coordsToSquare(enPassant.r, enPassant.c) : '-';
    return `${rows.join('/')} ${turn} ${cStr} ${epStr} ${this.halfmoveClock} ${this.fullmoveNumber}`;
  }

  getPositionKey() {
    const fenParts = this.toFen().split(' ');
    const baseKey = fenParts.slice(0, 4).join(' ');
    const extras = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.board[r]?.[c];
        if (!p) continue;
        const hp = this.getPieceShieldHp(p);
        const st = p.state || {};
        const pts =
          p.type === 'S'
            ? Number(st.fingers) || 0
            : p.type === 'G'
              ? Number(st.cursedEnergy) || 0
              : p.type === 'M'
                ? Number(st.magic) || 0
                : p.type === 'V'
                  ? Number(st.authority) || 0
                  : -1;
        const frac = Number(st.fractureStacks) || 0;
        if (hp > 0 || pts >= 0 || frac > 0) {
          extras.push(`${r}${c}:${hp}:${pts >= 0 ? pts : ''}:${frac > 0 ? 'f' + frac : ''}`);
        }
      }
    }
    if (this.anomalyState) {
      extras.push(
        `AN:${this.anomalyState.type}:${this.anomalyState.r}${this.anomalyState.c}:${this.anomalyState.movesSinceAct || 0}/${this.anomalyState.frequency || 1}`
      );
    }
    return extras.length > 0 ? `${baseKey} | ${extras.join(',')}` : baseKey;
  }

  toPgn(meta = {}) {
    const result =
      this.status === 'checkmate' ||
      this.status === 'resigned' ||
      this.status === 'timeout' ||
      this.status === 'anomaly_kill'
        ? this.winner === 'w'
          ? '1-0'
          : '0-1'
        : this.status === 'stalemate' || this.status === 'draw'
          ? '1/2-1/2'
          : '*';

    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '.');
    const headers = [
      `[Event "${meta.event || 'Crazy Chess Local'}"]`,
      `[Site "Crazy Chess"]`,
      `[Date "${dateStr}"]`,
      `[White "${meta.white || 'Blancas'}"]`,
      `[Black "${meta.black || 'Negras'}"]`,
      `[Result "${result}"]`,
    ];

    const startSnap = this.snapshots[0];
    if (startSnap) {
      const startFen = this.toFen(startSnap.board, startSnap.turn, startSnap.castling, startSnap.enPassant);
      if (startFen.split(' ').slice(0, 4).join(' ') !== INITIAL_FEN.split(' ').slice(0, 4).join(' ')) {
        headers.push(`[SetUp "1"]`, `[FEN "${startFen}"]`);
      }
    }

    const moveTokens = [];
    for (let i = 1; i < this.snapshots.length; i++) {
      const san = this.snapshots[i].moveSan;
      if (!san) continue;
      if (i % 2 === 1) {
        moveTokens.push(`${Math.ceil(i / 2)}. ${san}`);
      } else {
        moveTokens.push(san);
      }
    }
    moveTokens.push(result);

    return `${headers.join('\n')}\n\n${moveTokens.join(' ')}`;
  }

  /* ========================================================================
     Tile Effects, Zone Effects & Piece Lifecycle Hooks
     ======================================================================== */

  addTileEffect(effect) {
    this.tileEffects.push({
      square: effect.square,
      type: effect.type || 'blocked',
      turnsLeft: effect.turnsLeft ?? 2,
      owner: effect.owner || this.turn,
      label: effect.label || '',
    });
  }

  addZoneEffect(zone) {
    this.zoneEffects.push({
      id: zone.id || `zone_${Date.now()}`,
      squares: [...(zone.squares || [])],
      type: zone.type || 'aura',
      owner: zone.owner || this.turn,
      turnsLeft: zone.turnsLeft ?? null,
      data: structuredClone(zone.data || {}),
    });
  }

  isSquareBlocked(r, c, tileEffects = this.tileEffects) {
    const sq = coordsToSquare(r, c);
    return tileEffects.some((eff) => eff.square === sq && eff.type === 'blocked');
  }

  isSquareForbiddenForColor(r, c, color, tileEffects = this.tileEffects) {
    const sq = coordsToSquare(r, c);
    return tileEffects.some((eff) => eff.square === sq && eff.type === 'blocked');
  }

  _findPieceById(pieceId, board = this.board) {
    if (!pieceId) return null;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.id === pieceId) return { piece: p, r, c };
      }
    }
    return null;
  }

  _addSukunaFingers(sukuna, amount) {
    if (!sukuna || sukuna.type !== 'S' || amount <= 0) return { gained: 0, rawReward: 0, total: 0, maxCap: 20 };
    if (!sukuna.state) sukuna.state = { fingers: 0, shield: this.specialPiecesHaveShield };
    const before = Number(sukuna.state.fingers) || 0;
    const after = Math.min(20, before + amount);
    sukuna.state.fingers = after;
    return { gained: after - before, rawReward: amount, total: after, maxCap: 20 };
  }

  /**
   * Parameterized 8-direction Queen projectile ray tracer (never jumps over pieces).
   * - `maxRange`: maximum distance in squares (8 for full-board Fuga, 6 for Gojo Blue).
   * - `requireHit`: if true, directions with no piece within `maxRange` return null.
   */
  static traceProjectileRay(originR, originC, dir, board = null, { maxRange = 8, requireHit = false } = {}) {
    const dr = Math.sign(dir?.dr || 0);
    const dc = Math.sign(dir?.dc || 0);
    if (dr === 0 && dc === 0) return null;

    const ray = [];
    let impact = null;
    let hitPiece = null;
    const limit = Math.max(1, Number(maxRange) || 8);

    for (let step = 1; step <= limit; step++) {
      const nr = originR + dr * step;
      const nc = originC + dc * step;
      if (!inBounds(nr, nc)) break;
      ray.push({ r: nr, c: nc });
      const occ = board?.[nr]?.[nc] || null;
      if (occ) {
        impact = { r: nr, c: nc };
        hitPiece = occ;
        break;
      }
    }

    if (ray.length === 0) return null;
    if (!impact) {
      if (requireHit) return null;
      impact = ray[ray.length - 1];
    }

    return { dir: { dr, dc }, ray, impact, hitPiece };
  }

  /**
   * Traces a Fuga fire-arrow ray from Sukuna in one of the 8 Queen directions (full board).
   * Stops at the FIRST piece encountered (allied or enemy) without jumping, or at
   * the board edge if the ray is clear. Returns the ray path, impact square, and 3x3 AoE.
   */
  static traceFugaRay(sukunaR, sukunaC, dir, board = null) {
    const base = ChessEngine.traceProjectileRay(sukunaR, sukunaC, dir, board, {
      maxRange: 8,
      requireHit: false,
    });
    if (!base) return null;

    const area = [];
    for (let ar = -1; ar <= 1; ar++) {
      for (let ac = -1; ac <= 1; ac++) {
        const tr = base.impact.r + ar;
        const tc = base.impact.c + ac;
        if (inBounds(tr, tc)) area.push({ r: tr, c: tc });
      }
    }

    return { ...base, area };
  }

  static getAllFugaRays(sukunaR, sukunaC, board = null) {
    const dirs = [
      { dr: -1, dc: 0 }, { dr: 1, dc: 0 }, { dr: 0, dc: -1 }, { dr: 0, dc: 1 },
      { dr: -1, dc: -1 }, { dr: -1, dc: 1 }, { dr: 1, dc: -1 }, { dr: 1, dc: 1 },
    ];
    const rays = [];
    for (const dir of dirs) {
      const traced = ChessEngine.traceFugaRay(sukunaR, sukunaC, dir, board);
      if (traced) rays.push(traced);
    }
    return rays;
  }

  /**
   * Traces Gojo's Red (5 PTS, direct turn action) directional projectile in one of the 8 Queen directions:
   * - Max range: 6 squares without jumping over pieces.
   * - Must hit a piece within those 6 squares (otherwise direction is not selectable).
   * - Detonates a 4-square directional pattern: impact + 1 square behind along the ray
   *   (may land on the 7th square if impact was at distance 6) + 2 lateral squares perpendicular to the ray.
   */
  static traceGojoRedRay(gojoR, gojoC, dir, board = null) {
    const maxRange = GOJO_ABILITIES.red?.maxRange || 6;
    const base = ChessEngine.traceProjectileRay(gojoR, gojoC, dir, board, {
      maxRange,
      requireHit: true,
    });
    if (!base) return null;

    const { dr, dc } = base.dir;
    const { r: ir, c: ic } = base.impact;
    const rawArea = [
      { r: ir, c: ic },                 // Impact square
      { r: ir + dr, c: ic + dc },       // 1 square behind along shot angle
      { r: ir - dc, c: ic + dr },       // Lateral side 1 perpendicular to angle
      { r: ir + dc, c: ic - dr },       // Lateral side 2 perpendicular to angle
    ];
    const area = rawArea.filter((sq) => inBounds(sq.r, sq.c));
    return { ...base, area };
  }

  static getAllGojoRedRays(gojoR, gojoC, board = null) {
    const dirs = [
      { dr: -1, dc: 0 }, { dr: 1, dc: 0 }, { dr: 0, dc: -1 }, { dr: 0, dc: 1 },
      { dr: -1, dc: -1 }, { dr: -1, dc: 1 }, { dr: 1, dc: -1 }, { dr: 1, dc: 1 },
    ];
    const rays = [];
    for (const dir of dirs) {
      const traced = ChessEngine.traceGojoRedRay(gojoR, gojoC, dir, board);
      if (traced) rays.push(traced);
    }
    return rays;
  }

  /**
   * Computes the target squares for any of Sukuna's 3 active abilities.
   * Used both by castAbility() and by boardView.js for live targeting preview.
   */
  static getAbilitySquares(sukunaR, sukunaC, abilityId, target = null, board = null) {
    const squares = [];
    if (abilityId === 'dismantle' && target) {
      const dr = Math.sign(target.dr || 0);
      const dc = Math.sign(target.dc || 0);
      if (dr === 0 && dc === 0) return squares;
      for (let step = 1; step <= 4; step++) {
        const nr = sukunaR + dr * step;
        const nc = sukunaC + dc * step;
        if (!inBounds(nr, nc)) break;
        squares.push({ r: nr, c: nc });
      }
    } else if (abilityId === 'fuga' && target) {
      if (typeof target.dr === 'number' || typeof target.dc === 'number') {
        const traced = ChessEngine.traceFugaRay(sukunaR, sukunaC, target, board);
        return traced ? traced.area : [];
      }
      if (inBounds(target.r, target.c)) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = target.r + dr;
            const nc = target.c + dc;
            if (inBounds(nr, nc)) squares.push({ r: nr, c: nc });
          }
        }
      }
    } else if (abilityId === 'shrine') {
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const nr = sukunaR + dr;
          const nc = sukunaC + dc;
          if (inBounds(nr, nc)) squares.push({ r: nr, c: nc });
        }
      }
    }
    return squares;
  }

  _addGojoEnergy(gojo, amount) {
    if (!gojo || gojo.type !== 'G' || amount <= 0) return { gained: 0, rawReward: 0, total: 0, maxCap: 20 };
    if (!gojo.state) gojo.state = { cursedEnergy: 0, maxCursedEnergy: 20, shield: this.specialPiecesHaveShield };
    const maxCap = Number(gojo.state.maxCursedEnergy) || 20;
    const before = Number(gojo.state.cursedEnergy) || 0;
    const after = Math.min(maxCap, before + amount);
    gojo.state.cursedEnergy = after;
    return { gained: after - before, rawReward: amount, total: after, maxCap };
  }

  /**
   * Returns Gojo's own square plus all in-bounds adjacent squares (King-range, Chebyshev <= 1).
   */
  static getGojoAdjacentCenters(gr, gc) {
    const centers = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const r = gr + dr;
        const c = gc + dc;
        if (inBounds(r, c)) centers.push({ r, c });
      }
    }
    return centers;
  }

  /**
   * Computes square areas for Satoru Gojo's Capture Techniques:
   * - Odd sizes (3x3 Blue, 5x5 Purple): centered on any King-adjacent square (centerR, centerC)
   *   within Chebyshev distance <= 1 from Gojo (gr, gc).
   * - Even sizes (if any): quadrant-selectable via cursor relative to Gojo.
   */
  static getGojoAreaSquares(gr, gc, size, centerR = gr, centerC = gc) {
    if (!size || size <= 0) return [];
    const squares = [];

    if (size % 2 === 1) {
      if (
        !inBounds(centerR, centerC) ||
        Math.max(Math.abs(centerR - gr), Math.abs(centerC - gc)) > 1
      ) {
        return [];
      }
      const radius = Math.floor(size / 2);
      for (let dr = -radius; dr <= radius; dr++) {
        for (let dc = -radius; dc <= radius; dc++) {
          const r = centerR + dr;
          const c = centerC + dc;
          if (inBounds(r, c)) squares.push({ r, c });
        }
      }
      return squares;
    }

    const half = size / 2;
    const dy = centerR >= gr ? 0 : -1;
    const dx = centerC >= gc ? 0 : -1;
    const topR = gr - (half - 1) + dy;
    const leftC = gc - (half - 1) + dx;

    for (let r = topR; r < topR + size; r++) {
      for (let c = leftC; c < leftC + size; c++) {
        if (inBounds(r, c)) squares.push({ r, c });
      }
    }
    return squares;
  }

  hasAvailableGojoTechnique(piece) {
    if (!piece || piece.type !== 'G') return false;
    const energy = Number(piece.state?.cursedEnergy) || 0;
    const hasShield = Boolean(piece.state?.shield);
    // Only post-capture techniques: Blue (10), RCT Heal (15), Purple (20)
    return (
      energy >= GOJO_ABILITIES.blue.cost ||
      energy >= GOJO_ABILITIES.purple.cost ||
      (this.specialPiecesHaveShield && !hasShield && energy >= GOJO_ABILITIES.rct.cost)
    );
  }

  /**
   * Centralized ability / tile-effect hit resolver:
   * - All Kings (Vanilla King & Swift King, allied or enemy) are ALWAYS immune.
   * - By default ignores allied pieces unless `options.affectAllies` is true (e.g. Fuga & Fire).
   * - If the target has an active universal Shield (`state.shield === true`), the shield absorbs
   *   the hit and breaks (`state.shield = false`), the target survives, no bounce occurs,
   *   and no Fingers/PTS are awarded.
   * - Otherwise, the target is eliminated normally.
   */
  _recordFallenPiece(victim, killerColor) {
    if (!victim || PIECE_REGISTRY[victim.type]?.isRoyal) return;
    const origColor = victim.state?.isZombie
      ? victim.state.originalColor || victim.color
      : victim.color;
    const cp = getCapturePoints(victim.type);
    const fromSoulVault = Boolean(victim.state?.summonedFromVault);
    const uid = `fallen_${this._fallenUidSeq++}`;

    this.fallenPieces = [
      ...this.fallenPieces,
      {
        uid,
        type: victim.type,
        originalColor: origColor,
        capturePoints: cp,
        fromSoulVault,
      },
    ];

    // Add defeated enemy piece to killerColor's Soul Vault (Copy-on-Write; never duplicate vault Zombies)
    if (killerColor && victim.color !== killerColor && !fromSoulVault) {
      const prevVault = this.soulVault[killerColor] || [];
      this.soulVault = {
        ...this.soulVault,
        [killerColor]: [
          ...prevVault,
          {
            uid,
            type: victim.type,
            originalColor: origColor,
            capturePoints: cp,
            cost: getSoulSummonCost(victim.type),
          },
        ],
      };
    }
  }

  _addNecromancerMagic(necro, amount) {
    if (!necro || necro.type !== 'M' || amount <= 0) {
      return { gained: 0, rawReward: 0, total: 0, maxCap: 20 };
    }
    if (!necro.state) {
      necro.state = {
        magic: 0,
        maxMagic: 20,
        shield: this.specialPiecesHaveShield,
        shieldHp: this.specialPiecesHaveShield ? 1 : 0,
        shieldMaxHp: 1,
      };
    }
    const maxCap = Number(necro.state.maxMagic) || 20;
    const before = Number(necro.state.magic) || 0;
    const after = Math.min(maxCap, before + amount);
    necro.state.magic = after;
    return { gained: after - before, rawReward: amount, total: after, maxCap };
  }

  _addSovereignAuthority(sov, amount) {
    if (!sov || sov.type !== 'V' || amount <= 0) {
      return { gained: 0, rawReward: 0, total: 0, maxCap: 20 };
    }
    if (!sov.state) {
      sov.state = {
        authority: 0,
        maxAuthority: 20,
        shield: this.specialPiecesHaveShield,
        shieldHp: this.specialPiecesHaveShield ? 1 : 0,
        shieldMaxHp: 1,
      };
    }
    const maxCap = Number(sov.state.maxAuthority) || 20;
    const before = Number(sov.state.authority) || 0;
    const after = Math.min(maxCap, before + amount);
    sov.state.authority = after;
    return { gained: after - before, rawReward: amount, total: after, maxCap };
  }

  _awardAlliedSuperPiecesPoints(color, amount, excludePieceId = null) {
    const gains = [];
    if (!this.alliedCapturesGrantPoints || amount <= 0) return gains;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const ally = this.board[r]?.[c];
        if (!ally || ally.color !== color || (excludePieceId && ally.id === excludePieceId)) continue;
        if (ally.type === 'S') {
          gains.push({ r, c, type: 'S', allied: true, ...this._addSukunaFingers(ally, amount) });
        } else if (ally.type === 'G') {
          gains.push({ r, c, type: 'G', allied: true, ...this._addGojoEnergy(ally, amount) });
        } else if (ally.type === 'M') {
          gains.push({ r, c, type: 'M', allied: true, ...this._addNecromancerMagic(ally, amount) });
        } else if (ally.type === 'V') {
          gains.push({ r, c, type: 'V', allied: true, ...this._addSovereignAuthority(ally, amount) });
        }
      }
    }
    return gains;
  }

  static getCommandRangeSquares(r, c) {
    const out = [];
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        if (dr === 0 && dc === 0) continue;
        const absR = Math.abs(dr);
        const absC = Math.abs(dc);
        const isAdjacent = Math.max(absR, absC) === 1;
        const isKnight = (absR === 2 && absC === 1) || (absR === 1 && absC === 2);
        if (!isAdjacent && !isKnight) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc)) out.push({ r: nr, c: nc });
      }
    }
    return out;
  }

  static getGloryAreaSquares(r, c) {
    const out = [];
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc)) out.push({ r: nr, c: nc });
      }
    }
    return out;
  }

  evolvePieceToVariant(piece) {
    if (!piece) return false;
    const def = PIECE_REGISTRY[piece.type];
    if (!def || def.category !== 'vanilla' || def.isRoyal) return false;
    const evolvedType = EVOLUTION_MAP[piece.type];
    if (!evolvedType) return false;
    piece.type = evolvedType;
    if (!piece.state) piece.state = {};
    piece.state.isExalted = true;
    return true;
  }

  getSovereignAscensionTargets(sovR, sovC, color, board = this.board) {
    return ChessEngine.getCommandRangeSquares(sovR, sovC).filter((sq) => {
      const p = board[sq.r]?.[sq.c];
      return Boolean(p && p.color === color && PIECE_REGISTRY[p.type]?.category === 'vanilla' && !PIECE_REGISTRY[p.type]?.isRoyal);
    });
  }

  getSovereignAegisTargets(sovR, sovC, color, board = this.board, mode = 'post_move') {
    if (!this.specialPiecesHaveShield) return [];
    if (mode === 'pre_move') {
      const sov = board[sovR]?.[sovC];
      if (!sov || sov.type !== 'V' || sov.color !== color) return [];
      return this.getPieceShieldHp(sov) === 0 ? [{ r: sovR, c: sovC }] : [];
    }
    // post_move: ONLY adjacent allies in 3x3 (never self, never Royal, never already at max shield HP)
    const targets = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = sovR + dr;
        const nc = sovC + dc;
        if (!inBounds(nr, nc)) continue;
        const p = board[nr][nc];
        if (!p || p.color !== color || PIECE_REGISTRY[p.type]?.isRoyal) continue;
        const maxHp = Math.max(PIECE_REGISTRY[p.type]?.shieldMaxHp || 1, p.state?.shieldMaxHp || 1);
        const curHp = this.getPieceShieldHp(p);
        if (curHp < maxHp) {
          targets.push({ r: nr, c: nc });
        }
      }
    }
    return targets;
  }

  getSovereignAssaultUnits(sovR, sovC, color, board = this.board) {
    const units = [];
    const savedBoard = this.board;
    const savedTurn = this.turn;
    const savedPending = this.pendingSovereignPostMove;
    this.board = board;
    this.turn = color;
    this.pendingSovereignPostMove = null;
    try {
      for (const sq of ChessEngine.getCommandRangeSquares(sovR, sovC)) {
        const p = board[sq.r]?.[sq.c];
        if (!p || p.color !== color || !p.state?.isExalted) continue;
        const moves = this._getPseudoMoves(sq.r, sq.c, board).filter(
          (m) => !this.isKingInCheck(color, this._simulateMove(m, board, false))
        );
        if (moves.length > 0) units.push({ r: sq.r, c: sq.c, moves });
      }
    } finally {
      this.board = savedBoard;
      this.turn = savedTurn;
      this.pendingSovereignPostMove = savedPending;
    }
    return units;
  }

  getValidSovereignPostMoveOptions(sovR, sovC, board = this.board, color = this.turn) {
    const sov = board[sovR]?.[sovC];
    if (!sov || sov.type !== 'V') {
      return { hasAny: false, canAegis: false, aegisTargets: [], canAssault: false, assaultUnits: [] };
    }
    const pts = Number(sov.state?.authority) || 0;
    const aegisTargets =
      pts >= SOVEREIGN_ABILITIES.royalAegis.cost
        ? this.getSovereignAegisTargets(sovR, sovC, color, board)
        : [];
    const assaultUnits =
      pts >= SOVEREIGN_ABILITIES.assaultOrder.cost
        ? this.getSovereignAssaultUnits(sovR, sovC, color, board)
        : [];
    const canAegis = aegisTargets.length > 0;
    const canAssault = assaultUnits.length > 0;
    return { hasAny: canAegis || canAssault, canAegis, aegisTargets, canAssault, assaultUnits };
  }

  _createZombieInstance(type, controllerColor, originalColor, summonedFromVault = false) {
    const piece = createPieceInstance(type, controllerColor, { hasMoved: true });
    if (!piece.state) piece.state = {};
    // Reset energy/magic/fingers to 0 on revived/summoned Zombies, preserve base shield if enabled
    if ('fingers' in piece.state) piece.state.fingers = 0;
    if ('cursedEnergy' in piece.state) piece.state.cursedEnergy = 0;
    if ('magic' in piece.state) piece.state.magic = 0;
    if (pieceHasShieldCapability(type)) {
      const maxHp = PIECE_REGISTRY[type]?.shieldMaxHp || 1;
      if (!this.specialPiecesHaveShield) {
        piece.state.shield = false;
        if (maxHp > 1 || 'shieldHp' in piece.state) piece.state.shieldHp = 0;
      } else {
        piece.state.shield = true;
        if (maxHp > 1) {
          piece.state.shieldHp = maxHp;
          piece.state.shieldMaxHp = maxHp;
        }
      }
    }
    piece.state.isZombie = true;
    piece.state.originalColor = originalColor || oppositeColor(controllerColor);
    piece.state.summonedFromVault = Boolean(summonedFromVault);
    return piece;
  }

  static getKnightJumpSquares(r, c) {
    const deltas = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1],
    ];
    const out = [];
    for (const [dr, dc] of deltas) {
      const nr = r + dr;
      const nc = c + dc;
      if (inBounds(nr, nc)) out.push({ r: nr, c: nc });
    }
    return out;
  }

  getNecromancerSummonSquares(r, c, board = this.board) {
    return ChessEngine.getKnightJumpSquares(r, c).filter(
      (sq) => !board[sq.r][sq.c] && !this.isSquareBlocked(sq.r, sq.c)
    );
  }

  getLegalNecromancerSummonSquares(r, c, color = this.turn, board = this.board) {
    const base = this.getNecromancerSummonSquares(r, c, board);
    if (!this.isKingInCheck(color, board)) return base;
    return base.filter((sq) => {
      const sim = cloneBoard(board);
      sim[sq.r][sq.c] = { id: 'sim_blocker', type: 'P', color, hasMoved: true, state: { isZombie: true } };
      return !this.isKingInCheck(color, sim);
    });
  }

  _doesDarkSphereResolveCheck(necroR, necroC, ray, color, board = this.board) {
    if (!ray || !ray.impact || !ray.hitPiece) return false;
    const { r: ir, c: ic } = ray.impact;
    const victim = board[ir]?.[ic];
    if (!victim || PIECE_REGISTRY[victim.type]?.isRoyal) return false;

    // Unshielded: destroying the piece resolves check if King is no longer in check
    if (this.getPieceShieldHp(victim) <= 0) {
      const sim = cloneBoard(board);
      sim[ir][ic] = null;
      return !this.isKingInCheck(color, sim);
    }

    // Shielded: breaks shield & triggers Mind Control; valid if at least 1 Mind Control move resolves check
    if (!this.isKingInCheck(color, board)) return true;
    const origColor = victim.color;
    const pseudo = this._getPseudoMoves(ir, ic, board);
    for (const move of pseudo) {
      if (move.isCastle) continue;
      const dest = board[move.toR]?.[move.toC];
      if (dest && (dest.color === origColor || PIECE_REGISTRY[dest.type]?.isRoyal)) continue;
      const sim = this._simulateMove(move, board, false);
      if (!this.isKingInCheck(color, sim)) {
        return true;
      }
    }
    return false;
  }

  getNecromancerAdjacentZombies(r, c, color, board = this.board) {
    return ChessEngine.getKnightJumpSquares(r, c).filter((sq) => {
      const p = board[sq.r][sq.c];
      return Boolean(p && p.color === color && p.state?.isZombie);
    });
  }

  hasAlliedZombie(color, board = this.board) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.color === color && p.state?.isZombie) return true;
      }
    }
    return false;
  }

  static traceDarkSphereRay(necroR, necroC, dir, board = null) {
    return ChessEngine.traceProjectileRay(necroR, necroC, dir, board, {
      maxRange: 8,
      requireHit: true,
    });
  }

  static getAllDarkSphereRays(necroR, necroC, board = null) {
    const dirs = [
      { dr: -1, dc: 0 }, { dr: 1, dc: 0 }, { dr: 0, dc: -1 }, { dr: 0, dc: 1 },
      { dr: -1, dc: -1 }, { dr: -1, dc: 1 }, { dr: 1, dc: -1 }, { dr: 1, dc: 1 },
    ];
    const rays = [];
    for (const dir of dirs) {
      const traced = ChessEngine.traceDarkSphereRay(necroR, necroC, dir, board);
      if (traced && traced.hitPiece && !PIECE_REGISTRY[traced.hitPiece.type]?.isRoyal) {
        rays.push(traced);
      }
    }
    return rays;
  }

  static traceLaunchRay(zombieR, zombieC, dir, board = null) {
    return ChessEngine.traceFugaRay(zombieR, zombieC, dir, board);
  }

  static getAllLaunchRays(zombieR, zombieC, board = null) {
    return ChessEngine.getAllFugaRays(zombieR, zombieC, board);
  }

  getValidNecromancerPostMoveOptions(necroR, necroC, board = this.board, color = this.turn) {
    const necro = board[necroR]?.[necroC];
    if (!necro || necro.type !== 'M') {
      return { hasAny: false, canExtramove: false, canLaunch: false };
    }
    const magic = Number(necro.state?.magic) || 0;
    const canExtramove = magic >= NECROMANCER_ABILITIES.extramove.cost && this.hasAlliedZombie(color, board);
    const canLaunch =
      magic >= NECROMANCER_ABILITIES.launch.cost &&
      this.getNecromancerAdjacentZombies(necroR, necroC, color, board).length > 0;
    return { hasAny: canExtramove || canLaunch, canExtramove, canLaunch };
  }

  resolveAbilityHit(r, c, casterColor, board = this.board, options = {}) {
    const victim = board[r]?.[c];
    if (!victim || PIECE_REGISTRY[victim.type]?.isRoyal) {
      return { outcome: 'none' };
    }
    if (!options.affectAllies && victim.color === casterColor) {
      return { outcome: 'none' };
    }

    if (this.hasActiveShield(victim)) {
      const remainingHp = this.decrementPieceShield(victim);
      return {
        outcome: 'shieldBroken',
        r,
        c,
        victimType: victim.type,
        victimColor: victim.color,
        remainingShieldHp: remainingHp,
      };
    }

    board[r][c] = null;
    if (board === this.board) {
      this._recordFallenPiece(victim, casterColor);
    }
    return {
      outcome: 'killed',
      r,
      c,
      victimType: victim.type,
      victimColor: victim.color,
      victim,
    };
  }

  _doesAbilityResolveCheck(board, casterColor, affectedSquares, options = {}) {
    const sim = cloneBoard(board);
    for (const sq of affectedSquares) {
      this.resolveAbilityHit(sq.r, sq.c, casterColor, sim, options);
    }
    return !this.isKingInCheck(casterColor, sim);
  }

  /**
   * Computes which Gojo Capture Techniques (and which orientations for Red 2x2)
   * are valid in the current post-capture position, enforcing check resolution
   * whenever the caster's King is still in check.
   */
  getValidGojoPostCaptureOptions(gojoR, gojoC, board = this.board, casterColor = this.turn) {
    const gojo = board[gojoR]?.[gojoC];
    const empty = {
      mustResolveCheck: false,
      hasAny: false,
      techniques: {
        red: { available: false, validTargets: [] },
        blue: { available: false, validTargets: [] },
        purple: { available: false, validTargets: [] },
        rct: { available: false, validTargets: [] },
      },
    };
    if (!gojo || gojo.type !== 'G') return empty;

    const energy = Number(gojo.state?.cursedEnergy) || 0;
    const hasShield = Boolean(gojo.state?.shield);
    const mustResolveCheck = this.isKingInCheck(casterColor, board);

    const techniques = {
      red: { available: false, validTargets: [] },
      blue: { available: false, validTargets: [] },
      purple: { available: false, validTargets: [] },
      rct: { available: false, validTargets: [] },
    };

    // Post-capture AoE techniques ONLY: Blue (10 PTS, 3x3) & Purple (20 PTS, 5x5)
    // Player can choose Gojo's own square or any of the 8 adjacent squares as the blast center.
    const aoeIds = ['blue', 'purple'];
    const candidateCenters = ChessEngine.getGojoAdjacentCenters(gojoR, gojoC);
    for (const id of aoeIds) {
      const def = GOJO_ABILITIES[id];
      if (energy < def.cost) continue;

      const validTargets = [];
      for (const center of candidateCenters) {
        const squares = ChessEngine.getGojoAreaSquares(gojoR, gojoC, def.size, center.r, center.c);
        if (squares.length === 0) continue;
        if (!mustResolveCheck || this._doesAbilityResolveCheck(board, casterColor, squares)) {
          validTargets.push({ r: center.r, c: center.c, squares });
        }
      }

      techniques[id] = {
        available: validTargets.length > 0,
        validTargets,
      };
    }

    techniques.rct = {
      available:
        this.specialPiecesHaveShield &&
        !mustResolveCheck &&
        !hasShield &&
        energy >= GOJO_ABILITIES.rct.cost,
      validTargets: [],
    };

    const hasAny =
      techniques.red.available ||
      techniques.blue.available ||
      techniques.purple.available ||
      techniques.rct.available;

    return { mustResolveCheck, hasAny, techniques };
  }

  /**
   * Validates whether a specific Gojo technique + hover orientation resolves check
   * (used by UI targeting preview and castGojoTechnique).
   */
  isGojoTargetValid(abilityId, hoverR, hoverC) {
    if (!this.pendingPostCapture) return false;
    const { r: gr, c: gc, color } = this.pendingPostCapture;
    const gojo = this.board[gr]?.[gc];
    if (!gojo || gojo.type !== 'G') return false;
    const def = GOJO_ABILITIES[abilityId];
    if (!def) return false;
    const energy = Number(gojo.state?.cursedEnergy) || 0;
    if (energy < def.cost) return false;

    if (abilityId === 'red') return false; // Red is a direct turn action, never post-capture
    if (abilityId === 'rct') {
      return this.specialPiecesHaveShield && !gojo.state?.shield && !this.isKingInCheck(color, this.board);
    }

    const hr = hoverR != null ? hoverR : gr;
    const hc = hoverC != null ? hoverC : gc;
    const squares = ChessEngine.getGojoAreaSquares(gr, gc, def.size, hr, hc);
    if (squares.length === 0) return false;
    if (!this.isKingInCheck(color, this.board)) return true;
    return this._doesAbilityResolveCheck(this.board, color, squares);
  }

  /**
   * Checks whether a pseudo-legal capture by Gojo has at least one affordable
   * post-capture AoE continuation that resolves check on the caster's King.
   */
  _findGojoCaptureSavingCombo(move, board, allowShieldBypass) {
    const piece = board[move.fromR]?.[move.fromC];
    if (!piece || piece.type !== 'G' || !move.capture) return null;

    const sim = this._simulateMove(move, board, allowShieldBypass);
    // If the target's shield absorbed the capture, Gojo bounced back -> no capture occurred
    if (sim[move.fromR]?.[move.fromC]?.id === piece.id) return null;

    const landed = sim[move.toR]?.[move.toC];
    if (!landed || landed.type !== 'G') return null;

    const captured = move.isEnPassant
      ? board[move.fromR]?.[move.toC]
      : board[move.toR]?.[move.toC];
    if (!captured) return null;

    if (!landed.state) landed.state = { cursedEnergy: 0, maxCursedEnergy: 20, shield: this.specialPiecesHaveShield };
    const maxCap = Number(landed.state.maxCursedEnergy) || 20;
    const nextEnergy = Math.min(maxCap, (Number(landed.state.cursedEnergy) || 0) + getEnergyReward(captured.type));
    landed.state.cursedEnergy = nextEnergy;

    const opts = this.getValidGojoPostCaptureOptions(move.toR, move.toC, sim, piece.color);
    for (const techId of ['blue', 'purple']) {
      if (opts.techniques[techId].available) {
        const first = opts.techniques[techId].validTargets[0];
        return { techId, hoverR: first.r, hoverC: first.c };
      }
    }
    return null;
  }

  /**
   * Returns all legal direct active abilities (e.g. Sukuna's Dismantle, Fuga, Shrine)
   * that leave `color`'s King out of check.
   */
  getLegalDirectAbilities(color = this.turn, board = this.board) {
    const results = [];
    const dirs = [
      { dr: -1, dc: 0 }, { dr: 1, dc: 0 }, { dr: 0, dc: -1 }, { dr: 0, dc: 1 },
      { dr: -1, dc: -1 }, { dr: -1, dc: 1 }, { dr: 1, dc: -1 }, { dr: 1, dc: 1 },
    ];

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (!p || p.color !== color) continue;

        // Gojo Direct Red (5 PTS, max 6-square ray, 4-square directional pattern)
        if (p.type === 'G') {
          const energy = Number(p.state?.cursedEnergy) || 0;
          if (energy >= GOJO_ABILITIES.red.cost) {
            const rays = ChessEngine.getAllGojoRedRays(r, c, board);
            for (const ray of rays) {
              if (ray.area.length > 0 && this._doesAbilityResolveCheck(board, color, ray.area)) {
                results.push({
                  pieceR: r,
                  pieceC: c,
                  abilityId: 'gojo-red',
                  target: ray.dir,
                  area: ray.area,
                });
              }
            }
          }
          continue;
        }

        if (p.type === 'M') {
          const magic = Number(p.state?.magic) || 0;
          if (magic >= NECROMANCER_ABILITIES.darkSphere.cost) {
            const rays = ChessEngine.getAllDarkSphereRays(r, c, board);
            for (const ray of rays) {
              if (this._doesDarkSphereResolveCheck(r, c, ray, color, board)) {
                results.push({ pieceR: r, pieceC: c, abilityId: 'necro-dark-sphere', target: ray.dir, area: [ray.impact] });
              }
            }
          }
          // Invocación (Soul Vault) blocking check
          const vault = this.soulVault?.[color] || [];
          const affordableSoul = vault.find((s) => s.cost <= magic);
          if (affordableSoul) {
            const summonSqs = this.getLegalNecromancerSummonSquares(r, c, color, board);
            if (summonSqs.length > 0) {
              results.push({
                pieceR: r,
                pieceC: c,
                abilityId: 'necro-summon',
                target: summonSqs[0],
                soulUid: affordableSoul.uid,
                area: [summonSqs[0]],
              });
            }
          }
          // Revive (Cementerio) blocking check
          if (magic >= NECROMANCER_ABILITIES.revive.cost && this.fallenPieces.length > 0) {
            const reviveSqs = this.getLegalNecromancerSummonSquares(r, c, color, board);
            if (reviveSqs.length > 0) {
              results.push({
                pieceR: r,
                pieceC: c,
                abilityId: 'necro-revive',
                target: reviveSqs[0],
                fallenUid: this.fallenPieces[0].uid,
                area: [reviveSqs[0]],
              });
            }
          }
          if (magic >= NECROMANCER_ABILITIES.launch.cost) {
            const adjZombies = this.getNecromancerAdjacentZombies(r, c, color, board);
            for (const z of adjZombies) {
              const rays = ChessEngine.getAllLaunchRays(z.r, z.c, board);
              for (const ray of rays) {
                if (this._doesAbilityResolveCheck(board, color, ray.area, { affectAllies: true })) {
                  results.push({
                    pieceR: r,
                    pieceC: c,
                    abilityId: 'necro-launch',
                    target: { zombieR: z.r, zombieC: z.c, dir: ray.dir },
                    area: ray.area,
                  });
                }
              }
            }
          }
          continue;
        }

        // El Soberano: Orden de Asalto (10 PTS) can save the King from check via an Exalted ally
        if (p.type === 'V') {
          const pts = Number(p.state?.authority) || 0;
          if (pts >= SOVEREIGN_ABILITIES.assaultOrder.cost) {
            const assaultUnits = this.getSovereignAssaultUnits(r, c, color, board);
            if (assaultUnits.length > 0) {
              results.push({
                pieceR: r,
                pieceC: c,
                abilityId: 'sov-assault',
                target: assaultUnits[0],
                area: [{ r: assaultUnits[0].r, c: assaultUnits[0].c }],
              });
            }
          }
          continue;
        }

        if (p.type !== 'S') continue;
        const fingers = Number(p.state?.fingers) || 0;

        if (fingers >= SUKUNA_ABILITIES.dismantle.cost) {
          for (const dir of dirs) {
            const area = ChessEngine.getAbilitySquares(r, c, 'dismantle', dir);
            if (area.length > 0 && this._doesAbilityResolveCheck(board, color, area)) {
              results.push({ pieceR: r, pieceC: c, abilityId: 'dismantle', target: dir, area });
            }
          }
        }

        if (fingers >= SUKUNA_ABILITIES.fuga.cost) {
          // Test Fuga along the 8 Queen directions (stopping at first obstacle or board edge)
          const rays = ChessEngine.getAllFugaRays(r, c, board);
          for (const ray of rays) {
            if (
              ray.area.length > 0 &&
              this._doesAbilityResolveCheck(board, color, ray.area, { affectAllies: true })
            ) {
              results.push({
                pieceR: r,
                pieceC: c,
                abilityId: 'fuga',
                target: ray.dir,
                area: ray.area,
              });
            }
          }
        }

        if (fingers >= SUKUNA_ABILITIES.shrine.cost) {
          const area = ChessEngine.getAbilitySquares(r, c, 'shrine');
          if (area.length > 0 && this._doesAbilityResolveCheck(board, color, area)) {
            results.push({
              pieceR: r,
              pieceC: c,
              abilityId: 'shrine',
              target: { r, c },
              area,
            });
          }
        }
      }
    }

    return results;
  }

  _processTurnEndEffects(endingColor) {
    const killedByFire = [];
    const shieldBrokenByFire = [];
    const burnedSquares = new Set();

    // Burning tiles affect ANY non-King piece of endingColor that finishes its turn inside flames
    for (const eff of this.tileEffects) {
      if (eff.type !== 'fire' || eff.justCreated) continue;
      if (burnedSquares.has(eff.square)) continue;
      const coords = squareToCoords(eff.square);
      if (!coords) continue;
      const victim = this.board[coords.r][coords.c];
      if (victim && victim.color === endingColor && !PIECE_REGISTRY[victim.type]?.isRoyal) {
        burnedSquares.add(eff.square);
        const hit = this.resolveAbilityHit(coords.r, coords.c, eff.owner, this.board, {
          affectAllies: true,
        });
        if (hit.outcome === 'killed') {
          killedByFire.push({ r: coords.r, c: coords.c, victim: hit.victim });
          if (hit.victimColor !== eff.owner) {
            const pts = getAbilityKillPoints(hit.victimType);
            const ownerFound = this._findPieceById(eff.ownerPieceId);
            if (ownerFound) {
              this._addSukunaFingers(ownerFound.piece, pts);
              this._awardAlliedSuperPiecesPoints(eff.owner, pts, ownerFound.piece.id);
            } else {
              this._awardAlliedSuperPiecesPoints(eff.owner, pts);
            }
          }
        } else if (hit.outcome === 'shieldBroken') {
          shieldBrokenByFire.push(hit);
        }
      }
    }

    // Clear justCreated flag on newly cast flames; decrement turnsLeft on active flames
    this.tileEffects = this.tileEffects
      .map((eff) => {
        if (eff.justCreated) {
          const { justCreated, ...rest } = eff;
          return rest;
        }
        return { ...eff, turnsLeft: eff.turnsLeft == null ? null : eff.turnsLeft - 1 };
      })
      .filter((eff) => eff.turnsLeft == null || eff.turnsLeft > 0);

    return { killed: killedByFire, shieldBroken: shieldBrokenByFire };
  }

  _processTurnStartEffects(startingColor) {
    const shrineEvents = [];
    const remainingZones = [];

    for (const z of this.zoneEffects) {
      if (z.type === 'shrine' && z.owner === startingColor) {
        const found = this._findPieceById(z.ownerPieceId);
        if (!found) {
          // Sukuna is no longer alive -> domain collapses
          continue;
        }
        const area = ChessEngine.getAbilitySquares(found.r, found.c, 'shrine');
        const killed = [];
        const shieldBroken = [];
        for (const sq of area) {
          const hit = this.resolveAbilityHit(sq.r, sq.c, startingColor, this.board);
          if (hit.outcome === 'killed') {
            killed.push({ r: sq.r, c: sq.c });
            const pts = getAbilityKillPoints(hit.victimType);
            this._addSukunaFingers(found.piece, pts);
            this._awardAlliedSuperPiecesPoints(startingColor, pts, found.piece.id);
          } else if (hit.outcome === 'shieldBroken') {
            shieldBroken.push(hit);
          }
        }
        shrineEvents.push({ area, killed, shieldBroken });

        const nextRemaining = (z.slashesRemaining ?? 1) - 1;
        if (nextRemaining > 0) {
          remainingZones.push({
            ...z,
            squares: area.map((sq) => coordsToSquare(sq.r, sq.c)),
            slashesRemaining: nextRemaining,
          });
        }
      } else {
        remainingZones.push(z);
      }
    }

    this.zoneEffects = remainingZones;
    return shrineEvents;
  }

  _runPieceHook(piece, hookName, ctx) {
    if (!piece) return undefined;
    const def = PIECE_REGISTRY[piece.type];
    const fn = def?.hooks?.[hookName];
    if (typeof fn === 'function') {
      return fn(ctx);
    }
    return undefined;
  }

  _runTurnHooks(hookName, color) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = this.board[r][c];
        if (piece && piece.color === color) {
          this._runPieceHook(piece, hookName, {
            engine: this,
            piece,
            row: r,
            col: c,
            color,
          });
        }
      }
    }
  }

  _tickEffects() {
    this.tileEffects = this.tileEffects
      .map((eff) => ({ ...eff, turnsLeft: eff.turnsLeft == null ? null : eff.turnsLeft - 1 }))
      .filter((eff) => eff.turnsLeft == null || eff.turnsLeft > 0);

    this.zoneEffects = this.zoneEffects
      .map((z) => ({ ...z, turnsLeft: z.turnsLeft == null ? null : z.turnsLeft - 1 }))
      .filter((z) => z.turnsLeft == null || z.turnsLeft > 0);
  }

  /* ========================================================================
     Attack Detection & Legal Move Generation
     ======================================================================== */

  findKing(color, board = this.board) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = board[r][c];
        if (p && p.color === color && PIECE_REGISTRY[p.type]?.isRoyal) {
          return { r, c };
        }
      }
    }
    return null;
  }

  /**
   * Checks whether an obstructed-path L-jump (2x1 or 3x1, used by Sukuna and Gojo)
   * has all intermediate path squares completely clear of pieces and blockers.
   */
  isNonJumpingLPathClear(fromR, fromC, toR, toC, board = this.board, tileEffects = this.tileEffects) {
    const dr = toR - fromR;
    const dc = toC - fromC;
    const absR = Math.abs(dr);
    const absC = Math.abs(dc);
    const sr = Math.sign(dr);
    const sc = Math.sign(dc);

    const intermediates = [];

    if (absC === 2 && absR === 1) {
      intermediates.push([fromR, fromC + sc], [fromR + sr, fromC + sc]);
    } else if (absR === 2 && absC === 1) {
      intermediates.push([fromR + sr, fromC], [fromR + sr, fromC + sc]);
    } else if (absC === 3 && absR === 1) {
      intermediates.push(
        [fromR, fromC + sc],
        [fromR, fromC + 2 * sc],
        [fromR + sr, fromC + sc],
        [fromR + sr, fromC + 2 * sc]
      );
    } else if (absR === 3 && absC === 1) {
      intermediates.push(
        [fromR + sr, fromC],
        [fromR + 2 * sr, fromC],
        [fromR + sr, fromC + sc],
        [fromR + 2 * sr, fromC + sc]
      );
    } else {
      return false;
    }

    for (const [ir, ic] of intermediates) {
      if (!inBounds(ir, ic)) return false;
      if (board[ir][ic] !== null) return false;
      if (this.isSquareBlocked(ir, ic, tileEffects)) return false;
    }

    return true;
  }

  isSquareAttacked(targetR, targetC, byColor, board = this.board, tileEffects = this.tileEffects) {
    // 1. Pawn & Superpeón attacks
    const pawnDir = byColor === 'w' ? 1 : -1;
    for (const dc of [-1, 0, 1]) {
      const pr = targetR + pawnDir;
      const pc = targetC + dc;
      if (inBounds(pr, pc)) {
        const p = board[pr][pc];
        if (!p || p.color !== byColor) continue;
        if (dc !== 0 && (p.type === 'P' || p.type === 'SP')) return true;
        if (dc === 0 && p.type === 'SP') return true;
      }
    }

    // 2. Knight / Grifo / Canciller (jump freely), Sukuna & Gojo (2x1 blocked by intermediate pieces)
    const knightDeltas = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1],
    ];
    for (const [dr, dc] of knightDeltas) {
      const nr = targetR + dr;
      const nc = targetC + dc;
      if (inBounds(nr, nc)) {
        const p = board[nr][nc];
        if (!p || p.color !== byColor) continue;
        if (p.type === 'N' || p.type === 'JG' || p.type === 'CH' || p.type === 'M') return true;
      }
    }

    // 2b. Camel long-L jump attacks (3x1): Grifo & Emperador jump freely, El Soberano blocked by intermediate pieces
    const camelDeltas = [
      [-3, -1], [-3, 1], [-1, -3], [-1, 3],
      [1, -3], [1, 3], [3, -1], [3, 1],
    ];
    for (const [dr, dc] of camelDeltas) {
      const nr = targetR + dr;
      const nc = targetC + dc;
      if (inBounds(nr, nc)) {
        const p = board[nr][nc];
        if (!p || p.color !== byColor) continue;
        if (p.type === 'JG' || p.type === 'EM') return true;
        if (
          p.type === 'V' &&
          this.isNonJumpingLPathClear(nr, nc, targetR, targetC, board, tileEffects)
        ) {
          return true;
        }
      }
    }

    // 3. King, Swift King (1 step) & Dragon Bishop (1-step orthogonal) attacks
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const kr = targetR + dr;
        const kc = targetC + dc;
        if (inBounds(kr, kc)) {
          const p = board[kr][kc];
          if (!p || p.color !== byColor) continue;
          if (p.type === 'K' || p.type === 'SK') return true;
          if (p.type === 'DB' && (dr === 0 || dc === 0)) return true;
        }
      }
    }

    // 3b. Swift King 2-step orthogonal attack (when intermediate square is empty & not blocked)
    const orthoDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (const [dr, dc] of orthoDirs) {
      const midR = targetR + dr;
      const midC = targetC + dc;
      const farR = targetR + dr * 2;
      const farC = targetC + dc * 2;
      if (
        inBounds(farR, farC) &&
        !board[midR][midC] &&
        !this.isSquareBlocked(midR, midC, tileEffects)
      ) {
        const p = board[farR][farC];
        if (p && p.color === byColor && p.type === 'SK') return true;
      }
    }

    // 4. Orthogonal sliders (Rook / Queen / Sukuna / Gojo / Canciller / Emperador)
    for (const [dr, dc] of orthoDirs) {
      let nr = targetR + dr;
      let nc = targetC + dc;
      while (inBounds(nr, nc)) {
        if (this.isSquareBlocked(nr, nc, tileEffects)) break;
        const p = board[nr][nc];
        if (p) {
          if (
            p.color === byColor &&
            (p.type === 'R' || p.type === 'Q' || p.type === 'S' || p.type === 'G' || p.type === 'CH' || p.type === 'EM' || p.type === 'V')
          ) {
            return true;
          }
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    // 5. Diagonal sliders (Bishop / Queen / Sukuna / Gojo / Alfil Dragón / Emperador)
    const diagDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    for (const [dr, dc] of diagDirs) {
      let nr = targetR + dr;
      let nc = targetC + dc;
      while (inBounds(nr, nc)) {
        if (this.isSquareBlocked(nr, nc, tileEffects)) break;
        const p = board[nr][nc];
        if (p) {
          if (
            p.color === byColor &&
            (p.type === 'B' || p.type === 'Q' || p.type === 'S' || p.type === 'G' || p.type === 'DB' || p.type === 'EM' || p.type === 'M' || p.type === 'V')
          ) {
            return true;
          }
          break;
        }
        nr += dr;
        nc += dc;
      }
    }

    return false;
  }

  isKingInCheck(color = this.turn, board = this.board) {
    const kingPos = this.findKing(color, board);
    if (!kingPos) return false;
    return this.isSquareAttacked(kingPos.r, kingPos.c, oppositeColor(color), board);
  }

  /**
   * Returns true if a piece has an active universal Shield (`state.shield === true`).
   * Always false when `specialPiecesHaveShield` is disabled for the match.
   */
  hasActiveShield(piece) {
    if (!this.specialPiecesHaveShield) return false;
    return Boolean(piece && piece.state?.shield === true);
  }

  /**
   * Checks whether the specific piece at (r, c) directly attacks (targetR, targetC).
   */
  isPieceAttackingSquare(r, c, targetR, targetC, board = this.board, tileEffects = this.tileEffects) {
    const piece = board[r]?.[c];
    if (!piece || piece.color === 'neutral' || piece.invulnerable || (r === targetR && c === targetC)) return false;

    const dr = targetR - r;
    const dc = targetC - c;
    const absR = Math.abs(dr);
    const absC = Math.abs(dc);
    const { type, color } = piece;

    if (type === 'P') {
      const dir = color === 'w' ? -1 : 1;
      return dr === dir && absC === 1;
    }

    if (type === 'SP') {
      const dir = color === 'w' ? -1 : 1;
      return dr === dir && absC <= 1;
    }

    if (type === 'K') {
      return absR <= 1 && absC <= 1;
    }

    if (type === 'SK') {
      if (absR <= 1 && absC <= 1) return true;
      if ((absR === 2 && absC === 0) || (absR === 0 && absC === 2)) {
        const midR = r + Math.sign(dr);
        const midC = c + Math.sign(dc);
        return !board[midR][midC] && !this.isSquareBlocked(midR, midC, tileEffects);
      }
      return false;
    }

    if (type === 'N' || type === 'JG' || type === 'CH' || type === 'M') {
      if ((absR === 2 && absC === 1) || (absR === 1 && absC === 2)) return true;
      if (type === 'N') return false;
    }

    if (type === 'JG' || type === 'EM') {
      if ((absR === 3 && absC === 1) || (absR === 1 && absC === 3)) return true;
      if (type === 'JG') return false;
    }

    if (type === 'DB' && ((absR === 1 && absC === 0) || (absR === 0 && absC === 1))) {
      return true;
    }

    if (type === 'V') {
      if ((absR === 3 && absC === 1) || (absR === 1 && absC === 3)) {
        if (this.isNonJumpingLPathClear(r, c, targetR, targetC, board, tileEffects)) {
          return true;
        }
      }
    }

    const canOrtho = type === 'R' || type === 'Q' || type === 'S' || type === 'G' || type === 'CH' || type === 'EM' || type === 'V';
    const canDiag = type === 'B' || type === 'Q' || type === 'S' || type === 'G' || type === 'DB' || type === 'EM' || type === 'M' || type === 'V';

    if ((canOrtho && (dr === 0 || dc === 0)) || (canDiag && absR === absC)) {
      const stepR = Math.sign(dr);
      const stepC = Math.sign(dc);
      let nr = r + stepR;
      let nc = c + stepC;
      while (nr !== targetR || nc !== targetC) {
        if (!inBounds(nr, nc)) return false;
        if (this.isSquareBlocked(nr, nc, tileEffects)) return false;
        if (board[nr][nc]) return false;
        nr += stepR;
        nc += stepC;
      }
      return true;
    }

    return false;
  }

  /**
   * Returns true if the piece at (r, c) is directly giving check to the enemy King.
   */
  isPieceGivingCheck(r, c, board = this.board, tileEffects = this.tileEffects) {
    const piece = board[r]?.[c];
    if (!piece) return false;
    const enemyKing = this.findKing(oppositeColor(piece.color), board);
    if (!enemyKing) return false;
    return this.isPieceAttackingSquare(r, c, enemyKing.r, enemyKing.c, board, tileEffects);
  }

  /**
   * Non-recursive check for whether `color` has at least one legal move under the
   * specified shield-bypass setting.
   */
  _hasAnyLegalMove(color, allowShieldBypass = false, board = this.board) {
    const savedBoard = this.board;
    const savedTurn = this.turn;
    this.board = board;
    this.turn = color;
    try {
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = board[r][c];
          if (!p || p.color !== color) continue;
          const pseudo = this._getPseudoMoves(r, c, board);
          for (const move of pseudo) {
            const sim = this._simulateMove(move, board, allowShieldBypass);
            if (!this.isKingInCheck(color, sim)) {
              return true;
            }
            if (p.type === 'G' && move.capture && this._findGojoCaptureSavingCombo(move, board, allowShieldBypass)) {
              return true;
            }
          }
        }
      }
      if (this.getLegalDirectAbilities(color, board).length > 0) {
        return true;
      }
      return false;
    } finally {
      this.board = savedBoard;
      this.turn = savedTurn;
    }
  }

  /**
   * Returns true ONLY when:
   * 1. `shieldBypassOnLastResort` is enabled,
   * 2. `defendingColor` is currently in check, AND
   * 3. `defendingColor` has NO other legal move without bypassing a shield.
   */
  isLastResortShieldBypassActive(defendingColor = this.turn, board = this.board) {
    if (!this.specialPiecesHaveShield || !this.shieldBypassOnLastResort) return false;
    if (!this.isKingInCheck(defendingColor, board)) return false;
    return !this._hasAnyLegalMove(defendingColor, false, board);
  }

  /**
   * Global shield rule:
   * - Royal pieces (Classic King 'K' and Swift King 'SK') COMPLETELY ignore shields
   *   and capture shielded targets directly without bouncing.
   * - If `allowShieldBypass` is false, any active shield holds (for non-royal attackers).
   * - If `allowShieldBypass` is true and `shieldBypassOnLastResort` is enabled,
   *   a shield on a piece giving direct check is bypassed ONLY when the defender
   *   has no other legal escape (last-resort mate defense).
   */
  isShieldEffectiveAgainstCapture(
    targetR,
    targetC,
    board = this.board,
    tileEffects = this.tileEffects,
    allowShieldBypass = true,
    attackerPiece = null
  ) {
    if (attackerPiece && PIECE_REGISTRY[attackerPiece.type]?.isRoyal) {
      return false;
    }
    const target = board[targetR]?.[targetC];
    if (!this.hasActiveShield(target)) return false;
    if (!allowShieldBypass || !this.shieldBypassOnLastResort) return true;
    if (this.isPieceGivingCheck(targetR, targetC, board, tileEffects)) {
      const defenderColor = oppositeColor(target.color);
      if (this.isLastResortShieldBypassActive(defenderColor, board)) {
        return false;
      }
    }
    return true;
  }

  _getPseudoMoves(r, c, board = this.board) {
    const piece = board[r][c];
    if (!piece || piece.color === 'neutral' || piece.invulnerable) return [];

    const moves = [];
    const { color, type } = piece;
    const enemy = oppositeColor(color);

    const pushIfValid = (tr, tc, extra = {}) => {
      if (!inBounds(tr, tc) || this.isSquareForbiddenForColor(tr, tc, color)) return;
      const target = board[tr][tc];
      if (!target) {
        moves.push({ fromR: r, fromC: c, toR: tr, toC: tc, capture: false, ...extra });
      } else if (target.color === enemy && !target.invulnerable) {
        moves.push({ fromR: r, fromC: c, toR: tr, toC: tc, capture: true, ...extra });
      }
    };

    const addSlider = (dirs) => {
      for (const [dr, dc] of dirs) {
        let nr = r + dr;
        let nc = c + dc;
        while (inBounds(nr, nc)) {
          if (this.isSquareForbiddenForColor(nr, nc, color)) break;
          const target = board[nr][nc];
          if (!target) {
            moves.push({ fromR: r, fromC: c, toR: nr, toC: nc, capture: false });
          } else {
            if (target.color === enemy && !target.invulnerable) {
              moves.push({ fromR: r, fromC: c, toR: nr, toC: nc, capture: true });
            }
            break;
          }
          nr += dr;
          nc += dc;
        }
      }
    };

    if (type === 'P') {
      const dir = color === 'w' ? -1 : 1;
      const startRow = color === 'w' ? 6 : 1;
      const promoRow = color === 'w' ? 0 : 7;
      const promoChoices = this.getPromotionChoices();

      const oneR = r + dir;
      if (inBounds(oneR, c) && !board[oneR][c] && !this.isSquareForbiddenForColor(oneR, c, color)) {
        if (oneR === promoRow) {
          for (const promo of promoChoices) {
            moves.push({ fromR: r, fromC: c, toR: oneR, toC: c, capture: false, promotion: promo });
          }
        } else {
          moves.push({ fromR: r, fromC: c, toR: oneR, toC: c, capture: false });
          const twoR = r + dir * 2;
          if (r === startRow && !board[twoR][c] && !this.isSquareForbiddenForColor(twoR, c, color)) {
            moves.push({ fromR: r, fromC: c, toR: twoR, toC: c, capture: false, isDoublePawn: true });
          }
        }
      }

      for (const dc of [-1, 1]) {
        const capR = r + dir;
        const capC = c + dc;
        if (!inBounds(capR, capC) || this.isSquareForbiddenForColor(capR, capC, color)) continue;
        const target = board[capR][capC];
        if (target && target.color === enemy) {
          if (capR === promoRow) {
            for (const promo of promoChoices) {
              moves.push({ fromR: r, fromC: c, toR: capR, toC: capC, capture: true, promotion: promo });
            }
          } else {
            moves.push({ fromR: r, fromC: c, toR: capR, toC: capC, capture: true });
          }
        } else if (this.enPassant && this.enPassant.r === capR && this.enPassant.c === capC) {
          moves.push({ fromR: r, fromC: c, toR: capR, toC: capC, capture: true, isEnPassant: true });
        }
      }
    } else if (type === 'SP') {
      // Superpeón: advances & captures 1 square straight or diagonally forward;
      // from start rank, can advance 2 squares straight or diagonally if path is clear.
      const dir = color === 'w' ? -1 : 1;
      const startRow = color === 'w' ? 6 : 1;
      const promoRow = color === 'w' ? 0 : 7;
      const promoChoices = this.getPromotionChoices();

      for (const dc of [-1, 0, 1]) {
        const oneR = r + dir;
        const oneC = c + dc;
        if (!inBounds(oneR, oneC) || this.isSquareForbiddenForColor(oneR, oneC, color)) continue;
        const target = board[oneR][oneC];
        if (!target) {
          if (oneR === promoRow) {
            for (const promo of promoChoices) {
              moves.push({ fromR: r, fromC: c, toR: oneR, toC: oneC, capture: false, promotion: promo });
            }
          } else {
            moves.push({ fromR: r, fromC: c, toR: oneR, toC: oneC, capture: false });
            if (r === startRow) {
              const twoR = r + dir * 2;
              const twoC = c + dc * 2;
              if (
                inBounds(twoR, twoC) &&
                !board[twoR][twoC] &&
                !this.isSquareForbiddenForColor(twoR, twoC, color)
              ) {
                moves.push({ fromR: r, fromC: c, toR: twoR, toC: twoC, capture: false });
              }
            }
          }
        } else if (target.color === enemy) {
          if (oneR === promoRow) {
            for (const promo of promoChoices) {
              moves.push({ fromR: r, fromC: c, toR: oneR, toC: oneC, capture: true, promotion: promo });
            }
          } else {
            moves.push({ fromR: r, fromC: c, toR: oneR, toC: oneC, capture: true });
          }
        }
      }
    } else if (type === 'N') {
      const deltas = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1],
      ];
      for (const [dr, dc] of deltas) pushIfValid(r + dr, c + dc);
    } else if (type === 'JG') {
      // Grifo de Salto: Knight (2x1) + Camel (3x1), jumping freely
      const deltas = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1],
        [-3, -1], [-3, 1], [-1, -3], [-1, 3],
        [1, -3], [1, 3], [3, -1], [3, 1],
      ];
      for (const [dr, dc] of deltas) pushIfValid(r + dr, c + dc);
    } else if (type === 'B') {
      addSlider([[-1, -1], [-1, 1], [1, -1], [1, 1]]);
    } else if (type === 'DB') {
      // Alfil Dragón: full diagonal slider + 1-square orthogonal step
      addSlider([[-1, -1], [-1, 1], [1, -1], [1, 1]]);
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) pushIfValid(r + dr, c + dc);
    } else if (type === 'R') {
      addSlider([[-1, 0], [1, 0], [0, -1], [0, 1]]);
    } else if (type === 'CH') {
      // Canciller: Rook + Knight (2x1 jumping freely)
      addSlider([[-1, 0], [1, 0], [0, -1], [0, 1]]);
      const knightDeltas = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1],
      ];
      for (const [dr, dc] of knightDeltas) pushIfValid(r + dr, c + dc);
    } else if (type === 'Q') {
      addSlider([
        [-1, -1], [-1, 1], [1, -1], [1, 1],
        [-1, 0], [1, 0], [0, -1], [0, 1],
      ]);
    } else if (type === 'EM') {
      // Emperador: Queen + Camel (3x1 jumping freely)
      addSlider([
        [-1, -1], [-1, 1], [1, -1], [1, 1],
        [-1, 0], [1, 0], [0, -1], [0, 1],
      ]);
      const camelDeltas = [
        [-3, -1], [-3, 1], [-1, -3], [-1, 3],
        [1, -3], [1, 3], [3, -1], [3, 1],
      ];
      for (const [dr, dc] of camelDeltas) pushIfValid(r + dr, c + dc);
    } else if (type === 'V') {
      // El Soberano: Queen + non-jumping Camel (3x1 blocked by intermediate pieces)
      addSlider([
        [-1, -1], [-1, 1], [1, -1], [1, 1],
        [-1, 0], [1, 0], [0, -1], [0, 1],
      ]);
      const camelDeltas = [
        [-3, -1], [-3, 1], [-1, -3], [-1, 3],
        [1, -3], [1, 3], [3, -1], [3, 1],
      ];
      for (const [dr, dc] of camelDeltas) {
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc) && this.isNonJumpingLPathClear(r, c, nr, nc, board)) {
          pushIfValid(nr, nc);
        }
      }
    } else if (type === 'M') {
      // El Nigromante (Princesa): Bishop diagonal slide + Knight (2x1 jumping freely)
      addSlider([[-1, -1], [-1, 1], [1, -1], [1, 1]]);
      const knightDeltas = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1],
      ];
      for (const [dr, dc] of knightDeltas) pushIfValid(r + dr, c + dc);
    } else if (type === 'S' || type === 'G' || (PIECE_REGISTRY[type]?.category === 'super' && type !== 'M' && type !== 'V')) {
      // All Super Pieces except Necromancer ('M') and Sovereign ('V') move as a Queen
      addSlider([
        [-1, -1], [-1, 1], [1, -1], [1, 1],
        [-1, 0], [1, 0], [0, -1], [0, 1],
      ]);
    } else if (type === 'K' || type === 'SK') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr !== 0 || dc !== 0) pushIfValid(r + dr, c + dc);
        }
      }

      // Swift King: up to 2 orthogonal squares if intermediate square is empty & not attacked
      if (type === 'SK') {
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const midR = r + dr;
          const midC = c + dc;
          const farR = r + dr * 2;
          const farC = c + dc * 2;
          if (
            inBounds(farR, farC) &&
            !board[midR][midC] &&
            !this.isSquareForbiddenForColor(midR, midC, color) &&
            !this.isSquareAttacked(midR, midC, enemy, board)
          ) {
            pushIfValid(farR, farC);
          }
        }
      }

      // Castling (works for both K and SK, with Rook or Chancellor on corner)
      const homeRow = color === 'w' ? 7 : 0;
      const isCornerRookLike = (sq) => sq && sq.color === color && (sq.type === 'R' || sq.type === 'CH');
      if (r === homeRow && c === 4 && !piece.hasMoved && !this.isKingInCheck(color, board)) {
        const canKS = color === 'w' ? this.castling.wK : this.castling.bK;
        const canQS = color === 'w' ? this.castling.wQ : this.castling.bQ;

        if (
          canKS &&
          isCornerRookLike(board[homeRow][7]) &&
          !board[homeRow][5] &&
          !board[homeRow][6] &&
          !this.isSquareBlocked(homeRow, 5) &&
          !this.isSquareBlocked(homeRow, 6) &&
          !this.isSquareAttacked(homeRow, 5, enemy, board) &&
          !this.isSquareAttacked(homeRow, 6, enemy, board)
        ) {
          moves.push({ fromR: r, fromC: c, toR: homeRow, toC: 6, capture: false, isCastle: 'K' });
        }

        if (
          canQS &&
          isCornerRookLike(board[homeRow][0]) &&
          !board[homeRow][1] &&
          !board[homeRow][2] &&
          !board[homeRow][3] &&
          !this.isSquareBlocked(homeRow, 2) &&
          !this.isSquareBlocked(homeRow, 3) &&
          !this.isSquareAttacked(homeRow, 3, enemy, board) &&
          !this.isSquareAttacked(homeRow, 2, enemy, board)
        ) {
          moves.push({ fromR: r, fromC: c, toR: homeRow, toC: 2, capture: false, isCastle: 'Q' });
        }
      }
    }

    return moves;
  }

  getShieldKnockbackSquare(fromR, fromC, targetR, targetC, board = this.board) {
    const stepR = Math.sign(targetR - fromR);
    const stepC = Math.sign(targetC - fromC);
    if (stepR === 0 && stepC === 0) return null;
    const pushR = targetR + stepR;
    const pushC = targetC + stepC;
    if (!inBounds(pushR, pushC)) return null;
    if (board[pushR][pushC]) return null;
    const pushSq = coordsToSquare(pushR, pushC);
    const hasHazard = this.tileEffects.some(
      (eff) => eff.square === pushSq && (eff.type === 'fire' || eff.type === 'blocked' || eff.type === 'hazard')
    );
    if (hasHazard) return null;
    return { r: pushR, c: pushC };
  }

  _simulateMove(move, board = this.board, allowShieldBypass = false) {
    const next = cloneBoard(board);
    const piece = next[move.fromR][move.fromC];
    const target = next[move.toR][move.toC];

    // Universal shield passive: absorbs capture, bounces attacker back & applies 1-square Knockback
    // UNLESS attacker is Royal (King / Swift King) or last-resort mate bypass is active.
    if (
      target &&
      this.isShieldEffectiveAgainstCapture(move.toR, move.toC, next, this.tileEffects, allowShieldBypass, piece)
    ) {
      this.decrementPieceShield(target);
      piece.hasMoved = true;
      const kb = this.getShieldKnockbackSquare(move.fromR, move.fromC, move.toR, move.toC, next);
      if (kb) {
        next[kb.r][kb.c] = target;
        next[move.toR][move.toC] = null;
      }
      return next;
    }

    next[move.fromR][move.fromC] = null;

    if (move.isEnPassant) {
      next[move.fromR][move.toC] = null;
    }

    if (move.isCastle === 'K') {
      const rook = next[move.fromR][7];
      next[move.fromR][7] = null;
      next[move.fromR][5] = rook;
    } else if (move.isCastle === 'Q') {
      const rook = next[move.fromR][0];
      next[move.fromR][0] = null;
      next[move.fromR][3] = rook;
    }

    if (move.promotion) {
      next[move.toR][move.toC] = createPieceInstance(move.promotion, piece.color, {
        hasMoved: true,
        state: piece.state,
      });
    } else {
      piece.hasMoved = true;
      next[move.toR][move.toC] = piece;
    }
    return next;
  }

  getLegalMovesForSquare(r, c, allowShieldBypass = true) {
    if (this.status !== 'playing' || this.pendingPostCapture) return [];

    // During Dark Sphere Mind Control subphase, ONLY the mind-controlled piece can move
    // and strictly CANNOT capture or damage pieces of its own originalColor!
    if (this.pendingMindControl) {
      if (r !== this.pendingMindControl.targetR || c !== this.pendingMindControl.targetC) return [];
      return this.getMindControlLegalMoves();
    }

    // During Necromancer Post-Move (Extramove) subphase, ONLY allied Zombies can move
    if (this.pendingPostMove) {
      const p = this.board[r]?.[c];
      if (!p || p.color !== this.pendingPostMove.color || !p.state?.isZombie) return [];
      const necro = this.board[this.pendingPostMove.r]?.[this.pendingPostMove.c];
      if (!necro || (Number(necro.state?.magic) || 0) < NECROMANCER_ABILITIES.extramove.cost) return [];
      const canBypass =
        allowShieldBypass && this.isLastResortShieldBypassActive(p.color, this.board);
      const pseudo = this._getPseudoMoves(r, c, this.board);
      return pseudo.filter((m) => !this.isKingInCheck(p.color, this._simulateMove(m, this.board, canBypass)));
    }

    // During Sovereign Post-Move (Assault Order) subphase, ONLY Exalted allies in command range can move
    if (this.pendingSovereignPostMove) {
      const { r: sr, c: sc, color } = this.pendingSovereignPostMove;
      const sov = this.board[sr]?.[sc];
      if (!sov || (Number(sov.state?.authority) || 0) < SOVEREIGN_ABILITIES.assaultOrder.cost) {
        return [];
      }
      const inRange = ChessEngine.getCommandRangeSquares(sr, sc).some((sq) => sq.r === r && sq.c === c);
      const p = this.board[r]?.[c];
      if (!inRange || !p || p.color !== color || !p.state?.isExalted) return [];
      const canBypass = allowShieldBypass && this.isLastResortShieldBypassActive(color, this.board);
      return this._getPseudoMoves(r, c, this.board).filter(
        (m) => !this.isKingInCheck(color, this._simulateMove(m, this.board, canBypass))
      );
    }

    const piece = this.board[r]?.[c];
    if (!piece || piece.color !== this.turn) return [];

    const canBypass =
      allowShieldBypass && this.isLastResortShieldBypassActive(piece.color, this.board);

    const pseudo = this._getPseudoMoves(r, c, this.board);
    const legal = [];
    for (const move of pseudo) {
      const simulated = this._simulateMove(move, this.board, canBypass);
      if (!this.isKingInCheck(piece.color, simulated)) {
        const target = move.capture && !move.isEnPassant ? this.board[move.toR]?.[move.toC] : null;
        if (
          target &&
          this.isShieldEffectiveAgainstCapture(
            move.toR,
            move.toC,
            this.board,
            this.tileEffects,
            canBypass,
            piece
          )
        ) {
          const kb = this.getShieldKnockbackSquare(r, c, move.toR, move.toC, this.board);
          legal.push({ ...move, shieldHit: true, willKnockback: Boolean(kb), knockbackTo: kb || null });
        } else {
          legal.push(move);
        }
      } else if (piece.type === 'G' && move.capture) {
        const savingCombo = this._findGojoCaptureSavingCombo(move, this.board, canBypass);
        if (savingCombo) {
          legal.push({ ...move, requiresSavingAoE: true, savingCombo });
        }
      }
    }
    return legal;
  }

  getAllLegalMoves(color = this.turn, allowShieldBypass = true) {
    const savedTurn = this.turn;
    this.turn = color;
    const all = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (this.board[r][c]?.color === color) {
          all.push(...this.getLegalMovesForSquare(r, c, allowShieldBypass));
        }
      }
    }
    this.turn = savedTurn;
    return all;
  }

  /* ========================================================================
     Move Execution, SAN Generation & End-of-Game Checks
     ======================================================================== */

  _buildSan(move, movingPiece, allMovesBefore) {
    if (move.isCastle === 'K') return 'O-O';
    if (move.isCastle === 'Q') return 'O-O-O';

    const destSq = coordsToSquare(move.toR, move.toC);
    let san = '';

    if (movingPiece.type === 'P' || movingPiece.type === 'SP') {
      if (move.capture) {
        san += `${FILES[move.fromC]}x`;
      }
      san += destSq;
      if (move.promotion) {
        const promoSan = PIECE_REGISTRY[move.promotion]?.sanCode || move.promotion;
        san += `=${promoSan}`;
      }
    } else {
      san += PIECE_REGISTRY[movingPiece.type]?.sanCode || movingPiece.type;

      // Disambiguation if another identical piece can reach the same target
      const ambiguous = allMovesBefore.filter(
        (m) =>
          (m.fromR !== move.fromR || m.fromC !== move.fromC) &&
          m.toR === move.toR &&
          m.toC === move.toC &&
          this.board[m.fromR][m.fromC]?.type === movingPiece.type
      );

      if (ambiguous.length > 0) {
        const sameFile = ambiguous.some((m) => m.fromC === move.fromC);
        const sameRank = ambiguous.some((m) => m.fromR === move.fromR);
        if (!sameFile) {
          san += FILES[move.fromC];
        } else if (!sameRank) {
          san += String(8 - move.fromR);
        } else {
          san += coordsToSquare(move.fromR, move.fromC);
        }
      }

      if (move.capture) san += 'x';
      san += destSq;
    }

    return san;
  }

  /**
   * Executes a legal move. Returns move result metadata or null if illegal.
   */
  makeMove(fromR, fromC, toR, toC, promotion = null, options = {}) {
    if (this.status !== 'playing' || this.pendingPostCapture) return null;

    if (this.pendingMindControl) {
      return this.executeMindControlMove(fromR, fromC, toR, toC, promotion);
    }
    if (this.pendingPostMove) {
      return this.executeNecromancerExtramove(fromR, fromC, toR, toC, promotion);
    }
    if (this.pendingSovereignPostMove) {
      return this.executeSovereignAssaultOrder(fromR, fromC, toR, toC, promotion);
    }

    let chosen = options.prevalidatedMove || null;
    if (!chosen) {
      const legalMoves = this.getLegalMovesForSquare(fromR, fromC);
      const matching = legalMoves.filter((m) => m.toR === toR && m.toC === toC);
      if (matching.length === 0) return null;

      chosen = matching[0];
      if (matching.some((m) => m.promotion)) {
        const promoType = (promotion || 'Q').toUpperCase();
        chosen = matching.find((m) => m.promotion === promoType) || matching[0];
      }
    }

    const movingPiece = this.board[fromR][fromC];
    if (!movingPiece) return null;
    const moverColor = movingPiece.color;
    let san = '';
    if (!options.fastSearch) {
      const allMovesBefore = this.getAllLegalMoves(moverColor);
      san = this._buildSan(chosen, movingPiece, allMovesBefore);
    }

    // Identify captured piece
    const capturedPiece = chosen.isEnPassant
      ? this.board[fromR][toC]
      : this.board[toR][toC];

    let shieldBounce = false;
    let knockback = null;
    let gojoEnergyGain = null;
    const resourceGains = [];

    const canBypassShield = this.isLastResortShieldBypassActive(moverColor, this.board);

    // Universal shield passive: absorbs capture, bounces attacker back & applies 1-square Knockback
    // UNLESS attacker is Royal (King / Swift King) or last-resort mate bypass is active.
    if (
      capturedPiece &&
      this.isShieldEffectiveAgainstCapture(
        toR,
        toC,
        this.board,
        this.tileEffects,
        canBypassShield,
        movingPiece
      )
    ) {
      const remHp = this.decrementPieceShield(capturedPiece);
      movingPiece.hasMoved = true;
      shieldBounce = true;
      const kb = this.getShieldKnockbackSquare(fromR, fromC, toR, toC, this.board);
      if (kb) {
        this.board[kb.r][kb.c] = capturedPiece;
        this.board[toR][toC] = null;
        knockback = { fromR: toR, fromC: toC, toR: kb.r, toC: kb.c };
        san += remHp > 0 ? `[Escudo ${remHp}/${capturedPiece.state?.shieldMaxHp || 2}→${coordsToSquare(kb.r, kb.c)}]` : `[Escudo→${coordsToSquare(kb.r, kb.c)}]`;
      } else {
        san += remHp > 0 ? `[Escudo ${remHp}/${capturedPiece.state?.shieldMaxHp || 2}]` : '[Escudo]';
      }
    } else {
      // Hook: onBeforeCaptured (allows custom pieces to modify/react before capture)
      if (capturedPiece) {
        const hookResult = this._runPieceHook(capturedPiece, 'onBeforeCaptured', {
          engine: this,
          attacker: movingPiece,
          victim: capturedPiece,
          move: chosen,
        });
        if (hookResult && hookResult.cancelCapture) {
          return null;
        }
      }

      // Apply move on live board
      this.board[fromR][fromC] = null;
      if (chosen.isEnPassant) {
        this.board[fromR][toC] = null;
      }

      if (chosen.isCastle === 'K') {
        const rook = this.board[fromR][7];
        this.board[fromR][7] = null;
        rook.hasMoved = true;
        this.board[fromR][5] = rook;
      } else if (chosen.isCastle === 'Q') {
        const rook = this.board[fromR][0];
        this.board[fromR][0] = null;
        rook.hasMoved = true;
        this.board[fromR][3] = rook;
      }

      if (chosen.promotion) {
        this.board[toR][toC] = createPieceInstance(chosen.promotion, moverColor, {
          hasMoved: true,
          state: movingPiece.state,
        });
      } else {
        movingPiece.hasMoved = true;
        this.board[toR][toC] = movingPiece;
      }

      // Record captured piece in global graveyard & Soul Vault
      if (capturedPiece) {
        this._recordFallenPiece(capturedPiece, moverColor);
      }

      // Imperial Bonus: +1 extra PTS when the capturing piece is Exalted!
      const imperialBonus = capturedPiece && movingPiece.state?.isExalted ? 1 : 0;
      const basePts = capturedPiece ? getCapturePoints(capturedPiece.type) + imperialBonus : 0;

      // Sukuna Finger collection, Gojo Cursed Energy, Necromancer Magic & Sovereign Authority gain on normal capture
      if (capturedPiece && movingPiece.type === 'S') {
        const resFingers = this._addSukunaFingers(this.board[toR][toC], basePts);
        resourceGains.push({ r: toR, c: toC, type: 'S', ...resFingers });
      }
      if (capturedPiece && movingPiece.type === 'G') {
        const resEnergy = this._addGojoEnergy(this.board[toR][toC], basePts);
        gojoEnergyGain = { r: toR, c: toC, ...resEnergy };
        resourceGains.push({ r: toR, c: toC, type: 'G', ...resEnergy });
      }
      if (capturedPiece && movingPiece.type === 'M') {
        const resMagic = this._addNecromancerMagic(this.board[toR][toC], basePts);
        resourceGains.push({ r: toR, c: toC, type: 'M', ...resMagic });
      }
      if (capturedPiece && movingPiece.type === 'V') {
        const resAuth = this._addSovereignAuthority(this.board[toR][toC], basePts);
        resourceGains.push({ r: toR, c: toC, type: 'V', ...resAuth });
      }

      // Allied captures grant PTS / Fingers (including +1 Imperial Bonus if Exalted!) to all live friendly Super Pieces
      if (capturedPiece && this.alliedCapturesGrantPoints) {
        const alliedGains = this._awardAlliedSuperPiecesPoints(
          moverColor,
          basePts,
          this.board[toR][toC]?.id
        );
        resourceGains.push(...alliedGains);
      }
    }

    // Update castling rights
    if (!shieldBounce) {
      if (PIECE_REGISTRY[movingPiece.type]?.isRoyal) {
        if (moverColor === 'w') {
          this.castling.wK = false;
          this.castling.wQ = false;
        } else {
          this.castling.bK = false;
          this.castling.bQ = false;
        }
      }
      if (fromR === 7 && fromC === 7) this.castling.wK = false;
      if (fromR === 7 && fromC === 0) this.castling.wQ = false;
      if (fromR === 0 && fromC === 7) this.castling.bK = false;
      if (fromR === 0 && fromC === 0) this.castling.bQ = false;
      if (toR === 7 && toC === 7) this.castling.wK = false;
      if (toR === 7 && toC === 0) this.castling.wQ = false;
      if (toR === 0 && toC === 7) this.castling.bK = false;
      if (toR === 0 && toC === 0) this.castling.bQ = false;
    }

    // Update en passant target
    if (!shieldBounce && chosen.isDoublePawn) {
      this.enPassant = { r: (fromR + toR) / 2, c: fromC };
    } else {
      this.enPassant = null;
    }

    // Halfmove & fullmove clocks
    if (movingPiece.type === 'P' || (chosen.capture && !shieldBounce)) {
      this.halfmoveClock = 0;
    } else {
      this.halfmoveClock++;
    }
    if (moverColor === 'b') {
      this.fullmoveNumber++;
    }

    // Increment player's clock
    if (this.baseTimeMs > 0 && this.incrementMs > 0) {
      if (moverColor === 'w') this.whiteTimeMs += this.incrementMs;
      else this.blackTimeMs += this.incrementMs;
    }

    // Hook: onKill
    if (capturedPiece && !shieldBounce) {
      this._runPieceHook(this.board[toR][toC], 'onKill', {
        engine: this,
        attacker: this.board[toR][toC],
        victim: capturedPiece,
        move: chosen,
      });
    }

    // Satoru Gojo post-capture subphase: if Gojo captured an enemy piece and has
    // at least one Capture Technique available, pause turn transition for player choice.
    const landedPiece = this.board[toR][toC];
    if (
      !options.skipPostCapture &&
      capturedPiece &&
      !shieldBounce &&
      landedPiece?.type === 'G' &&
      this.getValidGojoPostCaptureOptions(toR, toC, this.board, moverColor).hasAny
    ) {
      const oppColor = oppositeColor(moverColor);
      const inCheck = this.isKingInCheck(oppColor);
      if (inCheck) san += '+';

      this.pendingPostCapture = {
        pieceId: landedPiece.id,
        r: toR,
        c: toC,
        color: moverColor,
      };
      this.lastMove = {
        fromR,
        fromC,
        toR,
        toC,
        san,
        capture: true,
        shieldBounce: false,
        isCastle: null,
        promotion: null,
        inCheck,
      };

      this.snapshots.push(this.createSnapshot(san));
      this.viewIndex = this.snapshots.length - 1;

      return {
        move: this.lastMove,
        awaitingPostCapture: true,
        energyGain: gojoEnergyGain,
        resourceGains,
        fireKills: [],
        shrineEvents: [],
        status: this.status,
        winner: this.winner,
        statusReason: this.statusReason,
      };
    }

    // El Nigromante post-move subphase (Extramove 3 PTS or Launch 10 PTS)
    if (
      !options.skipPostCapture &&
      !shieldBounce &&
      landedPiece?.type === 'M' &&
      this.getValidNecromancerPostMoveOptions(toR, toC, this.board, moverColor).hasAny
    ) {
      const oppColor = oppositeColor(moverColor);
      const inCheck = this.isKingInCheck(oppColor);
      if (inCheck) san += '+';

      this.pendingPostMove = {
        pieceId: landedPiece.id,
        r: toR,
        c: toC,
        color: moverColor,
      };
      this.lastMove = {
        fromR,
        fromC,
        toR,
        toC,
        san,
        capture: Boolean(capturedPiece),
        shieldBounce: false,
        isCastle: null,
        promotion: null,
        inCheck,
      };

      this.snapshots.push(this.createSnapshot(san));
      this.viewIndex = this.snapshots.length - 1;

      return {
        move: this.lastMove,
        awaitingPostMove: true,
        resourceGains,
        fireKills: [],
        shrineEvents: [],
        status: this.status,
        winner: this.winner,
        statusReason: this.statusReason,
      };
    }

    // El Soberano post-move subphase (Égida Real 8 PTS or Orden de Asalto 10 PTS)
    if (
      !options.skipPostCapture &&
      !options.isAssaultOrderMove &&
      !shieldBounce &&
      landedPiece?.type === 'V' &&
      this.getValidSovereignPostMoveOptions(toR, toC, this.board, moverColor).hasAny
    ) {
      const oppColor = oppositeColor(moverColor);
      const inCheck = this.isKingInCheck(oppColor);
      if (inCheck) san += '+';

      this.pendingSovereignPostMove = {
        pieceId: landedPiece.id,
        r: toR,
        c: toC,
        color: moverColor,
      };
      this.lastMove = {
        fromR,
        fromC,
        toR,
        toC,
        san,
        capture: Boolean(capturedPiece),
        shieldBounce: false,
        isCastle: null,
        promotion: null,
        inCheck,
      };

      this.snapshots.push(this.createSnapshot(san));
      this.viewIndex = this.snapshots.length - 1;

      return {
        move: this.lastMove,
        awaitingSovereignPostMove: true,
        resourceGains,
        fireKills: [],
        shrineEvents: [],
        status: this.status,
        winner: this.winner,
        statusReason: this.statusReason,
      };
    }

    // Hook: onTurnEnd + enemy fire burns + tick tile effects
    this._runTurnHooks('onTurnEnd', moverColor);
    const fireKills = this._processTurnEndEffects(moverColor);

    // Party Anomaly: act after each legal move
    let anomalyEvent = null;
    if (this.anomalyState && this.status === 'playing') {
      const movedType = chosen.isCastle ? 'K' : (landedPiece?.type || movingPiece.type);
      anomalyEvent = this._runAnomalyTurn(
        moverColor,
        movedType,
        landedPiece?.id || null,
        toR,
        toC,
        options
      );
    }

    // Switch turn
    this.turn = oppositeColor(moverColor);

    // Hook: onTurnStart + Malevolent Shrine ticks
    this._runTurnHooks('onTurnStart', this.turn);
    const shrineEvents = this._processTurnStartEffects(this.turn);

    // Track threefold repetition
    const posKey = this.getPositionKey();
    this.positionCounts[posKey] = (this.positionCounts[posKey] || 0) + 1;

    // Check game-end conditions (preserve anomaly_kill if Anomaly already killed a King)
    const inCheck = this.status === 'playing' ? this.isKingInCheck(this.turn) : false;
    if (this.status === 'playing') {
      this._updateGameEndStatus();
    }

    if (this.status === 'checkmate') {
      san += '#';
    } else if (inCheck) {
      san += '+';
    }

    this.lastMove = {
      fromR,
      fromC,
      toR,
      toC,
      san,
      capture: Boolean(capturedPiece) && !shieldBounce,
      shieldBounce,
      knockback,
      isCastle: chosen.isCastle || null,
      promotion: chosen.promotion || null,
      inCheck,
      anomalyEvent: anomalyEvent
        ? {
            type: anomalyEvent.type,
            name: anomalyEvent.name,
            kills: anomalyEvent.kills,
            fractured: anomalyEvent.fractured,
          }
        : null,
    };

    // Push full JSON snapshot
    this.snapshots.push(this.createSnapshot(san));
    this.viewIndex = this.snapshots.length - 1;

    return {
      move: this.lastMove,
      awaitingPostCapture: false,
      energyGain: gojoEnergyGain,
      resourceGains,
      fireKills,
      shrineEvents,
      anomalyEvent,
      status: this.status,
      winner: this.winner,
      statusReason: this.statusReason,
    };
  }

  /* ========================================================================
     Party Anomaly Mode: 3 SCP-Inspired Neutral Invulnerable Entities
     ======================================================================== */

  _getAnomalyClassicValue(type) {
    switch (type) {
      case 'P':
        return 1;
      case 'N':
      case 'B':
        return 3;
      case 'R':
        return 5;
      case 'Q':
        return 9;
      case 'K':
      case 'SK':
        return 100;
      default:
        return PIECE_REGISTRY[type]?.value || 1;
    }
  }

  _killPieceByAnomaly(r, c, scenario) {
    const victim = this.board[r]?.[c];
    if (!victim || victim.color === 'neutral' || victim.invulnerable) return null;
    this.board[r][c] = null;
    const isKing = Boolean(PIECE_REGISTRY[victim.type]?.isRoyal);
    if (isKing && this.status === 'playing') {
      const winnerColor = oppositeColor(victim.color);
      this.status = 'anomaly_kill';
      this.winner = winnerColor;
      const deadSide = victim.color === 'w' ? 'Blanco' : 'Negro';
      const winSide = winnerColor === 'w' ? 'Blancas' : 'Negras';
      this.statusReason = `${scenario.name} eliminó al Rey ${deadSide}. ¡Victoria instantánea para ${winSide}!`;
    }
    return {
      r,
      c,
      type: victim.type,
      color: victim.color,
      isKing,
      square: coordsToSquare(r, c),
    };
  }

  _runAnomalyTurn(moverColor, movedType, movedPieceId, toR, toC, options = {}) {
    const st = this.anomalyState;
    if (!st) return null;

    // Locate the anomaly piece on board (self-heal coordinates if needed)
    let anomalyPiece = this.board[st.r]?.[st.c];
    if (!anomalyPiece || !anomalyPiece.invulnerable) {
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = this.board[r][c];
          if (p && p.color === 'neutral' && p.invulnerable) {
            anomalyPiece = p;
            st.r = r;
            st.c = c;
            break;
          }
        }
      }
    }
    if (!anomalyPiece) return null;

    const scenario = getAnomalyScenarioById(st.type);
    const deterministic = Boolean(options.deterministic || options.fastSearch);
    const recordChoreography = !options.fastSearch;

    // Always track last moved piece per side (even on dormant turns)
    st.moveSeq = (st.moveSeq || 0) + 1;
    st.lastMoved[moverColor] = {
      pieceId: movedPieceId,
      type: movedType,
      value: this._getAnomalyClassicValue(movedType),
      r: toR,
      c: toC,
      moveSeq: st.moveSeq,
    };

    // Respect activation frequency (1 = every move, 2 = every full round of 2 moves)
    const freq = st.frequency === 2 ? 2 : 1;
    st.movesSinceAct = (st.movesSinceAct || 0) + 1;
    if (st.movesSinceAct < freq) {
      return null;
    }
    st.movesSinceAct = 0;

    const event = {
      type: st.type,
      name: scenario.name,
      startR: st.r,
      startC: st.c,
      preBoard: recordChoreography ? cloneBoard(this.board) : null,
      target: null,
      auraSquares: [],
      boardAfterMove: null,
      steps: [],
      kills: [],
      fractured: [],
    };

    if (st.type === 'anomaly_weight') {
      // 1. Sabueso Carmesí (Rastreador de Valor)
      const candidates = [];
      for (const side of ['w', 'b']) {
        const rec = st.lastMoved[side];
        if (!rec) continue;
        let found = rec.pieceId ? this._findPieceById(rec.pieceId, this.board) : null;
        if (!found) {
          const atSq = this.board[rec.r]?.[rec.c];
          if (atSq && atSq.color === side) {
            found = { piece: atSq, r: rec.r, c: rec.c };
          }
        }
        if (found) {
          const cheb = Math.max(Math.abs(found.r - st.r), Math.abs(found.c - st.c));
          const euclSq = (found.r - st.r) ** 2 + (found.c - st.c) ** 2;
          candidates.push({
            side,
            r: found.r,
            c: found.c,
            type: found.piece.type,
            value: this._getAnomalyClassicValue(found.piece.type),
            cheb,
            euclSq,
            moveSeq: rec.moveSeq || 0,
          });
        }
      }

      if (candidates.length > 0) {
        candidates.sort((a, b) => {
          if (b.value !== a.value) return b.value - a.value;
          if (a.cheb !== b.cheb) return a.cheb - b.cheb;
          if (a.euclSq !== b.euclSq) return a.euclSq - b.euclSq;
          return b.moveSeq - a.moveSeq;
        });

        const target = candidates[0];
        event.target = { r: target.r, c: target.c, side: target.side, type: target.type };
        const dr = Math.sign(target.r - st.r);
        const dc = Math.sign(target.c - st.c);
        const nr = st.r + dr;
        const nc = st.c + dc;

        if ((dr !== 0 || dc !== 0) && inBounds(nr, nc)) {
          const fromR = st.r;
          const fromC = st.c;
          const kill = this._killPieceByAnomaly(nr, nc, scenario);
          if (kill) event.kills.push(kill);

          this.board[fromR][fromC] = null;
          this.board[nr][nc] = anomalyPiece;
          st.prevR = fromR;
          st.prevC = fromC;
          st.r = nr;
          st.c = nc;
          event.steps.push({
            fromR,
            fromC,
            toR: nr,
            toC: nc,
            kill,
            boardAfterStep: recordChoreography ? cloneBoard(this.board) : null,
          });
        }
      }
    } else if (st.type === 'anomaly_sight') {
      // 2. Monstruo Tímido (Reactivo a la Visión · hasta 3 emboscadas en cadena)
      for (let chain = 0; chain < 3; chain++) {
        const observers = [];
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            const p = this.board[r][c];
            if (!p || p.color === 'neutral' || p.invulnerable) continue;
            if (this.isPieceAttackingSquare(r, c, st.r, st.c, this.board, this.tileEffects)) {
              observers.push({
                r,
                c,
                piece: p,
                value: this._getAnomalyClassicValue(p.type),
              });
            }
          }
        }
        if (observers.length === 0) break;

        let maxVal = -1;
        for (const obs of observers) {
          if (obs.value > maxVal) maxVal = obs.value;
        }
        const top = observers.filter((o) => o.value === maxVal);
        const pick =
          deterministic || top.length === 1
            ? top[0]
            : top[Math.floor(Math.random() * top.length)];

        const fromR = st.r;
        const fromC = st.c;
        const kill = this._killPieceByAnomaly(pick.r, pick.c, scenario);
        if (kill) event.kills.push(kill);

        this.board[fromR][fromC] = null;
        this.board[pick.r][pick.c] = anomalyPiece;
        st.prevR = fromR;
        st.prevC = fromC;
        st.r = pick.r;
        st.c = pick.c;
        event.steps.push({
          fromR,
          fromC,
          toR: pick.r,
          toC: pick.c,
          kill,
          boardAfterStep: recordChoreography ? cloneBoard(this.board) : null,
        });

        if (this.status !== 'playing') break;
      }
    } else if (st.type === 'anomaly_fracture') {
      // 3. Heraldo de la Fisura (Desplazamiento espectral + Pulso sísmico 3x3)
      const emptyAdj = [];
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = st.r + dr;
          const nc = st.c + dc;
          if (inBounds(nr, nc) && !this.board[nr][nc]) {
            emptyAdj.push({ r: nr, c: nc });
          }
        }
      }

      if (emptyAdj.length > 0) {
        const nonPrev = emptyAdj.filter(
          (sq) => sq.r !== st.prevR || sq.c !== st.prevC
        );
        const pool = nonPrev.length > 0 ? nonPrev : emptyAdj;
        const dest =
          deterministic || pool.length === 1
            ? pool[0]
            : pool[Math.floor(Math.random() * pool.length)];

        const fromR = st.r;
        const fromC = st.c;
        this.board[fromR][fromC] = null;
        this.board[dest.r][dest.c] = anomalyPiece;
        st.prevR = fromR;
        st.prevC = fromC;
        st.r = dest.r;
        st.c = dest.c;
        event.steps.push({ fromR, fromC, toR: dest.r, toC: dest.c, kill: null });
      }

      if (recordChoreography) {
        event.boardAfterMove = cloneBoard(this.board);
      }

      // Apply +1 fractureStacks to all pieces in 3x3 ring around (st.r, st.c)
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nr = st.r + dr;
          const nc = st.c + dc;
          if (!inBounds(nr, nc)) continue;
          event.auraSquares.push({ r: nr, c: nc });
          const victim = this.board[nr][nc];
          if (!victim || victim.color === 'neutral' || victim.invulnerable) continue;
          if (!victim.state) victim.state = {};
          const nextStacks = (Number(victim.state.fractureStacks) || 0) + 1;
          victim.state.fractureStacks = nextStacks;
          if (nextStacks >= 2) {
            const kill = this._killPieceByAnomaly(nr, nc, scenario);
            if (kill) event.kills.push(kill);
          } else {
            event.fractured.push({
              r: nr,
              c: nc,
              type: victim.type,
              color: victim.color,
              stacks: nextStacks,
              square: coordsToSquare(nr, nc),
            });
          }
        }
      }
    }

    if (event.steps.length === 0 && event.kills.length === 0 && event.fractured.length === 0) {
      return null;
    }
    return event;
  }

  /**
   * Ends Satoru Gojo's post-capture subphase without spending Cursed Energy.
   */
  finishPostCaptureTurn() {
    if (!this.pendingPostCapture) return { ok: false };
    const moverColor = this.pendingPostCapture.color;
    if (this.isKingInCheck(moverColor, this.board)) {
      return {
        ok: false,
        error: 'Tu Rey sigue en jaque: debes activar una técnica que elimine la amenaza.',
      };
    }
    this.pendingPostCapture = null;

    this._runTurnHooks('onTurnEnd', moverColor);
    const fireKills = this._processTurnEndEffects(moverColor);

    this.turn = oppositeColor(moverColor);

    this._runTurnHooks('onTurnStart', this.turn);
    const shrineEvents = this._processTurnStartEffects(this.turn);

    const posKey = this.getPositionKey();
    this.positionCounts[posKey] = (this.positionCounts[posKey] || 0) + 1;

    const inCheck = this.isKingInCheck(this.turn);
    this._updateGameEndStatus();

    // Update the latest snapshot (the capture snapshot) with finalized turn state
    const latest = this.snapshots[this.snapshots.length - 1];
    const san = latest?.moveSan || this.lastMove?.san || '';
    const updatedSan =
      this.status === 'checkmate'
        ? san.replace(/\+?$/, '#')
        : inCheck && !san.endsWith('+') && !san.endsWith('#')
          ? `${san}+`
          : san;

    if (this.lastMove) {
      this.lastMove.san = updatedSan;
      this.lastMove.inCheck = inCheck;
    }

    this.snapshots[this.snapshots.length - 1] = this.createSnapshot(updatedSan);
    this.viewIndex = this.snapshots.length - 1;

    return {
      ok: true,
      fireKills,
      shrineEvents,
      status: this.status,
      winner: this.winner,
      statusReason: this.statusReason,
    };
  }

  /**
   * Activates one of Satoru Gojo's 4 Capture Techniques during the post-capture subphase.
   */
  castGojoTechnique(abilityId, hoverR = null, hoverC = null) {
    if (!this.pendingPostCapture || this.status !== 'playing') {
      return { ok: false, error: 'Las técnicas de Gojo solo pueden usarse justo tras capturar.' };
    }

    const { r: gr, c: gc, color: moverColor } = this.pendingPostCapture;
    const gojo = this.board[gr]?.[gc];
    if (!gojo || gojo.type !== 'G' || gojo.color !== moverColor) {
      return { ok: false, error: 'Gojo no se encuentra en la casilla de captura.' };
    }

    const def = GOJO_ABILITIES[abilityId];
    if (!def) return { ok: false, error: 'Técnica desconocida.' };

    const energy = Number(gojo.state?.cursedEnergy) || 0;
    if (energy < def.cost) {
      return { ok: false, error: `Energía Maldita insuficiente (${energy}/${def.cost} PTS).` };
    }

    if (abilityId === 'rct') {
      if (!this.specialPiecesHaveShield) {
        return { ok: false, error: 'Los escudos están desactivados en esta partida.' };
      }
      if (gojo.state?.shield) {
        return { ok: false, error: 'El Escudo ya está activo.' };
      }
    }

    if (!this.isGojoTargetValid(abilityId, hoverR, hoverC)) {
      return {
        ok: false,
        error: 'Esta técnica o cuadrícula no resuelve el jaque sobre tu Rey.',
      };
    }

    gojo.state.cursedEnergy = Math.max(0, energy - def.cost);

    let affectedSquares = [{ r: gr, c: gc }];
    const killedSquares = [];
    const shieldBrokenSquares = [];
    let shieldRestored = false;
    let totalAoEReward = 0;

    if (abilityId === 'rct') {
      gojo.state.shield = true;
      shieldRestored = true;
    } else {
      const hr = hoverR != null ? hoverR : gr;
      const hc = hoverC != null ? hoverC : gc;
      affectedSquares = ChessEngine.getGojoAreaSquares(gr, gc, def.size, hr, hc);
      for (const sq of affectedSquares) {
        const hit = this.resolveAbilityHit(sq.r, sq.c, moverColor, this.board);
        if (hit.outcome === 'killed') {
          killedSquares.push({ r: sq.r, c: sq.c, type: hit.victimType });
          totalAoEReward += getAbilityKillPoints(hit.victimType);
        } else if (hit.outcome === 'shieldBroken') {
          shieldBrokenSquares.push(hit);
        }
      }
    }

    let energyGain = null;
    if (totalAoEReward > 0) {
      const gainedInfo = this._addGojoEnergy(gojo, totalAoEReward);
      energyGain = { r: gr, c: gc, ...gainedInfo };
      this._awardAlliedSuperPiecesPoints(moverColor, totalAoEReward, gojo.id);
    }

    this.pendingPostCapture = null;

    this._runTurnHooks('onTurnEnd', moverColor);
    const fireKills = this._processTurnEndEffects(moverColor);

    this.turn = oppositeColor(moverColor);

    this._runTurnHooks('onTurnStart', this.turn);
    const shrineEvents = this._processTurnStartEffects(this.turn);

    const posKey = this.getPositionKey();
    this.positionCounts[posKey] = (this.positionCounts[posKey] || 0) + 1;

    const inCheck = this.isKingInCheck(this.turn);
    this._updateGameEndStatus();

    const tagMap = { red: 'G:Red', blue: 'G:Blue', purple: 'G:Purple', rct: 'G:RCT' };
    let san = tagMap[abilityId] || 'G:Tech';
    if (this.status === 'checkmate') san += '#';
    else if (inCheck) san += '+';

    this.lastMove = {
      fromR: gr,
      fromC: gc,
      toR: gr,
      toC: gc,
      san,
      abilityId: `gojo-${abilityId}`,
      affectedSquares,
      killedSquares,
      inCheck,
    };

    this.snapshots.push(this.createSnapshot(san));
    this.viewIndex = this.snapshots.length - 1;

    return {
      ok: true,
      abilityId,
      affectedSquares,
      killedSquares,
      shieldBrokenSquares,
      shieldRestored,
      shieldRestoredAt: shieldRestored ? { r: gr, c: gc } : null,
      energyGain,
      fireKills,
      shrineEvents,
      san,
      status: this.status,
      winner: this.winner,
      statusReason: this.statusReason,
    };
  }

  /**
   * Executes Satoru Gojo's direct turn action: Red (5 PTS).
   * Fires a Queen-ray projectile (max 6 squares, no jumping, must hit a piece),
   * detonates the 4-square directional pattern, and ends the turn immediately without moving Gojo.
   */
  castGojoDirectRed(gojoR, gojoC, target = null) {
    if (this.status !== 'playing' || this.pendingPostCapture) {
      return { ok: false, error: 'Rojo solo puede lanzarse como acción directa al inicio de tu turno.' };
    }

    const gojo = this.board[gojoR]?.[gojoC];
    if (!gojo || gojo.type !== 'G' || gojo.color !== this.turn) {
      return { ok: false, error: 'Debes seleccionar a tu Satoru Gojo en tu turno.' };
    }

    const cost = GOJO_ABILITIES.red.cost;
    const energy = Number(gojo.state?.cursedEnergy) || 0;
    if (energy < cost) {
      return { ok: false, error: `Energía Maldita insuficiente (${energy}/${cost} PTS).` };
    }

    let dir = null;
    if (target && (typeof target.dr === 'number' || typeof target.dc === 'number')) {
      dir = { dr: Math.sign(target.dr || 0), dc: Math.sign(target.dc || 0) };
    } else if (target && inBounds(target.r, target.c)) {
      const rawDr = target.r - gojoR;
      const rawDc = target.c - gojoC;
      if ((rawDr !== 0 || rawDc !== 0) && (rawDr === 0 || rawDc === 0 || Math.abs(rawDr) === Math.abs(rawDc))) {
        dir = { dr: Math.sign(rawDr), dc: Math.sign(rawDc) };
      }
    }

    const traced = dir ? ChessEngine.traceGojoRedRay(gojoR, gojoC, dir, this.board) : null;
    if (!traced || traced.area.length === 0) {
      return { ok: false, error: 'Objetivo inválido: Rojo requiere impactar una ficha en hasta 6 casillas.' };
    }

    const moverColor = gojo.color;
    if (!this._doesAbilityResolveCheck(this.board, moverColor, traced.area)) {
      return { ok: false, error: 'No puedes lanzar Rojo mientras tu Rey siga en jaque.' };
    }

    gojo.state.cursedEnergy = Math.max(0, energy - cost);

    const affectedSquares = traced.area;
    const killedSquares = [];
    const shieldBrokenSquares = [];
    let totalReward = 0;

    for (const sq of affectedSquares) {
      const hit = this.resolveAbilityHit(sq.r, sq.c, moverColor, this.board);
      if (hit.outcome === 'killed') {
        killedSquares.push({ r: sq.r, c: sq.c, type: hit.victimType });
        totalReward += getAbilityKillPoints(hit.victimType);
      } else if (hit.outcome === 'shieldBroken') {
        shieldBrokenSquares.push(hit);
      }
    }

    let energyGain = null;
    if (totalReward > 0) {
      const gainedInfo = this._addGojoEnergy(gojo, totalReward);
      energyGain = { r: gojoR, c: gojoC, ...gainedInfo };
      this._awardAlliedSuperPiecesPoints(moverColor, totalReward, gojo.id);
    }

    this.enPassant = null;
    this.halfmoveClock = 0;
    if (moverColor === 'b') this.fullmoveNumber++;

    if (this.baseTimeMs > 0 && this.incrementMs > 0) {
      if (moverColor === 'w') this.whiteTimeMs += this.incrementMs;
      else this.blackTimeMs += this.incrementMs;
    }

    this._runTurnHooks('onTurnEnd', moverColor);
    const fireKills = this._processTurnEndEffects(moverColor);

    this.turn = oppositeColor(moverColor);

    this._runTurnHooks('onTurnStart', this.turn);
    const shrineEvents = this._processTurnStartEffects(this.turn);

    const posKey = this.getPositionKey();
    this.positionCounts[posKey] = (this.positionCounts[posKey] || 0) + 1;

    const inCheck = this.isKingInCheck(this.turn);
    this._updateGameEndStatus();

    let san = `G:Red(${coordsToSquare(traced.impact.r, traced.impact.c)})`;
    if (this.status === 'checkmate') san += '#';
    else if (inCheck) san += '+';

    this.lastMove = {
      fromR: gojoR,
      fromC: gojoC,
      toR: gojoR,
      toC: gojoC,
      san,
      abilityId: 'gojo-red',
      affectedSquares,
      killedSquares,
      inCheck,
    };

    this.snapshots.push(this.createSnapshot(san));
    this.viewIndex = this.snapshots.length - 1;

    return {
      ok: true,
      abilityId: 'red',
      affectedSquares,
      killedSquares,
      shieldBrokenSquares,
      energyGain,
      fireKills,
      shrineEvents,
      san,
      status: this.status,
      winner: this.winner,
      statusReason: this.statusReason,
    };
  }

  /* ========================================================================
     El Nigromante Active Skills, Soul Vault, Extramove & Mind Control
     ======================================================================== */

  _finalizeTurnAction(moverColor, sanBase, lastMoveExtra = {}) {
    this.enPassant = null;
    this.halfmoveClock = 0;
    if (moverColor === 'b') this.fullmoveNumber++;

    if (this.baseTimeMs > 0 && this.incrementMs > 0) {
      if (moverColor === 'w') this.whiteTimeMs += this.incrementMs;
      else this.blackTimeMs += this.incrementMs;
    }

    this._runTurnHooks('onTurnEnd', moverColor);
    const fireKills = this._processTurnEndEffects(moverColor);

    this.turn = oppositeColor(moverColor);

    this._runTurnHooks('onTurnStart', this.turn);
    const shrineEvents = this._processTurnStartEffects(this.turn);

    const posKey = this.getPositionKey();
    this.positionCounts[posKey] = (this.positionCounts[posKey] || 0) + 1;

    const inCheck = this.isKingInCheck(this.turn);
    this._updateGameEndStatus();

    let san = sanBase;
    if (this.status === 'checkmate') san += '#';
    else if (inCheck) san += '+';

    this.lastMove = {
      san,
      inCheck,
      ...lastMoveExtra,
    };

    this.snapshots.push(this.createSnapshot(san));
    this.viewIndex = this.snapshots.length - 1;

    return {
      san,
      fireKills,
      shrineEvents,
      status: this.status,
      winner: this.winner,
      statusReason: this.statusReason,
    };
  }

  finishNecromancerPostMoveTurn() {
    if (!this.pendingPostMove) return { ok: false };
    const moverColor = this.pendingPostMove.color;
    this.pendingPostMove = null;

    this._runTurnHooks('onTurnEnd', moverColor);
    const fireKills = this._processTurnEndEffects(moverColor);

    this.turn = oppositeColor(moverColor);

    this._runTurnHooks('onTurnStart', this.turn);
    const shrineEvents = this._processTurnStartEffects(this.turn);

    const posKey = this.getPositionKey();
    this.positionCounts[posKey] = (this.positionCounts[posKey] || 0) + 1;

    const inCheck = this.isKingInCheck(this.turn);
    this._updateGameEndStatus();

    const latest = this.snapshots[this.snapshots.length - 1];
    const san = latest?.moveSan || this.lastMove?.san || '';
    const updatedSan =
      this.status === 'checkmate'
        ? san.replace(/\+?$/, '#')
        : inCheck && !san.endsWith('+') && !san.endsWith('#')
          ? `${san}+`
          : san;

    if (this.lastMove) {
      this.lastMove.san = updatedSan;
      this.lastMove.inCheck = inCheck;
    }

    this.snapshots[this.snapshots.length - 1] = this.createSnapshot(updatedSan);
    this.viewIndex = this.snapshots.length - 1;

    return {
      ok: true,
      fireKills,
      shrineEvents,
      status: this.status,
      winner: this.winner,
      statusReason: this.statusReason,
    };
  }

  executeNecromancerExtramove(fromR, fromC, toR, toC, promotion = null) {
    if (!this.pendingPostMove || this.status !== 'playing') return null;
    const { r: nr, c: nc, color: moverColor } = this.pendingPostMove;
    const necro = this.board[nr]?.[nc];
    if (!necro || necro.type !== 'M') return null;
    const magic = Number(necro.state?.magic) || 0;
    if (magic < NECROMANCER_ABILITIES.extramove.cost) return null;

    const legal = this.getLegalMovesForSquare(fromR, fromC).filter(
      (m) => m.toR === toR && m.toC === toC
    );
    if (legal.length === 0) return null;
    const promoType = (promotion || 'Q').toUpperCase();
    const chosen = legal.find((m) => m.promotion === promoType) || legal[0];

    const zombie = this.board[fromR][fromC];
    const captured = chosen.isEnPassant ? this.board[fromR][toC] : this.board[toR][toC];
    const canBypass = this.isLastResortShieldBypassActive(moverColor, this.board);
    let shieldBounce = false;

    necro.state.magic = Math.max(0, magic - NECROMANCER_ABILITIES.extramove.cost);

    if (
      captured &&
      this.isShieldEffectiveAgainstCapture(toR, toC, this.board, this.tileEffects, canBypass, zombie)
    ) {
      this.decrementPieceShield(captured);
      zombie.hasMoved = true;
      shieldBounce = true;
      const kb = this.getShieldKnockbackSquare(fromR, fromC, toR, toC, this.board);
      if (kb) {
        this.board[kb.r][kb.c] = captured;
        this.board[toR][toC] = null;
      }
    } else {
      this.board[fromR][fromC] = null;
      if (chosen.isEnPassant) this.board[fromR][toC] = null;
      if (chosen.promotion) {
        const promoted = this._createZombieInstance(
          chosen.promotion,
          moverColor,
          zombie.state?.originalColor,
          Boolean(zombie.state?.summonedFromVault)
        );
        this.board[toR][toC] = promoted;
      } else {
        zombie.hasMoved = true;
        this.board[toR][toC] = zombie;
      }
      if (captured) {
        this._recordFallenPiece(captured, moverColor);
        this._awardAlliedSuperPiecesPoints(moverColor, getCapturePoints(captured.type));
      }
    }

    this.pendingPostMove = null;
    const sanBase = `M:Extra(${coordsToSquare(fromR, fromC)}-${coordsToSquare(toR, toC)})`;
    const fin = this._finalizeTurnAction(moverColor, sanBase, {
      fromR,
      fromC,
      toR,
      toC,
      capture: Boolean(captured) && !shieldBounce,
      shieldBounce,
      abilityId: 'necro-extramove',
    });

    return {
      move: this.lastMove,
      ...fin,
    };
  }

  castNecromancerSummon(necroR, necroC, soulUid, targetR, targetC) {
    if (this.status !== 'playing' || this.pendingPostCapture || this.pendingPostMove || this.pendingMindControl) {
      return { ok: false, error: 'Invocación solo puede usarse como acción directa de turno.' };
    }
    const necro = this.board[necroR]?.[necroC];
    if (!necro || necro.type !== 'M' || necro.color !== this.turn) {
      return { ok: false, error: 'Debes seleccionar a tu Nigromante en tu turno.' };
    }
    const moverColor = necro.color;
    const vault = this.soulVault[moverColor] || [];
    const idx = vault.findIndex((s) => s.uid === soulUid);
    if (idx < 0) return { ok: false, error: 'Alma no encontrada en el Soul Vault.' };
    const soul = vault[idx];

    const magic = Number(necro.state?.magic) || 0;
    if (magic < soul.cost) {
      return { ok: false, error: `Magia insuficiente (${magic}/${soul.cost} PTS).` };
    }

    const validSquares = this.getNecromancerSummonSquares(necroR, necroC, this.board);
    if (!validSquares.some((sq) => sq.r === targetR && sq.c === targetC)) {
      return { ok: false, error: 'Debes invocar en una casilla vacía a distancia de caballo (2×1).' };
    }

    // Verify King is not left in check after summoning
    const sim = cloneBoard(this.board);
    sim[targetR][targetC] = this._createZombieInstance(soul.type, moverColor, soul.originalColor, true);
    if (this.isKingInCheck(moverColor, sim)) {
      return { ok: false, error: 'No puedes invocar ahí mientras tu Rey siga en jaque.' };
    }

    necro.state.magic = Math.max(0, magic - soul.cost);
    this.soulVault = {
      ...this.soulVault,
      [moverColor]: vault.filter((_, i) => i !== idx),
    };
    const zombie = this._createZombieInstance(soul.type, moverColor, soul.originalColor, true);
    this.board[targetR][targetC] = zombie;

    const sanBase = `M:Summon(${PIECE_REGISTRY[soul.type]?.sanCode || soul.type}@${coordsToSquare(targetR, targetC)})`;
    const fin = this._finalizeTurnAction(moverColor, sanBase, {
      fromR: necroR,
      fromC: necroC,
      toR: targetR,
      toC: targetC,
      abilityId: 'necro-summon',
      affectedSquares: [{ r: targetR, c: targetC }],
    });

    return { ok: true, abilityId: 'necro-summon', affectedSquares: [{ r: targetR, c: targetC }], ...fin };
  }

  castNecromancerRevive(necroR, necroC, fallenUid, targetR, targetC) {
    if (this.status !== 'playing' || this.pendingPostCapture || this.pendingPostMove || this.pendingMindControl) {
      return { ok: false, error: 'Revive solo puede usarse como acción directa de turno.' };
    }
    const necro = this.board[necroR]?.[necroC];
    if (!necro || necro.type !== 'M' || necro.color !== this.turn) {
      return { ok: false, error: 'Debes seleccionar a tu Nigromante en tu turno.' };
    }
    const moverColor = necro.color;
    const cost = NECROMANCER_ABILITIES.revive.cost;
    const magic = Number(necro.state?.magic) || 0;
    if (magic < cost) return { ok: false, error: `Magia insuficiente (${magic}/${cost} PTS).` };

    const fIdx = this.fallenPieces.findIndex((f) => f.uid === fallenUid);
    if (fIdx < 0) return { ok: false, error: 'Ficha caída no encontrada en el cementerio.' };
    const fallen = this.fallenPieces[fIdx];

    const validSquares = this.getNecromancerSummonSquares(necroR, necroC, this.board);
    if (!validSquares.some((sq) => sq.r === targetR && sq.c === targetC)) {
      return { ok: false, error: 'Debes revivir en una casilla vacía a distancia de caballo (2×1).' };
    }

    const sim = cloneBoard(this.board);
    sim[targetR][targetC] = this._createZombieInstance(fallen.type, moverColor, fallen.originalColor, true);
    if (this.isKingInCheck(moverColor, sim)) {
      return { ok: false, error: 'No puedes revivir ahí mientras tu Rey siga en jaque.' };
    }

    necro.state.magic = Math.max(0, magic - cost);
    this.fallenPieces = this.fallenPieces.filter((_, i) => i !== fIdx);
    // Also remove matching entry from soulVault if present (Copy-on-Write)
    this.soulVault = {
      w: this.soulVault.w.filter((s) => s.uid !== fallenUid),
      b: this.soulVault.b.filter((s) => s.uid !== fallenUid),
    };

    const zombie = this._createZombieInstance(fallen.type, moverColor, fallen.originalColor, true);
    this.board[targetR][targetC] = zombie;

    const sanBase = `M:Revive(${PIECE_REGISTRY[fallen.type]?.sanCode || fallen.type}@${coordsToSquare(targetR, targetC)})`;
    const fin = this._finalizeTurnAction(moverColor, sanBase, {
      fromR: necroR,
      fromC: necroC,
      toR: targetR,
      toC: targetC,
      abilityId: 'necro-revive',
      affectedSquares: [{ r: targetR, c: targetC }],
    });

    return { ok: true, abilityId: 'necro-revive', affectedSquares: [{ r: targetR, c: targetC }], ...fin };
  }

  castNecromancerMagicShield(necroR, necroC) {
    if (this.status !== 'playing' || this.pendingPostCapture || this.pendingPostMove || this.pendingMindControl) {
      return { ok: false, error: 'Magic Shield solo puede usarse como acción directa de turno.' };
    }
    if (!this.specialPiecesHaveShield) {
      return { ok: false, error: 'Los escudos están desactivados en esta partida.' };
    }
    const necro = this.board[necroR]?.[necroC];
    if (!necro || necro.type !== 'M' || necro.color !== this.turn) {
      return { ok: false, error: 'Debes seleccionar a tu Nigromante en tu turno.' };
    }
    const moverColor = necro.color;
    if (this.isKingInCheck(moverColor, this.board)) {
      return { ok: false, error: 'No puedes usar Magic Shield mientras tu Rey esté en jaque.' };
    }
    const curHp = this.getPieceShieldHp(necro);
    if (curHp >= 1) return { ok: false, error: 'El Escudo Mágico ya está activo (1/1 HP).' };

    const cost = NECROMANCER_ABILITIES.magicShield.cost;
    const magic = Number(necro.state?.magic) || 0;
    if (magic < cost) return { ok: false, error: `Magia insuficiente (${magic}/${cost} PTS).` };

    necro.state.magic = Math.max(0, magic - cost);
    necro.state.shieldHp = 1;
    necro.state.shieldMaxHp = 1;
    necro.state.shield = true;

    const fin = this._finalizeTurnAction(moverColor, 'M:Shield(1/1)', {
      fromR: necroR,
      fromC: necroC,
      toR: necroR,
      toC: necroC,
      abilityId: 'necro-shield',
      affectedSquares: [{ r: necroR, c: necroC }],
    });

    return {
      ok: true,
      abilityId: 'necro-shield',
      shieldRestored: true,
      shieldRestoredAt: { r: necroR, c: necroC },
      affectedSquares: [{ r: necroR, c: necroC }],
      ...fin,
    };
  }

  castNecromancerDarkSphere(necroR, necroC, target = null) {
    if (this.status !== 'playing' || this.pendingPostCapture || this.pendingPostMove || this.pendingMindControl) {
      return { ok: false, error: 'Dark Sphere solo puede lanzarse como acción directa de turno.' };
    }
    const necro = this.board[necroR]?.[necroC];
    if (!necro || necro.type !== 'M' || necro.color !== this.turn) {
      return { ok: false, error: 'Debes seleccionar a tu Nigromante en tu turno.' };
    }
    const moverColor = necro.color;
    const cost = NECROMANCER_ABILITIES.darkSphere.cost;
    const magic = Number(necro.state?.magic) || 0;
    if (magic < cost) return { ok: false, error: `Magia insuficiente (${magic}/${cost} PTS).` };

    let dir = null;
    if (target && (typeof target.dr === 'number' || typeof target.dc === 'number')) {
      dir = { dr: Math.sign(target.dr || 0), dc: Math.sign(target.dc || 0) };
    } else if (target && inBounds(target.r, target.c)) {
      const rawDr = target.r - necroR;
      const rawDc = target.c - necroC;
      if ((rawDr !== 0 || rawDc !== 0) && (rawDr === 0 || rawDc === 0 || Math.abs(rawDr) === Math.abs(rawDc))) {
        dir = { dr: Math.sign(rawDr), dc: Math.sign(rawDc) };
      }
    }

    const traced = dir ? ChessEngine.traceDarkSphereRay(necroR, necroC, dir, this.board) : null;
    if (!traced || !traced.hitPiece || PIECE_REGISTRY[traced.hitPiece.type]?.isRoyal) {
      return { ok: false, error: 'Objetivo inválido para Dark Sphere (Reyes inmunes).' };
    }

    const { r: ir, c: ic } = traced.impact;
    const victim = this.board[ir][ic];
    const victimHp = this.getPieceShieldHp(victim);

    // Case A: Shielded target -> shatter ALL shield HP (to 0) and open Mind Control subphase
    if (victimHp > 0) {
      if (this.isKingInCheck(moverColor, this.board) && !this._doesDarkSphereResolveCheck(necroR, necroC, traced, moverColor, this.board)) {
        return { ok: false, error: 'Ese objetivo no puede sacar a tu Rey del jaque mediante Control Mental.' };
      }
      necro.state.magic = Math.max(0, magic - cost);
      victim.state.shield = false;
      if ('shieldHp' in victim.state) victim.state.shieldHp = 0;

      const origColor = victim.state?.isZombie ? victim.state.originalColor || victim.color : victim.color;
      this.pendingMindControl = {
        necromancerId: necro.id,
        necroR,
        necroC,
        targetR: ir,
        targetC: ic,
        targetId: victim.id,
        controllerColor: moverColor,
        originalColor: origColor,
      };

      const mcMoves = this.getMindControlLegalMoves();
      const san = `M:DarkSphere(${coordsToSquare(ir, ic)}!)`;
      this.lastMove = {
        fromR: necroR,
        fromC: necroC,
        toR: ir,
        toC: ic,
        san,
        abilityId: 'necro-dark-sphere',
        affectedSquares: [{ r: ir, c: ic }],
      };

      // If the controlled piece has NO legal moves at all, finalize turn right away
      if (mcMoves.length === 0) {
        this.pendingMindControl = null;
        const fin = this._finalizeTurnAction(moverColor, san, this.lastMove);
        return {
          ok: true,
          abilityId: 'necro-dark-sphere',
          shieldBrokenSquares: [{ r: ir, c: ic, victimType: victim.type }],
          affectedSquares: [{ r: ir, c: ic }],
          ...fin,
        };
      }

      this.snapshots.push(this.createSnapshot(san));
      this.viewIndex = this.snapshots.length - 1;

      return {
        ok: true,
        abilityId: 'necro-dark-sphere',
        awaitingMindControl: true,
        shieldBrokenSquares: [{ r: ir, c: ic, victimType: victim.type }],
        affectedSquares: [{ r: ir, c: ic }],
        san,
        status: this.status,
        winner: this.winner,
        statusReason: this.statusReason,
      };
    }

    // Case B: Unshielded target -> destroy immediately
    const sim = cloneBoard(this.board);
    sim[ir][ic] = null;
    if (this.isKingInCheck(moverColor, sim)) {
      return { ok: false, error: 'No puedes lanzar Dark Sphere mientras tu Rey siga en jaque.' };
    }

    necro.state.magic = Math.max(0, magic - cost);
    this.board[ir][ic] = null;
    this._recordFallenPiece(victim, moverColor);

    let magicGain = null;
    if (victim.color !== moverColor) {
      const pts = getAbilityKillPoints(victim.type);
      const gained = this._addNecromancerMagic(necro, pts);
      magicGain = { r: necroR, c: necroC, ...gained };
      this._awardAlliedSuperPiecesPoints(moverColor, pts, necro.id);
    }

    const fin = this._finalizeTurnAction(moverColor, `M:DarkSphere(${coordsToSquare(ir, ic)})`, {
      fromR: necroR,
      fromC: necroC,
      toR: ir,
      toC: ic,
      abilityId: 'necro-dark-sphere',
      affectedSquares: [{ r: ir, c: ic }],
      killedSquares: [{ r: ir, c: ic, type: victim.type }],
    });

    return {
      ok: true,
      abilityId: 'necro-dark-sphere',
      affectedSquares: [{ r: ir, c: ic }],
      killedSquares: [{ r: ir, c: ic, type: victim.type }],
      magicGain,
      ...fin,
    };
  }

  getMindControlLegalMoves() {
    if (!this.pendingMindControl) return [];
    const { targetR, targetC, controllerColor, originalColor } = this.pendingMindControl;
    const piece = this.board[targetR]?.[targetC];
    if (!piece) return [];

    // Generate pseudo-moves as the piece's own color, STRICTLY forbidding any capture of originalColor!
    const pseudo = this._getPseudoMoves(targetR, targetC, this.board);
    const valid = [];
    for (const move of pseudo) {
      const dest = move.isEnPassant
        ? this.board[move.fromR]?.[move.toC]
        : this.board[move.toR]?.[move.toC];
      // Strict rule: cannot capture or damage pieces of its own originalColor (nor enemy Royal)
      if (dest && (dest.color === originalColor || PIECE_REGISTRY[dest.type]?.isRoyal)) continue;
      const sim = this._simulateMove(move, this.board, false);
      if (!this.isKingInCheck(controllerColor, sim)) {
        valid.push(move);
      }
    }
    return valid;
  }

  executeMindControlMove(fromR, fromC, toR, toC, promotion = null) {
    if (!this.pendingMindControl || this.status !== 'playing') return null;
    const { targetR, targetC, controllerColor } = this.pendingMindControl;
    if (fromR !== targetR || fromC !== targetC) return null;

    const legal = this.getMindControlLegalMoves().filter((m) => m.toR === toR && m.toC === toC);
    if (legal.length === 0) return null;
    const promoType = (promotion || 'Q').toUpperCase();
    const chosen = legal.find((m) => m.promotion === promoType) || legal[0];

    const piece = this.board[fromR][fromC];
    const captured = chosen.isEnPassant ? this.board[fromR][toC] : this.board[toR][toC];
    let shieldBounce = false;

    if (
      captured &&
      this.isShieldEffectiveAgainstCapture(toR, toC, this.board, this.tileEffects, false, piece)
    ) {
      this.decrementPieceShield(captured);
      piece.hasMoved = true;
      shieldBounce = true;
      const kb = this.getShieldKnockbackSquare(fromR, fromC, toR, toC, this.board);
      if (kb) {
        this.board[kb.r][kb.c] = captured;
        this.board[toR][toC] = null;
      }
    } else {
      this.board[fromR][fromC] = null;
      if (chosen.isEnPassant) this.board[fromR][toC] = null;
      if (chosen.promotion) {
        this.board[toR][toC] = createPieceInstance(chosen.promotion, piece.color, { hasMoved: true });
      } else {
        piece.hasMoved = true;
        this.board[toR][toC] = piece;
      }
      if (captured) {
        this._recordFallenPiece(captured, controllerColor);
      }
    }

    this.pendingMindControl = null;
    const sanBase = `M:Control(${coordsToSquare(fromR, fromC)}-${coordsToSquare(toR, toC)})`;
    const fin = this._finalizeTurnAction(controllerColor, sanBase, {
      fromR,
      fromC,
      toR,
      toC,
      capture: Boolean(captured) && !shieldBounce,
      shieldBounce,
      abilityId: 'necro-mind-control',
    });

    return {
      move: this.lastMove,
      ...fin,
    };
  }

  finishMindControlTurn() {
    if (!this.pendingMindControl) return { ok: false };
    const { controllerColor } = this.pendingMindControl;
    this.pendingMindControl = null;
    const fin = this._finalizeTurnAction(controllerColor, 'M:Control(pass)', {
      abilityId: 'necro-mind-control',
    });
    return { ok: true, ...fin };
  }

  castNecromancerLaunch(necroR, necroC, zombieR, zombieC, dir) {
    if (this.status !== 'playing' || this.pendingPostCapture || this.pendingMindControl) {
      return { ok: false, error: 'Launch no está disponible en este momento.' };
    }
    const necro = this.board[necroR]?.[necroC];
    const moverColor = this.pendingPostMove ? this.pendingPostMove.color : this.turn;
    if (!necro || necro.type !== 'M' || necro.color !== moverColor) {
      return { ok: false, error: 'Debes seleccionar a tu Nigromante.' };
    }
    const cost = NECROMANCER_ABILITIES.launch.cost;
    const magic = Number(necro.state?.magic) || 0;
    if (magic < cost) return { ok: false, error: `Magia insuficiente (${magic}/${cost} PTS).` };

    const adjZombies = this.getNecromancerAdjacentZombies(necroR, necroC, moverColor, this.board);
    if (!adjZombies.some((z) => z.r === zombieR && z.c === zombieC)) {
      return { ok: false, error: 'Debes elegir un Zombi aliado a distancia de caballo (2×1).' };
    }

    const traced = ChessEngine.traceLaunchRay(zombieR, zombieC, dir, this.board);
    if (!traced || traced.area.length === 0) {
      return { ok: false, error: 'Dirección de lanzamiento inválida.' };
    }

    // Simulate sacrifice + 3x3 blast to verify own King safety
    const sim = cloneBoard(this.board);
    sim[zombieR][zombieC] = null;
    for (const sq of traced.area) {
      this.resolveAbilityHit(sq.r, sq.c, moverColor, sim, { affectAllies: true });
    }
    if (this.isKingInCheck(moverColor, sim)) {
      return { ok: false, error: 'No puedes usar Launch si deja a tu Rey en jaque.' };
    }

    necro.state.magic = Math.max(0, magic - cost);
    const sacrificed = this.board[zombieR][zombieC];
    this.board[zombieR][zombieC] = null;
    this._recordFallenPiece(sacrificed, oppositeColor(moverColor));

    const killedSquares = [];
    const shieldBrokenSquares = [];
    let totalReward = 0;

    for (const sq of traced.area) {
      const hit = this.resolveAbilityHit(sq.r, sq.c, moverColor, this.board, { affectAllies: true });
      if (hit.outcome === 'killed') {
        killedSquares.push({ r: sq.r, c: sq.c, type: hit.victimType, color: hit.victimColor });
        if (hit.victimColor !== moverColor) totalReward += getAbilityKillPoints(hit.victimType);
      } else if (hit.outcome === 'shieldBroken') {
        shieldBrokenSquares.push(hit);
      }
    }

    let magicGain = null;
    if (totalReward > 0) {
      if (this._findPieceById(necro.id)) {
        const gained = this._addNecromancerMagic(necro, totalReward);
        magicGain = { r: necroR, c: necroC, ...gained };
      }
      this._awardAlliedSuperPiecesPoints(moverColor, totalReward, necro.id);
    }

    this.pendingPostMove = null;
    const sanBase = `M:Launch(${coordsToSquare(traced.impact.r, traced.impact.c)})`;
    const fin = this._finalizeTurnAction(moverColor, sanBase, {
      fromR: zombieR,
      fromC: zombieC,
      toR: traced.impact.r,
      toC: traced.impact.c,
      abilityId: 'necro-launch',
      affectedSquares: traced.area,
      killedSquares,
    });

    return {
      ok: true,
      abilityId: 'necro-launch',
      affectedSquares: traced.area,
      killedSquares,
      shieldBrokenSquares,
      magicGain,
      ...fin,
    };
  }

  /* ========================================================================
     El Soberano Active Abilities (Ascensión, Égida Real, Orden de Asalto, Gloria)
     ======================================================================== */

  activateSovereignCheckAssault(sovR, sovC) {
    if (this.status !== 'playing' || this.pendingSovereignPostMove) return false;
    const sov = this.board[sovR]?.[sovC];
    if (!sov || sov.type !== 'V' || sov.color !== this.turn) return false;
    if (!this.isKingInCheck(sov.color, this.board)) return false;
    const pts = Number(sov.state?.authority) || 0;
    if (pts < SOVEREIGN_ABILITIES.assaultOrder.cost) return false;
    const units = this.getSovereignAssaultUnits(sovR, sovC, sov.color, this.board);
    if (units.length === 0) return false;
    this.pendingSovereignPostMove = {
      r: sovR,
      c: sovC,
      pieceId: sov.id,
      color: sov.color,
      isCheckEscape: true,
    };
    return true;
  }

  finishSovereignPostMoveTurn() {
    if (!this.pendingSovereignPostMove) return { ok: false };
    if (this.pendingSovereignPostMove.isCheckEscape) {
      this.pendingSovereignPostMove = null;
      return { ok: true, cancelled: true, status: this.status };
    }
    const moverColor = this.pendingSovereignPostMove.color;
    this.pendingSovereignPostMove = null;

    this._runTurnHooks('onTurnEnd', moverColor);
    const fireKills = this._processTurnEndEffects(moverColor);

    this.turn = oppositeColor(moverColor);

    this._runTurnHooks('onTurnStart', this.turn);
    const shrineEvents = this._processTurnStartEffects(this.turn);

    const posKey = this.getPositionKey();
    this.positionCounts[posKey] = (this.positionCounts[posKey] || 0) + 1;

    const inCheck = this.isKingInCheck(this.turn);
    this._updateGameEndStatus();

    const latest = this.snapshots[this.snapshots.length - 1];
    const san = latest?.moveSan || this.lastMove?.san || '';
    const updatedSan =
      this.status === 'checkmate'
        ? san.replace(/\+?$/, '#')
        : inCheck && !san.endsWith('+') && !san.endsWith('#')
          ? `${san}+`
          : san;

    if (this.lastMove) {
      this.lastMove.san = updatedSan;
      this.lastMove.inCheck = inCheck;
    }

    this.snapshots[this.snapshots.length - 1] = this.createSnapshot(updatedSan);
    this.viewIndex = this.snapshots.length - 1;

    return {
      ok: true,
      fireKills,
      shrineEvents,
      status: this.status,
      winner: this.winner,
      statusReason: this.statusReason,
    };
  }

  castSovereignAscension(sovR, sovC, targetR, targetC) {
    if (
      this.status !== 'playing' ||
      this.pendingPostCapture ||
      this.pendingPostMove ||
      this.pendingSovereignPostMove ||
      this.pendingMindControl
    ) {
      return { ok: false, error: 'Ascensión solo puede usarse como acción directa de turno.' };
    }
    const sov = this.board[sovR]?.[sovC];
    if (!sov || sov.type !== 'V' || sov.color !== this.turn) {
      return { ok: false, error: 'Debes seleccionar a tu Soberano en tu turno.' };
    }
    const moverColor = sov.color;
    if (this.isKingInCheck(moverColor, this.board)) {
      return { ok: false, error: 'No puedes usar Ascensión mientras tu Rey esté en jaque.' };
    }
    const cost = SOVEREIGN_ABILITIES.ascension.cost;
    const pts = Number(sov.state?.authority) || 0;
    if (pts < cost) return { ok: false, error: `PTS insuficientes (${pts}/${cost}).` };

    const valid = this.getSovereignAscensionTargets(sovR, sovC, moverColor, this.board);
    if (!valid.some((sq) => sq.r === targetR && sq.c === targetC)) {
      return { ok: false, error: 'Debes elegir una ficha Vanilla aliada en rango 3×3 o salto 2×1.' };
    }

    const target = this.board[targetR][targetC];
    if (!this.evolvePieceToVariant(target)) {
      return { ok: false, error: 'Esta ficha no puede evolucionar.' };
    }
    sov.state.authority = Math.max(0, pts - cost);

    const sanBase = `V:Ascend(${PIECE_REGISTRY[target.type]?.sanCode || target.type}@${coordsToSquare(targetR, targetC)})`;
    const fin = this._finalizeTurnAction(moverColor, sanBase, {
      fromR: sovR,
      fromC: sovC,
      toR: targetR,
      toC: targetC,
      abilityId: 'sov-ascension',
      affectedSquares: [{ r: targetR, c: targetC }],
    });

    return {
      ok: true,
      abilityId: 'sov-ascension',
      affectedSquares: [{ r: targetR, c: targetC }],
      ...fin,
    };
  }

  castSovereignRoyalAegis(sovR, sovC, targetR, targetC) {
    if (this.status !== 'playing') {
      return { ok: false, error: 'La partida ya ha finalizado.' };
    }
    if (!this.specialPiecesHaveShield) {
      return { ok: false, error: 'Los escudos están desactivados en esta partida.' };
    }

    const isPostMove = Boolean(this.pendingSovereignPostMove);
    let sr = sovR;
    let sc = sovC;
    let moverColor = this.turn;

    if (isPostMove) {
      sr = this.pendingSovereignPostMove.r;
      sc = this.pendingSovereignPostMove.c;
      moverColor = this.pendingSovereignPostMove.color;
    } else {
      if (this.pendingPostCapture || this.pendingPostMove || this.pendingMindControl) {
        return { ok: false, error: 'No puedes usar Égida Real en esta subfase.' };
      }
      if (this.isKingInCheck(this.turn, this.board)) {
        return { ok: false, error: 'No puedes usar Égida Real directa mientras tu Rey esté en jaque.' };
      }
    }

    const sov = this.board[sr]?.[sc];
    if (!sov || sov.type !== 'V' || sov.color !== moverColor) {
      return { ok: false, error: 'Soberano no encontrado.' };
    }

    const cost = SOVEREIGN_ABILITIES.royalAegis.cost;
    const pts = Number(sov.state?.authority) || 0;
    if (pts < cost) return { ok: false, error: `PTS insuficientes (${pts}/${cost}).` };

    const mode = isPostMove ? 'post_move' : 'pre_move';
    const valid = this.getSovereignAegisTargets(sr, sc, moverColor, this.board, mode);
    if (!valid.some((sq) => sq.r === targetR && sq.c === targetC)) {
      return {
        ok: false,
        error: isPostMove
          ? 'En Post-Move solo puedes aplicar Égida Real a un aliado adyacente (3×3).'
          : 'En modo directo solo puedes restaurar el Escudo del propio Soberano si está roto.',
      };
    }

    const target = this.board[targetR][targetC];
    if (!target.state) target.state = {};
    const maxHp = Math.max(PIECE_REGISTRY[target.type]?.shieldMaxHp || 1, target.state.shieldMaxHp || 1);
    target.state.shieldMaxHp = maxHp;
    target.state.shieldHp = Math.min(maxHp, this.getPieceShieldHp(target) + 1);
    target.state.shield = target.state.shieldHp > 0;
    if (isPostMove) {
      target.state.isExalted = true;
    }

    sov.state.authority = Math.max(0, pts - cost);
    this.pendingSovereignPostMove = null;

    const sanBase = `V:Aegis(${coordsToSquare(targetR, targetC)})`;
    const fin = this._finalizeTurnAction(moverColor, sanBase, {
      fromR: sr,
      fromC: sc,
      toR: targetR,
      toC: targetC,
      abilityId: 'sov-aegis',
      affectedSquares: [{ r: targetR, c: targetC }],
    });

    return {
      ok: true,
      abilityId: 'sov-aegis',
      shieldRestored: true,
      shieldRestoredAt: { r: targetR, c: targetC },
      affectedSquares: [{ r: targetR, c: targetC }],
      ...fin,
    };
  }

  executeSovereignAssaultOrder(fromR, fromC, toR, toC, promotion = null) {
    if (!this.pendingSovereignPostMove || this.status !== 'playing') return null;
    const { r: sr, c: sc, color: moverColor } = this.pendingSovereignPostMove;
    const sov = this.board[sr]?.[sc];
    if (!sov || sov.type !== 'V') return null;

    const cost = SOVEREIGN_ABILITIES.assaultOrder.cost;
    const pts = Number(sov.state?.authority) || 0;
    if (pts < cost) return null;

    const legal = this.getLegalMovesForSquare(fromR, fromC).filter(
      (m) => m.toR === toR && m.toC === toC
    );
    if (legal.length === 0) return null;
    const promoType = (promotion || 'Q').toUpperCase();
    const chosen = legal.find((m) => m.promotion === promoType) || legal[0];

    const unit = this.board[fromR][fromC];
    const captured = chosen.isEnPassant ? this.board[fromR][toC] : this.board[toR][toC];
    const canBypass = this.isLastResortShieldBypassActive(moverColor, this.board);
    let shieldBounce = false;

    sov.state.authority = Math.max(0, pts - cost);

    if (
      captured &&
      this.isShieldEffectiveAgainstCapture(toR, toC, this.board, this.tileEffects, canBypass, unit)
    ) {
      this.decrementPieceShield(captured);
      unit.hasMoved = true;
      shieldBounce = true;
      const kb = this.getShieldKnockbackSquare(fromR, fromC, toR, toC, this.board);
      if (kb) {
        this.board[kb.r][kb.c] = captured;
        this.board[toR][toC] = null;
      }
    } else {
      this.board[fromR][fromC] = null;
      if (chosen.isEnPassant) this.board[fromR][toC] = null;
      if (chosen.promotion) {
        this.board[toR][toC] = createPieceInstance(chosen.promotion, moverColor, {
          hasMoved: true,
          state: { ...unit.state, isExalted: true },
        });
      } else {
        unit.hasMoved = true;
        this.board[toR][toC] = unit;
      }
      if (captured) {
        this._recordFallenPiece(captured, moverColor);
        const totalPts = getCapturePoints(captured.type) + (unit.state?.isExalted ? 1 : 0);
        this._awardAlliedSuperPiecesPoints(moverColor, totalPts);
      }
    }

    // End turn cleanly without chaining another post_move / post_capture subphase
    this.pendingSovereignPostMove = null;
    const sanBase = `V:Assault(${coordsToSquare(fromR, fromC)}-${coordsToSquare(toR, toC)})`;
    const fin = this._finalizeTurnAction(moverColor, sanBase, {
      fromR,
      fromC,
      toR,
      toC,
      capture: Boolean(captured) && !shieldBounce,
      shieldBounce,
      isAssaultOrderMove: true,
      abilityId: 'sov-assault',
    });

    return {
      move: this.lastMove,
      ...fin,
    };
  }

  castSovereignGloryOfEmpire(sovR, sovC) {
    if (
      this.status !== 'playing' ||
      this.pendingPostCapture ||
      this.pendingPostMove ||
      this.pendingSovereignPostMove ||
      this.pendingMindControl
    ) {
      return { ok: false, error: 'Gloria del Imperio solo puede usarse como acción directa.' };
    }
    const sov = this.board[sovR]?.[sovC];
    if (!sov || sov.type !== 'V' || sov.color !== this.turn) {
      return { ok: false, error: 'Debes seleccionar a tu Soberano en tu turno.' };
    }
    const moverColor = sov.color;
    if (this.isKingInCheck(moverColor, this.board)) {
      return { ok: false, error: 'No puedes usar Gloria del Imperio mientras tu Rey esté en jaque.' };
    }
    const cost = SOVEREIGN_ABILITIES.gloryOfEmpire.cost;
    const pts = Number(sov.state?.authority) || 0;
    if (pts < cost) return { ok: false, error: `PTS insuficientes (${pts}/${cost}).` };

    sov.state.authority = Math.max(0, pts - cost);
    const area = ChessEngine.getGloryAreaSquares(sovR, sovC);
    const buffedSquares = [];

    for (const sq of area) {
      const p = this.board[sq.r]?.[sq.c];
      if (!p || p.color !== moverColor) continue;
      if (!p.state) p.state = {};
      if (PIECE_REGISTRY[p.type]?.category === 'vanilla' && !PIECE_REGISTRY[p.type]?.isRoyal) {
        this.evolvePieceToVariant(p);
      }
      if (this.specialPiecesHaveShield && !PIECE_REGISTRY[p.type]?.isRoyal) {
        const maxHp = PIECE_REGISTRY[p.type]?.shieldMaxHp || 1;
        p.state.shieldMaxHp = maxHp;
        p.state.shieldHp = maxHp; // Restores 2/2 HP for Necromancer, 1/1 HP for others
        p.state.shield = true;
      }
      p.state.isExalted = true;
      buffedSquares.push({ r: sq.r, c: sq.c });
    }

    const fin = this._finalizeTurnAction(moverColor, 'V:Glory(5×5)', {
      fromR: sovR,
      fromC: sovC,
      toR: sovR,
      toC: sovC,
      abilityId: 'sov-glory',
      affectedSquares: area,
    });

    return {
      ok: true,
      abilityId: 'sov-glory',
      affectedSquares: area,
      buffedSquares,
      ...fin,
    };
  }

  /**
   * Executes one of Ryomen Sukuna's active abilities (dismantle, fuga, shrine).
   * Spends fingers, consumes the turn without moving Sukuna, awards fingers for
   * eliminated enemies (capped at 20), and records a full JSON snapshot.
   */
  castAbility(sukunaR, sukunaC, abilityId, target = null) {
    if (this.status !== 'playing') return { ok: false, error: 'La partida ya finalizó.' };

    const sukuna = this.board[sukunaR]?.[sukunaC];
    if (!sukuna || sukuna.type !== 'S' || sukuna.color !== this.turn) {
      return { ok: false, error: 'Debes seleccionar a tu Sukuna en tu turno.' };
    }

    const def = SUKUNA_ABILITIES[abilityId];
    if (!def) return { ok: false, error: 'Habilidad desconocida.' };

    const currentFingers = Number(sukuna.state?.fingers) || 0;
    if (currentFingers < def.cost) {
      return { ok: false, error: `Necesitas ${def.cost} dedos (tienes ${currentFingers}).` };
    }

    let fugaTrace = null;
    let affected = [];
    if (abilityId === 'fuga') {
      if (target && (typeof target.dr === 'number' || typeof target.dc === 'number')) {
        fugaTrace = ChessEngine.traceFugaRay(sukunaR, sukunaC, target, this.board);
        affected = fugaTrace ? fugaTrace.area : [];
      } else if (target && inBounds(target.r, target.c)) {
        const rawDr = target.r - sukunaR;
        const rawDc = target.c - sukunaC;
        if (rawDr === 0 || rawDc === 0 || Math.abs(rawDr) === Math.abs(rawDc)) {
          fugaTrace = ChessEngine.traceFugaRay(
            sukunaR,
            sukunaC,
            { dr: Math.sign(rawDr), dc: Math.sign(rawDc) },
            this.board
          );
          affected = fugaTrace ? fugaTrace.area : [];
        }
      }
    } else {
      affected = ChessEngine.getAbilitySquares(sukunaR, sukunaC, abilityId, target, this.board);
    }

    if (affected.length === 0) {
      return { ok: false, error: 'Objetivo inválido para esta técnica.' };
    }

    const hitOptions = abilityId === 'fuga' ? { affectAllies: true } : {};

    // Verify casting does not leave own King in check (respecting shields & Fuga friendly fire!)
    if (!this._doesAbilityResolveCheck(this.board, sukuna.color, affected, hitOptions)) {
      return { ok: false, error: 'No puedes lanzar esta técnica mientras tu Rey siga en jaque.' };
    }

    const moverColor = sukuna.color;
    sukuna.state.fingers = Math.max(0, currentFingers - def.cost);

    const killedSquares = [];
    const shieldBrokenSquares = [];
    for (const sq of affected) {
      const hit = this.resolveAbilityHit(sq.r, sq.c, moverColor, this.board, hitOptions);
      if (hit.outcome === 'killed') {
        killedSquares.push({ r: sq.r, c: sq.c, type: hit.victimType, color: hit.victimColor });
        // Only award Fingers for ENEMY kills (never for allied kills or shield breaks)
        if (hit.victimColor !== moverColor) {
          const pts = getAbilityKillPoints(hit.victimType);
          if (this._findPieceById(sukuna.id)) {
            this._addSukunaFingers(sukuna, pts);
          }
          this._awardAlliedSuperPiecesPoints(moverColor, pts, sukuna.id);
        }
      } else if (hit.outcome === 'shieldBroken') {
        shieldBrokenSquares.push(hit);
      }
    }

    let san = '';
    let shieldRestored = false;
    if (abilityId === 'dismantle') {
      san = 'S:Dismantle';
    } else if (abilityId === 'fuga') {
      const impactSq = fugaTrace?.impact || target;
      san = `S:Fuga(${coordsToSquare(impactSq.r, impactSq.c)})`;
      // Leave the 3x3 area burning for 2 full turns (4 plies: opponent + caster x 2)
      for (const sq of affected) {
        const sqName = coordsToSquare(sq.r, sq.c);
        this.tileEffects = this.tileEffects.filter(
          (eff) => !(eff.square === sqName && eff.type === 'fire')
        );
        this.tileEffects.push({
          square: sqName,
          type: 'fire',
          turnsLeft: 4,
          justCreated: true,
          owner: moverColor,
          ownerPieceId: sukuna.id,
          label: 'Fuga (Ardiendo)',
        });
      }
    } else if (abilityId === 'shrine') {
      san = 'S:Shrine';
      // Restore universal Shield only if shields are enabled for this match
      if (this.specialPiecesHaveShield && !sukuna.state.shield) {
        sukuna.state.shield = true;
        shieldRestored = true;
      }
      // Deploy persistent 5x5 Shrine for 2 more turns (3 total slashes including activation)
      this.zoneEffects = this.zoneEffects.filter(
        (z) => !(z.type === 'shrine' && z.ownerPieceId === sukuna.id)
      );
      this.zoneEffects.push({
        id: `shrine_${sukuna.id}_${Date.now()}`,
        type: 'shrine',
        owner: moverColor,
        ownerPieceId: sukuna.id,
        squares: affected.map((sq) => coordsToSquare(sq.r, sq.c)),
        slashesRemaining: 2,
        data: {},
      });
    }

    this.enPassant = null;
    this.halfmoveClock = 0;
    if (moverColor === 'b') this.fullmoveNumber++;

    if (this.baseTimeMs > 0 && this.incrementMs > 0) {
      if (moverColor === 'w') this.whiteTimeMs += this.incrementMs;
      else this.blackTimeMs += this.incrementMs;
    }

    this._runTurnHooks('onTurnEnd', moverColor);
    const fireKills = this._processTurnEndEffects(moverColor);

    this.turn = oppositeColor(moverColor);

    this._runTurnHooks('onTurnStart', this.turn);
    const shrineEvents = this._processTurnStartEffects(this.turn);

    const posKey = this.getPositionKey();
    this.positionCounts[posKey] = (this.positionCounts[posKey] || 0) + 1;

    const inCheck = this.isKingInCheck(this.turn);
    this._updateGameEndStatus();
    if (this.status === 'checkmate') san += '#';
    else if (inCheck) san += '+';

    this.lastMove = {
      fromR: sukunaR,
      fromC: sukunaC,
      toR: sukunaR,
      toC: sukunaC,
      san,
      abilityId,
      affectedSquares: affected,
      killedSquares,
      inCheck,
    };

    this.snapshots.push(this.createSnapshot(san));
    this.viewIndex = this.snapshots.length - 1;

    return {
      ok: true,
      abilityId,
      affectedSquares: affected,
      killedSquares,
      shieldBrokenSquares,
      shieldRestored,
      shieldRestoredAt: shieldRestored ? { r: sukunaR, c: sukunaC } : null,
      fireKills,
      shrineEvents,
      san,
      status: this.status,
      winner: this.winner,
      statusReason: this.statusReason,
    };
  }

  _hasInsufficientMaterial() {
    const pieces = [];
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = this.board[r][c];
        if (p && p.type !== 'K') {
          pieces.push({ ...p, sqColor: (r + c) % 2 });
        }
      }
    }

    if (pieces.length === 0) return true; // K vs K
    if (pieces.length === 1 && (pieces[0].type === 'B' || pieces[0].type === 'N')) {
      return true; // K+B vs K or K+N vs K
    }
    if (
      pieces.length === 2 &&
      pieces[0].type === 'B' &&
      pieces[1].type === 'B' &&
      pieces[0].color !== pieces[1].color &&
      pieces[0].sqColor === pieces[1].sqColor
    ) {
      return true; // K+B vs K+B on same-colored squares
    }
    return false;
  }

  _updateGameEndStatus() {
    const legalMoves = this.getAllLegalMoves(this.turn);
    const directAbilityEscapes = this.getLegalDirectAbilities(this.turn);
    const inCheck = this.isKingInCheck(this.turn);

    if (legalMoves.length === 0 && directAbilityEscapes.length === 0) {
      if (inCheck) {
        this.status = 'checkmate';
        this.winner = oppositeColor(this.turn);
        this.statusReason = `Jaque mate · Ganan ${this.winner === 'w' ? 'Blancas' : 'Negras'}`;
      } else {
        this.status = 'stalemate';
        this.winner = null;
        this.statusReason = 'Tablas por ahogado';
      }
      return;
    }

    if (this._hasInsufficientMaterial()) {
      this.status = 'draw';
      this.winner = null;
      this.statusReason = 'Tablas por material insuficiente';
      return;
    }

    const posKey = this.getPositionKey();
    if ((this.positionCounts[posKey] || 0) >= 3) {
      this.status = 'draw';
      this.winner = null;
      this.statusReason = 'Tablas por triple repetición';
      return;
    }

    if (this.halfmoveClock >= 100) {
      this.status = 'draw';
      this.winner = null;
      this.statusReason = 'Tablas por regla de los 50 movimientos';
      return;
    }

    this.status = 'playing';
    this.winner = null;
    this.statusReason = '';
  }

  resign(color = this.turn) {
    if (this.status !== 'playing') return;
    this.status = 'resigned';
    this.winner = oppositeColor(color);
    this.statusReason = `${color === 'w' ? 'Blancas' : 'Negras'} se rindieron · Ganan ${this.winner === 'w' ? 'Blancas' : 'Negras'}`;
    const latest = this.snapshots[this.snapshots.length - 1];
    if (latest) {
      latest.status = this.status;
      latest.winner = this.winner;
      latest.statusReason = this.statusReason;
    }
  }

  agreeDraw() {
    if (this.status !== 'playing') return;
    this.status = 'draw';
    this.winner = null;
    this.statusReason = 'Tablas por acuerdo mutuo';
    const latest = this.snapshots[this.snapshots.length - 1];
    if (latest) {
      latest.status = this.status;
      latest.winner = this.winner;
      latest.statusReason = this.statusReason;
    }
  }

  flagTimeout(color) {
    if (this.status !== 'playing') return;
    this.status = 'timeout';
    this.winner = oppositeColor(color);
    this.statusReason = `Tiempo agotado · Ganan ${this.winner === 'w' ? 'Blancas' : 'Negras'}`;
    const latest = this.snapshots[this.snapshots.length - 1];
    if (latest) {
      latest.status = this.status;
      latest.winner = this.winner;
      latest.statusReason = this.statusReason;
    }
  }

  /* ========================================================================
     Static Evaluation (for Visual Eval Bar)
     ======================================================================== */

  evaluate(snap = this.getViewedSnapshot()) {
    if (snap.status === 'checkmate') {
      return snap.winner === 'w' ? 99 : -99;
    }
    if (snap.status === 'stalemate' || snap.status === 'draw') {
      return 0;
    }

    let score = 0;
    const centerBonus = [
      [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
      [0.0, 0.05, 0.1, 0.1, 0.1, 0.1, 0.05, 0.0],
      [0.0, 0.1, 0.2, 0.25, 0.25, 0.2, 0.1, 0.0],
      [0.0, 0.1, 0.25, 0.35, 0.35, 0.25, 0.1, 0.0],
      [0.0, 0.1, 0.25, 0.35, 0.35, 0.25, 0.1, 0.0],
      [0.0, 0.1, 0.2, 0.25, 0.25, 0.2, 0.1, 0.0],
      [0.0, 0.05, 0.1, 0.1, 0.1, 0.1, 0.05, 0.0],
      [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
    ];

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const p = snap.board[r][c];
        if (!p) continue;
        const base = PIECE_REGISTRY[p.type]?.value ?? 0;
        const pos = p.type === 'K' ? 0 : centerBonus[r][c];
        const total = base + pos;
        score += p.color === 'w' ? total : -total;
      }
    }

    return Math.round(score * 10) / 10;
  }
}

export function createInitialGameState(config) {
  const engine = new ChessEngine(config);
  return engine.exportStateJson();
}
