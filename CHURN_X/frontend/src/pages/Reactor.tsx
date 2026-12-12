import { line, scaleLinear } from 'd3'
import { ArrowUpRight, Check, FlaskConical, Play } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { useApi } from '../hooks/useApi'
import { useSettings } from '../hooks/useSettings'
import type { TrainingState } from '../lib/types'
import { formatPercent } from '../lib/utils'
import { Button, ErrorState, LoadingState, PageHeader, SectionHeading } from '../components/UI'

const ReactorScene = lazy(() => import('../components/scenes/ReactorScene'))
const stageNames = [['data_preparation', 'Data preparation'], ['split', 'Stratified splitting'], ['encoding', 'Feature encoding'], ['scaling', 'Feature scaling'], ['training', 'Model training'], ['prediction', 'Probability prediction'], ['evaluation', 'Evaluation']]
const completeStages = Object.fromEntries(stageNames.map(([key]) => [key, 'complete']))

function Sigmoid({ threshold }: { threshold: number }) {
  const width = 700, height = 250
  const x = scaleLinear().domain([-6, 6]).range([35, width - 20])
  const y = scaleLinear().domain([0, 1]).range([height - 30, 20])
  const path = line<{ logit: number; probability: number }>().x(point => x(point.logit)).y(point => y(point.probability))
  const values = Array.from({ length: 121 }, (_, index) => { const logit = -6 + index / 10; return { logit, probability: 1 / (1 + Math.exp(-logit)) } })
  const thresholdLogit = Math.log(threshold / (1 - threshold))
  return <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label={`Logistic sigmoid curve with classification probability threshold ${threshold}`}>
    {[0, .25, .5, .75, 1].map(value => <g key={value}><line x1={35} x2={width - 20} y1={y(value)} y2={y(value)} stroke="#24262B" /><text x={27} y={y(value) + 3} textAnchor="end" fill="#777B84" fontSize="9" fontFamily="JetBrains Mono">{value.toFixed(2)}</text></g>)}
    {[-6, -3, 0, 3, 6].map(value => <text key={value} x={x(value)} y={height - 10} textAnchor="middle" fill="#777B84" fontSize="9" fontFamily="JetBrains Mono">{value}</text>)}
    <path d={path(values) ?? ''} fill="none" stroke="#E8E8E8" strokeWidth="2" />
    <line x1={35} x2={width - 20} y1={y(threshold)} y2={y(threshold)} stroke="#FF5924" strokeDasharray="5 5" />
    <line x1={x(thresholdLogit)} x2={x(thresholdLogit)} y1={20} y2={height - 30} stroke="#FF5924" strokeDasharray="5 5" />
    <circle cx={x(thresholdLogit)} cy={y(threshold)} r="5" fill="#FF5924" />
    <text x={Math.min(x(thresholdLogit) + 10, width - 160)} y={Math.max(y(threshold) - 10, 15)} fill="#FF5924" fontSize="10" fontFamily="JetBrains Mono">THRESHOLD {threshold.toFixed(2)}</text>
    <text x={width / 2} y={height - 9} textAnchor="middle" fill="#92969E" fontSize="9" fontFamily="JetBrains Mono">LOG-ODDS / z</text>
  </svg>
}

export default function Reactor() {
  const { data, loading, error, reload } = useApi(api.overview, [])
  const model = data?.model
  const { webgl, lowPerformance } = useSettings()
  const [testSize, setTestSize] = useState(.2)
  const [seed, setSeed] = useState(42)
  const [regularization, setRegularization] = useState(1)
  const [classWeight, setClassWeight] = useState('none')
  const [threshold, setThreshold] = useState(.5)
  const [jobId, setJobId] = useState<string | null>(null)
  const [training, setTraining] = useState<TrainingState | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    if (!jobId) return
    let active = true
    const poll = async () => {
      try {
        const state = await api.trainingStatus(jobId)
        if (!active) return
        setTraining(state)
        if (state.status === 'complete') { setJobId(null); void reload(); window.dispatchEvent(new Event('churnx:data-change')) }
        if (state.status === 'error') { setJobId(null); setActionError(state.error) }
      } catch (caught) { if (active) { setActionError(caught instanceof Error ? caught.message : 'Training status failed'); setJobId(null) } }
    }
    void poll()
    const timer = window.setInterval(() => void poll(), 400)
    return () => { active = false; window.clearInterval(timer) }
  }, [jobId])

  async function startTraining() {
    setActionError(null); setTraining(null)
    try {
      const response = await api.train({ test_size: testSize, random_seed: seed, regularization, class_weight: classWeight, threshold })
      if (response.status === 'complete') {
        setTraining(response)
        void reload()
        window.dispatchEvent(new Event('churnx:data-change'))
      } else if (response.status === 'error') {
        setTraining(response)
        setActionError(response.error)
      } else {
        setJobId(response.run_id)
      }
    } catch (caught) { setActionError(caught instanceof Error ? caught.message : 'Unable to start training') }
  }

  const stages = training?.stages ?? (model ? completeStages : {})
  const running = Boolean(jobId)
  const regularizationExponent = Math.log10(regularization)
  const comparison = useMemo(() => model ? [
    { label: 'Logistic Regression', metrics: model.metrics, color: '#FF5924' },
    { label: 'Dummy / prior', metrics: model.baseline.metrics, color: '#5F636B' },
  ] : [], [model])

  return <div className="px-4 py-8 md:px-8 lg:px-10"><PageHeader index="05" eyebrow="Machine learning reactor" title="TRAIN. TRACE. VERIFY." description="Configure a real scikit-learn Pipeline and ColumnTransformer. Preprocessing learns from training rows only; threshold exploration is isolated to validation data." />
    {actionError && <div className="mb-5"><ErrorState message={actionError} /></div>}
    <section className="grid gap-4 xl:grid-cols-12">
      <div className="panel relative min-h-[480px] overflow-hidden xl:col-span-8"><div className="absolute left-5 top-5 z-10"><div className="micro-label">3D pipeline schematic</div><div className="mt-1 font-mono text-[9px] text-[#60646C]">NODE STATUS / LIVE FASTAPI OPERATIONS</div></div>{webgl ? <Suspense fallback={<LoadingState label="Initializing reactor geometry" />}><ReactorScene stages={stages} /></Suspense> : <div className="scene-fallback h-full">WebGL unavailable — use the accessible stage list</div>}<div className="absolute bottom-5 left-5 font-mono text-[9px] text-muted">LOGISTIC REGRESSION / LBFGS / MAX 2,000 ITERATIONS</div></div>
      <div className="panel p-6 xl:col-span-4"><div className="micro-label mb-5">Accessible operation log</div><div className="space-y-1">{stageNames.map(([key, label], index) => { const status = stages[key] ?? 'pending'; return <div key={key} className="flex items-center gap-3 border-b border-white/[.07] py-3"><span className={`grid h-5 w-5 place-items-center border font-mono text-[8px] ${status === 'complete' ? 'border-emerald text-emerald' : status === 'active' ? 'border-signal text-signal' : 'border-white/15 text-[#555960]'}`}>{status === 'complete' ? <Check size={11} /> : index + 1}</span><span className="text-xs text-[#B3B6BB]">{label}</span><span className={`ml-auto font-mono text-[8px] uppercase ${status === 'active' ? 'animate-pulse text-signal' : 'text-muted'}`}>{status}</span></div> })}</div><p className="mt-5 text-[10px] leading-4 text-muted">No synthetic progress percentage is shown. A stage changes only when the backend reports its state.</p></div>
    </section>

    <section className="mt-4 grid gap-4 xl:grid-cols-12"><div className="panel p-6 xl:col-span-5"><SectionHeading index="01 / CONFIGURATION" title="Experiment controls" note="C is inverse regularization strength: smaller values apply stronger L2 regularization." />
      <div className="space-y-5"><label className="block"><span className="field-label">Test-set size / {(testSize * 100).toFixed(0)}%</span><input type="range" className="w-full" min="0.1" max="0.4" step="0.05" value={testSize} onChange={event => setTestSize(Number(event.target.value))} disabled={running} /><div className="flex justify-between font-mono text-[8px] text-muted"><span>10%</span><span>40%</span></div></label>
        <label className="block"><span className="field-label">Random seed</span><input className="field" type="number" min="0" max="100000" value={seed} onChange={event => setSeed(Number(event.target.value))} disabled={running} /></label>
        <label className="block"><span className="field-label">Regularization C / {regularization < .1 ? regularization.toFixed(3) : regularization.toFixed(2)}</span><input type="range" className="w-full" min="-2" max="2" step="0.1" value={regularizationExponent} onChange={event => setRegularization(Number(Math.pow(10, Number(event.target.value)).toFixed(4)))} disabled={running} /><div className="flex justify-between font-mono text-[8px] text-muted"><span>0.01 / stronger</span><span>100 / weaker</span></div></label>
        <label className="block"><span className="field-label">Class weighting</span><select className="field" value={classWeight} onChange={event => setClassWeight(event.target.value)} disabled={running}><option value="none">None / empirical class frequency</option><option value="balanced">Balanced / inverse class frequency</option></select></label>
        <label className="block"><span className="field-label">Validation classification threshold / {threshold.toFixed(2)}</span><input type="range" className="w-full" min="0.05" max="0.95" step="0.05" value={threshold} onChange={event => setThreshold(Number(event.target.value))} disabled={running} /></label>
        <Button onClick={() => void startTraining()} disabled={running} className="w-full">{running ? <><span className="h-3 w-3 animate-spin border border-obsidian border-t-transparent" />Training actual pipeline</> : <><Play size={14} />Start verified training</>}</Button>
      </div></div>
      <div className="panel p-6 xl:col-span-7"><SectionHeading index="02 / DECISION FUNCTION" title="Sigmoid & classification threshold" note="The model estimates P(churn = 1) = 1 / (1 + e⁻ᶻ). The configured threshold classifies validation and new scanner records; final test reporting remains at 0.5." /><Sigmoid threshold={threshold} /><div className="grid gap-4 border-t border-white/10 pt-5 md:grid-cols-2"><p className="text-xs leading-5 text-muted">z = intercept + Σ(feature value × coefficient). One-hot encoding and scaling occur inside the fitted pipeline, so new records follow the same transformation.</p><p className="text-xs leading-5 text-muted">Threshold choice trades false positives against false negatives. Use the Evaluation Arena to inspect that trade-off on validation rows, not the final test set.</p></div></div>
    </section>

    <section className="mt-12"><SectionHeading index="03 / MEASURED OUTPUT" title="Latest training artifact" note="Metrics below are loaded from the active results file. They are never generated in the browser." action={model && <Link to="/evaluation" className="button-secondary">Full evaluation<ArrowUpRight size={13} /></Link>} />
      {loading ? <LoadingState /> : error ? <ErrorState message={error} retry={reload} /> : !model ? <div className="panel p-8"><FlaskConical className="mb-4 text-signal" /><h3 className="font-display text-2xl">No current model for this dataset</h3><p className="mt-2 text-sm text-muted">Configure the experiment and start verified training. The interface will populate only after completion.</p></div> : <>
        <div className="grid border-l border-t border-white/10 sm:grid-cols-2 xl:grid-cols-5">{[['ROC–AUC', model.metrics.roc_auc], ['Accuracy', model.metrics.accuracy], ['Precision', model.metrics.precision], ['Recall', model.metrics.recall], ['F1-score', model.metrics.f1]].map(([label, value]) => <div key={String(label)} className="border-b border-r border-white/10 p-5"><div className="micro-label">{label}</div><div className="mt-4 font-display text-4xl">{formatPercent(Number(value), 2)}</div><div className="mt-2 font-mono text-[8px] text-muted">HELD-OUT TEST / 0.5</div></div>)}</div>
        <div className="mt-4 grid gap-4 lg:grid-cols-12"><div className="panel p-6 lg:col-span-7"><SectionHeading title="Baseline comparison" note={`${model.baseline.algorithm}; evaluated on the same held-out test records.`} /><div className="space-y-5">{['accuracy', 'precision', 'recall', 'f1', 'roc_auc'].map(metric => <div key={metric}><div className="mb-2 flex justify-between font-mono text-[9px] uppercase text-muted"><span>{metric}</span><span>{formatPercent(model.metrics[metric as keyof typeof model.metrics] as number)} / {formatPercent(model.baseline.metrics[metric as keyof typeof model.baseline.metrics] as number)}</span></div>{comparison.map(item => <div key={item.label} className="mb-1 flex items-center gap-3"><span className="w-28 text-[9px] text-muted">{item.label}</span><div className="h-2 flex-1 bg-white/[.04]"><div className="h-full transition-all duration-700" style={{ width: `${Number(item.metrics[metric as keyof typeof item.metrics]) * 100}%`, background: item.color }} /></div></div>)}</div>)}</div></div>
          <div className="panel p-6 lg:col-span-5"><SectionHeading title="Split integrity" note={model.split.test_policy} /><dl className="space-y-4">{[['Training rows', model.split.train], ['Validation rows', model.split.validation], ['Final test rows', model.split.test], ['Stratified', 'YES'], ['Run ID', model.run_id]].map(([label, value]) => <div key={String(label)} className="flex justify-between border-b border-white/[.07] pb-3 text-xs"><dt className="text-muted">{label}</dt><dd className="font-mono text-[10px]">{value}</dd></div>)}</dl><p className="mt-5 text-[10px] leading-4 text-[#70747C]">{model.preprocessing}</p></div></div>
      </>}
    </section>
  </div>
}
