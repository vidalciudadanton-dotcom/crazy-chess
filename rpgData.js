/**
 * rpgData.js
 * Data-driven definitions for Modo RPG Chess (Action-RPG real-time board combat).
 * Designed to scale cleanly from 30 levels (3 Biomes) up to 100 levels (10 Biomes)
 * without rewriting the engine.
 */

export const RPG_PLAYER_BASE = {
  pieceType: 'K',
  name: 'Héroe Real',
  maxHp: 1,
  atk: 1,
  cooldownSec: 1.2,
  comboCharges: 1,
  comboWindowSec: 1.5,
  comboMicroPauseSec: 0.12,
  knockback: 1,
  moveDurationSec: 0.14,
  inputBufferWindowSec: 0.55,
  hurtInvulnSec: 0.45,
};

/**
 * 6 Standard RPG Enemies with exact HP, attack cadences, knockback resistance,
 * fixed 0.20s travel time, and distinct 0.60s-0.70s telegraph visual styles.
 */
export const RPG_ENEMIES = {
  vanguard_pawn: {
    id: 'vanguard_pawn',
    name: 'Peón Vanguardia',
    pieceType: 'P',
    hp: 1,
    atk: 1,
    cadenceSec: 2.8,
    telegraphSec: 0.65,
    travelSec: 0.2,
    knockbackResist: 0,
    pattern: 'pawn_step',
    telegraphStyle: 'pawn',
    summary: '1 HP · Paso frontal/diagonal hacia el jugador · cada 2.8 s',
  },
  stalker_knight: {
    id: 'stalker_knight',
    name: 'Caballo Acechador',
    pieceType: 'N',
    hp: 2,
    atk: 1,
    cadenceSec: 2.2,
    telegraphSec: 0.65,
    travelSec: 0.2,
    knockbackResist: 0,
    pattern: 'knight_l',
    telegraphStyle: 'knight',
    summary: '2 HP · Salto en L sobre piezas · cada 2.2 s',
  },
  ram_rook: {
    id: 'ram_rook',
    name: 'Torre Ariete',
    pieceType: 'R',
    hp: 2,
    atk: 1,
    cadenceSec: 2.5,
    telegraphSec: 0.68,
    travelSec: 0.2,
    knockbackResist: 0,
    pattern: 'rook_line',
    telegraphStyle: 'rook',
    summary: '2 HP · Línea recta ortogonal · cada 2.5 s',
  },
  sniper_bishop: {
    id: 'sniper_bishop',
    name: 'Alfil Francotirador',
    pieceType: 'B',
    hp: 2,
    atk: 1,
    cadenceSec: 2.3,
    telegraphSec: 0.68,
    travelSec: 0.2,
    knockbackResist: 0,
    pattern: 'bishop_diag',
    telegraphStyle: 'bishop',
    summary: '2 HP · Línea recta diagonal sin saltar · cada 2.3 s',
  },
  shield_superpawn: {
    id: 'shield_superpawn',
    name: 'Superpeón Escudado',
    pieceType: 'SP',
    hp: 3,
    atk: 1,
    cadenceSec: 3.0,
    telegraphSec: 0.65,
    travelSec: 0.2,
    knockbackResist: 1,
    pattern: 'king_1',
    telegraphStyle: 'superpawn',
    summary: '3 HP · 1 paso en 8 direcciones · -1 Knockback recibido · cada 3.0 s',
  },
  wandering_griffin: {
    id: 'wandering_griffin',
    name: 'Grifo Errante',
    pieceType: 'JG',
    hp: 3,
    atk: 1,
    cadenceSec: 1.9,
    telegraphSec: 0.62,
    travelSec: 0.2,
    knockbackResist: 0,
    pattern: 'griffin_alt',
    telegraphStyle: 'griffin',
    summary: '3 HP · Alterna salto de Caballo (2×1) y Camello (3×1) · cada 1.9 s',
  },
};

export const RPG_ENEMY_LIST = Object.values(RPG_ENEMIES);

export function getRpgEnemyDef(id) {
  return RPG_ENEMIES[id] || RPG_ENEMIES.vanguard_pawn;
}

/**
 * Data-driven Biomes (3 initial Biomes for Levels 1-30; scalable to 10 Biomes / 100 Levels).
 */
export const RPG_BIOMES = {
  field: {
    id: 'field',
    name: 'Campo',
    levels: [1, 10],
    warnColor: '#ef4444',
    warnBg: 'rgba(239, 68, 68, 0.32)',
    accentColor: '#84cc16',
  },
  desert: {
    id: 'desert',
    name: 'Desierto',
    levels: [11, 20],
    warnColor: '#f59e0b',
    warnBg: 'rgba(245, 158, 11, 0.34)',
    accentColor: '#fbbf24',
  },
  snow: {
    id: 'snow',
    name: 'Nieve',
    levels: [21, 30],
    warnColor: '#38bdf8',
    warnBg: 'rgba(56, 189, 248, 0.34)',
    accentColor: '#7dd3fc',
  },
};

function makeRectCells(w, h) {
  const cells = [];
  for (let dr = 0; dr < h; dr++) {
    for (let dc = 0; dc < w; dc++) {
      cells.push([dr, dc]);
    }
  }
  return cells;
}

/**
 * 6 Modular Sub-Bosses & Biome Bosses (Levels 5, 10, 15, 20, 25, 30).
 * Pure data definitions so future Bosses (Levels 35-100) require zero engine rewrites.
 */
export const RPG_BOSSES = {
  siege_wall: {
    id: 'siege_wall',
    level: 5,
    tier: 'Sub-Boss',
    biomeId: 'field',
    name: 'El Muro de Asedio',
    weaponName: 'Ariete de Hierro',
    hp: 25,
    atk: 1,
    width: 4,
    height: 2,
    cells: makeRectCells(4, 2),
    shieldCells: [],
    startPos: { r: 0, c: 2 },
    roamMode: 'vertical',
    roamSpeed: 1.35,
    roamDurationSec: 2.6,
    visualTheme: 'siege_wall',
    attacks: [
      {
        id: 'corridor_4x5',
        name: 'Embestida de Ariete',
        pattern: 'corridor_4x5',
        telegraphSec: 1.15,
        executeSec: 0.42,
      },
    ],
    summary: 'Nvl 5 · Sub-Boss Campo · 4×2 · 25 HP · Corredores verticales 4×5',
  },
  checkered_goliath: {
    id: 'checkered_goliath',
    level: 10,
    tier: 'Boss',
    biomeId: 'field',
    name: 'El Goliat Ajedrezado',
    weaponName: 'Escudo Torre + Tridente',
    hp: 60,
    atk: 1,
    width: 3,
    height: 4,
    cells: makeRectCells(3, 4),
    // Left column (1x3) shielded by Tower Shield: deflects jumps for 0 damage
    shieldCells: [
      [0, 0],
      [1, 0],
      [2, 0],
    ],
    startPos: { r: 1, c: 2 },
    roamMode: 'orbit',
    roamSpeed: 1.15,
    roamDurationSec: 2.5,
    visualTheme: 'checkered_goliath',
    attacks: [
      {
        id: 'trident_diag_2x6',
        name: 'Estocada Diagonal',
        pattern: 'trident_diag_2x6',
        telegraphSec: 1.2,
        executeSec: 0.42,
      },
      {
        id: 'trident_arc_sweep',
        name: 'Barrido en Arco',
        pattern: 'trident_arc_sweep',
        telegraphSec: 1.15,
        executeSec: 0.4,
      },
    ],
    summary: 'Nvl 10 · Boss Campo · 3×4 · 60 HP · Escudo 1×3 + Tridente diagonal/arco',
  },
  dune_stalker: {
    id: 'dune_stalker',
    level: 15,
    tier: 'Sub-Boss',
    biomeId: 'desert',
    name: 'El Acechador de las Dunas',
    weaponName: 'Khopesh Encadenada',
    hp: 120,
    atk: 1,
    width: 2,
    height: 4,
    cells: makeRectCells(2, 4),
    shieldCells: [],
    startPos: { r: 1, c: 3 },
    roamMode: 'columns',
    roamSpeed: 1.7,
    roamDurationSec: 2.3,
    visualTheme: 'dune_stalker',
    attacks: [
      {
        id: 'khopesh_l_3x2',
        name: 'Latigazo en L (3×2)',
        pattern: 'khopesh_l_3x2',
        telegraphSec: 1.1,
        executeSec: 0.38,
      },
      {
        id: 'khopesh_l_4x2',
        name: 'Latigazo en L (4×2)',
        pattern: 'khopesh_l_4x2',
        telegraphSec: 1.15,
        executeSec: 0.4,
      },
    ],
    summary: 'Nvl 15 · Sub-Boss Desierto · 2×4 · 120 HP · Latigazos gigantes en L',
  },
  solar_pendulum: {
    id: 'solar_pendulum',
    level: 20,
    tier: 'Boss',
    biomeId: 'desert',
    name: 'El Péndulo Solar',
    weaponName: 'Guadaña de Péndulo',
    hp: 250,
    atk: 1,
    width: 4,
    height: 4,
    cells: makeRectCells(4, 4),
    shieldCells: [],
    startPos: { r: 0, c: 2 },
    roamMode: 'horizontal',
    roamSpeed: 1.25,
    roamDurationSec: 2.5,
    visualTheme: 'solar_pendulum',
    attacks: [
      {
        id: 'solar_bottom_waves',
        name: 'Oleada Solar Inferior',
        pattern: 'solar_bottom_waves',
        telegraphSec: 1.3,
        executeSec: 0.45,
      },
      {
        id: 'solar_corner_cross',
        name: 'Cruz Diagonal a Esquinas',
        pattern: 'solar_corner_cross',
        telegraphSec: 1.25,
        executeSec: 0.42,
      },
    ],
    summary: 'Nvl 20 · Boss Desierto · 4×4 · 250 HP · Oleadas inferiores y cruces 2×',
  },
  frost_spire: {
    id: 'frost_spire',
    level: 25,
    tier: 'Sub-Boss',
    biomeId: 'snow',
    name: 'La Aguja de Escarcha',
    weaponName: 'Incensario Glacial',
    hp: 450,
    atk: 1,
    width: 3,
    height: 3,
    // '+' cross inside 3x3
    cells: [
      [0, 1],
      [1, 0],
      [1, 1],
      [1, 2],
      [2, 1],
    ],
    shieldCells: [],
    startPos: { r: 1, c: 2 },
    roamMode: 'teleport',
    roamSpeed: 0,
    roamDurationSec: 2.2,
    visualTheme: 'frost_spire',
    attacks: [
      {
        id: 'frost_x_beams',
        name: 'Haces Glaciales en X',
        pattern: 'frost_x_beams',
        telegraphSec: 1.2,
        executeSec: 0.42,
        freezeDurationSec: 3.0,
      },
    ],
    summary: 'Nvl 25 · Sub-Boss Nieve · Cruz + (3×3) · 450 HP · Haces en X que congelan 3s',
  },
  avalanche_sovereign: {
    id: 'avalanche_sovereign',
    level: 30,
    tier: 'Boss',
    biomeId: 'snow',
    name: 'El Soberano de la Avalancha',
    weaponName: 'Cuchilla de Hielo',
    hp: 800,
    atk: 1,
    width: 4,
    height: 3,
    cells: makeRectCells(4, 3),
    shieldCells: [],
    startPos: { r: 0, c: 2 },
    roamMode: 'orbit',
    roamSpeed: 1.2,
    roamDurationSec: 2.4,
    visualTheme: 'avalanche_sovereign',
    attacks: [
      {
        id: 'avalanche_split_2x8',
        name: 'Tajo de Muro Helado (2×8)',
        pattern: 'avalanche_split_2x8',
        telegraphSec: 1.25,
        executeSec: 0.45,
        iceWallDurationSec: 7.5,
      },
      {
        id: 'avalanche_leap_4x3',
        name: 'Salto de Avalancha (4×3 + Onda)',
        pattern: 'avalanche_leap_4x3',
        telegraphSec: 1.3,
        executeSec: 0.48,
      },
    ],
    summary: 'Nvl 30 · Boss Nieve · 4×3 · 800 HP · Muro de hielo 2×8 + Salto con onda',
  },
};

export const RPG_BOSS_LIST = Object.values(RPG_BOSSES);

export function getRpgBossDef(id) {
  return RPG_BOSSES[id] || RPG_BOSSES.siege_wall;
}

export function getRpgBiomeDef(id) {
  return RPG_BIOMES[id] || RPG_BIOMES.field;
}

/**
 * Playable Arena encounters (3 Standard Arenas + 6 Boss Showcase Arenas).
 */
export const RPG_ARENA_PRESETS = [
  {
    id: 'arena_skirmish',
    name: 'Escaramuza Inicial',
    subtitle: '3 enemigos (Peón, Caballo, Torre)',
    playerStart: { r: 6, c: 3 },
    spawns: [
      { id: 'vanguard_pawn', r: 2, c: 3 },
      { id: 'stalker_knight', r: 1, c: 5 },
      { id: 'ram_rook', r: 0, c: 0 },
    ],
  },
  {
    id: 'arena_all_six',
    name: 'Arena Completa (6 Enemigos)',
    subtitle: 'Los 6 enemigos estándar a la vez',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'vanguard_pawn', r: 2, c: 4 },
      { id: 'stalker_knight', r: 1, c: 2 },
      { id: 'ram_rook', r: 0, c: 0 },
      { id: 'sniper_bishop', r: 0, c: 7 },
      { id: 'shield_superpawn', r: 3, c: 3 },
      { id: 'wandering_griffin', r: 1, c: 6 },
    ],
  },
  {
    id: 'arena_boss_5',
    name: 'Nvl 5 · El Muro de Asedio',
    subtitle: 'Sub-Boss Campo · 4×2 · 25 HP',
    playerStart: { r: 6, c: 3 },
    bossId: 'siege_wall',
    testPlayerStats: { maxHp: 3, atk: 4, comboCharges: 2, cooldownSec: 0.95 },
    spawns: [],
  },
  {
    id: 'arena_boss_10',
    name: 'Nvl 10 · El Goliat Ajedrezado',
    subtitle: 'Boss Campo · 3×4 · 60 HP',
    playerStart: { r: 6, c: 4 },
    bossId: 'checkered_goliath',
    testPlayerStats: { maxHp: 3, atk: 8, comboCharges: 2, cooldownSec: 0.9 },
    spawns: [],
  },
  {
    id: 'arena_boss_15',
    name: 'Nvl 15 · Acechador de las Dunas',
    subtitle: 'Sub-Boss Desierto · 2×4 · 120 HP',
    playerStart: { r: 6, c: 3 },
    bossId: 'dune_stalker',
    testPlayerStats: { maxHp: 4, atk: 15, comboCharges: 2, cooldownSec: 0.85 },
    spawns: [],
  },
  {
    id: 'arena_boss_20',
    name: 'Nvl 20 · El Péndulo Solar',
    subtitle: 'Boss Desierto · 4×4 · 250 HP',
    playerStart: { r: 6, c: 3 },
    bossId: 'solar_pendulum',
    testPlayerStats: { maxHp: 4, atk: 25, comboCharges: 3, cooldownSec: 0.85 },
    spawns: [],
  },
  {
    id: 'arena_boss_25',
    name: 'Nvl 25 · La Aguja de Escarcha',
    subtitle: 'Sub-Boss Nieve · Cruz + · 450 HP',
    playerStart: { r: 6, c: 4 },
    bossId: 'frost_spire',
    testPlayerStats: { maxHp: 5, atk: 45, comboCharges: 3, cooldownSec: 0.8 },
    spawns: [],
  },
  {
    id: 'arena_boss_30',
    name: 'Nvl 30 · Soberano de la Avalancha',
    subtitle: 'Boss Nieve · 4×3 · 800 HP',
    playerStart: { r: 6, c: 3 },
    bossId: 'avalanche_sovereign',
    testPlayerStats: { maxHp: 5, atk: 75, comboCharges: 3, cooldownSec: 0.8 },
    spawns: [],
  },
];

export function getRpgArenaPreset(id) {
  return RPG_ARENA_PRESETS.find((a) => a.id === id) || RPG_ARENA_PRESETS[0];
}
