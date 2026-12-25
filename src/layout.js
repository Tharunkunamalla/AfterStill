export const wallTints = ['#52405e', '#343757', '#693e48', '#47355f']
export const front = 18,
  width = 15,
  pitch = 12
export const benches = [-1, 1, -1, 1].map((side, i) => ({
  id: 'seat-' + i,
  x: side * 3.25,
  z: i < 2 ? 4 : -8,
  title: ['Dawn bench', 'Dusk bench', 'Moon bench', 'Star bench'][i],
}))
export function plan(items) {
  const rooms = []
  // The feed is newest first. Fill both entrance walls before moving back.
  const ordered = [
    ...items.filter((item) => item.preview && !item.sample),
    ...items.filter((item) => !item.preview && !item.sample),
    ...items.filter((item) => item.sample),
  ]
  for (let start = 0; start < ordered.length; start += 6) {
    const group = ordered.slice(start, start + 6)
    // Random UUIDs choose from unoccupied frames identically for every client.
    for (let i = 0; i < group.length; i++) {
      const item = ordered[start + i]
      if (item.sample) break
      const offset = parseInt(item.id.slice(0, 8), 16) || 0
      const j = i + (offset % (group.length - i))
      ;[group[i], group[j]] = [group[j], group[i]]
    }
    for (let i = 0; i < group.length; i += 3) {
      const index = rooms.length,
        side = index % 2 ? 1 : -1,
        z = -Math.floor(index / 2) * pitch
      const works = group.slice(i, i + 3)
      const frames = works.map((item, k) => ({
        item,
        x: side * (8.8 + (k - (works.length - 1) / 2) * 3.12),
        z: z + 0.33,
      }))
      rooms.push({
        index,
        z,
        tint: wallTints[index % wallTints.length],
        side,
        works,
        frames,
      })
    }
  }
  return rooms
}
export const back = (rooms) => rooms.at(-1).z - 8
// Four rows on either side cover the 45-unit camera plus its 7-unit boom.
export const rowAt = (z) => Math.round(-z / pitch)
export function wallWindow(rooms, row, radius = 4) {
  return rooms.slice(
    Math.max(0, row - radius) * 2,
    Math.max(0, row + radius + 1) * 2,
  )
}
export function roomAt(x, z, rooms) {
  if (Math.abs(x) < 4) return -1
  const index = Math.ceil(-z / pitch) * 2 + Number(x > 0)
  return rooms[index] ? index : -1
}
export function clear(x, z, rooms) {
  if (Math.abs(x) > width - 0.42 || z > front - 0.42 || z < back(rooms) + 0.42)
    return false
  const wall = rooms[rowAt(z) * 2 + Number(x > 0)]
  if (
    wall &&
    Math.abs(z - wall.z) < 0.68 &&
    Math.abs(x) > 3.63 &&
    Math.abs(x) < 13.97
  )
    return false
  return !benches.some(
    (b) => Math.abs(x - b.x) < 0.74 && Math.abs(z - b.z) < 2.21,
  )
}
export function move(p, dx, dz, rooms) {
  if (clear(p.x + dx, p.z, rooms)) p.x += dx
  if (clear(p.x, p.z + dz, rooms)) p.z += dz
}
export function nearby(p) {
  return benches.find(
    (b) =>
      Math.hypot(p.x - b.x, Math.max(0, Math.abs(p.z - b.z) - 1.55)) < 1.95,
  )
}
export function benchSpot(b, slot) {
  return {
    x: b.x - Math.sign(b.x) * 0.06,
    z: b.z + (slot - 2.5) * 0.62,
    yaw: (Math.sign(b.x) * Math.PI) / 2,
  }
}
