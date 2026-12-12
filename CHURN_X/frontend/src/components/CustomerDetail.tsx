import { X } from 'lucide-react'
import { api } from '../lib/api'
import { useApi } from '../hooks/useApi'
import { Definition, ErrorState, MetricCounter, RiskBadge } from './UI'
import { formatPercent } from '../lib/utils'

export default function CustomerDetail({ customerId, close }: { customerId: string; close?: () => void }) {
  const { data, loading, error, reload } = useApi(() => api.customer(customerId), [customerId])
  if (loading) return <div className="panel min-h-64 p-6"><div className="micro-label animate-pulse">Computing feature contributions…</div></div>
  if (error || !data) return <ErrorState message={error ?? 'Customer unavailable'} retry={reload} />
  return <aside className="panel relative p-5" aria-label={`Customer ${customerId} analysis`}>
    {close && <button onClick={close} className="absolute right-3 top-3 p-2 text-muted hover:text-white" aria-label="Close customer details"><X size={16} /></button>}
    <div className="micro-label mb-2">Selected customer</div><div className="font-mono text-sm">{customerId}</div>
    <div className="my-6 flex items-end justify-between border-y border-white/10 py-5"><div><MetricCounter value={data.churn_probability * 100} digits={1} suffix="%" className="font-display text-5xl tracking-[-.06em]" /><div className="micro-label mt-2">Estimated churn probability</div></div><RiskBadge risk={data.risk_level} /></div>
    <dl className="grid grid-cols-2 gap-x-4">
      <Definition label="Historical outcome" value={data.actual_churn ?? 'Hypothetical'} />
      <Definition label="Classification" value={data.predicted_churn} />
      <Definition label="Contract" value={String(data.customer?.Contract ?? '—')} />
      <Definition label="Tenure" value={`${String(data.customer?.tenure ?? '—')} mo`} />
      <Definition label="Monthly" value={data.customer?.MonthlyCharges == null ? '—' : `$${Number(data.customer.MonthlyCharges).toFixed(2)}`} />
      <Definition label="Internet" value={String(data.customer?.InternetService ?? '—')} />
    </dl>
    <div className="mt-6"><div className="micro-label mb-4">Model-based log-odds contributions</div><div className="space-y-3">{data.contributions.slice(0, 6).map(item => <div key={item.feature}><div className="mb-1 flex justify-between gap-3 text-[11px]"><span>{item.feature}</span><span className={item.contribution > 0 ? 'text-signal' : 'text-emerald'}>{item.contribution > 0 ? '+' : ''}{item.contribution.toFixed(3)}</span></div><div className="relative h-1 bg-white/[.06]"><div className={`absolute h-full ${item.contribution > 0 ? 'left-1/2 bg-signal' : 'right-1/2 bg-emerald'}`} style={{ width: `${Math.min(50, Math.abs(item.contribution) * 35)}%` }} /></div></div>)}</div></div>
    <div className="mt-6"><div className="micro-label mb-3">Strategies to investigate</div>{data.suggestions.slice(0, 3).map(item => <div key={item.type} className="mb-3 border-l border-signal/60 pl-3"><div className="text-xs font-medium">{item.type}</div><p className="mt-1 text-[11px] leading-4 text-muted">{item.action}</p></div>)}</div>
    <p className="mt-5 border-t border-white/10 pt-4 text-[10px] leading-4 text-[#6F737B]">{formatPercent(data.threshold, 0)} operating threshold. {data.uncertainty}</p>
  </aside>
}
