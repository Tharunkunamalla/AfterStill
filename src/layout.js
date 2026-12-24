import { categories } from './data.js'

export const depth = 8,
  halfWidth = 5,
  gate = 1.45
export function plan(items) {
  const rooms = []
  for (const [kind, name, tint] of categories) {
    const collection = items.filter((item) => item.kind === kind)
    for (let i = 0; i < collection.length; i += 2) {
      const index = rooms.length
      rooms.push({
        index,
        z: -index * depth,
        name,
        tint,
        works: collection.slice(i, i + 2),
      })
    }
  }
  return rooms
}
export function roomAt(z, count) {
  return Math.max(0, Math.min(count - 1, Math.floor((4 - z) / depth)))
}
// Expand static geometry by the visitor radius, sliding along obstacles one axis at a time.
export function clear(x, z, count) {
  if (
    Math.abs(x) > halfWidth - 0.38 ||
    z > 3.55 ||
    z < 4 - count * depth + 0.54
  )
    return false
  const dz = z + roomAt(z, count) * depth
  if (Math.abs(dz) > 3.46 && Math.abs(x) > gate - 0.32) return false
  if (Math.abs(Math.abs(x) - 3.66) < 0.66 && Math.abs(dz) < 1.49) return false
  return true
}
export function move(p, dx, dz, count) {
  if (clear(p.x + dx, p.z, count)) p.x += dx
  if (clear(p.x, p.z + dz, count)) p.z += dz
}
