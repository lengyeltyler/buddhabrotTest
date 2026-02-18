const c = document.getElementById('c'), x = c.getContext('2d');
const w = 420, h = 420, size = w * h;
const redCounts = new Uint32Array(size);
const greenCounts = new Uint32Array(size);
const blueCounts = new Uint32Array(size);
let maxRed = 0, maxGreen = 0, maxBlue = 0;

function hashSeed(str, salt) {
  let h = (2166136261 ^ salt) >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const h1 = hashSeed(seed, 0);
const h2 = hashSeed(seed, 0x9e3779b9);
const h3 = hashSeed(seed, 0x85ebca6b);

const bailoutBand = (h1 + h2) % 3;
const bailoutRand = h2 / 4294967295;
const bailout = bailoutBand === 0
  ? 2 + bailoutRand * 98
  : bailoutBand === 1
    ? 100 + bailoutRand * 4900
    : 5000 + bailoutRand * 15000;
const maxIterations = 200 + (h2 % 1801); // 200 .. 2000

const redLimit = 120 + (h1 % Math.max(1, maxIterations - 119));
const greenCap = Math.max(80, Math.floor(maxIterations * 0.72));
const greenLimit = 60 + (h2 % Math.max(1, greenCap - 59));
const blueCap = Math.max(40, Math.floor(maxIterations * 0.5));
const blueLimit = 35 + (h3 % Math.max(1, blueCap - 34));

const redGain = 0.8 + ((h2 >>> 9) % 160) / 100;
const greenGain = 0.8 + ((h3 >>> 11) % 160) / 100;
const blueGain = 0.8 + ((h1 >>> 13) % 160) / 100;
const gamma = 0.5 + ((h3 >>> 21) % 35) / 100;

const samplesPerFrame = Math.min(
  700,
  Math.max(60, Math.floor((140000 / maxIterations) / (0.7 + Math.log10(bailout + 1)) + (h3 % 120)))
);

let rng = (h1 ^ h2 ^ h3) >>> 0;
const rnd = () => ((rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) / 4294967296);

window.__buddhabrotTraits = {
  bailoutBand,
  bailout,
  maxIterations,
  redLimit,
  greenLimit,
  blueLimit,
  redGain,
  greenGain,
  blueGain
};

function draw() {
  for (let i = 0; i < samplesPerFrame; i++) {
    const nx = rnd() * 3 - 2;
    const ny = rnd() * 3 - 1.5;

    const pathX = [];
    const pathY = [];
    let zx = 0, zy = 0, escaped = false;

    for (let j = 0; j < maxIterations; j++) {
      const tx = zx * zx - zy * zy + nx;
      zy = 2 * zx * zy + ny;
      zx = tx;
      pathX.push(zx);
      pathY.push(zy);
      if (zx * zx + zy * zy > bailout) {
        escaped = true;
        break;
      }
    }

    if (!escaped) continue;

    for (let k = 0; k < pathX.length; k++) {
      const px = (pathX[k] + 2) * w / 3;
      const py = (pathY[k] + 1.5) * h / 3;
      if (px < 0 || px >= w || py < 0 || py >= h) continue;

      const idx = (0 | py) * w + (0 | px);

      if (k <= redLimit) {
        const v = ++redCounts[idx];
        if (v > maxRed) maxRed = v;
      }
      if (k <= greenLimit) {
        const v = ++greenCounts[idx];
        if (v > maxGreen) maxGreen = v;
      }
      if (k <= blueLimit) {
        const v = ++blueCounts[idx];
        if (v > maxBlue) maxBlue = v;
      }
    }
  }

  const rDen = maxRed || 1;
  const gDen = maxGreen || 1;
  const bDen = maxBlue || 1;
  const img = x.createImageData(w, h);

  for (let i = 0; i < size; i++) {
    const r = Math.pow(redCounts[i] / rDen, gamma) * 255 * redGain;
    const g = Math.pow(greenCounts[i] / gDen, gamma) * 255 * greenGain;
    const b = Math.pow(blueCounts[i] / bDen, gamma) * 255 * blueGain;

    img.data[i * 4] = Math.min(255, r);
    img.data[i * 4 + 1] = Math.min(255, g);
    img.data[i * 4 + 2] = Math.min(255, b);
    img.data[i * 4 + 3] = 255;
  }

  x.putImageData(img, 0, 0);
  requestAnimationFrame(draw);
}

draw();
