from datetime import datetime, timezone
from fastapi import BackgroundTasks, Request, APIRouter, Depends, HTTPException, status
from pymongo.errors import DuplicateKeyError

from app.db.mongodb import get_db
from app.schemas.farmer_schema import (
    PasswordLoginRequest, ForgotPasswordRequest, ResetPasswordRequest,
    SendOTPRequest, VerifyOTPRequest, CompleteProfileRequest,
    RefreshTokenRequest, UpdateFarmRequest, UpdateProfileRequest,
    OTPSentResponse, TokenResponse, FarmerProfileResponse,
)
from app.services.farmer_service import FarmerService
from app.core.otp import DeliveryUnavailable, RecipientUnavailable, ResendTooSoon, request_otp, verify_otp
from app.config import settings
from app.core.passwords import authenticate, hash_password
from app.core.email_otp import request_email, verify_email
from app.core.auth import (
    create_access_token, create_refresh_token,
    decode_token, get_current_farmer,
)
router = APIRouter()


@router.post(
    "/send-otp",
    response_model=OTPSentResponse,
    summary="Send OTP to email or phone",
)
async def send_otp(request: SendOTPRequest, http: Request, db=Depends(get_db)):
    try:
        if request.email:
            await request_email(db, request.email, request.language, http.client.host if http.client else "unknown")
        else:
            await request_otp(db, request.phone, request.language)
    except RecipientUnavailable:
        raise HTTPException(403, "SMS unavailable for this number. Try email.") from None
    except ResendTooSoon:
        raise HTTPException(status_code=429, detail="Too many email requests. Try again later." if request.email else "Please wait 30 seconds before requesting another OTP.")
    except DeliveryUnavailable:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Failed to send OTP. Please try again.",
        )

    return OTPSentResponse(
        message="OTP created" if settings.is_local else "OTP requested",
        delivery=("console" if settings.is_local else "email") if request.email else settings.otp_provider,
        email=request.email,
        phone=request.phone,
    )


@router.post(
    "/verify-otp",
    response_model=TokenResponse,
    summary="Verify OTP and receive JWT tokens",
)
async def verify_otp_route(request: VerifyOTPRequest, db=Depends(get_db)):
    try:
        if request.email:
            result = await verify_email(db, request.email, request.otp)
        else:
            result = await verify_otp(db, request.phone, request.otp)
    except DeliveryUnavailable:
        raise HTTPException(status_code=503, detail="OTP verification unavailable. Please try again.")
    if not result["success"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=result["reason"],
        )

    service = FarmerService(db)
    farmer = await (service.get_by_email(request.email) if request.email else service.get_by_phone(request.phone))
    is_new = False

    if not farmer:
        try:
            farmer = await (service.create_farmer(None, email=request.email) if request.email else service.create_farmer(request.phone))
            is_new = True
        except DuplicateKeyError:
            farmer = await (service.get_by_email(request.email) if request.email else service.get_by_phone(request.phone))
            if farmer is None:
                raise HTTPException(409, "Account unavailable. Contact support.") from None

    if not farmer.get("is_active", True):
        raise HTTPException(status_code=403, detail="Farmer account is deactivated.")

    return issue_tokens(farmer["id"], farmer.get("session_version", 0), is_new)


def issue_tokens(farmer_id, version, is_new=False):
    token_data = {"sub": farmer_id, "version": version}
    access_token = create_access_token(token_data)
    refresh_token = create_refresh_token(token_data)

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        farmer_id=farmer_id,
        is_new_farmer=is_new,
    )


@router.post(
    "/complete-profile",
    response_model=FarmerProfileResponse,
    summary="Complete farmer profile after OTP verification",
)
async def complete_profile(
    request: CompleteProfileRequest,
    farmer=Depends(get_current_farmer),
    db=Depends(get_db),
):
    if request.password is not None and (not request.email or farmer.get("is_profile_complete") or farmer.get("password_hash")):
        raise HTTPException(400, "Use password recovery to change an existing password.")
    if request.email and (not farmer.get("email_verified") or request.email != farmer.get("email")):
        raise HTTPException(403, "Profile email does not match your account.")
    if request.phone and request.phone != farmer.get("phone"):
        raise HTTPException(status_code=403, detail="Profile phone does not match your account.")
    updated = await FarmerService(db).complete_profile(str(farmer["_id"]), request)

    return await FarmerService(db).profile(updated)


@router.post(
    "/refresh",
    response_model=TokenResponse,
    summary="Get new access token using refresh token",
)
async def refresh_token(request: RefreshTokenRequest, db=Depends(get_db)):
    payload = decode_token(request.refresh_token)

    if payload.get("type") != "refresh":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token type. Send a refresh token.",
        )

    farmer_id = payload.get("sub")
    service = FarmerService(db)
    farmer = await service.get_by_id(farmer_id)

    if not farmer or not farmer.get("is_active") or payload.get("version", 0) != farmer.get("session_version", 0):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Farmer account not found or deactivated.",
        )

    return issue_tokens(farmer_id, farmer.get("session_version", 0))


@router.post("/password-login", response_model=TokenResponse)
async def password_login(request: PasswordLoginRequest, http: Request, db=Depends(get_db)):
    account = await authenticate(db, request.email, request.password, http.client.host if http.client else "unknown")
    return issue_tokens(str(account["_id"]), account.get("session_version", 0))


@router.post("/forgot-password", response_model=OTPSentResponse)
async def forgot_password(request: ForgotPasswordRequest, http: Request, db=Depends(get_db)):
    try:
        await request_email(db, request.email, request.language,
                            http.client.host if http.client else "unknown", "reset")
    except ResendTooSoon:
        raise HTTPException(429, "Too many requests. Try again later.") from None
    except DeliveryUnavailable:
        raise HTTPException(503, "Email unavailable.") from None
    return OTPSentResponse(message="If registered, a reset code will be sent.",
                           delivery="console" if settings.is_local else "email", email=request.email)


@router.post("/reset-password")
async def reset_password(request: ResetPasswordRequest, tasks: BackgroundTasks, db=Depends(get_db)):
    if len(request.password.get_secret_value().strip()) < 12:
        raise HTTPException(422, "Use at least 12 characters.")
    try:
        result = await verify_email(db, request.email, request.otp, "reset")
    except DeliveryUnavailable:
        raise HTTPException(503, "Email unavailable.") from None
    if not result["success"]:
        raise HTTPException(400, "Incorrect or expired code.")
    updated = await db.farmers.update_one(
        {"email": request.email, "email_verified": True, "is_active": True},
        {"$set": {"password_hash": await hash_password(request.password),
                  "updated_at": datetime.now(timezone.utc)}, "$inc": {"session_version": 1}})
    if not updated.matched_count:
        raise HTTPException(400, "Incorrect or expired code.")
    if not settings.is_local:
        from app.integrations.email_sender import notify_password_change
        farmer = await db.farmers.find_one({"email": request.email}, {"language": 1})
        tasks.add_task(notify_password_change, request.email, (farmer or {}).get("language", "english"))
    return {"message": "Password updated."}


@router.get(
    "/me",
    response_model=FarmerProfileResponse,
    summary="Get current farmer profile",
)
async def get_my_profile(
    farmer=Depends(get_current_farmer),
    db=Depends(get_db),
):
    service = FarmerService(db)
    fetched = await service.get_by_id(str(farmer["_id"]))

    if not fetched:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Farmer profile not found.",
        )

    return await FarmerService(db).profile(fetched)


@router.put(
    "/me/farm",
    response_model=FarmerProfileResponse,
    summary="Update farm details",
)
async def update_farm(
    request: UpdateFarmRequest,
    farmer=Depends(get_current_farmer),
    db=Depends(get_db),
):
    service = FarmerService(db)
    if farmer.get("active_farm_id") or request.active_farm_id:
        return await service.edit_selected(farmer["_id"], request)
    updated = await service.update_farm(str(farmer["_id"]), request)

    return await FarmerService(db).profile(updated)

@router.put("/me", response_model=FarmerProfileResponse)
async def update_profile(
    request: UpdateProfileRequest,
    db=Depends(get_db),
    farmer=Depends(get_current_farmer),
):
    """Update the authenticated farmer's name and language."""
    service = FarmerService(db)
    return await service.profile(await service.update_profile(str(farmer["_id"]), request))
