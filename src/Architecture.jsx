import { useMemo, useEffect, useRef, useState } from 'react'
import { useFrame, useLoader } from '@react-three/fiber'
import * as T from 'three'
import { Reflector } from 'three/examples/jsm/objects/Reflector.js'
import { original } from './data'
import { gate } from './layout'

// Bundle tiny versions of the landing photographs with the room geometry.
const previews = import.meta.glob('./previews/*.webp', {
  eager: true,
  query: '?inline',
  import: 'default',
})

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
    grain(c, w, h, 10)
  })
}
function tile() {
  const map = paint(512, 512, (c, w, h) => {
    c.fillStyle = '#483c4a'
    c.fillRect(0, 0, w, h)
    grain(c, w, h, 14)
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
function Floor({ count }) {
  const length = count * 8
  const map = useMap(() => {
    const m = tile()
    m.repeat.set(8, length / 1.25)
    return m
  }, [length])
  const mirror = useMemo(() => {
    const plane = new Reflector(new T.PlaneGeometry(10, length), {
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
    <group position={[0, 0, 4 - length / 2]}>
      <primitive object={mirror} />
      <mesh rotation-x={-Math.PI / 2} position-y={0.008}>
        <planeGeometry args={[10, length]} />
        <meshBasicMaterial
          map={map}
          transparent
          opacity={0.91}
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
    <mesh geometry={box} position={p} scale={s} rotation-y={rotation}>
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
function Photo({ item, x, z }) {
  const [near, setNear] = useState(false)
  const last = useRef(false)
  useFrame(({ camera }) => {
    const dist = Math.hypot(camera.position.x - x, camera.position.z - z)
    const active = camera.position.z > z && dist < (last.current ? 4.6 : 3.8)
    if (active !== last.current) {
      last.current = active
      setNear(active)
    }
  })
  const preview = usePhoto(
    item.sample ? previews['./previews/' + item.preview] : item.preview,
    true,
  )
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
export const offset = 3.18
function Frame({ item, x, z }) {
  const mat = useMap(
    () =>
      paint(768, 768, (c, w, h) => {
        c.fillStyle = '#f8eee3'
        c.fillRect(0, 0, w, h)
        if (!item?.preview) {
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
    <group position={[x, 1.76, -3.805]}>
      <Panel p={[0.035, -0.045, -0.04]} s={[2.16, 2.16]} color="#4e3541" />
      <mesh geometry={box} scale={[2.1, 2.1, 0.14]} userData={{ item }}>
        <meshStandardMaterial color="#281c23" />
      </mesh>
      <Panel p={[0, 0, 0.072]} s={[2.035, 2.035]} color="#c89b69" />
      <Panel p={[0, 0, 0.074]} s={[1.995, 1.995]} color="#32232d" />
      <Panel p={[0, 0, 0.078]} s={[1.93, 1.93]} map={mat} />
      {item?.preview && <Photo item={item} x={x} z={z - 3.71} />}
      <Block p={[0, -1.319, 0.018]} s={[1.39, 0.32, 0.04]} color="#251a24" />
      <Sign
        title={item?.title || 'Your story here'}
        sub={
          item
            ? item.author + (item.sample ? '  ·  Sample' : '')
            : 'Share a story'
        }
        width={1.22}
        height={0.3}
        p={[0, -1.31, 0.045]}
      />
    </group>
  )
}

function Portal({ tint, last }) {
  const arch = useMemo(() => {
    const shape = new T.Shape()
    shape.moveTo(-gate, 1.96)
    shape.absarc(0, 1.96, gate, Math.PI, 0, true)
    shape.lineTo(gate, 4.8)
    shape.lineTo(-gate, 4.8)
    shape.closePath()
    return shape
  }, [])
  return (
    <>
      <mesh position-z={-4.13}>
        <extrudeGeometry
          args={[arch, { depth: 0.26, bevelEnabled: false, curveSegments: 40 }]}
        />
        <meshLambertMaterial color={tint} />
      </mesh>
      <mesh position={[0, 1.96, -3.855]}>
        <torusGeometry args={[gate, 0.018, 8, 64, Math.PI]} />
        <meshBasicMaterial color="#ffdfac" />
      </mesh>
      {[-1, 1].map((side) => (
        <Panel
          key={side}
          p={[side * gate, 0.98, -3.853]}
          s={[0.035, 1.96]}
          color="#ffdfac"
        />
      ))}
      {last && (
        <>
          <Panel p={[0, 2.4, -4.14]} s={[3, 4.8]} color="#21182e" />
          <Sign
            title="Afterstill"
            sub="End of the collection"
            width={2.3}
            height={0.58}
            p={[0, 1.7, -4.12]}
          />
        </>
      )}
    </>
  )
}
function Window({ side, sky }) {
  const r = (-side * Math.PI) / 2
  return (
    <group position={[side * 5, 0, 0]} rotation-y={r}>
      <Panel p={[0, 2.38, -0.03]} s={[8.03, 4.8]} map={sky} />
      {[-4, -2, 0, 2, 4].map((x) => (
        <Block
          key={x}
          p={[x, 2.4, 0.04]}
          s={[0.085, 4.8, 0.16]}
          color="#211929"
        />
      ))}
      {[0.24, 3.84].map((y) => (
        <Block key={y} p={[0, y, 0.04]} s={[8, 0.06, 0.14]} color="#231a24" />
      ))}
      <Block p={[0, 0.11, 0.09]} s={[8, 0.22, 0.24]} color="#291e2c" />
      <Panel p={[0, 0.209, 0.22]} s={[8, 0.018]} color="#ffd7a9" />
      <group position={[0, 0, 1.34]}>
        <Block p={[0, 0.42, 0]} s={[2.26, 0.16, 0.61]} color="#af7551" />
        <Block p={[0, 0.31, 0]} s={[2.11, 0.07, 0.5]} color="#452c27" />
        {[-0.87, 0.87].map((x) => (
          <Block
            key={x}
            p={[x, 0.16, 0]}
            s={[0.083, 0.32, 0.5]}
            color="#201923"
          />
        ))}
      </group>
    </group>
  )
}
function Room({ room, last, sky }) {
  const { tint, z, works, index, name } = room
  const wash = useMap(() => wall(tint), [tint])
  return (
    <group position-z={z}>
      <Portal tint={tint} last={last} />
      <Sign
        title={name}
        sub={'Gallery  ' + String(index + 1).padStart(2, '0')}
        p={[0, 4.02, -3.83]}
        width={2.63}
        height={0.68}
      />
      {[-1, 1].map((side, i) => (
        <group key={side}>
          <Block
            p={[side * 3.225, 2.4, -4]}
            s={[3.55, 4.8, 0.26]}
            color={tint}
          />
          <Panel p={[side * 3.225, 2.4, -3.864]} s={[3.55, 4.8]} map={wash} />
          <Block
            p={[side * 3.225, 0.08, -3.84]}
            s={[3.55, 0.16, 0.08]}
            color="#231c2b"
          />
          <Frame item={works[i]} x={side * offset} z={z} />
          <Window side={side} sky={sky} />
          <Block
            p={[side * 3.18, 4.62, 0]}
            s={[0.085, 0.09, 8]}
            color="#17111e"
          />
          <mesh position={[side * 3.18, 4.45, -2.48]} rotation-x={0.44}>
            <cylinderGeometry args={[0.095, 0.095, 0.32, 16]} />
            <meshStandardMaterial color="#29202b" />
          </mesh>
          <mesh position={[side * 3.18, 4.3, -2.55]} rotation-x={0.44}>
            <cylinderGeometry args={[0.082, 0.082, 0.012, 16]} />
            <meshBasicMaterial color="#fff3df" />
          </mesh>
          <Block
            p={[side * 4.78, 4.63, 0]}
            s={[0.42, 0.34, 8]}
            color="#302339"
          />
          <mesh
            geometry={box}
            position={[side * 4.56, 4.5, 0]}
            scale={[0.04, 0.045, 8]}
          >
            <meshBasicMaterial color="#ffe2bd" />
          </mesh>
        </group>
      ))}
      <Block p={[0, 4.87, 0]} s={[10, 0.14, 8]} color="#211929" />
      {Array.from({ length: 13 }, (_, i) => (
        <Block
          key={i}
          p={[(i - 6) * 0.34, 4.73, 0]}
          s={[0.2, 0.14, 8]}
          color="#704733"
        />
      ))}
      {index === 0 && (
        <>
          <Block p={[0, 2.4, 4.1]} s={[10, 4.8, 0.2]} color={tint} />
          <Sign
            p={[0, 2, 3.97]}
            width={5}
            height={1.25}
            rotation={Math.PI}
            title="Afterstill"
            sub="A museum of human stories"
          />
        </>
      )}
    </group>
  )
}
export function Architecture({ rooms, index }) {
  const sky = useLoader(T.TextureLoader, '/lake.webp')
  sky.colorSpace = T.SRGBColorSpace
  return (
    <>
      <color attach="background" args={['#292039']} />
      <fog attach="fog" args={['#44304a', 9, 25]} />
      <hemisphereLight intensity={1.75} color="#ffebec" groundColor="#c8acd9" />
      <directionalLight intensity={1.3} position={[4, 7, 3]} color="#ffefe5" />
      <Floor count={rooms.length} />
      {rooms
        .filter((room) => Math.abs(index - room.index) <= 2)
        .map((room) => (
          <Room
            key={room.index}
            room={room}
            last={room.index === rooms.length - 1}
            sky={sky}
          />
        ))}
    </>
  )
}
