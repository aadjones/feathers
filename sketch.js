// ── Presets ──────────────────────────────────────────────────────
// Spatial values are in "design units" (based on a 600px reference canvas).
// They get multiplied by a scale factor at generation time.
const PRESETS = {
  wispy: {
    label: 'Wispy',
    layers: 3,
    streaks: [10, 20],
    dropSpacing: 50,
    baseSize: [10, 25],
    stretchXEnd: 7,
    alpha: 0.7,
    saturation: 70,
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
    saturation: 80,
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
    saturation: 90,
    hueShift: -5,
    brightnessBase: [20, 50],
    scaleYRange: [0.5, 5],
    jitter: 6,
  },
};

// ── Constants ────────────────────────────────────────────────────
const REFERENCE_SIZE = 600; // design reference canvas size
const TARGET_SECONDS = 12;
const FADE_FRAMES = 30;    // ~0.5s per-drop fade-in at 60fps

// ── State ────────────────────────────────────────────────────────
let drops = [];
let spawnIndex = 0;
let activeDrops = [];
let animStartFrame = 0;
let totalFrames = 0;
let buf;
let fadeBuf;
let buttons = {};
let activePreset = 'lush';
let s = 1; // spatial scale factor
let paused = false;
let animDone = false;
let introActive = true;

// ── 2D Affine Transform helpers ─────────────────────────────────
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
  let canvas = createCanvas(windowWidth, windowHeight);
  canvas.parent('canvas-container');
  colorMode(HSB, 360, 100, 100, 1.0);
  noStroke();

  createBuffers();

  let btnContainer = select('#btn-container');
  for (let key of ['wispy', 'lush', 'dense']) {
    let b = createButton(PRESETS[key].label);
    b.parent(btnContainer);
    b.addClass('preset-btn');
    b.mousePressed(() => generate(key));
    buttons[key] = b;
  }

  // Show intro; wait for user to enter
  background(240);
  noLoop();

  select('#enter-btn').mousePressed(() => {
    introActive = false;
    select('#intro').addClass('hidden');
    generate('lush');
  });
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  createBuffers();
  if (!introActive) generate(activePreset);
}

function createBuffers() {
  buf = createGraphics(width, height);
  buf.colorMode(HSB, 360, 100, 100, 1.0);
  buf.noStroke();

  fadeBuf = createGraphics(width, height);
  fadeBuf.colorMode(HSB, 360, 100, 100, 1.0);
  fadeBuf.noStroke();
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
    let fadeAlpha = entry.drop.alpha * t * t;
    drawDrop(fadeBuf, entry.drop, fadeAlpha);
  }

  // Composite
  background(240);
  image(buf, 0, 0);
  image(fadeBuf, 0, 0);

  if (spawnIndex >= drops.length && activeDrops.length === 0) {
    animDone = true;
    noLoop();
    buttons[activePreset].addClass('pulse');
  }
}

function drawDrop(g, d, alpha) {
  g.fill(d.hue, d.saturation, d.brightness, alpha);
  g.beginShape();
  g.vertex(d.vx, d.vy);
  g.bezierVertex(d.c1x, d.c1y, d.c2x, d.c2y, d.vx, d.vy);
  g.endShape(CLOSE);
}

// ── Keyboard controls ────────────────────────────────────────────
function keyPressed() {
  if (introActive) return;
  if (key === ' ' && !animDone) {
    paused = !paused;
    if (paused) {
      noLoop();
    } else {
      loop();
    }
    return false; // prevent page scroll
  }
  if (key === 's' || key === 'S') {
    let stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    saveCanvas('feather-' + stamp, 'png');
  }
}

// ── Generation ───────────────────────────────────────────────────
function generate(presetKey) {
  activePreset = presetKey;
  drops = [];
  spawnIndex = 0;
  activeDrops = [];
  paused = false;
  animDone = false;
  s = Math.min(width, height) / REFERENCE_SIZE;

  for (let key in buttons) {
    buttons[key].removeClass('pulse');
    if (key === presetKey) {
      buttons[key].addClass('active');
      buttons[key].html(PRESETS[key].label + ' ↻');
    } else {
      buttons[key].removeClass('active');
      buttons[key].html(PRESETS[key].label);
    }
  }

  let p = PRESETS[presetKey];

  buf.clear();
  buf.resetMatrix();
  buf.background(240);
  fadeBuf.clear();

  // Build drops with baked-in transforms.
  // All spatial constants are from the 600px reference design, scaled by s.
  let mat = matIdentity();

  for (let i = 0; i < p.layers; i++) {
    let numStreaks = random(p.streaks[0], p.streaks[1]);

    collectStreakSet(numStreaks, p, mat);

    if (i < p.layers - 1) {
      mat = matTranslate(mat, width / 2, height / 2);
      mat = matRotate(mat, random(-PI / 8, PI / 8));
      mat = matScale(mat, random(-1.5, -0.5), random(p.scaleYRange[0], p.scaleYRange[1]));
      mat = matTranslate(mat, -width / 2, -height / 2);
      mat = matTranslate(mat, random(-100 * s, 100 * s), random(-100 * s, 100 * s));
    }
  }

  shuffleArray(drops);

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

// ── Pre-computation ──────────────────────────────────────────────
function collectStreakSet(numStreaks, p, mat) {
  let startYMin = 0;
  let startYMax = height / 2;
  let startXMin = 50 * s;
  let startXMax = width - 200 * s;
  let lengthMin = 200 * s;
  let lengthMax = 500 * s;
  let controlXOff = 200 * s;
  let controlYOff = 100 * s;

  for (let i = 0; i < numStreaks; i++) {
    let verticalPos = map(i, 0, numStreaks, startYMin, startYMax);
    let phase = map(i, 0, numStreaks, 0, TWO_PI);
    let hLength = map(verticalPos, startYMin, startYMax, lengthMin, lengthMax);
    let lengthAdj = map(i, 0, numStreaks, 1, 0.2);
    let startX = map(i, 0, numStreaks, startXMin, startXMax);
    hLength *= lengthAdj;

    collectStreak(startX, verticalPos, controlXOff, controlYOff, hLength, 100 * s, phase, p, mat);
  }
}

function collectStreak(startX, startY, controlXOff, controlYOff, endXOff, endYOff, phase, p, mat) {
  let waveAmp = 50 * s;
  let controlX = startX + controlXOff;
  let controlY = startY + controlYOff + sin(phase) * waveAmp;
  let endX = startX + endXOff;
  let endY = startY + endYOff + sin(phase + PI / 2) * waveAmp;

  let spacing = p.dropSpacing * s;
  let numDrops = int(dist(startX, startY, endX, endY) / spacing);

  for (let t = 0; t <= 1; t += 1 / max(1, numDrops)) {
    let x = bezierPoint(startX, controlX, controlX, endX, t);
    let y = bezierPoint(startY, controlY, controlY, endY, t);

    let cycle = sin(phase + t * TWO_PI);
    let baseSize = lerp(p.baseSize[0], p.baseSize[1], (cycle + 1) / 2) * s;
    let stretchX = lerp(1, p.stretchXEnd, t);
    let stretchY = lerp(1, 0.5, t) * map(cycle, -1, 1, 0.5, 1.5);
    let hue = lerp(0, 10, t) + map(cycle, -1, 1, -20, 20) + p.hueShift;
    let brightness = map(startY, 0, height, p.brightnessBase[0], p.brightnessBase[1]) + map(cycle, -1, 1, -20, 20);

    let jitter = p.jitter * s;
    let j1x = random(-jitter, jitter);
    let j1y = random(-jitter, jitter);
    let j2x = random(-jitter, jitter);
    let j2y = random(-jitter, jitter);

    // Absolute vertex coordinates in local (pre-transform) space
    let c1x = x - baseSize * stretchX + j1x;
    let c1y = y - baseSize * stretchY + j1y;
    let c2x = x + baseSize * stretchX + j2x;
    let c2y = y + baseSize * stretchY + j2y;

    // Bake in the cumulative layer transform
    let tv  = matTransformPoint(mat, x, y);
    let tc1 = matTransformPoint(mat, c1x, c1y);
    let tc2 = matTransformPoint(mat, c2x, c2y);

    drops.push({
      vx: tv[0],   vy: tv[1],
      c1x: tc1[0], c1y: tc1[1],
      c2x: tc2[0], c2y: tc2[1],
      hue, saturation: p.saturation, brightness, alpha: p.alpha,
    });
  }
}
