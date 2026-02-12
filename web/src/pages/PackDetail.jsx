import { useState, useEffect, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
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

export default function PackDetail() {
  const { id } = useParams()
  const { user, authFetch, API_URL, openAuthDialog, resolveMediaUrl } = useAuth()
  const [pack, setPack] = useState(null)
  const [loading, setLoading] = useState(true)
  const [sendingId, setSendingId] = useState(null)

  useEffect(() => {
    if (!id) return
    authFetch(`${API_URL}/packs/${id}`)
      .then((res) => res.ok ? res.json() : null)
      .then(setPack)
      .catch(() => setPack(null))
      .finally(() => setLoading(false))
  }, [id, authFetch, API_URL])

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
      setPack((p) => ({
        ...p,
        stickers: p.stickers.map((x) =>
          x.id === s.id
            ? { ...x, liked: !x.liked, like_count: x.liked ? x.like_count - 1 : x.like_count + 1 }
            : x
        )
      }))
    } catch {
      // ignore
    }
  }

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

  if (loading) return <Layout><p className="text-gray-500">Carregando...</p></Layout>
  if (!pack) return <Layout><p className="text-gray-500">Pack não encontrado</p></Layout>

  return (
    <Layout>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">{pack.name}</h1>
        <Link to={`/profile/${pack.user_id}`} className="text-sm text-gray-600 hover:text-emerald-600">
          por {pack.creator_nickname}
        </Link>
        <p className="text-sm text-gray-500 mt-1">{pack.stickers?.length ?? 0} figurinhas</p>
      </div>

      {pack.stickers?.length === 0 ? (
        <p className="text-gray-500">Nenhuma figurinha neste pack</p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {pack.stickers.map((s) => (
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
                    <span>{s.like_count ?? 0}</span>
                  </button>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </Layout>
  )
}
