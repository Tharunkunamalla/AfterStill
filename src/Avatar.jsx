import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { coats, tones } from './Visitors'

const cube = new RoundedBoxGeometry(1, 1, 1, 2, 0.19)
// Subdivide the straight sides so the jacket can taper at the waist.
const fitted = new T.BoxGeometry(1, 1, 1, 1, 12, 1)
const points = fitted.attributes.position
for (let i = 0; i < points.count; i++) {
  const y = points.getY(i)
  const width = 0.82 + 0.15 * Math.cos((y + 0.5) * Math.PI * 2) - 0.12 * y
  points.setX(i, points.getX(i) * width)
}
fitted.computeVertexNormals()
const sphere = new T.SphereGeometry(0.5, 16, 12)
const ink = '#252039',
  hair = '#372335',
  white = '#fff5ee'
function Shape({ p, s, c, g = cube, r = 0 }) {
  return (
    <mesh geometry={g} position={p} scale={s} rotation-z={r}>
      <meshStandardMaterial color={c} roughness={0.77} />
    </mesh>
  )
}
function Head({ style, skin, coat, speaking, woman }) {
  return (
    <group position={[0, 0.81, 0]}>
      <Shape p={[0, 0, 0]} s={[0.434, 0.44, 0.418]} c={skin} />
      {woman && (
        <Shape p={[0, -0.072, -0.166]} s={[0.47, 0.485, 0.175]} c={hair} />
      )}
      <Shape
        p={[0, 0.157, -0.028]}
        s={[0.47, style === 0 ? 0.142 : 0.222, style === 0 ? 0.42 : 0.47]}
        c={hair}
      />
      <Shape
        p={[-0.08, 0.103, 0.187]}
        s={[0.27, 0.11, 0.08]}
        r={0.18}
        c={hair}
      />
      <Shape
        p={[0, -0.08, 0.216]}
        s={[0.071, speaking ? 0.056 : 0.016, 0.012]}
        c={hair}
      />
      {[-1, 1].map((i) => (
        <group key={i}>
          {woman && (
            <Shape
              p={[i * 0.205, -0.11, -0.055]}
              s={[0.087, 0.42, 0.265]}
              c={hair}
              r={i * 0.085}
            />
          )}
          <Shape
            p={[i * 0.087, 0.008, 0.214]}
            s={[0.035, 0.064, 0.019]}
            c="#22152a"
            g={sphere}
          />
          <Shape
            p={[i * 0.087 - 0.004, 0.023, 0.223]}
            s={[0.012, 0.013, 0.007]}
            c={white}
          />
          <Shape
            p={[i * 0.142, -0.046, 0.207]}
            s={[0.061, 0.022, 0.013]}
            c="#db8170"
          />
          <Shape
            p={[i * 0.217, -0.016, 0]}
            s={[0.069, 0.095, 0.074]}
            c={skin}
            g={sphere}
          />
          <Shape
            p={[i * 0.206, 0.067, 0.026]}
            s={[0.06, 0.149, 0.32]}
            c={hair}
          />
          {style === 2 && (
            <Shape p={[i * 0.244, 0, 0]} s={[0.092, 0.177, 0.155]} c={coat} />
          )}
        </group>
      ))}
      {style === 0 && (
        <>
          <Shape
            p={[0, 0.24, -0.015]}
            s={[0.494, 0.3, 0.484]}
            c={coat}
            g={sphere}
          />
          <Shape p={[0, 0.179, -0.012]} s={[0.519, 0.115, 0.526]} c={coat} />
          <Shape p={[0.108, 0.18, 0.255]} s={[0.083, 0.06, 0.013]} c={white} />
        </>
      )}
      {style === 1 && (
        <>
          <Shape
            p={[0.057, 0.309, -0.1]}
            s={[0.28, 0.26, 0.28]}
            g={sphere}
            c={hair}
          />
          <Shape p={[0, 0.016, -0.142]} s={[0.46, 0.452, 0.205]} c={hair} />
        </>
      )}
      {style === 2 && (
        <mesh position={[0, 0.023, 0]}>
          <torusGeometry args={[0.258, 0.027, 8, 24, Math.PI]} />
          <meshStandardMaterial color={coat} />
        </mesh>
      )}
    </group>
  )
}

function Label({ player, tag }) {
  const map = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 112
    const ctx = canvas.getContext('2d')
    const speaking = player.voice === 'speaking'
    ctx.font = '600 46px DM, sans-serif'
    const w = Math.min(626, ctx.measureText(player.name).width + 112)
    const left = (640 - w) / 2
    ctx.fillStyle = speaking ? '#fcdf99' : '#181128ec'
    ctx.beginPath()
    ctx.roundRect(left, 8, w, 96, 48)
    ctx.fill()
    ctx.fillStyle = speaking ? '#281931' : coats[player.coat]
    if (player.voice === 'mic' || speaking) {
      for (let i = 0; i < 3; i++) {
        const h = (i === 1 ? 39 : 22) * (speaking ? 1 : 0.5)
        ctx.fillRect(left + 28 + 12 * i, 56 - h / 2, 7, h)
      }
    } else {
      ctx.beginPath()
      ctx.arc(left + 42, 56, 14, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = speaking ? '#26152e' : '#ffffff'
    ctx.textBaseline = 'middle'
    ctx.fillText(player.name, left + 72, 56, w - 93)
    const tex = new T.CanvasTexture(canvas)
    tex.colorSpace = T.SRGBColorSpace
    return tex
  }, [player.name, player.coat, player.voice])
  useEffect(() => () => map.dispose(), [map])
  return (
    <sprite ref={tag} position={[0, 2.13, 0]}>
      <spriteMaterial
        map={map}
        depthWrite={false}
        transparent
        toneMapped={false}
      />
    </sprite>
  )
}

function Visitor({ player, rig }) {
  const root = useRef(),
    body = useRef(),
    tag = useRef(),
    arms = useRef([]),
    legs = useRef([]),
    knees = useRef([])
  const phase = useRef(0),
    stride = useRef(0),
    sitting = useRef(player.seat ? 1 : 0)
  const coat = coats[player.coat],
    skin = tones[player.skin]
  const woman = player.body === 'woman'
  const shoulder = woman ? 0.235 : 0.27
  const heading = useMemo(() => player.yaw + Math.PI, [])
  const initial = useMemo(() => [player.x, 0, player.z], [])
  useFrame(({ camera, clock }, delta) => {
    const dt = Math.min(delta, 0.12)
    const group = root.current
    const pos = rig ? rig.position : player
    const d = Math.hypot(pos.x - group.position.x, pos.z - group.position.z)
    const blend = rig || d > 6 ? 1 : 1 - Math.exp(-12 * dt)
    group.position.x += (pos.x - group.position.x) * blend
    group.position.z += (pos.z - group.position.z) * blend
    const range = camera.position.distanceTo(group.position)
    group.visible = rig
      ? rig.showAvatar
      : range < 36 &&
        Math.hypot(
          camera.position.x - group.position.x,
          camera.position.z - group.position.z,
        ) > 0.48
    const angle = (rig ? rig.facing : player.yaw) + Math.PI - group.rotation.y
    group.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle)) * blend
    if (!group.visible) return
    const speed = rig ? d / Math.max(dt, 0.001) : d * 10
    const active = !player.seat && speed > 0.22
    stride.current = T.MathUtils.damp(
      stride.current,
      active ? Math.min(speed * 0.32, 1) : 0,
      13,
      dt,
    )
    phase.current += Math.min(0.94, d * blend * 2.95)
    const walk = Math.sin(phase.current) * stride.current
    const sit = (sitting.current = T.MathUtils.damp(
      sitting.current,
      player.seat ? 1 : 0,
      14,
      dt,
    ))
    body.current.position.y =
      0.81 -
      0.145 * sit +
      Math.abs(walk) * 0.04 +
      Math.sin(clock.elapsedTime * 2.6) * 0.005
    for (let i = 0; i < 2; i++) {
      const swing = (i ? 1 : -1) * walk
      arms.current[i].rotation.x = swing * 0.53 - 0.76 * sit
      arms.current[i].position.x = (i ? 1 : -1) * (shoulder - 0.025 * sit)
      arms.current[i].rotation.z = (i ? 1 : -1) * (0.065 - 0.27 * sit)
      legs.current[i].rotation.x = -swing * 0.57 - (sit * Math.PI) / 2
      knees.current[i].rotation.x =
        Math.max(0, swing) * 0.56 + (sit * Math.PI) / 2
    }
    const size = T.MathUtils.clamp(range * 0.35, 1.14, 4.6)
    tag.current.position.y = 2.08 - 0.15 * sit + 0.1 * size
    tag.current.scale.set(size, size * 0.175, 1)
    tag.current.visible = !rig && range < 20
  })
  return (
    <group ref={root} position={initial} rotation-y={heading}>
      <mesh
        position={[0, 0.035, 0]}
        rotation-x={-Math.PI / 2}
        scale={[0.36, 0.24, 1]}
        renderOrder={3}
      >
        <circleGeometry args={[1, 28]} />
        <meshBasicMaterial
          transparent
          opacity={0.36}
          color="#170e22"
          depthWrite={false}
        />
      </mesh>
      <group ref={body}>
        <Head
          woman={woman}
          style={player.style}
          coat={coat}
          skin={skin}
          speaking={player.voice === 'speaking'}
        />
        <group scale={woman ? [0.89, 1, 0.93] : [1, 1, 1]}>
          <Shape
            p={[0, 0.288, 0]}
            s={[0.43, 0.582, 0.298]}
            c={coat}
            g={woman ? fitted : cube}
          />
          <Shape p={[0, 0.556, 0]} s={[0.45, 0.132, 0.337]} c={white} />
          <Shape p={[0, 0.28, 0.15]} s={[0.014, 0.45, 0.01]} c={white} />
          <Shape
            p={[0.115, 0.384, 0.151]}
            s={[0.079, 0.067, 0.014]}
            c={white}
          />
          <Shape p={[0, 0.31, -0.193]} s={[0.358, 0.422, 0.19]} c={ink} />
          <Shape p={[0, 0.247, -0.293]} s={[0.263, 0.144, 0.06]} c={coat} />
          <Shape p={[0, 0.36, -0.295]} s={[0.088, 0.059, 0.017]} c="#efbc73" />
        </group>
        {[-1, 1].map((side, i) => (
          <group key={side}>
            <group
              ref={(el) => (arms.current[i] = el)}
              position={[side * shoulder, 0.462, 0]}
              scale={woman ? [0.83, 1, 0.89] : [1, 1, 1]}
              rotation-z={side * 0.065}
            >
              <Shape p={[0, -0.187, 0]} s={[0.143, 0.49, 0.194]} c={coat} />
              <Shape p={[0, -0.402, 0]} s={[0.144, 0.055, 0.196]} c={white} />
              <Shape p={[0, -0.492, 0]} s={[0.126, 0.155, 0.158]} c={skin} />
            </group>
            <group
              ref={(el) => (legs.current[i] = el)}
              position={[side * (woman ? 0.098 : 0.108), 0.016, 0]}
              scale-x={woman ? 0.9 : 1}
            >
              <Shape p={[0, -0.175, 0]} s={[0.197, 0.43, 0.245]} c={ink} />
              <group
                ref={(el) => (knees.current[i] = el)}
                position={[0, -0.365, 0]}
              >
                <Shape p={[0, -0.158, 0]} s={[0.172, 0.36, 0.2]} c={ink} />
                <Shape
                  p={[0, -0.37, 0.043]}
                  s={[0.193, 0.144, 0.303]}
                  c={white}
                />
                <Shape
                  p={[0, -0.407, 0.044]}
                  s={[0.198, 0.037, 0.31]}
                  c={coat}
                />
              </group>
            </group>
          </group>
        ))}
      </group>
      <Label player={player} tag={tag} />
    </group>
  )
}

export function Crowd({ session, rig }) {
  const { players, me } = session
  return (
    <>
      {players.map((p) => (
        <Visitor key={p.id} player={p} />
      ))}
      {me?.seat ? (
        <Visitor key={me.id} player={me} />
      ) : (
        <Visitor
          key="local"
          rig={rig}
          player={{
            ...session.profile,
            x: rig.position.x,
            z: rig.position.z,
            yaw: rig.facing,
          }}
        />
      )}
    </>
  )
}

// Keep the network rate independent of the animation frame rate.
export function PublishPose({ session, rig }) {
  const last = useRef({ t: 0 })
  useFrame(() => {
    if (session.seat) return
    const t = performance.now()
    const p = session.pose.current
    p.x = +rig.position.x.toFixed(2)
    p.z = +rig.position.z.toFixed(2)
    p.yaw = +rig.facing.toFixed(3)
    const prev = last.current
    if (
      !session.me ||
      t - prev.t < 95 ||
      (p.x === prev.x && p.z === prev.z && p.yaw === prev.yaw)
    )
      return
    if (session.send('move', p)) last.current = { ...p, t }
  })
  return null
}
