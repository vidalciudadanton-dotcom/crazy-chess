/**
 * rpgView.js
 * Real-time renderer and lifecycle controller for Modo RPG Chess.
 * - Reuses the app's square board sizing (--board-size), piece SVGs (pieces.js),
 *   proportional 800x800 SVG overlay, and soundEngine.js.
 * - Zero DOM thrashing: builds the 64 squares once and caches entity DOM nodes by UID,
 *   updating positions every frame with GPU-accelerated translate3d.
 * - Strict rAF lifecycle cleanup + visibilitychange clamp so exiting to menu or
 *   switching browser tabs never leaks loops or causes deltaTime jumps.
 */

import { createPieceSvgElement } from './pieces.js';
import {
  RPG_ARENA_PRESETS,
  RPG_BIOME_LIST,
  RPG_ENEMY_LIST,
  RPG_EQUIPMENT_SLOTS,
  RPG_LEVELS,
  RPG_SHOP_ITEMS,
  RPG_SPELLS,
  RPG_SPELL_TIERS,
  RPG_UPGRADE_NODES,
  areAllRpgSpellsOwned,
  buyRpgShopItem,
  buyRpgUpgrade,
  canBuyUpgradeNode,
  claimLevelVictory,
  computeEffectiveSpellStats,
  computeLevelRewards,
  computeRefundableSkillCoins,
  computeRpgPlayerStats,
  craftRpgSpell,
  equipRpgItem,
  equipRpgSpell,
  getAlchemyCoreCost,
  getHighestUnlockedBiomeIndex,
  getRpgBiomeDef,
  getRpgLevelDef,
  getRpgShopItem,
  getRpgSpellDef,
  getUpgradeNodeCost,
  loadRpgSave,
  previewNodeRefund,
  refundRpgUpgrades,
  refundSingleRpgNode,
  resetRpgSave,
  saveRpgSave,
  transmuteGoldToManaCore,
  unequipRpgSlot,
  unequipRpgSpellSlot,
} from './rpgData.js';
import { RpgEngine } from './rpgEngine.js';
import {
  MERCHANT_QUOTES,
  getBiomeRarityPalette,
  pxAlembicSvg,
  pxGoldCoinSvg,
  pxHeroKnightSvg,
  pxIronLockSvg,
  pxItemSpriteSvg,
  pxManaCoreSvg,
  pxMerchantSvg,
  pxSpellAoeDiagramSvg,
  pxSpellSpriteSvg,
} from './rpgPixelArt.js';
import { soundEngine } from './soundEngine.js';

const RPG_UI_THEME_KEY = 'crazychess.rpg.uiTheme';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function easeOutCubic(t) {
  const c = Math.max(0, Math.min(1, t));
  return 1 - (1 - c) ** 3;
}

export class RpgView {
  /**
   * @param {{
   *   boardContainer: HTMLElement,
   *   getPieceStyle?: () => string,
   *   onExitToMenu?: () => void,
   * }} options
   */
  constructor(options = {}) {
    this.boardContainer = options.boardContainer || null;
    this.getPieceStyle = typeof options.getPieceStyle === 'function' ? options.getPieceStyle : () => 'neo';
    this.onExitToMenu = typeof options.onExitToMenu === 'function' ? options.onExitToMenu : () => {};
    this.onOpenBattleView = typeof options.onOpenBattleView === 'function' ? options.onOpenBattleView : () => {};
    this.onOpenHubView = typeof options.onOpenHubView === 'function' ? options.onOpenHubView : () => {};

    this.save = loadRpgSave();
    this.uiTheme = this._loadUiTheme(); // 'pixel' | 'modern'
    this._alembicFlash = false;
    this.activeHubTab = 'world'; // 'world' | 'inventory' | 'upgrades' | 'shop' | 'spells'
    this.activeInventorySubTab = 'items'; // 'items' | 'spells'
    this.selectedUpgradeId = 'hp_1';
    this._confirmingRefund = false;
    this._confirmingNodeRefundId = null;
    this.treeZoom = 1.0;
    this.lastVictoryReward = null;
    this._rewardClaimedForRun = false;

    this.engine = null;
    this.rafId = null;
    this.lastFrameTime = 0;
    this.isRunning = false;

    this.boardEl = null;
    this.overlaySvg = null;
    this.entitiesLayer = null;
    this.entityNodes = new Map(); // uid -> { rootEl, hpBarEl, hpTextEl, stateTagEl }
    this.playerNode = null;
    this.activePieceStyle = this.getPieceStyle();

    // Active Spell Targeting & Dynamic Hover/Touch Preview State
    this.aimingSpellSlot = null; // 0 | 1 | 2 | null
    this.hoverSquare = null; // { r, c } | null
    this._touchAiming = false;
    this._spellBtnNodes = [];

    this._boundLoop = this._loop.bind(this);
    this._boundVisibility = this._onVisibilityChange.bind(this);
    this._boundPointerDown = this._onBoardPointerDown.bind(this);
    this._boundPointerMove = this._onBoardPointerMove.bind(this);
    this._boundPointerUp = this._onBoardPointerUp.bind(this);
    this._boundPointerLeave = this._onBoardPointerLeave.bind(this);
    this._boundKeyDown = this._onBattleKeyDown.bind(this);
    this._boundDocPointerDown = this._onDocumentPointerDown.bind(this);
  }

  /* ========================================================================
     RPG Hub Controller (World / Inventario / Upgrades / Shop + Save)
     ======================================================================== */

  openHub(tab = null) {
    this.stop();
    this.save = loadRpgSave();
    if (tab) this.activeHubTab = tab;
    this.onOpenHubView();
    this.renderHub();
  }

  setHubTab(tabId) {
    this.activeHubTab = tabId || 'world';
    this._confirmingRefund = false;
    this._confirmingNodeRefundId = null;
    this.renderHub();
  }

  resetProgress() {
    this.save = resetRpgSave();
    this.activeHubTab = 'world';
    this.renderHub();
  }

  _loadUiTheme() {
    try {
      const val = localStorage.getItem(RPG_UI_THEME_KEY);
      return val === 'modern' ? 'modern' : 'pixel';
    } catch {
      return 'pixel';
    }
  }

  toggleUiTheme() {
    this.uiTheme = this.uiTheme === 'pixel' ? 'modern' : 'pixel';
    try {
      localStorage.setItem(RPG_UI_THEME_KEY, this.uiTheme);
    } catch {
      // Ignore storage quota errors
    }
    soundEngine.playClick();
    this.renderHub();
  }

  _syncUiTheme() {
    const hubEl = document.getElementById('view-rpg-hub');
    const isPixel = this.uiTheme === 'pixel';
    if (hubEl) {
      hubEl.classList.toggle('rpg-pixel-ui', isPixel);
    }
    const btn = document.getElementById('btn-rpg-ui-theme');
    if (btn) {
      btn.textContent = isPixel ? '👾 UI: Pixel RPG' : '✨ UI: Moderna';
      if (!btn.dataset.wired) {
        btn.dataset.wired = '1';
        btn.addEventListener('click', () => this.toggleUiTheme());
      }
    }
  }

  renderHub() {
    this._syncUiTheme();
    const s = this.save;
    const goldEl = document.getElementById('rpg-hub-gold');
    const coinsEl = document.getElementById('rpg-hub-coins');
    const manaEl = document.getElementById('rpg-hub-mana');
    const progEl = document.getElementById('rpg-hub-progress');
    if (goldEl) goldEl.textContent = String(s.gold);
    if (coinsEl) coinsEl.textContent = String(s.skillCoins);
    if (manaEl) manaEl.textContent = String(s.manaCores || 0);
    if (progEl) progEl.textContent = `${s.clearedLevels.length}/${RPG_LEVELS.length} niveles`;

    // Sync 5 Hub tabs
    document.querySelectorAll('.rpg-hub-tab-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.tab === this.activeHubTab);
    });
    document.querySelectorAll('.rpg-hub-panel').forEach((panel) => {
      panel.classList.toggle('hidden', panel.dataset.tabPanel !== this.activeHubTab);
    });

    if (this.activeHubTab === 'world') {
      this._renderWorldTab();
    } else if (this.activeHubTab === 'inventory') {
      this._renderInventoryTab();
    } else if (this.activeHubTab === 'upgrades') {
      this._renderUpgradesTab();
    } else if (this.activeHubTab === 'shop') {
      this._renderShopTab();
    } else if (this.activeHubTab === 'spells') {
      this._renderSpellsTab();
    }
  }

  _renderInventoryTab() {
    const root = document.getElementById('rpg-inventory-root');
    if (!root) return;
    const s = this.save;
    const stats = computeRpgPlayerStats(s);
    const equippedSpellCount = (s.equippedSpells || []).filter(Boolean).length;

    root.className = 'rpg-inv-layout';
    root.innerHTML = '';

    // Sub-tab switcher: Objetos vs Hechizos (up to 3 equipped)
    const subTabs = document.createElement('div');
    subTabs.className = 'rpg-inv-subtabs';
    const itemsTabBtn = document.createElement('button');
    itemsTabBtn.type = 'button';
    itemsTabBtn.className = `rpg-subtab-btn ${this.activeInventorySubTab === 'items' ? 'is-active' : ''}`;
    itemsTabBtn.textContent = '🎒 Objetos';
    itemsTabBtn.addEventListener('click', () => {
      soundEngine.playClick();
      this.activeInventorySubTab = 'items';
      this._renderInventoryTab();
    });

    const spellsTabBtn = document.createElement('button');
    spellsTabBtn.type = 'button';
    spellsTabBtn.className = `rpg-subtab-btn ${this.activeInventorySubTab === 'spells' ? 'is-active' : ''}`;
    spellsTabBtn.textContent = `🔮 Hechizos (${equippedSpellCount}/3)`;
    spellsTabBtn.addEventListener('click', () => {
      soundEngine.playClick();
      this.activeInventorySubTab = 'spells';
      this._renderInventoryTab();
    });
    subTabs.append(itemsTabBtn, spellsTabBtn);
    root.appendChild(subTabs);

    if (this.activeInventorySubTab === 'spells') {
      this._renderInventorySpellsSection(root, s, stats);
      return;
    }

    const baseRangeLabel =
      stats.orthoRange >= 3
        ? '3× Recta · 2× Diag.'
        : stats.orthoRange >= 2 && stats.diagRange >= 2
          ? '2× Recta y Diag.'
          : stats.orthoRange >= 2
            ? '2× Recta + 1× Diag.'
            : '1× (8 dirs)';
    const rangeLabel = stats.camelJump ? `${baseRangeLabel} + 🐪` : baseRangeLabel;
    const spellCdPct = Math.round((1 - stats.spellCooldownMult) * 100);

    // 1. Live Hero Stats Summary Card
    const statsCard = document.createElement('div');
    statsCard.className = 'rpg-hud-card';
    statsCard.innerHTML =
      `<span class="field-label">Estadísticas Finales en Combate (Base + Árbol + Equipo)</span>` +
      `<div class="rpg-live-stats-grid">` +
      `<div class="rpg-stat-pill"><span>❤️ HP</span><strong>${stats.maxHp}</strong></div>` +
      `<div class="rpg-stat-pill"><span>⚔️ ATK</span><strong>${stats.atk}</strong></div>` +
      `<div class="rpg-stat-pill"><span>⏱ Cooldown</span><strong>${stats.cooldownSec.toFixed(2)}s</strong></div>` +
      `<div class="rpg-stat-pill"><span>⛓️ Combo</span><strong>${stats.comboCharges} (${stats.comboWindowSec.toFixed(1)}s)</strong></div>` +
      `<div class="rpg-stat-pill"><span>💨 Knockback</span><strong>1 (fijo)</strong></div>` +
      `<div class="rpg-stat-pill"><span>🧭 Alcance</span><strong>${rangeLabel}</strong></div>` +
      `<div class="rpg-stat-pill"><span>🔮 CD Hechizos</span><strong>-${spellCdPct}%</strong></div>` +
      `<div class="rpg-stat-pill"><span>🧊 Anti-Hielo</span><strong>${stats.iceImmune ? 'SÍ' : 'No'}</strong></div>` +
      `</div>`;
    root.appendChild(statsCard);

    // 2. 4 Equipped Slots (Pixel RPG Hero Paper-Doll Sheet when Pixel UI is active)
    const isPixel = this.uiTheme === 'pixel';
    const slotsCard = document.createElement('div');
    slotsCard.className = `rpg-hud-card ${isPixel ? 'px-hero-sheet-card' : ''}`;
    const slotsHead = document.createElement('span');
    slotsHead.className = 'field-label';
    slotsHead.textContent = isPixel ? 'Ficha de Héroe · Equipo Activo' : 'Ranuras Equipadas';
    slotsCard.appendChild(slotsHead);

    const buildSlotCard = (slot) => {
      const itemId = s.equipment?.[slot.id];
      const item = itemId ? getRpgShopItem(itemId) : null;
      const pal = getBiomeRarityPalette(item?.biomeIndex || 1);
      const box = document.createElement('div');
      box.className = `rpg-slot-card ${item ? 'is-filled' : 'is-empty'} ${isPixel ? 'px-slot-riveted' : ''}`;
      if (isPixel && item) {
        box.style.setProperty('--px-rarity-border', pal.border);
        box.style.setProperty('--px-rarity-glow', pal.glow);
      }
      const iconHtml = isPixel
        ? item
          ? pxItemSpriteSvg(slot.id, item.biomeIndex, 'px-icon-lg')
          : `<span class="px-slot-placeholder">${slot.icon}</span>`
        : item
          ? item.icon
          : '';
      box.innerHTML =
        `<div class="rpg-slot-top"><span>${slot.icon} ${slot.label}</span>${isPixel && item ? `<span class="px-rarity-tag">B${item.biomeIndex}</span>` : ''}</div>` +
        (item
          ? `<div class="px-slot-body">${iconHtml}<div class="px-slot-meta"><strong>${isPixel ? item.name : `${item.icon} ${item.name}`}</strong><span class="rpg-item-stat">${item.summary}</span></div></div>`
          : `<div class="px-slot-body">${isPixel ? iconHtml : ''}<div class="px-slot-meta"><strong>Vacío</strong><span class="rpg-item-stat">Compra equipo en Shop</span></div></div>`);
      if (item) {
        const unBtn = document.createElement('button');
        unBtn.type = 'button';
        unBtn.className = 'btn btn-ghost btn-sm';
        unBtn.textContent = 'Quitar';
        unBtn.addEventListener('click', () => {
          soundEngine.playClick();
          unequipRpgSlot(s, slot.id);
          this.renderHub();
        });
        box.appendChild(unBtn);
      }
      return box;
    };

    if (isPixel) {
      const sheet = document.createElement('div');
      sheet.className = 'px-paperdoll-grid';

      const leftCol = document.createElement('div');
      leftCol.className = 'px-paperdoll-col';
      leftCol.append(buildSlotCard(RPG_EQUIPMENT_SLOTS[0]), buildSlotCard(RPG_EQUIPMENT_SLOTS[1]));

      const centerStage = document.createElement('div');
      centerStage.className = 'px-paperdoll-center';
      centerStage.innerHTML =
        `<div class="px-hero-pedestal">${pxHeroKnightSvg()}</div>` +
        `<strong class="px-hero-title">HÉROE REAL</strong>` +
        `<span class="px-hero-sub">HP ${stats.maxHp} · ATK ${stats.atk} · CMB ×${stats.comboCharges}</span>`;

      const rightCol = document.createElement('div');
      rightCol.className = 'px-paperdoll-col';
      rightCol.append(buildSlotCard(RPG_EQUIPMENT_SLOTS[2]), buildSlotCard(RPG_EQUIPMENT_SLOTS[3]));

      sheet.append(leftCol, centerStage, rightCol);
      slotsCard.appendChild(sheet);
    } else {
      const slotsGrid = document.createElement('div');
      slotsGrid.className = 'rpg-slots-grid';
      for (const slot of RPG_EQUIPMENT_SLOTS) {
        slotsGrid.appendChild(buildSlotCard(slot));
      }
      slotsCard.appendChild(slotsGrid);
    }
    root.appendChild(slotsCard);

    // 3. Owned Items Backpack
    const bagCard = document.createElement('div');
    bagCard.className = 'rpg-hud-card';
    const bagHead = document.createElement('span');
    bagHead.className = 'field-label';
    bagHead.textContent = `Mochila (${s.ownedItems.length} objetos adquiridos)`;
    bagCard.appendChild(bagHead);

    if (s.ownedItems.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'rpg-tip-text';
      empty.textContent = 'Aún no tienes objetos. Supera niveles en World para ganar Oro y visita la Shop.';
      bagCard.appendChild(empty);
    } else {
      const bagGrid = document.createElement('div');
      bagGrid.className = 'rpg-items-grid';
      for (const id of s.ownedItems) {
        const item = getRpgShopItem(id);
        if (!item) continue;
        const isEq = s.equipment?.[item.slot] === item.id;
        const slotMeta = RPG_EQUIPMENT_SLOTS.find((sl) => sl.id === item.slot);
        const pal = getBiomeRarityPalette(item.biomeIndex);
        const card = document.createElement('div');
        card.className = `rpg-item-card ${isEq ? 'is-equipped' : ''} ${isPixel ? 'px-slot-riveted' : ''}`;
        if (isPixel) {
          card.style.setProperty('--px-rarity-border', pal.border);
          card.style.setProperty('--px-rarity-glow', pal.glow);
        }
        card.innerHTML =
          `<div class="rpg-item-head"><span class="rpg-item-slot-tag">${slotMeta?.icon || ''} ${slotMeta?.label || item.slot}</span><span class="rpg-biome-badge">Bioma ${item.biomeIndex}</span></div>` +
          `<div class="px-card-title-row">${isPixel ? pxItemSpriteSvg(item.slot, item.biomeIndex, 'px-icon-md') : ''}<strong>${isPixel ? item.name : `${item.icon} ${item.name}`}</strong></div>` +
          `<span class="rpg-item-stat">${item.summary}</span>`;
        const actBtn = document.createElement('button');
        actBtn.type = 'button';
        actBtn.className = `btn btn-sm ${isEq ? 'btn-ghost' : 'btn-secondary'}`;
        actBtn.textContent = isEq ? '✓ EQUIPADO' : 'Equipar';
        actBtn.disabled = isEq;
        actBtn.addEventListener('click', () => {
          soundEngine.playClick();
          equipRpgItem(s, item.id);
          this.renderHub();
        });
        card.appendChild(actBtn);
        bagGrid.appendChild(card);
      }
      bagCard.appendChild(bagGrid);
    }
    root.appendChild(bagCard);
  }

  _renderInventorySpellsSection(root, s, stats) {
    const isPixel = this.uiTheme === 'pixel';
    // 1. 3 Active Spell Slots (Open Grimoire in Pixel UI)
    const slotsCard = document.createElement('div');
    slotsCard.className = `rpg-hud-card ${isPixel ? 'px-grimoire-card' : ''}`;
    const slotsHead = document.createElement('span');
    slotsHead.className = 'field-label';
    slotsHead.textContent = isPixel
      ? '📖 Grimorio Activo · 3 Runas de Combate ([1] [2] [3])'
      : 'Ranuras Activas de Combate (Atajos 1, 2 y 3)';
    slotsCard.appendChild(slotsHead);

    const slotsGrid = document.createElement('div');
    slotsGrid.className = 'rpg-spell-slots-grid';
    for (let idx = 0; idx < 3; idx++) {
      const spellId = s.equippedSpells?.[idx] || null;
      const spell = spellId ? getRpgSpellDef(spellId) : null;
      const eff = spell ? computeEffectiveSpellStats(spell, stats) : null;
      const box = document.createElement('div');
      box.className = `rpg-slot-card ${spell ? 'is-filled' : 'is-empty'} ${isPixel ? 'px-rune-slot' : ''}`;
      if (isPixel && spell) {
        box.style.setProperty('--spell-accent', spell.color);
      }
      box.innerHTML =
        `<div class="rpg-slot-top"><span>Ranura ${idx + 1}</span><span class="rpg-key-chip">${idx + 1}</span></div>` +
        (spell
          ? `<div class="px-card-title-row">${isPixel ? pxSpellSpriteSvg(spell.id, spell.color, 'px-icon-md') : ''}<strong>${isPixel ? spell.name : `${spell.icon} ${spell.name}`}</strong>${isPixel ? pxSpellAoeDiagramSvg(spell.id, spell.color) : ''}</div>` +
            `<span class="rpg-item-stat">💥 Daño: <strong>${eff.damage} (${eff.atkPct}% ATK)</strong> · ⏱ CD: <strong>${eff.cooldownSec.toFixed(1)}s</strong></span>` +
            `<span class="rpg-item-stat">${spell.castSummary}</span>`
          : `<strong>Vacía</strong><span class="rpg-item-stat">Equipa un pergamino forjado abajo</span>`);
      if (spell) {
        const unBtn = document.createElement('button');
        unBtn.type = 'button';
        unBtn.className = 'btn btn-ghost btn-sm';
        unBtn.textContent = 'Quitar';
        unBtn.addEventListener('click', () => {
          soundEngine.playClick();
          unequipRpgSpellSlot(s, idx);
          this.renderHub();
        });
        box.appendChild(unBtn);
      }
      slotsGrid.appendChild(box);
    }
    slotsCard.appendChild(slotsGrid);
    root.appendChild(slotsCard);

    // 2. Crafted Spells Library
    const owned = s.ownedSpells || [];
    const libCard = document.createElement('div');
    libCard.className = 'rpg-hud-card';
    const libHead = document.createElement('span');
    libHead.className = 'field-label';
    libHead.textContent = `Pergaminos Forjados (${owned.length}/${RPG_SPELLS.length})`;
    libCard.appendChild(libHead);

    if (owned.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'rpg-tip-text';
      empty.textContent = 'Aún no has forjado ningún hechizo. Derrota Sub-Bosses (+1 💎) y Bosses (+3 💎) y visita la pestaña Hechizos.';
      libCard.appendChild(empty);
      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = 'btn btn-secondary btn-sm';
      goBtn.textContent = '🔮 Ir a la Forja Arcana';
      goBtn.addEventListener('click', () => {
        soundEngine.playClick();
        this.setHubTab('spells');
      });
      libCard.appendChild(goBtn);
    } else {
      const grid = document.createElement('div');
      grid.className = 'rpg-spells-grid';
      for (const id of owned) {
        const spell = getRpgSpellDef(id);
        if (!spell) continue;
        const eff = computeEffectiveSpellStats(spell, stats);
        const eqIdx = (s.equippedSpells || []).indexOf(spell.id);
        const card = document.createElement('div');
        card.className = `rpg-item-card ${eqIdx !== -1 ? 'is-equipped' : ''} ${isPixel ? 'px-scroll-card' : ''}`;
        if (isPixel) card.style.setProperty('--spell-accent', spell.color);
        card.innerHTML =
          `<div class="rpg-item-head"><span class="rpg-item-slot-tag">${isPixel ? pxSpellSpriteSvg(spell.id, spell.color, 'px-icon-sm') : spell.icon} ${spell.name}</span><span class="rpg-biome-badge">${eqIdx !== -1 ? `Ranura ${eqIdx + 1}` : 'En grimorio'}</span></div>` +
          `<div class="px-scroll-body"><div class="px-scroll-info"><span class="rpg-item-stat">💥 Daño: <strong>${eff.damage} (${eff.atkPct}% ATK)</strong> · ⏱ CD: <strong>${eff.cooldownSec.toFixed(1)}s</strong></span><span class="rpg-item-stat">${spell.desc}</span></div>${isPixel ? pxSpellAoeDiagramSvg(spell.id, spell.color) : ''}</div>`;

        const btnRow = document.createElement('div');
        btnRow.className = 'rpg-spell-assign-row';
        for (let slotIdx = 0; slotIdx < 3; slotIdx++) {
          const isHere = eqIdx === slotIdx;
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `btn btn-sm ${isHere ? 'btn-crazy' : 'btn-secondary'}`;
          b.textContent = isHere ? `✓ R${slotIdx + 1}` : `Ranura ${slotIdx + 1}`;
          b.disabled = isHere;
          b.addEventListener('click', () => {
            soundEngine.playClick();
            equipRpgSpell(s, spell.id, slotIdx);
            this.renderHub();
          });
          btnRow.appendChild(b);
        }
        card.appendChild(btnRow);
        grid.appendChild(card);
      }
      libCard.appendChild(grid);
    }
    root.appendChild(libCard);
  }

  _renderSpellsTab() {
    const root = document.getElementById('rpg-spells-root');
    if (!root) return;
    const s = this.save;
    const stats = computeRpgPlayerStats(s);
    const cores = Number(s.manaCores) || 0;
    const isPixel = this.uiTheme === 'pixel';

    root.className = 'rpg-shop-layout';
    root.innerHTML = '';

    const intro = document.createElement('div');
    intro.className = 'rpg-hud-card';
    intro.innerHTML =
      `<div class="rpg-world-levels-head">` +
      `<span class="field-label">🔮 Forja Arcana · Hechizos Activos</span>` +
      `<span class="rpg-currency-pill is-mana">${isPixel ? pxManaCoreSvg('px-icon-sm') : '💎'} ${cores} Cores de Maná</span>` +
      `</div>` +
      `<p class="rpg-tip-text">Derrota por primera vez a cada <strong>Sub-Boss (+1 💎)</strong> y <strong>Boss de Bioma (+3 💎)</strong> para obtener Cores de Maná. Equipa hasta <strong>3 hechizos</strong> en Inventario → Hechizos. Su daño escala directamente con tu <strong>ATK total (${stats.atk})</strong> y su cooldown con tus mejoras mágicas.</p>`;
    root.appendChild(intro);

    // Alambique Arcano — Animated Pixel Cauldron + Gold to Mana Core Transmutation
    const allCrafted = areAllRpgSpellsOwned(s);
    const alchCost = getAlchemyCoreCost(s);
    const transmuted = Math.max(0, Math.floor(Number(s.transmutedCores) || 0));
    const canTransmute = !allCrafted && (Number(s.gold) || 0) >= alchCost;

    const alchemyCard = document.createElement('div');
    alchemyCard.className = `rpg-hud-card rpg-alchemy-card ${this._alembicFlash ? 'is-transmuting' : ''}`;
    this._alembicFlash = false;
    alchemyCard.innerHTML =
      `<div class="rpg-world-levels-head">` +
      `<span class="field-label">⚗️ Alambique Arcano · Alquimia de Oro</span>` +
      `<span class="rpg-biome-badge">Transmutados: ${transmuted} 💎</span>` +
      `</div>` +
      `<div class="rpg-alchemy-row">` +
      (isPixel ? `<div class="px-alembic-stage">${pxAlembicSvg()}</div>` : '') +
      `<p class="rpg-tip-text">Convierte tu <strong>Oro sobrante</strong> en <strong>+1 Core de Maná</strong> al instante. El coste escala progresivamente (×1.38) tras cada transmutación.</p>` +
      `</div>`;

    const alchBtn = document.createElement('button');
    alchBtn.type = 'button';
    alchBtn.className = `btn btn-sm ${allCrafted ? 'btn-ghost' : canTransmute ? 'btn-crazy' : 'btn-secondary'}`;
    alchBtn.disabled = !canTransmute;
    alchBtn.innerHTML = allCrafted
      ? '✓ Todos los hechizos forjados'
      : canTransmute
        ? `⚗️ Transmutar +1 ${isPixel ? pxManaCoreSvg('px-icon-xs') : '💎'} (${isPixel ? pxGoldCoinSvg('px-icon-xs') : '🪙'} ${alchCost})`
        : `Falta Oro (${alchCost} · Tienes ${s.gold})`;
    alchBtn.addEventListener('click', () => {
      const res = transmuteGoldToManaCore(s);
      if (res.ok) {
        this._alembicFlash = true;
        soundEngine.playRpgVictory();
        this.renderHub();
      }
    });
    alchemyCard.querySelector('.rpg-alchemy-row')?.appendChild(alchBtn);
    root.appendChild(alchemyCard);

    const maxBiome = getHighestUnlockedBiomeIndex(s);

    // 5 Grouped Grade Sections (Grado I – Grado V) with Biome Unlock Locks & Mini Pixel AoE Diagrams
    for (const tier of RPG_SPELL_TIERS) {
      const tierSpells = RPG_SPELLS.filter((sp) => sp.grade === tier.grade);
      if (tierSpells.length === 0) continue;

      const section = document.createElement('div');
      section.className = 'rpg-hud-card rpg-spell-tier-section';

      const tierUnlockedCount = tierSpells.filter((sp) => (sp.unlockBiomeIndex || 1) <= maxBiome).length;
      const head = document.createElement('div');
      head.className = 'rpg-world-levels-head';
      head.innerHTML =
        `<span class="field-label"><span class="rpg-spell-tier-badge">Grado ${tier.roman}</span> ${tier.title}</span>` +
        `<span class="rpg-biome-badge">${tierUnlockedCount > 0 ? tier.subtitle : `${isPixel ? pxIronLockSvg('px-icon-xs') : '🔒'} ${tier.subtitle}`}</span>`;
      section.appendChild(head);

      const grid = document.createElement('div');
      grid.className = 'rpg-spells-grid';

      for (const spell of tierSpells) {
        const owned = (s.ownedSpells || []).includes(spell.id);
        const reqBiome = spell.unlockBiomeIndex || 1;
        const biomeUnlocked = reqBiome <= maxBiome;
        const reqBiomeDef = RPG_BIOME_LIST.find((b) => b.index === reqBiome);
        const canAfford = cores >= spell.coreCost;
        const eff = computeEffectiveSpellStats(spell, stats);

        const card = document.createElement('div');
        card.className = `rpg-item-card rpg-spell-card ${owned ? 'is-equipped' : ''} ${!biomeUnlocked && !owned ? 'is-spell-locked' : ''} ${isPixel ? 'px-scroll-card' : ''}`;
        card.style.setProperty('--spell-accent', spell.color);

        const titleIcon =
          !biomeUnlocked && !owned
            ? isPixel
              ? pxIronLockSvg('px-icon-sm')
              : '🔒 '
            : isPixel
              ? pxSpellSpriteSvg(spell.id, spell.color, 'px-icon-sm')
              : `${spell.icon} `;

        card.innerHTML =
          `<div class="rpg-item-head">` +
          `<span class="rpg-item-slot-tag">${titleIcon} ${spell.name}</span>` +
          `<span class="rpg-mana-cost">${isPixel ? pxManaCoreSvg('px-icon-xs') : '💎'} ${spell.coreCost}</span>` +
          `</div>` +
          `<div class="px-scroll-body">` +
          `<div class="px-scroll-info">` +
          `<div class="rpg-spell-metrics">` +
          `<span>💥 <strong>${eff.damage}</strong> (${eff.atkPct}% ATK)</span>` +
          `<span>⏱ <strong>${eff.cooldownSec.toFixed(1)}s</strong></span>` +
          `</div>` +
          `<span class="rpg-spell-cast-tag">${spell.castSummary}</span>` +
          `<span class="rpg-item-stat">${spell.desc}</span>` +
          `</div>` +
          (isPixel ? pxSpellAoeDiagramSvg(spell.id, spell.color) : '') +
          `</div>`;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `btn btn-sm ${owned ? 'btn-ghost' : biomeUnlocked && canAfford ? 'btn-crazy' : 'btn-secondary'}`;
        if (owned) {
          btn.textContent = '✓ Forjado · Equipar';
          btn.addEventListener('click', () => {
            soundEngine.playClick();
            this.activeInventorySubTab = 'spells';
            this.setHubTab('inventory');
          });
        } else if (!biomeUnlocked) {
          btn.innerHTML = `${isPixel ? pxIronLockSvg('px-icon-xs') : '🔒'} Requiere Bioma ${reqBiome}: ${reqBiomeDef?.name || ''}`;
          btn.disabled = true;
        } else {
          btn.innerHTML = canAfford
            ? `🔮 Forjar (${isPixel ? pxManaCoreSvg('px-icon-xs') : '💎'} ${spell.coreCost})`
            : `Faltan ${spell.coreCost - cores} 💎`;
          btn.disabled = !canAfford;
          btn.addEventListener('click', () => {
            const res = craftRpgSpell(s, spell.id);
            if (res.ok) {
              soundEngine.playRpgVictory();
              this.renderHub();
            }
          });
        }
        card.appendChild(btn);
        grid.appendChild(card);
      }

      section.appendChild(grid);
      root.appendChild(section);
    }
  }

  _renderUpgradesTab() {
    const root = document.getElementById('rpg-upgrades-root');
    if (!root) return;
    const s = this.save;
    const selectedNode =
      RPG_UPGRADE_NODES.find((n) => n.id === this.selectedUpgradeId) || RPG_UPGRADE_NODES[1];

    root.className = 'rpg-upgrades-layout';
    root.innerHTML = '';

    // 1. Scrollable / Zoomable Radial Tree Viewport
    const treeCard = document.createElement('div');
    treeCard.className = 'rpg-hud-card rpg-tree-card';

    const toolbar = document.createElement('div');
    toolbar.className = 'rpg-tree-toolbar';
    toolbar.innerHTML =
      `<span class="field-label">Árbol Radial (3 Ramas · Toca un nodo para inspeccionar)</span>` +
      `<div class="rpg-zoom-controls">` +
      `<button id="btn-rpg-zoom-out" class="btn btn-ghost btn-sm" type="button">−</button>` +
      `<span class="rpg-zoom-label">${Math.round(this.treeZoom * 100)}%</span>` +
      `<button id="btn-rpg-zoom-in" class="btn btn-ghost btn-sm" type="button">+</button>` +
      `</div>`;
    treeCard.appendChild(toolbar);

    const viewport = document.createElement('div');
    viewport.className = 'rpg-tree-viewport';

    const canvas = document.createElement('div');
    canvas.className = 'rpg-tree-canvas';
    canvas.style.transform = `scale(${this.treeZoom})`;

    // SVG connecting lines from parent -> child
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'rpg-tree-lines');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('preserveAspectRatio', 'none');
    const lineParts = [];
    for (const node of RPG_UPGRADE_NODES) {
      if (!node.requires) continue;
      const parent = RPG_UPGRADE_NODES.find((n) => n.id === node.requires);
      if (!parent) continue;
      const owned = (Number(s.upgrades?.[node.id]) || 0) > 0;
      const parentOwned = (Number(s.upgrades?.[parent.id]) || 0) > 0;
      const stroke = owned ? '#84cc16' : parentOwned ? '#38bdf8' : 'rgba(148, 163, 184, 0.32)';
      lineParts.push(
        `<line x1="${parent.x}" y1="${parent.y}" x2="${node.x}" y2="${node.y}" stroke="${stroke}" stroke-width="${owned ? 0.9 : 0.6}" stroke-linecap="round" />`
      );
    }
    svg.innerHTML = lineParts.join('');
    canvas.appendChild(svg);

    // Interactive radial nodes
    for (const node of RPG_UPGRADE_NODES) {
      const rank = Number(s.upgrades?.[node.id]) || 0;
      const isMax = rank >= node.maxRank;
      const check = canBuyUpgradeNode(s, node);
      const isSelected = node.id === selectedNode.id;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `rpg-tree-node is-${node.branch} ${isMax ? 'is-max' : check.ok ? 'is-available' : 'is-locked'} ${isSelected ? 'is-selected' : ''}`;
      btn.style.left = `${node.x}%`;
      btn.style.top = `${node.y}%`;
      btn.title = `${node.name} (${rank}/${node.maxRank})`;
      btn.innerHTML =
        `<span class="rpg-node-icon">${node.icon}</span>` +
        `<span class="rpg-node-rank">${rank}/${node.maxRank}</span>`;
      btn.addEventListener('click', () => {
        soundEngine.playClick();
        this.selectedUpgradeId = node.id;
        this._confirmingRefund = false;
        this._confirmingNodeRefundId = null;
        this._renderUpgradesTab();
      });
      canvas.appendChild(btn);
    }

    viewport.appendChild(canvas);
    treeCard.appendChild(viewport);
    root.appendChild(treeCard);

    // 2. Selected Node Inspector & Purchase Card
    const curRank = Number(s.upgrades?.[selectedNode.id]) || 0;
    const isMax = curRank >= selectedNode.maxRank;
    const check = canBuyUpgradeNode(s, selectedNode);
    const nextCost = getUpgradeNodeCost(selectedNode, curRank);

    const inspector = document.createElement('div');
    inspector.className = 'rpg-hud-card rpg-node-inspector';
    inspector.innerHTML =
      `<div class="rpg-item-head"><span class="rpg-item-slot-tag">${selectedNode.icon} ${selectedNode.branch.toUpperCase()}</span><span class="rpg-biome-badge">Rango ${curRank}/${selectedNode.maxRank}</span></div>` +
      `<h3>${selectedNode.name}</h3>` +
      `<p class="rpg-tip-text">${selectedNode.desc}</p>`;

    const buyBtn = document.createElement('button');
    buyBtn.type = 'button';
    buyBtn.className = `btn ${check.ok ? 'btn-crazy' : 'btn-secondary'}`;
    buyBtn.disabled = !check.ok;
    buyBtn.textContent = isMax
      ? '✓ Nivel Máximo Alcanzado'
      : check.ok
        ? `✨ Mejorar (${nextCost} Skill Coins)`
        : `${check.reason} (${nextCost} ✨)`;
    buyBtn.addEventListener('click', () => {
      const res = buyRpgUpgrade(s, selectedNode.id);
      if (res.ok) {
        this._confirmingRefund = false;
        this._confirmingNodeRefundId = null;
        soundEngine.playRpgVictory();
        this.renderHub();
      }
    });
    inspector.appendChild(buyBtn);

    // 2B. Selective Single-Node Refund (with Cascade Dependency Preview & Confirmation)
    const nodeRefundPreview = previewNodeRefund(s, selectedNode.id);
    if (nodeRefundPreview.ok) {
      const nodeRefBox = document.createElement('div');
      nodeRefBox.className = 'rpg-node-refund-box';

      if (this._confirmingNodeRefundId === selectedNode.id) {
        const title = document.createElement('p');
        title.className = 'rpg-refund-warn';
        title.innerHTML = nodeRefundPreview.isCascade
          ? `⚠️ <strong>Reembolso en cascada (${nodeRefundPreview.affected.length} mejoras):</strong>`
          : `¿Reembolsar 1 nivel de <strong>${selectedNode.name}</strong>?`;
        nodeRefBox.appendChild(title);

        const list = document.createElement('ul');
        list.className = 'rpg-cascade-list';
        for (const item of nodeRefundPreview.affected) {
          const li = document.createElement('li');
          li.innerHTML = `<span>${item.icon} ${item.name} <em>(R${item.fromRank}→R${item.toRank})</em></span><strong>+${item.coins} ✨</strong>`;
          list.appendChild(li);
        }
        nodeRefBox.appendChild(list);

        const confirmRow = document.createElement('div');
        confirmRow.className = 'rpg-refund-confirm-row';

        const yesBtn = document.createElement('button');
        yesBtn.type = 'button';
        yesBtn.className = 'btn btn-crazy btn-sm';
        yesBtn.textContent = `✓ Confirmar (+${nodeRefundPreview.totalCoins} ✨)`;
        yesBtn.addEventListener('click', () => {
          const res = refundSingleRpgNode(s, selectedNode.id);
          this._confirmingNodeRefundId = null;
          if (res.ok) {
            soundEngine.playRpgVictory();
            this.renderHub();
          }
        });

        const noBtn = document.createElement('button');
        noBtn.type = 'button';
        noBtn.className = 'btn btn-ghost btn-sm';
        noBtn.textContent = 'Cancelar';
        noBtn.addEventListener('click', () => {
          soundEngine.playClick();
          this._confirmingNodeRefundId = null;
          this._renderUpgradesTab();
        });

        confirmRow.append(yesBtn, noBtn);
        nodeRefBox.appendChild(confirmRow);
      } else {
        const singleBtn = document.createElement('button');
        singleBtn.type = 'button';
        singleBtn.className = 'btn btn-ghost btn-sm rpg-single-refund-btn';
        singleBtn.textContent = nodeRefundPreview.isCascade
          ? `↩️ Reembolsar rama en cascada (+${nodeRefundPreview.totalCoins} ✨)`
          : `↩️ Reembolsar nivel (+${nodeRefundPreview.totalCoins} ✨)`;
        singleBtn.addEventListener('click', () => {
          soundEngine.playClick();
          this._confirmingRefund = false;
          this._confirmingNodeRefundId = selectedNode.id;
          this._renderUpgradesTab();
        });
        nodeRefBox.appendChild(singleBtn);
      }

      inspector.appendChild(nodeRefBox);
    }

    // 3. 100% Skill Coins Refund / Reset Tree Box (with safe 2-step touch confirmation)
    const { invested, purchasedNodes } = computeRefundableSkillCoins(s);
    const refundBox = document.createElement('div');
    refundBox.className = 'rpg-refund-box';

    if (this._confirmingRefund && purchasedNodes > 0) {
      const warn = document.createElement('p');
      warn.className = 'rpg-refund-warn';
      warn.innerHTML = `¿Reiniciar el árbol y recuperar <strong>+${invested} ✨</strong>?`;
      refundBox.appendChild(warn);

      const confirmRow = document.createElement('div');
      confirmRow.className = 'rpg-refund-confirm-row';

      const yesBtn = document.createElement('button');
      yesBtn.type = 'button';
      yesBtn.className = 'btn btn-crazy btn-sm';
      yesBtn.textContent = `✓ Sí, recuperar +${invested} ✨`;
      yesBtn.addEventListener('click', () => {
        const res = refundRpgUpgrades(s);
        this._confirmingRefund = false;
        if (res.ok) {
          this.selectedUpgradeId = 'hp_1';
          soundEngine.playRpgVictory();
          this.renderHub();
        }
      });

      const noBtn = document.createElement('button');
      noBtn.type = 'button';
      noBtn.className = 'btn btn-ghost btn-sm';
      noBtn.textContent = 'Cancelar';
      noBtn.addEventListener('click', () => {
        soundEngine.playClick();
        this._confirmingRefund = false;
        this._renderUpgradesTab();
      });

      confirmRow.append(yesBtn, noBtn);
      refundBox.appendChild(confirmRow);
    } else {
      const refundBtn = document.createElement('button');
      refundBtn.type = 'button';
      refundBtn.className = 'btn btn-ghost btn-sm rpg-refund-btn';
      refundBtn.disabled = purchasedNodes <= 0;
      refundBtn.textContent =
        purchasedNodes > 0
          ? `♻️ Reembolsar Árbol (+${invested} ✨)`
          : '♻️ Reembolsar Árbol (0 ✨)';
      refundBtn.addEventListener('click', () => {
        if (purchasedNodes <= 0) return;
        soundEngine.playClick();
        this._confirmingRefund = true;
        this._renderUpgradesTab();
      });
      refundBox.appendChild(refundBtn);
    }

    inspector.appendChild(refundBox);
    root.appendChild(inspector);

    // Wire Zoom buttons
    document.getElementById('btn-rpg-zoom-out')?.addEventListener('click', () => {
      this.treeZoom = Math.max(0.75, Number((this.treeZoom - 0.15).toFixed(2)));
      this._renderUpgradesTab();
    });
    document.getElementById('btn-rpg-zoom-in')?.addEventListener('click', () => {
      this.treeZoom = Math.min(1.45, Number((this.treeZoom + 0.15).toFixed(2)));
      this._renderUpgradesTab();
    });
  }

  _renderShopTab() {
    const root = document.getElementById('rpg-shop-root');
    if (!root) return;
    const s = this.save;
    const maxBiome = getHighestUnlockedBiomeIndex(s);
    const isPixel = this.uiTheme === 'pixel';

    root.className = 'rpg-shop-layout';
    root.innerHTML = '';

    // Animated Pixel Biome Merchant / Blacksmith Banner
    if (isPixel) {
      const activeBiome = RPG_BIOME_LIST.find((b) => b.index === maxBiome) || RPG_BIOME_LIST[0];
      const merchantBanner = document.createElement('div');
      merchantBanner.className = 'rpg-hud-card px-merchant-banner';
      merchantBanner.innerHTML =
        `<div class="px-merchant-portrait">${pxMerchantSvg()}</div>` +
        `<div class="px-merchant-dialog">` +
        `<span class="field-label">Mercader · Bioma ${activeBiome.index}: ${activeBiome.name}</span>` +
        `<p class="px-merchant-quote">${MERCHANT_QUOTES[maxBiome] || MERCHANT_QUOTES[1]}</p>` +
        `</div>`;
      root.appendChild(merchantBanner);
    }

    for (const biome of RPG_BIOME_LIST) {
      const unlocked = biome.index <= maxBiome;
      const pal = getBiomeRarityPalette(biome.index);
      const section = document.createElement('div');
      section.className = `rpg-hud-card ${!unlocked ? 'is-shop-locked' : ''} ${isPixel ? 'px-shop-shelf-section' : ''}`;

      const head = document.createElement('div');
      head.className = 'rpg-world-levels-head';
      head.innerHTML =
        `<span class="field-label">${biome.icon} Tienda · Bioma ${biome.index}: ${biome.name}</span>` +
        `<span class="rpg-biome-badge">${unlocked ? 'Desbloqueada' : `${isPixel ? pxIronLockSvg('px-icon-xs') : '🔒'} Supera el Bioma ${biome.index - 1}`}</span>`;
      section.appendChild(head);

      const grid = document.createElement('div');
      grid.className = `rpg-items-grid ${isPixel ? 'px-shop-shelf-grid' : ''}`;
      const items = RPG_SHOP_ITEMS.filter((it) => it.biomeIndex === biome.index);
      for (const item of items) {
        const owned = s.ownedItems.includes(item.id);
        const equipped = s.equipment?.[item.slot] === item.id;
        const canAfford = s.gold >= item.price;
        const slotMeta = RPG_EQUIPMENT_SLOTS.find((sl) => sl.id === item.slot);
        const card = document.createElement('div');
        card.className = `rpg-item-card ${owned ? 'is-equipped' : ''} ${isPixel ? 'px-slot-riveted px-shop-item' : ''}`;
        if (isPixel) {
          card.style.setProperty('--px-rarity-border', pal.border);
          card.style.setProperty('--px-rarity-glow', pal.glow);
        }
        const stampHtml = isPixel && owned
          ? `<span class="px-shop-stamp ${equipped ? 'is-eq' : 'is-sold'}">${equipped ? 'EQUIPADO' : 'AGOTADO'}</span>`
          : '';
        card.innerHTML =
          stampHtml +
          `<div class="rpg-item-head"><span class="rpg-item-slot-tag">${slotMeta?.icon || ''} ${slotMeta?.label || item.slot}</span><span class="rpg-level-reward px-price-tag">${isPixel ? pxGoldCoinSvg('px-icon-xs') : '🪙'} ${item.price}</span></div>` +
          `<div class="px-card-title-row">${isPixel ? pxItemSpriteSvg(item.slot, item.biomeIndex, 'px-icon-md') : ''}<strong>${isPixel ? item.name : `${item.icon} ${item.name}`}</strong></div>` +
          `<span class="rpg-item-stat">${item.summary}</span>`;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `btn btn-sm ${owned ? 'btn-ghost' : unlocked && canAfford ? 'btn-crazy' : 'btn-secondary'}`;
        if (owned) {
          btn.textContent = '✓ Adquirido · Ver en Inventario';
          btn.addEventListener('click', () => {
            soundEngine.playClick();
            this.setHubTab('inventory');
          });
        } else if (!unlocked) {
          btn.innerHTML = `${isPixel ? pxIronLockSvg('px-icon-xs') : '🔒'} Bioma ${biome.index}`;
          btn.disabled = true;
        } else {
          btn.innerHTML = canAfford
            ? `Comprar (${isPixel ? pxGoldCoinSvg('px-icon-xs') : '🪙'} ${item.price})`
            : `Falta Oro (${item.price})`;
          btn.disabled = !canAfford;
          btn.addEventListener('click', () => {
            const res = buyRpgShopItem(s, item.id);
            if (res.ok) {
              soundEngine.playRpgVictory();
              this.renderHub();
            }
          });
        }
        card.appendChild(btn);
        grid.appendChild(card);
      }

      section.appendChild(grid);
      root.appendChild(section);
    }
  }

  _renderWorldTab() {
    const s = this.save;
    const biomeGrid = document.getElementById('rpg-biomes-grid');
    if (biomeGrid) {
      biomeGrid.replaceChildren(
        ...RPG_BIOME_LIST.map((b) => {
          const unlocked = s.highestUnlockedLevel >= b.unlockLevel;
          const isSel = s.selectedBiomeId === b.id;
          const [startL, endL] = b.levels;
          const clearedCount = s.clearedLevels.filter((n) => n >= startL && n <= endL).length;
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `rpg-biome-card ${isSel ? 'is-selected' : ''} ${!unlocked ? 'is-locked' : ''}`;
          btn.style.setProperty('--biome-accent', b.accentColor);
          btn.disabled = !unlocked;
          btn.innerHTML =
            `<div class="rpg-biome-top"><span class="rpg-biome-icon">${b.icon}</span><span class="rpg-biome-badge">${unlocked ? `${clearedCount}/10` : `🔒 Nvl ${b.unlockLevel}`}</span></div>` +
            `<strong>Bioma ${b.index}: ${b.name}</strong>` +
            `<span>Niveles ${startL}–${endL} · ${b.subtitle}</span>`;
          btn.addEventListener('click', () => {
            if (!unlocked) return;
            soundEngine.playClick();
            s.selectedBiomeId = b.id;
            saveRpgSave(s);
            this.renderHub();
          });
          return btn;
        })
      );
    }

    const activeBiome = getRpgBiomeDef(s.selectedBiomeId);
    const levelsGrid = document.getElementById('rpg-levels-grid');
    if (levelsGrid) {
      const biomeLevels = RPG_LEVELS.filter((l) => l.biomeId === activeBiome.id);
      levelsGrid.replaceChildren(
        ...biomeLevels.map((lvl) => {
          const unlocked = lvl.level <= s.highestUnlockedLevel;
          const cleared = s.clearedLevels.includes(lvl.level);
          const preview = computeLevelRewards(lvl, !cleared);
          const icon = lvl.kind === 'boss' ? '👑' : lvl.kind === 'subboss' ? '💀' : '⚔️';
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `rpg-level-tile is-${lvl.kind} ${cleared ? 'is-cleared' : ''} ${!unlocked ? 'is-locked' : ''}`;
          btn.disabled = !unlocked;
          btn.innerHTML =
            `<div class="rpg-level-head"><span class="rpg-level-num">Nvl ${lvl.level}</span><span class="rpg-level-status">${!unlocked ? '🔒' : cleared ? '✓' : icon}</span></div>` +
            `<strong class="rpg-level-name">${lvl.name}</strong>` +
            `<span class="rpg-level-reward">🪙 ${preview.gold}${preview.skillCoins > 0 ? ` · ✨ +${preview.skillCoins}` : ' (50%)'}${preview.manaCores > 0 ? ` · 💎 +${preview.manaCores}` : ''}</span>`;
          btn.addEventListener('click', () => {
            if (!unlocked) return;
            soundEngine.playClick();
            this.startLevel(lvl.level);
          });
          return btn;
        })
      );
    }
  }

  /* ========================================================================
     Lifecycle (Start Level / Start Free Arena / Stop / Cleanup)
     ======================================================================== */

  startLevel(levelNumber) {
    this.stop();
    this.save = loadRpgSave();
    this.activePieceStyle = this.getPieceStyle();
    this.lastVictoryReward = null;
    this._rewardClaimedForRun = false;

    const computedStats = computeRpgPlayerStats(this.save);
    this.engine = new RpgEngine({
      levelNumber,
      playerStats: computedStats,
      equippedSpells: this.save.equippedSpells || [null, null, null],
      onEvent: (evt) => this._handleEngineEvent(evt),
    });

    this.onOpenBattleView();
    this._applyBiomeTheme();
    this._buildBoardDom();
    this._buildSpellBar();
    this._syncBattleHeader();
    this._renderArenaPresetButtons();
    this._renderBestiaryLegend();
    this._syncBannerOverlay();

    this.isRunning = true;
    this.lastFrameTime = performance.now();
    document.addEventListener('visibilitychange', this._boundVisibility);
    window.addEventListener('keydown', this._boundKeyDown);
    document.addEventListener('pointerdown', this._boundDocPointerDown);
    this._renderFrame();
    this.rafId = requestAnimationFrame(this._boundLoop);
  }

  start(arenaId = 'arena_all_six') {
    this.stop();
    this.save = loadRpgSave();
    this.activePieceStyle = this.getPieceStyle();
    this.lastVictoryReward = null;
    this._rewardClaimedForRun = false;

    this.engine = new RpgEngine({
      arenaId,
      equippedSpells: this.save.equippedSpells || [null, null, null],
      onEvent: (evt) => this._handleEngineEvent(evt),
    });

    this.onOpenBattleView();
    this._applyBiomeTheme();
    this._buildBoardDom();
    this._buildSpellBar();
    this._syncBattleHeader();
    this._renderArenaPresetButtons();
    this._renderBestiaryLegend();
    this._syncBannerOverlay();

    this.isRunning = true;
    this.lastFrameTime = performance.now();
    document.addEventListener('visibilitychange', this._boundVisibility);
    window.addEventListener('keydown', this._boundKeyDown);
    document.addEventListener('pointerdown', this._boundDocPointerDown);
    this._renderFrame();
    this.rafId = requestAnimationFrame(this._boundLoop);
  }

  _applyBiomeTheme() {
    if (!this.boardContainer || !this.engine) return;
    this.boardContainer.dataset.rpgBiome = this.engine.biomeId || 'field';
  }

  _syncBattleHeader() {
    const kickerEl = document.getElementById('rpg-battle-kicker');
    const titleEl = document.getElementById('rpg-battle-title');
    const arenaCard = document.getElementById('rpg-arena-presets-card');
    if (!this.engine) return;
    const lvl = this.engine.currentLevel;
    if (lvl) {
      const biome = getRpgBiomeDef(lvl.biomeId);
      if (kickerEl) kickerEl.textContent = `${biome.icon} BIOMA ${biome.index}: ${biome.name.toUpperCase()} · NIVEL ${lvl.level}`;
      if (titleEl) titleEl.textContent = lvl.name;
      if (arenaCard) arenaCard.classList.add('hidden');
    } else {
      if (kickerEl) kickerEl.textContent = '⚔️ MODO RPG CHESS · ARENA LIBRE';
      if (titleEl) titleEl.textContent = this.engine.arenaPreset?.name || 'Arena de Combate';
      if (arenaCard) arenaCard.classList.remove('hidden');
    }
  }

  stop() {
    this.isRunning = false;
    this._clearSpellAim();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    document.removeEventListener('visibilitychange', this._boundVisibility);
    window.removeEventListener('keydown', this._boundKeyDown);
    document.removeEventListener('pointerdown', this._boundDocPointerDown);
    if (this.boardEl) {
      this.boardEl.removeEventListener('pointerdown', this._boundPointerDown);
      this.boardEl.removeEventListener('pointermove', this._boundPointerMove);
      this.boardEl.removeEventListener('pointerup', this._boundPointerUp);
      this.boardEl.removeEventListener('pointerleave', this._boundPointerLeave);
    }
    this.entityNodes.clear();
    this.playerNode = null;
    this.lastFrameTime = 0;
  }

  restart(arenaId = null) {
    if (!this.engine) {
      this.start(arenaId || 'arena_all_six');
      return;
    }
    this._clearSpellAim();
    this.lastVictoryReward = null;
    this._rewardClaimedForRun = false;
    this.activePieceStyle = this.getPieceStyle();
    if (!arenaId && this.engine.currentLevel) {
      this.save = loadRpgSave();
      this.engine.loadLevel(
        this.engine.currentLevel.level,
        computeRpgPlayerStats(this.save),
        this.save.equippedSpells || [null, null, null]
      );
    } else {
      const targetArena = arenaId || this.engine.arenaId;
      this.engine.loadArena(targetArena);
    }
    this._applyBiomeTheme();
    this._buildSpellBar();
    this._syncBattleHeader();
    this._clearEntityNodes();
    this._renderArenaPresetButtons();
    this._syncBannerOverlay();
    this.lastFrameTime = performance.now();
    this._renderFrame();
  }

  nextLevel() {
    if (!this.engine?.currentLevel) return;
    const nextNum = this.engine.currentLevel.level + 1;
    if (nextNum <= RPG_LEVELS.length) {
      this.startLevel(nextNum);
    } else {
      this.openHub('world');
    }
  }

  togglePause() {
    if (!this.engine) return;
    this._clearSpellAim();
    this.engine.togglePause();
    this.lastFrameTime = performance.now();
    this._syncHud();
    this._syncBannerOverlay();
  }

  _onVisibilityChange() {
    if (!this.isRunning) return;
    // Reset frame timestamp when returning to tab so deltaTime never spikes
    this.lastFrameTime = performance.now();
  }

  _loop(now) {
    if (!this.isRunning || !this.engine) {
      this.rafId = null;
      return;
    }

    const rawDt = this.lastFrameTime > 0 ? (now - this.lastFrameTime) / 1000 : 0;
    this.lastFrameTime = now;

    if (!document.hidden && this.engine.status === 'playing') {
      this.engine.update(rawDt);
    }

    this._renderFrame();
    this.rafId = requestAnimationFrame(this._boundLoop);
  }

  /* ========================================================================
     Engine Audio & State Events
     ======================================================================== */

  _handleEngineEvent(evt) {
    switch (evt.type) {
      case 'playerMoveStart':
        soundEngine.playRpgDash();
        break;
      case 'enemyKilled':
        soundEngine.playRpgEnemyKill();
        break;
      case 'enemyKnockback':
        soundEngine.playRpgKnockback();
        break;
      case 'playerHitRebound':
        soundEngine.playRpgHit();
        break;
      case 'playerHurt':
        this._clearSpellAim();
        soundEngine.playRpgPlayerHurt();
        break;
      case 'spellCast':
        if (evt.spellId === 'fireball' || evt.spellId === 'seismic_eruption') {
          soundEngine.playRpgSpellFire();
        } else if (evt.spellId === 'frost_lance' || evt.spellId === 'crystal_aegis') {
          soundEngine.playRpgSpellIce();
        } else if (
          evt.spellId === 'dimensional_slash' ||
          evt.spellId === 'x_discharge' ||
          evt.spellId === 'solar_judgment' ||
          evt.spellId === 'ethereal_step'
        ) {
          soundEngine.playRpgSpellLightning();
        } else if (evt.spellId === 'leviathan_tide') {
          soundEngine.playRpgSpellChronoGravity(true);
        } else {
          soundEngine.playRpgSpellChronoGravity(false);
        }
        break;
      case 'aegisBreak':
        soundEngine.playRpgSpellAegisBreak();
        break;
      case 'enemyMoveStart':
        soundEngine.playMove();
        break;
      case 'bossWarn':
        soundEngine.playRpgBossWarn();
        break;
      case 'bossExecute':
        soundEngine.playRpgBossSlam();
        break;
      case 'bossHit':
        soundEngine.playRpgHit();
        break;
      case 'bossShieldDeflect':
        soundEngine.playRpgShieldDeflect();
        break;
      case 'iceFreeze':
        soundEngine.playRpgIceFreeze();
        break;
      case 'iceBreak':
        soundEngine.playRpgIceBreak();
        break;
      case 'victory':
        this._clearSpellAim();
        soundEngine.playRpgVictory();
        if (this.engine.currentLevel && !this._rewardClaimedForRun) {
          this._rewardClaimedForRun = true;
          this.lastVictoryReward = claimLevelVictory(this.save, this.engine.currentLevel);
          if (this.lastVictoryReward.unlockedBiomeId) {
            this.save.selectedBiomeId = this.lastVictoryReward.unlockedBiomeId;
            saveRpgSave(this.save);
          }
        }
        this._syncBannerOverlay();
        break;
      case 'defeat':
        this._clearSpellAim();
        soundEngine.playGameOver();
        this._syncBannerOverlay();
        break;
      default:
        break;
    }
  }

  /* ========================================================================
     Static Board Construction & Pointer Input
     ======================================================================== */

  _buildBoardDom() {
    if (!this.boardContainer) return;
    this._clearEntityNodes();

    const boardEl = document.createElement('div');
    boardEl.className = 'chess-board rpg-board';

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = document.createElement('div');
        sq.className = `board-square ${(r + c) % 2 === 0 ? 'is-light' : 'is-dark'}`;
        sq.dataset.r = String(r);
        sq.dataset.c = String(c);

        if (c === 0) {
          const rankSpan = document.createElement('span');
          rankSpan.className = 'board-coord-rank';
          rankSpan.textContent = String(8 - r);
          sq.appendChild(rankSpan);
        }
        if (r === 7) {
          const fileSpan = document.createElement('span');
          fileSpan.className = 'board-coord-file';
          fileSpan.textContent = FILES[c];
          sq.appendChild(fileSpan);
        }
        boardEl.appendChild(sq);
      }
    }

    // Proportional 800x800 SVG layer for telegraphs, frames, arcs, beams & FX
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'rpg-overlay-svg');
    svg.setAttribute('viewBox', '0 0 800 800');
    svg.setAttribute('preserveAspectRatio', 'none');
    boardEl.appendChild(svg);

    // GPU-animated entities layer
    const entitiesLayer = document.createElement('div');
    entitiesLayer.className = 'rpg-entities-layer';
    boardEl.appendChild(entitiesLayer);

    boardEl.addEventListener('pointerdown', this._boundPointerDown);
    boardEl.addEventListener('pointermove', this._boundPointerMove);
    boardEl.addEventListener('pointerup', this._boundPointerUp);
    boardEl.addEventListener('pointerleave', this._boundPointerLeave);
    this.boardEl = boardEl;
    this.overlaySvg = svg;
    this.entitiesLayer = entitiesLayer;
    this.boardContainer.replaceChildren(boardEl);
  }

  _clearEntityNodes() {
    if (this.entitiesLayer) {
      this.entitiesLayer.replaceChildren();
    }
    this.entityNodes.clear();
    this.playerNode = null;
  }

  _getSquareFromClientPoint(clientX, clientY) {
    if (!this.boardEl) return null;
    const rect = this.boardEl.getBoundingClientRect();
    const bl = this.boardEl.clientLeft || 0;
    const bt = this.boardEl.clientTop || 0;
    const innerLeft = rect.left + bl;
    const innerTop = rect.top + bt;
    const innerWidth = rect.width - bl * 2;
    const innerHeight = rect.height - bt * 2;
    if (innerWidth <= 0 || innerHeight <= 0) return null;
    const c = Math.floor(((clientX - innerLeft) / innerWidth) * 8);
    const r = Math.floor(((clientY - innerTop) / innerHeight) * 8);
    if (r < 0 || r > 7 || c < 0 || c > 7) return null;
    return { r, c };
  }

  _clearSpellAim() {
    this.aimingSpellSlot = null;
    this.hoverSquare = null;
    this._touchAiming = false;
    if (this.boardEl) {
      this.boardEl.classList.remove('is-spell-aiming');
    }
    this._syncSpellBar();
  }

  _toggleSpellAim(slotIndex) {
    if (!this.engine || this.engine.status !== 'playing') return;
    if (this.aimingSpellSlot === slotIndex) {
      this._clearSpellAim();
      return;
    }
    if (!this.engine.canCastSpellSlot(slotIndex)) return;
    soundEngine.unlock();
    soundEngine.playClick();
    this.aimingSpellSlot = slotIndex;
    this._touchAiming = false;
    const slot = this.engine.spellSlots[slotIndex];
    // For self_3x3 / self_5x5 spells (Onda Repulsora / Paradoja Temporal), immediately preview around the player
    if ((slot?.def?.targetMode === 'self_3x3' || slot?.def?.targetMode === 'self_5x5' || slot?.def?.targetMode === 'self') && this.engine.player) {
      this.hoverSquare = { r: this.engine.player.r, c: this.engine.player.c };
    } else {
      this.hoverSquare = null;
    }
    if (this.boardEl) {
      this.boardEl.classList.add('is-spell-aiming');
    }
    this._syncSpellBar();
  }

  _onBattleKeyDown(e) {
    if (!this.isRunning || !this.engine || this.engine.status !== 'playing') return;
    if (e.key === '1') {
      this._toggleSpellAim(0);
    } else if (e.key === '2') {
      this._toggleSpellAim(1);
    } else if (e.key === '3') {
      this._toggleSpellAim(2);
    } else if (e.key === 'Escape' && this.aimingSpellSlot !== null) {
      this._clearSpellAim();
    }
  }

  _onDocumentPointerDown(e) {
    if (this.aimingSpellSlot === null) return;
    const target = e.target;
    if (this.boardEl && this.boardEl.contains(target)) return;
    const spellBar = document.getElementById('rpg-spell-bar');
    if (spellBar && spellBar.contains(target)) return;
    const aimBanner = document.getElementById('rpg-spell-aim-banner');
    if (aimBanner && aimBanner.contains(target)) return;
    this._clearSpellAim();
  }

  _onBoardPointerDown(e) {
    if (!this.engine || !this.boardEl) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType !== 'touch') return;
    if (this.engine.status !== 'playing') return;

    const sq = this._getSquareFromClientPoint(e.clientX, e.clientY);
    if (!sq) return;

    soundEngine.unlock();

    // Active Spell Targeting mode
    if (this.aimingSpellSlot !== null) {
      if (e.pointerType === 'touch') {
        // Mobile touch: press & drag across the board to preview AoE, release to cast
        e.preventDefault();
        this._touchAiming = true;
        this.hoverSquare = sq;
        if (this.boardEl.setPointerCapture) {
          try {
            this.boardEl.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors
          }
        }
        return;
      }

      // Mouse / pen click: confirm cast on valid square (or cancel if invalid)
      const castOk = this.engine.castSpell(this.aimingSpellSlot, sq.r, sq.c);
      if (castOk) {
        this._clearSpellAim();
      } else {
        this._clearSpellAim();
      }
      return;
    }

    this.engine.requestPlayerMove(sq.r, sq.c);
  }

  _onBoardPointerMove(e) {
    if (!this.engine || !this.boardEl || this.aimingSpellSlot === null) return;
    if (this.engine.status !== 'playing') return;
    if (e.pointerType === 'touch' && !this._touchAiming) return;
    if (e.pointerType === 'touch') e.preventDefault();
    this.hoverSquare = this._getSquareFromClientPoint(e.clientX, e.clientY);
  }

  _onBoardPointerUp(e) {
    if (!this._touchAiming || this.aimingSpellSlot === null || !this.engine) return;
    this._touchAiming = false;
    const sq = this._getSquareFromClientPoint(e.clientX, e.clientY) || this.hoverSquare;
    if (sq && this.engine.status === 'playing') {
      this.engine.castSpell(this.aimingSpellSlot, sq.r, sq.c);
    }
    this._clearSpellAim();
  }

  _onBoardPointerLeave() {
    if (this._touchAiming) return;
    if (this.aimingSpellSlot !== null) {
      const slot = this.engine?.spellSlots?.[this.aimingSpellSlot];
      if ((slot?.def?.targetMode === 'self_3x3' || slot?.def?.targetMode === 'self_5x5' || slot?.def?.targetMode === 'self') && this.engine?.player) {
        this.hoverSquare = { r: this.engine.player.r, c: this.engine.player.c };
      } else {
        this.hoverSquare = null;
      }
    }
  }

  _buildSpellBar() {
    const bar = document.getElementById('rpg-spell-bar');
    if (!bar || !this.engine) return;
    bar.replaceChildren();
    this._spellBtnNodes = [];
    this._lastBannerSpellSlot = undefined;

    for (let i = 0; i < 3; i++) {
      const slot = this.engine.spellSlots[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `rpg-spell-btn ${slot ? '' : 'is-empty'}`;
      if (slot) {
        btn.style.setProperty('--spell-accent', slot.def.color);
        btn.title = `${slot.def.name} · Daño ${slot.damage} (${slot.atkPct}% ATK) · CD ${slot.cooldownSec.toFixed(1)}s — ${slot.def.desc}`;
        btn.innerHTML =
          `<div class="rpg-spell-btn-cd-fill" style="height: 0%"></div>` +
          `<div class="rpg-spell-btn-top"><span class="rpg-key-chip">${i + 1}</span><span class="rpg-spell-btn-cd-label">Listo</span></div>` +
          `<div class="rpg-spell-btn-main"><span class="rpg-spell-btn-icon">${slot.def.icon}</span><strong class="rpg-spell-btn-name">${slot.def.shortName}</strong></div>` +
          `<span class="rpg-spell-btn-sub">💥 ${slot.damage} (${slot.atkPct}%) · ⏱ ${slot.cooldownSec.toFixed(1)}s</span>`;
        btn.addEventListener('click', () => this._toggleSpellAim(i));
      } else {
        btn.disabled = true;
        btn.innerHTML =
          `<div class="rpg-spell-btn-top"><span class="rpg-key-chip">${i + 1}</span><span class="rpg-spell-btn-cd-label">Vacía</span></div>` +
          `<div class="rpg-spell-btn-main"><span class="rpg-spell-btn-icon">🔒</span><strong class="rpg-spell-btn-name">Sin Hechizo</strong></div>` +
          `<span class="rpg-spell-btn-sub">Equipa en Inventario</span>`;
      }
      bar.appendChild(btn);
      this._spellBtnNodes.push({
        btn,
        cdFillEl: btn.querySelector('.rpg-spell-btn-cd-fill'),
        cdLabelEl: btn.querySelector('.rpg-spell-btn-cd-label'),
      });
    }
    this._syncSpellBar();
  }

  _syncSpellBar() {
    if (!this.engine) return;
    const banner = document.getElementById('rpg-spell-aim-banner');

    for (let i = 0; i < 3; i++) {
      const slot = this.engine.spellSlots[i];
      const node = this._spellBtnNodes[i];
      if (!node || !slot) continue;

      const onCd = slot.cooldownTimer > 0;
      const isAiming = this.aimingSpellSlot === i;
      if (isAiming && onCd) {
        this.aimingSpellSlot = null;
        this.hoverSquare = null;
      }

      node.btn.classList.toggle('is-aiming', this.aimingSpellSlot === i);
      node.btn.classList.toggle('is-cooldown', onCd);
      node.btn.classList.toggle('is-ready', !onCd);
      node.btn.disabled = onCd || this.engine.status !== 'playing';

      if (node.cdFillEl) {
        const pct = onCd ? Math.min(100, (slot.cooldownTimer / Math.max(0.1, slot.cooldownSec)) * 100) : 0;
        node.cdFillEl.style.height = `${pct.toFixed(1)}%`;
      }
      if (node.cdLabelEl) {
        node.cdLabelEl.textContent = onCd
          ? `${slot.cooldownTimer.toFixed(1)}s`
          : this.aimingSpellSlot === i
            ? 'Apuntando'
            : 'Listo';
      }
    }

    if (banner && this._lastBannerSpellSlot !== this.aimingSpellSlot) {
      this._lastBannerSpellSlot = this.aimingSpellSlot;
      if (this.aimingSpellSlot !== null && this.engine.spellSlots[this.aimingSpellSlot]) {
        const slot = this.engine.spellSlots[this.aimingSpellSlot];
        banner.classList.remove('hidden');
        banner.innerHTML =
          `<span>${slot.def.icon} <strong>${slot.def.name}</strong> · ${slot.def.castSummary} (toca/desliza para previsualizar)</span>` +
          `<button type="button" class="btn btn-ghost btn-sm" id="btn-rpg-cancel-spell">Cancelar</button>`;
        const cancelBtn = document.getElementById('btn-rpg-cancel-spell');
        if (cancelBtn) cancelBtn.onclick = () => this._clearSpellAim();
      } else {
        banner.classList.add('hidden');
      }
    }
  }

  /* ========================================================================
     Per-Frame Rendering (Entities + 800x800 SVG Overlay + HUD)
     ======================================================================== */

  _renderFrame() {
    if (!this.engine || !this.overlaySvg || !this.entitiesLayer) return;
    this._renderEntities();
    this._renderOverlaySvg();
    this._syncHud();
    this._syncSpellBar();
  }

  _ensurePlayerNode() {
    if (this.playerNode) return this.playerNode;
    const el = document.createElement('div');
    el.className = 'rpg-entity is-player is-pixel-hero';

    const shadowEl = document.createElement('span');
    shadowEl.className = 'rpg-hero-ground-shadow';
    el.appendChild(shadowEl);

    const spriteWrap = document.createElement('div');
    spriteWrap.className = 'rpg-hero-sprite-wrap';
    spriteWrap.innerHTML = pxHeroKnightSvg('px-hero-sprite rpg-board-hero-svg');
    el.appendChild(spriteWrap);

    const comboBadge = document.createElement('span');
    comboBadge.className = 'rpg-player-combo-badge hidden';
    el.appendChild(comboBadge);

    const badge = document.createElement('div');
    badge.className = 'rpg-hp-bar is-player';
    const fill = document.createElement('div');
    fill.className = 'rpg-hp-fill';
    badge.appendChild(fill);
    el.appendChild(badge);

    this.entitiesLayer.appendChild(el);
    this.playerNode = { rootEl: el, hpFillEl: fill, comboBadgeEl: comboBadge };
    return this.playerNode;
  }

  _ensureEnemyNode(enemy) {
    let node = this.entityNodes.get(enemy.uid);
    if (node) return node;

    const el = document.createElement('div');
    const hpTier = enemy.maxHp >= 5 ? 'elite' : enemy.maxHp >= 3 ? 'veteran' : 'normal';
    const biomeId = this.engine?.biomeId || 'field';
    el.className = `rpg-entity is-enemy is-${enemy.telegraphStyle} is-tier-${hpTier} is-skin-${biomeId}`;
    el.dataset.hpTier = hpTier;
    el.dataset.biome = biomeId;

    // Evolutionary rank ornament (Veteran: subtle base ring + crest; Elite: full crown + glowing core)
    if (hpTier === 'veteran') {
      const rankRing = document.createElement('span');
      rankRing.className = 'rpg-rank-ring is-veteran';
      el.appendChild(rankRing);
    } else if (hpTier === 'elite') {
      const rankRing = document.createElement('span');
      rankRing.className = 'rpg-rank-ring is-elite';
      el.appendChild(rankRing);
      const crown = document.createElement('span');
      crown.className = 'rpg-elite-crown';
      crown.textContent = '♛';
      el.appendChild(crown);
    }

    el.appendChild(createPieceSvgElement({ type: enemy.pieceType, color: 'b' }, this.activePieceStyle));

    const hpWrap = document.createElement('div');
    hpWrap.className = 'rpg-hp-pips';
    el.appendChild(hpWrap);

    if (enemy.knockbackImmune) {
      const shieldTag = document.createElement('span');
      shieldTag.className = 'rpg-kb-shield-tag';
      shieldTag.textContent = '🛡';
      shieldTag.title = 'Inamovible · Inmune al Knockback';
      el.appendChild(shieldTag);
    }

    this.entitiesLayer.appendChild(el);
    node = { rootEl: el, hpWrapEl: hpWrap, lastHp: -1 };
    this.entityNodes.set(enemy.uid, node);
    return node;
  }

  _renderEntities() {
    const p = this.engine.player;
    const pNode = this._ensurePlayerNode();

    let pr = p.r;
    let pc = p.c;
    if (p.moveAnim) {
      const t = easeOutCubic(p.moveAnim.elapsed / p.moveAnim.duration);
      pr = p.moveAnim.fromR + (p.moveAnim.toR - p.moveAnim.fromR) * t;
      pc = p.moveAnim.fromC + (p.moveAnim.toC - p.moveAnim.fromC) * t;
    }

    const inCombo = p.comboWindowTimer > 0 && p.comboChargesLeft > 0;
    pNode.rootEl.style.transform = `translate3d(${pc * 100}%, ${pr * 100}%, 0)`;
    pNode.rootEl.classList.toggle('is-invuln', p.invulnTimer > 0);
    pNode.rootEl.classList.toggle('is-ready', this.engine.canPlayerActNow());
    pNode.rootEl.classList.toggle('is-combo-active', inCombo);
    pNode.rootEl.classList.toggle('is-aegis', p.aegisTimer > 0);
    pNode.rootEl.classList.toggle('is-casting', p.castPoseTimer > 0);
    if (p.castPoseTimer > 0) {
      pNode.rootEl.style.setProperty('--cast-aura', p.castPoseColor || '#38bdf8');
    }
    pNode.hpFillEl.style.width = `${Math.max(0, Math.min(100, (p.hp / Math.max(1, p.maxHp)) * 100))}%`;
    if (pNode.comboBadgeEl) {
      if (inCombo) {
        pNode.comboBadgeEl.classList.remove('hidden');
        pNode.comboBadgeEl.textContent = `×${p.comboChargesLeft}`;
      } else {
        pNode.comboBadgeEl.classList.add('hidden');
      }
    }

    // Remove dead enemy DOM nodes
    const aliveIds = new Set(this.engine.enemies.map((e) => e.uid));
    for (const [uid, node] of this.entityNodes.entries()) {
      if (!aliveIds.has(uid)) {
        node.rootEl.remove();
        this.entityNodes.delete(uid);
      }
    }

    // Update living enemies
    for (let i = 0; i < this.engine.enemies.length; i++) {
      const e = this.engine.enemies[i];
      const node = this._ensureEnemyNode(e);

      let er = e.r;
      let ec = e.c;
      if (e.kbAnim) {
        const t = easeOutCubic(e.kbAnim.elapsed / e.kbAnim.duration);
        er = e.kbAnim.fromR + (e.kbAnim.toR - e.kbAnim.fromR) * t;
        ec = e.kbAnim.fromC + (e.kbAnim.toC - e.kbAnim.fromC) * t;
      } else if (e.state === 'moving') {
        const dur = Math.max(0.01, e.travelDuration || e.travelSec);
        const t = easeOutCubic(1 - e.stateTimer / dur);
        er = e.fromR + (e.toR - e.fromR) * t;
        ec = e.fromC + (e.toC - e.fromC) * t;
      }

      node.rootEl.style.transform = `translate3d(${ec * 100}%, ${er * 100}%, 0)`;
      node.rootEl.classList.toggle('is-telegraphing', e.state === 'telegraph');
      node.rootEl.classList.toggle('is-hit-flash', e.hitFlashTimer > 0);
      node.rootEl.classList.toggle('is-chilled', e.chillTimer > 0);

      if (node.lastHp !== e.hp) {
        node.lastHp = e.hp;
        if (e.maxHp <= 6) {
          node.hpWrapEl.replaceChildren();
          for (let k = 0; k < e.maxHp; k++) {
            const pip = document.createElement('span');
            pip.className = `rpg-hp-pip ${k < e.hp ? 'is-full' : 'is-empty'}`;
            node.hpWrapEl.appendChild(pip);
          }
        } else {
          // Compact numeric badge for high-HP scaled enemies (+100% per Boss cleared)
          node.hpWrapEl.innerHTML = `<span class="rpg-hp-num">${e.hp}/${e.maxHp}</span>`;
        }
      }
    }
  }

  _renderOverlaySvg() {
    const parts = [];
    const p = this.engine.player;
    const ready = this.engine.canPlayerActNow();

    // 0A. Biome 4 / 5 / 6 Environmental Hazards & Peón Detonador 3x3 Bombs
    const hz = this.engine.hazardState;
    if (hz) {
      if (hz.type === 'volcano' && hz.squares.length > 0) {
        const isAct = hz.phase === 'active';
        const pulse = 0.65 + Math.sin(this.engine.elapsedSec * 14) * 0.28;
        for (let i = 0; i < hz.squares.length; i++) {
          const sq = hz.squares[i];
          const sx = sq.c * 100;
          const sy = sq.r * 100;
          if (isAct) {
            parts.push(
              `<rect x="${sx + 3}" y="${sy + 3}" width="94" height="94" rx="10" fill="rgba(234, 88, 12, 0.58)" stroke="#fb923c" stroke-width="6" />` +
              `<path d="M ${sx + 18} ${sy + 74} L ${sx + 44} ${sy + 32} L ${sx + 62} ${sy + 54} L ${sx + 82} ${sy + 24}" fill="none" stroke="#fef08a" stroke-width="5" stroke-linecap="round" />`
            );
          } else {
            parts.push(
              `<rect x="${sx + 5}" y="${sy + 5}" width="90" height="90" rx="10" fill="rgba(249, 115, 22, 0.24)" stroke="#f97316" stroke-width="5" stroke-dasharray="12 8" opacity="${pulse.toFixed(2)}" />` +
              `<text x="${sx + 50}" y="${sy + 66}" text-anchor="middle" font-size="44" font-weight="900" fill="#fb923c" stroke="#111" stroke-width="6" paint-order="stroke">!</text>`
            );
          }
        }
      } else if (hz.type === 'abyss' && hz.phase === 'warn') {
        const pulse = 0.55 + Math.sin(this.engine.elapsedSec * 12) * 0.35;
        const fromLeft = hz.dir > 0;
        const edgeX = fromLeft ? 10 : 756;
        const arrow = fromLeft ? '→' : '←';
        parts.push(
          `<rect x="${fromLeft ? 0 : 748}" y="0" width="52" height="800" fill="rgba(45, 212, 191, ${(0.28 * pulse).toFixed(2)})" />`
        );
        for (let row = 0; row < 8; row++) {
          parts.push(
            `<text x="${edgeX + 16}" y="${row * 100 + 64}" text-anchor="middle" font-size="40" font-weight="900" fill="#2dd4bf" stroke="#042f2e" stroke-width="5" paint-order="stroke" opacity="${pulse.toFixed(2)}">${arrow}</text>`
          );
        }
      } else if (hz.type === 'clockwork') {
        const isWarn = hz.phase === 'warn';
        const spin = isWarn ? (this.engine.elapsedSec * 180) % 360 : (this.engine.elapsedSec * 18) % 360;
        parts.push(
          `<g transform="translate(400 400)">` +
          `<circle r="86" fill="${isWarn ? 'rgba(250, 204, 21, 0.22)' : 'rgba(202, 138, 4, 0.12)'}" stroke="${isWarn ? '#facc15' : 'rgba(234, 179, 8, 0.55)'}" stroke-width="${isWarn ? 7 : 4}" stroke-dasharray="22 14" transform="rotate(${spin.toFixed(0)})" />` +
          `<circle r="36" fill="none" stroke="${isWarn ? '#fef08a' : 'rgba(234, 179, 8, 0.45)'}" stroke-width="4" />` +
          (isWarn
            ? `<text x="0" y="14" text-anchor="middle" font-size="42" font-weight="900" fill="#fde047" stroke="#111" stroke-width="5" paint-order="stroke">↻</text>`
            : '') +
          `</g>` +
          `<rect x="303" y="303" width="194" height="194" rx="12" fill="none" stroke="${isWarn ? '#facc15' : 'rgba(234, 179, 8, 0.42)'}" stroke-width="${isWarn ? 6 : 3}" ${isWarn ? '' : 'stroke-dasharray="14 10"'} />`
        );
      }
    }

    // 0A2. Peón Detonador 3x3 countdown bombs
    if (this.engine.pendingDetonations && this.engine.pendingDetonations.length > 0) {
      for (let i = 0; i < this.engine.pendingDetonations.length; i++) {
        const bomb = this.engine.pendingDetonations[i];
        const prog = 1 - Math.max(0, bomb.timer / Math.max(0.01, bomb.duration));
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = bomb.r + dr;
            const nc = bomb.c + dc;
            if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
            parts.push(
              `<rect x="${nc * 100 + 4}" y="${nr * 100 + 4}" width="92" height="92" rx="10" fill="rgba(239, 68, 68, ${(0.22 + prog * 0.32).toFixed(2)})" stroke="#f97316" stroke-width="5" />` +
              `<text x="${nc * 100 + 50}" y="${nr * 100 + 66}" text-anchor="middle" font-size="44" font-weight="900" fill="#fef08a" stroke="#111" stroke-width="6" paint-order="stroke">!</text>`
            );
          }
        }
      }
    }

    // 0A3. Frozen Tiles (3.0s glacial cyan frost squares from La Aguja de Escarcha)
    for (const tile of this.engine.frozenTiles.values()) {
      const fx = tile.c * 100;
      const fy = tile.r * 100;
      const op = Math.min(0.85, 0.35 + (tile.ttl / 3.0) * 0.5);
      parts.push(
        `<rect x="${fx + 3}" y="${fy + 3}" width="94" height="94" rx="8" fill="rgba(56, 189, 248, ${(op * 0.45).toFixed(2)})" stroke="#7dd3fc" stroke-width="4" opacity="${op.toFixed(2)}" />` +
        `<path d="M ${fx + 18} ${fy + 18} L ${fx + 82} ${fy + 82} M ${fx + 82} ${fy + 18} L ${fx + 18} ${fy + 82}" stroke="#e0f2fe" stroke-width="3" opacity="${(op * 0.7).toFixed(2)}" />`
      );
    }

    // 0A4. Friendly Seismic Eruption Embers (2.0s pixel magma cracks that burn enemies)
    if (this.engine.playerEmberTiles && this.engine.playerEmberTiles.size > 0) {
      for (const ember of this.engine.playerEmberTiles.values()) {
        const ex = ember.c * 100;
        const ey = ember.r * 100;
        const op = Math.min(0.92, 0.4 + (ember.ttl / 2.0) * 0.52);
        parts.push(
          `<g shape-rendering="crispEdges" opacity="${op.toFixed(2)}">` +
          `<rect x="${ex + 8}" y="${ey + 8}" width="84" height="84" fill="rgba(124, 45, 18, 0.48)" stroke="#ea580c" stroke-width="4" />` +
          `<rect x="${ex + 20}" y="${ey + 24}" width="18" height="8" fill="#f97316" />` +
          `<rect x="${ex + 34}" y="${ey + 32}" width="12" height="24" fill="#fde047" />` +
          `<rect x="${ex + 46}" y="${ey + 48}" width="26" height="8" fill="#fb923c" />` +
          `<rect x="${ex + 62}" y="${ey + 56}" width="10" height="20" fill="#f97316" />` +
          `</g>`
        );
      }
    }

    // 0B. 1-Hit Breakable Ice Blocks (from El Soberano de la Avalancha)
    for (let i = 0; i < this.engine.iceBlocks.length; i++) {
      const blk = this.engine.iceBlocks[i];
      const bx = blk.c * 100;
      const by = blk.r * 100;
      parts.push(
        `<rect x="${bx + 8}" y="${by + 8}" width="84" height="84" rx="12" fill="rgba(14, 165, 233, 0.78)" stroke="#e0f2fe" stroke-width="5" />` +
        `<polygon points="${bx + 16},${by + 16} ${bx + 54},${by + 16} ${bx + 16},${by + 54}" fill="rgba(255,255,255,0.42)" />` +
        `<path d="M ${bx + 28} ${by + 74} L ${bx + 52} ${by + 48} L ${bx + 72} ${by + 58}" fill="none" stroke="#0c4a6e" stroke-width="4" stroke-linecap="round" />`
      );
    }

    // 0C. Titanic Multi-Square Boss Body & Articulated Weapon
    if (this.engine.boss && this.engine.boss.hp > 0) {
      parts.push(this._renderBossSvg(this.engine.boss));
    }

    // 0D. Boss '!' Danger Squares (high-contrast biome-colored warnings, 100% scalable)
    if (this.engine.boss && this.engine.boss.dangerSquares.length > 0) {
      const b = this.engine.boss;
      const isExec = b.phase === 'execute';
      const pulse = 0.75 + Math.sin(this.engine.elapsedSec * 14) * 0.22;
      for (let i = 0; i < b.dangerSquares.length; i++) {
        const sq = b.dangerSquares[i];
        const sx = sq.c * 100;
        const sy = sq.r * 100;
        const fill = isExec ? b.warnColor : b.warnBg;
        parts.push(
          `<rect x="${sx + 4}" y="${sy + 4}" width="92" height="92" rx="10" fill="${fill}" stroke="${b.warnColor}" stroke-width="${isExec ? 8 : 6}" opacity="${isExec ? 0.92 : pulse.toFixed(2)}" />` +
          `<text x="${sx + 50}" y="${sy + 68}" text-anchor="middle" font-size="54" font-weight="900" fill="${isExec ? '#ffffff' : b.warnColor}" stroke="#111" stroke-width="7" paint-order="stroke">${sq.label || '!'}</text>`
        );
      }
    }

    // 1. Player valid 8-direction target hints (hidden while aiming a spell for visual clarity)
    if (this.aimingSpellSlot === null) {
      const validTargets = this.engine.getPlayerValidTargets();
      for (let i = 0; i < validTargets.length; i++) {
        const sq = validTargets[i];
        const cx = sq.c * 100 + 50;
        const cy = sq.r * 100 + 50;
        const fill = ready ? 'rgba(129, 182, 76, 0.28)' : 'rgba(148, 163, 184, 0.16)';
        const stroke = ready ? 'rgba(163, 230, 53, 0.65)' : 'rgba(148, 163, 184, 0.35)';
        parts.push(`<circle cx="${cx}" cy="${cy}" r="14" fill="${fill}" stroke="${stroke}" stroke-width="3" />`);
      }
    } else {
      // 1B. Active Spell Targeting — Valid Range Hints + Real-Time Hover/Touch AoE Preview
      const spellValidCells = this.engine.getSpellValidTargets(this.aimingSpellSlot);
      for (let i = 0; i < spellValidCells.length; i++) {
        const sq = spellValidCells[i];
        parts.push(
          `<rect x="${sq.c * 100 + 6}" y="${sq.r * 100 + 6}" width="88" height="88" rx="8" fill="rgba(56, 189, 248, 0.14)" stroke="rgba(125, 211, 252, 0.55)" stroke-width="3" stroke-dasharray="10 6" />`
        );
      }

      const activeSlot = this.engine.spellSlots[this.aimingSpellSlot];
      const aimSq =
        this.hoverSquare ||
        (activeSlot?.def?.targetMode === 'self_3x3' ||
        activeSlot?.def?.targetMode === 'self_5x5' ||
        activeSlot?.def?.targetMode === 'self'
          ? { r: p.r, c: p.c }
          : null);

      if (aimSq) {
        const preview = this.engine.getSpellPreview(this.aimingSpellSlot, aimSq.r, aimSq.c);
        if (preview) {
          const accent = preview.valid ? preview.spellDef.color : '#ef4444';
          // Outer soft ring (5x5 gravity pull for Singularidad Arcana / 3x3 counter aura for Égida Cristalina)
          if (preview.pullSquares && preview.pullSquares.length > 0 && preview.valid) {
            for (let i = 0; i < preview.pullSquares.length; i++) {
              const sq = preview.pullSquares[i];
              parts.push(
                `<rect x="${sq.c * 100 + 6}" y="${sq.r * 100 + 6}" width="88" height="88" rx="9" fill="${accent}" fill-opacity="0.14" stroke="${accent}" stroke-width="3" stroke-dasharray="10 6" opacity="0.82" />`
              );
            }
          }
          const fillOp = preview.valid ? '0.34' : '0.26';
          for (let i = 0; i < preview.affectedSquares.length; i++) {
            const sq = preview.affectedSquares[i];
            const isCenter = sq.r === preview.targetR && sq.c === preview.targetC;
            parts.push(
              `<rect x="${sq.c * 100 + 3}" y="${sq.r * 100 + 3}" width="94" height="94" rx="10" fill="${accent}" fill-opacity="${isCenter ? '0.46' : fillOp}" stroke="${accent}" stroke-width="${isCenter ? 7 : 4}" ${preview.valid ? '' : 'stroke-dasharray="12 8"'} />`
            );
          }
        }
      }
    }

    // 1C. Active Égida Cristalina Octagonal Pixel Barrier around the Player
    if (p.aegisTimer > 0) {
      let pr = p.r;
      let pc = p.c;
      if (p.moveAnim) {
        const t = easeOutCubic(p.moveAnim.elapsed / p.moveAnim.duration);
        pr = p.moveAnim.fromR + (p.moveAnim.toR - p.moveAnim.fromR) * t;
        pc = p.moveAnim.fromC + (p.moveAnim.toC - p.moveAnim.fromC) * t;
      }
      const ax = pc * 100 + 50;
      const ay = pr * 100 + 50;
      const stepPulse = Math.floor(this.engine.elapsedSec * 6) % 2 === 0 ? 0.92 : 0.72;
      parts.push(
        `<g transform="translate(${ax.toFixed(1)} ${ay.toFixed(1)})" shape-rendering="crispEdges" opacity="${stepPulse}">` +
        `<polygon points="-22,-46 22,-46 46,-22 46,22 22,46 -22,46 -46,22 -46,-22" fill="rgba(56, 189, 248, 0.24)" stroke="#38bdf8" stroke-width="6" />` +
        `<rect x="-24" y="-44" width="48" height="6" fill="#e0f2fe" />` +
        `<rect x="-24" y="38" width="48" height="6" fill="#0284c7" />` +
        `<rect x="-44" y="-22" width="6" height="44" fill="#7dd3fc" />` +
        `<rect x="38" y="-22" width="6" height="44" fill="#0ea5e9" />` +
        `</g>`
      );
    }

    // 2. Player Input Buffer pre-selected square
    if (p.bufferedTarget) {
      const bx = p.bufferedTarget.c * 100;
      const by = p.bufferedTarget.r * 100;
      parts.push(
        `<rect x="${bx + 6}" y="${by + 6}" width="88" height="88" rx="10" fill="rgba(56, 189, 248, 0.22)" stroke="#38bdf8" stroke-width="6" stroke-dasharray="16 8" />`
      );
    }

    // 3. Illuminated Origin & Destination move frames (Player & Enemies)
    for (let i = 0; i < this.engine.effects.length; i++) {
      const fx = this.engine.effects[i];
      const alpha = Math.max(0, 1 - fx.elapsed / fx.duration);

      if (fx.type === 'move_frame') {
        const isPlayer = fx.owner === 'player';
        const origColor = isPlayer ? '#a3e635' : '#f8fafc';
        const destColor = isPlayer ? '#38bdf8' : '#ef4444';
        parts.push(
          `<rect x="${fx.fromC * 100 + 5}" y="${fx.fromR * 100 + 5}" width="90" height="90" rx="8" fill="none" stroke="${origColor}" stroke-width="6" opacity="${(alpha * 0.9).toFixed(2)}" />` +
          `<rect x="${fx.toC * 100 + 5}" y="${fx.toR * 100 + 5}" width="90" height="90" rx="8" fill="${isPlayer ? 'rgba(56,189,248,0.16)' : 'rgba(239,68,68,0.18)'}" stroke="${destColor}" stroke-width="7" opacity="${alpha.toFixed(2)}" />`
        );
      } else if (fx.type === 'hit_spark') {
        const cx = fx.c * 100 + 50;
        const cy = fx.r * 100 + 50;
        const rad = 18 + (1 - alpha) * 34;
        parts.push(
          `<circle cx="${cx}" cy="${cy}" r="${rad.toFixed(1)}" fill="rgba(250, 204, 21, ${(alpha * 0.4).toFixed(2)})" stroke="#fef08a" stroke-width="6" opacity="${alpha.toFixed(2)}" />`
        );
      } else if (fx.type === 'kill_burst') {
        const cx = fx.c * 100 + 50;
        const cy = fx.r * 100 + 50;
        const rad = 20 + (1 - alpha) * 48;
        parts.push(
          `<circle cx="${cx}" cy="${cy}" r="${rad.toFixed(1)}" fill="rgba(239, 68, 68, ${(alpha * 0.35).toFixed(2)})" stroke="#f87171" stroke-width="8" stroke-dasharray="18 10" opacity="${alpha.toFixed(2)}" />`
        );
      } else if (fx.type === 'spell_cell_fx') {
        const col = fx.color || '#38bdf8';
        parts.push(
          `<rect x="${fx.c * 100 + 6}" y="${fx.r * 100 + 6}" width="88" height="88" shape-rendering="crispEdges" fill="${col}" fill-opacity="${(alpha * 0.32).toFixed(2)}" stroke="${col}" stroke-width="4" opacity="${alpha.toFixed(2)}" />`
        );
      } else if (fx.type === 'spell_fireball') {
        const t = Math.min(1, fx.elapsed / fx.duration);
        const step = Math.floor(t * 5); // 5 stepped pixel frames
        const cx = fx.toC * 100 + 50;
        const cy = fx.toR * 100 + 50;
        if (t < 0.42) {
          const p = Math.floor((t / 0.42) * 4) / 4;
          const x = (fx.fromC * 100 + 50) + (cx - (fx.fromC * 100 + 50)) * p;
          const y = (fx.fromR * 100 + 50) + (cy - (fx.fromR * 100 + 50)) * p;
          parts.push(
            `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)})" shape-rendering="crispEdges">` +
            `<rect x="-24" y="-24" width="48" height="48" fill="#ea580c" />` +
            `<rect x="-16" y="-16" width="32" height="32" fill="#f97316" />` +
            `<rect x="-8" y="-8" width="16" height="16" fill="#fef08a" />` +
            `</g>`
          );
        } else {
          const rad = 52 + step * 22;
          parts.push(
            `<g transform="translate(${cx} ${cy})" shape-rendering="crispEdges" opacity="${alpha.toFixed(2)}">` +
            `<rect x="${-rad}" y="${-rad}" width="${rad * 2}" height="${rad * 2}" fill="#ea580c" fill-opacity="0.45" stroke="#fb923c" stroke-width="8" />` +
            `<rect x="${-rad * 0.6}" y="${-rad * 0.6}" width="${rad * 1.2}" height="${rad * 1.2}" fill="#fde047" fill-opacity="0.65" />` +
            `<rect x="-20" y="-20" width="40" height="40" fill="#ffffff" />` +
            `</g>`
          );
        }
      } else if (fx.type === 'spell_frost_lance') {
        const t = Math.min(1, fx.elapsed / fx.duration);
        const cx = fx.c * 100 + 50;
        const cy = fx.r * 100 + 50;
        const dropY = t < 0.35 ? -130 * (1 - t / 0.35) : 0;
        const ext = t >= 0.3 ? Math.floor(((t - 0.3) / 0.7) * 4) * 28 : 0;
        parts.push(
          `<g transform="translate(${cx} ${(cy + dropY).toFixed(0)})" shape-rendering="crispEdges" opacity="${alpha.toFixed(2)}">` +
          `<rect x="-12" y="-56" width="24" height="84" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="4" />` +
          `<rect x="-6" y="-44" width="12" height="60" fill="#ffffff" />` +
          `</g>` +
          (ext > 0
            ? `<g transform="translate(${cx} ${cy})" shape-rendering="crispEdges" opacity="${alpha.toFixed(2)}">` +
              `<rect x="${-20 - ext}" y="-14" width="${40 + ext * 2}" height="28" fill="#38bdf8" fill-opacity="0.6" stroke="#e0f2fe" stroke-width="4" />` +
              `<rect x="-14" y="${-20 - ext}" width="28" height="${40 + ext * 2}" fill="#38bdf8" fill-opacity="0.6" stroke="#e0f2fe" stroke-width="4" />` +
              `</g>`
            : '')
        );
      } else if (fx.type === 'spell_slash') {
        const col = fx.color || '#38bdf8';
        const sqs = fx.affectedSquares || [];
        for (let k = 0; k < sqs.length; k++) {
          const sx = sqs[k].c * 100 + 50;
          const sy = sqs[k].r * 100 + 50;
          parts.push(
            `<g transform="translate(${sx} ${sy})" shape-rendering="crispEdges" opacity="${alpha.toFixed(2)}">` +
            `<rect x="-38" y="-10" width="76" height="20" fill="${col}" transform="rotate(-45)" />` +
            `<rect x="-32" y="-4" width="64" height="8" fill="#ffffff" transform="rotate(-45)" />` +
            `</g>`
          );
        }
      } else if (fx.type === 'spell_ethereal_ghost') {
        const gx = fx.fromC * 100;
        const gy = fx.fromR * 100;
        const dx = fx.toC * 100 + 50;
        const dy = fx.toR * 100 + 50;
        parts.push(
          `<g transform="translate(${gx + 14} ${gy + 12})" shape-rendering="crispEdges" opacity="${(alpha * 0.85).toFixed(2)}">` +
          `<rect x="16" y="8" width="40" height="28" fill="#22d3ee" />` +
          `<rect x="12" y="36" width="48" height="32" fill="#06b6d4" />` +
          `<rect x="22" y="16" width="28" height="8" fill="#ffffff" />` +
          `</g>` +
          `<g transform="translate(${dx} ${dy})" shape-rendering="crispEdges" opacity="${alpha.toFixed(2)}">` +
          `<rect x="-36" y="-8" width="72" height="16" fill="#a5f3fc" />` +
          `<rect x="-8" y="-36" width="16" height="72" fill="#ffffff" />` +
          `</g>`
        );
      } else if (fx.type === 'spell_repulse_ring') {
        const t = Math.min(1, fx.elapsed / fx.duration);
        const step = Math.floor(t * 4) + 1;
        const rad = step * 34 * (fx.scale || 1);
        const cx = fx.c * 100 + 50;
        const cy = fx.r * 100 + 50;
        const col = fx.color || '#38bdf8';
        parts.push(
          `<g transform="translate(${cx} ${cy})" shape-rendering="crispEdges" opacity="${alpha.toFixed(2)}">` +
          `<rect x="${-rad}" y="${-rad}" width="${rad * 2}" height="${rad * 2}" fill="none" stroke="${col}" stroke-width="10" />` +
          `<rect x="${-rad + 10}" y="${-rad + 10}" width="${Math.max(8, rad * 2 - 20)}" height="${Math.max(8, rad * 2 - 20)}" fill="none" stroke="#ffffff" stroke-width="4" />` +
          `</g>`
        );
      } else if (fx.type === 'spell_solar_pillar') {
        const cx = fx.c * 100 + 50;
        const cy = fx.r * 100 + 50;
        parts.push(
          `<g shape-rendering="crispEdges" opacity="${alpha.toFixed(2)}">` +
          `<rect x="${cx - 38}" y="0" width="76" height="${cy + 50}" fill="#facc15" fill-opacity="0.45" />` +
          `<rect x="${cx - 16}" y="0" width="32" height="${cy + 50}" fill="#ffffff" fill-opacity="0.75" />` +
          `<rect x="${Math.max(0, cx - 300)}" y="${cy - 22}" width="600" height="44" fill="#fde047" fill-opacity="0.48" />` +
          `</g>`
        );
      } else if (fx.type === 'spell_singularity') {
        const t = Math.min(1, fx.elapsed / fx.duration);
        const cx = fx.c * 100 + 50;
        const cy = fx.r * 100 + 50;
        const rot = Math.floor(t * 8) * 45;
        const rad = t < 0.65 ? 95 - t * 80 : 120 * ((t - 0.65) / 0.35 + 0.3);
        parts.push(
          `<g transform="translate(${cx} ${cy})" shape-rendering="crispEdges" opacity="${alpha.toFixed(2)}">` +
          `<rect x="${-rad.toFixed(0)}" y="${-rad.toFixed(0)}" width="${(rad * 2).toFixed(0)}" height="${(rad * 2).toFixed(0)}" fill="${t < 0.65 ? 'rgba(88, 28, 135, 0.55)' : 'rgba(168, 85, 247, 0.65)'}" stroke="#e879f9" stroke-width="8" transform="rotate(${rot})" />` +
          `<rect x="-26" y="-26" width="52" height="52" fill="#09090b" stroke="#c084fc" stroke-width="6" />` +
          `<rect x="-10" y="-10" width="20" height="20" fill="#ffffff" />` +
          `</g>`
        );
      } else if (fx.type === 'spell_leviathan_wave') {
        const t = Math.min(1, fx.elapsed / fx.duration);
        const pos = Math.floor(t * 5) * 160;
        if (fx.isRow) {
          const ry = fx.index * 100;
          parts.push(
            `<g shape-rendering="crispEdges" opacity="${alpha.toFixed(2)}">` +
            `<rect x="0" y="${ry + 12}" width="800" height="76" fill="rgba(6, 182, 212, 0.42)" />` +
            `<rect x="${pos}" y="${ry + 6}" width="160" height="88" fill="#22d3ee" stroke="#ffffff" stroke-width="6" />` +
            `<rect x="${pos + 24}" y="${ry + 18}" width="40" height="16" fill="#ffffff" />` +
            `</g>`
          );
        } else {
          const cx = fx.index * 100;
          parts.push(
            `<g shape-rendering="crispEdges" opacity="${alpha.toFixed(2)}">` +
            `<rect x="${cx + 12}" y="0" width="76" height="800" fill="rgba(6, 182, 212, 0.42)" />` +
            `<rect x="${cx + 6}" y="${pos}" width="88" height="160" fill="#22d3ee" stroke="#ffffff" stroke-width="6" />` +
            `<rect x="${cx + 18}" y="${pos + 24}" width="16" height="40" fill="#ffffff" />` +
            `</g>`
          );
        }
      } else if (fx.type === 'spell_aegis_shatter') {
        const t = Math.min(1, fx.elapsed / fx.duration);
        const dist = 28 + Math.floor(t * 4) * 26;
        const cx = fx.c * 100 + 50;
        const cy = fx.r * 100 + 50;
        const dirs = [[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]];
        const shards = dirs
          .map(([dx, dy]) => `<rect x="${(dx * dist - 8).toFixed(0)}" y="${(dy * dist - 8).toFixed(0)}" width="16" height="16" fill="#7dd3fc" stroke="#ffffff" stroke-width="3" />`)
          .join('');
        parts.push(
          `<g transform="translate(${cx} ${cy})" shape-rendering="crispEdges" opacity="${alpha.toFixed(2)}">${shards}</g>`
        );
      }
    }

    // 4. All 6 Distinct Enemy Telegraphs (0.60s - 0.70s prior to 0.20s fixed travel)
    for (let i = 0; i < this.engine.enemies.length; i++) {
      const e = this.engine.enemies[i];
      if (e.state !== 'telegraph') continue;

      const prog = 1 - Math.max(0, e.stateTimer / Math.max(0.01, e.telegraphSec));
      const pulse = 0.55 + Math.sin(prog * Math.PI * 5) * 0.35;
      const fx = e.fromC * 100 + 50;
      const fy = e.fromR * 100 + 50;
      const tx = e.toC * 100 + 50;
      const ty = e.toR * 100 + 50;

      if (e.telegraphStyle === 'pawn') {
        // Peón Vanguardia: white origin frame + red pulse & short arrow on dest
        const dx = tx - fx;
        const dy = ty - fy;
        const len = Math.hypot(dx, dy) || 1;
        const ux = dx / len;
        const uy = dy / len;
        const ax1 = fx + ux * 22;
        const ay1 = fy + uy * 22;
        const ax2 = tx - ux * 18;
        const ay2 = ty - uy * 18;
        const px = -uy * 11;
        const py = ux * 11;
        parts.push(
          `<rect x="${e.fromC * 100 + 5}" y="${e.fromR * 100 + 5}" width="90" height="90" rx="8" fill="none" stroke="#ffffff" stroke-width="6" opacity="0.92" />` +
          `<rect x="${e.toC * 100 + 6}" y="${e.toR * 100 + 6}" width="88" height="88" rx="8" fill="rgba(239, 68, 68, ${(0.22 + pulse * 0.25).toFixed(2)})" stroke="#ef4444" stroke-width="6" />` +
          `<line x1="${ax1}" y1="${ay1}" x2="${ax2}" y2="${ay2}" stroke="#fca5a5" stroke-width="8" stroke-linecap="round" />` +
          `<polygon points="${tx - ux * 8},${ty - uy * 8} ${ax2 + px},${ay2 + py} ${ax2 - px},${ay2 - py}" fill="#ef4444" />`
        );
      } else if (e.telegraphStyle === 'knight') {
        // Caballo Acechador: amber dashed arc + orange target ring
        const mx = (fx + tx) / 2;
        const my = (fy + ty) / 2 - 58;
        parts.push(
          `<rect x="${e.fromC * 100 + 6}" y="${e.fromR * 100 + 6}" width="88" height="88" rx="8" fill="none" stroke="#fbbf24" stroke-width="5" opacity="0.85" />` +
          `<path d="M ${fx} ${fy} Q ${mx} ${my} ${tx} ${ty}" fill="none" stroke="#f59e0b" stroke-width="8" stroke-dasharray="16 12" stroke-linecap="round" />` +
          `<circle cx="${tx}" cy="${ty}" r="${(30 + prog * 10).toFixed(1)}" fill="rgba(249, 115, 22, 0.22)" stroke="#f97316" stroke-width="7" />` +
          `<circle cx="${tx}" cy="${ty}" r="11" fill="#fb923c" opacity="${pulse.toFixed(2)}" />`
        );
      } else if (e.telegraphStyle === 'rook') {
        // Torre Ariete: continuous translucent red orthogonal lane
        parts.push(
          `<rect x="${e.fromC * 100 + 5}" y="${e.fromR * 100 + 5}" width="90" height="90" rx="8" fill="none" stroke="#fca5a5" stroke-width="5" />`
        );
        for (let k = 0; k < e.pathSquares.length; k++) {
          const sq = e.pathSquares[k];
          const isDest = sq.r === e.toR && sq.c === e.toC;
          parts.push(
            `<rect x="${sq.c * 100 + 4}" y="${sq.r * 100 + 4}" width="92" height="92" rx="6" fill="rgba(220, 38, 38, ${(isDest ? 0.36 + prog * 0.2 : 0.22).toFixed(2)})" stroke="${isDest ? '#ef4444' : 'rgba(248,113,113,0.45)'}" stroke-width="${isDest ? 6 : 2}" />`
          );
        }
        parts.push(
          `<line x1="${fx}" y1="${fy}" x2="${tx}" y2="${ty}" stroke="rgba(248, 113, 113, 0.85)" stroke-width="14" stroke-linecap="round" />`
        );
      } else if (e.telegraphStyle === 'bishop') {
        // Alfil Francotirador: red diagonal laser beam + X reticle
        parts.push(
          `<rect x="${e.fromC * 100 + 6}" y="${e.fromR * 100 + 6}" width="88" height="88" rx="8" fill="none" stroke="#fca5a5" stroke-width="5" />` +
          `<line x1="${fx}" y1="${fy}" x2="${tx}" y2="${ty}" stroke="rgba(239, 68, 68, 0.35)" stroke-width="20" stroke-linecap="round" />` +
          `<line x1="${fx}" y1="${fy}" x2="${tx}" y2="${ty}" stroke="#ef4444" stroke-width="7" stroke-linecap="round" />` +
          `<circle cx="${tx}" cy="${ty}" r="34" fill="rgba(220, 38, 38, 0.18)" stroke="#ef4444" stroke-width="5" />` +
          `<line x1="${tx - 24}" y1="${ty - 24}" x2="${tx + 24}" y2="${ty + 24}" stroke="#fecaca" stroke-width="6" stroke-linecap="round" />` +
          `<line x1="${tx + 24}" y1="${ty - 24}" x2="${tx - 24}" y2="${ty + 24}" stroke="#fecaca" stroke-width="6" stroke-linecap="round" />`
        );
      } else if (e.telegraphStyle === 'superpawn') {
        // Superpeón Escudado: golden origin outline + red clash icon on dest
        parts.push(
          `<rect x="${e.fromC * 100 + 4}" y="${e.fromR * 100 + 4}" width="92" height="92" rx="10" fill="rgba(250, 204, 21, 0.14)" stroke="#facc15" stroke-width="7" />` +
          `<rect x="${e.toC * 100 + 6}" y="${e.toR * 100 + 6}" width="88" height="88" rx="10" fill="rgba(220, 38, 38, ${(0.24 + pulse * 0.22).toFixed(2)})" stroke="#ef4444" stroke-width="6" />` +
          `<polygon points="${tx},${ty - 26} ${tx + 8},${ty - 8} ${tx + 26},${ty} ${tx + 8},${ty + 8} ${tx},${ty + 26} ${tx - 8},${ty + 8} ${tx - 26},${ty} ${tx - 8},${ty - 8}" fill="#ef4444" stroke="#fef08a" stroke-width="4" />`
        );
      } else if (e.telegraphStyle === 'griffin') {
        // Grifo Errante: purple-red ghost silhouette + violet-crimson ring
        const mx = (fx + tx) / 2;
        const my = (fy + ty) / 2 - 64;
        parts.push(
          `<rect x="${e.fromC * 100 + 6}" y="${e.fromR * 100 + 6}" width="88" height="88" rx="8" fill="none" stroke="#c084fc" stroke-width="5" />` +
          `<path d="M ${fx} ${fy} Q ${mx} ${my} ${tx} ${ty}" fill="none" stroke="#a855f7" stroke-width="6" stroke-dasharray="14 10" opacity="0.8" />` +
          `<circle cx="${tx}" cy="${ty}" r="${(34 + prog * 8).toFixed(1)}" fill="rgba(168, 85, 247, 0.22)" stroke="#e11d48" stroke-width="7" />` +
          `<path d="M ${tx} ${ty - 26} L ${tx + 22} ${ty + 14} L ${tx} ${ty + 4} L ${tx - 22} ${ty + 14} Z" fill="rgba(192, 132, 252, 0.55)" stroke="#f43f5e" stroke-width="4" />`
        );
      } else if (e.telegraphStyle === 'dragon_bishop') {
        // Alfil Dragón: volcanic amber-crimson beam or cross step
        parts.push(
          `<rect x="${e.fromC * 100 + 5}" y="${e.fromR * 100 + 5}" width="90" height="90" rx="8" fill="none" stroke="#fb923c" stroke-width="5" />` +
          `<line x1="${fx}" y1="${fy}" x2="${tx}" y2="${ty}" stroke="rgba(249, 115, 22, 0.42)" stroke-width="18" stroke-linecap="round" />` +
          `<line x1="${fx}" y1="${fy}" x2="${tx}" y2="${ty}" stroke="#f97316" stroke-width="6" stroke-linecap="round" />` +
          `<rect x="${e.toC * 100 + 6}" y="${e.toR * 100 + 6}" width="88" height="88" rx="8" fill="rgba(249, 115, 22, 0.28)" stroke="#fb923c" stroke-width="6" />`
        );
      } else if (e.telegraphStyle === 'chancellor') {
        // Canciller Devastador: alternates Rook lane or Knight arc
        const isSlide = e.pathSquares && e.pathSquares.length > 1;
        if (isSlide) {
          parts.push(
            `<rect x="${e.fromC * 100 + 5}" y="${e.fromR * 100 + 5}" width="90" height="90" rx="8" fill="none" stroke="#f87171" stroke-width="5" />` +
            `<line x1="${fx}" y1="${fy}" x2="${tx}" y2="${ty}" stroke="rgba(239, 68, 68, 0.75)" stroke-width="16" stroke-linecap="round" />` +
            `<rect x="${e.toC * 100 + 5}" y="${e.toR * 100 + 5}" width="90" height="90" rx="8" fill="rgba(220, 38, 38, 0.34)" stroke="#ef4444" stroke-width="6" />`
          );
        } else {
          const mx = (fx + tx) / 2;
          const my = (fy + ty) / 2 - 58;
          parts.push(
            `<rect x="${e.fromC * 100 + 6}" y="${e.fromR * 100 + 6}" width="88" height="88" rx="8" fill="none" stroke="#fbbf24" stroke-width="5" />` +
            `<path d="M ${fx} ${fy} Q ${mx} ${my} ${tx} ${ty}" fill="none" stroke="#f59e0b" stroke-width="8" stroke-dasharray="16 10" />` +
            `<circle cx="${tx}" cy="${ty}" r="32" fill="rgba(245, 158, 11, 0.25)" stroke="#f97316" stroke-width="6" />`
          );
        }
      } else if (e.telegraphStyle === 'hunter_queen') {
        // Dama Cazadora: razor-thin crimson targeting laser across 8 dirs
        parts.push(
          `<rect x="${e.fromC * 100 + 6}" y="${e.fromR * 100 + 6}" width="88" height="88" rx="8" fill="none" stroke="#f43f5e" stroke-width="5" />` +
          `<line x1="${fx}" y1="${fy}" x2="${tx}" y2="${ty}" stroke="rgba(244, 63, 94, 0.34)" stroke-width="14" stroke-linecap="round" />` +
          `<line x1="${fx}" y1="${fy}" x2="${tx}" y2="${ty}" stroke="#fb7185" stroke-width="4" stroke-linecap="round" />` +
          `<circle cx="${tx}" cy="${ty}" r="30" fill="rgba(225, 29, 72, 0.22)" stroke="#f43f5e" stroke-width="5" />`
        );
      } else if (e.telegraphStyle === 'emperor') {
        // Emperador Centinela: royal gold-crimson line or Camel arc
        const isSlide = e.pathSquares && e.pathSquares.length > 1;
        parts.push(
          `<rect x="${e.fromC * 100 + 4}" y="${e.fromR * 100 + 4}" width="92" height="92" rx="10" fill="rgba(250, 204, 21, 0.14)" stroke="#facc15" stroke-width="6" />` +
          (isSlide
            ? `<line x1="${fx}" y1="${fy}" x2="${tx}" y2="${ty}" stroke="#facc15" stroke-width="9" stroke-linecap="round" opacity="0.85" />`
            : `<path d="M ${fx} ${fy} Q ${(fx + tx) / 2} ${(fy + ty) / 2 - 70} ${tx} ${ty}" fill="none" stroke="#facc15" stroke-width="7" stroke-dasharray="14 10" />`) +
          `<rect x="${e.toC * 100 + 5}" y="${e.toR * 100 + 5}" width="90" height="90" rx="10" fill="rgba(239, 68, 68, 0.32)" stroke="#fde047" stroke-width="6" />`
        );
      } else if (e.telegraphStyle === 'detonator') {
        // Peón Detonador: pulsing hazard orange frame
        parts.push(
          `<rect x="${e.fromC * 100 + 6}" y="${e.fromR * 100 + 6}" width="88" height="88" rx="8" fill="rgba(249, 115, 22, 0.18)" stroke="#fb923c" stroke-width="5" />` +
          `<rect x="${e.toC * 100 + 6}" y="${e.toR * 100 + 6}" width="88" height="88" rx="8" fill="rgba(239, 68, 68, ${(0.24 + pulse * 0.25).toFixed(2)})" stroke="#f97316" stroke-width="6" />`
        );
      } else if (e.telegraphStyle === 'wraith') {
        // Espectro Real: translucent cyan-violet spectral dash trail
        parts.push(
          `<rect x="${e.fromC * 100 + 6}" y="${e.fromR * 100 + 6}" width="88" height="88" rx="10" fill="rgba(56, 189, 248, 0.16)" stroke="#38bdf8" stroke-width="5" stroke-dasharray="10 6" />` +
          `<line x1="${fx}" y1="${fy}" x2="${tx}" y2="${ty}" stroke="rgba(168, 85, 247, 0.7)" stroke-width="14" stroke-linecap="round" />` +
          `<rect x="${e.toC * 100 + 6}" y="${e.toR * 100 + 6}" width="88" height="88" rx="10" fill="rgba(168, 85, 247, 0.28)" stroke="#38bdf8" stroke-width="6" />`
        );
      }

      // Elite (5+ HP) double-outline telegraph frame for clear visual hierarchy
      if (e.maxHp >= 5) {
        parts.push(
          `<rect x="${e.toC * 100 + 1}" y="${e.toR * 100 + 1}" width="98" height="98" rx="11" fill="none" stroke="#fde047" stroke-width="3" stroke-dasharray="14 8" opacity="0.9" />`
        );
      }
    }

    // 4B. Active Stun Indicators (stepped pixel stars orbiting over stunned enemies & Bosses)
    const stunStep = Math.floor(this.engine.elapsedSec * 8) * 45;
    for (let i = 0; i < this.engine.enemies.length; i++) {
      const e = this.engine.enemies[i];
      if (!(e.stunTimer > 0)) continue;
      const cx = e.c * 100 + 50;
      const cy = e.r * 100 + 24;
      parts.push(
        `<g transform="translate(${cx} ${cy})" shape-rendering="crispEdges">` +
        `<g transform="rotate(${stunStep})">` +
        `<rect x="-26" y="-5" width="10" height="10" fill="#fde047" stroke="#111" stroke-width="2" />` +
        `<rect x="16" y="-5" width="10" height="10" fill="#ffffff" stroke="#111" stroke-width="2" />` +
        `<rect x="-5" y="-20" width="10" height="10" fill="#facc15" stroke="#111" stroke-width="2" />` +
        `</g></g>`
      );
    }
    if (this.engine.boss && this.engine.boss.hp > 0 && this.engine.boss.stunTimer > 0) {
      const b = this.engine.boss;
      const bcx = (b.x + b.width / 2) * 100;
      const bcy = (b.y + b.height / 2) * 100;
      const br = Math.max(b.width, b.height) * 44;
      parts.push(
        `<g transform="translate(${bcx.toFixed(1)} ${bcy.toFixed(1)})" shape-rendering="crispEdges">` +
        `<circle r="${br.toFixed(1)}" fill="rgba(250, 204, 21, 0.14)" stroke="#facc15" stroke-width="7" stroke-dasharray="22 14" transform="rotate(${stunStep})" />` +
        `<text x="0" y="${(-b.height * 46).toFixed(1)}" text-anchor="middle" font-size="34" font-weight="900" fill="#fde047" stroke="#111" stroke-width="6" paint-order="stroke">✦ ATURDIDO</text>` +
        `</g>`
      );
    }

    // 5. Floating combat text (damage / KB / Shield)
    for (let i = 0; i < this.engine.effects.length; i++) {
      const fx = this.engine.effects[i];
      if (fx.type !== 'floating_text') continue;
      const t = Math.min(1, fx.elapsed / fx.duration);
      const x = fx.c * 100 + 50;
      const y = fx.r * 100 + 36 - t * 34;
      const op = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);
      parts.push(
        `<text x="${x}" y="${y.toFixed(1)}" text-anchor="middle" font-size="28" font-weight="900" fill="${fx.color || '#fff'}" stroke="#111" stroke-width="5" paint-order="stroke" opacity="${op.toFixed(2)}">${fx.text}</text>`
      );
    }

    this.overlaySvg.innerHTML = parts.join('');
  }

  _renderBossSvg(b) {
    const bx = b.x * 100;
    const by = b.y * 100;
    const bw = b.width * 100;
    const bh = b.height * 100;
    const cx = bx + bw / 2;
    const cy = by + bh / 2;
    const bodyOp = b.phase === 'warn' ? 0.72 : 0.98;
    const flash = b.hitFlashTimer > 0;
    const tSec = this.engine.elapsedSec;

    const swing =
      b.phase === 'warn'
        ? -32 * b.weaponProgress
        : b.phase === 'execute'
          ? -32 + 96 * easeOutCubic(b.weaponProgress)
          : Math.sin(tSec * 2.4) * 5;

    const defs = `
      <defs>
        <linearGradient id="rpg-stone-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#71717a"/><stop offset="50%" stop-color="#3f3f46"/><stop offset="100%" stop-color="#18181b"/>
        </linearGradient>
        <linearGradient id="rpg-iron-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#d4d4d8"/><stop offset="45%" stop-color="#52525b"/><stop offset="100%" stop-color="#18181b"/>
        </linearGradient>
        <linearGradient id="rpg-gold-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fef08a"/><stop offset="45%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#78350f"/>
        </linearGradient>
        <linearGradient id="rpg-dune-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#d97706"/><stop offset="55%" stop-color="#92400e"/><stop offset="100%" stop-color="#451a03"/>
        </linearGradient>
        <linearGradient id="rpg-ice-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#e0f2fe"/><stop offset="42%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#0c4a6e"/>
        </linearGradient>
        <linearGradient id="rpg-frost-armor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#bae6fd"/><stop offset="45%" stop-color="#0369a1"/><stop offset="100%" stop-color="#0f172a"/>
        </linearGradient>
        <radialGradient id="rpg-sun-core" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#ffffff"/><stop offset="45%" stop-color="#fde047"/><stop offset="100%" stop-color="#ea580c"/>
        </radialGradient>
        <linearGradient id="rpg-magma-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#451a03"/><stop offset="50%" stop-color="#292524"/><stop offset="100%" stop-color="#0c0a09"/>
        </linearGradient>
        <linearGradient id="rpg-abyss-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#115e59"/><stop offset="55%" stop-color="#0f172a"/><stop offset="100%" stop-color="#020617"/>
        </linearGradient>
        <linearGradient id="rpg-brass-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fde047"/><stop offset="45%" stop-color="#ca8a04"/><stop offset="100%" stop-color="#422006"/>
        </linearGradient>
      </defs>
    `;

    const out = [defs, `<g opacity="${bodyOp}" ${flash ? 'filter="brightness(1.9)"' : ''}>`];

    if (b.visualTheme === 'siege_wall') {
      // 1. Nvl 5 — EL MURO DE ASEDIO (4x2): Fortified Rook Bastion + Riveted Iron + Chained Ram
      out.push(
        // Drop shadow
        `<rect x="${bx + 8}" y="${by + 16}" width="${bw - 16}" height="${bh - 10}" rx="14" fill="rgba(0,0,0,0.45)" />` +
        // Main fortress stone body
        `<rect x="${bx + 8}" y="${by + 24}" width="${bw - 16}" height="${bh - 34}" rx="10" fill="url(#rpg-stone-g)" stroke="#111" stroke-width="6" />` +
        // Crenellated rook battlements along top
        `<path d="M ${bx + 10} ${by + 28} L ${bx + 10} ${by + 4} L ${bx + 68} ${by + 4} L ${bx + 68} ${by + 22} L ${bx + 108} ${by + 22} L ${bx + 108} ${by + 4} L ${bx + 178} ${by + 4} L ${bx + 178} ${by + 22} L ${bx + 222} ${by + 22} L ${bx + 222} ${by + 4} L ${bx + 292} ${by + 4} L ${bx + 292} ${by + 22} L ${bx + 332} ${by + 22} L ${bx + 332} ${by + 4} L ${bx + bw - 10} ${by + 4} L ${bx + bw - 10} ${by + 28} Z" fill="url(#rpg-stone-g)" stroke="#111" stroke-width="6" stroke-linejoin="round" />` +
        // Riveted iron bands & masonry seams
        `<rect x="${bx + 14}" y="${by + 64}" width="${bw - 28}" height="24" fill="url(#rpg-iron-g)" stroke="#111" stroke-width="4" />` +
        `<rect x="${bx + 14}" y="${by + bh - 44}" width="${bw - 28}" height="20" fill="url(#rpg-iron-g)" stroke="#111" stroke-width="4" />` +
        `<circle cx="${bx + 34}" cy="${by + 76}" r="5" fill="#e4e4e7" stroke="#111" stroke-width="2" />` +
        `<circle cx="${bx + 115}" cy="${by + 76}" r="5" fill="#e4e4e7" stroke="#111" stroke-width="2" />` +
        `<circle cx="${bx + 285}" cy="${by + 76}" r="5" fill="#e4e4e7" stroke="#111" stroke-width="2" />` +
        `<circle cx="${bx + bw - 34}" cy="${by + 76}" r="5" fill="#e4e4e7" stroke="#111" stroke-width="2" />` +
        // Glowing furnace eye slits
        `<rect x="${cx - 64}" y="${by + 104}" width="42" height="16" rx="4" fill="#ef4444" stroke="#111" stroke-width="4" />` +
        `<rect x="${cx + 22}" y="${by + 104}" width="42" height="16" rx="4" fill="#ef4444" stroke="#111" stroke-width="4" />`
      );
      // Articulated Chained Front Battering Ram
      const ramOff =
        b.phase === 'warn'
          ? -22 * b.weaponProgress
          : b.phase === 'execute'
            ? -22 + 64 * easeOutCubic(b.weaponProgress)
            : Math.sin(tSec * 2.5) * 4;
      out.push(
        `<g transform="translate(0, ${ramOff.toFixed(1)})">` +
        `<line x1="${bx + 76}" y1="${by + bh - 34}" x2="${bx + 76}" y2="${by + bh + 6}" stroke="#d4d4d8" stroke-width="8" stroke-dasharray="10 6" />` +
        `<line x1="${bx + bw - 76}" y1="${by + bh - 34}" x2="${bx + bw - 76}" y2="${by + bh + 6}" stroke="#d4d4d8" stroke-width="8" stroke-dasharray="10 6" />` +
        `<rect x="${bx + 36}" y="${by + bh - 12}" width="${bw - 72}" height="34" rx="10" fill="url(#rpg-iron-g)" stroke="#111" stroke-width="6" />` +
        `<polygon points="${cx - 58},${by + bh + 20} ${cx},${by + bh + 52} ${cx + 58},${by + bh + 20}" fill="#b91c1c" stroke="#111" stroke-width="6" stroke-linejoin="round" />` +
        `<polygon points="${cx - 24},${by + bh + 22} ${cx},${by + bh + 44} ${cx + 24},${by + bh + 22}" fill="#fca5a5" opacity="0.65" />` +
        `</g>`
      );
    } else if (b.visualTheme === 'checkered_goliath') {
      // 2. Nvl 10 — EL GOLIAT AJEDREZADO (3x4): Dark Colossus + Pawn Helm + 1x3 Tower Shield + Golden Trident
      out.push(
        // Armored dark colossus torso (right 2x4 columns)
        `<rect x="${bx + 86}" y="${by + 88}" width="${bw - 98}" height="${bh - 102}" rx="18" fill="url(#rpg-stone-g)" stroke="#111" stroke-width="7" />` +
        // Checkered breastplate inlay
        `<rect x="${bx + 114}" y="${by + 136}" width="54" height="54" fill="#18181b" stroke="#111" stroke-width="4" />` +
        `<rect x="${bx + 168}" y="${by + 136}" width="54" height="54" fill="#e4e4e7" stroke="#111" stroke-width="4" />` +
        `<rect x="${bx + 114}" y="${by + 190}" width="54" height="54" fill="#e4e4e7" stroke="#111" stroke-width="4" />` +
        `<rect x="${bx + 168}" y="${by + 190}" width="54" height="54" fill="#18181b" stroke="#111" stroke-width="4" />` +
        // Monumental Pawn Helm on top
        `<circle cx="${bx + 170}" cy="${by + 58}" r="48" fill="url(#rpg-iron-g)" stroke="#111" stroke-width="7" />` +
        `<path d="M ${bx + 128} ${by + 58} L ${bx + 212} ${by + 58} L ${bx + 200} ${by + 74} L ${bx + 140} ${by + 74} Z" fill="#ef4444" stroke="#111" stroke-width="5" />` +
        `<rect x="${bx + 132}" y="${by + 96}" width="76" height="18" rx="6" fill="url(#rpg-gold-g)" stroke="#111" stroke-width="5" />`
      );
      // Gigantic Crowned Tower Shield on left 1x3 flank
      if (b.bodyCollisionActive) {
        out.push(
          `<path d="M ${bx + 6} ${by + 28} L ${bx + 6} ${by + 6} L ${bx + 32} ${by + 6} L ${bx + 32} ${by + 20} L ${bx + 48} ${by + 20} L ${bx + 48} ${by + 6} L ${bx + 74} ${by + 6} L ${bx + 74} ${by + 20} L ${bx + 94} ${by + 20} L ${bx + 94} ${by + 250} L ${bx + 50} ${by + 296} L ${bx + 6} ${by + 250} Z" fill="url(#rpg-gold-g)" stroke="#111" stroke-width="7" stroke-linejoin="round" />` +
          `<path d="M ${bx + 22} ${by + 46} L ${bx + 78} ${by + 46} L ${bx + 78} ${by + 236} L ${bx + 50} ${by + 268} L ${bx + 22} ${by + 236} Z" fill="#27272a" stroke="#fef08a" stroke-width="4" />` +
          `<path d="M ${bx + 50} ${by + 64} L ${bx + 50} ${by + 244} M ${bx + 30} ${by + 132} L ${bx + 70} ${by + 132}" stroke="#facc15" stroke-width="7" stroke-linecap="round" />`
        );
      }
      // Articulated Golden Halberd-Trident on right arm
      const armX = bx + bw - 14;
      const armY = by + bh * 0.45;
      out.push(
        `<g transform="rotate(${swing.toFixed(1)} ${armX} ${armY})">` +
        `<line x1="${armX}" y1="${armY - 125}" x2="${armX}" y2="${armY + 145}" stroke="url(#rpg-gold-g)" stroke-width="14" stroke-linecap="round" />` +
        `<path d="M ${armX - 34} ${armY + 95} L ${armX - 34} ${armY + 152} M ${armX} ${armY + 100} L ${armX} ${armY + 174} M ${armX + 34} ${armY + 95} L ${armX + 34} ${armY + 152} M ${armX - 36} ${armY + 114} L ${armX + 36} ${armY + 114}" stroke="#facc15" stroke-width="10" stroke-linecap="round" />` +
        `<polygon points="${armX},${armY + 188} ${armX - 16},${armY + 144} ${armX + 16},${armY + 144}" fill="#ef4444" stroke="#111" stroke-width="4" />` +
        `</g>`
      );
    } else if (b.visualTheme === 'dune_stalker') {
      // 3. Nvl 15 — EL ACECHADOR DE LAS DUNAS (2x4): Armored Desert Warhorse Knight + Chained Khopesh
      out.push(
        // Armored pedestal & warhorse torso
        `<path d="M ${bx + 18} ${by + bh - 12} L ${bx + 26} ${by + 150} C ${bx + 22} ${by + 86} ${bx + 52} ${by + 24} ${bx + 112} ${by + 12} L ${bx + 178} ${by + 54} L ${bx + 166} ${by + 104} L ${bx + 118} ${by + 96} C ${bx + 148} ${by + 146} ${bx + 176} ${by + 224} ${bx + 184} ${by + bh - 12} Z" fill="url(#rpg-dune-g)" stroke="#111" stroke-width="7" stroke-linejoin="round" />` +
        // Golden armored barding plates & mane ridges
        `<path d="M ${bx + 42} ${by + 58} L ${bx + 92} ${by + 30} L ${bx + 154} ${by + 64} L ${bx + 116} ${by + 74} Z" fill="url(#rpg-gold-g)" stroke="#111" stroke-width="4" />` +
        `<path d="M ${bx + 36} ${by + 170} L ${bx + 164} ${by + 170} L ${bx + 152} ${by + 244} L ${bx + 48} ${by + 244} Z" fill="url(#rpg-gold-g)" stroke="#111" stroke-width="5" />` +
        `<circle cx="${bx + 100}" cy="${by + 206}" r="20" fill="#fef08a" stroke="#111" stroke-width="4" />` +
        // Glowing amber warhorse eye
        `<ellipse cx="${bx + 122}" cy="${by + 62}" rx="12" ry="7" fill="#fef08a" stroke="#111" stroke-width="3" />` +
        // Golden neck armor chevrons
        `<path d="M ${bx + 40} ${by + 286} L ${bx + 100} ${by + 314} L ${bx + 160} ${by + 286} M ${bx + 36} ${by + 332} L ${bx + 100} ${by + 360} L ${bx + 164} ${by + 332}" fill="none" stroke="#fbbf24" stroke-width="7" stroke-linecap="round" />`
      );
      // Articulated Chained Curved Khopesh
      const armX = bx + bw - 12;
      const armY = by + bh * 0.48;
      out.push(
        `<g transform="rotate(${swing.toFixed(1)} ${armX} ${armY})">` +
        `<line x1="${armX}" y1="${armY}" x2="${armX + 68}" y2="${armY + 84}" stroke="#f59e0b" stroke-width="10" stroke-dasharray="14 8" stroke-linecap="round" />` +
        `<path d="M ${armX + 58} ${armY + 72} C ${armX + 116} ${armY + 78} ${armX + 118} ${armY + 148} ${armX + 46} ${armY + 162} L ${armX + 74} ${armY + 122} C ${armX + 86} ${armY + 104} ${armX + 76} ${armY + 92} ${armX + 54} ${armY + 88} Z" fill="url(#rpg-gold-g)" stroke="#111" stroke-width="6" stroke-linejoin="round" />` +
        `</g>`
      );
    } else if (b.visualTheme === 'solar_pendulum') {
      // 4. Nvl 20 — EL PÉNDULO SOLAR (4x4): Gilded Solar Queen-Obelisk + Incandescent Core + Colossal Double Scythe
      out.push(
        // Stepped golden obelisk-queen silhouette
        `<polygon points="${bx + 46},${by + bh - 24} ${bx + 76},${by + 74} ${cx},${by + 14} ${bx + bw - 76},${by + 74} ${bx + bw - 46},${by + bh - 24}" fill="url(#rpg-dune-g)" stroke="#111" stroke-width="7" stroke-linejoin="round" />` +
        // Ornate 5-spire solar queen crown
        `<path d="M ${bx + 54} ${by + 112} L ${bx + 26} ${by + 32} L ${bx + 118} ${by + 78} L ${cx} ${by + 10} L ${bx + bw - 118} ${by + 78} L ${bx + bw - 26} ${by + 32} L ${bx + bw - 54} ${by + 112} Z" fill="url(#rpg-gold-g)" stroke="#111" stroke-width="6" stroke-linejoin="round" />` +
        // Solar armor rings & glowing incandescent core
        `<circle cx="${cx}" cy="${cy + 14}" r="74" fill="#451a03" stroke="#fbbf24" stroke-width="8" />` +
        `<circle cx="${cx}" cy="${cy + 14}" r="${(48 + Math.sin(tSec * 4) * 5).toFixed(1)}" fill="url(#rpg-sun-core)" stroke="#111" stroke-width="5" />` +
        `<path d="M ${cx - 112} ${cy + 14} L ${cx - 82} ${cy + 14} M ${cx + 82} ${cy + 14} L ${cx + 112} ${cy + 14} M ${cx} ${cy - 98} L ${cx} ${cy - 68}" stroke="#fef08a" stroke-width="8" stroke-linecap="round" />`
      );
      // Colossal Double-Edged Pendulum Scythe swinging underneath
      const pendAngle =
        b.phase === 'execute'
          ? -62 + 124 * easeOutCubic(b.weaponProgress)
          : b.phase === 'warn'
            ? -62 * b.weaponProgress
            : Math.sin(tSec * 2.6) * 28;
      out.push(
        `<g transform="rotate(${pendAngle.toFixed(1)} ${cx} ${by + bh - 46})">` +
        `<line x1="${cx}" y1="${by + bh - 46}" x2="${cx}" y2="${by + bh + 102}" stroke="url(#rpg-gold-g)" stroke-width="14" stroke-linecap="round" />` +
        `<path d="M ${cx - 112} ${by + bh + 66} Q ${cx} ${by + bh + 154} ${cx + 112} ${by + bh + 66} Q ${cx} ${by + bh + 106} ${cx - 112} ${by + bh + 66} Z" fill="url(#rpg-gold-g)" stroke="#111" stroke-width="7" stroke-linejoin="round" />` +
        `<circle cx="${cx}" cy="${by + bh + 92}" r="14" fill="#fff" stroke="#ea580c" stroke-width="5" />` +
        `</g>`
      );
    } else if (b.visualTheme === 'frost_spire') {
      // 5. Nvl 25 — LA AGUJA DE ESCARCHA (3x3 cross '+'): Crystalline Ice Bishop Monolith + Floating Runic Censer
      out.push(
        // Cross '+' crystalline prism facets
        `<polygon points="${cx},${by + 4} ${cx + 46},${by + 96} ${bx + bw - 4},${cy} ${cx + 46},${cy + 46} ${cx},${by + bh - 4} ${cx - 46},${cy + 46} ${bx + 4},${cy} ${cx - 46},${by + 96}" fill="url(#rpg-ice-g)" stroke="#0f172a" stroke-width="7" stroke-linejoin="round" />` +
        // Inner translucent crystal facets & Bishop miter cleft
        `<polygon points="${cx},${by + 24} ${cx + 28},${cy} ${cx},${by + bh - 24} ${cx - 28},${cy}" fill="rgba(224,242,254,0.65)" stroke="#0284c7" stroke-width="4" />` +
        `<line x1="${cx - 16}" y1="${by + 56}" x2="${cx + 20}" y2="${by + 92}" stroke="#0c4a6e" stroke-width="7" stroke-linecap="round" />` +
        `<circle cx="${cx}" cy="${cy}" r="22" fill="#e0f2fe" stroke="#0369a1" stroke-width="5" />` +
        `<circle cx="${cx}" cy="${cy}" r="9" fill="#38bdf8" />`
      );
      // Floating Glacial Censer tethered by glowing runic chain
      const cenAngle = swing * 1.1;
      out.push(
        `<g transform="rotate(${cenAngle.toFixed(1)} ${cx} ${cy})">` +
        `<line x1="${cx + 22}" y1="${cy}" x2="${cx + 112}" y2="${cy + 48}" stroke="#bae6fd" stroke-width="7" stroke-dasharray="10 7" stroke-linecap="round" />` +
        `<polygon points="${cx + 114},${cy + 16} ${cx + 148},${cy + 50} ${cx + 114},${cy + 84} ${cx + 80},${cy + 50}" fill="url(#rpg-ice-g)" stroke="#0f172a" stroke-width="6" />` +
        `<circle cx="${cx + 114}" cy="${cy + 50}" r="14" fill="#ffffff" opacity="0.85" />` +
        `</g>`
      );
    } else if (b.visualTheme === 'avalanche_sovereign') {
      // 6. Nvl 30 — EL SOBERANO DE LA AVALANCHA (4x3): Armored Frost King Titan + Jagged Crown + Colossal Two-Handed Ice Blade
      out.push(
        // Heavy frost-rimmed pauldrons & armored chest
        `<path d="M ${bx + 14} ${by + 110} L ${bx + 78} ${by + 68} L ${bx + bw - 78} ${by + 68} L ${bx + bw - 14} ${by + 110} L ${bx + bw - 34} ${by + bh - 12} L ${bx + 34} ${by + bh - 12} Z" fill="url(#rpg-frost-armor)" stroke="#0f172a" stroke-width="7" stroke-linejoin="round" />` +
        // Armored chest plates & glowing glacial core
        `<polygon points="${cx - 72},${by + 116} ${cx},${by + 90} ${cx + 72},${by + 116} ${cx + 52},${by + bh - 26} ${cx - 52},${by + bh - 26}" fill="#0f172a" stroke="#7dd3fc" stroke-width="5" />` +
        `<polygon points="${cx},${by + 132} ${cx + 28},${by + 178} ${cx},${by + 224} ${cx - 28},${by + 178}" fill="url(#rpg-ice-g)" stroke="#e0f2fe" stroke-width="4" />` +
        // Jagged Frost King Crown & Visor
        `<path d="M ${cx - 64} ${by + 82} L ${cx - 78} ${by + 16} L ${cx - 32} ${by + 44} L ${cx} ${by + 4} L ${cx + 32} ${by + 44} L ${cx + 78} ${by + 16} L ${cx + 64} ${by + 82} Z" fill="url(#rpg-ice-g)" stroke="#0f172a" stroke-width="6" stroke-linejoin="round" />` +
        `<rect x="${cx - 44}" y="${by + 74}" width="88" height="22" rx="6" fill="#0f172a" stroke="#38bdf8" stroke-width="4" />` +
        `<circle cx="${cx - 18}" cy="${by + 85}" r="6" fill="#7dd3fc" />` +
        `<circle cx="${cx + 18}" cy="${by + 85}" r="6" fill="#7dd3fc" />`
      );
      // Colossal Two-Handed Jagged Ice Greatsword
      const swordX = bx + bw - 26;
      const swordY = by + bh * 0.5;
      out.push(
        `<g transform="rotate(${swing.toFixed(1)} ${swordX} ${swordY})">` +
        `<rect x="${swordX - 36}" y="${swordY - 12}" width="72" height="18" rx="6" fill="#0f172a" stroke="#bae6fd" stroke-width="4" />` +
        `<polygon points="${swordX - 24},${swordY + 4} ${swordX + 24},${swordY + 4} ${swordX + 34},${swordY + 114} ${swordX + 18},${swordY + 130} ${swordX + 28},${swordY + 152} ${swordX},${swordY + 196} ${swordX - 28},${swordY + 152} ${swordX - 18},${swordY + 130} ${swordX - 34},${swordY + 114}" fill="url(#rpg-ice-g)" stroke="#0f172a" stroke-width="6" stroke-linejoin="round" />` +
        `<line x1="${swordX}" y1="${swordY + 12}" x2="${swordX}" y2="${swordY + 178}" stroke="#ffffff" stroke-width="6" stroke-linecap="round" />` +
        `</g>`
      );
    } else if (b.visualTheme === 'magma_anvil') {
      // 7. Nvl 35 — EL CRISOL DE ESCORIA (T-Shape 3x3): Obsidian Furnace-Rook + Chained Hammer-Anvil
      out.push(
        // T-shape obsidian fortress: top bar (3x1) + central stem (1x2)
        `<path d="M ${bx + 8} ${by + 10} L ${bx + 292} ${by + 10} L ${bx + 292} ${by + 96} L ${bx + 198} ${by + 96} L ${bx + 198} ${by + 292} L ${bx + 102} ${by + 292} L ${bx + 102} ${by + 96} L ${bx + 8} ${by + 96} Z" fill="url(#rpg-magma-g)" stroke="#f97316" stroke-width="6" stroke-linejoin="round" />` +
        // Glowing magma crucible vents & furnace grate
        `<rect x="${bx + 30}" y="${by + 30}" width="240" height="44" rx="8" fill="#1c1917" stroke="#fb923c" stroke-width="4" />` +
        `<rect x="${bx + 46}" y="${by + 42}" width="64" height="20" rx="4" fill="#f97316" />` +
        `<rect x="${bx + 190}" y="${by + 42}" width="64" height="20" rx="4" fill="#f97316" />` +
        `<circle cx="${cx}" cy="${by + 152}" r="30" fill="url(#rpg-sun-core)" stroke="#111" stroke-width="5" />` +
        `<path d="M ${cx - 26} ${by + 216} L ${cx + 26} ${by + 216} L ${cx + 36} ${by + 266} L ${cx - 36} ${by + 266} Z" fill="#ea580c" stroke="#111" stroke-width="5" />`
      );
      // Articulated Suspended Chained Hammer-Anvil
      out.push(
        `<g transform="rotate(${swing.toFixed(1)} ${cx} ${by + 96})">` +
        `<line x1="${cx}" y1="${by + 96}" x2="${cx}" y2="${by + 220}" stroke="#d4d4d8" stroke-width="9" stroke-dasharray="12 7" />` +
        `<path d="M ${cx - 72} ${by + 214} L ${cx + 72} ${by + 214} L ${cx + 56} ${by + 270} L ${cx - 56} ${by + 270} Z" fill="url(#rpg-iron-g)" stroke="#f97316" stroke-width="6" stroke-linejoin="round" />` +
        `</g>`
      );
    } else if (b.visualTheme === 'obsidian_colossus') {
      // 8. Nvl 40 — IGNIS, EL SEÑOR DE LA FRAGUA (4x3): Molten-Iron Warhorse + Magma Flail (L) + Lance-Tongs (R)
      out.push(
        `<rect x="${bx + 12}" y="${by + 16}" width="${bw - 24}" height="${bh - 28}" rx="22" fill="url(#rpg-magma-g)" stroke="#ea580c" stroke-width="7" />` +
        // Armored warhorse crest & molten chest furnace
        `<path d="M ${cx - 95} ${by + 26} L ${cx} ${by + 4} L ${cx + 95} ${by + 26} L ${cx + 72} ${by + 116} L ${cx - 72} ${by + 116} Z" fill="url(#rpg-iron-g)" stroke="#111" stroke-width="6" />` +
        `<ellipse cx="${cx - 32}" cy="${by + 68}" rx="18" ry="10" fill="#fde047" stroke="#ea580c" stroke-width="4" />` +
        `<ellipse cx="${cx + 32}" cy="${by + 68}" rx="18" ry="10" fill="#fde047" stroke="#ea580c" stroke-width="4" />` +
        `<rect x="${cx - 110}" y="${by + 142}" width="220" height="96" rx="16" fill="#1c1917" stroke="#f97316" stroke-width="5" />` +
        `<path d="M ${cx - 88} ${by + 168} L ${cx + 88} ${by + 168} M ${cx - 88} ${by + 194} L ${cx + 88} ${by + 194} M ${cx - 88} ${by + 220} L ${cx + 88} ${by + 220}" stroke="#fb923c" stroke-width="7" stroke-linecap="round" />`
      );
      // Left Articulated Magma Flail
      const lx = bx + 18;
      const ly = by + bh * 0.48;
      out.push(
        `<g transform="rotate(${(-swing).toFixed(1)} ${lx} ${ly})">` +
        `<line x1="${lx}" y1="${ly}" x2="${lx - 58}" y2="${ly + 88}" stroke="#a8a29e" stroke-width="9" stroke-dasharray="12 6" />` +
        `<circle cx="${lx - 66}" cy="${ly + 100}" r="34" fill="url(#rpg-sun-core)" stroke="#111" stroke-width="6" />` +
        `</g>`
      );
      // Right Articulated Glowing Lance-Tongs
      const rx = bx + bw - 18;
      const ry = by + bh * 0.48;
      out.push(
        `<g transform="rotate(${swing.toFixed(1)} ${rx} ${ry})">` +
        `<line x1="${rx}" y1="${ry - 85}" x2="${rx}" y2="${ry + 120}" stroke="#f97316" stroke-width="14" stroke-linecap="round" />` +
        `<polygon points="${rx},${ry + 158} ${rx - 26},${ry + 98} ${rx + 26},${ry + 98}" fill="#fde047" stroke="#111" stroke-width="5" />` +
        `</g>`
      );
    } else if (b.visualTheme === 'coral_leviathan') {
      // 9. Nvl 45 — EL VIGÍA DEL ABISMO (Hollow 3x3 Monolith): 8 outer solid cells + hollow glowing center eye + Anchor-Harpoon
      out.push(
        `<path d="M ${bx + 8} ${by + 8} H ${bx + 292} V ${by + 292} H ${bx + 8} Z M ${bx + 106} ${by + 106} V ${by + 194} H ${bx + 194} V ${by + 106} Z" fill="url(#rpg-abyss-g)" fill-rule="evenodd" stroke="#2dd4bf" stroke-width="6" stroke-linejoin="round" />` +
        // Bioluminescent coral veins around outer ring
        `<rect x="${bx + 24}" y="${by + 24}" width="56" height="56" rx="10" fill="rgba(45,212,191,0.22)" stroke="#5eead4" stroke-width="4" />` +
        `<rect x="${bx + 220}" y="${by + 24}" width="56" height="56" rx="10" fill="rgba(45,212,191,0.22)" stroke="#5eead4" stroke-width="4" />` +
        `<rect x="${bx + 24}" y="${by + 220}" width="56" height="56" rx="10" fill="rgba(45,212,191,0.22)" stroke="#5eead4" stroke-width="4" />` +
        `<rect x="${bx + 220}" y="${by + 220}" width="56" height="56" rx="10" fill="rgba(45,212,191,0.22)" stroke="#5eead4" stroke-width="4" />` +
        // Hollow center safe-zone abyssal iris ring (non-blocking)
        `<circle cx="${cx}" cy="${cy}" r="38" fill="rgba(45, 212, 191, 0.14)" stroke="#2dd4bf" stroke-width="5" stroke-dasharray="10 6" />`
      );
      // Articulated Giant Anchor-Harpoon
      const ax = bx + bw - 14;
      const ay = by + bh * 0.5;
      out.push(
        `<g transform="rotate(${swing.toFixed(1)} ${ax} ${ay})">` +
        `<line x1="${ax}" y1="${ay - 90}" x2="${ax}" y2="${ay + 125}" stroke="#5eead4" stroke-width="12" stroke-linecap="round" />` +
        `<path d="M ${ax - 44} ${ay + 82} Q ${ax} ${ay + 148} ${ax + 44} ${ay + 82}" fill="none" stroke="#2dd4bf" stroke-width="11" stroke-linecap="round" />` +
        `<polygon points="${ax},${ay + 146} ${ax - 18},${ay + 112} ${ax + 18},${ay + 112}" fill="#e0f2fe" stroke="#111" stroke-width="4" />` +
        `</g>`
      );
    } else if (b.visualTheme === 'abyssal_kraken') {
      // 10. Nvl 50 — LEVIATÁN, EL REY MAREA (7-cell Giant L in 4x4): Serpentine Emperor + Black Coral Trident + Tide Orb
      out.push(
        `<path d="M ${bx + 10} ${by + 10} L ${bx + 94} ${by + 10} L ${bx + 94} ${by + 306} L ${bx + 390} ${by + 306} L ${bx + 390} ${by + 390} L ${bx + 10} ${by + 390} Z" fill="url(#rpg-abyss-g)" stroke="#2dd4bf" stroke-width="7" stroke-linejoin="round" />` +
        // Serpent head at top-left [0,0] + bioluminescent dorsal scales along the L
        `<circle cx="${bx + 52}" cy="${by + 56}" r="34" fill="#134e4a" stroke="#5eead4" stroke-width="5" />` +
        `<circle cx="${bx + 40}" cy="${by + 48}" r="7" fill="#fde047" />` +
        `<circle cx="${bx + 64}" cy="${by + 48}" r="7" fill="#fde047" />` +
        `<circle cx="${bx + 52}" cy="${by + 150}" r="16" fill="#2dd4bf" opacity="0.7" />` +
        `<circle cx="${bx + 52}" cy="${by + 250}" r="16" fill="#a855f7" opacity="0.7" />` +
        `<circle cx="${bx + 150}" cy="${by + 348}" r="16" fill="#2dd4bf" opacity="0.7" />` +
        `<circle cx="${bx + 250}" cy="${by + 348}" r="16" fill="#a855f7" opacity="0.7" />` +
        `<circle cx="${bx + 348}" cy="${by + 348}" r="18" fill="#5eead4" opacity="0.85" />`
      );
      // Floating Tide Orb + Articulated Black Coral Trident
      const ox = bx + 220;
      const oy = by + 160 + Math.sin(tSec * 3) * 10;
      out.push(
        `<circle cx="${ox}" cy="${oy.toFixed(1)}" r="34" fill="rgba(45, 212, 191, 0.32)" stroke="#5eead4" stroke-width="5" />` +
        `<g transform="rotate(${swing.toFixed(1)} ${bx + 94} ${by + 200})">` +
        `<line x1="${bx + 94}" y1="${by + 90}" x2="${bx + 94}" y2="${by + 310}" stroke="#0f172a" stroke-width="14" stroke-linecap="round" />` +
        `<path d="M ${bx + 68} ${by + 114} L ${bx + 68} ${by + 74} M ${bx + 94} ${by + 108} L ${bx + 94} ${by + 58} M ${bx + 120} ${by + 114} L ${bx + 120} ${by + 74} M ${bx + 66} ${by + 102} L ${bx + 122} ${by + 102}" stroke="#2dd4bf" stroke-width="8" stroke-linecap="round" />` +
        `</g>`
      );
    } else if (b.visualTheme === 'brass_pendulum') {
      // 11. Nvl 55 — EL AUTÓMATA PENDULAR (2x4 Vertical): Brass Gear Automaton + Minutero & Horario Blades
      const handAng = ((b.clockAngleIndex || 0) * 45 + (b.phase === 'execute' ? 30 : 0)) % 360;
      out.push(
        `<rect x="${bx + 14}" y="${by + 14}" width="${bw - 28}" height="${bh - 28}" rx="20" fill="url(#rpg-brass-g)" stroke="#111" stroke-width="7" />` +
        // Automaton clockface torso & electric blue core
        `<circle cx="${cx}" cy="${by + 150}" r="66" fill="#0f172a" stroke="#fde047" stroke-width="6" />` +
        `<circle cx="${cx}" cy="${by + 150}" r="50" fill="none" stroke="#3b82f6" stroke-width="4" stroke-dasharray="10 8" />` +
        `<circle cx="${cx}" cy="${by + 150}" r="18" fill="#60a5fa" stroke="#ffffff" stroke-width="4" />` +
        // Brass head & glowing cobalt visor
        `<rect x="${cx - 46}" y="${by + 30}" width="92" height="44" rx="10" fill="#18181b" stroke="#facc15" stroke-width="5" />` +
        `<rect x="${cx - 30}" y="${by + 46}" width="60" height="12" rx="4" fill="#38bdf8" />` +
        // Lower pendulum gear housing
        `<circle cx="${cx}" cy="${by + 304}" r="42" fill="#27272a" stroke="#ca8a04" stroke-width="6" stroke-dasharray="14 8" />`
      );
      // Articulated Minutero & Horario Clock-Hand Blades
      out.push(
        `<g transform="rotate(${handAng} ${cx} ${by + 150})">` +
        `<polygon points="${cx - 10},${by + 150} ${cx + 10},${by + 150} ${cx},${by + 20}" fill="#60a5fa" stroke="#111" stroke-width="4" />` +
        `</g>` +
        `<g transform="rotate(${(handAng + 135) % 360} ${cx} ${by + 150})">` +
        `<polygon points="${cx - 12},${by + 150} ${cx + 12},${by + 150} ${cx},${by + 58}" fill="#fde047" stroke="#111" stroke-width="4" />` +
        `</g>`
      );
    } else if (b.visualTheme === 'grand_chronometer') {
      // 12. Nvl 60 — CHRONOS, EL GRAN ARQUITECTO (4x4 Massive): Gilded Mechanical Queen + Astrolabe + Compass-Sword & Steam Cannon
      const astroSpin = (tSec * 40) % 360;
      out.push(
        `<rect x="${bx + 18}" y="${by + 42}" width="${bw - 36}" height="${bh - 58}" rx="28" fill="url(#rpg-brass-g)" stroke="#111" stroke-width="8" />` +
        `<rect x="${bx + 48}" y="${by + 84}" width="${bw - 96}" height="${bh - 130}" rx="20" fill="#0f172a" stroke="#3b82f6" stroke-width="6" />` +
        // Spinning Astrolabe Crown & Chrono Core
        `<g transform="translate(${cx} ${cy})">` +
        `<circle r="92" fill="none" stroke="#facc15" stroke-width="6" stroke-dasharray="22 12" transform="rotate(${astroSpin.toFixed(0)})" />` +
        `<circle r="64" fill="rgba(59, 130, 246, 0.25)" stroke="#60a5fa" stroke-width="5" stroke-dasharray="14 10" transform="rotate(${(-astroSpin * 1.4).toFixed(0)})" />` +
        `<circle r="28" fill="#93c5fd" stroke="#ffffff" stroke-width="5" />` +
        `</g>` +
        // Mechanical Queen Crown spikes
        `<path d="M ${cx - 88} ${by + 62} L ${cx - 104} ${by + 8} L ${cx - 42} ${by + 36} L ${cx} ${by + 2} L ${cx + 42} ${by + 36} L ${cx + 104} ${by + 8} L ${cx + 88} ${by + 62} Z" fill="url(#rpg-gold-g)" stroke="#111" stroke-width="6" stroke-linejoin="round" />`
      );
      // Left Articulated Giant Compass-Sword
      const lx = bx + 20;
      const ly = by + bh * 0.52;
      out.push(
        `<g transform="rotate(${(-swing).toFixed(1)} ${lx} ${ly})">` +
        `<polygon points="${lx - 14},${ly - 70} ${lx + 14},${ly - 70} ${lx + 24},${ly + 140} ${lx},${ly + 186} ${lx - 24},${ly + 140}" fill="#60a5fa" stroke="#111" stroke-width="6" />` +
        `<circle cx="${lx}" cy="${ly - 70}" r="22" fill="#facc15" stroke="#111" stroke-width="5" />` +
        `</g>`
      );
      // Right Articulated Chrono Steam Cannon
      const rx = bx + bw - 20;
      const ry = by + bh * 0.52;
      out.push(
        `<g transform="rotate(${swing.toFixed(1)} ${rx} ${ry})">` +
        `<rect x="${rx - 26}" y="${ry - 48}" width="52" height="148" rx="14" fill="url(#rpg-iron-g)" stroke="#facc15" stroke-width="6" />` +
        `<circle cx="${rx}" cy="${ry + 98}" r="20" fill="#38bdf8" stroke="#ffffff" stroke-width="4" />` +
        `</g>`
      );
    }

    out.push('</g>');
    return out.join('');
  }

  /* ========================================================================
     Arena HUD, Preset Selector & Bestiary Legend
     ======================================================================== */

  _syncHud() {
    if (!this.engine) return;
    const p = this.engine.player;

    const hpEl = document.getElementById('rpg-hud-hp');
    const atkEl = document.getElementById('rpg-hud-atk');
    const comboEl = document.getElementById('rpg-hud-combo');
    const enemiesEl = document.getElementById('rpg-hud-enemies');
    const cdFillEl = document.getElementById('rpg-cd-fill');
    const cdTextEl = document.getElementById('rpg-cd-text');
    const pauseBtn = document.getElementById('btn-rpg-pause');

    if (hpEl) hpEl.textContent = `${p.hp}/${p.maxHp}`;
    if (atkEl) atkEl.textContent = String(p.atk);
    if (comboEl) {
      const inComboNow = p.comboWindowTimer > 0 && p.comboChargesLeft > 0;
      comboEl.textContent = inComboNow ? `${p.comboChargesLeft}/${p.comboCharges}` : `${p.comboCharges}`;
    }
    if (enemiesEl) enemiesEl.textContent = `${this.engine.enemies.length + (this.engine.boss ? 1 : 0)}`;

    // Sync Top Boss HP Bar above the board
    const bossWrap = document.getElementById('rpg-boss-bar-wrap');
    if (bossWrap) {
      const b = this.engine.boss;
      if (b && b.hp > 0) {
        bossWrap.classList.remove('hidden');
        const badgeEl = document.getElementById('rpg-boss-badge');
        const nameEl = document.getElementById('rpg-boss-name');
        const hpTextEl = document.getElementById('rpg-boss-hp-text');
        const hpFillEl = document.getElementById('rpg-boss-hp-fill');
        const biomeLabel = getRpgBiomeDef(b.biomeId)?.name || 'Campo';
        if (badgeEl) badgeEl.textContent = `Nvl ${b.level} · ${b.tier} ${biomeLabel}`;
        if (nameEl) nameEl.textContent = `${b.name} (${b.weaponName})`;
        if (hpTextEl) hpTextEl.textContent = `${b.hp} / ${b.maxHp} HP`;
        if (hpFillEl) {
          hpFillEl.style.width = `${Math.max(0, Math.min(100, (b.hp / b.maxHp) * 100))}%`;
          hpFillEl.style.background = b.warnColor;
        }
      } else {
        bossWrap.classList.add('hidden');
      }
    }

    if (cdFillEl && cdTextEl) {
      const ready = this.engine.canPlayerActNow();
      const inCombo = p.comboWindowTimer > 0 && p.comboChargesLeft > 0;
      const pct = inCombo
        ? Math.round((p.comboWindowTimer / Math.max(0.01, p.comboWindowSec)) * 100)
        : p.cooldownTimer <= 0
          ? 100
          : Math.round((1 - p.cooldownTimer / p.cooldownSec) * 100);
      cdFillEl.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      cdFillEl.classList.toggle('is-combo', inCombo);
      cdFillEl.classList.toggle('is-ready', ready && !inCombo);
      if (p.bufferedTarget) {
        cdTextEl.textContent = inCombo
          ? `Buffer Combo (${p.microPauseTimer.toFixed(2)}s)`
          : `Buffer activo (${p.cooldownTimer.toFixed(2)}s)`;
      } else if (inCombo) {
        cdTextEl.textContent = `COMBO ×${p.comboChargesLeft} (${p.comboWindowTimer.toFixed(2)}s · CD pausado)`;
      } else if (ready) {
        cdTextEl.textContent = '¡LISTO PARA MOVER!';
      } else {
        cdTextEl.textContent = `Recarga: ${p.cooldownTimer.toFixed(2)}s`;
      }
    }

    if (pauseBtn) {
      pauseBtn.textContent = this.engine.status === 'paused' ? '▶ Reanudar' : '⏸ Pausar';
    }
  }

  _syncBannerOverlay() {
    const overlay = document.getElementById('rpg-result-overlay');
    const titleEl = document.getElementById('rpg-result-title');
    const subEl = document.getElementById('rpg-result-sub');
    const nextBtn = document.getElementById('btn-rpg-result-next');
    if (!overlay || !this.engine) return;

    if (this.engine.status === 'victory') {
      overlay.classList.remove('hidden');
      overlay.dataset.outcome = 'victory';
      const lvl = this.engine.currentLevel;
      const rew = this.lastVictoryReward;
      if (titleEl) {
        titleEl.textContent = lvl ? `¡NIVEL ${lvl.level} COMPLETADO!` : '¡ARENA COMPLETADA!';
      }
      if (subEl) {
        if (lvl && rew) {
          const coinsTxt = rew.skillCoins > 0 ? ` · ✨ +${rew.skillCoins} Skill Coins` : ' · Repetición (50% Oro)';
          const manaTxt = rew.manaCores > 0 ? ` · 💎 +${rew.manaCores} ${rew.manaCores === 1 ? 'Core de Maná' : 'Cores de Maná'}` : '';
          const unlockTxt = rew.unlockedBiomeId
            ? ` · ¡Nuevo Bioma desbloqueado!`
            : '';
          subEl.textContent = `🪙 +${rew.gold} Oro${coinsTxt}${manaTxt}${unlockTxt}`;
        } else {
          subEl.textContent = `Derrotaste a ${this.engine.kills} enemigos en ${this.engine.elapsedSec.toFixed(1)} s.`;
        }
      }
      if (nextBtn) {
        const hasNext = Boolean(lvl && lvl.level < RPG_LEVELS.length);
        nextBtn.classList.toggle('hidden', !hasNext);
      }
    } else if (this.engine.status === 'defeat') {
      overlay.classList.remove('hidden');
      overlay.dataset.outcome = 'defeat';
      if (titleEl) titleEl.textContent = 'DERROTADO';
      if (subEl) {
        subEl.textContent = `Sobreviviste ${this.engine.elapsedSec.toFixed(1)} s · Bajas: ${this.engine.kills}.`;
      }
      if (nextBtn) nextBtn.classList.add('hidden');
    } else {
      overlay.classList.add('hidden');
    }
  }

  _renderArenaPresetButtons() {
    const grid = document.getElementById('rpg-arena-presets-grid');
    if (!grid || !this.engine) return;
    grid.replaceChildren(
      ...RPG_ARENA_PRESETS.map((preset) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `choice-chip ${this.engine.arenaId === preset.id ? 'is-selected' : ''}`;
        btn.innerHTML = `<strong>${preset.name}</strong><span>${preset.subtitle}</span>`;
        btn.addEventListener('click', () => {
          soundEngine.playClick();
          this.restart(preset.id);
        });
        return btn;
      })
    );
  }

  _renderBestiaryLegend() {
    const list = document.getElementById('rpg-bestiary-list');
    if (!list) return;
    list.replaceChildren(
      ...RPG_ENEMY_LIST.map((def) => {
        const item = document.createElement('div');
        item.className = 'rpg-bestiary-item';
        const iconWrap = document.createElement('div');
        iconWrap.className = 'rpg-bestiary-icon';
        iconWrap.appendChild(createPieceSvgElement({ type: def.pieceType, color: 'b' }, this.activePieceStyle));
        const info = document.createElement('div');
        info.className = 'rpg-bestiary-info';
        info.innerHTML = `<strong>${def.name}</strong><span>${def.summary}</span>`;
        item.appendChild(iconWrap);
        item.appendChild(info);
        return item;
      })
    );
  }
}
