import { useNavigate } from 'react-router-dom'
import AuthForm from '../components/AuthForm'

export default function Login() {
  const navigate = useNavigate()

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-lg border border-gray-200 w-full max-w-md">
        <AuthForm
          mode="login"
          onSuccess={() => navigate('/')}
        />
        <p className="text-center text-sm text-gray-500 pb-6">
          Não tem conta? <a href="/register" onClick={(e) => { e.preventDefault(); navigate('/register'); }} className="text-emerald-600 hover:underline">Cadastre-se</a>
        </p>
      </div>
    </div>
  )
}
