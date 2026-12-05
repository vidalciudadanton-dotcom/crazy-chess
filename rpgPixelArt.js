/**
 * rpgPixelArt.js
 * Crisp 16x16 and 24x24 Pixel RPG Art SVG sprite library (SNES / GBA / Loop Hero style).
 * Strictly isolated to Modo RPG Chess UI (Inventory, Shop, Arcane Forge).
 */

export const BIOME_RARITY_PALETTES = {
  1: { name: 'Hierro', border: '#94a3b8', base: '#64748b', light: '#e2e8f0', shadow: '#334155', glow: 'rgba(148,163,184,0.35)' },
  2: { name: 'Oro', border: '#f59e0b', base: '#d97706', light: '#fef08a', shadow: '#78350f', glow: 'rgba(245,158,11,0.38)' },
  3: { name: 'Hielo', border: '#38bdf8', base: '#0284c7', light: '#e0f2fe', shadow: '#0c4a6e', glow: 'rgba(56,189,248,0.4)' },
  4: { name: 'Magma', border: '#f97316', base: '#ea580c', light: '#fed7aa', shadow: '#7c2d12', glow: 'rgba(249,115,22,0.42)' },
  5: { name: 'Coral', border: '#a855f7', base: '#7e22ce', light: '#5eead4', shadow: '#3b0764', glow: 'rgba(168,85,247,0.42)' },
  6: { name: 'Latón', border: '#eab308', base: '#ca8a04', light: '#60a5fa', shadow: '#422006', glow: 'rgba(59,130,246,0.45)' },
};

export function getBiomeRarityPalette(biomeIndex = 1) {
  return BIOME_RARITY_PALETTES[biomeIndex] || BIOME_RARITY_PALETTES[1];
}

function wrapSvg(viewSize, body, cls = '') {
  return `<svg class="px-svg ${cls}" viewBox="0 0 ${viewSize} ${viewSize}" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
}

export function pxGoldCoinSvg(cls = 'px-icon-sm') {
  return wrapSvg(16, `
    <rect x="5" y="2" width="6" height="12" fill="#18121e"/>
    <rect x="3" y="4" width="10" height="8" fill="#18121e"/>
    <rect x="4" y="3" width="8" height="10" fill="#18121e"/>
    <rect x="5" y="3" width="6" height="10" fill="#d97706"/>
    <rect x="4" y="4" width="8" height="8" fill="#f59e0b"/>
    <rect x="5" y="4" width="4" height="2" fill="#fef08a"/>
    <rect x="5" y="6" width="2" height="4" fill="#fef08a"/>
    <rect x="7" y="5" width="2" height="6" fill="#b45309"/>
    <rect x="9" y="10" width="2" height="2" fill="#92400e"/>
  `, cls);
}

export function pxManaCoreSvg(cls = 'px-icon-sm') {
  return wrapSvg(16, `
    <rect x="7" y="1" width="2" height="14" fill="#0f0a1a"/>
    <rect x="5" y="3" width="6" height="10" fill="#0f0a1a"/>
    <rect x="3" y="6" width="10" height="4" fill="#0f0a1a"/>
    <rect x="4" y="5" width="8" height="6" fill="#0f0a1a"/>
    <rect x="6" y="3" width="4" height="10" fill="#0284c7"/>
    <rect x="4" y="6" width="8" height="4" fill="#38bdf8"/>
    <rect x="5" y="5" width="6" height="6" fill="#0ea5e9"/>
    <rect x="6" y="4" width="2" height="4" fill="#e0f2fe"/>
    <rect x="5" y="6" width="2" height="2" fill="#ffffff"/>
    <rect x="8" y="8" width="3" height="3" fill="#0369a1"/>
  `, cls);
}

export function pxIronLockSvg(cls = 'px-icon-sm') {
  return wrapSvg(16, `
    <rect x="5" y="2" width="6" height="2" fill="#18121e"/>
    <rect x="4" y="3" width="2" height="5" fill="#18121e"/>
    <rect x="10" y="3" width="2" height="5" fill="#18121e"/>
    <rect x="5" y="3" width="6" height="1" fill="#94a3b8"/>
    <rect x="5" y="4" width="1" height="3" fill="#cbd5e1"/>
    <rect x="10" y="4" width="1" height="3" fill="#64748b"/>
    <rect x="2" y="7" width="12" height="8" fill="#18121e"/>
    <rect x="3" y="8" width="10" height="6" fill="#475569"/>
    <rect x="3" y="8" width="10" height="1" fill="#94a3b8"/>
    <rect x="7" y="10" width="2" height="3" fill="#0f172a"/>
    <rect x="3" y="13" width="10" height="1" fill="#1e293b"/>
  `, cls);
}

/**
 * 16x16 Pixel Equipment Sprite tinted by biome rarity palette.
 */
export function pxItemSpriteSvg(slot, biomeIndex = 1, cls = 'px-icon-md') {
  const p = getBiomeRarityPalette(biomeIndex);
  if (slot === 'weapon') {
    return wrapSvg(16, `
      <rect x="11" y="1" width="4" height="4" fill="#120d1a"/>
      <rect x="9" y="3" width="4" height="4" fill="#120d1a"/>
      <rect x="7" y="5" width="4" height="4" fill="#120d1a"/>
      <rect x="5" y="7" width="4" height="4" fill="#120d1a"/>
      <rect x="3" y="8" width="5" height="5" fill="#120d1a"/>
      <rect x="1" y="11" width="4" height="4" fill="#120d1a"/>
      <rect x="12" y="2" width="2" height="2" fill="${p.light}"/>
      <rect x="10" y="4" width="2" height="2" fill="${p.light}"/>
      <rect x="8" y="6" width="2" height="2" fill="${p.base}"/>
      <rect x="6" y="8" width="2" height="2" fill="${p.base}"/>
      <rect x="11" y="3" width="1" height="2" fill="${p.shadow}"/>
      <rect x="9" y="5" width="1" height="2" fill="${p.shadow}"/>
      <rect x="7" y="7" width="1" height="2" fill="${p.shadow}"/>
      <rect x="4" y="9" width="4" height="1" fill="#facc15"/>
      <rect x="6" y="10" width="2" height="2" fill="#b45309"/>
      <rect x="2" y="12" width="2" height="2" fill="#78350f"/>
    `, cls);
  }
  if (slot === 'armor') {
    return wrapSvg(16, `
      <rect x="3" y="2" width="10" height="12" fill="#120d1a"/>
      <rect x="2" y="3" width="12" height="6" fill="#120d1a"/>
      <rect x="4" y="13" width="8" height="2" fill="#120d1a"/>
      <rect x="3" y="4" width="10" height="5" fill="${p.base}"/>
      <rect x="4" y="3" width="8" height="10" fill="${p.base}"/>
      <rect x="4" y="4" width="3" height="6" fill="${p.light}"/>
      <rect x="9" y="5" width="3" height="7" fill="${p.shadow}"/>
      <rect x="6" y="3" width="4" height="2" fill="#120d1a"/>
      <rect x="7" y="6" width="2" height="5" fill="${p.border}"/>
      <rect x="5" y="8" width="6" height="1" fill="${p.light}"/>
    `, cls);
  }
  if (slot === 'ring') {
    return wrapSvg(16, `
      <rect x="5" y="2" width="6" height="4" fill="#120d1a"/>
      <rect x="3" y="5" width="10" height="8" fill="#120d1a"/>
      <rect x="5" y="12" width="6" height="2" fill="#120d1a"/>
      <rect x="6" y="3" width="4" height="3" fill="${p.light}"/>
      <rect x="7" y="3" width="2" height="2" fill="#ffffff"/>
      <rect x="4" y="6" width="8" height="6" fill="#eab308"/>
      <rect x="5" y="7" width="6" height="4" fill="#120d1a"/>
      <rect x="4" y="7" width="1" height="4" fill="#fef08a"/>
      <rect x="11" y="7" width="1" height="4" fill="#a16207"/>
      <rect x="5" y="12" width="6" height="1" fill="#ca8a04"/>
    `, cls);
  }
  // Relic (Amulet / Chronometer / Core)
  return wrapSvg(16, `
    <rect x="6" y="1" width="4" height="3" fill="#120d1a"/>
    <rect x="4" y="4" width="8" height="10" fill="#120d1a"/>
    <rect x="3" y="6" width="10" height="6" fill="#120d1a"/>
    <rect x="7" y="2" width="2" height="2" fill="#facc15"/>
    <rect x="5" y="5" width="6" height="8" fill="${p.base}"/>
    <rect x="4" y="7" width="8" height="4" fill="${p.base}"/>
    <rect x="6" y="6" width="4" height="6" fill="${p.light}"/>
    <rect x="7" y="7" width="2" height="3" fill="#ffffff"/>
    <rect x="9" y="9" width="2" height="3" fill="${p.shadow}"/>
  `, cls);
}

/**
 * 16x16 Pixel Spell Icon Sprite.
 */
export function pxSpellSpriteSvg(spellId, color = '#38bdf8', cls = 'px-icon-md') {
  const c = color || '#38bdf8';
  if (spellId === 'fireball' || spellId === 'seismic_eruption') {
    return wrapSvg(16, `
      <rect x="6" y="1" width="4" height="3" fill="#120d1a"/>
      <rect x="4" y="4" width="8" height="10" fill="#120d1a"/>
      <rect x="3" y="6" width="10" height="6" fill="#120d1a"/>
      <rect x="7" y="2" width="2" height="3" fill="#f97316"/>
      <rect x="5" y="5" width="6" height="8" fill="${c}"/>
      <rect x="4" y="7" width="8" height="4" fill="#fb923c"/>
      <rect x="6" y="7" width="4" height="4" fill="#fde047"/>
      <rect x="7" y="8" width="2" height="2" fill="#ffffff"/>
    `, cls);
  }
  if (spellId === 'crystal_aegis') {
    return wrapSvg(16, `
      <rect x="3" y="2" width="10" height="9" fill="#120d1a"/>
      <rect x="5" y="11" width="6" height="3" fill="#120d1a"/>
      <rect x="4" y="3" width="8" height="7" fill="#0284c7"/>
      <rect x="6" y="10" width="4" height="3" fill="#0284c7"/>
      <rect x="5" y="4" width="3" height="5" fill="#7dd3fc"/>
      <rect x="6" y="5" width="2" height="2" fill="#ffffff"/>
      <rect x="8" y="6" width="3" height="4" fill="#0369a1"/>
    `, cls);
  }
  if (spellId === 'frost_lance') {
    return wrapSvg(16, `
      <rect x="7" y="1" width="2" height="14" fill="#120d1a"/>
      <rect x="5" y="4" width="6" height="5" fill="#120d1a"/>
      <rect x="7" y="2" width="2" height="12" fill="#38bdf8"/>
      <rect x="6" y="5" width="4" height="3" fill="#bae6fd"/>
      <rect x="7" y="3" width="1" height="5" fill="#ffffff"/>
    `, cls);
  }
  if (spellId === 'dimensional_slash' || spellId === 'x_discharge') {
    return wrapSvg(16, `
      <rect x="2" y="2" width="4" height="4" fill="#120d1a"/>
      <rect x="10" y="2" width="4" height="4" fill="#120d1a"/>
      <rect x="6" y="6" width="4" height="4" fill="#120d1a"/>
      <rect x="2" y="10" width="4" height="4" fill="#120d1a"/>
      <rect x="10" y="10" width="4" height="4" fill="#120d1a"/>
      <rect x="3" y="3" width="2" height="2" fill="${c}"/>
      <rect x="11" y="3" width="2" height="2" fill="${c}"/>
      <rect x="7" y="7" width="2" height="2" fill="#ffffff"/>
      <rect x="3" y="11" width="2" height="2" fill="${c}"/>
      <rect x="11" y="11" width="2" height="2" fill="${c}"/>
      <rect x="5" y="5" width="6" height="6" fill="${c}" opacity="0.55"/>
    `, cls);
  }
  if (spellId === 'arcane_singularity' || spellId === 'temporal_paradox') {
    return wrapSvg(16, `
      <rect x="4" y="2" width="8" height="12" fill="#120d1a"/>
      <rect x="2" y="4" width="12" height="8" fill="#120d1a"/>
      <rect x="4" y="4" width="8" height="8" fill="${c}"/>
      <rect x="5" y="5" width="6" height="6" fill="#1e1b4b"/>
      <rect x="6" y="6" width="4" height="4" fill="#ffffff"/>
      <rect x="7" y="7" width="2" height="2" fill="#09090b"/>
    `, cls);
  }
  // Generic arcane rune orb (repulse_wave, ethereal_step, solar_judgment, leviathan_tide)
  return wrapSvg(16, `
    <rect x="5" y="2" width="6" height="12" fill="#120d1a"/>
    <rect x="2" y="5" width="12" height="6" fill="#120d1a"/>
    <rect x="4" y="4" width="8" height="8" fill="${c}"/>
    <rect x="5" y="5" width="3" height="3" fill="#ffffff"/>
    <rect x="8" y="8" width="3" height="3" fill="#1e293b" opacity="0.55"/>
  `, cls);
}

/**
 * 5x5 Mini Pixel Diagram showing the exact Area of Effect of each spell.
 */
export function pxSpellAoeDiagramSvg(spellId, color = '#38bdf8') {
  const c = color || '#38bdf8';
  // 5x5 grid cells: 0 = empty, 1 = soft/pull, 2 = main hit, 3 = center/player
  const grids = {
    fireball: [
      [0,0,0,0,0],
      [0,2,2,2,0],
      [0,2,3,2,0],
      [0,2,2,2,0],
      [0,0,0,0,0],
    ],
    repulse_wave: [
      [0,0,0,0,0],
      [0,2,2,2,0],
      [0,2,3,2,0],
      [0,2,2,2,0],
      [0,0,0,0,0],
    ],
    crystal_aegis: [
      [0,0,0,0,0],
      [0,1,1,1,0],
      [0,1,3,1,0],
      [0,1,1,1,0],
      [0,0,0,0,0],
    ],
    dimensional_slash: [
      [0,0,2,0,0],
      [0,0,2,0,0],
      [0,0,2,0,0],
      [0,0,2,0,0],
      [0,0,3,0,0],
    ],
    frost_lance: [
      [0,0,0,0,0],
      [0,0,2,0,0],
      [0,2,3,2,0],
      [0,0,2,0,0],
      [0,0,0,0,0],
    ],
    ethereal_step: [
      [0,0,0,0,0],
      [0,2,2,2,0],
      [0,2,3,2,0],
      [0,2,2,2,0],
      [0,0,0,0,0],
    ],
    x_discharge: [
      [0,0,0,0,0],
      [0,2,0,2,0],
      [0,0,3,0,0],
      [0,2,0,2,0],
      [0,0,0,0,0],
    ],
    solar_judgment: [
      [0,0,2,0,0],
      [0,0,2,0,0],
      [2,2,3,2,2],
      [0,0,2,0,0],
      [0,0,2,0,0],
    ],
    seismic_eruption: [
      [0,0,2,0,0],
      [0,2,2,2,0],
      [2,2,3,2,2],
      [0,2,2,2,0],
      [0,0,2,0,0],
    ],
    leviathan_tide: [
      [0,0,0,0,0],
      [0,0,0,0,0],
      [2,2,3,2,2],
      [0,0,0,0,0],
      [0,0,0,0,0],
    ],
    temporal_paradox: [
      [2,2,2,2,2],
      [2,2,2,2,2],
      [2,2,3,2,2],
      [2,2,2,2,2],
      [2,2,2,2,2],
    ],
    arcane_singularity: [
      [1,1,1,1,1],
      [1,2,2,2,1],
      [1,2,3,2,1],
      [1,2,2,2,1],
      [1,1,1,1,1],
    ],
  };

  const g = grids[spellId] || grids.fireball;
  const rects = [`<rect x="0" y="0" width="22" height="22" fill="#0f0b17"/>`];
  for (let r = 0; r < 5; r++) {
    for (let col = 0; col < 5; col++) {
      const val = g[r][col];
      const x = 1 + col * 4;
      const y = 1 + r * 4;
      const fill =
        val === 3 ? '#ffffff' : val === 2 ? c : val === 1 ? `${c}66` : '#251e34';
      rects.push(`<rect x="${x}" y="${y}" width="3" height="3" fill="${fill}"/>`);
    }
  }
  return wrapSvg(22, rects.join(''), 'px-aoe-mini');
}

/**
 * 24x24 Animated Hero Knight Sprite (2-frame idle controlled by CSS steps(2)).
 */
export function pxHeroKnightSvg(cls = 'px-hero-sprite') {
  return wrapSvg(24, `
    <g class="px-hero-body">
      <!-- Shadow -->
      <rect x="6" y="21" width="12" height="2" fill="rgba(0,0,0,0.55)"/>
      <!-- Crowned King-Knight Helm -->
      <rect x="8" y="2" width="2" height="3" fill="#facc15"/>
      <rect x="11" y="1" width="2" height="4" fill="#fef08a"/>
      <rect x="14" y="2" width="2" height="3" fill="#facc15"/>
      <rect x="7" y="5" width="10" height="7" fill="#120d1a"/>
      <rect x="8" y="6" width="8" height="5" fill="#e2e8f0"/>
      <rect x="8" y="6" width="3" height="4" fill="#ffffff"/>
      <rect x="9" y="8" width="6" height="2" fill="#0f172a"/>
      <rect x="10" y="8" width="1" height="1" fill="#38bdf8"/>
      <rect x="13" y="8" width="1" height="1" fill="#38bdf8"/>
      <!-- Armored Torso & Cape -->
      <rect x="6" y="12" width="12" height="7" fill="#120d1a"/>
      <rect x="7" y="13" width="10" height="5" fill="#94a3b8"/>
      <rect x="8" y="13" width="4" height="4" fill="#e2e8f0"/>
      <rect x="11" y="13" width="2" height="5" fill="#f59e0b"/>
      <!-- Sword & Shield -->
      <rect x="18" y="7" width="2" height="9" fill="#e2e8f0"/>
      <rect x="17" y="14" width="4" height="2" fill="#facc15"/>
      <rect x="3" y="12" width="4" height="6" fill="#0284c7"/>
      <rect x="4" y="13" width="2" height="4" fill="#7dd3fc"/>
      <!-- Boots -->
      <rect x="7" y="19" width="4" height="2" fill="#475569"/>
      <rect x="13" y="19" width="4" height="2" fill="#475569"/>
    </g>
  `, cls);
}

/**
 * 24x24 Animated Biome Merchant / Blacksmith Sprite (steps(3)).
 */
export function pxMerchantSvg() {
  return wrapSvg(24, `
    <g class="px-merchant-body">
      <rect x="5" y="21" width="14" height="2" fill="rgba(0,0,0,0.55)"/>
      <!-- Hood & Hat -->
      <rect x="6" y="2" width="12" height="5" fill="#120d1a"/>
      <rect x="7" y="3" width="10" height="3" fill="#b45309"/>
      <rect x="8" y="3" width="6" height="1" fill="#f59e0b"/>
      <!-- Face & Glowing Eyes -->
      <rect x="7" y="7" width="10" height="5" fill="#18121e"/>
      <rect x="9" y="9" width="2" height="2" fill="#fde047"/>
      <rect x="13" y="9" width="2" height="2" fill="#fde047"/>
      <!-- Apron & Tunic -->
      <rect x="5" y="12" width="14" height="9" fill="#120d1a"/>
      <rect x="6" y="13" width="12" height="7" fill="#7c2d12"/>
      <rect x="8" y="13" width="8" height="6" fill="#d97706"/>
      <rect x="10" y="14" width="4" height="2" fill="#fef08a"/>
      <!-- Hammer / Coin Pouch -->
      <rect x="19" y="10" width="3" height="4" fill="#94a3b8"/>
      <rect x="20" y="14" width="1" height="5" fill="#78350f"/>
    </g>
  `, 'px-merchant-sprite');
}

/**
 * 24x24 Animated Arcane Alembic / Cauldron with 4-step rising bubbles.
 */
export function pxAlembicSvg() {
  return wrapSvg(24, `
    <!-- Rising Pixel Bubbles (animated via CSS steps(4)) -->
    <g class="px-alembic-bubbles">
      <rect x="9" y="5" width="2" height="2" fill="#c084fc"/>
      <rect x="13" y="3" width="2" height="2" fill="#38bdf8"/>
      <rect x="11" y="7" width="2" height="2" fill="#e879f9"/>
    </g>
    <!-- Glowing Cauldron Rim & Brew -->
    <rect x="6" y="9" width="12" height="3" fill="#120d1a"/>
    <rect x="7" y="10" width="10" height="2" fill="#a855f7"/>
    <rect x="8" y="10" width="4" height="1" fill="#38bdf8"/>
    <!-- Iron Cauldron Body -->
    <rect x="4" y="12" width="16" height="8" fill="#120d1a"/>
    <rect x="6" y="20" width="12" height="2" fill="#120d1a"/>
    <rect x="5" y="13" width="14" height="6" fill="#334155"/>
    <rect x="6" y="13" width="4" height="4" fill="#64748b"/>
    <rect x="7" y="14" width="2" height="2" fill="#94a3b8"/>
    <rect x="10" y="15" width="4" height="3" fill="#c084fc"/>
    <rect x="11" y="16" width="2" height="1" fill="#ffffff"/>
    <!-- Feet -->
    <rect x="6" y="21" width="3" height="2" fill="#1e293b"/>
    <rect x="15" y="21" width="3" height="2" fill="#1e293b"/>
  `, 'px-alembic-sprite');
}

export const MERCHANT_QUOTES = {
  1: '«Hierro firme para tus primeros combates en la pradera.»',
  2: '«Oro de duna y filo solar. ¡Elige bien antes del Péndulo!»',
  3: '«El hielo congela a los incautos. Toma un buen escudo.»',
  4: '«Forjado en magma vivo. Solo los valientes aguantan este calor.»',
  5: '«Reliquias rescatadas de la fosa abisal. No dejes que la marea te arrastre.»',
  6: '«Precisión de relojería: cada décima de segundo cuenta ante Chronos.»',
};
