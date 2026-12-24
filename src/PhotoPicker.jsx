import { useState, useEffect } from 'react'
import { checkPhotos } from './data'

function Thumbnail({ file, remove }) {
  const [url, setUrl] = useState()
  useEffect(() => {
    const src = URL.createObjectURL(file)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [file])
  return (
    <div className="photoTile">
      <img src={url} alt={file.name} />
      <button type="button" aria-label={'Remove ' + file.name} onClick={remove}>
        ×
      </button>
    </div>
  )
}

function PhotoArt() {
  return (
    <svg
      className="photoArt"
      viewBox="0 0 146 100"
      aria-hidden="true"
      stroke="none"
    >
      <defs>
        <linearGradient id="dawn" x2="0" y2="1">
          <stop stopColor="#5958e3" />
          <stop offset=".6" stopColor="#ff8c94" />
          <stop offset="1" stopColor="#ffd08d" />
        </linearGradient>
        <linearGradient id="paper" x2="1" y2="1">
          <stop stopColor="white" />
          <stop offset="1" stopColor="#b4caff" />
        </linearGradient>
      </defs>
      <g stroke="none">
        <g transform="rotate(-16 60 52)">
          <rect x="26" y="17" width="67" height="72" rx="8" fill="#889fff" />
          <rect x="31" y="22" width="57" height="52" rx="4" fill="#314cca" />
        </g>
        <g transform="rotate(10 83 50)">
          <rect x="48" y="9" width="71" height="79" rx="8" fill="url(#paper)" />
          <rect x="53" y="14" width="61" height="58" rx="5" fill="url(#dawn)" />
          <circle cx="92" cy="38" r="10" fill="#fff2b3" />
          <path
            d="M53 54L71 41 99 65 114 59V68Q114 72 110 72H57Q53 72 53 68Z"
            fill="#804bbc"
          />
          <path
            d="M53 66Q77 65 96 48L114 53V68Q114 72 110 72H57Q53 72 53 68Z"
            fill="#293282"
          />
        </g>
        <path
          fill="#ffdc98"
          d="M26 5Q27 17 38 18Q27 19 26 31Q25 19 14 18Q25 17 26 5"
        />
        <path
          fill="#fff"
          d="M129 53Q130 63 139 64Q130 65 129 75Q128 65 119 64Q128 63 129 53"
        />
      </g>
    </svg>
  )
}

export default function PhotoPicker({ photos, setPhotos }) {
  const [over, setOver] = useState(false)
  const [error, setError] = useState('')
  function change(next) {
    try {
      checkPhotos(next)
      setPhotos(next)
      setError('')
    } catch (err) {
      setError(err.message)
    }
  }
  return (
    <div className="photoPicker">
      <span>
        Photos{' '}
        <small>{photos.length ? photos.length + ' / 6' : 'Optional'}</small>
      </span>
      <div
        className={
          'photoDrop' +
          (over ? ' dragging' : '') +
          (photos.length ? ' populated' : '')
        }
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setOver(false)
        }}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          change([...photos, ...e.dataTransfer.files])
        }}
      >
        {photos.length > 0 && (
          <div className="photoGrid">
            {photos.map((file, i) => (
              <Thumbnail
                key={i}
                file={file}
                remove={() => change(photos.filter((_, j) => i !== j))}
              />
            ))}
          </div>
        )}
        <label className="browse">
          {!photos.length && <PhotoArt />}
          <input
            name="photo"
            multiple
            type="file"
            aria-label="Add photos"
            aria-describedby="uploadInfo"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              change([...photos, ...e.target.files])
              e.target.value = ''
            }}
          />
          <span>
            <strong>{photos.length ? 'Add more' : 'Choose photos'}</strong> or
            drop here
          </span>
        </label>
        <small id="uploadInfo">
          Up to 6 · JPEG, PNG, WebP
          <br />8 MB each · 24 MB total
        </small>
      </div>
      {error && (
        <span className="fileError" role="alert">
          {error}
        </span>
      )}
    </div>
  )
}
