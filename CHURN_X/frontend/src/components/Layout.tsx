import { Activity, Atom, BarChart3, CircleGauge, Database, FlaskConical, Menu, Orbit, ScanLine, Users, X, Zap } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { useApi } from '../hooks/useApi'
import { api } from '../lib/api'
import { useSettings } from '../hooks/useSettings'

const navigation = [
  { to: '/', label: 'Command center', icon: CircleGauge, index: '01' },
  { to: '/universe', label: 'Customer universe', icon: Orbit, index: '02' },
  { to: '/dataset', label: 'Dataset engine', icon: Database, index: '03' },
  { to: '/eda', label: 'EDA studio', icon: BarChart3, index: '04' },
  { to: '/reactor', label: 'ML reactor', icon: FlaskConical, index: '05' },
  { to: '/scanner', label: 'Risk scanner', icon: ScanLine, index: '06' },
  { to: '/evaluation', label: 'Evaluation arena', icon: Activity, index: '07' },
  { to: '/retention', label: 'Retention intelligence', icon: Users, index: '08' },
]

function Navigation({ close }: { close?: () => void }) {
  return <nav className="flex h-full flex-col" aria-label="Primary navigation">
    <NavLink to="/" onClick={close} className="flex h-[72px] items-center border-b border-white/10 px-6">
      <span className="font-display text-xl font-semibold tracking-[-.06em]">CHURN<span className="text-signal">//</span>X</span>
      <span className="ml-auto font-mono text-[8px] tracking-widest text-[#666A72]">V1.0</span>
    </NavLink>
    <div className="border-b border-white/10 px-6 py-5"><div className="micro-label leading-4 text-[#666A72]">Customer retention<br />intelligence system</div></div>
    <div className="flex-1 overflow-y-auto py-4">
      {navigation.map(({ to, label, icon: Icon, index }) => <NavLink key={to} to={to} end={to === '/'} onClick={close} className={({ isActive }) => `group relative flex items-center gap-3 px-5 py-3 text-[12px] transition-colors ${isActive ? 'bg-white/[.045] text-titanium' : 'text-[#7F838B] hover:text-titanium'}`}>
        {({ isActive }) => <><span className={`absolute left-0 top-0 h-full w-[2px] ${isActive ? 'bg-signal' : 'bg-transparent'}`} /><Icon size={15} strokeWidth={1.5} /><span>{label}</span><span className="ml-auto font-mono text-[8px] text-[#4F5259]">{index}</span></>}
      </NavLink>)}
    </div>
    <div className="border-t border-white/10 p-5"><div className="micro-label mb-2">Operating principle</div><p className="font-display text-lg leading-tight tracking-tight text-[#B9BBC0]">See the risk.<br />Understand the signal.</p></div>
  </nav>
}

export default function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()
  const { data: health, error: healthError, reload } = useApi(api.overview, [])
  const { lowPerformance, setLowPerformance, reducedMotion } = useSettings()
  const modelStatus = health?.dataset.model_status ?? 'not_trained'
  useEffect(() => {
    const refresh = () => void reload()
    window.addEventListener('churnx:data-change', refresh)
    return () => window.removeEventListener('churnx:data-change', refresh)
  }, [reload])

  return <div className="min-h-screen bg-obsidian">
    <a href="#main-content" className="skip-link">Skip to content</a>
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[232px] border-r border-white/10 bg-[#0A0B0D] lg:block"><Navigation /></aside>
    <AnimatePresence>{mobileOpen && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/70 lg:hidden" onClick={() => setMobileOpen(false)}>
      <motion.aside initial={{ x: -260 }} animate={{ x: 0 }} exit={{ x: -260 }} transition={{ type: 'spring', damping: 28 }} className="h-full w-[280px] border-r border-white/10 bg-[#0A0B0D]" onClick={event => event.stopPropagation()}><button className="absolute left-[292px] top-5 text-white" aria-label="Close navigation" onClick={() => setMobileOpen(false)}><X /></button><Navigation close={() => setMobileOpen(false)} /></motion.aside>
    </motion.div>}</AnimatePresence>
    <div className="lg:pl-[232px]">
      <header className="sticky top-0 z-30 flex h-[58px] items-center border-b border-white/10 bg-[#08090B]/95 px-4 backdrop-blur-sm md:px-8">
        <button className="mr-4 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
        <div className="flex items-center gap-2"><span className={`h-1.5 w-1.5 ${modelStatus === 'ready' ? 'bg-emerald' : 'bg-amber'}`} /><span className="micro-label">Model / {modelStatus.replace('_', ' ')}</span></div>
        <div className="ml-6 hidden items-center gap-2 md:flex"><Atom size={12} className="text-[#666A72]" /><span className="micro-label hidden xl:inline">Dataset / {health?.dataset.dataset_hash ?? 'connecting'}</span></div>
        <div className="ml-auto flex items-center gap-2 md:gap-5">
          <button onClick={() => setLowPerformance(!lowPerformance)} className="button-ghost !min-h-8 !px-2" aria-pressed={lowPerformance} title="Reduce 3D resolution and motion"><Zap size={12} /><span className="hidden sm:inline">{lowPerformance ? 'Low power on' : 'Full quality'}</span></button>
          <span className="micro-label hidden sm:inline">{reducedMotion ? 'Reduced motion' : 'Local system'}</span>
          <span className={`h-2 w-2 rounded-full ${healthError ? 'bg-signal' : 'bg-emerald shadow-[0_0_10px_#38C997]'}`} title={healthError ? 'Local API unavailable' : 'Local API available'} />
        </div>
      </header>
      <main id="main-content" className="min-h-[calc(100vh-58px)]">
        <AnimatePresence mode="wait"><motion.div key={location.pathname} initial={reducedMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={reducedMotion ? {} : { opacity: 0, y: -8 }} transition={{ duration: .35, ease: [0.16, 1, 0.3, 1] }}><Outlet /></motion.div></AnimatePresence>
      </main>
      <footer className="grid gap-4 border-t border-white/10 px-5 py-8 text-[#656970] md:grid-cols-3 md:px-10"><div className="font-display text-lg tracking-tight text-[#A3A6AC]">CHURN<span className="text-signal">//</span>X</div><div className="micro-label">Local-first · scikit-learn · FastAPI<br />No paid services · no fabricated analytics</div><div className="micro-label md:text-right">IBM Telco sample data<br />Association ≠ causation</div></footer>
    </div>
  </div>
}
