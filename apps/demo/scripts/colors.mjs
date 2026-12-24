// CSS colors as numbers, for matching a measured color to a look's variables (look-colors.mjs): parse
// a literal, composite it over a background, and measure how far apart two colors look (OKLab).

const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

/** A number with an optional `%` (of `scale`) or `deg`. */
function num(token, scale = 1) {
  if (token === "none") return 0;
  if (token.endsWith("%")) return (Number.parseFloat(token) / 100) * scale;
  if (token.endsWith("deg")) return Number.parseFloat(token);
  return Number.parseFloat(token);
}

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function oklabToSrgb(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    gam(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    gam(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    gam(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

/** CIE Lab (D50), as `lab()` and `lch()` are, to sRGB. */
function labToSrgb(L, a, b) {
  const fy = (L + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;
  const e = 216 / 24389;
  const k = 24389 / 27;
  const inv = (f) => (f ** 3 > e ? f ** 3 : (116 * f - 16) / k);
  const X = (inv(fx) * 0.3457) / 0.3585;
  const Y = L > k * e ? fy ** 3 : L / k;
  const Z = (inv(fz) * (1 - 0.3457 - 0.3585)) / 0.3585;
  // D50 to D65 (Bradford), then XYZ to linear sRGB
  const x = 0.9554734527042182 * X - 0.023098536874261423 * Y + 0.0632593086610217 * Z;
  const y = -0.028369706963208136 * X + 1.0099954580058226 * Y + 0.021041398966943008 * Z;
  const z = 0.012314001688319899 * X - 0.020507696433477912 * Y + 1.3303659366080753 * Z;
  return [
    gam(3.2409699419045226 * x - 1.537383177570094 * y - 0.4986107602930034 * z),
    gam(-0.9692436362808796 * x + 1.8759675015077202 * y + 0.04155505740717559 * z),
    gam(0.05563007969699366 * x - 0.20397695888897652 * y + 1.0569715142428786 * z),
  ];
}

function hslToSrgb(h, s, l) {
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

/** `{ r, g, b, a }` in 0–1 for a CSS color literal (hex, rgb, hsl, lab, lch, oklab, oklch, a few names), or null. */
export function parseColor(text) {
  const s = text.trim().replace(/_/g, " ").toLowerCase();
  if (s === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  if (s === "white") return { r: 1, g: 1, b: 1, a: 1 };
  if (s === "black") return { r: 0, g: 0, b: 0, a: 1 };
  const hex = /^#([0-9a-f]{3,8})$/.exec(s);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join("");
    const n = (i) => Number.parseInt(h.slice(i, i + 2), 16) / 255;
    return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) : 1 };
  }
  const fn = /^([a-z]+)\((.*)\)$/.exec(s);
  if (!fn) return null;
  const [, name, body] = fn;
  const [main, alphaPart] = body.includes("/") ? body.split("/") : [body, undefined];
  const parts = main.split(/[\s,]+/).filter(Boolean);
  let alpha = alphaPart !== undefined ? num(alphaPart.trim(), 1) : 1;
  if (alphaPart === undefined && parts.length === 4) alpha = num(parts.pop(), 1);
  let rgb;
  if (name === "rgb" || name === "rgba") rgb = parts.map((p) => (p.endsWith("%") ? num(p, 1) : num(p) / 255));
  else if (name === "color" && parts[0] === "srgb") rgb = parts.slice(1).map((p) => num(p, 1));
  else if (name === "hsl" || name === "hsla") rgb = hslToSrgb(num(parts[0]), num(parts[1], 1), num(parts[2], 1));
  else if (name === "oklab") rgb = oklabToSrgb(num(parts[0], 1), num(parts[1], 0.4), num(parts[2], 0.4));
  else if (name === "oklch") {
    const [L, C, H] = [num(parts[0], 1), num(parts[1], 0.4), (num(parts[2]) * Math.PI) / 180];
    rgb = oklabToSrgb(L, C * Math.cos(H), C * Math.sin(H));
  } else if (name === "lab") rgb = labToSrgb(num(parts[0], 100), num(parts[1], 125), num(parts[2], 125));
  else if (name === "lch") {
    const [L, C, H] = [num(parts[0], 100), num(parts[1], 150), (num(parts[2]) * Math.PI) / 180];
    rgb = labToSrgb(L, C * Math.cos(H), C * Math.sin(H));
  } else return null;
  if (rgb.some((c) => Number.isNaN(c))) return null;
  return { r: clamp(rgb[0]), g: clamp(rgb[1]), b: clamp(rgb[2]), a: clamp(alpha) };
}

/** `top` drawn over the opaque `bottom`, with its alpha times `alpha`. */
export const over = (top, bottom, alpha = 1) => {
  const a = top.a * alpha;
  return { r: top.r * a + bottom.r * (1 - a), g: top.g * a + bottom.g * (1 - a), b: top.b * a + bottom.b * (1 - a), a: 1 };
};

function toOklab({ r, g, b }) {
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** How far apart two opaque colors look: OKLab distance, times 100 (about 2 is the least a reader sees). */
export function deltaE(x, y) {
  const [a, b] = [toOklab(x), toOklab(y)];
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 100;
}

/** Whether a color has hue (not a gray), by its OKLab chroma. */
export const chroma = (c) => {
  const [, a, b] = toOklab(c);
  return Math.hypot(a, b);
};
