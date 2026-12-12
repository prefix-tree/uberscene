// The captured picture as 8-bit I420 for the native encoder, made on the GPU: a shader writes the three planes packed
// into one RGBA target, four samples a texel, and one `readPixels` gives the tight planes in order. That sends Node and
// the encoder 1.5 bytes a pixel instead of RGBA's 4, and leaves the encoder nothing to convert.
//
// The numbers are the encoder's own (`native/src/convert.rs`, `i420_from_rgba`): BT.709, limited range, each chroma
// sample the average of its 2×2 block's. Done in floats here, a sample can land one step from the integer result.

const VERTEX = `#version 300 es
void main() {
  // One triangle that covers the target.
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D picture;
uniform int width;
uniform int height;
out vec4 color;

vec3 rgbAt(int x, int y) {
  return texelFetch(picture, ivec2(x, y), 0).rgb * 255.0;
}
float luma(vec3 c) {
  return 16.0 + (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) * 219.0 / 255.0;
}
vec2 chroma(vec3 c) {
  float y = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
  return vec2(128.0 + (c.b - y) * 224.0 / (1.8556 * 255.0), 128.0 + (c.r - y) * 224.0 / (1.5748 * 255.0));
}
// The average of a chroma sample's 2x2 block, as Cb and Cr.
vec2 chromaAt(int cx, int cy) {
  vec2 sum = vec2(0.0);
  for (int dy = 0; dy < 2; dy++)
    for (int dx = 0; dx < 2; dx++) sum += chroma(rgbAt(2 * cx + dx, 2 * cy + dy));
  return sum / 4.0;
}

void main() {
  int tx = int(gl_FragCoord.x);
  // readPixels returns the bottom texel row first, so texel row y is row y of the buffer.
  int ty = int(gl_FragCoord.y);
  int quads = width / 4;
  vec4 v;
  if (ty < height) {
    for (int i = 0; i < 4; i++) v[i] = luma(rgbAt(tx * 4 + i, ty));
  } else {
    // A chroma plane is (width/2) x (height/2) samples: one texel row holds two of its rows.
    int quarter = height / 4;
    int row = ty - height;
    bool cr = row >= quarter;
    int index = ((cr ? row - quarter : row) * quads + tx) * 4;
    int chromaWidth = width / 2;
    for (int i = 0; i < 4; i++) {
      vec2 c = chromaAt((index + i) % chromaWidth, (index + i) / chromaWidth);
      v[i] = cr ? c.y : c.x;
    }
  }
  color = clamp(floor(v + 0.5), 0.0, 255.0) / 255.0;
}`;

export interface I420Reader {
  /** The picture on `source` as tight I420, `width × height × 1.5` bytes. */
  read(source: TexImageSource): Uint8Array<ArrayBuffer>;
}

/**
 * A reader for pictures of this size, or null where it cannot run: no WebGL2, or a size whose planes do not pack into
 * whole texels (a width that is not a multiple of 8, a height that is not a multiple of 4). The caller then sends RGBA.
 */
export function i420Reader(width: number, height: number): I420Reader | null {
  if (width % 8 !== 0 || height % 4 !== 0) return null;
  const canvas = new OffscreenCanvas(width / 4, (height * 3) / 2);
  const gl = canvas.getContext("webgl2", { antialias: false, depth: false, premultipliedAlpha: false });
  if (!gl) return null;
  const shader = (type: number, text: string): WebGLShader => {
    const s = gl.createShader(type) as WebGLShader;
    gl.shaderSource(s, text);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`I420 shader: ${gl.getShaderInfoLog(s)}`);
    return s;
  };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(`I420 program: ${gl.getProgramInfoLog(program)}`);
  // biome-ignore lint/correctness/useHookAtTopLevel: WebGL's useProgram, not a React hook.
  gl.useProgram(program);
  gl.uniform1i(gl.getUniformLocation(program, "width"), width);
  gl.uniform1i(gl.getUniformLocation(program, "height"), height);
  gl.uniform1i(gl.getUniformLocation(program, "picture"), 0);
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.viewport(0, 0, canvas.width, canvas.height);
  return {
    read(source) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const out = new Uint8Array((width * height * 3) / 2);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, out);
      return out;
    },
  };
}
