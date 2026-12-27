// Records a bot match of the site as a video: extra footage for the videos and an offline backup for the show.
// 1. Build and serve the site: npm run build, then npx vite preview --host 127.0.0.1 --port 4173
// 2. node scripts/video/record-bots.mjs [--seconds 120] [--seed 7] [--url http://127.0.0.1:4173/bortom-k-bortu/]
// The result lands in report/video/ (not in git): bots-<seed>.webm from Playwright and bots-<seed>.mp4 (H.264, ffmpeg).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const seconds = Number(arg('seconds', '120'));
const seed = arg('seed', '7');
const url = arg('url', 'http://127.0.0.1:4173/bortom-k-bortu/');
const out = join('report', 'video');
mkdirSync(out, { recursive: true });

// In the cloud container the project's Playwright has no browser of its own: use the pre-installed one.
const preinstalled = '/opt/pw-browsers/chromium';
const executablePath = process.env.CHROMIUM_PATH ?? (existsSync(preinstalled) ? preinstalled : undefined);
const size = { width: 1280, height: 720 };
const browser = await chromium.launch({ executablePath });
const context = await browser.newContext({ viewport: size, recordVideo: { dir: out, size } });
const page = await context.newPage();
await page.goto(`${url}?seed=${encodeURIComponent(seed)}`);
await page.getByTestId('quick-match').click();
await page.waitForTimeout(seconds * 1000);
const video = page.video();
await context.close();
await browser.close();

const webm = join(out, `bots-${seed}.webm`);
renameSync(await video.path(), webm);
const mp4 = join(out, `bots-${seed}.mp4`);
try {
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', webm, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4]);
  console.log(`Готово: ${mp4}`);
} catch {
  console.log(`Готово: ${webm} (ffmpeg не найден, mp4 не собран)`);
}
