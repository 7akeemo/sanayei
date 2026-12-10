import { useEffect, useRef, useState } from 'react'
import { CameraIcon } from './icons.jsx'
import { useLang } from '../LanguageContext.jsx'

export default function SelfieCapture({ onCapture }) {
  const { t } = useLang()
  const cameraRef = useRef(null)
  const mediaRef = useRef(null)
  const [isCameraOn, setIsCameraOn] = useState(false)
  const [previewUrl, setPreviewUrl] = useState('')
  const [captureError, setCaptureError] = useState('')

  function shutCamera() {
    const stream = mediaRef.current
    if (stream) {
      const tracks = stream.getTracks()
      for (const track of tracks) track.stop()
      mediaRef.current = null
    }
    setIsCameraOn(false)
  }

  useEffect(() => {
    return () => shutCamera()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function openCamera() {
    setCaptureError('')
    let stream = null
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
      })
    } catch {
      setCaptureError(t('error.generic'))
      return
    }
    mediaRef.current = stream
    const video = cameraRef.current
    if (video) {
      video.srcObject = stream
      await video.play()
    }
    setIsCameraOn(true)
  }

  function takePhoto() {
    const video = cameraRef.current
    if (!video) return
    const canvas = document.createElement('canvas')
    if (video.videoWidth) {
      canvas.width = video.videoWidth
    } else {
      canvas.width = 640
    }
    if (video.videoHeight) {
      canvas.height = video.videoHeight
    } else {
      canvas.height = 480
    }
    canvas.getContext('2d').drawImage(video, 0, 0)
    canvas.toBlob((blob) => {
      if (!blob) return
      setPreviewUrl(URL.createObjectURL(blob))
      onCapture(blob)
      shutCamera()
    }, 'image/jpeg')
  }

  function onFilePicked(e) {
    const files = e.target.files
    const file = files && files.length > 0 ? files[0] : null
    if (!file) return
    setPreviewUrl(URL.createObjectURL(file))
    onCapture(file)
  }

  let previewArea = <p className="muted">{t('auth.selfie')}</p>
  if (isCameraOn) {
    previewArea = <video ref={cameraRef} playsInline muted />
  } else if (previewUrl) {
    previewArea = <img src={previewUrl} alt="" />
  }

  let cameraButton = (
    <button type="button" className="btn-primary" onClick={openCamera}>
      {previewUrl ? t('auth.retake') : t('auth.takeSelfie')}
    </button>
  )
  if (isCameraOn) {
    cameraButton = (
      <>
        <button type="button" className="btn-primary" onClick={takePhoto}>
          {t('auth.capture')}
        </button>
        <button type="button" className="btn-secondary" onClick={shutCamera}>
          {t('common.cancel')}
        </button>
      </>
    )
  }

  return (
    <div className="selfie-box">
      <CameraIcon size={32} />
      {previewArea}

      {captureError && <p className="form-error">{captureError}</p>}

      <div className="selfie-actions">
        {cameraButton}
        <label className="btn-secondary file-label">
          {t('auth.uploadInstead')}
          <input type="file" accept="image/*" onChange={onFilePicked} hidden />
        </label>
      </div>
    </div>
  )
}
