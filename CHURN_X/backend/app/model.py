import json
import threading
import uuid
from datetime import datetime, timezone
from typing import Any, Callable

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.dummy import DummyClassifier
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    log_loss,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
    roc_curve,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from .dataset import (
    ACTIVE_PATH,
    CATEGORICAL_FEATURES,
    CLEANED_PATH,
    FEATURES,
    ID_COLUMN,
    MODEL_PATH,
    NUMERIC_FEATURES,
    PREDICTIONS_PATH,
    RESULTS_PATH,
    SERVERLESS,
    TARGET,
    clean_dataset,
    dataset_hash,
    ensure_directories,
    json_value,
    load_active,
    records,
)
from .db import record_run
from .schemas import CustomerInput, TrainConfig

Progress = Callable[[str, str], None]


def risk_level(probability: float) -> str:
    if probability >= 0.65:
        return "high"
    if probability >= 0.35:
        return "moderate"
    return "low"


def binary_metrics(y_true: np.ndarray | list[int], probabilities: np.ndarray | list[float], threshold: float = 0.5) -> dict[str, Any]:
    actual = np.asarray(y_true, dtype=int)
    probability = np.asarray(probabilities, dtype=float)
    predicted = (probability >= threshold).astype(int)
    matrix = confusion_matrix(actual, predicted, labels=[0, 1])
    tn, fp, fn, tp = matrix.ravel()
    return {
        "threshold": round(float(threshold), 3),
        "accuracy": round(float(accuracy_score(actual, predicted)), 5),
        "precision": round(float(precision_score(actual, predicted, zero_division=0)), 5),
        "recall": round(float(recall_score(actual, predicted, zero_division=0)), 5),
        "f1": round(float(f1_score(actual, predicted, zero_division=0)), 5),
        "roc_auc": round(float(roc_auc_score(actual, probability)), 5),
        "log_loss": round(float(log_loss(actual, probability, labels=[0, 1])), 5),
        "confusion_matrix": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)},
        "support": int(len(actual)),
        "predicted_positive": int(predicted.sum()),
        "actual_positive": int(actual.sum()),
    }


def build_pipeline(config: TrainConfig) -> Pipeline:
    numeric = Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("scaler", StandardScaler()),
    ])
    categorical = Pipeline([
        ("imputer", SimpleImputer(strategy="most_frequent")),
        ("encoder", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
    ])
    preprocessor = ColumnTransformer([
        ("num", numeric, NUMERIC_FEATURES),
        ("cat", categorical, CATEGORICAL_FEATURES),
    ])
    classifier = LogisticRegression(
        C=config.regularization,
        class_weight=None if config.class_weight == "none" else "balanced",
        max_iter=2000,
        random_state=config.random_seed,
        solver="lbfgs",
    )
    return Pipeline([("preprocess", preprocessor), ("classifier", classifier)])


def curve_points(y_true: np.ndarray, probabilities: np.ndarray) -> dict[str, list[dict[str, float]]]:
    false_positive, true_positive, roc_thresholds = roc_curve(y_true, probabilities)
    precision, recall, pr_thresholds = precision_recall_curve(y_true, probabilities)
    roc = [
        {"fpr": round(float(fpr), 5), "tpr": round(float(tpr), 5), "threshold": round(float(threshold), 5)}
        for fpr, tpr, threshold in zip(false_positive, true_positive, roc_thresholds)
    ]
    pr_thresholds = np.append(pr_thresholds, 1.0)
    pr = [
        {"recall": round(float(rec), 5), "precision": round(float(pre), 5), "threshold": round(float(threshold), 5)}
        for rec, pre, threshold in zip(recall, precision, pr_thresholds)
    ]
    return {"roc": roc, "pr": pr}


def train_model(config: TrainConfig, progress: Progress | None = None) -> dict[str, Any]:
    notify = progress or (lambda _stage, _status: None)
    ensure_directories()
    run_id = f"run-{uuid.uuid4().hex[:10]}"
    notify("data_preparation", "active")
    raw = pd.read_csv(ACTIVE_PATH)
    cleaned_frame, cleaning_report = clean_dataset(raw)
    frame, model_input_report = clean_dataset(raw, for_model=True)
    cleaned_frame.to_csv(CLEANED_PATH, index=False)
    cleaning_report["model_input"] = {
        "dataset_level_imputation": False,
        "remaining_missing": model_input_report["after"]["missing"],
        "policy": "All learned imputation, encoding and scaling are fitted inside the Pipeline on training rows only.",
    }
    X = frame[FEATURES]
    y = frame[TARGET].map({"No": 0, "Yes": 1}).astype(int)
    notify("data_preparation", "complete")

    notify("split", "active")
    X_development, X_test, y_development, y_test = train_test_split(
        X, y, test_size=config.test_size, random_state=config.random_seed, stratify=y
    )
    X_train, X_validation, y_train, y_validation = train_test_split(
        X_development, y_development, test_size=0.2, random_state=config.random_seed, stratify=y_development
    )
    notify("split", "complete")

    notify("encoding", "active")
    pipeline = build_pipeline(config)
    pipeline.fit(X_train, y_train)
    notify("encoding", "complete")
    notify("scaling", "complete")
    notify("training", "complete")

    notify("prediction", "active")
    validation_probability = pipeline.predict_proba(X_validation)[:, 1]
    test_probability = pipeline.predict_proba(X_test)[:, 1]
    all_probability = pipeline.predict_proba(X)[:, 1]
    baseline = DummyClassifier(strategy="prior")
    baseline.fit(X_train, y_train)
    baseline_probability = baseline.predict_proba(X_test)[:, 1]
    notify("prediction", "complete")

    notify("evaluation", "active")
    test_metrics = binary_metrics(y_test, test_probability, 0.5)
    validation_metrics = binary_metrics(y_validation, validation_probability, config.threshold)
    baseline_metrics = binary_metrics(y_test, baseline_probability, 0.5)
    thresholds = np.round(np.arange(0.05, 0.951, 0.05), 2)
    threshold_curve = [binary_metrics(y_validation, validation_probability, float(value)) for value in thresholds]
    curves = curve_points(y_test.to_numpy(), test_probability)
    classifier = pipeline.named_steps["classifier"]
    feature_names = pipeline.named_steps["preprocess"].get_feature_names_out()
    coefficients = sorted(
        [
            {"feature": str(name), "coefficient": round(float(value), 6), "odds_ratio": round(float(np.exp(value)), 5)}
            for name, value in zip(feature_names, classifier.coef_[0])
        ],
        key=lambda item: abs(item["coefficient"]),
        reverse=True,
    )
    test_prediction = (test_probability >= 0.5).astype(int)
    test_rows = frame.loc[X_test.index, [ID_COLUMN, *FEATURES, TARGET]].copy()
    test_rows["probability"] = test_probability
    test_rows["predicted"] = test_prediction
    test_rows["actual_binary"] = y_test.to_numpy()
    false_positives = test_rows[(test_rows["actual_binary"] == 0) & (test_rows["predicted"] == 1)]
    false_negatives = test_rows[(test_rows["actual_binary"] == 1) & (test_rows["predicted"] == 0)]
    false_positives = false_positives.sort_values("probability", ascending=False)
    false_negatives = false_negatives.sort_values("probability", ascending=True)

    predictions = frame[[ID_COLUMN, *FEATURES, TARGET]].copy()
    predictions["churn_probability"] = all_probability
    predictions["risk_level"] = [risk_level(float(value)) for value in all_probability]
    predictions["predicted_churn"] = np.where(all_probability >= config.threshold, "Yes", "No")
    predictions["evaluation_role"] = "exploration_only"
    predictions.to_csv(PREDICTIONS_PATH, index=False)

    result = {
        "run_id": run_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "dataset_hash": dataset_hash(),
        "config": config.model_dump(),
        "algorithm": "Logistic Regression",
        "preprocessing": "ColumnTransformer: median imputation + StandardScaler for numeric features; mode imputation + OneHotEncoder for categorical features",
        "split": {
            "train": int(len(X_train)),
            "validation": int(len(X_validation)),
            "test": int(len(X_test)),
            "stratified": True,
            "validation_fraction_of_development": 0.2,
            "test_policy": "The final test set is evaluated once at 0.5. Threshold exploration uses validation data only.",
        },
        "metrics": test_metrics,
        "validation_metrics": validation_metrics,
        "baseline": {"algorithm": "DummyClassifier(strategy=prior)", "metrics": baseline_metrics},
        "curves": curves,
        "threshold_curve": threshold_curve,
        "coefficients": coefficients,
        "classification_report": classification_report(y_test, test_prediction, target_names=["Retained", "Churned"], output_dict=True, zero_division=0),
        "errors": {
            "false_positives": records(false_positives.head(50)),
            "false_negatives": records(false_negatives.head(50)),
            "false_positive_count": int(len(false_positives)),
            "false_negative_count": int(len(false_negatives)),
        },
        "validation_predictions": {
            "actual": y_validation.astype(int).tolist(),
            "probability": [round(float(value), 8) for value in validation_probability],
        },
        "cleaning": cleaning_report,
        "high_risk_customers": int(sum(all_probability >= 0.65)),
        "probability_distribution": probability_histogram(all_probability),
        "limitations": [
            "Probabilities are statistical estimates, not guarantees of individual behavior.",
            "Associations and coefficient directions do not establish causation.",
            "Exploration predictions include training rows; only held-out test metrics estimate generalization.",
            "The IBM sample is historical and fictional; production deployment requires representative, current data and fairness review.",
        ],
    }
    artifact = {
        "pipeline": pipeline,
        "config": config.model_dump(),
        "dataset_hash": result["dataset_hash"],
        "run_id": run_id,
        "features": FEATURES,
    }
    joblib.dump(artifact, MODEL_PATH)
    RESULTS_PATH.write_text(json.dumps(json_value(result), indent=2))
    record_run(run_id, config.model_dump(), "complete", test_metrics)
    notify("evaluation", "complete")
    return json_value(result)


def probability_histogram(probabilities: np.ndarray) -> list[dict[str, Any]]:
    counts, edges = np.histogram(probabilities, bins=np.linspace(0, 1, 21))
    return [
        {"bin": f"{edges[index]:.2f}–{edges[index + 1]:.2f}", "start": round(float(edges[index]), 2), "count": int(count)}
        for index, count in enumerate(counts)
    ]


def load_results() -> dict[str, Any]:
    if not RESULTS_PATH.exists() or not MODEL_PATH.exists():
        raise FileNotFoundError("No trained model is available for the active dataset.")
    result = json.loads(RESULTS_PATH.read_text())
    if result.get("dataset_hash") != dataset_hash():
        raise FileNotFoundError("The dataset changed. Train a new model before requesting predictions.")
    return json_value(result)


def load_artifact() -> dict[str, Any]:
    if not MODEL_PATH.exists():
        raise FileNotFoundError("Train a model before requesting predictions.")
    artifact = joblib.load(MODEL_PATH)
    if artifact.get("dataset_hash") != dataset_hash():
        raise FileNotFoundError("The dataset changed. Train a new model before requesting predictions.")
    return artifact


def validation_threshold(threshold: float) -> dict[str, Any]:
    result = load_results()
    predictions = result["validation_predictions"]
    return {
        "metrics": binary_metrics(predictions["actual"], predictions["probability"], threshold),
        "test_policy": result["split"]["test_policy"],
        "final_test_metrics": result["metrics"],
    }


def customer_frame() -> pd.DataFrame:
    if not PREDICTIONS_PATH.exists():
        raise FileNotFoundError("Train a model to generate customer risk estimates.")
    frame = pd.read_csv(PREDICTIONS_PATH, dtype={"SeniorCitizen": str})
    return frame


def universe() -> list[dict[str, Any]]:
    frame = customer_frame()
    artifact = load_artifact()
    imputer = artifact["pipeline"].named_steps["preprocess"].named_transformers_["num"].named_steps["imputer"]
    imputed_features = frame[NUMERIC_FEATURES].isna().apply(lambda row: [column for column in NUMERIC_FEATURES if row[column]], axis=1)
    for column, statistic in zip(NUMERIC_FEATURES, imputer.statistics_):
        frame[column] = frame[column].fillna(float(statistic))
    frame["imputed_features"] = imputed_features
    tenure_min, tenure_max = float(frame["tenure"].min()), float(frame["tenure"].max())
    charge_min, charge_max = float(frame["MonthlyCharges"].min()), float(frame["MonthlyCharges"].max())
    tenure_range = max(tenure_max - tenure_min, 1)
    charge_range = max(charge_max - charge_min, 1)
    frame["x"] = ((frame["tenure"] - tenure_min) / tenure_range - 0.5) * 10
    frame["y"] = ((frame["MonthlyCharges"] - charge_min) / charge_range - 0.5) * 10
    frame["z"] = (frame["churn_probability"] - 0.5) * 8
    columns = [
        ID_COLUMN, "x", "y", "z", "tenure", "MonthlyCharges", "TotalCharges",
        "Contract", "InternetService", "TechSupport", "PaymentMethod", "PaperlessBilling",
        "churn_probability", "risk_level", TARGET, "imputed_features",
    ]
    return records(frame[columns])


def suggestions(customer: dict[str, Any], monthly_charge_reference: float = 75.0) -> list[dict[str, str]]:
    actions = []
    tenure = pd.to_numeric(customer.get("tenure"), errors="coerce")
    monthly_charges = pd.to_numeric(customer.get("MonthlyCharges"), errors="coerce")
    if pd.notna(tenure) and float(tenure) <= 6:
        actions.append({"type": "Onboarding", "trigger": "Tenure is 6 months or less", "action": "Investigate early onboarding friction and schedule a guided setup check-in."})
    if customer.get("Contract") == "Month-to-month":
        actions.append({"type": "Contract review", "trigger": "Month-to-month contract", "action": "Test whether a transparent longer-term option aligns with the customer's needs."})
    if customer.get("TechSupport") == "No" and customer.get("InternetService") != "No":
        actions.append({"type": "Support outreach", "trigger": "Internet service without tech support", "action": "Investigate support awareness and unresolved technical friction before offering a service change."})
    if customer.get("OnlineSecurity") == "No" and customer.get("InternetService") != "No":
        actions.append({"type": "Service education", "trigger": "Internet service without online security", "action": "Review whether security-service education would be useful; do not assume it will reduce churn."})
    if pd.notna(monthly_charges) and float(monthly_charges) >= monthly_charge_reference:
        actions.append({"type": "Pricing review", "trigger": f"Monthly charges are at or above ${monthly_charge_reference:.2f}", "action": "Investigate plan fit, billing clarity and value perception rather than assuming price caused risk."})
    if not actions:
        actions.append({"type": "Monitor", "trigger": "No configured retention rule fired", "action": "Monitor experience signals and use direct customer feedback to guide any outreach."})
    return actions


def explain_row(row: pd.DataFrame) -> tuple[float, list[dict[str, Any]], float]:
    artifact = load_artifact()
    pipeline = artifact["pipeline"]
    preprocessor = pipeline.named_steps["preprocess"]
    classifier = pipeline.named_steps["classifier"]
    transformed = preprocessor.transform(row[FEATURES])
    if hasattr(transformed, "toarray"):
        transformed = transformed.toarray()
    values = transformed[0]
    coefficients = classifier.coef_[0]
    names = preprocessor.get_feature_names_out()
    grouped: dict[str, float] = {}
    for name, value, coefficient in zip(names, values, coefficients):
        clean_name = str(name).split("__", 1)[1]
        if clean_name in NUMERIC_FEATURES:
            original = clean_name
        else:
            original = next((feature for feature in CATEGORICAL_FEATURES if clean_name == feature or clean_name.startswith(f"{feature}_")), clean_name)
        grouped[original] = grouped.get(original, 0.0) + float(value * coefficient)
    source = row.iloc[0]
    contributions = [
        {
            "feature": feature,
            "input_value": json_value(source[feature]),
            "contribution": round(contribution, 6),
            "direction": "increases" if contribution > 0 else "decreases" if contribution < 0 else "neutral",
        }
        for feature, contribution in grouped.items()
    ]
    contributions.sort(key=lambda item: abs(item["contribution"]), reverse=True)
    base_logit = float(classifier.intercept_[0])
    logit = base_logit + float(sum(grouped.values()))
    probability = float(1 / (1 + np.exp(-logit)))
    return probability, contributions[:10], base_logit


def predict_customer(payload: CustomerInput, threshold: float | None = None, customer_id: str | None = None) -> dict[str, Any]:
    artifact = load_artifact()
    active_threshold = threshold if threshold is not None else float(artifact["config"]["threshold"])
    row = pd.DataFrame([payload.model_dump()])
    for column in NUMERIC_FEATURES:
        row[column] = pd.to_numeric(row[column])
    for column in CATEGORICAL_FEATURES:
        row[column] = row[column].astype(str)
    probability, contributions, base_logit = explain_row(row)
    reference = float(load_active()["MonthlyCharges"].quantile(0.75))
    return json_value({
        "customer_id": customer_id,
        "churn_probability": probability,
        "predicted_churn": "Yes" if probability >= active_threshold else "No",
        "risk_level": risk_level(probability),
        "threshold": active_threshold,
        "base_logit": base_logit,
        "contributions": contributions,
        "explanation_method": "Each contribution is the sum of scaled/encoded feature values multiplied by their Logistic Regression coefficients, aggregated back to the original attribute. Contributions act on the log-odds scale.",
        "suggestions": suggestions(payload.model_dump(), reference),
        "uncertainty": "This is a model estimate for a hypothetical or historical record, not a certainty or a causal explanation. Validate decisions with current customer context.",
    })


def predict_existing(customer_id: str) -> dict[str, Any]:
    frame = customer_frame()
    match = frame[frame[ID_COLUMN] == customer_id]
    if match.empty:
        raise KeyError(customer_id)
    row = match.iloc[0]
    artifact = load_artifact()
    threshold = float(artifact["config"]["threshold"])
    feature_row = match[FEATURES].copy()
    probability, contributions, base_logit = explain_row(feature_row)
    reference = float(load_active()["MonthlyCharges"].quantile(0.75))
    return json_value({
        "customer_id": customer_id,
        "churn_probability": probability,
        "predicted_churn": "Yes" if probability >= threshold else "No",
        "risk_level": risk_level(probability),
        "threshold": threshold,
        "base_logit": base_logit,
        "contributions": contributions,
        "explanation_method": "Each contribution is the sum of scaled/encoded feature values multiplied by their Logistic Regression coefficients, aggregated back to the original attribute. Contributions act on the log-odds scale.",
        "suggestions": suggestions(row.to_dict(), reference),
        "uncertainty": "This is a model estimate for a historical record, not a certainty or a causal explanation. Validate decisions with current customer context.",
        "actual_churn": row[TARGET],
        "customer": row.to_dict(),
    })


class TrainingManager:
    def __init__(self) -> None:
        self.runs: dict[str, dict[str, Any]] = {}
        self.lock = threading.Lock()

    def start(self, config: TrainConfig) -> str:
        run_id = f"job-{uuid.uuid4().hex[:10]}"
        stages = ["data_preparation", "split", "encoding", "scaling", "training", "prediction", "evaluation"]
        state = {"run_id": run_id, "status": "running", "stages": {stage: "pending" for stage in stages}, "result": None, "error": None}
        with self.lock:
            if any(run["status"] == "running" for run in self.runs.values()):
                raise RuntimeError("Another training job is already running. Wait for it to complete before starting a new experiment.")
            self.runs[run_id] = state
        if SERVERLESS:
            self._execute(run_id, config)
        else:
            thread = threading.Thread(target=self._execute, args=(run_id, config), daemon=True)
            thread.start()
        return run_id

    def _execute(self, run_id: str, config: TrainConfig) -> None:
        def update(stage: str, status: str) -> None:
            with self.lock:
                self.runs[run_id]["stages"][stage] = status
        try:
            result = train_model(config, update)
            with self.lock:
                self.runs[run_id].update({"status": "complete", "result": result})
        except Exception as error:
            with self.lock:
                self.runs[run_id].update({"status": "error", "error": str(error)})
            record_run(run_id, config.model_dump(), "error")

    def get(self, run_id: str) -> dict[str, Any] | None:
        with self.lock:
            return json_value(self.runs.get(run_id))


training_manager = TrainingManager()
