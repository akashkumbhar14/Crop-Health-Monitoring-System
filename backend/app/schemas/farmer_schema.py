from pydantic import SecretStr, EmailStr, model_validator, BaseModel, Field, StringConstraints, field_validator
from typing import Annotated, Literal
from typing import Optional
from datetime import datetime
from app.models.farmer import FarmDetails
import re


ProfileName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=100)]
ProfileLanguage = Literal["english", "marathi", "hindi", "kannada", "telugu", "punjabi"]


def normalize_phone(v: str) -> str:
    cleaned = re.sub(r"[\s()-]", "", v)
    if re.fullmatch(r"(?:91|0)[6-9][0-9]{9}", cleaned):
        cleaned = "+91" + cleaned[-10:]
    if not re.match(r"^(?:\+[1-9][0-9]{9,14}|[1-9][0-9]{9})$", cleaned):
        raise ValueError("Invalid phone number. Use format: +919876543210")
    if not cleaned.startswith("+"):
        cleaned = "+91" + cleaned
    return cleaned


# Request schemas

class LoginIdentity(BaseModel):
    phone: str | None = None
    email: EmailStr | None = None

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, v):
        return normalize_phone(v) if v is not None else None

    @field_validator("email", mode="before")
    @classmethod
    def validate_email(cls, v):
        if v is None:
            return None
        if not isinstance(v, str) or any(c in v for c in '<>,;\r\n'):
            raise ValueError("Use one email address")
        return v.strip().lower()

    @model_validator(mode="after")
    def one_identity(self):
        if (self.phone is None) == (self.email is None):
            raise ValueError("Provide either phone or email")
        return self


class SendOTPRequest(LoginIdentity):
    language: ProfileLanguage = "english"


class VerifyOTPRequest(LoginIdentity):
    otp: str = Field(..., pattern=r"^[0-9]{6}$")


NewPassword = Annotated[SecretStr, Field(min_length=12, max_length=128)]


class EmailRequest(LoginIdentity):
    email: EmailStr
    phone: None = None


class ForgotPasswordRequest(EmailRequest):
    language: ProfileLanguage = "english"


class ResetPasswordRequest(EmailRequest):
    otp: str = Field(pattern=r"^[0-9]{6}$")
    password: NewPassword


class PasswordLoginRequest(EmailRequest):
    password: SecretStr = Field(min_length=1, max_length=128)


class CompleteProfileRequest(LoginIdentity):
    password: NewPassword | None = None
    name: ProfileName = "Farmer"
    language: ProfileLanguage = "english"
    farm: Optional[FarmDetails] = None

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
    phone: str | None = None
    email: str | None = None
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
    entered_acres: float | None = None
    name: str | None = None
    mapped_acres: float | None = None
    alerts: bool = False
    readings: list[dict] = Field(default_factory=list)


class FarmerProfileResponse(BaseModel):
    active_farm_id: str | None = None
    id: str
    name: Optional[str] = None
    phone: str | None = None
    email: str | None = None
    language: str = "english"
    farm: Optional[DashboardFarm] = None
    created_at: datetime
    is_profile_complete: bool = False


class MessageResponse(BaseModel):
    message: str
    success: bool = True
