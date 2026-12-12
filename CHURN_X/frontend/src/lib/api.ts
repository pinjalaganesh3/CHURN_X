import type { BatchRequest } from './internal-types'
import type { Customer, DatasetSummary, EDAData, Metadata, Metrics, ModelResults, Prediction, TrainingState, UniversePoint } from './types'

const API = '/api'

export async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: options?.body instanceof FormData ? options.headers : { 'Content-Type': 'application/json', ...options?.headers },
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({ detail: `Request failed with status ${response.status}` }))
    throw new Error(typeof body.detail === 'string' ? body.detail : 'The request could not be completed.')
  }
  return response.json()
}

export const api = {
  overview: () => request<{ dataset: DatasetSummary; model: ModelResults | null }>('/overview'),
  dataset: () => request<DatasetSummary>('/dataset/summary'),
  upload: (file: File) => {
    const body = new FormData()
    body.append('file', file)
    return request<{ summary: DatasetSummary }>('/dataset/upload', { method: 'POST', body })
  },
  clean: () => request<{ summary: DatasetSummary }>('/dataset/clean', { method: 'POST' }),
  restore: () => request<DatasetSummary>('/dataset/restore', { method: 'POST' }),
  metadata: () => request<Metadata>('/metadata'),
  eda: (params: URLSearchParams) => request<EDAData>(`/eda?${params}`),
  results: () => request<ModelResults>('/model/results'),
  train: (config: unknown) => request<TrainingState>('/model/train', { method: 'POST', body: JSON.stringify(config) }),
  trainingStatus: (runId: string) => request<TrainingState>(`/model/runs/${runId}`),
  threshold: (threshold: number) => request<{ metrics: Metrics; test_policy: string; final_test_metrics: Metrics }>(`/model/threshold?threshold=${threshold}`),
  universe: () => request<{ points: UniversePoint[]; encoding: Record<string, string>; note: string }>('/universe'),
  customers: (params: URLSearchParams) => request<{ items: Customer[]; total: number; page: number; pages: number; facets: { contracts: string[]; internet_services: string[] }; risk_counts: Record<string, number> }>(`/customers?${params}`),
  customer: (id: string) => request<Prediction>(`/customers/${encodeURIComponent(id)}`),
  predict: (payload: unknown) => request<Prediction>('/predict', { method: 'POST', body: JSON.stringify(payload) }),
  batch: (payload: BatchRequest) => request<{ items: Customer[]; requested: number; predicted: number }>('/customers/batch', { method: 'POST', body: JSON.stringify(payload) }),
}

export function downloadFile(path: string) {
  const anchor = document.createElement('a')
  anchor.href = `${API}${path}`
  anchor.download = ''
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
}
