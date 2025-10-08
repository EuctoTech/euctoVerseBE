import fs from "fs";
import { createCanvas, loadImage, registerFont } from "canvas";
import path from "path";
import { fileURLToPath } from "url"; // ✅ You missed this import
import Settings from "../models/SettingsModel.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ✅ Ensure font file exists at ./fonts/sans-serif.ttf
registerFont(path.join(__dirname, "fonts", "sans-serif.ttf"), {
  family: "sans-serif",
});

async function generateCertificate(data) {
  const { clientId, name, program, date } = data;

  // 1. Load certificate background image from settings
  const setting = await Settings.findOne({ clientId }).lean();
  const imageUrl = setting?.certificateImage
    ? setting.certificateImage
    : path.join(__dirname, "cert-back.png");

  // 2. Create canvas
  const width = 1200;
  const height = 800;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");

  // 3. Load the background image (correct one)
  const backgroundImage = await loadImage(imageUrl);
  ctx.drawImage(backgroundImage, 0, 0, width, height);

  // 4. Draw recipient's name
  ctx.textAlign = "center";
  ctx.font = "bold 50px sans-serif";
  ctx.fillStyle = "#000000";
  ctx.fillText(name, width / 2, 320);

  // 5. Draw program name (with word wrapping)
  ctx.font = "bold 26px sans-serif";
  ctx.fillStyle = "#F26529";
  const maxWidth = 650;
  const words = program.split(" ");
  let line = "";
  let y = 405;

  for (let n = 0; n < words.length; n++) {
    const testLine = line + words[n] + " ";
    const testWidth = ctx.measureText(testLine).width;
    if (testWidth > maxWidth && n > 0) {
      ctx.fillText(line, width / 2, y);
      line = words[n] + " ";
      y += 40;
    } else {
      line = testLine;
    }
  }
  ctx.fillText(line, width / 2, y);

  // 6. Optionally draw date
  ctx.font = "italic 28px monospace";
  // ctx.fillText(date, width / 2, 640); // Uncomment if needed

  // 7. Return PNG buffer
  return canvas.toBuffer("image/png");
}


export default generateCertificate;
