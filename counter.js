// Turns body landmarks from MediaPipe into pushup reps. No camera or page code here, so it can be tested on its own.
const SH = [11, 12], EL = [13, 14], WR = [15, 16], HIP = [23, 24], KNEE = [25, 26], ANK = [27, 28];

function angle(a, b, c) {
  const u = [a.x - b.x, a.y - b.y, a.z - b.z], v = [c.x - b.x, c.y - b.y, c.z - b.z];
  const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  return Math.acos(Math.max(-1, Math.min(1, dot / (Math.hypot(...u) * Math.hypot(...v) || 1)))) * 180 / Math.PI;
}

// The legs, from whichever side the camera sees better. On your toes, the knee sits on the straight line from shoulder
// to ankle from any camera angle. With a knee on the floor it hangs well below that line.
function readLegs(image, aspect, scale) {
  const inside = (p) => p.x > -.02 && p.x < 1.02 && p.y > -.02 && p.y < 1.02;
  const seen = (s) => Math.min(...[HIP, KNEE, ANK].map((j) => inside(image[j[s]]) ? image[j[s]].visibility ?? 0 : 0));
  const s = seen(0) >= seen(1) ? 0 : 1, at = (j) => ({ x: image[j[s]].x * aspect, y: image[j[s]].y, z: 0 });
  const sh = at(SH), hip = at(HIP), knee = at(KNEE), ank = at(ANK);
  const dx = ank.x - sh.x, dy = ank.y - sh.y, long = Math.hypot(dx, dy) || 1e-6, side = Math.sign(dx) || 1;
  const below = (p) => side * ((p.y - sh.y) * dx - (p.x - sh.x) * dy) / long / long;
  return { seen: long / scale > 2 ? seen(s) : 0, knee: below(knee), hip: below(hip), bend: angle(sh, hip, knee), hipY: hip.y, shY: sh.y };
}

// image: normalized landmarks. world: the same points in meters. aspect: frame width / height.
export function readBody(image, world, aspect) {
  const seen = (i) => image[i].visibility ?? 0;
  const arms = [0, 1].map((s) => ({
    bend: angle(world[SH[s]], world[EL[s]], world[WR[s]]),
    seen: Math.min(seen(SH[s]), seen(EL[s]), seen(WR[s]))
  }));
  const best = Math.max(arms[0].seen, arms[1].seen);
  const weight = arms[0].seen + arms[1].seen || 1;
  const elbow = (arms[0].bend * arms[0].seen + arms[1].bend * arms[1].seen) / weight;
  const mid = (ids) => ({ x: (image[ids[0]].x + image[ids[1]].x) / 2 * aspect, y: (image[ids[0]].y + image[ids[1]].y) / 2 });
  const sh = mid(SH), hip = mid(HIP), wr = mid(WR);
  const upperArm = (s) => Math.hypot((image[SH[s]].x - image[EL[s]].x) * aspect, image[SH[s]].y - image[EL[s]].y);
  const width = Math.hypot((image[SH[0]].x - image[SH[1]].x) * aspect, image[SH[0]].y - image[SH[1]].y);
  const scale = Math.max(width, upperArm(0), upperArm(1), 0.02);
  return {
    elbow, best, legs: readLegs(image, aspect, scale),
    drop: (hip.y - sh.y) / scale,              // how far the hips hang below the shoulders: big when standing
    lean: Math.abs(hip.x - sh.x) / scale,      // how far they sit to the side: big in a side view plank
    hands: (wr.y - sh.y) / scale               // hands below shoulders
  };
}

// How strict a full rep is. low = shoulder height compared with straight arms (1 = top of the pushup).
export const FULL = { elbow: 110, low: 0.65, lowAlone: 0.58, lock: 0.87, lockFloor: 128, upLow: 0.84 };
// The whole body has to do it. knee and hip = how far they may hang below the line from shoulder to ankle, as a part of
// its length. bend = the sharpest fold allowed at the hips. travel = how much the hips move compared with the shoulders.
export const BODY = { seen: 0.6, knee: 0.08, hip: 0.12, bend: 125, travel: 0.35, front: 0.35 };
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];

// Call add() once per frame with readBody()'s answer, or null when nobody is visible.
// The answer's event is 'rep' for a full rep, 'shallow' for one that didn't go down far enough,
// and 'soft' for one where the arms never straightened at the top. A rep that was deep enough still doesn't count when
// it's 'knees' (a knee on the floor) or 'hips' (the hips stayed put or folded).
export class RepCounter {
  constructor(rules = FULL, body = BODY) { this.rules = rules; this.body = body; this.reset(); }
  reset() {
    this.reps = 0; this.phase = 'wait'; this.fit = 0; this.elbow = this.reach = null;
    this.top = 0; this.straight = 0; this.downAt = 0; this.lastRep = -1e9; this.deepest = 0; this.peak = 0;
    this.seen = []; this.legs = null;
  }
  add(b, now) {
    const R = this.rules;
    const plank = b && b.best > 0.5 && b.drop < 1.25 && b.hands > -0.2;
    this.fit = Math.max(0, Math.min(8, this.fit + (plank ? 1 : -1)));
    if (!plank) {
      if (this.fit === 0) { this.seen = []; this.legs = null; this.phase = 'wait'; this.elbow = this.reach = null; this.top = this.straight = 0; }
      return this.state(b ? 'posture' : 'nobody');
    }
    const ease = (was, is) => was == null ? is : was + (is - was) * 0.6;
    this.elbow = ease(this.elbow, b.elbow);
    this.reach = ease(this.reach, b.hands);
    // Learn what straight arms look like from this camera angle. Forget slowly, and hardly at all while down.
    const keep = this.phase === 'down' ? 0.9998 : 0.998;
    this.top = Math.max(this.reach, this.top * keep);
    this.straight = Math.max(this.elbow, this.straight * (1 - (1 - keep) / 2));
    const low = this.reach / (this.top || 1), span = (v, from, to) => (v - from) / (to - from);
    // Depth: 0 at the top, 1 is deep enough. It needs bent elbows AND shoulders that came down. From a low camera
    // elbows look straighter than they are, so a very deep shoulder drop counts by itself.
    const bent = Math.min(span(this.elbow, this.straight * 0.95, R.elbow), span(low, 0.95, R.low));
    const sunk = b.best > 0.9 ? span(low, 0.95, R.lowAlone) : 0;
    const depth = Math.max(0, Math.min(1.3, Math.max(bent, sunk)));
    const isUp = this.elbow > Math.max(R.lockFloor, this.straight * R.lock) && low > R.upLow;
    let event = null;
    // What the body did during this rep, starting a second before going down.
    if (this.phase !== 'down' && depth < 0.25) this.seen = this.seen.filter((x) => now - x.now < 1000);
    this.seen.push({ ...b.legs, now, up: depth < 0.35 });
    this.legs = this.judge(this.seen.filter((x) => now - x.now < 1000), false);
    if (this.fit >= 4) {
      if (this.phase === 'wait') { if (isUp) this.phase = 'up'; }
      else if (this.phase === 'up') {
        this.deepest = Math.max(this.deepest, depth);
        if (depth >= 1) { this.phase = 'down'; this.downAt = now; this.sure = bent >= 1; this.peak = depth; this.rose = false; }
        else if (isUp && depth < 0.25) { if (this.deepest > 0.55) event = 'shallow'; this.deepest = 0; }
      } else if (isUp) {
        const gap = this.sure ? 500 : 1000;                     // stricter when only the shoulder drop was seen
        if (now - this.downAt > 150 && now - this.lastRep > gap) {
          this.lastRep = now; event = this.judge(this.seen, true) || 'rep'; this.repSag = this.sag;
          if (event === 'rep') this.reps++;
        }
        this.seen = this.seen.slice(-2);
        this.phase = 'up'; this.deepest = 0;
      } else {
        this.sure ||= bent >= 1;
        if (depth < 0.45) this.rose = true;
        else if (this.rose && depth >= 1) { this.rose = false; event = 'soft'; }
      }
    }
    this.low = low; this.depth = depth;
    return { ...this.state('ok'), depth, isUp, event };
  }
  // What's wrong with the body in these frames, or null when it's good. travelled: also check that the hips moved.
  judge(frames, travelled) {
    const B = this.body, good = frames.filter((x) => x.seen >= B.seen);
    const range = (list, k) => { const v = list.map((x) => x[k]); return Math.max(...v) - Math.min(...v); };
    if (good.length < 3 || good.length < frames.length / 2) {
      // From the front the legs are behind you. The hips still show, so they have to go down with the shoulders.
      this.travel = range(frames, 'hipY') / (range(frames, 'shY') || 1);
      return travelled && this.travel < B.front ? 'hips' : null;
    }
    const top = good.filter((x) => x.up), high = top.length > 2 ? top : good;   // a knee on the floor shows most with straight arms
    this.sag = middle(high.map((x) => x.knee));
    if (this.sag > B.knee) return 'knees';
    if (middle(good.map((x) => x.hip)) > B.hip || middle(good.map((x) => x.bend)) < B.bend) return 'hips';
    return travelled && range(good, 'hipY') < range(good, 'shY') * B.travel ? 'hips' : null;
  }
  state(why) { return { reps: this.reps, phase: this.phase, body: this.legs, sag: this.repSag, travel: this.travel, ready: this.phase !== 'wait', why, depth: 0, isUp: false, event: null }; }
}
