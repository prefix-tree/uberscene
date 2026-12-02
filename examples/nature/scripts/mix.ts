// The music-first check: how far the film's recorded sounds sit under its music, measured, not guessed.
//
//   pnpm --filter @uberscene/example-nature mix
//   pnpm --filter @uberscene/example-ocean mix        (the same check on another film: its path is the argument)
//
// It renders the film's sound three times (the film, the music alone, the recordings alone) and reads each with
// ffmpeg's EBU R128 meter every tenth of a second, then holds the mix to four rules:
//
//   bed    wherever the music plays, the recordings' short-term loudness (3 s) is 25 LU or more under the music's
//   cue    a single sound may rise to 15 LU under the music for an instant (momentary loudness, 400 ms)
//   break  where the music is quiet, the recordings stay under -38 LUFS (momentary)
//   film   the whole film at -14 LUFS (±1), its true peak at -1 dBFS or under
//
// A line a second shows where each stands. It exits 1 when a rule is broken.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const repo = join(import.meta.dirname, "..", "..", "..");
const cli = join(repo, "packages", "render", "src", "cli.ts");
/** The film to check: the argument, else the nature film. */
const film = process.argv[2] ? resolve(process.argv[2]) : join(import.meta.dirname, "..", "video.tsx");
const here = dirname(film);
const out = mkdtempSync(join(tmpdir(), "film-mix-"));

const BED = 25;
const CUE = 15;
const BREAK = -38;
const FILM = -14;
/** Below this the music counts as quiet (a break, the film's tail). */
const QUIET = -40;

/** Renders a copy of the film, changed by `edit`, to a WAV. The copy sits beside the film, so its imports resolve. */
function renderSound(name: string, edit: (source: string) => string): string {
  const source = readFileSync(film, "utf8");
  const copy = join(here, `.mix-${name}.tsx`);
  const wav = join(out, `${name}.wav`);
  writeFileSync(copy, edit(source));
  try {
    execFileSync("npx", ["tsx", cli, copy, "--out", wav], { cwd: repo, stdio: ["ignore", "ignore", "inherit"] });
  } finally {
    rmSync(copy, { force: true });
  }
  return wav;
}

/** One reading of the meter: momentary and short-term loudness at a time. */
interface Reading {
  readonly t: number;
  readonly m: number;
  readonly s: number;
}

/** The meter's readings, every 0.1 s, and the file's integrated loudness and true peak. */
function meter(wav: string): { readings: Reading[]; lufs: number; peak: number } {
  const run = spawnSync(
    "ffmpeg",
    ["-hide_banner", "-nostats", "-i", wav, "-af", "ebur128=peak=true", "-f", "null", "-"],
    {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  const readings: Reading[] = [];
  for (const line of run.stderr.split("\n")) {
    const m = /t:\s*([\d.]+)\s+TARGET:.*?M:\s*(-?[\d.]+|-inf)\s+S:\s*(-?[\d.]+|-inf)/.exec(line);
    if (m) readings.push({ t: Number(m[1]), m: num(m[2]), s: num(m[3]) });
  }
  const summary = run.stderr.slice(run.stderr.lastIndexOf("Summary"));
  return {
    readings,
    lufs: Number(/I:\s+(-?[\d.]+) LUFS/.exec(summary)?.[1] ?? -70),
    peak: Number(/Peak:\s+(-?[\d.]+) dBFS/.exec(summary)?.[1] ?? -70),
  };
}

const num = (v: string | undefined): number => (v === undefined || v === "-inf" ? -120 : Number(v));

// The constants that set the recordings' levels, at 0 for the music alone.
const silenceRecordings = (src: string) =>
  src.replace(/const UNDER = [\d.]+;/, "const UNDER = 0;").replace(/const CUE = [\d.]+;/, "const CUE = 0;");
const silenceMusic = (src: string) => src.replace(/(id="score"[^>]*?volume=\{)[\d.]+(\})/, "$10$2");

process.stdout.write("rendering the film, the music alone and the recordings alone…\n");
const whole = meter(renderSound("film", (s) => s));
const music = meter(renderSound("music", silenceRecordings));
const recordings = meter(renderSound("recordings", silenceMusic));
rmSync(out, { recursive: true, force: true });

const problems: string[] = [];
const fmt = (v: number) => (v <= -120 ? "  -inf" : v.toFixed(1).padStart(6));
process.stdout.write("\n     s   music S  record S   under     music M  record M   under\n");
const n = Math.min(music.readings.length, recordings.readings.length);
let worstBed = Number.POSITIVE_INFINITY;
let worstCue = Number.POSITIVE_INFINITY;
for (let i = 0; i < n; i++) {
  const mu = music.readings[i] as Reading;
  const re = recordings.readings[i] as Reading;
  // The short-term window needs 3 s of sound before it means anything.
  const bedUnder = mu.s - re.s;
  const cueUnder = mu.m - re.m;
  if (mu.t >= 3 && mu.s > QUIET && re.s > -120) {
    worstBed = Math.min(worstBed, bedUnder);
    if (bedUnder < BED) problems.push(`bed at ${mu.t.toFixed(1)} s: recordings only ${bedUnder.toFixed(1)} LU under`);
  }
  if (mu.m > QUIET && re.m > -120) {
    worstCue = Math.min(worstCue, cueUnder);
    if (cueUnder < CUE) problems.push(`cue at ${mu.t.toFixed(1)} s: recordings only ${cueUnder.toFixed(1)} LU under`);
  }
  if (mu.m <= QUIET && re.m > BREAK)
    problems.push(`break at ${mu.t.toFixed(1)} s: recordings at ${re.m.toFixed(1)} LUFS`);
  if (Math.abs(mu.t - Math.round(mu.t)) < 0.05) {
    process.stdout.write(
      `${mu.t.toFixed(0).padStart(6)}  ${fmt(mu.s)}  ${fmt(re.s)}  ${fmt(bedUnder)}     ${fmt(mu.m)}  ${fmt(re.m)}  ${fmt(cueUnder)}\n`,
    );
  }
}
if (Math.abs(whole.lufs - FILM) > 1) problems.push(`the film is at ${whole.lufs} LUFS, not ${FILM}`);
if (whole.peak > -1) problems.push(`the film's true peak is ${whole.peak} dBFS, over -1`);

process.stdout.write(
  `\nfilm ${whole.lufs} LUFS, true peak ${whole.peak} dBFS; music ${music.lufs} LUFS, recordings ${recordings.lufs} LUFS\n`,
);
process.stdout.write(
  `recordings at least ${worstBed.toFixed(1)} LU under the music (short-term; rule ${BED}), ${worstCue.toFixed(1)} LU (momentary; rule ${CUE})\n`,
);
// Readings 0.1 s apart repeat one problem many times; one line per rule and second is enough.
const firsts = new Map<string, string>();
for (const p of problems) {
  const key = /^(\w+) at (\d+)/.exec(p)?.slice(1).join(" ") ?? p;
  if (!firsts.has(key)) firsts.set(key, p);
}
const shown = [...firsts.values()];
if (shown.length) {
  process.stdout.write(`\n${shown.length} problems:\n${shown.slice(0, 30).join("\n")}\n`);
  process.exit(1);
}
process.stdout.write("music first: every rule holds\n");
