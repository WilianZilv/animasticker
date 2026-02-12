import { useNavigate } from 'react-router-dom'
import AuthForm from '../components/AuthForm'

export default function Register() {
  const navigate = useNavigate()

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-lg border border-gray-200 w-full max-w-md">
        <AuthForm
          mode="register"
          onSuccess={() => navigate('/')}
        />
        <p className="text-center text-sm text-gray-500 pb-6">
          Já tem conta? <a href="/login" onClick={(e) => { e.preventDefault(); navigate('/login'); }} className="text-emerald-600 hover:underline">Entrar</a>
        </p>
      </div>
    </div>
  )
}
