import { Quaternion } from "three";

// Times must rise and rotations must be real ones. Check once on import, so
// sampling can stay simple.
export function checkTrack(times, values, width) {
  if (!times.length || values.length !== times.length * width)
    throw Error("Invalid animation track");
  for (let i = 0; i < times.length; i++)
    if (!Number.isFinite(times[i]) || times[i] < 0 || (i && times[i] <= times[i - 1]))
      throw Error("Animation keys must be in order");
  for (let i = 0; i < values.length; i += width) {
    let size = 0;
    for (let k = i; k < i + width; k++) {
      if (!Number.isFinite(values[k])) throw Error("Invalid animation value");
      size += values[k] ** 2;
    }
    if (width === 4 && size < 1e-6) throw Error("Invalid animation rotation");
  }
}

// Index of the key before a time, and how far it is to the next.
export function locate(times, seconds, step = false) {
  let hi = times.length - 1,
    lo = 0;
  if (seconds <= times[0]) return [0, 0, 0];
  if (seconds >= times[hi]) return [hi, hi, 0];
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (times[mid] <= seconds) lo = mid;
    else hi = mid;
  }
  return [lo, hi, step ? 0 : (seconds - times[lo]) / (times[hi] - times[lo])];
}
const other = new Quaternion();
export function sampleRotation(times, values, seconds, out = new Quaternion(), step = false) {
  const [a, b, t] = locate(times, seconds, step);
  out.fromArray(values, 4 * a).normalize();
  // slerp takes the short way around, whichever sign the keys have.
  return t ? out.slerp(other.fromArray(values, 4 * b).normalize(), t) : out;
}
