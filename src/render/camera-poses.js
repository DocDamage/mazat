// Evenly spaced cameras around a target, starting at the front (+Z) and turning
// toward the character's left (+X).
export function orbitPositions(target, distance, count, elevation = 0) {
  if (
    !Array.isArray(target) ||
    target.length !== 3 ||
    !target.every(Number.isFinite) ||
    !(distance > 0 && Number.isFinite(distance)) ||
    !Number.isInteger(count) ||
    count < 1 ||
    count > 360 ||
    !Number.isFinite(elevation)
  )
    throw Error("Invalid orbit");
  return Array.from({ length: count }, (_, i) => {
    const a = (i * 2 * Math.PI) / count,
      r = distance * Math.cos(elevation);
    return [
      target[0] + r * Math.sin(a),
      target[1] + distance * Math.sin(elevation),
      target[2] + r * Math.cos(a),
    ];
  });
}

// Distance at which a box fits a camera from any side.
export function fitDistance(size, fov, aspect, margin = 1.08) {
  const half = Math.tan((fov * Math.PI) / 360);
  const wide = Math.hypot(size[0], size[2]);
  return margin * (Math.max(size[1] / 2 / half, wide / 2 / half / aspect) + wide / 2);
}
