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
import { RPG_ARENA_PRESETS, RPG_ENEMY_LIST } from './rpgData.js';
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
     Lifecycle (Start / Stop / Cleanup)
     ======================================================================== */

  start(arenaId = 'arena_all_six') {
    this.stop();
    this.activePieceStyle = this.getPieceStyle();

    this.engine = new RpgEngine({
      arenaId,
      onEvent: (evt) => this._handleEngineEvent(evt),
    });

    this._buildBoardDom();
    this._renderArenaPresetButtons();
    this._renderBestiaryLegend();
    this._syncBannerOverlay();

    this.isRunning = true;
    this.lastFrameTime = performance.now();
    document.addEventListener('visibilitychange', this._boundVisibility);
    this._renderFrame();
    this.rafId = requestAnimationFrame(this._boundLoop);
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
    const targetArena = arenaId || this.engine.arenaId;
    this.activePieceStyle = this.getPieceStyle();
    this.engine.loadArena(targetArena);
    this._clearEntityNodes();
    this._renderArenaPresetButtons();
    this._syncBannerOverlay();
    this.lastFrameTime = performance.now();
    this._renderFrame();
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
      case 'victory':
        soundEngine.playRpgVictory();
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
    if (enemiesEl) enemiesEl.textContent = `${this.engine.enemies.length}`;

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
    if (!overlay || !this.engine) return;

    if (this.engine.status === 'victory') {
      overlay.classList.remove('hidden');
      overlay.dataset.outcome = 'victory';
      if (titleEl) titleEl.textContent = '¡ARENA COMPLETADA!';
      if (subEl) {
        subEl.textContent = `Derrotaste a ${this.engine.kills} enemigos en ${this.engine.elapsedSec.toFixed(1)} s.`;
      }
    } else if (this.engine.status === 'defeat') {
      overlay.classList.remove('hidden');
      overlay.dataset.outcome = 'defeat';
      if (titleEl) titleEl.textContent = 'DERROTADO';
      if (subEl) {
        subEl.textContent = `Sobreviviste ${this.engine.elapsedSec.toFixed(1)} s · Bajas: ${this.engine.kills}.`;
      }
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
