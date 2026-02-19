import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import Layout from '../components/Layout'
import StickerCardVideo from '../components/StickerCardVideo'
import SendToFriendFallback from '../components/SendToFriendFallback'
import { IconHeart, IconHeartFilled, IconSend } from '../components/Icons'

const PAGE_SIZE = 24

export default function Home() {
  const { user, authFetch, API_URL, openAuthDialog, resolveMediaUrl, usage, refreshUsage } = useAuth()
  const { showToast } = useToast()
  const [stickers, setStickers] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [tab, setTab] = useState('recent')

  useEffect(() => {
    async function load() {
      setLoading(true)
      try {
        const sort = tab === 'hot' ? 'hot' : 'recent'
        const res = await authFetch(`${API_URL}/feed?limit=${PAGE_SIZE}&offset=0&sort=${sort}`)
        if (res.ok) {
          const data = await res.json()
          setStickers(data.stickers || [])
          setHasMore(data.hasMore ?? false)
        }
      } catch {
        setStickers([])
        setHasMore(false)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [authFetch, API_URL, tab])

  const loadMore = async () => {
    if (loadingMore || !hasMore) return
    setLoadingMore(true)
    try {
      const sort = tab === 'hot' ? 'hot' : 'recent'
      const res = await authFetch(`${API_URL}/feed?limit=${PAGE_SIZE}&offset=${stickers.length}&sort=${sort}`)
      if (res.ok) {
        const data = await res.json()
        setStickers((prev) => [...prev, ...(data.stickers || [])])
        setHasMore(data.hasMore ?? false)
      }
    } finally {
      setLoadingMore(false)
    }
  }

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
  const [sendError, setSendError] = useState(null)
  const [limitExceededSticker, setLimitExceededSticker] = useState(null)
  const handleSendToMe = async (e, s) => {
    e.preventDefault()
    e.stopPropagation()
    if (!user) {
      openAuthDialog()
      return
    }
    if (!user?.phone || sendingId) return
    setSendingId(s.id)
    setSendError(null)
    setLimitExceededSticker(null)
    try {
      const res = await authFetch(`${API_URL}/enviar-sticker`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          numero: user.phone,
          gifUrl: s.webm_url,
          ...(s.audio_url ? { audioUrl: s.audio_url } : {}),
          stickerName: 'Sticker',
          stickerAuthor: user.nickname
        })
      })
      if (res.ok) {
        setStickers((list) => list.map((x) => x.id === s.id ? { ...x, send_count: (x.send_count ?? 0) + 1 } : x))
        refreshUsage?.()
        showToast('success', 'Figurinha enviada!')
      }
      else {
        const data = await res.json().catch(() => ({}))
        if (res.status === 429 && data.code === 'DAILY_LIMIT_REACHED') {
          setLimitExceededSticker({
            gifUrl: s.webm_url,
            audioUrl: s.audio_url || null,
            stickerName: 'Sticker',
            stickerAuthor: user.nickname
          })
          setSendError(null)
        } else {
          setSendError(data.error || 'Erro ao enviar')
        }
      }
    } catch {
      setSendError('Erro ao enviar')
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
      {limitExceededSticker && (
        <div className="mb-4">
          <SendToFriendFallback
            stickerData={limitExceededSticker}
            onSuccess={() => {
              const gifUrl = limitExceededSticker?.gifUrl
              if (gifUrl) setStickers((list) => list.map((x) => x.webm_url === gifUrl ? { ...x, send_count: (x.send_count ?? 0) + 1 } : x))
              setLimitExceededSticker(null)
              refreshUsage?.()
            }}
            onClose={() => setLimitExceededSticker(null)}
            authFetch={authFetch}
            API_URL={API_URL}
            user={user}
          />
        </div>
      )}
      {sendError && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between gap-4">
          <p className="text-red-800 text-sm">{sendError}</p>
          <div className="flex gap-2">
            <Link to="/assinar" className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg">
              Assinar
            </Link>
            <button onClick={() => setSendError(null)} className="px-3 py-1.5 text-red-600 hover:bg-red-100 rounded-lg text-sm">
              Fechar
            </button>
          </div>
        </div>
      )}
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <Link
          to="/create"
          className="px-4 py-2 rounded-lg text-sm font-medium bg-emerald-600 hover:bg-emerald-700 text-white"
        >
          Criar figurinha
        </Link>
        <div className="flex rounded-lg bg-gray-100 p-1">
          <button
            onClick={() => setTab('recent')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${tab === 'recent' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
          >
            Novos
          </button>
          <button
            onClick={() => setTab('hot')}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${tab === 'hot' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
          >
            Hot
          </button>
        </div>
        {user && usage && usage.limit < 999999 && (
          <Link to="/assinar" className="text-sm text-gray-600 hover:text-gray-900">
            {usage.current}/{usage.limit} envios hoje
          </Link>
        )}
      </div>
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
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4">
            {stickers.map((s) => (
              <Link key={s.id} to={`/sticker/${s.id}`} className="block">
                <div className="bg-white shadow-sm border border-gray-200 overflow-hidden">
                  <div className="aspect-square bg-black">
                    <StickerCardVideo webmUrl={resolveMediaUrl(s.webm_url)} />
                  </div>
                  <div className="flex border-t border-gray-100">
                    <button
                      onClick={(e) => handleSendToMe(e, s)}
                      disabled={sendingId === s.id || (user && !user?.phone)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 text-gray-600 hover:bg-gray-100 disabled:opacity-50 text-sm"
                      title="Enviar para mim"
                    >
                      <IconSend className="w-5 h-5" />
                      {sendingId === s.id ? '...' : <span>{s.send_count ?? 0}</span>}
                    </button>
                    <button
                      onClick={(e) => handleLike(e, s)}
                      className="flex-1 flex items-center justify-center gap-1.5 py-2 text-gray-600 hover:bg-gray-100 text-sm"
                    >
                      {s.liked ? <IconHeartFilled className="w-5 h-5 text-red-400" /> : <IconHeart className="w-5 h-5" />}
                      <span>{s.like_count}</span>
                    </button>
                  </div>
                </div>
              </Link>
            ))}
          </div>
          {hasMore && (
            <div className="flex justify-center mt-6">
              <button
                onClick={loadMore}
                disabled={loadingMore}
                className="px-6 py-3 rounded-lg text-sm font-medium bg-gray-100 hover:bg-gray-200 text-gray-700 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loadingMore ? 'Carregando...' : 'Carregar mais'}
              </button>
            </div>
          )}
        </>
      )}
    </Layout>
  )
}
