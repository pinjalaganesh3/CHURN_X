import { Info, RotateCcw, ScanLine } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { api } from '../lib/api'
import { useApi } from '../hooks/useApi'
import { useSettings } from '../hooks/useSettings'
import type { Contribution, Prediction } from '../lib/types'
import { formatPercent, labelize, riskColors } from '../lib/utils'
import { Button, ErrorState, LoadingState, MetricCounter, PageHeader, RiskBadge, SectionHeading } from '../components/UI'

const RiskRing = lazy(() => import('../components/scenes/RiskRing'))
const defaults: Record<string, string | number> = { gender: 'Female', SeniorCitizen: '0', Partner: 'No', Dependents: 'No', tenure: 12, PhoneService: 'Yes', MultipleLines: 'No', InternetService: 'Fiber optic', OnlineSecurity: 'No', OnlineBackup: 'No', DeviceProtection: 'No', TechSupport: 'No', StreamingTV: 'No', StreamingMovies: 'No', Contract: 'Month-to-month', PaperlessBilling: 'Yes', PaymentMethod: 'Electronic check', MonthlyCharges: 70, TotalCharges: 840 }

function FallbackRing({ prediction }: { prediction: Prediction }) {
  const circumference = 2 * Math.PI * 90
  return <svg viewBox="0 0 240 240" className="mx-auto w-full max-w-72" role="img" aria-label={`Estimated churn probability ${formatPercent(prediction.churn_probability)}`}><circle cx="120" cy="120" r="90" fill="none" stroke="#26292E" strokeWidth="16" strokeDasharray="3 3" /><circle cx="120" cy="120" r="90" fill="none" stroke={riskColors[prediction.risk_level]} strokeWidth="16" strokeDasharray={`${circumference * prediction.churn_probability} ${circumference}`} strokeLinecap="butt" transform="rotate(-90 120 120)" /><text x="120" y="116" textAnchor="middle" fill="#E8E8E8" fontSize="36" fontFamily="Space Grotesk">{formatPercent(prediction.churn_probability)}</text><text x="120" y="140" textAnchor="middle" fill="#92969E" fontSize="9" fontFamily="JetBrains Mono">ESTIMATED CHURN</text></svg>
}

export default function Scanner() {
  const { data: metadata, loading: metadataLoading, error: metadataError, reload } = useApi(api.metadata, [])
  const { webgl } = useSettings()
  const [form, setForm] = useState(defaults)
  const [threshold, setThreshold] = useState(.5)
  const [prediction, setPrediction] = useState<Prediction | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedContribution, setSelectedContribution] = useState<Contribution | null>(null)

  function update(feature: string, value: string | number) { setForm(current => ({ ...current, [feature]: value })) }
  async function predict() {
    setLoading(true); setError(null); setSelectedContribution(null)
    try { setPrediction(await api.predict({ ...form, threshold })) }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'Prediction failed') }
    finally { setLoading(false) }
  }
  function reset() { setForm(defaults); setPrediction(null); setError(null); setSelectedContribution(null) }

  return <div className="px-4 py-8 md:px-8 lg:px-10"><PageHeader index="06" eyebrow="Individual customer risk scanner" title="ONE RECORD. EVERY SIGNAL." description="Enter a hypothetical customer profile and request a genuine prediction from the active trained pipeline. Inspect aggregated log-odds contributions and transparent retention rules." />
    {metadataLoading ? <LoadingState label="Reading actual feature domains" /> : metadataError || !metadata ? <ErrorState message={metadataError ?? 'Metadata unavailable'} retry={reload} /> : <div className="grid gap-4 xl:grid-cols-12">
      <section className="panel p-6 xl:col-span-5"><div className="mb-6 flex items-center justify-between"><div><div className="micro-label">Hypothetical input</div><p className="mt-2 text-[10px] text-muted">Not a dataset record · never stored as a customer</p></div><button className="button-ghost" onClick={reset}><RotateCcw size={13} />Reset</button></div>
        <div className="grid max-h-[690px] gap-4 overflow-y-auto pr-2 sm:grid-cols-2">{metadata.features.map(feature => {
          const numeric = metadata.numeric_features.includes(feature)
          const range = metadata.ranges[feature]
          return <label key={feature} className={numeric ? 'sm:col-span-1' : ''}><span className="field-label">{labelize(feature)}</span>{numeric ? <input className="field font-mono" type="number" min={0} max={feature === 'tenure' ? 120 : undefined} step={feature === 'tenure' ? 1 : .01} value={form[feature]} onChange={event => update(feature, Number(event.target.value))} title={range ? `Observed dataset range ${range.min} to ${range.max}` : ''} /> : <select className="field" value={form[feature]} onChange={event => update(feature, event.target.value)}>{metadata.options[feature]?.map(value => <option key={value} value={value}>{value}</option>)}</select>}{numeric && range && <span className="mt-1 block font-mono text-[8px] text-[#5E626A]">Observed {range.min.toFixed(1)}–{range.max.toFixed(1)} · median {range.median.toFixed(1)}</span>}</label>
        })}</div>
        <button className="button-ghost mt-4 !px-0" onClick={() => update('TotalCharges', Number((Number(form.tenure) * Number(form.MonthlyCharges)).toFixed(2)))}>Set TotalCharges = tenure × monthly charges</button>
        <label className="mt-5 block border-t border-white/10 pt-5"><span className="field-label">Operating threshold / {threshold.toFixed(2)}</span><input type="range" min="0.05" max="0.95" step="0.05" value={threshold} onChange={event => setThreshold(Number(event.target.value))} className="w-full" /></label>
        <Button className="mt-5 w-full" onClick={() => void predict()} disabled={loading}>{loading ? <><span className="h-3 w-3 animate-spin border border-obsidian border-t-transparent" />Computing actual prediction</> : <><ScanLine size={15} />Run risk scan</>}</Button>
      </section>

      <section className="xl:col-span-7">{error && <div className="mb-4"><ErrorState message={error} /></div>}{loading ? <LoadingState label="Transforming features and evaluating sigmoid" /> : !prediction ? <div className="panel flex min-h-[650px] flex-col items-center justify-center p-8 text-center"><div className="relative mb-8 h-44 w-44 rounded-full border border-dashed border-white/15"><div className="absolute inset-5 rounded-full border border-white/[.07]" /><ScanLine className="absolute inset-0 m-auto text-[#4C5057]" size={38} strokeWidth={1} /></div><div className="micro-label mb-3">Instrument standing by</div><h2 className="font-display text-3xl tracking-tight">No estimate has been requested</h2><p className="mt-3 max-w-sm text-xs leading-5 text-muted">The ring remains empty until FastAPI returns a probability from the trained model. Zero is not assumed.</p></div> : <div className="panel relative min-h-[650px] overflow-hidden p-6">
        <div className="absolute left-5 top-5 z-10"><div className="micro-label">Segmented probability instrument</div><div className="mt-1 font-mono text-[9px] text-[#646870]">72 SEGMENTS / MODEL OUTPUT</div></div>
        <div className="relative h-[360px]">{webgl ? <Suspense fallback={<FallbackRing prediction={prediction} />}><RiskRing probability={prediction.churn_probability} /></Suspense> : <FallbackRing prediction={prediction} />}<div className="pointer-events-none absolute inset-0 grid place-items-center text-center"><div><MetricCounter value={prediction.churn_probability * 100} digits={1} suffix="%" className="font-display text-6xl tracking-[-.07em]" /><div className="micro-label mt-2">Estimated churn probability</div></div></div></div>
        <div className="relative z-10 -mt-4 grid grid-cols-3 gap-px border border-white/10 bg-white/10"><div className="bg-[#0C0D10] p-4"><div className="micro-label">Risk band</div><div className="mt-3"><RiskBadge risk={prediction.risk_level} /></div></div><div className="bg-[#0C0D10] p-4"><div className="micro-label">Classification</div><div className="mt-2 font-display text-xl">{prediction.predicted_churn === 'Yes' ? 'CHURN' : 'RETAIN'}</div></div><div className="bg-[#0C0D10] p-4"><div className="micro-label">Threshold</div><div className="mt-2 font-display text-xl">{prediction.threshold.toFixed(2)}</div></div></div>
        <div className="mt-5 flex gap-3 border-l border-amber/60 bg-amber/[.04] p-4"><Info size={16} className="shrink-0 text-amber" /><p className="text-[11px] leading-5 text-[#A9ABB0]">{prediction.uncertainty}</p></div>
      </div>}</section>
    </div>}

    {prediction && !loading && <><section className="mt-4 grid gap-4 xl:grid-cols-12"><div className="panel p-6 xl:col-span-7"><SectionHeading index="01 / EXPLANATION" title="Attribute contributions" note="Select a bar to inspect its input and direction. Values are additive on the log-odds scale, aggregated from encoded features back to original attributes." />
      <div className="mb-5 flex items-center justify-between border-y border-white/10 py-3 font-mono text-[10px]"><span className="text-muted">Base intercept / log-odds</span><span>{prediction.base_logit.toFixed(4)}</span></div><div className="space-y-2">{prediction.contributions.map(item => <button key={item.feature} onClick={() => setSelectedContribution(item)} className={`grid w-full grid-cols-[130px_1fr_70px] items-center gap-3 border p-3 text-left transition-colors ${selectedContribution?.feature === item.feature ? 'border-white/30 bg-white/[.04]' : 'border-transparent hover:bg-white/[.025]'}`}><span className="truncate text-xs" title={item.feature}>{labelize(item.feature)}</span><div className="relative h-3 bg-white/[.035]"><div className="absolute left-1/2 top-0 h-full w-px bg-white/20" /><div className={`absolute top-0 h-full ${item.contribution >= 0 ? 'left-1/2 bg-signal' : 'right-1/2 bg-emerald'}`} style={{ width: `${Math.min(50, Math.abs(item.contribution) * 25)}%` }} /></div><span className={`text-right font-mono text-[10px] ${item.contribution >= 0 ? 'text-signal' : 'text-emerald'}`}>{item.contribution >= 0 ? '+' : ''}{item.contribution.toFixed(3)}</span></button>)}</div>
      {selectedContribution && <div className="mt-5 border-l-2 border-signal bg-white/[.025] p-4"><div className="micro-label">Selected attribute</div><div className="mt-2 font-display text-xl">{labelize(selectedContribution.feature)} = {String(selectedContribution.input_value)}</div><p className="mt-2 text-xs leading-5 text-muted">After the pipeline's fitted scaling/encoding, this attribute contributes {selectedContribution.contribution >= 0 ? 'a positive' : 'a negative'} {Math.abs(selectedContribution.contribution).toFixed(5)} to the log-odds. It {selectedContribution.direction} the model estimate relative to the intercept; it does not prove a causal effect.</p></div>}
      <p className="mt-5 text-[10px] leading-4 text-[#6E727A]">{prediction.explanation_method}</p></div>
      <div className="panel p-6 xl:col-span-5"><SectionHeading index="02 / RETENTION" title="Strategies to investigate" note="Each suggestion exposes the exact rule that triggered it. These are hypotheses for review, not proven interventions." /><div className="space-y-4">{prediction.suggestions.map((item, index) => <article key={item.type} className="border-t border-white/10 pt-4"><div className="flex items-center gap-3"><span className="font-mono text-[9px] text-signal">{String(index + 1).padStart(2, '0')}</span><h3 className="font-display text-lg">{item.type}</h3></div><div className="mt-2 font-mono text-[9px] text-amber">TRIGGER / {item.trigger}</div><p className="mt-2 text-xs leading-5 text-muted">{item.action}</p></article>)}</div></div></section>
      <section className="mt-4 panel p-6"><SectionHeading title="From log-odds to probability" note="A compact numerical trace of the active explanation." /><div className="overflow-auto font-mono text-[11px] leading-7"><span className="text-muted">z = </span><span>{prediction.base_logit.toFixed(4)} </span>{prediction.contributions.map(item => <span key={item.feature} className={item.contribution >= 0 ? 'text-signal' : 'text-emerald'}>{item.contribution >= 0 ? '+ ' : '− '}{Math.abs(item.contribution).toFixed(4)} </span>)}<span className="text-muted">= {(prediction.base_logit + prediction.contributions.reduce((sum, item) => sum + item.contribution, 0)).toFixed(4)}</span><br /><span className="text-muted">P(churn) = 1 / (1 + e⁻ᶻ) = </span><span style={{ color: riskColors[prediction.risk_level] }}>{prediction.churn_probability.toFixed(6)}</span></div><p className="mt-3 text-[10px] text-muted">Displayed z sums the top ten returned attribute groups and may differ slightly from the full-precision model logit due to omitted smaller groups and rounding.</p></section></>}
  </div>
}
