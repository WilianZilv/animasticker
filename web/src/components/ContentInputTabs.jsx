import { useState, useRef } from 'react'
import { IconSpinner, IconUpload, IconVideo } from './Icons'

function detectUrlType(url) {
  const u = url.trim().toLowerCase()
  if (u.includes('instagram.com') || u.includes('instagr.am')) return 'instagram'
  if (u.includes('.gif') || u.includes('.webp') || u.includes('giphy.com') || u.includes('tenor.com') || u.includes('gfycat.com')) return 'gif'
  try {
    new URL(url)
    return 'video'
  } catch {
    return null
  }
}

export default function ContentInputTabs({
  onVideoUpload,
  onLoadFromUrl,
  isLoading
}) {
  const [inputValue, setInputValue] = useState('')
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef(null)

  const urlType = inputValue.trim() ? detectUrlType(inputValue) : null

  const handleSubmit = (e) => {
    e?.preventDefault()
    const url = inputValue.trim()
    if (!url) return
    const type = detectUrlType(url)
    if (!type) {
      alert('URL não reconhecida. Use link do Instagram, GIF ou vídeo.')
      return
    }
    onLoadFromUrl({ url, type })
    setInputValue('')
  }

  const handleFileChange = (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (file.type === 'image/gif' || file.type === 'image/webp') {
      onLoadFromUrl({ file, type: 'gif' })
    } else if (file.type.startsWith('video/')) {
      onVideoUpload(file)
    } else {
      alert('Formato não suportado. Use vídeo, GIF ou WebP.')
    }
    e.target.value = ''
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (e) => {
    e.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setIsDragging(false)
    const file = e.dataTransfer?.files?.[0]
    if (!file) return

    if (file.type === 'image/gif' || file.type === 'image/webp') {
      onLoadFromUrl({ file, type: 'gif' })
    } else if (file.type.startsWith('video/')) {
      onVideoUpload(file)
    } else {
      alert('Formato não suportado. Use vídeo, GIF ou WebP.')
    }
  }

  const typeLabels = {
    instagram: 'Instagram',
    gif: 'GIF',
    video: 'Vídeo'
  }

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-4">
      <div className="flex items-center gap-2 mb-4">
        <div className="w-9 h-9 bg-slate-100 rounded-lg flex items-center justify-center text-slate-600">
          <IconVideo className="w-5 h-5" />
        </div>
        <label className="text-sm font-semibold text-gray-800">Adicionar Conteúdo</label>
      </div>

      <p className="text-xs text-gray-500 mb-3">
        Cole uma URL (Instagram, GIF ou vídeo) ou arraste/selecione um arquivo
      </p>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div
          className={`rounded-lg transition-colors ${isDragging ? 'border-blue-400 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          <div className="flex gap-2">
            <input
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="https://instagram.com/... ou https://exemplo.com/video.mp4"
              className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={!inputValue.trim() || isLoading}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
            >
              {isLoading ? (
                <>
                  <IconSpinner className="w-4 h-4" />
                  Carregando...
                </>
              ) : (
                <>
                  <IconUpload className="w-4 h-4" />
                  Carregar
                </>
              )}
            </button>
          </div>
          {urlType && (
            <p className="text-xs text-gray-500 mt-2">
              Detectado: <span className="font-medium text-gray-700">{typeLabels[urlType]}</span>
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-gray-400">ou</span>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*,image/gif,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isLoading}
            className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 transition-colors"
          >
            Selecionar arquivo (vídeo ou GIF)
          </button>
        </div>
      </form>
    </div>
  )
}
