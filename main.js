/**
 * main.js
 * Crazy Chess application controller:
 * - Main Menu, Match Setup, Visual Settings
 * - Full playable match loop (ChessEngine + BoardView + SoundEngine)
 * - Snapshot history navigation (|< < > >|, arrows, Ctrl+Z Undo)
 * - Live clocks, Eval Bar, Piece Inspector, Premoves, Board Flip (F)
 * - FEN import/export & PGN export, JSON Snapshot autosave
 */

import { ANOMALY_ANIM_CONFIG, BoardView } from './boardView.js';
import { RpgView } from './rpgView.js';
import { OPPONENTS, botManager, getOpponentById } from './botManager.js';
import {
  ChessEngine,
  INITIAL_FEN,
  TEAM_PRESET_LIST,
  TIME_CONTROLS,
  coordsToSquare,
  getTeamPresetById,
  getTimeControlById,
  parseFenToBoard,
} from './chessEngine.js';
import {
  ANOMALY_SCENARIOS,
  CRAZY_PIECES,
  GOJO_ABILITIES,
  NECROMANCER_ABILITIES,
  PIECE_CATEGORIES,
  PIECE_REGISTRY,
  PIECE_STYLES,
  SOVEREIGN_ABILITIES,
  SUKUNA_ABILITIES,
  createAnomalySvgElement,
  createGojoPortraitSvg,
  createNecromancerPortraitSvg,
  createPieceInstance,
  createPieceSvgElement,
  createSovereignPortraitSvg,
  createSukunaPortraitSvg,
  getAiValue,
  getAnomalyScenarioById,
  getCapturePoints,
  getPieceDefinition,
  pieceHasShieldCapability,
} from './pieces.js';
import { soundEngine } from './soundEngine.js';

const SETTINGS_KEY = 'crazychess.settings.v1';
const AUTOSAVE_KEY = 'crazychess.autosave.v1';

const BOARD_THEMES = [
  { id: 'classic-green', name: 'Verde Clásico', light: '#eeeed2', dark: '#769656' },
  { id: 'wood', name: 'Madera', light: '#f0d9b5', dark: '#b58863' },
  { id: 'dark-wood', name: 'Madera Oscura', light: '#d7ba8e', dark: '#6c4628' },
  { id: 'tournament-blue', name: 'Azul Torneo', light: '#dee3e6', dark: '#8ca2ad' },
  { id: 'slate', name: 'Pizarra', light: '#cbd5e1', dark: '#475569' },
];

const state = {
  settings: loadSettings(),
  currentView: 'menu',
  engine: null,
  premove: null,
  inspectedPiece: null,
  isBotThinking: false,
  isAnomalyAnimating: false,
  anomalySeqToken: 0,
  botTurnToken: 0,
  isHintLoading: false,
  selectedSukuna: null, // { r, c, id }
  selectedGojo: null, // { r, c, id }
  selectedNecromancer: null, // { r, c, id }
  selectedSovereign: null, // { r, c, id }
  pendingSoulUid: null,
  pendingFallenUid: null,
  pendingLaunchZombie: null,
  activeTargeting: null, // { abilityId, sukunaR, sukunaC } or Gojo/Necromancer targeting
  selectedAbilityTarget: null, // Explicit cached { abilityId, target } for mobile confirm bar
  clockTimerId: null,
  lastTickAt: 0,
  isBotMatchPaused: false,
  setupDraft: {
    mode: 'classic',
    opponentId: 'local-2p',
    whiteController: 'human',
    blackController: 'human',
    timeControlId: '10+0',
    crazyPieces: ['gojo', 'sukuna'],
    shieldBypassOnLastResort: true,
    specialPiecesHaveShield: true,
    alliedCapturesGrantPoints: true,
  },
  editor: {
    board: parseFenToBoard(INITIAL_FEN),
    selectedTool: { mode: 'piece', color: 'w', type: 'Q' },
    turn: 'w',
    opponentId: 'local-2p',
    whiteController: 'human',
    blackController: 'human',
    timeControlId: '10+0',
    shieldBypassOnLastResort: true,
    specialPiecesHaveShield: true,
    alliedCapturesGrantPoints: true,
  },
  partyPresets: {
    whitePreset: 'gojo_squad',
    blackPreset: 'sukuna_squad',
    whiteController: 'human',
    blackController: 'bot-1650',
    timeControlId: '10+0',
    customMinutes: 5,
    customIncrement: 3,
    specialPiecesHaveShield: true,
    shieldBypassOnLastResort: true,
    alliedCapturesGrantPoints: true,
    startingEnergy: 0,
  },
  partyAnomaly: {
    scenarioId: 'anomaly_weight',
    frequency: 1,
    whiteController: 'human',
    blackController: 'bot-1650',
    timeControlId: '10+0',
  },
};

function getControllerOptions() {
  return [
    { id: 'human', label: '👤 Jugador (Humano)', shortName: 'Jugador', rating: 'Local', isBot: false },
    ...OPPONENTS.filter((o) => o.isBot).map((o) => ({
      id: o.id,
      label: `🤖 ${o.name} (${o.rating})`,
      shortName: o.shortName,
      name: o.name,
      rating: o.rating,
      isBot: true,
    })),
  ];
}

function populateControllerSelect(selectEl, selectedValue) {
  if (!selectEl) return;
  const opts = getControllerOptions();
  if (selectEl.options.length === 0) {
    for (const item of opts) {
      const opt = document.createElement('option');
      opt.value = item.id;
      opt.textContent = item.label;
      selectEl.appendChild(opt);
    }
  }
  selectEl.value = selectedValue || 'human';
}

function getWhiteController(config = state.engine?.config) {
  if (!config) return 'human';
  if (config.whiteController) return config.whiteController;
  const opp = getOpponentById(config.opponentId);
  if (opp.isBot && config.playerColor === 'b') return opp.id;
  return 'human';
}

function getBlackController(config = state.engine?.config) {
  if (!config) return 'human';
  if (config.blackController) return config.blackController;
  const opp = getOpponentById(config.opponentId);
  if (opp.isBot && config.playerColor !== 'b') return opp.id;
  return 'human';
}

function getControllerForColor(color, config = state.engine?.config) {
  return color === 'b' ? getBlackController(config) : getWhiteController(config);
}

function isControllerBot(controllerId) {
  return Boolean(controllerId && controllerId !== 'human' && getOpponentById(controllerId)?.isBot);
}

function isBotVsBot(engine = state.engine) {
  if (!engine) return false;
  return (
    isControllerBot(getWhiteController(engine.config)) &&
    isControllerBot(getBlackController(engine.config))
  );
}

function getBotColor(engine = state.engine) {
  if (!engine) return null;
  const wBot = isControllerBot(getWhiteController(engine.config));
  const bBot = isControllerBot(getBlackController(engine.config));
  if (wBot && !bBot) return 'w';
  if (bBot && !wBot) return 'b';
  if (wBot && bBot) return engine.turn;
  return null;
}

function getCurrentTurnController(engine = state.engine) {
  if (!engine) return 'human';
  return engine.turn === 'w'
    ? getWhiteController(engine.config)
    : getBlackController(engine.config);
}

function isBotsTurn(engine = state.engine) {
  if (!engine) return false;
  return isControllerBot(getCurrentTurnController(engine));
}

function getControllerLabel(controllerId, color) {
  if (isControllerBot(controllerId)) {
    const opp = getOpponentById(controllerId);
    return { name: opp.name, shortName: opp.shortName, rating: opp.rating, isBot: true };
  }
  return {
    name: color === 'w' ? 'Jugador (Blancas)' : 'Jugador (Negras)',
    shortName: 'Jugador',
    rating: 'Local',
    isBot: false,
  };
}

function getMatchControllersSummary(config) {
  const w = getControllerLabel(getWhiteController(config), 'w');
  const b = getControllerLabel(getBlackController(config), 'b');
  if (!w.isBot && !b.isBot) return '2 Jugadores (Local)';
  if (w.isBot && b.isBot) return `${w.name} vs ${b.name}`;
  return w.isBot ? `${w.name} (B) vs Jugador (N)` : `Jugador (B) vs ${b.name} (N)`;
}

function updateBotPauseButtons() {
  const show =
    state.currentView === 'game' &&
    Boolean(state.engine) &&
    state.engine.status === 'playing' &&
    isBotVsBot(state.engine);
  const topBtn = document.getElementById('btn-topbar-bot-pause');
  const mobBtn = document.getElementById('btn-mobile-bot-pause');
  if (topBtn) {
    topBtn.classList.toggle('hidden', !show);
    topBtn.textContent = state.isBotMatchPaused ? '▶ Reanudar' : '⏸ Pausar';
  }
  if (mobBtn) {
    mobBtn.classList.toggle('hidden', !show);
    mobBtn.textContent = state.isBotMatchPaused ? '▶' : '⏸';
  }
}

function getMatchModeLabel(cfg) {
  if (!cfg) return 'Ajedrez Clásico';
  if (cfg.mode === 'party_anomaly') {
    const sc = getAnomalyScenarioById(cfg.anomalyType || 'anomaly_weight');
    return `Anomalía: ${sc.name}`;
  }
  if (cfg.mode === 'party_presets') {
    const wName = getTeamPresetById(cfg.whitePreset).name;
    const bName = getTeamPresetById(cfg.blackPreset).name;
    return `Fiesta: ${wName} vs ${bName}`;
  }
  return cfg.mode === 'crazy' ? 'Modo Crazy' : 'Ajedrez Clásico';
}

// DOM References
const views = {
  menu: document.getElementById('view-menu'),
  game: document.getElementById('view-game'),
  editor: document.getElementById('view-editor'),
  partyHub: document.getElementById('view-party-hub'),
  partyPresets: document.getElementById('view-party-presets'),
  partyAnomaly: document.getElementById('view-party-anomaly'),
  rpgHub: document.getElementById('view-rpg-hub'),
  rpgArena: document.getElementById('view-rpg-arena'),
};

const rpgView = new RpgView({
  boardContainer: document.getElementById('rpg-board-container'),
  getPieceStyle: () => state.settings.pieceStyle,
  onExitToMenu: () => showView('menu'),
  onOpenHubView: () => showView('rpgHub'),
  onOpenBattleView: () => showView('rpgArena'),
});

const setupDialog = document.getElementById('dialog-match-setup');
const settingsDialog = document.getElementById('dialog-visual-settings');
const fenPgnDialog = document.getElementById('dialog-fen-pgn');
const necroReviveDialog = document.getElementById('dialog-necro-revive');

const menuPreviewBoard = new BoardView(document.getElementById('menu-preview-board'), {
  pieceStyle: state.settings.pieceStyle,
  showCoordinates: true,
  interactive: false,
});

const editorBoardView = new BoardView(document.getElementById('editor-board-container'), {
  pieceStyle: state.settings.pieceStyle,
  showCoordinates: true,
  editorMode: true,
  onEditorSquareClick: (r, c) => {
    applyEditorToolAt(r, c);
  },
  onEditorSquareRightClick: (r, c) => {
    state.editor.board[r][c] = null;
    soundEngine.playClick();
    hideEditorAlert();
    editorBoardView.render(state.editor.board);
  },
});

const gameBoardView = new BoardView(document.getElementById('game-board-container'), {
  pieceStyle: state.settings.pieceStyle,
  showCoordinates: true,
  interactive: true,
  getLegalMoves: (r, c) => {
    if (!state.engine || !state.engine.isViewingLive() || state.isAnomalyAnimating) return [];
    if (isBotsTurn(state.engine)) return [];
    return state.engine.getLegalMovesForSquare(r, c);
  },
  getPromotionChoices: () => (state.engine ? state.engine.getPromotionChoices() : ['Q', 'R', 'B', 'N']),
  canInteract: () => {
    if (!state.engine || state.isAnomalyAnimating) return false;
    return state.engine.status === 'playing' && state.engine.isViewingLive();
  },
  canPremovePiece: (piece) => {
    if (!state.engine || state.engine.status !== 'playing' || !state.engine.isViewingLive()) {
      return false;
    }
    if (isBotVsBot(state.engine)) return false;
    const botColor = getBotColor(state.engine);
    // Allow queuing premoves for the human's own pieces while the bot is thinking
    return Boolean(botColor && piece.color !== botColor && state.engine.turn === botColor);
  },
  onMove: (fromR, fromC, toR, toC, promotion) => {
    handlePlayerMove(fromR, fromC, toR, toC, promotion);
  },
  onPremove: (pm) => {
    state.premove = pm;
  },
  onInspectPiece: (piece, r, c) => {
    renderPieceInspector(piece, r, c);
  },
  onSelectSquare: (r, c, piece) => {
    handleBoardSelectionChange(r, c, piece);
  },
  onConfirmAbilityTarget: (abilityId, target) => {
    confirmAbilityCast(abilityId, target);
  },
  onCancelAbilityTarget: () => {
    cancelAbilityTargeting();
  },
  onTargetingPreviewChange: (preview) => {
    try {
      updateTouchConfirmBar(preview);
    } catch (err) {
      console.error('updateTouchConfirmBar failed', err);
    }
  },
});

/* ==========================================================================
   Persistence Helpers (Settings + Full JSON Snapshot Autosave)
   ========================================================================== */

function loadSettings() {
  const defaults = {
    boardTheme: 'classic-green',
    pieceStyle: 'neo',
    muted: false,
    botMinDelayMs: 600,
  };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    const parsedDelay = Number(parsed.botMinDelayMs);
    return {
      boardTheme: BOARD_THEMES.some((t) => t.id === parsed.boardTheme)
        ? parsed.boardTheme
        : defaults.boardTheme,
      pieceStyle: PIECE_STYLES.some((p) => p.id === parsed.pieceStyle)
        ? parsed.pieceStyle
        : defaults.pieceStyle,
      muted: Boolean(parsed.muted),
      botMinDelayMs: Number.isFinite(parsedDelay)
        ? Math.max(0, Math.min(3000, Math.round(parsedDelay / 100) * 100))
        : defaults.botMinDelayMs,
    };
  } catch {
    return defaults;
  }
}

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
  } catch {
    // Ignore quota errors
  }
}

function loadAutosave() {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || (!parsed.config && !parsed.mode)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveAutosave() {
  if (!state.engine) return;
  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(state.engine.exportStateJson()));
  } catch {
    // Ignore quota errors
  }
}

/* ==========================================================================
   View Routing & Clock Loop
   ========================================================================== */

function showView(viewKey) {
  state.currentView = viewKey;
  document.body.classList.toggle('is-in-game', viewKey === 'game');
  Object.entries(views).forEach(([key, el]) => {
    if (!el) return;
    el.classList.toggle('is-active', key === viewKey);
  });

  if (viewKey !== 'editor') {
    hideEditorPieceTooltip();
  }
  if (viewKey !== 'rpgArena') {
    rpgView.stop();
  }
  if (viewKey === 'game') {
    startClockLoop();
  } else {
    stopClockLoop();
    state.botTurnToken++;
    state.anomalySeqToken++;
    state.isAnomalyAnimating = false;
    state.isBotThinking = false;
    state.isBotMatchPaused = false;
    botManager.cancelPending();
    saveAutosave();
    refreshResumeButton();
  }
  updateBotPauseButtons();
}

function formatClock(ms, isUnlimited) {
  if (isUnlimited) return '∞';
  const clamped = Math.max(0, ms);
  const totalSec = Math.ceil(clamped / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (clamped < 10000 && clamped > 0) {
    const tenths = Math.floor((clamped % 1000) / 100);
    return `0:${String(Math.floor(clamped / 1000)).padStart(2, '0')}.${tenths}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function startClockLoop() {
  stopClockLoop();
  state.lastTickAt = performance.now();
  state.clockTimerId = setInterval(() => {
    if (!state.engine || state.currentView !== 'game') return;
    if (state.engine.status !== 'playing' || state.engine.baseTimeMs <= 0) return;

    const now = performance.now();
    const dt = now - state.lastTickAt;
    state.lastTickAt = now;

    // Start ticking once the first move has been made (standard tournament feel)
    if (state.engine.snapshots.length <= 1) return;

    if (state.engine.turn === 'w') {
      state.engine.whiteTimeMs = Math.max(0, state.engine.whiteTimeMs - dt);
      if (state.engine.whiteTimeMs === 0) {
        state.engine.flagTimeout('w');
        soundEngine.playGameOver();
        saveAutosave();
        renderGameUI();
        return;
      }
    } else {
      state.engine.blackTimeMs = Math.max(0, state.engine.blackTimeMs - dt);
      if (state.engine.blackTimeMs === 0) {
        state.engine.flagTimeout('b');
        soundEngine.playGameOver();
        saveAutosave();
        renderGameUI();
        return;
      }
    }

    renderClocksAndStrips();
  }, 100);
}

function stopClockLoop() {
  if (state.clockTimerId !== null) {
    clearInterval(state.clockTimerId);
    state.clockTimerId = null;
  }
}

/* ==========================================================================
   Visual Settings & Main Menu
   ========================================================================== */

function applyVisualSettings() {
  const root = document.documentElement;
  root.dataset.boardTheme = state.settings.boardTheme;
  root.dataset.pieceStyle = state.settings.pieceStyle;

  soundEngine.setMuted(state.settings.muted);
  const soundBtn = document.getElementById('btn-topbar-sound');
  if (soundBtn) {
    soundBtn.textContent = state.settings.muted ? '🔇 Silenciado' : '🔊 Sonido';
  }
  const mobileSoundBtn = document.getElementById('btn-mobile-sound');
  if (mobileSoundBtn) {
    mobileSoundBtn.textContent = state.settings.muted ? '🔇' : '🔊';
  }

  menuPreviewBoard.setPieceStyle(state.settings.pieceStyle);
  gameBoardView.setPieceStyle(state.settings.pieceStyle);
  editorBoardView.setPieceStyle(state.settings.pieceStyle);
  if (state.currentView === 'editor') {
    renderEditorPalette();
  }
  if (state.currentView === 'partyPresets') {
    renderPartyPresetsUI();
  }
  if (state.inspectedPiece) {
    renderPieceInspector(state.inspectedPiece.piece, state.inspectedPiece.r, state.inspectedPiece.c);
  }

  const themeObj = BOARD_THEMES.find((t) => t.id === state.settings.boardTheme) || BOARD_THEMES[0];
  const pieceObj = PIECE_STYLES.find((p) => p.id === state.settings.pieceStyle) || PIECE_STYLES[0];

  const themeLabel = document.getElementById('menu-active-theme-label');
  const piecesLabel = document.getElementById('menu-active-pieces-label');
  if (themeLabel) themeLabel.textContent = themeObj.name;
  if (piecesLabel) piecesLabel.textContent = pieceObj.name;
}

function refreshResumeButton() {
  const autosave = loadAutosave();
  const btn = document.getElementById('btn-resume-game');
  const subtitle = document.getElementById('resume-subtitle');
  const badge = document.getElementById('resume-badge');
  if (!btn || !subtitle || !badge) return;

  if (!autosave) {
    btn.disabled = true;
    subtitle.textContent = 'No hay ninguna partida autoguardada';
    badge.textContent = 'Sin datos';
    return;
  }

  const cfg = autosave.config || autosave;
  const opp = getOpponentById(cfg.opponentId);
  const tc = getTimeControlById(cfg.timeControlId, cfg.customTime);
  const modeName = getMatchModeLabel(cfg);
  const plies = Array.isArray(autosave.snapshots) ? Math.max(0, autosave.snapshots.length - 1) : 0;

  btn.disabled = false;
  subtitle.textContent = `${modeName} · vs ${opp.shortName} · ${tc.label} · ${plies} jugadas`;
  badge.textContent = 'Disponible';
}

/* ==========================================================================
   Match Setup & Visual Settings Dialogs
   ========================================================================== */

function openMatchSetup(mode) {
  state.setupDraft.mode = mode;

  const titleEl = document.getElementById('setup-dialog-title');
  const crazySection = document.getElementById('setup-crazy-section');
  const startBtn = document.getElementById('btn-start-match');

  if (mode === 'crazy') {
    titleEl.textContent = 'Configurar Modo Crazy';
    crazySection.classList.remove('hidden');
    startBtn.className = 'btn btn-crazy';
  } else {
    titleEl.textContent = 'Configurar Ajedrez Clásico';
    crazySection.classList.add('hidden');
    startBtn.className = 'btn btn-primary';
  }

  renderSetupOptions();
  syncRuleCheckboxes('setup', state.setupDraft);
  setupDialog.showModal();
}

function syncRuleCheckboxes(prefix, cfg) {
  const shieldsChk = document.getElementById(`chk-${prefix}-special-shields`);
  const bypassChk = document.getElementById(`chk-${prefix}-shield-bypass`);
  const bypassWrap = document.getElementById(`wrap-${prefix}-shield-bypass`);
  const alliedChk = document.getElementById(`chk-${prefix}-allied-points`);

  const shieldsOn = cfg.specialPiecesHaveShield !== false;
  if (shieldsChk) shieldsChk.checked = shieldsOn;
  if (bypassChk) {
    bypassChk.checked = cfg.shieldBypassOnLastResort !== false;
    bypassChk.disabled = !shieldsOn;
  }
  if (bypassWrap) {
    bypassWrap.style.opacity = shieldsOn ? '1' : '0.45';
  }
  if (alliedChk) alliedChk.checked = cfg.alliedCapturesGrantPoints !== false;
}

function renderSetupOptions() {
  const wSel = document.getElementById('setup-white-controller');
  const bSel = document.getElementById('setup-black-controller');
  const timeGrid = document.getElementById('setup-time-grid');
  const crazyGrid = document.getElementById('setup-crazy-grid');

  populateControllerSelect(wSel, state.setupDraft.whiteController);
  populateControllerSelect(bSel, state.setupDraft.blackController);

  timeGrid.replaceChildren(
    ...TIME_CONTROLS.map((tc) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `choice-chip ${state.setupDraft.timeControlId === tc.id ? 'is-selected' : ''}`;
      btn.innerHTML = `<strong>${tc.label}</strong><span>${tc.baseSeconds === 0 ? 'Libre' : `${tc.baseSeconds / 60} min`}</span>`;
      btn.addEventListener('click', () => {
        soundEngine.playClick();
        state.setupDraft.timeControlId = tc.id;
        renderSetupOptions();
      });
      return btn;
    })
  );

  crazyGrid.replaceChildren(
    ...CRAZY_PIECES.map((piece) => {
      const isSelected = state.setupDraft.crazyPieces.includes(piece.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `choice-chip ${isSelected ? 'is-selected' : ''}`;
      btn.innerHTML = `<strong>${piece.name}</strong><span>${piece.description}</span>`;
      btn.addEventListener('click', () => {
        soundEngine.playClick();
        if (isSelected) {
          state.setupDraft.crazyPieces = state.setupDraft.crazyPieces.filter((id) => id !== piece.id);
        } else {
          state.setupDraft.crazyPieces = [...state.setupDraft.crazyPieces, piece.id];
        }
        renderSetupOptions();
      });
      return btn;
    })
  );
}

function openVisualSettings() {
  renderVisualSettingsOptions();
  settingsDialog.showModal();
}

function renderVisualSettingsOptions() {
  const themeGrid = document.getElementById('settings-theme-grid');
  const piecesGrid = document.getElementById('settings-pieces-grid');

  themeGrid.replaceChildren(
    ...BOARD_THEMES.map((theme) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `theme-card ${state.settings.boardTheme === theme.id ? 'is-selected' : ''}`;

      const swatch = document.createElement('div');
      swatch.className = 'theme-swatch';
      swatch.innerHTML = `
        <span style="background:${theme.light}"></span>
        <span style="background:${theme.dark}"></span>
        <span style="background:${theme.dark}"></span>
        <span style="background:${theme.light}"></span>
      `;

      const label = document.createElement('strong');
      label.textContent = theme.name;

      btn.append(swatch, label);
      btn.addEventListener('click', () => {
        soundEngine.playClick();
        state.settings.boardTheme = theme.id;
        saveSettings();
        applyVisualSettings();
        renderVisualSettingsOptions();
      });
      return btn;
    })
  );

  piecesGrid.replaceChildren(
    ...PIECE_STYLES.map((style) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `piece-style-card ${state.settings.pieceStyle === style.id ? 'is-selected' : ''}`;

      const previewWrap = document.createElement('div');
      previewWrap.className = 'piece-style-preview';
      previewWrap.appendChild(createPieceSvgElement('wN', style.id));

      const title = document.createElement('strong');
      title.textContent = style.name;

      const sub = document.createElement('span');
      sub.style.fontSize = '0.76rem';
      sub.style.color = 'var(--text-muted)';
      sub.style.textAlign = 'center';
      sub.textContent = style.description;

      btn.append(previewWrap, title, sub);
      btn.addEventListener('click', () => {
        soundEngine.playClick();
        state.settings.pieceStyle = style.id;
        saveSettings();
        applyVisualSettings();
        renderVisualSettingsOptions();
      });
      return btn;
    })
  );

  // Sync bot minimum delay slider & presets
  const delayMs = state.settings.botMinDelayMs ?? 600;
  const slider = document.getElementById('settings-bot-delay');
  const label = document.getElementById('settings-bot-delay-label');
  if (slider) slider.value = String(delayMs);
  if (label) {
    label.textContent = delayMs === 0 ? '0 s (Instantáneo)' : `${(delayMs / 1000).toFixed(1)} s`;
  }
  document.querySelectorAll('.delay-preset-btn').forEach((btn) => {
    btn.classList.toggle('is-selected', Number(btn.dataset.delay) === delayMs);
  });
}

/* ==========================================================================
   Playable Game Controller
   ========================================================================== */

function startGameWithEngine(engine) {
  state.botTurnToken++;
  state.isBotThinking = false;
  state.isBotMatchPaused = false;
  state.isHintLoading = false;
  botManager.cancelPending();

  state.engine = engine;
  state.premove = null;
  state.inspectedPiece = null;
  state.selectedSukuna = null;
  state.selectedGojo = null;
  state.selectedNecromancer = null;
  state.selectedSovereign = null;
  state.pendingSoulUid = null;
  state.pendingFallenUid = null;
  state.pendingLaunchZombie = null;
  state.activeTargeting = null;
  gameBoardView.clearSelection();
  gameBoardView.clearAnnotations();
  gameBoardView.clearHintArrow();
  gameBoardView.clearTargetingMode();
  gameBoardView.setPremove(null);
  const wBot = isControllerBot(getWhiteController(engine.config));
  const bBot = isControllerBot(getBlackController(engine.config));
  // Orient from Black's side ONLY when White is Bot and Black is Human
  gameBoardView.setFlipped(wBot && !bBot);

  saveAutosave();
  refreshResumeButton();
  showView('game');
  renderGameUI();
  renderPieceInspector(null);
  updateBotPauseButtons();

  if (isBotsTurn(engine) && engine.status === 'playing') {
    maybeTriggerBotTurn();
  } else {
    triggerLiveEvaluation();
  }
}

function playShieldBreakFeedback(list) {
  if (!Array.isArray(list) || list.length === 0) return;
  soundEngine.playShieldBlock();
  for (const hit of list) {
    gameBoardView.playAbilityFx('shield-break', [{ r: hit.r, c: hit.c }]);
    gameBoardView.showFloatingText(hit.r, hit.c, 'Escudo roto');
  }
}

function handlePlayerMove(fromR, fromC, toR, toC, promotion = null, isBotMove = false) {
  if (!state.engine || !state.engine.isViewingLive()) return false;

  const result = state.engine.makeMove(fromR, fromC, toR, toC, promotion, {
    skipPostCapture: isBotMove,
  });
  if (!result) {
    if (!isBotMove) soundEngine.playIllegal();
    return false;
  }

  gameBoardView.clearHintArrow();
  state.selectedSukuna = null;
  state.selectedGojo = result.awaitingPostCapture
    ? { r: toR, c: toC, id: state.engine.pendingPostCapture?.pieceId }
    : null;
  state.selectedNecromancer = result.awaitingPostMove
    ? { r: toR, c: toC, id: state.engine.pendingPostMove?.pieceId }
    : null;
  state.selectedSovereign = result.awaitingSovereignPostMove
    ? { r: toR, c: toC, id: state.engine.pendingSovereignPostMove?.pieceId }
    : null;
  state.activeTargeting = null;
  gameBoardView.clearTargetingMode();

  // Play appropriate synthesized sound for the player's chess move
  if (result.move.shieldBounce) {
    soundEngine.playShieldBlock();
  } else if (result.status !== 'playing' && !result.anomalyEvent) {
    soundEngine.playGameOver();
  } else if (result.move.inCheck) {
    soundEngine.playCheck();
  } else if (result.move.promotion) {
    soundEngine.playPromote();
  } else if (result.move.isCastle) {
    soundEngine.playCastle();
  } else if (result.move.capture) {
    soundEngine.playCapture();
  } else {
    soundEngine.playMove();
  }

  saveAutosave();

  // If a Party Anomaly acts on this turn, lock input/bot and run step-by-step async choreography!
  if (result.anomalyEvent && result.anomalyEvent.preBoard) {
    state.isAnomalyAnimating = true;
    const seqToken = ++state.anomalySeqToken;
    playAnomalySequence(result, seqToken);
    return true;
  }

  renderGameUI({ animateMove: result.move });

  if (result.move.shieldBounce) {
    gameBoardView.showFloatingText(result.move.toR, result.move.toC, 'Escudo roto');
  }

  // Floating resource indicators when Gojo/Sukuna gain PTS or Fingers (own or allied captures)
  if (Array.isArray(result.resourceGains) && result.resourceGains.length > 0) {
    for (const gain of result.resourceGains) {
      if (gain.rawReward <= 0) continue;
      const text =
        gain.type === 'G'
          ? `+${gain.rawReward} PTS (${gain.total}/${gain.maxCap})`
          : `+${gain.rawReward} Dedos (${gain.total}/${gain.maxCap})`;
      gameBoardView.showFloatingText(gain.r, gain.c, text);
    }
  }

  // Pause turn transition while Gojo chooses a Capture Technique or ends turn
  if (result.awaitingPostCapture) {
    return true;
  }

  // Trigger fire-burn / Malevolent Shrine FX & shield-break feedback
  if (result.fireKills?.shieldBroken?.length > 0) {
    playShieldBreakFeedback(result.fireKills.shieldBroken);
  }
  if (result.shrineEvents && result.shrineEvents.length > 0) {
    soundEngine.playDismantle();
    for (const ev of result.shrineEvents) {
      gameBoardView.playAbilityFx('shrine', ev.area);
      playShieldBreakFeedback(ev.shieldBroken);
    }
  }

  if (state.engine.status !== 'playing') {
    triggerLiveEvaluation();
    return true;
  }

  if (isBotsTurn(state.engine)) {
    maybeTriggerBotTurn();
    return true;
  }

  // If a premove was queued while opponent was thinking, execute it now
  if (state.premove && state.engine.status === 'playing') {
    const pm = state.premove;
    state.premove = null;
    gameBoardView.setPremove(null);
    setTimeout(() => {
      if (state.engine && state.engine.status === 'playing' && state.engine.isViewingLive()) {
        const applied = handlePlayerMove(pm.fromR, pm.fromC, pm.toR, pm.toC, 'Q', false);
        if (!applied) {
          triggerLiveEvaluation();
        }
      }
    }, 70);
    return true;
  }

  triggerLiveEvaluation();
  return true;
}

async function maybeTriggerBotTurn() {
  if (!state.engine || state.engine.status !== 'playing' || !state.engine.isViewingLive()) return;
  if (state.isAnomalyAnimating) return;
  if (state.isBotMatchPaused && isBotVsBot(state.engine)) return;
  if (!isBotsTurn(state.engine)) return;

  const activeBotId = getCurrentTurnController(state.engine);
  const opp = getOpponentById(activeBotId);
  if (!opp || !opp.isBot) return;

  const token = ++state.botTurnToken;
  state.isBotThinking = true;
  renderStatusBanner(state.engine.getViewedSnapshot(), true);
  renderHistoryButtons();
  updateBotPauseButtons();

  // Brief natural pacing (420 ms in Bot vs Bot so each move & ability FX is clearly visible)
  const startedAt = performance.now();
  try {
    const move = await botManager.requestBotMove(state.engine, opp.id);
    if (token !== state.botTurnToken || !state.engine || state.currentView !== 'game') return;
    if (state.isBotMatchPaused && isBotVsBot(state.engine)) {
      state.isBotThinking = false;
      renderGameUI();
      return;
    }

    const elapsed = performance.now() - startedAt;
    const minDelay = isBotVsBot(state.engine) ? 420 : (state.settings.botMinDelayMs ?? 450);
    if (elapsed < minDelay) {
      await new Promise((r) => setTimeout(r, minDelay - elapsed));
    }
    if (token !== state.botTurnToken || !state.engine || state.currentView !== 'game') return;
    if (state.isBotMatchPaused && isBotVsBot(state.engine)) {
      state.isBotThinking = false;
      renderGameUI();
      return;
    }

    state.isBotThinking = false;
    if (move) {
      if (move.kind === 'gojoCombo') {
        const capRes = state.engine.makeMove(move.fromR, move.fromC, move.toR, move.toC, move.promotion || null, {
          skipPostCapture: false,
        });
        if (capRes) {
          soundEngine.playCapture();
          renderGameUI({ animateMove: capRes.move });
          confirmGojoTechniqueCast(move.techId, move.hoverR, move.hoverC);
        } else {
          renderGameUI();
        }
      } else if (move.kind === 'sovAscension') {
        const res = state.engine.castSovereignAscension(move.pieceR, move.pieceC, move.targetR, move.targetC);
        if (res && res.ok) {
          soundEngine.playSovereignAscend();
          saveAutosave();
          renderGameUI();
          gameBoardView.playAbilityFx('sov-ascension', res.affectedSquares);
          gameBoardView.showFloatingText(move.targetR, move.targetC, '¡Ascensión!');
          triggerLiveEvaluation();
        } else renderGameUI();
      } else if (move.kind === 'sovGlory') {
        const res = state.engine.castSovereignGloryOfEmpire(move.pieceR, move.pieceC);
        if (res && res.ok) {
          soundEngine.playSovereignGlory();
          saveAutosave();
          renderGameUI();
          gameBoardView.playAbilityFx('sov-glory', res.affectedSquares);
          gameBoardView.showFloatingText(move.pieceR, move.pieceC, '¡Gloria del Imperio!');
          triggerLiveEvaluation();
        } else renderGameUI();
      } else if (move.kind === 'sovSelfAegis') {
        const res = state.engine.castSovereignRoyalAegis(move.pieceR, move.pieceC, move.pieceR, move.pieceC);
        if (res && res.ok) {
          soundEngine.playSovereignAegis();
          saveAutosave();
          renderGameUI();
          gameBoardView.playAbilityFx('sov-aegis', res.affectedSquares);
          gameBoardView.showFloatingText(move.pieceR, move.pieceC, 'Égida Real');
          triggerLiveEvaluation();
        } else renderGameUI();
      } else if (move.kind === 'sovAegisCombo') {
        const mvRes = state.engine.makeMove(move.fromR, move.fromC, move.toR, move.toC, move.promotion || null, {
          skipPostCapture: false,
        });
        if (mvRes && mvRes.awaitingSovereignPostMove) {
          const res = state.engine.castSovereignRoyalAegis(move.toR, move.toC, move.targetR, move.targetC);
          if (res && res.ok) {
            soundEngine.playSovereignAegis();
            saveAutosave();
            renderGameUI();
            gameBoardView.playAbilityFx('sov-aegis', res.affectedSquares);
            gameBoardView.showFloatingText(move.targetR, move.targetC, 'Égida Real');
            triggerLiveEvaluation();
          } else renderGameUI();
        } else renderGameUI();
      } else if (move.kind === 'sovDirectAssault') {
        if (state.engine.activateSovereignCheckAssault(move.pieceR, move.pieceC)) {
          const aRes = state.engine.executeSovereignAssaultOrder(
            move.uFromR,
            move.uFromC,
            move.uToR,
            move.uToC,
            move.uPromo || null
          );
          if (aRes) {
            soundEngine.playSovereignAssault();
            saveAutosave();
            renderGameUI({ animateMove: aRes.move });
            gameBoardView.showFloatingText(move.uToR, move.uToC, '¡Orden de Asalto!');
            triggerLiveEvaluation();
          } else renderGameUI();
        } else renderGameUI();
      } else if (move.kind === 'sovAssaultCombo') {
        const mvRes = state.engine.makeMove(move.fromR, move.fromC, move.toR, move.toC, move.promotion || null, {
          skipPostCapture: false,
        });
        if (mvRes && mvRes.awaitingSovereignPostMove) {
          const aRes = state.engine.executeSovereignAssaultOrder(
            move.uFromR,
            move.uFromC,
            move.uToR,
            move.uToC,
            move.uPromo || null
          );
          if (aRes) {
            soundEngine.playSovereignAssault();
            saveAutosave();
            renderGameUI({ animateMove: aRes.move });
            triggerLiveEvaluation();
          } else renderGameUI();
        } else renderGameUI();
      } else if (move.kind === 'necroSummon') {
        const res = state.engine.castNecromancerSummon(move.pieceR, move.pieceC, move.soulUid, move.targetR, move.targetC);
        if (res && res.ok) {
          soundEngine.playNecroSummon();
          saveAutosave();
          renderGameUI();
          gameBoardView.playAbilityFx('necro-summon', res.affectedSquares);
          triggerLiveEvaluation();
        } else renderGameUI();
      } else if (move.kind === 'necroRevive') {
        const res = state.engine.castNecromancerRevive(move.pieceR, move.pieceC, move.fallenUid, move.targetR, move.targetC);
        if (res && res.ok) {
          soundEngine.playNecroSummon();
          saveAutosave();
          renderGameUI();
          gameBoardView.playAbilityFx('necro-revive', res.affectedSquares);
          triggerLiveEvaluation();
        } else renderGameUI();
      } else if (move.kind === 'necroMagicShield') {
        const res = state.engine.castNecromancerMagicShield(move.pieceR, move.pieceC);
        if (res && res.ok) {
          soundEngine.playNecroShield();
          saveAutosave();
          renderGameUI();
          gameBoardView.playAbilityFx('necro-shield', res.affectedSquares);
          gameBoardView.showFloatingText(move.pieceR, move.pieceC, 'Escudo 2/2 HP');
          triggerLiveEvaluation();
        } else renderGameUI();
      } else if (move.kind === 'necroDarkSphere') {
        const res = state.engine.castNecromancerDarkSphere(move.pieceR, move.pieceC, move.target);
        if (res && res.ok) {
          soundEngine.playNecroDarkSphere();
          if (res.awaitingMindControl) {
            const mcMoves = state.engine.getMindControlLegalMoves();
            if (mcMoves.length > 0) {
              const mc = state.engine.pendingMindControl;
              const origKing = state.engine.findKing(mc.originalColor, state.engine.board);
              let bestMc = mcMoves[0];
              let bestSc = -Infinity;
              for (const m of mcMoves) {
                let sc = state.engine.isSquareAttacked(m.toR, m.toC, mc.controllerColor, state.engine.board) ? 350 : 0;
                if (origKing) {
                  sc +=
                    (Math.max(Math.abs(m.toR - origKing.r), Math.abs(m.toC - origKing.c)) -
                      Math.max(Math.abs(m.fromR - origKing.r), Math.abs(m.fromC - origKing.c))) *
                    45;
                }
                if (sc > bestSc) {
                  bestSc = sc;
                  bestMc = m;
                }
              }
              state.engine.executeMindControlMove(bestMc.fromR, bestMc.fromC, bestMc.toR, bestMc.toC, bestMc.promotion || null);
            } else {
              state.engine.finishMindControlTurn();
            }
          }
          saveAutosave();
          renderGameUI();
          gameBoardView.playAbilityFx('necro-dark-sphere', res.affectedSquares);
          playShieldBreakFeedback(res.shieldBrokenSquares);
          triggerLiveEvaluation();
        } else renderGameUI();
      } else if (move.kind === 'necroLaunch') {
        const res = state.engine.castNecromancerLaunch(move.pieceR, move.pieceC, move.zombieR, move.zombieC, move.dir);
        if (res && res.ok) {
          soundEngine.playNecroLaunch();
          saveAutosave();
          renderGameUI();
          gameBoardView.playAbilityFx('necro-launch', res.affectedSquares);
          playShieldBreakFeedback(res.shieldBrokenSquares);
          triggerLiveEvaluation();
        } else renderGameUI();
      } else if (move.kind === 'gojoDirectRed') {
        const res = state.engine.castGojoDirectRed(move.pieceR, move.pieceC, move.target);
        if (res && res.ok) {
          soundEngine.playGojoRed();
          saveAutosave();
          renderGameUI();
          gameBoardView.playAbilityFx('gojo-red', res.affectedSquares);
          playShieldBreakFeedback(res.shieldBrokenSquares);
          if (res.energyGain && res.energyGain.gained > 0) {
            gameBoardView.showFloatingText(
              res.energyGain.r,
              res.energyGain.c,
              `+${res.energyGain.gained} PTS (${res.energyGain.total}/${res.energyGain.maxCap})`
            );
          }
          triggerLiveEvaluation();
        } else {
          renderGameUI();
        }
      } else if (move.kind === 'sukunaAbility') {
        const res = state.engine.castAbility(move.pieceR, move.pieceC, move.abilityId, move.target);
        if (res && res.ok) {
          if (move.abilityId === 'dismantle') soundEngine.playDismantle();
          else if (move.abilityId === 'fuga') soundEngine.playFuga();
          else if (move.abilityId === 'shrine') soundEngine.playMalevolentShrine();
          saveAutosave();
          renderGameUI();
          gameBoardView.playAbilityFx(move.abilityId, res.affectedSquares);
          playShieldBreakFeedback(res.shieldBrokenSquares);
          triggerLiveEvaluation();
        } else {
          renderGameUI();
        }
      } else {
        handlePlayerMove(move.fromR, move.fromC, move.toR, move.toC, move.promotion || null, true);
        updateBotPauseButtons();
        return;
      }
      updateBotPauseButtons();
      // In Bot vs Bot (or chained bot turns), trigger the next bot after a clean visual pause
      if (
        state.engine &&
        state.engine.status === 'playing' &&
        state.currentView === 'game' &&
        isBotsTurn(state.engine) &&
        !state.isBotMatchPaused
      ) {
        setTimeout(() => {
          if (
            state.engine &&
            state.engine.status === 'playing' &&
            state.currentView === 'game' &&
            isBotsTurn(state.engine) &&
            !state.isBotMatchPaused &&
            !state.isBotThinking
          ) {
            maybeTriggerBotTurn();
          }
        }, 420);
      }
    } else {
      renderGameUI();
    }
  } catch {
    if (token === state.botTurnToken) {
      state.isBotThinking = false;
      renderGameUI();
    }
  }
}

function triggerLiveEvaluation() {
  if (!state.engine || state.isBotThinking) return;
  botManager.evaluatePosition(state.engine, (info) => {
    if (!info || !state.engine) return;
    renderEvalBarFromAi(info);
  });
}

function renderEvalBarFromAi(info) {
  const fillEl = document.getElementById('eval-bar-white');
  const scoreEl = document.getElementById('eval-bar-score');
  const barEl = document.getElementById('eval-bar');
  if (!fillEl || !scoreEl) return;

  const pawns = (info.scoreCp || 0) / 100;
  let whitePct;
  let label;

  if (info.mateIn != null && info.mateIn !== 0) {
    whitePct = info.mateIn > 0 ? 100 : 0;
    label = info.mateIn > 0 ? `M${Math.abs(info.mateIn)}` : `-M${Math.abs(info.mateIn)}`;
  } else {
    const clamped = Math.max(-10, Math.min(10, pawns));
    whitePct = Math.round(50 + (clamped / 10) * 46);
    label = `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
  }

  fillEl.style.height = `${whitePct}%`;
  const whiteAdv = info.mateIn != null ? info.mateIn > 0 : pawns >= 0;
  scoreEl.className = `eval-bar-score ${whiteAdv ? 'is-white-adv' : 'is-black-adv'}`;
  scoreEl.textContent = label;

  if (barEl && info.engineName) {
    barEl.title = `Evaluación (${info.engineName}${info.depth ? ` · prof. ${info.depth}` : ''}): ${label}`;
  }
}

async function handleHint() {
  if (!state.engine || state.engine.status !== 'playing' || !state.engine.isViewingLive()) return;
  if (state.isBotThinking || state.isHintLoading) return;

  const hintBtn = document.getElementById('btn-hint-move');
  state.isHintLoading = true;
  if (hintBtn) {
    hintBtn.disabled = true;
    hintBtn.textContent = '⏳ Analizando...';
  }
  soundEngine.playClick();

  try {
    const res = await botManager.requestHint(state.engine);
    if (res && res.bestMove && state.engine && state.currentView === 'game') {
      gameBoardView.setHintArrow(res.bestMove);
      renderEvalBarFromAi(res);
    }
  } finally {
    state.isHintLoading = false;
    if (hintBtn) {
      hintBtn.disabled = !state.engine || state.engine.status !== 'playing';
      hintBtn.textContent = '💡 Pista (H)';
    }
  }
}

function renderGameUI(options = {}) {
  if (!state.engine) return;
  const eng = state.engine;
  const snap = eng.getViewedSnapshot();
  const isLive = eng.isViewingLive();

  // Check highlight & suppressed shields (giving direct check) for viewed snapshot
  let checkKingPos = null;
  if (eng.isKingInCheck(snap.turn, snap.board)) {
    checkKingPos = eng.findKing(snap.turn, snap.board);
  }

  const suppressedShields = new Set();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = snap.board[r][c];
      if (
        eng.hasActiveShield(p) &&
        !eng.isShieldEffectiveAgainstCapture(r, c, snap.board, snap.tileEffects, true)
      ) {
        suppressedShields.add(`${r},${c}`);
      }
    }
  }

  gameBoardView.render(snap.board, {
    lastMove: snap.lastMove,
    checkKingPos,
    suppressedShields,
    tileEffects: snap.tileEffects,
    zoneEffects: snap.zoneEffects,
    anomalyState: snap.anomalyState || null,
    animateMove: options.animateMove || null,
  });

  renderClocksAndStrips();
  renderStatusBanner(snap, isLive);
  renderEvalBar(snap);
  renderMoveList();
  renderHistoryButtons();
  renderMatchSummary();
  renderSukunaAbilityPanel();
  renderGojoAbilityPanel();
  renderNecromancerAbilityPanel();
  renderSovereignAbilityPanel();
}

function renderClocksAndStrips() {
  if (!state.engine) return;
  const eng = state.engine;
  const snap = eng.isViewingLive()
    ? { whiteTimeMs: eng.whiteTimeMs, blackTimeMs: eng.blackTimeMs, turn: eng.turn, status: eng.status }
    : eng.getViewedSnapshot();

  const wCtrl = getControllerLabel(getWhiteController(eng.config), 'w');
  const bCtrl = getControllerLabel(getBlackController(eng.config), 'b');
  const isUnlimited = eng.baseTimeMs <= 0;
  const flipped = gameBoardView.flipped;
  const isPresets = eng.config.mode === 'party_presets';
  const wPresetLabel = isPresets ? ` · ${getTeamPresetById(eng.config.whitePreset).name}` : '';
  const bPresetLabel = isPresets ? ` · ${getTeamPresetById(eng.config.blackPreset).name}` : '';

  const whiteInfo = {
    name: `${wCtrl.name}${wPresetLabel}`,
    rating: wCtrl.rating,
    avatar: '♔',
    timeMs: snap.whiteTimeMs,
    color: 'w',
  };
  const blackInfo = {
    name: `${bCtrl.name}${bPresetLabel}`,
    rating: bCtrl.rating,
    avatar: '♚',
    timeMs: snap.blackTimeMs,
    color: 'b',
  };

  const top = flipped ? whiteInfo : blackInfo;
  const bottom = flipped ? blackInfo : whiteInfo;

  document.getElementById('avatar-top').textContent = top.avatar;
  document.getElementById('game-top-name').textContent = top.name;
  document.getElementById('game-top-rating').textContent = top.rating;
  document.getElementById('avatar-bottom').textContent = bottom.avatar;
  document.getElementById('game-bottom-name').textContent = bottom.name;
  document.getElementById('game-bottom-rating').textContent = bottom.rating;

  const topClockEl = document.getElementById('game-clock-top');
  const bottomClockEl = document.getElementById('game-clock-bottom');
  topClockEl.textContent = formatClock(top.timeMs, isUnlimited);
  bottomClockEl.textContent = formatClock(bottom.timeMs, isUnlimited);

  const isRunning = snap.status === 'playing' && eng.isViewingLive();
  document.getElementById('strip-top').classList.toggle('is-active-turn', isRunning && snap.turn === top.color);
  document.getElementById('strip-bottom').classList.toggle('is-active-turn', isRunning && snap.turn === bottom.color);

  topClockEl.classList.toggle('is-running', isRunning && !isUnlimited && snap.turn === top.color);
  bottomClockEl.classList.toggle('is-running', isRunning && !isUnlimited && snap.turn === bottom.color);
  topClockEl.classList.toggle('is-low', !isUnlimited && top.timeMs > 0 && top.timeMs <= 20000);
  bottomClockEl.classList.toggle('is-low', !isUnlimited && bottom.timeMs > 0 && bottom.timeMs <= 20000);

  // Sync mobile HUD clocks
  const mClockW = document.getElementById('mobile-clock-w');
  const mClockB = document.getElementById('mobile-clock-b');
  if (mClockW && mClockB) {
    mClockW.textContent = `♔ ${formatClock(whiteInfo.timeMs, isUnlimited)}`;
    mClockB.textContent = `♚ ${formatClock(blackInfo.timeMs, isUnlimited)}`;
    mClockW.classList.toggle('is-active', isRunning && snap.turn === 'w');
    mClockB.classList.toggle('is-active', isRunning && snap.turn === 'b');
    mClockW.classList.toggle('is-low', !isUnlimited && whiteInfo.timeMs > 0 && whiteInfo.timeMs <= 20000);
    mClockB.classList.toggle('is-low', !isUnlimited && blackInfo.timeMs > 0 && blackInfo.timeMs <= 20000);
  }
}

function syncMobileTurnPill(text, mode = '') {
  const pill = document.getElementById('mobile-turn-pill');
  if (!pill) return;
  pill.textContent = text;
  pill.classList.toggle('is-check', mode === 'check');
  pill.classList.toggle('is-over', mode === 'over');
}

function renderStatusBanner(snap, isLive) {
  const banner = document.getElementById('game-status-banner');
  const textEl = document.getElementById('game-status-text');
  const badgeEl = document.getElementById('game-mode-badge');

  banner.classList.remove('is-check', 'is-gameover', 'is-history');
  let modeLabel = getMatchModeLabel(state.engine.config);
  const anomSt = snap.anomalyState || state.engine.anomalyState;
  if (anomSt && anomSt.frequency === 2 && snap.status === 'playing') {
    const awakeNext = (anomSt.movesSinceAct || 0) + 1 >= 2;
    modeLabel += awakeNext ? ' · ¡Activa este turno!' : ' · 1/2';
  }
  badgeEl.textContent = modeLabel;
  badgeEl.title = modeLabel;

  if (!isLive) {
    banner.classList.add('is-history');
    textEl.textContent = `Viendo historial (${state.engine.viewIndex}/${state.engine.snapshots.length - 1})`;
    syncMobileTurnPill(`Hist ${state.engine.viewIndex}/${state.engine.snapshots.length - 1}`);
    return;
  }

  if (snap.status !== 'playing') {
    banner.classList.add('is-gameover');
    textEl.textContent = snap.statusReason || 'Partida finalizada';
    syncMobileTurnPill('Fin', 'over');
    return;
  }

  if (state.engine.pendingPostCapture) {
    const stillInCheck = state.engine.isKingInCheck(state.engine.pendingPostCapture.color);
    banner.classList.add(stillInCheck ? 'is-check' : 'is-history');
    textEl.textContent = stillInCheck
      ? '¡Jaque! Usa una técnica de Gojo para salvar al Rey'
      : 'Gojo · Elige técnica post-captura o finaliza turno';
    syncMobileTurnPill(stillInCheck ? '¡Jaque! Gojo' : 'Gojo', stillInCheck ? 'check' : '');
    return;
  }

  if (state.engine.pendingSovereignPostMove) {
    banner.classList.add('is-history');
    textEl.textContent = 'El Soberano · Usa Égida Real, Orden de Asalto o finaliza turno';
    syncMobileTurnPill('Soberano');
    return;
  }

  if (state.engine.pendingPostMove) {
    banner.classList.add('is-history');
    textEl.textContent = 'Nigromante · Usa Extramove (mueve un Zombi), Launch o finaliza turno';
    syncMobileTurnPill('Nigromante');
    return;
  }

  if (state.engine.pendingMindControl) {
    banner.classList.add('is-check');
    textEl.textContent = 'Dark Sphere · Mueve la ficha rival controlada (sin dañar a su bando)';
    syncMobileTurnPill('Control', 'check');
    return;
  }

  if (state.isBotMatchPaused && isBotVsBot(state.engine)) {
    banner.classList.add('is-history');
    textEl.textContent = 'Bot vs Bot en pausa · Pulsa Reanudar para continuar';
    syncMobileTurnPill('En pausa');
    return;
  }

  if (state.isBotThinking) {
    const activeBot = getControllerLabel(getControllerForColor(snap.turn, state.engine.config), snap.turn);
    textEl.textContent = `${activeBot.name} (${snap.turn === 'w' ? 'B' : 'N'}) está pensando...`;
    syncMobileTurnPill('Pensando…');
    return;
  }

  const turnName = snap.turn === 'w' ? 'Blancas' : 'Negras';
  if (state.engine.isKingInCheck(snap.turn, snap.board)) {
    banner.classList.add('is-check');
    textEl.textContent = `¡Jaque! Turno de ${turnName}`;
    syncMobileTurnPill(`¡Jaque! ${turnName}`, 'check');
  } else {
    textEl.textContent = `Turno de ${turnName}`;
    syncMobileTurnPill(turnName);
  }
}

function renderEvalBar(snap) {
  const score = state.engine.evaluate(snap);
  const clamped = Math.max(-10, Math.min(10, score));
  const isMate = snap.status === 'checkmate' || snap.status === 'anomaly_kill';
  const whitePct = isMate
    ? (snap.winner === 'w' ? 100 : 0)
    : Math.round(50 + (clamped / 10) * 46);

  const fillEl = document.getElementById('eval-bar-white');
  const scoreEl = document.getElementById('eval-bar-score');
  if (!fillEl || !scoreEl) return;

  // CSS variable drives `height` on desktop (vertical) and `width` on <= 900px (horizontal)
  fillEl.style.setProperty('--eval-white-pct', `${whitePct}%`);
  const whiteAdv = isMate ? snap.winner === 'w' : score >= 0;
  scoreEl.className = `eval-bar-score ${whiteAdv ? 'is-white-adv' : 'is-black-adv'}`;
  if (isMate) {
    scoreEl.textContent = snap.status === 'anomaly_kill' ? '✕' : 'M';
  } else {
    scoreEl.textContent = `${score > 0 ? '+' : ''}${score.toFixed(1)}`;
  }
}

function buildMoveListFragment(snaps, onSelectIndex) {
  const frag = document.createDocumentFragment();
  for (let i = 1; i < snaps.length; i += 2) {
    const moveNum = Math.ceil(i / 2);
    const row = document.createElement('div');
    row.className = 'move-row';

    const numSpan = document.createElement('span');
    numSpan.className = 'move-num';
    numSpan.textContent = `${moveNum}.`;
    row.appendChild(numSpan);

    // White ply
    const wBtn = document.createElement('button');
    wBtn.type = 'button';
    wBtn.className = `move-ply-btn ${state.engine.viewIndex === i ? 'is-current' : ''}`;
    wBtn.textContent = snaps[i].moveSan || '';
    wBtn.addEventListener('click', () => onSelectIndex(i));
    row.appendChild(wBtn);

    // Black ply
    if (i + 1 < snaps.length) {
      const bBtn = document.createElement('button');
      bBtn.type = 'button';
      bBtn.className = `move-ply-btn ${state.engine.viewIndex === i + 1 ? 'is-current' : ''}`;
      bBtn.textContent = snaps[i + 1].moveSan || '';
      bBtn.addEventListener('click', () => onSelectIndex(i + 1));
      row.appendChild(bBtn);
    } else {
      row.appendChild(document.createElement('span'));
    }

    frag.appendChild(row);
  }
  return frag;
}

function renderMoveList() {
  const box = document.getElementById('move-list-box');
  const mobileBox = document.getElementById('mobile-history-list');
  const snaps = state.engine.snapshots;

  if (snaps.length <= 1) {
    box.innerHTML = '<div class="move-list-empty">Haz clic o arrastra una pieza para empezar.</div>';
    if (mobileBox) {
      mobileBox.innerHTML = '<div class="move-list-empty">Toca o arrastra una pieza para empezar.</div>';
    }
    return;
  }

  box.replaceChildren(buildMoveListFragment(snaps, (idx) => jumpToHistory(idx)));
  box.scrollTop = box.scrollHeight;

  if (mobileBox) {
    const histDialog = document.getElementById('dialog-mobile-history');
    mobileBox.replaceChildren(
      buildMoveListFragment(snaps, (idx) => {
        jumpToHistory(idx);
        if (histDialog?.open) histDialog.close();
      })
    );
    mobileBox.scrollTop = mobileBox.scrollHeight;
  }
}

function renderHistoryButtons() {
  const eng = state.engine;
  const atStart = eng.viewIndex <= 0;
  const atEnd = eng.viewIndex >= eng.snapshots.length - 1;

  document.getElementById('btn-hist-start').disabled = atStart;
  document.getElementById('btn-hist-prev').disabled = atStart;
  document.getElementById('btn-hist-next').disabled = atEnd;
  document.getElementById('btn-hist-end').disabled = atEnd;
  document.getElementById('btn-undo-move').disabled = eng.snapshots.length <= 1;

  const mStart = document.getElementById('btn-m-hist-start');
  if (mStart) mStart.disabled = atStart;
  const mPrev = document.getElementById('btn-m-hist-prev');
  if (mPrev) mPrev.disabled = atStart;
  const mNext = document.getElementById('btn-m-hist-next');
  if (mNext) mNext.disabled = atEnd;
  const mEnd = document.getElementById('btn-m-hist-end');
  if (mEnd) mEnd.disabled = atEnd;
  const mUndo = document.getElementById('btn-m-undo-move');
  if (mUndo) mUndo.disabled = eng.snapshots.length <= 1;
  const mMenuUndo = document.getElementById('btn-m-undo');
  if (mMenuUndo) mMenuUndo.disabled = eng.snapshots.length <= 1;

  const isPlaying = eng.status === 'playing';
  document.getElementById('btn-offer-draw').disabled = !isPlaying;
  document.getElementById('btn-resign').disabled = !isPlaying;
  const mDraw = document.getElementById('btn-m-draw');
  if (mDraw) mDraw.disabled = !isPlaying;
  const mResign = document.getElementById('btn-m-resign');
  if (mResign) mResign.disabled = !isPlaying;
  const hintBtn = document.getElementById('btn-hint-move');
  if (hintBtn && !state.isHintLoading) {
    hintBtn.disabled = !isPlaying || !eng.isViewingLive() || state.isBotThinking;
  }
  const mHint = document.getElementById('btn-m-hint');
  if (mHint && !state.isHintLoading) {
    mHint.disabled = !isPlaying || !eng.isViewingLive() || state.isBotThinking;
  }
}

function renderMatchSummary() {
  const eng = state.engine;
  const tc = getTimeControlById(eng.config.timeControlId, eng.config.customTime);

  document.getElementById('summary-opponent').textContent = getMatchControllersSummary(eng.config);
  updateBotPauseButtons();
  const aiEl = document.getElementById('summary-ai-engine');
  if (aiEl) aiEl.textContent = botManager.getActiveEngineLabel(eng);
  document.getElementById('summary-time').textContent = tc.label;

  const crazyRow = document.getElementById('summary-crazy-row');
  const crazyVal = document.getElementById('summary-crazy-pieces');
  if (eng.config.mode === 'party_presets') {
    crazyRow.classList.remove('hidden');
    crazyVal.textContent = `${getTeamPresetById(eng.config.whitePreset).name} vs ${getTeamPresetById(eng.config.blackPreset).name}`;
  } else if (eng.config.mode === 'crazy') {
    crazyRow.classList.remove('hidden');
    const names = eng.config.crazyPieces
      .map((id) => CRAZY_PIECES.find((p) => p.id === id)?.name || id)
      .filter(Boolean);
    crazyVal.textContent = names.length > 0 ? names.join(', ') : 'Estándar';
  } else {
    crazyRow.classList.add('hidden');
  }
}

function renderPieceInspector(piece, r = null, c = null) {
  const iconEl = document.getElementById('inspector-icon');
  const nameEl = document.getElementById('inspector-name');
  const valueEl = document.getElementById('inspector-value');
  const summaryEl = document.getElementById('inspector-summary');
  const descEl = document.getElementById('inspector-desc');

  if (!piece) {
    state.inspectedPiece = null;
    iconEl.replaceChildren(createPieceSvgElement('wN', state.settings.pieceStyle));
    nameEl.textContent = 'Inspector de Ficha';
    valueEl.textContent = 'Selecciona una pieza';
    summaryEl.textContent = 'Clic en cualquier pieza del tablero';
    descEl.textContent =
      'Muestra nombre, valor material, movimiento y estado interno. Clic derecho en el tablero para marcar casillas o dibujar flechas.';
    return;
  }

  state.inspectedPiece = { piece, r, c };
  const def = getPieceDefinition(piece.type);
  const isAnomaly = Boolean(piece.color === 'neutral' || piece.invulnerable || def?.isAnomaly);
  const colorLabel = isAnomaly ? 'Neutral · Invulnerable' : piece.color === 'w' ? 'Blancas' : 'Negras';
  const sqLabel = r != null && c != null ? ` · Casilla ${coordsToSquare(r, c)}` : '';

  iconEl.replaceChildren(createPieceSvgElement(piece, state.settings.pieceStyle));
  const zombiePrefix = piece.state?.isZombie ? '☠ Zombi · ' : '';
  const exaltedTag = piece.state?.isExalted ? ' · ♛ EXALTADO' : '';
  nameEl.textContent = `${zombiePrefix}${def ? def.name : piece.type} (${colorLabel})${exaltedTag}`;
  if (isAnomaly) {
    valueEl.textContent = `${def ? def.valueLabel : 'Anomalía Invulnerable'}${sqLabel}`;
  } else if (piece.type === 'V') {
    const pts = Number(piece.state?.authority) || 0;
    const shieldText = !state.engine?.specialPiecesHaveShield
      ? 'Escudo Desactivado'
      : state.engine.getPieceShieldHp(piece) > 0
        ? 'Escudo Activo (1 HP)'
        : 'Escudo Roto';
    valueEl.textContent = `${def ? def.valueLabel : '13.8 pts'} · ${pts}/20 PTS · ${shieldText}`;
  } else if (piece.type === 'M') {
    const magic = Number(piece.state?.magic) || 0;
    const hp = state.engine ? state.engine.getPieceShieldHp(piece) : 2;
    const shieldText = !state.engine?.specialPiecesHaveShield
      ? 'Escudo Desactivado'
      : hp > 0
        ? `Escudo ${hp}/2 HP`
        : 'Escudo Roto';
    valueEl.textContent = `${def ? def.valueLabel : '13.5 pts'} · ${magic}/20 PTS · ${shieldText}`;
  } else if (piece.type === 'S') {
    const fingers = Number(piece.state?.fingers) || 0;
    const shieldText = !state.engine?.specialPiecesHaveShield
      ? 'Escudo Desactivado'
      : piece.state?.shield
        ? 'Escudo Activo'
        : 'Escudo Roto';
    valueEl.textContent = `${def ? def.valueLabel : '14 pts'} · ${fingers}/20 Dedos · ${shieldText}`;
  } else if (piece.type === 'G') {
    const energy = Number(piece.state?.cursedEnergy) || 0;
    const maxEnergy = Number(piece.state?.maxCursedEnergy) || 20;
    const shieldText = !state.engine?.specialPiecesHaveShield
      ? 'Escudo Desactivado'
      : piece.state?.shield
        ? 'Escudo Activo'
        : 'Escudo Roto';
    valueEl.textContent = `${def ? def.valueLabel : '16 pts'} · ${energy}/${maxEnergy} PTS · ${shieldText}`;
  } else {
    const frac = Number(piece.state?.fractureStacks) || 0;
    const fracTag = frac > 0 ? ` · Fisura ${frac}/2` : '';
    valueEl.textContent = `${def ? def.valueLabel : '—'}${sqLabel}${fracTag}`;
  }
  summaryEl.textContent = def ? def.movementSummary : '';
  descEl.textContent = def ? def.description : '';
}

/* ==========================================================================
   Ryomen Sukuna Ability Menu & Targeting Controller
   ========================================================================== */

function handleBoardSelectionChange(r, c, piece) {
  if (state.engine?.pendingPostCapture) {
    renderGojoAbilityPanel();
    return;
  }

  if (
    state.engine &&
    state.engine.status === 'playing' &&
    state.engine.isViewingLive() &&
    piece &&
    piece.type === 'S' &&
    piece.color === state.engine.turn
  ) {
    state.selectedSukuna = { r, c, id: piece.id };
    state.selectedGojo = null;
  } else if (
    state.engine &&
    state.engine.status === 'playing' &&
    state.engine.isViewingLive() &&
    piece &&
    piece.type === 'G'
  ) {
    state.selectedGojo = { r, c, id: piece.id };
    state.selectedSukuna = null;
  } else if (
    state.engine &&
    state.engine.status === 'playing' &&
    state.engine.isViewingLive() &&
    piece &&
    piece.type === 'M'
  ) {
    state.selectedNecromancer = { r, c, id: piece.id };
    state.selectedSukuna = null;
    state.selectedGojo = null;
  } else if (
    state.engine &&
    state.engine.status === 'playing' &&
    state.engine.isViewingLive() &&
    piece &&
    piece.type === 'V'
  ) {
    state.selectedSovereign = { r, c, id: piece.id };
    state.selectedSukuna = null;
    state.selectedGojo = null;
    state.selectedNecromancer = null;
  } else {
    state.selectedSukuna = null;
    state.selectedGojo = null;
    if (!state.engine?.pendingPostMove && !state.engine?.pendingMindControl) {
      state.selectedNecromancer = null;
    }
    if (!state.engine?.pendingSovereignPostMove) {
      state.selectedSovereign = null;
    }
    if (state.activeTargeting) {
      cancelAbilityTargeting();
    }
  }
  renderSukunaAbilityPanel();
  renderGojoAbilityPanel();
  renderNecromancerAbilityPanel();
  renderSovereignAbilityPanel();
}

function renderSukunaAbilityPanel() {
  const panel = document.getElementById('sukuna-ability-panel');
  if (!panel) return;

  if (
    !state.engine ||
    !state.selectedSukuna ||
    !state.engine.isViewingLive() ||
    state.engine.status !== 'playing'
  ) {
    panel.classList.add('hidden');
    return;
  }

  const { r, c } = state.selectedSukuna;
  const sukuna = state.engine.board?.[r]?.[c];
  if (!sukuna || sukuna.type !== 'S' || sukuna.color !== state.engine.turn) {
    state.selectedSukuna = null;
    panel.classList.add('hidden');
    return;
  }

  panel.classList.remove('hidden');

  const portraitFrame = document.getElementById('sukuna-portrait-frame');
  if (portraitFrame && portraitFrame.dataset.color !== sukuna.color) {
    portraitFrame.dataset.color = sukuna.color;
    portraitFrame.replaceChildren(createSukunaPortraitSvg(sukuna.color));
  }

  const fingers = Number(sukuna.state?.fingers) || 0;
  const shieldHp = state.engine.getPieceShieldHp(sukuna);

  document.getElementById('sukuna-fingers-text').textContent = `${fingers}/20 DEDOS`;
  document.getElementById('sukuna-fingers-fill').style.width = `${Math.min(100, (fingers / 20) * 100)}%`;

  const shieldStatusEl = document.getElementById('sukuna-shield-status');
  const shieldFillEl = document.getElementById('sukuna-shield-fill');
  if (!state.engine.specialPiecesHaveShield) {
    shieldStatusEl.textContent = 'DESACTIVADO';
    shieldStatusEl.classList.add('is-broken');
    shieldFillEl.style.width = '0%';
  } else {
    shieldStatusEl.textContent = shieldHp > 0 ? 'ACTIVO (1 HP)' : 'ROTO (0 HP)';
    shieldStatusEl.classList.toggle('is-broken', shieldHp <= 0);
    shieldFillEl.style.width = shieldHp > 0 ? '100%' : '0%';
  }

  const tipEl = document.getElementById('sukuna-targeting-tip');
  const tipLabel = document.getElementById('sukuna-targeting-label');
  if (state.activeTargeting) {
    tipEl.classList.remove('hidden');
    const aName = SUKUNA_ABILITIES[state.activeTargeting.abilityId]?.name || '';
    tipLabel.textContent =
      state.activeTargeting.abilityId === 'shrine'
        ? `Clic en el tablero para desplegar ${aName}`
        : `Apuntando ${aName}: clic para lanzar`;
  } else {
    tipEl.classList.add('hidden');
  }

  const abilities = [
    { id: 'dismantle', btnId: 'btn-ability-dismantle', cost: 5 },
    { id: 'fuga', btnId: 'btn-ability-fuga', cost: 10 },
    { id: 'shrine', btnId: 'btn-ability-shrine', cost: 20 },
  ];

  for (const ab of abilities) {
    const btn = document.getElementById(ab.btnId);
    if (!btn) continue;
    btn.disabled = state.isBotThinking || isBotsTurn(state.engine) || fingers < ab.cost;
    btn.classList.toggle('is-aiming', state.activeTargeting?.abilityId === ab.id);
  }
}

function enterAbilityTargeting(abilityId) {
  if (!state.engine || !state.selectedSukuna || state.isBotThinking) return;
  const { r, c } = state.selectedSukuna;
  const sukuna = state.engine.board?.[r]?.[c];
  if (!sukuna || sukuna.type !== 'S' || sukuna.color !== state.engine.turn) return;

  // Clicking Malevolent Shrine while already previewing it casts immediately
  if (abilityId === 'shrine' && state.activeTargeting?.abilityId === 'shrine') {
    confirmAbilityCast('shrine', { r, c });
    return;
  }

  soundEngine.playClick();
  state.activeTargeting = { abilityId, sukunaR: r, sukunaC: c };
  gameBoardView.setTargetingMode({
    abilityId,
    sukunaR: r,
    sukunaC: c,
    color: sukuna.color,
  });
  renderSukunaAbilityPanel();
}

function cancelAbilityTargeting() {
  if (!state.activeTargeting) return;
  soundEngine.playClick();
  state.activeTargeting = null;
  state.selectedAbilityTarget = null;
  state.pendingSoulUid = null;
  state.pendingFallenUid = null;
  state.pendingLaunchZombie = null;
  gameBoardView.clearTargetingMode();
  renderSukunaAbilityPanel();
  renderGojoAbilityPanel();
  renderNecromancerAbilityPanel();
  renderSovereignAbilityPanel();
}

function confirmAbilityCast(abilityId, target) {
  if (!state.engine || !state.activeTargeting) return;

  if (abilityId.startsWith('necro-')) {
    confirmNecromancerAbilityCast(abilityId, target);
    return;
  }

  if (abilityId.startsWith('sov-')) {
    confirmSovereignAbilityCast(abilityId, target);
    return;
  }

  if (abilityId === 'gojo-red') {
    const { originR, originC } = state.activeTargeting;
    const res = state.engine.castGojoDirectRed(originR, originC, target);
    if (!res || !res.ok) {
      soundEngine.playIllegal();
      cancelAbilityTargeting();
      return;
    }
    state.activeTargeting = null;
    state.selectedGojo = null;
    gameBoardView.clearSelection();
    gameBoardView.clearHintArrow();
    gameBoardView.clearTargetingMode();

    soundEngine.playGojoRed();
    if (res.status !== 'playing') {
      setTimeout(() => soundEngine.playGameOver(), 380);
    }
    saveAutosave();
    renderGameUI();
    gameBoardView.playAbilityFx('gojo-red', res.affectedSquares);
    playShieldBreakFeedback(res.shieldBrokenSquares);
    if (res.energyGain && res.energyGain.gained > 0) {
      gameBoardView.showFloatingText(
        res.energyGain.r,
        res.energyGain.c,
        `+${res.energyGain.gained} PTS (${res.energyGain.total}/${res.energyGain.maxCap})`
      );
    }
    if (res.fireKills?.shieldBroken?.length > 0) {
      playShieldBreakFeedback(res.fireKills.shieldBroken);
    }
    if (res.shrineEvents?.length > 0) {
      for (const ev of res.shrineEvents) playShieldBreakFeedback(ev.shieldBroken);
    }
    if (res.status === 'playing' && isBotsTurn(state.engine)) {
      maybeTriggerBotTurn();
    } else {
      triggerLiveEvaluation();
    }
    return;
  }

  if (abilityId.startsWith('gojo-')) {
    const techId = abilityId.replace('gojo-', '');
    confirmGojoTechniqueCast(techId, target?.r, target?.c);
    return;
  }

  const { sukunaR, sukunaC } = state.activeTargeting;

  const res = state.engine.castAbility(sukunaR, sukunaC, abilityId, target);
  if (!res || !res.ok) {
    soundEngine.playIllegal();
    cancelAbilityTargeting();
    return;
  }

  state.activeTargeting = null;
  state.selectedSukuna = null;
  gameBoardView.clearSelection();
  gameBoardView.clearHintArrow();
  gameBoardView.clearTargetingMode();

  if (abilityId === 'dismantle') soundEngine.playDismantle();
  else if (abilityId === 'fuga') soundEngine.playFuga();
  else if (abilityId === 'shrine') soundEngine.playMalevolentShrine();

  if (res.status !== 'playing') {
    setTimeout(() => soundEngine.playGameOver(), 380);
  }

  saveAutosave();
  renderGameUI();
  gameBoardView.playAbilityFx(abilityId, res.affectedSquares);
  playShieldBreakFeedback(res.shieldBrokenSquares);
  if (res.shieldRestored && res.shieldRestoredAt) {
    gameBoardView.showFloatingText(res.shieldRestoredAt.r, res.shieldRestoredAt.c, 'Escudo restaurado');
  }
  if (res.fireKills?.shieldBroken?.length > 0) {
    playShieldBreakFeedback(res.fireKills.shieldBroken);
  }
  if (res.shrineEvents?.length > 0) {
    for (const ev of res.shrineEvents) playShieldBreakFeedback(ev.shieldBroken);
  }

  if (res.status === 'playing' && isBotsTurn(state.engine)) {
    maybeTriggerBotTurn();
  } else {
    triggerLiveEvaluation();
  }
}

/* ==========================================================================
   Satoru Gojo Side Panel & Post-Capture Techniques Controller
   ========================================================================== */

function renderGojoAbilityPanel() {
  const panel = document.getElementById('gojo-ability-panel');
  if (!panel) return;

  if (!state.engine || !state.engine.isViewingLive()) {
    panel.classList.add('hidden');
    return;
  }

  const pc = state.engine.pendingPostCapture;
  let coords = null;
  if (pc) {
    coords = { r: pc.r, c: pc.c };
  } else if (state.selectedGojo) {
    coords = { r: state.selectedGojo.r, c: state.selectedGojo.c };
  }

  if (!coords) {
    panel.classList.add('hidden');
    return;
  }

  const gojo = state.engine.board?.[coords.r]?.[coords.c];
  if (!gojo || gojo.type !== 'G') {
    state.selectedGojo = null;
    panel.classList.add('hidden');
    return;
  }

  panel.classList.remove('hidden');

  const isPostCapture = Boolean(pc && pc.r === coords.r && pc.c === coords.c);
  panel.classList.toggle('is-post-capture', isPostCapture);

  const shieldActive = Boolean(gojo.state?.shield);
  const energy = Number(gojo.state?.cursedEnergy) || 0;
  const maxEnergy = Number(gojo.state?.maxCursedEnergy) || 20;

  const shieldStatusEl = document.getElementById('gojo-shield-status');
  const shieldFillEl = document.getElementById('gojo-shield-fill');
  if (!state.engine.specialPiecesHaveShield) {
    shieldStatusEl.textContent = 'DESACTIVADO';
    shieldStatusEl.classList.add('is-broken');
    shieldFillEl.style.width = '0%';
  } else {
    shieldStatusEl.textContent = shieldActive ? 'ACTIVO' : 'ROTO';
    shieldStatusEl.classList.toggle('is-broken', !shieldActive);
    shieldFillEl.style.width = shieldActive ? '100%' : '0%';
  }

  document.getElementById('gojo-energy-text').textContent = `${energy}/${maxEnergy} PTS`;
  document.getElementById('gojo-energy-fill').style.width = `${Math.min(100, (energy / maxEnergy) * 100)}%`;

  const opts = isPostCapture
    ? state.engine.getValidGojoPostCaptureOptions(coords.r, coords.c)
    : null;

  const postBar = document.getElementById('gojo-post-capture-bar');
  const endTurnBtn = document.getElementById('btn-gojo-end-turn');
  // Hide/lock "End Turn" when the King is still in check (mandatory AoE save!)
  const showEndTurn = isPostCapture && !opts?.mustResolveCheck;
  postBar.classList.toggle('hidden', !showEndTurn);
  if (endTurnBtn) endTurnBtn.disabled = !showEndTurn;

  const tipEl = document.getElementById('gojo-targeting-tip');
  const tipLabel = document.getElementById('gojo-targeting-label');
  const isAimingGojo = Boolean(state.activeTargeting?.abilityId?.startsWith('gojo-'));
  tipEl.classList.toggle('hidden', !isAimingGojo);
  if (isAimingGojo) {
    const techKey = state.activeTargeting.abilityId.replace('gojo-', '');
    const def = GOJO_ABILITIES[techKey];
    tipLabel.textContent =
      def?.isDirectionalRay
        ? opts?.mustResolveCheck
          ? `Elige una dirección de ${def.name} (máx. 6 casillas) que elimine el jaque`
          : `Apuntando ${def.name} (máx. 6 casillas): elige una dirección con objetivo`
        : opts?.mustResolveCheck
          ? `Elige el centro de ${def?.name || ''} (${def?.areaLabel || ''}) que elimine el jaque`
          : `Apuntando ${def?.name || ''} (${def?.areaLabel || ''}): elige centro (Gojo o adyacentes) y haz clic`;
  }

  const btnRed = document.getElementById('btn-gojo-red');
  const btnBlue = document.getElementById('btn-gojo-blue');
  const btnPurple = document.getElementById('btn-gojo-purple');
  const btnRct = document.getElementById('btn-gojo-rct');

  const subBlue = document.getElementById('gojo-blue-sub');
  const subRct = document.getElementById('gojo-rct-sub');
  const subPurple = document.getElementById('gojo-purple-sub');

  const isMyTurn =
    state.engine.status === 'playing' &&
    !state.isBotThinking &&
    gojo.color === state.engine.turn;

  // During post-capture: hide Red (direct only), show only Blue (10), RCT Heal (15), Purple (20)
  // During normal turn: enable Red (5 PTS) if valid ray exists, show Blue/RCT/Purple locked with "Requiere captura"
  const hasDirectRedRay =
    !isPostCapture &&
    isMyTurn &&
    energy >= GOJO_ABILITIES.red.cost &&
    ChessEngine.getAllGojoRedRays(coords.r, coords.c, state.engine.board).some((ray) =>
      state.engine._doesAbilityResolveCheck(state.engine.board, gojo.color, ray.area)
    );

  btnRed.classList.toggle('hidden', isPostCapture);
  btnRed.disabled = !hasDirectRedRay;

  const canCastPost = isPostCapture && state.engine.status === 'playing' && !state.isBotThinking;
  btnBlue.disabled = !canCastPost || !opts?.techniques.blue.available;
  btnPurple.disabled = !canCastPost || !opts?.techniques.purple.available;
  btnRct.disabled = !canCastPost || !opts?.techniques.rct.available;

  if (subBlue) subBlue.textContent = isPostCapture ? '10 PTS' : '10 PTS · Requiere captura';
  if (subRct) subRct.textContent = isPostCapture ? '15 PTS' : '15 PTS · Requiere captura';
  if (subPurple) subPurple.textContent = isPostCapture ? '20 PTS' : '20 PTS · Requiere captura';

  btnRed.classList.toggle('is-aiming', state.activeTargeting?.abilityId === 'gojo-red');
  btnBlue.classList.toggle('is-aiming', state.activeTargeting?.abilityId === 'gojo-blue');
  btnPurple.classList.toggle('is-aiming', state.activeTargeting?.abilityId === 'gojo-purple');
  btnRct.classList.remove('is-aiming');
}

function enterGojoTechnique(techId) {
  if (!state.engine || state.isBotThinking || state.engine.status !== 'playing') return;

  // Direct turn action: Red (5 PTS, max 6-square Queen ray, 4-square directional impact)
  if (techId === 'red') {
    if (state.engine.pendingPostCapture || !state.selectedGojo) return;
    const { r: gr, c: gc } = state.selectedGojo;
    const gojo = state.engine.board?.[gr]?.[gc];
    if (!gojo || gojo.type !== 'G' || gojo.color !== state.engine.turn) return;
    if ((Number(gojo.state?.cursedEnergy) || 0) < GOJO_ABILITIES.red.cost) return;

    soundEngine.playClick();
    state.activeTargeting = { abilityId: 'gojo-red', originR: gr, originC: gc, size: 0 };
    gameBoardView.setTargetingMode({
      abilityId: 'gojo-red',
      originR: gr,
      originC: gc,
      size: 0,
      color: gojo.color,
      validateTarget: (_id, dir) => {
        const traced = ChessEngine.traceGojoRedRay(gr, gc, dir, state.engine.board);
        return Boolean(
          traced && state.engine._doesAbilityResolveCheck(state.engine.board, gojo.color, traced.area)
        );
      },
    });
    renderGojoAbilityPanel();
    return;
  }

  // Post-capture techniques ONLY: Blue (10), RCT Heal (15), Purple (20)
  if (!state.engine.pendingPostCapture) return;
  const { r: gr, c: gc, color } = state.engine.pendingPostCapture;

  if (techId === 'rct') {
    confirmGojoTechniqueCast('rct', gr, gc);
    return;
  }

  const def = GOJO_ABILITIES[techId];
  if (!def) return;

  const abilityId = `gojo-${techId}`;
  const opts = state.engine.getValidGojoPostCaptureOptions(gr, gc);
  const firstValid = opts.techniques[techId]?.validTargets?.[0];
  const initialHoverR = firstValid ? firstValid.r : gr;
  const initialHoverC = firstValid ? firstValid.c : gc;

  soundEngine.playClick();
  state.activeTargeting = { abilityId, originR: gr, originC: gc, size: def.size };
  gameBoardView.setTargetingMode({
    abilityId,
    originR: gr,
    originC: gc,
    initialHoverR,
    initialHoverC,
    size: def.size,
    color,
    validateTarget: (_id, target) => state.engine.isGojoTargetValid(techId, target?.r, target?.c),
  });
  renderGojoAbilityPanel();
}

function confirmGojoTechniqueCast(techId, hoverR, hoverC) {
  if (!state.engine || !state.engine.pendingPostCapture) return;
  const res = state.engine.castGojoTechnique(techId, hoverR, hoverC);
  if (!res || !res.ok) {
    soundEngine.playIllegal();
    cancelAbilityTargeting();
    return;
  }

  state.activeTargeting = null;
  state.selectedGojo = null;
  gameBoardView.clearSelection();
  gameBoardView.clearHintArrow();
  gameBoardView.clearTargetingMode();

  if (techId === 'red') soundEngine.playGojoRed();
  else if (techId === 'blue') soundEngine.playGojoBlue();
  else if (techId === 'purple') soundEngine.playGojoPurple();
  else if (techId === 'rct') soundEngine.playGojoRct();

  if (res.status !== 'playing') {
    setTimeout(() => soundEngine.playGameOver(), 420);
  }

  saveAutosave();
  renderGameUI();
  gameBoardView.playAbilityFx(`gojo-${techId}`, res.affectedSquares);
  playShieldBreakFeedback(res.shieldBrokenSquares);
  if (res.shieldRestored && res.shieldRestoredAt) {
    gameBoardView.showFloatingText(res.shieldRestoredAt.r, res.shieldRestoredAt.c, 'Escudo restaurado');
  }
  if (res.fireKills?.shieldBroken?.length > 0) {
    playShieldBreakFeedback(res.fireKills.shieldBroken);
  }
  if (res.shrineEvents?.length > 0) {
    for (const ev of res.shrineEvents) playShieldBreakFeedback(ev.shieldBroken);
  }

  if (res.energyGain && res.energyGain.rawReward > 0) {
    const eg = res.energyGain;
    gameBoardView.showFloatingText(eg.r, eg.c, `+${eg.rawReward} PTS (${eg.total}/${eg.maxCap})`);
  }

  if (res.status === 'playing' && isBotsTurn(state.engine)) {
    maybeTriggerBotTurn();
  } else {
    triggerLiveEvaluation();
  }
}

function handleGojoEndTurn() {
  if (!state.engine || !state.engine.pendingPostCapture) return;
  soundEngine.playClick();
  state.activeTargeting = null;
  state.selectedGojo = null;
  gameBoardView.clearSelection();
  gameBoardView.clearTargetingMode();

  const res = state.engine.finishPostCaptureTurn();
  if (!res.ok) return;

  if (res.status !== 'playing') {
    soundEngine.playGameOver();
  }

  saveAutosave();
  renderGameUI();

  if (res.fireKills?.shieldBroken?.length > 0) {
    playShieldBreakFeedback(res.fireKills.shieldBroken);
  }
  if (res.shrineEvents && res.shrineEvents.length > 0) {
    soundEngine.playDismantle();
    for (const ev of res.shrineEvents) {
      gameBoardView.playAbilityFx('shrine', ev.area);
      playShieldBreakFeedback(ev.shieldBroken);
    }
  }

  if (res.status === 'playing' && isBotsTurn(state.engine)) {
    maybeTriggerBotTurn();
  } else {
    triggerLiveEvaluation();
  }
}

/* ==========================================================================
   El Nigromante 3-Block Side Panel, Soul Vault & Revive Controller
   ========================================================================== */

function getActiveNecromancerCoords() {
  if (!state.engine) return null;
  if (state.engine.pendingPostMove) {
    return { r: state.engine.pendingPostMove.r, c: state.engine.pendingPostMove.c };
  }
  if (state.engine.pendingMindControl) {
    return { r: state.engine.pendingMindControl.necroR, c: state.engine.pendingMindControl.necroC };
  }
  return state.selectedNecromancer;
}

function renderNecromancerAbilityPanel() {
  const panel = document.getElementById('necromancer-ability-panel');
  if (!panel) return;

  if (!state.engine || !state.engine.isViewingLive() || state.engine.status !== 'playing') {
    panel.classList.add('hidden');
    return;
  }

  const coords = getActiveNecromancerCoords();
  if (!coords) {
    panel.classList.add('hidden');
    return;
  }

  const necro = state.engine.board?.[coords.r]?.[coords.c];
  if (!necro || necro.type !== 'M') {
    state.selectedNecromancer = null;
    panel.classList.add('hidden');
    return;
  }

  panel.classList.remove('hidden');

  const isPostMove = Boolean(
    state.engine.pendingPostMove &&
      state.engine.pendingPostMove.r === coords.r &&
      state.engine.pendingPostMove.c === coords.c
  );
  const isMindControl = Boolean(state.engine.pendingMindControl);
  const isMyTurn = !state.isBotThinking && !isBotsTurn(state.engine) && (isPostMove || isMindControl || necro.color === state.engine.turn);

  const hp = state.engine.getPieceShieldHp(necro);
  const magic = Number(necro.state?.magic) || 0;
  const maxMagic = Number(necro.state?.maxMagic) || 20;

  // Block 1: Standard 1 HP Magic Shield + Cursed Magic bar
  const shieldEl = document.getElementById('necro-shield-status');
  const shieldFillEl = document.getElementById('necro-shield-fill');
  if (!state.engine.specialPiecesHaveShield) {
    shieldEl.textContent = 'DESACTIVADO';
    shieldEl.className = 'necro-shield-val is-broken';
    if (shieldFillEl) shieldFillEl.style.width = '0%';
  } else if (hp > 0) {
    shieldEl.textContent = 'ACTIVO (1 HP)';
    shieldEl.className = 'necro-shield-val';
    if (shieldFillEl) shieldFillEl.style.width = '100%';
  } else {
    shieldEl.textContent = 'ROTO (0 HP)';
    shieldEl.className = 'necro-shield-val is-broken';
    if (shieldFillEl) shieldFillEl.style.width = '0%';
  }

  document.getElementById('necro-magic-text').textContent = `${magic}/${maxMagic} PTS`;
  document.getElementById('necro-magic-fill').style.width = `${Math.min(100, (magic / maxMagic) * 100)}%`;

  // Targeting tip
  const tipEl = document.getElementById('necro-targeting-tip');
  const tipLabel = document.getElementById('necro-targeting-label');
  const isAimingNecro = Boolean(state.activeTargeting?.abilityId?.startsWith('necro-'));
  tipEl.classList.toggle('hidden', !isAimingNecro);
  if (isAimingNecro) {
    const id = state.activeTargeting.abilityId;
    if (id === 'necro-summon') tipLabel.textContent = 'Elige una casilla verde (2×1) para invocar';
    else if (id === 'necro-revive') tipLabel.textContent = 'Elige una casilla verde (2×1) para revivir';
    else if (id === 'necro-dark-sphere') tipLabel.textContent = 'Apuntando Dark Sphere: elige línea con objetivo';
    else if (id === 'necro-launch-pick') tipLabel.textContent = 'Launch (Paso 1): elige un Zombi naranja (2×1)';
    else if (id === 'necro-launch-aim') tipLabel.textContent = 'Launch (Paso 2): elige dirección de impacto 3×3';
  }

  // Block 2: 5 Skills (3 + 2)
  const postOpts = state.engine.getValidNecromancerPostMoveOptions(coords.r, coords.c, state.engine.board, necro.color);
  const canDirect = isMyTurn && !isPostMove && !isMindControl && !state.engine.pendingPostCapture;
  const summonSquares = state.engine.getLegalNecromancerSummonSquares(coords.r, coords.c, necro.color);
  const adjZombies = state.engine.getNecromancerAdjacentZombies(coords.r, coords.c, necro.color);
  const hasSphereRay = ChessEngine.getAllDarkSphereRays(coords.r, coords.c, state.engine.board).some((ray) =>
    state.engine._doesDarkSphereResolveCheck(coords.r, coords.c, ray, necro.color)
  );

  const btnExtra = document.getElementById('btn-necro-extramove');
  const btnSphere = document.getElementById('btn-necro-dark-sphere');
  const btnLaunch = document.getElementById('btn-necro-launch');
  const btnRevive = document.getElementById('btn-necro-revive');
  const btnShield = document.getElementById('btn-necro-shield');

  btnExtra.disabled = !(isPostMove && isMyTurn && postOpts.canExtramove);
  btnExtra.classList.toggle('is-highlighted', isPostMove && postOpts.canExtramove);

  btnSphere.disabled = !(canDirect && magic >= NECROMANCER_ABILITIES.darkSphere.cost && hasSphereRay);
  btnSphere.classList.toggle('is-aiming', state.activeTargeting?.abilityId === 'necro-dark-sphere');

  btnLaunch.disabled = !(
    isMyTurn &&
    !isMindControl &&
    magic >= NECROMANCER_ABILITIES.launch.cost &&
    adjZombies.length > 0
  );
  btnLaunch.classList.toggle(
    'is-aiming',
    state.activeTargeting?.abilityId === 'necro-launch-pick' ||
      state.activeTargeting?.abilityId === 'necro-launch-aim'
  );

  btnRevive.disabled = !(
    canDirect &&
    magic >= NECROMANCER_ABILITIES.revive.cost &&
    state.engine.fallenPieces.length > 0 &&
    summonSquares.length > 0
  );
  btnRevive.classList.toggle('is-aiming', state.activeTargeting?.abilityId === 'necro-revive');

  btnShield.disabled = !(
    canDirect &&
    state.engine.specialPiecesHaveShield &&
    hp < 1 &&
    magic >= NECROMANCER_ABILITIES.magicShield.cost &&
    !state.engine.isKingInCheck(necro.color)
  );

  const postBar = document.getElementById('necro-post-move-bar');
  postBar.classList.toggle('hidden', !isPostMove);

  // Block 3: Soul Vault horizontal tray
  const tray = document.getElementById('necro-soul-vault-tray');
  const vault = state.engine.soulVault?.[necro.color] || [];
  if (vault.length === 0) {
    tray.innerHTML = '<span class="necro-vault-empty">Derrota fichas enemigas para almacenar sus almas</span>';
  } else {
    tray.replaceChildren(
      ...vault.map((soul) => {
        const def = getPieceDefinition(soul.type);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `necro-vault-item ${state.pendingSoulUid === soul.uid ? 'is-selected' : ''}`;
        btn.disabled = !(canDirect && magic >= soul.cost && summonSquares.length > 0);
        btn.title = `Invocar ${def ? def.name : soul.type} como Zombi (${soul.cost} PTS)`;
        btn.appendChild(
          createPieceSvgElement({ type: soul.type, color: soul.originalColor }, state.settings.pieceStyle)
        );
        const costTag = document.createElement('span');
        costTag.className = 'necro-vault-cost';
        costTag.textContent = `${soul.cost}`;
        btn.appendChild(costTag);
        btn.addEventListener('click', () => enterNecroSummon(soul.uid));
        return btn;
      })
    );
  }
}

function enterNecroSummon(soulUid) {
  const coords = getActiveNecromancerCoords();
  if (!state.engine || !coords || state.isBotThinking) return;
  const necro = state.engine.board?.[coords.r]?.[coords.c];
  if (!necro || necro.type !== 'M') return;
  const validSquares = state.engine.getLegalNecromancerSummonSquares(coords.r, coords.c, necro.color);
  if (validSquares.length === 0) return;

  soundEngine.playClick();
  state.pendingSoulUid = soulUid;
  state.activeTargeting = { abilityId: 'necro-summon', originR: coords.r, originC: coords.c };
  gameBoardView.setTargetingMode({
    abilityId: 'necro-summon',
    originR: coords.r,
    originC: coords.c,
    validSquares,
    color: necro.color,
  });
  renderNecromancerAbilityPanel();
}

function openNecroReviveModal() {
  if (!state.engine || !necroReviveDialog) return;
  const grid = document.getElementById('necro-revive-grid');
  if (!grid) return;

  grid.replaceChildren(
    ...state.engine.fallenPieces.map((fallen) => {
      const def = getPieceDefinition(fallen.type);
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'necro-revive-card';
      card.appendChild(
        createPieceSvgElement({ type: fallen.type, color: fallen.originalColor }, state.settings.pieceStyle)
      );
      const title = document.createElement('strong');
      title.textContent = def ? def.name : fallen.type;
      const side = document.createElement('span');
      side.textContent = fallen.originalColor === 'w' ? 'Original: Blancas' : 'Original: Negras';
      card.append(title, side);
      card.addEventListener('click', () => {
        necroReviveDialog.close();
        const coords = getActiveNecromancerCoords();
        if (!coords) return;
        const necro = state.engine.board?.[coords.r]?.[coords.c];
        const validSquares = state.engine.getLegalNecromancerSummonSquares(coords.r, coords.c, necro.color);
        if (validSquares.length === 0) return;
        soundEngine.playClick();
        state.pendingFallenUid = fallen.uid;
        state.activeTargeting = { abilityId: 'necro-revive', originR: coords.r, originC: coords.c };
        gameBoardView.setTargetingMode({
          abilityId: 'necro-revive',
          originR: coords.r,
          originC: coords.c,
          validSquares,
          color: necro?.color || state.engine.turn,
        });
        renderNecromancerAbilityPanel();
      });
      return card;
    })
  );

  soundEngine.playClick();
  necroReviveDialog.showModal();
}

function enterNecromancerSkill(skillId) {
  const coords = getActiveNecromancerCoords();
  if (!state.engine || !coords || state.isBotThinking) return;
  const necro = state.engine.board?.[coords.r]?.[coords.c];
  if (!necro || necro.type !== 'M') return;

  if (skillId === 'extramove') {
    // Player simply selects any allied Zombie on the board to perform the extra move
    soundEngine.playClick();
    gameBoardView.showFloatingText(coords.r, coords.c, 'Mueve un Zombi aliado');
    return;
  }

  if (skillId === 'revive') {
    openNecroReviveModal();
    return;
  }

  if (skillId === 'magicShield') {
    const res = state.engine.castNecromancerMagicShield(coords.r, coords.c);
    if (!res || !res.ok) {
      soundEngine.playIllegal();
      return;
    }
    soundEngine.playNecroShield();
    state.selectedNecromancer = null;
    saveAutosave();
    renderGameUI();
    gameBoardView.playAbilityFx('necro-shield', res.affectedSquares);
    gameBoardView.showFloatingText(coords.r, coords.c, 'Escudo 1 HP');
    if (res.status === 'playing' && isBotsTurn(state.engine)) maybeTriggerBotTurn();
    else triggerLiveEvaluation();
    return;
  }

  if (skillId === 'darkSphere') {
    soundEngine.playClick();
    state.activeTargeting = { abilityId: 'necro-dark-sphere', originR: coords.r, originC: coords.c };
    gameBoardView.setTargetingMode({
      abilityId: 'necro-dark-sphere',
      originR: coords.r,
      originC: coords.c,
      color: necro.color,
    });
    renderNecromancerAbilityPanel();
    return;
  }

  if (skillId === 'launch') {
    const adjZombies = state.engine.getNecromancerAdjacentZombies(coords.r, coords.c, necro.color);
    if (adjZombies.length === 0) return;
    soundEngine.playClick();
    state.activeTargeting = { abilityId: 'necro-launch-pick', originR: coords.r, originC: coords.c };
    gameBoardView.setTargetingMode({
      abilityId: 'necro-launch-pick',
      originR: coords.r,
      originC: coords.c,
      validSquares: adjZombies,
      color: necro.color,
    });
    renderNecromancerAbilityPanel();
  }
}

function confirmNecromancerAbilityCast(abilityId, target) {
  const { originR, originC } = state.activeTargeting;

  if (abilityId === 'necro-launch-pick') {
    if (!target) return;
    soundEngine.playClick();
    state.pendingLaunchZombie = { r: target.r, c: target.c };
    state.activeTargeting = {
      abilityId: 'necro-launch-aim',
      originR,
      originC,
      zombieR: target.r,
      zombieC: target.c,
    };
    const necro = state.engine.board?.[originR]?.[originC];
    gameBoardView.setTargetingMode({
      abilityId: 'necro-launch-aim',
      originR,
      originC,
      zombieR: target.r,
      zombieC: target.c,
      color: necro?.color || state.engine.turn,
    });
    renderNecromancerAbilityPanel();
    return;
  }

  let res = null;
  if (abilityId === 'necro-summon') {
    res = state.engine.castNecromancerSummon(originR, originC, state.pendingSoulUid, target.r, target.c);
  } else if (abilityId === 'necro-revive') {
    res = state.engine.castNecromancerRevive(originR, originC, state.pendingFallenUid, target.r, target.c);
  } else if (abilityId === 'necro-dark-sphere') {
    res = state.engine.castNecromancerDarkSphere(originR, originC, target);
  } else if (abilityId === 'necro-launch-aim') {
    const z = state.pendingLaunchZombie;
    res = state.engine.castNecromancerLaunch(originR, originC, z.r, z.c, target);
  }

  if (!res || !res.ok) {
    soundEngine.playIllegal();
    cancelAbilityTargeting();
    return;
  }

  state.activeTargeting = null;
  state.selectedAbilityTarget = null;
  state.pendingSoulUid = null;
  state.pendingFallenUid = null;
  state.pendingLaunchZombie = null;
  if (!res.awaitingMindControl) {
    state.selectedNecromancer = null;
  }
  gameBoardView.clearSelection();
  gameBoardView.clearHintArrow();
  gameBoardView.clearTargetingMode();

  if (abilityId === 'necro-summon' || abilityId === 'necro-revive') soundEngine.playNecroSummon();
  else if (abilityId === 'necro-dark-sphere') soundEngine.playNecroDarkSphere();
  else if (abilityId === 'necro-launch-aim') soundEngine.playNecroLaunch();

  if (res.status !== 'playing') {
    setTimeout(() => soundEngine.playGameOver(), 380);
  }

  saveAutosave();
  renderGameUI();
  gameBoardView.playAbilityFx(
    abilityId === 'necro-launch-aim' ? 'necro-launch' : abilityId,
    res.affectedSquares
  );
  playShieldBreakFeedback(res.shieldBrokenSquares);
  if (res.magicGain && res.magicGain.gained > 0) {
    gameBoardView.showFloatingText(
      res.magicGain.r,
      res.magicGain.c,
      `+${res.magicGain.gained} PTS (${res.magicGain.total}/${res.magicGain.maxCap})`
    );
  }
  if (res.awaitingMindControl) {
    const mc = state.engine.pendingMindControl;
    if (mc) gameBoardView.showFloatingText(mc.targetR, mc.targetC, '¡Control Temporal!');
    return;
  }

  if (res.status === 'playing' && isBotsTurn(state.engine)) maybeTriggerBotTurn();
  else triggerLiveEvaluation();
}

function handleNecroEndTurn() {
  if (!state.engine || !state.engine.pendingPostMove) return;
  soundEngine.playClick();
  state.activeTargeting = null;
  state.selectedNecromancer = null;
  gameBoardView.clearSelection();
  gameBoardView.clearTargetingMode();

  const res = state.engine.finishNecromancerPostMoveTurn();
  if (!res.ok) return;
  if (res.status !== 'playing') soundEngine.playGameOver();

  saveAutosave();
  renderGameUI();
  if (res.status === 'playing' && isBotsTurn(state.engine)) maybeTriggerBotTurn();
  else triggerLiveEvaluation();
}

/* ==========================================================================
   El Soberano Side Panel & Imperial Orders Controller
   ========================================================================== */

function getActiveSovereignCoords() {
  if (!state.engine) return null;
  if (state.engine.pendingSovereignPostMove) {
    return { r: state.engine.pendingSovereignPostMove.r, c: state.engine.pendingSovereignPostMove.c };
  }
  return state.selectedSovereign;
}

function renderSovereignAbilityPanel() {
  const panel = document.getElementById('sovereign-ability-panel');
  if (!panel) return;

  if (!state.engine || !state.engine.isViewingLive() || state.engine.status !== 'playing') {
    panel.classList.add('hidden');
    return;
  }

  const coords = getActiveSovereignCoords();
  if (!coords) {
    panel.classList.add('hidden');
    return;
  }

  const sov = state.engine.board?.[coords.r]?.[coords.c];
  if (!sov || sov.type !== 'V') {
    state.selectedSovereign = null;
    panel.classList.add('hidden');
    return;
  }

  panel.classList.remove('hidden');

  const isPostMove = Boolean(
    state.engine.pendingSovereignPostMove &&
      state.engine.pendingSovereignPostMove.r === coords.r &&
      state.engine.pendingSovereignPostMove.c === coords.c
  );
  const isMyTurn = !state.isBotThinking && !isBotsTurn(state.engine) && (isPostMove || sov.color === state.engine.turn);
  const hp = state.engine.getPieceShieldHp(sov);
  const pts = Number(sov.state?.authority) || 0;
  const maxPts = Number(sov.state?.maxAuthority) || 20;

  const shieldStatusEl = document.getElementById('sov-shield-status');
  const shieldFillEl = document.getElementById('sov-shield-fill');
  if (!state.engine.specialPiecesHaveShield) {
    shieldStatusEl.textContent = 'DESACTIVADO';
    shieldStatusEl.classList.add('is-broken');
    shieldFillEl.style.width = '0%';
  } else {
    shieldStatusEl.textContent = hp > 0 ? 'ACTIVO (1 HP)' : 'ROTO';
    shieldStatusEl.classList.toggle('is-broken', hp <= 0);
    shieldFillEl.style.width = hp > 0 ? '100%' : '0%';
  }

  document.getElementById('sov-auth-text').textContent = `${pts}/${maxPts} PTS`;
  document.getElementById('sov-auth-fill').style.width = `${Math.min(100, (pts / maxPts) * 100)}%`;

  const tipEl = document.getElementById('sov-targeting-tip');
  const tipLabel = document.getElementById('sov-targeting-label');
  const isAimingSov = Boolean(state.activeTargeting?.abilityId?.startsWith('sov-'));
  tipEl.classList.toggle('hidden', !isAimingSov);
  if (isAimingSov) {
    const id = state.activeTargeting.abilityId;
    if (id === 'sov-ascension') tipLabel.textContent = 'Ascensión: elige una ficha Vanilla dorada (3×3 o 2×1)';
    else if (id === 'sov-aegis') {
      tipLabel.textContent = isPostMove
        ? 'Égida Real (Post-Move): elige un aliado cian adyacente (3×3)'
        : 'Égida Real (Directo): haz clic sobre El Soberano para restaurar su Escudo';
    }
    else if (id === 'sov-glory') tipLabel.textContent = 'Gloria del Imperio (5×5): clic en el tablero o botón para lanzar';
  }

  const canDirect =
    isMyTurn &&
    !isPostMove &&
    !state.engine.pendingPostCapture &&
    !state.engine.pendingPostMove &&
    !state.engine.pendingMindControl &&
    !state.engine.isKingInCheck(sov.color);

  const ascTargets = state.engine.getSovereignAscensionTargets(coords.r, coords.c, sov.color);
  const preAegisTargets =
    canDirect && pts >= SOVEREIGN_ABILITIES.royalAegis.cost
      ? state.engine.getSovereignAegisTargets(coords.r, coords.c, sov.color, state.engine.board, 'pre_move')
      : [];
  const postOpts = state.engine.getValidSovereignPostMoveOptions(coords.r, coords.c, state.engine.board, sov.color);

  const btnAsc = document.getElementById('btn-sov-ascension');
  const btnAegis = document.getElementById('btn-sov-aegis');
  const btnAssault = document.getElementById('btn-sov-assault');
  const btnGlory = document.getElementById('btn-sov-glory');

  btnAsc.disabled = !(canDirect && pts >= SOVEREIGN_ABILITIES.ascension.cost && ascTargets.length > 0);
  btnAsc.classList.toggle('is-aiming', state.activeTargeting?.abilityId === 'sov-ascension');

  const canAegisNow = (isPostMove && isMyTurn && postOpts.canAegis) || (canDirect && preAegisTargets.length > 0);
  btnAegis.disabled = !canAegisNow;
  btnAegis.classList.toggle('is-highlighted', isPostMove && postOpts.canAegis);
  btnAegis.classList.toggle('is-aiming', state.activeTargeting?.abilityId === 'sov-aegis');

  const canAssaultInCheck =
    isMyTurn &&
    !isPostMove &&
    !state.engine.pendingPostCapture &&
    !state.engine.pendingPostMove &&
    !state.engine.pendingMindControl &&
    state.engine.isKingInCheck(sov.color) &&
    postOpts.canAssault;

  btnAssault.disabled = !((isPostMove && isMyTurn && postOpts.canAssault) || canAssaultInCheck);
  btnAssault.classList.toggle('is-highlighted', (isPostMove && postOpts.canAssault) || canAssaultInCheck);

  btnGlory.disabled = !(canDirect && pts >= SOVEREIGN_ABILITIES.gloryOfEmpire.cost);
  btnGlory.classList.toggle('is-aiming', state.activeTargeting?.abilityId === 'sov-glory');

  document.getElementById('sov-post-move-bar')?.classList.toggle('hidden', !isPostMove);
}

function enterSovereignSkill(skillId) {
  const coords = getActiveSovereignCoords();
  if (!state.engine || !coords || state.isBotThinking) return;
  const sov = state.engine.board?.[coords.r]?.[coords.c];
  if (!sov || sov.type !== 'V') return;

  if (skillId === 'assaultOrder') {
    if (!state.engine.pendingSovereignPostMove && state.engine.isKingInCheck(sov.color)) {
      if (state.engine.activateSovereignCheckAssault(coords.r, coords.c)) {
        soundEngine.playClick();
        renderGameUI();
        gameBoardView.showFloatingText(coords.r, coords.c, '¡Orden de Asalto! Mueve un aliado Exaltado');
        return;
      }
    }
    soundEngine.playClick();
    gameBoardView.showFloatingText(coords.r, coords.c, 'Mueve un aliado Exaltado (3×3 o 2×1)');
    return;
  }

  if (skillId === 'gloryOfEmpire') {
    if (state.activeTargeting?.abilityId === 'sov-glory') {
      confirmSovereignAbilityCast('sov-glory', { r: coords.r, c: coords.c });
      return;
    }
    soundEngine.playClick();
    state.activeTargeting = { abilityId: 'sov-glory', originR: coords.r, originC: coords.c };
    gameBoardView.setTargetingMode({
      abilityId: 'sov-glory',
      originR: coords.r,
      originC: coords.c,
      color: sov.color,
    });
    renderSovereignAbilityPanel();
    return;
  }

  if (skillId === 'ascension') {
    const validSquares = state.engine.getSovereignAscensionTargets(coords.r, coords.c, sov.color);
    if (validSquares.length === 0) return;
    soundEngine.playClick();
    state.activeTargeting = { abilityId: 'sov-ascension', originR: coords.r, originC: coords.c };
    gameBoardView.setTargetingMode({
      abilityId: 'sov-ascension',
      originR: coords.r,
      originC: coords.c,
      validSquares,
      color: sov.color,
    });
    renderSovereignAbilityPanel();
    return;
  }

  if (skillId === 'royalAegis') {
    const isPostMove = Boolean(
      state.engine.pendingSovereignPostMove &&
        state.engine.pendingSovereignPostMove.r === coords.r &&
        state.engine.pendingSovereignPostMove.c === coords.c
    );
    const mode = isPostMove ? 'post_move' : 'pre_move';
    const validSquares = state.engine.getSovereignAegisTargets(
      coords.r,
      coords.c,
      sov.color,
      state.engine.board,
      mode
    );
    if (validSquares.length === 0) return;
    soundEngine.playClick();
    state.activeTargeting = { abilityId: 'sov-aegis', originR: coords.r, originC: coords.c, mode };
    gameBoardView.setTargetingMode({
      abilityId: 'sov-aegis',
      originR: coords.r,
      originC: coords.c,
      validSquares,
      color: sov.color,
    });
    renderSovereignAbilityPanel();
  }
}

function confirmSovereignAbilityCast(abilityId, target) {
  const { originR, originC } = state.activeTargeting;
  let res = null;
  if (abilityId === 'sov-ascension') {
    res = state.engine.castSovereignAscension(originR, originC, target.r, target.c);
  } else if (abilityId === 'sov-aegis') {
    res = state.engine.castSovereignRoyalAegis(originR, originC, target.r, target.c);
  } else if (abilityId === 'sov-glory') {
    res = state.engine.castSovereignGloryOfEmpire(originR, originC);
  }

  if (!res || !res.ok) {
    soundEngine.playIllegal();
    cancelAbilityTargeting();
    return;
  }

  state.activeTargeting = null;
  state.selectedSovereign = null;
  gameBoardView.clearSelection();
  gameBoardView.clearHintArrow();
  gameBoardView.clearTargetingMode();

  if (abilityId === 'sov-ascension') soundEngine.playSovereignAscend();
  else if (abilityId === 'sov-aegis') soundEngine.playSovereignAegis();
  else if (abilityId === 'sov-glory') soundEngine.playSovereignGlory();

  if (res.status !== 'playing') setTimeout(() => soundEngine.playGameOver(), 380);

  saveAutosave();
  renderGameUI();
  gameBoardView.playAbilityFx(abilityId, res.affectedSquares);
  if (abilityId === 'sov-ascension') gameBoardView.showFloatingText(target.r, target.c, '¡Ascensión!');
  else if (abilityId === 'sov-aegis') gameBoardView.showFloatingText(target.r, target.c, 'Égida Real');
  else if (abilityId === 'sov-glory') gameBoardView.showFloatingText(originR, originC, '¡Gloria del Imperio!');

  if (res.status === 'playing' && isBotsTurn(state.engine)) maybeTriggerBotTurn();
  else triggerLiveEvaluation();
}

function handleSovereignEndTurn() {
  if (!state.engine || !state.engine.pendingSovereignPostMove) return;
  soundEngine.playClick();
  state.activeTargeting = null;
  state.selectedSovereign = null;
  gameBoardView.clearSelection();
  gameBoardView.clearTargetingMode();

  const res = state.engine.finishSovereignPostMoveTurn();
  if (!res.ok) return;
  if (res.status !== 'playing') soundEngine.playGameOver();

  saveAutosave();
  renderGameUI();
  if (res.status === 'playing' && isBotsTurn(state.engine)) maybeTriggerBotTurn();
  else triggerLiveEvaluation();
}

function jumpToHistory(idx) {
  if (!state.engine) return;
  soundEngine.playClick();
  gameBoardView.clearSelection();
  gameBoardView.clearHintArrow();
  state.engine.setViewIndex(idx);
  renderGameUI();
  triggerLiveEvaluation();
}

function handleUndo() {
  if (!state.engine) return;
  const opp = getOpponentById(state.engine.config.opponentId);

  state.activeTargeting = null;
  state.selectedSukuna = null;
  state.selectedGojo = null;
  gameBoardView.clearTargetingMode();

  if (state.isBotThinking) {
    state.botTurnToken++;
    state.isBotThinking = false;
    botManager.cancelPending();
  }

  let undone = state.engine.undo();
  // Against a bot, undo both the bot's reply and the player's last move
  if (undone && isBotsTurn(state.engine) && state.engine.snapshots.length > 1) {
    state.engine.undo();
  }

  if (undone) {
    soundEngine.playClick();
    state.premove = null;
    gameBoardView.setPremove(null);
    gameBoardView.clearSelection();
    gameBoardView.clearHintArrow();
    saveAutosave();
    renderGameUI();
    triggerLiveEvaluation();
  }
}

/* ==========================================================================
   Position Editor Controller
   ========================================================================== */

function openPositionEditor() {
  populateEditorSelects();
  renderEditorPalette();
  syncEditorTurnButtons();
  syncRuleCheckboxes('editor', state.editor);
  hideEditorAlert();
  showView('editor');
  editorBoardView.render(state.editor.board);
}

function populateEditorSelects() {
  const wSel = document.getElementById('editor-white-controller');
  const bSel = document.getElementById('editor-black-controller');
  const timeSel = document.getElementById('editor-time-select');

  populateControllerSelect(wSel, state.editor.whiteController);
  populateControllerSelect(bSel, state.editor.blackController);

  if (timeSel && timeSel.options.length === 0) {
    for (const tc of TIME_CONTROLS) {
      const opt = document.createElement('option');
      opt.value = tc.id;
      opt.textContent = tc.label;
      timeSel.appendChild(opt);
    }
  }
  if (timeSel) timeSel.value = state.editor.timeControlId;
}

function renderEditorPalette() {
  const sectionsContainer = document.getElementById('editor-palette-sections');
  const eraserBtn = document.getElementById('btn-editor-eraser');
  if (!sectionsContainer) return;

  const allDefs = Object.values(PIECE_REGISTRY);

  const buildBtn = (def, color) => {
    const isSelected =
      state.editor.selectedTool.mode === 'piece' &&
      state.editor.selectedTool.color === color &&
      state.editor.selectedTool.type === def.type;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `palette-piece-btn is-cat-${def.category || 'vanilla'} ${isSelected ? 'is-selected' : ''}`;
    btn.dataset.pieceType = def.type;
    btn.setAttribute('aria-label', `${def.name} (${color === 'w' ? 'Blancas' : 'Negras'})`);
    btn.appendChild(createPieceSvgElement({ type: def.type, color }, state.settings.pieceStyle));

    btn.addEventListener('pointerenter', (e) => {
      showEditorPieceTooltip(def, color, e.clientX, e.clientY);
    });
    btn.addEventListener('pointermove', (e) => {
      positionEditorPieceTooltip(e.clientX, e.clientY);
    });
    btn.addEventListener('pointerleave', () => {
      hideEditorPieceTooltip();
    });

    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      hideEditorPieceTooltip();
      soundEngine.playClick();
      state.editor.selectedTool = { mode: 'piece', color, type: def.type };
      renderEditorPalette();
      startPaletteDrag(e, color, def.type);
    });

    return btn;
  };

  const sectionNodes = PIECE_CATEGORIES.map((cat) => {
    const groupDefs = allDefs.filter((def) => (def.category || 'vanilla') === cat.id);
    if (groupDefs.length === 0) return null;

    const section = document.createElement('section');
    section.className = `editor-palette-section is-cat-${cat.id}`;

    const header = document.createElement('div');
    header.className = 'editor-palette-section-header';
    const title = document.createElement('span');
    title.className = 'editor-palette-section-title';
    title.textContent = cat.label;
    const count = document.createElement('span');
    count.className = `editor-palette-cat-pill is-cat-${cat.id}`;
    count.textContent = `${groupDefs.length} ${groupDefs.length === 1 ? 'ficha' : 'fichas'}`;
    header.append(title, count);

    const buildColorRow = (color, symbol, labelText) => {
      const rowWrap = document.createElement('div');
      rowWrap.className = 'editor-palette-color-row';

      const sideTag = document.createElement('span');
      sideTag.className = `editor-palette-side-tag is-${color}`;
      sideTag.textContent = symbol;
      sideTag.setAttribute('aria-label', labelText);

      const grid = document.createElement('div');
      grid.className = `editor-palette-grid is-cat-${cat.id}`;
      grid.replaceChildren(...groupDefs.map((def) => buildBtn(def, color)));

      rowWrap.append(sideTag, grid);
      return rowWrap;
    };

    section.append(
      header,
      buildColorRow('w', '♔', 'Blancas'),
      buildColorRow('b', '♚', 'Negras')
    );
    return section;
  }).filter(Boolean);

  sectionsContainer.replaceChildren(...sectionNodes);

  if (eraserBtn) {
    eraserBtn.classList.toggle('is-selected', state.editor.selectedTool.mode === 'eraser');
  }
}

function getCategoryMeta(catId) {
  return PIECE_CATEGORIES.find((c) => c.id === catId) || PIECE_CATEGORIES[0];
}

function showEditorPieceTooltip(def, color, clientX, clientY) {
  const tooltip = document.getElementById('editor-piece-tooltip');
  if (!tooltip || !def) return;

  const cat = getCategoryMeta(def.category || 'vanilla');
  const capturePts = getCapturePoints(def.type);
  const tacticalPts = Number((getAiValue(def.type) / 100).toFixed(1));

  let valueText = '';
  if (def.isRoyal) {
    valueText = 'Valor: Rey (Invaluable)';
  } else {
    const ptsLabel = `+${capturePts} ${capturePts === 1 ? 'pt' : 'pts'}`;
    const hasDistinctTactical =
      def.category === 'variant' || def.category === 'super'
        ? Math.abs(tacticalPts - capturePts) > 0.05
        : false;
    valueText = hasDistinctTactical
      ? `Valor de captura: ${ptsLabel} · Peso táctico: ${tacticalPts}`
      : `Valor de captura: ${ptsLabel}`;
  }

  tooltip.replaceChildren();

  // Header: SVG icon + Name + Category badge
  const header = document.createElement('div');
  header.className = 'pht-header';

  const iconWrap = document.createElement('div');
  iconWrap.className = 'pht-icon';
  iconWrap.appendChild(createPieceSvgElement({ type: def.type, color }, state.settings.pieceStyle));

  const titleCol = document.createElement('div');
  titleCol.className = 'pht-title-col';

  const nameRow = document.createElement('div');
  nameRow.className = 'pht-name-row';
  const nameEl = document.createElement('strong');
  nameEl.className = 'pht-name';
  nameEl.textContent = def.name;
  const badgeEl = document.createElement('span');
  badgeEl.className = `pht-cat-badge is-cat-${cat.id}`;
  badgeEl.textContent = cat.badge;
  nameRow.append(nameEl, badgeEl);

  const valueEl = document.createElement('div');
  valueEl.className = 'pht-value';
  valueEl.textContent = valueText;

  titleCol.append(nameRow, valueEl);
  header.append(iconWrap, titleCol);
  tooltip.appendChild(header);

  // Movement summary
  const moveEl = document.createElement('div');
  moveEl.className = 'pht-movement';
  moveEl.textContent = def.movementSummary || '';
  tooltip.appendChild(moveEl);

  // Additional mandatory block for Super Pieces
  if (def.category === 'super') {
    const superBox = document.createElement('div');
    superBox.className = 'pht-super-box';

    const shieldsRuleOn = state.editor.specialPiecesHaveShield !== false;
    const hasShieldCap = pieceHasShieldCapability(def);
    const shieldRow = document.createElement('div');
    shieldRow.className = 'pht-shield-row';
    const shieldLabel = document.createElement('span');
    shieldLabel.textContent = 'Escudo inicial:';
    const shieldStatus = document.createElement('span');
    shieldStatus.className = `pht-shield-pill ${hasShieldCap && shieldsRuleOn ? 'is-on' : 'is-off'}`;
    shieldStatus.textContent = !hasShieldCap
      ? 'Sin escudo'
      : shieldsRuleOn
        ? 'Activo (según reglas)'
        : 'Desactivado (según reglas)';
    shieldRow.append(shieldLabel, shieldStatus);
    superBox.appendChild(shieldRow);

    if (Array.isArray(def.abilities) && def.abilities.length > 0) {
      const abTitle = document.createElement('div');
      abTitle.className = 'pht-abilities-title';
      abTitle.textContent = `Habilidades activas (${def.resourceLabel || 'PTS'})`;
      superBox.appendChild(abTitle);

      const abList = document.createElement('ul');
      abList.className = 'pht-abilities-list';
      for (const ab of def.abilities) {
        const li = document.createElement('li');
        const head = document.createElement('div');
        head.className = 'pht-ab-head';
        const abName = document.createElement('strong');
        abName.textContent = ab.name;
        const abCost = document.createElement('span');
        abCost.className = 'pht-ab-cost';
        abCost.textContent = `[${ab.cost} ${ab.unit || def.resourceLabel || 'PTS'}]`;
        head.append(abName, abCost);

        const abDesc = document.createElement('span');
        abDesc.className = 'pht-ab-desc';
        abDesc.textContent = ab.summary || '';
        li.append(head, abDesc);
        abList.appendChild(li);
      }
      superBox.appendChild(abList);
    }

    tooltip.appendChild(superBox);
  }

  tooltip.classList.remove('hidden');
  tooltip.setAttribute('aria-hidden', 'false');
  positionEditorPieceTooltip(clientX, clientY);
}

function positionEditorPieceTooltip(clientX, clientY) {
  const tooltip = document.getElementById('editor-piece-tooltip');
  if (!tooltip || tooltip.classList.contains('hidden')) return;

  const margin = 10;
  const offset = 16;
  const rect = tooltip.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  let left = clientX + offset;
  let top = clientY + offset;

  if (left + rect.width + margin > vw) {
    left = clientX - rect.width - offset;
  }
  if (top + rect.height + margin > vh) {
    top = clientY - rect.height - offset;
  }

  left = Math.max(margin, Math.min(vw - rect.width - margin, left));
  top = Math.max(margin, Math.min(vh - rect.height - margin, top));

  tooltip.style.left = `${Math.round(left)}px`;
  tooltip.style.top = `${Math.round(top)}px`;
}

function hideEditorPieceTooltip() {
  const tooltip = document.getElementById('editor-piece-tooltip');
  if (!tooltip) return;
  tooltip.classList.add('hidden');
  tooltip.setAttribute('aria-hidden', 'true');
}

function startPaletteDrag(e, color, type) {
  const startX = e.clientX;
  const startY = e.clientY;
  let dragging = false;
  let ghost = null;

  const onMove = (ev) => {
    const dist = Math.hypot(ev.clientX - startX, ev.clientY - startY);
    if (!dragging && dist > 5) {
      dragging = true;
      ghost = document.createElement('div');
      ghost.className = 'drag-piece-ghost';
      ghost.style.width = '58px';
      ghost.style.height = '58px';
      ghost.appendChild(createPieceSvgElement({ type, color }, state.settings.pieceStyle));
      document.body.appendChild(ghost);
    }
    if (dragging && ghost) {
      ghost.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px) translate(-50%, -50%)`;
    }
  };

  const onUp = (ev) => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    if (ghost) ghost.remove();
    if (!dragging) return;

    const sq = editorBoardView.getSquareFromClientPoint(ev.clientX, ev.clientY);
    if (sq) {
      state.editor.board[sq.r][sq.c] = createPieceInstance(type, color);
      soundEngine.playMove();
      hideEditorAlert();
      editorBoardView.render(state.editor.board);
    }
  };

  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

function applyEditorToolAt(r, c) {
  const tool = state.editor.selectedTool;
  if (tool.mode === 'eraser') {
    state.editor.board[r][c] = null;
    soundEngine.playClick();
  } else {
    state.editor.board[r][c] = createPieceInstance(tool.type, tool.color);
    soundEngine.playMove();
  }
  hideEditorAlert();
  editorBoardView.render(state.editor.board);
}

function syncEditorTurnButtons() {
  document
    .getElementById('btn-editor-turn-w')
    ?.classList.toggle('is-selected', state.editor.turn === 'w');
  document
    .getElementById('btn-editor-turn-b')
    ?.classList.toggle('is-selected', state.editor.turn === 'b');
}

function showEditorAlert(msg) {
  const el = document.getElementById('editor-validation-msg');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
}

function hideEditorAlert() {
  const el = document.getElementById('editor-validation-msg');
  if (!el) return;
  el.textContent = '';
  el.classList.add('hidden');
}

function launchFromEditor() {
  const validation = ChessEngine.validateCustomPosition(state.editor.board, state.editor.turn);
  if (!validation.valid) {
    soundEngine.playIllegal();
    showEditorAlert(validation.error);
    return;
  }

  hideEditorAlert();
  const castling = {
    wK: document.getElementById('chk-castle-wk')?.checked ?? false,
    wQ: document.getElementById('chk-castle-wq')?.checked ?? false,
    bK: document.getElementById('chk-castle-bk')?.checked ?? false,
    bQ: document.getElementById('chk-castle-bq')?.checked ?? false,
  };

  const wCtrl = document.getElementById('editor-white-controller')?.value || state.editor.whiteController || 'human';
  const bCtrl = document.getElementById('editor-black-controller')?.value || state.editor.blackController || 'human';
  state.editor.whiteController = wCtrl;
  state.editor.blackController = bCtrl;

  const engine = new ChessEngine({
    mode: 'classic',
    fromEditor: true,
    whiteController: wCtrl,
    blackController: bCtrl,
    opponentId: isControllerBot(bCtrl) ? bCtrl : isControllerBot(wCtrl) ? wCtrl : 'local-2p',
    timeControlId: state.editor.timeControlId,
    shieldBypassOnLastResort: state.editor.shieldBypassOnLastResort !== false,
    specialPiecesHaveShield: state.editor.specialPiecesHaveShield !== false,
    alliedCapturesGrantPoints: state.editor.alliedCapturesGrantPoints !== false,
  });
  engine.loadCustomPosition({
    board: state.editor.board,
    turn: state.editor.turn,
    castling,
  });

  soundEngine.playClick();
  startGameWithEngine(engine);
}

/* ==========================================================================
   Modo Fiesta & Partida Presets Controller
   ========================================================================== */

function openPartyHub() {
  showView('partyHub');
}

function openPartyPresets() {
  renderPartyPresetsUI();
  showView('partyPresets');
}

function renderPresetRosterPreview(container, preset, color) {
  if (!container || !preset) return;
  container.replaceChildren(
    ...preset.summary.map((item) => {
      const def = getPieceDefinition(item.type);
      const chip = document.createElement('span');
      chip.className = 'presets-roster-chip';
      chip.appendChild(createPieceSvgElement({ type: item.type, color }, state.settings.pieceStyle));
      const text = document.createElement('span');
      const noteText = item.note ? ` (${item.note})` : '';
      text.textContent = `${item.count}× ${def ? def.name : item.type}${noteText}`;
      chip.appendChild(text);
      return chip;
    })
  );
}

function renderPartyPresetsUI() {
  const draft = state.partyPresets;
  const wPreset = getTeamPresetById(draft.whitePreset);
  const bPreset = getTeamPresetById(draft.blackPreset);

  const wNameEl = document.getElementById('presets-white-name');
  const bNameEl = document.getElementById('presets-black-name');
  if (wNameEl) wNameEl.textContent = wPreset.name;
  if (bNameEl) bNameEl.textContent = bPreset.name;

  const buildPresetGrid = (containerId, sideKey) => {
    const grid = document.getElementById(containerId);
    if (!grid) return;
    grid.replaceChildren(
      ...TEAM_PRESET_LIST.map((preset) => {
        const isSel = draft[sideKey] === preset.id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `choice-chip ${isSel ? 'is-selected' : ''}`;
        btn.innerHTML = `<strong>${preset.name}</strong><span>${preset.description}</span>`;
        btn.addEventListener('click', () => {
          soundEngine.playClick();
          draft[sideKey] = preset.id;
          renderPartyPresetsUI();
        });
        return btn;
      })
    );
  };

  buildPresetGrid('presets-white-grid', 'whitePreset');
  buildPresetGrid('presets-black-grid', 'blackPreset');
  renderPresetRosterPreview(document.getElementById('presets-white-preview'), wPreset, 'w');
  renderPresetRosterPreview(document.getElementById('presets-black-preview'), bPreset, 'b');

  // Rival mode & Bot options
  populateControllerSelect(document.getElementById('presets-white-controller'), draft.whiteController);
  populateControllerSelect(document.getElementById('presets-black-controller'), draft.blackController);

  // Time controls (+ Personalizado)
  const timeGrid = document.getElementById('presets-time-grid');
  if (timeGrid) {
    const options = [
      ...TIME_CONTROLS,
      { id: 'custom', label: 'Personalizado', baseSeconds: -1, incrementSeconds: 0 },
    ];
    timeGrid.replaceChildren(
      ...options.map((tc) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `choice-chip ${draft.timeControlId === tc.id ? 'is-selected' : ''}`;
        const sub =
          tc.id === 'custom'
            ? `${draft.customMinutes}+${draft.customIncrement}`
            : tc.baseSeconds === 0
              ? 'Libre'
              : `${tc.baseSeconds / 60} min`;
        btn.innerHTML = `<strong>${tc.label}</strong><span>${sub}</span>`;
        btn.addEventListener('click', () => {
          soundEngine.playClick();
          draft.timeControlId = tc.id;
          renderPartyPresetsUI();
        });
        return btn;
      })
    );
  }

  const customRow = document.getElementById('presets-custom-time-row');
  if (customRow) {
    customRow.classList.toggle('hidden', draft.timeControlId !== 'custom');
  }
  const minInput = document.getElementById('input-presets-custom-min');
  const incInput = document.getElementById('input-presets-custom-inc');
  if (minInput && document.activeElement !== minInput) minInput.value = String(draft.customMinutes);
  if (incInput && document.activeElement !== incInput) incInput.value = String(draft.customIncrement);

  // Special rules checkboxes & starting energy
  syncRuleCheckboxes('presets', draft);

  document.querySelectorAll('#presets-energy-grid [data-energy]').forEach((btn) => {
    btn.classList.toggle('is-selected', Number(btn.dataset.energy) === draft.startingEnergy);
  });

  const promoEl = document.getElementById('presets-promo-indicator');
  if (promoEl) {
    const presetHasVariant = (preset) =>
      [...(preset.backRank || []), ...(preset.frontRank || [])].some((slot) => {
        const t = slot && typeof slot === 'object' ? slot.type : slot;
        return Boolean(t && PIECE_REGISTRY[t]?.category === 'variant');
      });
    const hasVariants = presetHasVariant(wPreset) || presetHasVariant(bPreset);
    promoEl.textContent = hasVariants
      ? 'Coronación: 8 piezas (Clásicas + Variantes)'
      : 'Coronación: 4 piezas (Clásicas)';
  }
}

function launchPartyPresetsMatch() {
  const draft = state.partyPresets;
  const wCtrl = document.getElementById('presets-white-controller')?.value || draft.whiteController || 'human';
  const bCtrl = document.getElementById('presets-black-controller')?.value || draft.blackController || 'human';
  draft.whiteController = wCtrl;
  draft.blackController = bCtrl;
  const opponentId = isControllerBot(bCtrl) ? bCtrl : isControllerBot(wCtrl) ? wCtrl : 'local-2p';

  const customTime =
    draft.timeControlId === 'custom'
      ? {
          minutes: Math.max(0, Math.min(180, Number(draft.customMinutes) || 0)),
          incrementSeconds: Math.max(0, Math.min(120, Number(draft.customIncrement) || 0)),
        }
      : null;

  const engine = new ChessEngine({
    mode: 'party_presets',
    whitePreset: draft.whitePreset,
    blackPreset: draft.blackPreset,
    whiteController: wCtrl,
    blackController: bCtrl,
    opponentId,
    timeControlId: draft.timeControlId,
    customTime,
    startingEnergy: draft.startingEnergy,
    specialPiecesHaveShield: draft.specialPiecesHaveShield !== false,
    shieldBypassOnLastResort: draft.shieldBypassOnLastResort !== false,
    alliedCapturesGrantPoints: draft.alliedCapturesGrantPoints !== false,
  });

  soundEngine.playClick();
  startGameWithEngine(engine);
}

/* ==========================================================================
   Modo Anomalía (SCP Third-Entity Party Submode)
   ========================================================================== */

function openPartyAnomaly() {
  renderPartyAnomalyUI();
  showView('partyAnomaly');
}

function renderPartyAnomalyUI() {
  const draft = state.partyAnomaly;
  const grid = document.getElementById('anomaly-scenarios-grid');
  if (grid) {
    grid.replaceChildren(
      ...ANOMALY_SCENARIOS.map((sc) => {
        const isSel = draft.scenarioId === sc.id;
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `anomaly-scenario-card ${isSel ? 'is-selected' : ''}`;
        card.style.setProperty('--anom-accent', sc.accentColor || '#ef4444');

        const top = document.createElement('div');
        top.className = 'anomaly-scenario-top';

        const preview = document.createElement('div');
        preview.className = 'anomaly-scenario-preview';
        preview.appendChild(createAnomalySvgElement(sc.id));

        const meta = document.createElement('div');
        meta.className = 'anomaly-scenario-meta';
        meta.innerHTML = `<span class="anomaly-scenario-code">${sc.scpCode}</span><strong class="anomaly-scenario-name">${sc.name}</strong><span class="anomaly-scenario-sub">${sc.subtitle}</span>`;

        top.appendChild(preview);
        top.appendChild(meta);

        const summary = document.createElement('p');
        summary.className = 'anomaly-scenario-summary';
        summary.textContent = sc.summary;

        card.appendChild(top);
        card.appendChild(summary);
        card.addEventListener('click', () => {
          soundEngine.playClick();
          draft.scenarioId = sc.id;
          renderPartyAnomalyUI();
        });
        return card;
      })
    );
  }

  populateControllerSelect(document.getElementById('anomaly-white-controller'), draft.whiteController);
  populateControllerSelect(document.getElementById('anomaly-black-controller'), draft.blackController);

  const freqGrid = document.getElementById('anomaly-frequency-grid');
  if (freqGrid) {
    const freqOptions = [
      { id: 1, title: 'Cada movimiento', desc: '1 turno (tras Blancas y tras Negras)' },
      { id: 2, title: 'Cada 2 movimientos', desc: 'Ronda completa (ambos bandos mueven)' },
    ];
    freqGrid.replaceChildren(
      ...freqOptions.map((opt) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `choice-chip ${draft.frequency === opt.id ? 'is-selected' : ''}`;
        btn.innerHTML = `<strong>${opt.title}</strong><span>${opt.desc}</span>`;
        btn.addEventListener('click', () => {
          soundEngine.playClick();
          draft.frequency = opt.id;
          renderPartyAnomalyUI();
        });
        return btn;
      })
    );
  }

  const timeGrid = document.getElementById('anomaly-time-grid');
  if (timeGrid) {
    timeGrid.replaceChildren(
      ...TIME_CONTROLS.map((tc) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `choice-chip ${draft.timeControlId === tc.id ? 'is-selected' : ''}`;
        btn.innerHTML = `<strong>${tc.shortLabel}</strong><span>${tc.label}</span>`;
        btn.addEventListener('click', () => {
          soundEngine.playClick();
          draft.timeControlId = tc.id;
          renderPartyAnomalyUI();
        });
        return btn;
      })
    );
  }
}

function launchPartyAnomalyMatch() {
  const draft = state.partyAnomaly;
  const wCtrl = document.getElementById('anomaly-white-controller')?.value || draft.whiteController || 'human';
  const bCtrl = document.getElementById('anomaly-black-controller')?.value || draft.blackController || 'human';
  draft.whiteController = wCtrl;
  draft.blackController = bCtrl;
  const opponentId = isControllerBot(bCtrl) ? bCtrl : isControllerBot(wCtrl) ? wCtrl : 'local-2p';

  const engine = new ChessEngine({
    mode: 'party_anomaly',
    anomalyType: draft.scenarioId || 'anomaly_weight',
    anomalyFrequency: draft.frequency === 2 ? 2 : 1,
    whiteController: wCtrl,
    blackController: bCtrl,
    opponentId,
    timeControlId: draft.timeControlId || '10+0',
  });

  soundEngine.playClick();
  startGameWithEngine(engine);
}

function waitMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function playAnomalySequence(result, seqToken) {
  const ev = result.anomalyEvent;
  const isStale = () => seqToken !== state.anomalySeqToken || !state.engine || state.currentView !== 'game';

  const renderTempBoard = (boardMatrix, animateMove = null) => {
    if (isStale() || !boardMatrix) return;
    gameBoardView.render(boardMatrix, {
      lastMove: result.move,
      checkKingPos: null,
      suppressedShields: new Set(),
      tileEffects: state.engine.tileEffects,
      zoneEffects: state.engine.zoneEffects,
      anomalyState: state.engine.anomalyState || null,
      animateMove,
    });
  };

  try {
    // Show player's chess move landing first before the anomaly begins its 2x fluid choreography
    renderTempBoard(ev.preBoard, result.move);
    await waitMs(ANOMALY_ANIM_CONFIG.scaled(ANOMALY_ANIM_CONFIG.preMoveLeadMs));
    if (isStale()) return;

    if (ev.type === 'anomaly_sight') {
      // Monstruo Tímido (2x slower): sight line (900ms) -> shriek shake (1300ms) -> dash (640ms) -> pause (800ms)
      const detectMs = ANOMALY_ANIM_CONFIG.scaled(ANOMALY_ANIM_CONFIG.sight.detectMs);
      const shriekMs = ANOMALY_ANIM_CONFIG.scaled(ANOMALY_ANIM_CONFIG.sight.shriekMs);
      const dashMs = ANOMALY_ANIM_CONFIG.scaled(ANOMALY_ANIM_CONFIG.sight.dashMs);
      const chainPauseMs = ANOMALY_ANIM_CONFIG.scaled(ANOMALY_ANIM_CONFIG.sight.chainPauseMs);

      for (let i = 0; i < ev.steps.length; i++) {
        if (isStale()) return;
        const step = ev.steps[i];

        // Phase 1: Proportional 800x800 red sightline from observer to Monstruo Tímido (900ms)
        gameBoardView.drawAnomalySightLine(step.toR, step.toC, step.fromR, step.fromC, detectMs);
        await waitMs(detectMs);
        if (isStale()) return;

        // Phase 2: Violent shriek shake + distorted scream (1300ms)
        soundEngine.playAnomalyShriek(shriekMs / 1000);
        gameBoardView.playAnomalyShriekOnSquare(step.fromR, step.fromC, shriekMs);
        await waitMs(shriekMs);
        if (isStale()) return;

        // Phase 3: Fluid ambush glide (640ms) + devour flash
        renderTempBoard(step.boardAfterStep || state.engine.board);
        gameBoardView.animateAnomalyStep(step.fromR, step.fromC, step.toR, step.toC, dashMs, 'dash');
        soundEngine.playAnomalyKill();
        gameBoardView.playAnomalyBoardShake(true);
        gameBoardView.playAbilityFx('anomaly-dark', [{ r: step.toR, c: step.toC }], Math.round(dashMs * 1.1));
        gameBoardView.showFloatingText(
          step.toR,
          step.toC,
          step.kill?.isKing ? '¡Rey devorado!' : '¡Devorada!'
        );
        await waitMs(dashMs);
        if (isStale()) return;

        // Phase 4: Pause (800ms) on captured square before evaluating/executing next chain jump
        await waitMs(chainPauseMs);
      }
    } else if (ev.type === 'anomaly_weight') {
      // Sabueso Carmesí (2x slower): crimson radar pulse + growl (600ms) -> heavy stride (520ms) + bite (450ms)
      const radarMs = ANOMALY_ANIM_CONFIG.scaled(ANOMALY_ANIM_CONFIG.weight.radarMs);
      const strideMs = ANOMALY_ANIM_CONFIG.scaled(ANOMALY_ANIM_CONFIG.weight.strideMs);
      const bitePauseMs = ANOMALY_ANIM_CONFIG.scaled(ANOMALY_ANIM_CONFIG.weight.bitePauseMs);

      if (ev.target) {
        soundEngine.playAnomalyGrowl();
        gameBoardView.playAbilityFx('anomaly-radar', [{ r: ev.target.r, c: ev.target.c }], radarMs);
        await waitMs(radarMs);
        if (isStale()) return;
      }

      const step = ev.steps[0];
      if (step) {
        renderTempBoard(step.boardAfterStep || state.engine.board);
        gameBoardView.animateAnomalyStep(step.fromR, step.fromC, step.toR, step.toC, strideMs, 'stride');
        await waitMs(strideMs);
        if (isStale()) return;

        if (step.kill) {
          soundEngine.playAnomalyBite();
          gameBoardView.playAnomalyBoardShake(true);
          gameBoardView.playAbilityFx('anomaly-bite', [{ r: step.toR, c: step.toC }], bitePauseMs);
          gameBoardView.showFloatingText(
            step.toR,
            step.toC,
            step.kill.isKing ? '¡Rey devorado!' : '¡Devorada!'
          );
          await waitMs(bitePauseMs);
        }
      }
    } else if (ev.type === 'anomaly_fracture') {
      // Heraldo de la Fisura (2x slower): vertebrae clicks + float (600ms) -> 3x3 seismic wave (700ms) + settle (450ms)
      const floatMs = ANOMALY_ANIM_CONFIG.scaled(ANOMALY_ANIM_CONFIG.fracture.floatMs);
      const waveMs = ANOMALY_ANIM_CONFIG.scaled(ANOMALY_ANIM_CONFIG.fracture.waveMs);
      const settleMs = ANOMALY_ANIM_CONFIG.scaled(ANOMALY_ANIM_CONFIG.fracture.settleMs);

      const step = ev.steps[0];
      if (step) {
        renderTempBoard(ev.boardAfterMove || state.engine.board);
        soundEngine.playAnomalyWhisper();
        gameBoardView.animateAnomalyStep(step.fromR, step.fromC, step.toR, step.toC, floatMs, 'float');
        await waitMs(floatMs);
        if (isStale()) return;
      }

      // Seismic fracture pulse over 3x3 ring (700ms) + crack/shatter settle (450ms)
      renderTempBoard(state.engine.board);
      soundEngine.playAnomalyCrack();
      gameBoardView.playAnomalyBoardShake((ev.kills?.length || 0) > 0);
      if (ev.auraSquares?.length > 0) {
        gameBoardView.playAbilityFx('anomaly-wave', ev.auraSquares, waveMs);
      }
      for (const f of ev.fractured || []) {
        gameBoardView.showFloatingText(f.r, f.c, 'Fisura 1/2');
      }
      if (ev.kills?.length > 0) {
        gameBoardView.playAbilityFx(
          'anomaly-shatter',
          ev.kills.map((k) => ({ r: k.r, c: k.c })),
          waveMs
        );
        for (const k of ev.kills) {
          gameBoardView.showFloatingText(k.r, k.c, k.isKing ? '¡Rey quebrado!' : '¡Quebrada!');
        }
      }
      await waitMs(waveMs);
      if (isStale()) return;
      await waitMs(settleMs);
    }
  } finally {
    if (seqToken !== state.anomalySeqToken) return;
    state.isAnomalyAnimating = false;
    renderGameUI();

    if (!state.engine) return;
    if (state.engine.status !== 'playing') {
      soundEngine.playGameOver();
      triggerLiveEvaluation();
      return;
    }

    if (isBotsTurn(state.engine)) {
      maybeTriggerBotTurn();
      return;
    }

    if (state.premove && state.engine.status === 'playing') {
      const pm = state.premove;
      state.premove = null;
      gameBoardView.setPremove(null);
      const legal = state.engine.getLegalMovesForSquare(pm.fromR, pm.fromC);
      const match = legal.find((m) => m.toR === pm.toR && m.toC === pm.toC);
      if (match) {
        handlePlayerMove(pm.fromR, pm.fromC, pm.toR, pm.toC, match.promotion || null);
      }
    }
  }
}

/* ==========================================================================
   FEN & PGN Dialog
   ========================================================================== */

function openFenPgnDialog() {
  if (!state.engine) return;
  const opp = getOpponentById(state.engine.config.opponentId);
  const snap = state.engine.getViewedSnapshot();

  document.getElementById('input-fen').value = state.engine.toFen(
    snap.board,
    snap.turn,
    snap.castling,
    snap.enPassant
  );
  document.getElementById('textarea-pgn').value = state.engine.toPgn({
    white: opp.isBot ? 'Jugador' : 'Jugador 1',
    black: opp.isBot ? opp.name : 'Jugador 2',
  });
  setFenFeedback('', false);
  fenPgnDialog.showModal();
}

function setFenFeedback(msg, isError = false) {
  const el = document.getElementById('fen-pgn-feedback');
  el.textContent = msg;
  el.classList.toggle('is-error', isError);
}

/* ==========================================================================
   Event Wiring & Keyboard Shortcuts
   ========================================================================== */

function enableDialogBackdropClose(dialogEl) {
  dialogEl.addEventListener('click', (event) => {
    if (event.target === dialogEl) {
      dialogEl.close();
    }
  });
}

function initKeyboardShortcuts() {
  window.addEventListener('keydown', (e) => {
    if (state.currentView !== 'game' || !state.engine) return;
    if (setupDialog.open || settingsDialog.open || fenPgnDialog.open) return;
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    if (e.key === 'Escape' && state.activeTargeting) {
      e.preventDefault();
      cancelAbilityTargeting();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      handleUndo();
      return;
    }

    if (e.key.toLowerCase() === 'f') {
      e.preventDefault();
      soundEngine.playClick();
      gameBoardView.toggleFlip();
      renderClocksAndStrips();
      return;
    }

    if (e.key.toLowerCase() === 'h') {
      e.preventDefault();
      handleHint();
      return;
    }

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      jumpToHistory(state.engine.viewIndex - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      jumpToHistory(state.engine.viewIndex + 1);
    } else if (e.key === 'Home' || e.key === 'ArrowUp') {
      e.preventDefault();
      jumpToHistory(0);
    } else if (e.key === 'End' || e.key === 'ArrowDown') {
      e.preventDefault();
      jumpToHistory(state.engine.snapshots.length - 1);
    }
  });
}

/* ==========================================================================
   Touch UX: 2-Step Ability Confirmation Bar & 400ms Long-Press Tooltips
   ========================================================================== */

function isCoarsePointerDevice() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  );
}

function getAbilityConfirmLabel(abilityId) {
  const map = {
    dismantle: `DISMANTLE · ${SUKUNA_ABILITIES.dismantle.cost} DEDOS`,
    fuga: `FUGA · ${SUKUNA_ABILITIES.fuga.cost} DEDOS`,
    shrine: `MALEVOLENT SHRINE · ${SUKUNA_ABILITIES.shrine.cost} DEDOS`,
    'gojo-red': `ROJO · ${GOJO_ABILITIES.red.cost} PTS`,
    'gojo-blue': `AZUL · ${GOJO_ABILITIES.blue.cost} PTS`,
    'gojo-purple': `PURPLE · ${GOJO_ABILITIES.purple.cost} PTS`,
    'necro-summon': `INVOCAR ZOMBI`,
    'necro-revive': `REVIVE · ${NECROMANCER_ABILITIES.revive?.cost ?? 10} PTS`,
    'necro-dark-sphere': `DARK SPHERE · ${NECROMANCER_ABILITIES.darkSphere?.cost ?? 5} PTS`,
    'necro-launch-pick': `LAUNCH · ELEGIR ZOMBI`,
    'necro-launch-aim': `LAUNCH · ${NECROMANCER_ABILITIES.launch?.cost ?? 10} PTS`,
    'sov-ascension': `ASCENSIÓN · ${SOVEREIGN_ABILITIES.ascension?.cost ?? 5} PTS`,
    'sov-aegis': `ÉGIDA REAL · ${SOVEREIGN_ABILITIES.royalAegis?.cost ?? 8} PTS`,
    'sov-glory': `GLORIA IMPERIAL · ${SOVEREIGN_ABILITIES.gloryOfEmpire?.cost ?? 20} PTS`,
  };
  return map[abilityId] || 'CONFIRMAR HABILIDAD';
}

function updateTouchConfirmBar(preview) {
  const bar = document.getElementById('touch-confirm-bar');
  const labelEl = document.getElementById('touch-confirm-label');
  const castBtn = document.getElementById('btn-touch-confirm-cast');
  if (!bar || !labelEl || !castBtn) return;

  const isTouch = Boolean(preview?.isTouch || isCoarsePointerDevice());
  if (!isTouch || !preview || !preview.valid || !preview.target) {
    state.selectedAbilityTarget = null;
    bar.classList.add('hidden');
    return;
  }

  state.selectedAbilityTarget = {
    abilityId: preview.abilityId,
    target: preview.target,
  };
  labelEl.textContent = getAbilityConfirmLabel(preview.abilityId);
  castBtn.textContent = preview.abilityId === 'necro-launch-pick' ? '✓ Elegir' : '✓ Lanzar';
  bar.classList.remove('hidden');
}

function openTouchTooltip(title, lines = []) {
  const overlay = document.getElementById('touch-tooltip-overlay');
  const titleEl = document.getElementById('touch-tooltip-title');
  const bodyEl = document.getElementById('touch-tooltip-body');
  if (!overlay || !titleEl || !bodyEl) return;

  titleEl.textContent = title || 'Información';
  bodyEl.replaceChildren();
  const list = Array.isArray(lines) ? lines : [String(lines || '')];
  for (const line of list) {
    if (!line) continue;
    const p = document.createElement('p');
    p.textContent = line;
    bodyEl.appendChild(p);
  }
  overlay.classList.remove('hidden');
}

function closeTouchTooltip() {
  const overlay = document.getElementById('touch-tooltip-overlay');
  if (overlay) overlay.classList.add('hidden');
}

function setupTouchLongPressTooltips() {
  let pressTimer = null;
  let clearSuppressTimer = null;
  let startX = 0;
  let startY = 0;
  let suppressedTarget = null;

  const clearTimer = () => {
    if (pressTimer !== null) {
      clearTimeout(pressTimer);
      pressTimer = null;
    }
  };

  const clearSuppressed = () => {
    suppressedTarget = null;
    if (clearSuppressTimer !== null) {
      clearTimeout(clearSuppressTimer);
      clearSuppressTimer = null;
    }
  };

  document.addEventListener(
    'pointerdown',
    (e) => {
      clearSuppressed();
      if (e.pointerType !== 'touch') return;
      const targetBtn = e.target.closest(
        '.sukuna-skill-btn, .sov-skill-btn, .gojo-tech-btn, .necro-skill-btn, .necro-vault-item, .palette-piece-btn'
      );
      if (!targetBtn) return;

      startX = e.clientX;
      startY = e.clientY;
      clearTimer();

      pressTimer = window.setTimeout(() => {
        pressTimer = null;
        suppressedTarget = targetBtn;
        clearSuppressTimer = window.setTimeout(clearSuppressed, 450);

        if (targetBtn.classList.contains('palette-piece-btn') && targetBtn.dataset.pieceType) {
          const def = getPieceDefinition(targetBtn.dataset.pieceType);
          const lines = [`${def.summary} · Valor: ${def.valueLabel}`, def.description];
          if (Array.isArray(def.abilities) && def.abilities.length > 0) {
            lines.push(...def.abilities.map((a) => `• ${a}`));
          }
          openTouchTooltip(def.name, lines);
          return;
        }

        const desc = targetBtn.getAttribute('data-tooltip') || targetBtn.getAttribute('title') || '';
        const nameEl = targetBtn.querySelector(
          '.sukuna-skill-name, .sov-skill-name, .gojo-tech-name, .necro-skill-name, strong'
        );
        const title = nameEl?.textContent?.trim() || targetBtn.textContent?.trim() || 'Habilidad';
        if (desc) {
          openTouchTooltip(title, [desc]);
        }
      }, 420);
    },
    { passive: true }
  );

  document.addEventListener(
    'pointermove',
    (e) => {
      if (pressTimer === null) return;
      if (Math.hypot(e.clientX - startX, e.clientY - startY) > 10) {
        clearTimer();
      }
    },
    { passive: true }
  );

  document.addEventListener('pointerup', clearTimer, { passive: true });
  document.addEventListener('pointercancel', clearTimer, { passive: true });

  document.addEventListener(
    'click',
    (e) => {
      if (suppressedTarget && suppressedTarget.contains(e.target)) {
        clearSuppressed();
        e.preventDefault();
        e.stopPropagation();
      }
    },
    true
  );
}

function init() {
  applyVisualSettings();
  menuPreviewBoard.render(parseFenToBoard(INITIAL_FEN));
  refreshResumeButton();
  showView('menu');
  initKeyboardShortcuts();

  // Topbar
  document.getElementById('btn-topbar-sound').addEventListener('click', () => {
    state.settings.muted = !state.settings.muted;
    saveSettings();
    applyVisualSettings();
    if (!state.settings.muted) soundEngine.playClick();
  });

  document.getElementById('btn-topbar-settings').addEventListener('click', () => {
    soundEngine.playClick();
    openVisualSettings();
  });

  // Main Menu
  document.getElementById('btn-mode-classic').addEventListener('click', () => {
    soundEngine.playClick();
    openMatchSetup('classic');
  });

  document.getElementById('btn-mode-crazy').addEventListener('click', () => {
    soundEngine.playClick();
    openMatchSetup('crazy');
  });

  document.getElementById('btn-mode-party')?.addEventListener('click', () => {
    soundEngine.playClick();
    openPartyHub();
  });

  // Party Mode Hub & Partida Presets
  document.getElementById('btn-party-hub-back')?.addEventListener('click', () => {
    soundEngine.playClick();
    showView('menu');
  });

  document.getElementById('btn-party-presets')?.addEventListener('click', () => {
    soundEngine.playClick();
    openPartyPresets();
  });

  document.getElementById('btn-presets-back')?.addEventListener('click', () => {
    soundEngine.playClick();
    openPartyHub();
  });

  document.getElementById('btn-presets-swap')?.addEventListener('click', () => {
    soundEngine.playClick();
    const tmp = state.partyPresets.whitePreset;
    state.partyPresets.whitePreset = state.partyPresets.blackPreset;
    state.partyPresets.blackPreset = tmp;
    renderPartyPresetsUI();
  });

  document.getElementById('btn-presets-rival-local')?.addEventListener('click', () => {
    soundEngine.playClick();
    state.partyPresets.rivalMode = 'local';
    renderPartyPresetsUI();
  });

  document.getElementById('btn-presets-rival-bot')?.addEventListener('click', () => {
    soundEngine.playClick();
    state.partyPresets.rivalMode = 'bot';
    renderPartyPresetsUI();
  });

  document.querySelectorAll('#presets-player-color-grid [data-player-color]').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.playClick();
      state.partyPresets.playerColorChoice = btn.dataset.playerColor;
      renderPartyPresetsUI();
    });
  });

  document.querySelectorAll('#presets-energy-grid [data-energy]').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.playClick();
      state.partyPresets.startingEnergy = Number(btn.dataset.energy) || 0;
      renderPartyPresetsUI();
    });
  });

  document.getElementById('input-presets-custom-min')?.addEventListener('input', (e) => {
    state.partyPresets.customMinutes = Math.max(0, Math.min(180, Number(e.target.value) || 0));
  });

  document.getElementById('input-presets-custom-inc')?.addEventListener('input', (e) => {
    state.partyPresets.customIncrement = Math.max(0, Math.min(120, Number(e.target.value) || 0));
  });

  const presetsShieldsEl = document.getElementById('chk-presets-special-shields');
  if (presetsShieldsEl) {
    presetsShieldsEl.addEventListener('change', () => {
      state.partyPresets.specialPiecesHaveShield = presetsShieldsEl.checked;
      syncRuleCheckboxes('presets', state.partyPresets);
    });
  }

  const presetsBypassEl = document.getElementById('chk-presets-shield-bypass');
  if (presetsBypassEl) {
    presetsBypassEl.addEventListener('change', () => {
      state.partyPresets.shieldBypassOnLastResort = presetsBypassEl.checked;
    });
  }

  const presetsAlliedEl = document.getElementById('chk-presets-allied-points');
  if (presetsAlliedEl) {
    presetsAlliedEl.addEventListener('change', () => {
      state.partyPresets.alliedCapturesGrantPoints = presetsAlliedEl.checked;
    });
  }

  document.getElementById('btn-presets-start')?.addEventListener('click', launchPartyPresetsMatch);

  // Modo Anomalía Controls
  document.getElementById('btn-party-anomaly')?.addEventListener('click', () => {
    soundEngine.playClick();
    openPartyAnomaly();
  });
  document.getElementById('btn-anomaly-back')?.addEventListener('click', () => {
    soundEngine.playClick();
    openPartyHub();
  });
  document.getElementById('anomaly-white-controller')?.addEventListener('change', (e) => {
    state.partyAnomaly.whiteController = e.target.value;
  });
  document.getElementById('anomaly-black-controller')?.addEventListener('change', (e) => {
    state.partyAnomaly.blackController = e.target.value;
  });
  document.getElementById('btn-anomaly-swap-controllers')?.addEventListener('click', () => {
    soundEngine.playClick();
    const tmp = state.partyAnomaly.whiteController;
    state.partyAnomaly.whiteController = state.partyAnomaly.blackController;
    state.partyAnomaly.blackController = tmp;
    renderPartyAnomalyUI();
  });
  document.getElementById('btn-anomaly-start')?.addEventListener('click', launchPartyAnomalyMatch);

  // Modo RPG Chess (Hub + Campaign + Real-Time Battle) Controls
  document.getElementById('btn-mode-rpg')?.addEventListener('click', () => {
    soundEngine.playClick();
    rpgView.openHub('world');
  });
  document.getElementById('btn-rpg-hub-menu')?.addEventListener('click', () => {
    soundEngine.playClick();
    rpgView.stop();
    showView('menu');
  });
  document.getElementById('btn-rpg-reset-save')?.addEventListener('click', () => {
    soundEngine.playClick();
    if (window.confirm('¿Reiniciar todo tu progreso del Modo RPG Chess (niveles, Oro y Skill Coins)?')) {
      rpgView.resetProgress();
    }
  });
  document.querySelectorAll('.rpg-hub-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.playClick();
      rpgView.setHubTab(btn.dataset.tab);
    });
  });
  document.getElementById('btn-rpg-open-free-arena')?.addEventListener('click', () => {
    soundEngine.playClick();
    rpgView.start('arena_all_six');
  });
  document.getElementById('btn-rpg-back')?.addEventListener('click', () => {
    soundEngine.playClick();
    rpgView.openHub('world');
  });
  document.getElementById('btn-rpg-pause')?.addEventListener('click', () => {
    soundEngine.playClick();
    rpgView.togglePause();
  });
  document.getElementById('btn-rpg-restart')?.addEventListener('click', () => {
    soundEngine.playClick();
    rpgView.restart();
  });
  document.getElementById('btn-rpg-result-next')?.addEventListener('click', () => {
    soundEngine.playClick();
    rpgView.nextLevel();
  });
  document.getElementById('btn-rpg-result-retry')?.addEventListener('click', () => {
    soundEngine.playClick();
    rpgView.restart();
  });
  document.getElementById('btn-rpg-result-menu')?.addEventListener('click', () => {
    soundEngine.playClick();
    rpgView.openHub('world');
  });

  document.getElementById('btn-resume-game').addEventListener('click', () => {
    const saved = loadAutosave();
    if (!saved) return;
    soundEngine.playClick();
    const eng = ChessEngine.fromStateJson(saved);
    if (eng) startGameWithEngine(eng);
  });

  document.getElementById('btn-open-editor').addEventListener('click', () => {
    soundEngine.playClick();
    openPositionEditor();
  });

  document.getElementById('btn-open-settings').addEventListener('click', () => {
    soundEngine.playClick();
    openVisualSettings();
  });

  // Match Setup Dialog
  enableDialogBackdropClose(setupDialog);
  document.getElementById('btn-close-setup').addEventListener('click', () => setupDialog.close());
  document.getElementById('btn-cancel-setup').addEventListener('click', () => setupDialog.close());
  document.getElementById('setup-white-controller')?.addEventListener('change', (e) => {
    state.setupDraft.whiteController = e.target.value;
  });
  document.getElementById('setup-black-controller')?.addEventListener('change', (e) => {
    state.setupDraft.blackController = e.target.value;
  });
  document.getElementById('btn-setup-swap-controllers')?.addEventListener('click', () => {
    soundEngine.playClick();
    const tmp = state.setupDraft.whiteController;
    state.setupDraft.whiteController = state.setupDraft.blackController;
    state.setupDraft.blackController = tmp;
    renderSetupOptions();
  });

  document.getElementById('presets-white-controller')?.addEventListener('change', (e) => {
    state.partyPresets.whiteController = e.target.value;
  });
  document.getElementById('presets-black-controller')?.addEventListener('change', (e) => {
    state.partyPresets.blackController = e.target.value;
  });
  document.getElementById('btn-presets-swap-controllers')?.addEventListener('click', () => {
    soundEngine.playClick();
    const tmp = state.partyPresets.whiteController;
    state.partyPresets.whiteController = state.partyPresets.blackController;
    state.partyPresets.blackController = tmp;
    renderPartyPresetsUI();
  });

  const toggleBotMatchPause = () => {
    if (!state.engine || !isBotVsBot(state.engine) || state.engine.status !== 'playing') return;
    soundEngine.playClick();
    state.isBotMatchPaused = !state.isBotMatchPaused;
    if (state.isBotMatchPaused) {
      state.botTurnToken++;
      state.isBotThinking = false;
      botManager.cancelPending();
      renderGameUI();
    } else {
      updateBotPauseButtons();
      renderStatusBanner(state.engine.getViewedSnapshot(), state.engine.isViewingLive());
      if (isBotsTurn(state.engine)) {
        maybeTriggerBotTurn();
      }
    }
  };
  document.getElementById('btn-topbar-bot-pause')?.addEventListener('click', toggleBotMatchPause);
  document.getElementById('btn-mobile-bot-pause')?.addEventListener('click', toggleBotMatchPause);

  document.getElementById('btn-start-match').addEventListener('click', () => {
    const chkShields = document.getElementById('chk-setup-special-shields');
    const chkBypass = document.getElementById('chk-setup-shield-bypass');
    const chkAllied = document.getElementById('chk-setup-allied-points');
    if (chkShields) state.setupDraft.specialPiecesHaveShield = chkShields.checked;
    if (chkBypass) state.setupDraft.shieldBypassOnLastResort = chkBypass.checked;
    if (chkAllied) state.setupDraft.alliedCapturesGrantPoints = chkAllied.checked;
    const wCtrl = document.getElementById('setup-white-controller')?.value || state.setupDraft.whiteController || 'human';
    const bCtrl = document.getElementById('setup-black-controller')?.value || state.setupDraft.blackController || 'human';
    state.setupDraft.whiteController = wCtrl;
    state.setupDraft.blackController = bCtrl;
    state.setupDraft.opponentId = isControllerBot(bCtrl) ? bCtrl : isControllerBot(wCtrl) ? wCtrl : 'local-2p';
    setupDialog.close();
    const eng = new ChessEngine(state.setupDraft);
    startGameWithEngine(eng);
  });

  const setupShieldsEl = document.getElementById('chk-setup-special-shields');
  if (setupShieldsEl) {
    setupShieldsEl.addEventListener('change', () => {
      state.setupDraft.specialPiecesHaveShield = setupShieldsEl.checked;
      syncRuleCheckboxes('setup', state.setupDraft);
    });
  }

  const setupBypassEl = document.getElementById('chk-setup-shield-bypass');
  if (setupBypassEl) {
    setupBypassEl.addEventListener('change', () => {
      state.setupDraft.shieldBypassOnLastResort = setupBypassEl.checked;
    });
  }

  const setupAlliedEl = document.getElementById('chk-setup-allied-points');
  if (setupAlliedEl) {
    setupAlliedEl.addEventListener('change', () => {
      state.setupDraft.alliedCapturesGrantPoints = setupAlliedEl.checked;
    });
  }

  // Visual Settings Dialog
  enableDialogBackdropClose(settingsDialog);
  document.getElementById('btn-close-settings').addEventListener('click', () => settingsDialog.close());
  document.getElementById('btn-done-settings').addEventListener('click', () => settingsDialog.close());

  const botDelaySlider = document.getElementById('settings-bot-delay');
  if (botDelaySlider) {
    botDelaySlider.addEventListener('input', () => {
      state.settings.botMinDelayMs = Number(botDelaySlider.value);
      saveSettings();
      renderVisualSettingsOptions();
    });
  }
  document.querySelectorAll('.delay-preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      soundEngine.playClick();
      state.settings.botMinDelayMs = Number(btn.dataset.delay);
      saveSettings();
      renderVisualSettingsOptions();
    });
  });

  // Position Editor Controls
  document.getElementById('btn-editor-eraser').addEventListener('click', () => {
    soundEngine.playClick();
    state.editor.selectedTool = { mode: 'eraser' };
    renderEditorPalette();
  });

  document.getElementById('btn-editor-reset').addEventListener('click', () => {
    soundEngine.playClick();
    state.editor.board = parseFenToBoard(INITIAL_FEN);
    ['chk-castle-wk', 'chk-castle-wq', 'chk-castle-bk', 'chk-castle-bq'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.checked = true;
    });
    hideEditorAlert();
    editorBoardView.render(state.editor.board);
  });

  document.getElementById('btn-editor-clear').addEventListener('click', () => {
    soundEngine.playClick();
    state.editor.board = Array.from({ length: 8 }, () => Array(8).fill(null));
    ['chk-castle-wk', 'chk-castle-wq', 'chk-castle-bk', 'chk-castle-bq'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.checked = false;
    });
    hideEditorAlert();
    editorBoardView.render(state.editor.board);
  });

  document.getElementById('btn-editor-flip').addEventListener('click', () => {
    soundEngine.playClick();
    editorBoardView.toggleFlip();
  });

  document.getElementById('btn-editor-turn-w').addEventListener('click', () => {
    soundEngine.playClick();
    state.editor.turn = 'w';
    syncEditorTurnButtons();
    hideEditorAlert();
  });

  document.getElementById('btn-editor-turn-b').addEventListener('click', () => {
    soundEngine.playClick();
    state.editor.turn = 'b';
    syncEditorTurnButtons();
    hideEditorAlert();
  });

  document.getElementById('editor-white-controller')?.addEventListener('change', (e) => {
    state.editor.whiteController = e.target.value;
  });
  document.getElementById('editor-black-controller')?.addEventListener('change', (e) => {
    state.editor.blackController = e.target.value;
  });
  document.getElementById('btn-editor-swap-controllers')?.addEventListener('click', () => {
    soundEngine.playClick();
    const tmp = state.editor.whiteController;
    state.editor.whiteController = state.editor.blackController;
    state.editor.blackController = tmp;
    populateEditorSelects();
  });

  document.getElementById('editor-time-select').addEventListener('change', (e) => {
    state.editor.timeControlId = e.target.value;
  });

  const editorShieldsEl = document.getElementById('chk-editor-special-shields');
  if (editorShieldsEl) {
    editorShieldsEl.addEventListener('change', () => {
      state.editor.specialPiecesHaveShield = editorShieldsEl.checked;
      syncRuleCheckboxes('editor', state.editor);
    });
  }

  const editorBypassEl = document.getElementById('chk-editor-shield-bypass');
  if (editorBypassEl) {
    editorBypassEl.addEventListener('change', () => {
      state.editor.shieldBypassOnLastResort = editorBypassEl.checked;
    });
  }

  const editorAlliedEl = document.getElementById('chk-editor-allied-points');
  if (editorAlliedEl) {
    editorAlliedEl.addEventListener('change', () => {
      state.editor.alliedCapturesGrantPoints = editorAlliedEl.checked;
    });
  }

  document.getElementById('btn-editor-play').addEventListener('click', launchFromEditor);

  // History & Board Controls
  document.getElementById('btn-hist-start').addEventListener('click', () => jumpToHistory(0));
  document.getElementById('btn-hist-prev').addEventListener('click', () =>
    jumpToHistory(state.engine.viewIndex - 1)
  );
  document.getElementById('btn-hist-next').addEventListener('click', () =>
    jumpToHistory(state.engine.viewIndex + 1)
  );
  document.getElementById('btn-hist-end').addEventListener('click', () =>
    jumpToHistory(state.engine.snapshots.length - 1)
  );
  document.getElementById('btn-undo-move').addEventListener('click', handleUndo);
  document.getElementById('btn-flip-board').addEventListener('click', () => {
    soundEngine.playClick();
    gameBoardView.toggleFlip();
    renderClocksAndStrips();
  });

  // Match Actions
  document.getElementById('btn-hint-move').addEventListener('click', handleHint);
  document.getElementById('btn-ability-dismantle').addEventListener('click', () => enterAbilityTargeting('dismantle'));
  document.getElementById('btn-ability-fuga').addEventListener('click', () => enterAbilityTargeting('fuga'));
  document.getElementById('btn-ability-shrine').addEventListener('click', () => enterAbilityTargeting('shrine'));
  document.getElementById('btn-cancel-targeting').addEventListener('click', cancelAbilityTargeting);

  // Satoru Gojo Portrait & Technique Controls
  const portraitFrame = document.getElementById('gojo-portrait-frame');
  if (portraitFrame) portraitFrame.replaceChildren(createGojoPortraitSvg());
  document.getElementById('btn-gojo-red').addEventListener('click', () => enterGojoTechnique('red'));
  document.getElementById('btn-gojo-blue').addEventListener('click', () => enterGojoTechnique('blue'));
  document.getElementById('btn-gojo-purple').addEventListener('click', () => enterGojoTechnique('purple'));
  document.getElementById('btn-gojo-rct').addEventListener('click', () => enterGojoTechnique('rct'));
  document.getElementById('btn-gojo-end-turn').addEventListener('click', handleGojoEndTurn);
  document.getElementById('btn-cancel-gojo-targeting').addEventListener('click', cancelAbilityTargeting);

  // El Nigromante Portrait, Skills & Revive Modal Controls
  const necroPortrait = document.getElementById('necro-portrait-frame');
  if (necroPortrait) necroPortrait.replaceChildren(createNecromancerPortraitSvg());
  document.getElementById('btn-necro-extramove')?.addEventListener('click', () => enterNecromancerSkill('extramove'));
  document.getElementById('btn-necro-dark-sphere')?.addEventListener('click', () => enterNecromancerSkill('darkSphere'));
  document.getElementById('btn-necro-launch')?.addEventListener('click', () => enterNecromancerSkill('launch'));
  document.getElementById('btn-necro-revive')?.addEventListener('click', () => enterNecromancerSkill('revive'));
  document.getElementById('btn-necro-shield')?.addEventListener('click', () => enterNecromancerSkill('magicShield'));
  document.getElementById('btn-necro-end-turn')?.addEventListener('click', handleNecroEndTurn);
  document.getElementById('btn-cancel-necro-targeting')?.addEventListener('click', cancelAbilityTargeting);
  if (necroReviveDialog) {
    enableDialogBackdropClose(necroReviveDialog);
    document.getElementById('btn-close-necro-revive')?.addEventListener('click', () => necroReviveDialog.close());
    document.getElementById('btn-cancel-necro-revive')?.addEventListener('click', () => necroReviveDialog.close());
  }

  // Ryomen Sukuna Portrait
  const sukunaPortrait = document.getElementById('sukuna-portrait-frame');
  if (sukunaPortrait) {
    sukunaPortrait.dataset.color = 'w';
    sukunaPortrait.replaceChildren(createSukunaPortraitSvg('w'));
  }

  // El Soberano Portrait & Imperial Orders Controls
  const sovPortrait = document.getElementById('sov-portrait-frame');
  if (sovPortrait) sovPortrait.replaceChildren(createSovereignPortraitSvg());
  document.getElementById('btn-sov-ascension')?.addEventListener('click', () => enterSovereignSkill('ascension'));
  document.getElementById('btn-sov-aegis')?.addEventListener('click', () => enterSovereignSkill('royalAegis'));
  document.getElementById('btn-sov-assault')?.addEventListener('click', () => enterSovereignSkill('assaultOrder'));
  document.getElementById('btn-sov-glory')?.addEventListener('click', () => enterSovereignSkill('gloryOfEmpire'));
  document.getElementById('btn-sov-end-turn')?.addEventListener('click', handleSovereignEndTurn);
  document.getElementById('btn-cancel-sov-targeting')?.addEventListener('click', cancelAbilityTargeting);

  // Mobile HUD & Bottom Sheet Controls
  const mobileHistoryDialog = document.getElementById('dialog-mobile-history');
  const mobileMenuDialog = document.getElementById('dialog-mobile-game-menu');

  // Unlock Web Audio API on first user touch / pointer gesture (iOS / Android)
  const unlockAudioOnce = () => soundEngine.unlock();
  window.addEventListener('pointerdown', unlockAudioOnce, { once: true, passive: true });
  window.addEventListener('touchstart', unlockAudioOnce, { once: true, passive: true });

  // Register Progressive Web App Service Worker for offline support
  if (
    'serviceWorker' in navigator &&
    (window.location.protocol === 'https:' || window.location.protocol === 'http:')
  ) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {
        // Ignore registration errors in restricted WebView environments
      });
    });
  }

  // Touch 2-Step Ability Confirmation Bar Controls (explicit target argument, zero hover dependency)
  document.getElementById('btn-touch-confirm-cast')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const sel = state.selectedAbilityTarget;
    if (sel && sel.abilityId && sel.target) {
      state.selectedAbilityTarget = null;
      confirmAbilityCast(sel.abilityId, sel.target);
      return;
    }
    gameBoardView.confirmCurrentTarget();
  });
  document.getElementById('btn-touch-cancel-cast')?.addEventListener('click', (e) => {
    e.stopPropagation();
    cancelAbilityTargeting();
  });

  // Piece Inspector ⓘ Info Button & Touch Tooltip Overlay
  document.getElementById('btn-inspector-info')?.addEventListener('click', () => {
    soundEngine.playClick();
    if (!state.inspectedPiece?.piece) {
      openTouchTooltip(
        'Inspector de Ficha',
        ['Toca cualquier pieza del tablero para consultar su movimiento, valor y habilidades especiales.']
      );
      return;
    }
    const p = state.inspectedPiece.piece;
    const def = getPieceDefinition(p.type);
    const lines = [
      `${def.summary} · Valor: ${def.valueLabel}`,
      def.description,
    ];
    if (p.state?.isExalted) {
      lines.push('♛ EXALTADO: Sus capturas otorgan +1 PTS extra a todas las Súper Fichas aliadas.');
    }
    if (Array.isArray(def.abilities) && def.abilities.length > 0) {
      lines.push(...def.abilities.map((a) => `• ${a}`));
    }
    openTouchTooltip(def.name, lines);
  });

  const touchTooltipOverlay = document.getElementById('touch-tooltip-overlay');
  touchTooltipOverlay?.addEventListener('pointerdown', (e) => {
    if (e.target === touchTooltipOverlay) {
      closeTouchTooltip();
    }
  });
  document.getElementById('btn-close-touch-tooltip')?.addEventListener('click', () => {
    closeTouchTooltip();
  });

  setupTouchLongPressTooltips();

  document.getElementById('btn-mobile-sound')?.addEventListener('click', () => {
    document.getElementById('btn-topbar-sound')?.click();
  });

  document.getElementById('btn-mobile-history')?.addEventListener('click', () => {
    soundEngine.playClick();
    if (mobileHistoryDialog && !mobileHistoryDialog.open) {
      mobileHistoryDialog.showModal();
    }
  });

  document.getElementById('btn-mobile-menu')?.addEventListener('click', () => {
    soundEngine.playClick();
    if (mobileMenuDialog && !mobileMenuDialog.open) {
      mobileMenuDialog.showModal();
    }
  });

  if (mobileHistoryDialog) {
    enableDialogBackdropClose(mobileHistoryDialog);
    document.getElementById('btn-close-mobile-history')?.addEventListener('click', () => mobileHistoryDialog.close());
    document.getElementById('btn-done-mobile-history')?.addEventListener('click', () => mobileHistoryDialog.close());
    document.getElementById('btn-m-hist-start')?.addEventListener('click', () => document.getElementById('btn-hist-start')?.click());
    document.getElementById('btn-m-hist-prev')?.addEventListener('click', () => document.getElementById('btn-hist-prev')?.click());
    document.getElementById('btn-m-hist-next')?.addEventListener('click', () => document.getElementById('btn-hist-next')?.click());
    document.getElementById('btn-m-hist-end')?.addEventListener('click', () => document.getElementById('btn-hist-end')?.click());
    document.getElementById('btn-m-undo-move')?.addEventListener('click', () => {
      document.getElementById('btn-undo-move')?.click();
      mobileHistoryDialog.close();
    });
    document.getElementById('btn-m-flip-board')?.addEventListener('click', () => {
      document.getElementById('btn-flip-board')?.click();
    });
  }

  if (mobileMenuDialog) {
    enableDialogBackdropClose(mobileMenuDialog);
    document.getElementById('btn-close-mobile-menu')?.addEventListener('click', () => mobileMenuDialog.close());
    const bindMobileAction = (mobileBtnId, targetBtnId) => {
      document.getElementById(mobileBtnId)?.addEventListener('click', () => {
        mobileMenuDialog.close();
        document.getElementById(targetBtnId)?.click();
      });
    };
    bindMobileAction('btn-m-hint', 'btn-hint-move');
    bindMobileAction('btn-m-flip', 'btn-flip-board');
    bindMobileAction('btn-m-undo', 'btn-undo-move');
    bindMobileAction('btn-m-draw', 'btn-offer-draw');
    bindMobileAction('btn-m-resign', 'btn-resign');
    bindMobileAction('btn-m-fen-pgn', 'btn-open-fen-pgn');
    bindMobileAction('btn-m-settings', 'btn-topbar-settings');
    bindMobileAction('btn-m-rematch', 'btn-new-rematch');
    bindMobileAction('btn-m-back-menu', 'btn-back-to-menu');
  }

  document.getElementById('btn-offer-draw').addEventListener('click', () => {
    if (!state.engine || state.engine.status !== 'playing') return;
    state.engine.agreeDraw();
    soundEngine.playGameOver();
    saveAutosave();
    renderGameUI();
  });

  document.getElementById('btn-resign').addEventListener('click', () => {
    if (!state.engine || state.engine.status !== 'playing') return;
    state.engine.resign(state.engine.turn);
    soundEngine.playGameOver();
    saveAutosave();
    renderGameUI();
  });

  document.getElementById('btn-open-fen-pgn').addEventListener('click', () => {
    soundEngine.playClick();
    openFenPgnDialog();
  });

  // FEN/PGN Dialog Actions
  enableDialogBackdropClose(fenPgnDialog);
  document.getElementById('btn-close-fen-pgn').addEventListener('click', () => fenPgnDialog.close());
  document.getElementById('btn-done-fen-pgn').addEventListener('click', () => fenPgnDialog.close());

  document.getElementById('btn-import-fen').addEventListener('click', () => {
    const fenVal = document.getElementById('input-fen').value.trim();
    try {
      state.botTurnToken++;
      state.isBotThinking = false;
      botManager.cancelPending();
      state.engine.loadFen(fenVal);
      gameBoardView.clearSelection();
      gameBoardView.clearHintArrow();
      saveAutosave();
      renderGameUI();
      triggerLiveEvaluation();
      setFenFeedback('FEN cargado correctamente.');
    } catch (err) {
      setFenFeedback(err.message || 'FEN inválido.', true);
    }
  });

  document.getElementById('btn-copy-fen').addEventListener('click', async () => {
    const fenVal = document.getElementById('input-fen').value;
    try {
      await navigator.clipboard.writeText(fenVal);
      setFenFeedback('FEN copiado al portapapeles.');
    } catch {
      setFenFeedback('Selecciona y copia el FEN manualmente.', true);
    }
  });

  document.getElementById('btn-copy-pgn').addEventListener('click', async () => {
    const pgnVal = document.getElementById('textarea-pgn').value;
    try {
      await navigator.clipboard.writeText(pgnVal);
      setFenFeedback('PGN copiado al portapapeles.');
    } catch {
      setFenFeedback('Selecciona y copia el PGN manualmente.', true);
    }
  });

  document.getElementById('btn-download-pgn').addEventListener('click', () => {
    const pgnVal = document.getElementById('textarea-pgn').value;
    const blob = new Blob([pgnVal], { type: 'application/x-chess-pgn;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `crazy-chess-${new Date().toISOString().slice(0, 10)}.pgn`;
    a.click();
    URL.revokeObjectURL(url);
    setFenFeedback('Archivo .pgn descargado.');
  });

  // Navigation
  document.getElementById('btn-back-to-menu').addEventListener('click', () => {
    soundEngine.playClick();
    showView('menu');
  });

  document.getElementById('btn-new-rematch').addEventListener('click', () => {
    if (!state.engine) return;
    soundEngine.playClick();
    const fresh = new ChessEngine(state.engine.config);
    startGameWithEngine(fresh);
  });

  document.getElementById('btn-editor-back').addEventListener('click', () => {
    soundEngine.playClick();
    showView('menu');
  });
}

init();
