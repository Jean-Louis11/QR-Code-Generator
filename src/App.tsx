import { useState, useRef, useEffect } from "react";
import QRCode from "qrcode";

// ── Types ──────────────────────────────────────────────────────────────────────
type DotStyle = "squares" | "dots" | "rounded";
type EyeStyle = "square" | "circle" | "leaf";

interface QRConfig {
  url: string;
  fgColor: string;
  bgColor: string;
  dotStyle: DotStyle;
  eyeStyle: EyeStyle;
  logoUrl: string;
  logoSize: number;
  logoBorderRadius: number;
  logoBgColor: string;
  gradientEnabled: boolean;
  gradientColor1: string;
  gradientColor2: string;
  gradientDirection: string;
  errorCorrectionLevel: "L" | "M" | "Q" | "H";
  size: number;
  margin: number;
}

const DEFAULT: QRConfig = {
  url: "https://example.com",
  fgColor: "#6366f1",
  bgColor: "#ffffff",
  dotStyle: "dots",
  eyeStyle: "circle",
  logoUrl: "",
  logoSize: 20,
  logoBorderRadius: 12,
  logoBgColor: "#ffffff",
  gradientEnabled: true,
  gradientColor1: "#6366f1",
  gradientColor2: "#ec4899",
  gradientDirection: "diagonal",
  errorCorrectionLevel: "H",
  size: 320,
  margin: 2,
};

// ── Helpers ────────────────────────────────────────────────────────────────────
function hexToRgb(hex: string) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return { r, g, b };
}

function interpolateColor(c1: string, c2: string, t: number) {
  const a = hexToRgb(c1);
  const b = hexToRgb(c2);
  const r = Math.round(a.r + (b.r - a.r) * t);
  const g = Math.round(a.g + (b.g - a.g) * t);
  const bl = Math.round(a.b + (b.b - a.b) * t);
  return `rgb(${r},${g},${bl})`;
}

function getModuleColor(
  cfg: QRConfig,
  col: number,
  row: number,
  totalCols: number,
  totalRows: number
) {
  if (!cfg.gradientEnabled) return cfg.fgColor;
  let t = 0;
  switch (cfg.gradientDirection) {
    case "horizontal": t = col / (totalCols - 1); break;
    case "vertical":   t = row / (totalRows - 1); break;
    case "diagonal":   t = (col / (totalCols - 1) + row / (totalRows - 1)) / 2; break;
    case "radial": {
      const dx = col / (totalCols - 1) - 0.5;
      const dy = row / (totalRows - 1) - 0.5;
      t = Math.min(1, Math.sqrt(dx * dx + dy * dy) * 2);
      break;
    }
    default: t = 0;
  }
  return interpolateColor(cfg.gradientColor1, cfg.gradientColor2, t);
}

// ── Canvas QR Renderer ─────────────────────────────────────────────────────────
async function renderQR(canvas: HTMLCanvasElement, cfg: QRConfig, logo: HTMLImageElement | null) {
  const size = cfg.size;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  // Background
  ctx.fillStyle = cfg.bgColor;
  ctx.fillRect(0, 0, size, size);

  // Generate QR matrix
  const rawCanvas = document.createElement("canvas");
  await QRCode.toCanvas(rawCanvas, cfg.url || "https://example.com", {
    errorCorrectionLevel: cfg.errorCorrectionLevel,
    margin: cfg.margin,
    width: size,
    color: { dark: "#000000", light: "#ffffff" },
  });

  // Re-render using QRCode data directly
  const qrData = await QRCode.create(cfg.url || "https://example.com", {
    errorCorrectionLevel: cfg.errorCorrectionLevel,
  });

  const modules = qrData.modules;
  const moduleCount = modules.size;
  const marginPx = cfg.margin * (size / (moduleCount + cfg.margin * 2));
  const moduleSize = (size - marginPx * 2) / moduleCount;

  const isFinderPattern = (row: number, col: number) => {
    const s = moduleCount;
    return (
      (row < 7 && col < 7) ||
      (row < 7 && col >= s - 7) ||
      (row >= s - 7 && col < 7)
    );
  };

  const isAlignmentPattern = (row: number, col: number) => {
    const s = moduleCount;
    if (s < 25) return false;
    const centers = [6];
    for (let i = s - 7; i >= 6; i -= Math.round((s - 13) / (Math.floor((s - 17) / 4) || 1))) {
      if (!centers.includes(i)) centers.push(i);
    }
    centers.sort((a, b) => a - b);
    for (const cr of centers) {
      for (const cc of centers) {
        if (cr === 6 && cc === 6) continue;
        if (cr === 6 && cc === s - 7) continue;
        if (cr === s - 7 && cc === 6) continue;
        if (Math.abs(row - cr) <= 2 && Math.abs(col - cc) <= 2) return true;
      }
    }
    return false;
  };

  ctx.fillStyle = cfg.bgColor;
  ctx.fillRect(0, 0, size, size);

  for (let row = 0; row < moduleCount; row++) {
    for (let col = 0; col < moduleCount; col++) {
      if (!modules.get(row, col)) continue;

      const x = marginPx + col * moduleSize;
      const y = marginPx + row * moduleSize;
      const color = getModuleColor(cfg, col, row, moduleCount, moduleCount);

      ctx.fillStyle = color;

      if (isFinderPattern(row, col)) {
        // Eye pattern – styled separately below
        ctx.fillStyle = cfg.gradientEnabled ? cfg.gradientColor1 : cfg.fgColor;
        ctx.fillRect(x, y, moduleSize + 0.5, moduleSize + 0.5);
      } else if (isAlignmentPattern(row, col)) {
        ctx.fillStyle = color;
        if (cfg.dotStyle === "dots") {
          ctx.beginPath();
          ctx.arc(x + moduleSize / 2, y + moduleSize / 2, moduleSize / 2 * 0.85, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(x, y, moduleSize + 0.5, moduleSize + 0.5);
        }
      } else {
        const gap = moduleSize * 0.1;
        ctx.fillStyle = color;
        switch (cfg.dotStyle) {
          case "squares":
            ctx.fillRect(x + gap / 2, y + gap / 2, moduleSize - gap, moduleSize - gap);
            break;
          case "dots":
            ctx.beginPath();
            ctx.arc(x + moduleSize / 2, y + moduleSize / 2, (moduleSize - gap) / 2, 0, Math.PI * 2);
            ctx.fill();
            break;
          case "rounded":
            roundRect(ctx, x + gap / 2, y + gap / 2, moduleSize - gap, moduleSize - gap, moduleSize * 0.3);
            ctx.fill();
            break;
        }
      }
    }
  }

  // Draw eye patterns (finder patterns) with custom style
  drawEye(ctx, marginPx, marginPx, moduleSize, cfg, 0);
  drawEye(ctx, marginPx + (moduleCount - 7) * moduleSize, marginPx, moduleSize, cfg, 1);
  drawEye(ctx, marginPx, marginPx + (moduleCount - 7) * moduleSize, moduleSize, cfg, 2);

  // Draw logo
  if (logo) {
    const logoPercent = cfg.logoSize / 100;
    const logoW = size * logoPercent;
    const logoH = size * logoPercent;
    const logoX = (size - logoW) / 2;
    const logoY = (size - logoH) / 2;
    const r = cfg.logoBorderRadius;

    // Background bubble
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.18)";
    ctx.shadowBlur = 12;
    roundRect(ctx, logoX - 6, logoY - 6, logoW + 12, logoH + 12, r + 4);
    ctx.fillStyle = cfg.logoBgColor;
    ctx.fill();
    ctx.restore();

    // Logo image clipped
    ctx.save();
    roundRect(ctx, logoX, logoY, logoW, logoH, r);
    ctx.clip();
    ctx.drawImage(logo, logoX, logoY, logoW, logoH);
    ctx.restore();
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawEye(
  ctx: CanvasRenderingContext2D,
  ox: number, oy: number,
  ms: number,
  cfg: QRConfig,
  _idx: number
) {
  const eyeColor = cfg.gradientEnabled ? cfg.gradientColor1 : cfg.fgColor;
  const bg = cfg.bgColor;

  const outerW = 7 * ms;
  const innerW = 5 * ms;
  const coreW = 3 * ms;
  const borderW = ms;

  // Outer frame
  ctx.fillStyle = eyeColor;
  if (cfg.eyeStyle === "circle") {
    ctx.beginPath();
    ctx.arc(ox + outerW / 2, oy + outerW / 2, outerW / 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (cfg.eyeStyle === "leaf") {
    roundRect(ctx, ox, oy, outerW, outerW, ms * 2);
    ctx.fill();
  } else {
    ctx.fillRect(ox, oy, outerW, outerW);
  }

  // Inner white ring
  ctx.fillStyle = bg;
  if (cfg.eyeStyle === "circle") {
    ctx.beginPath();
    ctx.arc(ox + outerW / 2, oy + outerW / 2, innerW / 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (cfg.eyeStyle === "leaf") {
    roundRect(ctx, ox + borderW, oy + borderW, innerW, innerW, ms * 1.2);
    ctx.fill();
  } else {
    ctx.fillRect(ox + borderW, oy + borderW, innerW, innerW);
  }

  // Core dot
  const coreColor = cfg.gradientEnabled ? cfg.gradientColor2 : cfg.fgColor;
  ctx.fillStyle = coreColor;
  const coreOff = 2 * ms;
  if (cfg.eyeStyle === "circle") {
    ctx.beginPath();
    ctx.arc(ox + outerW / 2, oy + outerW / 2, coreW / 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (cfg.eyeStyle === "leaf") {
    roundRect(ctx, ox + coreOff, oy + coreOff, coreW, coreW, ms * 0.8);
    ctx.fill();
  } else {
    ctx.fillRect(ox + coreOff, oy + coreOff, coreW, coreW);
  }
}

// ── Preset Themes ──────────────────────────────────────────────────────────────
const PRESETS = [
  { name: "Cosmic", gradientColor1: "#6366f1", gradientColor2: "#ec4899", bgColor: "#ffffff", dotStyle: "dots" as DotStyle, eyeStyle: "circle" as EyeStyle },
  { name: "Ocean", gradientColor1: "#0ea5e9", gradientColor2: "#06b6d4", bgColor: "#f0f9ff", dotStyle: "rounded" as DotStyle, eyeStyle: "leaf" as EyeStyle },
  { name: "Forest", gradientColor1: "#16a34a", gradientColor2: "#84cc16", bgColor: "#f0fdf4", dotStyle: "squares" as DotStyle, eyeStyle: "square" as EyeStyle },
  { name: "Fire", gradientColor1: "#ef4444", gradientColor2: "#f97316", bgColor: "#fff7ed", dotStyle: "dots" as DotStyle, eyeStyle: "circle" as EyeStyle },
  { name: "Night", gradientColor1: "#8b5cf6", gradientColor2: "#3b82f6", bgColor: "#0f172a", dotStyle: "rounded" as DotStyle, eyeStyle: "leaf" as EyeStyle },
  { name: "Gold", gradientColor1: "#d97706", gradientColor2: "#fbbf24", bgColor: "#fffbeb", dotStyle: "squares" as DotStyle, eyeStyle: "square" as EyeStyle },
];

// ── Section Label ──────────────────────────────────────────────────────────────
const SectionLabel = ({ children }: { children: React.ReactNode }) => (
  <p className="text-xs font-bold uppercase tracking-widest text-indigo-400 mb-2">{children}</p>
);

// ── Main Component ─────────────────────────────────────────────────────────────
export default function App() {
  const [cfg, setCfg] = useState<QRConfig>(DEFAULT);
  const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);
  const [logoPreview, setLogoPreview] = useState<string>("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [toast, setToast] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const update = (patch: Partial<QRConfig>) => setCfg(prev => ({ ...prev, ...patch }));

  // Render QR whenever config changes
  useEffect(() => {
    if (!canvasRef.current) return;
    setIsGenerating(true);
    const t = setTimeout(async () => {
      try {
        await renderQR(canvasRef.current!, cfg, logoImg);
      } catch (e) {
        console.error(e);
      } finally {
        setIsGenerating(false);
      }
    }, 60);
    return () => clearTimeout(t);
  }, [cfg, logoImg]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      setLogoImg(img);
      setLogoPreview(url);
    };
    img.src = url;
  };

  const removeLogo = () => {
    setLogoImg(null);
    setLogoPreview("");
    if (fileRef.current) fileRef.current.value = "";
  };

  const downloadPNG = async () => {
    if (!canvasRef.current) return;
    const link = document.createElement("a");
    link.download = "qrcode.png";
    link.href = canvasRef.current.toDataURL("image/png");
    link.click();
    showToast("✅ PNG téléchargé !");
  };

  const downloadSVG = async () => {
    // Use the canvas as a PNG embedded in SVG
    if (!canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL("image/png");
    const s = cfg.size;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}"><image href="${dataUrl}" width="${s}" height="${s}"/></svg>`;
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const link = document.createElement("a");
    link.download = "qrcode.svg";
    link.href = URL.createObjectURL(blob);
    link.click();
    showToast("✅ SVG téléchargé !");
  };

  const copyToClipboard = async () => {
    if (!canvasRef.current) return;
    canvasRef.current.toBlob(async (blob) => {
      if (!blob) return;
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        showToast("📋 Copié dans le presse-papier !");
      } catch {
        showToast("❌ Copie impossible sur ce navigateur");
      }
    });
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2500);
  };

  const applyPreset = (p: typeof PRESETS[0]) => {
    update({
      gradientEnabled: true,
      gradientColor1: p.gradientColor1,
      gradientColor2: p.gradientColor2,
      bgColor: p.bgColor,
      dotStyle: p.dotStyle,
      eyeStyle: p.eyeStyle,
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white font-sans">
      {/* Header */}
      <header className="border-b border-white/10 bg-white/5 backdrop-blur-xl px-6 py-4 flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-pink-500 flex items-center justify-center text-lg shadow-lg shadow-indigo-500/30">
          ◼
        </div>
        <div>
          <h1 className="text-lg font-black tracking-tight">QR Studio</h1>
          <p className="text-xs text-slate-400">Générateur de QR codes stylisés</p>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 py-8 grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8">

        {/* ── Left Panel – Preview ── */}
        <div className="flex flex-col items-center gap-6">
          {/* Canvas Preview */}
          <div className="relative group">
            <div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-indigo-500/30 to-pink-500/30 blur-2xl opacity-60 group-hover:opacity-80 transition-opacity" />
            <div
              className="relative rounded-3xl p-4 border border-white/10 backdrop-blur-xl"
              style={{ background: "rgba(255,255,255,0.04)" }}
            >
              {isGenerating && (
                <div className="absolute inset-0 flex items-center justify-center z-10 rounded-3xl bg-slate-950/60 backdrop-blur-sm">
                  <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                </div>
              )}
              <canvas
                ref={canvasRef}
                className="rounded-2xl shadow-2xl"
                style={{ width: 300, height: 300 }}
              />
            </div>
          </div>

          {/* URL Display */}
          <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-full px-4 py-2 max-w-xs w-full">
            <span className="text-slate-400 text-sm">🔗</span>
            <span className="text-sm text-slate-300 truncate">{cfg.url || "https://example.com"}</span>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-3 justify-center">
            <button
              onClick={downloadPNG}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 font-semibold text-sm shadow-lg shadow-indigo-500/30 transition-all hover:scale-105 active:scale-95"
            >
              ⬇ PNG
            </button>
            <button
              onClick={downloadSVG}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-pink-600 to-pink-500 hover:from-pink-500 hover:to-pink-400 font-semibold text-sm shadow-lg shadow-pink-500/30 transition-all hover:scale-105 active:scale-95"
            >
              ⬇ SVG
            </button>
            <button
              onClick={copyToClipboard}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 font-semibold text-sm transition-all hover:scale-105 active:scale-95"
            >
              📋 Copier
            </button>
          </div>

          {/* Presets */}
          <div className="w-full max-w-md">
            <SectionLabel>Thèmes rapides</SectionLabel>
            <div className="grid grid-cols-3 gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.name}
                  onClick={() => applyPreset(p)}
                  className="relative overflow-hidden rounded-xl border border-white/10 p-3 flex flex-col items-center gap-1.5 hover:border-white/30 hover:scale-105 transition-all active:scale-95"
                  style={{ background: p.bgColor === "#0f172a" ? "#0f172a" : "rgba(255,255,255,0.04)" }}
                >
                  <div
                    className="w-8 h-8 rounded-lg shadow-md"
                    style={{ background: `linear-gradient(135deg, ${p.gradientColor1}, ${p.gradientColor2})` }}
                  />
                  <span className="text-xs font-semibold text-slate-300">{p.name}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* ── Right Panel – Controls ── */}
        <div className="space-y-5 overflow-y-auto pr-1" style={{ maxHeight: "calc(100vh - 120px)" }}>

          {/* URL */}
          <Card>
            <SectionLabel>🔗 URL / Contenu</SectionLabel>
            <input
              type="text"
              value={cfg.url}
              onChange={e => update({ url: e.target.value })}
              placeholder="https://votre-site.com"
              className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {["https://example.com", "https://github.com", "mailto:hello@me.com", "https://youtube.com"].map(u => (
                <button key={u} onClick={() => update({ url: u })}
                  className="text-xs bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg px-2 py-1 text-slate-400 hover:text-white transition truncate max-w-[140px]"
                >
                  {u.replace("https://", "").replace("mailto:", "")}
                </button>
              ))}
            </div>
          </Card>

          {/* Logo */}
          <Card>
            <SectionLabel>🖼 Logo</SectionLabel>
            {logoPreview ? (
              <div className="flex items-center gap-3 mb-3">
                <img src={logoPreview} className="w-12 h-12 rounded-xl object-cover border border-white/10" />
                <div className="flex-1 text-sm text-slate-300">Logo chargé</div>
                <button onClick={removeLogo}
                  className="text-xs text-red-400 hover:text-red-300 border border-red-500/30 rounded-lg px-2 py-1 transition"
                >✕ Retirer</button>
              </div>
            ) : (
              <label className="flex flex-col items-center gap-2 border-2 border-dashed border-white/15 rounded-xl p-4 cursor-pointer hover:border-indigo-500/50 hover:bg-indigo-500/5 transition mb-3">
                <span className="text-2xl">📤</span>
                <span className="text-sm text-slate-400">Glissez ou cliquez pour uploader</span>
                <span className="text-xs text-slate-500">PNG, JPG, SVG, WebP</span>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
              </label>
            )}
            {logoImg && (
              <div className="space-y-3">
                <Slider label="Taille logo" value={cfg.logoSize} min={10} max={35} unit="%" onChange={v => update({ logoSize: v })} />
                <Slider label="Arrondi" value={cfg.logoBorderRadius} min={0} max={40} unit="px" onChange={v => update({ logoBorderRadius: v })} />
                <div>
                  <p className="text-xs text-slate-400 mb-1.5">Fond du logo</p>
                  <ColorPicker value={cfg.logoBgColor} onChange={v => update({ logoBgColor: v })} />
                </div>
              </div>
            )}
          </Card>

          {/* Colors */}
          <Card>
            <SectionLabel>🎨 Couleurs</SectionLabel>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm text-slate-300">Dégradé</span>
              <Toggle value={cfg.gradientEnabled} onChange={v => update({ gradientEnabled: v })} />
            </div>
            {cfg.gradientEnabled ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-slate-400 mb-1.5">Couleur 1</p>
                    <ColorPicker value={cfg.gradientColor1} onChange={v => update({ gradientColor1: v })} />
                  </div>
                  <div>
                    <p className="text-xs text-slate-400 mb-1.5">Couleur 2</p>
                    <ColorPicker value={cfg.gradientColor2} onChange={v => update({ gradientColor2: v })} />
                  </div>
                </div>
                <div>
                  <p className="text-xs text-slate-400 mb-1.5">Direction du dégradé</p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { value: "horizontal", icon: "→" },
                      { value: "vertical", icon: "↓" },
                      { value: "diagonal", icon: "↘" },
                      { value: "radial", icon: "◎" },
                    ].map(d => (
                      <button
                        key={d.value}
                        onClick={() => update({ gradientDirection: d.value })}
                        className={`py-2 rounded-lg text-sm font-bold border transition ${cfg.gradientDirection === d.value
                          ? "bg-indigo-600 border-indigo-500 text-white"
                          : "bg-white/5 border-white/10 text-slate-400 hover:bg-white/10"}`}
                      >
                        {d.icon}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <p className="text-xs text-slate-400 mb-1.5">Couleur des modules</p>
                <ColorPicker value={cfg.fgColor} onChange={v => update({ fgColor: v })} />
              </div>
            )}
            <div className="mt-3">
              <p className="text-xs text-slate-400 mb-1.5">Fond</p>
              <ColorPicker value={cfg.bgColor} onChange={v => update({ bgColor: v })} />
            </div>
          </Card>

          {/* Style */}
          <Card>
            <SectionLabel>✨ Style des modules</SectionLabel>
            <p className="text-xs text-slate-400 mb-1.5">Forme des points</p>
            <div className="grid grid-cols-3 gap-2 mb-4">
              {(["squares", "dots", "rounded"] as DotStyle[]).map(s => (
                <button key={s} onClick={() => update({ dotStyle: s })}
                  className={`py-2.5 rounded-xl text-xs font-semibold border capitalize transition ${cfg.dotStyle === s
                    ? "bg-indigo-600 border-indigo-500 text-white shadow-lg shadow-indigo-500/30"
                    : "bg-white/5 border-white/10 text-slate-400 hover:bg-white/10"}`}
                >
                  {s === "squares" ? "◼ Carré" : s === "dots" ? "● Rond" : "▪ Arrondi"}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-400 mb-1.5">Style des yeux</p>
            <div className="grid grid-cols-3 gap-2">
              {(["square", "circle", "leaf"] as EyeStyle[]).map(s => (
                <button key={s} onClick={() => update({ eyeStyle: s })}
                  className={`py-2.5 rounded-xl text-xs font-semibold border capitalize transition ${cfg.eyeStyle === s
                    ? "bg-pink-600 border-pink-500 text-white shadow-lg shadow-pink-500/30"
                    : "bg-white/5 border-white/10 text-slate-400 hover:bg-white/10"}`}
                >
                  {s === "square" ? "⬛ Carré" : s === "circle" ? "⭕ Cercle" : "🍃 Feuille"}
                </button>
              ))}
            </div>
          </Card>

          {/* Advanced */}
          <Card>
            <SectionLabel>⚙️ Avancé</SectionLabel>
            <div className="space-y-3">
              <div>
                <p className="text-xs text-slate-400 mb-1.5">Correction d'erreur</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {(["L", "M", "Q", "H"] as const).map(l => (
                    <button key={l} onClick={() => update({ errorCorrectionLevel: l })}
                      className={`py-2 rounded-lg text-xs font-bold border transition ${cfg.errorCorrectionLevel === l
                        ? "bg-indigo-600 border-indigo-500 text-white"
                        : "bg-white/5 border-white/10 text-slate-400 hover:bg-white/10"}`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500 mt-1">H recommandé avec un logo</p>
              </div>
              <Slider label="Taille (px)" value={cfg.size} min={200} max={600} step={20} unit="px" onChange={v => update({ size: v })} />
              <Slider label="Marge" value={cfg.margin} min={0} max={6} unit="" onChange={v => update({ margin: v })} />
            </div>
          </Card>

        </div>
      </div>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-slate-800 border border-white/20 px-6 py-3 rounded-2xl shadow-2xl text-sm font-semibold animate-bounce z-50">
          {toast}
        </div>
      )}
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────────────────────
function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-white/5 border border-white/10 rounded-2xl p-4 space-y-1 backdrop-blur-sm">
      {children}
    </div>
  );
}

function ColorPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const PALETTE = [
    "#6366f1", "#8b5cf6", "#ec4899", "#ef4444", "#f97316",
    "#eab308", "#22c55e", "#06b6d4", "#0ea5e9", "#000000",
    "#ffffff", "#1e293b",
  ];
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <input
        type="color"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-9 h-9 rounded-lg cursor-pointer border-2 border-white/10 bg-transparent p-0.5"
      />
      <div className="flex flex-wrap gap-1.5">
        {PALETTE.map(c => (
          <button
            key={c}
            onClick={() => onChange(c)}
            className={`w-6 h-6 rounded-md border-2 transition-transform hover:scale-110 ${value === c ? "border-white scale-110" : "border-transparent"}`}
            style={{ background: c }}
          />
        ))}
      </div>
    </div>
  );
}

function Slider({
  label, value, min, max, step = 1, unit, onChange,
}: {
  label: string; value: number; min: number; max: number; step?: number; unit: string; onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex justify-between mb-1">
        <p className="text-xs text-slate-400">{label}</p>
        <p className="text-xs font-bold text-indigo-400">{value}{unit}</p>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="w-full h-2 rounded-full accent-indigo-500 bg-white/10 cursor-pointer"
      />
    </div>
  );
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onChange(!value)}
      className={`relative w-11 h-6 rounded-full transition-colors ${value ? "bg-indigo-600" : "bg-white/20"}`}
    >
      <span className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${value ? "translate-x-5" : ""}`} />
    </button>
  );
}
