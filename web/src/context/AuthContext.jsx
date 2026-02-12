import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import AuthDialog from '../components/AuthDialog'

const API_URL = import.meta.env.VITE_API_URL || "/api"
const TOKEN_KEY = 'wppsticker_token'
const USER_KEY = 'wppsticker_user'

export function resolveMediaUrl(url) {
  if (!url) return url
  let a = url.replace("http://localhost:3000", "/api")

  if (a.startsWith("/output") || a.startsWith("/api/output")) {
    if (API_URL.startsWith("http")) {
      const path = a.startsWith("/api") ? a.slice(4) : a
      return `${API_URL.replace(/\/$/, "")}${path}`
    }
    return a.startsWith("/api") ? a : `/api${a}`
  }
  return a
}

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [authDialogOpen, setAuthDialogOpen] = useState(false)
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem(USER_KEY)
      return saved ? JSON.parse(saved) : null
    } catch {
      return null
    }
  })
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY))
  const [loading, setLoading] = useState(!!token)
  const [usage, setUsage] = useState(null)

  const fetchUsage = useCallback(async () => {
    if (!token) return null
    try {
      const res = await fetch(`${API_URL}/auth/usage`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      if (!res.ok) return null
      const data = await res.json()
      return data
    } catch {
      return null
    }
  }, [token])

  const fetchMe = useCallback(async () => {
    if (!token) return null
    try {
      const res = await fetch(`${API_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      if (!res.ok) return null
      const data = await res.json()
      return data.user
    } catch {
      return null
    }
  }, [token])

  useEffect(() => {
    if (!token) {
      setUser(null)
      setUsage(null)
      setLoading(false)
      return
    }
    fetchMe().then((u) => {
      setUser(u)
      if (u) localStorage.setItem(USER_KEY, JSON.stringify(u))
      setLoading(false)
    })
  }, [token, fetchMe])

  useEffect(() => {
    if (!user) return
    fetchUsage().then(setUsage)
  }, [user, fetchUsage])

  const requestCode = useCallback(async (phone, nickname) => {
    const res = await fetch(`${API_URL}/auth/request-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: String(phone).replace(/\D/g, ''), nickname: nickname || undefined })
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'Erro ao enviar código')
    return data
  }, [])

  const verifyCode = useCallback(async (phone, code) => {
    const res = await fetch(`${API_URL}/auth/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: String(phone).replace(/\D/g, ''), code })
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.error || 'Erro ao verificar código')
    localStorage.setItem(TOKEN_KEY, data.token)
    localStorage.setItem(USER_KEY, JSON.stringify(data.user))
    setToken(data.token)
    setUser(data.user)
    return data
  }, [])

  const login = useCallback(async (phone, code) => verifyCode(phone, code), [verifyCode])
  const register = useCallback(async (phone, code, nickname) => verifyCode(phone, code), [verifyCode])

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    setToken(null)
    setUser(null)
  }, [])

  const openAuthDialog = useCallback(() => setAuthDialogOpen(true), [])
  const closeAuthDialog = useCallback(() => setAuthDialogOpen(false), [])

  const authFetch = useCallback((url, opts = {}) => {
    const headers = { ...opts.headers }
    if (token) headers.Authorization = `Bearer ${token}`
    return fetch(url, { ...opts, headers })
  }, [token])

  const refreshUsage = useCallback(() => {
    fetchUsage().then(setUsage)
  }, [fetchUsage])

  return (
    <AuthContext.Provider value={{
      user,
      token,
      loading,
      isLoggedIn: !!user,
      usage,
      refreshUsage,
      requestCode,
      verifyCode,
      login,
      register,
      logout,
      openAuthDialog,
      closeAuthDialog,
      authFetch,
      API_URL,
      resolveMediaUrl
    }}>
      {children}
      <AuthDialog
        open={authDialogOpen}
        onClose={closeAuthDialog}
        onSuccess={() => { }}
      />
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
