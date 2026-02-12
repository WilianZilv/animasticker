import { useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { IconMessage } from './Icons'

export default function AuthForm({ mode = 'login', onSuccess, onSwitchMode, compact = false }) {
  const [phone, setPhone] = useState('')
  const [nickname, setNickname] = useState('')
  const [code, setCode] = useState('')
  const [step, setStep] = useState('phone')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const isRegister = mode === 'register'
  const { requestCode, verifyCode } = useAuth()

  const handleRequestCode = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await requestCode(phone, isRegister ? nickname : undefined)
      setStep('code')
      setCode('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const handleVerify = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await verifyCode(phone, code)
      onSuccess?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  const pad = compact ? 'p-4' : 'p-8'
  const inputSize = compact ? 'py-2 px-3' : 'py-3 px-4'

  return (
    <div className={pad}>
      {!compact && (
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-emerald-100 rounded-xl mb-4 text-emerald-600">
            <IconMessage className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-1">WhatsApp Sticker</h1>
          <p className="text-gray-500 text-sm">
            {step === 'phone' ? 'Enviaremos um código por WhatsApp' : 'Digite o código recebido'}
          </p>
        </div>
      )}
      {compact && (
        <div className="text-center mb-4">
          <h2 className="text-lg font-bold text-gray-900">
            {isRegister ? 'Entrar ou cadastrar' : 'Entrar'}
          </h2>
          <p className="text-gray-500 text-xs mt-1">
            {step === 'phone' ? 'Enviaremos um código por WhatsApp' : 'Digite o código recebido'}
          </p>
        </div>
      )}
      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
          {error}
        </div>
      )}
      {step === 'phone' ? (
        <form onSubmit={handleRequestCode} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Telefone</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className={`w-full border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all outline-none ${inputSize}`}
              placeholder="11999999999"
              required
            />
          </div>
          {isRegister && (
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">Nickname (apenas para exibição)</label>
              <input
                type="text"
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                className={`w-full border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all outline-none ${inputSize}`}
                placeholder="Seu apelido"
                minLength={2}
                required
              />
            </div>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-medium py-3 rounded-lg transition-colors"
          >
            {loading ? 'Enviando...' : 'Enviar código'}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerify} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Código de 6 dígitos</label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              className={`w-full border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-all outline-none text-center text-2xl tracking-widest ${inputSize}`}
              placeholder="000000"
              required
            />
            <p className="text-xs text-gray-500 mt-1">O código foi enviado para {phone}</p>
          </div>
          <button
            type="submit"
            disabled={loading || code.length !== 6}
            className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-medium py-3 rounded-lg transition-colors"
          >
            {loading ? 'Verificando...' : isRegister ? 'Cadastrar' : 'Entrar'}
          </button>
          <button
            type="button"
            onClick={() => { setStep('phone'); setCode(''); setError(''); }}
            className="w-full text-gray-600 hover:text-gray-800 text-sm"
          >
            Usar outro número
          </button>
        </form>
      )}
      {onSwitchMode && (
        <p className="text-center text-sm text-gray-500 mt-6">
          {isRegister ? (
            <>Já tem conta? <button type="button" onClick={() => onSwitchMode('login')} className="text-emerald-600 hover:underline">Entrar</button></>
          ) : (
            <>Não tem conta? <button type="button" onClick={() => onSwitchMode('register')} className="text-emerald-600 hover:underline">Cadastre-se</button></>
          )}
        </p>
      )}
    </div>
  )
}
