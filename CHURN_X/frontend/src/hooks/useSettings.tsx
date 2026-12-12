import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { supportsWebGL } from '../lib/utils'

interface SettingsValue {
  lowPerformance: boolean
  setLowPerformance: (value: boolean) => void
  reducedMotion: boolean
  webgl: boolean
}

const SettingsContext = createContext<SettingsValue | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [lowPerformance, setLowPerformance] = useState(() => localStorage.getItem('churnx-performance') === 'low')
  const [reducedMotion, setReducedMotion] = useState(false)
  const [webgl, setWebgl] = useState(true)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReducedMotion(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    localStorage.setItem('churnx-performance', lowPerformance ? 'low' : 'high')
  }, [lowPerformance])

  useEffect(() => {
    setWebgl(supportsWebGL())
  }, [])

  const value = useMemo(() => ({ lowPerformance, setLowPerformance, reducedMotion, webgl }), [lowPerformance, reducedMotion, webgl])
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings() {
  const value = useContext(SettingsContext)
  if (!value) throw new Error('useSettings must be used inside SettingsProvider')
  return value
}
