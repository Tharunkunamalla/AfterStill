import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState, lazy, Suspense } from 'react'
import { api, samples, original, publish, rememberUpload } from './data'
import { GlassLayer } from './liquid-glass/glass-layer'
import Threshold from './Threshold'
import ColorStudy from './ColorStudy'
import HallButton from './HallButton'
import PhotoPicker from './PhotoPicker'
import { countries } from './countries'
import './style.css'
import './share.css'
import './exhibit.css'
const Museum = lazy(() => import('./Museum'))
const optics = {
  tintColor: '#b8caff',
  borderColor: '#ffffff',
  borderAlpha: 0.38,
  frostMix: 0.55,
}

function LiveCounts({ items, ready, refresh }) {
  const [online, setOnline] = useState(null)
  useEffect(() => {
    let socket,
      retry,
      heartbeat,
      closed = false,
      attempt = 0
    function connect() {
      const ws = new WebSocket(
        (location.protocol === 'https:' ? 'wss://' : 'ws://') +
          location.host +
          '/api/stats',
      )
      socket = ws
      let last = Date.now(),
        first = true
      ws.onmessage = ({ data }) => {
        if (closed) return
        last = Date.now()
        const msg = JSON.parse(data)
        if (Number.isInteger(msg.online)) setOnline(msg.online)
        if (first || msg.refresh) refresh((n) => n + 1)
        first = false
        attempt = 0
      }
      heartbeat = setInterval(() => {
        if (Date.now() - last > 65000) ws.close()
        else if (ws.readyState === 1) ws.send('ping')
      }, 25000)
      ws.onclose = () => {
        clearInterval(heartbeat)
        if (closed) return
        setOnline(null)
        retry = setTimeout(connect, Math.min(30000, 1000 * 2 ** attempt++))
      }
    }
    connect()
    return () => {
      closed = true
      clearInterval(heartbeat)
      clearTimeout(retry)
      socket.close()
    }
  }, [refresh])
  const photos = items.reduce(
    (total, item) =>
      total +
      (item.photoCount ?? item.photos?.length ?? Number(!!item.preview)),
    0,
  )
  return (
    <div className="liveCounts" role="status" aria-label="Museum activity">
      <span title="Visitors inside the museum">
        <span className={'signal' + (online === null ? ' pending' : '')} />
        <b>{online ?? '–'}</b> online
      </span>
      <span>
        <b>{ready ? photos : '–'}</b>{' '}
        {ready && photos === 1 ? 'photo' : 'photos'}
      </span>
    </div>
  )
}
function Landing({ open, enter, items, inside, ready, refresh }) {
  function move(e) {
    if (
      inside ||
      e.pointerType !== 'mouse' ||
      matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return
    e.currentTarget.style.setProperty(
      '--dx',
      (e.clientX / innerWidth - 0.5) * 9 + 'px',
    )
    e.currentTarget.style.setProperty(
      '--dy',
      (e.clientY / innerHeight - 0.5) * 10 + 'px',
    )
  }
  return (
    <main id="landing" inert={inside} onPointerMove={move}>
      <Threshold active={!inside} />
      <section className="hero">
        <div className="kicker">
          <span />A museum of human stories
        </div>
        <h1>Afterstill</h1>
        <p>Every ordinary person has an extraordinary story.</p>
        <button id="enter" onClick={enter} className="glass" data-glass-host="">
          {!inside && (
            <GlassLayer surface="liquid" optics={optics} tint={0.3} blur={9} />
          )}
          Enter the museum{' '}
          <svg viewBox="0 0 24 24">
            <path d="M3 12h17m-7-7 7 7-7 7" />
          </svg>
        </button>
        {!inside && (
          <LiveCounts items={items} ready={ready} refresh={refresh} />
        )}
      </section>
      <footer>
        <div>
          <a
            href="https://github.com/Tharunkunamalla"
            target="_blank"
            rel="noopener"
          >
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              style={{ stroke: 'none', fill: 'currentColor' }}
            >
              <path d="M12 .8a11.5 11.5 0 0 0-3.64 22.4c.58.1.79-.25.79-.56v-2.16c-3.2.7-3.87-1.36-3.87-1.36-.53-1.33-1.28-1.68-1.28-1.68-1.04-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.75 2.7 1.25 3.36.95.11-.74.41-1.25.74-1.54-2.55-.29-5.23-1.27-5.23-5.68 0-1.26.45-2.28 1.18-3.09-.12-.29-.51-1.46.11-3.05 0 0 .97-.31 3.16 1.18a11 11 0 0 1 5.76 0c2.19-1.49 3.15-1.18 3.15-1.18.63 1.59.24 2.76.12 3.05a4.45 4.45 0 0 1 1.18 3.09c0 4.42-2.69 5.39-5.25 5.67.42.36.78 1.06.78 2.13v3.18c0 .31.21.67.79.56A11.5 11.5 0 0 0 12 .8Z" />
            </svg>
            GitHub
          </a>
          <a
            href="https://buymeacoffee.com/tharun_0509"
            target="_blank"
            rel="noopener"
          >
            <svg viewBox="0 0 24 24">
              <path d="M3 9h14v7a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM17 10h2a3 3 0 0 1 0 6h-2M6 3v2m4-2v2m4-2v2" />
            </svg>
            Buy me a coffee
          </a>
        </div>
        <button
          id="random"
          onClick={() => open(items[Math.floor(Math.random() * items.length)])}
        >
          <svg viewBox="0 0 24 24">
            <path d="M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3" />
          </svg>
          Random story
        </button>
      </footer>
    </main>
  )
}

function Form({ save, children, label, pending = false, ...props }) {
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    if (busy || pending) return
    setBusy(true)
    setStatus('Saving…')
    try {
      await save(new FormData(e.target))
      e.target.reset()
      setStatus('')
    } catch (error) {
      setStatus(error.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form {...props} onSubmit={submit}>
      {children}
      <output>{status}</output>
      <HallButton disabled={busy || pending} className="primary">
        {label}
      </HallButton>
    </form>
  )
}
const regions = new Intl.DisplayNames(['en'], { type: 'region' })
const options = countries
  .map((code) => ({ code, name: regions.of(code) }))
  .sort((a, b) => a.name.localeCompare(b.name, 'en'))
function flag(code) {
  return String.fromCodePoint(
    ...Array.from(code, (letter) => 127397 + letter.charCodeAt(0)),
  )
}
function Share({ onPublish }) {
  const [photos, setPhotos] = useState([])
  const [country, setCountry] = useState(null)
  const hasPhotos = photos.length > 0
  useEffect(() => {
    if (!hasPhotos || country !== null) return
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 3500)
    let active = true
    fetch('/api/country', { cache: 'no-store', signal: controller.signal })
      .then((response) => response.json())
      .then(({ country }) => (countries.includes(country) ? country : ''))
      .catch(() => '')
      .then((code) => {
        if (active) setCountry((current) => current ?? code)
      })
    return () => {
      active = false
      clearTimeout(timer)
      controller.abort()
    }
  }, [hasPhotos, country])
  const [length, setLength] = useState(0)
  return (
    <Form
      className="composer"
      pending={hasPhotos && country === null}
      label={
        <>
          Publish story{' '}
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M4 12h16m-7-7 7 7-7 7" />
          </svg>
        </>
      }
      save={async (data) => {
        data.delete('photo')
        for (const file of photos) data.append('photo', file)
        data.set('kind', photos.length ? 'Photograph' : 'Memory')
        onPublish(await publish(data))
      }}
    >
      <h2 id="shareHeading">
        Share a <em>story</em>
      </h2>
      <div className="writing">
        <label>
          Title
          <input
            name="title"
            required
            maxLength="70"
            placeholder="Give this moment a name"
          />
        </label>
        <label>
          <span>
            Your story <small>{length} / 3000</small>
          </span>
          <textarea
            name="story"
            required
            maxLength="3000"
            rows="5"
            onChange={(e) => setLength(e.target.value.length)}
            placeholder="What do you want someone to remember?"
          ></textarea>
        </label>
      </div>
      <div className="photoColumn">
        <PhotoPicker photos={photos} setPhotos={setPhotos} />
        {hasPhotos && (
          <div className="countryField">
            <label>
              Photo country
              <select
                name="country"
                value={country ?? 'pending'}
                onChange={(e) => setCountry(e.target.value)}
              >
                {country === null && (
                  <option value="pending" disabled>
                    Checking…
                  </option>
                )}
                <option value="">Hide country</option>
                {options.map(({ code, name }) => (
                  <option key={code} value={code}>
                    {flag(code)} {name}
                  </option>
                ))}
              </select>
            </label>
            <small>
              {country === null
                ? 'Checking your network country…'
                : country
                  ? 'Public with this story. Suggested from your network.'
                  : 'No country will be shown.'}
            </small>
          </div>
        )}
      </div>
      <details>
        <summary>
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <circle cx="12" cy="7" r="4" />
            <path d="M4 21v-2a8 6 0 0 1 16 0v2" />
          </svg>
          Add a name and socials <small>Optional</small>
        </summary>
        <label>
          Display name
          <input name="author" placeholder="Anonymous" maxLength="32" />
        </label>
        <div className="accounts">
          <label>
            X<input name="X" placeholder="@handle" maxLength="130" />
          </label>
          <label>
            Instagram
            <input name="Instagram" placeholder="@handle" maxLength="130" />
          </label>
          <label>
            Discord ID
            <input
              name="Discord"
              placeholder="User ID or link"
              maxLength="130"
            />
          </label>
        </div>
        <p>
          Add a display name to show social links. For Discord, use a numeric
          user ID or a profile URL.
        </p>
      </details>
      <p className="shareNote">
        Stories are public and anonymous by default. Remove location data from
        photos before sharing.
      </p>
    </Form>
  )
}
function Initial({ name }) {
  return (
    <span className="initial" aria-hidden="true">
      {Array.from(name)[0]?.toUpperCase() || '✦'}
    </span>
  )
}
function Comments({ id, active }) {
  const [rows, setRows] = useState([])
  const [state, setState] = useState('Loading…')
  const path = 'comments/' + id
  const version = useRef(0)
  async function fetchRows(before) {
    const v = ++version.current
    setState('Loading…')
    try {
      const next = await api(path + (before ? '?before=' + before : ''))
      if (v !== version.current) return
      setRows((prev) => (before ? [...prev, ...next] : next))
      setState(next.length === 30 ? 'Earlier comments' : '')
    } catch {
      if (v === version.current) setState('Retry loading comments')
    }
  }
  useEffect(() => {
    if (active && !version.current) fetchRows()
  }, [active, id])
  const list = useRef()
  return (
    <>
      <div
        ref={list}
        className="thread"
        role="region"
        aria-label="Reader comments"
        tabIndex={0}
      >
        {rows.map((row) => (
          <article key={row.id}>
            <Initial name={row.author} />
            <strong>{row.author}</strong>
            <time dateTime={new Date(row.created).toISOString()}>
              {new Date(row.created).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              })}
            </time>
            <p>{row.body}</p>
          </article>
        ))}
        {!state && !rows.length && (
          <div className="quiet">
            <span aria-hidden="true">✦</span>Be the first to comment.
          </div>
        )}
        {state && (
          <button
            disabled={state === 'Loading…'}
            onClick={() => fetchRows(rows.at(-1)?.id)}
          >
            {state}
          </button>
        )}
      </div>
      <Form
        id="discussion"
        label={
          <>
            Post comment{' '}
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M3 10 21 3l-7 18-3-8-8-3zm8 3L21 3" />
            </svg>
          </>
        }
        save={async (data) => {
          await api(path, data)
          await fetchRows()
          list.current?.scrollTo(0, 0)
        }}
      >
        <textarea
          aria-label="Comment"
          name="body"
          maxLength={500}
          required
          rows={2}
          placeholder="Leave a kind thought…"
        />
        <input
          name="author"
          maxLength={32}
          aria-label="Comment display name"
          placeholder="Name (optional)"
        />
      </Form>
    </>
  )
}
function CopyPhotoLink({ frame, photo }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2200)
    return () => clearTimeout(timer)
  }, [copied])
  async function copy() {
    const link = new URL('/', location.origin)
    link.searchParams.set('frame', frame)
    if (photo !== frame) link.searchParams.set('photo', photo)
    try {
      await navigator.clipboard.writeText(link.href)
      setCopied(true)
    } catch {
      window.prompt('Copy this photo link', link.href)
    }
  }
  return (
    <button
      className="copyPhoto"
      onClick={copy}
      aria-live="polite"
      title="Share this photo"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d={
            copied
              ? 'm5 12 4 4L19 6'
              : 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2'
          }
        />
      </svg>
      {copied ? 'Link copied' : 'Copy link'}
    </button>
  )
}
function Story({ item }) {
  const [tab, setTab] = useState('Story')
  const [zoom, setZoom] = useState(false)
  const photos = item.photos || [item]
  const [selected, select] = useState(item.startPhoto || 0)
  return (
    <>
      {item.sample && <ColorStudy index={item.study} />}
      {item.preview && (
        <div className="album">
          <CopyPhotoLink
            key={photos[selected].id}
            frame={item.id}
            photo={photos[selected].id}
          />
          <img
            className={zoom ? 'full zoom' : 'full'}
            onClick={() => setZoom(!zoom)}
            src={original(photos[selected])}
            alt={item.title}
          />
          {photos.length > 1 && (
            <nav aria-label="Photos">
              {photos.map((photo, i) => (
                <button
                  key={photo.id}
                  aria-label={'View photo ' + (i + 1)}
                  aria-pressed={selected === i}
                  onClick={() => select(i)}
                >
                  <img src={photo.preview} alt="" />
                </button>
              ))}
            </nav>
          )}
        </div>
      )}
      <section className="reader">
        <div className="readerTabs" role="tablist" aria-label="Exhibit">
          {['Story', 'Comments'].map((name) => (
            <HallButton
              key={name}
              role="tab"
              id={'tab' + name}
              aria-selected={name === tab}
              aria-controls={'pane' + name}
              tabIndex={name === tab ? 0 : -1}
              onClick={() => setTab(name)}
              onKeyDown={(e) => {
                if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key))
                  return
                e.preventDefault()
                const next =
                  e.key === 'Home'
                    ? 'Story'
                    : e.key === 'End'
                      ? 'Comments'
                      : tab === 'Story'
                        ? 'Comments'
                        : 'Story'
                setTab(next)
                document.getElementById('tab' + next)?.focus()
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path
                  d={
                    name === 'Story'
                      ? 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14'
                      : 'M21 11a9 8 0 0 1-9 8 10 10 0 0 1-4-.8L3 20l1.3-4.7A9 8 0 1 1 21 11Z'
                  }
                />
              </svg>
              {name}
            </HallButton>
          ))}
        </div>
        <div
          id="paneStory"
          role="tabpanel"
          aria-labelledby="tabStory"
          hidden={tab !== 'Story'}
          tabIndex={0}
        >
          <small>
            {item.country ? (
              <span className="storyCountry">
                {flag(item.country)} {regions.of(item.country)} ·{' '}
              </span>
            ) : (
              '✦　'
            )}
            {item.sample
              ? 'Sample fiction'
              : 'Shared ' +
                new Date(item.created).toLocaleDateString(undefined, {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
          </small>
          <h2>{item.title}</h2>
          <div className="links">
            <strong>
              <Initial name={item.author} />
              {item.author}
            </strong>
            {Object.entries(JSON.parse(item.socials || '{}')).map(
              ([site, handle]) =>
                site === 'Discord' && !/^\d{15,22}$/.test(handle) ? (
                  <span key={site}>Discord @{handle}</span>
                ) : (
                  <a
                    key={site}
                    href={
                      (site === 'Discord'
                        ? 'https://discord.com/users/'
                        : site === 'X'
                          ? 'https://x.com/'
                          : 'https://instagram.com/') +
                      encodeURIComponent(handle)
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {site} {site === 'Discord' ? 'profile' : '@' + handle} ↗
                  </a>
                ),
            )}
          </div>
          <p>{item.story}</p>
        </div>
        <div
          id="paneComments"
          role="tabpanel"
          aria-labelledby="tabComments"
          hidden={tab !== 'Comments'}
        >
          <Comments id={item.id} active={tab === 'Comments'} />
        </div>
      </section>
    </>
  )
}
function Exhibit({ item }) {
  const [detail, setDetail] = useState(null)
  const [failed, fail] = useState(false)
  useEffect(() => {
    if (item.photoCount === undefined) return
    let active = true
    api('exhibit/' + item.id)
      .then((row) => {
        if (active) setDetail(row)
      })
      .catch(() => {
        if (active) fail(true)
      })
    return () => {
      active = false
    }
  }, [item])
  if (item.photoCount === undefined) return <Story item={item} />
  if (detail) return <Story item={detail} />
  return (
    <div className="panel" role="status">
      {failed
        ? 'Could not load this exhibit. Please reopen it to retry.'
        : 'Opening exhibit…'}
    </div>
  )
}
function Modal({ value, close, onPublish }) {
  const ref = useRef()
  useEffect(() => {
    ref.current.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      className={
        value === 'share'
          ? 'shareDialog'
          : value.id
            ? value.preview || value.sample
              ? 'view'
              : 'view textOnly'
            : ''
      }
      aria-label={value.id ? value.title : undefined}
      aria-labelledby={value === 'share' ? 'shareHeading' : undefined}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <button id="close" onClick={close} aria-label="Close">
        ×
      </button>
      <div id="content">
        {value === 'about' ? (
          <div className="panel">
            <img width="46" src="icon.svg" alt="" />
            <h2>About Afterstill</h2>
            <p>
              What would you put in a frame if you could keep just one moment?
            </p>
            <p>
              Afterstill is a digital museum of everyday lives. Open your guest
              badge to choose a public username and avatar. Visitors in the same
              hall can see each other, but only people who join the same bench
              chat can hear you. Sit at a bench to join an optional public voice
              conversation. Walk with WASD, then click the floor to capture the
              mouse and look around. Choose First person or Third person in the
              upper right. Scroll up to see through your avatar’s eyes, or
              scroll down to pull back. Press V to switch views and Escape to
              release the pointer. On touchscreens use the joystick, drag to
              look and pinch to zoom. Approach a frame and click it to read its
              story and leave a comment.
            </p>
            <p>
              Share a memory without a name, or sign it and add your socials.
              Names are self-chosen. The twelve opening exhibits marked “Sample”
              are fictional stories with animated artwork.
            </p>
            <a
              href="https://github.com/Tharunkunamalla/Human-Museum"
              target="_blank"
              rel="noopener"
            >
              Project on GitHub ↗
            </a>
          </div>
        ) : value === 'share' ? (
          <Share onPublish={onPublish} />
        ) : (
          <Exhibit key={value.id} item={value} />
        )}
      </div>
    </dialog>
  )
}
function clearSharedLink() {
  const url = new URL(location.href)
  if (!url.searchParams.has('frame')) return
  url.searchParams.delete('frame')
  url.searchParams.delete('photo')
  history.replaceState(history.state, '', url)
}
function App() {
  const [shared, setShared] = useState(() =>
    new URLSearchParams(location.search).get('frame'),
  )
  const [ready, setReady] = useState(false)
  const [revision, refresh] = useState(0)
  const [visit, setVisit] = useState(null)
  const [items, setItems] = useState(samples)
  const [modal, setModal] = useState(null)
  const [notice, notify] = useState('')
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => notify(''), 4500)
    return () => clearTimeout(timer)
  }, [notice])
  useEffect(() => {
    let cancelled = false
    async function load() {
      const rows = []
      for (let offset = 0; ; offset += 500) {
        const page = await api('catalog?offset=' + offset)
        if (cancelled) return
        for (const item of page)
          rows.push({
            ...item,
            preview: item.photoCount ? '/api/preview/' + item.id : null,
          })
        if (page.length < 500) break
      }
      if (shared) {
        const target = rows.find((row) => row.id === shared && row.photoCount)
        const photo = new URLSearchParams(location.search).get('photo')
        if (target && photo && photo !== shared) {
          const detail = await api('exhibit/' + shared)
          if (cancelled) return
          const index =
            detail.photos?.findIndex((entry) => entry.id === photo) ?? -1
          if (index >= 0) {
            const selected = detail.photos[index]
            Object.assign(target, detail, {
              photoCount: undefined,
              startPhoto: index,
              preview: selected.preview,
              url: original(selected),
            })
          } else
            notify(
              'That photo is unavailable. Showing the first photo instead.',
            )
        }
        if (target) setVisit({ id: shared })
        else {
          clearSharedLink()
          notify('This photo is no longer available.')
        }
        setShared(null)
      }
      setReady(true)
      setItems((prev) => [
        ...new Map(
          [
            ...rows,
            ...prev.filter((i) => !i.sample && i.photoCount === undefined),
            ...samples,
          ].map((i) => [i.id, i]),
        ).values(),
      ])
    }
    const timer = setTimeout(
      () =>
        load().catch(() => {
          if (!cancelled) {
            setShared(null)
            notify(
              shared
                ? 'Could not open this photo. Reload to retry.'
                : 'Could not refresh stories. Please try again.',
            )
          }
        }),
      !shared && revision === 0 ? 450 : 0,
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [revision])
  function leave(reason) {
    clearSharedLink()
    document.exitPointerLock?.()
    setVisit(null)
    if (reason === 'replaced') notify('The museum is open in another tab.')
  }
  if (shared)
    return (
      <div className="loading" role="status">
        Finding your frame…
      </div>
    )
  return (
    <div className={visit ? 'inside' : ''}>
      <header>
        <button id="home" onClick={leave} aria-label="Afterstill home">
          <img src="icon.svg" alt="" />
          Afterstill
        </button>
        <nav>
          <button id="about" onClick={() => setModal('about')}>
            About
          </button>
          <button
            className="glass"
            data-glass-host=""
            id="share"
            onClick={() => setModal('share')}
          >
            {!visit && (
              <GlassLayer
                surface="liquid"
                optics={optics}
                tint={0.19}
                blur={8}
              />
            )}
            <span className="plus">＋</span> Share a story
          </button>
        </nav>
      </header>
      <Landing
        ready={ready}
        refresh={refresh}
        inside={!!visit}
        open={setModal}
        enter={() => setVisit({})}
        items={items}
      />
      {visit && (
        <Suspense fallback={<div className="loading">Opening the museum…</div>}>
          <Museum
            key={visit.id}
            items={items}
            focus={visit.id}
            open={setModal}
            paused={!!modal}
            leave={leave}
          />
        </Suspense>
      )}
      {modal && (
        <Modal
          value={modal}
          close={() => setModal(null)}
          onPublish={(item) => {
            clearSharedLink()
            rememberUpload(item.id)
            setItems((prev) => [item, ...prev])
            setVisit({ id: item.id })
            setModal(null)
            notify('Your story is on display.')
          }}
        />
      )}
      <div id="notice" role="status">
        {notice}
      </div>
    </div>
  )
}
createRoot(document.getElementById('root')).render(<App />)
