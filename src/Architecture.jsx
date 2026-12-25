import { useMemo, useEffect, useRef, useState } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import * as T from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { original } from './data'
import {
  back,
  front,
  benches,
  width,
  pitch,
  rowAt,
  wallWindow,
  wallTints,
} from './layout'

import { drawStudy } from './ColorStudy'

function paint(w, h, draw) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  draw(ctx, w, h)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
function useMap(factory, deps) {
  const map = useMemo(factory, deps)
  useEffect(() => () => map.dispose(), [map])
  return map
}
function grain(ctx, w, h, strength) {
  const pixels = ctx.getImageData(0, 0, w, h)
  for (let i = 0; i < pixels.data.length; i += 4) {
    const v = (Math.random() - 0.5) * strength
    for (let j = 0; j < 3; j++) pixels.data[i + j] += v
  }
  ctx.putImageData(pixels, 0, 0)
}
function wall(tint) {
  return paint(768, 1024, (c, w, h) => {
    c.fillStyle = tint
    c.fillRect(0, 0, w, h)
    const wash = c.createRadialGradient(
      w / 2,
      h * 0.52,
      0,
      w / 2,
      h * 0.52,
      h * 0.62,
    )
    wash.addColorStop(0, '#fff0dcb0')
    wash.addColorStop(0.48, '#ffd3ba53')
    wash.addColorStop(1, '#0f081e96')
    c.fillStyle = wash
    c.fillRect(0, 0, w, h)
    c.save()
    c.translate(w / 2, 180)
    c.scale(0.52, 1)
    const beam = c.createRadialGradient(0, 275, 0, 0, 275, 530)
    beam.addColorStop(0, '#ffedcf85')
    beam.addColorStop(1, '#ffdaba00')
    c.fillStyle = beam
    c.fillRect(-750, -180, 1500, h)
    c.restore()
    const trim = c.createLinearGradient(0, h - 100, 0, h)
    trim.addColorStop(0, '#18091c00')
    trim.addColorStop(1, '#170b21d9')
    c.fillStyle = trim
    c.fillRect(0, h - 100, w, 100)
    for (let i = 0; i < 3500; i++) {
      c.fillStyle = i % 2 ? '#fee6cc19' : '#18091510'
      c.fillRect(
        Math.random() * w,
        Math.random() * h,
        Math.random() * 27,
        Math.random() * 2,
      )
    }
    grain(c, w, h, 17)
  })
}
function tile() {
  const map = paint(512, 512, (c, w, h) => {
    c.fillStyle = '#786568'
    c.fillRect(0, 0, w, h)
    for (let i = 0; i < 8000; i++) {
      c.fillStyle = i % 3 ? '#e5c9ad13' : '#190e231f'
      c.fillRect(
        Math.random() * w,
        Math.random() * h,
        1 + Math.random() * 4,
        1 + Math.random() * 2,
      )
    }
    grain(c, w, h, 18)
    c.strokeStyle = '#221929'
    c.lineWidth = 2
    c.strokeRect(0, 0, w, h)
    c.strokeStyle = '#8a7680'
    c.lineWidth = 0.8
    c.strokeRect(2, 2, w - 4, h - 4)
  })
  map.wrapS = map.wrapT = T.RepeatWrapping
  return map
}
function Floor({ length }) {
  const map = useMap(() => {
    const m = tile()
    m.repeat.set(20, length / 1.5)
    return m
  }, [length])
  const mirror = useMemo(() => {
    const plane = new Reflector(new T.PlaneGeometry(30, length), {
      textureWidth: 512,
      textureHeight: 320,
      multisample: 0,
      color: 0x999999,
      clipBias: 0.001,
    })
    plane.rotateX(-Math.PI / 2)
    return plane
  }, [length])
  useEffect(
    () => () => {
      mirror.geometry.dispose()
      mirror.dispose()
    },
    [mirror],
  )
  return (
    <group position={[0, 0, front - length / 2]}>
      <primitive object={mirror} />
      <mesh receiveShadow rotation-x={-Math.PI / 2} position-y={0.008}>
        <planeGeometry args={[30, length]} />
        <meshStandardMaterial
          roughness={0.55}
          metalness={0.12}
          map={map}
          transparent
          opacity={0.86}
          depthWrite={false}
        />
      </mesh>
    </group>
  )
}
const box = new T.BoxGeometry()
const plane = new T.PlaneGeometry()
function Block({ p, s, color, rotation = 0 }) {
  return (
    <mesh
      castShadow
      receiveShadow
      geometry={box}
      position={p}
      scale={s}
      rotation-y={rotation}
    >
      <meshLambertMaterial color={color} />
    </mesh>
  )
}
function Panel({ p, s, map, color = 'white', rotation = 0, alpha = false }) {
  return (
    <mesh geometry={plane} position={p} scale={[...s, 1]} rotation-y={rotation}>
      <meshBasicMaterial
        color={color}
        map={map || null}
        transparent={alpha}
        depthWrite={!alpha}
      />
    </mesh>
  )
}
function Sign({ title, sub, width = 2, height = 0.5, p, rotation = 0 }) {
  const map = useMap(
    () =>
      paint(1024, 256, (c, w, h) => {
        c.textAlign = 'center'
        c.fillStyle = '#fff2d9'
        c.font = '100px Instrument, Georgia'
        c.fillText(title, w / 2, 130, 990)
        c.font = '500 34px DM, Arial'
        c.letterSpacing = '6px'
        c.fillText(sub.toUpperCase(), w / 2, 211, 990)
      }),
    [title, sub],
  )
  return <Panel p={p} s={[width, height]} map={map} rotation={rotation} alpha />
}
function Photo({ item, x, z, rig }) {
  const [near, setNear] = useState(false)
  const last = useRef(false)
  useFrame(() => {
    const dist = Math.hypot(rig.position.x - x, rig.position.z - z)
    const active = rig.position.z > z && dist < (last.current ? 4.6 : 3.8)
    if (active !== last.current) {
      last.current = active
      setNear(active)
    }
  })
  const preview = usePhoto(item.preview, true)
  const full = usePhoto(near ? original(item) : null, false)
  const loaded = full || preview
  if (!loaded) return null
  const { ratio, texture } = loaded
  return (
    <Panel
      p={[0, 0, 0.098]}
      s={[1.71 * Math.min(1, ratio), 1.71 * Math.min(1, 1 / ratio)]}
      map={texture}
    />
  )
}
function usePhoto(url, blur) {
  const [loaded, setLoaded] = useState(null)
  useEffect(() => {
    if (!url) return
    let disposed = false
    const texture = new T.TextureLoader().load(
      url,
      (tex) => {
        if (disposed) return
        if (blur) {
          const image = tex.image
          const canvas = document.createElement('canvas')
          canvas.width = 128
          canvas.height = 128
          const ctx = canvas.getContext('2d')
          ctx.filter = 'blur(3px)'
          ctx.drawImage(image, -6, -6, 140, 140)
          tex.image = canvas
          tex.colorSpace = T.SRGBColorSpace
          setLoaded({ texture: tex, url, ratio: image.width / image.height })
          return
        }
        tex.colorSpace = T.SRGBColorSpace
        tex.anisotropy = 4
        setLoaded({
          texture: tex,
          url,
          ratio: tex.image.width / tex.image.height,
        })
      },
      undefined,
      () => {
        if (!disposed) setLoaded(null)
      },
    )
    return () => {
      disposed = true
      texture.dispose()
      setLoaded(null)
    }
  }, [url, blur])
  return loaded?.url === url ? loaded : null
}

function MovingPrint({ index, x, z, rig }) {
  const map = useMap(
    () => paint(320, 320, (ctx) => drawStudy(ctx, index)),
    [index],
  )
  const last = useRef(0)
  const still = useMemo(
    () => matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  )
  useFrame(() => {
    if (still || rig.position.z < z) return
    const distance = Math.hypot(rig.position.x - x, rig.position.z - z)
    const now = performance.now()
    if (distance > 21 || now - last.current < (distance < 5 ? 50 : 130)) return
    last.current = now
    drawStudy(map.image.getContext('2d'), index, now / 1000)
    map.needsUpdate = true
  })
  return <Panel p={[0, 0, 0.098]} s={[1.78, 1.78]} map={map} />
}

function Frame({ item, x, z, rig }) {
  const mat = useMap(
    () =>
      paint(512, 512, (c, w, h) => {
        c.fillStyle = '#f8eee3'
        c.fillRect(0, 0, w, h)
        c.scale(2 / 3, 2 / 3)
        if (!item?.preview && !item?.sample) {
          c.fillStyle = '#493449'
          c.textAlign = 'center'
          c.font = '60px Georgia'
          c.fillText('✦', 384, 220)
          c.font = 'italic 52px Georgia'
          const words = (item?.story || 'What would you leave here?')
            .slice(0, 105)
            .split(' ')
          let line = '',
            y = 335
          for (const word of words) {
            if (c.measureText(line + word).width > 620) {
              c.fillText(line, 384, y, 620)
              line = ''
              y += 63
            }
            line += word + ' '
            if (y > 580) break
          }
          c.fillText(line, 384, y, 620)
        }
      }),
    [item],
  )
  return (
    <group position={[x, 1.78, z - 0.098]}>
      <Panel p={[0.035, -0.045, -0.04]} s={[2.16, 2.16]} color="#4e3541" />
      <mesh
        castShadow
        geometry={box}
        scale={[2.1, 2.1, 0.14]}
        userData={{ item }}
      >
        <meshStandardMaterial color="#281c23" />
      </mesh>
      <Panel p={[0, 0, 0.072]} s={[2.035, 2.035]} color="#c89b69" />
      <Panel p={[0, 0, 0.074]} s={[1.995, 1.995]} color="#32232d" />
      <Panel p={[0, 0, 0.078]} s={[1.93, 1.93]} map={mat} />
      {item?.preview && <Photo rig={rig} item={item} x={x} z={z} />}
      {item?.sample && <MovingPrint index={item.study} rig={rig} x={x} z={z} />}
    </group>
  )
}

const metal = '#412b32',
  brass = '#b57b4b'
function Strip({ p, s, color = '#ffe3a4' }) {
  return (
    <mesh position={p} geometry={box} scale={s}>
      <meshBasicMaterial color={color} />
    </mesh>
  )
}
function Contact({ p, s }) {
  const tex = useMap(
    () =>
      paint(128, 128, (c) => {
        const g = c.createRadialGradient(64, 64, 6, 64, 64, 64)
        g.addColorStop(0, '#160c19db')
        g.addColorStop(0.5, '#1c0d1fac')
        g.addColorStop(1, '#15091800')
        c.fillStyle = g
        c.fillRect(0, 0, 128, 128)
      }),
    [],
  )
  return (
    <mesh
      geometry={plane}
      rotation-x={-Math.PI / 2}
      position={p}
      scale={[s[0], s[1], 1]}
      renderOrder={2}
    >
      <meshBasicMaterial map={tex} transparent depthWrite={false} />
    </mesh>
  )
}
function Bench({ b }) {
  const wood = useMap(
    () =>
      paint(128, 512, (c, w, h) => {
        c.fillStyle = '#9c5631'
        c.fillRect(0, 0, w, h)
        for (let i = 0; i < 220; i++) {
          c.strokeStyle = i % 3 ? '#f9c09055' : '#30152188'
          c.beginPath()
          const x = Math.random() * w
          c.moveTo(x, 0)
          c.quadraticCurveTo(x + Math.random() * 9, 220, x - 3, h)
          c.stroke()
        }
        grain(c, w, h, 14)
      }),
    [],
  )
  return (
    <group position={[b.x, 0, b.z]}>
      <Contact p={[0, 0.018, 0]} s={[2.15, 5.5]} />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Block
            p={[0, 0.23, side * 1.38]}
            s={[0.58, 0.44, 0.12]}
            color={metal}
          />
          <Strip p={[0, 0.06, side * 1.38]} s={[0.6, 0.025, 0.14]} />
        </group>
      ))}
      <Block p={[0, 0.4, 0]} s={[0.64, 0.13, 3.68]} color={metal} />
      {[-2, -1, 0, 1, 2].map((i) => (
        <mesh
          key={i}
          geometry={box}
          position={[i * 0.15, 0.51, 0]}
          scale={[0.138, 0.1, 3.8]}
          castShadow
          receiveShadow
        >
          <meshStandardMaterial map={wood} roughness={0.53} />
        </mesh>
      ))}
      <Strip p={[0, 0.39, 0]} s={[0.65, 0.025, 3.7]} />
      <Sign
        p={[0, 0.28, 1.92]}
        width={0.7}
        height={0.18}
        title={b.title}
        sub="Voice lounge"
      />
    </group>
  )
}
function Gallery({ room, rig, texture }) {
  const { side, z, tint, frames } = room

  const x = side * 8.8
  return (
    <>
      <group position={[x, 0, z]}>
        <Block p={[0, 2.38, 0]} s={[9.6, 4.76, 0.36]} color={tint} />
        <Block p={[0, 0.095, 0]} s={[9.68, 0.19, 0.45]} color={metal} />
        <Contact p={[0, 0.016, 0.2]} s={[14.5, 2.9]} />
        <Strip p={[0, 0.2, 0.235]} s={[9.6, 0.018, 0.02]} />
        <Strip p={[0, 4.76, 0]} s={[9.62, 0.034, 0.4]} />
        {[-1, 0, 1].map((k) => (
          <group key={k} position-x={k * 3.2}>
            <Panel p={[0, 2.45, 0.184]} s={[3.2, 4.49]} map={texture} />
            <Block p={[0, 4.38, 0.56]} s={[0.052, 0.05, 0.85]} color={metal} />
            <mesh position={[0, 4.29, 0.95]} rotation-x={0.33}>
              <cylinderGeometry args={[0.083, 0.11, 0.26, 16]} />
              <meshStandardMaterial color={metal} />
            </mesh>
            <mesh position={[0, 4.16, 0.91]} rotation-x={0.33}>
              <circleGeometry args={[0.104, 20]} />
              <meshBasicMaterial color="#fff6d6" side={T.DoubleSide} />
            </mesh>
          </group>
        ))}
        <Block
          p={[-side * 4.78, 2.38, 0]}
          s={[0.12, 4.76, 0.46]}
          color={brass}
        />
        <Strip p={[-side * 4.855, 2.38, 0.19]} s={[0.025, 4.76, 0.03]} />
      </group>
      {frames.map((f) => (
        <Frame rig={rig} key={f.item.id} {...f} />
      ))}
    </>
  )
}
function Orbit() {
  const group = useRef()
  useFrame(({ clock }) => {
    group.current.rotation.y = clock.elapsedTime * 0.105
  })
  return (
    <group position={[0, 4.8, -3]}>
      <group ref={group}>
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={i} rotation={[0.46 + i * 0.28, i * 0.51, i * 0.3]}>
            <torusGeometry args={[1.86 + i * 0.067, 0.042, 10, 100]} />
            <meshStandardMaterial
              color="#eab477"
              metalness={0.58}
              roughness={0.24}
              emissive="#934421"
              emissiveIntensity={0.58}
            />
          </mesh>
        ))}
        <mesh>
          <icosahedronGeometry args={[0.7, 4]} />
          <meshBasicMaterial color="#fff3cb" />
        </mesh>
      </group>
      <pointLight color="#ffae61" intensity={42} distance={11} />
      {[2.68, 3.18].map((radius) => (
        <mesh key={radius} rotation-x={Math.PI / 2} position-y={-4.774}>
          <torusGeometry args={[radius, 0.016, 6, 112]} />
          <meshBasicMaterial color="#e9ba7f" />
        </mesh>
      ))}
    </group>
  )
}
function Atrium({ end, row, sky }) {
  const length = front - end,
    mid = (front + end) / 2
  const ribs = []
  for (
    let z = Math.min(front, (5 - row) * pitch);
    z >= Math.max(end, (-5 - row) * pitch);
    z -= 3
  )
    ribs.push(z)
  return (
    <>
      <Panel p={[0, 6, end - 0.04]} s={[32, 14]} map={sky} />
      <Panel
        p={[0, 6, front + 0.04]}
        s={[32, 14]}
        map={sky}
        rotation={Math.PI}
      />
      <mesh position={[0, 10, mid]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[30, length]} />
        <meshBasicMaterial map={sky} color="#ffe6de" />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <Panel
            p={[side * width, 5, mid]}
            s={[length, 11]}
            map={sky}
            rotation={(-side * Math.PI) / 2}
          />
          <Block
            p={[side * 9.9, 8.4, mid]}
            s={[10.2, 0.3, length]}
            color="#332337"
          />
          <Strip p={[side * 4.8, 8.27, mid]} s={[0.06, 0.055, length]} />
          <Block
            p={[side * 14.92, 0.18, mid]}
            s={[0.16, 0.36, length]}
            color={metal}
          />
          <Strip
            p={[side * 4, 0.022, mid]}
            s={[0.025, 0.007, length]}
            color="#c59560"
          />
          {Array.from({ length: 18 }, (_, i) => (
            <Block
              key={i}
              p={[side * (5.1 + i * 0.55), 8.13, mid]}
              s={[0.15, 0.29, length]}
              color="#986044"
            />
          ))}
          {ribs.map((z) => (
            <group key={z} position-z={z}>
              <Block
                p={[side * 14.88, 4.2, 0]}
                s={[0.21, 8.4, 0.14]}
                color={metal}
              />
              <Block
                p={[side * 4.8, 6.16, 0]}
                s={[0.045, 4.14, 0.045]}
                color={brass}
              />
              <Block
                p={[side * 4.86, 9.12, 0]}
                s={[0.16, 1.72, 0.13]}
                color={metal}
              />
            </group>
          ))}
        </group>
      ))}
      {ribs.map((z) => (
        <group key={z} position-z={z}>
          <Block p={[0, 9.86, 0]} s={[10, 0.22, 0.15]} color={metal} />
          <mesh position={[0, 4.1, 0]}>
            <torusGeometry args={[4.8, 0.068, 8, 52, Math.PI]} />
            <meshStandardMaterial color={brass} metalness={0.42} />
          </mesh>
        </group>
      ))}
      {[-12, -9, -6, -3, 0, 3, 6, 9, 12].map((x) => (
        <group key={x}>
          <Block p={[x, 5, end]} s={[0.095, 10, 0.11]} color={metal} />
          <Block p={[x, 5, front]} s={[0.095, 10, 0.11]} color={metal} />
        </group>
      ))}
      <Block p={[0, 0.15, end]} s={[30, 0.3, 0.22]} color={metal} />
      <Strip p={[0, 0.31, end]} s={[30, 0.018, 0.24]} />
    </>
  )
}
export function Architecture({ rooms, rig }) {
  const sky = useLoader(T.TextureLoader, '/lake.webp')
  sky.colorSpace = T.SRGBColorSpace
  // Keep the four plaster textures warm as walls enter and leave the scene.
  const plaster = useMemo(
    () => new Map(wallTints.map((tint) => [tint, wall(tint)])),
    [],
  )
  useEffect(() => () => plaster.forEach((map) => map.dispose()), [plaster])
  const end = back(rooms)
  const [row, setRow] = useState(() => rowAt(rig.position.z))
  useFrame(() => {
    const next = rowAt(rig.position.z)
    if (next !== row) setRow(next)
  })
  return (
    <>
      <color attach="background" args={['#b77a82']} />
      <fog attach="fog" args={['#b77a82', 20, 44]} />
      <hemisphereLight intensity={1.55} color="#fff1eb" groundColor="#bda5c8" />
      <directionalLight
        castShadow
        intensity={2.6}
        color="#ffe0bc"
        position={[6, 15, -8]}
        shadow-autoUpdate={false}
        shadow-needsUpdate={true}
        shadow-mapSize={[1536, 1536]}
        shadow-camera-left={-21}
        shadow-camera-right={21}
        shadow-camera-top={21}
        shadow-camera-bottom={-21}
        shadow-normalBias={0.023}
        shadow-bias={-0.0002}
      />
      <Floor length={front - end} />
      <Atrium row={row} sky={sky} end={end} />
      <Orbit />
      {benches.map((b) => (
        <Bench key={b.id} b={b} />
      ))}
      {wallWindow(rooms, row).map((room) => (
        <Gallery
          texture={plaster.get(room.tint)}
          rig={rig}
          key={room.index}
          room={room}
        />
      ))}
    </>
  )
}
