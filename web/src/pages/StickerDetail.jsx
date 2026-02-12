import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Layout from '../components/Layout'
import { IconHeart, IconHeartFilled, IconSend } from '../components/Icons'

export default function StickerDetail() {
  const { id } = useParams()
  const { user, authFetch, API_URL, openAuthDialog, resolveMediaUrl } = useAuth()
  const [sticker, setSticker] = useState(null)
  const [comments, setComments] = useState([])
  const [commentText, setCommentText] = useState('')
  const [loading, setLoading] = useState(true)
  const [submittingComment, setSubmittingComment] = useState(false)
  const [togglingLike, setTogglingLike] = useState(false)
  const [sending, setSending] = useState(false)
  const [sendSuccess, setSendSuccess] = useState(false)
  const [packs, setPacks] = useState([])
  const [movePackId, setMovePackId] = useState('')
  const [newPackName, setNewPackName] = useState('')
  const [creatingPack, setCreatingPack] = useState(false)
  const [moving, setMoving] = useState(false)

  useEffect(() => {
    if (!id) return
    async function load() {
      try {
        const [stickerRes, commentsRes] = await Promise.all([
          authFetch(`${API_URL}/stickers/${id}`),
          authFetch(`${API_URL}/stickers/${id}/comments`)
        ])
        if (stickerRes.ok) setSticker(await stickerRes.json())
        if (commentsRes.ok) {
          const data = await commentsRes.json()
          setComments(data.comments || [])
        }
      } catch {
        setSticker(null)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [id, authFetch, API_URL])

  const isOwnSticker = user && sticker && sticker.creator_id === user.id

  useEffect(() => {
    if (isOwnSticker) {
      authFetch(`${API_URL}/packs`)
        .then((res) => res.ok ? res.json() : { packs: [] })
        .then((data) => setPacks(data.packs || []))
        .catch(() => setPacks([]))
    }
  }, [isOwnSticker, authFetch, API_URL])

  const handleLike = async () => {
    if (!sticker || togglingLike) return
    if (!user) {
      openAuthDialog()
      return
    }
    setTogglingLike(true)
    try {
      if (sticker.liked) {
        await authFetch(`${API_URL}/stickers/${id}/like`, { method: 'DELETE' })
        setSticker((s) => ({ ...s, liked: false, like_count: Math.max(0, s.like_count - 1) }))
      } else {
        await authFetch(`${API_URL}/stickers/${id}/like`, { method: 'POST' })
        setSticker((s) => ({ ...s, liked: true, like_count: s.like_count + 1 }))
      }
    } catch {
      // ignore
    } finally {
      setTogglingLike(false)
    }
  }

  const handleSendToMe = async () => {
    if (!user) {
      openAuthDialog()
      return
    }
    if (!user?.phone || !sticker?.webm_url || sending) return
    setSending(true)
    setSendSuccess(false)
    try {
      const res = await authFetch(`${API_URL}/enviar-sticker`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          numero: user.phone,
          gifUrl: sticker.webm_url,
          audioUrl: sticker.audio_url || null,
          stickerName: 'Sticker',
          stickerAuthor: user.nickname
        })
      })
      if (res.ok) setSendSuccess(true)
    } catch {
      // ignore
    } finally {
      setSending(false)
    }
  }

  const handleMoveToPack = async () => {
    if (!id || moving) return
    let packId = creatingPack && newPackName.trim() ? null : (movePackId || '').trim()
    if (creatingPack && newPackName.trim()) {
      setMoving(true)
      try {
        const createRes = await authFetch(`${API_URL}/packs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: newPackName.trim() })
        })
        if (!createRes.ok) throw new Error('Erro ao criar pack')
        const packData = await createRes.json()
        packId = packData.id
      } catch {
        setMoving(false)
        return
      }
    }
    if (!packId) return
    setMoving(true)
    try {
      await authFetch(`${API_URL}/stickers/${id}/pack`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ packId })
      })
      setMovePackId('')
      setNewPackName('')
      setCreatingPack(false)
    } catch {
      // ignore
    } finally {
      setMoving(false)
    }
  }

  const handleComment = async (e) => {
    e.preventDefault()
    if (!user) {
      openAuthDialog()
      return
    }
    if (!commentText.trim() || submittingComment) return
    setSubmittingComment(true)
    try {
      const res = await authFetch(`${API_URL}/stickers/${id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: commentText.trim() })
      })
      if (res.ok) {
        const comment = await res.json()
        setComments((c) => [...c, comment])
        setCommentText('')
      }
    } catch {
      // ignore
    } finally {
      setSubmittingComment(false)
    }
  }

  if (loading) return <Layout><p className="text-gray-500">Carregando...</p></Layout>
  if (!sticker) return <Layout><p className="text-gray-500">Figurinha não encontrada</p></Layout>

  return (
    <Layout>
      <div className="max-w-2xl mx-auto">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
          <div className="bg-black flex items-center justify-center" style={{ maxHeight: 512 }}>
            <video src={resolveMediaUrl(sticker.webm_url)} className="w-full max-h-[512px] object-contain" muted loop playsInline autoPlay />
          </div>
          <div className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link to={`/profile/${sticker.creator_id}`} className="text-sm font-medium text-gray-900 hover:text-emerald-600">
                  por {sticker.creator_nickname}
                </Link>
                <button
                  onClick={handleLike}
                  disabled={togglingLike}
                  className="flex items-center gap-1.5 px-2 py-1 rounded-lg text-sm font-medium hover:bg-gray-100 disabled:opacity-50"
                >
                  {sticker.liked ? <IconHeartFilled className="w-5 h-5 text-red-500" /> : <IconHeart className="w-5 h-5 text-gray-500" />}
                  <span>{sticker.like_count}</span>
                </button>
              </div>
              <button
                onClick={handleSendToMe}
                disabled={sending || (user && !user?.phone)}
                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg"
              >
                <IconSend className="w-4 h-4" />
                {sending ? 'Enviando...' : sendSuccess ? 'Enviado!' : 'Enviar para mim'}
              </button>
            </div>
          </div>
        </div>

        {isOwnSticker && (
          <div className="mt-4 bg-white rounded-lg shadow-sm border border-gray-200 p-4">
            <h3 className="text-sm font-semibold text-gray-800 mb-3">Mover para pack</h3>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={creatingPack ? '__new__' : (movePackId || '')}
                onChange={(e) => {
                  const v = e.target.value
                  setCreatingPack(v === '__new__')
                  setMovePackId(v === '__new__' ? '' : v)
                }}
                disabled={moving}
                className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white min-w-[140px]"
              >
                <option value="">Selecione...</option>
                {packs.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
                <option value="__new__">Criar novo pack</option>
              </select>
              {creatingPack && (
                <input
                  type="text"
                  value={newPackName}
                  onChange={(e) => setNewPackName(e.target.value)}
                  placeholder="Nome do pack"
                  disabled={moving}
                  className="px-3 py-2 border border-gray-200 rounded-lg text-sm min-w-[120px]"
                />
              )}
              <button
                onClick={handleMoveToPack}
                disabled={moving || (creatingPack ? !newPackName.trim() : !movePackId)}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg"
              >
                {moving ? 'Movendo...' : 'Mover'}
              </button>
            </div>
          </div>
        )}

        <div className="mt-4 bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <h3 className="text-sm font-semibold text-gray-800 mb-3">Comentários ({comments.length})</h3>
          <form onSubmit={handleComment} className="flex gap-2 mb-4">
            <input
              type="text"
              value={user ? commentText : ''}
              onChange={(e) => user && setCommentText(e.target.value)}
              placeholder={user ? "Adicione um comentário..." : "Faça login para comentar"}
              disabled={submittingComment}
              readOnly={!user}
              onClick={() => !user && openAuthDialog()}
              maxLength={500}
              className={`flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 outline-none ${!user ? 'cursor-pointer' : ''}`}
            />
            <button
              type="submit"
              disabled={submittingComment || !commentText.trim()}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg"
            >
              Enviar
            </button>
          </form>
          <div className="space-y-3">
            {comments.length === 0 ? (
              <p className="text-gray-500 text-sm">Nenhum comentário ainda. Seja o primeiro!</p>
            ) : (
              comments.map((c) => (
                <div key={c.id} className="text-sm">
                  <Link to={`/profile/${c.user_id}`} className="font-medium text-gray-900 hover:text-emerald-600">{c.nickname}</Link>
                  <span className="text-gray-600 ml-2">{c.text}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </Layout>
  )
}
