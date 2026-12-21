import type { RoomId } from './types';

export interface RoomCameraState {
  yaw: number;
  pitch: number;
  distance: number;
}

type RGB = [number, number, number];

function mat4Perspective(fovRad: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1.0 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  const out = new Float32Array(16);
  out[0] = f / Math.max(aspect, 0.1);
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

function mat4LookAt(
  eye: [number, number, number],
  center: [number, number, number],
  up: [number, number, number]
): Float32Array {
  let zx = eye[0] - center[0];
  let zy = eye[1] - center[1];
  let zz = eye[2] - center[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  const out = new Float32Array(16);
  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

function mat4Mul(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

class SolidMeshBuilder {
  data: number[] = [];

  pushTri(
    p1: [number, number, number],
    p2: [number, number, number],
    p3: [number, number, number],
    n: [number, number, number],
    c: RGB
  ) {
    this.data.push(
      p1[0], p1[1], p1[2], n[0], n[1], n[2], c[0], c[1], c[2],
      p2[0], p2[1], p2[2], n[0], n[1], n[2], c[0], c[1], c[2],
      p3[0], p3[1], p3[2], n[0], n[1], n[2], c[0], c[1], c[2]
    );
  }

  pushQuad(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    n: [number, number, number],
    col: RGB
  ) {
    this.pushTri(a, b, c, n, col);
    this.pushTri(a, c, d, n, col);
  }

  pushBox(
    cx: number,
    cy: number,
    cz: number,
    w: number,
    h: number,
    d: number,
    col: RGB,
    yaw = 0
  ) {
    const hw = w / 2;
    const hh = h / 2;
    const hd = d / 2;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);

    const rot = (x: number, y: number, z: number): [number, number, number] => [
      cx + x * cos + z * sin,
      cy + y,
      cz - x * sin + z * cos,
    ];
    const rotN = (nx: number, ny: number, nz: number): [number, number, number] => [
      nx * cos + nz * sin,
      ny,
      -nx * sin + nz * cos,
    ];

    this.pushQuad(rot(-hw, hh, hd), rot(hw, hh, hd), rot(hw, hh, -hd), rot(-hw, hh, -hd), rotN(0, 1, 0), col);
    this.pushQuad(rot(-hw, -hh, -hd), rot(hw, -hh, -hd), rot(hw, -hh, hd), rot(-hw, -hh, hd), rotN(0, -1, 0), col);
    this.pushQuad(rot(-hw, -hh, hd), rot(hw, -hh, hd), rot(hw, hh, hd), rot(-hw, hh, hd), rotN(0, 0, 1), col);
    this.pushQuad(rot(hw, -hh, -hd), rot(-hw, -hh, -hd), rot(-hw, hh, -hd), rot(hw, hh, -hd), rotN(0, 0, -1), col);
    this.pushQuad(rot(hw, -hh, hd), rot(hw, -hh, -hd), rot(hw, hh, -hd), rot(hw, hh, hd), rotN(1, 0, 0), col);
    this.pushQuad(rot(-hw, -hh, -hd), rot(-hw, -hh, hd), rot(-hw, hh, hd), rot(-hw, hh, -hd), rotN(-1, 0, 0), col);
  }

  pushCylinder(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    height: number,
    col: RGB,
    segs = 20
  ) {
    const hh = height / 2;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const x0 = cx + Math.cos(a0) * radius;
      const z0 = cz + Math.sin(a0) * radius;
      const x1 = cx + Math.cos(a1) * radius;
      const z1 = cz + Math.sin(a1) * radius;

      const am = (a0 + a1) / 2;
      const sn: [number, number, number] = [Math.cos(am), 0, Math.sin(am)];
      this.pushQuad([x0, cy - hh, z0], [x0, cy + hh, z0], [x1, cy + hh, z1], [x1, cy - hh, z1], sn, col);
      this.pushTri([cx, cy + hh, cz], [x1, cy + hh, z1], [x0, cy + hh, z0], [0, 1, 0], col);
      this.pushTri([cx, cy - hh, cz], [x0, cy - hh, z0], [x1, cy - hh, z1], [0, -1, 0], col);
    }
  }
}

const PALETTE = {
  floor: [0.84, 0.86, 0.87] as RGB,
  floorLine: [0.74, 0.77, 0.79] as RGB,
  wall: [0.93, 0.93, 0.91] as RGB,
  wallAccent: [0.86, 0.86, 0.83] as RGB,
  glass: [0.74, 0.84, 0.82] as RGB,
  glassStripe: [0.88, 0.91, 0.90] as RGB,
  ceiling: [0.95, 0.95, 0.94] as RGB,
  walnut: [0.30, 0.20, 0.14] as RGB,
  oak: [0.72, 0.56, 0.37] as RGB,
  charcoal: [0.15, 0.16, 0.18] as RGB,
  steel: [0.46, 0.49, 0.52] as RGB,
  mauve: [0.43, 0.29, 0.31] as RGB,
  tanLeather: [0.48, 0.34, 0.26] as RGB,
  oliveChair: [0.45, 0.47, 0.40] as RGB,
  screen: [0.08, 0.10, 0.12] as RGB,
  led: [0.98, 0.99, 0.96] as RGB,
  gold: [0.78, 0.62, 0.22] as RGB,
};

function addRoomShell(m: SolidMeshBuilder, w: number, h: number, d: number, rightGlass = false) {
  const hw = w / 2;
  const hd = d / 2;

  m.pushQuad([-hw, 0, hd], [hw, 0, hd], [hw, 0, -hd], [-hw, 0, -hd], [0, 1, 0], PALETTE.floor);

  for (let gx = -hw + 0.8; gx < hw; gx += 0.8) {
    m.pushBox(gx, 0.002, 0, 0.015, 0.004, d, PALETTE.floorLine);
  }
  for (let gz = -hd + 0.8; gz < hd; gz += 0.8) {
    m.pushBox(0, 0.002, gz, w, 0.004, 0.015, PALETTE.floorLine);
  }

  m.pushQuad([-hw, 0, -hd], [hw, 0, -hd], [hw, h, -hd], [-hw, h, -hd], [0, 0, 1], PALETTE.wall);
  m.pushQuad([hw, 0, hd], [-hw, 0, hd], [-hw, h, hd], [hw, h, hd], [0, 0, -1], PALETTE.wall);
  m.pushQuad([-hw, 0, hd], [-hw, 0, -hd], [-hw, h, -hd], [-hw, h, hd], [1, 0, 0], PALETTE.wallAccent);
  m.pushQuad(
    [hw, 0, -hd],
    [hw, 0, hd],
    [hw, h, hd],
    [hw, h, -hd],
    [-1, 0, 0],
    rightGlass ? PALETTE.glass : PALETTE.wallAccent
  );
  if (rightGlass) {
    for (let sy = 0.7; sy <= 1.85; sy += 0.14) {
      m.pushBox(hw - 0.01, sy, 0, 0.01, 0.04, d - 0.1, PALETTE.glassStripe);
    }
  }
  m.pushQuad([-hw, h, -hd], [hw, h, -hd], [hw, h, hd], [-hw, h, hd], [0, -1, 0], PALETTE.ceiling);

  m.pushBox(0, 0.04, -hd + 0.02, w, 0.08, 0.03, PALETTE.steel);
  m.pushBox(-hw + 0.02, 0.04, 0, 0.03, 0.08, d, PALETTE.steel);
}

function addMauveSwivelChair(m: SolidMeshBuilder, x: number, z: number, yaw: number) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const tx = (lx: number, lz: number): [number, number] => [
    x + lx * cos + lz * sin,
    z - lx * sin + lz * cos,
  ];
  m.pushCylinder(x, 0.22, z, 0.03, 0.42, PALETTE.charcoal, 12);
  m.pushBox(x, 0.03, z, 0.52, 0.03, 0.04, PALETTE.charcoal, yaw + Math.PI / 4);
  m.pushBox(x, 0.03, z, 0.52, 0.03, 0.04, PALETTE.charcoal, yaw - Math.PI / 4);
  m.pushBox(x, 0.44, z, 0.52, 0.09, 0.50, PALETTE.mauve, yaw);
  const [bx, bz] = tx(0, -0.22);
  m.pushBox(bx, 0.66, bz, 0.52, 0.38, 0.09, PALETTE.mauve, yaw);
  const [lax, laz] = tx(-0.23, -0.02);
  m.pushBox(lax, 0.56, laz, 0.08, 0.22, 0.42, PALETTE.mauve, yaw);
  const [rax, raz] = tx(0.23, -0.02);
  m.pushBox(rax, 0.56, raz, 0.08, 0.22, 0.42, PALETTE.mauve, yaw);
}

function addExecutiveChair(m: SolidMeshBuilder, x: number, z: number, yaw: number, col: RGB) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const tx = (lx: number, lz: number): [number, number] => [
    x + lx * cos + lz * sin,
    z - lx * sin + lz * cos,
  ];
  m.pushCylinder(x, 0.24, z, 0.035, 0.44, PALETTE.charcoal, 12);
  m.pushBox(x, 0.035, z, 0.56, 0.035, 0.045, PALETTE.charcoal, yaw);
  m.pushBox(x, 0.035, z, 0.56, 0.035, 0.045, PALETTE.charcoal, yaw + Math.PI / 2);
  m.pushBox(x, 0.47, z, 0.54, 0.10, 0.52, col, yaw);
  const [bx, bz] = tx(0, -0.23);
  m.pushBox(bx, 0.84, bz, 0.52, 0.68, 0.10, col, yaw);
  const [lax, laz] = tx(-0.24, -0.02);
  m.pushBox(lax, 0.63, laz, 0.06, 0.24, 0.40, PALETTE.charcoal, yaw);
  const [rax, raz] = tx(0.24, -0.02);
  m.pushBox(rax, 0.63, raz, 0.06, 0.24, 0.40, PALETTE.charcoal, yaw);
}

function addWallShelves(m: SolidMeshBuilder, zBack: number) {
  for (const px of [-0.9, 0.0, 0.9]) {
    m.pushBox(px, 1.55, zBack + 0.18, 0.03, 1.75, 0.03, PALETTE.charcoal);
  }
  for (const py of [1.25, 1.85]) {
    m.pushBox(0, py, zBack + 0.16, 2.1, 0.05, 0.26, PALETTE.oak);
  }
  m.pushBox(-0.55, 1.36, zBack + 0.16, 0.16, 0.18, 0.05, PALETTE.charcoal);
  m.pushBox(0.25, 1.36, zBack + 0.16, 0.22, 0.15, 0.04, PALETTE.gold);
  m.pushBox(-0.15, 1.97, zBack + 0.16, 0.14, 0.19, 0.05, PALETTE.gold);
}

export function buildRoomGeometry(roomId: RoomId): Float32Array {
  const m = new SolidMeshBuilder();

  if (roomId === 'nebula') {
    addRoomShell(m, 6.8, 3.1, 5.4, true);

    m.pushBox(0, 3.04, 0, 2.4, 0.08, 4.4, PALETTE.walnut);
    m.pushBox(0, 2.99, -0.7, 0.85, 0.04, 0.85, PALETTE.wall);
    m.pushBox(0, 2.48, 0.3, 0.10, 0.06, 2.5, PALETTE.led);
    m.pushBox(0, 2.75, -0.7, 0.015, 0.55, 0.015, PALETTE.steel);
    m.pushBox(0, 2.75, 1.3, 0.015, 0.55, 0.015, PALETTE.steel);

    m.pushBox(0, 0.74, 0.15, 1.45, 0.07, 3.65, PALETTE.oak);
    m.pushBox(0, 0.36, -0.8, 0.55, 0.70, 0.55, PALETTE.steel);
    m.pushBox(0, 0.36, 1.1, 0.55, 0.70, 0.55, PALETTE.steel);
    m.pushBox(0, 0.80, 0.15, 0.18, 0.05, 0.35, PALETTE.charcoal);

    for (const cz of [-1.05, -0.25, 0.55, 1.35]) {
      addExecutiveChair(m, -1.06, cz, Math.PI / 2, PALETTE.tanLeather);
      addExecutiveChair(m, 1.06, cz, -Math.PI / 2, PALETTE.tanLeather);
    }

    m.pushBox(0, 1.65, -2.62, 2.15, 1.25, 0.08, PALETTE.charcoal);
    m.pushBox(0, 1.65, -2.57, 2.02, 1.14, 0.02, PALETTE.screen);

    for (const [vx, vz, vyaw] of [
      [-2.7, -1.2, Math.PI / 2],
      [-2.7, 0.8, Math.PI / 2],
      [2.65, -1.1, -Math.PI / 2],
      [2.65, 1.0, -Math.PI / 2],
    ] as [number, number, number][]) {
      m.pushBox(vx, 0.44, vz, 0.48, 0.07, 0.46, PALETTE.oliveChair, vyaw);
      m.pushBox(vx, 0.22, vz, 0.44, 0.42, 0.04, PALETTE.oak, vyaw);
      m.pushBox(vx - Math.sin(vyaw) * 0.2, 0.66, vz - Math.cos(vyaw) * 0.2, 0.46, 0.22, 0.06, PALETTE.oliveChair, vyaw);
    }
  } else {
    addRoomShell(m, 4.4, 2.9, 4.4, false);

    m.pushCylinder(0, 0.74, 0, 0.66, 0.05, PALETTE.charcoal, 28);
    m.pushCylinder(0, 0.37, 0, 0.04, 0.72, PALETTE.charcoal, 14);
    m.pushBox(0, 0.03, 0, 0.72, 0.03, 0.05, PALETTE.charcoal, Math.PI / 4);
    m.pushBox(0, 0.03, 0, 0.72, 0.03, 0.05, PALETTE.charcoal, -Math.PI / 4);

    const radius = 0.96;
    const angles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (const a of angles) {
      const cx = Math.cos(a) * radius;
      const cz = Math.sin(a) * radius;
      const faceCenterYaw = Math.atan2(-cx, -cz);
      addMauveSwivelChair(m, cx, cz, faceCenterYaw);
    }

    m.pushCylinder(1.72, 0.56, -0.35, 0.20, 0.03, PALETTE.charcoal, 18);
    m.pushCylinder(1.72, 0.28, -0.35, 0.02, 0.56, PALETTE.charcoal, 10);

    if (roomId === 'pixel') {
      addWallShelves(m, -2.16);
      m.pushBox(-1.62, 1.48, 0.15, 0.08, 1.05, 1.72, PALETTE.charcoal);
      m.pushBox(-1.57, 1.48, 0.15, 0.02, 0.95, 1.60, PALETTE.screen);
      m.pushBox(-1.62, 0.52, -0.35, 0.06, 0.98, 0.06, PALETTE.charcoal);
      m.pushBox(-1.62, 0.52, 0.65, 0.06, 0.98, 0.06, PALETTE.charcoal);
      m.pushBox(-1.62, 0.82, 0.15, 0.28, 0.04, 1.05, PALETTE.charcoal);
    } else if (roomId === 'quantum') {
      m.pushBox(0.08, 0.78, -0.05, 0.34, 0.02, 0.24, PALETTE.steel, 0.4);
      m.pushBox(0.18, 0.88, -0.14, 0.34, 0.22, 0.015, PALETTE.steel, 0.4);
    } else if (roomId === 'nova') {
      addWallShelves(m, -2.16);
      m.pushBox(-2.14, 1.72, 0.1, 0.06, 1.15, 2.3, PALETTE.charcoal);
      m.pushBox(-2.11, 1.72, 0.1, 0.02, 1.03, 2.18, PALETTE.glass);
    }
  }

  return new Float32Array(m.data);
}

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader {
  const s = gl.createShader(type);
  if (!s) throw new Error('WebGL shader creation failed');
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const err = gl.getShaderInfoLog(s) || 'Shader compile error';
    gl.deleteShader(s);
    throw new Error(err);
  }
  return s;
}

function createProgram(
  gl: WebGLRenderingContext,
  vsSrc: string,
  fsSrc: string,
  attribs: string[]
): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  if (!prog) throw new Error('WebGL program creation failed');
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  attribs.forEach((name, idx) => {
    gl.bindAttribLocation(prog, idx, name);
  });
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const err = gl.getProgramInfoLog(prog) || 'Program link error';
    gl.deleteProgram(prog);
    throw new Error(err);
  }
  return prog;
}

const SOLID_VS = `
  attribute vec3 aPos;
  attribute vec3 aNorm;
  attribute vec3 aColor;
  uniform mat4 uMvp;
  varying vec3 vNorm;
  varying vec3 vColor;
  void main() {
    gl_Position = uMvp * vec4(aPos, 1.0);
    vNorm = aNorm;
    vColor = aColor;
  }
`;

const SOLID_FS = `
  precision mediump float;
  varying vec3 vNorm;
  varying vec3 vColor;
  void main() {
    vec3 n = normalize(vNorm);
    vec3 keyDir = normalize(vec3(0.45, 0.85, 0.55));
    vec3 fillDir = normalize(vec3(-0.6, 0.35, -0.5));
    float diff1 = max(dot(n, keyDir), 0.0);
    float diff2 = max(dot(n, fillDir), 0.0) * 0.35;
    float light = 0.44 + diff1 * 0.52 + diff2;
    gl_FragColor = vec4(min(vColor * light, 1.0), 1.0);
  }
`;

export class Room3DRenderer {
  private gl: WebGLRenderingContext;
  private solidProg: WebGLProgram;
  private roomBuffer: WebGLBuffer;
  private roomVertCount = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false });
    if (!gl) {
      throw new Error('WebGL is not supported in this browser');
    }
    this.gl = gl;
    this.solidProg = createProgram(gl, SOLID_VS, SOLID_FS, ['aPos', 'aNorm', 'aColor']);

    const rb = gl.createBuffer();
    if (!rb) throw new Error('Failed to allocate WebGL buffer');
    this.roomBuffer = rb;
  }

  setRoom(roomId: RoomId) {
    const geom = buildRoomGeometry(roomId);
    this.roomVertCount = geom.length / 9;
    this.gl.bindBuffer(this.gl.ARRAY_BUFFER, this.roomBuffer);
    this.gl.bufferData(this.gl.ARRAY_BUFFER, geom, this.gl.STATIC_DRAW);
  }

  render(cam: RoomCameraState, isDark: boolean) {
    const gl = this.gl;
    const w = this.canvas.width;
    const h = this.canvas.height;
    gl.viewport(0, 0, w, h);

    if (isDark) {
      gl.clearColor(0.06, 0.08, 0.07, 1.0);
    } else {
      gl.clearColor(0.92, 0.95, 0.93, 1.0);
    }
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);

    const aspect = w / Math.max(h, 1);
    const target: [number, number, number] = [0, 0.92, 0];
    const cosP = Math.cos(cam.pitch);
    const eye: [number, number, number] = [
      target[0] + Math.sin(cam.yaw) * cosP * cam.distance,
      target[1] + Math.sin(cam.pitch) * cam.distance,
      target[2] + Math.cos(cam.yaw) * cosP * cam.distance,
    ];
    const proj = mat4Perspective((56 * Math.PI) / 180, aspect, 0.1, 40);
    const view = mat4LookAt(eye, target, [0, 1, 0]);
    const mvp = mat4Mul(proj, view);

    gl.useProgram(this.solidProg);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.solidProg, 'uMvp'), false, mvp);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.roomBuffer);
    const stride = 9 * 4;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 3 * 4);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, stride, 6 * 4);

    gl.drawArrays(gl.TRIANGLES, 0, this.roomVertCount);
  }

  dispose() {
    const gl = this.gl;
    gl.deleteBuffer(this.roomBuffer);
    gl.deleteProgram(this.solidProg);
  }
}
