import * as T from 'three'
import { back, benches, front, width, rowAt, wallWindow } from './layout.js'

export const defaultZoom = 4
export const maxZoom = 7
const clamp = T.MathUtils.clamp

export function createRig(start) {
  return {
    position: new T.Vector3(...start),
    yaw: 0,
    pitch: 0,
    facing: 0,
    zoom: defaultZoom,
    smoothZoom: defaultZoom,
    distance: defaultZoom,
    showAvatar: true,
    target: new T.Vector3(),
    ray: new T.Ray(),
    hit: new T.Vector3(),
  }
}

export function scrollZoom(rig, amount) {
  rig.zoom = clamp(rig.zoom - amount, 0, maxZoom)
  if (rig.zoom < 1.55 && amount !== 0) rig.zoom = amount > 0 ? 0 : 1.55
}

// Inflate solid surfaces by the camera's near-plane clearance.
export function barriers(rooms, row = 0) {
  const box = (x, y, z, w, h, d) =>
    new T.Box3(
      new T.Vector3(x - w / 2, y - h / 2, z - d / 2),
      new T.Vector3(x + w / 2, y + h / 2, z + d / 2),
    ).expandByScalar(0.16)
  const north = back(rooms)
  return [
    box(0, 4, front, 30, 8, 0.14),
    box(0, 4, north, 30, 8, 0.14),
    ...[-width, width].map((x) =>
      box(x, 4, (north + front) / 2, 0.24, 8, front - north),
    ),
    ...wallWindow(rooms, row, 2).map((r) =>
      box(r.side * 8.8, 2.4, r.z, 9.75, 4.8, 0.7),
    ),
    ...benches.map((b) => box(b.x, 0.29, b.z, 0.78, 0.58, 3.8)),
  ]
}

export function localBarriers(rooms) {
  let last, boxes
  return (z) => {
    const row = rowAt(z)
    if (last !== row) {
      last = row
      boxes = barriers(rooms, row)
    }
    return boxes
  }
}
export function follow(camera, rig, boxes, dt) {
  const { position, ray, hit, target } = rig
  rig.smoothZoom = T.MathUtils.damp(rig.smoothZoom, rig.zoom, 14, dt)
  const zoom = rig.smoothZoom < 0.01 ? 0 : rig.smoothZoom
  const blend = T.MathUtils.smoothstep(zoom, 0, 2.6)
  const pitch = clamp(rig.pitch - 0.11 * blend, -1.4, 1.37)
  const radial = zoom * Math.cos(pitch)
  // The raised pivot keeps the character below the crosshair.
  target.set(
    radial * Math.sin(rig.yaw),
    0.68 * blend - zoom * Math.sin(pitch),
    radial * Math.cos(rig.yaw),
  )
  let limit = target.length()
  if (limit > 0) {
    ray.origin.copy(position)
    ray.direction.copy(target).normalize()
    if (ray.direction.y < 0)
      limit = Math.min(limit, (position.y - 0.18) / -ray.direction.y)
    if (ray.direction.y > 0)
      limit = Math.min(limit, (7.75 - position.y) / ray.direction.y)
    for (const box of boxes) {
      if (ray.intersectBox(box, hit))
        limit = Math.min(limit, hit.distanceTo(position))
    }
  }
  // Move inward immediately for obstacles, ease both ways for manual zoom.
  const next = Math.min(limit, T.MathUtils.damp(rig.distance, limit, 22, dt))
  rig.distance = next
  const factor = T.MathUtils.smoothstep(next, 0.15, 2.6)
  camera.rotation.set(
    clamp(rig.pitch - 0.11 * factor, -1.4, 1.37),
    rig.yaw,
    0,
    'YXZ',
  )
  camera.position.copy(position).addScaledVector(ray.direction, next)
  rig.showAvatar = next > 1.18
  camera.updateMatrixWorld()
}
