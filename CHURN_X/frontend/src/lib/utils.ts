import type { RiskLevel } from './types'

export const riskColors: Record<RiskLevel, string> = { low: '#38C997', moderate: '#D7A84B', high: '#FF5924' }

export function riskFromProbability(value: number, moderate = 0.35, high = 0.65): RiskLevel {
  return value >= high ? 'high' : value >= moderate ? 'moderate' : 'low'
}

export function formatNumber(value: number, digits = 0) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value)
}

export function formatPercent(value: number, digits = 1) {
  return `${(value * 100).toFixed(digits)}%`
}

export function labelize(value: string) {
  return value.replace(/^(num|cat)__/, '').replaceAll('_', ' ').replace(/([a-z])([A-Z])/g, '$1 $2')
}

export function supportsWebGL() {
  try {
    const canvas = document.createElement('canvas')
    return Boolean(window.WebGLRenderingContext && (canvas.getContext('webgl2') || canvas.getContext('webgl')))
  } catch {
    return false
  }
}

export function downloadBlob(content: string, filename: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}
