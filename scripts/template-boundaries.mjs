// The planning radius is only a clearance envelope. Keep entire blocks,
// lots and parks. Only through streets and open lane ends need trimming.
export function finishDistrict(data, radius, exits) {
  const dist = (p) => Math.hypot(...p);
  for (const key of ['squares', 'parks', 'paving']) {
    data[key] = data[key].filter((ring) => ring.every((p) => dist(p) <= radius - 1));
  }
  const outlets = [];
  const streets = [];
  for (const [kind, path] of data.streets) {
    let line = [];
    function flush() {
      if (line.length > 1) streets.push([kind, line]);
      line = [];
    }
    // Split at the boundary even for lanes which leave and re-enter town.
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      const insideA = dist(a) <= radius + 1e-6,
        insideB = dist(b) <= radius + 1e-6;
      if (!insideA && !insideB) continue;
      if (insideA && !line.length) line.push(a);
      if (insideA !== insideB) {
        const dx = b[0] - a[0],
          dy = b[1] - a[1],
          n = dx * dx + dy * dy,
          d = dx * a[0] + dy * a[1];
        const t =
          (-d + (insideA ? 1 : -1) * Math.sqrt(Math.max(0, d * d + n * (radius * radius - dist(a) ** 2)))) / n;
        const end = [a[0] + t * dx, a[1] + t * dy];
        const angle = Math.atan2(end[1], end[0]);
        if (!kind && [...exits, ...outlets].every((e) => Math.cos(e - angle) < Math.cos(12 / radius)))
          outlets.push(angle);
        line.push(end);
        if (!insideB) flush();
      }
      if (insideB) line.push(b);
    }
    flush();
  }
  data.streets = streets;
  return outlets;
}
