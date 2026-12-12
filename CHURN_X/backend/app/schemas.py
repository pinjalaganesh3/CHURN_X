from typing import Literal, Optional

from pydantic import BaseModel, Field


class TrainConfig(BaseModel):
    test_size: float = Field(default=0.2, ge=0.1, le=0.4)
    random_seed: int = Field(default=42, ge=0, le=100000)
    regularization: float = Field(default=1.0, gt=0.001, le=100)
    class_weight: Literal["none", "balanced"] = "none"
    threshold: float = Field(default=0.5, ge=0.05, le=0.95)


class CustomerInput(BaseModel):
    gender: str = "Female"
    SeniorCitizen: str = "0"
    Partner: str = "No"
    Dependents: str = "No"
    tenure: int = Field(default=12, ge=0, le=120)
    PhoneService: str = "Yes"
    MultipleLines: str = "No"
    InternetService: str = "Fiber optic"
    OnlineSecurity: str = "No"
    OnlineBackup: str = "No"
    DeviceProtection: str = "No"
    TechSupport: str = "No"
    StreamingTV: str = "No"
    StreamingMovies: str = "No"
    Contract: str = "Month-to-month"
    PaperlessBilling: str = "Yes"
    PaymentMethod: str = "Electronic check"
    MonthlyCharges: float = Field(default=70.0, ge=0)
    TotalCharges: float = Field(default=840.0, ge=0)


class PredictionRequest(CustomerInput):
    threshold: Optional[float] = Field(default=None, ge=0.05, le=0.95)


class BatchRequest(BaseModel):
    customer_ids: list[str] = Field(min_length=1, max_length=10000)
