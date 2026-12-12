from typing import Any

import numpy as np
import pandas as pd

from .dataset import ACTIVE_PATH, NUMERIC_FEATURES, TARGET, json_value, load_active, records


def histogram(series: pd.Series, bins: int = 12) -> list[dict[str, Any]]:
    clean = pd.to_numeric(series, errors="coerce").dropna()
    counts, edges = np.histogram(clean, bins=bins)
    return [
        {
            "label": f"{edges[index]:.0f}–{edges[index + 1]:.0f}",
            "start": round(float(edges[index]), 3),
            "end": round(float(edges[index + 1]), 3),
            "count": int(count),
        }
        for index, count in enumerate(counts)
    ]


def grouped_churn(frame: pd.DataFrame, column: str) -> list[dict[str, Any]]:
    grouped = frame.groupby(column, dropna=False)[TARGET].agg(
        customers="size",
        churned=lambda values: int(values.eq("Yes").sum()),
    ).reset_index()
    grouped["retained"] = grouped["customers"] - grouped["churned"]
    grouped["churn_rate"] = grouped["churned"] / grouped["customers"] * 100
    return records(grouped.sort_values("churn_rate", ascending=False))


def box_summary(frame: pd.DataFrame, column: str) -> list[dict[str, Any]]:
    output = []
    for churn_value in ["No", "Yes"]:
        values = frame.loc[frame[TARGET] == churn_value, column].dropna()
        output.append({
            "churn": churn_value,
            "values": [round(float(value), 4) for value in values],
            "min": round(float(values.min()), 3),
            "q1": round(float(values.quantile(0.25)), 3),
            "median": round(float(values.median()), 3),
            "q3": round(float(values.quantile(0.75)), 3),
            "max": round(float(values.max()), 3),
            "mean": round(float(values.mean()), 3),
        })
    return output


def exploratory_analysis(contract: str = "All", internet_service: str = "All", payment_method: str = "All") -> dict[str, Any]:
    complete = load_active()
    frame = complete.copy()
    filters = {"Contract": contract, "InternetService": internet_service, "PaymentMethod": payment_method}
    for column, value in filters.items():
        if value != "All":
            frame = frame[frame[column] == value]
    if frame.empty:
        return {"rows": 0, "filters": filters, "empty": True}
    correlation_frame = frame[["tenure", "MonthlyCharges", "TotalCharges"]].copy()
    correlation_frame["SeniorCitizen"] = pd.to_numeric(frame["SeniorCitizen"], errors="coerce")
    correlation_frame["ChurnFlag"] = frame[TARGET].map({"No": 0, "Yes": 1})
    correlation = correlation_frame.corr(numeric_only=True).round(4)
    raw = pd.read_csv(ACTIVE_PATH)
    missing = [
        {"column": column, "missing": int(raw[column].isna().sum()), "percent": round(float(raw[column].isna().mean() * 100), 2)}
        for column in raw.columns
    ]
    contract_groups = grouped_churn(frame, "Contract")
    payment_groups = grouped_churn(frame, "PaymentMethod")
    tenure_by_churn = box_summary(frame, "tenure")
    charges_by_churn = box_summary(frame, "MonthlyCharges")
    observations = []
    if contract_groups:
        highest = max(contract_groups, key=lambda item: item["churn_rate"])
        lowest = min(contract_groups, key=lambda item: item["churn_rate"])
        observations.append(f"Within the current filter, {highest['Contract']} has the highest observed churn rate ({highest['churn_rate']:.1f}%), compared with {lowest['Contract']} at {lowest['churn_rate']:.1f}%. This is an association, not proof of causation.")
    churned_tenure = next(item["median"] for item in tenure_by_churn if item["churn"] == "Yes")
    retained_tenure = next(item["median"] for item in tenure_by_churn if item["churn"] == "No")
    observations.append(f"Median tenure is {churned_tenure:.0f} months for historically churned customers and {retained_tenure:.0f} months for retained customers in this selection.")
    strongest = correlation["ChurnFlag"].drop("ChurnFlag").abs().sort_values(ascending=False)
    if not strongest.empty:
        feature = strongest.index[0]
        value = correlation.loc[feature, "ChurnFlag"]
        observations.append(f"Among the numeric variables shown, {feature} has the strongest absolute Pearson correlation with the binary churn flag (r={value:.3f}). Correlation does not establish causation.")
    total_missing = sum(item["missing"] for item in missing)
    observations.append(f"The unfiltered source contains {total_missing:,} detected missing values; TotalCharges blanks are handled by the documented cleaning rules.")
    return json_value({
        "rows": int(len(frame)),
        "filters": filters,
        "empty": False,
        "churn_distribution": [
            {"name": "Retained", "value": int(frame[TARGET].eq("No").sum())},
            {"name": "Churned", "value": int(frame[TARGET].eq("Yes").sum())},
        ],
        "tenure_histogram": histogram(frame["tenure"]),
        "charges_histogram": histogram(frame["MonthlyCharges"]),
        "contract_comparison": contract_groups,
        "payment_comparison": payment_groups,
        "internet_comparison": grouped_churn(frame, "InternetService"),
        "correlation": {
            "columns": list(correlation.columns),
            "values": correlation.values.tolist(),
        },
        "box_plots": {"tenure": tenure_by_churn, "monthly_charges": charges_by_churn},
        "missing": sorted(missing, key=lambda item: item["missing"], reverse=True),
        "observations": observations,
        "facets": {
            "contracts": sorted(complete["Contract"].unique().tolist()),
            "internet_services": sorted(complete["InternetService"].unique().tolist()),
            "payment_methods": sorted(complete["PaymentMethod"].unique().tolist()),
        },
        "summary": {
            "median_tenure": round(float(frame["tenure"].median()), 2),
            "mean_monthly_charges": round(float(frame["MonthlyCharges"].mean()), 2),
            "observed_churn_rate": round(float(frame[TARGET].eq("Yes").mean() * 100), 2),
        },
    })
