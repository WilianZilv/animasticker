import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { Link } from 'react-router-dom'
import ContentInputTabs from '../components/ContentInputTabs'
import Timeline from '../components/Timeline'
import Layout from '../components/Layout'
import SendToFriendFallback from '../components/SendToFriendFallback'
import { useToast } from '../context/ToastContext'
import { IconCheck, IconPlay, IconPause, IconSpinner, IconSettings, IconAudio, IconSend, IconWarning, IconZoom, IconGlobe, IconLock } from '../components/Icons'
import { useAuth } from '../context/AuthContext'

export default function CreateSticker() {
  const { user, API_URL, authFetch, openAuthDialog, resolveMediaUrl, usage, refreshUsage } = useAuth()
  const { showToast } = useToast()
  const [videoUrl, setVideoUrl] = useState(null)
  const [videoFile, setVideoFile] = useState(null)
  const [videoDuration, setVideoDuration] = useState(0)
  const [startTime, setStartTime] = useState(0)
  const [endTime, setEndTime] = useState(0)
  const [isDraggingStart, setIsDraggingStart] = useState(false)
  const [isDraggingEnd, setIsDraggingEnd] = useState(false)
  const [isDraggingRange, setIsDraggingRange] = useState(false)
  const [dragOffset, setDragOffset] = useState(0)
  const [webmUrl, setWebmUrl] = useState(null)
  const [audioUrl, setAudioUrl] = useState(null)
  const [isConverting, setIsConverting] = useState(false)
  const [conversionError, setConversionError] = useState(null)
  const [isSending, setIsSending] = useState(false)
  const [overlayText, setOverlayText] = useState('')
  const [overlayPreviewUrl, setOverlayPreviewUrl] = useState(null)
  const [sendAudio, setSendAudio] = useState(false)
  const [isPublic, setIsPublic] = useState(true)
  const [cropOffsetY, setCropOffsetY] = useState(0.5)
  const [cropZoom, setCropZoom] = useState(1)
  const [isDraggingCrop, setIsDraggingCrop] = useState(false)
  const [cropDragStartY, setCropDragStartY] = useState(0)
  const [cropDragStartOffsetY, setCropDragStartOffsetY] = useState(0.5)
  const [videoAspectRatio, setVideoAspectRatio] = useState(1)
  const [originalGifUrl, setOriginalGifUrl] = useState(null)
  const [sourceType, setSourceType] = useState(null)
  const [isLoadingContent, setIsLoadingContent] = useState(false)
  const [videoSpeed, setVideoSpeed] = useState(1)
  const [packs, setPacks] = useState([])
  const [selectedPackId, setSelectedPackId] = useState('')
  const [newPackName, setNewPackName] = useState('')
  const [creatingPack, setCreatingPack] = useState(false)
  const [limitExceededSticker, setLimitExceededSticker] = useState(null)
  const [audioOnPreview, setAudioOnPreview] = useState(true) // true = áudio no preview, false = áudio no convertido
  const [userWantsAudio, setUserWantsAudio] = useState(() => {
    if (typeof window === 'undefined') return true
    const mobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768
    return !mobile
  })

  const videoRef = useRef(null)
  const timelineRef = useRef(null)
  const cropContainerRef = useRef(null)
  const [containerReady, setContainerReady] = useState(false)
  const OUTPUT_MAX_DURATION = 5

  useEffect(() => {
    setContainerReady(false)
    const el = cropContainerRef.current
    if (!el || !videoUrl) return
    const ro = new ResizeObserver(() => setContainerReady(true))
    ro.observe(el)
    const fallback = requestAnimationFrame(() => requestAnimationFrame(() => setContainerReady(true)))
    return () => { ro.disconnect(); cancelAnimationFrame(fallback) }
  }, [videoUrl])

  const maxSelectableDuration = useMemo(() => {
    return Math.min(videoDuration || 0, OUTPUT_MAX_DURATION * videoSpeed)
  }, [videoDuration, videoSpeed])

  const getTimeFromPosition = useCallback((percentage) => {
    if (!videoDuration) return 0
    return (percentage / 100) * videoDuration
  }, [videoDuration])

  const setVideoFromFile = useCallback((file) => {
    const url = URL.createObjectURL(file)
    setVideoUrl(url)
    setVideoFile(file)
    setWebmUrl(null)
    setAudioUrl(null)
    setSendAudio(false)
    setConversionError(null)
    setAudioOnPreview(true)
    setOverlayText('')
    setOriginalGifUrl(null)
    setSourceType('file')
    setCropOffsetY(0.5)
    setCropZoom(1)
    if (overlayPreviewUrl) {
      URL.revokeObjectURL(overlayPreviewUrl)
      setOverlayPreviewUrl(null)
    }
    const video = document.createElement('video')
    video.src = url
    video.onloadedmetadata = () => {
      setVideoDuration(video.duration)
      setStartTime(0)
      setEndTime(Math.min(video.duration, OUTPUT_MAX_DURATION * videoSpeed))
    }
  }, [overlayPreviewUrl, videoSpeed])

  const handleVideoUpload = (eOrFile) => {
    const file = eOrFile?.target?.files?.[0] ?? eOrFile
    if (!file) return
    if (!file.type.startsWith('video/')) {
      alert('Selecione um arquivo de vídeo')
      return
    }
    setVideoFromFile(file)
  }

  const generateOverlayImage = async (text, returnUrl = false) => {
    const canvas = document.createElement('canvas')
    canvas.width = 200
    canvas.height = 200
    const ctx = canvas.getContext('2d')
    ctx.clearRect(0, 0, 200, 200)
    if (!text || !text.trim()) return returnUrl ? null : null
    const padding = 12
    const maxWidth = 200 - (padding * 2)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'bottom'
    let fontSize = 18
    while (fontSize > 10) {
      ctx.font = `bold ${fontSize}px Arial`
      const textWidth = ctx.measureText(text).width
      if (textWidth <= maxWidth) break
      fontSize--
    }
    const textY = 200 - padding
    ctx.fillStyle = 'white'
    ctx.strokeStyle = 'black'
    ctx.lineWidth = 2
    ctx.font = `bold ${fontSize}px Arial`
    ctx.strokeText(text, 100, textY)
    ctx.fillText(text, 100, textY)
    return new Promise((resolve) => {
      canvas.toBlob((blob) => {
        if (returnUrl && blob) resolve(URL.createObjectURL(blob))
        else resolve(blob)
      }, 'image/png')
    })
  }

  useEffect(() => {
    let currentPreviewUrl = null
    const updatePreview = async () => {
      if (currentPreviewUrl) {
        URL.revokeObjectURL(currentPreviewUrl)
        currentPreviewUrl = null
        setOverlayPreviewUrl(null)
      }
      if (overlayText?.trim() && videoUrl) {
        const previewUrl = await generateOverlayImage(overlayText.trim(), true)
        if (previewUrl) {
          currentPreviewUrl = previewUrl
          setOverlayPreviewUrl(previewUrl)
        }
      }
    }
    updatePreview()
    return () => { if (currentPreviewUrl) URL.revokeObjectURL(currentPreviewUrl) }
  }, [overlayText, videoUrl])

  const handleLoadFromUrlContent = useCallback(async ({ url, type, file }) => {
    setIsLoadingContent(true)
    setConversionError(null)
    try {
      let gifUrlToUse = url
      if (file && type === 'gif') {
        const formData = new FormData()
        formData.append('file', file)
        const uploadRes = await fetch(`${API_URL}/upload-temp`, { method: 'POST', body: formData })
        const uploadData = await uploadRes.json()
        if (!uploadRes.ok) throw new Error(uploadData.error || 'Erro ao enviar arquivo')
        gifUrlToUse = uploadData.url
      }
      let endpoint, body, urlKey, originalUrl
      if (type === 'instagram') {
        endpoint = '/download-instagram'
        body = { instagramUrl: url || gifUrlToUse }
        urlKey = 'videoUrl'
        originalUrl = null
      } else if (type === 'gif') {
        endpoint = '/converter-gif'
        body = { gifUrl: gifUrlToUse, start: 0, finish: 10, videoSpeed: 1, cropOffsetY: '0.5', preview: true }
        urlKey = 'webmUrl'
        originalUrl = gifUrlToUse
      } else if (type === 'video') {
        endpoint = '/download-video'
        body = { videoUrl: url }
        urlKey = 'videoUrl'
        originalUrl = null
      } else throw new Error('Tipo não suportado')
      const res = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setVideoUrl(data[urlKey])
      setVideoFile(null)
      setOriginalGifUrl(type === 'gif' ? originalUrl : null)
      setSourceType(type)
      setAudioOnPreview(true)
      setCropOffsetY(0.5)
      setCropZoom(1)
      const dur = data.duration ?? 0
      const w = data.width ?? 200
      const h = data.height ?? 200
      setVideoDuration(dur)
      setVideoAspectRatio(w && h ? w / h : 1)
      setStartTime(0)
      setEndTime(Math.min(dur, OUTPUT_MAX_DURATION * videoSpeed))
    } catch (error) {
      setConversionError(error.message)
    } finally {
      setIsLoadingContent(false)
    }
  }, [API_URL, videoSpeed])

  const hasContentToConvert = videoUrl !== null

  const handleCropDragStart = (e) => {
    if (!videoRef.current) return
    e.preventDefault()
    const container = videoRef.current.parentElement
    if (!container) return
    const clientY = (e.touches ? e.touches[0]?.clientY : e.changedTouches ? e.changedTouches[0]?.clientY : e.clientY)
    if (clientY == null) return
    setCropDragStartY(clientY - container.getBoundingClientRect().top)
    setCropDragStartOffsetY(cropOffsetY)
    setIsDraggingCrop(true)
  }

  useEffect(() => {
    if (!isDraggingCrop) return
    const handleMove = (e) => {
      if (e.cancelable && e.touches) e.preventDefault()
      if (!videoRef.current || !videoAspectRatio) return
      const container = videoRef.current.parentElement
      if (!container) return
      const rect = container.getBoundingClientRect()
      const clientY = e.touches ? e.touches[0]?.clientY : e.clientY
      if (clientY == null) return
      const currentY = clientY - rect.top
      const containerWidth = rect.width
      const containerHeight = rect.height
      let videoDisplayHeight
      if (videoAspectRatio > containerWidth / containerHeight) {
        videoDisplayHeight = containerWidth / videoAspectRatio
      } else {
        videoDisplayHeight = containerHeight
      }
      const videoDisplayWidth = videoAspectRatio > containerWidth / containerHeight
        ? containerWidth
        : containerHeight * videoAspectRatio
      const baseCropSize = Math.min(videoDisplayWidth, videoDisplayHeight)
      const cropSize = baseCropSize / cropZoom
      const maxOffset = Math.max(0, videoDisplayHeight - cropSize)
      if (maxOffset === 0) {
        setCropOffsetY(0.5)
        return
      }
      const deltaY = currentY - cropDragStartY
      const deltaCropOffsetY = deltaY / maxOffset
      const newCropOffsetY = Math.max(0, Math.min(1, cropDragStartOffsetY + deltaCropOffsetY))
      setCropOffsetY(newCropOffsetY)
    }
    const handleUp = () => {
      setIsDraggingCrop(false)
      setCropDragStartY(0)
      setCropDragStartOffsetY(0.5)
    }
    document.addEventListener('mousemove', handleMove)
    document.addEventListener('mouseup', handleUp)
    document.addEventListener('touchmove', handleMove, { passive: false })
    document.addEventListener('touchend', handleUp)
    document.addEventListener('touchcancel', handleUp)
    return () => {
      document.removeEventListener('mousemove', handleMove)
      document.removeEventListener('mouseup', handleUp)
      document.removeEventListener('touchmove', handleMove)
      document.removeEventListener('touchend', handleUp)
      document.removeEventListener('touchcancel', handleUp)
    }
  }, [isDraggingCrop, cropDragStartY, cropDragStartOffsetY, videoAspectRatio, cropZoom])

  useEffect(() => {
    if (!videoRef.current || !videoUrl) return
    const video = videoRef.current
    const handleLoadedMetadata = () => {
      if (video.videoWidth && video.videoHeight) setVideoAspectRatio(video.videoWidth / video.videoHeight)
    }
    video.addEventListener('loadedmetadata', handleLoadedMetadata)
    if (video.readyState >= 1) handleLoadedMetadata()
    return () => video.removeEventListener('loadedmetadata', handleLoadedMetadata)
  }, [videoUrl])

  const getCropSquareStyle = () => {
    if (!videoRef.current || !videoAspectRatio) return { display: 'none' }
    const container = cropContainerRef.current || videoRef.current?.parentElement
    if (!container || !containerReady) return { display: 'none' }
    const rect = container.getBoundingClientRect()
    const containerWidth = rect.width
    const containerHeight = rect.height
    let videoDisplayWidth, videoDisplayHeight
    if (videoAspectRatio > containerWidth / containerHeight) {
      videoDisplayWidth = containerWidth
      videoDisplayHeight = containerWidth / videoAspectRatio
    } else {
      videoDisplayHeight = containerHeight
      videoDisplayWidth = containerHeight * videoAspectRatio
    }
    const baseCropSize = Math.min(videoDisplayWidth, videoDisplayHeight)
    const cropSize = baseCropSize / cropZoom
    const videoTop = (containerHeight - videoDisplayHeight) / 2
    const maxOffset = Math.max(0, videoDisplayHeight - cropSize)
    const cropTop = videoTop + (maxOffset * cropOffsetY)
    const cropLeft = (containerWidth - cropSize) / 2
    return {
      position: 'absolute',
      left: `${cropLeft}px`,
      top: `${cropTop}px`,
      width: `${cropSize}px`,
      height: `${cropSize}px`,
      border: '1px solid #60a5fa',
      borderRadius: '4px',
      boxShadow: '0 0 0 2px rgba(0, 0, 0, 0.5), 0 0 20px rgba(96, 165, 250, 0.5)',
      pointerEvents: 'auto',
      cursor: 'move',
      zIndex: 20
    }
  }

  const getOverlayBase64 = async () => {
    if (!overlayText?.trim()) return null
    const overlayBlob = await generateOverlayImage(overlayText.trim(), false)
    if (!overlayBlob) return null
    return new Promise((resolve) => {
      const reader = new FileReader()
      reader.onloadend = () => resolve(reader.result?.split(',')[1])
      reader.readAsDataURL(overlayBlob)
    })
  }

  const handleConvert = async () => {
    if (!hasContentToConvert) return
    const config = {
      gif: { endpoint: '/converter-gif', useFormData: false, getBody: (overlay) => ({ gifUrl: originalGifUrl, start: startTime.toString(), finish: endTime.toString(), overlay, cropOffsetY: cropOffsetY.toString(), cropZoom: cropZoom.toString(), videoSpeed: videoSpeed.toString() }), errorMsg: 'Erro ao converter GIF' },
      instagram: { endpoint: '/converter-url', useFormData: false, getBody: (overlay) => ({ videoUrl, start: startTime.toString(), finish: endTime.toString(), overlay, cropOffsetY: cropOffsetY.toString(), cropZoom: cropZoom.toString(), videoSpeed: videoSpeed.toString() }), errorMsg: 'Erro ao converter vídeo' },
      url: { endpoint: '/converter-url', useFormData: false, getBody: (overlay) => ({ videoUrl, start: startTime.toString(), finish: endTime.toString(), overlay, cropOffsetY: cropOffsetY.toString(), cropZoom: cropZoom.toString(), videoSpeed: videoSpeed.toString() }), errorMsg: 'Erro ao converter vídeo' },
      file: { endpoint: '/converter', useFormData: true, getBody: (overlay) => { const fd = new FormData(); fd.append('start', startTime.toString()); fd.append('finish', endTime.toString()); fd.append('cropOffsetY', cropOffsetY.toString()); fd.append('cropZoom', cropZoom.toString()); fd.append('videoSpeed', String(videoSpeed)); fd.append('video', videoFile); if (overlay) fd.append('overlay', overlay, 'overlay.png'); return fd; }, errorMsg: 'Erro ao converter vídeo' }
    }
    const cfg = config[sourceType]
    if (!cfg || (sourceType === 'gif' && !originalGifUrl) || ((sourceType === 'instagram' || sourceType === 'url') && !videoUrl) || (sourceType === 'file' && !videoFile)) {
      setConversionError('Tipo de origem não suportado ou dados inválidos')
      return
    }
    setIsConverting(true)
    setConversionError(null)
    try {
      const overlay = sourceType === 'file'
        ? (overlayText?.trim() ? await generateOverlayImage(overlayText.trim(), false) : null)
        : await getOverlayBase64()
      const body = cfg.getBody(overlay)
      const response = cfg.useFormData
        ? await fetch(`${API_URL}${cfg.endpoint}`, { method: 'POST', body })
        : await fetch(`${API_URL}${cfg.endpoint}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || cfg.errorMsg)
      setWebmUrl(data.webmUrl)
      setAudioUrl(data.audioUrl ?? null)
      setAudioOnPreview(false)
      const isMobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768
      if (isMobile) setUserWantsAudio(false)
    } catch (error) {
      setConversionError(error.message)
    } finally {
      setIsConverting(false)
    }
  }

  const handleSendSticker = async () => {
    if (!user) {
      openAuthDialog()
      return
    }
    if (!webmUrl || !user?.phone || isSending) return
    setIsSending(true)
    try {
      let packId = selectedPackId && selectedPackId.trim() ? selectedPackId : null
      if (creatingPack && newPackName.trim()) {
        const createRes = await authFetch(`${API_URL}/packs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: newPackName.trim() })
        })
        if (!createRes.ok) throw new Error('Erro ao criar pack')
        const packData = await createRes.json()
        packId = packData.id
      }
      const saveRes = await authFetch(`${API_URL}/stickers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webmUrl,
          ...(audioUrl ? { audioUrl } : {}),
          packId,
          isPublic
        })
      })
      if (!saveRes.ok) {
        const errData = await saveRes.json().catch(() => ({}))
        throw new Error(errData.error || 'Erro ao salvar figurinha')
      }
      const sendRes = await authFetch(`${API_URL}/enviar-sticker`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          numero: user.phone,
          gifUrl: webmUrl,
          ...(sendAudio && audioUrl ? { audioUrl } : {}),
          stickerName: 'Sticker',
          stickerAuthor: user.nickname
        })
      })
      if (!sendRes.ok) {
        const errData = await sendRes.json().catch(() => ({}))
        if (sendRes.status === 429 && errData.code === 'DAILY_LIMIT_REACHED') {
          setLimitExceededSticker({
            gifUrl: webmUrl,
            ...(sendAudio && audioUrl ? { audioUrl } : {}),
            stickerName: 'Sticker',
            stickerAuthor: user.nickname
          })
        } else {
          throw new Error(errData.error || await sendRes.text())
        }
      } else {
        refreshUsage?.()
        showToast('success', 'Sticker enviado com sucesso!')
      }
    } catch (error) {
      showToast('error', error.message)
    } finally {
      setIsSending(false)
    }
  }

  useEffect(() => {
    if (!user) return
    authFetch(`${API_URL}/packs`)
      .then((res) => res.ok ? res.json() : { packs: [] })
      .then((data) => setPacks(data.packs || []))
      .catch(() => setPacks([]))
  }, [user, authFetch, API_URL])

  const getTimelinePosition = (time) => (videoDuration ? (time / videoDuration) * 100 : 0)

  const getClientX = (e) => (e.touches ? e.touches[0]?.clientX : e.changedTouches ? e.changedTouches[0]?.clientX : e.clientX)

  const handleTimelineClick = (e) => {
    if (!timelineRef.current || !videoDuration) return
    setAudioOnPreview(true)
    const rect = timelineRef.current.getBoundingClientRect()
    const clientX = getClientX(e)
    if (clientX == null) return
    const time = getTimeFromPosition(((clientX - rect.left) / rect.width) * 100)
    if (time >= startTime && time <= endTime) return
    if (Math.abs(time - startTime) < Math.abs(time - endTime)) {
      setStartTime(Math.max(0, Math.min(time, endTime - 0.1)))
      if (videoRef.current) videoRef.current.currentTime = Math.max(0, Math.min(time, endTime - 0.1))
    } else {
      const newEnd = Math.min(videoDuration, Math.max(time, startTime + 0.1))
      setEndTime(newEnd - startTime <= maxSelectableDuration ? newEnd : startTime + maxSelectableDuration)
    }
  }

  const handleStartDrag = (e) => { e.preventDefault(); e.stopPropagation(); setAudioOnPreview(true); setIsDraggingStart(true) }
  const handleEndDrag = (e) => { e.preventDefault(); e.stopPropagation(); setAudioOnPreview(true); setIsDraggingEnd(true) }
  const handleRangeDrag = (e) => {
    e.preventDefault()
    e.stopPropagation()
    if (!timelineRef.current || !videoDuration) return
    setAudioOnPreview(true)
    const rect = timelineRef.current.getBoundingClientRect()
    const clientX = getClientX(e)
    if (clientX == null) return
    const time = getTimeFromPosition(((clientX - rect.left) / rect.width) * 100)
    setDragOffset(time - startTime)
    setIsDraggingRange(true)
  }

  useEffect(() => {
    const handleMove = (e) => {
      if (e.cancelable && e.touches) e.preventDefault()
      if (!timelineRef.current || !videoDuration) return
      const rect = timelineRef.current.getBoundingClientRect()
      const clientX = e.touches ? e.touches[0]?.clientX : e.clientX
      if (clientX == null) return
      const time = getTimeFromPosition(Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)))
      if (isDraggingStart) {
        setStartTime(Math.max(0, Math.min(time, endTime - 0.1)))
        if (videoRef.current) videoRef.current.currentTime = Math.max(0, Math.min(time, endTime - 0.1))
      } else if (isDraggingEnd) {
        const newEnd = Math.min(videoDuration, Math.max(time, startTime + 0.1))
        setEndTime(newEnd - startTime <= maxSelectableDuration ? newEnd : startTime + maxSelectableDuration)
      } else if (isDraggingRange) {
        const dur = endTime - startTime
        const newStart = Math.max(0, Math.min(time - dragOffset, videoDuration - dur))
        const newEnd = Math.min(videoDuration, newStart + dur)
        if (newEnd - newStart > maxSelectableDuration) {
          setStartTime(Math.max(0, newEnd - maxSelectableDuration))
          setEndTime(newEnd)
        } else {
          setStartTime(newStart)
          setEndTime(newEnd)
        }
        if (videoRef.current) videoRef.current.currentTime = newStart
      }
    }
    const handleUp = () => {
      setIsDraggingStart(false)
      setIsDraggingEnd(false)
      setIsDraggingRange(false)
      setDragOffset(0)
    }
    if (isDraggingStart || isDraggingEnd || isDraggingRange) {
      document.addEventListener('mousemove', handleMove)
      document.addEventListener('mouseup', handleUp)
      document.addEventListener('touchmove', handleMove, { passive: false })
      document.addEventListener('touchend', handleUp)
    }
    return () => {
      document.removeEventListener('mousemove', handleMove)
      document.removeEventListener('mouseup', handleUp)
      document.removeEventListener('touchmove', handleMove)
      document.removeEventListener('touchend', handleUp)
    }
  }, [isDraggingStart, isDraggingEnd, isDraggingRange, videoDuration, startTime, endTime, dragOffset, getTimeFromPosition, maxSelectableDuration])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    const handleTimeUpdate = () => {
      if (video.currentTime >= endTime) {
        video.currentTime = startTime
      }
    }
    video.addEventListener('timeupdate', handleTimeUpdate)
    return () => video.removeEventListener('timeupdate', handleTimeUpdate)
  }, [startTime, endTime])

  const selectedDuration = endTime - startTime

  useEffect(() => {
    if (!videoDuration || maxSelectableDuration <= 0) return
    const currentDuration = endTime - startTime
    if (currentDuration > maxSelectableDuration) setEndTime(startTime + maxSelectableDuration)
  }, [videoSpeed, maxSelectableDuration, videoDuration, startTime, endTime])

  return (
    <Layout>
      {limitExceededSticker && (
        <div className="mb-4">
          <SendToFriendFallback
            stickerData={limitExceededSticker}
            onSuccess={() => { setLimitExceededSticker(null); refreshUsage?.() }}
            onClose={() => setLimitExceededSticker(null)}
            authFetch={authFetch}
            API_URL={API_URL}
            user={user}
          />
        </div>
      )}

      {user && usage && usage.limit < 999999 && (
        <div className="mb-4 text-sm text-gray-600">
          <Link to="/assinar" className="hover:text-emerald-600">
            {usage.current}/{usage.limit} envios hoje
          </Link>
        </div>
      )}

      <ContentInputTabs onVideoUpload={handleVideoUpload} onLoadFromUrl={handleLoadFromUrlContent} isLoading={isLoadingContent} />

      {videoUrl && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-4 space-y-6">
          {/* 1. Original */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 bg-slate-200 rounded text-slate-600 text-xs font-semibold flex items-center justify-center">1</span>
                <h3 className="text-sm font-semibold text-gray-800">Original</h3>
              </div>
              <button
                type="button"
                onClick={() => setUserWantsAudio((v) => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${userWantsAudio ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                title={userWantsAudio ? 'Desativar áudio' : 'Ativar áudio'}
              >
                <IconAudio className="w-4 h-4" />
                {userWantsAudio ? 'Áudio on' : 'Áudio off'}
              </button>
            </div>
            <div ref={cropContainerRef} className="h-[190px] flex items-center justify-center bg-black rounded-lg overflow-hidden border border-gray-200 relative max-w-md mx-auto">
              <video ref={videoRef} src={resolveMediaUrl(videoUrl)} className="w-full h-full object-contain rounded-xl" playsInline autoPlay loop preload="auto" muted={!userWantsAudio || !audioOnPreview} />
              <div
                className="absolute z-20 touch-none select-none"
                style={{ ...getCropSquareStyle(), touchAction: 'none' }}
                onMouseDown={handleCropDragStart}
                onTouchStart={(e) => { e.preventDefault(); handleCropDragStart(e); }}
              >
                <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-blue-400" />
                <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-blue-400" />
                <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-blue-400" />
                <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-blue-400" />
              </div>
              {overlayPreviewUrl && (
                <img src={overlayPreviewUrl} alt="Overlay preview" className="absolute pointer-events-none w-full h-full object-contain mix-blend-normal z-15" />
              )}
            </div>
            <Timeline timelineRef={timelineRef} videoDuration={videoDuration} startTime={startTime} endTime={endTime} selectedDuration={selectedDuration} maxSelectableDuration={maxSelectableDuration} getTimelinePosition={getTimelinePosition} onTimelineClick={handleTimelineClick} onStartDrag={handleStartDrag} onEndDrag={handleEndDrag} onRangeDrag={handleRangeDrag} />
            <div className="flex items-center gap-2 w-full">
              <IconZoom className="w-4 h-4 text-gray-500 flex-shrink-0" />
              <input type="range" min="1" max="2.5" step="0.1" value={cropZoom} onChange={(e) => setCropZoom(Number(e.target.value))} className="flex-1 min-w-0 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-500" title="Zoom do crop" />
              <span className="text-xs font-medium text-gray-600 min-w-[2.5rem] flex-shrink-0">{cropZoom.toFixed(1)}x</span>
            </div>
          </div>

          {/* Controles */}
          <div className="space-y-4">
            <label htmlFor="text-overlay" className="block text-xs font-semibold text-gray-700">Texto Overlay (opcional)</label>
            <div className="flex flex-wrap gap-2">
              <input id="text-overlay" type="text" value={overlayText} onChange={(e) => setOverlayText(e.target.value)} placeholder="Digite o texto que aparecerá no vídeo..." className="flex-1 min-w-[200px] px-3 py-2 border border-gray-200 rounded-lg focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm" maxLength={50} />
              <select value={videoSpeed} onChange={(e) => setVideoSpeed(Number(e.target.value))} className="px-3 py-2 border border-gray-200 rounded-lg focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none text-sm bg-white min-w-[5rem]">
                <option value={0.5}>0.5x</option><option value={1}>1x</option><option value={1.25}>1.25x</option><option value={1.5}>1.5x</option><option value={2}>2x</option><option value={2.5}>2.5x</option><option value={3}>3x</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-2">

              <button onClick={handleConvert} disabled={isConverting || !hasContentToConvert} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium flex items-center gap-2">
                {isConverting ? <><IconSpinner className="w-4 h-4" />Convertendo...</> : <><IconSettings className="w-4 h-4" />Converter</>}
              </button>
            </div>
          </div>

          {/* 2. Convertido */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className={`w-7 h-7 rounded text-xs font-semibold flex items-center justify-center ${webmUrl ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-600'}`}>{webmUrl ? <IconCheck className="w-4 h-4" /> : '2'}</span>
                <h3 className="text-sm font-semibold text-gray-800">Convertido {webmUrl && <span className="text-emerald-600 font-normal">— Pronto</span>}</h3>
              </div>
              {webmUrl && (
                <button
                  type="button"
                  onClick={() => setUserWantsAudio((v) => !v)}
                  className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${userWantsAudio ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                  title={userWantsAudio ? 'Desativar áudio' : 'Ativar áudio'}
                >
                  <IconAudio className="w-4 h-4" />
                  {userWantsAudio ? 'Áudio on' : 'Áudio off'}
                </button>
              )}
            </div>
            <div className={`h-[190px] flex items-center justify-center rounded-lg overflow-hidden border max-w-md mx-auto ${webmUrl ? 'bg-black border-gray-200' : 'bg-gray-50 border-gray-200'}`}>
              {webmUrl ? (
                <video src={resolveMediaUrl(webmUrl)} className="w-full h-full object-contain" playsInline autoPlay loop muted={!userWantsAudio || audioOnPreview} />
              ) : (
                <div className="text-center p-8">
                  <div className="w-12 h-12 bg-gray-200 rounded-full flex items-center justify-center mx-auto mb-3"><IconSettings className="w-6 h-6 text-gray-400" /></div>
                  <p className="text-gray-500 text-sm font-medium">Aguardando conversão</p>
                  <p className="text-gray-400 text-xs mt-1">O resultado aparecerá aqui</p>
                </div>
              )}
            </div>
            {webmUrl && (
              <div className="flex flex-wrap items-center gap-2 pt-2">
                <select
                  value={creatingPack ? '__new__' : (selectedPackId || '')}
                  onChange={(e) => {
                    const v = e.target.value
                    setCreatingPack(v === '__new__')
                    setSelectedPackId(v === '__new__' ? '' : v)
                  }}
                  disabled={isSending}
                  className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white min-w-[140px]"
                >
                  <option value="">Nenhum pack</option>
                  {packs.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                  <option value="__new__">Criar novo pack</option>
                </select>
                {creatingPack && (
                  <input
                    type="text"
                    value={newPackName}
                    onChange={(e) => setNewPackName(e.target.value)}
                    placeholder="Nome do pack"
                    disabled={isSending}
                    className="px-3 py-2 border border-gray-200 rounded-lg text-sm min-w-[120px]"
                  />
                )}
                <button onClick={handleSendSticker} disabled={isSending} className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 ${isSending ? 'bg-gray-400 cursor-not-allowed text-white' : 'bg-emerald-600 hover:bg-emerald-700 text-white'}`}>
                  {isSending ? <><IconSpinner className="w-4 h-4" />Enviando...</> : <><IconSend className="w-4 h-4" />Enviar Sticker</>}
                </button>
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={sendAudio} onChange={(e) => setSendAudio(e.target.checked)} disabled={isSending || !audioUrl} className="w-4 h-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer disabled:opacity-50" />
                    <span className={`text-sm flex items-center gap-1.5 ${audioUrl ? 'text-gray-700' : 'text-gray-400'} ${isSending ? 'opacity-50' : ''}`}><IconAudio className="w-4 h-4" />{audioUrl ? 'Enviar áudio junto' : 'Áudio não disponível'}</span>
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-700">Visibilidade:</span>
                    <div className="flex rounded-lg border border-gray-200 p-0.5 bg-gray-50">
                      <button
                        type="button"
                        onClick={() => setIsPublic(true)}
                        disabled={isSending}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors disabled:opacity-50 ${isPublic ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
                      >
                        <IconGlobe className="w-4 h-4" />
                        Público
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsPublic(false)}
                        disabled={isSending}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors disabled:opacity-50 ${!isPublic ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}
                      >
                        <IconLock className="w-4 h-4" />
                        Privado
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {conversionError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg flex items-center gap-2">
              <IconWarning className="w-5 h-5 flex-shrink-0" />
              <p className="text-sm font-medium">Erro: {conversionError}</p>
            </div>
          )}
        </div>
      )}
    </Layout>
  )
}
