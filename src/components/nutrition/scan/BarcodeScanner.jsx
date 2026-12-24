import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  X,
  Flashlight,
  FlashlightOff,
  SwitchCamera,
  Keyboard,
  CameraOff,
  ShieldAlert,
  TriangleAlert,
  Check,
  Loader2,
  RotateCw,
} from 'lucide-react'
import { normalizeBarcode } from './barcode'

// Props: { open, onClose, onDetected(code) }
//
// onDetected fires at most once each time `open` goes true, with digits only
// (see normalizeBarcode in ./barcode.js for the canonical form). The scanner
// never closes itself: the parent sets open to false.

const RETAIL_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e']
const NATIVE_INTERVAL = 90
const ZXING_INTERVAL = 50
// ZXing reads 1D codes from single pixel rows, so ask for the same answer
// twice before trusting it. The platform detector is solid on one read.
const ZXING_CONFIRMATIONS = 2

async function createNativeDecoder() {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) return null
  try {
    const supported = await window.BarcodeDetector.getSupportedFormats()
    if (!RETAIL_FORMATS.every((f) => supported.includes(f))) return null
    const formats = supported.includes('code_128')
      ? [...RETAIL_FORMATS, 'code_128']
      : RETAIL_FORMATS
    const detector = new window.BarcodeDetector({ formats })
    return {
      kind: 'native',
      detect: (video) => detector.detect(video),
      dispose() {},
    }
  } catch {
    return null
  }
}

async function createFallbackDecoder() {
  const mod = await import('./zxingDecoder.js')
  const decoder = mod.createZxingDecoder()
  return { kind: 'zxing', detect: async (video) => decoder.detect(video), dispose: decoder.dispose }
}

function classifyCameraError(err) {
  const name = err?.name || ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'denied'
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return 'nocamera'
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return 'busy'
  }
  return 'error'
}

const SAFE_TOP = { paddingTop: 'max(env(safe-area-inset-top), 12px)' }
const SAFE_BOTTOM = { paddingBottom: 'max(env(safe-area-inset-bottom), 16px)' }

export default function BarcodeScanner({ open, onClose, onDetected }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const decoderRef = useRef(null)
  const timerRef = useRef(null)
  const sessionRef = useRef(0)
  const firedRef = useRef(false)
  const openRef = useRef(open)
  const manualRef = useRef(false)
  const pausedRef = useRef(false)
  const onDetectedRef = useRef(onDetected)
  onDetectedRef.current = onDetected
  openRef.current = open

  // idle | requesting | scanning | found | denied | nocamera | insecure |
  // unsupported | busy | error
  const [status, setStatus] = useState('idle')
  const [foundCode, setFoundCode] = useState('')
  const [torchAvailable, setTorchAvailable] = useState(false)
  const [torchOn, setTorchOn] = useState(false)
  const [cameras, setCameras] = useState([])
  const [manualOpen, setManualOpen] = useState(false)
  const [manualValue, setManualValue] = useState('')
  const [manualError, setManualError] = useState('')
  manualRef.current = manualOpen

  // Release everything. Safe to call any number of times.
  const stop = useCallback(({ keepFrame = false } = {}) => {
    sessionRef.current += 1
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    const video = videoRef.current
    if (video) {
      try {
        video.pause()
      } catch {
        /* ignore */
      }
    }
    const stream = streamRef.current
    streamRef.current = null
    if (stream) {
      stream.getTracks().forEach((t) => {
        try {
          t.stop()
        } catch {
          /* ignore */
        }
      })
    }
    if (video && !keepFrame) {
      video.srcObject = null
      video.removeAttribute('src')
    }
    const decoder = decoderRef.current
    decoderRef.current = null
    if (decoder) {
      try {
        decoder.dispose()
      } catch {
        /* ignore */
      }
    }
    setTorchOn(false)
    setTorchAvailable(false)
  }, [])

  const fire = useCallback(
    (code) => {
      if (firedRef.current || !openRef.current) return
      firedRef.current = true
      try {
        navigator.vibrate?.(60)
      } catch {
        /* ignore */
      }
      setFoundCode(code)
      setManualOpen(false)
      setStatus('found')
      stop({ keepFrame: true })
      onDetectedRef.current?.(code)
    },
    [stop],
  )

  const start = useCallback(
    async (deviceId) => {
      stop()
      const session = sessionRef.current
      const stale = () => session !== sessionRef.current

      if (typeof window === 'undefined') return
      if (window.isSecureContext === false) {
        setStatus('insecure')
        return
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('unsupported')
        return
      }

      setStatus('requesting')
      const size = { width: { ideal: 1920 }, height: { ideal: 1080 } }
      let stream
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: deviceId
            ? { deviceId: { exact: deviceId }, ...size }
            : { facingMode: { ideal: 'environment' }, ...size },
        })
      } catch (err) {
        if (!stale()) setStatus(classifyCameraError(err))
        return
      }
      if (stale()) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      streamRef.current = stream

      const video = videoRef.current
      const track = stream.getVideoTracks()[0]
      if (!video || !track) {
        stop()
        setStatus('error')
        return
      }
      track.addEventListener('ended', () => {
        // The OS took the camera away (call, backgrounding, another app).
        if (stale() || firedRef.current) return
        stop()
        setStatus('busy')
      })

      video.srcObject = stream
      try {
        await video.play()
      } catch {
        // Autoplay can reject when the element is replaced mid-play. The
        // muted + playsInline attributes cover the normal case.
      }
      if (stale()) return

      const readTorch = () => {
        try {
          return !!track.getCapabilities?.().torch
        } catch {
          return false
        }
      }
      setTorchAvailable(readTorch())
      // Android Chrome fills in capabilities a moment after the track starts.
      setTimeout(() => {
        if (!stale()) setTorchAvailable(readTorch())
      }, 700)

      try {
        const devices = await navigator.mediaDevices.enumerateDevices()
        if (stale()) return
        setCameras(devices.filter((d) => d.kind === 'videoinput' && d.deviceId))
      } catch {
        /* a single camera is assumed */
      }

      let decoder = await createNativeDecoder()
      if (stale()) return
      if (!decoder) {
        try {
          decoder = await createFallbackDecoder()
        } catch {
          if (!stale()) {
            stop()
            setStatus('error')
          }
          return
        }
        if (stale()) {
          decoder.dispose()
          return
        }
      }
      decoderRef.current = decoder
      setStatus('scanning')

      let candidate = ''
      let hits = 0
      let failures = 0

      const tick = async () => {
        timerRef.current = null
        if (stale()) return
        let current = decoderRef.current
        if (!current) return
        const ready =
          video.readyState >= 2 && video.videoWidth > 0 && !manualRef.current && !pausedRef.current

        if (ready) {
          let results = []
          try {
            results = (await current.detect(video)) || []
            failures = 0
          } catch {
            failures += 1
            // A detector that exists but cannot run (seen on some desktop
            // builds): move to ZXing for the rest of this session.
            if (current.kind === 'native' && failures >= 3) {
              try {
                const fallback = await createFallbackDecoder()
                if (stale()) {
                  fallback.dispose()
                  return
                }
                decoderRef.current = fallback
                current = fallback
                failures = 0
              } catch {
                if (!stale()) {
                  stop()
                  setStatus('error')
                }
                return
              }
            }
          }
          if (stale()) return

          let read = null
          for (const r of results) {
            const n = normalizeBarcode(r?.rawValue, r?.format)
            if (n.ok) {
              read = n.code
              break
            }
          }
          if (read) {
            if (read === candidate) hits += 1
            else {
              candidate = read
              hits = 1
            }
            const needed = current.kind === 'zxing' ? ZXING_CONFIRMATIONS : 1
            if (hits >= needed) {
              fire(read)
              return
            }
          }
        }
        timerRef.current = setTimeout(
          tick,
          current.kind === 'zxing' ? ZXING_INTERVAL : NATIVE_INTERVAL,
        )
      }
      tick()
    },
    [stop, fire],
  )

  // Open / close / unmount. The cleanup is the only place the camera needs to
  // be released for all three.
  useEffect(() => {
    if (!open) return undefined
    firedRef.current = false
    pausedRef.current = false
    setFoundCode('')
    setManualOpen(false)
    setManualValue('')
    setManualError('')
    setCameras([])
    start()
    return () => {
      stop()
      setStatus('idle')
    }
  }, [open, start, stop])

  // Give the camera back while the app is in the background, and pick it up
  // again on return (iOS ends the stream anyway).
  useEffect(() => {
    if (!open) return undefined
    const onVisibility = () => {
      if (firedRef.current) return
      if (document.hidden) {
        if (streamRef.current) {
          pausedRef.current = true
          stop()
          setStatus('idle')
        }
      } else if (pausedRef.current) {
        pausedRef.current = false
        start()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [open, start, stop])

  useEffect(() => {
    if (!open) return undefined
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      if (manualRef.current) setManualOpen(false)
      else onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0]
    if (!track) return
    const next = !torchOn
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] })
      setTorchOn(next)
    } catch {
      setTorchAvailable(false)
    }
  }

  const switchCamera = () => {
    if (cameras.length < 2) return
    const currentId = streamRef.current?.getVideoTracks()[0]?.getSettings?.().deviceId
    const index = cameras.findIndex((c) => c.deviceId === currentId)
    const next = cameras[(index + 1) % cameras.length]
    start(next.deviceId)
  }

  const submitManual = (e) => {
    e?.preventDefault?.()
    const result = normalizeBarcode(manualValue)
    if (!result.ok) {
      setManualError(result.error)
      return
    }
    setManualError('')
    fire(result.code)
  }

  if (!open || typeof document === 'undefined') return null

  const scanning = status === 'scanning'
  const live = scanning || status === 'requesting' || status === 'idle'
  const problem = PROBLEMS[status]

  return createPortal(
    <div
      className="fixed inset-0 z-[70] bg-black text-white select-none overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Scan barcode"
    >
      <video
        ref={videoRef}
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
          scanning || status === 'found' ? 'opacity-100' : 'opacity-0'
        }`}
        playsInline
        muted
        autoPlay
        disablePictureInPicture
        aria-hidden="true"
      />

      {/* Framing guide */}
      {live && !manualOpen && (
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 pointer-events-none">
          <div className="relative w-full max-w-sm aspect-[5/3] rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]">
            <span className="absolute -top-px -left-px w-9 h-9 border-t-4 border-l-4 border-white rounded-tl-2xl" />
            <span className="absolute -top-px -right-px w-9 h-9 border-t-4 border-r-4 border-white rounded-tr-2xl" />
            <span className="absolute -bottom-px -left-px w-9 h-9 border-b-4 border-l-4 border-white rounded-bl-2xl" />
            <span className="absolute -bottom-px -right-px w-9 h-9 border-b-4 border-r-4 border-white rounded-br-2xl" />
            {scanning ? (
              <span className="absolute left-5 right-5 top-1/2 h-0.5 -translate-y-1/2 rounded-full bg-accent animate-pulse" />
            ) : (
              <span className="absolute inset-0 flex items-center justify-center">
                <Loader2 size={28} className="animate-spin text-white/80" />
              </span>
            )}
          </div>
          <p className="relative mt-5 text-center text-sm text-white/90" aria-live="polite">
            {scanning
              ? 'Line up the barcode inside the frame. Hold steady.'
              : 'Starting camera. Allow access if your browser asks.'}
          </p>
        </div>
      )}

      {/* Successful read */}
      {status === 'found' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 px-6 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-success">
            <Check size={34} strokeWidth={3} />
          </span>
          <p className="text-lg font-semibold">Barcode read</p>
          <p className="font-mono text-base tracking-wider text-txt-secondary">{foundCode}</p>
        </div>
      )}

      {/* Camera problems */}
      {problem && !manualOpen && (
        <div className="absolute inset-0 flex items-center justify-center overflow-y-auto bg-bg px-6 py-24">
          <div className="w-full max-w-sm text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-bg-2 text-txt-secondary">
              <problem.Icon size={30} />
            </span>
            <h2 className="mt-4 text-lg font-semibold">{problem.title}</h2>
            <p className="mt-2 text-sm text-txt-secondary">{problem.body}</p>
            {problem.steps && (
              <ul className="mt-4 space-y-2 rounded-xl bg-bg-1 border border-bg-3 p-4 text-left text-sm text-txt-secondary">
                {problem.steps.map((s) => (
                  <li key={s.label}>
                    <span className="font-medium text-white">{s.label}: </span>
                    {s.text}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-6 space-y-3">
              <button
                type="button"
                onClick={() => setManualOpen(true)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 font-semibold text-white active:bg-accent-dark"
              >
                <Keyboard size={18} />
                Type the barcode
              </button>
              {problem.retry && (
                <button
                  type="button"
                  onClick={() => start()}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-bg-2 px-4 font-medium text-white active:bg-bg-3"
                >
                  <RotateCw size={18} />
                  Try again
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Top bar */}
      <div
        className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pb-3 bg-gradient-to-b from-black/70 to-transparent"
        style={SAFE_TOP}
      >
        <h1 className="text-base font-semibold">Scan barcode</h1>
        <button
          type="button"
          onClick={() => onClose?.()}
          aria-label="Close scanner"
          className="flex h-11 w-11 items-center justify-center rounded-full bg-black/50 backdrop-blur active:bg-black/70"
        >
          <X size={22} />
        </button>
      </div>

      {/* Bottom controls */}
      {live && !manualOpen && (
        <div
          className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 px-5 pt-10 bg-gradient-to-t from-black/80 to-transparent"
          style={SAFE_BOTTOM}
        >
          <div className="w-12">
            {torchAvailable && (
              <button
                type="button"
                onClick={toggleTorch}
                aria-label={torchOn ? 'Turn light off' : 'Turn light on'}
                aria-pressed={torchOn}
                className={`flex h-12 w-12 items-center justify-center rounded-full backdrop-blur ${
                  torchOn ? 'bg-white text-black' : 'bg-white/15 text-white active:bg-white/25'
                }`}
              >
                {torchOn ? <Flashlight size={22} /> : <FlashlightOff size={22} />}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-white/15 px-5 text-sm font-medium backdrop-blur active:bg-white/25"
          >
            <Keyboard size={18} />
            Type the barcode
          </button>
          <div className="w-12">
            {cameras.length > 1 && scanning && (
              <button
                type="button"
                onClick={switchCamera}
                aria-label="Switch camera"
                className="flex h-12 w-12 items-center justify-center rounded-full bg-white/15 backdrop-blur active:bg-white/25"
              >
                <SwitchCamera size={22} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Manual entry. Sits at the top so the phone keyboard never covers it. */}
      {manualOpen && status !== 'found' && (
        <div
          className="absolute inset-0 flex items-start justify-center bg-black/60 px-4"
          style={{ paddingTop: 'calc(max(env(safe-area-inset-top), 12px) + 64px)' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setManualOpen(false)
          }}
        >
          <form
            onSubmit={submitManual}
            noValidate
            className="w-full max-w-sm rounded-2xl bg-bg-1 border border-bg-3 p-4 select-text"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Type the barcode</h2>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                aria-label="Close manual entry"
                className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full text-txt-secondary active:bg-bg-2"
              >
                <X size={20} />
              </button>
            </div>
            <p className="mt-1 text-sm text-txt-secondary">
              Enter the numbers printed under the bars, including the small ones at each end.
            </p>
            <input
              autoFocus
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
              maxLength={24}
              aria-label="Barcode number"
              aria-invalid={!!manualError}
              placeholder="0 12345 67890 5"
              value={manualValue}
              onChange={(e) => {
                setManualValue(e.target.value.replace(/[^\d\s-]/g, ''))
                if (manualError) setManualError('')
              }}
              className={`mt-3 h-12 w-full rounded-xl bg-bg-2 px-4 font-mono text-base tracking-wider text-white placeholder:text-txt-muted outline-none border ${
                manualError ? 'border-danger' : 'border-bg-3 focus:border-accent'
              }`}
            />
            <p className="mt-2 min-h-[20px] text-sm text-danger" role="alert">
              {manualError}
            </p>
            <button
              type="submit"
              disabled={!manualValue.trim()}
              className="mt-1 flex min-h-[48px] w-full items-center justify-center rounded-xl bg-accent px-4 font-semibold text-white active:bg-accent-dark disabled:opacity-40"
            >
              Look up
            </button>
          </form>
        </div>
      )}
    </div>,
    document.body,
  )
}

const PROBLEMS = {
  denied: {
    Icon: ShieldAlert,
    title: 'Camera access is blocked',
    body: 'Allow the camera for this site, then try again. You can also type the barcode.',
    steps: [
      {
        label: 'iPhone',
        text: 'tap the page menu in the address bar, then Website Settings, and set Camera to Allow. For the Home Screen app: Settings, Apps, Safari, Camera.',
      },
      {
        label: 'Android',
        text: 'tap the icon left of the address, then Permissions, and turn Camera on.',
      },
    ],
    retry: true,
  },
  nocamera: {
    Icon: CameraOff,
    title: 'No camera found',
    body: 'This device does not seem to have a camera the browser can use. Type the barcode instead.',
    retry: true,
  },
  insecure: {
    Icon: ShieldAlert,
    title: 'Camera needs a secure page',
    body: 'Browsers only allow the camera on https pages. Open the app from its https address, or type the barcode.',
    retry: false,
  },
  unsupported: {
    Icon: CameraOff,
    title: 'Camera is not available here',
    body: 'This browser does not let web pages use the camera. Try Safari or Chrome, or type the barcode.',
    retry: false,
  },
  busy: {
    Icon: TriangleAlert,
    title: 'Camera stopped',
    body: 'Another app may be using the camera, or the phone paused it. Close other camera apps and try again.',
    retry: true,
  },
  error: {
    Icon: TriangleAlert,
    title: 'Scanner could not start',
    body: 'Something went wrong starting the camera or loading the scanner. Check your connection and try again, or type the barcode.',
    retry: true,
  },
}
