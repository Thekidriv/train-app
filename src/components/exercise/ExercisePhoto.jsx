// src/components/exercise/ExercisePhoto.jsx
// How an exercise looks, anywhere in the app.
//
//   <ExerciseThumb>  square list thumbnail
//   <ExerciseHero>   3:2 start/finish photo pair that crossfades between the
//                    two positions, so the movement reads at a glance
//
// Exercises without a photo (custom movements, the odd one the photo set
// doesn't cover) get a tile in their muscle group's colour instead, so a
// list never has holes in it.

import React, { useEffect, useState } from 'react'
import { Dumbbell } from 'lucide-react'
import { exerciseInfo, photoUrl, thumbUrl, GROUP_COLOR } from '../../lib/exercises'

function Fallback({ info, iconSize, className = '' }) {
  const color = GROUP_COLOR[info.muscleGroup] || GROUP_COLOR.Other
  return (
    <div
      className={`flex items-center justify-center ${className}`}
      style={{ background: `linear-gradient(135deg, ${color}38, ${color}12)`, color }}
      aria-hidden="true"
    >
      <Dumbbell size={iconSize} strokeWidth={2.2} />
    </div>
  )
}

export function ExerciseThumb({ name, size = 44, className = '' }) {
  const info = exerciseInfo(name)
  const [failed, setFailed] = useState(false)
  const box = { width: size, height: size }
  const shape = `rounded-lg overflow-hidden flex-shrink-0 bg-bg-2 ${className}`
  if (!info.img || failed) {
    return <div className={shape} style={box}><Fallback info={info} iconSize={size * 0.42} className="w-full h-full" /></div>
  }
  return (
    <div className={shape} style={box}>
      <img
        src={thumbUrl(info.img)}
        alt=""
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover"
      />
    </div>
  )
}

const FRAME_MS = 1400

export function ExerciseHero({ name, animate = true, aspect = '3 / 2', className = '', children }) {
  const info = exerciseInfo(name)
  const [frame, setFrame] = useState(0)
  const [failed, setFailed] = useState(false)
  const frames = info.frames
  const moving = animate && frames.length > 1

  useEffect(() => {
    setFrame(0)
    setFailed(false)
  }, [info.img])

  useEffect(() => {
    if (!moving) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const id = setInterval(() => setFrame(f => (f + 1) % frames.length), FRAME_MS)
    return () => clearInterval(id)
  }, [moving, frames.length, info.img])

  return (
    <div className={`relative overflow-hidden bg-bg-2 ${className}`} style={{ aspectRatio: aspect }}>
      {info.img && !failed ? (
        frames.map((f, i) => (
          <img
            key={f}
            src={photoUrl(info.img, f)}
            alt={i === 0 ? `${name} demonstration` : ''}
            decoding="async"
            onError={() => setFailed(true)}
            className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500"
            style={{ opacity: i === frame ? 1 : 0 }}
          />
        ))
      ) : (
        <Fallback info={info} iconSize={56} className="absolute inset-0" />
      )}
      {frames.length > 1 && !failed && (
        <div className="absolute top-2.5 right-2.5 flex gap-1">
          {frames.map((f, i) => (
            <span
              key={f}
              className={`h-1 rounded-full transition-all duration-300 ${i === frame ? 'w-4 bg-white' : 'w-1.5 bg-white/40'}`}
            />
          ))}
        </div>
      )}
      {children}
    </div>
  )
}
