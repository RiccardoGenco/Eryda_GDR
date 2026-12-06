// Gli arcani della Veglia: carte segnaposto, finché le illustrazioni non arrivano da ComfyUI.
// Per sostituirle basta dare a ILLUSTRAZIONI[n] l'indirizzo dell'immagine dell'arcano n (1..21).
export const ROMANI = ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI"];

export const ILLUSTRAZIONI: Record<number, string> = {};

/** Il volto segnaposto di un arcano, disegnato su canvas: serve sia alla scena 3D sia alla scheda. */
export function voltoArcano(n: number, w = 256, h = 440): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const x = c.getContext("2d")!;
  const oro = "#d9b062";
  // fondo: carta scura con una luce calda in basso, come una candela davanti alla carta
  const g = x.createRadialGradient(w / 2, h * 0.62, 10, w / 2, h * 0.6, h * 0.7);
  g.addColorStop(0, n === 13 ? "#3a3f4a" : "#4a2a18");
  g.addColorStop(1, "#120d0a");
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  // cornice doppia
  x.strokeStyle = oro; x.lineWidth = 4; x.strokeRect(10, 10, w - 20, h - 20);
  x.lineWidth = 1.5; x.strokeRect(20, 20, w - 40, h - 40);
  // numero romano in alto
  x.fillStyle = oro;
  x.font = "400 34px Marcellus, Georgia, serif";
  x.textAlign = "center";
  x.fillText(ROMANI[n] ?? String(n), w / 2, 64);
  // la figura segnaposto: un arco con una candela, uguale per tutti ma con un segno diverso
  x.strokeStyle = "rgba(217,176,98,.55)"; x.lineWidth = 2;
  x.beginPath(); x.moveTo(52, h - 110); x.lineTo(52, 170); x.arc(w / 2, 170, w / 2 - 52, Math.PI, 0); x.lineTo(w - 52, h - 110); x.stroke();
  const raggi = 6 + (n % 7);
  for (let k = 0; k < raggi; k++) {
    const a = Math.PI + (k + 0.5) * (Math.PI / raggi);
    x.beginPath(); x.moveTo(w / 2 + Math.cos(a) * 30, 175 + Math.sin(a) * 30); x.lineTo(w / 2 + Math.cos(a) * 62, 175 + Math.sin(a) * 62); x.stroke();
  }
  // candela
  x.fillStyle = "#efe3c6"; x.fillRect(w / 2 - 12, 215, 24, 110);
  x.fillStyle = "#8a6a2e"; x.fillRect(w / 2 - 30, 325, 60, 8);
  const f = x.createRadialGradient(w / 2, 195, 2, w / 2, 195, 46);
  f.addColorStop(0, "rgba(255,240,200,1)"); f.addColorStop(0.25, "rgba(255,180,80,.9)"); f.addColorStop(1, "rgba(255,140,40,0)");
  x.fillStyle = f; x.beginPath(); x.arc(w / 2, 195, 46, 0, Math.PI * 2); x.fill();
  // cartiglio in basso
  x.fillStyle = "rgba(0,0,0,.4)"; x.fillRect(28, h - 92, w - 56, 52);
  x.fillStyle = "#efe3c6";
  x.font = "400 21px Marcellus, Georgia, serif";
  x.fillText(`Arcano ${ROMANI[n]}`, w / 2, h - 60);
  x.font = "italic 400 14px Spectral, Georgia, serif";
  x.fillStyle = "rgba(239,227,198,.6)";
  x.fillText("illustrazione in arrivo", w / 2, h - 44);
  return c;
}

/** Il dorso, uguale per tutte le carte. */
export function dorsoArcano(w = 256, h = 440): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const x = c.getContext("2d")!;
  x.fillStyle = "#1a1012"; x.fillRect(0, 0, w, h);
  x.strokeStyle = "rgba(217,176,98,.35)"; x.lineWidth = 1;
  for (let i = -h; i < w + h; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h, h); x.stroke(); x.beginPath(); x.moveTo(i, h); x.lineTo(i + h, 0); x.stroke(); }
  x.strokeStyle = "#d9b062"; x.lineWidth = 4; x.strokeRect(10, 10, w - 20, h - 20);
  x.fillStyle = "#d9b062"; x.beginPath(); x.arc(w / 2, h / 2, 26, 0, Math.PI * 2); x.fill();
  x.fillStyle = "#1a1012"; x.beginPath(); x.arc(w / 2 + 8, h / 2 - 4, 22, 0, Math.PI * 2); x.fill();
  return c;
}
