---
editLink: false
---

# Effects and transitions

Every built-in effect, written in an element's `effects` as `{ type, ...params }`, and every `<Transition type>`. Hover a card to play it; each page shows the file that made the video and the params it takes. Params outside their ranges, or not listed, are an error when the file resolves; keys in place of a param's value animate it ([Keys, effects and speed](/guide/animation#effects)). Generated from the effect registry (`packages/kit/src/effects/registry.ts`) by `pnpm docs:gen`.

## Effects

### Basic adjustments

<div class="cc-cards">
<PreviewCard code hover title="brightness" link="/reference/effects/brightness" src="previews/effects/brightness" text="Lightens or darkens the picture." />
<PreviewCard code hover title="contrast" link="/reference/effects/contrast" src="previews/effects/contrast" text="Pushes lights and darks apart, or pulls them together." />
<PreviewCard code hover title="saturation" link="/reference/effects/saturation" src="previews/effects/saturation" text="Makes colours richer or greyer." />
<PreviewCard code hover title="hue" link="/reference/effects/hue" src="previews/effects/hue" text="Turns every colour around the colour wheel." />
<PreviewCard code hover title="grayscale" link="/reference/effects/grayscale" src="previews/effects/grayscale" text="Takes the colour out." />
<PreviewCard code hover title="sepia" link="/reference/effects/sepia" src="previews/effects/sepia" text="Tones the picture brown, like an old print." />
<PreviewCard code hover title="invert" link="/reference/effects/invert" src="previews/effects/invert" text="Turns the picture into its negative." />
<PreviewCard code hover title="blur" link="/reference/effects/blur" src="previews/effects/blur" text="Softens the picture; the radius is the Gaussian's standard deviation, in pixels." />
<PreviewCard code hover title="shadow" link="/reference/effects/shadow" src="previews/effects/shadow" text="Casts a soft drop shadow behind the element's own shape." />
</div>

### Vignette and grain

<div class="cc-cards">
<PreviewCard code hover title="vignette" link="/reference/effects/vignette" src="previews/effects/vignette" text="Darkens the edges of a clip, a nested sequence, or everything beneath an adjustment." />
<PreviewCard code hover title="grain" link="/reference/effects/grain" src="previews/effects/grain" text="Adds moving film grain to a clip, a nested sequence, or everything beneath an adjustment." />
</div>

### Colour

<div class="cc-cards">
<PreviewCard code hover title="levels" link="/reference/effects/levels" src="previews/effects/levels" text="Sets the black point, the white point and the gamma between them." />
<PreviewCard code hover title="lut" link="/reference/effects/lut" src="previews/effects/lut" text="Grades through a 3D lookup table from a .cube file." />
<PreviewCard code hover title="exposure" link="/reference/effects/exposure" src="previews/effects/exposure" text="Brightens or darkens in stops, as a camera would." />
<PreviewCard code hover title="vibrance" link="/reference/effects/vibrance" src="previews/effects/vibrance" text="Lifts the muted colours more than the strong ones." />
<PreviewCard code hover title="whiteBalance" link="/reference/effects/whiteBalance" src="previews/effects/whiteBalance" text="Warms or cools the picture, and tints it toward green or magenta." />
<PreviewCard code hover title="shadowsHighlights" link="/reference/effects/shadowsHighlights" src="previews/effects/shadowsHighlights" text="Opens up the shadows or holds back the highlights." />
<PreviewCard code hover title="duotone" link="/reference/effects/duotone" src="previews/effects/duotone" text="Maps the picture's brightness onto two colours." />
<PreviewCard code hover title="recolor" link="/reference/effects/recolor" src="previews/effects/recolor" text="Turns one colour into another and leaves the rest: a red cup made green." />
<PreviewCard code hover title="curves" link="/reference/effects/curves" src="previews/effects/curves" text="Reshapes the tones through curves, for all channels or each one." />
</div>

### Footage

<div class="cc-cards">
<PreviewCard code hover title="colorKey" link="/reference/effects/colorKey" src="previews/effects/colorKey" text="Makes one colour transparent: a green screen." />
<PreviewCard code hover title="regionBlur" link="/reference/effects/regionBlur" src="previews/effects/regionBlur" text="Blurs a box of the frame, to hide a face, a person, a plate or a screen." />
<PreviewCard code hover title="cornerPin" link="/reference/effects/cornerPin" src="previews/effects/cornerPin" text="Moves the picture's four corners, to place it in a screen or a frame." />
<PreviewCard code hover title="zoomBlur" link="/reference/effects/zoomBlur" src="previews/effects/zoomBlur" text="Streaks the picture out from a centre." />
<PreviewCard code hover title="chromaticAberration" link="/reference/effects/chromaticAberration" src="previews/effects/chromaticAberration" text="Splits red and blue apart, as a cheap lens does." />
</div>

### Titles and shapes

<div class="cc-cards">
<PreviewCard code hover title="glow" link="/reference/effects/glow" src="previews/effects/glow" text="Lights a halo around the bright parts. For the haze of footage's own highlights, use bloom." />
<PreviewCard code hover title="outline" link="/reference/effects/outline" src="previews/effects/outline" text="Draws a line around the element's shape." />
<PreviewCard code hover title="longShadow" link="/reference/effects/longShadow" src="previews/effects/longShadow" text="Extrudes a long, hard shadow from the element's shape." />
<PreviewCard code hover title="bevel" link="/reference/effects/bevel" src="previews/effects/bevel" text="Gives the element's shape a raised, lit edge." />
</div>

### Blur

<div class="cc-cards">
<PreviewCard code hover title="directionalBlur" link="/reference/effects/directionalBlur" src="previews/effects/directionalBlur" text="Smears the picture along one direction, as fast motion does. For a radial blur, use zoomBlur." />
<PreviewCard code hover title="bokehBlur" link="/reference/effects/bokehBlur" src="previews/effects/bokehBlur" text="Throws the picture out of focus as a lens does, its highlights blooming into discs." />
<PreviewCard code hover title="tiltShift" link="/reference/effects/tiltShift" src="previews/effects/tiltShift" text="Keeps a band of the picture sharp and blurs the rest, so a scene reads as a miniature." />
<PreviewCard code hover title="sharpen" link="/reference/effects/sharpen" src="previews/effects/sharpen" text="Sharpens the picture's edges and detail, by an unsharp mask." />
</div>

### Distort

<div class="cc-cards">
<PreviewCard code hover title="ripple" link="/reference/effects/ripple" src="previews/effects/ripple" text="Sends rings out from a point across the picture, as ripples on water." />
<PreviewCard code hover title="twirl" link="/reference/effects/twirl" src="previews/effects/twirl" text="Turns the middle of the picture about a point, less and less toward the edge of its reach." />
<PreviewCard code hover title="bulge" link="/reference/effects/bulge" src="previews/effects/bulge" text="Swells the picture around a point, as through a lens, or pinches it inward." />
<PreviewCard code hover title="waveWarp" link="/reference/effects/waveWarp" src="previews/effects/waveWarp" text="Bends the picture in travelling waves, as a flag or a heat haze." />
<PreviewCard code hover title="displacementMap" link="/reference/effects/displacementMap" src="previews/effects/displacementMap" text="Moves the picture's pixels by the colours of a map image: glass, water or heat." />
<PreviewCard code hover title="mirror" link="/reference/effects/mirror" src="previews/effects/mirror" text="Reflects one side of the picture onto the other." />
<PreviewCard code hover title="kaleidoscope" link="/reference/effects/kaleidoscope" src="previews/effects/kaleidoscope" text="Repeats a wedge of the picture around a point, mirrored, as a kaleidoscope does." />
<PreviewCard code hover title="lensDistortion" link="/reference/effects/lensDistortion" src="previews/effects/lensDistortion" text="Bends the picture as a lens does: a barrel's bulge, or a pincushion's pinch." />
<PreviewCard code hover title="turbulentDisplace" link="/reference/effects/turbulentDisplace" src="previews/effects/turbulentDisplace" text="Pushes the picture about with churning noise, as through water or hot air." />
<PreviewCard code hover title="polarCoordinates" link="/reference/effects/polarCoordinates" src="previews/effects/polarCoordinates" text="Wraps the picture round the frame's centre, or unwraps a circle into a strip." />
<PreviewCard code hover title="offset" link="/reference/effects/offset" src="previews/effects/offset" text="Moves the picture, what leaves one edge coming back in at the other." />
</div>

### Stylize

<div class="cc-cards">
<PreviewCard code hover title="halftone" link="/reference/effects/halftone" src="previews/effects/halftone" text="Prints the picture as a screen of dots, in one ink or four." />
<PreviewCard code hover title="pixelate" link="/reference/effects/pixelate" src="previews/effects/pixelate" text="Turns the picture, or a box of it, into a coarse mosaic." />
<PreviewCard code hover title="scanlines" link="/reference/effects/scanlines" src="previews/effects/scanlines" text="Lays the dark lines of an old screen over the picture." />
<PreviewCard code hover title="posterize" link="/reference/effects/posterize" src="previews/effects/posterize" text="Cuts each channel's tones into a few flat bands, as a screen print." />
<PreviewCard code hover title="emboss" link="/reference/effects/emboss" src="previews/effects/emboss" text="Lights the picture's brightness as a raised relief, from one side." />
<PreviewCard code hover title="findEdges" link="/reference/effects/findEdges" src="previews/effects/findEdges" text="Keeps only the picture's outlines, light on black or dark on white." />
<PreviewCard code hover title="tiles" link="/reference/effects/tiles" src="previews/effects/tiles" text="Lays the picture out as square tiles with grout between them." />
<PreviewCard code hover title="glitch" link="/reference/effects/glitch" src="previews/effects/glitch" text="Breaks the picture up as a failing digital signal does: bands slide, blocks jump, colours split." />
<PreviewCard code hover title="vhs" link="/reference/effects/vhs" src="previews/effects/vhs" text="Plays the picture as a worn tape: smeared colour, wobbling lines, a tracking band and snow." />
<PreviewCard code hover title="threshold" link="/reference/effects/threshold" src="previews/effects/threshold" text="Cuts the picture to two colours, by brightness." />
<PreviewCard code hover title="dither" link="/reference/effects/dither" src="previews/effects/dither" text="Cuts each channel to a few levels and mixes them in a pattern, as early computer graphics did." />
<PreviewCard code hover title="oilPaint" link="/reference/effects/oilPaint" src="previews/effects/oilPaint" text="Smooths the picture into flat strokes with crisp edges, as oil paint." />
</div>

### Light and texture

<div class="cc-cards">
<PreviewCard code hover title="lightLeak" link="/reference/effects/lightLeak" src="previews/effects/lightLeak" text="Washes warm light in from the edges, as light leaking into a film camera." />
<PreviewCard code hover title="fractalNoise" link="/reference/effects/fractalNoise" src="previews/effects/fractalNoise" text="Blends a moving cloud of noise over the picture: mist, smoke or texture." />
<PreviewCard code hover title="bloom" link="/reference/effects/bloom" src="previews/effects/bloom" text="Spreads the picture's highlights into a soft haze. For a halo around a title or a shape, use glow." />
<PreviewCard code hover title="lightRays" link="/reference/effects/lightRays" src="previews/effects/lightRays" text="Draws the picture's highlights out into shafts of light from a point." />
</div>

## Transitions

### Fades, wipes and slides

<div class="cc-cards">
<PreviewCard code hover title="crossfade" link="/reference/transitions/crossfade" src="previews/transitions/crossfade" text="Fades one clip into the next." />
<PreviewCard code hover title="dipToBlack" link="/reference/transitions/dipToBlack" src="previews/transitions/dipToBlack" text="Fades out to black, then in to the next clip." />
<PreviewCard code hover title="dipToWhite" link="/reference/transitions/dipToWhite" src="previews/transitions/dipToWhite" text="Fades out to white, then in to the next clip." />
<PreviewCard code hover title="wipe" link="/reference/transitions/wipe" src="previews/transitions/wipe" text="Wipes the next clip over the first, edge first." />
<PreviewCard code hover title="slide" link="/reference/transitions/slide" src="previews/transitions/slide" text="Slides the next clip in over the first." />
<PreviewCard code hover title="push" link="/reference/transitions/push" src="previews/transitions/push" text="Pushes the first clip out as the next comes in." />
</div>

### Shaders

<div class="cc-cards">
<PreviewCard code hover title="iris" link="/reference/transitions/iris" src="previews/transitions/iris" text="Opens the next clip through a growing circle, polygon or star." />
<PreviewCard code hover title="clockWipe" link="/reference/transitions/clockWipe" src="previews/transitions/clockWipe" text="Sweeps the next clip in around a centre, like a clock hand." />
<PreviewCard code hover title="blinds" link="/reference/transitions/blinds" src="previews/transitions/blinds" text="Opens the next clip through turning slats." />
<PreviewCard code hover title="filmBurn" link="/reference/transitions/filmBurn" src="previews/transitions/filmBurn" text="Burns through the film into the next clip." />
<PreviewCard code hover title="pixelDissolve" link="/reference/transitions/pixelDissolve" src="previews/transitions/pixelDissolve" text="Dissolves into the next clip square by square." />
<PreviewCard code hover title="zoom" link="/reference/transitions/zoom" src="previews/transitions/zoom" text="Zooms through the first clip into the next, smearing along the zoom." />
</div>

## Units

A param's name says what kind of value it is, and each kind has one scale:

| Kind | Scale | Params |
|---|---|---|
| strength, mix or share | a fraction, 0 to 1, or -1 to 1 when it goes both ways | `amount`, `opacity`, `softness`, `tolerance`, `tint`, `temperature`, `shadows`, `highlights`, `threshold`, `spill`, `black`, `white`, `smear`, `coverage` (a share of the spacing), `roundness`, `star`, `spread` (of the frame's diagonal), `level`, `sharpness`, `tracking`, `noise` |
| gain | a multiplier | `intensity`, `scale`, `contrast`, `strength`, `zoom` |
| exponent | a power, 1 changes nothing | `gamma` |
| distance | pixels of the composition; a blur's `radius`, a shadow's `blur` (and `bevel`'s `size`) is its Gaussian's standard deviation, as CSS `blur()` reads it | `radius`, `blur`, `thickness`, `feather`, `length`, `distance`, `size`, `spacing`, `gap`, `amplitude`, `wavelength`, `edge`, `x`, `y`, `width`, `blockSize` |
| angle | degrees, clockwise from up | `angle`, `rotation`, `startAngle` |
| position | fractions of the frame, `[x, y]` from the top left (one fraction for a line's `position`) | `center`, `box`, the corners, `position` |
| colour | `"#rgb"` or `"#rrggbb"` | `color`, `dark`, `light`, `ink`, `paper` |
| exposure | stops | `stops` |
| duration | seconds | `holdDuration` |
| rate | per second: pixels for `speed`, changes of the pattern for `evolution` | `speed`, `evolution` |
| count | a whole number | `sides`, `slats`, `columns`, `rows`, `samples`, `octaves`, `levels`, `segments` |
| seed | a whole number; the same seed draws the same pattern | `seed` |
| switch | `true` or `false` | `fade`, `inverted`, `outlineOnly`, `pushOut`, `radial`, `flip`, `grey`, `wrap` |
| curve | `[input, output]` points, 0 to 1 | `rgb`, `red`, `green`, `blue` |
| asset | `"asset:<id>"` from the manifest | `src` |
| choice | a string | `direction`, `curve`, `type`, `blend`, `axis`, `pattern` |

<script setup>
import { onMounted } from "vue";
import { withBase } from "vitepress";
const PAGES = {"brightness":"effects/brightness","contrast":"effects/contrast","saturation":"effects/saturation","hue":"effects/hue","blur":"effects/blur","vignette":"effects/vignette","grain":"effects/grain","shadow":"effects/shadow","grayscale":"effects/grayscale","sepia":"effects/sepia","invert":"effects/invert","levels":"effects/levels","lut":"effects/lut","exposure":"effects/exposure","vibrance":"effects/vibrance","whitebalance":"effects/whiteBalance","shadowshighlights":"effects/shadowsHighlights","duotone":"effects/duotone","recolor":"effects/recolor","curves":"effects/curves","colorkey":"effects/colorKey","regionblur":"effects/regionBlur","cornerpin":"effects/cornerPin","zoomblur":"effects/zoomBlur","chromaticaberration":"effects/chromaticAberration","glow":"effects/glow","outline":"effects/outline","longshadow":"effects/longShadow","bevel":"effects/bevel","halftone":"effects/halftone","pixelate":"effects/pixelate","scanlines":"effects/scanlines","lightleak":"effects/lightLeak","fractalnoise":"effects/fractalNoise","directionalblur":"effects/directionalBlur","bokehblur":"effects/bokehBlur","ripple":"effects/ripple","twirl":"effects/twirl","bulge":"effects/bulge","wavewarp":"effects/waveWarp","displacementmap":"effects/displacementMap","mirror":"effects/mirror","kaleidoscope":"effects/kaleidoscope","posterize":"effects/posterize","emboss":"effects/emboss","findedges":"effects/findEdges","tiles":"effects/tiles","tiltshift":"effects/tiltShift","sharpen":"effects/sharpen","lensdistortion":"effects/lensDistortion","turbulentdisplace":"effects/turbulentDisplace","polarcoordinates":"effects/polarCoordinates","offset":"effects/offset","glitch":"effects/glitch","vhs":"effects/vhs","threshold":"effects/threshold","dither":"effects/dither","oilpaint":"effects/oilPaint","bloom":"effects/bloom","lightrays":"effects/lightRays","crossfade":"transitions/crossfade","diptoblack":"transitions/dipToBlack","diptowhite":"transitions/dipToWhite","wipe":"transitions/wipe","slide":"transitions/slide","push":"transitions/push","iris":"transitions/iris","clockwipe":"transitions/clockWipe","blinds":"transitions/blinds","filmburn":"transitions/filmBurn","pixeldissolve":"transitions/pixelDissolve","zoom":"transitions/zoom"};
onMounted(() => {
  const page = PAGES[location.hash.slice(1).toLowerCase()];
  if (page) location.replace(withBase("/reference/" + page));
});
</script>
