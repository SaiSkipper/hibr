// The picture everyone sees: the camera, mirrored, with the ink on top.

import { FULL, program, texture, use } from "./gl.js";

const PICTURE = `
uniform sampler2D camera, plain, neon;
uniform float mirror, flash;
in vec2 uv;
out vec4 color;
vec4 glow(vec2 p) {
  // The small copies of a picture are blurred ones: together they make light around the line.
  vec4 g = textureLod(neon, p, 2.5) * 0.45 + textureLod(neon, p, 4.0) * 0.6 + textureLod(neon, p, 5.2) * 0.65 + textureLod(neon, p, 6.2) * 0.5;
  return g;
}
void main() {
  vec2 p = vec2(uv.x, 1.0 - uv.y);
  vec3 c = texture(camera, vec2(mix(p.x, 1.0 - p.x, mirror), p.y)).rgb;
  vec4 g = glow(p);
  c = c * (1.0 - 0.25 * min(1.0, g.a)) + g.rgb * (1.0 - 0.35 * c);
  vec4 n = texture(neon, p);
  c = c * (1.0 - n.a) + n.rgb;
  vec4 i = texture(plain, p);
  c = c * (1.0 - i.a) + i.rgb;
  color = vec4(mix(c, vec3(1), flash), 1);
}`;

export class Stage {
  constructor(canvas) {
    const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("no WebGL 2");
    Object.assign(this, { canvas, gl, live: false, flash: 0, version: -1 });
    this.picture = program(gl, FULL, PICTURE);
    this.camera = texture(gl);
    this.plain = texture(gl);
    this.neon = texture(gl, { filter: gl.LINEAR });
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }

  get aspect() {
    return this.canvas.width / this.canvas.height;
  }

  /** Takes a new camera picture. Returns true if its size has changed. */
  take(image, w, h) {
    const { gl, canvas } = this;
    const k = Math.min(1, 1080 / h);
    const [cw, ch] = [Math.round((w * k) / 2) * 2, Math.round((h * k) / 2) * 2];
    const changed = canvas.width !== cw || canvas.height !== ch;
    if (changed) Object.assign(canvas, { width: cw, height: ch });
    gl.bindTexture(gl.TEXTURE_2D, this.camera);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    this.live = true;
    return changed;
  }

  reset() {
    this.live = false;
    this.flash = 0;
  }

  render(ink, mirror, dt) {
    const { gl } = this;
    if (!this.live) return;
    if (ink.version !== this.version) {
      this.version = ink.version;
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      for (const name of ["plain", "neon"]) {
        gl.bindTexture(gl.TEXTURE_2D, this[name]);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ink[name]);
      }
      gl.generateMipmap(gl.TEXTURE_2D); // the neon sheet is the last one bound
    }
    this.flash = Math.max(0, this.flash - dt * 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    use(gl, this.picture, { camera: this.camera, plain: this.plain, neon: this.neon, mirror: mirror ? 1 : 0, flash: this.flash * 0.8 });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
