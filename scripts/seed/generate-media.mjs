#!/usr/bin/env node
// Generates demo media locally with ffmpeg (no downloads, no stock footage, no faces):
//   .cache/reels/<key>.mp4     720x1280 H.264, 5–8 s, no audio
//   .cache/posters/<key>.jpg   frame at 1 s
//   .cache/avatars/<handle>.jpg 512x512 gradient + initials (agency logos too)
// Each discipline gets its own look; "before" clips are desaturated, flat and noisy.
// Files that already exist are skipped. Usage: node scripts/seed/generate-media.mjs

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, statSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { AGENCIES, CREATORS, HIRERS, allReels, initials } from "./demo-data.mjs";
import {
  canvas,
  drawText,
  fillRect,
  lineHeight,
  textWidth,
  wrap,
  writePam,
} from "./bitmap-text.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
export const CACHE = join(HERE, ".cache");
export const DIRS = {
  reels: join(CACHE, "reels"),
  posters: join(CACHE, "posters"),
  avatars: join(CACHE, "avatars"),
  text: join(CACHE, "text"),
};

const FFMPEG = existsSync("/opt/homebrew/bin/ffmpeg") ? "/opt/homebrew/bin/ffmpeg" : "ffmpeg";
const W = 720;
const H = 1280;
const FPS = 30;

// Per-discipline palettes (hex, no #). A reel picks colours by hashing its key.
const PALETTES = {
  video_editor: ["ff3b30", "ff9500", "ffcc00", "34c759", "00c7be", "007aff", "af52de", "ff2d55", "111111", "f5f5f5"],
  motion_designer: ["5b2bff", "ff4f8b", "ffd23f", "00d1b2", "1b1f3b", "ff7a00"],
  illustrator: ["f7d6c1", "f2a65a", "e86a5c", "6c9a8b", "2e4057", "fff3e0", "a3c4bc", "f4b6c2"],
  "3d_artist": ["0b0f1a", "1d2b4f", "3a6ea5", "c0d6f0", "ff8c42", "e0e0e0"],
  blender_artist: ["e87d0d", "265787", "1b1b1b", "f5b342", "7fdbca", "9b5de5"],
};

function hash(s) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}
function pick(list, seed, i) {
  return list[(seed + i * 7919) % list.length];
}

function ensureDirs() {
  for (const d of Object.values(DIRS)) mkdirSync(d, { recursive: true });
}

function ff(args) {
  execFileSync(FFMPEG, ["-hide_banner", "-loglevel", "error", "-y", ...args], {
    stdio: ["ignore", "ignore", "inherit"],
  });
}

/** Full-frame transparent overlay: DEMO badge top-left, title in a dark band near the bottom. */
function textOverlay(reel, path) {
  const c = canvas(W, H);
  // DEMO badge
  const badgeScale = 5;
  const bw = textWidth("DEMO", badgeScale) + 40;
  const bh = lineHeight(badgeScale) + 24;
  fillRect(c, 40, 60, bw, bh, [255, 255, 255, 230]);
  drawText(c, "DEMO", 60, 72, badgeScale, [17, 17, 17, 255]);

  // title
  const scale = 5; // 30 px per character cell
  const lines = wrap(reel.title, Math.floor((W - 100) / (6 * scale)));
  const lh = lineHeight(scale) + 10;
  const bandH = lines.length * lh + 50;
  const bandY = H - 260 - bandH;
  fillRect(c, 0, bandY, W, bandH, [0, 0, 0, 140]);
  lines.forEach((line, i) => {
    drawText(c, line, 50, bandY + 28 + i * lh, scale, [255, 255, 255, 255]);
  });
  writePam(c, path);
}

/** The background + shapes filter for a discipline. Produces [bg] from scratch. */
function backgroundGraph(reel) {
  const d = reel.seconds;
  const seed = hash(reel.baseKey ?? reel.key);
  const pal = PALETTES[reel.discipline];
  const c = (i) => "0x" + pick(pal, seed, i);
  const size = `s=${W}x${H}:r=${FPS}`;

  switch (reel.discipline) {
    case "video_editor": {
      // fast colour cuts: a new solid colour + moving bars every 0.5 s, letterboxed
      const seg = 0.5;
      const n = Math.ceil(d / seg);
      const parts = [];
      const labels = [];
      for (let i = 0; i < n; i++) {
        parts.push(`color=c=${c(i)}:${size}:d=${seg}[s${i}]`);
        labels.push(`[s${i}]`);
      }
      return [
        ...parts,
        `${labels.join("")}concat=n=${n}:v=1:a=0,trim=duration=${d},` +
          `drawbox=x='mod(t*1600,iw+300)-300':y=ih*0.30:w=300:h=ih*0.18:color=white@0.35:t=fill,` +
          `drawbox=x='iw-mod(t*1100,iw+200)':y=ih*0.55:w=200:h=ih*0.08:color=black@0.45:t=fill,` +
          `drawbox=x=0:y=0:w=iw:h=150:color=black:t=fill,drawbox=x=0:y=ih-150:w=iw:h=150:color=black:t=fill,` +
          `vignette=PI/5[bg]`,
      ];
    }
    case "motion_designer": {
      // animated gradient + bouncing squares
      const boxes = [0, 1, 2, 3]
        .map(
          (i) =>
            `drawbox=x=${90 + i * 150}:y='ih*0.58-abs(sin(t*3.2+${i * 0.8}))*ih*0.28':w=110:h=110:color=${c(i + 2)}:t=fill`,
        )
        .join(",");
      return [
        `gradients=${size}:d=${d}:c0=${c(0)}:c1=${c(1)}:speed=0.03:type=linear[g]`,
        `[g]${boxes},drawbox=x=0:y='ih*0.58+110':w=iw:h=6:color=white@0.8:t=fill[bg]`,
      ];
    }
    case "illustrator": {
      // flat paper colour, grid, shapes "drawn" in over time, a growing pen stroke
      const shapes = [0, 1, 2, 3, 4]
        .map((i) => {
          const x = 80 + ((seed >>> (i * 3)) % 5) * 100;
          const y = 260 + i * 130;
          const w = 160 + ((seed >>> (i * 2)) % 4) * 60;
          return `drawbox=x=${x}:y=${y}:w=${w}:h=110:color=${c(i + 1)}:t=fill:enable='gte(t,${(0.2 + i * 0.7).toFixed(1)})'`;
        })
        .join(",");
      return [
        `color=c=${c(0)}:${size}:d=${d}[p]`,
        `[p]drawgrid=w=60:h=60:t=1:color=black@0.08,${shapes},` +
          `drawbox=x=80:y=ih*0.2:w='min(t*140,iw-160)':h=10:color=0x2e4057:t=fill,` +
          `drawbox=x=60:y=240:w=iw-120:h=720:color=0x2e4057@0.9:t=4[bg]`,
      ];
    }
    case "3d_artist": {
      // dark studio gradient, two rotating "lit" squares, floor line
      return [
        `gradients=${size}:d=${d}:c0=${c(0)}:c1=0x05070d:type=radial:speed=0.01:x0=360:y0=520:x1=360:y1=1280[bg0]`,
        `gradients=s=420x420:r=${FPS}:d=${d}:c0=0xffffff:c1=${c(3)}:c2=${c(2)}:nb_colors=3:speed=0.02,format=rgba,` +
          `rotate=a='t*0.9':c=none:ow=600:oh=600[cube]`,
        `gradients=s=200x200:r=${FPS}:d=${d}:c0=${c(4)}:c1=0x222222:speed=0.03,format=rgba,` +
          `rotate=a='-t*1.4':c=none:ow=290:oh=290[small]`,
        `[bg0][cube]overlay=x=60:y=300:shortest=1[a]`,
        `[a][small]overlay=x='420+sin(t)*40':y=760:shortest=1,` +
          `drawbox=x=0:y=ih*0.72:w=iw:h=3:color=white@0.35:t=fill,vignette=PI/4[bg]`,
      ];
    }
    case "blender_artist": {
      // spiral gradient loop with hue rotation and a cascade of rotating squares
      const cubes = [0, 1, 2]
        .map(
          (i) =>
            `color=c=${c(i + 1)}:s=180x180:r=${FPS}:d=${d},format=rgba,rotate=a='t*${(1 + i * 0.5).toFixed(1)}':c=none:ow=260:oh=260[k${i}]`,
        );
      return [
        `gradients=${size}:d=${d}:c0=${c(0)}:c1=${c(3)}:c2=${c(5)}:nb_colors=3:type=spiral:speed=0.05,hue=h='t*30'[sp]`,
        ...cubes,
        `[sp][k0]overlay=x=60:y='mod(t*220,1280)-260':shortest=1[o0]`,
        `[o0][k1]overlay=x=230:y='mod(t*220+420,1280)-260':shortest=1[o1]`,
        `[o1][k2]overlay=x=400:y='mod(t*220+840,1280)-260':shortest=1[bg]`,
      ];
    }
    default:
      throw new Error(`no look for discipline ${reel.discipline}`);
  }
}

function generateReel(reel) {
  const out = join(DIRS.reels, `${reel.key}.mp4`);
  const poster = join(DIRS.posters, `${reel.key}.jpg`);
  if (!existsSync(out)) {
    const pam = join(DIRS.text, `${reel.key}.pam`);
    textOverlay(reel, pam);
    // motion designers get kinetic text that slides in; everyone else fades it in
    const textX = reel.discipline === "motion_designer" ? `'min(0,-w+t*w*1.6)'` : "0";
    const before =
      reel.variant === "before"
        ? ",hue=s=0,eq=contrast=0.65:brightness=0.05:gamma=1.1,noise=alls=30:allf=t+u,boxblur=2:1"
        : "";
    const graph = [
      ...backgroundGraph(reel),
      `[0:v]format=rgba,fade=t=in:st=0:d=0.4:alpha=1[txt]`,
      `[bg][txt]overlay=x=${textX}:y=0:shortest=1${before},format=yuv420p[v]`,
    ].join(";");
    ff([
      "-loop", "1", "-framerate", String(FPS), "-i", pam,
      "-filter_complex", graph,
      "-map", "[v]",
      "-t", String(reel.seconds),
      "-r", String(FPS),
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-pix_fmt", "yuv420p",
      "-movflags", "+faststart", "-an",
      out,
    ]);
  }
  if (!existsSync(poster)) {
    ff(["-ss", "1", "-i", out, "-frames:v", "1", "-q:v", "4", poster]);
  }
}

function generateAvatar(person, discipline) {
  const out = join(DIRS.avatars, `${person.handle}.jpg`);
  if (existsSync(out)) return;
  const seed = hash(person.handle);
  const pal = PALETTES[discipline] ?? PALETTES.motion_designer;
  const pam = join(DIRS.text, `avatar-${person.handle}.pam`);
  const c = canvas(512, 512);
  const text = initials(person.name);
  const scale = 18;
  drawText(c, text, Math.round((512 - textWidth(text, scale)) / 2), Math.round((512 - 7 * scale) / 2), scale, [255, 255, 255, 240]);
  writePam(c, pam);
  ff([
    "-f", "lavfi", "-i",
    `gradients=s=512x512:d=1:c0=0x${pick(pal, seed, 0)}:c1=0x${pick(pal, seed, 3)}:type=${seed % 2 ? "radial" : "linear"}:seed=${seed % 1000}`,
    "-i", pam,
    "-filter_complex", "[0:v][1:v]overlay=0:0,format=yuvj420p",
    "-frames:v", "1", "-q:v", "3", out,
  ]);
}

function dirSize(dir) {
  if (!existsSync(dir)) return 0;
  return readdirSync(dir).reduce((sum, f) => sum + statSync(join(dir, f)).size, 0);
}

export function mediaTotalBytes() {
  return dirSize(DIRS.reels) + dirSize(DIRS.posters) + dirSize(DIRS.avatars);
}

export function generateAll({ log = console.log } = {}) {
  ensureDirs();
  const reels = allReels();
  let i = 0;
  for (const reel of reels) {
    i++;
    const existed = existsSync(join(DIRS.reels, `${reel.key}.mp4`));
    generateReel(reel);
    log(`  [${i}/${reels.length}] ${reel.key}${existed ? " (cached)" : ""}`);
  }
  for (const c of CREATORS) generateAvatar(c, c.primary);
  for (const a of AGENCIES) generateAvatar(a, a.primary); // agency logos
  for (const h of HIRERS) generateAvatar(h, "motion_designer");
  rmSync(DIRS.text, { recursive: true, force: true });
  const mb = (mediaTotalBytes() / 1024 / 1024).toFixed(1);
  log(`Media ready in ${CACHE} — ${reels.length} reels, ${CREATORS.length + AGENCIES.length + HIRERS.length} avatars, ${mb} MB total`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  generateAll();
}
