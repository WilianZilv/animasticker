import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Layout from '../components/Layout'
import { IconHeart, IconHeartFilled, IconSend } from '../components/Icons'

function StickerCardVideo({ webmUrl }) {
  const ref = useRef(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    const play = () => v.play().catch(() => {})
    if (v.readyState >= 2) play()
    else v.addEventListener('loadeddata', play)
    return () => v.removeEventListener('loadeddata', play)
  }, [webmUrl])
  return <video ref={ref} src={webmUrl} className="w-full h-full object-contain" muted loop playsInline autoPlay />
}

export default function Home() {
  const { user, authFetch, API_URL, openAuthDialog, resolveMediaUrl } = useAuth()
  const [stickers, setStickers] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function load() {
      try {
        const res = await authFetch(`${API_URL}/feed?limit=24`)
        if (res.ok) {
          const data = await res.json()
          setStickers(data.stickers || [])
        }
      } catch {
        setStickers([])
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [authFetch, API_URL])

  const handleLike = async (e, s) => {
    e.preventDefault()
    e.stopPropagation()
    if (!user) {
      openAuthDialog()
      return
    }
    try {
      const method = s.liked ? 'DELETE' : 'POST'
      await authFetch(`${API_URL}/stickers/${s.id}/like`, { method })
      setStickers((list) =>
        list.map((x) =>
          x.id === s.id
            ? { ...x, liked: !x.liked, like_count: x.liked ? x.like_count - 1 : x.like_count + 1 }
            : x
        )
      )
    } catch {
      // ignore
    }
  }

  const [sendingId, setSendingId] = useState(null)
  const handleSendToMe = async (e, s) => {
    e.preventDefault()
    e.stopPropagation()
    if (!user) {
      openAuthDialog()
      return
    }
    if (!user?.phone || sendingId) return
    setSendingId(s.id)
    try {
      await authFetch(`${API_URL}/enviar-sticker`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          numero: user.phone,
          gifUrl: s.webm_url,
          audioUrl: s.audio_url || null,
          stickerName: 'Sticker',
          stickerAuthor: user.nickname
        })
      })
    } catch {
      // ignore
    } finally {
      setSendingId(null)
    }
  }

  return (
    <Layout>
      {!user && (
        <div className="mb-4 p-4 bg-amber-50 border border-amber-200 rounded-lg flex items-center justify-between gap-4">
          <p className="text-amber-800 text-sm">Faça login para curtir, enviar figurinhas e muito mais.</p>
          <button onClick={openAuthDialog} className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-sm font-medium rounded-lg whitespace-nowrap">
            Entrar
          </button>
        </div>
      )}
      <h1 className="text-xl font-bold text-gray-900 mb-4">Figurinhas recentes</h1>
      {loading ? (
        <p className="text-gray-500">Carregando...</p>
      ) : stickers.length === 0 ? (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12 text-center">
          <p className="text-gray-500 mb-4">Nenhuma figurinha ainda. Seja o primeiro a criar!</p>
          <Link to="/create" className="inline-block px-6 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium">
            Criar figurinha
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {stickers.map((s) => (
            <Link key={s.id} to={`/sticker/${s.id}`} className="block">
              <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
                <div className="aspect-square bg-black">
                  <StickerCardVideo webmUrl={resolveMediaUrl(s.webm_url)} />
                </div>
                <div className="flex items-center justify-between gap-2 px-2 py-1.5 border-t border-gray-100">
                  <button
                    onClick={(e) => handleSendToMe(e, s)}
                    disabled={sendingId === s.id || (user && !user?.phone)}
                    className="flex items-center gap-1 px-2 py-1 rounded text-gray-600 hover:bg-gray-100 disabled:opacity-50 text-xs"
                    title="Enviar para mim"
                  >
                    <IconSend className="w-4 h-4" />
                    {sendingId === s.id ? '...' : ''}
                  </button>
                  <button
                    onClick={(e) => handleLike(e, s)}
                    className="flex items-center gap-1 px-2 py-1 rounded text-gray-600 hover:bg-gray-100 text-xs"
                  >
                    {s.liked ? <IconHeartFilled className="w-4 h-4 text-red-400" /> : <IconHeart className="w-4 h-4" />}
                    <span>{s.like_count}</span>
                  </button>
                </div>
              </div>
              <p className="text-xs text-gray-600 mt-1 truncate">por {s.creator_nickname}</p>
            </Link>
          ))}
        </div>
      )}
    </Layout>
  )
}
