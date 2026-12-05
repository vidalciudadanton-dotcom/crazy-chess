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
    index: 1,
    name: 'Campo',
    subtitle: 'Praderas del Reino',
    icon: '🌿',
    levels: [1, 10],
    unlockLevel: 1,
    subBossId: 'siege_wall',
    bossId: 'checkered_goliath',
    warnColor: '#ef4444',
    warnBg: 'rgba(239, 68, 68, 0.32)',
    accentColor: '#84cc16',
  },
  desert: {
    id: 'desert',
    index: 2,
    name: 'Desierto',
    subtitle: 'Dunas Abrasadoras',
    icon: '🏜️',
    levels: [11, 20],
    unlockLevel: 11,
    subBossId: 'dune_stalker',
    bossId: 'solar_pendulum',
    warnColor: '#f59e0b',
    warnBg: 'rgba(245, 158, 11, 0.34)',
    accentColor: '#fbbf24',
  },
  snow: {
    id: 'snow',
    index: 3,
    name: 'Nieve / Tundra',
    subtitle: 'Cumbre Glacial',
    icon: '❄️',
    levels: [21, 30],
    unlockLevel: 21,
    subBossId: 'frost_spire',
    bossId: 'avalanche_sovereign',
    warnColor: '#38bdf8',
    warnBg: 'rgba(56, 189, 248, 0.34)',
    accentColor: '#7dd3fc',
  },
};

export const RPG_BIOME_LIST = Object.values(RPG_BIOMES);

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

/* ==========================================================================
   30-Level Campaign (3 Biomes — Scalable to 100 Levels / 10 Biomes)
   ========================================================================== */

const CAMPAIGN_FORMATIONS = {
  // BIOME 1: CAMPO (Levels 1-10) — carefully tuned so 1-3 are cleanly beatable at base 1 HP / 1 ATK / 1.20s
  1: {
    name: 'Patrulla del Prado',
    playerStart: { r: 6, c: 3 },
    spawns: [
      { id: 'vanguard_pawn', r: 1, c: 2 },
      { id: 'vanguard_pawn', r: 1, c: 5 },
    ],
  },
  2: {
    name: 'Línea de Vanguardia',
    playerStart: { r: 6, c: 4 },
    spawns: [
      { id: 'vanguard_pawn', r: 1, c: 1 },
      { id: 'vanguard_pawn', r: 2, c: 4 },
      { id: 'vanguard_pawn', r: 1, c: 6 },
    ],
  },
  3: {
    name: 'Emboscada Ecuestre',
    playerStart: { r: 6, c: 3 },
    spawns: [
      { id: 'vanguard_pawn', r: 2, c: 2 },
      { id: 'vanguard_pawn', r: 2, c: 5 },
      { id: 'stalker_knight', r: 0, c: 6 },
    ],
  },
  4: {
    name: 'Bastión de Piedra',
    playerStart: { r: 6, c: 4 },
    spawns: [
      { id: 'vanguard_pawn', r: 2, c: 3 },
      { id: 'stalker_knight', r: 1, c: 1 },
      { id: 'ram_rook', r: 0, c: 6 },
    ],
  },
  6: {
    name: 'Diagonales del Valle',
    playerStart: { r: 6, c: 3 },
    spawns: [
      { id: 'vanguard_pawn', r: 2, c: 2 },
      { id: 'vanguard_pawn', r: 2, c: 5 },
      { id: 'sniper_bishop', r: 0, c: 1 },
      { id: 'stalker_knight', r: 1, c: 6 },
    ],
  },
  7: {
    name: 'Escudo de Hierro',
    playerStart: { r: 6, c: 4 },
    spawns: [
      { id: 'shield_superpawn', r: 2, c: 4 },
      { id: 'vanguard_pawn', r: 1, c: 2 },
      { id: 'sniper_bishop', r: 0, c: 7 },
    ],
  },
  8: {
    name: 'Caballería Real',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'stalker_knight', r: 1, c: 1 },
      { id: 'stalker_knight', r: 1, c: 6 },
      { id: 'ram_rook', r: 0, c: 4 },
      { id: 'vanguard_pawn', r: 2, c: 3 },
    ],
  },
  9: {
    name: 'Puertas del Goliat',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'shield_superpawn', r: 2, c: 3 },
      { id: 'ram_rook', r: 0, c: 0 },
      { id: 'sniper_bishop', r: 0, c: 7 },
      { id: 'stalker_knight', r: 1, c: 5 },
    ],
  },

  // BIOME 2: DESIERTO (Levels 11-20)
  11: {
    name: 'Espejismo Inicial',
    playerStart: { r: 6, c: 3 },
    spawns: [
      { id: 'stalker_knight', r: 1, c: 2 },
      { id: 'sniper_bishop', r: 0, c: 6 },
      { id: 'vanguard_pawn', r: 2, c: 4 },
      { id: 'vanguard_pawn', r: 2, c: 1 },
    ],
  },
  12: {
    name: 'Tormenta de Arena',
    playerStart: { r: 6, c: 4 },
    spawns: [
      { id: 'wandering_griffin', r: 1, c: 2 },
      { id: 'vanguard_pawn', r: 2, c: 5 },
      { id: 'ram_rook', r: 0, c: 7 },
    ],
  },
  13: {
    name: 'Caravana Blindada',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'shield_superpawn', r: 2, c: 3 },
      { id: 'shield_superpawn', r: 2, c: 5 },
      { id: 'sniper_bishop', r: 0, c: 0 },
      { id: 'stalker_knight', r: 1, c: 6 },
    ],
  },
  14: {
    name: 'Cazadores del Oasis',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'wandering_griffin', r: 0, c: 1 },
      { id: 'stalker_knight', r: 1, c: 5 },
      { id: 'ram_rook', r: 0, c: 4 },
      { id: 'sniper_bishop', r: 1, c: 7 },
    ],
  },
  16: {
    name: 'Alas del Desierto',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'wandering_griffin', r: 1, c: 1 },
      { id: 'wandering_griffin', r: 1, c: 6 },
      { id: 'vanguard_pawn', r: 2, c: 3 },
      { id: 'vanguard_pawn', r: 2, c: 4 },
    ],
  },
  17: {
    name: 'Muralla de Arenisca',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'ram_rook', r: 0, c: 0 },
      { id: 'ram_rook', r: 0, c: 7 },
      { id: 'shield_superpawn', r: 2, c: 3 },
      { id: 'sniper_bishop', r: 1, c: 5 },
    ],
  },
  18: {
    name: 'Fuego Cruzado',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'sniper_bishop', r: 0, c: 2 },
      { id: 'sniper_bishop', r: 0, c: 5 },
      { id: 'wandering_griffin', r: 1, c: 0 },
      { id: 'stalker_knight', r: 1, c: 7 },
      { id: 'vanguard_pawn', r: 2, c: 4 },
    ],
  },
  19: {
    name: 'Templo del Péndulo',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'shield_superpawn', r: 2, c: 2 },
      { id: 'shield_superpawn', r: 2, c: 5 },
      { id: 'wandering_griffin', r: 0, c: 3 },
      { id: 'ram_rook', r: 0, c: 0 },
      { id: 'sniper_bishop', r: 0, c: 7 },
    ],
  },

  // BIOME 3: NIEVE / TUNDRA (Levels 21-30)
  21: {
    name: 'Frontera Helada',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'shield_superpawn', r: 2, c: 3 },
      { id: 'wandering_griffin', r: 1, c: 1 },
      { id: 'sniper_bishop', r: 0, c: 6 },
      { id: 'ram_rook', r: 0, c: 0 },
    ],
  },
  22: {
    name: 'Ventisca Cortante',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'wandering_griffin', r: 1, c: 2 },
      { id: 'wandering_griffin', r: 1, c: 5 },
      { id: 'sniper_bishop', r: 0, c: 0 },
      { id: 'sniper_bishop', r: 0, c: 7 },
    ],
  },
  23: {
    name: 'Falange Glacial',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'shield_superpawn', r: 2, c: 2 },
      { id: 'shield_superpawn', r: 2, c: 4 },
      { id: 'shield_superpawn', r: 2, c: 6 },
      { id: 'ram_rook', r: 0, c: 3 },
      { id: 'stalker_knight', r: 1, c: 0 },
    ],
  },
  24: {
    name: 'Guardia de la Aguja',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'wandering_griffin', r: 0, c: 1 },
      { id: 'wandering_griffin', r: 0, c: 6 },
      { id: 'ram_rook', r: 0, c: 3 },
      { id: 'sniper_bishop', r: 1, c: 4 },
      { id: 'shield_superpawn', r: 2, c: 2 },
    ],
  },
  26: {
    name: 'Paso de la Grieta',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'ram_rook', r: 0, c: 0 },
      { id: 'ram_rook', r: 0, c: 7 },
      { id: 'wandering_griffin', r: 1, c: 3 },
      { id: 'stalker_knight', r: 1, c: 5 },
      { id: 'shield_superpawn', r: 2, c: 4 },
    ],
  },
  27: {
    name: 'Cacería Polar',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'wandering_griffin', r: 0, c: 2 },
      { id: 'wandering_griffin', r: 0, c: 5 },
      { id: 'stalker_knight', r: 1, c: 0 },
      { id: 'stalker_knight', r: 1, c: 7 },
      { id: 'sniper_bishop', r: 1, c: 3 },
    ],
  },
  28: {
    name: 'Ciudadela de Escarcha',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'shield_superpawn', r: 2, c: 1 },
      { id: 'shield_superpawn', r: 2, c: 6 },
      { id: 'ram_rook', r: 0, c: 2 },
      { id: 'ram_rook', r: 0, c: 5 },
      { id: 'sniper_bishop', r: 0, c: 0 },
      { id: 'wandering_griffin', r: 1, c: 4 },
    ],
  },
  29: {
    name: 'Antesala de la Avalancha',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'shield_superpawn', r: 2, c: 3 },
      { id: 'shield_superpawn', r: 2, c: 5 },
      { id: 'wandering_griffin', r: 1, c: 1 },
      { id: 'wandering_griffin', r: 1, c: 6 },
      { id: 'ram_rook', r: 0, c: 0 },
      { id: 'sniper_bishop', r: 0, c: 7 },
    ],
  },
};

function buildCampaignLevels() {
  const levels = [];
  for (const biome of RPG_BIOME_LIST) {
    const [startLvl, endLvl] = biome.levels;
    for (let lvl = startLvl; lvl <= endLvl; lvl++) {
      const localStep = lvl - startLvl + 1; // 1..10
      const isSubBoss = localStep === 5;
      const isBoss = localStep === 10;
      const kind = isBoss ? 'boss' : isSubBoss ? 'subboss' : 'standard';

      const bossId = isBoss ? biome.bossId : isSubBoss ? biome.subBossId : null;
      const bossDef = bossId ? getRpgBossDef(bossId) : null;
      const form = CAMPAIGN_FORMATIONS[lvl];

      levels.push({
        level: lvl,
        localStep,
        biomeId: biome.id,
        biomeIndex: biome.index,
        kind,
        name: bossDef ? bossDef.name : form?.name || `Nivel ${lvl}`,
        playerStart: form?.playerStart || { r: 6, c: 3 },
        bossId,
        spawns: bossId ? [] : form?.spawns || [{ id: 'vanguard_pawn', r: 1, c: 3 }],
      });
    }
  }
  return levels;
}

export const RPG_LEVELS = buildCampaignLevels();

export function getRpgLevelDef(levelNumber) {
  return RPG_LEVELS.find((l) => l.level === Number(levelNumber)) || RPG_LEVELS[0];
}

/**
 * Exact Economy Formula:
 * - Skill Coins (1st clear ONLY, 0 on replay):
 *   Standard = 1, Sub-Boss = 4 (1+3), Boss = 8 (1+5+2) -> 20 per Biome.
 * - Gold (B = biome index 1..10):
 *   Standard = 15+5*B .. 25+8*B, Sub-Boss = 60*B, Boss = 150*B.
 *   Replay grants strictly 50% of Gold and 0 Skill Coins.
 */
export function computeLevelRewards(levelDef, isFirstClear) {
  const B = levelDef.biomeIndex || 1;
  let fullGold = 0;
  let fullSkillCoins = 0;

  if (levelDef.kind === 'boss') {
    fullGold = 150 * B;
    fullSkillCoins = 8; // 1 + 5 + 2
  } else if (levelDef.kind === 'subboss') {
    fullGold = 60 * B;
    fullSkillCoins = 4; // 1 + 3
  } else {
    const minGold = 15 + 5 * B;
    const maxGold = 25 + 8 * B;
    const ratio = Math.max(0, Math.min(1, (levelDef.localStep - 1) / 8));
    fullGold = Math.round(minGold + ratio * (maxGold - minGold));
    fullSkillCoins = 1;
  }

  return {
    gold: isFirstClear ? fullGold : Math.floor(fullGold * 0.5),
    skillCoins: isFirstClear ? fullSkillCoins : 0,
    isFirstClear: Boolean(isFirstClear),
  };
}

/* ==========================================================================
   Persistent RPG Save (localStorage) & Anti-Double-Claim Protection
   ========================================================================== */

export const RPG_SAVE_KEY = 'crazychess.rpg.save.v1';

export function createDefaultRpgSave() {
  return {
    version: 1,
    highestUnlockedLevel: 1,
    clearedLevels: [],
    gold: 0,
    skillCoins: 0,
    equipment: {
      weapon: null,
      armor: null,
      charm: null,
    },
    equippedSkills: [null, null, null, null],
    ownedItems: [],
    upgrades: {},
    selectedBiomeId: 'field',
  };
}

export function loadRpgSave() {
  const base = createDefaultRpgSave();
  try {
    const raw = localStorage.getItem(RPG_SAVE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return base;
    return {
      ...base,
      ...parsed,
      highestUnlockedLevel: Math.max(1, Math.min(RPG_LEVELS.length, Number(parsed.highestUnlockedLevel) || 1)),
      clearedLevels: Array.isArray(parsed.clearedLevels)
        ? Array.from(new Set(parsed.clearedLevels.map((n) => Number(n)).filter((n) => n >= 1 && n <= RPG_LEVELS.length)))
        : [],
      gold: Math.max(0, Math.floor(Number(parsed.gold) || 0)),
      skillCoins: Math.max(0, Math.floor(Number(parsed.skillCoins) || 0)),
      equipment: { ...base.equipment, ...(parsed.equipment || {}) },
      equippedSkills: Array.isArray(parsed.equippedSkills)
        ? [0, 1, 2, 3].map((i) => parsed.equippedSkills[i] ?? null)
        : base.equippedSkills,
      ownedItems: Array.isArray(parsed.ownedItems) ? [...parsed.ownedItems] : [],
      upgrades: parsed.upgrades && typeof parsed.upgrades === 'object' ? { ...parsed.upgrades } : {},
      selectedBiomeId: RPG_BIOMES[parsed.selectedBiomeId] ? parsed.selectedBiomeId : 'field',
    };
  } catch {
    return base;
  }
}

export function saveRpgSave(save) {
  try {
    localStorage.setItem(RPG_SAVE_KEY, JSON.stringify(save));
  } catch {
    // Ignore quota errors
  }
}

export function resetRpgSave() {
  const fresh = createDefaultRpgSave();
  saveRpgSave(fresh);
  return fresh;
}

export function claimLevelVictory(save, levelDef) {
  const isFirstClear = !save.clearedLevels.includes(levelDef.level);
  const rewards = computeLevelRewards(levelDef, isFirstClear);

  if (isFirstClear) {
    save.clearedLevels.push(levelDef.level);
  }
  const nextUnlock = Math.min(RPG_LEVELS.length, levelDef.level + 1);
  if (nextUnlock > save.highestUnlockedLevel) {
    save.highestUnlockedLevel = nextUnlock;
  }

  save.gold += rewards.gold;
  save.skillCoins += rewards.skillCoins;
  saveRpgSave(save);

  return {
    ...rewards,
    unlockedBiomeId:
      isFirstClear && levelDef.kind === 'boss' && levelDef.level < RPG_LEVELS.length
        ? getRpgLevelDef(levelDef.level + 1).biomeId
        : null,
  };
}

