/**
 * boardView.js
 * Interactive 8x8 chessboard renderer with:
 * - Click-to-move & smooth pointer Drag & Drop
 * - Smooth piece slide animation
 * - Legal move dots & capture rings
 * - Inline promotion picker directly on the target square
 * - Premoves visualization & queuing
 * - Right-click square marks & SVG arrows overlay
 * - Board flipping (F) with synced coordinates
 * - Tile & zone effects rendering
 */

import { ChessEngine, coordsToSquare } from './chessEngine.js';
import { PIECE_REGISTRY, createPieceSvgElement } from './pieces.js';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

/**
 * Centralized, reusable animation pacing & easing configuration for all Party Anomalies.
 * Applies `speedMultiplier: 2.0` so all existing & future anomaly choreographies run
 * smoothly at 2x slower, crystal-clear pacing with GPU-accelerated CSS transforms.
 */
export const ANOMALY_ANIM_CONFIG = {
  speedMultiplier: 2.0,
  moveEasing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  pulseEasing: 'cubic-bezier(0.4, 0, 0.2, 1)',
  scaled(baseMs) {
    return Math.round(baseMs * this.speedMultiplier);
  },
  preMoveLeadMs: 120, // x2 = 240ms
  sight: {
    detectMs: 450, // x2 = 900ms
    shriekMs: 650, // x2 = 1300ms
    dashMs: 320, // x2 = 640ms
    chainPauseMs: 400, // x2 = 800ms
  },
  weight: {
    radarMs: 300, // x2 = 600ms
    strideMs: 260, // x2 = 520ms
    bitePauseMs: 225, // x2 = 450ms
  },
  fracture: {
    floatMs: 300, // x2 = 600ms
    waveMs: 350, // x2 = 700ms
    settleMs: 225, // x2 = 450ms
  },
};

export class BoardView {
  /**
   * @param {HTMLElement} container
   * @param {{
   *   pieceStyle?: string,
   *   showCoordinates?: boolean,
   *   interactive?: boolean,
   *   flipped?: boolean,
   *   getLegalMoves?: (r: number, c: number) => Array<any>,
   *   canInteract?: () => boolean,
   *   canPremovePiece?: (piece: any) => boolean,
   *   onMove?: (fromR: number, fromC: number, toR: number, toC: number, promotion?: string) => void,
   *   onPremove?: (premove: { fromR: number, fromC: number, toR: number, toC: number } | null) => void,
   *   onInspectPiece?: (piece: any, r: number, c: number) => void,
   * }} [options]
   */
  constructor(container, options = {}) {
    this.container = container;
    this.pieceStyle = options.pieceStyle || 'neo';
    this.showCoordinates = options.showCoordinates !== false;
    this.interactive = Boolean(options.interactive);
    this.editorMode = Boolean(options.editorMode);
    this.flipped = Boolean(options.flipped);

    this.callbacks = {
      getLegalMoves: options.getLegalMoves || (() => []),
      getPromotionChoices: options.getPromotionChoices || (() => ['Q', 'R', 'B', 'N']),
      canInteract: options.canInteract || (() => true),
      canPremovePiece: options.canPremovePiece || (() => false),
      onMove: options.onMove || (() => {}),
      onPremove: options.onPremove || (() => {}),
      onInspectPiece: options.onInspectPiece || (() => {}),
      onSelectSquare: options.onSelectSquare || (() => {}),
      onConfirmAbilityTarget: options.onConfirmAbilityTarget || (() => {}),
      onCancelAbilityTarget: options.onCancelAbilityTarget || (() => {}),
      onTargetingPreviewChange: options.onTargetingPreviewChange || (() => {}),
      onEditorSquareClick: options.onEditorSquareClick || (() => {}),
      onEditorSquareRightClick: options.onEditorSquareRightClick || (() => {}),
    };

    this.boardMatrix = null;
    this.renderMeta = {};
    this.lastInputWasTouch = false;
    this.selected = null; // { r, c }
    this.legalTargets = [];
    this.premove = null; // { fromR, fromC, toR, toC }
    this.premoveOrigin = null; // { r, c }
    this.pendingPromotion = null; // { fromR, fromC, toR, toC, color }
    this.targeting = null; // { abilityId, sukunaR, sukunaC, color }
    this.targetingTarget = null;
    this.targetingPreview = []; // [{ r, c }]

    // Right-click annotations & AI hint arrow
    this.markedSquares = new Set(); // "r,c"
    this.arrows = []; // { fromR, fromC, toR, toC }
    this.hintArrow = null; // { fromR, fromC, toR, toC } | null
    this.rightDragStart = null;

    // Left-click drag & drop state
    this.dragState = null;

    this._boundPointerMove = this._onPointerMove.bind(this);
    this._boundPointerUp = this._onPointerUp.bind(this);
    this._resizeTimer = null;
    this._resizeObserver = null;

    if ((this.interactive || this.editorMode) && this.container) {
      this._bindEvents();
    }
    if (this.container) {
      this._setupResizeWatcher();
    }
  }

  _setupResizeWatcher() {
    const onResize = () => {
      if (this._resizeTimer) clearTimeout(this._resizeTimer);
      this._resizeTimer = setTimeout(() => {
        this._resizeTimer = null;
        if (this.dragState?.ghostEl) {
          this.dragState.ghostEl.remove();
          this.dragState = null;
        }
        if (this.targeting && this.boardMatrix) {
          this._updateTargetingPreviewDom();
        }
      }, 90);
    };

    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(onResize);
      this._resizeObserver.observe(this.container);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('resize', onResize, { passive: true });
      window.addEventListener('orientationchange', onResize, { passive: true });
    }
  }

  /* ========================================================================
     Public API
     ======================================================================== */

  setPieceStyle(styleId) {
    this.pieceStyle = styleId;
    if (this.boardMatrix) {
      this.render(this.boardMatrix, this.renderMeta);
    }
  }

  setFlipped(flipped) {
    this.flipped = Boolean(flipped);
    if (this.boardMatrix) {
      this.render(this.boardMatrix, this.renderMeta);
    }
  }

  toggleFlip() {
    this.setFlipped(!this.flipped);
    return this.flipped;
  }

  setPremove(premove) {
    this.premove = premove;
    this.premoveOrigin = null;
    if (this.boardMatrix) {
      this.render(this.boardMatrix, this.renderMeta);
    }
  }

  clearSelection() {
    this.selected = null;
    this.legalTargets = [];
    this.premoveOrigin = null;
    this.pendingPromotion = null;
  }

  clearAnnotations() {
    this.markedSquares.clear();
    this.arrows = [];
  }

  setHintArrow(arrow) {
    this.hintArrow = arrow;
    if (this.boardMatrix) {
      this.render(this.boardMatrix, this.renderMeta);
    }
  }

  clearHintArrow() {
    this.hintArrow = null;
  }

  setTargetingMode(config) {
    this.targeting = config;
    this.targetingTarget = null;
    this.targetingPreview = [];
    this.targetingValid = true;
    this.fugaRays = [];
    this.fugaActiveRay = null;
    this.redRays = [];
    this.redActiveRay = null;
    this.gojoCenters = [];
    this.necroSquares = [];
    this.necroSphereRays = [];
    this.necroSphereActiveRay = null;
    if (config && config.abilityId === 'shrine') {
      this.targetingTarget = { r: config.sukunaR, c: config.sukunaC };
      this.targetingPreview = ChessEngine.getAbilitySquares(
        config.sukunaR,
        config.sukunaC,
        'shrine'
      );
    } else if (config && config.abilityId === 'fuga') {
      this.fugaRays = ChessEngine.getAllFugaRays(config.sukunaR, config.sukunaC, this.boardMatrix);
    } else if (config && config.abilityId === 'gojo-red') {
      this.redRays = ChessEngine.getAllGojoRedRays(config.originR, config.originC, this.boardMatrix);
    } else if (
      config &&
      (config.abilityId === 'necro-summon' ||
        config.abilityId === 'necro-revive' ||
        config.abilityId === 'necro-launch-pick' ||
        config.abilityId === 'sov-ascension' ||
        config.abilityId === 'sov-aegis')
    ) {
      this.necroSquares = config.validSquares || [];
      if (
        config.abilityId === 'sov-aegis' &&
        this.necroSquares.length === 1 &&
        this.necroSquares[0].r === config.originR &&
        this.necroSquares[0].c === config.originC
      ) {
        // Direct pre-move self-Aegis: preselect Sovereign square so cyan highlight & touch confirm bar appear immediately
        this.targetingTarget = { r: config.originR, c: config.originC };
        this.targetingPreview = [{ r: config.originR, c: config.originC }];
      }
    } else if (config && config.abilityId === 'sov-glory') {
      this.targetingTarget = { r: config.originR, c: config.originC };
      this.targetingPreview = ChessEngine.getGloryAreaSquares(config.originR, config.originC);
    } else if (config && config.abilityId === 'necro-dark-sphere') {
      this.necroSphereRays = ChessEngine.getAllDarkSphereRays(
        config.originR,
        config.originC,
        this.boardMatrix
      );
    } else if (config && config.abilityId === 'necro-launch-aim') {
      this.fugaRays = ChessEngine.getAllLaunchRays(
        config.zombieR,
        config.zombieC,
        this.boardMatrix
      );
    } else if (config && config.size) {
      const initR = config.initialHoverR ?? config.originR;
      const initC = config.initialHoverC ?? config.originC;
      this.gojoCenters = ChessEngine.getGojoAdjacentCenters(config.originR, config.originC);
      this.targetingTarget = { r: initR, c: initC };
      this.targetingPreview = ChessEngine.getGojoAreaSquares(
        config.originR,
        config.originC,
        config.size,
        initR,
        initC
      );
    }
    if (config?.validateTarget && this.targetingTarget) {
      this.targetingValid = Boolean(config.validateTarget(config.abilityId, this.targetingTarget));
    }
    if (this.boardMatrix) {
      this.render(this.boardMatrix, this.renderMeta);
    }
    this._emitTargetingPreviewChange();
  }

  clearTargetingMode() {
    this.targeting = null;
    this.targetingTarget = null;
    this.targetingPreview = [];
    this.fugaRays = [];
    this.fugaActiveRay = null;
    this.redRays = [];
    this.redActiveRay = null;
    this.gojoCenters = [];
    this.necroSquares = [];
    this.necroSphereRays = [];
    this.necroSphereActiveRay = null;
    if (this.boardMatrix) {
      this.render(this.boardMatrix, this.renderMeta);
    }
    this.callbacks.onTargetingPreviewChange(null);
  }

  _isCoarsePointer(e) {
    if (e?.pointerType === 'touch') {
      this.lastInputWasTouch = true;
      return true;
    }
    if (e?.pointerType === 'mouse') {
      this.lastInputWasTouch = false;
      return false;
    }
    return (
      this.lastInputWasTouch ||
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(pointer: coarse)').matches)
    );
  }

  _getTargetKey(target) {
    if (!target) return '';
    if (typeof target.dr === 'number' || typeof target.dc === 'number') {
      return `dir:${target.dr ?? 0},${target.dc ?? 0}`;
    }
    if (typeof target.r === 'number' || typeof target.c === 'number') {
      return `sq:${target.r ?? -1},${target.c ?? -1}`;
    }
    return JSON.stringify(target);
  }

  _emitTargetingPreviewChange() {
    if (!this.targeting) {
      this.callbacks.onTargetingPreviewChange(null);
      return;
    }
    this.callbacks.onTargetingPreviewChange({
      abilityId: this.targeting.abilityId,
      target: this.targetingTarget,
      valid: Boolean(this.targetingTarget && this.targetingValid !== false),
      isTouch: this._isCoarsePointer(),
    });
  }

  confirmCurrentTarget() {
    if (!this.targeting || !this.targetingTarget || this.targetingValid === false) return false;
    const { abilityId } = this.targeting;
    const target = this.targetingTarget;
    this.callbacks.onConfirmAbilityTarget(abilityId, target);
    return true;
  }

  playAbilityFx(fxType, squares = [], durationMs = 620) {
    if (!this.container || !Array.isArray(squares)) return;
    for (const sq of squares) {
      const el = this.container.querySelector(
        `.board-square[data-r="${sq.r}"][data-c="${sq.c}"]`
      );
      if (!el) continue;
      const fx = document.createElement('div');
      fx.className = `ability-fx fx-${fxType}`;
      fx.style.setProperty('--fx-duration', `${durationMs}ms`);
      el.appendChild(fx);
      setTimeout(() => fx.remove(), durationMs + 60);
    }
  }

  /**
   * Maps logical board coordinates (row, col) to exact center coordinates inside
   * the proportional 800x800 SVG overlay, honoring board flip state.
   */
  getSquareCenter800(row, col) {
    const visualCol = this.flipped ? 7 - col : col;
    const visualRow = this.flipped ? 7 - row : row;
    return {
      cx: visualCol * 100 + 50,
      cy: visualRow * 100 + 50,
    };
  }

  /**
   * Triggers a brief ominous shake + dark flash on the board when an Anomaly acts.
   */
  playAnomalyBoardShake(intense = false) {
    if (!this.container) return;
    const cls = intense ? 'is-anomaly-shake-hard' : 'is-anomaly-shake';
    this.container.classList.remove('is-anomaly-shake', 'is-anomaly-shake-hard');
    void this.container.offsetWidth;
    this.container.classList.add(cls);
    setTimeout(() => {
      this.container?.classList.remove(cls);
    }, intense ? 520 : 340);
  }

  /**
   * Draws a proportional red targeting sightline inside the 800x800 board overlay SVG
   * (z-index: 45, strictly aligned center-to-center over the 64 squares at any viewport size).
   */
  drawAnomalySightLine(fromR, fromC, toR, toC, durationMs = 900) {
    if (!this.container) return;
    const overlaySvg = this.container.querySelector('.board-overlay-svg');
    if (!overlaySvg) return;

    const p1 = this.getSquareCenter800(fromR, fromC);
    const p2 = this.getSquareCenter800(toR, toC);

    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('class', 'anomaly-sight-group');
    g.style.setProperty('--sight-duration', `${durationMs}ms`);
    g.innerHTML =
      `<line x1="${p1.cx}" y1="${p1.cy}" x2="${p2.cx}" y2="${p2.cy}" stroke="rgba(239, 68, 68, 0.35)" stroke-width="24" stroke-linecap="round" />` +
      `<line x1="${p1.cx}" y1="${p1.cy}" x2="${p2.cx}" y2="${p2.cy}" stroke="#ef4444" stroke-width="10" stroke-dasharray="22 12" stroke-linecap="round" />` +
      `<circle cx="${p1.cx}" cy="${p1.cy}" r="18" fill="rgba(252, 165, 165, 0.45)" stroke="#dc2626" stroke-width="6" />` +
      `<circle cx="${p2.cx}" cy="${p2.cy}" r="24" fill="none" stroke="#ef4444" stroke-width="7" />`;

    overlaySvg.appendChild(g);
    setTimeout(() => g.remove(), durationMs + 50);
  }

  /**
   * Runs the violent shriek shake + crimson aura on Monstruo Tímido's square before dashing.
   */
  playAnomalyShriekOnSquare(r, c, durationMs = 1300) {
    if (!this.container) return;
    const sqEl = this.container.querySelector(`.board-square[data-r="${r}"][data-c="${c}"]`);
    if (!sqEl) return;
    sqEl.classList.add('is-anomaly-shrieking');
    setTimeout(() => sqEl.classList.remove('is-anomaly-shrieking'), durationMs);
  }

  /**
   * Smoothly animates the Anomaly piece from (fromR, fromC) to (toR, toC) using
   * GPU-accelerated translate3d + scale transitions driven by ANOMALY_ANIM_CONFIG.
   */
  animateAnomalyStep(fromR, fromC, toR, toC, durationMs = 520, style = 'stride') {
    if (!this.container) return;
    const sqEl = this.container.querySelector(`.board-square[data-r="${toR}"][data-c="${toC}"]`);
    const svg = sqEl?.querySelector('.piece-svg');
    if (!sqEl || !svg) return;

    const fromVr = this.flipped ? 7 - fromR : fromR;
    const fromVc = this.flipped ? 7 - fromC : fromC;
    const toVr = this.flipped ? 7 - toR : toR;
    const toVc = this.flipped ? 7 - toC : toC;
    const dx = (fromVc - toVc) * 100;
    const dy = (fromVr - toVr) * 100;

    if (style === 'float') {
      this.playAbilityFx('anomaly-trail', [{ r: fromR, c: fromC }], Math.round(durationMs * 0.9));
    }

    const easing =
      style === 'float' ? ANOMALY_ANIM_CONFIG.pulseEasing : ANOMALY_ANIM_CONFIG.moveEasing;
    const scaleStart = style === 'dash' ? 1.14 : style === 'stride' ? 1.1 : 1.05;

    svg.style.willChange = 'transform';
    svg.style.transition = 'none';
    svg.style.transform = `translate3d(${dx}%, ${dy}%, 0) scale(${scaleStart})`;
    void svg.getBoundingClientRect();
    requestAnimationFrame(() => {
      svg.style.transition = `transform ${durationMs}ms ${easing}`;
      svg.style.transform = 'translate3d(0, 0, 0) scale(1.06)';
      setTimeout(() => {
        if (svg) {
          svg.style.transition = '';
          svg.style.transform = '';
          svg.style.willChange = '';
        }
      }, durationMs + 40);
    });
  }

  /**
   * Spawns a floating status text badge rising above a board square (e.g. "+8 PTS (14/20)").
   */
  showFloatingText(r, c, text) {
    if (!this.container || !text) return;
    const sqEl = this.container.querySelector(`.board-square[data-r="${r}"][data-c="${c}"]`);
    if (!sqEl) return;
    const tag = document.createElement('div');
    tag.className = 'board-floating-text';
    tag.textContent = text;
    sqEl.appendChild(tag);
    setTimeout(() => tag.remove(), 1250);
  }

  /**
   * Renders the board matrix and optional metadata.
   * @param {(object|string|null)[][]} matrix
   * @param {{
   *   lastMove?: any,
   *   checkKingPos?: { r: number, c: number } | null,
   *   tileEffects?: Array<any>,
   *   zoneEffects?: Array<any>,
   *   animateMove?: { fromR: number, fromC: number, toR: number, toC: number } | null,
   * }} [meta]
   */
  render(matrix, meta = {}) {
    if (!this.container) return;
    this.boardMatrix = matrix;
    this.renderMeta = { ...meta, animateMove: null };

    const boardEl = document.createElement('div');
    boardEl.className = 'chess-board';

    const lastMove = meta.lastMove || null;
    const checkKing = meta.checkKingPos || null;
    const tileEffects = meta.tileEffects || [];
    const zoneEffects = meta.zoneEffects || [];
    const suppressedShields = meta.suppressedShields || new Set();

    for (let vr = 0; vr < 8; vr++) {
      for (let vc = 0; vc < 8; vc++) {
        const r = this.flipped ? 7 - vr : vr;
        const c = this.flipped ? 7 - vc : vc;
        const sqName = coordsToSquare(r, c);
        const isLight = (r + c) % 2 === 0;

        const squareEl = document.createElement('div');
        squareEl.className = `board-square ${isLight ? 'is-light' : 'is-dark'}`;
        squareEl.dataset.r = String(r);
        squareEl.dataset.c = String(c);
        squareEl.dataset.row = String(r);
        squareEl.dataset.col = String(c);
        squareEl.dataset.square = sqName;

        // Last move highlight
        if (
          lastMove &&
          ((lastMove.fromR === r && lastMove.fromC === c) ||
            (lastMove.toR === r && lastMove.toC === c))
        ) {
          squareEl.classList.add('is-last-move');
        }

        // Selected square
        if (
          (this.selected && this.selected.r === r && this.selected.c === c) ||
          (this.premoveOrigin && this.premoveOrigin.r === r && this.premoveOrigin.c === c)
        ) {
          squareEl.classList.add('is-selected');
        }

        // Premove highlight
        if (
          this.premove &&
          ((this.premove.fromR === r && this.premove.fromC === c) ||
            (this.premove.toR === r && this.premove.toC === c))
        ) {
          squareEl.classList.add('is-premove');
        }

        // King in check highlight
        if (checkKing && checkKing.r === r && checkKing.c === c) {
          squareEl.classList.add('is-in-check');
        }

        // Right-click marked square
        if (this.markedSquares.has(`${r},${c}`)) {
          squareEl.classList.add('is-marked');
        }

        // Zone effects (e.g. Malevolent Shrine)
        const activeZone = zoneEffects.find((z) => z.squares?.includes(sqName));
        if (activeZone) {
          squareEl.classList.add('has-zone-effect');
          if (activeZone.type === 'shrine') {
            squareEl.classList.add('has-zone-shrine');
          }
        }

        // Tile effects (blocked / hazard / fire)
        const tileEff = tileEffects.find((eff) => eff.square === sqName);
        if (tileEff) {
          squareEl.classList.add(`tile-effect-${tileEff.type}`);
          if (tileEff.type !== 'fire') {
            const badge = document.createElement('span');
            badge.className = 'tile-effect-badge';
            badge.textContent = tileEff.turnsLeft != null ? String(tileEff.turnsLeft) : '•';
            badge.title = tileEff.label || tileEff.type;
            squareEl.appendChild(badge);
          }
        }

        // Ability targeting preview highlight
        if (this.targeting && this.targetingPreview.some((t) => t.r === r && t.c === c)) {
          squareEl.classList.add('is-target-preview', `is-target-${this.targeting.abilityId}`);
          if (this.targetingValid === false) {
            squareEl.classList.add('is-target-invalid');
          }
        }

        // Coordinates
        if (this.showCoordinates) {
          if (vc === 0) {
            const rankSpan = document.createElement('span');
            rankSpan.className = 'board-coord-rank';
            rankSpan.textContent = String(8 - r);
            squareEl.appendChild(rankSpan);
          }
          if (vr === 7) {
            const fileSpan = document.createElement('span');
            fileSpan.className = 'board-coord-file';
            fileSpan.textContent = FILES[c];
            squareEl.appendChild(fileSpan);
          }
        }

        // Piece SVG
        const piece = matrix?.[r]?.[c];
        if (piece) {
          squareEl.classList.add('has-piece');
          const isAnomalyPiece = Boolean(
            piece.color === 'neutral' || piece.invulnerable || PIECE_REGISTRY[piece.type]?.isAnomaly
          );
          if (isAnomalyPiece) {
            squareEl.classList.add('has-anomaly');
            const anomSt = meta.anomalyState;
            if (anomSt && anomSt.frequency === 2) {
              const awakeNext = (anomSt.movesSinceAct || 0) + 1 >= 2;
              const freqBadge = document.createElement('span');
              freqBadge.className = `anomaly-freq-badge ${awakeNext ? 'is-awake' : 'is-dormant'}`;
              freqBadge.textContent = awakeNext ? '¡ACTIVA!' : '1/2';
              freqBadge.title = awakeNext
                ? 'La Anomalía despertará al final de esta jugada'
                : 'Contador de ronda: 1/2 (despertará tras el siguiente turno)';
              squareEl.appendChild(freqBadge);
            }
          }
          const svg = createPieceSvgElement(piece, this.pieceStyle);

          // Fracture Anomaly crack overlay (1 stack = cracked, 2 stacks = shattered)
          const fractureStacks = Number(piece.state?.fractureStacks) || 0;
          if (fractureStacks >= 1 && !isAnomalyPiece) {
            squareEl.classList.add('has-fracture');
            const crackEl = document.createElement('div');
            crackEl.className = 'fracture-crack-overlay';
            crackEl.innerHTML =
              '<svg viewBox="0 0 100 100" aria-hidden="true">' +
              '<path d="M52 10 L43 34 L58 48 L36 68 L48 92" fill="none" stroke="#c084fc" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>' +
              '<path d="M52 10 L43 34 L58 48 L36 68 L48 92" fill="none" stroke="#111" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
              '<path d="M43 34 L24 42 M58 48 L78 40 M36 68 L20 74" fill="none" stroke="#a855f7" stroke-width="2.6" stroke-linecap="round"/>' +
              '</svg>';
            squareEl.appendChild(crackEl);

            const fracBadge = document.createElement('span');
            fracBadge.className = 'fracture-badge';
            fracBadge.title = `Fisura activa (${fractureStacks}/2): otra marca de la Entidad de Fisura destruirá esta pieza`;
            fracBadge.textContent = `${fractureStacks}/2`;
            squareEl.appendChild(fracBadge);
          }

          // Universal Shield & 2/2 HP Magic Shield visual indicator
          if (piece.state?.shield === true) {
            const isSuppressed = suppressedShields.has(`${r},${c}`);
            const maxHp = piece.state?.shieldMaxHp || 1;
            const hp = typeof piece.state?.shieldHp === 'number' ? piece.state.shieldHp : 1;

            if (isSuppressed) {
              squareEl.classList.add('has-shield-suppressed');
            } else if (maxHp >= 2) {
              squareEl.classList.add(hp >= 2 ? 'has-shield-2hp' : 'has-shield-1hp');
            } else {
              squareEl.classList.add('has-active-shield');
            }

            const shieldBadge = document.createElement('span');
            shieldBadge.className = `piece-shield-badge ${
              isSuppressed
                ? 'is-suppressed'
                : maxHp >= 2
                  ? hp >= 2
                    ? 'is-magic-2hp'
                    : 'is-magic-1hp'
                  : ''
            }`;
            shieldBadge.title = isSuppressed
              ? 'Escudo anulado temporalmente (último recurso ante mate)'
              : maxHp >= 2
                ? `Escudo Mágico activo (${hp}/${maxHp} HP)`
                : 'Escudo activo (absorbe 1 captura o 1 impacto de habilidad)';
            shieldBadge.innerHTML =
              maxHp >= 2
                ? `<span>${hp}</span>`
                : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2L4 5v6c0 5.25 3.4 10.15 8 11.5 4.6-1.35 8-6.25 8-11.5V5l-8-3z"/></svg>';
            squareEl.appendChild(shieldBadge);
          }

          // Zombie visual overlay: spectral aura + controlling-side base ring & skull corner emblem
          if (piece.state?.isZombie) {
            squareEl.classList.add('is-zombie-piece', `is-zombie-ctrl-${piece.color}`);
            const skull = document.createElement('span');
            skull.className = `zombie-ctrl-skull is-ctrl-${piece.color}`;
            skull.title = `Zombi controlado por ${piece.color === 'w' ? 'Blancas' : 'Negras'}`;
            skull.textContent = '☠';
            squareEl.appendChild(skull);
          }

          // Sovereign Exalted visual indicator: glowing golden crown badge
          if (piece.state?.isExalted) {
            squareEl.classList.add('is-exalted-piece');
            const crown = document.createElement('span');
            crown.className = 'exalted-crown-badge';
            crown.title = 'EXALTADO (+1 PTS extra a tus Súper Fichas al capturar)';
            crown.textContent = '♛';
            squareEl.appendChild(crown);
          }

          // Anomaly post-move slide / teleport animation
          const anomSteps = meta.animateMove?.anomalyEvent?.steps;
          if (isAnomalyPiece && Array.isArray(anomSteps) && anomSteps.length > 0) {
            const firstStep = anomSteps[0];
            const lastStep = anomSteps[anomSteps.length - 1];
            if (lastStep.toR === r && lastStep.toC === c) {
              const fromVr = this.flipped ? 7 - firstStep.fromR : firstStep.fromR;
              const fromVc = this.flipped ? 7 - firstStep.fromC : firstStep.fromC;
              const dx = (fromVc - vc) * 100;
              const dy = (fromVr - vr) * 100;
              svg.style.transition = 'none';
              svg.style.transform = `translate(${dx}%, ${dy}%) scale(1.08)`;
              requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                  svg.style.transition = 'transform 280ms cubic-bezier(0.22, 1, 0.36, 1)';
                  svg.style.transform = '';
                });
              });
            }
          }

          // Universal Shield Bounce animation on attacker + Knockback slide & shatter on defender
          if (meta.animateMove?.shieldBounce) {
            const kb = meta.animateMove.knockback;
            if (meta.animateMove.fromR === r && meta.animateMove.fromC === c) {
              const toVr = this.flipped ? 7 - meta.animateMove.toR : meta.animateMove.toR;
              const toVc = this.flipped ? 7 - meta.animateMove.toC : meta.animateMove.toC;
              const dx = (toVc - vc) * 72;
              const dy = (toVr - vr) * 72;
              svg.style.setProperty('--bounce-dx', `${dx}%`);
              svg.style.setProperty('--bounce-dy', `${dy}%`);
              svg.classList.add('animate-shield-bounce');
            } else if (kb && kb.toR === r && kb.toC === c) {
              const fromVr = this.flipped ? 7 - kb.fromR : kb.fromR;
              const fromVc = this.flipped ? 7 - kb.fromC : kb.fromC;
              const dx = (fromVc - vc) * 100;
              const dy = (fromVr - vr) * 100;
              svg.style.transition = 'none';
              svg.style.transform = `translate(${dx}%, ${dy}%) scale(1.06)`;
              requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                  svg.style.transition = 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)';
                  svg.style.transform = 'translate(0, 0) scale(1)';
                });
              });
              const fx = document.createElement('div');
              fx.className = 'ability-fx fx-shield-break';
              squareEl.appendChild(fx);
              setTimeout(() => fx.remove(), 550);
            } else if (meta.animateMove.toR === r && meta.animateMove.toC === c) {
              const fx = document.createElement('div');
              fx.className = 'ability-fx fx-shield-break';
              squareEl.appendChild(fx);
              setTimeout(() => fx.remove(), 550);
            }
          } else if (meta.animateMove && meta.animateMove.toR === r && meta.animateMove.toC === c) {
            // Smooth normal move animation
            const fromVr = this.flipped ? 7 - meta.animateMove.fromR : meta.animateMove.fromR;
            const fromVc = this.flipped ? 7 - meta.animateMove.fromC : meta.animateMove.fromC;
            const dx = (fromVc - vc) * 100;
            const dy = (fromVr - vr) * 100;
            svg.style.transition = 'none';
            svg.style.transform = `translate(${dx}%, ${dy}%)`;
            requestAnimationFrame(() => {
              requestAnimationFrame(() => {
                svg.style.transition = 'transform 165ms cubic-bezier(0.22, 1, 0.36, 1)';
                svg.style.transform = 'translate(0, 0)';
              });
            });
          }

          squareEl.appendChild(svg);
        }

        // Legal move indicators (dot, capture ring, or shield hit / knockback ring)
        const legalMove = this.legalTargets.find((m) => m.toR === r && m.toC === c);
        if (legalMove) {
          const indicator = document.createElement('span');
          if (legalMove.shieldHit) {
            indicator.className = legalMove.willKnockback
              ? 'legal-ring is-shield-knockback'
              : 'legal-ring is-shield-hit';
            indicator.title = legalMove.willKnockback
              ? 'Impacto de Escudo + Knockback (empuja 1 casilla)'
              : 'Impacto de Escudo (casilla trasera ocupada)';
            squareEl.appendChild(indicator);
            if (legalMove.willKnockback) {
              const kbTag = document.createElement('span');
              kbTag.className = 'knockback-hint-badge';
              kbTag.textContent = '⇥';
              kbTag.title = 'Knockback: empuja 1 casilla hacia atrás';
              squareEl.appendChild(kbTag);
            }
          } else {
            indicator.className = legalMove.capture ? 'legal-ring' : 'legal-dot';
            squareEl.appendChild(indicator);
          }
        }

        boardEl.appendChild(squareEl);
      }
    }

    // SVG Arrows Overlay & Proportional 800x800 Dynamic Effects Overlay inside the 64-square board
    boardEl.appendChild(this._createArrowsOverlay());
    const fxOverlaySvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    fxOverlaySvg.setAttribute('class', 'board-overlay-svg');
    fxOverlaySvg.setAttribute('viewBox', '0 0 800 800');
    fxOverlaySvg.setAttribute('preserveAspectRatio', 'none');
    boardEl.appendChild(fxOverlaySvg);

    // Inline Promotion Picker directly over target square
    if (this.pendingPromotion) {
      boardEl.appendChild(this._createPromotionOverlay(this.pendingPromotion));
    }

    this.container.replaceChildren(boardEl);
    if (this.targeting) {
      this._updateTargetingPreviewDom();
    }
  }

  /* ========================================================================
     SVG Arrows Overlay
     ======================================================================== */

  _createArrowsOverlay() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'board-arrows-layer');
    svg.setAttribute('viewBox', '0 0 800 800');
    svg.setAttribute('preserveAspectRatio', 'none');

    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
    marker.setAttribute('id', 'cc-arrowhead');
    marker.setAttribute('markerWidth', '4');
    marker.setAttribute('markerHeight', '4');
    marker.setAttribute('refX', '2.4');
    marker.setAttribute('refY', '2');
    marker.setAttribute('orient', 'auto');

    const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    poly.setAttribute('points', '0 0, 4 2, 0 4');
    poly.setAttribute('fill', 'rgba(245, 166, 35, 0.88)');
    marker.appendChild(poly);
    defs.appendChild(marker);

    const hintMarker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
    hintMarker.setAttribute('id', 'cc-hint-arrowhead');
    hintMarker.setAttribute('markerWidth', '4');
    hintMarker.setAttribute('markerHeight', '4');
    hintMarker.setAttribute('refX', '2.4');
    hintMarker.setAttribute('refY', '2');
    hintMarker.setAttribute('orient', 'auto');

    const hintPoly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    hintPoly.setAttribute('points', '0 0, 4 2, 0 4');
    hintPoly.setAttribute('fill', 'rgba(129, 182, 76, 0.94)');
    hintMarker.appendChild(hintPoly);
    defs.appendChild(hintMarker);

    svg.appendChild(defs);

    const drawArrow = (arr, color, markerId) => {
      const fromVr = this.flipped ? 7 - arr.fromR : arr.fromR;
      const fromVc = this.flipped ? 7 - arr.fromC : arr.fromC;
      const toVr = this.flipped ? 7 - arr.toR : arr.toR;
      const toVc = this.flipped ? 7 - arr.toC : arr.toC;

      const x1 = fromVc * 100 + 50;
      const y1 = fromVr * 100 + 50;
      const x2 = toVc * 100 + 50;
      const y2 = toVr * 100 + 50;

      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len < 1) return;

      const endX = x2 - (dx / len) * 20;
      const endY = y2 - (dy / len) * 20;

      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', String(x1));
      line.setAttribute('y1', String(y1));
      line.setAttribute('x2', String(endX));
      line.setAttribute('y2', String(endY));
      line.setAttribute('stroke', color);
      line.setAttribute('stroke-width', '15');
      line.setAttribute('stroke-linecap', 'round');
      line.setAttribute('marker-end', `url(#${markerId})`);
      svg.appendChild(line);
    };

    if (this.hintArrow) {
      drawArrow(this.hintArrow, 'rgba(129, 182, 76, 0.9)', 'cc-hint-arrowhead');
    }

    for (const arr of this.arrows) {
      drawArrow(arr, 'rgba(245, 166, 35, 0.85)', 'cc-arrowhead');
    }

    return svg;
  }

  /* ========================================================================
     Inline Promotion Overlay (directly on target square)
     ======================================================================== */

  _createPromotionOverlay(promo) {
    const backdrop = document.createElement('div');
    backdrop.className = 'promotion-backdrop';
    backdrop.addEventListener('pointerdown', (e) => {
      if (e.target === backdrop) {
        this.pendingPromotion = null;
        this.clearSelection();
        this.render(this.boardMatrix, this.renderMeta);
      }
    });

    const vr = this.flipped ? 7 - promo.toR : promo.toR;
    const vc = this.flipped ? 7 - promo.toC : promo.toC;
    const opensDown = vr === 0;

    const rawChoices =
      Array.isArray(promo.choices) && promo.choices.length > 0
        ? promo.choices
        : this.callbacks.getPromotionChoices();
    const isVariantGrid = rawChoices.length > 4;

    const picker = document.createElement('div');
    picker.className = `promotion-picker ${opensDown ? 'opens-down' : 'opens-up'}${
      isVariantGrid ? ' is-variant-grid' : ''
    }`;

    if (isVariantGrid) {
      const leftPct = Math.min(50, Math.max(0, vc * 12.5 - 18.75));
      picker.style.left = `${leftPct}%`;
    } else {
      picker.style.left = `${vc * 12.5}%`;
    }

    if (opensDown) {
      picker.style.top = '0%';
    } else {
      picker.style.bottom = '0%';
    }

    let orderedChoices;
    if (isVariantGrid) {
      const topRow = rawChoices.slice(0, 4);
      const bottomRow = rawChoices.slice(4, 8);
      orderedChoices = opensDown ? [...topRow, ...bottomRow] : [...bottomRow, ...topRow];
    } else {
      orderedChoices = opensDown ? [...rawChoices] : [...rawChoices].reverse();
    }

    for (const type of orderedChoices) {
      const def = PIECE_REGISTRY[type];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `promotion-choice-btn${def?.isCustom ? ' is-variant-choice' : ''}`;
      btn.title = `Coronar a ${def?.name || type}`;
      btn.appendChild(createPieceSvgElement({ type, color: promo.color }, this.pieceStyle));
      if (isVariantGrid) {
        const tag = document.createElement('span');
        tag.className = 'promotion-choice-tag';
        tag.textContent = def?.sanCode || type;
        btn.appendChild(tag);
      }
      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        const { fromR, fromC, toR, toC } = promo;
        this.pendingPromotion = null;
        this.clearSelection();
        this.callbacks.onMove(fromR, fromC, toR, toC, type);
      });
      picker.appendChild(btn);
    }

    backdrop.appendChild(picker);
    return backdrop;
  }

  /* ========================================================================
     Pointer Interaction (Click, Drag & Drop, Right-Click Marks & Arrows)
     ======================================================================== */

  _bindEvents() {
    this.container.addEventListener('contextmenu', (e) => e.preventDefault());
    this.container.addEventListener('pointerdown', (e) => this._onPointerDown(e));
    this.container.addEventListener('pointermove', (e) => this._onBoardHover(e));
    this.container.addEventListener(
      'touchmove',
      (e) => {
        if (!this.targeting || !e.touches || e.touches.length === 0) return;
        this.lastInputWasTouch = true;
        const t = e.touches[0];
        this._onBoardHover({ clientX: t.clientX, clientY: t.clientY, pointerType: 'touch' });
      },
      { passive: true }
    );
  }

  _onBoardHover(e) {
    if (
      !this.targeting ||
      this.targeting.abilityId === 'shrine' ||
      this.targeting.abilityId === 'sov-glory'
    ) {
      return;
    }
    const sq = this._getSquareFromPoint(e.clientX, e.clientY);
    if (!sq) return;

    let nextTarget = null;
    if (this.targeting.abilityId === 'dismantle') {
      const rawDr = sq.r - this.targeting.sukunaR;
      const rawDc = sq.c - this.targeting.sukunaC;
      if (rawDr === 0 && rawDc === 0) return;
      // Snap to nearest of the 8 compass directions
      const angle = Math.atan2(rawDr, rawDc);
      const octant = Math.round(angle / (Math.PI / 4));
      const dirs = [
        { dr: 0, dc: 1 },
        { dr: 1, dc: 1 },
        { dr: 1, dc: 0 },
        { dr: 1, dc: -1 },
        { dr: 0, dc: -1 },
        { dr: -1, dc: -1 },
        { dr: -1, dc: 0 },
        { dr: -1, dc: 1 },
      ];
      nextTarget = dirs[((octant % 8) + 8) % 8];
      if (
        this.targetingTarget &&
        this.targetingTarget.dr === nextTarget.dr &&
        this.targetingTarget.dc === nextTarget.dc
      ) {
        return;
      }
    } else if (this.targeting.abilityId === 'fuga') {
      const rawDr = sq.r - this.targeting.sukunaR;
      const rawDc = sq.c - this.targeting.sukunaC;
      const onQueenLine =
        (rawDr !== 0 || rawDc !== 0) &&
        (rawDr === 0 || rawDc === 0 || Math.abs(rawDr) === Math.abs(rawDc));

      if (!onQueenLine) {
        if (this.fugaActiveRay) {
          this.fugaActiveRay = null;
          this.targetingTarget = null;
          this.targetingPreview = [];
          this._updateTargetingPreviewDom();
        }
        return;
      }

      const dr = Math.sign(rawDr);
      const dc = Math.sign(rawDc);
      const matched = (this.fugaRays || []).find((r) => r.dir.dr === dr && r.dir.dc === dc) || null;
      if (!matched) return;

      if (
        this.fugaActiveRay &&
        this.fugaActiveRay.dir.dr === matched.dir.dr &&
        this.fugaActiveRay.dir.dc === matched.dir.dc
      ) {
        return;
      }

      this.fugaActiveRay = matched;
      this.targetingTarget = matched.dir;
      this.targetingPreview = matched.area;
      this.targetingValid = this.targeting.validateTarget
        ? Boolean(this.targeting.validateTarget('fuga', matched.dir))
        : true;
      this._updateTargetingPreviewDom();
      return;
    } else if (this.targeting.abilityId === 'gojo-red') {
      const rawDr = sq.r - this.targeting.originR;
      const rawDc = sq.c - this.targeting.originC;
      const dist = Math.max(Math.abs(rawDr), Math.abs(rawDc));
      const onQueenLine =
        dist >= 1 &&
        dist <= 6 &&
        (rawDr === 0 || rawDc === 0 || Math.abs(rawDr) === Math.abs(rawDc));

      if (!onQueenLine) {
        if (this.redActiveRay) {
          this.redActiveRay = null;
          this.targetingTarget = null;
          this.targetingPreview = [];
          this._updateTargetingPreviewDom();
        }
        return;
      }

      const dr = Math.sign(rawDr);
      const dc = Math.sign(rawDc);
      const matched = (this.redRays || []).find((r) => r.dir.dr === dr && r.dir.dc === dc) || null;
      if (!matched) {
        if (this.redActiveRay) {
          this.redActiveRay = null;
          this.targetingTarget = null;
          this.targetingPreview = [];
          this._updateTargetingPreviewDom();
        }
        return;
      }

      if (
        this.redActiveRay &&
        this.redActiveRay.dir.dr === matched.dir.dr &&
        this.redActiveRay.dir.dc === matched.dir.dc
      ) {
        return;
      }

      this.redActiveRay = matched;
      this.targetingTarget = matched.dir;
      this.targetingPreview = matched.area;
      this.targetingValid = this.targeting.validateTarget
        ? Boolean(this.targeting.validateTarget('gojo-red', matched.dir))
        : true;
      this._updateTargetingPreviewDom();
      return;
    } else if (
      this.targeting.abilityId === 'necro-summon' ||
      this.targeting.abilityId === 'necro-revive' ||
      this.targeting.abilityId === 'necro-launch-pick' ||
      this.targeting.abilityId === 'sov-ascension' ||
      this.targeting.abilityId === 'sov-aegis'
    ) {
      const valid = (this.necroSquares || []).some((s) => s.r === sq.r && s.c === sq.c);
      this.targetingTarget = valid ? { r: sq.r, c: sq.c } : null;
      this.targetingPreview = valid ? [{ r: sq.r, c: sq.c }] : [];
      this.targetingValid = valid;
      this._updateTargetingPreviewDom();
      return;
    } else if (this.targeting.abilityId === 'necro-dark-sphere') {
      const rawDr = sq.r - this.targeting.originR;
      const rawDc = sq.c - this.targeting.originC;
      const onQueenLine =
        (rawDr !== 0 || rawDc !== 0) &&
        (rawDr === 0 || rawDc === 0 || Math.abs(rawDr) === Math.abs(rawDc));
      if (!onQueenLine) {
        if (this.necroSphereActiveRay) {
          this.necroSphereActiveRay = null;
          this.targetingTarget = null;
          this.targetingPreview = [];
          this._updateTargetingPreviewDom();
        }
        return;
      }
      const dr = Math.sign(rawDr);
      const dc = Math.sign(rawDc);
      const matched =
        (this.necroSphereRays || []).find((r) => r.dir.dr === dr && r.dir.dc === dc) || null;
      if (!matched) {
        if (this.necroSphereActiveRay) {
          this.necroSphereActiveRay = null;
          this.targetingTarget = null;
          this.targetingPreview = [];
          this._updateTargetingPreviewDom();
        }
        return;
      }
      this.necroSphereActiveRay = matched;
      this.targetingTarget = matched.dir;
      this.targetingPreview = [matched.impact];
      this.targetingValid = this.targeting.validateTarget
        ? Boolean(this.targeting.validateTarget('necro-dark-sphere', matched.dir))
        : true;
      this._updateTargetingPreviewDom();
      return;
    } else if (this.targeting.abilityId === 'necro-launch-aim') {
      const rawDr = sq.r - this.targeting.zombieR;
      const rawDc = sq.c - this.targeting.zombieC;
      const onQueenLine =
        (rawDr !== 0 || rawDc !== 0) &&
        (rawDr === 0 || rawDc === 0 || Math.abs(rawDr) === Math.abs(rawDc));
      if (!onQueenLine) {
        if (this.fugaActiveRay) {
          this.fugaActiveRay = null;
          this.targetingTarget = null;
          this.targetingPreview = [];
          this._updateTargetingPreviewDom();
        }
        return;
      }
      const dr = Math.sign(rawDr);
      const dc = Math.sign(rawDc);
      const matched = (this.fugaRays || []).find((r) => r.dir.dr === dr && r.dir.dc === dc) || null;
      if (!matched) return;
      this.fugaActiveRay = matched;
      this.targetingTarget = matched.dir;
      this.targetingPreview = matched.area;
      this.targetingValid = this.targeting.validateTarget
        ? Boolean(this.targeting.validateTarget('necro-launch-aim', matched.dir))
        : true;
      this._updateTargetingPreviewDom();
      return;
    } else if (this.targeting.size) {
      // Gojo Blue (3x3) & Purple (5x5): player chooses blast center among Gojo + 8 adjacent squares (Chebyshev <= 1)
      const dist = Math.max(
        Math.abs(sq.r - this.targeting.originR),
        Math.abs(sq.c - this.targeting.originC)
      );
      if (this.targeting.size % 2 === 1 && dist > 1) return;
      if (
        this.targetingTarget &&
        this.targetingTarget.r === sq.r &&
        this.targetingTarget.c === sq.c
      ) {
        return;
      }
      nextTarget = { r: sq.r, c: sq.c };
      const preview = ChessEngine.getGojoAreaSquares(
        this.targeting.originR,
        this.targeting.originC,
        this.targeting.size,
        sq.r,
        sq.c
      );
      this.targetingTarget = nextTarget;
      this.targetingPreview = preview;
      this.targetingValid = this.targeting.validateTarget
        ? Boolean(this.targeting.validateTarget(this.targeting.abilityId, nextTarget))
        : true;
      this._updateTargetingPreviewDom();
      return;
    }

    this.targetingTarget = nextTarget;
    this.targetingPreview = ChessEngine.getAbilitySquares(
      this.targeting.sukunaR,
      this.targeting.sukunaC,
      this.targeting.abilityId,
      nextTarget
    );
    this.targetingValid = this.targeting.validateTarget
      ? Boolean(this.targeting.validateTarget(this.targeting.abilityId, nextTarget))
      : true;
    this._updateTargetingPreviewDom();
  }

  _updateTargetingPreviewDom() {
    if (!this.container || !this.targeting) return;
    this._emitTargetingPreviewChange();
    const cls = `is-target-${this.targeting.abilityId}`;
    const previewSet = new Set(this.targetingPreview.map((t) => `${t.r},${t.c}`));

    const isFuga =
      this.targeting.abilityId === 'fuga' || this.targeting.abilityId === 'necro-launch-aim';
    const isRedRay = this.targeting.abilityId === 'gojo-red';
    const isSphereRay = this.targeting.abilityId === 'necro-dark-sphere';
    const isNecroPick =
      this.targeting.abilityId === 'necro-summon' ||
      this.targeting.abilityId === 'necro-revive' ||
      this.targeting.abilityId === 'necro-launch-pick';
    const isGojoAoE =
      this.targeting.abilityId === 'gojo-blue' || this.targeting.abilityId === 'gojo-purple';
    const allRaySet = new Set();
    const endpointSet = new Set();
    const activeRaySet = new Set();
    const gojoCenterSet = new Set();
    const necroSqSet = new Set((this.necroSquares || []).map((s) => `${s.r},${s.c}`));
    let impactKey = null;
    let activeCenterKey = null;

    if (isFuga || isRedRay || isSphereRay) {
      const raysList = isFuga
        ? this.fugaRays || []
        : isRedRay
          ? this.redRays || []
          : this.necroSphereRays || [];
      const activeRay = isFuga
        ? this.fugaActiveRay
        : isRedRay
          ? this.redActiveRay
          : this.necroSphereActiveRay;
      for (const ray of raysList) {
        for (const sq of ray.ray) allRaySet.add(`${sq.r},${sq.c}`);
        if (ray.impact) endpointSet.add(`${ray.impact.r},${ray.impact.c}`);
      }
      if (activeRay) {
        for (const sq of activeRay.ray) activeRaySet.add(`${sq.r},${sq.c}`);
        if (activeRay.impact) {
          impactKey = `${activeRay.impact.r},${activeRay.impact.c}`;
        }
      }
    } else if (isGojoAoE) {
      for (const cSq of this.gojoCenters || []) gojoCenterSet.add(`${cSq.r},${cSq.c}`);
      if (this.targetingTarget) {
        activeCenterKey = `${this.targetingTarget.r},${this.targetingTarget.c}`;
      }
    }

    this.container.querySelectorAll('.fuga-preview-badge').forEach((el) => el.remove());

    this.container.querySelectorAll('.board-square').forEach((sqEl) => {
      const r = Number(sqEl.dataset.r);
      const c = Number(sqEl.dataset.c);
      const key = `${r},${c}`;
      const match = previewSet.has(key);
      sqEl.classList.toggle('is-target-preview', match);
      sqEl.classList.toggle(cls, match);
      sqEl.classList.toggle('is-target-invalid', match && this.targetingValid === false);

      sqEl.classList.toggle('is-fuga-ray-option', isFuga && allRaySet.has(key));
      sqEl.classList.toggle('is-fuga-ray-endpoint', isFuga && endpointSet.has(key));
      sqEl.classList.toggle('is-fuga-ray-active', isFuga && activeRaySet.has(key));
      sqEl.classList.toggle('is-fuga-impact-center', isFuga && key === impactKey);

      sqEl.classList.toggle('is-red-ray-option', isRedRay && allRaySet.has(key));
      sqEl.classList.toggle('is-red-ray-endpoint', isRedRay && endpointSet.has(key));
      sqEl.classList.toggle('is-red-ray-active', isRedRay && activeRaySet.has(key));
      sqEl.classList.toggle('is-red-impact-center', isRedRay && key === impactKey);

      sqEl.classList.toggle('is-necro-sphere-option', isSphereRay && allRaySet.has(key));
      sqEl.classList.toggle('is-necro-sphere-endpoint', isSphereRay && endpointSet.has(key));
      sqEl.classList.toggle('is-necro-sphere-active', isSphereRay && activeRaySet.has(key));

      sqEl.classList.toggle(
        'is-necro-summon-square',
        (this.targeting.abilityId === 'necro-summon' || this.targeting.abilityId === 'necro-revive') &&
          necroSqSet.has(key)
      );
      sqEl.classList.toggle(
        'is-necro-launch-zombie',
        this.targeting.abilityId === 'necro-launch-pick' && necroSqSet.has(key)
      );
      sqEl.classList.toggle(
        'is-sov-gold-target',
        this.targeting.abilityId === 'sov-ascension' && necroSqSet.has(key)
      );
      sqEl.classList.toggle(
        'is-sov-cyan-target',
        this.targeting.abilityId === 'sov-aegis' && necroSqSet.has(key)
      );

      sqEl.classList.toggle('is-gojo-center-option', isGojoAoE && gojoCenterSet.has(key));
      sqEl.classList.toggle('is-gojo-center-active', isGojoAoE && key === activeCenterKey);

      if (this.targeting.abilityId === 'sov-glory' && match) {
        const p = this.boardMatrix?.[r]?.[c];
        if (p && p.color === this.targeting.color && !PIECE_REGISTRY[p.type]?.isRoyal) {
          const badge = document.createElement('span');
          badge.className = 'fuga-preview-badge is-shield';
          badge.textContent =
            PIECE_REGISTRY[p.type]?.category === 'vanilla' ? 'Ascender+' : 'Escudo+';
          sqEl.appendChild(badge);
        }
      } else if (isSphereRay && match) {
        const p = this.boardMatrix?.[r]?.[c];
        if (p) {
          const badge = document.createElement('span');
          if (PIECE_REGISTRY[p.type]?.isRoyal) {
            badge.className = 'fuga-preview-badge is-immune';
            badge.textContent = 'Inmune';
          } else if (p.state?.shield === true) {
            badge.className = 'fuga-preview-badge is-shield';
            badge.textContent = 'Control';
          } else {
            badge.className = 'fuga-preview-badge is-kill';
            badge.textContent = 'Destruir ✕';
          }
          sqEl.appendChild(badge);
        }
      } else if ((isFuga || isRedRay || isGojoAoE) && match) {
        const p = this.boardMatrix?.[r]?.[c];
        if (p) {
          const isAllied = p.color === this.targeting.color;
          const isRoyal = Boolean(PIECE_REGISTRY[p.type]?.isRoyal);
          if (isRoyal) {
            const badge = document.createElement('span');
            badge.className = 'fuga-preview-badge is-immune';
            badge.textContent = 'Inmune';
            sqEl.appendChild(badge);
          } else if (isFuga || !isAllied) {
            const badge = document.createElement('span');
            if (p.state?.shield === true) {
              badge.className = 'fuga-preview-badge is-shield';
              badge.textContent = 'Escudo';
            } else {
              badge.className = 'fuga-preview-badge is-kill';
              badge.textContent = '✕';
            }
            sqEl.appendChild(badge);
          }
        }
      }
    });
  }

  _getSquareFromPoint(clientX, clientY) {
    // Prefer elementFromPoint for accurate touch hit-testing, fall back to bounding rect math
    if (typeof document !== 'undefined' && typeof document.elementFromPoint === 'function') {
      const el = document.elementFromPoint(clientX, clientY);
      const sqEl = el?.closest?.('[data-row][data-col], .board-square');
      if (sqEl && this.container.contains(sqEl)) {
        const r = Number(sqEl.dataset.row ?? sqEl.dataset.r);
        const c = Number(sqEl.dataset.col ?? sqEl.dataset.c);
        if (!Number.isNaN(r) && !Number.isNaN(c)) return { r, c };
      }
    }
    const boardEl = this.container.querySelector('.chess-board');
    if (!boardEl) return null;
    const rect = boardEl.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const vc = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
    const vr = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
    const r = this.flipped ? 7 - vr : vr;
    const c = this.flipped ? 7 - vc : vc;
    return { r, c };
  }

  getSquareFromClientPoint(clientX, clientY) {
    return this._getSquareFromPoint(clientX, clientY);
  }

  _onPointerDown(e) {
    if (this.pendingPromotion) return;

    const sq = this._getSquareFromPoint(e.clientX, e.clientY);
    if (!sq) return;

    // Editor Mode interaction: left-click places/applies active tool, right-click erases
    if (this.editorMode) {
      if (e.button === 2) {
        this.callbacks.onEditorSquareRightClick(sq.r, sq.c);
        return;
      }
      if (e.button === 0) {
        this.callbacks.onEditorSquareClick(sq.r, sq.c);
      }
      return;
    }

    // Targeting mode: right-click cancels; mouse left-click casts;
    // touch previews on 1st tap (opening confirm bar) and casts on 2nd tap of the same target
    if (this.targeting) {
      if (e.button === 2) {
        this.callbacks.onCancelAbilityTarget();
        return;
      }
      if (e.button === 0 || e.pointerType === 'touch') {
        if (this._isCoarsePointer(e)) {
          if (e.cancelable) e.preventDefault();
          const prevKey = this._getTargetKey(this.targetingTarget);
          const wasValid = Boolean(this.targetingTarget && this.targetingValid !== false);
          this._onBoardHover(e);
          const nextKey = this._getTargetKey(this.targetingTarget);
          const isValid = Boolean(this.targetingTarget && this.targetingValid !== false);

          // Stage 1 pickers (e.g., Launch Zombie picker): 1st tap on a valid unit advances immediately to Stage 2
          if (isValid && this.targeting.abilityId === 'necro-launch-pick') {
            this.callbacks.onConfirmAbilityTarget('necro-launch-pick', this.targetingTarget);
            return;
          }

          // Path B: 2nd tap on the same already-previewed target (or preselected single target) casts immediately
          if (isValid && wasValid && prevKey && prevKey === nextKey) {
            const { abilityId } = this.targeting;
            const target = this.targetingTarget;
            this.callbacks.onConfirmAbilityTarget(abilityId, target);
            return;
          }

          // Path A: 1st tap locks/updates preview and reveals the floating confirmation bar
          this._emitTargetingPreviewChange();
          return;
        }
        if (!this.targetingTarget) {
          this._onBoardHover(e);
        }
        if (this.targetingTarget && this.targetingValid !== false) {
          const { abilityId } = this.targeting;
          const target = this.targetingTarget;
          this.callbacks.onConfirmAbilityTarget(abilityId, target);
        }
      }
      return;
    }

    // Right-click: cancel premove or start square mark / arrow drag
    if (e.button === 2) {
      if (this.premove) {
        this.premove = null;
        this.callbacks.onPremove(null);
      }
      this.rightDragStart = sq;
      window.addEventListener('pointerup', this._boundPointerUp, { once: true });
      return;
    }

    if (e.button !== 0) return;

    // Left-click clears right-click annotations
    if (this.markedSquares.size > 0 || this.arrows.length > 0) {
      this.clearAnnotations();
    }

    const piece = this.boardMatrix?.[sq.r]?.[sq.c] || null;
    if (piece) {
      this.callbacks.onInspectPiece(piece, sq.r, sq.c);
    }

    // If board is not live / game over, allow inspecting pieces only
    if (!this.callbacks.canInteract()) {
      this.clearSelection();
      this.render(this.boardMatrix, this.renderMeta);
      return;
    }

    // 1. Check if clicking a legal move destination for currently selected piece
    if (this.selected) {
      const targetMoves = this.legalTargets.filter((m) => m.toR === sq.r && m.toC === sq.c);
      if (targetMoves.length > 0) {
        this._commitOrPromptPromotion(this.selected.r, this.selected.c, sq.r, sq.c, targetMoves);
        return;
      }
    }

    // 2. Check if queuing a premove (when it's opponent's turn in bot mode)
    if (this.premoveOrigin) {
      if (this.premoveOrigin.r !== sq.r || this.premoveOrigin.c !== sq.c) {
        const pm = { fromR: this.premoveOrigin.r, fromC: this.premoveOrigin.c, toR: sq.r, toC: sq.c };
        this.premove = pm;
        this.premoveOrigin = null;
        this.callbacks.onPremove(pm);
        this.render(this.boardMatrix, this.renderMeta);
        return;
      }
      this.premoveOrigin = null;
      this.render(this.boardMatrix, this.renderMeta);
      return;
    }

    // 3. Clicking a piece with legal moves (or a friendly custom piece with active abilities)
    const legal = this.callbacks.getLegalMoves(sq.r, sq.c);
    if (piece && (legal.length > 0 || piece.type === 'S' || piece.type === 'G' || piece.type === 'M' || piece.type === 'V')) {
      this.selected = { r: sq.r, c: sq.c };
      this.legalTargets = legal;
      this.callbacks.onSelectSquare(sq.r, sq.c, piece);
      this.render(this.boardMatrix, this.renderMeta);
      if (legal.length > 0) {
        this._startDrag(e, sq.r, sq.c, piece, false);
      }
      return;
    }

    // 4. Clicking own piece while opponent is thinking -> start premove
    if (piece && this.callbacks.canPremovePiece(piece)) {
      this.premoveOrigin = { r: sq.r, c: sq.c };
      this.selected = null;
      this.legalTargets = [];
      this.render(this.boardMatrix, this.renderMeta);
      this._startDrag(e, sq.r, sq.c, piece, true);
      return;
    }

    // Otherwise deselect
    this.clearSelection();
    this.callbacks.onSelectSquare(null, null, null);
    this.render(this.boardMatrix, this.renderMeta);
  }

  _startDrag(e, r, c, piece, isPremove) {
    this.dragState = {
      fromR: r,
      fromC: c,
      piece,
      isPremove,
      startX: e.clientX,
      startY: e.clientY,
      dragging: false,
      ghostEl: null,
    };

    window.addEventListener('pointermove', this._boundPointerMove);
    window.addEventListener('pointerup', this._boundPointerUp);
  }

  _onPointerMove(e) {
    if (!this.dragState) return;
    const dist = Math.hypot(e.clientX - this.dragState.startX, e.clientY - this.dragState.startY);

    if (!this.dragState.dragging && dist > 5) {
      this.dragState.dragging = true;
      const ghost = document.createElement('div');
      ghost.className = 'drag-piece-ghost';
      const squareEl = this.container.querySelector(
        `.board-square[data-r="${this.dragState.fromR}"][data-c="${this.dragState.fromC}"]`
      );
      const size = squareEl ? squareEl.getBoundingClientRect().width : 64;
      ghost.style.width = `${size}px`;
      ghost.style.height = `${size}px`;
      ghost.appendChild(createPieceSvgElement(this.dragState.piece, this.pieceStyle));
      document.body.appendChild(ghost);
      this.dragState.ghostEl = ghost;

      if (squareEl) squareEl.classList.add('is-dragging-origin');
    }

    if (this.dragState.dragging && this.dragState.ghostEl) {
      this.dragState.ghostEl.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;
    }
  }

  _onPointerUp(e) {
    window.removeEventListener('pointermove', this._boundPointerMove);
    window.removeEventListener('pointerup', this._boundPointerUp);

    // Handle right-click release (square mark or arrow)
    if (this.rightDragStart) {
      const start = this.rightDragStart;
      this.rightDragStart = null;
      const end = this._getSquareFromPoint(e.clientX, e.clientY);
      if (end) {
        if (start.r === end.r && start.c === end.c) {
          const key = `${end.r},${end.c}`;
          if (this.markedSquares.has(key)) this.markedSquares.delete(key);
          else this.markedSquares.add(key);
        } else {
          const existingIdx = this.arrows.findIndex(
            (a) =>
              a.fromR === start.r &&
              a.fromC === start.c &&
              a.toR === end.r &&
              a.toC === end.c
          );
          if (existingIdx >= 0) this.arrows.splice(existingIdx, 1);
          else this.arrows.push({ fromR: start.r, fromC: start.c, toR: end.r, toC: end.c });
        }
        this.render(this.boardMatrix, this.renderMeta);
      }
      return;
    }

    // Handle left-click drag release
    if (!this.dragState) return;
    const ds = this.dragState;
    this.dragState = null;

    if (ds.ghostEl) {
      ds.ghostEl.remove();
    }

    const originEl = this.container.querySelector(
      `.board-square[data-r="${ds.fromR}"][data-c="${ds.fromC}"]`
    );
    if (originEl) originEl.classList.remove('is-dragging-origin');

    if (!ds.dragging) return;

    const dropSq = this._getSquareFromPoint(e.clientX, e.clientY);
    if (!dropSq || (dropSq.r === ds.fromR && dropSq.c === ds.fromC)) {
      return;
    }

    if (ds.isPremove) {
      const pm = { fromR: ds.fromR, fromC: ds.fromC, toR: dropSq.r, toC: dropSq.c };
      this.premove = pm;
      this.premoveOrigin = null;
      this.callbacks.onPremove(pm);
      this.render(this.boardMatrix, this.renderMeta);
      return;
    }

    const targetMoves = this.legalTargets.filter((m) => m.toR === dropSq.r && m.toC === dropSq.c);
    if (targetMoves.length > 0) {
      this._commitOrPromptPromotion(ds.fromR, ds.fromC, dropSq.r, dropSq.c, targetMoves);
    }
  }

  _commitOrPromptPromotion(fromR, fromC, toR, toC, targetMoves) {
    const isPromotion = targetMoves.some((m) => m.promotion);
    if (isPromotion) {
      const piece = this.boardMatrix?.[fromR]?.[fromC];
      const availableChoices = [];
      for (const m of targetMoves) {
        if (m.promotion && !availableChoices.includes(m.promotion)) {
          availableChoices.push(m.promotion);
        }
      }
      this.pendingPromotion = {
        fromR,
        fromC,
        toR,
        toC,
        color: piece?.color || 'w',
        choices: availableChoices.length > 0 ? availableChoices : this.callbacks.getPromotionChoices(),
      };
      this.render(this.boardMatrix, this.renderMeta);
      return;
    }

    this.clearSelection();
    this.callbacks.onMove(fromR, fromC, toR, toC, null);
  }
}
