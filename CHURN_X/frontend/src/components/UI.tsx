import { animate } from 'motion/react'
import { AlertTriangle, ArrowUpRight, LoaderCircle, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useSettings } from '../hooks/useSettings'
import { formatNumber, riskColors } from '../lib/utils'
import type { RiskLevel } from '../lib/types'

export function PageHeader({ index, eyebrow, title, description, action }: { index: string; eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return (
    <header className="mb-10 grid gap-6 border-b border-white/10 pb-8 lg:grid-cols-12 lg:items-end">
      <div className="lg:col-span-8">
        <div className="micro-label mb-5 flex items-center gap-3"><span className="text-signal">{index}</span><span className="h-px w-8 bg-white/20" />{eyebrow}</div>
        <h1 className="display-title text-balance text-5xl md:text-7xl">{title}</h1>
      </div>
      <div className="lg:col-span-4">
        <p className="max-w-md text-sm leading-6 text-[#92969E]">{description}</p>
        {action && <div className="mt-5">{action}</div>}
      </div>
    </header>
  )
}

export function SectionHeading({ index, title, note, action }: { index?: string; title: string; note?: string; action?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div>
        {index && <div className="micro-label mb-2 text-signal">{index}</div>}
        <h2 className="font-display text-2xl font-medium tracking-[-.03em]">{title}</h2>
        {note && <p className="mt-2 max-w-2xl text-xs leading-5 text-[#858990]">{note}</p>}
      </div>
      {action}
    </div>
  )
}

export function LoadingState({ label = 'Reading verified data' }: { label?: string }) {
  return <div className="panel flex min-h-64 flex-col items-center justify-center gap-4" role="status"><LoaderCircle className="animate-spin text-signal" size={22} /><span className="micro-label">{label}</span><div className="h-px w-40 overflow-hidden bg-white/10"><div className="h-full w-1/2 animate-pulse bg-signal" /></div></div>
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  const trainingNeeded = message.toLowerCase().includes('train')
  return (
    <div className="panel flex min-h-56 flex-col items-start justify-center gap-4 p-7" role="alert">
      <AlertTriangle className="text-amber" size={22} />
      <div><div className="micro-label mb-2">Data unavailable</div><p className="max-w-xl text-sm leading-6 text-[#B4B6BA]">{message}</p></div>
      <div className="flex gap-3">{retry && <button className="button-secondary" onClick={retry}><RotateCcw size={14} />Retry</button>}{trainingNeeded && <Link to="/reactor" className="button-primary">Open ML reactor<ArrowUpRight size={14} /></Link>}</div>
    </div>
  )
}

export function MetricCounter({ value, digits = 0, suffix = '', className = '' }: { value: number; digits?: number; suffix?: string; className?: string }) {
  const [display, setDisplay] = useState(0)
  const { reducedMotion } = useSettings()
  useEffect(() => {
    if (reducedMotion) { setDisplay(value); return }
    const controls = animate(0, value, { duration: 1.1, ease: [0.16, 1, 0.3, 1], onUpdate: setDisplay })
    return () => controls.stop()
  }, [value, reducedMotion])
  return <span className={className}>{formatNumber(display, digits)}{suffix}</span>
}

export function Magnetic({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null)
  const { reducedMotion, lowPerformance } = useSettings()
  function move(event: React.PointerEvent<HTMLSpanElement>) {
    if (reducedMotion || lowPerformance || !ref.current) return
    const bounds = ref.current.getBoundingClientRect()
    ref.current.style.transform = `translate(${(event.clientX - bounds.left - bounds.width / 2) * 0.08}px, ${(event.clientY - bounds.top - bounds.height / 2) * 0.08}px)`
  }
  function reset() { if (ref.current) ref.current.style.transform = 'translate(0,0)' }
  return <span ref={ref} onPointerMove={move} onPointerLeave={reset} className="inline-block transition-transform duration-200">{children}</span>
}

export function Button({ children, variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' }) {
  return <Magnetic><button className={`button-${variant} ${className}`} {...props}>{children}</button></Magnetic>
}

export function RiskBadge({ risk }: { risk: RiskLevel }) {
  return <span className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider" style={{ color: riskColors[risk] }}><span className="h-1.5 w-1.5" style={{ background: riskColors[risk] }} />{risk}</span>
}

export function Definition({ label, value, mono = true }: { label: string; value: ReactNode; mono?: boolean }) {
  return <div className="border-b border-white/[.07] py-3"><dt className="micro-label mb-1">{label}</dt><dd className={`text-sm text-[#D2D3D5] ${mono ? 'font-mono' : ''}`}>{value}</dd></div>
}

export function EmptyState({ title, detail }: { title: string; detail: string }) {
  return <div className="panel flex min-h-48 flex-col items-center justify-center p-8 text-center"><div className="font-display text-xl">{title}</div><p className="mt-2 max-w-md text-xs leading-5 text-muted">{detail}</p></div>
}
