// Draws the glowing body over the video, and the small 3D one in the corner. Legs the camera can't really see are
// drawn as faint dashes, because those points are only the tracker's guess.
const COLORS = { on: '79,139,255', off: '165,178,206', good: '62,224,138', bad: '255,184,77' };
const ARMS = [[11, 13], [13, 15], [12, 14], [14, 16]], LEGS = [[23, 25], [25, 27], [24, 26], [26, 28]];
const SEEN = .6;
let soft = null, softWorld = null, heading = null;
const ease = (was, now, k = .55) => !was ? now.map((p) => ({ ...p })) : now.map((p, i) => ({ x: was[i].x + (p.x - was[i].x) * k, y: was[i].y + (p.y - was[i].y) * k, z: (was[i].z || 0) + ((p.z || 0) - (was[i].z || 0)) * k, visibility: p.visibility }));
export function forget() { soft = softWorld = heading = null; }
export const legsSeen = (body) => [[23, 25, 27], [24, 26, 28]].some((s) => s.every((i) => body[i].visibility >= SEEN && body[i].x > 0 && body[i].x < 1 && body[i].y > 0 && body[i].y < 1));

// state: { ready, body, depth }, px: canvas pixels per screen pixel, flash: 0 to 1 right after a good rep.
export function drawBody(pen, body, state, px, flash) {
  const W = pen.canvas.width, H = pen.canvas.height;
  pen.clearRect(0, 0, W, H);
  if (!body) return forget();
  soft = ease(soft, body);
  const P = soft.map((p) => ({ x: p.x * W, y: p.y * H, v: p.visibility })), mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.min(a.v, b.v) });
  const main = flash > 0 ? COLORS.good : state.ready ? COLORS.on : COLORS.off, warn = state.body ? COLORS.bad : main;
  const neck = mid(P[11], P[12]), hips = mid(P[23], P[24]), wide = Math.hypot(P[11].x - P[12].x, P[11].y - P[12].y);
  pen.lineCap = pen.lineJoin = 'round';
  const bone = (a, b, color) => {
    if (Math.min(a.v, b.v) < .05) return;
    const sure = Math.min(a.v, b.v) >= SEEN;
    pen.beginPath(); pen.moveTo(a.x, a.y); pen.lineTo(b.x, b.y);
    if (!sure) { pen.setLineDash([2 * px, 8 * px]); pen.strokeStyle = `rgba(${color},.7)`; pen.lineWidth = 3 * px; pen.stroke(); pen.setLineDash([]); return; }
    for (const [w, alpha] of [[20, .13], [12, .25], [6, .95]]) { pen.strokeStyle = `rgba(${color},${alpha})`; pen.lineWidth = w * px; pen.stroke(); }
    pen.strokeStyle = 'rgba(255,255,255,.9)'; pen.lineWidth = 1.8 * px; pen.stroke();
  };
  const joint = (p, color, r = 7) => {
    if (p.v < SEEN) return;
    pen.beginPath(); pen.arc(p.x, p.y, (r + 5) * px, 0, 7); pen.fillStyle = `rgba(${color},.22)`; pen.fill();
    pen.beginPath(); pen.arc(p.x, p.y, r * px, 0, 7); pen.fillStyle = '#0d111d'; pen.fill(); pen.strokeStyle = `rgb(${color})`; pen.lineWidth = 2.5 * px; pen.stroke();
    pen.beginPath(); pen.arc(p.x, p.y, 2.6 * px, 0, 7); pen.fillStyle = '#fff'; pen.fill();
  };

  // Chest and back: a see-through plate with scan lines running down it.
  if (Math.min(P[11].v, P[12].v, P[23].v, P[24].v) > .5) {
    const at = (a, b, t) => [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t];
    pen.beginPath(); pen.moveTo(P[11].x, P[11].y); pen.lineTo(P[12].x, P[12].y); pen.lineTo(P[24].x, P[24].y); pen.lineTo(P[23].x, P[23].y); pen.closePath();
    pen.fillStyle = `rgba(${main},.16)`; pen.fill();
    pen.lineWidth = 1.4 * px;
    for (let i = 1; i < 6; i++) { const near = 1 - Math.min(1, Math.abs(i / 6 - Math.min(1, state.depth || 0)) * 4); pen.strokeStyle = `rgba(${main},${.3 + near * .7})`; pen.beginPath(); pen.moveTo(...at(P[11], P[23], i / 6)); pen.lineTo(...at(P[12], P[24], i / 6)); pen.stroke(); }
    pen.strokeStyle = `rgba(${main},.8)`; pen.lineWidth = 2 * px; pen.beginPath(); pen.moveTo(neck.x, neck.y); pen.lineTo(hips.x, hips.y); pen.stroke();
  }
  for (const [a, b] of LEGS) bone(P[a], P[b], warn);
  bone(P[11], P[23], main); bone(P[12], P[24], main); bone(P[23], P[24], warn);
  bone(P[11], P[12], main);
  for (const [a, b] of ARMS) bone(P[a], P[b], main);
  for (const i of [25, 26, 27, 28]) joint(P[i], warn, 6);
  for (const i of [23, 24]) joint(P[i], warn);
  for (const i of [11, 12, 15, 16]) joint(P[i], main);
  // Each elbow has a ring that fills as you get deeper, and closes when it's low enough.
  for (const i of [13, 14]) { if (P[i].v < SEEN) continue;
    joint(P[i], main, 6); const r = 17 * px, full = Math.min(1, Math.max(0, state.depth || 0));
    pen.lineWidth = 4 * px; pen.strokeStyle = 'rgba(13,17,29,.55)'; pen.beginPath(); pen.arc(P[i].x, P[i].y, r, 0, 7); pen.stroke();
    if (full > .02) { pen.strokeStyle = full >= 1 ? `rgb(${COLORS.good})` : '#fff'; pen.beginPath(); pen.arc(P[i].x, P[i].y, r, -Math.PI / 2, -Math.PI / 2 + full * 2 * Math.PI); pen.stroke(); } }
  // A target around the head.
  if (P[0].v > .5) {
    const head = mid(P[7], P[8]), r = Math.max(wide * .3, 20 * px), c = { x: (head.x + P[0].x) / 2, y: (head.y + P[0].y) / 2 };
    pen.strokeStyle = `rgba(${main},.95)`; pen.lineWidth = 2.5 * px;
    for (let q = 0; q < 4; q++) { pen.beginPath(); pen.arc(c.x, c.y, r, q * Math.PI / 2 + .35, (q + 1) * Math.PI / 2 - .35); pen.stroke(); }
  }
  if (flash > 0) { pen.strokeStyle = `rgba(${COLORS.good},${flash})`; pen.lineWidth = 5 * px; pen.beginPath(); pen.arc(neck.x, neck.y, wide * (.6 + (1 - flash) * 1.1), 0, 7); pen.stroke(); }
}

// The whole body from the side, turned slowly, from the tracker's 3D points.
export function drawSide(pen, world, seen, state, now) {
  const S = pen.canvas.width; pen.clearRect(0, 0, S, S);
  if (!world) return;
  softWorld = ease(softWorld, world, .4);
  // Find which way the body points, then look at it from its side, swaying a little so it reads as 3D.
  const along = { x: softWorld[11].x + softWorld[12].x - softWorld[23].x - softWorld[24].x, z: softWorld[11].z + softWorld[12].z - softWorld[23].z - softWorld[24].z };
  heading = { x: (heading?.x ?? along.x) * .85 + along.x * .15, z: (heading?.z ?? along.z) * .85 + along.z * .15 };
  const turn = Math.atan2(heading.z, heading.x) + .3 + Math.sin(now / 2600) * .25, c = Math.cos(turn), s = Math.sin(turn);
  const Q = softWorld.map((p) => ({ x: p.x * c + p.z * s, y: p.y + (p.z * c - p.x * s) * -.12 })), use = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].map((i) => Q[i]);
  const xs = use.map((p) => p.x), ys = use.map((p) => p.y), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const k = S * .8 / Math.max(1.1, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const at = (p) => [S / 2 + (p.x - cx) * k, S / 2 + (p.y - cy) * k], main = state.ready ? COLORS.on : COLORS.off, leg = state.body === 'knees' ? COLORS.bad : main;
  const line = (a, b, color, dash) => { pen.beginPath(); pen.moveTo(...at(a)); pen.lineTo(...at(b)); pen.setLineDash(dash ? [S * .012, S * .035] : []);
    if (!dash) { pen.strokeStyle = `rgba(${color},.25)`; pen.lineWidth = S * .07; pen.stroke(); } pen.strokeStyle = `rgba(${color},${dash ? .8 : 1})`; pen.lineWidth = S * .026; pen.stroke(); pen.setLineDash([]); };
  pen.lineCap = 'round';
  for (const [a, b] of LEGS) line(Q[a], Q[b], leg, !seen);
  for (const [a, b] of [[11, 23], [12, 24], [23, 24], [11, 12], ...ARMS]) line(Q[a], Q[b], main);
  const neck = { x: (Q[11].x + Q[12].x) / 2, y: (Q[11].y + Q[12].y) / 2 };
  line(neck, Q[0], main); pen.beginPath(); pen.arc(...at(Q[0]), S * .055, 0, 7); pen.fillStyle = `rgb(${main})`; pen.fill();
}
