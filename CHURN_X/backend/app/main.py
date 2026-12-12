import io
from contextlib import asynccontextmanager
from typing import Literal

import pandas as pd
from fastapi import FastAPI, File, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse

from .dataset import (
    CATEGORICAL_FEATURES,
    CLEANED_PATH,
    FEATURES,
    ID_COLUMN,
    MODEL_PATH,
    NUMERIC_FEATURES,
    ORIGINAL_PATH,
    ACTIVE_PATH,
    SOURCE,
    clean_dataset,
    dataset_summary,
    ensure_directories,
    load_active,
    records,
    restore_original,
    save_upload,
)
from .db import initialize, recent_runs, record_prediction
from .eda import exploratory_analysis
from .model import (
    customer_frame,
    load_results,
    predict_customer,
    predict_existing,
    training_manager,
    universe,
    validation_threshold,
)
from .schemas import BatchRequest, PredictionRequest, TrainConfig

@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_directories()
    initialize()
    if not CLEANED_PATH.exists():
        cleaned, _ = clean_dataset(pd.read_csv(ORIGINAL_PATH))
        cleaned.to_csv(CLEANED_PATH, index=False)
    yield


app = FastAPI(title="CHURN//X API", version="1.0.0", description="Customer Retention Intelligence with verifiable scikit-learn operations.", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def model_error(error: FileNotFoundError) -> HTTPException:
    return HTTPException(status_code=409, detail=str(error))


@app.get("/api/health")
def health() -> dict:
    summary = dataset_summary()
    return {"status": "ok", "service": "CHURN//X", "model_status": summary["model_status"], "dataset_hash": summary["dataset_hash"]}


@app.get("/api/overview")
def overview() -> dict:
    summary = dataset_summary()
    result = None
    if summary["model_status"] == "ready":
        result = load_results()
    return {"dataset": summary, "model": result}


@app.get("/api/dataset/summary")
def get_dataset_summary() -> dict:
    return dataset_summary()


@app.post("/api/dataset/upload")
async def upload_dataset(file: UploadFile = File(...)) -> dict:
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Upload a CSV file.")
    content = await file.read()
    if len(content) > 25 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="CSV uploads are limited to 25 MB.")
    try:
        raw = pd.read_csv(io.BytesIO(content))
        return save_upload(raw)
    except (ValueError, pd.errors.ParserError, UnicodeDecodeError) as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


@app.post("/api/dataset/clean")
def clean_active_dataset() -> dict:
    try:
        cleaned, report = clean_dataset(pd.read_csv(ACTIVE_PATH))
        cleaned.to_csv(CLEANED_PATH, index=False)
        return {"cleaning": report, "summary": dataset_summary()}
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from error


@app.post("/api/dataset/restore")
def restore_dataset() -> dict:
    return restore_original()


@app.get("/api/dataset/download")
def download_dataset() -> FileResponse:
    if not CLEANED_PATH.exists():
        cleaned, _ = clean_dataset(load_active())
        cleaned.to_csv(CLEANED_PATH, index=False)
    return FileResponse(CLEANED_PATH, filename="CHURN_X_cleaned.csv", media_type="text/csv")


@app.get("/api/dataset/original")
def download_original_dataset() -> FileResponse:
    return FileResponse(ORIGINAL_PATH, filename="IBM_Telco_Customer_Churn_original.csv", media_type="text/csv")


@app.get("/api/metadata")
def metadata() -> dict:
    frame = load_active()
    return {
        "features": FEATURES,
        "numeric_features": NUMERIC_FEATURES,
        "categorical_features": CATEGORICAL_FEATURES,
        "options": {column: sorted(frame[column].astype(str).unique().tolist()) for column in CATEGORICAL_FEATURES},
        "ranges": {column: {"min": float(frame[column].min()), "max": float(frame[column].max()), "median": float(frame[column].median())} for column in NUMERIC_FEATURES},
        "source": SOURCE,
    }


@app.get("/api/eda")
def eda(contract: str = "All", internet_service: str = "All", payment_method: str = "All") -> dict:
    return exploratory_analysis(contract, internet_service, payment_method)


@app.post("/api/model/train", status_code=202)
def train(config: TrainConfig) -> dict:
    try:
        run_id = training_manager.start(config)
    except RuntimeError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    return training_manager.get(run_id) or {"run_id": run_id, "status": "running", "stages": {}, "result": None, "error": None}


@app.get("/api/model/runs/{run_id}")
def training_status(run_id: str) -> dict:
    state = training_manager.get(run_id)
    if state is None:
        raise HTTPException(status_code=404, detail="Training job not found. Jobs are held in memory during this API process.")
    return state


@app.get("/api/model/results")
def model_results() -> dict:
    try:
        return load_results()
    except FileNotFoundError as error:
        raise model_error(error) from error


@app.get("/api/model/runs")
def model_runs() -> dict:
    return {"runs": recent_runs()}


@app.get("/api/model/threshold")
def threshold_explorer(threshold: float = Query(ge=0.05, le=0.95)) -> dict:
    try:
        return validation_threshold(threshold)
    except FileNotFoundError as error:
        raise model_error(error) from error


@app.get("/api/universe")
def customer_universe() -> dict:
    try:
        points = universe()
        return {
            "points": points,
            "encoding": {"x": "Min-max normalized tenure", "y": "Min-max normalized monthly charges", "z": "Estimated churn probability centered at 0.5"},
            "note": "Every position and color originates from the active dataset or model prediction. If an uploaded record has missing numeric coordinates, training-fitted imputation is used and identified in imputed_features. No cluster or relationship is inferred from spatial proximity.",
        }
    except FileNotFoundError as error:
        raise model_error(error) from error


@app.get("/api/customers")
def customers(
    search: str = "",
    risk: str = "All",
    contract: str = "All",
    internet_service: str = "All",
    min_probability: float = Query(default=0, ge=0, le=1),
    max_probability: float = Query(default=1, ge=0, le=1),
    sort: str = "churn_probability",
    order: Literal["asc", "desc"] = "desc",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=200),
) -> dict:
    try:
        frame = customer_frame()
    except FileNotFoundError as error:
        raise model_error(error) from error
    facets = {"contracts": sorted(frame["Contract"].unique().tolist()), "internet_services": sorted(frame["InternetService"].unique().tolist())}
    filtered = filter_customers(frame, search, risk, contract, internet_service, min_probability, max_probability)
    allowed_sort = {"customerID", "churn_probability", "tenure", "MonthlyCharges", "TotalCharges", "Contract", "risk_level"}
    sort_column = sort if sort in allowed_sort else "churn_probability"
    filtered = filtered.sort_values(sort_column, ascending=order == "asc")
    total = len(filtered)
    start = (page - 1) * page_size
    page_rows = filtered.iloc[start:start + page_size]
    return {
        "items": records(page_rows),
        "total": int(total),
        "page": page,
        "page_size": page_size,
        "pages": max(1, (total + page_size - 1) // page_size),
        "facets": facets,
        "risk_counts": {key: int(value) for key, value in frame["risk_level"].value_counts().items()},
    }


def filter_customers(frame: pd.DataFrame, search: str, risk: str, contract: str, internet_service: str, minimum: float, maximum: float) -> pd.DataFrame:
    output = frame
    if search:
        output = output[output[ID_COLUMN].str.contains(search, case=False, regex=False)]
    if risk != "All":
        output = output[output["risk_level"] == risk]
    if contract != "All":
        output = output[output["Contract"] == contract]
    if internet_service != "All":
        output = output[output["InternetService"] == internet_service]
    return output[output["churn_probability"].between(minimum, maximum)]


@app.get("/api/customers/export")
def export_customers(search: str = "", risk: str = "All", contract: str = "All", internet_service: str = "All", min_probability: float = 0, max_probability: float = 1) -> StreamingResponse:
    try:
        frame = customer_frame()
    except FileNotFoundError as error:
        raise model_error(error) from error
    filtered = filter_customers(frame, search, risk, contract, internet_service, min_probability, max_probability)
    content = filtered.to_csv(index=False)
    return StreamingResponse(iter([content]), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=CHURN_X_retention_export.csv"})


@app.post("/api/customers/batch")
def batch_predict(request: BatchRequest) -> dict:
    try:
        frame = customer_frame()
    except FileNotFoundError as error:
        raise model_error(error) from error
    selected = frame[frame[ID_COLUMN].isin(request.customer_ids)]
    return {"items": records(selected), "requested": len(request.customer_ids), "predicted": int(len(selected)), "note": "Probabilities were computed by the active trained Logistic Regression pipeline."}


@app.get("/api/customers/{customer_id}")
def customer_detail(customer_id: str) -> dict:
    try:
        return predict_existing(customer_id)
    except KeyError as error:
        raise HTTPException(status_code=404, detail="Customer not found.") from error
    except FileNotFoundError as error:
        raise model_error(error) from error


@app.post("/api/predict")
def predict(request: PredictionRequest) -> dict:
    try:
        threshold = request.threshold
        payload = request.model_dump(exclude={"threshold"})
        from .schemas import CustomerInput
        result = predict_customer(CustomerInput(**payload), threshold)
        record_prediction(result["churn_probability"], result["threshold"])
        return result
    except FileNotFoundError as error:
        raise model_error(error) from error


@app.get("/api/model/artifact")
def artifact_status() -> dict:
    return {"available": MODEL_PATH.exists(), "format": "joblib", "algorithm": "Logistic Regression"}
