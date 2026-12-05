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
 * 6 Standard RPG Enemies with exact HP, attack cadences, fixed 0.20s travel time,
 * and distinct 0.60s-0.70s telegraph visual styles.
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
    knockbackImmune: true,
    pattern: 'king_1',
    telegraphStyle: 'superpawn',
    summary: '3 HP · 1 paso en 8 direcciones · Inamovible (inmune al Knockback) · cada 3.0 s',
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
    pattern: 'griffin_alt',
    telegraphStyle: 'griffin',
    summary: '3 HP · Alterna salto de Caballo (2×1) y Camello (3×1) · cada 1.9 s',
  },
  // 6 New Standard Enemies (Levels 31–60)
  dragon_bishop: {
    id: 'dragon_bishop',
    name: 'Alfil Dragón',
    pieceType: 'B',
    hp: 3,
    atk: 1,
    cadenceSec: 2.1,
    telegraphSec: 0.65,
    travelSec: 0.2,
    pattern: 'dragon_bishop',
    telegraphStyle: 'dragon_bishop',
    summary: '3 HP · Diagonal de Alfil + paso ortogonal de 1 casilla · cada 2.1 s',
  },
  devastator_chancellor: {
    id: 'devastator_chancellor',
    name: 'Canciller Devastador',
    pieceType: 'R',
    hp: 4,
    atk: 1,
    cadenceSec: 2.4,
    telegraphSec: 0.68,
    travelSec: 0.2,
    pattern: 'chancellor_alt',
    telegraphStyle: 'chancellor',
    summary: '4 HP · Alterna carga recta de Torre y salto en L (2×1) · cada 2.4 s',
  },
  hunter_queen: {
    id: 'hunter_queen',
    name: 'Dama Cazadora',
    pieceType: 'Q',
    hp: 3,
    atk: 1,
    cadenceSec: 2.0,
    telegraphSec: 0.7,
    travelSec: 0.2,
    pattern: 'queen_line',
    telegraphStyle: 'hunter_queen',
    summary: '3 HP · Línea recta en 8 direcciones sin saltar · mira fina (0.70 s) · cada 2.0 s',
  },
  sentinel_emperor: {
    id: 'sentinel_emperor',
    name: 'Emperador Centinela',
    pieceType: 'K',
    hp: 5,
    atk: 1,
    cadenceSec: 2.2,
    telegraphSec: 0.68,
    travelSec: 0.2,
    knockbackImmune: true,
    pattern: 'emperor_combo',
    telegraphStyle: 'emperor',
    summary: '5 HP · Dama + salto Camello (3×1) · Inmune al Knockback · cada 2.2 s',
  },
  detonator_pawn: {
    id: 'detonator_pawn',
    name: 'Peón Detonador',
    pieceType: 'P',
    hp: 1,
    atk: 1,
    cadenceSec: 2.3,
    telegraphSec: 0.62,
    travelSec: 0.2,
    onDeathExplode: true,
    pattern: 'pawn_step',
    telegraphStyle: 'detonator',
    summary: '1 HP · Avanza 1 casilla · Al morir detona 3×3 tras 0.65 s · cada 2.3 s',
  },
  royal_wraith: {
    id: 'royal_wraith',
    name: 'Espectro Real',
    pieceType: 'JG',
    hp: 4,
    atk: 1,
    cadenceSec: 1.7,
    telegraphSec: 0.6,
    travelSec: 0.2,
    pattern: 'wraith_step',
    telegraphStyle: 'wraith',
    summary: '4 HP · Paso 1 en 8 dirs o impulso recto de 2 casillas · cada 1.7 s',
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
  volcano: {
    id: 'volcano',
    index: 4,
    name: 'Volcán y Forja',
    subtitle: 'Obsidiana y Magma',
    icon: '🌋',
    levels: [31, 40],
    unlockLevel: 31,
    subBossId: 'magma_anvil',
    bossId: 'obsidian_colossus',
    warnColor: '#f97316',
    warnBg: 'rgba(249, 115, 22, 0.36)',
    accentColor: '#fb923c',
  },
  abyss: {
    id: 'abyss',
    index: 5,
    name: 'Abismo Sumergido',
    subtitle: 'Fosa Bioluminiscente',
    icon: '🌊',
    levels: [41, 50],
    unlockLevel: 41,
    subBossId: 'coral_leviathan',
    bossId: 'abyssal_kraken',
    warnColor: '#2dd4bf',
    warnBg: 'rgba(45, 212, 191, 0.34)',
    accentColor: '#2dd4bf',
  },
  clockwork: {
    id: 'clockwork',
    index: 6,
    name: 'Ciudadela Mecánica',
    subtitle: 'Engranajes de Relojería',
    icon: '⚙️',
    levels: [51, 60],
    unlockLevel: 51,
    subBossId: 'brass_pendulum',
    bossId: 'grand_chronometer',
    warnColor: '#eab308',
    warnBg: 'rgba(234, 179, 8, 0.34)',
    accentColor: '#facc15',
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
  // Biomes 4-6 Modular Asymmetric Sub-Bosses & Bosses (Levels 35, 40, 45, 50, 55, 60)
  magma_anvil: {
    id: 'magma_anvil',
    level: 35,
    tier: 'Sub-Boss',
    biomeId: 'volcano',
    name: 'El Crisol de Escoria',
    weaponName: 'Martillo-Yunque Colosal',
    hp: 900,
    atk: 1,
    width: 3,
    height: 3,
    // Asymmetric T-shape: 3 top cells + 2 central stem cells
    cells: [
      [0, 0], [0, 1], [0, 2],
      [1, 1],
      [2, 1],
    ],
    shieldCells: [],
    startPos: { r: 1, c: 2 },
    roamMode: 'horizontal',
    roamSpeed: 1.3,
    roamDurationSec: 2.4,
    visualTheme: 'magma_anvil',
    warnColor: '#f97316',
    warnBg: 'rgba(249, 115, 22, 0.36)',
    attacks: [
      {
        id: 'seismic_forge',
        name: 'Forja Sísmica',
        pattern: 'seismic_forge',
        telegraphSec: 1.15,
        executeSec: 0.42,
        emberDurationSec: 3.0,
      },
      {
        id: 'star_sparks',
        name: 'Chisporroteo en Estrella',
        pattern: 'star_sparks',
        telegraphSec: 1.1,
        executeSec: 0.4,
      },
    ],
    summary: 'Nvl 35 · Sub-Boss Volcán · Forma T (3×3) · 900 HP · Forja Sísmica + Chisporroteo',
  },
  obsidian_colossus: {
    id: 'obsidian_colossus',
    level: 40,
    tier: 'Boss',
    biomeId: 'volcano',
    name: 'Ignis, el Señor de la Fragua',
    weaponName: 'Mayal de Magma + Lanza-Tenaza',
    hp: 1400,
    atk: 1,
    width: 4,
    height: 3,
    cells: makeRectCells(4, 3),
    shieldCells: [],
    startPos: { r: 1, c: 2 },
    roamMode: 'orbit',
    roamSpeed: 1.25,
    roamDurationSec: 2.35,
    visualTheme: 'obsidian_colossus',
    warnColor: '#f97316',
    warnBg: 'rgba(249, 115, 22, 0.36)',
    attacks: [
      {
        id: 'flail_outer_ring',
        name: 'Barrido de Mayal',
        pattern: 'flail_outer_ring',
        telegraphSec: 1.2,
        executeSec: 0.42,
      },
      {
        id: 'volcanic_double_leap',
        name: 'Doble Salto Volcánico',
        pattern: 'volcanic_double_leap',
        telegraphSec: 1.25,
        executeSec: 0.42,
      },
    ],
    summary: 'Nvl 40 · Boss Volcán · 4×3 · 1,400 HP · Anillo de Mayal + Doble Salto en L',
  },
  coral_leviathan: {
    id: 'coral_leviathan',
    level: 45,
    tier: 'Sub-Boss',
    biomeId: 'abyss',
    name: 'El Vigía del Abismo',
    weaponName: 'Arpón-Ancla Gigante',
    hp: 2100,
    atk: 1,
    width: 3,
    height: 3,
    // Hollow 3x3 monolith: 8 outer cells solid, center [1,1] empty safe eye!
    cells: [
      [0, 0], [0, 1], [0, 2],
      [1, 0],         [1, 2],
      [2, 0], [2, 1], [2, 2],
    ],
    shieldCells: [],
    startPos: { r: 2, c: 2 },
    roamMode: 'orbit',
    roamSpeed: 1.2,
    roamDurationSec: 2.3,
    visualTheme: 'coral_leviathan',
    warnColor: '#2dd4bf',
    warnBg: 'rgba(45, 212, 191, 0.34)',
    attacks: [
      {
        id: 'anchor_harpoon',
        name: 'Lanzamiento de Ancla',
        pattern: 'anchor_harpoon',
        telegraphSec: 1.15,
        executeSec: 0.45,
      },
      {
        id: 'abyssal_pressure',
        name: 'Presión Abisal',
        pattern: 'abyssal_pressure',
        telegraphSec: 1.45,
        executeSec: 0.45,
      },
    ],
    summary: 'Nvl 45 · Sub-Boss Abismo · 3×3 Hueco · 2,100 HP · Arpón-Ancla + Presión Abisal',
  },
  abyssal_kraken: {
    id: 'abyssal_kraken',
    level: 50,
    tier: 'Boss',
    biomeId: 'abyss',
    name: 'Leviatán, el Rey Marea',
    weaponName: 'Tridente de Coral + Orbe de Marea',
    hp: 3000,
    atk: 1,
    width: 4,
    height: 4,
    // Giant 7-cell L-shape inside 4x4
    cells: [
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0], [3, 1], [3, 2], [3, 3],
    ],
    shieldCells: [],
    startPos: { r: 1, c: 1 },
    roamMode: 'orbit',
    roamSpeed: 1.15,
    roamDurationSec: 2.3,
    visualTheme: 'abyssal_kraken',
    warnColor: '#2dd4bf',
    warnBg: 'rgba(45, 212, 191, 0.34)',
    attacks: [
      {
        id: 'tide_grid',
        name: 'Rejilla de Marea',
        pattern: 'tide_grid',
        telegraphSec: 1.35,
        executeSec: 0.44,
      },
      {
        id: 'abyssal_trident_arc',
        name: 'Arco del Tridente Abisal',
        pattern: 'abyssal_trident_arc',
        telegraphSec: 1.25,
        executeSec: 0.44,
      },
    ],
    summary: 'Nvl 50 · Boss Abismo · Forma L (7 casillas) · 3,000 HP · Rejilla + Arco 180°',
  },
  brass_pendulum: {
    id: 'brass_pendulum',
    level: 55,
    tier: 'Sub-Boss',
    biomeId: 'clockwork',
    name: 'El Autómata Pendular',
    weaponName: 'Minutero y Horario',
    hp: 4200,
    atk: 1,
    width: 2,
    height: 4,
    cells: makeRectCells(2, 4),
    shieldCells: [],
    startPos: { r: 2, c: 3 },
    roamMode: 'columns',
    roamSpeed: 1.45,
    roamDurationSec: 2.2,
    visualTheme: 'brass_pendulum',
    warnColor: '#3b82f6',
    warnBg: 'rgba(59, 130, 246, 0.36)',
    attacks: [
      {
        id: 'clock_hands_sweep',
        name: 'Barrido de Manecillas',
        pattern: 'clock_hands_sweep',
        telegraphSec: 1.05,
        executeSec: 0.36,
      },
      {
        id: 'escape_leap_2x4',
        name: 'Salto de Escape',
        pattern: 'escape_leap_2x4',
        telegraphSec: 0.95,
        executeSec: 0.38,
      },
    ],
    summary: 'Nvl 55 · Sub-Boss Relojería · 2×4 Vertical · 4,200 HP · Manecillas 45° + Salto',
  },
  grand_chronometer: {
    id: 'grand_chronometer',
    level: 60,
    tier: 'Boss',
    biomeId: 'clockwork',
    name: 'Chronos, el Gran Arquitecto',
    weaponName: 'Compás-Espada + Cañón Crono',
    hp: 5800,
    atk: 1,
    width: 4,
    height: 4,
    cells: makeRectCells(4, 4),
    shieldCells: [],
    startPos: { r: 2, c: 2 },
    roamMode: 'horizontal',
    roamSpeed: 1.15,
    roamDurationSec: 2.3,
    visualTheme: 'grand_chronometer',
    warnColor: '#3b82f6',
    warnBg: 'rgba(59, 130, 246, 0.36)',
    attacks: [
      {
        id: 'compass_division',
        name: 'División del Compás',
        pattern: 'compass_division',
        telegraphSec: 1.3,
        executeSec: 0.42,
      },
      {
        id: 'chrono_overdrive',
        name: 'Sobrecarga Crono',
        pattern: 'chrono_overdrive',
        telegraphSec: 0.9,
        executeSec: 0.34,
      },
    ],
    summary: 'Nvl 60 · Boss Relojería · 4×4 Masivo · 5,800 HP · Compás 4 Sectores + Sobrecarga',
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

  // BIOME 4: VOLCÁN Y FORJA FUNDIDA (Levels 31-40) — introduces Alfil Dragón (31+) & Canciller Devastador (36+)
  31: {
    name: 'Ladera de Basalto',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'dragon_bishop', r: 0, c: 2 },
      { id: 'dragon_bishop', r: 0, c: 5 },
      { id: 'vanguard_pawn', r: 2, c: 3 },
      { id: 'stalker_knight', r: 1, c: 6 },
    ],
  },
  32: {
    name: 'Río de Ceniza',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'dragon_bishop', r: 0, c: 1 },
      { id: 'ram_rook', r: 0, c: 7 },
      { id: 'shield_superpawn', r: 2, c: 4 },
      { id: 'wandering_griffin', r: 1, c: 5 },
    ],
  },
  33: {
    name: 'Fosa Incandescente',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'dragon_bishop', r: 0, c: 0 },
      { id: 'dragon_bishop', r: 0, c: 7 },
      { id: 'shield_superpawn', r: 2, c: 3 },
      { id: 'stalker_knight', r: 1, c: 2 },
      { id: 'ram_rook', r: 0, c: 4 },
    ],
  },
  34: {
    name: 'Puerta del Yunque',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'dragon_bishop', r: 1, c: 1 },
      { id: 'dragon_bishop', r: 1, c: 6 },
      { id: 'wandering_griffin', r: 0, c: 3 },
      { id: 'shield_superpawn', r: 2, c: 4 },
      { id: 'sniper_bishop', r: 0, c: 7 },
    ],
  },
  36: {
    name: 'Forja de los Cancilleres',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'devastator_chancellor', r: 0, c: 3 },
      { id: 'dragon_bishop', r: 0, c: 6 },
      { id: 'vanguard_pawn', r: 2, c: 2 },
      { id: 'shield_superpawn', r: 2, c: 5 },
    ],
  },
  37: {
    name: 'Escoria Ardiente',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'devastator_chancellor', r: 0, c: 1 },
      { id: 'devastator_chancellor', r: 0, c: 6 },
      { id: 'dragon_bishop', r: 1, c: 4 },
      { id: 'stalker_knight', r: 2, c: 2 },
    ],
  },
  38: {
    name: 'Cámara de Obsidiana',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'devastator_chancellor', r: 0, c: 0 },
      { id: 'dragon_bishop', r: 0, c: 7 },
      { id: 'wandering_griffin', r: 1, c: 2 },
      { id: 'shield_superpawn', r: 2, c: 3 },
      { id: 'ram_rook', r: 0, c: 5 },
    ],
  },
  39: {
    name: 'Cráter del Coloso',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'devastator_chancellor', r: 0, c: 2 },
      { id: 'devastator_chancellor', r: 0, c: 5 },
      { id: 'dragon_bishop', r: 1, c: 0 },
      { id: 'dragon_bishop', r: 1, c: 7 },
      { id: 'shield_superpawn', r: 2, c: 4 },
    ],
  },

  // BIOME 5: ABISMO SUMERGIDO (Levels 41-50) — introduces Dama Cazadora (41+) & Emperador Centinela (46+)
  41: {
    name: 'Arrecife Oscuro',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'hunter_queen', r: 0, c: 4 },
      { id: 'dragon_bishop', r: 0, c: 1 },
      { id: 'shield_superpawn', r: 2, c: 3 },
      { id: 'stalker_knight', r: 1, c: 6 },
    ],
  },
  42: {
    name: 'Corriente Turquesa',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'hunter_queen', r: 0, c: 2 },
      { id: 'devastator_chancellor', r: 0, c: 6 },
      { id: 'wandering_griffin', r: 1, c: 4 },
      { id: 'vanguard_pawn', r: 2, c: 1 },
    ],
  },
  43: {
    name: 'Caza Bioluminiscente',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'hunter_queen', r: 0, c: 1 },
      { id: 'hunter_queen', r: 0, c: 6 },
      { id: 'shield_superpawn', r: 2, c: 4 },
      { id: 'dragon_bishop', r: 1, c: 3 },
    ],
  },
  44: {
    name: 'Santuario del Coral',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'hunter_queen', r: 0, c: 3 },
      { id: 'devastator_chancellor', r: 0, c: 0 },
      { id: 'devastator_chancellor', r: 0, c: 7 },
      { id: 'shield_superpawn', r: 2, c: 2 },
      { id: 'dragon_bishop', r: 1, c: 5 },
    ],
  },
  46: {
    name: 'Trono Hundido',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'sentinel_emperor', r: 1, c: 4 },
      { id: 'hunter_queen', r: 0, c: 1 },
      { id: 'dragon_bishop', r: 0, c: 6 },
      { id: 'vanguard_pawn', r: 2, c: 2 },
    ],
  },
  47: {
    name: 'Guardia de la Fosa',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'sentinel_emperor', r: 1, c: 2 },
      { id: 'sentinel_emperor', r: 1, c: 5 },
      { id: 'hunter_queen', r: 0, c: 7 },
      { id: 'stalker_knight', r: 2, c: 4 },
    ],
  },
  48: {
    name: 'Marea Abisal',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'sentinel_emperor', r: 1, c: 3 },
      { id: 'hunter_queen', r: 0, c: 0 },
      { id: 'devastator_chancellor', r: 0, c: 7 },
      { id: 'wandering_griffin', r: 1, c: 6 },
      { id: 'shield_superpawn', r: 2, c: 1 },
    ],
  },
  49: {
    name: 'Fauces del Kraken',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'sentinel_emperor', r: 1, c: 4 },
      { id: 'hunter_queen', r: 0, c: 1 },
      { id: 'hunter_queen', r: 0, c: 6 },
      { id: 'devastator_chancellor', r: 0, c: 3 },
      { id: 'dragon_bishop', r: 2, c: 2 },
    ],
  },

  // BIOME 6: CIUDADELA MECÁNICA / RELOJERÍA (Levels 51-60) — introduces Peón Detonador (51+) & Espectro Real (56+)
  51: {
    name: 'Engranaje Exterior',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'detonator_pawn', r: 2, c: 2 },
      { id: 'detonator_pawn', r: 2, c: 5 },
      { id: 'hunter_queen', r: 0, c: 3 },
      { id: 'dragon_bishop', r: 0, c: 6 },
    ],
  },
  52: {
    name: 'Taller de Pólvora',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'detonator_pawn', r: 2, c: 1 },
      { id: 'detonator_pawn', r: 2, c: 4 },
      { id: 'detonator_pawn', r: 2, c: 6 },
      { id: 'devastator_chancellor', r: 0, c: 2 },
      { id: 'sentinel_emperor', r: 1, c: 5 },
    ],
  },
  53: {
    name: 'Péndulos Cruzados',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'detonator_pawn', r: 2, c: 3 },
      { id: 'detonator_pawn', r: 2, c: 5 },
      { id: 'hunter_queen', r: 0, c: 0 },
      { id: 'hunter_queen', r: 0, c: 7 },
      { id: 'shield_superpawn', r: 1, c: 4 },
    ],
  },
  54: {
    name: 'Cámara del Volante',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'detonator_pawn', r: 2, c: 2 },
      { id: 'detonator_pawn', r: 2, c: 6 },
      { id: 'sentinel_emperor', r: 1, c: 3 },
      { id: 'devastator_chancellor', r: 0, c: 0 },
      { id: 'dragon_bishop', r: 0, c: 7 },
    ],
  },
  56: {
    name: 'Sala de los Espectros',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'royal_wraith', r: 1, c: 2 },
      { id: 'royal_wraith', r: 1, c: 5 },
      { id: 'detonator_pawn', r: 2, c: 3 },
      { id: 'hunter_queen', r: 0, c: 6 },
    ],
  },
  57: {
    name: 'Relojería Letal',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'royal_wraith', r: 1, c: 1 },
      { id: 'royal_wraith', r: 1, c: 6 },
      { id: 'sentinel_emperor', r: 0, c: 3 },
      { id: 'detonator_pawn', r: 2, c: 4 },
      { id: 'detonator_pawn', r: 2, c: 2 },
    ],
  },
  58: {
    name: 'Núcleo de Latón',
    playerStart: { r: 7, c: 3 },
    spawns: [
      { id: 'royal_wraith', r: 1, c: 4 },
      { id: 'sentinel_emperor', r: 0, c: 2 },
      { id: 'hunter_queen', r: 0, c: 5 },
      { id: 'devastator_chancellor', r: 0, c: 0 },
      { id: 'detonator_pawn', r: 2, c: 3 },
      { id: 'detonator_pawn', r: 2, c: 6 },
    ],
  },
  59: {
    name: 'Último Segundo',
    playerStart: { r: 7, c: 4 },
    spawns: [
      { id: 'royal_wraith', r: 1, c: 2 },
      { id: 'royal_wraith', r: 1, c: 5 },
      { id: 'sentinel_emperor', r: 0, c: 4 },
      { id: 'hunter_queen', r: 0, c: 0 },
      { id: 'devastator_chancellor', r: 0, c: 7 },
      { id: 'detonator_pawn', r: 2, c: 3 },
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
 * - Skill Coins (1st clear ONLY, 0 on replay) — Biome-Scaled Curve (194 total across Levels 1–60):
 *   B1: 1 std · 3 sub · 6 boss (17) | B2: 1 std · 4 sub · 8 boss (20) | B3: 2 std · 5 sub · 9 boss (30)
 *   B4: 2 std · 6 sub · 12 boss (34) | B5: 3 std · 7 sub · 14 boss (45) | B6: 3 std · 8 sub · 16 boss (48)
 * - Gold (B = biome index 1..10):
 *   Standard = 15+5*B .. 25+8*B, Sub-Boss = 60*B, Boss = 150*B.
 *   Replay grants strictly 50% of Gold and 0 Skill Coins.
 */
const BIOME_SKILL_COINS = {
  1: { standard: 1, subboss: 3, boss: 6 },   // 8*1 + 3 + 6  = 17
  2: { standard: 1, subboss: 4, boss: 8 },   // 8*1 + 4 + 8  = 20
  3: { standard: 2, subboss: 5, boss: 9 },   // 8*2 + 5 + 9  = 30
  4: { standard: 2, subboss: 6, boss: 12 },  // 8*2 + 6 + 12 = 34
  5: { standard: 3, subboss: 7, boss: 14 },  // 8*3 + 7 + 14 = 45
  6: { standard: 3, subboss: 8, boss: 16 },  // 8*3 + 8 + 16 = 48 (Total = 194)
};

export function computeLevelRewards(levelDef, isFirstClear) {
  const B = levelDef.biomeIndex || 1;
  const coinTier = BIOME_SKILL_COINS[B] || {
    standard: 3 + Math.floor(Math.max(0, B - 5) / 2),
    subboss: B + 2,
    boss: 2 * (B + 2),
  };

  let fullGold = 0;
  let fullSkillCoins = 0;

  if (levelDef.kind === 'boss') {
    fullGold = 150 * B;
    fullSkillCoins = coinTier.boss;
  } else if (levelDef.kind === 'subboss') {
    fullGold = 60 * B;
    fullSkillCoins = coinTier.subboss;
  } else {
    const minGold = 15 + 5 * B;
    const maxGold = 25 + 8 * B;
    const ratio = Math.max(0, Math.min(1, (levelDef.localStep - 1) / 8));
    fullGold = Math.round(minGold + ratio * (maxGold - minGold));
    fullSkillCoins = coinTier.standard;
  }

  const fullManaCores =
    levelDef.kind === 'boss' ? 3 : levelDef.kind === 'subboss' ? 1 : 0;

  return {
    gold: isFirstClear ? fullGold : Math.floor(fullGold * 0.5),
    skillCoins: isFirstClear ? fullSkillCoins : 0,
    manaCores: isFirstClear ? fullManaCores : 0,
    isFirstClear: Boolean(isFirstClear),
  };
}

/* ==========================================================================
   Persistent RPG Save (localStorage) & Anti-Double-Claim Protection
   ========================================================================== */

export const RPG_SAVE_KEY = 'crazychess.rpg.save.v1';

export function createDefaultRpgSave() {
  return {
    version: 4,
    skillCoinCurveVersion: 2,
    highestUnlockedLevel: 1,
    clearedLevels: [],
    gold: 0,
    skillCoins: 0,
    manaCores: 0,
    transmutedCores: 0,
    equipment: {
      weapon: null,
      armor: null,
      ring: null,
      relic: null,
    },
    ownedSpells: [],
    equippedSpells: [null, null, null],
    ownedItems: [],
    upgrades: { core_awakening: 1 },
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
    const eqRaw = parsed.equipment || {};
    const mergedUpgrades =
      parsed.upgrades && typeof parsed.upgrades === 'object'
        ? { core_awakening: 1, ...parsed.upgrades }
        : { core_awakening: 1 };
    // Migrate removed knockback upgrade (kb_1) into step_tempo so existing saves keep branch progress
    if (mergedUpgrades.kb_1 > 0) {
      mergedUpgrades.step_tempo = Math.max(Number(mergedUpgrades.step_tempo) || 0, 1);
      delete mergedUpgrades.kb_1;
    }
    if ('atk_3' in mergedUpgrades) {
      delete mergedUpgrades.atk_3;
    }

    const clearedLevels = Array.isArray(parsed.clearedLevels)
      ? Array.from(new Set(parsed.clearedLevels.map((n) => Number(n)).filter((n) => n >= 1 && n <= RPG_LEVELS.length)))
      : [];

    // Retroactively award Mana Cores for previously cleared Sub-Bosses/Bosses on pre-v3 saves
    let manaCores = Number(parsed.manaCores);
    if (!Number.isFinite(manaCores)) {
      manaCores = 0;
      for (const lvlNum of clearedLevels) {
        const def = RPG_LEVELS[lvlNum - 1];
        if (def?.kind === 'boss') manaCores += 3;
        else if (def?.kind === 'subboss') manaCores += 1;
      }
    }

    const validSpellIds = new Set(RPG_SPELLS.map((sp) => sp.id));
    const ownedSpells = Array.isArray(parsed.ownedSpells)
      ? Array.from(new Set(parsed.ownedSpells.filter((id) => validSpellIds.has(id))))
      : [];
    const eqSpellsRaw = Array.isArray(parsed.equippedSpells) ? parsed.equippedSpells : [];
    const equippedSpells = [0, 1, 2].map((i) => {
      const id = eqSpellsRaw[i];
      return id && ownedSpells.includes(id) ? id : null;
    });

    let skillCoins = Math.max(0, Math.floor(Number(parsed.skillCoins) || 0));
    const needsCoinCurveMigration = (Number(parsed.skillCoinCurveVersion) || 1) < 2 && clearedLevels.length > 0;
    if (needsCoinCurveMigration) {
      let expectedTotal = 0;
      for (const lvlNum of clearedLevels) {
        const def = getRpgLevelDef(lvlNum);
        if (def) expectedTotal += computeLevelRewards(def, true).skillCoins;
      }
      let investedInTree = 0;
      for (const node of RPG_UPGRADE_NODES) {
        if (node.id === 'core_awakening') continue;
        const rank = Math.min(node.maxRank, Math.max(0, Number(mergedUpgrades[node.id]) || 0));
        for (let r = 0; r < rank; r++) investedInTree += getUpgradeNodeCost(node, r);
      }
      const delta = expectedTotal - (skillCoins + investedInTree);
      if (delta > 0) {
        skillCoins += delta;
      }
    }

    const normalized = {
      ...base,
      ...parsed,
      version: 4,
      skillCoinCurveVersion: 2,
      highestUnlockedLevel: Math.max(1, Math.min(RPG_LEVELS.length, Number(parsed.highestUnlockedLevel) || 1)),
      clearedLevels,
      gold: Math.max(0, Math.floor(Number(parsed.gold) || 0)),
      skillCoins,
      manaCores: Math.max(0, Math.floor(manaCores)),
      transmutedCores: Math.max(0, Math.floor(Number(parsed.transmutedCores) || 0)),
      equipment: {
        weapon: eqRaw.weapon || null,
        armor: eqRaw.armor || null,
        ring: eqRaw.ring || null,
        relic: eqRaw.relic || eqRaw.charm || null,
      },
      ownedSpells,
      equippedSpells,
      ownedItems: Array.isArray(parsed.ownedItems) ? Array.from(new Set(parsed.ownedItems)) : [],
      upgrades: mergedUpgrades,
      selectedBiomeId: RPG_BIOMES[parsed.selectedBiomeId] ? parsed.selectedBiomeId : 'field',
    };

    if (needsCoinCurveMigration) {
      saveRpgSave(normalized);
    }
    return normalized;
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
  save.manaCores = (Number(save.manaCores) || 0) + (rewards.manaCores || 0);
  saveRpgSave(save);

  return {
    ...rewards,
    unlockedBiomeId:
      isFirstClear && levelDef.kind === 'boss' && levelDef.level < RPG_LEVELS.length
        ? getRpgLevelDef(levelDef.level + 1).biomeId
        : null,
  };
}

/* ==========================================================================
   Radial Upgrade Tree (Skill Coins) — 3 Branches Radiating from Center
   ========================================================================== */

export const RPG_UPGRADE_NODES = [
  // Center Core
  {
    id: 'core_awakening',
    name: 'Núcleo Real',
    branch: 'core',
    icon: '♔',
    x: 50,
    y: 44,
    requires: null,
    maxRank: 1,
    baseCost: 0,
    costStep: 0,
    effect: {},
    desc: 'Origen del árbol radial. Desbloquea primero Vitalidad Real (+1 HP) para acceder a las ramas.',
  },

  // First Mandatory Starter Node right off Center: ONLY +1 HP source in the entire game (1 -> 2 HP)
  {
    id: 'hp_1',
    name: 'Vitalidad Real',
    branch: 'vitality',
    icon: '❤️',
    x: 50,
    y: 63,
    requires: 'core_awakening',
    maxRank: 1,
    baseCost: 1,
    costStep: 0,
    effect: { maxHp: 1 },
    desc: 'Única mejora de vida del modo (+1 HP, máximo absoluto 2 HP). Abre todas las ramas del árbol.',
  },

  // Branch 1: Precisión y Fuerza Contenida (Left, Crimson — up to 8 base ATK, ZERO extra HP)
  {
    id: 'step_tempo',
    name: 'Paso Firme',
    branch: 'power',
    icon: '💨',
    x: 34,
    y: 52,
    requires: 'hp_1',
    maxRank: 1,
    baseCost: 3,
    costStep: 0,
    effect: { cooldownDelta: -0.04, comboWindowDelta: 0.1 },
    desc: '-0.04 s al Cooldown base y +0.10 s a la ventana de Combo.',
  },
  {
    id: 'atk_1',
    name: 'Filo Real',
    branch: 'power',
    icon: '⚔️',
    x: 24,
    y: 38,
    requires: 'step_tempo',
    maxRank: 1,
    baseCost: 6,
    costStep: 0,
    effect: { atk: 1 },
    desc: '+1 ATK permanente (mejora ofensiva inicial del Bioma 1).',
  },
  {
    id: 'atk_2',
    name: 'Acero Templado',
    branch: 'power',
    icon: '🗡️',
    x: 15,
    y: 27,
    requires: 'atk_1',
    maxRank: 2,
    baseCost: 6,
    costStep: 3,
    effect: { atk: 1 },
    desc: '+1 ATK permanente por rango para el midgame (Bioma 2).',
  },
  {
    id: 'atk_4',
    name: 'Temple Volcánico',
    branch: 'power',
    icon: '🌋',
    x: 8,
    y: 16,
    requires: 'atk_2',
    maxRank: 2,
    baseCost: 7,
    costStep: 3,
    effect: { atk: 1 },
    desc: '+1 ATK permanente por rango (Anillo Exterior · Biomas 4–5).',
  },
  {
    id: 'atk_5',
    name: 'Filo del Arquitecto',
    branch: 'power',
    icon: '👑',
    x: 18,
    y: 7,
    requires: 'atk_4',
    maxRank: 2,
    baseCost: 11,
    costStep: 4,
    effect: { atk: 1 },
    desc: '+1 ATK permanente por rango (eleva el tope base del árbol hasta 8 ATK).',
  },
  {
    id: 'tempo_edge',
    name: 'Ritmo de Combate',
    branch: 'power',
    icon: '🔥',
    x: 36,
    y: 26,
    requires: 'atk_1',
    maxRank: 2,
    baseCost: 4,
    costStep: 2,
    effect: { cooldownDelta: -0.04 },
    desc: '-0.04 s al Cooldown base por rango.',
  },
  {
    id: 'combo_master',
    name: 'Maestría de Combo',
    branch: 'power',
    icon: '💥',
    x: 28,
    y: 14,
    requires: 'tempo_edge',
    maxRank: 1,
    baseCost: 8,
    costStep: 0,
    effect: { comboCharges: 1, comboWindowDelta: 0.2 },
    desc: '+1 carga de Combo y +0.20 s a la ventana de Combo.',
  },
  {
    id: 'power_cdr',
    name: 'Eco de Forja',
    branch: 'power',
    icon: '✨',
    x: 39,
    y: 7,
    requires: 'combo_master',
    maxRank: 2,
    baseCost: 8,
    costStep: 3,
    effect: { spellCooldownMult: -0.06 },
    desc: '-6 % al Cooldown de todos los Hechizos por rango (Anillo Exterior).',
  },

  // Branch 2: Agilidad y Patrones (Right, Cyan)
  {
    id: 'cd_1',
    name: 'Paso Ligero',
    branch: 'agility',
    icon: '⚡',
    x: 66,
    y: 52,
    requires: 'hp_1',
    maxRank: 3,
    baseCost: 2,
    costStep: 1,
    effect: { cooldownDelta: -0.05 },
    desc: '-0.05 s al Cooldown base de movimiento por rango.',
  },
  {
    id: 'combo_1',
    name: 'Cadena de Golpes',
    branch: 'agility',
    icon: '⛓️',
    x: 76,
    y: 38,
    requires: 'cd_1',
    maxRank: 1,
    baseCost: 5,
    costStep: 0,
    effect: { comboCharges: 1 },
    desc: '+1 carga de Combo para encadenar un salto adicional.',
  },
  {
    id: 'combo_win',
    name: 'Ritmo Fluido',
    branch: 'agility',
    icon: '⏱️',
    x: 80,
    y: 56,
    requires: 'combo_1',
    maxRank: 2,
    baseCost: 3,
    costStep: 1,
    effect: { comboWindowDelta: 0.15 },
    desc: '+0.15 s a la ventana de Combo por rango.',
  },
  {
    id: 'move_camel',
    name: 'Salto de Camello',
    branch: 'agility',
    icon: '🐪',
    x: 92,
    y: 44,
    requires: 'combo_win',
    maxRank: 1,
    baseCost: 12,
    costStep: 0,
    effect: { camelJump: true },
    desc: 'Desbloquea el salto en L largo de Camello (3×1) sobre piezas y obstáculos.',
  },
  {
    id: 'agility_master',
    name: 'Vértigo Crono',
    branch: 'agility',
    icon: '🌪️',
    x: 88,
    y: 70,
    requires: 'combo_win',
    maxRank: 2,
    baseCost: 8,
    costStep: 3,
    effect: { cooldownDelta: -0.05, comboWindowDelta: 0.2 },
    desc: '-0.05 s al Cooldown base y +0.20 s a la ventana de Combo por rango.',
  },
  {
    id: 'move_ortho2',
    name: 'Zancada Real',
    branch: 'agility',
    icon: '➕',
    x: 64,
    y: 26,
    requires: 'combo_1',
    maxRank: 1,
    baseCost: 6,
    costStep: 0,
    effect: { orthoRange: 2 },
    desc: 'Desbloquea saltos ortogonales de 2 casillas.',
  },
  {
    id: 'move_diag2',
    name: 'Corte Diagonal',
    branch: 'agility',
    icon: '✖️',
    x: 74,
    y: 14,
    requires: 'move_ortho2',
    maxRank: 1,
    baseCost: 7,
    costStep: 0,
    effect: { diagRange: 2 },
    desc: 'Desbloquea saltos diagonales de 2 casillas.',
  },
  {
    id: 'move_ortho3',
    name: 'Embiste de Torre',
    branch: 'agility',
    icon: '🏰',
    x: 88,
    y: 12,
    requires: 'move_diag2',
    maxRank: 1,
    baseCost: 13,
    costStep: 0,
    effect: { orthoRange: 3 },
    desc: 'Desbloquea el salto largo de 3 casillas en línea recta ortogonal.',
  },

  // Branch 3: Hechizos y Maestría Arcana (Bottom, Emerald — ZERO extra HP)
  {
    id: 'cd_2',
    name: 'Reflejos de Acero',
    branch: 'vitality',
    icon: '🌀',
    x: 38,
    y: 78,
    requires: 'hp_1',
    maxRank: 2,
    baseCost: 4,
    costStep: 2,
    effect: { cooldownDelta: -0.05 },
    desc: '-0.05 s adicionales al Cooldown de movimiento por rango.',
  },
  {
    id: 'combo_win_2',
    name: 'Foco Táctico',
    branch: 'vitality',
    icon: '🎯',
    x: 62,
    y: 78,
    requires: 'hp_1',
    maxRank: 2,
    baseCost: 4,
    costStep: 2,
    effect: { comboWindowDelta: 0.15 },
    desc: '+0.15 s de margen táctico en la ventana de Combo por rango.',
  },
  {
    id: 'spell_power',
    name: 'Celeridad Arcana',
    branch: 'vitality',
    icon: '🔮',
    x: 22,
    y: 78,
    requires: 'cd_2',
    maxRank: 2,
    baseCost: 3,
    costStep: 2,
    effect: { spellCooldownMult: -0.06, comboWindowDelta: 0.1 },
    desc: '-6 % al Cooldown de Hechizos y +0.10 s a la ventana de Combo por rango.',
  },
  {
    id: 'spell_haste',
    name: 'Flujo de Maná',
    branch: 'vitality',
    icon: '⏳',
    x: 78,
    y: 78,
    requires: 'combo_win_2',
    maxRank: 3,
    baseCost: 3,
    costStep: 2,
    effect: { spellCooldownMult: -0.08 },
    desc: '-8 % al tiempo de Cooldown de todos los Hechizos por rango.',
  },
  {
    id: 'arcane_combo_refund',
    name: 'Resonancia de Combo',
    branch: 'vitality',
    icon: '⚡',
    x: 28,
    y: 92,
    requires: 'spell_power',
    maxRank: 1,
    baseCost: 13,
    costStep: 0,
    effect: { spellRefundsComboCharge: true },
    desc: 'Al lanzar cualquier Hechizo recuperas +1 carga de Combo al instante.',
  },
  {
    id: 'arcane_chain_cdr',
    name: 'Sinergia Arcana',
    branch: 'vitality',
    icon: '💫',
    x: 72,
    y: 92,
    requires: 'spell_haste',
    maxRank: 1,
    baseCost: 13,
    costStep: 0,
    effect: { spellCastsReduceOtherCdSec: 1.0 },
    desc: 'Al lanzar un Hechizo se reduce en 1.0 s el Cooldown de tus demás hechizos.',
  },
];

export function getUpgradeNodeCost(node, currentRank) {
  return node.baseCost + currentRank * (node.costStep || 0);
}

export function canBuyUpgradeNode(save, node) {
  const curRank = Number(save.upgrades?.[node.id]) || 0;
  if (curRank >= node.maxRank) return { ok: false, reason: 'Máximo' };
  if (node.requires && (Number(save.upgrades?.[node.requires]) || 0) < 1) {
    return { ok: false, reason: 'Requiere nodo previo' };
  }
  const cost = getUpgradeNodeCost(node, curRank);
  if (save.skillCoins < cost) {
    return { ok: false, reason: `Faltan ${cost - save.skillCoins} ✨` };
  }
  return { ok: true, cost };
}

export function buyRpgUpgrade(save, nodeId) {
  const node = RPG_UPGRADE_NODES.find((n) => n.id === nodeId);
  if (!node) return { ok: false };
  const check = canBuyUpgradeNode(save, node);
  if (!check.ok) return check;
  save.skillCoins -= check.cost;
  save.upgrades[node.id] = (Number(save.upgrades[node.id]) || 0) + 1;
  saveRpgSave(save);
  return { ok: true, node, newRank: save.upgrades[node.id] };
}

/**
 * Computes the exact 100% refundable Skill Coins invested across all purchased nodes
 * (excluding core_awakening) and safely caps against total Skill Coins earned from cleared levels.
 */
export function computeRefundableSkillCoins(save) {
  if (!save || !save.upgrades) return { invested: 0, purchasedNodes: 0 };
  let invested = 0;
  let purchasedNodes = 0;

  for (const node of RPG_UPGRADE_NODES) {
    if (node.id === 'core_awakening') continue;
    const rank = Math.min(node.maxRank, Math.max(0, Number(save.upgrades[node.id]) || 0));
    if (rank <= 0) continue;
    purchasedNodes += rank;
    for (let r = 0; r < rank; r++) {
      invested += getUpgradeNodeCost(node, r);
    }
  }

  // Anti-duplication safeguard: never exceed total Skill Coins legitimately earned from cleared levels
  if (Array.isArray(save.clearedLevels) && save.clearedLevels.length > 0) {
    let earnedTotal = 0;
    for (const lvlNum of save.clearedLevels) {
      const def = getRpgLevelDef(lvlNum);
      if (def) earnedTotal += computeLevelRewards(def, true).skillCoins;
    }
    const currentCoins = Math.max(0, Math.floor(Number(save.skillCoins) || 0));
    const maxAllowedRefund = Math.max(0, earnedTotal - currentCoins);
    invested = Math.min(invested, maxAllowedRefund);
  }

  return { invested, purchasedNodes };
}

export function refundRpgUpgrades(save) {
  const { invested, purchasedNodes } = computeRefundableSkillCoins(save);
  if (purchasedNodes <= 0) return { ok: false, refunded: 0 };

  save.upgrades = { core_awakening: 1 };
  save.skillCoins = Math.max(0, Math.floor(Number(save.skillCoins) || 0)) + invested;
  saveRpgSave(save);
  return { ok: true, refunded: invested };
}

/**
 * Previews a selective single-node refund (subtracting 1 rank).
 * If the node drops to rank 0, detects ALL direct & indirect owned descendants in cascade.
 */
export function previewNodeRefund(save, nodeId) {
  if (!save || !save.upgrades || !nodeId || nodeId === 'core_awakening') {
    return { ok: false, isCascade: false, affected: [], totalCoins: 0 };
  }
  const target = RPG_UPGRADE_NODES.find((n) => n.id === nodeId);
  if (!target) return { ok: false, isCascade: false, affected: [], totalCoins: 0 };

  const curRank = Math.min(target.maxRank, Math.max(0, Number(save.upgrades[target.id]) || 0));
  if (curRank <= 0) return { ok: false, isCascade: false, affected: [], totalCoins: 0 };

  const affected = [];

  if (curRank > 1) {
    // Still unlocked (> 0) after dropping 1 rank -> no cascade on descendants
    const coins = getUpgradeNodeCost(target, curRank - 1);
    affected.push({
      id: target.id,
      name: target.name,
      icon: target.icon,
      fromRank: curRank,
      toRank: curRank - 1,
      coins,
    });
  } else {
    // Dropping 1 -> 0: BFS all direct & indirect owned descendants that depend on this node
    const queue = [target.id];
    const visited = new Set([target.id]);
    const orderedIds = [target.id];

    while (queue.length > 0) {
      const parentId = queue.shift();
      for (const node of RPG_UPGRADE_NODES) {
        if (node.requires === parentId && !visited.has(node.id)) {
          visited.add(node.id);
          const rank = Math.min(node.maxRank, Math.max(0, Number(save.upgrades[node.id]) || 0));
          if (rank > 0) {
            orderedIds.push(node.id);
            queue.push(node.id);
          }
        }
      }
    }

    for (const id of orderedIds) {
      const node = RPG_UPGRADE_NODES.find((n) => n.id === id);
      if (!node) continue;
      const rank = Math.min(node.maxRank, Math.max(0, Number(save.upgrades[id]) || 0));
      if (rank <= 0) continue;
      let coins = 0;
      for (let r = 0; r < rank; r++) coins += getUpgradeNodeCost(node, r);
      affected.push({
        id: node.id,
        name: node.name,
        icon: node.icon,
        fromRank: rank,
        toRank: 0,
        coins,
      });
    }
  }

  let totalCoins = affected.reduce((acc, item) => acc + item.coins, 0);

  // Anti-duplication safeguard against total earned Skill Coins from cleared levels
  if (Array.isArray(save.clearedLevels) && save.clearedLevels.length > 0) {
    let earnedTotal = 0;
    for (const lvlNum of save.clearedLevels) {
      const def = getRpgLevelDef(lvlNum);
      if (def) earnedTotal += computeLevelRewards(def, true).skillCoins;
    }
    const currentCoins = Math.max(0, Math.floor(Number(save.skillCoins) || 0));
    const maxAllowedRefund = Math.max(0, earnedTotal - currentCoins);
    totalCoins = Math.min(totalCoins, maxAllowedRefund);
  }

  return {
    ok: affected.length > 0,
    isCascade: affected.length > 1,
    affected,
    totalCoins,
  };
}

export function refundSingleRpgNode(save, nodeId) {
  const preview = previewNodeRefund(save, nodeId);
  if (!preview.ok) return { ok: false, refunded: 0, affected: [] };

  for (const item of preview.affected) {
    if (item.toRank <= 0) {
      delete save.upgrades[item.id];
    } else {
      save.upgrades[item.id] = item.toRank;
    }
  }

  // Defensive cleanup of equipped spells if any slot points to an unowned spell
  if (Array.isArray(save.equippedSpells)) {
    const ownedSet = new Set(Array.isArray(save.ownedSpells) ? save.ownedSpells : []);
    save.equippedSpells = save.equippedSpells.map((id) => (id && ownedSet.has(id) ? id : null));
  }

  save.skillCoins = Math.max(0, Math.floor(Number(save.skillCoins) || 0)) + preview.totalCoins;
  saveRpgSave(save);
  return { ok: true, refunded: preview.totalCoins, affected: preview.affected };
}

/* ==========================================================================
   Dynamic Biome Shop (Gold) — 4 Equipment Slots: Weapon, Armor, Ring, Relic
   Relic Combo Scaling Tier (+1 every 2 Biomes; intermediate Biomes keep same
   Combo Charges with upgraded secondary stats & unique passives):
   B1: +1 | B2: +1+ | B3: +2 | B4: +2+ | B5: +3 | B6: +3+ | B7: +4 | B8: +4+ | B9: +5 | B10: +5+
   ========================================================================== */

export const RPG_EQUIPMENT_SLOTS = [
  { id: 'weapon', label: 'Arma', icon: '⚔️' },
  { id: 'armor', label: 'Armadura', icon: '🛡️' },
  { id: 'ring', label: 'Anillo', icon: '💍' },
  { id: 'relic', label: 'Reliquia', icon: '🏺' },
];

export const RPG_SHOP_ITEMS = [
  // Bioma 1: Campo (ZERO +HP on all items; only Weapons grant +ATK: B1 +1, B2 +2, B3 +3)
  {
    id: 'field_blade',
    name: 'Espada de Prado',
    slot: 'weapon',
    biomeIndex: 1,
    price: 45,
    icon: '🗡️',
    stats: { atk: 1 },
    summary: '+1 ATK',
  },
  {
    id: 'field_boots',
    name: 'Botas Ligeras de Campo',
    slot: 'armor',
    biomeIndex: 1,
    price: 55,
    icon: '🥾',
    stats: { cooldownDelta: -0.06 },
    summary: '-0.06 s Cooldown',
  },
  {
    id: 'field_ring',
    name: 'Anillo de Trébol',
    slot: 'ring',
    biomeIndex: 1,
    price: 50,
    icon: '💍',
    stats: { comboWindowDelta: 0.15 },
    summary: '+0.15 s Ventana Combo',
  },
  {
    id: 'field_relic',
    name: 'Reliquia del Viento Ligero',
    slot: 'relic',
    biomeIndex: 1,
    price: 75,
    icon: '🍃',
    stats: { comboCharges: 1, comboWindowDelta: 0.25, comboMicroPauseDelta: -0.04 },
    summary: '+1 Carga Combo · +0.25 s Ventana · Saltos más ágiles',
  },

  // Bioma 2: Desierto (Midgame ATK scaling + Intermediate Relic keeping +1 Combo with superior secondaries)
  {
    id: 'desert_khopesh',
    name: 'Khopesh de Arena',
    slot: 'weapon',
    biomeIndex: 2,
    price: 140,
    icon: '⚔️',
    stats: { atk: 2 },
    summary: '+2 ATK',
  },
  {
    id: 'desert_cuirass',
    name: 'Coraza de Duna',
    slot: 'armor',
    biomeIndex: 2,
    price: 160,
    icon: '🛡️',
    stats: { cooldownDelta: -0.08 },
    summary: '-0.08 s Cooldown',
  },
  {
    id: 'desert_ring',
    name: 'Anillo Solar',
    slot: 'ring',
    biomeIndex: 2,
    price: 150,
    icon: '☀️',
    stats: { comboWindowDelta: 0.25, cooldownDelta: -0.04, spellCooldownMult: -0.08 },
    summary: '+0.25 s Ventana · -0.04 s CD · -8 % CD Hechizos',
  },
  {
    id: 'desert_relic',
    name: 'Amuleto del Espejismo',
    slot: 'relic',
    biomeIndex: 2,
    price: 200,
    icon: '⏳',
    stats: {
      comboCharges: 1,
      comboWindowDelta: 0.4,
      cooldownDelta: -0.08,
      comboMicroPauseDelta: -0.04,
      comboFinishCdRefundSec: 0.15,
    },
    summary: '+1 Carga Combo · +0.40 s Ventana · -0.08 s CD · -0.15 s CD tras combo 2+',
  },

  // Bioma 3: Nieve / Tundra (Lategame Weapon +3 ATK + Tier-2 Combo Relic)
  {
    id: 'snow_greatsword',
    name: 'Mandoble de Avalancha',
    slot: 'weapon',
    biomeIndex: 3,
    price: 340,
    icon: '❄️',
    stats: { atk: 3, cooldownDelta: -0.05 },
    summary: '+3 ATK · -0.05 s Cooldown',
  },
  {
    id: 'snow_aegis',
    name: 'Escudo Glacial',
    slot: 'armor',
    biomeIndex: 3,
    price: 380,
    icon: '🧊',
    stats: { cooldownDelta: -0.06, iceImmune: true },
    summary: '-0.06 s CD · Inmune al resbalón de hielo',
  },
  {
    id: 'snow_ring',
    name: 'Sortija de Escarcha',
    slot: 'ring',
    biomeIndex: 3,
    price: 360,
    icon: '💎',
    stats: { cooldownDelta: -0.06, comboWindowDelta: 0.25, spellCooldownMult: -0.15 },
    summary: '-0.06 s CD · +0.25 s Ventana · -15 % CD Hechizos',
  },
  {
    id: 'snow_relic',
    name: 'Núcleo de Escarcha Eterna',
    slot: 'relic',
    biomeIndex: 3,
    price: 450,
    icon: '❄️',
    stats: {
      comboCharges: 2,
      comboWindowDelta: 0.3,
      comboMicroPauseDelta: -0.04,
      relicFrostCombo: true,
      comboFinishCdRefundSec: 0.25,
    },
    summary: '+2 Cargas Combo · +0.30 s Ventana · Golpes en combo escarchan · -0.25 s CD tras combo 2+',
  },

  // Bioma 4: Volcán y Forja Fundida (Weapon +6 ATK, Intermediate Relic keeping +2 Combo with magma pulse)
  {
    id: 'volcano_hammer',
    name: 'Martillo de Obsidiana',
    slot: 'weapon',
    biomeIndex: 4,
    price: 680,
    icon: '🔨',
    stats: { atk: 6, cooldownDelta: -0.06 },
    summary: '+6 ATK · -0.06 s Cooldown',
  },
  {
    id: 'volcano_plate',
    name: 'Coraza de Escoria',
    slot: 'armor',
    biomeIndex: 4,
    price: 720,
    icon: '🛡️',
    stats: { cooldownDelta: -0.1, magmaImmune: true },
    summary: '-0.10 s CD · Inmune a brasas de magma',
  },
  {
    id: 'volcano_ring',
    name: 'Anillo de Brasa',
    slot: 'ring',
    biomeIndex: 4,
    price: 700,
    icon: '🔥',
    stats: { comboWindowDelta: 0.35, spellCooldownMult: -0.18 },
    summary: '+0.35 s Ventana Combo · -18 % CD Hechizos',
  },
  {
    id: 'volcano_relic',
    name: 'Corazón de Magma Forjado',
    slot: 'relic',
    biomeIndex: 4,
    price: 860,
    icon: '🌋',
    stats: {
      comboCharges: 2,
      comboWindowDelta: 0.55,
      cooldownDelta: -0.12,
      comboMicroPauseDelta: -0.04,
      relicMagmaPulse: true,
    },
    summary: '+2 Cargas Combo · +0.55 s Ventana · -0.12 s CD · Pulso ígneo tras combo 3+',
  },

  // Bioma 5: Abismo Sumergido (Weapon +10 ATK, Tier-3 Combo Relic: +3 Combo Charges)
  {
    id: 'abyss_trident',
    name: 'Tridente del Abismo',
    slot: 'weapon',
    biomeIndex: 5,
    price: 1150,
    icon: '🔱',
    stats: { atk: 10, cooldownDelta: -0.08 },
    summary: '+10 ATK · -0.08 s Cooldown',
  },
  {
    id: 'abyss_mantle',
    name: 'Manto de Coral Negro',
    slot: 'armor',
    biomeIndex: 5,
    price: 1200,
    icon: '🪸',
    stats: { cooldownDelta: -0.12, comboWindowDelta: 0.25 },
    summary: '-0.12 s CD · +0.25 s Ventana Combo',
  },
  {
    id: 'abyss_ring',
    name: 'Sortija Bioluminiscente',
    slot: 'ring',
    biomeIndex: 5,
    price: 1180,
    icon: '💧',
    stats: { comboWindowDelta: 0.4, spellCooldownMult: -0.22 },
    summary: '+0.40 s Ventana Combo · -22 % CD Hechizos',
  },
  {
    id: 'abyss_relic',
    name: 'Corona de las Corrientes Abisales',
    slot: 'relic',
    biomeIndex: 5,
    price: 1450,
    icon: '🌊',
    stats: {
      comboCharges: 3,
      comboWindowDelta: 0.6,
      cooldownDelta: -0.14,
      comboMicroPauseDelta: -0.05,
    },
    summary: '+3 Cargas Combo · +0.60 s Ventana · -0.14 s CD · Saltos ultrarrápidos',
  },

  // Bioma 6: Ciudadela Mecánica (Weapon +15 ATK, Intermediate Relic keeping +3 Combo + 0.5s spell CDR on combo close)
  {
    id: 'clockwork_blade',
    name: 'Espada del Arquitecto',
    slot: 'weapon',
    biomeIndex: 6,
    price: 1750,
    icon: '⚙️',
    stats: { atk: 15, cooldownDelta: -0.1 },
    summary: '+15 ATK · -0.10 s Cooldown',
  },
  {
    id: 'clockwork_chassis',
    name: 'Armadura de Latón Crono',
    slot: 'armor',
    biomeIndex: 6,
    price: 1800,
    icon: '🛡️',
    stats: { cooldownDelta: -0.14, iceImmune: true, magmaImmune: true },
    summary: '-0.14 s CD · Inmune a hielo y magma',
  },
  {
    id: 'clockwork_ring',
    name: 'Engranaje de Precisión',
    slot: 'ring',
    biomeIndex: 6,
    price: 1780,
    icon: '⏱️',
    stats: { comboWindowDelta: 0.45, spellCooldownMult: -0.25 },
    summary: '+0.45 s Ventana Combo · -25 % CD Hechizos',
  },
  {
    id: 'clockwork_relic',
    name: 'Cronómetro Perpetuo del Arquitecto',
    slot: 'relic',
    biomeIndex: 6,
    price: 2200,
    icon: '⏳',
    stats: {
      comboCharges: 3,
      comboWindowDelta: 0.75,
      cooldownDelta: -0.18,
      comboMicroPauseDelta: -0.05,
      comboFinishSpellCdRefundSec: 0.5,
    },
    summary: '+3 Cargas Combo · +0.75 s Ventana · -0.18 s CD · -0.5 s CD Hechizos al cerrar combo',
  },
];

export function getRpgShopItem(id) {
  return RPG_SHOP_ITEMS.find((it) => it.id === id) || null;
}

export function getHighestUnlockedBiomeIndex(save) {
  const lvl = Number(save?.highestUnlockedLevel) || 1;
  let maxB = 1;
  for (const b of RPG_BIOME_LIST) {
    if (lvl >= b.unlockLevel && b.index > maxB) maxB = b.index;
  }
  return maxB;
}

export function buyRpgShopItem(save, itemId) {
  const item = getRpgShopItem(itemId);
  if (!item) return { ok: false, reason: 'Artículo no encontrado' };
  if (save.ownedItems.includes(item.id)) return { ok: false, reason: 'Ya adquirido' };
  if (item.biomeIndex > getHighestUnlockedBiomeIndex(save)) {
    return { ok: false, reason: `Desbloquea Bioma ${item.biomeIndex}` };
  }
  if (save.gold < item.price) return { ok: false, reason: 'Oro insuficiente' };

  save.gold -= item.price;
  save.ownedItems.push(item.id);
  // Auto-equip if slot is currently empty for immediate convenience
  if (!save.equipment[item.slot]) {
    save.equipment[item.slot] = item.id;
  }
  saveRpgSave(save);
  return { ok: true, item };
}

export function equipRpgItem(save, itemId) {
  const item = getRpgShopItem(itemId);
  if (!item || !save.ownedItems.includes(item.id)) return false;
  save.equipment[item.slot] = item.id;
  saveRpgSave(save);
  return true;
}

export function unequipRpgSlot(save, slotId) {
  if (!save.equipment || !(slotId in save.equipment)) return false;
  save.equipment[slotId] = null;
  saveRpgSave(save);
  return true;
}

/**
 * Computes final live player stats combining Base + Radial Upgrades + 4 Equipment Slots,
 * enforcing safe combat bounds (e.g. minimum cooldown 0.25s).
 */
export function computeRpgPlayerStats(save) {
  const out = {
    ...RPG_PLAYER_BASE,
    knockback: 1,
    orthoRange: 1,
    diagRange: 1,
    camelJump: false,
    iceImmune: false,
    magmaImmune: false,
    relicFrostCombo: false,
    relicMagmaPulse: false,
    comboFinishCdRefundSec: 0,
    comboFinishSpellCdRefundSec: 0,
    spellCooldownMult: 1,
    spellRefundsComboCharge: false,
    spellCastsReduceOtherCdSec: 0,
  };

  if (!save) return out;

  const applyBonus = (eff, mult = 1) => {
    if (!eff) return;
    if (eff.maxHp) out.maxHp += eff.maxHp * mult;
    if (eff.atk) out.atk += eff.atk * mult;
    if (eff.comboCharges) out.comboCharges += eff.comboCharges * mult;
    if (eff.cooldownDelta) out.cooldownSec += eff.cooldownDelta * mult;
    if (eff.comboWindowDelta) out.comboWindowSec += eff.comboWindowDelta * mult;
    if (eff.comboMicroPauseDelta) out.comboMicroPauseSec += eff.comboMicroPauseDelta * mult;
    if (eff.comboFinishCdRefundSec) out.comboFinishCdRefundSec += eff.comboFinishCdRefundSec * mult;
    if (eff.comboFinishSpellCdRefundSec) out.comboFinishSpellCdRefundSec += eff.comboFinishSpellCdRefundSec * mult;
    if (eff.spellCooldownMult) out.spellCooldownMult += eff.spellCooldownMult * mult;
    if (eff.spellCastsReduceOtherCdSec) out.spellCastsReduceOtherCdSec += eff.spellCastsReduceOtherCdSec * mult;
    if (eff.orthoRange) out.orthoRange = Math.max(out.orthoRange, eff.orthoRange);
    if (eff.diagRange) out.diagRange = Math.max(out.diagRange, eff.diagRange);
    if (eff.camelJump) out.camelJump = true;
    if (eff.iceImmune) out.iceImmune = true;
    if (eff.magmaImmune) out.magmaImmune = true;
    if (eff.relicFrostCombo) out.relicFrostCombo = true;
    if (eff.relicMagmaPulse) out.relicMagmaPulse = true;
    if (eff.spellRefundsComboCharge) out.spellRefundsComboCharge = true;
  };

  // 1. Radial Upgrade Tree bonuses (clamped to current node maxRank for save compatibility)
  for (const node of RPG_UPGRADE_NODES) {
    const rank = Math.min(node.maxRank, Math.max(0, Number(save.upgrades?.[node.id]) || 0));
    if (rank > 0) applyBonus(node.effect, rank);
  }

  // 2. Equipped Items (Weapon, Armor, Ring, Relic)
  for (const slot of RPG_EQUIPMENT_SLOTS) {
    const itemId = save.equipment?.[slot.id];
    if (!itemId) continue;
    const item = getRpgShopItem(itemId);
    if (item) applyBonus(item.stats, 1);
  }

  // Strict tactical caps: absolute max 2 HP, scalable ATK (up to 8 base tree + weapons), fixed 1 Knockback
  out.maxHp = Math.max(1, Math.min(2, Math.round(out.maxHp)));
  out.atk = Math.max(1, Math.min(30, Math.round(out.atk)));
  out.knockback = 1;
  out.comboCharges = Math.max(1, Math.min(9, Math.round(out.comboCharges)));
  out.cooldownSec = Number(Math.max(0.25, out.cooldownSec).toFixed(2));
  out.comboWindowSec = Number(Math.max(1.0, Math.min(3.6, out.comboWindowSec)).toFixed(2));
  out.comboMicroPauseSec = Number(Math.max(0.05, out.comboMicroPauseSec).toFixed(2));
  out.comboFinishCdRefundSec = Number(Math.max(0, Math.min(0.6, out.comboFinishCdRefundSec)).toFixed(2));
  out.comboFinishSpellCdRefundSec = Number(Math.max(0, Math.min(2.0, out.comboFinishSpellCdRefundSec)).toFixed(2));
  out.spellCooldownMult = Number(Math.max(0.45, Math.min(1, out.spellCooldownMult)).toFixed(2));

  return out;
}

/* ==========================================================================
   Arcane Forge — 12 Active Spells in 5 Grades (I–V) Unlocked by Biome Progress
   ========================================================================== */

export const RPG_SPELL_TIERS = [
  { grade: 1, roman: 'I', title: 'Grado I · Conjuros de Iniciado', subtitle: 'Disponible desde Bioma 1 · Campo' },
  { grade: 2, roman: 'II', title: 'Grado II · Artes Elementales', subtitle: 'Desbloqueado en Bioma 2 · Desierto' },
  { grade: 3, roman: 'III', title: 'Grado III · Maestría Superior', subtitle: 'Desbloqueado en Bioma 3 · Nieve / Tundra' },
  { grade: 4, roman: 'IV', title: 'Grado IV · Hechicería Elemental Avanzada', subtitle: 'Desbloqueado en Biomas 4 y 5 · Volcán y Abismo' },
  { grade: 5, roman: 'V', title: 'Grado V · Arcanos Trascendentes', subtitle: 'Desbloqueado en Bioma 6 · Ciudadela Mecánica' },
];

export const RPG_SPELLS = [
  // ---- GRADO I (Bioma 1 · Campo) ----
  {
    id: 'fireball',
    name: 'Bola de Fuego',
    shortName: 'Bola Fuego',
    icon: '🔥',
    grade: 1,
    unlockBiomeIndex: 1,
    coreCost: 1,
    cooldownSec: 8.0,
    atkMult: 1.0,
    targetMode: 'any_cell',
    color: '#f97316',
    castSummary: 'Objetivo: cualquier casilla · Área 3×3',
    desc: 'Apuntas a cualquier casilla del tablero y detona una explosión en área 3×3 que inflige 100 % de tu ATK a enemigos y casillas de Boss.',
  },
  {
    id: 'repulse_wave',
    name: 'Onda Repulsora',
    shortName: 'Onda Rep.',
    icon: '🌀',
    grade: 1,
    unlockBiomeIndex: 1,
    coreCost: 2,
    cooldownSec: 9.0,
    atkMult: 0.75,
    targetMode: 'self_3x3',
    color: '#38bdf8',
    castSummary: 'Objetivo: cualquier casilla del 3×3 · KB 1 + Stun 1 s (enemigos y Bosses)',
    desc: 'Actívala pulsando cualquier casilla del 3×3 a tu alrededor; inflige 75 % de tu ATK, aplica Knockback 1 a enemigos movibles y aturde 1 s a enemigos y Bosses.',
  },
  {
    id: 'crystal_aegis',
    name: 'Égida Cristalina',
    shortName: 'Égida',
    icon: '🛡️',
    grade: 1,
    unlockBiomeIndex: 1,
    coreCost: 2,
    cooldownSec: 12.0,
    atkMult: 1.0,
    targetMode: 'self',
    color: '#38bdf8',
    castSummary: 'Objetivo: tu propia casilla · Escudo 3 s + Contraataque 3×3 (100 % ATK)',
    desc: 'Te envuelve en un escudo cristalino durante 3 s que absorbe el próximo golpe recibido y estalla infligiendo 100 % de tu ATK a enemigos y Bosses en 3×3.',
  },

  // ---- GRADO II (Bioma 2 · Desierto) ----
  {
    id: 'dimensional_slash',
    name: 'Tajo Dimensional',
    shortName: 'Tajo Dim.',
    icon: '⚡',
    grade: 2,
    unlockBiomeIndex: 2,
    coreCost: 2,
    cooldownSec: 7.0,
    atkMult: 2.0,
    targetMode: 'line_dir',
    color: '#a855f7',
    castSummary: 'Objetivo: cualquier casilla en línea (8 dirs) · Corte hasta el borde',
    desc: 'Pulsa cualquier casilla en línea recta (ortogonal o diagonal) desde tu posición para proyectar un corte hasta el borde del tablero con 200 % de tu ATK.',
  },
  {
    id: 'frost_lance',
    name: 'Lanza de Escarcha',
    shortName: 'Lanza Esc.',
    icon: '❄️',
    grade: 2,
    unlockBiomeIndex: 2,
    coreCost: 2,
    cooldownSec: 6.5,
    atkMult: 1.5,
    targetMode: 'any_cell',
    color: '#0ea5e9',
    castSummary: 'Objetivo: cualquier casilla · Cruz ortogonal (+) · 150 % ATK + retraso',
    desc: 'Impacto de 150 % de tu ATK sobre cualquier casilla y 1 casilla ortogonal a cada lado (cruz + de hasta 5 casillas), retrasando el siguiente ataque de los objetivos.',
  },

  // ---- GRADO III (Bioma 3 · Nieve / Tundra) ----
  {
    id: 'ethereal_step',
    name: 'Paso Etéreo',
    shortName: 'Paso Etér.',
    icon: '✨',
    grade: 3,
    unlockBiomeIndex: 3,
    coreCost: 3,
    cooldownSec: 10.0,
    atkMult: 1.0,
    targetMode: 'free_range_3',
    color: '#22d3ee',
    castSummary: 'Objetivo: casilla libre o de Boss (hasta 3 casillas) · Teletransporte + 3×3',
    desc: 'Te teletransporta al instante hasta 3 casillas (incluso sobre casillas vulnerables de Boss) sin gastar combo ni CD de movimiento, infligiendo 100 % de tu ATK alrededor.',
  },
  {
    id: 'x_discharge',
    name: 'Descarga en X',
    shortName: 'Desc. X',
    icon: '✖️',
    grade: 3,
    unlockBiomeIndex: 3,
    coreCost: 3,
    cooldownSec: 9.0,
    atkMult: 1.5,
    targetMode: 'any_cell',
    color: '#c084fc',
    castSummary: 'Objetivo: cualquier casilla · Aspa diagonal X (5 casillas) · 150 % ATK',
    desc: 'Descarga un rayo voltaico en forma de aspa diagonal (X) sobre la casilla elegida y sus 4 diagonales adyacentes, infligiendo 150 % de tu ATK.',
  },
  {
    id: 'solar_judgment',
    name: 'Juicio Solar',
    shortName: 'Juicio Sol.',
    icon: '☀️',
    grade: 3,
    unlockBiomeIndex: 3,
    coreCost: 4,
    cooldownSec: 14.0,
    atkMult: 2.0,
    targetMode: 'any_cell',
    color: '#facc15',
    castSummary: 'Objetivo: cualquier casilla · Cruz amplia (+) de radio 3',
    desc: 'Descarga un haz sagrado en cruz amplia (+) que inflige 200 % de tu ATK en la zona (ideal para golpear varias casillas de un Boss a la vez).',
  },

  // ---- GRADO IV (Biomas 4 y 5 · Volcán y Abismo) ----
  {
    id: 'seismic_eruption',
    name: 'Erupción Sísmica',
    shortName: 'Erupción',
    icon: '🌋',
    grade: 4,
    unlockBiomeIndex: 4,
    coreCost: 3,
    cooldownSec: 11.0,
    atkMult: 1.5,
    outerAtkMult: 1.0,
    targetMode: 'any_cell',
    color: '#ea580c',
    castSummary: 'Objetivo: cualquier casilla · 3×3 + cruz extendida · Brasas 2 s',
    desc: 'Detona un área 3×3 con cruz extendida (150 % ATK en el centro y 100 % ATK alrededor), dejando brasas activas durante 2 s que queman a los enemigos.',
  },
  {
    id: 'leviathan_tide',
    name: 'Marea del Leviatán',
    shortName: 'Marea Lev.',
    icon: '🌊',
    grade: 4,
    unlockBiomeIndex: 5,
    coreCost: 4,
    cooldownSec: 12.0,
    atkMult: 1.6,
    targetMode: 'row_or_col',
    color: '#06b6d4',
    castSummary: 'Objetivo: cualquier fila (1×8) o columna (8×1) · 160 % ATK + KB 1',
    desc: 'Barre una fila o columna completa del tablero infligiendo 160 % de tu ATK y empujando 1 casilla a los enemigos movibles alcanzados.',
  },

  // ---- GRADO V (Bioma 6 · Ciudadela Mecánica) ----
  {
    id: 'temporal_paradox',
    name: 'Paradoja Temporal',
    shortName: 'Paradoja',
    icon: '⏳',
    grade: 5,
    unlockBiomeIndex: 6,
    coreCost: 5,
    cooldownSec: 16.0,
    atkMult: 1.25,
    targetMode: 'self_5x5',
    color: '#60a5fa',
    castSummary: 'Objetivo: cualquier casilla del 5×5 · Stun 1.5 s + Reinicio Combo',
    desc: 'Pulso crono 5×5 alrededor del jugador (125 % ATK) que aturde 1.5 s a todos los enemigos y Bosses en el área y reinicia al instante tus cargas de combo.',
  },
  {
    id: 'arcane_singularity',
    name: 'Singularidad Arcana',
    shortName: 'Singular.',
    icon: '🌌',
    grade: 5,
    unlockBiomeIndex: 6,
    coreCost: 6,
    cooldownSec: 18.0,
    atkMult: 2.4,
    targetMode: 'any_cell',
    color: '#a855f7',
    castSummary: 'Objetivo: cualquier casilla · Atrae 5×5 hacia el centro + Detona 3×3 (240 % ATK)',
    desc: 'Pozo gravitatorio que atrae 1 casilla hacia el centro a los enemigos movibles del perímetro 5×5 y detona el núcleo 3×3 infligiendo 240 % de tu ATK.',
  },
];

export function getRpgSpellDef(id) {
  return RPG_SPELLS.find((sp) => sp.id === id) || null;
}

export function computeEffectiveSpellStats(spellDef, playerStats) {
  if (!spellDef) return { damage: 1, atkPct: 100, cooldownSec: 1 };
  const totalAtk = Math.max(1, Number(playerStats?.atk) || RPG_PLAYER_BASE.atk);
  const mult = Number(spellDef.atkMult) || 1;
  const cdMult = Math.max(0.55, Math.min(1, Number(playerStats?.spellCooldownMult) || 1));
  return {
    damage: Math.max(1, Math.ceil(totalAtk * mult)),
    atkPct: Math.round(mult * 100),
    cooldownSec: Number(Math.max(1.5, spellDef.cooldownSec * cdMult).toFixed(1)),
  };
}

export function craftRpgSpell(save, spellId) {
  const spell = getRpgSpellDef(spellId);
  if (!spell) return { ok: false, reason: 'Hechizo no encontrado' };
  if (!Array.isArray(save.ownedSpells)) save.ownedSpells = [];
  if (!Array.isArray(save.equippedSpells)) save.equippedSpells = [null, null, null];
  if (save.ownedSpells.includes(spell.id)) return { ok: false, reason: 'Ya forjado' };
  const reqBiome = spell.unlockBiomeIndex || 1;
  if (reqBiome > getHighestUnlockedBiomeIndex(save)) {
    const bDef = RPG_BIOME_LIST.find((b) => b.index === reqBiome);
    return { ok: false, reason: `Requiere Bioma ${reqBiome}${bDef ? `: ${bDef.name}` : ''}` };
  }
  const cores = Number(save.manaCores) || 0;
  if (cores < spell.coreCost) return { ok: false, reason: `Faltan ${spell.coreCost - cores} 💎` };

  save.manaCores = cores - spell.coreCost;
  save.ownedSpells.push(spell.id);
  // Auto-equip into first empty active spell slot (0..2)
  const emptyIdx = save.equippedSpells.findIndex((s) => !s);
  if (emptyIdx !== -1) {
    save.equippedSpells[emptyIdx] = spell.id;
  }
  saveRpgSave(save);
  return { ok: true, spell };
}

export function equipRpgSpell(save, spellId, slotIndex = -1) {
  if (!Array.isArray(save.ownedSpells) || !save.ownedSpells.includes(spellId)) return false;
  if (!Array.isArray(save.equippedSpells)) save.equippedSpells = [null, null, null];

  // Remove from any previous slot so a spell isn't duplicated
  for (let i = 0; i < 3; i++) {
    if (save.equippedSpells[i] === spellId) save.equippedSpells[i] = null;
  }

  let targetIdx = slotIndex;
  if (targetIdx < 0 || targetIdx > 2) {
    targetIdx = save.equippedSpells.findIndex((s) => !s);
    if (targetIdx === -1) targetIdx = 0;
  }
  save.equippedSpells[targetIdx] = spellId;
  saveRpgSave(save);
  return true;
}

export function unequipRpgSpellSlot(save, slotIndex) {
  if (!Array.isArray(save.equippedSpells) || slotIndex < 0 || slotIndex > 2) return false;
  save.equippedSpells[slotIndex] = null;
  saveRpgSave(save);
  return true;
}

/* ==========================================================================
   Arcane Alchemy — Gold to Mana Core Transmutation (160 × 1.38^n, rounded to 5)
   ========================================================================== */

export function areAllRpgSpellsOwned(save) {
  const owned = new Set(Array.isArray(save?.ownedSpells) ? save.ownedSpells : []);
  return RPG_SPELLS.every((sp) => owned.has(sp.id));
}

export function getAlchemyCoreCost(save) {
  const count = Math.max(0, Math.floor(Number(save?.transmutedCores) || 0));
  const raw = 160 * Math.pow(1.38, count);
  return Math.round(raw / 5) * 5;
}

export function transmuteGoldToManaCore(save) {
  if (!save) return { ok: false, reason: 'Guardado inválido' };
  if (areAllRpgSpellsOwned(save)) {
    return { ok: false, reason: 'Todos los hechizos forjados' };
  }
  const cost = getAlchemyCoreCost(save);
  const curGold = Math.max(0, Math.floor(Number(save.gold) || 0));
  if (curGold < cost) {
    return { ok: false, reason: `Faltan ${cost - curGold} 🪙` };
  }
  save.gold = curGold - cost;
  save.manaCores = Math.max(0, Math.floor(Number(save.manaCores) || 0)) + 1;
  save.transmutedCores = Math.max(0, Math.floor(Number(save.transmutedCores) || 0)) + 1;
  saveRpgSave(save);
  return { ok: true, cost, transmutedCores: save.transmutedCores };
}

/**
 * Anti-Snowball Standard Enemy Scaling:
 * - Levels 1-30 (first 6 bosses): +100% base HP per boss cleared (plus Biome 3 +50% HP bonus).
 * - Levels 31+ (boss 7+): smoothed to +50% base HP per boss cleared (prevents 12x HP bloat).
 * - Attack cadence reduction strictly capped at 35% (min multiplier 0.65) so telegraphs stay readable.
 */
export function getEnemyScalingForLevel(levelNumber) {
  const lvl = Math.max(1, Number(levelNumber) || 1);
  const bossesCleared = Math.max(0, Math.floor((lvl - 1) / 5));
  let hpMultiplier;
  if (bossesCleared <= 5) {
    const biome3HpMult = lvl >= 21 && lvl <= 30 ? 1.5 : 1;
    hpMultiplier = (1 + bossesCleared) * biome3HpMult;
  } else {
    // Smooth +50% per boss cleared after level 30
    hpMultiplier = 7 + (bossesCleared - 6) * 0.5;
  }
  const cadenceMultiplier = Math.max(0.65, Math.pow(0.95, bossesCleared));
  return {
    bossesCleared,
    hpMultiplier: Number(hpMultiplier.toFixed(2)),
    cadenceMultiplier: Number(cadenceMultiplier.toFixed(3)),
  };
}

