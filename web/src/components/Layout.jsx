import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { IconBell, IconHome, IconMenu, IconPlus } from './Icons'

export default function Layout({ children }) {
  const { user, authFetch, API_URL, openAuthDialog, usage } = useAuth()
  const [notifications, setNotifications] = useState([])
  const [showNotifications, setShowNotifications] = useState(false)
  const [showMobileMenu, setShowMobileMenu] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!user) return
    authFetch(`${API_URL}/notifications`)
      .then((res) => res.ok ? res.json() : { notifications: [] })
      .then((data) => setNotifications(data.notifications || []))
      .catch(() => setNotifications([]))
  }, [user, authFetch, API_URL])

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setShowNotifications(false)
      if (!e.target.closest('[data-mobile-menu]') && !e.target.closest('[data-mobile-menu-btn]')) setShowMobileMenu(false)
    }
    document.addEventListener('click', handleClickOutside)
    return () => document.removeEventListener('click', handleClickOutside)
  }, [])

  const unreadCount = notifications.filter((n) => !n.read).length

  const formatNotification = (n) => {
    if (n.type === 'like') return `${n.from_nickname || 'Alguém'} curtiu sua figurinha`
    if (n.type === 'comment') return `${n.from_nickname || 'Alguém'} comentou sua figurinha`
    if (n.type === 'follow') return `${n.from_nickname || 'Alguém'} começou a te seguir`
    return n.type
  }

  return (
    <div className="min-h-screen bg-slate-100">
      <div className="sticky top-0 z-40 bg-white border-b border-gray-200 sm:block hidden">
        <div className="max-w-6xl mx-auto px-4 h-12 flex items-center gap-4">
          <div className="flex items-center justify-between gap-4 min-w-0 flex-1">
            <Link to="/" className="flex items-center gap-3 min-w-0">
              <img src="/logo.png" alt="" className="w-8 h-8 rounded object-contain flex-shrink-0" />
              <span className="text-sm font-semibold text-gray-900 truncate">AnimaSticker</span>
            </Link>
            <div className="flex items-center gap-3 min-w-0">
              {user && usage && (
                <Link
                  to="/assinar"
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-sm font-medium text-gray-700"
                  title="Créditos de envio hoje"
                >
                  {usage.limit >= 999999 ? (
                    <span>∞ envios</span>
                  ) : (
                    <span>{usage.current}/{usage.limit} envios</span>
                  )}
                </Link>
              )}
              {user && (
                <div className="relative" ref={ref}>
                  <button
                    onClick={() => setShowNotifications(!showNotifications)}
                    className="relative p-2 text-gray-600 hover:text-gray-900 rounded-lg hover:bg-gray-100"
                  >
                    <IconBell className="w-5 h-5" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-red-500 text-white text-xs rounded-full flex items-center justify-center">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>
                  {showNotifications && (
                    <div className="absolute right-0 top-full mt-1 w-80 max-h-80 overflow-y-auto bg-white rounded-lg shadow-lg border border-gray-200 py-2">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-3 text-gray-500 text-sm">Nenhuma notificação</p>
                      ) : (
                        notifications.map((n) => (
                          <Link
                            key={n.id}
                            to={n.ref_id ? `/sticker/${n.ref_id}` : `/profile/${n.from_user_id}`}
                            onClick={() => setShowNotifications(false)}
                            className={`block px-4 py-2 hover:bg-gray-50 text-sm ${!n.read ? 'bg-emerald-50' : ''}`}
                          >
                            {formatNotification(n)}
                          </Link>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}
              {user ? (
                <Link to="/profile" className="text-xs text-gray-700 truncate max-w-[180px] hover:text-gray-900 font-medium" title={user?.nickname}>
                  {user?.nickname}
                </Link>
              ) : (
                <button
                  onClick={openAuthDialog}
                  className="text-sm font-medium text-emerald-600 hover:text-emerald-700 flex-shrink-0"
                >
                  Entrar
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="max-w-6xl mx-auto px-4 md:px-6 py-4 md:py-6 pb-20 sm:pb-6">
        {children}
      </div>
      <div className="sm:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-gray-200 pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center h-14 px-4">
          <Link to="/" className="flex justify-center p-2 text-gray-600 hover:text-gray-900 rounded-lg hover:bg-gray-100" aria-label="Home">
            <IconHome className="w-6 h-6" />
          </Link>
          <Link to="/create" className="flex justify-center px-4 py-2 rounded-lg text-sm font-medium bg-emerald-600 hover:bg-emerald-700 text-white items-center gap-2">
            <IconPlus className="w-5 h-5" />
            Criar
          </Link>
          <div className="flex justify-center">
            <button
              data-mobile-menu-btn
              onClick={() => setShowMobileMenu((v) => !v)}
              className="p-2 text-gray-600 hover:text-gray-900 rounded-lg hover:bg-gray-100"
              aria-label="Menu"
            >
              <IconMenu className="w-6 h-6" />
            </button>
          </div>
        </div>
      </div>
      {showMobileMenu && (
        <div data-mobile-menu className="sm:hidden fixed inset-0 z-50 bg-black/50 top-0" onClick={() => setShowMobileMenu(false)}>
          <div className="absolute bottom-0 left-0 right-0 bg-white border-t border-gray-200 py-2 px-4 shadow-lg rounded-t-2xl max-h-[70vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            {user && (
              <>
                {usage && (
                  <div className="px-4 py-2 border-b border-gray-100">
                    <Link to="/assinar" onClick={() => setShowMobileMenu(false)} className="text-sm font-medium text-gray-700">
                      {usage.limit >= 999999 ? '∞ envios' : `${usage.current}/${usage.limit} envios hoje`}
                    </Link>
                  </div>
                )}
                <Link to="/profile" onClick={() => setShowMobileMenu(false)} className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-lg">
                  Perfil
                </Link>
              </>
            )}
            {!user && (
              <button onClick={() => { openAuthDialog(); setShowMobileMenu(false); }} className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-lg">
                Entrar
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
