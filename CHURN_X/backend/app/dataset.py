import hashlib
import json
import os
import shutil
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
SERVERLESS = os.getenv("VERCEL") == "1"
SOURCE_DATA_DIR = ROOT / "data"
SOURCE_ARTIFACT_DIR = ROOT / "backend" / "artifacts"
RUNTIME_ROOT = Path(os.getenv("CHURNX_RUNTIME_DIR", "/tmp/churnx"))
DATA_DIR = RUNTIME_ROOT / "data" if SERVERLESS else SOURCE_DATA_DIR
ORIGINAL_PATH = SOURCE_DATA_DIR / "Telco-Customer-Churn.csv"
ACTIVE_PATH = DATA_DIR / "active.csv"
CLEANED_PATH = DATA_DIR / "cleaned.csv"
PREDICTIONS_PATH = DATA_DIR / "predictions.csv"
ARTIFACT_DIR = RUNTIME_ROOT / "artifacts" if SERVERLESS else SOURCE_ARTIFACT_DIR
MODEL_PATH = ARTIFACT_DIR / "model.joblib"
RESULTS_PATH = ARTIFACT_DIR / "results.json"

TARGET = "Churn"
ID_COLUMN = "customerID"
NUMERIC_FEATURES = ["tenure", "MonthlyCharges", "TotalCharges"]
CATEGORICAL_FEATURES = [
    "gender", "SeniorCitizen", "Partner", "Dependents", "PhoneService",
    "MultipleLines", "InternetService", "OnlineSecurity", "OnlineBackup",
    "DeviceProtection", "TechSupport", "StreamingTV", "StreamingMovies",
    "Contract", "PaperlessBilling", "PaymentMethod",
]
FEATURES = NUMERIC_FEATURES + CATEGORICAL_FEATURES
REQUIRED_COLUMNS = [ID_COLUMN, *FEATURES, TARGET]
SOURCE = {
    "name": "IBM Telco Customer Churn",
    "url": "https://github.com/IBM/telco-customer-churn-on-icp4d",
    "license": "IBM sample data; refer to the source repository for usage terms",
    "description": "Fictional telco customer records published by IBM for churn-analysis education.",
}


def ensure_directories() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    if not ACTIVE_PATH.exists():
        shutil.copyfile(ORIGINAL_PATH, ACTIVE_PATH)
    if SERVERLESS:
        for path in [CLEANED_PATH, PREDICTIONS_PATH]:
            source = SOURCE_DATA_DIR / path.name
            if not path.exists() and source.exists():
                shutil.copyfile(source, path)
        for path in [MODEL_PATH, RESULTS_PATH]:
            source = SOURCE_ARTIFACT_DIR / path.name
            if not path.exists() and source.exists():
                shutil.copyfile(source, path)


def dataset_hash(path: Path = ACTIVE_PATH) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()[:16]


def json_value(value: Any) -> Any:
    if isinstance(value, dict):
        return {str(key): json_value(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [json_value(item) for item in value]
    if isinstance(value, (np.integer,)):
        return int(value)
    if isinstance(value, (np.floating,)):
        return None if not np.isfinite(value) else float(value)
    if isinstance(value, float):
        return None if not np.isfinite(value) else value
    if pd.isna(value):
        return None
    return value


def records(frame: pd.DataFrame) -> list[dict[str, Any]]:
    return json_value(frame.to_dict(orient="records"))


def inspect_dataset(frame: pd.DataFrame) -> dict[str, Any]:
    missing = {column: int(frame[column].isna().sum()) for column in frame.columns}
    blank_total_charges = int(frame["TotalCharges"].astype(str).str.strip().eq("").sum()) if "TotalCharges" in frame else 0
    churn = frame[TARGET].astype(str).str.strip() if TARGET in frame else pd.Series(dtype=str)
    return {
        "rows": int(len(frame)),
        "columns": int(len(frame.columns)),
        "column_types": {column: str(dtype) for column, dtype in frame.dtypes.items()},
        "missing": missing,
        "missing_total": int(sum(missing.values()) + blank_total_charges),
        "blank_total_charges": blank_total_charges,
        "duplicate_rows": int(frame.duplicated().sum()),
        "duplicate_customer_ids": int(frame[ID_COLUMN].duplicated().sum()) if ID_COLUMN in frame else 0,
        "class_balance": {str(key): int(value) for key, value in churn.value_counts().items()},
        "class_balance_percent": {str(key): round(float(value), 2) for key, value in churn.value_counts(normalize=True).mul(100).items()},
        "memory_bytes": int(frame.memory_usage(deep=True).sum()),
    }


def clean_dataset(raw: pd.DataFrame, for_model: bool = False) -> tuple[pd.DataFrame, dict[str, Any]]:
    missing_columns = [column for column in REQUIRED_COLUMNS if column not in raw.columns]
    if missing_columns:
        raise ValueError(f"Missing required columns: {', '.join(missing_columns)}")
    before = inspect_dataset(raw)
    frame = raw[REQUIRED_COLUMNS].copy()
    frame.columns = [column.strip() for column in frame.columns]
    for column in [ID_COLUMN, TARGET, *CATEGORICAL_FEATURES]:
        frame[column] = frame[column].where(frame[column].notna(), None)
        frame[column] = frame[column].astype(str).str.strip().replace({"nan": np.nan, "None": np.nan, "": np.nan})
    if frame.empty:
        raise ValueError("The dataset contains no rows.")
    if frame[ID_COLUMN].isna().any():
        raise ValueError("customerID cannot contain missing values.")
    if frame[TARGET].isna().any():
        raise ValueError("Churn cannot contain missing values.")
    blank_charges = frame["TotalCharges"].astype(str).str.strip().eq("")
    frame.loc[blank_charges, "TotalCharges"] = np.nan
    frame["TotalCharges"] = pd.to_numeric(frame["TotalCharges"], errors="coerce")
    frame["MonthlyCharges"] = pd.to_numeric(frame["MonthlyCharges"], errors="coerce")
    frame["tenure"] = pd.to_numeric(frame["tenure"], errors="coerce")
    invalid_targets = sorted(set(frame[TARGET].dropna()) - {"Yes", "No"})
    if invalid_targets:
        raise ValueError(f"Churn must contain only Yes/No values; found {invalid_targets}")
    exact_duplicates = int(frame.duplicated().sum())
    frame = frame.drop_duplicates()
    duplicate_ids = int(frame[ID_COLUMN].duplicated().sum())
    frame = frame.drop_duplicates(subset=[ID_COLUMN], keep="first")
    missing_numeric = {column: int(frame[column].isna().sum()) for column in NUMERIC_FEATURES}
    if not for_model:
        frame["tenure"] = frame["tenure"].fillna(0)
        frame["MonthlyCharges"] = frame["MonthlyCharges"].fillna(frame["MonthlyCharges"].median())
    frame["tenure"] = frame["tenure"].clip(lower=0)
    frame["MonthlyCharges"] = frame["MonthlyCharges"].clip(lower=0)
    zero_tenure_missing = frame["TotalCharges"].isna() & frame["tenure"].eq(0)
    frame.loc[zero_tenure_missing, "TotalCharges"] = 0
    if not for_model:
        frame["TotalCharges"] = frame["TotalCharges"].fillna(frame["TotalCharges"].median())
    frame["TotalCharges"] = frame["TotalCharges"].clip(lower=0)
    frame["tenure"] = frame["tenure"].round()
    if not for_model:
        frame["tenure"] = frame["tenure"].astype(int)
    frame["SeniorCitizen"] = frame["SeniorCitizen"].replace({"0.0": "0", "1.0": "1"})
    if not for_model and frame[CATEGORICAL_FEATURES].isna().any().any():
        for column in CATEGORICAL_FEATURES:
            mode = frame[column].mode()
            frame[column] = frame[column].fillna(mode.iloc[0] if not mode.empty else "Unknown")
    frame = frame.reset_index(drop=True)
    after = inspect_dataset(frame)
    report = {
        "before": before,
        "after": after,
        "removed_exact_duplicates": exact_duplicates,
        "removed_duplicate_ids": duplicate_ids,
        "imputed_numeric": missing_numeric,
        "zero_tenure_total_charges_set_to_zero": int(zero_tenure_missing.sum()),
        "rules": [
            "Trim whitespace and standardize column types",
            "Remove exact duplicate rows, then retain the first record per customerID",
            "Set blank TotalCharges to 0 when tenure is 0; descriptive cleaned output uses dataset medians for other numeric gaps",
            "Model input leaves learned numeric and categorical imputation to the training-only scikit-learn Pipeline",
            "Descriptive output imputes missing MonthlyCharges with the median and missing tenure with 0",
            "Validate Churn as a binary Yes/No target",
        ],
    }
    return frame, report


def load_active() -> pd.DataFrame:
    ensure_directories()
    raw = pd.read_csv(ACTIVE_PATH, dtype={"SeniorCitizen": str})
    cleaned, _ = clean_dataset(raw)
    return cleaned


def dataset_summary() -> dict[str, Any]:
    ensure_directories()
    raw = pd.read_csv(ACTIVE_PATH)
    cleaned, report = clean_dataset(raw)
    churned = int(cleaned[TARGET].eq("Yes").sum())
    model_ready = MODEL_PATH.exists() and RESULTS_PATH.exists()
    model_current = False
    if model_ready:
        try:
            result = json.loads(RESULTS_PATH.read_text())
            model_current = result.get("dataset_hash") == dataset_hash()
        except (json.JSONDecodeError, OSError):
            model_current = False
    return {
        "source": SOURCE,
        "dataset_hash": dataset_hash(),
        "inspection": report["after"],
        "raw_inspection": report["before"],
        "cleaning": report,
        "preview": records(cleaned.head(12)),
        "columns": list(cleaned.columns),
        "numeric_summary": json_value(cleaned[NUMERIC_FEATURES].describe().to_dict()),
        "metrics": {
            "total_customers": int(len(cleaned)),
            "churned_customers": churned,
            "retained_customers": int(len(cleaned) - churned),
            "historical_churn_rate": round(churned / len(cleaned) * 100, 2) if len(cleaned) else 0,
        },
        "model_status": "ready" if model_current else ("stale" if model_ready else "not_trained"),
        "pipeline": [
            {"id": "raw", "label": "RAW DATA", "complete": True},
            {"id": "validation", "label": "VALIDATION", "complete": True},
            {"id": "cleaning", "label": "CLEANING", "complete": CLEANED_PATH.exists()},
            {"id": "transformation", "label": "TRANSFORMATION", "complete": model_current},
            {"id": "model_input", "label": "MODEL INPUT", "complete": model_current},
        ],
    }


def save_upload(raw: pd.DataFrame) -> dict[str, Any]:
    ensure_directories()
    cleaned, report = clean_dataset(raw)
    raw.to_csv(ACTIVE_PATH, index=False)
    cleaned.to_csv(CLEANED_PATH, index=False)
    for path in [MODEL_PATH, RESULTS_PATH, PREDICTIONS_PATH]:
        if path.exists():
            path.unlink()
    return {"summary": dataset_summary(), "cleaning": report}


def restore_original() -> dict[str, Any]:
    ensure_directories()
    shutil.copyfile(ORIGINAL_PATH, ACTIVE_PATH)
    raw = pd.read_csv(ORIGINAL_PATH)
    cleaned, _ = clean_dataset(raw)
    cleaned.to_csv(CLEANED_PATH, index=False)
    for path in [MODEL_PATH, RESULTS_PATH, PREDICTIONS_PATH]:
        if path.exists():
            path.unlink()
    return dataset_summary()
