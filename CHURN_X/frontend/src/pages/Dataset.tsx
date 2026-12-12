import { Check, Download, FileSpreadsheet, RotateCcw, Upload, X } from 'lucide-react'
import { motion } from 'motion/react'
import { useRef, useState, type DragEvent } from 'react'
import { api, downloadFile } from '../lib/api'
import { useApi } from '../hooks/useApi'
import { Button, ErrorState, LoadingState, MetricCounter, PageHeader, SectionHeading } from '../components/UI'

export default function Dataset() {
  const { data, loading, error, reload, setData } = useApi(api.dataset, [])
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  async function upload(file?: File) {
    if (!file) return
    setBusy('upload'); setActionError(null); setNotice(null)
    try { const response = await api.upload(file); setData(response.summary); setNotice(`${file.name} validated and cleaned. Train a new model to score this dataset.`); window.dispatchEvent(new Event('churnx:data-change')) }
    catch (caught) { setActionError(caught instanceof Error ? caught.message : 'Upload failed') }
    finally { setBusy(null); if (input.current) input.current.value = '' }
  }
  function drop(event: DragEvent) { event.preventDefault(); setDragging(false); void upload(event.dataTransfer.files[0]) }
  async function clean() {
    setBusy('clean'); setActionError(null)
    try { const response = await api.clean(); setData(response.summary); setNotice('Cleaning rules executed against the active dataset.'); window.dispatchEvent(new Event('churnx:data-change')) }
    catch (caught) { setActionError(caught instanceof Error ? caught.message : 'Cleaning failed') }
    finally { setBusy(null) }
  }
  async function restore() {
    if (!window.confirm('Restore the original IBM sample? The active uploaded dataset and model artifact will be replaced.')) return
    setBusy('restore'); setActionError(null)
    try { setData(await api.restore()); setNotice('Original IBM sample restored. Run training to create a matching model.'); window.dispatchEvent(new Event('churnx:data-change')) }
    catch (caught) { setActionError(caught instanceof Error ? caught.message : 'Restore failed') }
    finally { setBusy(null) }
  }

  return <div className="px-4 py-8 md:px-8 lg:px-10"><PageHeader index="03" eyebrow="Dataset processing engine" title="FROM RAW TO RELIABLE." description="Upload the IBM-compatible CSV schema, inspect actual quality issues, execute deterministic cleaning rules, and download the resulting records. Pipeline stages unlock only after backend completion." />
    {notice && <div className="mb-5 flex items-center justify-between border-l-2 border-emerald bg-emerald/[.06] px-4 py-3 text-xs text-emerald" role="status">{notice}<button onClick={() => setNotice(null)} aria-label="Dismiss notification"><X size={14} /></button></div>}
    {actionError && <div className="mb-5"><ErrorState message={actionError} /></div>}
    {loading ? <LoadingState label="Inspecting active CSV schema and values" /> : error || !data ? <ErrorState message={error ?? 'Dataset unavailable'} retry={reload} /> : <>
      <div className="grid gap-4 xl:grid-cols-12">
        <section className="panel p-6 xl:col-span-7 lg:p-8" onDragOver={event => { event.preventDefault(); setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={drop}>
          <div className="micro-label mb-6">01 / Ingest source</div>
          <button onClick={() => input.current?.click()} disabled={busy !== null} className={`flex min-h-64 w-full flex-col items-center justify-center border border-dashed px-6 text-center transition-colors ${dragging ? 'border-signal bg-signal/[.06]' : 'border-white/20 hover:border-white/40'}`}>
            {busy === 'upload' ? <><div className="mb-5 h-10 w-10 animate-spin border border-signal border-t-transparent" /><div className="font-display text-2xl">Validating actual CSV content</div></> : <><Upload className="mb-5 text-signal" size={30} strokeWidth={1.3} /><div className="font-display text-3xl tracking-[-.04em]">Drop a customer CSV here</div><p className="mt-3 max-w-md text-xs leading-5 text-muted">or click to browse · maximum 25 MB · IBM Telco-compatible column names required · processing stays on this machine</p></>}
          </button>
          <input ref={input} type="file" accept=".csv,text/csv" className="hidden" onChange={event => void upload(event.target.files?.[0])} />
          <div className="mt-5 flex flex-wrap gap-3"><Button variant="secondary" onClick={() => void clean()} disabled={busy !== null}><Check size={14} />{busy === 'clean' ? 'Cleaning…' : 'Run cleaning again'}</Button><Button variant="ghost" onClick={() => void restore()} disabled={busy !== null}><RotateCcw size={14} />{busy === 'restore' ? 'Restoring…' : 'Restore IBM sample'}</Button></div>
        </section>
        <aside className="panel flex flex-col p-6 xl:col-span-5 lg:p-8"><div className="micro-label mb-6">02 / Source provenance</div><FileSpreadsheet size={38} strokeWidth={1} className="text-[#5F636B]" /><h2 className="mt-6 font-display text-3xl tracking-[-.04em]">{data.source.name}</h2><p className="mt-4 text-sm leading-6 text-muted">{data.source.description}</p><dl className="mt-6 space-y-3 border-t border-white/10 pt-5 font-mono text-[10px]"><div className="flex justify-between gap-4"><dt className="text-muted">Active SHA</dt><dd>{data.dataset_hash}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted">Schema</dt><dd>{data.inspection.columns} columns</dd></div><div className="flex justify-between gap-4"><dt className="text-muted">Memory</dt><dd>{(data.inspection.memory_bytes / 1024 / 1024).toFixed(2)} MB</dd></div></dl><a href={data.source.url} target="_blank" rel="noreferrer" className="button-secondary mt-auto pt-0">View original source & usage terms</a></aside>
      </div>

      <section className="my-12 border-y border-white/10 py-8"><SectionHeading title="Verifiable processing pipeline" note="Transformation and model-input stages reflect a current model artifact matching the active dataset hash." /><div className="grid md:grid-cols-5">{data.pipeline.map((stage, index) => <div key={stage.id} className="relative border-t border-white/10 py-5 md:border-r md:px-4 md:first:pl-0 md:last:border-r-0"><div className="mb-5 flex items-center gap-3"><span className={`grid h-6 w-6 place-items-center border font-mono text-[9px] ${stage.complete ? 'border-emerald bg-emerald text-obsidian' : 'border-white/20 text-muted'}`}>{stage.complete ? <Check size={12} /> : index + 1}</span>{index < data.pipeline.length - 1 && <motion.div initial={{ scaleX: 0 }} animate={{ scaleX: stage.complete ? 1 : 0 }} className="hidden h-px flex-1 origin-left bg-emerald/50 md:block" />}</div><div className={`font-mono text-[10px] tracking-wider ${stage.complete ? 'text-titanium' : 'text-[#555960]'}`}>{stage.label}</div><div className="micro-label mt-1">{stage.complete ? 'Complete' : 'Awaiting training'}</div></div>)}</div></section>

      <section><SectionHeading index="03 / QUALITY REPORT" title="Measured, not assumed" note="Raw inspection includes blank numeric values detected during CSV parsing. Cleaned inspection reflects the deterministic rules below." /><div className="grid border-l border-t border-white/10 sm:grid-cols-2 xl:grid-cols-4">{[
        { label: 'Valid customer rows', value: data.inspection.rows, suffix: '', detail: `${data.inspection.columns} identified columns` },
        { label: 'Raw missing values', value: data.raw_inspection.missing_total, suffix: '', detail: `${data.inspection.missing_total} remain after cleaning` },
        { label: 'Duplicate rows', value: data.raw_inspection.duplicate_rows, suffix: '', detail: `${data.cleaning.removed_exact_duplicates} removed in cleaning` },
        { label: 'Historical churn', value: data.metrics.historical_churn_rate, suffix: '%', digits: 2, detail: `${data.metrics.churned_customers.toLocaleString()} Yes / ${data.metrics.retained_customers.toLocaleString()} No` },
      ].map(item => <div key={item.label} className="border-b border-r border-white/10 p-6"><div className="micro-label">{item.label}</div><MetricCounter value={item.value} suffix={item.suffix} digits={item.digits ?? 0} className="mt-5 block font-display text-5xl tracking-[-.05em]" /><p className="mt-4 font-mono text-[9px] text-muted">{item.detail}</p></div>)}</div>
        <div className="mt-4 grid gap-4 lg:grid-cols-12"><div className="panel p-6 lg:col-span-5"><div className="micro-label mb-5">Class balance / actual records</div>{Object.entries(data.inspection.class_balance).map(([label, value]) => <div key={label} className="mb-5"><div className="mb-2 flex justify-between text-xs"><span>{label === 'Yes' ? 'Churned' : 'Retained'} / {label}</span><span className="font-mono">{value.toLocaleString()} · {data.inspection.class_balance_percent[label]}%</span></div><div className="h-2 bg-white/[.05]"><motion.div initial={{ width: 0 }} animate={{ width: `${data.inspection.class_balance_percent[label]}%` }} className={`h-full ${label === 'Yes' ? 'bg-signal' : 'bg-emerald'}`} /></div></div>)}<p className="mt-6 text-xs leading-5 text-muted">Class weighting can be changed in the ML Reactor. Every split is stratified to preserve the target ratio.</p></div>
          <div className="panel p-6 lg:col-span-7"><div className="micro-label mb-5">Executed cleaning rules</div><ol className="space-y-4">{data.cleaning.rules.map((rule, index) => <li key={rule} className="grid grid-cols-[28px_1fr] gap-3 text-xs leading-5 text-[#B0B3B8]"><span className="font-mono text-[10px] text-signal">{String(index + 1).padStart(2, '0')}</span>{rule}</li>)}</ol><Button className="mt-6" onClick={() => downloadFile('/dataset/download')}><Download size={14} />Download cleaned CSV</Button></div></div>
      </section>

      <section className="mt-12"><SectionHeading index="04 / SCHEMA INSPECTION" title="Types & missing-value profile" /><div className="panel max-h-96 overflow-auto"><table className="data-table"><thead><tr><th>Column</th><th>Pandas dtype</th><th>Raw missing</th><th>Clean missing</th><th>Profile</th></tr></thead><tbody>{data.columns.map(column => <tr key={column}><td className="font-mono text-signal">{column}</td><td className="font-mono text-muted">{data.inspection.column_types[column]}</td><td>{data.raw_inspection.missing[column] ?? 0}</td><td>{data.inspection.missing[column] ?? 0}</td><td className="w-1/3"><div className="h-1 max-w-48 bg-white/[.05]"><div className="h-full bg-amber" style={{ width: `${Math.min(100, (data.raw_inspection.missing[column] ?? 0) / data.inspection.rows * 100)}%` }} /></div></td></tr>)}</tbody></table></div></section>

      <section className="mt-12"><SectionHeading index="05 / DATASET PREVIEW" title="The first twelve cleaned records" note="Values are read directly from the active dataset; no demonstration customer records are injected." /><div className="panel overflow-auto"><table className="data-table"><thead><tr>{data.columns.map(column => <th key={column}>{column}</th>)}</tr></thead><tbody>{data.preview.map((row, index) => <tr key={String(row.customerID ?? index)}>{data.columns.map(column => <td key={column} className={column === 'customerID' || column === 'Churn' ? 'font-mono text-signal' : 'text-[#B5B7BC]'}>{String(row[column] ?? '—')}</td>)}</tr>)}</tbody></table></div></section>
    </>}
  </div>
}
