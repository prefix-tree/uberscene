import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";

import { isCue, MOMENT_FORMS, subtitles } from "@uberscene/sdk";

import { addAsset, describeAdded, snippetOf } from "./add";
import { blockSheet, formatBlocks, listBlocks } from "./blocks";
import { addBlock, placeBlock, updateBlocks } from "./blocks-add";
import { QUALITIES, type QualityName, type VideoCodec } from "./encoding";
import type { FontFile, FontWeight } from "./fonts";
import { fontSheet, formatFonts, listFonts } from "./fonts-list";
import { inspect } from "./inspect";
import { checkLayout, formatLayout, type Insets, SAFE_ZONES, type SafeZoneName } from "./layout-check";
import { formatLint, lintErrors, lintFiles } from "./lint-files";
import { type LoadOptions, loadVideo } from "./load";
import { renderLook } from "./look";
import { mediaFolders } from "./manifest-file";
import { matteCommand } from "./matte/cli";
import { directoryResolver } from "./media";
import { checkMotion, formatMotion } from "./motion-check";
import { installCodec } from "./native/codecs";
import { formatQueue, readQueue, runQueue } from "./queue";
import { draftPath, type RenderOptions, renderVideo } from "./renderer";
import { installSkills } from "./skills";
import { soundCommand } from "./sounds/cli";
import { renderSlides, renderStill } from "./still";
import { checkSync, formatSync } from "./sync-check";
import { CHROME_MILESTONE, cachedChrome, installChrome } from "./web/chrome";
import { formatWhere, whereThings } from "./where";

/** --check-layout or --check-motion found issues: apart from 1 (an error) and 2 (usage), so a script can tell them apart. */
const EXIT_LAYOUT_ISSUES = 3;

const USAGE = `Usage: uberscene <file.tsx> --out <video.mp4|.webm|.mp3|.wav> [--draft] [options]
       uberscene <file.tsx> --still <seconds> --out <image.png|.jpg> [options]
       uberscene <file.tsx> --slides [--out <folder>] [--format png|jpg] [options]
       uberscene <file.tsx> --check-layout [--safe-zone <zone>] [--subject <x,y,w,h>] [--json] [options]
       uberscene <file.tsx> --check-motion [--min <s>] [--step <s>] [--from <s> --to <s>] [--json] [options]
       uberscene <file.tsx> --srt <captions.srt> | --vtt <captions.vtt> [--from <s> --to <s>]
       uberscene <file.tsx> --check-sync [--json] [options]
       uberscene inspect <file.tsx> [--at <moments>] [--json] [--manifest <file>] [--props <json>]
       uberscene inspect <file.tsx> --events [--in <stretch>] [--kinds <kinds>] [--json]
       uberscene lint <file.tsx>... [--fix] [--json] [--manifest <file>]
       uberscene look <file.tsx> [--at <moments> | --around <id>] [--without <id>] [--listen <stretch>]
                    [--zones <zone>] [--out look.png] [options]
       uberscene look <file.tsx> --motion <stretch> [--step <s>] [--listen <stretch>] [--out look.png] [options]
       uberscene where <file.tsx> --at <moments> [--safe-zone <zone>] [--json] [options]
       uberscene fonts [--for <role>] [--category <category>] [--sheet fonts.png [--text <words>]] [--json]
       uberscene blocks [--for <job>] [--aspect <shape>] [--sheet blocks.png] [--json]
       uberscene blocks add <name|source> [--into <video.tsx> --track <id> --at <moment> [--id <id>] [--duration <s>]]
                    [--dir <folder>] [--force]
       uberscene blocks update [<name>...] [--dir <folder>] [--force]
       uberscene add <media file>... [--manifest <file>] [--id <id>] [--transcript <file>] [--beats | --no-beats] [--bpm <n> [--first-beat <s>]] [--no-waveform]
       uberscene browser install
       uberscene codecs install
       uberscene matte <footage> [--model <name>] [--accept-licence] [--id <id>] [--manifest <file>] [--force] [--json]
       uberscene matte models [--json]
       uberscene matte install [<model>] [--accept-licence]
       uberscene skills install [--dir <folder>] [--force]
       uberscene sound [<name> [--duration <s>] [--seed <n>] [--id <id>] [--out <file.wav>] [--manifest <file>]] [--json]
       uberscene queue <jobs.json> [--continue-on-error] [--json] [--media <dir>] [--tabs <n>] [--quiet]

  Every export draws its frames in Chrome. The first one downloads Chrome for Testing ${CHROME_MILESTONE} into
  ~/.cache/uberscene/browsers (or UBERSCENE_BROWSER_CACHE); UBERSCENE_CHROMIUM names a Chrome ${CHROME_MILESTONE} to use
  instead. The export runs on Chrome ${CHROME_MILESTONE} only; UBERSCENE_ANY_CHROME=1 lets it draw on another, with a
  warning, where that one cannot be had. UBERSCENE_CODECS=native (or native-decode, native-encode; experimental)
  decodes footage and encodes the export with UberScene's own codecs instead of the browser's; the first such export
  downloads them into ~/.cache/uberscene/codecs (or UBERSCENE_CODEC_CACHE).

  inspect               print the timeline as text, without a browser: each track and element with its seconds,
                        the words each clip plays, effects, keyframes and cuts; --json prints flat rows instead
  --at <moments>        (inspect) what is on screen and heard at each moment, comma-separated. A moment is one of:
                        ${MOMENT_FORMS}
  --events              (inspect) every moment of the video in one list, in time order: beats, words, cuts,
                        elements starting and ending, markers, shots and silences; a cut, a start or an end says
                        which beat it is nearest and by how many milliseconds. --json prints { events: [...] }
  --in <stretch>        (inspect --events) only a stretch: all, a range such as 2..6, or an element's id
  --kinds <kinds>       (inspect --events) only these kinds, comma-separated: beat,cut
  look                  draw many frames in one browser start, as one contact sheet (--out, default look.png), and
                        print what each cell is as JSON. Without --at or --around: the first frame of each clip,
                        both sides of every cut and each overlay, as an editor skims a cut
  --around <id>         (look) five moments across a transition, or an element coming in, in and going out
  --without <id>        (look) each frame twice, with and without an effect, an adjustment or an overlay
  --motion <stretch>    (look) read a move: a strip of small frames at even steps across a range such as 2..3 or
                        an element's id, each labelled with its time. Twelve frames unless --step <s> says how
                        far apart they are. On its own: not with --at, --around or --without
  --zones <zone>        (look) draw a safe zone over every cell (the zones --safe-zone takes): what is outside it
                        shaded, and an outline round each overlay, the captions and each named part, red where
                        it leaves the zone or the frame. The legend's cells gain "things": where each one is.
                        Not with --without
  --listen <stretch>    (look) show the sound of a stretch under the cells: all, a range such as 2..6, or an
                        element's id. The strip is the mix's waveform with a time scale and the words said; the
                        legend says how loud it is and where it is silent
  --cell <px>           (look) the width of a cell's picture (default 480; in a --motion strip 240, or 180 for
                        a portrait video)
  --columns <n>         (look) cells in a row (default up to 4, up to 12 in a --motion strip)
  --frames <dir>        (look) also write each cell's full frame there as PNG
  --no-cache            (look, --still) draw every frame again. Without it, frames are kept in .uberscene/cache
                        beside the file, keyed by what draws them, and a frame an edit did not touch is read from
                        there without starting a browser
  fonts                 list the fonts to choose from: the bundled families and a short list from Google Fonts,
                        each with its category, its weights, what it suits and how it looks; --json prints rows
  --for <role>          (fonts) only families that suit a role: headline, body, captions, numbers or accent
  --category <name>     (fonts) only one category: sans, serif, slab, condensed, display, handwriting or mono
  --sheet <image>       (fonts) also draw the listed families as one image, each setting the same words in its
                        heaviest weight and its regular one. The first time, Google's are downloaded into the
                        font cache
  --text <words>        (fonts --sheet) the words to set; default "Make It Move 2026"
  blocks                list the blocks that ship with this CLI: scene-sized pieces of motion design (a grid that
                        counts, a wall of characters, a row of points) to copy into the project and place in a
                        <Layer>, each with what it shows, when to use it and when not, its props and what times it
  --for <job>           (blocks) only blocks whose title, description, uses or tags mention every word given
  --aspect <shape>      (blocks) only blocks laid out for a frame shape: 9:16, 16:9, 1:1 or 4:5
  --sheet <image>       (blocks) also paste the listed blocks' previews into one image, numbered as listed; no
                        browser needed
  blocks add <name>     copy a block into the project as blocks/<name>.tsx beside uberscene.json (or --dir
                        <folder>), recorded in the manifest with this version and the copy's hash, and print the
                        line that imports it. A different file already there wants --force
  blocks add <source>   the same for a block from outside: a GitHub path (owner/repo/path, #ref for a branch, tag or
                        commit), an https URL or a file (./my-block.tsx). It is copied without being run; a
                        downloaded one is placed by --into only once its copy is there, for you to have read
  --into <video.tsx>    (blocks add) also place it: import it in the video and add <Layer> holding it at the end of
                        --track <id>, starting --at a moment (4.5, hook, hook.end or hook@word:14), lasting
                        --duration <s> (default the block's length), named --id (default the block's name). The
                        video is read back; if it has new errors it is left as it was. --import offers a package it
                        needs, as for an export
  blocks update         replace each recorded copy (or the ones named) with its source's block as it is now when nobody has
                        edited it; an edited copy is left alone and what differs is printed, unless --force
  skills install        write the agent skills that ship with this CLI: uberscene into .claude/skills/uberscene (or
                        --dir <folder>), so the agent learns this version's commands, and uberscene-setup beside it,
                        so it can install, check and upgrade UberScene. Again after an upgrade, it replaces the
                        folders it wrote; a folder with edits, or one it did not write, wants --force
  add                   write each media file's entry into the manifest (default: the nearest uberscene.json): its
                        kind, length, size, frame rate and sound, read from the file, and its words from the
                        transcript beside it (talk.json from Whisper or ElevenLabs, talk.vtt or talk.srt)
  --id <id>             (add) the asset id; default the file name without its extension
  --transcript <file>   (add) a transcript other than the one beside the media
  --beats               (add) find the beats of a video's sound too (a sound file with no transcript gets them anyway),
                        so clips and overlays can be cut on beat:N
  --no-beats            (add) find no beats
  --bpm <n>             (add) set the beats as a grid at this tempo instead of finding them
  --first-beat <s>      (add) with --bpm, the second of the first beat (default 0)
  --no-waveform         (add) leave the sound unmeasured. By default its waveform is kept (what a picture of the
                        timeline draws) and a sound file's onset (where it first reaches half its loudest, which
                        <Audio align="onset"> places on the frame). AAC, Opus and MP3 need ffmpeg on the PATH
  lint                  check each file's text against the conventions that keep it editable: literal ids, timing
                        the timeline can show, free code on the video's clock, assets in the manifest, and props
                        spelled the way an earlier version took them. One line per finding, as a compiler prints
                        them; it exits 1 when an error is left. The file is read, never run
  --fix                 (lint) write each file with the fixes its findings carry, then report what is left
  queue <jobs.json>     export several videos in order, then print one line per job and the totals; exits 1 unless
                        every job rendered. The file is { "jobs": [...] } or the list alone; a job is { file, out }
                        with any of props, from, to, codec, quality, bitrate, manifest, draft and silent, meaning
                        what the flags of the same name mean. Paths are relative to the queue file. Every job is
                        checked before the first renders. --media, --tabs, --font, --import, --keyframe and
                        --continue apply to every job; --json prints the summary as JSON
  --continue-on-error   (queue) run every job even when one fails; without it the first failure stops the queue
  browser install       download Chrome for Testing now, rather than on the first export
  codecs install        download the native codecs for this machine now, rather than on the first native export
  --srt <file>          also write the captions the cut plays as SRT, timed like the export (alone: only that)
  --vtt <file>          the same as WebVTT

  --out <file>          where to write; the extension picks the container: .mp4 (H.264 and AAC), .webm (VP9 and
                        Opus), .mov (ProRes, native encoder only), or .mp3/.wav for the soundtrack alone
  --still <s>           write the frame at this time as a PNG or JPEG instead of a video
  --slides              write one image per <Slide>, as <name>-<n>.png in the --out folder (default: out)
  --format <png|jpg>    (slides) the kind of image; default png
  --asset <id>=<file>   the file to read for one asset, over the media folder; repeatable
  --check-layout        print every overlay that leaves the frame or the safe zone, or covers captions or the
                        subject: where it is in the file, when, and how to fix it, as a compiler does; writes no
                        file, and exits 3 when it finds issues
  --check-motion        print every stretch where nothing on screen moves for --min seconds (default 1): small
                        frames every --step seconds (default 0.2), each compared with the next, as the export draws
                        them; writes no file, and exits 3 when it finds one
  --min <s>             (check-motion) the shortest still stretch it reports
  --check-sync          print how the picture sits on the music, without a browser: each cut and each start on
                        screen with its nearest beat and its distance from it, the ones that miss a beat by a
                        little, and music that stops mid-beat with no fade; writes no file, and exits 3 when it
                        finds issues
  --json                print the layout, motion or sync check as JSON instead
  where                 print where each thing on screen is at each moment of --at: its box in pixels, whether it
                        is in the frame and in each safe zone (tiktok, reels and shorts for a portrait video,
                        or the one --safe-zone names), and what it overlaps. A part a layer's code names with
                        data-name="lamp" is listed too, as <layer id>/lamp; --json prints the same as data
  --safe-zone <zone>    tiktok, reels, shorts, title-safe (default) or action-safe, or top,right,bottom,left fractions
  --subject <x,y,w,h>   where the subject is, as fractions of the frame, for footage the manifest has no subjects for
  --step <s>            seconds between layout samples (default: every frame), or between the frames of a
                        --motion strip
  --manifest <file>     asset manifest JSON (default: the file's \`manifest\` export, then the nearest
                        uberscene.json from the file's folder upward)
  --media <dir>         folder holding one file per asset id (default: the file's folder, the manifest's,
                        then media/ beside the manifest)
  --props <json>        props for the file's component
  --from <s> --to <s>   render only this part of the composition
  --codec <name>        avc (default for .mp4), vp9 (default for .webm), or av1 in either; prores (.mov) with
                        UBERSCENE_CODECS=native-encode
  --bitrate <bps>       video bits per second (default: about 0.1 per pixel per frame)
  --quality <preset>    very-low, low, medium, high or very-high, in place of --bitrate
  --draft               a render for watching, not keeping: every second frame, each shown twice as long, at half
                        the width and height and a low quality preset. Written beside --out as <name>.draft.<ext>
  --tabs <n>            pages of the browser that render pieces at once (default 1)
  --copy                copy encoded pictures from the source where a cut shows nothing else (VP9 at the composition's
                        size and rate), and render only the ends; fast for plain cuts
  --keyframe <seconds>  seconds between keyframes (default 2)
  --frame-timeout <s>   seconds one frame may take before the command fails, naming the frame (default 60)
  --silent              no soundtrack
  --font <spec>         extra font for titles: Name=file.ttf, Name:700=file.ttf or Name:700:italic=file.ttf
  --import <spec>       a module the file may import beyond react, zod and the kit: three, or name=specifier
                        (a package, or a path relative to the file); the editor must offer the same modules
  --continue            draw the grey placeholder for an asset that cannot be read, instead of failing
  sound                 list the sound kit: cues (a tick, a hit, a whoosh, a riser) and beds (wind, rain, fire,
                        water), made in code, the same bytes on every machine. With a name: write it as a WAV into
                        media/ beside the manifest (or --out) and add it, as <name> (or --id)
  --duration <s>        (sound) its length; default the sound's own
  --seed <n>            (sound) another take of the same sound; the asset is <name>-<n> unless --id says
  matte makes the matte of a footage file for <Clip cutout>: <name>.matte.webm beside it, one greyscale frame for
  each of the footage's, white where the person is, added to the manifest with "matte" on the footage. The model runs
  in Chrome with ONNX Runtime for the web (\`npm i -D onnxruntime-web\`). UberScene lists models, it does not ship
  them: the first use of one shows its licence and downloads it from its own source into ~/.cache/uberscene/models
  (or UBERSCENE_MODEL_CACHE); --accept-licence (or UBERSCENE_ACCEPT_LICENCE=<name>) accepts it without asking.
  matte models lists them; UBERSCENE_MODEL_REGISTRY adds your own, as a JSON file of the same shape.
  --model <name>        the model; default rvm-resnet50 (RobustVideoMatting, GPL-3.0)
  --accept-licence      accept the model's licence, for scripts and agents

  --quiet               no progress
`;

/**
 * One for the whole command: a Ctrl-C or a kill while a video is exported stops it, and the export removes its partial
 * file and closes its codec processes. Outside an export the signals do what they always do.
 */
const interrupt = new AbortController();
let interruptedBy: "SIGINT" | "SIGTERM" | null = null;
const SIGNAL_EXIT = { SIGINT: 130, SIGTERM: 143 } as const;

/** Runs `work` with SIGINT and SIGTERM aborting `interrupt`; a second signal quits at once. */
async function interruptible<T>(work: () => Promise<T>): Promise<T> {
  const stop = (signal: "SIGINT" | "SIGTERM"): void => {
    if (interruptedBy) process.exit(SIGNAL_EXIT[signal]);
    interruptedBy = signal;
    process.stderr.write(`\nstopping the export and removing its partial file (${signal} again to quit at once)\n`);
    interrupt.abort();
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  try {
    return await work();
  } finally {
    process.off("SIGINT", stop);
    process.off("SIGTERM", stop);
  }
}

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: "string" },
      for: { type: "string" },
      aspect: { type: "string" },
      category: { type: "string" },
      sheet: { type: "string" },
      text: { type: "string" },
      tabs: { type: "string" },
      "frame-timeout": { type: "string" },
      keyframe: { type: "string" },
      manifest: { type: "string" },
      media: { type: "string" },
      props: { type: "string" },
      from: { type: "string" },
      min: { type: "string" },
      "check-motion": { type: "boolean" },
      "check-sync": { type: "boolean" },
      events: { type: "boolean" },
      in: { type: "string" },
      kinds: { type: "string" },
      to: { type: "string" },
      codec: { type: "string" },
      bitrate: { type: "string" },
      quality: { type: "string" },
      still: { type: "string" },
      slides: { type: "boolean" },
      format: { type: "string" },
      asset: { type: "string", multiple: true },
      "check-layout": { type: "boolean" },
      fix: { type: "boolean" },
      json: { type: "boolean" },
      "safe-zone": { type: "string" },
      subject: { type: "string" },
      step: { type: "string" },
      silent: { type: "boolean" },
      font: { type: "string", multiple: true },
      import: { type: "string", multiple: true },
      continue: { type: "boolean" },
      copy: { type: "boolean" },
      quiet: { type: "boolean" },
      help: { type: "boolean", short: "h" },
      id: { type: "string" },
      transcript: { type: "string" },
      beats: { type: "boolean" },
      "no-beats": { type: "boolean" },
      bpm: { type: "string" },
      "first-beat": { type: "string" },
      "no-waveform": { type: "boolean" },
      srt: { type: "string" },
      vtt: { type: "string" },
      at: { type: "string" },
      around: { type: "string" },
      motion: { type: "string" },
      zones: { type: "string" },
      draft: { type: "boolean" },
      without: { type: "string" },
      cell: { type: "string" },
      columns: { type: "string" },
      frames: { type: "string" },
      "no-cache": { type: "boolean" },
      listen: { type: "string" },
      dir: { type: "string" },
      force: { type: "boolean" },
      into: { type: "string" },
      track: { type: "string" },
      duration: { type: "string" },
      model: { type: "string" },
      "accept-licence": { type: "boolean" },
      seed: { type: "string" },
      "continue-on-error": { type: "boolean" },
    },
  });
  if (positionals[0] === "add") return add(positionals.slice(1), values);
  if (positionals[0] === "skills") {
    if (positionals[1] !== "install" || positionals.length > 2) {
      process.stderr.write(USAGE);
      return 2;
    }
    const results = installSkills({
      ...(values.dir === undefined ? {} : { dir: values.dir }),
      ...(values.force ? { force: true } : {}),
    });
    for (const [i, result] of results.entries()) {
      const from = result.previous && result.previous !== result.version ? ` (was ${result.previous})` : "";
      const name = i === 0 ? "the UberScene skill" : "the setup skill";
      process.stderr.write(`${name} ${result.version}${from} → ${result.dir} (${result.files.length} files)\n`);
    }
    if (results.length === 1)
      process.stderr.write(
        "the setup skill was left out: --dir is not a folder named uberscene, so there is no skills folder to put it beside\n",
      );
    return 0;
  }
  const limit = values["frame-timeout"] === undefined ? undefined : Number(values["frame-timeout"]);
  if (limit !== undefined && !(limit > 0))
    throw new Error(`--frame-timeout wants seconds above 0, got "${values["frame-timeout"]}"`);
  const frameTimeout = limit === undefined ? {} : { frameTimeout: limit };
  // How every command loads the file: the manifest, the props and the modules given on the command line.
  const loadOptions = {
    ...(values.manifest ? { manifest: resolve(values.manifest) } : {}),
    ...(values.props ? { props: JSON.parse(values.props) as Record<string, unknown> } : {}),
    ...(values.import ? { imports: Object.fromEntries(values.import.map(readImport)) } : {}),
  };
  const assets = Object.fromEntries((values.asset ?? []).map(readAsset));
  if (positionals[0] === "queue") {
    if (!positionals[1] || positionals.length > 2) {
      process.stderr.write(USAGE);
      return 2;
    }
    return queue(positionals[1], values, loadOptions, frameTimeout);
  }
  if (positionals[0] === "fonts") {
    if (positionals.length > 1) {
      process.stderr.write(USAGE);
      return 2;
    }
    const fonts = listFonts({
      ...(values.for === undefined ? {} : { role: values.for }),
      ...(values.category === undefined ? {} : { category: values.category }),
    });
    if (values.sheet !== undefined) {
      const drawn = await fontSheet({
        fonts,
        out: resolve(values.sheet),
        ...(values.text === undefined ? {} : { text: values.text }),
        onLog: (m: string) => process.stderr.write(`${m}\n`),
        ...frameTimeout,
      });
      for (const w of drawn.warnings) process.stderr.write(`warning: ${w}\n`);
      process.stderr.write(
        `${values.sheet}: ${drawn.families.length} families, ${drawn.columns} to a row, ${drawn.width}x${drawn.height}\n`,
      );
    }
    process.stdout.write(values.json ? `${JSON.stringify(fonts, null, 2)}\n` : formatFonts(fonts));
    return 0;
  }
  if (positionals[0] === "blocks" && positionals[1] === "add") return blocksAdd(positionals.slice(2), values);
  if (positionals[0] === "blocks" && positionals[1] === "update")
    return await blocksUpdate(positionals.slice(2), values);
  if (positionals[0] === "blocks") {
    if (positionals.length > 1) {
      process.stderr.write(USAGE);
      return 2;
    }
    const blocks = listBlocks({
      ...(values.for === undefined ? {} : { for: values.for }),
      ...(values.aspect === undefined ? {} : { aspect: values.aspect }),
    });
    if (values.sheet !== undefined) {
      const drawn = await blockSheet(blocks, resolve(values.sheet));
      process.stderr.write(
        `${values.sheet}: ${drawn.names.length} blocks, ${drawn.columns} to a row, ${drawn.width}x${drawn.height}\n`,
      );
    }
    process.stdout.write(values.json ? `${JSON.stringify(blocks, null, 2)}\n` : formatBlocks(blocks));
    return 0;
  }
  if (positionals[0] === "inspect") {
    const target = positionals[1];
    if (!target || positionals.length > 2) {
      process.stderr.write(USAGE);
      return 2;
    }
    const video = await loadVideo(target, loadOptions);
    const result = inspect(target, video.state, {
      knobs: video.knobs,
      ...(values.at !== undefined ? { at: values.at } : {}),
      ...(values.json ? { json: true } : {}),
      ...(values.events ? { events: true } : {}),
      ...(values.in !== undefined ? { in: values.in } : {}),
      ...(values.kinds !== undefined ? { kinds: values.kinds } : {}),
    });
    process.stdout.write(result.output);
    for (const e of result.errors) process.stderr.write(`error: ${e}\n`);
    return result.errors.length > 0 ? 1 : 0;
  }
  if (positionals[0] === "lint") {
    const files = positionals.slice(1);
    if (files.length === 0) {
      process.stderr.write(USAGE);
      return 2;
    }
    const results = lintFiles(files, {
      ...(values.manifest ? { manifest: values.manifest } : {}),
      ...(values.fix ? { fix: true } : {}),
    });
    for (const r of results) if (r.fixed.length > 0) process.stderr.write(`${r.file}: fixed ${r.fixed.length}\n`);
    process.stdout.write(values.json ? `${JSON.stringify(results, null, 2)}\n` : formatLint(results));
    return lintErrors(results) > 0 ? 1 : 0;
  }
  if (positionals[0] === "browser") {
    if (positionals[1] !== "install") {
      process.stderr.write(USAGE);
      return 2;
    }
    // A Chrome already in the cache is kept: the command needs no network then, as on a CI runner with a warm cache.
    const cached = await cachedChrome();
    const path = cached ?? (await installChrome((m) => process.stderr.write(`${m}\n`)));
    process.stderr.write(`Chrome is at ${path}${cached ? " (already in the cache)" : ""}\n`);
    return 0;
  }
  if (positionals[0] === "matte") return matteCommand(positionals.slice(1), values, USAGE);
  if (positionals[0] === "sound") return soundCommand(positionals.slice(1), values, USAGE);
  if (positionals[0] === "codecs") {
    if (positionals[1] !== "install") {
      process.stderr.write(USAGE);
      return 2;
    }
    // The native codecs for UBERSCENE_CODECS, from this version's GitHub release; one already there is kept.
    const path = await installCodec((m) => process.stderr.write(`${m}\n`));
    process.stderr.write(`the native codecs are at ${path}\n`);
    return 0;
  }
  if (positionals[0] === "look") {
    if (values.draft) throw new Error("--draft is a render of the video; look draws its own small frames");
    const target = positionals[1];
    if (!target || positionals.length > 2) {
      process.stderr.write(USAGE);
      return 2;
    }
    const video = await loadVideo(target, loadOptions);
    for (const e of video.state.errors) process.stderr.write(`warning: ${e.id ?? "?"}: ${e.message}\n`);
    const result = await renderLook({
      state: video.state,
      source: video.source,
      media: directoryResolver(mediaIn(values.media, target, video.manifestPath), video.manifest, assets),
      out: resolve(values.out ?? "look.png"),
      fonts: (values.font ?? []).map(readFont),
      onLog: (m: string) => process.stderr.write(`${m}\n`),
      ...frameTimeout,
      ...(values.at !== undefined ? { at: values.at } : {}),
      ...(values.around !== undefined ? { around: values.around } : {}),
      ...(values.motion !== undefined ? { motion: values.motion } : {}),
      ...(values.zones !== undefined ? { zones: readZone(values.zones) } : {}),
      ...(values.step !== undefined ? { step: numberFlag("step", values.step) } : {}),
      ...(values.without !== undefined ? { without: values.without } : {}),
      ...(values.cell !== undefined ? { cell: numberFlag("cell", values.cell) } : {}),
      ...(values.columns !== undefined ? { columns: numberFlag("columns", values.columns) } : {}),
      ...(values.frames ? { frames: resolve(values.frames) } : {}),
      ...(values.listen !== undefined ? { listen: values.listen } : {}),
      ...(values["no-cache"] ? {} : { cacheDir: cacheDirOf(target) }),
      ...(values.continue ? { onAssetError: "continue" as const } : {}),
    });
    for (const w of result.warnings) process.stderr.write(`warning: ${w}\n`);
    for (const e of result.errors) process.stderr.write(`error: ${e}\n`);
    const { errors: _errors, warnings: _warnings, ...legend } = result;
    process.stdout.write(`${JSON.stringify(legend, null, 2)}\n`);
    if (result.sheet)
      process.stderr.write(
        `${result.sheet}: ${result.cells.length} cells, ${result.width}x${result.height}${result.cached > 0 ? ` (${result.cached} from the cache)` : ""}\n`,
      );
    return result.errors.length > 0 ? 1 : 0;
  }
  if (positionals[0] === "where") {
    const target = positionals[1];
    if (!target || positionals.length > 2 || values.at === undefined) {
      process.stderr.write(USAGE);
      return 2;
    }
    const video = await loadVideo(target, loadOptions);
    for (const e of video.state.errors) process.stderr.write(`warning: ${e.id ?? "?"}: ${e.message}\n`);
    const result = await whereThings({
      state: video.state,
      source: video.source,
      media: directoryResolver(mediaIn(values.media, target, video.manifestPath), video.manifest, assets),
      at: values.at,
      fonts: (values.font ?? []).map(readFont),
      onLog: (m: string) => process.stderr.write(`${m}\n`),
      ...frameTimeout,
      ...(values["safe-zone"] ? { safeZone: readZone(values["safe-zone"]) } : {}),
    });
    for (const w of result.warnings) process.stderr.write(`warning: ${w}\n`);
    for (const e of result.errors) process.stderr.write(`error: ${e}\n`);
    const { errors: _errors, warnings: _warnings, ...report } = result;
    process.stdout.write(values.json ? `${JSON.stringify(report, null, 2)}\n` : formatWhere(result));
    return result.errors.length > 0 ? 1 : 0;
  }
  const [file] = positionals;
  const checking = Boolean(values["check-layout"] || values["check-motion"] || values["check-sync"]);
  const subtitlesOnly = !values.out && !checking && Boolean(values.srt || values.vtt);
  if (values.help || !file || (!values.out && !checking && !subtitlesOnly && !values.slides)) {
    process.stderr.write(USAGE);
    return values.help ? 0 : 2;
  }
  const loaded = await loadVideo(file, loadOptions);
  for (const e of loaded.state.errors) process.stderr.write(`warning: ${e.id ?? "?"}: ${e.message}\n`);
  const media = directoryResolver(mediaIn(values.media, file, loaded.manifestPath), loaded.manifest, assets);
  // Subtitles first: they need no rendering, and a long export should not be the thing that delays them.
  for (const [format, path] of [
    ["srt", values.srt],
    ["vtt", values.vtt],
  ] as const) {
    if (!path) continue;
    const range = {
      ...(values.from !== undefined ? { from: numberFlag("from", values.from) } : {}),
      ...(values.to !== undefined ? { to: numberFlag("to", values.to) } : {}),
    };
    if (![...loaded.state.items.values()].some((p) => isCue(p.kind)))
      process.stderr.write(`warning: ${file} has no captions; ${path} holds none\n`);
    writeFileSync(resolve(path), subtitles(loaded.state, { format, ...range }));
    process.stderr.write(`${path}: ${format === "srt" ? "SRT" : "WebVTT"} captions\n`);
  }
  if (subtitlesOnly) return 0;
  if (values["check-sync"]) {
    if (values["check-layout"] || values["check-motion"])
      throw new Error("--check-sync is a check of its own; run the checks one at a time");
    const report = checkSync(loaded.state);
    process.stdout.write(values.json ? `${JSON.stringify(report, null, 2)}\n` : formatSync(file, report));
    return report.issues.length > 0 ? EXIT_LAYOUT_ISSUES : 0;
  }
  const fonts = (values.font ?? []).map(readFont);
  const common = {
    state: loaded.state,
    source: loaded.source,
    media,
    fonts,
    onLog: (m: string) => process.stderr.write(`${m}\n`),
    ...frameTimeout,
  };
  if (values.draft && (checking || values.still !== undefined || values.copy))
    throw new Error(
      `--draft is a render of the video for watching; leave out ${values["check-layout"] ? "--check-layout" : values["check-motion"] ? "--check-motion" : values.still !== undefined ? "--still" : "--copy"}`,
    );
  if (values["check-layout"] && values["check-motion"])
    throw new Error("--check-layout and --check-motion are two checks; run them one at a time");
  if (values.min !== undefined && !values["check-motion"]) throw new Error("--min goes with --check-motion");
  if (values["check-motion"]) {
    const result = await checkMotion({
      ...common,
      ...(values.min !== undefined ? { min: numberFlag("min", values.min) } : {}),
      ...(values.step !== undefined ? { step: numberFlag("step", values.step) } : {}),
      ...(values.from !== undefined ? { from: numberFlag("from", values.from) } : {}),
      ...(values.to !== undefined ? { to: numberFlag("to", values.to) } : {}),
      ...(values["no-cache"] ? {} : { cacheDir: cacheDirOf(file) }),
    });
    process.stdout.write(values.json ? `${JSON.stringify(result, null, 2)}\n` : formatMotion(result));
    return result.still.length > 0 ? EXIT_LAYOUT_ISSUES : 0;
  }
  if (values["check-layout"]) {
    const result = await checkLayout({
      ...common,
      source: { ...loaded.source, file },
      ...(values["safe-zone"] ? { safeZone: readZone(values["safe-zone"]) } : {}),
      ...(values.subject ? { subject: readSubject(values.subject) } : {}),
      ...(values.step !== undefined ? { step: numberFlag("step", values.step) } : {}),
      ...(values.from !== undefined ? { from: numberFlag("from", values.from) } : {}),
      ...(values.to !== undefined ? { to: numberFlag("to", values.to) } : {}),
    });
    process.stdout.write(values.json ? `${JSON.stringify(result, null, 2)}\n` : formatLayout(result));
    return result.issues.length > 0 ? EXIT_LAYOUT_ISSUES : 0;
  }
  if (values.format !== undefined && !values.slides) throw new Error("--format goes with --slides");
  if (values.slides) {
    if (values.still !== undefined || values.draft || values.copy)
      throw new Error(
        `--slides writes one image per slide; leave out ${values.still !== undefined ? "--still" : values.draft ? "--draft" : "--copy"}`,
      );
    const format = values.format ?? "png";
    if (format !== "png" && format !== "jpg") throw new Error(`--format wants png or jpg, got "${values.format}"`);
    if ((loaded.state.slides ?? []).length === 0)
      throw new Error(`${file} has no slides: --slides writes one image per <Slide> in <Slides>`);
    const stills = await renderSlides({
      ...common,
      dir: resolve(values.out ?? "out"),
      name: basename(file, extname(file)),
      format,
      ...(values.continue ? { onAssetError: "continue" as const } : {}),
      ...(values["no-cache"] ? {} : { cacheDir: cacheDirOf(file) }),
    });
    for (const still of stills) {
      for (const w of still.warnings) process.stderr.write(`warning: ${w}\n`);
      process.stderr.write(
        `${still.out}: slide ${still.number} (${still.id}), ${still.width}x${still.height}${still.cached ? " (from the cache)" : ""}\n`,
      );
    }
    return 0;
  }
  const out = values.out as string; // the usage check above: only the checks and --slides run without --out
  if (values.still !== undefined) {
    const time = Number(values.still);
    if (!Number.isFinite(time)) throw new Error(`--still wants seconds, got "${values.still}"`);
    const still = await renderStill({
      ...common,
      out: resolve(out),
      time,
      ...(values.continue ? { onAssetError: "continue" as const } : {}),
      ...(values["no-cache"] ? {} : { cacheDir: cacheDirOf(file) }),
    });
    for (const w of still.warnings) process.stderr.write(`warning: ${w}\n`);
    process.stderr.write(
      `${values.out}: frame ${still.frame}, ${still.width}x${still.height}${still.cached ? " (from the cache)" : ""}\n`,
    );
    return 0;
  }
  if (values.quality !== undefined && !(values.quality in QUALITIES))
    throw new Error(`--quality wants ${Object.keys(QUALITIES).join(", ")}, got "${values.quality}"`);
  if (values.quality !== undefined && values.bitrate !== undefined)
    throw new Error("--quality and --bitrate both set the size; pass one");
  if (values.codec !== undefined && !["avc", "vp9", "av1", "prores"].includes(values.codec))
    throw new Error(`--codec wants avc, vp9, av1 or prores, got "${values.codec}"`);
  await exportVideo(common, out, {
    ...exportFlags(values),
    ...(values.draft ? { draft: true } : {}),
    ...(values.from !== undefined ? { from: numberFlag("from", values.from) } : {}),
    ...(values.to !== undefined ? { to: numberFlag("to", values.to) } : {}),
    ...(values.codec ? { codec: values.codec as VideoCodec } : {}),
    ...(values.bitrate !== undefined ? { bitrate: numberFlag("bitrate", values.bitrate) } : {}),
    ...(values.quality ? { quality: values.quality as QualityName } : {}),
    ...(values.silent ? { silent: true } : {}),
    ...(values.copy ? { copy: true } : {}),
  });
  return 0;
}

/** How one video export is made: the flags the single command and a queue job share. */
interface VideoExport {
  readonly draft?: boolean;
  readonly from?: number;
  readonly to?: number;
  readonly codec?: VideoCodec;
  readonly bitrate?: number;
  readonly quality?: QualityName;
  readonly silent?: boolean;
  readonly copy?: boolean;
  readonly keyframe?: number;
  readonly continue?: boolean;
  readonly tabs: number;
  readonly quiet?: boolean;
}

/** The flags every video export of one command takes, single or queued. */
function exportFlags(values: {
  tabs?: string | undefined;
  keyframe?: string | undefined;
  continue?: boolean | undefined;
  quiet?: boolean | undefined;
}): VideoExport {
  const tabs = values.tabs === undefined ? 1 : Math.floor(Number(values.tabs));
  if (!(tabs >= 1)) throw new Error(`--tabs wants a number of pages, got "${values.tabs}"`);
  return {
    tabs,
    ...(values.keyframe !== undefined ? { keyframe: numberFlag("keyframe", values.keyframe) } : {}),
    ...(values.continue ? { continue: true } : {}),
    ...(values.quiet ? { quiet: true } : {}),
  };
}

/** One video export with its progress, warnings and result line, as the single command and a queue job print them. */
async function exportVideo(common: Omit<RenderOptions, "out">, out: string, how: VideoExport): Promise<void> {
  const tty = process.stderr.isTTY && !how.quiet;
  // A draft goes beside the file --out names, under its own name: it never replaces the video.
  const written = how.draft ? draftPath(out) : out;
  // A queue stopped during one job does not start the next.
  if (interrupt.signal.aborted) throw new Error("render aborted");
  const result = await interruptible(() =>
    renderVideo({
      ...common,
      signal: interrupt.signal,
      ownSignals: true,
      out: resolve(written),
      ...(how.draft ? { draft: true } : {}),
      tabs: how.tabs,
      ...(how.from !== undefined ? { from: how.from } : {}),
      ...(how.to !== undefined ? { to: how.to } : {}),
      ...(how.codec ? { videoCodec: how.codec } : {}),
      ...(how.bitrate !== undefined ? { bitrate: how.bitrate } : {}),
      ...(how.quality ? { quality: how.quality } : {}),
      ...(how.silent ? { silent: true } : {}),
      ...(how.copy ? { smartCopy: true } : {}),
      ...(how.keyframe !== undefined ? { keyFrameInterval: how.keyframe } : {}),
      ...(how.continue ? { onAssetError: "continue" as const } : {}),
      onProgress: tty ? (p) => process.stderr.write(`\rframe ${p.frame}/${p.frames}`) : () => undefined,
    }),
  );
  if (tty) process.stderr.write("\n");
  for (const w of result.warnings) process.stderr.write(`warning: ${w}\n`);
  const seconds = (result.wallMs / 1000).toFixed(1);
  process.stderr.write(
    `${written}: ${how.draft ? "a draft, every second frame at half size: " : ""}${result.frames} frames, ${result.width}x${result.height} at ${Number(result.fps.toFixed(3))} fps${result.audio ? ", with sound" : ""}, in ${seconds}s${result.tabs > 1 ? ` on ${result.tabs} tabs` : ""}${result.copiedFrames > 0 ? `, ${result.copiedFrames} frames copied` : ""}${nativeNote(result.codecs)} (${(result.frames / (result.wallMs / 1000)).toFixed(1)} fps)\n`,
  );
}

/** `uberscene queue jobs.json`: each job exported in order, then one summary; exits 1 unless every job rendered. */
async function queue(
  path: string,
  values: Parameters<typeof exportFlags>[0] & {
    "continue-on-error"?: boolean | undefined;
    json?: boolean | undefined;
    media?: string | undefined;
    font?: string[] | undefined;
    asset?: string[] | undefined;
  },
  loadOptions: LoadOptions,
  frameTimeout: { frameTimeout?: number },
): Promise<number> {
  const assets = Object.fromEntries((values.asset ?? []).map(readAsset));
  const jobs = readQueue(path);
  const flags = exportFlags(values);
  const fonts = (values.font ?? []).map(readFont);
  const report = await runQueue(jobs, {
    ...(values["continue-on-error"] ? { continueOnError: true } : {}),
    onStart: (job, i, count) => process.stderr.write(`[${i + 1}/${count}] ${job.label.file} -> ${job.label.out}\n`),
    render: async (job) => {
      const loaded = await loadVideo(job.file, {
        ...loadOptions,
        ...(job.props ? { props: job.props } : {}),
        ...(job.manifest ? { manifest: job.manifest } : {}),
      });
      for (const e of loaded.state.errors) process.stderr.write(`warning: ${e.id ?? "?"}: ${e.message}\n`);
      const common = {
        state: loaded.state,
        source: loaded.source,
        media: directoryResolver(mediaIn(values.media, job.file, loaded.manifestPath), loaded.manifest, assets),
        fonts,
        onLog: (m: string) => process.stderr.write(`${m}\n`),
        ...frameTimeout,
      };
      // Queues tend to write into an out/ folder: make it, as the single command does not need to.
      mkdirSync(dirname(job.out), { recursive: true });
      await exportVideo(common, job.out, {
        ...flags,
        ...(job.draft ? { draft: true } : {}),
        ...(job.from !== undefined ? { from: job.from } : {}),
        ...(job.to !== undefined ? { to: job.to } : {}),
        ...(job.codec ? { codec: job.codec } : {}),
        ...(job.bitrate !== undefined ? { bitrate: job.bitrate } : {}),
        ...(job.quality ? { quality: job.quality } : {}),
        ...(job.silent ? { silent: true } : {}),
      });
    },
  });
  if (values.json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  else process.stderr.write(formatQueue(report));
  return report.done === report.jobs.length ? 0 : 1;
}

/** What each number flag takes, for its check and its message. */
const NUMBER_FLAGS: Record<string, { readonly wants: string; readonly ok: (n: number) => boolean }> = {
  from: { wants: "seconds", ok: (n) => n >= 0 },
  to: { wants: "seconds above 0", ok: (n) => n > 0 },
  step: { wants: "seconds above 0", ok: (n) => n > 0 },
  cell: { wants: "pixels above 0", ok: (n) => n > 0 },
  columns: { wants: "a whole number of columns", ok: (n) => Number.isInteger(n) && n >= 1 },
  bitrate: { wants: "bits per second above 0", ok: (n) => n > 0 },
  keyframe: { wants: "seconds above 0", ok: (n) => n > 0 },
  bpm: { wants: "beats per minute above 0", ok: (n) => n > 0 },
  "first-beat": { wants: "seconds", ok: (n) => n >= 0 },
};

/**
 * A number flag's value. Anything but a finite number in its range is an error that names the flag: `--from 1:30`
 * would otherwise reach the export as NaN and give an empty or broken file.
 */
function numberFlag(flag: keyof typeof NUMBER_FLAGS, value: string): number {
  const rule = NUMBER_FLAGS[flag] as (typeof NUMBER_FLAGS)[string];
  const n = Number(value);
  if (value.trim() === "" || !Number.isFinite(n) || !rule.ok(n))
    throw new Error(`--${flag} wants ${rule.wants}, got "${value}"`);
  return n;
}

function numbers(spec: string, flag: string): number[] {
  const parts = spec.split(",").map(Number);
  if (parts.length !== 4 || !parts.every((v) => Number.isFinite(v) && v >= 0 && v <= 1))
    throw new Error(`${flag} wants four fractions 0..1 separated by commas, got "${spec}"`);
  return parts;
}

function readZone(spec: string): SafeZoneName | Insets {
  if (spec in SAFE_ZONES) return spec as SafeZoneName;
  if (!spec.includes(","))
    throw new Error(`--safe-zone wants ${Object.keys(SAFE_ZONES).join(", ")} or top,right,bottom,left, got "${spec}"`);
  const [top = 0, right = 0, bottom = 0, left = 0] = numbers(spec, "--safe-zone");
  return { top, right, bottom, left };
}

function readSubject(spec: string): { x: number; y: number; w: number; h: number } {
  const [x = 0, y = 0, w = 0, h = 0] = numbers(spec, "--subject");
  return { x, y, w, h };
}

/** Where media is looked for: the folder named, or the video's, the manifest's and `media/` beside the manifest. */
const mediaIn = (given: string | undefined, video: string, manifestPath: string | undefined): string[] =>
  given === undefined ? mediaFolders(dirname(resolve(video)), manifestPath) : [resolve(given)];

/** `uberscene add <media>...`: one manifest entry per file. */
async function add(
  files: readonly string[],
  values: {
    manifest?: string | undefined;
    id?: string | undefined;
    transcript?: string | undefined;
    beats?: boolean | undefined;
    "no-beats"?: boolean | undefined;
    bpm?: string | undefined;
    "first-beat"?: string | undefined;
    "no-waveform"?: boolean | undefined;
  },
): Promise<number> {
  if (files.length === 0) {
    process.stderr.write(USAGE);
    return 2;
  }
  if (values["first-beat"] !== undefined && values.bpm === undefined)
    throw new Error("--first-beat goes with --bpm: it places the first beat of the grid");
  if (files.length > 1 && (values.id || values.transcript))
    throw new Error("--id and --transcript name one asset; add the files one at a time with them");
  for (const media of files) {
    const result = await addAsset(media, {
      ...(values.manifest ? { manifest: values.manifest } : {}),
      ...(values.id ? { id: values.id } : {}),
      ...(values.transcript ? { transcript: values.transcript } : {}),
      ...(values.beats ? { beats: true } : values["no-beats"] ? { beats: false } : {}),
      ...(values.bpm !== undefined ? { bpm: numberFlag("bpm", values.bpm) } : {}),
      ...(values["first-beat"] !== undefined ? { firstBeat: numberFlag("first-beat", values["first-beat"]) } : {}),
      ...(values["no-waveform"] ? { waveform: false } : {}),
    });
    for (const w of result.warnings) process.stderr.write(`warning: ${w}\n`);
    process.stderr.write(`${describeAdded(result)} → ${result.manifest}\n`);
    const snippet = snippetOf(result);
    if (snippet) process.stderr.write(`  ${snippet}\n`);
  }
  return 0;
}

async function blocksAdd(
  names: readonly string[],
  values: {
    dir?: string | undefined;
    force?: boolean | undefined;
    into?: string | undefined;
    track?: string | undefined;
    at?: string | undefined;
    id?: string | undefined;
    duration?: string | undefined;
    import?: string[] | undefined;
  },
): Promise<number> {
  const spec = names[0];
  if (!spec || names.length > 1) {
    process.stderr.write(USAGE);
    return 2;
  }
  if (values.into !== undefined && (values.track === undefined || values.at === undefined))
    throw new Error("--into wants --track <id> and --at <moment>: the track the block goes on and when it starts");
  if (values.into === undefined && (values.track ?? values.at ?? values.duration) !== undefined)
    throw new Error("--track, --at and --duration place a block in a video, so they go with --into <video.tsx>");
  const duration = values.duration === undefined ? undefined : Number(values.duration);
  if (duration !== undefined && !(duration > 0))
    throw new Error(`--duration wants seconds above 0, got "${values.duration}"`);
  const added = await addBlock(spec, {
    ...(values.dir === undefined ? {} : { dir: values.dir }),
    ...(values.force ? { force: true } : {}),
  });
  const { name } = added;
  const where = relative(process.cwd(), added.file) || added.file;
  process.stderr.write(
    `${name}: ${added.status === "copied" ? "copied to" : "already in"} ${where}, recorded in ${relative(process.cwd(), added.manifest) || added.manifest}\n`,
  );
  if (added.from !== undefined && added.downloaded && added.status === "copied")
    process.stderr.write(
      `${name}: this is code from ${added.from}. It has not been run; read it before you render a video that uses it\n`,
    );
  const offered = new Set((values.import ?? []).map((spec) => readImport(spec)[0]));
  const needs = added.packages.filter((p) => !offered.has(p));
  if (needs.length > 0)
    process.stderr.write(
      `${name}: it imports ${needs.join(", ")}: install that in the project, and give ${needs.map((p) => `--import ${p}`).join(" ")} to every command that reads the video\n`,
    );
  if (values.into === undefined) {
    process.stdout.write(
      `import { ${added.component} } from "./${where
        .replace(/\.tsx$/, "")
        .split(sep)
        .join("/")}";\n\n` +
        `<Layer id="${name}" start={0} duration={…}>\n  <${added.component} />\n</Layer>\n\n` +
        "The import is written from the project's folder; from a video elsewhere, make the path relative to it. Set the\n" +
        "block's props on the tag where it is placed; " +
        (added.from === undefined ? "`uberscene blocks` lists them.\n" : "its schema, in the copy, lists them.\n"),
    );
    return 0;
  }
  const placed = await placeBlock(added, {
    video: values.into,
    track: values.track as string,
    at: values.at as string,
    ...(values.id === undefined ? {} : { id: values.id }),
    ...(duration === undefined ? {} : { duration }),
    ...(values.import ? { imports: Object.fromEntries(values.import.map(readImport)) } : {}),
  });
  process.stderr.write(`${name}: placed in ${values.into} as <Layer id="${placed.id}">\n`);
  process.stdout.write(`${placed.layer}\n`);
  return 0;
}

async function blocksUpdate(
  names: readonly string[],
  values: { dir?: string | undefined; force?: boolean | undefined },
): Promise<number> {
  const results = await updateBlocks(names, {
    ...(values.dir === undefined ? {} : { dir: values.dir }),
    ...(values.force ? { force: true } : {}),
  });
  for (const r of results) {
    const to = r.from === undefined ? "this version" : `${r.from} as it is now`;
    const said = {
      updated: `updated to ${to}${r.from === undefined ? "" : "; read it before you render"}`,
      current: `already ${to}`,
      replaced: `edited, replaced by ${to} (--force)`,
      edited: "edited since it was added: left alone; --force replaces it",
      missing: "recorded but its file is gone: add it again",
      failed: `left as it was: ${r.reason}`,
    } as const;
    process.stderr.write(`${r.name}: ${said[r.status]} (${relative(process.cwd(), r.file) || r.file})\n`);
    if (r.diff) process.stdout.write(r.diff);
  }
  return results.some((r) => r.status === "edited" || r.status === "missing" || r.status === "failed") ? 1 : 0;
}

/** Where a file's frames are kept: `.uberscene/cache` beside it. */
function cacheDirOf(file: string): string {
  return join(dirname(resolve(file)), ".uberscene", "cache");
}

function readFont(spec: string): FontFile {
  const eq = spec.indexOf("=");
  if (eq < 1) throw new Error(`--font wants Name=file, got "${spec}"`);
  const [name = "", weight, style] = spec.slice(0, eq).split(":");
  const w = weight ? Number(weight) : 400;
  if (![100, 200, 300, 400, 500, 600, 700, 800, 900].includes(w))
    throw new Error(`--font weight must be 100 to 900, got "${weight}"`);
  if (style && style !== "normal" && style !== "italic")
    throw new Error(`--font style must be normal or italic, got "${style}"`);
  return {
    name,
    data: readFileSync(spec.slice(eq + 1)),
    weight: w as FontWeight,
    style: style === "italic" ? "italic" : "normal",
  };
}

/** `three` offers the package under its own name; `name=specifier` offers a package or a file under the name the cut imports. */
/** `id=file`: the file one asset is read from, over the media folder. */
function readAsset(spec: string): [string, string] {
  const eq = spec.indexOf("=");
  if (eq < 1 || eq === spec.length - 1) throw new Error(`--asset wants id=file, got "${spec}"`);
  return [spec.slice(0, eq), resolve(spec.slice(eq + 1))];
}

function readImport(spec: string): [string, string] {
  const eq = spec.indexOf("=");
  if (eq === 0) throw new Error(`--import wants name or name=specifier, got "${spec}"`);
  return eq < 0 ? [spec, spec] : [spec.slice(0, eq), spec.slice(eq + 1)];
}

main().then(
  (code) => process.exit(interruptedBy ? SIGNAL_EXIT[interruptedBy] : code),
  (error: unknown) => {
    if (interruptedBy) {
      process.stderr.write(`stopped by ${interruptedBy}\n`);
      process.exit(SIGNAL_EXIT[interruptedBy]);
    }
    process.stderr.write(`error: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  },
);

/** ", native decode and encode" when UBERSCENE_CODECS turned the native codecs on. */
function nativeNote(codecs: { readonly decode: string; readonly encode: string }): string {
  const sides = [codecs.decode === "native" ? "decode" : null, codecs.encode === "native" ? "encode" : null];
  const on = sides.filter((s): s is string => s !== null);
  return on.length ? `, native ${on.join(" and ")}` : "";
}
