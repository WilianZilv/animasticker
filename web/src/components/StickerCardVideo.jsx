import { useState, useRef, useEffect } from 'react'
import { IconPlay } from './Icons'

export default function StickerCardVideo({ webmUrl }) {
  const ref = useRef(null)
  const [showPlay, setShowPlay] = useState(false)

  const play = () => {
    const v = ref.current
    if (!v) return
    v.muted = true
    v.play()
      .then(() => setShowPlay(false))
      .catch(() => {})
  }

  useEffect(() => {
    const v = ref.current
    if (!v || !webmUrl) return

    const onReady = () => {
      v.muted = true
      v.play()
        .then(() => setShowPlay(false))
        .catch(() => setShowPlay(true))
    }
    const onPlaying = () => setShowPlay(false)

    v.addEventListener('playing', onPlaying)

    if (v.readyState >= 2) onReady()
    else {
      v.addEventListener('loadeddata', onReady)
      v.addEventListener('canplay', onReady)
    }

    const fallback = setTimeout(() => {
      if (v.paused && !v.ended) setShowPlay(true)
    }, 2000)

    return () => {
      clearTimeout(fallback)
      v.removeEventListener('playing', onPlaying)
      v.removeEventListener('loadeddata', onReady)
      v.removeEventListener('canplay', onReady)
    }
  }, [webmUrl])

  return (
    <div className="relative w-full h-full bg-black">
      <video
        ref={ref}
        className="w-full h-full object-contain"
        muted
        loop
        playsInline
        autoPlay
        preload="auto"
        onClick={play}
      >
        <source src={webmUrl} type="video/webm" />
      </video>
      {showPlay && (
        <button
          type="button"
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); play() }}
          className="absolute inset-0 flex items-center justify-center bg-black/40 text-white z-10"
          aria-label="Reproduzir"
        >
          <span className="w-12 h-12 rounded-full bg-white/90 flex items-center justify-center">
            <IconPlay className="w-6 h-6 text-gray-900 ml-0.5" />
          </span>
        </button>
      )}
    </div>
  )
}
