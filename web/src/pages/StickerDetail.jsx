import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import Layout from '../components/Layout'
import SendToFriendFallback from '../components/SendToFriendFallback'
import { IconHeart, IconHeartFilled, IconSend, IconAudio } from '../components/Icons'

export default function StickerDetail() {
  const { id } = useParams()
  const { user, authFetch, API_URL, openAuthDialog, resolveMediaUrl, refreshUsage } = useAuth()
  const { showToast } = useToast()
  const [sticker, setSticker] = useState(null)
  const [comments, setComments] = useState([])
  const [commentText, setCommentText] = useState('')
  const [loading, setLoading] = useState(true)
  const [submittingComment, setSubmittingComment] = useState(false)
  const [togglingLike, setTogglingLike] = useState(false)
  const [sending, setSending] = useState(false)
  const [sendSuccess, setSendSuccess] = useState(false)
  const [sendError, setSendError] = useState(null)
  const [limitExceededSticker, setLimitExceededSticker] = useState(null)
  const [userWantsAudio, setUserWantsAudio] = useState(() => {
    if (typeof window === 'undefined') return true
    const mobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768
    return !mobile
  })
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
    setSendError(null)
    setLimitExceededSticker(null)
    try {
      const res = await authFetch(`${API_URL}/enviar-sticker`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          numero: user.phone,
          gifUrl: sticker.webm_url,
          ...(sticker.audio_url ? { audioUrl: sticker.audio_url } : {}),
          stickerName: 'Sticker',
          stickerAuthor: user.nickname
        })
      })
      if (res.ok) {
        setSendSuccess(true)
        setSticker((prev) => ({ ...prev, send_count: (prev.send_count ?? 0) + 1 }))
        refreshUsage?.()
        showToast('success', 'Figurinha enviada!')
      } else {
        const data = await res.json().catch(() => ({}))
        if (res.status === 429 && data.code === 'DAILY_LIMIT_REACHED') {
          setLimitExceededSticker({
            gifUrl: sticker.webm_url,
            audioUrl: sticker.audio_url || null,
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
      setSending(false)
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
        showToast('success', 'Comentário enviado')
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
          <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
            <span className="text-sm font-medium text-gray-500">Preview</span>
            <button
              type="button"
              onClick={() => setUserWantsAudio((v) => !v)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${userWantsAudio ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
              title={userWantsAudio ? 'Desativar áudio' : 'Ativar áudio'}
            >
              <IconAudio className="w-4 h-4" />
              {userWantsAudio ? 'Áudio on' : 'Áudio off'}
            </button>
          </div>
          <div className="bg-black flex items-center justify-center" style={{ maxHeight: 512 }}>
            <video src={resolveMediaUrl(sticker.webm_url)} className="w-full max-h-[512px] object-contain" loop playsInline autoPlay muted={!userWantsAudio} />
          </div>
          <div className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Link to={`/profile/${sticker.creator_id}`} className="text-sm font-medium text-gray-900 hover:text-emerald-600">
                  por {sticker.creator_nickname}
                </Link>
                {sticker.pack && (
                  <span className="text-sm text-gray-500">
                    · em{' '}
                    <Link to={`/pack/${sticker.pack.id}`} className="text-emerald-600 hover:text-emerald-700 hover:underline">
                      {sticker.pack.name}
                    </Link>
                  </span>
                )}
                <button
                  onClick={handleLike}
                  disabled={togglingLike}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-base font-medium hover:bg-gray-100 disabled:opacity-50"
                >
                  {sticker.liked ? <IconHeartFilled className="w-6 h-6 text-red-500" /> : <IconHeart className="w-6 h-6 text-gray-500" />}
                  <span>{sticker.like_count}</span>
                </button>
                <div className="flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-gray-500" title="Vezes enviada">
                  <IconSend className="w-5 h-5 text-gray-400" />
                  <span>{sticker.send_count ?? 0}</span>
                  <span className="text-gray-400">envios</span>
                </div>
              </div>
              <button
                onClick={handleSendToMe}
                disabled={sending || (user && !user?.phone)}
                className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white text-base font-medium rounded-lg"
              >
                <IconSend className="w-5 h-5" />
                {sending ? 'Enviando...' : sendSuccess ? 'Enviado!' : 'Enviar para mim'}
              </button>
            </div>
            {limitExceededSticker && (
              <div className="mt-3">
                <SendToFriendFallback
                  stickerData={limitExceededSticker}
                  onSuccess={() => {
                setSticker((s) => ({ ...s, send_count: (s.send_count ?? 0) + 1 }))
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
              <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between gap-3">
                <p className="text-red-800 text-sm">{sendError}</p>
                <div className="flex gap-2">
                  <Link to="/assinar" className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg">Assinar</Link>
                  <button onClick={() => setSendError(null)} className="px-3 py-1.5 text-red-600 hover:bg-red-100 rounded-lg text-sm">Fechar</button>
                </div>
              </div>
            )}
          </div>
        </div>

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
