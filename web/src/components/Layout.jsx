import { useState, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { IconMessage, IconBell, IconMenu } from './Icons'

export default function Layout({ children }) {
  const { user, logout, authFetch, API_URL, openAuthDialog } = useAuth()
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
      <div className="sticky top-0 z-40 bg-white border-b border-gray-200 relative">
        <div className="max-w-6xl mx-auto px-4 h-12 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link to="/" className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 bg-emerald-100 rounded flex items-center justify-center text-emerald-600 flex-shrink-0">
                <IconMessage className="w-4 h-4" />
              </div>
              <span className="text-sm font-semibold text-gray-900 truncate">
                WhatsApp Sticker
              </span>
            </Link>
            <nav className="hidden sm:flex gap-4">
              <Link to="/" className="text-sm text-gray-600 hover:text-gray-900">Home</Link>
              <Link to="/create" className="text-sm text-gray-600 hover:text-gray-900">Criar</Link>
              {user ? (
                <Link to="/profile" className="text-sm text-gray-600 hover:text-gray-900">Perfil</Link>
              ) : (
                <button onClick={openAuthDialog} className="text-sm text-gray-600 hover:text-gray-900">Perfil</button>
              )}
            </nav>
            <button
              data-mobile-menu-btn
              onClick={() => setShowMobileMenu((v) => !v)}
              className="sm:hidden p-2 text-gray-600 hover:text-gray-900 rounded-lg hover:bg-gray-100"
              aria-label="Menu"
            >
              <IconMenu className="w-6 h-6" />
            </button>
          </div>
          <div className="flex items-center gap-3 min-w-0 flex-1 justify-end">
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
              <>
                <span className="text-xs text-gray-500 truncate max-w-[180px] sm:max-w-none" title={`${user?.nickname} · ${user?.phone}`}>
                  {user?.nickname} · {user?.phone}
                </span>
                <div className="w-px h-5 bg-gray-200 flex-shrink-0" />
                <button
                  onClick={logout}
                  className="text-xs font-medium text-gray-600 hover:text-gray-900 flex-shrink-0"
                >
                  Sair
                </button>
              </>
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
        {showMobileMenu && (
          <div data-mobile-menu className="sm:hidden absolute top-full left-0 right-0 bg-white border-b border-gray-200 py-2 px-4 shadow-lg z-50">
            <nav className="flex flex-col gap-1 max-w-6xl mx-auto px-4">
              <Link to="/" onClick={() => setShowMobileMenu(false)} className="px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-lg">Home</Link>
              <Link to="/create" onClick={() => setShowMobileMenu(false)} className="px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-lg">Criar</Link>
              {user ? (
                <Link to="/profile" onClick={() => setShowMobileMenu(false)} className="px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-lg">Perfil</Link>
              ) : (
                <button onClick={() => { openAuthDialog(); setShowMobileMenu(false); }} className="w-full text-left px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-lg">Perfil</button>
              )}
            </nav>
          </div>
        )}
      </div>
      <div className="max-w-6xl mx-auto px-4 md:px-6 py-4 md:py-6">
        {children}
      </div>
    </div>
  )
}
