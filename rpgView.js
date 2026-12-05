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
  RPG_UPGRADE_NODES,
  buyRpgShopItem,
  buyRpgUpgrade,
  canBuyUpgradeNode,
  claimLevelVictory,
  computeLevelRewards,
  computeRpgPlayerStats,
  equipRpgItem,
  getHighestUnlockedBiomeIndex,
  getRpgBiomeDef,
  getRpgLevelDef,
  getRpgShopItem,
  getUpgradeNodeCost,
  loadRpgSave,
  resetRpgSave,
  saveRpgSave,
  unequipRpgSlot,
} from './rpgData.js';
import { RpgEngine } from './rpgEngine.js';
import { soundEngine } from './soundEngine.js';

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
    this.activeHubTab = 'world'; // 'world' | 'inventory' | 'upgrades' | 'shop'
    this.selectedUpgradeId = 'atk_1';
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

    this._boundLoop = this._loop.bind(this);
    this._boundVisibility = this._onVisibilityChange.bind(this);
    this._boundPointerDown = this._onBoardPointerDown.bind(this);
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
    this.renderHub();
  }

  resetProgress() {
    this.save = resetRpgSave();
    this.activeHubTab = 'world';
    this.renderHub();
  }

  renderHub() {
    const s = this.save;
    const goldEl = document.getElementById('rpg-hub-gold');
    const coinsEl = document.getElementById('rpg-hub-coins');
    const progEl = document.getElementById('rpg-hub-progress');
    if (goldEl) goldEl.textContent = String(s.gold);
    if (coinsEl) coinsEl.textContent = String(s.skillCoins);
    if (progEl) progEl.textContent = `${s.clearedLevels.length}/${RPG_LEVELS.length} niveles`;

    // Sync 4 Hub tabs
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
    }
  }

  _renderInventoryTab() {
    const root = document.getElementById('rpg-inventory-root');
    if (!root) return;
    const s = this.save;
    const stats = computeRpgPlayerStats(s);

    const rangeLabel =
      stats.orthoRange >= 2 && stats.diagRange >= 2
        ? '2× Recta y Diag.'
        : stats.orthoRange >= 2
          ? '2× Recta + 1× Diag.'
          : '1× (8 dirs)';

    root.className = 'rpg-inv-layout';
    root.innerHTML = '';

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
      `<div class="rpg-stat-pill"><span>💨 Knockback</span><strong>${stats.knockback}</strong></div>` +
      `<div class="rpg-stat-pill"><span>🧭 Alcance</span><strong>${rangeLabel}</strong></div>` +
      `<div class="rpg-stat-pill"><span>💥 Boss Stagger</span><strong>${stats.bossStagger ? 'SÍ' : 'No'}</strong></div>` +
      `<div class="rpg-stat-pill"><span>🧊 Anti-Hielo</span><strong>${stats.iceImmune ? 'SÍ' : 'No'}</strong></div>` +
      `</div>`;
    root.appendChild(statsCard);

    // 2. 4 Equipped Slots (Arma, Armadura, Anillo, Reliquia)
    const slotsCard = document.createElement('div');
    slotsCard.className = 'rpg-hud-card';
    const slotsHead = document.createElement('span');
    slotsHead.className = 'field-label';
    slotsHead.textContent = 'Ranuras Equipadas';
    slotsCard.appendChild(slotsHead);

    const slotsGrid = document.createElement('div');
    slotsGrid.className = 'rpg-slots-grid';
    for (const slot of RPG_EQUIPMENT_SLOTS) {
      const itemId = s.equipment?.[slot.id];
      const item = itemId ? getRpgShopItem(itemId) : null;
      const box = document.createElement('div');
      box.className = `rpg-slot-card ${item ? 'is-filled' : 'is-empty'}`;
      box.innerHTML =
        `<div class="rpg-slot-top"><span>${slot.icon} ${slot.label}</span></div>` +
        (item
          ? `<strong>${item.icon} ${item.name}</strong><span class="rpg-item-stat">${item.summary}</span>`
          : `<strong>Vacío</strong><span class="rpg-item-stat">Compra equipo en Shop</span>`);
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
      slotsGrid.appendChild(box);
    }
    slotsCard.appendChild(slotsGrid);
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
        const card = document.createElement('div');
        card.className = `rpg-item-card ${isEq ? 'is-equipped' : ''}`;
        card.innerHTML =
          `<div class="rpg-item-head"><span class="rpg-item-slot-tag">${slotMeta?.icon || ''} ${slotMeta?.label || item.slot}</span><span class="rpg-biome-badge">Bioma ${item.biomeIndex}</span></div>` +
          `<strong>${item.icon} ${item.name}</strong>` +
          `<span class="rpg-item-stat">${item.summary}</span>`;
        const actBtn = document.createElement('button');
        actBtn.type = 'button';
        actBtn.className = `btn btn-sm ${isEq ? 'btn-ghost' : 'btn-secondary'}`;
        actBtn.textContent = isEq ? '✓ Equipado' : 'Equipar';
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
        soundEngine.playRpgVictory();
        this.renderHub();
      }
    });
    inspector.appendChild(buyBtn);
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

    root.className = 'rpg-shop-layout';
    root.innerHTML = '';

    for (const biome of RPG_BIOME_LIST) {
      const unlocked = biome.index <= maxBiome;
      const section = document.createElement('div');
      section.className = `rpg-hud-card ${!unlocked ? 'is-shop-locked' : ''}`;

      const head = document.createElement('div');
      head.className = 'rpg-world-levels-head';
      head.innerHTML =
        `<span class="field-label">${biome.icon} Tienda · Bioma ${biome.index}: ${biome.name}</span>` +
        `<span class="rpg-biome-badge">${unlocked ? 'Desbloqueada' : `🔒 Supera el Bioma ${biome.index - 1}`}</span>`;
      section.appendChild(head);

      const grid = document.createElement('div');
      grid.className = 'rpg-items-grid';
      const items = RPG_SHOP_ITEMS.filter((it) => it.biomeIndex === biome.index);
      for (const item of items) {
        const owned = s.ownedItems.includes(item.id);
        const canAfford = s.gold >= item.price;
        const slotMeta = RPG_EQUIPMENT_SLOTS.find((sl) => sl.id === item.slot);
        const card = document.createElement('div');
        card.className = `rpg-item-card ${owned ? 'is-equipped' : ''}`;
        card.innerHTML =
          `<div class="rpg-item-head"><span class="rpg-item-slot-tag">${slotMeta?.icon || ''} ${slotMeta?.label || item.slot}</span><span class="rpg-level-reward">🪙 ${item.price}</span></div>` +
          `<strong>${item.icon} ${item.name}</strong>` +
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
          btn.textContent = `🔒 Bioma ${biome.index}`;
          btn.disabled = true;
        } else {
          btn.textContent = canAfford ? `Comprar (🪙 ${item.price})` : `Falta Oro (🪙 ${item.price})`;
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
            `<span class="rpg-level-reward">🪙 ${preview.gold}${preview.skillCoins > 0 ? ` · ✨ +${preview.skillCoins}` : ' (50%)'}</span>`;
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
      onEvent: (evt) => this._handleEngineEvent(evt),
    });

    this.onOpenBattleView();
    this._applyBiomeTheme();
    this._buildBoardDom();
    this._syncBattleHeader();
    this._renderArenaPresetButtons();
    this._renderBestiaryLegend();
    this._syncBannerOverlay();

    this.isRunning = true;
    this.lastFrameTime = performance.now();
    document.addEventListener('visibilitychange', this._boundVisibility);
    this._renderFrame();
    this.rafId = requestAnimationFrame(this._boundLoop);
  }

  start(arenaId = 'arena_all_six') {
    this.stop();
    this.activePieceStyle = this.getPieceStyle();
    this.lastVictoryReward = null;
    this._rewardClaimedForRun = false;

    this.engine = new RpgEngine({
      arenaId,
      onEvent: (evt) => this._handleEngineEvent(evt),
    });

    this.onOpenBattleView();
    this._applyBiomeTheme();
    this._buildBoardDom();
    this._syncBattleHeader();
    this._renderArenaPresetButtons();
    this._renderBestiaryLegend();
    this._syncBannerOverlay();

    this.isRunning = true;
    this.lastFrameTime = performance.now();
    document.addEventListener('visibilitychange', this._boundVisibility);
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
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    document.removeEventListener('visibilitychange', this._boundVisibility);
    if (this.boardEl) {
      this.boardEl.removeEventListener('pointerdown', this._boundPointerDown);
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
    this.lastVictoryReward = null;
    this._rewardClaimedForRun = false;
    this.activePieceStyle = this.getPieceStyle();
    if (!arenaId && this.engine.currentLevel) {
      this.save = loadRpgSave();
      this.engine.loadLevel(this.engine.currentLevel.level, computeRpgPlayerStats(this.save));
    } else {
      const targetArena = arenaId || this.engine.arenaId;
      this.engine.loadArena(targetArena);
    }
    this._applyBiomeTheme();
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
        soundEngine.playRpgPlayerHurt();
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

  _onBoardPointerDown(e) {
    if (!this.engine || !this.boardEl) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType !== 'touch') return;
    if (this.engine.status !== 'playing') return;

    const rect = this.boardEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const c = Math.floor(((e.clientX - rect.left) / rect.width) * 8);
    const r = Math.floor(((e.clientY - rect.top) / rect.height) * 8);
    if (r < 0 || r > 7 || c < 0 || c > 7) return;

    soundEngine.unlock();
    this.engine.requestPlayerMove(r, c);
  }

  /* ========================================================================
     Per-Frame Rendering (Entities + 800x800 SVG Overlay + HUD)
     ======================================================================== */

  _renderFrame() {
    if (!this.engine || !this.overlaySvg || !this.entitiesLayer) return;
    this._renderEntities();
    this._renderOverlaySvg();
    this._syncHud();
  }

  _ensurePlayerNode() {
    if (this.playerNode) return this.playerNode;
    const el = document.createElement('div');
    el.className = 'rpg-entity is-player';
    el.appendChild(createPieceSvgElement({ type: this.engine.player.pieceType, color: 'w' }, this.activePieceStyle));

    const badge = document.createElement('div');
    badge.className = 'rpg-hp-bar is-player';
    const fill = document.createElement('div');
    fill.className = 'rpg-hp-fill';
    badge.appendChild(fill);
    el.appendChild(badge);

    this.entitiesLayer.appendChild(el);
    this.playerNode = { rootEl: el, hpFillEl: fill };
    return this.playerNode;
  }

  _ensureEnemyNode(enemy) {
    let node = this.entityNodes.get(enemy.uid);
    if (node) return node;

    const el = document.createElement('div');
    el.className = `rpg-entity is-enemy is-${enemy.telegraphStyle}`;
    el.appendChild(createPieceSvgElement({ type: enemy.pieceType, color: 'b' }, this.activePieceStyle));

    const hpWrap = document.createElement('div');
    hpWrap.className = 'rpg-hp-pips';
    el.appendChild(hpWrap);

    if (enemy.knockbackResist > 0) {
      const shieldTag = document.createElement('span');
      shieldTag.className = 'rpg-kb-shield-tag';
      shieldTag.textContent = '🛡';
      shieldTag.title = 'Reduce en 1 el Knockback recibido';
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

    pNode.rootEl.style.transform = `translate3d(${pc * 100}%, ${pr * 100}%, 0)`;
    pNode.rootEl.classList.toggle('is-invuln', p.invulnTimer > 0);
    pNode.rootEl.classList.toggle('is-ready', this.engine.canPlayerActNow());
    pNode.hpFillEl.style.width = `${Math.max(0, Math.min(100, (p.hp / Math.max(1, p.maxHp)) * 100))}%`;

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
        const t = easeOutCubic(1 - e.stateTimer / Math.max(0.01, e.travelSec));
        er = e.fromR + (e.toR - e.fromR) * t;
        ec = e.fromC + (e.toC - e.fromC) * t;
      }

      node.rootEl.style.transform = `translate3d(${ec * 100}%, ${er * 100}%, 0)`;
      node.rootEl.classList.toggle('is-telegraphing', e.state === 'telegraph');
      node.rootEl.classList.toggle('is-hit-flash', e.hitFlashTimer > 0);

      if (node.lastHp !== e.hp) {
        node.lastHp = e.hp;
        node.hpWrapEl.replaceChildren();
        for (let k = 0; k < e.maxHp; k++) {
          const pip = document.createElement('span');
          pip.className = `rpg-hp-pip ${k < e.hp ? 'is-full' : 'is-empty'}`;
          node.hpWrapEl.appendChild(pip);
        }
      }
    }
  }

  _renderOverlaySvg() {
    const parts = [];
    const p = this.engine.player;
    const ready = this.engine.canPlayerActNow();

    // 0A. Frozen Tiles (3.0s glacial cyan frost squares from La Aguja de Escarcha)
    for (const tile of this.engine.frozenTiles.values()) {
      const fx = tile.c * 100;
      const fy = tile.r * 100;
      const op = Math.min(0.85, 0.35 + (tile.ttl / 3.0) * 0.5);
      parts.push(
        `<rect x="${fx + 3}" y="${fy + 3}" width="94" height="94" rx="8" fill="rgba(56, 189, 248, ${(op * 0.45).toFixed(2)})" stroke="#7dd3fc" stroke-width="4" opacity="${op.toFixed(2)}" />` +
        `<path d="M ${fx + 18} ${fy + 18} L ${fx + 82} ${fy + 82} M ${fx + 82} ${fy + 18} L ${fx + 18} ${fy + 82}" stroke="#e0f2fe" stroke-width="3" opacity="${(op * 0.7).toFixed(2)}" />`
      );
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
          `<text x="${sx + 50}" y="${sy + 68}" text-anchor="middle" font-size="54" font-weight="900" fill="${isExec ? '#ffffff' : b.warnColor}" stroke="#111" stroke-width="7" paint-order="stroke">!</text>`
        );
      }
    }

    // 1. Player valid 8-direction target hints
    const validTargets = this.engine.getPlayerValidTargets();
    for (let i = 0; i < validTargets.length; i++) {
      const sq = validTargets[i];
      const cx = sq.c * 100 + 50;
      const cy = sq.r * 100 + 50;
      const fill = ready ? 'rgba(129, 182, 76, 0.28)' : 'rgba(148, 163, 184, 0.16)';
      const stroke = ready ? 'rgba(163, 230, 53, 0.65)' : 'rgba(148, 163, 184, 0.35)';
      parts.push(`<circle cx="${cx}" cy="${cy}" r="14" fill="${fill}" stroke="${stroke}" stroke-width="3" />`);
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
      }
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
    const bodyOp = b.phase === 'warn' ? 0.68 : 0.95;
    const fillMain = b.hitFlashTimer > 0
      ? '#fef08a'
      : b.biomeId === 'desert'
        ? '#78350f'
        : b.biomeId === 'snow'
          ? '#0c4a6e'
          : '#3f3f46';
    const fillInner = b.hitFlashTimer > 0
      ? '#fde047'
      : b.biomeId === 'desert'
        ? '#b45309'
        : b.biomeId === 'snow'
          ? '#0284c7'
          : '#52525b';
    const trim = b.warnColor;

    const out = [];
    out.push(`<g opacity="${bodyOp}">`);

    // 1. Multi-square titanic chess chassis (supports rect or '+' cross footprint)
    for (let i = 0; i < b.cells.length; i++) {
      const [dr, dc] = b.cells[i];
      const rx = bx + dc * 100;
      const ry = by + dr * 100;
      out.push(
        `<rect x="${rx + 3}" y="${ry + 3}" width="94" height="94" rx="12" fill="${fillMain}" stroke="#111" stroke-width="5" />` +
        `<rect x="${rx + 12}" y="${ry + 12}" width="76" height="76" rx="8" fill="${fillInner}" opacity="0.55" />`
      );
    }

    // 2. Central Chess Emblem (Titanic Crown / Rook Battlements)
    out.push(
      `<path d="M ${cx - 44} ${cy + 26} L ${cx - 52} ${cy - 22} L ${cx - 22} ${cy - 4} L ${cx} ${cy - 36} L ${cx + 22} ${cy - 4} L ${cx + 52} ${cy - 22} L ${cx + 44} ${cy + 26} Z" fill="${trim}" stroke="#111" stroke-width="6" stroke-linejoin="round" />` +
      `<circle cx="${cx - 18}" cy="${cy + 6}" r="7" fill="#111" />` +
      `<circle cx="${cx + 18}" cy="${cy + 6}" r="7" fill="#111" />`
    );

    // 3. Shielded Column Visual (El Goliat Ajedrezado's left 1x3 Tower Shield)
    if (b.bodyCollisionActive && b.shieldCells && b.shieldCells.length > 0) {
      for (let i = 0; i < b.shieldCells.length; i++) {
        const [dr, dc] = b.shieldCells[i];
        const sx = bx + dc * 100;
        const sy = by + dr * 100;
        out.push(
          `<rect x="${sx + 5}" y="${sy + 5}" width="90" height="90" rx="10" fill="rgba(250, 204, 21, 0.34)" stroke="#facc15" stroke-width="7" />` +
          `<path d="M ${sx + 26} ${sy + 24} L ${sx + 74} ${sy + 24} L ${sx + 74} ${sy + 56} L ${sx + 50} ${sy + 78} L ${sx + 26} ${sy + 56} Z" fill="#eab308" stroke="#111" stroke-width="5" />`
        );
      }
    }

    // 4. Articulated Weapon / Arm Animation (winds up during 'warn', swings/slams during 'execute')
    const swing =
      b.phase === 'warn'
        ? -28 * b.weaponProgress
        : b.phase === 'execute'
          ? -28 + 86 * easeOutCubic(b.weaponProgress)
          : Math.sin(this.engine.elapsedSec * 2.5) * 6;
    const armX = bx + bw - 18;
    const armY = cy;

    if (b.visualTheme === 'siege_wall') {
      // Ariete de Hierro (front iron battering ram)
      const ramOff = b.phase === 'warn' ? -18 * b.weaponProgress : b.phase === 'execute' ? 32 * b.weaponProgress : 0;
      out.push(
        `<g transform="translate(0, ${ramOff.toFixed(1)})">` +
        `<rect x="${bx + 20}" y="${by + bh - 26}" width="${bw - 40}" height="34" rx="10" fill="#71717a" stroke="#111" stroke-width="6" />` +
        `<polygon points="${cx - 48},${by + bh + 8} ${cx},${by + bh + 34} ${cx + 48},${by + bh + 8}" fill="#ef4444" stroke="#111" stroke-width="5" />` +
        `</g>`
      );
    } else if (b.visualTheme === 'checkered_goliath') {
      // Tridente on right arm
      out.push(
        `<g transform="rotate(${swing.toFixed(1)} ${armX} ${armY})">` +
        `<line x1="${armX}" y1="${armY - 90}" x2="${armX}" y2="${armY + 95}" stroke="#e4e4e7" stroke-width="12" stroke-linecap="round" />` +
        `<path d="M ${armX - 28} ${armY + 62} L ${armX - 28} ${armY + 106} M ${armX} ${armY + 66} L ${armX} ${armY + 118} M ${armX + 28} ${armY + 62} L ${armX + 28} ${armY + 106} M ${armX - 28} ${armY + 76} L ${armX + 28} ${armY + 76}" stroke="#ef4444" stroke-width="8" stroke-linecap="round" />` +
        `</g>`
      );
    } else if (b.visualTheme === 'dune_stalker') {
      // Khopesh Encadenada
      out.push(
        `<g transform="rotate(${swing.toFixed(1)} ${armX} ${armY})">` +
        `<line x1="${armX}" y1="${armY}" x2="${armX + 52}" y2="${armY + 68}" stroke="#d97706" stroke-width="9" stroke-dasharray="12 8" />` +
        `<path d="M ${armX + 46} ${armY + 58} C ${armX + 86} ${armY + 66} ${armX + 84} ${armY + 118} ${armX + 36} ${armY + 124} L ${armX + 52} ${armY + 96} Z" fill="#fbbf24" stroke="#111" stroke-width="5" />` +
        `</g>`
      );
    } else if (b.visualTheme === 'solar_pendulum') {
      // Guadaña de Péndulo sweeping below body
      const pendAngle = b.phase === 'execute' ? -55 + 110 * b.weaponProgress : Math.sin(this.engine.elapsedSec * 2.8) * 32;
      out.push(
        `<g transform="rotate(${pendAngle.toFixed(1)} ${cx} ${by + bh - 30})">` +
        `<line x1="${cx}" y1="${by + bh - 30}" x2="${cx}" y2="${by + bh + 90}" stroke="#f59e0b" stroke-width="12" stroke-linecap="round" />` +
        `<path d="M ${cx - 70} ${by + bh + 66} Q ${cx} ${by + bh + 122} ${cx + 70} ${by + bh + 66} Q ${cx} ${by + bh + 92} ${cx - 70} ${by + bh + 66} Z" fill="#fde047" stroke="#111" stroke-width="6" />` +
        `</g>`
      );
    } else if (b.visualTheme === 'frost_spire') {
      // Incensario Glacial
      out.push(
        `<g transform="rotate(${swing.toFixed(1)} ${cx} ${cy})">` +
        `<line x1="${cx}" y1="${cy}" x2="${cx + 72}" y2="${cy + 46}" stroke="#7dd3fc" stroke-width="8" />` +
        `<polygon points="${cx + 72},${cy + 20} ${cx + 96},${cy + 46} ${cx + 72},${cy + 72} ${cx + 48},${cy + 46}" fill="#38bdf8" stroke="#111" stroke-width="5" />` +
        `</g>`
      );
    } else {
      // Cuchilla de Hielo (El Soberano de la Avalancha)
      out.push(
        `<g transform="rotate(${swing.toFixed(1)} ${armX} ${armY})">` +
        `<polygon points="${armX - 16},${armY - 12} ${armX + 16},${armY - 12} ${armX + 22},${armY + 92} ${armX},${armY + 132} ${armX - 22},${armY + 92}" fill="#7dd3fc" stroke="#111" stroke-width="6" />` +
        `<line x1="${armX}" y1="${armY - 6}" x2="${armX}" y2="${armY + 116}" stroke="#e0f2fe" stroke-width="5" />` +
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
    const kbEl = document.getElementById('rpg-hud-kb');
    const enemiesEl = document.getElementById('rpg-hud-enemies');
    const cdFillEl = document.getElementById('rpg-cd-fill');
    const cdTextEl = document.getElementById('rpg-cd-text');
    const pauseBtn = document.getElementById('btn-rpg-pause');

    if (hpEl) hpEl.textContent = `${p.hp}/${p.maxHp}`;
    if (atkEl) atkEl.textContent = String(p.atk);
    if (kbEl) kbEl.textContent = `${p.knockback}`;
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
        const biomeLabel = b.biomeId === 'desert' ? 'Desierto' : b.biomeId === 'snow' ? 'Nieve' : 'Campo';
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
      const pct = p.cooldownTimer <= 0 ? 100 : Math.round((1 - p.cooldownTimer / p.cooldownSec) * 100);
      cdFillEl.style.width = `${Math.max(0, Math.min(100, pct))}%`;
      cdFillEl.classList.toggle('is-ready', ready);
      if (p.bufferedTarget) {
        cdTextEl.textContent = `Buffer activo (${p.cooldownTimer.toFixed(2)}s)`;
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
          const unlockTxt = rew.unlockedBiomeId
            ? ` · ¡Nuevo Bioma desbloqueado!`
            : '';
          subEl.textContent = `🪙 +${rew.gold} Oro${coinsTxt}${unlockTxt}`;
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
