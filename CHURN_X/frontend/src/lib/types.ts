export type RiskLevel = 'low' | 'moderate' | 'high'

export interface DatasetSummary {
  source: { name: string; url: string; license: string; description: string }
  dataset_hash: string
  inspection: {
    rows: number
    columns: number
    column_types: Record<string, string>
    missing: Record<string, number>
    missing_total: number
    duplicate_rows: number
    duplicate_customer_ids: number
    class_balance: Record<string, number>
    class_balance_percent: Record<string, number>
    memory_bytes: number
  }
  raw_inspection: DatasetSummary['inspection']
  cleaning: {
    before: DatasetSummary['inspection']
    after: DatasetSummary['inspection']
    removed_exact_duplicates: number
    removed_duplicate_ids: number
    imputed_numeric: Record<string, number>
    zero_tenure_total_charges_set_to_zero: number
    rules: string[]
  }
  preview: Record<string, string | number | null>[]
  columns: string[]
  numeric_summary: Record<string, Record<string, number>>
  metrics: { total_customers: number; churned_customers: number; retained_customers: number; historical_churn_rate: number }
  model_status: 'ready' | 'stale' | 'not_trained'
  pipeline: { id: string; label: string; complete: boolean }[]
}

export interface Metrics {
  threshold: number
  accuracy: number
  precision: number
  recall: number
  f1: number
  roc_auc: number
  log_loss: number
  confusion_matrix: { tn: number; fp: number; fn: number; tp: number }
  support: number
  predicted_positive: number
  actual_positive: number
}

export interface ModelResults {
  run_id: string
  created_at: string
  dataset_hash: string
  config: { test_size: number; random_seed: number; regularization: number; class_weight: string; threshold: number }
  algorithm: string
  preprocessing: string
  split: { train: number; validation: number; test: number; stratified: boolean; test_policy: string }
  metrics: Metrics
  validation_metrics: Metrics
  baseline: { algorithm: string; metrics: Metrics }
  curves: { roc: { fpr: number; tpr: number; threshold: number }[]; pr: { recall: number; precision: number; threshold: number }[] }
  threshold_curve: Metrics[]
  coefficients: { feature: string; coefficient: number; odds_ratio: number }[]
  classification_report: Record<string, unknown>
  errors: {
    false_positives: Record<string, string | number>[]
    false_negatives: Record<string, string | number>[]
    false_positive_count: number
    false_negative_count: number
  }
  cleaning: DatasetSummary['cleaning']
  high_risk_customers: number
  probability_distribution: { bin: string; start: number; count: number }[]
  limitations: string[]
}

export interface UniversePoint {
  customerID: string
  x: number
  y: number
  z: number
  tenure: number
  MonthlyCharges: number
  TotalCharges: number
  Contract: string
  InternetService: string
  TechSupport: string
  PaymentMethod: string
  PaperlessBilling: string
  churn_probability: number
  risk_level: RiskLevel
  Churn: string
  imputed_features?: string[]
}

export interface Customer extends Record<string, string | number> {
  customerID: string
  churn_probability: number
  risk_level: RiskLevel
  predicted_churn: string
  Churn: string
  tenure: number
  MonthlyCharges: number
  TotalCharges: number
  Contract: string
  InternetService: string
}

export interface Contribution {
  feature: string
  input_value: string | number
  contribution: number
  direction: string
}

export interface Prediction {
  customer_id?: string
  churn_probability: number
  predicted_churn: string
  risk_level: RiskLevel
  threshold: number
  base_logit: number
  contributions: Contribution[]
  explanation_method: string
  suggestions: { type: string; trigger: string; action: string }[]
  uncertainty: string
  actual_churn?: string
  customer?: Customer
}

export interface EDAData {
  rows: number
  empty?: boolean
  filters: Record<string, string>
  churn_distribution: { name: string; value: number }[]
  tenure_histogram: { label: string; start: number; end: number; count: number }[]
  charges_histogram: { label: string; start: number; end: number; count: number }[]
  contract_comparison: Record<string, string | number>[]
  payment_comparison: Record<string, string | number>[]
  internet_comparison: Record<string, string | number>[]
  correlation: { columns: string[]; values: number[][] }
  box_plots: { tenure: { churn: string; values: number[]; min: number; q1: number; median: number; q3: number; max: number; mean: number }[]; monthly_charges: EDAData['box_plots']['tenure'] }
  missing: { column: string; missing: number; percent: number }[]
  observations: string[]
  facets: { contracts: string[]; internet_services: string[]; payment_methods: string[] }
  summary: { median_tenure: number; mean_monthly_charges: number; observed_churn_rate: number }
}

export interface Metadata {
  features: string[]
  numeric_features: string[]
  categorical_features: string[]
  options: Record<string, string[]>
  ranges: Record<string, { min: number; max: number; median: number }>
}

export interface TrainingState {
  run_id: string
  status: 'running' | 'complete' | 'error'
  stages: Record<string, 'pending' | 'active' | 'complete'>
  result: ModelResults | null
  error: string | null
}
