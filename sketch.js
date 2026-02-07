// ── Presets ──────────────────────────────────────────────────────
const PRESETS = {
  wispy: {
    label: 'Wispy',
    layers: 3,
    streaks: [10, 20],
    dropSpacing: 50,
    baseSize: [10, 25],
    stretchXEnd: 7,
    alpha: 0.7,
    hueShift: 10,
    brightnessBase: [40, 70],
    scaleYRange: [0, 2.5],
    jitter: 3,
  },
  lush: {
    label: 'Lush',
    layers: 4,
    streaks: [20, 50],
    dropSpacing: 30,
    baseSize: [20, 40],
    stretchXEnd: 5,
    alpha: 0.9,
    hueShift: 0,
    brightnessBase: [30, 60],
    scaleYRange: [0, 4],
    jitter: 5,
  },
  dense: {
    label: 'Dense',
    layers: 5,
    streaks: [45, 80],
    dropSpacing: 15,
    baseSize: [25, 50],
    stretchXEnd: 3,
    alpha: 0.95,
    hueShift: -5,
    brightnessBase: [20, 50],
    scaleYRange: [0.5, 5],
    jitter: 6,
  },
};

// ── State ────────────────────────────────────────────────────────
let drops = [];
let spawnIndex = 0;
let activeDrops = [];  // drops currently fading in
let animStartFrame = 0;
let totalFrames = 0;
let buf;      // permanent buffer for fully-materialized drops
let fadeBuf;  // temporary buffer for fading-in drops (cleared each frame)
let buttons = {};
let activePreset = 'lush';
const TARGET_SECONDS = 12;
const FADE_FRAMES = 30; // ~0.5 seconds per drop fade-in

// ── 2D Affine Transform helpers ─────────────────────────────────
// Matrix as {a, b, c, d, tx, ty}
// Transforms point: newX = a*x + c*y + tx, newY = b*x + d*y + ty

function matIdentity() {
  return { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
}

function matMultiply(m1, m2) {
  return {
    a:  m1.a * m2.a  + m1.c * m2.b,
    b:  m1.b * m2.a  + m1.d * m2.b,
    c:  m1.a * m2.c  + m1.c * m2.d,
    d:  m1.b * m2.c  + m1.d * m2.d,
    tx: m1.a * m2.tx + m1.c * m2.ty + m1.tx,
    ty: m1.b * m2.tx + m1.d * m2.ty + m1.ty,
  };
}

function matTranslate(m, x, y) {
  return matMultiply(m, { a: 1, b: 0, c: 0, d: 1, tx: x, ty: y });
}

function matRotate(m, angle) {
  let cs = Math.cos(angle), sn = Math.sin(angle);
  return matMultiply(m, { a: cs, b: sn, c: -sn, d: cs, tx: 0, ty: 0 });
}

function matScale(m, sx, sy) {
  return matMultiply(m, { a: sx, b: 0, c: 0, d: sy, tx: 0, ty: 0 });
}

function matTransformPoint(m, x, y) {
  return [m.a * x + m.c * y + m.tx, m.b * x + m.d * y + m.ty];
}

// ── Easing ───────────────────────────────────────────────────────
function easeInOutSine(t) {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

// ── p5 lifecycle ─────────────────────────────────────────────────
function setup() {
  let canvas = createCanvas(600, 600);
  canvas.parent('canvas-container');
  colorMode(HSB, 360, 100, 100, 1.0);
  noStroke();

  buf = createGraphics(600, 600);
  buf.colorMode(HSB, 360, 100, 100, 1.0);
  buf.noStroke();

  fadeBuf = createGraphics(600, 600);
  fadeBuf.colorMode(HSB, 360, 100, 100, 1.0);
  fadeBuf.noStroke();

  let btnContainer = select('#btn-container');
  for (let key of ['wispy', 'lush', 'dense']) {
    let b = createButton(PRESETS[key].label);
    b.parent(btnContainer);
    b.addClass('preset-btn');
    b.mousePressed(() => generate(key));
    buttons[key] = b;
  }

  generate('lush');
}

function draw() {
  let elapsed = frameCount - animStartFrame;
  let linearProgress = constrain(elapsed / totalFrames, 0, 1);
  let easedProgress = easeInOutSine(linearProgress);
  let targetSpawn = Math.floor(easedProgress * drops.length);

  // Spawn new drops into the active (fading-in) pool
  while (spawnIndex < targetSpawn && spawnIndex < drops.length) {
    activeDrops.push({ drop: drops[spawnIndex], birthFrame: frameCount });
    spawnIndex++;
  }

  // Graduate fully-faded drops to the permanent buffer
  let stillActive = [];
  for (let entry of activeDrops) {
    let age = frameCount - entry.birthFrame;
    if (age >= FADE_FRAMES) {
      drawDrop(buf, entry.drop, entry.drop.alpha);
    } else {
      stillActive.push(entry);
    }
  }
  activeDrops = stillActive;

  // Draw fading-in drops to temporary buffer (cleared each frame)
  fadeBuf.clear();
  for (let entry of activeDrops) {
    let age = frameCount - entry.birthFrame;
    let t = age / FADE_FRAMES;
    // Ease the fade-in for a softer appearance
    let fadeAlpha = entry.drop.alpha * t * t;
    drawDrop(fadeBuf, entry.drop, fadeAlpha);
  }

  // Composite: background → permanent drops → fading drops
  background(240);
  image(buf, 0, 0);
  image(fadeBuf, 0, 0);

  if (spawnIndex >= drops.length && activeDrops.length === 0) {
    noLoop();
  }
}

function drawDrop(g, d, alpha) {
  g.fill(d.hue, 80, d.brightness, alpha);
  g.beginShape();
  g.vertex(d.vx, d.vy);
  g.bezierVertex(d.c1x, d.c1y, d.c2x, d.c2y, d.vx, d.vy);
  g.endShape(CLOSE);
}

// ── Generation ───────────────────────────────────────────────────
function generate(presetKey) {
  activePreset = presetKey;
  drops = [];
  spawnIndex = 0;
  activeDrops = [];

  for (let key in buttons) {
    if (key === presetKey) buttons[key].addClass('active');
    else buttons[key].removeClass('active');
  }

  let p = PRESETS[presetKey];

  buf.clear();
  buf.resetMatrix();
  buf.background(240);
  fadeBuf.clear();

  // Build drops with baked-in transforms
  let mat = matIdentity();

  for (let i = 0; i < p.layers; i++) {
    let numStreaks = random(p.streaks[0], p.streaks[1]);
    collectStreakSet(numStreaks, 0, height / 2, [50, width - 200], [200, 500], [1, 0.2], 200, 100, p, mat);

    // Accumulate transform for next layer
    if (i < p.layers - 1) {
      mat = matTranslate(mat, width / 2, height / 2);
      mat = matRotate(mat, random(-PI / 8, PI / 8));
      mat = matScale(mat, random(-1.5, -0.5), random(p.scaleYRange[0], p.scaleYRange[1]));
      mat = matTranslate(mat, -width / 2, -height / 2);
      mat = matTranslate(mat, random(-100, 100), random(-100, 100));
    }
  }

  // Shuffle drops for organic, non-sequential appearance
  shuffleArray(drops);

  // Calculate animation timing
  totalFrames = TARGET_SECONDS * 60;
  animStartFrame = frameCount;

  loop();
}

function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    let j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

// ── Pre-computation with transform baking ────────────────────────
function collectStreakSet(numStreaks, startYRange, endYRange, startXRange, horizontalLengthRange, lengthAdjustmentRange, controlXOffset, controlYOffset, p, mat) {
  for (let i = 0; i < numStreaks; i++) {
    let verticalPosition = map(i, 0, numStreaks, startYRange, endYRange);
    let phaseOffset = map(i, 0, numStreaks, 0, TWO_PI);
    let horizontalLength = map(verticalPosition, startYRange, endYRange, horizontalLengthRange[0], horizontalLengthRange[1]);
    let lengthAdjustment = map(i, 0, numStreaks, lengthAdjustmentRange[0], lengthAdjustmentRange[1]);
    let startX = map(i, 0, numStreaks, startXRange[0], startXRange[1]);
    horizontalLength *= lengthAdjustment;

    collectStreak(startX, verticalPosition, controlXOffset, controlYOffset, horizontalLength, 100, phaseOffset, p, mat);
  }
}

function collectStreak(startX, startY, controlXOffset, controlYOffset, endXOffset, endYOffset, phase, p, mat) {
  let controlX = startX + controlXOffset;
  let controlY = startY + controlYOffset + sin(phase) * 50;
  let endX = startX + endXOffset;
  let endY = startY + endYOffset + sin(phase + PI / 2) * 50;

  let numDrops = int(dist(startX, startY, endX, endY) / p.dropSpacing);

  for (let t = 0; t <= 1; t += 1 / max(1, numDrops)) {
    let x = bezierPoint(startX, controlX, controlX, endX, t);
    let y = bezierPoint(startY, controlY, controlY, endY, t);

    let cycle = sin(phase + t * TWO_PI);
    let baseSize = lerp(p.baseSize[0], p.baseSize[1], (cycle + 1) / 2);
    let stretchX = lerp(1, p.stretchXEnd, t);
    let stretchY = lerp(1, 0.5, t) * map(cycle, -1, 1, 0.5, 1.5);
    let hue = lerp(0, 10, t) + map(cycle, -1, 1, -20, 20) + p.hueShift;
    let brightness = map(startY, 0, height, p.brightnessBase[0], p.brightnessBase[1]) + map(cycle, -1, 1, -20, 20);

    let j1x = random(-p.jitter, p.jitter);
    let j1y = random(-p.jitter, p.jitter);
    let j2x = random(-p.jitter, p.jitter);
    let j2y = random(-p.jitter, p.jitter);

    // Compute absolute vertex coordinates in local space
    let lv = [x, y];
    let lc1 = [x - baseSize * stretchX + j1x, y - baseSize * stretchY + j1y];
    let lc2 = [x + baseSize * stretchX + j2x, y + baseSize * stretchY + j2y];

    // Transform through the cumulative matrix
    let tv = matTransformPoint(mat, lv[0], lv[1]);
    let tc1 = matTransformPoint(mat, lc1[0], lc1[1]);
    let tc2 = matTransformPoint(mat, lc2[0], lc2[1]);

    drops.push({
      vx: tv[0], vy: tv[1],
      c1x: tc1[0], c1y: tc1[1],
      c2x: tc2[0], c2y: tc2[1],
      hue, brightness, alpha: p.alpha,
    });
  }
}
