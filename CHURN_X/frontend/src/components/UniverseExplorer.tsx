import { scaleLinear } from 'd3'
import { Box, Filter, MousePointer2, Rotate3D, X } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import type { ThreeEvent } from '@react-three/fiber'
import { api } from '../lib/api'
import { useApi } from '../hooks/useApi'
import { useSettings } from '../hooks/useSettings'
import type { UniversePoint } from '../lib/types'
import { formatPercent, riskColors, riskFromProbability } from '../lib/utils'
import CustomerDetail from './CustomerDetail'
import { EmptyState, ErrorState, LoadingState } from './UI'

const UniverseScene = lazy(() => import('./scenes/UniverseScene'))

function Scatter2D({ points, moderate, high, onSelect, onHover }: { points: UniversePoint[]; moderate: number; high: number; onSelect: (point: UniversePoint) => void; onHover: (point: UniversePoint | null, x?: number, y?: number) => void }) {
  const x = scaleLinear().domain([0, Math.max(72, ...points.map(point => point.tenure))]).range([58, 860])
  const y = scaleLinear().domain([0, Math.max(120, ...points.map(point => point.MonthlyCharges))]).range([450, 30])
  return <svg viewBox="0 0 900 500" className="h-full min-h-[380px] w-full bg-[#090A0C]" role="img" aria-label={`Two-dimensional scatterplot of ${points.length} customers. Horizontal axis tenure in months; vertical axis monthly charges in dollars. Color shows estimated churn risk.`}>
    <title>Customer tenure and monthly charges colored by model-estimated churn risk</title>
    {[0, 18, 36, 54, 72].map(value => <g key={value}><line x1={x(value)} x2={x(value)} y1={30} y2={450} stroke="#202227" /><text x={x(value)} y={474} textAnchor="middle" fill="#777B84" fontSize="10" fontFamily="JetBrains Mono">{value}</text></g>)}
    {[0, 30, 60, 90, 120].map(value => <g key={value}><line x1={58} x2={860} y1={y(value)} y2={y(value)} stroke="#202227" /><text x={45} y={y(value) + 3} textAnchor="end" fill="#777B84" fontSize="10" fontFamily="JetBrains Mono">${value}</text></g>)}
    <text x={459} y={494} textAnchor="middle" fill="#92969E" fontSize="10" fontFamily="JetBrains Mono">TENURE / MONTHS</text>
    <text x={15} y={240} textAnchor="middle" fill="#92969E" fontSize="10" fontFamily="JetBrains Mono" transform={`rotate(-90 15 240)`}>MONTHLY CHARGES</text>
    {points.map(point => <circle key={point.customerID} cx={x(point.tenure)} cy={y(point.MonthlyCharges)} r={3.2} fill={riskColors[riskFromProbability(point.churn_probability, moderate, high)]} fillOpacity={.72} className="cursor-crosshair transition-all duration-300 hover:r-[6]" tabIndex={-1} onClick={() => onSelect(point)} onPointerEnter={event => onHover(point, event.clientX, event.clientY)} onPointerLeave={() => onHover(null)}><title>{`${point.customerID}: ${formatPercent(point.churn_probability)} estimated churn; ${point.tenure} months; $${point.MonthlyCharges}`}</title></circle>)}
  </svg>
}

export default function UniverseExplorer({ compact = false }: { compact?: boolean }) {
  const { data, loading, error, reload } = useApi(api.universe, [])
  const { lowPerformance, webgl } = useSettings()
  const [mode, setMode] = useState<'3d' | '2d'>(webgl && !lowPerformance ? '3d' : '2d')
  const [contract, setContract] = useState('All')
  const [service, setService] = useState('All')
  const [risk, setRisk] = useState('All')
  const [moderate, setModerate] = useState(.35)
  const [high, setHigh] = useState(.65)
  const [selected, setSelected] = useState<UniversePoint | null>(null)
  const [hover, setHover] = useState<{ point: UniversePoint; x: number; y: number } | null>(null)
  const points = useMemo(() => data?.points ?? [], [data])
  const contracts = useMemo(() => [...new Set(points.map(point => point.Contract))].sort(), [points])
  const services = useMemo(() => [...new Set(points.map(point => point.InternetService))].sort(), [points])
  const filtered = useMemo(() => points.filter(point => {
    const pointRisk = riskFromProbability(point.churn_probability, moderate, high)
    return (contract === 'All' || point.Contract === contract) && (service === 'All' || point.InternetService === service) && (risk === 'All' || pointRisk === risk)
  }), [points, contract, service, risk, moderate, high])
  const visibleIds = useMemo(() => new Set(filtered.map(point => point.customerID)), [filtered])
  const keyboardPoints = useMemo(() => [...filtered].sort((a, b) => b.churn_probability - a.churn_probability).slice(0, 100), [filtered])

  if (loading) return <LoadingState label="Projecting model-derived customer coordinates" />
  if (error || !data) return <ErrorState message={error ?? 'Universe unavailable'} retry={reload} />

  function hover3D(point: UniversePoint | null, event?: ThreeEvent<PointerEvent>) {
    setHover(point ? { point, x: event?.clientX ?? 0, y: event?.clientY ?? 0 } : null)
  }
  function hover2D(point: UniversePoint | null, x?: number, y?: number) { setHover(point ? { point, x: x ?? 0, y: y ?? 0 } : null) }
  function reset() { setContract('All'); setService('All'); setRisk('All'); setModerate(.35); setHigh(.65) }

  return <section aria-label="Interactive customer universe">
    <div className="mb-4 flex flex-wrap items-end gap-3 border-y border-white/10 py-4">
      <div className="mr-2 flex items-center gap-2"><Filter size={13} className="text-signal" /><span className="micro-label">Live filters</span></div>
      <label><span className="sr-only">Contract type</span><select className="field !min-h-9 !w-auto !py-1 font-mono text-[10px]" value={contract} onChange={event => setContract(event.target.value)}><option value="All">All contracts</option>{contracts.map(value => <option key={value}>{value}</option>)}</select></label>
      <label><span className="sr-only">Internet service</span><select className="field !min-h-9 !w-auto !py-1 font-mono text-[10px]" value={service} onChange={event => setService(event.target.value)}><option value="All">All services</option>{services.map(value => <option key={value}>{value}</option>)}</select></label>
      <label><span className="sr-only">Risk category</span><select className="field !min-h-9 !w-auto !py-1 font-mono text-[10px]" value={risk} onChange={event => setRisk(event.target.value)}><option value="All">All risk bands</option><option value="low">Low risk</option><option value="moderate">Moderate risk</option><option value="high">High risk</option></select></label>
      <button className="button-ghost !min-h-9" onClick={() => setRisk(risk === 'high' ? 'All' : 'high')}><span className="h-1.5 w-1.5 bg-signal" />{risk === 'high' ? 'Show all' : 'Isolate high risk'}</button>
      <button className="button-ghost !min-h-9" onClick={reset}><X size={12} />Reset</button>
      <div className="ml-auto flex border border-white/15"><button onClick={() => setMode('3d')} disabled={!webgl} className={`flex items-center gap-2 px-3 py-2 font-mono text-[10px] ${mode === '3d' ? 'bg-titanium text-obsidian' : 'text-muted'}`} aria-pressed={mode === '3d'}><Rotate3D size={13} />3D</button><button onClick={() => setMode('2d')} className={`flex items-center gap-2 px-3 py-2 font-mono text-[10px] ${mode === '2d' ? 'bg-titanium text-obsidian' : 'text-muted'}`} aria-pressed={mode === '2d'}><Box size={13} />2D accessible</button></div>
    </div>
    <div className={`grid gap-4 ${selected && !compact ? 'xl:grid-cols-12' : ''}`}>
      <div className={selected && !compact ? 'xl:col-span-9' : ''}>
        <div className="panel relative overflow-hidden" style={{ height: compact ? 520 : 650 }}>
          <div className="absolute left-4 top-4 z-10 pointer-events-none"><div className="micro-label">Analytical projection / {filtered.length.toLocaleString()} visible</div><div className="mt-1 font-mono text-[9px] text-[#5F636B]">X tenure · Y monthly charges · Z probability</div></div>
          <div className="absolute bottom-4 left-4 z-10 flex gap-4 bg-[#090A0C]/80 py-1 font-mono text-[9px]"><span className="text-emerald">● Low &lt;{moderate.toFixed(2)}</span><span className="text-amber">● Moderate</span><span className="text-signal">● High ≥{high.toFixed(2)}</span></div>
          <div className="absolute bottom-4 right-4 z-10 hidden items-center gap-2 text-[#656970] md:flex"><MousePointer2 size={12} /><span className="micro-label">Drag rotate · scroll zoom · click inspect</span></div>
          {filtered.length === 0 ? <EmptyState title="No customers in this filter" detail="Reset the filters or widen the configurable risk bands." /> : mode === '3d' && webgl ? <Suspense fallback={<LoadingState label="Initializing instanced customer geometry" />}><UniverseScene points={points} visibleIds={visibleIds} moderate={moderate} high={high} onSelect={setSelected} onHover={hover3D} /></Suspense> : <Scatter2D points={filtered} moderate={moderate} high={high} onSelect={setSelected} onHover={hover2D} />}
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
          <p className="max-w-3xl text-[10px] leading-4 text-[#6E727A]">{data.note} Exploration predictions include training rows and are not generalization metrics. Spatial proximity has no cluster interpretation.</p>
          <label className="min-w-64"><span className="field-label">Keyboard explorer / top 100 visible by risk</span><select className="field !min-h-9 !py-1 font-mono text-[10px]" value={selected && keyboardPoints.some(point => point.customerID === selected.customerID) ? selected.customerID : ''} onChange={event => { const point = points.find(item => item.customerID === event.target.value); if (point) setSelected(point) }}><option value="">Select a customer…</option>{keyboardPoints.map(point => <option key={point.customerID} value={point.customerID}>{point.customerID} / {formatPercent(point.churn_probability)}</option>)}</select></label>
        </div>
      </div>
      {selected && !compact && <div className="xl:col-span-3"><CustomerDetail customerId={selected.customerID} close={() => setSelected(null)} /></div>}
    </div>
    {selected && compact && <div className="mt-4 grid md:grid-cols-2"><CustomerDetail customerId={selected.customerID} close={() => setSelected(null)} /></div>}
    <details className="mt-4 border-y border-white/10 py-3"><summary className="cursor-pointer font-mono text-[10px] uppercase tracking-wider text-muted">Configure risk bands & encoding</summary><div className="grid gap-6 pt-5 md:grid-cols-3"><label><span className="field-label">Moderate threshold / {moderate.toFixed(2)}</span><input className="w-full" type="range" min="0.1" max={high - .05} step="0.05" value={moderate} onChange={event => setModerate(Number(event.target.value))} /></label><label><span className="field-label">High threshold / {high.toFixed(2)}</span><input className="w-full" type="range" min={moderate + .05} max="0.95" step="0.05" value={high} onChange={event => setHigh(Number(event.target.value))} /></label><dl className="font-mono text-[10px] leading-5 text-muted">{Object.entries(data.encoding).map(([axis, label]) => <div key={axis}><dt className="inline text-signal">{axis.toUpperCase()}: </dt><dd className="inline">{label}</dd></div>)}</dl></div></details>
    {hover && <div className="pointer-events-none fixed z-[80] w-56 border border-white/20 bg-[#0C0D10] p-3 shadow-2xl" style={{ left: Math.min(hover.x + 16, window.innerWidth - 240), top: Math.min(hover.y + 16, window.innerHeight - 150) }}><div className="font-mono text-xs">{hover.point.customerID}</div><div className="mt-2 font-display text-2xl" style={{ color: riskColors[riskFromProbability(hover.point.churn_probability, moderate, high)] }}>{formatPercent(hover.point.churn_probability)}</div><div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[9px] text-muted"><span>{hover.point.tenure} months</span><span>${hover.point.MonthlyCharges.toFixed(2)}/mo</span><span className="col-span-2">{hover.point.Contract}</span></div></div>}
  </section>
}
