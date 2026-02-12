import { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Layout from '../components/Layout'
import { IconCheck } from '../components/Icons'

export default function Subscribe() {
  const { user, authFetch, API_URL, usage, refreshUsage } = useAuth()
  const [searchParams] = useSearchParams()
  const success = searchParams.get('success') === 'true'

  useEffect(() => {
    if (success && user) refreshUsage?.()
  }, [success, user, refreshUsage])
  const canceled = searchParams.get('canceled') === 'true'
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const handleCheckout = async (planId) => {
    if (!user) return
    setLoading(true)
    setError(null)
    try {
      const res = await authFetch(`${API_URL}/stripe/create-checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId })
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao criar checkout')
      if (data.url) window.location.href = data.url
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleCancel = async () => {
    if (!user || !confirm('Tem certeza que deseja cancelar sua assinatura? Ela será encerrada ao final do período atual.')) return
    setLoading(true)
    setError(null)
    try {
      const res = await authFetch(`${API_URL}/stripe/cancel-subscription`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao cancelar')
      refreshUsage?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleReactivate = async () => {
    if (!user) return
    setLoading(true)
    setError(null)
    try {
      const res = await authFetch(`${API_URL}/stripe/reactivate-subscription`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Erro ao reativar')
      refreshUsage?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const hasPaidPlan = usage?.planId === 'basico' || usage?.planId === 'pro'
  const cancelAtPeriodEnd = !!usage?.cancelAtPeriodEnd
  const rawEnd = usage?.currentPeriodEnd
  const currentPeriodEnd = rawEnd ? (() => {
    const d = new Date(rawEnd)
    return isNaN(d.getTime()) ? null : d
  })() : null
  const formattedEnd = currentPeriodEnd?.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }) || null

  return (
    <Layout>
      <div className="max-w-5xl mx-auto py-8 px-4">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Planos</h1>
        <p className="text-gray-600 mb-8">Escolha o plano ideal para você e aumente seu limite de envios diários.</p>

        {success && (
          <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-3">
            <IconCheck className="w-6 h-6 text-emerald-600 flex-shrink-0" />
            <p className="text-emerald-800 font-medium">Assinatura ativada com sucesso! Seu limite foi atualizado.</p>
          </div>
        )}

        {canceled && (
          <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-lg">
            <p className="text-amber-800">Checkout cancelado. Você pode assinar a qualquer momento.</p>
          </div>
        )}

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
            <p className="text-red-800">{error}</p>
          </div>
        )}

        {!user ? (
          <div className="p-6 bg-gray-50 rounded-lg border border-gray-200">
            <p className="text-gray-700 mb-4">Faça login para assinar um plano.</p>
            <Link to="/" className="inline-block px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium">
              Ir para Home
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className={`p-6 rounded-lg border shadow-sm flex flex-col ${usage?.planId === 'free' ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-gray-200'}`}>
              <h2 className="text-lg font-semibold text-gray-900 mb-1">Grátis</h2>
              <p className="text-2xl font-bold text-gray-700 mb-2">R$ 0</p>
              <p className="text-gray-600 text-sm mb-4 flex-1">5 envios por dia</p>
              <div className={`py-2 px-4 rounded-lg font-medium text-center text-sm flex items-center justify-center gap-1.5 ${usage?.planId === 'free' ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                {usage?.planId === 'free' ? <><IconCheck className="w-4 h-4" />Seu plano atual</> : 'Grátis'}
              </div>
            </div>

            <div className={`p-6 rounded-lg border shadow-sm flex flex-col ${usage?.planId === 'basico' ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-gray-200'}`}>
              <h2 className="text-lg font-semibold text-gray-900 mb-1">Básico</h2>
              <p className="text-2xl font-bold text-emerald-600 mb-2">R$ 4,90<span className="text-sm font-normal text-gray-500">/mês</span></p>
              <p className="text-gray-600 text-sm mb-4 flex-1">50 envios por dia</p>
              {usage?.planId === 'basico' ? (
                <div className="py-2 px-4 rounded-lg font-medium text-center text-sm bg-emerald-100 text-emerald-700 flex items-center justify-center gap-1.5">
                  <IconCheck className="w-4 h-4" />Seu plano atual
                </div>
              ) : (
                <button
                  onClick={() => handleCheckout('basico')}
                  disabled={loading}
                  className="w-full py-2 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-400 text-white rounded-lg font-medium"
                >
                  {loading ? 'Processando...' : 'Assinar'}
                </button>
              )}
            </div>

            <div className={`p-6 rounded-lg border-2 shadow-sm relative flex flex-col ${usage?.planId === 'pro' ? 'bg-emerald-50 border-emerald-300' : 'border-emerald-500 bg-white'}`}>
              <span className="absolute -top-2 left-4 px-2 py-0.5 bg-emerald-500 text-white text-xs font-medium rounded">Popular</span>
              <h2 className="text-lg font-semibold text-gray-900 mb-1">Pro</h2>
              <p className="text-2xl font-bold text-emerald-600 mb-2">R$ 49,90<span className="text-sm font-normal text-gray-500">/mês</span></p>
              <p className="text-gray-600 text-sm mb-4 flex-1">Envios ilimitados</p>
              {usage?.planId === 'pro' ? (
                <div className="py-2 px-4 rounded-lg font-medium text-center text-sm bg-emerald-100 text-emerald-700 flex items-center justify-center gap-1.5">
                  <IconCheck className="w-4 h-4" />Seu plano atual
                </div>
              ) : (
                <button
                  onClick={() => handleCheckout('pro')}
                  disabled={loading}
                  className="w-full py-2 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-400 text-white rounded-lg font-medium"
                >
                  {loading ? 'Processando...' : 'Assinar'}
                </button>
              )}
            </div>

            {hasPaidPlan && (
              <div className="mt-8 p-4 bg-gray-50 rounded-lg border border-gray-200 col-span-full">
                {cancelAtPeriodEnd ? (
                  <div className="flex flex-wrap items-center gap-4">
                    <p className="text-amber-800">
                      Cancelamento programado. Sua assinatura termina em {formattedEnd || '—'}. Você continuará com os benefícios até lá.
                    </p>
                    <button
                      onClick={handleReactivate}
                      disabled={loading}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-medium disabled:opacity-50"
                    >
                      {loading ? 'Processando...' : 'Reativar assinatura'}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-4">
                    <p className="text-gray-700">Deseja cancelar sua assinatura?</p>
                    <button
                      onClick={handleCancel}
                      disabled={loading}
                      className="px-4 py-2 border border-red-300 text-red-700 hover:bg-red-50 rounded-lg font-medium disabled:opacity-50"
                    >
                      {loading ? 'Processando...' : 'Cancelar assinatura'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </Layout>
  )
}
