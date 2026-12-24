import React from 'react'
import WeightCard from './WeightCard'
import WaterCard from './WaterCard'
import TargetsCard from './TargetsCard'
import NutritionSettings from '../settings/NutritionSettings'

export default function BodyView() {
  return (
    <div className="p-4 space-y-4 max-w-2xl mx-auto w-full">
      <WeightCard />
      <WaterCard />
      <TargetsCard />
      <NutritionSettings />
    </div>
  )
}
