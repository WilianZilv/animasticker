import { useState } from 'react'
import { IconSend } from './Icons'

export default function SendToFriendFallback({
  stickerData,
  onSuccess,
  onClose,
  authFetch,
  API_URL,
  user
}) {
  const [friendPhone, setFriendPhone] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!friendPhone.trim() || sending || !stickerData) return
    setSending(true)
    setError(null)
    try {
      const res = await authFetch(`${API_URL}/enviar-sticker-amigo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          friendNumero: friendPhone.trim(),
          gifUrl: stickerData.gifUrl,
          audioUrl: stickerData.audioUrl || null,
          stickerName: stickerData.stickerName || 'Sticker',
          stickerAuthor: stickerData.stickerAuthor || user?.nickname
        })
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        onSuccess?.(data)
      } else {
        setError(data.error || 'Erro ao enviar')
      }
    } catch {
      setError('Erro ao enviar')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg">
      <p className="text-emerald-800 text-sm font-medium mb-2">Sem créditos? Envie para um amigo e resete seus 5!</p>
      <p className="text-emerald-700 text-xs mb-3">Envie a figurinha para um contato e seus 5 créditos diários serão resetados. Seu amigo recebe a figurinha com uma mensagem explicando.</p>
      <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
        <input
          type="tel"
          value={friendPhone}
          onChange={(e) => setFriendPhone(e.target.value)}
          placeholder="Número do amigo (ex: 11999999999)"
          className="flex-1 px-3 py-2 border border-emerald-300 rounded-lg text-sm focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
        />
        <button
          type="submit"
          disabled={!friendPhone.trim() || sending}
          className="flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg"
        >
          <IconSend className="w-4 h-4" />
          {sending ? 'Enviando...' : 'Enviar para amigo'}
        </button>
      </form>
      {error && <p className="mt-2 text-red-600 text-xs">{error}</p>}
      <button onClick={onClose} className="mt-2 text-emerald-600 hover:text-emerald-800 text-xs">
        Fechar
      </button>
    </div>
  )
}
