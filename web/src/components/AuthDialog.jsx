import { useState } from 'react'
import { createPortal } from 'react-dom'
import AuthForm from './AuthForm'

export default function AuthDialog({ open, onClose, onSuccess }) {
  const [mode, setMode] = useState('login')

  if (!open) return null

  const handleSuccess = () => {
    onSuccess?.()
    onClose?.()
  }

  const content = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className="bg-white rounded-xl shadow-xl border border-gray-200 w-full max-w-md max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center px-4 pt-4 pb-0">
          <div />
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100"
            aria-label="Fechar"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <AuthForm
          mode={mode}
          compact
          onSuccess={handleSuccess}
          onSwitchMode={setMode}
        />
      </div>
    </div>
  )

  return createPortal(content, document.body)
}
