from pydantic import BaseModel, Field, StringConstraints, field_validator
from typing import Annotated, Literal
from typing import Optional
from datetime import datetime
from app.models.farmer import FarmDetails
import re


ProfileName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]
ProfileLanguage = Literal["english", "marathi", "hindi", "kannada", "telugu"]


def normalize_phone(v: str) -> str:
    cleaned = v.strip()
    if not re.match(r"^(?:\+[1-9][0-9]{9,14}|[1-9][0-9]{9})$", cleaned):
        raise ValueError("Invalid phone number. Use format: +919876543210")
    if not cleaned.startswith("+"):
        cleaned = "+91" + cleaned
    return cleaned


# Request schemas

class SendOTPRequest(BaseModel):
    phone: str = Field(..., example="+919876543210")

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        return normalize_phone(v)


class VerifyOTPRequest(BaseModel):
    phone: str = Field(..., example="+919876543210")
    otp: str = Field(..., pattern=r"^[0-9]{6}$", example="482931")

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        return normalize_phone(v)


class CompleteProfileRequest(BaseModel):
    """Called after OTP verification to complete farmer profile."""
    phone: str = Field(..., example="+919876543210")
    name: ProfileName = Field(..., example="Ramesh Patil")
    language: ProfileLanguage = Field(default="english", example="marathi")
    farm: Optional[FarmDetails] = None

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v: str) -> str:
        return normalize_phone(v)

    @field_validator("language", mode="before")
    @classmethod
    def normalize_language(cls, value):
        return value.strip().lower() if isinstance(value, str) else value


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class UpdateProfileRequest(BaseModel):
    name: Optional[ProfileName] = None
    language: Optional[ProfileLanguage] = None

    @field_validator("language", mode="before")
    @classmethod
    def normalize_language(cls, value):
        return value.strip().lower() if isinstance(value, str) else value


class UpdateFarmRequest(UpdateProfileRequest):
    active_farm_id: str | None = None
    farm: Optional[FarmDetails] = None


# Response schemas

class OTPSentResponse(BaseModel):
    message: str
    phone: str
    delivery: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    farmer_id: str
    is_new_farmer: bool = Field(
        description="True on first login — frontend routes to profile setup"
    )


class DashboardFarm(FarmDetails):
    name: str | None = None
    mapped_acres: float | None = None
    alerts: bool = False
    readings: list[dict] = Field(default_factory=list)


class FarmerProfileResponse(BaseModel):
    active_farm_id: str | None = None
    id: str
    name: Optional[str] = None
    phone: str
    language: str = "english"
    farm: Optional[DashboardFarm] = None
    created_at: datetime
    is_profile_complete: bool = False


class MessageResponse(BaseModel):
    message: str
    success: bool = True
