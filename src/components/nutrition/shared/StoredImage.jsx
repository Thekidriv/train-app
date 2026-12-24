import React, { useEffect, useState } from 'react'
import { ImageIcon } from 'lucide-react'
import { getImageURL } from '../../../lib/nutrition/imageStore'

// Shows an image saved with imageStore.saveImage().
// Props: { imageId, className, alt }
// Size and shape come from className (e.g. "w-24 h-24 rounded-xl").
// Object URLs are owned and reused by imageStore (one per image, released
// when the image is deleted), so nothing is created or leaked per render.
export default function StoredImage({ imageId, className = '', alt = '' }) {
  const [state, setState] = useState({ id: null, url: null })

  useEffect(() => {
    let alive = true
    if (!imageId) {
      setState({ id: null, url: null })
      return undefined
    }
    getImageURL(imageId).then((url) => {
      if (alive) setState({ id: imageId, url })
    })
    return () => {
      alive = false
    }
  }, [imageId])

  const url = state.id === imageId ? state.url : null

  if (!url) {
    return (
      <div
        className={`bg-bg-2 flex items-center justify-center text-txt-muted overflow-hidden ${className}`}
        role="img"
        aria-label={alt || 'No image'}
      >
        <ImageIcon size={20} aria-hidden="true" />
      </div>
    )
  }

  return (
    <img
      src={url}
      alt={alt}
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setState({ id: imageId, url: null })}
      className={`object-cover bg-bg-2 ${className}`}
    />
  )
}
