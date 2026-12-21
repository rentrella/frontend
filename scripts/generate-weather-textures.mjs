// Regenerate the small, repeating weather textures with Chrome and Playwright.
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const directory = fileURLToPath(new URL("../public/weather-particles/", import.meta.url));
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage();
  for (const kind of ["rain", "snow"]) for (const count of [12, 30, 60, 110, 180, 260]) {
    for (const [index, [width, height]] of [[640, 768]].entries()) {
      const png = await page.evaluate(({ kind, count, index, width, height }) => {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        let seed = 517 + index * 997;
        const random = () => {
          seed = seed * 16807 % 2147483647;
          return (seed - 1) / 2147483646;
        };
        const amount = Math.round(count * width * height / (1440 * 900));
        for (let i = 0; i < amount; i++) {
          const x = random() * width, y = random() * height;
          if (kind === "rain") {
            const length = 15 + random() * 20;
            const gradient = ctx.createLinearGradient(x, y, x - length * .23, y + length);
            gradient.addColorStop(0, "rgba(240,245,255,0)");
            gradient.addColorStop(1, "rgba(240,245,255," + (.28 + random() * .4) + ")");
            ctx.strokeStyle = gradient;
            ctx.lineWidth = 1 + random();
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x - length * .23, y + length);
            ctx.stroke();
          } else {
            const radius = 1.2 + random() * 2.4;
            const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
            glow.addColorStop(0, "rgba(245,250,255,.95)");
            glow.addColorStop(.6, "rgba(241,247,255,.75)");
            glow.addColorStop(1, "rgba(241,247,255,0)");
            ctx.fillStyle = glow;
            ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
          }
        }
        return canvas.toDataURL("image/png").split(",")[1];
      }, { kind, count, index, width, height });
      await writeFile(directory + kind + "-" + count + ".png", Buffer.from(png, "base64"));
    }
  }
} finally {
  await browser.close();
}
