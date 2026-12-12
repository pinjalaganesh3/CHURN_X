import { ArrowDown, ArrowRight, ArrowUpRight, CheckCircle2, Database, ShieldAlert } from 'lucide-react'
import { lazy, Suspense, useLayoutEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../lib/api'
import { useApi } from '../hooks/useApi'
import { useSettings } from '../hooks/useSettings'
import { formatPercent } from '../lib/utils'
import { ErrorState, LoadingState, Magnetic, MetricCounter, SectionHeading } from '../components/UI'
import UniverseExplorer from '../components/UniverseExplorer'

const OpeningScene = lazy(() => import('../components/scenes/OpeningScene'))
gsap.registerPlugin(ScrollTrigger)

const tooltipStyle = { background: '#111317', border: '1px solid #34373D', borderRadius: 0, fontFamily: 'JetBrains Mono', fontSize: 11 }

export default function CommandCenter() {
  const { data, loading, error, reload } = useApi(api.overview, [])
  const { reducedMotion, lowPerformance, webgl } = useSettings()
  const page = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (reducedMotion || !page.current) return
    const context = gsap.context(() => {
      gsap.from('.hero-line', { yPercent: 110, duration: 1.1, stagger: .12, ease: 'power4.out', delay: .15 })
      gsap.to('.hero-scene', { yPercent: 18, scale: .88, opacity: .35, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: 1 } })
      gsap.utils.toArray<HTMLElement>('.story-panel').forEach(panel => gsap.from(panel, { y: 35, opacity: 0, duration: .8, ease: 'power3.out', scrollTrigger: { trigger: panel, start: 'top 88%', once: true } }))
    }, page)
    return () => context.revert()
  }, [reducedMotion])

  const dataset = data?.dataset
  const model = data?.model
  return <div ref={page} className="overflow-hidden">
    <section className="hero technical-grid relative min-h-[calc(100vh-58px)] border-b border-white/10 px-5 py-8 md:px-10">
      <div className="hero-scene absolute inset-y-0 right-[-20%] w-[110%] opacity-75 md:right-[-8%] md:w-[72%] lg:right-[-3%] lg:w-[65%]">
        {webgl && !lowPerformance && <Suspense fallback={null}><OpeningScene /></Suspense>}
      </div>
      <div className="relative z-10 flex h-full min-h-[calc(100vh-122px)] flex-col">
        <div className="flex items-center justify-between"><div className="micro-label flex items-center gap-3"><span className="h-1.5 w-1.5 bg-signal" />Customer retention intelligence</div><div className="micro-label hidden md:block">Local analytical system / 2026</div></div>
        <div className="my-auto max-w-[1050px] py-16">
          <div className="micro-label mb-6 text-[#B0B3B8]">See the risk. Understand the signal.</div>
          <h1 className="display-title text-[clamp(3.7rem,8.6vw,9.5rem)]">
            <span className="block overflow-hidden"><span className="hero-line block">CUSTOMERS LEAVE.</span></span>
            <span className="block overflow-hidden text-[#8B8F96]"><span className="hero-line block">DATA LEAVES CLUES.</span></span>
          </h1>
          <div className="mt-8 grid max-w-3xl gap-6 md:grid-cols-[1fr_auto] md:items-end">
            <p className="max-w-lg text-sm leading-6 text-[#9A9DA4]">A verifiable churn-intelligence workstation. Explore real customer records, train a leakage-safe Logistic Regression model, and interrogate every estimated risk.</p>
            <Magnetic><button className="button-primary" onClick={() => document.getElementById('command')?.scrollIntoView()}>Enter command center<ArrowDown size={15} /></button></Magnetic>
          </div>
        </div>
        <div className="flex items-end justify-between border-t border-white/10 pt-5"><div className="micro-label max-w-sm">Opening sphere / decorative particle sculpture<br /><span className="text-[#555960]">Not an analytical result or customer mapping</span></div><Link to="/universe" className="group flex items-center gap-3 font-mono text-[10px] uppercase tracking-wider">Open analytical universe<ArrowUpRight size={15} className="text-signal transition-transform group-hover:translate-x-1 group-hover:-translate-y-1" /></Link></div>
      </div>
    </section>

    <section id="command" className="px-4 py-16 md:px-8 lg:px-10 lg:py-24">
      <SectionHeading index="01 / LIVE OPERATIONS" title="Intelligence command center" note="Historical outcomes come from the active dataset. Risk and performance values appear only after a genuine training run." action={<div className="micro-label border border-white/15 px-3 py-2">Dataset / {dataset?.dataset_hash ?? '—'}</div>} />
      {loading ? <LoadingState label="Synchronizing dataset and model artifacts" /> : error || !dataset ? <ErrorState message={error ?? 'Overview unavailable'} retry={reload} /> : <>
        <div className="grid grid-cols-1 border-l border-t border-white/10 md:grid-cols-2 xl:grid-cols-12">
          <article className="story-panel relative border-b border-r border-white/10 p-6 md:col-span-2 xl:col-span-5 xl:row-span-2 xl:p-8">
            <div className="micro-label">Active customer records</div>
            <MetricCounter value={dataset.metrics.total_customers} className="mt-8 block font-display text-[clamp(5rem,10vw,10rem)] leading-none tracking-[-.08em]" />
            <div className="mt-8 flex items-end justify-between border-t border-white/10 pt-5"><p className="max-w-xs text-xs leading-5 text-muted">Individual records available for inspection, model exploration and transparent retention analysis.</p><Database className="text-[#454950]" size={38} strokeWidth={1} /></div>
          </article>
          <article className="story-panel border-b border-r border-white/10 p-6 xl:col-span-4 xl:p-8">
            <div className="micro-label">Historical churn rate</div><MetricCounter value={dataset.metrics.historical_churn_rate} digits={2} suffix="%" className="mt-6 block font-display text-6xl tracking-[-.06em] text-signal" />
            <div className="mt-7 flex h-1.5 bg-emerald/70"><div className="bg-signal" style={{ width: `${dataset.metrics.historical_churn_rate}%` }} /></div><div className="mt-2 flex justify-between font-mono text-[9px] text-muted"><span>{dataset.metrics.churned_customers.toLocaleString()} churned</span><span>{dataset.metrics.retained_customers.toLocaleString()} retained</span></div>
          </article>
          <article className="story-panel border-b border-r border-white/10 p-6 xl:col-span-3 xl:p-8"><div className="micro-label">Retained customers</div><MetricCounter value={dataset.metrics.retained_customers} className="mt-6 block font-display text-6xl tracking-[-.06em] text-emerald" /><p className="mt-6 text-xs text-muted">Observed historical outcome: No</p></article>
          <article className="story-panel border-b border-r border-white/10 p-6 xl:col-span-4 xl:p-8"><div className="micro-label">Estimated high-risk customers</div>{model ? <><MetricCounter value={model.high_risk_customers} className="mt-6 block font-display text-6xl tracking-[-.06em] text-[#FF7950]" /><p className="mt-6 text-xs text-muted">Exploration probability ≥ 0.65 / not a forecast guarantee</p></> : <div className="mt-6"><ShieldAlert className="mb-4 text-amber" /><Link className="button-secondary" to="/reactor">Train model<ArrowRight size={13} /></Link></div>}</article>
          <article className="story-panel border-b border-r border-white/10 p-6 xl:col-span-3 xl:p-8"><div className="micro-label">Held-out ROC–AUC</div>{model ? <><MetricCounter value={model.metrics.roc_auc} digits={3} className="mt-6 block font-display text-6xl tracking-[-.06em]" /><p className="mt-6 font-mono text-[9px] text-emerald">TEST / N={model.split.test}</p></> : <p className="mt-6 text-sm text-muted">No current model artifact.</p>}</article>
        </div>

        {model && <div className="mt-4 grid gap-4 xl:grid-cols-12">
          <article className="story-panel panel p-5 xl:col-span-7 xl:p-7"><SectionHeading title="Churn probability distribution" note="All active customer records scored by the current model. This is an exploration distribution, not a held-out evaluation plot." /><div className="h-72"><ResponsiveContainer width="100%" height="100%"><BarChart data={model.probability_distribution} margin={{ top: 15, right: 5, left: -20, bottom: 0 }}><XAxis dataKey="start" tickFormatter={value => Number(value).toFixed(1)} interval={3} axisLine={{ stroke: '#33363C' }} tickLine={false} /><YAxis axisLine={false} tickLine={false} /><Tooltip contentStyle={tooltipStyle} labelFormatter={value => `Probability bin starting ${value}`} cursor={{ fill: '#ffffff08' }} /><Bar dataKey="count" name="Customers" animationDuration={700}>{model.probability_distribution.map(item => <Cell key={item.bin} fill={item.start >= .65 ? '#FF5924' : item.start >= .35 ? '#D7A84B' : '#38C997'} fillOpacity={.82} />)}</Bar></BarChart></ResponsiveContainer></div></article>
          <article className="story-panel panel p-5 xl:col-span-5 xl:p-7"><SectionHeading title="System integrity" note="Operational state derived from files and the active dataset hash." /><dl className="divide-y divide-white/[.08]">
            {[['Model status', dataset.model_status.toUpperCase()], ['Algorithm', model.algorithm], ['Training partition', `${model.split.train.toLocaleString()} records`], ['Validation partition', `${model.split.validation.toLocaleString()} records`], ['Independent test partition', `${model.split.test.toLocaleString()} records`], ['Source missing values', `${dataset.raw_inspection.missing_total} detected`], ['Cleaned missing values', `${dataset.inspection.missing_total} remaining`], ['Run identifier', model.run_id]].map(([label, value]) => <div key={label} className="flex items-center justify-between gap-4 py-3"><dt className="text-xs text-muted">{label}</dt><dd className="text-right font-mono text-[10px] text-[#C5C7CA]">{value}</dd></div>)}
          </dl><div className="mt-5 flex items-center gap-2 font-mono text-[9px] text-emerald"><CheckCircle2 size={13} />PREPROCESSING FIT ON TRAINING DATA ONLY</div></article>
        </div>}

        {model && <details className="story-panel group mt-4 border-y border-white/10"><summary className="flex cursor-pointer list-none items-center justify-between py-5"><div><div className="micro-label mb-1">Expandable analytics</div><h3 className="font-display text-xl">Evaluation snapshot & scientific constraints</h3></div><span className="font-mono text-xs text-signal group-open:hidden">OPEN +</span><span className="hidden font-mono text-xs text-signal group-open:inline">CLOSE −</span></summary><div className="grid gap-8 pb-8 md:grid-cols-3"><div><div className="micro-label mb-4">Held-out classification @ 0.5</div>{[['Accuracy', model.metrics.accuracy], ['Precision', model.metrics.precision], ['Recall', model.metrics.recall], ['F1-score', model.metrics.f1]].map(([label, value]) => <div key={String(label)} className="mb-3 flex justify-between border-b border-white/[.07] pb-2 text-xs"><span className="text-muted">{label}</span><span className="font-mono">{formatPercent(Number(value), 2)}</span></div>)}</div><div><div className="micro-label mb-4">Confusion matrix</div><div className="grid grid-cols-2 gap-px bg-white/10">{[['TN', model.metrics.confusion_matrix.tn], ['FP', model.metrics.confusion_matrix.fp], ['FN', model.metrics.confusion_matrix.fn], ['TP', model.metrics.confusion_matrix.tp]].map(([label, value]) => <div key={String(label)} className="bg-[#0C0D10] p-4"><div className="micro-label">{label}</div><div className="mt-2 font-display text-3xl">{value}</div></div>)}</div></div><div><div className="micro-label mb-4">Interpretation boundary</div><ul className="space-y-3 text-xs leading-5 text-muted">{model.limitations.slice(0, 3).map(item => <li key={item} className="border-l border-white/15 pl-3">{item}</li>)}</ul><Link to="/evaluation" className="button-secondary mt-5">Interrogate evaluation<ArrowUpRight size={13} /></Link></div></div></details>}
      </>}
    </section>

    <section className="border-t border-white/10 px-4 py-16 md:px-8 lg:px-10"><SectionHeading index="02 / ANALYTICAL SPACE" title="A universe of individual signals" note="Rotate, filter and inspect actual customer-level model estimates. Switch to the accessible 2D view at any time." action={<Link to="/universe" className="button-secondary">Full-screen universe<ArrowUpRight size={13} /></Link>} /><UniverseExplorer compact /></section>

    <section className="grid border-t border-white/10 md:grid-cols-3">{[
      { index: '03', title: 'Train with discipline', text: 'Configure a stratified, leakage-safe scikit-learn pipeline and compare against a real baseline.', to: '/reactor', label: 'ML reactor' },
      { index: '04', title: 'Explain the estimate', text: 'Interrogate log-odds contributions for a hypothetical customer and inspect rule-based strategies.', to: '/scanner', label: 'Risk scanner' },
      { index: '05', title: 'Act with uncertainty', text: 'Search, sort and export customer-level estimates without confusing association for causation.', to: '/retention', label: 'Retention intelligence' },
    ].map(item => <Link key={item.to} to={item.to} className="story-panel group border-b border-white/10 p-7 transition-colors hover:bg-white/[.025] md:border-b-0 md:border-r md:last:border-r-0 lg:p-10"><div className="micro-label text-signal">{item.index}</div><h3 className="mt-12 font-display text-3xl tracking-[-.04em]">{item.title}</h3><p className="mt-4 max-w-sm text-xs leading-5 text-muted">{item.text}</p><div className="mt-8 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider">{item.label}<ArrowUpRight size={16} className="text-signal transition-transform group-hover:translate-x-1 group-hover:-translate-y-1" /></div></Link>)}</section>
  </div>
}
