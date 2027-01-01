"use client";

import { useEffect, useRef, useState } from "react";

/** A piece of cloth that hangs on its upper edge. Every thread crossing is a point, and the mouse pushes them. */
const vertex = `#version 300 es
in vec3 place; in vec3 normal; in vec2 thread; uniform float aspect; out vec3 n; out vec2 t; out float deep;
void main() { n = normal; t = thread; deep = place.z; gl_Position = vec4(place.x / aspect, place.y, -place.z * .2, 1. - place.z * .28); }`;
const fragment = `#version 300 es
precision highp float; in vec3 n; in vec2 t; in float deep; uniform vec3 dark, half_, light, line; uniform vec2 mouse; out vec4 color;
float band(float v) { float w = fwidth(v) * .75, f = fract(v); return smoothstep(.5 - w, .5 + w, f) * (1. - smoothstep(1. - w, 1., f)); }
void main() {
  float a = band(t.x), b = band(t.y); vec3 base = mix(mix(dark, half_, a), mix(half_, light, a), b);
  vec2 far = abs(fract(t / 5. + .05) - .5) * 5., w = fwidth(t) * 1.2; float stripe = max(smoothstep(.02 + w.x, .02, far.x), smoothstep(.02 + w.y, .02, far.y)); base = mix(base, line, stripe * .62);
  vec2 yarn = t * 22.; float fade = 1. - smoothstep(.25, .9, max(fwidth(yarn.x), fwidth(yarn.y))), over = step(.5, fract((floor(yarn.x) + floor(yarn.y)) * .5)); float woven = mix(sin(fract(yarn.x) * 3.1416), sin(fract(yarn.y) * 3.1416), over); base *= 1. - fade * .38 * (1. - woven);
  vec3 m = normalize(n), sun = normalize(vec3(-.45, .55, .75)); float lit = .5 + .75 * max(0., dot(m, sun)), sheen = pow(1. - abs(m.z), 2.2);
  base = base * lit * (1. + deep * 1.3) + sheen * mix(half_, vec3(1.), .25) * .32; color = vec4(base, 1.);
}`;
type Color = [number, number, number];
const rgb = (hex: string): Color => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255) as Color;
export type Dye = { dark: string; half: string; light: string; line: string };
export const night: Dye = { dark: "#0d0e0f", half: "#1a1c1e", light: "#2b2e31", line: "#ffc145" };

function start(canvas: HTMLCanvasElement, dye: Dye, isStill: boolean, touch: HTMLElement) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "low-power" }); if (!gl) return null;
  const program = gl.createProgram(); for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) { const shader = gl.createShader(kind)!; gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(program, shader); }
  gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null; gl.useProgram(program); gl.enable(gl.DEPTH_TEST);
  for (const [name, hex] of [["dark", dye.dark], ["half_", dye.half], ["light", dye.light], ["line", dye.line]] as const) gl.uniform3fv(gl.getUniformLocation(program, name), rgb(hex));
  const aspectAt = gl.getUniformLocation(program, "aspect"), buffers = ["place", "normal", "thread"].map((name, index) => { const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); const at = gl.getAttribLocation(program, name); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, index === 2 ? 2 : 3, gl.FLOAT, false, 0, 0); return buffer; }), order = gl.createBuffer();
  let cols = 0, rows = 0, aspect = 1, now = new Float32Array(), before = new Float32Array(), normals = new Float32Array(), gapX = 0, gapY = 0, count = 0, frame = 0, time = 0, isSeen = true;
  const mouse = { x: 9, y: 9, vx: 0, vy: 0, force: 0 };
  function lay() {
    const box = canvas.getBoundingClientRect(), ratio = Math.min(devicePixelRatio, 1.6); canvas.width = Math.max(1, Math.round(box.width * ratio)); canvas.height = Math.max(1, Math.round(box.height * ratio)); gl!.viewport(0, 0, canvas.width, canvas.height); aspect = canvas.width / canvas.height;
    const wide = aspect * 2.5, high = 2.7; rows = 34; cols = Math.min(84, Math.max(20, Math.round((rows * wide) / high))); gapX = (wide * 1.1) / (cols - 1); gapY = high / (rows - 1); const all = cols * rows; now = new Float32Array(all * 3); before = new Float32Array(all * 3); normals = new Float32Array(all * 3); const threads = new Float32Array(all * 2), checks = 6.2;
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) { const at = row * cols + col, x = (col / (cols - 1) - 0.5) * wide; now.set([x, 1.32 - row * gapY, fold(x) * (0.6 + row / rows)], at * 3); threads.set([col * gapX * checks * 0.5, row * gapY * checks * 0.5], at * 2); }
    before.set(now); gl!.bindBuffer(gl!.ARRAY_BUFFER, buffers[2]!); gl!.bufferData(gl!.ARRAY_BUFFER, threads, gl!.STATIC_DRAW);
    const faces: number[] = []; for (let row = 0; row < rows - 1; row++) for (let col = 0; col < cols - 1; col++) { const a = row * cols + col; faces.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1); } count = faces.length; gl!.bindBuffer(gl!.ELEMENT_ARRAY_BUFFER, order); gl!.bufferData(gl!.ELEMENT_ARRAY_BUFFER, new Uint16Array(faces), gl!.STATIC_DRAW); gl!.uniform1f(aspectAt, aspect);
  }
  const fold = (x: number) => 0.075 * Math.sin(x * 7.2) + 0.045 * Math.sin(x * 3.1 + 1.4);
  function pull(a: number, b: number, rest: number, isPinned: boolean) { const x = now[b]! - now[a]!, y = now[b + 1]! - now[a + 1]!, z = now[b + 2]! - now[a + 2]!, long = Math.hypot(x, y, z) || 1e-6, part = ((long - rest) / long) * (isPinned ? 1 : 0.5); now[b] = now[b]! - x * part; now[b + 1] = now[b + 1]! - y * part; now[b + 2] = now[b + 2]! - z * part; if (!isPinned) { now[a] = now[a]! + x * part; now[a + 1] = now[a + 1]! + y * part; now[a + 2] = now[a + 2]! + z * part; } }
  function step() {
    time += 1 / 60; const { x: mx, y: my, vx, vy, force } = mouse, reach = 0.5;
    for (let row = 1; row < rows; row++) for (let col = 0; col < cols; col++) {
      const at = (row * cols + col) * 3, x = now[at]!, y = now[at + 1]!, z = now[at + 2]!, wind = 0.00016 * Math.sin(time * 0.9 + x * 2.1 + y) + 0.0001 * Math.sin(time * 1.7 - x * 4);
      let ax = 0, ay = -0.00042, az = wind + (fold(x) * 1.1 - z) * 0.004; const dx = x - mx, dy = y - my, near = 1 - Math.hypot(dx, dy) / reach; if (near > 0) { const push = near * near * (3 - 2 * near); az -= push * 0.0052 * force; ax += vx * push * 0.09; ay += vy * push * 0.09; }
      now[at] = x + (x - before[at]!) * 0.975 + ax; now[at + 1] = y + (y - before[at + 1]!) * 0.975 + ay; now[at + 2] = z + (z - before[at + 2]!) * 0.96 + az; before[at] = x; before[at + 1] = y; before[at + 2] = z;
    }
    for (let times = 0; times < 4; times++) for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) { const at = (row * cols + col) * 3; if (row > 0 && col < cols - 1) pull(at, at + 3, gapX, false); if (row < rows - 1) pull(at, at + cols * 3, gapY, row === 0); }
    mouse.vx *= 0.8; mouse.vy *= 0.8; mouse.force *= 0.985;
  }
  function draw() {
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
      const at = (row * cols + col) * 3, left = (row * cols + Math.max(0, col - 1)) * 3, right = (row * cols + Math.min(cols - 1, col + 1)) * 3, up = (Math.max(0, row - 1) * cols + col) * 3, down = (Math.min(rows - 1, row + 1) * cols + col) * 3;
      const ux = now[right]! - now[left]!, uy = now[right + 1]! - now[left + 1]!, uz = now[right + 2]! - now[left + 2]!, vx = now[up]! - now[down]!, vy = now[up + 1]! - now[down + 1]!, vz = now[up + 2]! - now[down + 2]!; normals[at] = uy * vz - uz * vy; normals[at + 1] = uz * vx - ux * vz; normals[at + 2] = ux * vy - uy * vx;
    }
    gl!.bindBuffer(gl!.ARRAY_BUFFER, buffers[0]!); gl!.bufferData(gl!.ARRAY_BUFFER, now, gl!.DYNAMIC_DRAW); gl!.bindBuffer(gl!.ARRAY_BUFFER, buffers[1]!); gl!.bufferData(gl!.ARRAY_BUFFER, normals, gl!.DYNAMIC_DRAW);
    gl!.clearColor(...rgb(dye.dark), 1); gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT); gl!.drawElements(gl!.TRIANGLES, count, gl!.UNSIGNED_SHORT, 0);
  }
  let last = 0, rest = 0; const loop = (at: number) => { frame = requestAnimationFrame(loop); rest = Math.min(50, rest + at - (last || at)); last = at; let times = 0; while (rest >= 16 && times++ < 2) { step(); rest -= 16; } draw(); };
  const play = () => { cancelAnimationFrame(frame); last = 0; if (!isStill && isSeen && !document.hidden) frame = requestAnimationFrame(loop); };
  lay(); for (let times = 0; times < 90; times++) step(); draw(); play();
  const move = (event: PointerEvent) => { const box = canvas.getBoundingClientRect(), x = (((event.clientX - box.left) / box.width) * 2 - 1) * aspect, y = 1 - ((event.clientY - box.top) / box.height) * 2; if (mouse.x < 8) { mouse.vx = Math.max(-0.05, Math.min(0.05, x - mouse.x)); mouse.vy = Math.max(-0.05, Math.min(0.05, y - mouse.y)); } mouse.x = x; mouse.y = y; mouse.force = 1; };
  const size = new ResizeObserver(() => { const box = canvas.getBoundingClientRect(); if (Math.abs(box.width / box.height - aspect) < 0.01 && canvas.width > 1) return; lay(); for (let times = 0; times < 60; times++) step(); draw(); }), seen = new IntersectionObserver(([one]) => { isSeen = one!.isIntersecting; play(); });
  size.observe(canvas); seen.observe(canvas); touch.addEventListener("pointermove", move); document.addEventListener("visibilitychange", play);
  return () => { cancelAnimationFrame(frame); size.disconnect(); seen.disconnect(); touch.removeEventListener("pointermove", move); document.removeEventListener("visibilitychange", play); };
}
/** Fills its parent. Without WebGL, the plain gingham behind it stays. */
export function Cloth({ dye = night }: { dye?: Dye }) {
  const canvas = useRef<HTMLCanvasElement>(null), [isThere, setThere] = useState(false), { dark, half, light, line } = dye;
  useEffect(() => { const element = canvas.current; if (!element) return; const stop = start(element, { dark, half, light, line }, matchMedia("(prefers-reduced-motion: reduce)").matches, element.parentElement!.parentElement ?? element); const shown = requestAnimationFrame(() => setThere(stop !== null)); return () => { cancelAnimationFrame(shown); stop?.(); }; }, [dark, half, light, line]);
  return <div aria-hidden className="gingham absolute inset-0 -z-10 overflow-hidden [--check:96px] [--weave:rgb(255_255_255/.05)]" style={{ backgroundColor: dark }}><canvas ref={canvas} className="size-full transition-opacity duration-700" style={{ opacity: isThere ? 1 : 0 }} /><div className="absolute inset-0 bg-linear-to-r from-black/55 via-black/10 to-transparent" /></div>;
}
