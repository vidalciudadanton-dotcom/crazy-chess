/**
 * pieces.js
 * Central PIECE_REGISTRY with material value, movement rules metadata,
 * inspector descriptions, lifecycle hook slots, and 3 SVG visual styles.
 */

export const PIECE_STYLES = [
  { id: 'neo', name: 'Neo', description: 'Moderno y limpio' },
  { id: 'classic', name: 'Clásico', description: 'Silueta Staunton tradicional' },
  { id: 'high-contrast', name: 'Alto Contraste', description: 'Contornos gruesos de alta visibilidad' },
];

export const CRAZY_PIECES = [
  {
    id: 'gojo',
    pieceType: 'G',
    name: 'Satoru Gojo',
    description: 'Movimiento de Dama · Escudo · 4 Técnicas (Rojo, Azul, RCT, Purple)',
  },
  {
    id: 'sukuna',
    pieceType: 'S',
    name: 'Ryomen Sukuna',
    description: 'Movimiento de Dama · Dedos (0-20) · Escudo · 3 Técnicas',
  },
  {
    id: 'necromancer',
    pieceType: 'M',
    name: 'El Nigromante',
    description: 'Alfil + Caballo · Escudo Mágico 1 HP · Soul Vault · 5 Técnicas',
  },
  {
    id: 'sovereign',
    pieceType: 'V',
    name: 'El Soberano',
    description: 'Dama + Camello 3×1 (sin saltar) · Escudo 1 HP · Exaltación y 4 Órdenes',
  },
  {
    id: 'super_pawn',
    pieceType: 'SP',
    name: 'Superpeón',
    description: 'Avanza y captura al frente y en diagonal (sin escudo)',
  },
  {
    id: 'jumping_griffin',
    pieceType: 'JG',
    name: 'Grifo de Salto',
    description: 'Saltos 2×1 y 3×1 por encima de piezas (sin escudo)',
  },
  {
    id: 'dragon_bishop',
    pieceType: 'DB',
    name: 'Alfil Dragón',
    description: 'Alfil completo + 1 casilla ortogonal (sin escudo)',
  },
  {
    id: 'chancellor',
    pieceType: 'CH',
    name: 'Canciller',
    description: 'Torre + Caballo 2×1 saltando piezas (sin escudo)',
  },
  {
    id: 'emperor',
    pieceType: 'EM',
    name: 'Emperador',
    description: 'Dama + Camello 3×1 saltando piezas (sin escudo)',
  },
  {
    id: 'swift_king',
    pieceType: 'SK',
    name: 'Rey Rápido',
    description: 'Rey con doble paso ortogonal (hasta 2 casillas)',
  },
];

/**
 * 3 SCP / Horror Comic-style Anomaly Scenarios for Modo Fiesta -> Modo Anomalía.
 */
export const ANOMALY_SCENARIOS = [
  {
    id: 'anomaly_weight',
    pieceType: 'AW',
    code: 'SCP-939',
    scpCode: 'SCP-939 · RASTREADOR',
    accentColor: '#ef4444',
    name: 'Sabueso Carmesí',
    subtitle: 'Rastreador de Valor',
    shortDesc:
      'Compara el valor de la última pieza movida por cada bando y avanza 1 casilla hacia la más valiosa, devorando cualquier pieza en su camino.',
    summary:
      'Compara el valor de la última pieza movida por cada bando y avanza 1 casilla hacia la más valiosa, devorando cualquier pieza en su camino.',
    rules:
      'Al activarse, compara la última pieza movida por Blancas y por Negras (Peón=1, Caballo/Alfil=3, Torre=5, Dama=9, Rey=100; enroque=Rey). Emite un pulso de rastreo sobre su presa y avanza 1 casilla (en 8 direcciones) hacia la más valiosa, eliminando cualquier pieza —incluidos Reyes— en la casilla destino.',
  },
  {
    id: 'anomaly_sight',
    pieceType: 'AS',
    code: 'SCP-096',
    scpCode: 'SCP-096 · VISIÓN',
    accentColor: '#f87171',
    name: 'Monstruo Tímido',
    subtitle: 'Reactivo a la Visión',
    shortDesc:
      'Permanece inmóvil hasta que una pieza lo apunta; entonces elige al azar entre todas las observadoras y encadena bajas sin límite.',
    summary:
      'Permanece inmóvil hasta que una pieza lo apunta; entonces elige al azar entre todas las observadoras y encadena bajas sin límite.',
    rules:
      'Inmóvil mientras nadie apunte a su casilla. Al activarse, detecta todas las piezas con ataque o línea de visión directa hacia él (Peones en diagonal, Caballos en L, Reyes adyacentes y deslizantes sin bloqueo). Elige completamente al azar a una observadora y la embosca en cadena sin límite hasta que ninguna pieza lo mire o devore a un Rey.',
  },
  {
    id: 'anomaly_fracture',
    pieceType: 'AF',
    code: 'SCP-4975',
    scpCode: 'SCP-4975 · FISURA',
    accentColor: '#a855f7',
    name: 'Heraldo de la Fisura',
    subtitle: 'Pulso Errático',
    shortDesc:
      'Se desliza espectralmente a una casilla vacía adyacente y libera un pulso 3×3 que agrieta piezas; la segunda marca las quiebra.',
    summary:
      'Se desliza espectralmente a una casilla vacía adyacente y libera un pulso 3×3 que agrieta piezas; la segunda marca las quiebra.',
    rules:
      'Al activarse, se desliza al azar a 1 casilla vacía adyacente (sin volver a su casilla anterior si tiene salida) y libera una onda sísmica de Fisura en su 3×3. La 1.ª marca agrieta la pieza; la 2.ª marca la quiebra y elimina del tablero (incluidos Reyes).',
  },
];

export function getAnomalyScenarioById(id) {
  return ANOMALY_SCENARIOS.find((s) => s.id === id || s.pieceType === id) || ANOMALY_SCENARIOS[0];
}

export const CLASSIC_PROMOTIONS = ['Q', 'R', 'B', 'N'];
export const VARIANT_PROMOTIONS = ['Q', 'R', 'B', 'N', 'EM', 'CH', 'DB', 'JG'];

export const PIECE_CATEGORIES = [
  { id: 'vanilla', label: 'Fichas Vanilla', badge: 'Vanilla' },
  { id: 'variant', label: 'Fichas Variantes', badge: 'Variante' },
  { id: 'super', label: 'Súper Fichas', badge: 'Súper Ficha' },
];

export const GOJO_ABILITIES = {
  red: {
    id: 'red',
    name: 'ROJO',
    trigger: 'direct',
    size: 0,
    isDirectionalRay: true,
    maxRange: 6,
    areaLabel: 'Rayo (máx. 6)',
    cost: 5,
    summary:
      'Acción directa de turno (5 PTS). Dispara en línea recta o diagonal (como una Dama, sin saltar piezas, alcance máx. 6 casillas) hasta la primera ficha. Golpea impacto, 1 casilla detrás y 2 laterales según el ángulo.',
  },
  blue: {
    id: 'blue',
    name: 'AZUL',
    trigger: 'post_capture',
    size: 3,
    areaLabel: '3×3',
    cost: 10,
    summary:
      'Solo post-captura (10 PTS). Elige como centro la casilla de Gojo o cualquiera de las 8 casillas adyacentes para detonar un área 3×3.',
  },
  purple: {
    id: 'purple',
    name: 'PURPLE',
    trigger: 'post_capture',
    size: 5,
    areaLabel: '5×5',
    cost: 20,
    summary:
      'Solo post-captura (20 PTS). Elige como centro la casilla de Gojo o cualquiera de las 8 casillas adyacentes para detonar un área masiva 5×5.',
  },
  rct: {
    id: 'rct',
    name: 'RCT HEAL',
    trigger: 'post_capture',
    size: 0,
    areaLabel: 'Escudo',
    cost: 15,
    summary: 'Solo post-captura (15 PTS). Restaura el Escudo de Gojo si estaba roto.',
  },
};

export const SUKUNA_ABILITIES = {
  dismantle: {
    id: 'dismantle',
    name: 'Dismantle',
    cost: 5,
    summary: 'Corte de 4 casillas en 1 de 8 direcciones (salta al Rey)',
  },
  fuga: {
    id: 'fuga',
    name: 'Fuga',
    cost: 10,
    summary:
      'Coste: 10 Dedos. Dispara un proyectil en línea recta o diagonal (como una Dama, sin saltar piezas) que detona en un área 3×3 al impactar con la primera ficha. Deja la zona en llamas durante 2 turnos. Los Reyes son inmunes.',
  },
  shrine: {
    id: 'shrine',
    name: 'Malevolent Shrine',
    cost: 20,
    summary: 'Dominio 5×5 durante 3 turnos · Restaura el Escudo de esta pieza si estaba roto',
  },
};

export const NECROMANCER_ABILITIES = {
  extramove: {
    id: 'extramove',
    name: 'EXTRAMOVE',
    trigger: 'post_move',
    cost: 3,
    summary: 'Post-movimiento (3 PTS). Permite realizar 1 movimiento legal extra con cualquier Zombi aliado.',
  },
  darkSphere: {
    id: 'darkSphere',
    name: 'DARK SPHERE',
    trigger: 'direct',
    cost: 5,
    summary:
      'Acción directa (5 PTS). Proyectil en 8 direcciones (sin saltar piezas): destruye fichas sin Escudo o destroza el Escudo y toma control temporal por 1 movimiento (sin dañar a su bando original). Reyes inmunes.',
  },
  launch: {
    id: 'launch',
    name: 'LAUNCH',
    trigger: 'pre_or_post_move',
    cost: 10,
    summary:
      'Pre o Post-movimiento (10 PTS). Lanza un Zombi aliado en rango 2×1 en línea recta/diagonal hasta impactar y detonar una explosión 3×3 (sacrificando al Zombi). Reyes inmunes.',
  },
  revive: {
    id: 'revive',
    name: 'REVIVE',
    trigger: 'direct',
    cost: 10,
    summary:
      'Acción directa (10 PTS). Revive cualquier ficha caída de la partida (aliada o enemiga) como Zombi en una casilla vacía a distancia 2×1.',
  },
  magicShield: {
    id: 'magicShield',
    name: 'MAGIC SHIELD',
    trigger: 'direct',
    cost: 10,
    summary: 'Acción directa (10 PTS). Restaura el Escudo Mágico del Nigromante a 1 HP si estaba roto.',
  },
};

export function getSoulSummonCost(victimType) {
  return Math.max(1, Math.ceil(getCapturePoints(victimType) / 2));
}

export const EVOLUTION_MAP = {
  P: 'SP',
  N: 'JG',
  B: 'DB',
  R: 'CH',
  Q: 'EM',
};

export const SOVEREIGN_ABILITIES = {
  ascension: {
    id: 'ascension',
    name: 'ASCENSIÓN',
    trigger: 'direct',
    cost: 5,
    summary:
      'Acción directa (5 PTS). Evoluciona permanentemente una ficha Vanilla aliada en rango 3×3 o salto 2×1 a su Variante y la marca como Exaltada.',
  },
  royalAegis: {
    id: 'royalAegis',
    name: 'ÉGIDA REAL',
    trigger: 'pre_or_post_move',
    cost: 8,
    summary:
      'Directo (8 PTS): Haz clic sobre El Soberano para restaurar su propio Escudo (1 HP). Post-Move (8 PTS): Otorga Escudo (1 HP) y Exaltado a un aliado adyacente (3×3).',
  },
  assaultOrder: {
    id: 'assaultOrder',
    name: 'ORDEN DE ASALTO',
    trigger: 'post_move',
    cost: 10,
    summary:
      'Post-movimiento (10 PTS). Permite a una ficha aliada Exaltada en rango 3×3 o salto 2×1 realizar 1 movimiento o captura legal inmediata.',
  },
  gloryOfEmpire: {
    id: 'gloryOfEmpire',
    name: 'GLORIA DEL IMPERIO',
    trigger: 'direct',
    cost: 20,
    summary:
      'Acción directa (20 PTS). Onda 5×5 centrada en El Soberano: evoluciona aliados Vanilla a Variantes, otorga/restaura Escudo y marca a todos como Exaltados.',
  },
};

const FINGER_REWARDS = {
  P: 1,
  N: 3,
  B: 3,
  R: 5,
  Q: 9,
  S: 10,
  G: 10,
};

export function getCapturePoints(victimType) {
  const key = victimType?.toUpperCase();
  const def = PIECE_REGISTRY[key];
  if (def && typeof def.capturePoints === 'number') return def.capturePoints;
  if (key && key in FINGER_REWARDS) return FINGER_REWARDS[key];
  return Math.min(10, def?.value || 1);
}

/**
 * Energy / PTS / Fingers reward for kills caused directly by active abilities:
 * 50% of capturePoints (floored), minimum 1 PTS (0 for immune Royals).
 */
export function getAbilityKillPoints(victimType) {
  const cp = getCapturePoints(victimType);
  if (cp <= 0) return 0;
  return Math.max(1, Math.floor(cp / 2));
}

export function getAiValue(type) {
  const key = type?.toUpperCase();
  const def = PIECE_REGISTRY[key];
  if (def && typeof def.aiValue === 'number') return def.aiValue;
  return (def?.value || 1) * 100;
}

export function getFingerReward(victimType) {
  return getCapturePoints(victimType);
}

export function getEnergyReward(victimType) {
  return getCapturePoints(victimType);
}

let nextPieceUid = 1;

export const PIECE_REGISTRY = {
  P: {
    type: 'P',
    category: 'vanilla',
    name: 'Peón',
    value: 1,
    capturePoints: 1,
    aiValue: 100,
    sanCode: '',
    valueLabel: '1 punto',
    isRoyal: false,
    fenChar: 'p',
    movementSummary: 'Avanza 1 casilla (2 desde inicio), captura en diagonal',
    description:
      'Avanza una casilla hacia adelante (o dos en su primer movimiento si el camino está libre). Captura en diagonal hacia adelante, puede realizar captura al paso y corona al llegar a la última fila.',
    hooks: {
      onBeforeCaptured: null,
      onKill: null,
      onTurnStart: null,
      onTurnEnd: null,
    },
    svgBody:
      '<path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"/>',
  },
  N: {
    type: 'N',
    category: 'vanilla',
    name: 'Caballo',
    value: 3,
    capturePoints: 3,
    aiValue: 320,
    sanCode: 'N',
    valueLabel: '3 puntos',
    isRoyal: false,
    fenChar: 'n',
    movementSummary: 'Salta en forma de "L" (2+1 casillas)',
    description:
      'Se mueve en forma de "L": dos casillas en una dirección ortogonal y una perpendicular. Es la única pieza clásica capaz de saltar sobre otras piezas aliadas o enemigas.',
    hooks: {
      onBeforeCaptured: null,
      onKill: null,
      onTurnStart: null,
      onTurnEnd: null,
    },
    svgBody:
      '<path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"/><path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3"/><circle cx="15.5" cy="15.5" r="1.2"/>',
  },
  B: {
    type: 'B',
    category: 'vanilla',
    name: 'Alfil',
    value: 3,
    capturePoints: 3,
    aiValue: 330,
    sanCode: 'B',
    valueLabel: '3 puntos',
    isRoyal: false,
    fenChar: 'b',
    movementSummary: 'Desliza cualquier distancia en diagonal',
    description:
      'Se desplaza cualquier número de casillas libres a lo largo de las diagonales. Permanece toda la partida en casillas del mismo color.',
    hooks: {
      onBeforeCaptured: null,
      onKill: null,
      onTurnStart: null,
      onTurnEnd: null,
    },
    svgBody:
      '<g><path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"/><path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/><circle cx="22.5" cy="8" r="2.5"/></g><path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" fill="none"/>',
  },
  R: {
    type: 'R',
    category: 'vanilla',
    name: 'Torre',
    value: 5,
    capturePoints: 5,
    aiValue: 500,
    sanCode: 'R',
    valueLabel: '5 puntos',
    isRoyal: false,
    fenChar: 'r',
    movementSummary: 'Desliza en líneas rectas (filas y columnas)',
    description:
      'Avanza cualquier número de casillas libres en horizontal o vertical. Participa junto al Rey en el enroque corto y largo mientras ninguna de las dos piezas se haya movido.',
    hooks: {
      onBeforeCaptured: null,
      onKill: null,
      onTurnStart: null,
      onTurnEnd: null,
    },
    svgBody:
      '<path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5"/><path d="M34 14l-3 3H14l-3-3"/><path d="M31 17v12.5H14V17"/><path d="M31 29.5l1.5 2.5h-20l1.5-2.5"/><path d="M11 14h23"/>',
  },
  Q: {
    type: 'Q',
    category: 'vanilla',
    name: 'Dama',
    value: 9,
    capturePoints: 9,
    aiValue: 900,
    sanCode: 'Q',
    valueLabel: '9 puntos',
    isRoyal: false,
    fenChar: 'q',
    movementSummary: 'Combina Torre y Alfil en 8 direcciones',
    description:
      'La pieza más poderosa del ajedrez clásico. Se mueve cualquier cantidad de casillas libres en línea recta o diagonal.',
    hooks: {
      onBeforeCaptured: null,
      onKill: null,
      onTurnStart: null,
      onTurnEnd: null,
    },
    svgBody:
      '<circle cx="6" cy="12" r="2.5"/><circle cx="14" cy="9" r="2.5"/><circle cx="22.5" cy="8" r="2.5"/><circle cx="31" cy="9" r="2.5"/><circle cx="39" cy="12" r="2.5"/><path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"/><path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/>',
  },
  K: {
    type: 'K',
    category: 'vanilla',
    name: 'Rey',
    value: 0,
    capturePoints: 0,
    aiValue: 10000,
    sanCode: 'K',
    valueLabel: 'Invaluable (∞)',
    isRoyal: true,
    fenChar: 'k',
    movementSummary: '1 casilla en cualquier dirección + enroque',
    description:
      'Se mueve una casilla en cualquier dirección sin quedar en jaque. Puede enrocar con una Torre si ninguna se ha movido, el camino está libre y no atraviesa ni termina en casillas atacadas. Los Reyes ignoran por completo los escudos y capturan directamente.',
    hooks: {
      onBeforeCaptured: null,
      onKill: null,
      onTurnStart: null,
      onTurnEnd: null,
    },
    svgBody:
      '<path d="M22.5 11.63V6M20 8h5" fill="none"/><path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/><path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"/><path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0" fill="none"/>',
  },
  S: {
    type: 'S',
    category: 'super',
    name: 'Ryomen Sukuna',
    value: 14,
    capturePoints: 10,
    aiValue: 1400,
    sanCode: 'S',
    valueLabel: '14 puntos',
    isRoyal: false,
    isCustom: true,
    hasShield: true,
    resourceLabel: 'Dedos',
    abilities: [
      { name: 'Dismantle', cost: 5, unit: 'Dedos', summary: 'Corte de 4 casillas en 1 de 8 direcciones' },
      {
        name: 'Fuga',
        cost: 10,
        unit: 'Dedos',
        summary:
          'Dispara en línea recta o diagonal (sin saltar piezas) y detona un área 3×3 al impactar con la primera ficha. Deja llamas 2 turnos. Reyes inmunes.',
      },
      { name: 'Malevolent Shrine', cost: 20, unit: 'Dedos', summary: 'Dominio 5×5 (3 turnos) · Restaura Escudo' },
    ],
    fenChar: 's',
    defaultState: { fingers: 0, shield: true },
    movementSummary: 'Movimiento de Dama · Dedos (0-20) · Escudo',
    description:
      'Rey de las Maldiciones. Se mueve y ataca exactamente como una Dama (deslizamiento ortogonal y diagonal libre hasta chocar con una pieza o el borde). Empieza con Escudo activo (absorbe 1 captura haciendo rebotar al atacante o 1 impacto de habilidad; con la regla de último recurso activa, solo se anula en jaque si el rival no tiene ninguna otra jugada legal para escapar). Acumula Dedos (0-20) cada vez que él o cualquier ficha aliada captura a un enemigo (+1 Peón, +2 Superpeón, +3 Caballo/Alfil/Grifo/Alfil Dragón, +5 Torre/Canciller, +9 Dama/Emperador, +10 Súper Fichas) para lanzar Dismantle (5), Fuga (10) y Malevolent Shrine (20, restaura el Escudo si estaba roto). Las bajas por habilidades otorgan la mitad de PTS (mín. 1), mientras que las capturas físicas otorgan el 100 %.',
    aiAbilityBonus(piece, r, c, engine) {
      const st = piece.state || {};
      let bonus = 0;
      const shieldEffective =
        st.shield === true && (!engine || engine.isShieldEffectiveAgainstCapture(r, c));
      if (shieldEffective) bonus += 240;
      const fingers = Number(st.fingers) || 0;
      bonus += fingers * 18;
      if (fingers >= 20) bonus += 160;
      else if (fingers >= 10) bonus += 90;
      else if (fingers >= 5) bonus += 40;
      return bonus;
    },
    hooks: {
      onBeforeCaptured: 'universalShield',
      onKill: 'sukunaCollectFingers',
      onTurnStart: 'sukunaShrineTick',
      onTurnEnd: null,
    },
    svgBody:
      '<path d="M10 38h25l-2.5-6H12.5L10 38z"/><path d="M13 32c1-6 2.5-10 3-13-2.5-2-4.5-6-5.5-11 3 1.5 6 4 8 6.5 1.3-2.5 2.7-5 4-7.5 1.3 2.5 2.7 5 4 7.5 2-2.5 5-5 8-6.5-1 5-3 9-5.5 11 .5 3 2 7 3 13H13z"/><path d="M15.5 19.5l3.5 1.3-3.5 1.1M29.5 19.5l-3.5 1.3 3.5 1.1" fill="none" stroke="#dc2626" stroke-width="1.8"/><path d="M16.5 24l2.8.8-2.8.9M28.5 24l-2.8.8 2.8.9" fill="none" stroke="#dc2626" stroke-width="1.6"/><path d="M22.5 14.5v4.5M19.5 28.5h6" fill="none" stroke="#dc2626" stroke-width="1.6"/>',
  },
  G: {
    type: 'G',
    category: 'super',
    name: 'Satoru Gojo',
    value: 16,
    capturePoints: 10,
    aiValue: 1600,
    sanCode: 'G',
    valueLabel: '16 puntos',
    isRoyal: false,
    isCustom: true,
    hasShield: true,
    resourceLabel: 'PTS',
    abilities: [
      {
        name: 'Rojo (Directo)',
        cost: 5,
        unit: 'PTS',
        summary:
          'Acción directa de turno (sin mover). Proyectil tipo Dama sin saltar piezas (máx. 6 casillas) hasta la primera ficha: golpea impacto + 1 casilla detrás + 2 laterales.',
      },
      {
        name: 'Azul (Post-captura)',
        cost: 10,
        unit: 'PTS',
        summary: 'Solo tras capturar: elige tu casilla o cualquiera de las 8 adyacentes como centro para detonar un área 3×3.',
      },
      {
        name: 'RCT Heal (Post-captura)',
        cost: 15,
        unit: 'PTS',
        summary: 'Solo tras capturar: restaura el Escudo de Gojo si estaba roto.',
      },
      {
        name: 'Purple (Post-captura)',
        cost: 20,
        unit: 'PTS',
        summary: 'Solo tras capturar: elige tu casilla o cualquiera de las 8 adyacentes como centro para detonar un área masiva 5×5.',
      },
    ],
    fenChar: 'g',
    defaultState: { cursedEnergy: 0, maxCursedEnergy: 20, shield: true },
    movementSummary: 'Movimiento de Dama · Escudo · 0-20 PTS',
    description:
      'Hechicero de Grado Especial. Se mueve y ataca exactamente como una Dama (deslizamiento ortogonal y diagonal libre hasta chocar con una pieza o el borde). Comienza con Escudo activo (absorbe 1 captura haciendo rebotar al atacante o 1 impacto de habilidad; con la regla de último recurso activa, solo se anula en jaque si el rival no tiene ninguna otra jugada legal para escapar). Acumula Energía Maldita (0-20 PTS) cada vez que él o cualquier ficha aliada captura a un enemigo (+1 Peón, +2 Superpeón, +3 Caballo/Alfil/Grifo/Alfil Dragón, +5 Torre/Canciller, +9 Dama/Emperador, +10 Súper Fichas). Puede lanzar Rojo (5 PTS · acción directa de turno, proyectil máx. 6 casillas con patrón de 4 casillas) o, inmediatamente tras una captura, Azul (10 PTS · 3×3), RCT Heal (15 PTS · restaura Escudo) y Purple (20 PTS · 5×5). Las bajas por habilidades otorgan la mitad de PTS (mín. 1), mientras que las capturas físicas otorgan el 100 %.',
    aiAbilityBonus(piece, r, c, engine) {
      const st = piece.state || {};
      let bonus = 0;
      const shieldEffective =
        st.shield === true && (!engine || engine.isShieldEffectiveAgainstCapture(r, c));
      if (shieldEffective) bonus += 240;
      const energy = Number(st.cursedEnergy) || 0;
      bonus += energy * 16;
      if (energy >= 20) bonus += 150;
      else if (energy >= 10) bonus += 80;
      else if (energy >= 5) bonus += 35;
      return bonus;
    },
    hooks: {
      onBeforeCaptured: 'universalShield',
      onKill: 'gojoCaptureTechnique',
      onTurnStart: null,
      onTurnEnd: null,
    },
    svgBody:
      '<path d="M10 38h25l-2.5-5.5H12.5L10 38z"/><path d="M13 32.5c.8-4.5 2-7.5 3.5-9.5h12c1.5 2 2.7 5 3.5 9.5H13z"/><path d="M14.5 17.5l-2.5-5.5 5 2 2.5-6 3 4.5 3-4.5 2.5 6 5-2-2.5 5.5c-.4 3.5-3.4 6-8 6s-7.6-2.5-8-6z"/><rect x="14.2" y="16.2" width="16.6" height="4.2" rx="1.6" fill="#0f172a" stroke="#38bdf8" stroke-width="1.3"/><circle cx="19" cy="18.3" r="1.25" fill="#38bdf8" stroke="none"/><circle cx="26" cy="18.3" r="1.25" fill="#38bdf8" stroke="none"/><path d="M16.5 27.5c2.2 1.2 9.8 1.2 12 0" fill="none" stroke="#a855f7" stroke-width="1.5"/>',
  },
  M: {
    type: 'M',
    category: 'super',
    id: 'necromancer',
    name: 'El Nigromante',
    value: 13.5,
    capturePoints: 10,
    aiValue: 1350,
    sanCode: 'Nig',
    valueLabel: '13.5 pts (Recompensa: 10)',
    isRoyal: false,
    isCustom: true,
    hasShield: true,
    shieldMaxHp: 1,
    resourceLabel: 'PTS',
    abilities: [
      {
        name: 'Invocación (Soul Vault)',
        cost: '1-5',
        unit: 'PTS',
        summary: 'Acción directa: invoca una ficha enemiga derrotada como Zombi en una casilla vacía a distancia 2×1 (coste = ceil(valor/2)).',
      },
      {
        name: 'Extramove (Post-movimiento)',
        cost: 3,
        unit: 'PTS',
        summary: 'Tras mover al Nigromante, realiza 1 movimiento legal extra con cualquier Zombi aliado.',
      },
      {
        name: 'Dark Sphere (Directo)',
        cost: 5,
        unit: 'PTS',
        summary: 'Rayo de Dama sin saltar piezas: destruye ficha sin Escudo o rompe su Escudo y la controla 1 turno (sin dañar a su bando original).',
      },
      {
        name: 'Launch (Pre/Post-movimiento)',
        cost: 10,
        unit: 'PTS',
        summary: 'Proyecta un Zombi aliado en rango 2×1 en línea recta/diagonal, sacrificándolo en una explosión 3×3.',
      },
      {
        name: 'Revive (Directo)',
        cost: 10,
        unit: 'PTS',
        summary: 'Revive cualquier ficha caída de la partida (aliada o enemiga) como Zombi en una casilla vacía a distancia 2×1.',
      },
      {
        name: 'Magic Shield (Directo)',
        cost: 10,
        unit: 'PTS',
        summary: 'Restaura el Escudo Mágico del Nigromante a 1 HP si estaba roto.',
      },
    ],
    fenChar: 'm',
    defaultState: { magic: 0, maxMagic: 20, shield: true, shieldHp: 1, shieldMaxHp: 1 },
    movementSummary: 'Alfil + Caballo (Princesa) · Escudo Mágico 1 HP · 0-20 PTS',
    description:
      'Maestro de la Nigromancia. Combina deslizamiento diagonal de Alfil + saltos en «L» (2×1) de Caballo por encima de cualquier pieza. Pasiva: Escudo Mágico de 1 HP (absorbe 1 impacto de captura con rebote o de habilidad). Acumula Magia Maldita (0-20 PTS) y almacena en su Soul Vault cada enemigo capturado por él o por cualquier ficha aliada (+1 Peón, +2 Superpeón, +3 Caballo/Alfil/Grifo/Alfil Dragón, +5 Torre/Canciller, +9 Dama/Emperador, +10 Súper Fichas) para invocarlos como Zombis (coste ceil(valor/2)), además de Extramove (3), Dark Sphere (5), Launch (10), Revive (10) y Magic Shield (10). Las bajas por habilidades otorgan la mitad de PTS (mín. 1), mientras que las capturas físicas otorgan el 100 %.',
    hooks: {
      onBeforeCaptured: 'universalShield',
      onKill: null,
      onTurnStart: null,
      onTurnEnd: null,
    },
    svgBody:
      '<path d="M9.5 39h22l-2-5.5h-18L9.5 39z"/><path d="M11.5 33.5c1-5.5 2-9.5 3.5-12.5l-4.5-2.5 5-4c1.2-3.5 3-7 5-8.5 2 1.5 3.8 5 5 8.5l5 4-4.5 2.5c1.5 3 2.5 7 3.5 12.5h-18z"/><path d="M16.5 15.5c1.8 2.4 6.2 2.4 8 0-1.2-3.5-2.6-5.8-4-7-1.4 1.2-2.8 3.5-4 7z" fill="#0f172a"/><circle cx="18.7" cy="14.6" r="1.2" fill="#39ff14" stroke="none"/><circle cx="22.3" cy="14.6" r="1.2" fill="#39ff14" stroke="none"/><path d="M35.5 13v25" fill="none" stroke="#a855f7" stroke-width="2.1"/><circle cx="35.5" cy="9.5" r="3.4" fill="#10b981" stroke="#c084fc" stroke-width="1.4"/><circle cx="35.5" cy="9.5" r="1.3" fill="#ecfdf5" stroke="none"/>',
  },
  V: {
    type: 'V',
    category: 'super',
    id: 'sovereign',
    name: 'El Soberano',
    value: 13.8,
    capturePoints: 10,
    aiValue: 1380,
    sanCode: 'Sob',
    valueLabel: '13.8 pts (Recompensa: 10)',
    isRoyal: false,
    isCustom: true,
    hasShield: true,
    shieldMaxHp: 1,
    resourceLabel: 'PTS',
    abilities: [
      {
        name: 'Ascensión (Directo)',
        cost: 5,
        unit: 'PTS',
        summary: 'Evoluciona una ficha Vanilla aliada en rango 3×3 o salto 2×1 a su Variante y la marca como Exaltada.',
      },
      {
        name: 'Égida Real (PRE / POST-MOVE)',
        cost: 8,
        unit: 'PTS',
        summary:
          'Directo (antes de mover): restaura el Escudo de El Soberano (1 HP). Post-Move (tras mover): otorga 1 HP de Escudo y Exaltado a un aliado adyacente (3×3).',
      },
      {
        name: 'Orden de Asalto (Post-movimiento)',
        cost: 10,
        unit: 'PTS',
        summary: 'Comanda a una ficha aliada Exaltada en rango 3×3 o 2×1 para realizar 1 movimiento o captura inmediata.',
      },
      {
        name: 'Gloria del Imperio (Directo)',
        cost: 20,
        unit: 'PTS',
        summary: 'Onda 5×5 centrada en El Soberano: evoluciona aliados Vanilla, otorga/restaura Escudo y Exalta a todos.',
      },
    ],
    fenChar: 'v',
    defaultState: { authority: 0, maxAuthority: 20, shield: true, shieldHp: 1, shieldMaxHp: 1 },
    movementSummary: 'Dama + Camello 3×1 (sin saltar piezas) · Escudo 1 HP · Exaltación',
    description:
      'Comandante Supremo del tablero. Combina alcance de Dama + saltos largos de Camello (3×1) sin saltar piezas. Comienza con Escudo (1 HP). Pasiva — Soberanía Táctica: toda ficha aliada potenciada queda Exaltada y otorga +1 PTS extra a todas las Súper Fichas aliadas cuando captura un enemigo. Acumula PTS (0-20) con cualquier captura aliada para lanzar Ascensión (5), Égida Real (8, pre/post-mov.), Orden de Asalto (10, post-mov.) y Gloria del Imperio (20, 5×5). Las bajas por habilidades otorgan la mitad de PTS (mín. 1), mientras que las capturas físicas otorgan el 100 %.',
    hooks: {
      onBeforeCaptured: 'universalShield',
      onKill: null,
      onTurnStart: null,
      onTurnEnd: null,
    },
    svgBody:
      '<path d="M9 39h24l-2-5.5H11L9 39z"/><path d="M11 33.5c1.5-5.5 2.5-9.5 3.5-13l-5-3 5.5-2.5L13 8l5.5 5 2.5-7 2.5 7 5.5-5-2 7 5.5 2.5-5 3c1 3.5 2 7.5 3.5 13H11z"/><path d="M15 21.5h12" fill="none" stroke="#f59e0b" stroke-width="1.8"/><circle cx="21" cy="7.5" r="1.7" fill="#fbbf24" stroke="none"/><path d="M36 10v28" fill="none" stroke="#fbbf24" stroke-width="2.1"/><path d="M33 14h6" fill="none" stroke="#fbbf24" stroke-width="1.8"/><circle cx="36" cy="8.5" r="2.6" fill="#fef08a" stroke="#d97706" stroke-width="1.2"/>',
  },
  SP: {
    type: 'SP',
    category: 'variant',
    id: 'super_pawn',
    name: 'Superpeón',
    value: 2.2,
    capturePoints: 2,
    aiValue: 220,
    sanCode: 'SP',
    valueLabel: '2.2 pts (Recompensa: 2)',
    isRoyal: false,
    isCustom: true,
    isVariant: true,
    hasShield: false,
    abilities: [],
    fenChar: 'u',
    movementSummary: 'Avanza y captura al frente y en diagonal (doble desde inicio)',
    description:
      'Variante reforzada del Peón (sin escudo). Avanza 1 casilla al frente o en diagonal frontal, y desde la fila inicial puede avanzar 2 casillas al frente o en diagonal si el camino está libre. Captura tanto en diagonal frontal como en línea recta frontal (1 casilla). Corona al llegar a la última fila.',
    hooks: { onBeforeCaptured: null, onKill: null, onTurnStart: null, onTurnEnd: null },
    svgBody:
      '<path d="M10.5 39.5h24c0-7.5-4.3-12.1-7.4-13.4 1.6-1.3 2.5-3.2 2.5-5.4 0-2.5-1.3-4.6-3.3-5.8L22.5 6l-3.8 8.9c-2 1.2-3.3 3.3-3.3 5.8 0 2.2.9 4.1 2.5 5.4-3.1 1.3-7.4 5.9-7.4 13.4z"/><path d="M17.5 24.5l5 3.2 5-3.2M17.5 29l5 3.2 5-3.2" fill="none"/>',
  },
  JG: {
    type: 'JG',
    category: 'variant',
    id: 'jumping_griffin',
    name: 'Grifo de Salto',
    value: 5.2,
    capturePoints: 3,
    aiValue: 520,
    sanCode: 'Grf',
    valueLabel: '5.2 pts (Recompensa: 3)',
    isRoyal: false,
    isCustom: true,
    isVariant: true,
    hasShield: false,
    abilities: [],
    fenChar: 'j',
    movementSummary: 'Salto Caballo (2×1) + Camello (3×1) saltando piezas',
    description:
      'Variante aérea del Caballo (sin escudo). Combina el salto corto en «L» de Caballo (2×1) y el salto largo de Camello (3×1), saltando libremente por encima de piezas aliadas y enemigas.',
    hooks: { onBeforeCaptured: null, onKill: null, onTurnStart: null, onTurnEnd: null },
    svgBody:
      '<path d="M22 10c9.5 1 15.5 7.5 15.5 29H14.5c0-8.5 9.5-6.5 7.5-21"/><path d="M24 18c.4 2.8-5.3 7-7.8 8.6-2.9 1.9-2.8 4.1-4.8 3.8-1-.9 1.3-2.9 0-2.9-1 0 .2 1.2-1 1.9-1 0-3.9 1-3.9-3.9 0-2 5.8-11.5 5.8-11.5s1.8-1.9 1.9-3.4c-.7-1-.5-2-.5-3 1-1 3 2.4 3 2.4h2s.8-1.9 2.4-2.9c1 0 1 2.9 1 2.9"/><path d="M27 16c4.5-3.5 9.5-5 12-4-1.5 3.5-4.5 6.5-8.5 8.5 3.5-.5 6.5.5 8.5 2-2.5 2.5-6 4-10 4.5" fill="none"/><circle cx="15.5" cy="15.5" r="1.2"/>',
  },
  DB: {
    type: 'DB',
    category: 'variant',
    id: 'dragon_bishop',
    name: 'Alfil Dragón',
    value: 4.8,
    capturePoints: 3,
    aiValue: 480,
    sanCode: 'ADr',
    valueLabel: '4.8 pts (Recompensa: 3)',
    isRoyal: false,
    isCustom: true,
    isVariant: true,
    hasShield: false,
    abilities: [],
    fenChar: 'd',
    movementSummary: 'Alfil diagonal completo + 1 casilla ortogonal',
    description:
      'Variante versátil del Alfil (sin escudo). Combina el deslizamiento diagonal completo del Alfil con el paso de 1 casilla en horizontal o vertical, permitiéndole cambiar el color de sus casillas.',
    hooks: { onBeforeCaptured: null, onKill: null, onTurnStart: null, onTurnEnd: null },
    svgBody:
      '<path d="M9 37c3.4-1 10.1.4 13.5-2 3.4 2.4 10.1 1 13.5 2 0 0 1.6.5 3 2-.7 1-1.6 1-3 .5-3.4-1-10.1.5-13.5-1-3.4 1.5-10.1 0-13.5 1-1.4.5-2.3.5-3-.5 1.4-2 3-2 3-2z"/><path d="M14 33c2.8 2.4 14.2 2.4 17 0 .6-1.6 0-2.2 0-2.2 0-2.6-2.8-4.1-2.8-4.1 6.5-1.7 7.3-12-5.7-16.7-13 4.7-12.2 15-5.7 16.7 0 0-2.8 1.5-2.8 4.1 0 0-.6.6 0 2.2z"/><circle cx="22.5" cy="7.5" r="2.6"/><path d="M22.5 14.5v7M19 18h7M15.5 27.5l3.5-2 3.5 2 3.5-2 3.5 2" fill="none"/>',
  },
  CH: {
    type: 'CH',
    category: 'variant',
    id: 'chancellor',
    name: 'Canciller',
    value: 8.5,
    capturePoints: 5,
    aiValue: 850,
    sanCode: 'Can',
    valueLabel: '8.5 pts (Recompensa: 5)',
    isRoyal: false,
    isCustom: true,
    isVariant: true,
    hasShield: false,
    abilities: [],
    fenChar: 'c',
    movementSummary: 'Torre + Caballo (2×1 saltando piezas)',
    description:
      'Poderosa variante de la Torre (sin escudo). Combina el deslizamiento horizontal y vertical completo de la Torre con los saltos en «L» (2×1) del Caballo por encima de otras piezas.',
    hooks: { onBeforeCaptured: null, onKill: null, onTurnStart: null, onTurnEnd: null },
    svgBody:
      '<path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM13.5 32v-9.5h18V32"/><path d="M11 22.5v-4h4v2h5v-2h5v2h5v-2h4v4H11z"/><path d="M18 18.5c0-4.5 2.5-8.5 7.5-11 2.2 1.8 4.8 4.8 5 9-1.8-.3-3.5.5-4.5 2H18z"/><circle cx="24" cy="12" r="1.1"/>',
  },
  EM: {
    type: 'EM',
    category: 'variant',
    id: 'emperor',
    name: 'Emperador',
    value: 11.5,
    capturePoints: 9,
    aiValue: 1150,
    sanCode: 'Emp',
    valueLabel: '11.5 pts (Recompensa: 9)',
    isRoyal: false,
    isCustom: true,
    isVariant: true,
    hasShield: false,
    abilities: [],
    fenChar: 'e',
    movementSummary: 'Dama completa + Camello (3×1 saltando piezas)',
    description:
      'Variante imperial de la Dama (sin escudo). Combina el alcance completo en línea recta y diagonal de la Dama con los saltos largos de Camello (3×1) por encima de otras piezas.',
    hooks: { onBeforeCaptured: null, onKill: null, onTurnStart: null, onTurnEnd: null },
    svgBody:
      '<path d="M12 8.5c6-3.8 15-3.8 21 0" fill="none"/><circle cx="6.5" cy="14" r="2.2"/><circle cx="14.5" cy="11" r="2.2"/><circle cx="22.5" cy="9.5" r="2.5"/><circle cx="30.5" cy="11" r="2.2"/><circle cx="38.5" cy="14" r="2.2"/><path d="M9 27c8.5-1.5 18.5-1.5 27 0l2.5-11L31 25.5l-.3-12.5-5.2 12-3-13-3 13-5.2-12L14 25.5 6.5 16 9 27z"/><path d="M9 27c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/>',
  },
  SK: {
    type: 'SK',
    category: 'variant',
    id: 'swift_king',
    name: 'Rey Rápido',
    value: 0,
    capturePoints: 0,
    aiValue: 10000,
    sanCode: 'RR',
    valueLabel: 'Invaluable (∞)',
    isRoyal: true,
    isCustom: true,
    isVariant: true,
    hasShield: false,
    abilities: [],
    fenChar: 'w',
    movementSummary: '1 casilla en 8 direcciones + doble paso ortogonal (2 casillas)',
    description:
      'Variante ágil del Rey (cuenta como Rey del bando, admite enroque y jaque mate). Conserva su paso normal de 1 casilla en las 8 direcciones y además puede desplazarse hasta 2 casillas en línea recta ortogonal sin saltar piezas y sin atravesar ni terminar en jaque. Los Reyes ignoran por completo los escudos y capturan directamente.',
    hooks: { onBeforeCaptured: null, onKill: null, onTurnStart: null, onTurnEnd: null },
    svgBody:
      '<path d="M22.5 11.5V6M20 8h5" fill="none"/><path d="M13 13l-5-2 3 4.5M32 13l5-2-3 4.5" fill="none"/><path d="M22.5 25s4.5-7.2 3-10.2c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.2 3 10.2"/><path d="M11 37.5c5.8 3.2 17.2 3.2 23 0v-7.5s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10v8z"/><path d="M11 30.5c5.8-2.8 17.2-2.8 23 0M10 34.5c6.5-2.8 18.5-2.8 25 0" fill="none"/>',
  },
  AW: {
    type: 'AW',
    category: 'anomaly',
    id: 'anomaly_weight',
    name: 'Sabueso Carmesí',
    value: 0,
    capturePoints: 0,
    aiValue: 0,
    sanCode: 'AN',
    valueLabel: 'Neutral · Invulnerable',
    isRoyal: false,
    isCustom: true,
    isAnomaly: true,
    invulnerable: true,
    hasShield: false,
    abilities: [],
    fenChar: 'a',
    movementSummary: 'Rastreador de Valor · 1 casilla hacia la pieza más valiosa movida',
    description:
      'Entidad neutral e invulnerable (bloquea casilla, líneas y enroques). Al activarse compara el valor clásico de la última pieza movida por Blancas y por Negras (P=1, C/A=3, T=5, D=9, R=100) y avanza 1 casilla hacia la más valiosa, devorando cualquier pieza —incluidos Reyes— en la casilla destino.',
    hooks: { onBeforeCaptured: null, onKill: null, onTurnStart: null, onTurnEnd: null },
    comicSvg: `
      <!-- Dorsal black spines -->
      <path d="M62 28 L76 12 L71 33 L88 22 L79 44 L95 39 L83 58" fill="#18181b" stroke="#111" stroke-width="3.2" stroke-linejoin="round"/>
      <!-- Muscular neck & shoulders emerging from bottom-right -->
      <path d="M44 104 C48 80 56 60 72 44 C84 34 96 42 102 64 L102 104 Z" fill="#991b1b" stroke="#111" stroke-width="3.6" stroke-linejoin="round"/>
      <!-- Cel-shaded neck highlight -->
      <path d="M55 102 C58 84 65 67 77 54 C82 50 86 55 86 68 L84 102 Z" fill="#dc2626"/>
      <!-- Lower jaw (gaping wide) -->
      <path d="M56 76 L20 82 L14 72 L48 62 Z" fill="#7f1d1d" stroke="#111" stroke-width="3.4" stroke-linejoin="round"/>
      <!-- Inside throat / dark crimson mouth cavity -->
      <path d="M18 68 C26 52 46 48 64 56 L58 76 L20 78 Z" fill="#2a0709" stroke="#111" stroke-width="3"/>
      <!-- Upper reptilian snout & skull (eyeless crimson predator) -->
      <path d="M10 46 C18 28 42 18 66 24 C80 28 86 42 80 56 L58 58 L20 56 C12 56 8 51 10 46 Z" fill="#dc2626" stroke="#111" stroke-width="3.6" stroke-linejoin="round"/>
      <!-- Flat cel-shade shadow under skull ridge -->
      <path d="M16 48 C30 42 52 42 74 48 L66 56 L18 54 Z" fill="#991b1b"/>
      <!-- Snout nostrils & brow creases -->
      <path d="M22 39 L28 36 M36 33 L46 31 M52 34 L63 36" fill="none" stroke="#111" stroke-width="2.6" stroke-linecap="round"/>
      <!-- Upper razor fangs -->
      <path d="M16 55 L20 67 L25 56 L30 68 L35 56 L41 66 L46 57 L52 64 L56 57" fill="#f8fafc" stroke="#111" stroke-width="2.2" stroke-linejoin="round"/>
      <!-- Lower razor fangs -->
      <path d="M21 75 L25 65 L30 75 L35 66 L40 74 L46 67 L51 74" fill="#f8fafc" stroke="#111" stroke-width="2.2" stroke-linejoin="round"/>
      <!-- Saliva / crimson tongue glint -->
      <path d="M32 70 C40 66 48 66 56 71" fill="none" stroke="#ef4444" stroke-width="3" stroke-linecap="round"/>
    `,
  },
  AS: {
    type: 'AS',
    category: 'anomaly',
    id: 'anomaly_sight',
    name: 'Monstruo Tímido',
    value: 0,
    capturePoints: 0,
    aiValue: 0,
    sanCode: 'AN',
    valueLabel: 'Neutral · Invulnerable',
    isRoyal: false,
    isCustom: true,
    isAnomaly: true,
    invulnerable: true,
    hasShield: false,
    abilities: [],
    fenChar: 'x',
    movementSummary: 'Reactivo a la Visión · Embosca observadoras al azar en cadena ilimitada',
    description:
      'Entidad neutral e invulnerable (bloquea casilla, líneas y enroques). Inmóvil mientras ninguna pieza lo apunte. Si una o más piezas tienen ataque o línea de visión directa sobre su casilla al activarse, elige completamente al azar entre todas las observadoras (incluidos Reyes) y sigue encadenando capturas sin límite hasta que nadie lo mire o devore a un Rey.',
    hooks: { onBeforeCaptured: null, onKill: null, onTurnStart: null, onTurnEnd: null },
    comicSvg: `
      <!-- Emaciated pale torso & bony shoulders emerging from bottom -->
      <path d="M22 104 C24 82 32 72 50 72 C68 72 76 82 78 104 Z" fill="#a1a1aa" stroke="#111" stroke-width="3.4" stroke-linejoin="round"/>
      <path d="M38 74 L42 102 M62 74 L58 102 M44 82 L56 82 M45 90 L55 90" fill="none" stroke="#52525b" stroke-width="2.2" stroke-linecap="round"/>
      <!-- Gaunt pale elongated head -->
      <path d="M32 42 C30 22 38 12 50 12 C62 12 70 22 68 42 C68 62 60 80 50 82 C40 80 32 62 32 42 Z" fill="#e4e4e7" stroke="#111" stroke-width="3.6" stroke-linejoin="round"/>
      <!-- Cel-shade cheek hollows -->
      <path d="M34 44 C36 58 40 70 46 76 C38 72 34 58 34 44 Z" fill="#a1a1aa"/>
      <path d="M66 44 C64 58 60 70 54 76 C62 72 66 58 66 44 Z" fill="#a1a1aa"/>
      <!-- Empty pupil-less white eyes with dark sunken rims -->
      <ellipse cx="42" cy="36" rx="5.2" ry="4.4" fill="#ffffff" stroke="#111" stroke-width="2.6"/>
      <ellipse cx="58" cy="36" rx="5.2" ry="4.4" fill="#ffffff" stroke="#111" stroke-width="2.6"/>
      <!-- Distended screaming vertical mouth -->
      <path d="M40 50 C43 46 57 46 60 50 C62 62 58 76 50 77 C42 76 38 62 40 50 Z" fill="#18181b" stroke="#111" stroke-width="3"/>
      <path d="M43 51 L57 51 M44 72 L56 72" stroke="#d4d4d8" stroke-width="2.4" stroke-linecap="round"/>
      <!-- Long gaunt arms & claws clutching both sides of the head -->
      <path d="M12 104 L16 58 L26 28 L34 26 L28 46 L34 40 L30 56 L24 104 Z" fill="#d4d4d8" stroke="#111" stroke-width="3.4" stroke-linejoin="round"/>
      <path d="M88 104 L84 58 L74 28 L66 26 L72 46 L66 40 L70 56 L76 104 Z" fill="#d4d4d8" stroke="#111" stroke-width="3.4" stroke-linejoin="round"/>
      <!-- Sharp claw tips gripping temples -->
      <path d="M26 28 L33 22 M30 34 L36 30 M74 28 L67 22 M70 34 L64 30" stroke="#111" stroke-width="2.8" stroke-linecap="round"/>
    `,
  },
  AF: {
    type: 'AF',
    category: 'anomaly',
    id: 'anomaly_fracture',
    name: 'Heraldo de la Fisura',
    value: 0,
    capturePoints: 0,
    aiValue: 0,
    sanCode: 'AN',
    valueLabel: 'Neutral · Invulnerable',
    isRoyal: false,
    isCustom: true,
    isAnomaly: true,
    invulnerable: true,
    hasShield: false,
    abilities: [],
    fenChar: 'f',
    movementSummary: 'Pulso Errático · Desplazamiento espectral + Fisura 3×3 (2 marcas destruyen)',
    description:
      'Entidad neutral e invulnerable (bloquea casilla, líneas y enroques). Al activarse se desliza al azar a 1 casilla vacía adyacente (sin volver a su casilla anterior si tiene salida) y libera un pulso de Fisura en su 3×3. Si una pieza ya tenía 1 marca, se quiebra y muere (incluidos Reyes).',
    hooks: { onBeforeCaptured: null, onKill: null, onTurnStart: null, onTurnEnd: null },
    comicSvg: `
      <!-- SCP-4975: Raised bony right arm reaching toward upper-right edge -->
      <path d="M84 58 L95 34 L88 10 L96 10 L102 35 L91 64 Z" fill="#4a4a4a" stroke="#111" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M89 36 L94 14" fill="none" stroke="#666666" stroke-width="1.8" stroke-linecap="round"/>

      <!-- Emaciated skeletal ribcage & torso on the right -->
      <path d="M62 56 C66 46 84 46 90 58 C94 72 91 90 88 104 L62 104 C60 88 59 70 62 56 Z" fill="#4a4a4a" stroke="#111" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
      <!-- Cel-shade torso shadow -->
      <path d="M77 52 C85 52 90 60 90 74 L87 103 L75 103 C77 86 78 68 77 52 Z" fill="#333333"/>
      <!-- Prominent skeletal ribs & sternum -->
      <path d="M74 58 L73 96" fill="none" stroke="#111" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M63 63 C70 61 81 61 88 65 M62 71 C70 69 81 69 88 73 M62 79 C70 77 80 77 87 81 M63 87 C70 85 79 85 86 89 M65 95 C71 93 78 93 84 96" fill="none" stroke="#111" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M65 61 C71 60 77 60 82 62 M64 69 C70 68 76 68 81 70 M64 77 C70 76 76 76 80 78" fill="none" stroke="#666666" stroke-width="1.5" stroke-linecap="round"/>

      <!-- Thin angular left arm bent sharply downward -->
      <path d="M64 60 L48 74 L56 104 L49 104 L41 73 L58 53 Z" fill="#4a4a4a" stroke="#111" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M58 57 L46 73 L52 98" fill="none" stroke="#666666" stroke-width="1.6" stroke-linecap="round"/>

      <!-- Long thick arched & segmented neck curving high over top and drooping forward -->
      <path d="M64 56 C62 34 62 12 45 10 C28 8 22 24 25 46 L40 46 C38 30 41 22 47 23 C54 24 53 38 54 56 Z" fill="#4a4a4a" stroke="#111" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
      <!-- Cel-shade inner neck arch shadow -->
      <path d="M46 19 C54 20 56 36 56 54 L63 54 C62 36 61 18 48 15 Z" fill="#333333"/>
      <!-- Cel-shade upper neck highlight -->
      <path d="M29 38 C28 24 33 13 44 13 C52 13 56 18 58 26" fill="none" stroke="#666666" stroke-width="2.6" stroke-linecap="round"/>
      <!-- Transverse vertebrae wrinkles / folds along the arched neck -->
      <path d="M54 47 L63 46 M54 39 L63 38 M53 31 L62 29 M50 23 L59 19 M44 21 L49 11 M37 23 L37 12 M30 29 L24 22 M27 37 L38 35 M26 43 L39 42" fill="none" stroke="#111" stroke-width="2.1" stroke-linecap="round"/>

      <!-- Avian-skull head tilted downward at end of arched neck -->
      <path d="M18 48 C18 36 28 31 38 34 C46 37 49 46 46 55 C44 61 38 64 31 64 C22 64 17 57 18 48 Z" fill="#4a4a4a" stroke="#111" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
      <!-- Darker charcoal bevel on lower/right skull -->
      <path d="M35 36 C43 39 47 47 44 55 C42 60 36 63 30 62 C36 57 39 47 35 36 Z" fill="#333333"/>
      <!-- Forehead wrinkles above eye sockets -->
      <path d="M23 39 C28 37 35 37 40 40 M25 43 C30 41 35 41 39 43" fill="none" stroke="#111" stroke-width="1.9" stroke-linecap="round"/>
      <!-- Two large oval pitch-black eyeless sockets -->
      <ellipse cx="26" cy="50" rx="5.2" ry="6.2" transform="rotate(-8 26 50)" fill="#0a0a0a" stroke="#111" stroke-width="2.2"/>
      <ellipse cx="38" cy="51" rx="4.6" ry="5.8" transform="rotate(6 38 51)" fill="#0a0a0a" stroke="#111" stroke-width="2.2"/>

      <!-- Long, sharp, striated avian beak pointing vertically straight down -->
      <path d="M23 59 L40 60 L32 95 C31.4 97 29.6 97 29.2 95 Z" fill="#666666" stroke="#111" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <!-- Beak cel-shade right half -->
      <path d="M31.5 60 L40 60 L31.2 95 Z" fill="#333333"/>
      <!-- Beak vertical ridge & striations -->
      <path d="M31.5 60 L30.8 94 M26 67 L36 67 M27 74 L35 74 M28 81 L33.5 81" fill="none" stroke="#111" stroke-width="1.8" stroke-linecap="round"/>
    `,
  },
};

export function getPieceDefinition(type) {
  return PIECE_REGISTRY[type?.toUpperCase()] || null;
}

export function getPieceTypeByFenChar(ch) {
  if (!ch) return null;
  const lower = ch.toLowerCase();
  for (const def of Object.values(PIECE_REGISTRY)) {
    if (def.fenChar === lower) return def.type;
  }
  return ch.toUpperCase();
}

/**
 * Universal shield capability check:
 * Every custom/special piece defaults to `hasShield: true` unless explicitly set to `false`.
 */
export function pieceHasShieldCapability(typeOrDef) {
  const def = typeof typeOrDef === 'string' ? getPieceDefinition(typeOrDef) : typeOrDef;
  if (!def) return false;
  if (typeof def.hasShield === 'boolean') return def.hasShield;
  return Boolean(def.isCustom);
}

/**
 * Creates a stateful piece instance for the board.
 * @param {string} type 'P' | 'N' | 'B' | 'R' | 'Q' | 'K' | 'S' | 'G'
 * @param {'w'|'b'} color
 * @param {{ hasMoved?: boolean, state?: Record<string, any>, id?: string }} [overrides]
 */
export function createPieceInstance(type, color, overrides = {}) {
  const upper = type.toUpperCase();
  const def = PIECE_REGISTRY[upper];
  const baseState = def?.defaultState ? structuredClone(def.defaultState) : {};
  if (pieceHasShieldCapability(def) && !('shield' in baseState)) {
    baseState.shield = true;
  }
  const mergedState = overrides.state
    ? { ...baseState, ...structuredClone(overrides.state) }
    : baseState;

  return {
    id: overrides.id || `${color}${upper}_${nextPieceUid++}`,
    type: upper,
    color,
    hasMoved: Boolean(overrides.hasMoved),
    state: mergedState,
  };
}

function getStyleColors(color, styleId) {
  const isWhite = color === 'w';
  if (styleId === 'high-contrast') {
    return {
      fill: isWhite ? '#ffffff' : '#111111',
      stroke: isWhite ? '#000000' : '#ffffff',
      strokeWidth: '2.5',
      lineCap: 'round',
      lineJoin: 'round',
    };
  }
  if (styleId === 'classic') {
    return {
      fill: isWhite ? '#f8f4e8' : '#2a2623',
      stroke: isWhite ? '#231f20' : '#d6cfc2',
      strokeWidth: '1.6',
      lineCap: 'round',
      lineJoin: 'round',
    };
  }
  // 'neo'
  return {
    fill: isWhite ? '#ffffff' : '#312e2b',
    stroke: isWhite ? '#312e2b' : '#181614',
    strokeWidth: '1.4',
    lineCap: 'round',
    lineJoin: 'round',
  };
}

export function createAnomalySvgElement(anomalyIdOrType) {
  const key =
    anomalyIdOrType === 'anomaly_weight' || anomalyIdOrType === 'AW'
      ? 'AW'
      : anomalyIdOrType === 'anomaly_sight' || anomalyIdOrType === 'AS'
        ? 'AS'
        : 'AF';
  const def = PIECE_REGISTRY[key];
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  svg.setAttribute('preserveAspectRatio', 'xMidYMax slice');
  svg.setAttribute('class', `piece-svg anomaly-svg is-anomaly-${def.id}`);
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = def.comicSvg || '';
  return svg;
}

/**
 * Creates an SVG DOM element for either a piece instance ({ type, color })
 * or a shorthand code ('wK', 'bP').
 */
export function createPieceSvgElement(pieceOrCode, styleId = 'neo') {
  const isObj = pieceOrCode && typeof pieceOrCode === 'object';
  const isZombie = Boolean(isObj && pieceOrCode.state?.isZombie);
  const rawColor = typeof pieceOrCode === 'string' ? pieceOrCode[0] : pieceOrCode?.color;
  // Zombies preserve their original piece silhouette AND original color!
  const renderColor = isZombie ? pieceOrCode.state.originalColor || rawColor : rawColor;
  const type = (typeof pieceOrCode === 'string' ? pieceOrCode[1] : pieceOrCode?.type)?.toUpperCase();
  const def = PIECE_REGISTRY[type] || PIECE_REGISTRY.P;

  if (def.isAnomaly) {
    return createAnomalySvgElement(type);
  }
  const palette = getStyleColors(renderColor, styleId);

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 45 45');
  svg.setAttribute(
    'class',
    `piece-svg piece-style-${styleId}${isZombie ? ' is-zombie-svg' : ''}`
  );
  svg.setAttribute('aria-hidden', 'true');

  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.setAttribute('fill', palette.fill);
  g.setAttribute('stroke', palette.stroke);
  g.setAttribute('stroke-width', palette.strokeWidth);
  g.setAttribute('stroke-linecap', palette.lineCap);
  g.setAttribute('stroke-linejoin', palette.lineJoin);
  g.innerHTML = def.svgBody;
  svg.appendChild(g);

  // Necromantic overlay on Zombies: dark body cracks + glowing neon-green eyes (#39ff14)
  if (isZombie) {
    const zOverlay = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    zOverlay.setAttribute('class', 'zombie-svg-overlay');
    zOverlay.innerHTML = `
      <path d="M17 24l3 3.5-1.8 4.2M28 23.5l-2.8 3.2 2.1 4" fill="none" stroke="#0f172a" stroke-width="1.35" stroke-linecap="round" opacity="0.88"/>
      <circle cx="19.2" cy="17.2" r="1.75" fill="#39ff14" stroke="#052e16" stroke-width="0.6"/>
      <circle cx="25.8" cy="17.2" r="1.75" fill="#39ff14" stroke="#052e16" stroke-width="0.6"/>
    `;
    svg.appendChild(zOverlay);
  }

  return svg;
}

/**
 * Stylized framed portrait SVG for Satoru Gojo's side panel header.
 */
export function createGojoPortraitSvg() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `
    <defs>
      <linearGradient id="gojo-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0f172a"/>
        <stop offset="55%" stop-color="#1e1b4b"/>
        <stop offset="100%" stop-color="#0c4a6e"/>
      </linearGradient>
      <radialGradient id="gojo-eye-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#e0f2fe"/>
        <stop offset="55%" stop-color="#38bdf8"/>
        <stop offset="100%" stop-color="#0284c7" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="64" height="64" rx="10" fill="url(#gojo-bg)"/>
    <circle cx="32" cy="28" r="22" fill="rgba(56,189,248,0.14)"/>
    <!-- Coat / High Collar -->
    <path d="M12 64c2-11 9-17 20-17s18 6 20 17z" fill="#0f172a" stroke="#38bdf8" stroke-width="1.2"/>
    <path d="M23 47l9 6 9-6" fill="none" stroke="#64748b" stroke-width="1.5"/>
    <!-- Neck & Face -->
    <path d="M22 30c0 9 4.5 16 10 16s10-7 10-16v-4H22v4z" fill="#f1f5f9"/>
    <!-- Spiky White Hair -->
    <path d="M15 28l-2-10 7 3 2-11 6 6 4-10 4 10 6-6 2 11 7-3-2 10-6-4-4 3-7-2-7 2-4-3z" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1"/>
    <!-- Iconic Blindfold & Six Eyes Glow -->
    <rect x="19" y="25" width="26" height="8.5" rx="2.5" fill="#090d16" stroke="#38bdf8" stroke-width="1.1"/>
    <circle cx="26.5" cy="29.2" r="4.2" fill="url(#gojo-eye-glow)"/>
    <circle cx="37.5" cy="29.2" r="4.2" fill="url(#gojo-eye-glow)"/>
    <circle cx="26.5" cy="29.2" r="1.5" fill="#e0f2fe"/>
    <circle cx="37.5" cy="29.2" r="1.5" fill="#e0f2fe"/>
    <!-- Confident smirk -->
    <path d="M28 39.5c2.2 1.4 5.8 1.4 8 0" fill="none" stroke="#475569" stroke-width="1.4" stroke-linecap="round"/>
  `;
  return svg;
}

/**
 * Stylized framed portrait SVG for El Nigromante's side panel header.
 */
export function createNecromancerPortraitSvg() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `
    <defs>
      <linearGradient id="necro-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#052e16"/>
        <stop offset="50%" stop-color="#1e1b4b"/>
        <stop offset="100%" stop-color="#0f172a"/>
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="10" fill="url(#necro-bg)"/>
    <path d="M12 58c3-14 8-22 12-26l-6-4 7-6c2-7 4.5-12 7-15 2.5 3 5 8 7 15l7 6-6 4c4 4 9 12 12 26H12z" fill="#18181b" stroke="#a855f7" stroke-width="1.6"/>
    <path d="M23 26c3 4 15 4 18 0-2-7-5-11-9-14-4 3-7 7-9 14z" fill="#020617"/>
    <circle cx="27.5" cy="24.5" r="2.6" fill="#39ff14"/>
    <circle cx="36.5" cy="24.5" r="2.6" fill="#39ff14"/>
    <circle cx="52" cy="14" r="4.5" fill="#10b981" stroke="#c084fc" stroke-width="1.6"/>
    <line x1="52" y1="19" x2="52" y2="58" stroke="#a855f7" stroke-width="2.4" stroke-linecap="round"/>
  `;
  return svg;
}

/**
 * Stylized framed portrait SVG for El Soberano's side panel header.
 */
export function createSovereignPortraitSvg() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `
    <defs>
      <linearGradient id="sov-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#451a03"/>
        <stop offset="55%" stop-color="#1e1b4b"/>
        <stop offset="100%" stop-color="#0f172a"/>
      </linearGradient>
    </defs>
    <rect width="64" height="64" rx="10" fill="url(#sov-bg)"/>
    <path d="M12 60c3-14 8-21 20-21s17 7 20 21H12z" fill="#7c2d12" stroke="#fbbf24" stroke-width="1.5"/>
    <path d="M16 32l-3-16 10 8 9-14 9 14 10-8-3 16H16z" fill="#fbbf24" stroke="#fef08a" stroke-width="1.4"/>
    <circle cx="32" cy="12" r="2.6" fill="#fef08a"/>
    <rect x="20" y="33" width="24" height="5" rx="2" fill="#f59e0b"/>
    <circle cx="27" cy="43" r="2" fill="#fef08a"/>
    <circle cx="37" cy="43" r="2" fill="#fef08a"/>
  `;
  return svg;
}

/**
 * Stylized framed portrait SVG for Ryomen Sukuna's side panel header,
 * embedding the official board SVG icon of Sukuna.
 */
export function createSukunaPortraitSvg(color = 'w') {
  const def = PIECE_REGISTRY.S;
  const isWhite = color !== 'b';
  const fill = isWhite ? '#f8fafc' : '#1f1919';
  const stroke = isWhite ? '#7f1d1d' : '#fca5a5';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `
    <defs>
      <radialGradient id="sukuna-bg" cx="50%" cy="42%" r="65%">
        <stop offset="0%" stop-color="#991b1b"/>
        <stop offset="58%" stop-color="#450a0a"/>
        <stop offset="100%" stop-color="#18080a"/>
      </radialGradient>
    </defs>
    <rect width="64" height="64" rx="10" fill="url(#sukuna-bg)"/>
    <g transform="translate(7.5, 7.5) scale(1.09)" fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
      ${def?.svgBody || ''}
    </g>
  `;
  return svg;
}
