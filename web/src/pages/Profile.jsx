import { useState, useEffect, useRef } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Layout from '../components/Layout'
import { IconHeart, IconHeartFilled, IconSend } from '../components/Icons'
import clsx from 'clsx'

function PackPreviewVideo({ webmUrl, index }) {
  const videoRef = useRef(null)
  useEffect(() => {
    const v = videoRef.current
    if (!v) return
    const play = () => v.play().catch(() => {})
    if (v.readyState >= 2) play()
    else v.addEventListener('loadeddata', play)
    return () => v.removeEventListener('loadeddata', play)
  }, [webmUrl])
  return (
    <div
      className={clsx('absolute rounded-lg overflow-hidden border-2 border-white shadow-lg bg-black',
        index === 0 ? 'w-[100px] h-[100px] left-0 top-0 z-30' : index === 1 ? 'w-[80px] h-[80px] left-10 top-5 z-20' : 'w-[60px] h-[60px] left-20 top-8 z-10'
      )}
    >
      <video ref={videoRef} muted loop playsInline autoPlay src={webmUrl} className="w-full h-full object-contain" />
    </div>
  )
}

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

export default function Profile() {
  const { id } = useParams()
  const { user: authUser, authFetch, API_URL, resolveMediaUrl } = useAuth()
  const [profile, setProfile] = useState(null)
  const [stickers, setStickers] = useState([])
  const [packs, setPacks] = useState([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('stickers')
  const [following, setFollowing] = useState(false)
  const [togglingFollow, setTogglingFollow] = useState(false)

  const profileId = id || authUser?.id
  const isOwnProfile = !id || id === authUser?.id

  useEffect(() => {
    if (!profileId) return
    async function load() {
      try {
        const [userRes, stickersRes, packsRes] = await Promise.all([
          authFetch(`${API_URL}/users/${profileId}`),
          authFetch(`${API_URL}/users/${profileId}/stickers`),
          authFetch(`${API_URL}/users/${profileId}/packs`)
        ])
        if (userRes.ok) {
          const p = await userRes.json()
          setProfile(p)
          setFollowing(p.following ?? false)
        }
        if (stickersRes.ok) setStickers((await stickersRes.json()).stickers || [])
        if (packsRes.ok) setPacks((await packsRes.json()).packs || [])
      } catch {
        setProfile(null)
        setStickers([])
        setPacks([])
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [profileId, authFetch, API_URL])

  const handleLike = async (e, s) => {
    e.preventDefault()
    e.stopPropagation()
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
    if (!authUser?.phone || sendingId) return
    setSendingId(s.id)
    try {
      await authFetch(`${API_URL}/enviar-sticker`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          numero: authUser.phone,
          gifUrl: s.webm_url,
          audioUrl: s.audio_url || null,
          stickerName: 'Sticker',
          stickerAuthor: authUser.nickname
        })
      })
    } catch {
      // ignore
    } finally {
      setSendingId(null)
    }
  }

  const handleFollow = async () => {
    if (!profileId || isOwnProfile || togglingFollow) return
    setTogglingFollow(true)
    try {
      const method = following ? 'DELETE' : 'POST'
      await authFetch(`${API_URL}/users/${profileId}/follow`, { method })
      setFollowing(!following)
    } catch {
      // ignore
    } finally {
      setTogglingFollow(false)
    }
  }

  if (loading) return <Layout><p className="text-gray-500">Carregando...</p></Layout>
  if (!profile) return <Layout><p className="text-gray-500">Perfil não encontrado</p></Layout>

  return (
    <Layout>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{profile.nickname}</h1>
          <p className="text-gray-500 text-sm">@{profile.nickname}</p>
          <p className="text-sm text-gray-600 mt-1">{profile.follower_count ?? 0} seguidores</p>
          {isOwnProfile ? (
            <Link to="/create" className="mt-2 inline-block text-sm text-emerald-600 hover:underline">
              Criar figurinha
            </Link>
          ) : (
            <button
              onClick={handleFollow}
              disabled={togglingFollow}
              className={`mt-2 px-4 py-2 rounded-lg text-sm font-medium ${following ? 'bg-gray-200 text-gray-700 hover:bg-gray-300' : 'bg-emerald-600 hover:bg-emerald-700 text-white'} disabled:opacity-50`}
            >
              {following ? 'Seguindo' : 'Seguir'}
            </button>
          )}
        </div>
      </div>

      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setTab('stickers')}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${tab === 'stickers' ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
        >
          Figurinhas ({stickers.length})
        </button>
        <button
          onClick={() => setTab('packs')}
          className={`px-4 py-2 rounded-lg text-sm font-medium ${tab === 'packs' ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
        >
          Packs ({packs.length})
        </button>
      </div>

      {tab === 'stickers' && (
        stickers.length === 0 ? (
          <p className="text-gray-500">Nenhuma figurinha ainda</p>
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
                      disabled={sendingId === s.id || !authUser?.phone}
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
        )
      )}

      {tab === 'packs' && (
        packs.length === 0 ? (
          <p className="text-gray-500">Nenhum pack ainda</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {packs.map((p) => (
              <Link key={p.id} to={`/pack/${p.id}`} className="block group">
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 hover:border-emerald-300 transition-colors">
                  <div className="relative w-[120px] h-[120px] mx-auto mb-3">
                    {(p.preview_stickers || []).length > 0 ? (
                      (p.preview_stickers || []).slice(0, 3).map((s, i) => (
                        <PackPreviewVideo key={s.id} webmUrl={resolveMediaUrl(s.webm_url)} index={i} />
                      ))
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center bg-gray-100 rounded-lg border border-gray-200">
                        <span className="text-4xl text-gray-400">📦</span>
                      </div>
                    )}
                  </div>
                  <h3 className="font-semibold text-gray-900 group-hover:text-emerald-600 truncate">{p.name}</h3>
                  <p className="text-sm text-gray-500">{p.sticker_count || 0} figurinhas</p>
                </div>
              </Link>
            ))}
          </div>
        )
      )}
    </Layout>
  )
}
