// ZXing fallback decoder. Only ever loaded through import() from
// BarcodeScanner.jsx, so the library stays out of the main bundle.
//
// The camera is owned by BarcodeScanner, not by ZXing: we only hand ZXing a
// canvas snapshot of the current frame, so there is nothing here to release.
import { BrowserMultiFormatReader } from '@zxing/browser'
import { BarcodeFormat, DecodeHintType } from '@zxing/library'

const FORMAT_NAMES = {
  [BarcodeFormat.EAN_13]: 'ean_13',
  [BarcodeFormat.EAN_8]: 'ean_8',
  [BarcodeFormat.UPC_A]: 'upc_a',
  [BarcodeFormat.UPC_E]: 'upc_e',
  [BarcodeFormat.CODE_128]: 'code_128',
}

const MAX_WIDTH = 1100

export function createZxingDecoder() {
  const hints = new Map()
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
    BarcodeFormat.CODE_128,
  ])
  hints.set(DecodeHintType.TRY_HARDER, true)
  const reader = new BrowserMultiFormatReader(hints)

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })

  return {
    // Returns [{ rawValue, format }] like the native detector does.
    // Never throws for "nothing found".
    detect(video) {
      const vw = video.videoWidth
      const vh = video.videoHeight
      if (!vw || !vh || !ctx) return []
      // Look at the middle band of the frame, where the guide is. Less to
      // binarise means more frames per second on a phone.
      const sw = Math.round(vw * 0.9)
      const sh = Math.round(vh * 0.5)
      const sx = Math.round((vw - sw) / 2)
      const sy = Math.round((vh - sh) / 2)
      const scale = Math.min(1, MAX_WIDTH / sw)
      const dw = Math.max(1, Math.round(sw * scale))
      const dh = Math.max(1, Math.round(sh * scale))
      if (canvas.width !== dw) canvas.width = dw
      if (canvas.height !== dh) canvas.height = dh
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, dw, dh)
      try {
        const result = reader.decodeFromCanvas(canvas)
        if (!result) return []
        return [
          {
            rawValue: result.getText(),
            format: FORMAT_NAMES[result.getBarcodeFormat()] || '',
          },
        ]
      } catch {
        // NotFound / Checksum / Format: no readable code in this frame.
        return []
      }
    },
    dispose() {
      canvas.width = 0
      canvas.height = 0
    },
  }
}
