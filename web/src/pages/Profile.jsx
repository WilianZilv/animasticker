import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useParams, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Layout from '../components/Layout'
import SendToFriendFallback from '../components/SendToFriendFallback'
import { IconHeart, IconHeartFilled, IconSend, IconLock, IconGlobe, IconTrash, IconCheck, IconClose, IconSettings } from '../components/Icons'
import StickerCardVideo from '../components/StickerCardVideo'
import clsx from 'clsx'

function PackPreviewVideo({ webmUrl, index }) {
  const videoRef = useRef(null)
  useEffect(() => {
    const v = videoRef.current
    if (!v || !webmUrl) return

    const tryPlay = () => {
      v.muted = true
      v.play().catch(() => {})
      setTimeout(() => v.play().catch(() => {}), 100)
    }

    const play = () => tryPlay()

    if (v.readyState >= 2) play()
    else {
      v.addEventListener('loadeddata', play)
      v.addEventListener('canplay', play)
    }

    return () => {
      v.removeEventListener('loadeddata', play)
      v.removeEventListener('canplay', play)
    }
  }, [webmUrl])

  return (
    <div
      className={clsx('absolute rounded-lg overflow-hidden border-2 border-white shadow-lg bg-black',
        index === 0 ? 'w-[100px] h-[100px] left-0 top-0 z-30' : index === 1 ? 'w-[80px] h-[80px] left-10 top-5 z-20' : 'w-[60px] h-[60px] left-20 top-8 z-10'
      )}
    >
      <video ref={videoRef} muted loop playsInline autoPlay preload="auto" className="w-full h-full object-contain" onLoadedData={(e) => e.target?.play().catch(() => {})} onCanPlay={(e) => e.target?.play().catch(() => {})}>
        <source src={webmUrl} type="video/webm" />
      </video>
    </div>
  )
}

export default function Profile() {
  const { id } = useParams()
  const { user: authUser, authFetch, API_URL, resolveMediaUrl, refreshUsage, logout } = useAuth()
  const [profile, setProfile] = useState(null)
  const [stickers, setStickers] = useState([])
  const [packs, setPacks] = useState([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('stickers')
  const [following, setFollowing] = useState(false)
  const [togglingFollow, setTogglingFollow] = useState(false)
  const [toast, setToast] = useState(null)
  const [settingsSticker, setSettingsSticker] = useState(null)
  const [creatingPack, setCreatingPack] = useState(false)
  const [newPackName, setNewPackName] = useState('')
  const [creatingPackLoading, setCreatingPackLoading] = useState(false)

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4000)
    return () => clearTimeout(t)
  }, [toast])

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
  const [sendError, setSendError] = useState(null)
  const [limitExceededSticker, setLimitExceededSticker] = useState(null)
  const handleSendToMe = async (e, s) => {
    e.preventDefault()
    e.stopPropagation()
    if (!authUser?.phone || sendingId) return
    setSendingId(s.id)
    setSendError(null)
    setLimitExceededSticker(null)
    try {
      const res = await authFetch(`${API_URL}/enviar-sticker`, {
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
      if (res.ok) refreshUsage?.()
      else {
        const data = await res.json().catch(() => ({}))
        if (res.status === 429 && data.code === 'DAILY_LIMIT_REACHED') {
          setLimitExceededSticker({
            gifUrl: s.webm_url,
            audioUrl: s.audio_url || null,
            stickerName: 'Sticker',
            stickerAuthor: authUser.nickname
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

  const [updatingId, setUpdatingId] = useState(null)
  const handlePackChange = async (e, s) => {
    e.preventDefault()
    e.stopPropagation()
    const val = e.target.value
    if (val === '__new__') {
      setCreatingPack(true)
      setNewPackName('')
      return
    }
    const packId = val || null
    setUpdatingId(s.id)
    try {
      const res = await authFetch(`${API_URL}/stickers/${s.id}/pack`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packId: packId || '' })
      })
      if (res.ok) setStickers((list) => list.map((x) => (x.id === s.id ? { ...x, pack_id: packId || null } : x)))
    } catch {
      // ignore
    } finally {
      setUpdatingId(null)
    }
  }

  const handleCreatePack = async (s) => {
    if (!newPackName.trim()) return
    setCreatingPackLoading(true)
    try {
      const createRes = await authFetch(`${API_URL}/packs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newPackName.trim() })
      })
      if (!createRes.ok) throw new Error('Erro ao criar pack')
      const packData = await createRes.json()
      setPacks((prev) => [{ ...packData, sticker_count: 0 }, ...prev])
      const packRes = await authFetch(`${API_URL}/stickers/${s.id}/pack`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packId: packData.id })
      })
      if (packRes.ok) {
        setStickers((list) => list.map((x) => (x.id === s.id ? { ...x, pack_id: packData.id } : x)))
        setCreatingPack(false)
        setNewPackName('')
        setToast({ type: 'success', message: `Pack "${packData.name}" criado e figurinha adicionada` })
      }
    } catch (err) {
      setToast({ type: 'error', message: err.message || 'Erro ao criar pack' })
    } finally {
      setCreatingPackLoading(false)
    }
  }

  const handleVisibilityToggle = async (e, s) => {
    e.preventDefault()
    e.stopPropagation()
    const next = !s.is_public
    setUpdatingId(s.id)
    try {
      const res = await authFetch(`${API_URL}/stickers/${s.id}/visibility`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPublic: next })
      })
          if (res.ok) {
            setStickers((list) => list.map((x) => (x.id === s.id ? { ...x, is_public: next } : x)))
            setToast({ type: 'success', message: next ? 'Agora é público' : 'Agora é privado' })
          }
    } catch {
      // ignore
    } finally {
      setUpdatingId(null)
    }
  }

  const handleDelete = async (e, s) => {
    e.preventDefault()
    e.stopPropagation()
    if (!confirm('Deletar esta figurinha? Esta ação não pode ser desfeita.')) return
    setUpdatingId(s.id)
    try {
      const res = await authFetch(`${API_URL}/stickers/${s.id}`, { method: 'DELETE' })
      if (res.ok) {
        setStickers((list) => list.filter((x) => x.id !== s.id))
        setToast({ type: 'success', message: 'Figurinha excluída' })
        setSettingsSticker(null)
      }
    } catch {
      // ignore
    } finally {
      setUpdatingId(null)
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
      {toast && (
        <div className="fixed top-4 right-4 z-50">
          <div className={`rounded-lg shadow-lg p-4 min-w-[250px] border ${toast.type === 'success' ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200'}`}>
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center text-white ${toast.type === 'success' ? 'bg-emerald-500' : 'bg-red-500'}`}>
                {toast.type === 'success' ? <IconCheck className="w-6 h-6" /> : <IconClose className="w-6 h-6" />}
              </div>
              <p className={`flex-1 font-medium text-sm ${toast.type === 'success' ? 'text-emerald-800' : 'text-red-800'}`}>{toast.message}</p>
              <button onClick={() => setToast(null)} className="text-gray-400 hover:text-gray-600 p-1"><IconClose className="w-5 h-5" /></button>
            </div>
          </div>
        </div>
      )}
      {limitExceededSticker && (
        <div className="mb-4">
          <SendToFriendFallback
            stickerData={limitExceededSticker}
            onSuccess={() => { setLimitExceededSticker(null); refreshUsage?.() }}
            onClose={() => setLimitExceededSticker(null)}
            authFetch={authFetch}
            API_URL={API_URL}
            user={authUser}
          />
        </div>
      )}
      {sendError && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between gap-4">
          <p className="text-red-800 text-sm">{sendError}</p>
          <div className="flex gap-2">
            <Link to="/assinar" className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg">Assinar</Link>
            <button onClick={() => setSendError(null)} className="px-3 py-1.5 text-red-600 hover:bg-red-100 rounded-lg text-sm">Fechar</button>
          </div>
        </div>
      )}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{profile.nickname}</h1>
          <p className="text-gray-500 text-sm">@{profile.nickname}</p>
          <p className="text-sm text-gray-600 mt-1">{profile.follower_count ?? 0} seguidores</p>
          {isOwnProfile ? (
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <Link to="/assinar" className="text-sm text-emerald-600 hover:underline">
                Assinatura
              </Link>
              <button
                onClick={logout}
                className="text-sm text-gray-500 hover:text-gray-700"
              >
                Sair
              </button>
            </div>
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

      <div className="flex gap-2 mb-4 flex-wrap">
        {isOwnProfile && (
          <Link
            to="/create"
            className="px-4 py-2 rounded-lg text-sm font-medium bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            Criar figurinha
          </Link>
        )}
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
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-4">
            {stickers.map((s) => (
              <div key={s.id} className="block">
                <div className="bg-white shadow-sm border border-gray-200 overflow-hidden relative">
                  {isOwnProfile && (
                    <button
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setSettingsSticker(s); setCreatingPack(false); setNewPackName('') }}
                      className="absolute top-2 right-2 z-10 p-1.5 rounded-lg bg-black/50 hover:bg-black/70 text-white"
                      title="Configurações"
                    >
                      <IconSettings className="w-4 h-4" />
                    </button>
                  )}
                  <Link to={`/sticker/${s.id}`} className="block">
                    <div className="aspect-square bg-black">
                      <StickerCardVideo webmUrl={resolveMediaUrl(s.webm_url)} />
                    </div>
                    <div className="flex border-t border-gray-100">
                      <button
                        onClick={(e) => handleSendToMe(e, s)}
                        disabled={sendingId === s.id || !authUser?.phone}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 text-gray-600 hover:bg-gray-100 disabled:opacity-50 text-sm"
                        title="Enviar para mim"
                      >
                        <IconSend className="w-5 h-5" />
                        {sendingId === s.id ? '...' : ''}
                      </button>
                      <button
                        onClick={(e) => handleLike(e, s)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 text-gray-600 hover:bg-gray-100 text-sm"
                      >
                        {s.liked ? <IconHeartFilled className="w-5 h-5 text-red-400" /> : <IconHeart className="w-5 h-5" />}
                        <span>{s.like_count ?? 0}</span>
                      </button>
                    </div>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {settingsSticker && (() => {
        const s = stickers.find((x) => x.id === settingsSticker.id) || settingsSticker
        return createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
            onClick={(e) => e.target === e.currentTarget && (setSettingsSticker(null), setCreatingPack(false), setNewPackName(''))}
          >
            <div
              className="bg-white rounded-xl shadow-xl border border-gray-200 w-full max-w-sm"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex justify-between items-center px-4 pt-4 pb-2">
                <h3 className="text-lg font-semibold text-gray-900">Configurações da figurinha</h3>
                <button
                  onClick={() => (setSettingsSticker(null), setCreatingPack(false), setNewPackName(''))}
                  className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100"
                  aria-label="Fechar"
                >
                  <IconClose className="w-5 h-5" />
                </button>
              </div>
              <div className="px-4 pb-4 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Pack</label>
                  <select
                    value={creatingPack ? '__new__' : (s.pack_id ?? '')}
                    onChange={(e) => handlePackChange(e, s)}
                    disabled={updatingId === s.id}
                    className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg bg-white text-gray-700 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                  >
                    <option value="">Nenhum pack</option>
                    {packs.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                    <option value="__new__">Criar novo pack</option>
                  </select>
                  {creatingPack && (
                    <div className="mt-2 flex gap-2">
                      <input
                        type="text"
                        value={newPackName}
                        onChange={(e) => setNewPackName(e.target.value)}
                        placeholder="Nome do pack"
                        className="flex-1 px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500"
                      />
                      <button
                        onClick={() => handleCreatePack(s)}
                        disabled={creatingPackLoading || !newPackName.trim()}
                        className="px-4 py-2 text-sm font-medium bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg"
                      >
                        {creatingPackLoading ? '...' : 'Criar'}
                      </button>
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Privacidade</label>
                  <button
                    onClick={(e) => handleVisibilityToggle(e, s)}
                    disabled={updatingId === s.id}
                    className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium disabled:opacity-50 ${s.is_public ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200' : 'bg-amber-100 text-amber-700 hover:bg-amber-200'}`}
                  >
                    {s.is_public ? <IconGlobe className="w-5 h-5" /> : <IconLock className="w-5 h-5" />}
                    {s.is_public ? 'Público' : 'Privado'}
                  </button>
                </div>
              <div className="pt-2 border-t border-gray-200">
                <button
                  onClick={(e) => handleDelete(e, s)}
                  disabled={updatingId === s.id}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-red-600 bg-red-50 hover:bg-red-100 disabled:opacity-50"
                >
                  <IconTrash className="w-5 h-5" />
                  Excluir figurinha
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
        )
      })()}

      {tab === 'packs' && (
        packs.length === 0 ? (
          <p className="text-gray-500">Nenhum pack ainda</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {packs.map((p) => (
              <Link key={p.id} to={`/pack/${p.id}`} className="block group">
                <div className="bg-white shadow-sm border border-gray-200 p-4 hover:border-emerald-300 transition-colors">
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
