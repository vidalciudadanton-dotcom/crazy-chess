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
 * Playable Phase 1 Test Arena encounters (data-driven, ready to be joined by
 * the 30-level Biome campaign in Phase 2).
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
    id: 'arena_heavy',
    name: 'Asalto Pesado',
    subtitle: 'Superpeón Escudado + Grifo Errante + Francotirador',
    playerStart: { r: 6, c: 4 },
    spawns: [
      { id: 'shield_superpawn', r: 2, c: 4 },
      { id: 'wandering_griffin', r: 0, c: 1 },
      { id: 'sniper_bishop', r: 0, c: 6 },
      { id: 'vanguard_pawn', r: 2, c: 2 },
    ],
  },
];

export function getRpgArenaPreset(id) {
  return RPG_ARENA_PRESETS.find((a) => a.id === id) || RPG_ARENA_PRESETS[0];
}
