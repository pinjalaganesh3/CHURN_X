import { scaleLinear } from 'd3'
import { ArrowDown, ArrowUp, Download, Layers3, Search } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { api, downloadFile } from '../lib/api'
import { useApi } from '../hooks/useApi'
import type { Customer, UniversePoint } from '../lib/types'
import { downloadBlob, formatPercent, riskColors } from '../lib/utils'
import CustomerDetail from '../components/CustomerDetail'
import { Button, EmptyState, ErrorState, LoadingState, MetricCounter, PageHeader, RiskBadge, SectionHeading } from '../components/UI'

function RiskMap({ points, onSelect }: { points: UniversePoint[]; onSelect: (id: string) => void }) {
  const x = scaleLinear().domain([0, Math.max(72, ...points.map(point => point.tenure))]).range([45, 880])
  const y = scaleLinear().domain([0, 1]).range([350, 25])
  return <svg viewBox="0 0 920 390" className="h-full min-h-80 w-full" role="img" aria-label={`Risk map of ${points.length} customers by tenure and estimated churn probability`}>
    {[0, .25, .5, .75, 1].map(value => <g key={value}><line x1={45} x2={880} y1={y(value)} y2={y(value)} stroke="#24262B" /><text x={35} y={y(value) + 3} textAnchor="end" fill="#777B84" fontSize="9" fontFamily="JetBrains Mono">{value.toFixed(2)}</text></g>)}
    {[0, 18, 36, 54, 72].map(value => <text key={value} x={x(value)} y={374} textAnchor="middle" fill="#777B84" fontSize="9" fontFamily="JetBrains Mono">{value}</text>)}
    <line x1={45} x2={880} y1={y(.65)} y2={y(.65)} stroke="#FF5924" strokeDasharray="4 5" opacity={.6} />
    {points.map(point => <circle key={point.customerID} cx={x(point.tenure)} cy={y(point.churn_probability)} r={3.1} fill={riskColors[point.risk_level]} fillOpacity={.65} className="cursor-pointer" onClick={() => onSelect(point.customerID)}><title>{`${point.customerID}: ${formatPercent(point.churn_probability)} estimated churn, ${point.tenure} months tenure. Click to inspect.`}</title></circle>)}
    <text x={460} y={389} textAnchor="middle" fill="#92969E" fontSize="9" fontFamily="JetBrains Mono">TENURE / MONTHS</text>
  </svg>
}

export default function Retention() {
  const [searchInput, setSearchInput] = useState('')
  const [search, setSearch] = useState('')
  const [risk, setRisk] = useState('All')
  const [contract, setContract] = useState('All')
  const [service, setService] = useState('All')
  const [minimum, setMinimum] = useState(0)
  const [sort, setSort] = useState('churn_probability')
  const [order, setOrder] = useState<'asc' | 'desc'>('desc')
  const [page, setPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [detailId, setDetailId] = useState<string | null>(null)
  const [batchNotice, setBatchNotice] = useState<string | null>(null)
  const [batchLoading, setBatchLoading] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  useEffect(() => { const timer = window.setTimeout(() => { setSearch(searchInput); setPage(1) }, 250); return () => window.clearTimeout(timer) }, [searchInput])
  const params = useMemo(() => new URLSearchParams({ search, risk, contract, internet_service: service, min_probability: String(minimum), max_probability: '1', sort, order, page: String(page), page_size: '25' }), [search, risk, contract, service, minimum, sort, order, page])
  const { data, loading, error, reload } = useApi(() => api.customers(params), [params.toString()])
  const { data: universe } = useApi(api.universe, [])
  const mapPoints = useMemo(() => (universe?.points ?? []).filter(point => (risk === 'All' || point.risk_level === risk) && (contract === 'All' || point.Contract === contract) && (service === 'All' || point.InternetService === service) && point.churn_probability >= minimum && (!search || point.customerID.toLowerCase().includes(search.toLowerCase()))), [universe, risk, contract, service, minimum, search])
  const exportParams = useMemo(() => new URLSearchParams({ search, risk, contract, internet_service: service, min_probability: String(minimum), max_probability: '1' }), [search, risk, contract, service, minimum])

  function updateSort(column: string) { if (sort === column) setOrder(current => current === 'desc' ? 'asc' : 'desc'); else { setSort(column); setOrder('desc') }; setPage(1) }
  function toggle(id: string) { setSelectedIds(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next }) }
  function togglePage() { if (!data) return; setSelectedIds(current => { const next = new Set(current); const all = data.items.every(item => next.has(item.customerID)); data.items.forEach(item => all ? next.delete(item.customerID) : next.add(item.customerID)); return next }) }
  async function batch() {
    if (!selectedIds.size) return
    setBatchLoading(true); setActionError(null)
    try { const result = await api.batch({ customer_ids: [...selectedIds] }); setBatchNotice(`${result.predicted} of ${result.requested} selected records scored by the active pipeline.`); const header = Object.keys(result.items[0] ?? {}); const csv = [header.join(','), ...result.items.map(item => header.map(key => JSON.stringify(item[key] ?? '')).join(','))].join('\n'); if (result.items.length) downloadBlob(csv, 'CHURN_X_batch_predictions.csv') }
    catch (caught) { setActionError(caught instanceof Error ? caught.message : 'Batch prediction failed') }
    finally { setBatchLoading(false) }
  }
  function reset() { setSearchInput(''); setSearch(''); setRisk('All'); setContract('All'); setService('All'); setMinimum(0); setPage(1) }

  return <div className="px-4 py-8 md:px-8 lg:px-10"><PageHeader index="08" eyebrow="Retention intelligence center" title="FROM SIGNAL TO INVESTIGATION." description="Segment actual model estimates, explore customer details, run batch retrieval, and export transparent results. Retention suggestions are strategies to investigate—not guaranteed interventions." />
    {data && <section className="mb-8 grid border-l border-t border-white/10 sm:grid-cols-3">{(['low', 'moderate', 'high'] as const).map(level => <button key={level} onClick={() => { setRisk(risk === level ? 'All' : level); setPage(1) }} className={`border-b border-r border-white/10 p-5 text-left transition-colors ${risk === level ? 'bg-white/[.05]' : 'hover:bg-white/[.025]'}`}><div className="micro-label" style={{ color: riskColors[level] }}>{level} estimated risk</div><MetricCounter value={data.risk_counts[level] ?? 0} className="mt-3 block font-display text-4xl" /><div className="mt-2 font-mono text-[8px] text-muted">{level === 'low' ? 'P < 0.35' : level === 'moderate' ? '0.35 ≤ P < 0.65' : 'P ≥ 0.65'} / CLICK TO FILTER</div></button>)}</section>}

    <section className="mb-4"><SectionHeading index="01 / RISK MAP" title="Tenure × estimated probability" note={`${mapPoints.length.toLocaleString()} records match the current filters. Click any point for model-based details.`} /><div className="panel h-[410px]">{mapPoints.length ? <RiskMap points={mapPoints} onSelect={setDetailId} /> : <EmptyState title="No matching risk points" detail="Reset filters to restore the customer map." />}</div></section>

    <section className="mt-12"><SectionHeading index="02 / CUSTOMER EXPLORER" title="Search, sort, select, export" note="All probabilities originate from the active trained model. Historical Churn is an observed outcome; predicted_churn uses the run's configured threshold." action={<div className="flex gap-2"><Button variant="secondary" onClick={() => downloadFile(`/customers/export?${exportParams}`)}><Download size={13} />Export filtered CSV</Button><Button onClick={() => void batch()} disabled={!selectedIds.size || batchLoading}><Layers3 size={13} />{batchLoading ? 'Scoring…' : `Batch predict ${selectedIds.size || ''}`}</Button></div>} />
      {batchNotice && <div className="mb-4 border-l-2 border-emerald bg-emerald/[.05] px-4 py-3 text-xs text-emerald">{batchNotice} CSV download prepared.</div>}{actionError && <div className="mb-4"><ErrorState message={actionError} /></div>}
      <div className="mb-4 grid gap-3 border-y border-white/10 py-4 md:grid-cols-2 xl:grid-cols-12"><label className="relative xl:col-span-3"><span className="field-label">Search customerID</span><Search size={13} className="absolute bottom-4 left-3 text-muted" /><input className="field !pl-9" value={searchInput} onChange={event => setSearchInput(event.target.value)} placeholder="e.g. 7590-VHVEG" /></label><label className="xl:col-span-2"><span className="field-label">Risk</span><select className="field" value={risk} onChange={event => { setRisk(event.target.value); setPage(1) }}><option value="All">All bands</option><option value="low">Low</option><option value="moderate">Moderate</option><option value="high">High</option></select></label><label className="xl:col-span-2"><span className="field-label">Contract</span><select className="field" value={contract} onChange={event => { setContract(event.target.value); setPage(1) }}><option value="All">All contracts</option>{data?.facets.contracts.map(value => <option key={value}>{value}</option>)}</select></label><label className="xl:col-span-2"><span className="field-label">Internet service</span><select className="field" value={service} onChange={event => { setService(event.target.value); setPage(1) }}><option value="All">All services</option>{data?.facets.internet_services.map(value => <option key={value}>{value}</option>)}</select></label><label className="xl:col-span-2"><span className="field-label">Minimum probability / {minimum.toFixed(2)}</span><input type="range" min="0" max="0.95" step="0.05" value={minimum} onChange={event => { setMinimum(Number(event.target.value)); setPage(1) }} className="mt-3 w-full" /></label><div className="flex items-end xl:col-span-1"><button className="button-ghost" onClick={reset}>Reset</button></div></div>
      {loading ? <LoadingState label="Querying actual customer predictions" /> : error || !data ? <ErrorState message={error ?? 'Customer explorer unavailable'} retry={reload} /> : data.items.length === 0 ? <EmptyState title="No customers found" detail="Change the search or filters to widen the result set." /> : <>
        <div className="panel overflow-auto"><table className="data-table"><thead><tr><th><input type="checkbox" aria-label="Select all customers on this page" checked={data.items.every(item => selectedIds.has(item.customerID))} onChange={togglePage} /></th>{[['customerID', 'Customer'], ['churn_probability', 'Probability'], ['risk_level', 'Risk'], ['tenure', 'Tenure'], ['MonthlyCharges', 'Monthly'], ['Contract', 'Contract'], ['Churn', 'Historical']].map(([key, label]) => <th key={key}><button onClick={() => updateSort(key)} className="flex items-center gap-1 uppercase">{label}{sort === key && (order === 'desc' ? <ArrowDown size={10} /> : <ArrowUp size={10} />)}</button></th>)}<th>Detail</th></tr></thead><tbody>{data.items.map((customer: Customer) => <tr key={customer.customerID} className={selectedIds.has(customer.customerID) ? 'bg-signal/[.035]' : ''}><td><input type="checkbox" aria-label={`Select ${customer.customerID}`} checked={selectedIds.has(customer.customerID)} onChange={() => toggle(customer.customerID)} /></td><td className="font-mono text-signal">{customer.customerID}</td><td className="font-mono">{formatPercent(customer.churn_probability, 2)}</td><td><RiskBadge risk={customer.risk_level} /></td><td>{customer.tenure} mo</td><td>{customer.MonthlyCharges == null ? '—' : `$${customer.MonthlyCharges.toFixed(2)}`}</td><td>{customer.Contract}</td><td>{customer.Churn}</td><td><button className="button-ghost !min-h-7 !px-2" onClick={() => setDetailId(customer.customerID)}>Inspect →</button></td></tr>)}</tbody></table></div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4"><div className="micro-label">{data.total.toLocaleString()} matching customers · page {data.page} of {data.pages}</div><div className="flex gap-2"><button className="button-secondary" disabled={page <= 1} onClick={() => setPage(current => current - 1)}>Previous</button><button className="button-secondary" disabled={page >= data.pages} onClick={() => setPage(current => current + 1)}>Next</button></div></div>
      </>}
    </section>
    {detailId && <div className="fixed inset-0 z-50 flex justify-end bg-black/65" onClick={() => setDetailId(null)}><div className="h-full w-full max-w-md overflow-y-auto bg-[#090A0C] p-4" onClick={event => event.stopPropagation()}><CustomerDetail customerId={detailId} close={() => setDetailId(null)} /></div></div>}
  </div>
}
