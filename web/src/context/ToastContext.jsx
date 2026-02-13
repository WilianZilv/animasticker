import { createContext, useContext, useState, useCallback, useEffect } from 'react'
import { IconCheck, IconClose } from '../components/Icons'

const ToastContext = createContext(null)

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null)

  const showToast = useCallback((type, message) => {
    setToast({ type, message })
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4500)
    return () => clearTimeout(t)
  }, [toast])

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && (
        <div className="fixed top-4 right-4 z-[100] animate-slide-in">
          <div className={`rounded-lg shadow-lg p-4 min-w-[250px] max-w-md border flex items-center gap-3 ${
            toast.type === 'success' ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200'
          }`}>
            <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 text-white ${
              toast.type === 'success' ? 'bg-emerald-500' : 'bg-red-500'
            }`}>
              {toast.type === 'success' ? <IconCheck className="w-6 h-6" /> : <IconClose className="w-6 h-6" />}
            </div>
            <p className={`flex-1 font-medium text-sm ${
              toast.type === 'success' ? 'text-emerald-800' : 'text-red-800'
            }`}>
              {toast.message}
            </p>
            <button
              onClick={() => setToast(null)}
              className="text-gray-400 hover:text-gray-600 p-1 flex-shrink-0"
              aria-label="Fechar"
            >
              <IconClose className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}
