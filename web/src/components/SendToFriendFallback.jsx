import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { useToast } from '../context/ToastContext'
import { IconSend } from './Icons'

export default function SendToFriendFallback({
  stickerData,
  onSuccess,
  onClose,
  authFetch,
  API_URL,
  user
}) {
  const { showToast } = useToast()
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
          ...(stickerData.audioUrl ? { audioUrl: stickerData.audioUrl } : {}),
          stickerName: stickerData.stickerName || 'Sticker',
          stickerAuthor: stickerData.stickerAuthor || user?.nickname
        })
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) {
        showToast('success', 'Figurinha enviada! 5 créditos liberados.')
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

  const content = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="bg-white rounded-xl shadow-xl border border-gray-200 w-full max-w-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center px-6 pt-6">
          <h2 className="text-lg font-semibold text-gray-900">Sem créditos</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100"
            aria-label="Fechar"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="px-6 pb-6 pt-2 space-y-4">
          <Link
            to="/assinar"
            onClick={onClose}
            className="block p-4 border border-gray-200 rounded-lg hover:bg-gray-50 hover:border-gray-300 transition-colors"
          >
            <div className="flex justify-between items-center">
              <div>
                <h3 className="font-semibold text-gray-900">Plano Básico</h3>
                <p className="text-sm text-gray-600">50 envios por dia · R$ 4,90/mês</p>
              </div>
              <span className="text-emerald-600 font-medium">Assinar →</span>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-gray-200" />
            <span className="text-sm text-gray-500">ou</span>
            <div className="flex-1 h-px bg-gray-200" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <label htmlFor="friend-phone" className="block text-sm font-medium text-gray-700">
              Enviar para um contato e liberar 5 envios
            </label>
            <div className="flex gap-2">
              <input
                id="friend-phone"
                type="tel"
                value={friendPhone}
                onChange={(e) => setFriendPhone(e.target.value)}
                placeholder="11999999999"
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
              />
              <button
                type="submit"
                disabled={!friendPhone.trim() || sending}
                className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-medium rounded-lg"
              >
                <IconSend className="w-4 h-4" />
                {sending ? '...' : 'Enviar'}
              </button>
            </div>
            {error && <p className="text-red-600 text-sm">{error}</p>}
          </form>
        </div>
      </div>
    </div>
  )

  return createPortal(content, document.body)
}
