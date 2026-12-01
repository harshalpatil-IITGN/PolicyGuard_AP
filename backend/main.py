"""
PolicyGuard AP — FastAPI Application

Endpoints:
  POST /api/invoices/process/{invoice_doc_number}  — Run 3-way match
  POST /api/invoices/upload-pdf                    — PDF extraction + match
  POST /api/slack/interact                         — Slack interactive callback
  GET  /api/audit-logs                             — Audit trail
  GET  /api/invoices/parked                        — List parked invoices
  GET  /api/health                                 — Health check
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import time
from typing import Optional
from urllib.parse import parse_qs

from fastapi import FastAPI, File, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

import config
from models.schemas import (
    AuditLogEntry,
    InvoiceMatchResult,
    InvoiceStatus,
    MatchOutcome,
    ProcessInvoiceResponse,
    UploadPDFResponse,
)
from services import airtable_client as at
from services import audit_logger as audit
from services import email_service
from services import gemini_service as gemini
from services import matching_engine as engine
from services import slack_service as slack

# ── Logging ──────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s │ %(levelname)-8s │ %(name)s │ %(message)s",
)
logger = logging.getLogger("policyguard")

# ── App ──────────────────────────────────────────────────────────────────
app = FastAPI(
    title="PolicyGuard AP",
    description="Agentic AI for Automated Three-Way Transaction Reconciliation",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # tighten for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ═══════════════════════════════════════════════════════════════════════════
# Health check
# ═══════════════════════════════════════════════════════════════════════════

@app.get("/api/health")
async def health():
    return {
        "status": "healthy",
        "service": "PolicyGuard AP",
        "data_source": config.ERP_DATA_SOURCE,
        "business_date": config.BUSINESS_DATE.isoformat(),
    }


# ═══════════════════════════════════════════════════════════════════════════
# POST /api/invoices/process/{invoice_doc_number}
# ═══════════════════════════════════════════════════════════════════════════

@app.post("/api/invoices/process/{invoice_doc_number}", response_model=ProcessInvoiceResponse)
async def process_invoice(invoice_doc_number: str):
    """Run the full three-way match for a parked Airtable invoice."""
    try:
        # Validate the invoice exists and is parked
        header = at.get_invoice_header(invoice_doc_number)
        if header is None:
            raise HTTPException(status_code=404, detail=f"Invoice {invoice_doc_number} not found")

        status_norm = header.status.strip().lower()
        if status_norm not in ("parked", "processing"):
            raise HTTPException(
                status_code=409,
                detail=f"Invoice {invoice_doc_number} has status '{header.status}' — only Parked invoices can be processed",
            )

        # Run the matching engine
        result: InvoiceMatchResult = engine.process_invoice(invoice_doc_number)

        # Send Slack notifications based on outcome
        if result.overall_outcome == MatchOutcome.ESCALATE:
            ts = slack.send_escalation_card(result)
            if ts:
                audit.log_event(
                    invoice_doc_number, "SLACK_ESCALATION_SENT", "Escalated",
                    "system", {"slack_ts": ts, "approver": result.final_approver_name}
                )

        elif result.overall_outcome == MatchOutcome.STOP:
            ts = slack.send_stop_alert(result)
            if ts:
                audit.log_event(
                    invoice_doc_number, "SLACK_STOP_ALERT_SENT", "Stopped",
                    "system", {"slack_ts": ts}
                )

        return ProcessInvoiceResponse(
            success=True,
            invoice_doc_number=invoice_doc_number,
            outcome=result.overall_outcome.value,
            message=f"Invoice {invoice_doc_number} → {result.overall_outcome.value}",
            details=result,
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.exception(f"Error processing invoice {invoice_doc_number}")
        audit.log_event(invoice_doc_number, "MATCH_ERROR", "Error", "system", str(e))
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/invoices/{invoice_doc_number}/inspect")
async def inspect_invoice(invoice_doc_number: str):
    """
    Read-only inspection of full 3-way match calculation and evidence.
    Does NOT mutate invoice status or send Slack alerts.
    """
    try:
        header = at.get_invoice_header(invoice_doc_number)
        if not header:
            raise HTTPException(status_code=404, detail=f"Invoice {invoice_doc_number} not found")

        result = engine.process_invoice(invoice_doc_number, update_status=False)
        return {
            "success": True,
            "invoice_doc_number": invoice_doc_number,
            "current_status": header.status,
            "calculated_outcome": result.overall_outcome.value,
            "details": result,
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.exception(f"Error inspecting invoice {invoice_doc_number}")
        raise HTTPException(status_code=500, detail=str(e))


# ═══════════════════════════════════════════════════════════════════════════
# POST /api/invoices/upload-pdf
# ═══════════════════════════════════════════════════════════════════════════

@app.post("/api/invoices/upload-pdf", response_model=UploadPDFResponse)
async def upload_pdf(
    file: UploadFile = File(...),
    x_tenant_id: Optional[str] = Header(default=None, alias="X-Tenant-ID"),
):
    """Accept a PDF, extract via Gemini, then run a live 3-way match (tenant-scoped)."""
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are accepted")

    active_tenant = (x_tenant_id or "sandbox").strip() or "sandbox"

    try:
        # Save uploaded file
        save_path = config.UPLOAD_DIR / file.filename
        content = await file.read()
        save_path.write_bytes(content)

        # Extract via Gemini
        extracted = await gemini.extract_invoice_from_pdf(save_path)
        if extracted is None:
            raise HTTPException(status_code=422, detail="Failed to extract invoice data from PDF")

        # Log extraction
        audit.log_event(
            extracted.get("header", {}).get("vendor_invoice_number", "UNKNOWN"),
            "PDF_EXTRACTED", "", "gemini", extracted, tenant_id=active_tenant
        )

        # Try to match against ERP if PO or Vendor Invoice Number was extracted
        match_result = None
        vendor_inv_num = extracted.get("header", {}).get("vendor_invoice_number")
        po_number = extracted.get("header", {}).get("po_number")

        matching_doc = None
        all_invs = at.get_all_invoices(tenant_id=active_tenant)

        if vendor_inv_num:
            clean_v_inv = engine.normalise_invoice_number(vendor_inv_num)
            for inv in all_invs:
                if engine.normalise_invoice_number(inv.vendor_invoice_number) == clean_v_inv:
                    matching_doc = inv.invoice_doc_number
                    break

        if not matching_doc and po_number:
            for inv in all_invs:
                if po_number in inv.po_numbers_quoted:
                    matching_doc = inv.invoice_doc_number
                    break

        if not matching_doc and active_tenant != "sandbox":
            # Persist new PDF invoice into this company's isolated queue
            matching_doc = at.create_tenant_invoice_from_pdf(
                extracted=extracted,
                pdf_filename=file.filename,
                tenant_id=active_tenant,
                status="Parked",
            )

        if matching_doc:
            logger.info(f"Found/created ERP invoice document: {matching_doc} (tenant={active_tenant}). Running 3-way match...")
            match_result = engine.process_invoice(matching_doc)

        return UploadPDFResponse(
            success=True,
            message=f"Successfully extracted invoice from {file.filename}" + (f" and matched ERP Doc {matching_doc}" if matching_doc else ""),
            extracted_data=extracted,
            match_result=match_result,
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.exception(f"Error processing uploaded PDF: {file.filename}")
        raise HTTPException(status_code=500, detail=str(e))


# ═══════════════════════════════════════════════════════════════════════════
# POST /api/slack/interact — Slack interactive callback
# ═══════════════════════════════════════════════════════════════════════════

@app.post("/api/slack/interact")
async def slack_interact(request: Request):
    """
    Handle Slack interactive button callbacks (Approve / Reject).
    Slack sends application/x-www-form-urlencoded with a `payload` field.
    """
    body = await request.body()

    # Verify Slack signing secret (optional in dev, mandatory in production)
    if config.SLACK_SIGNING_SECRET:
        timestamp = request.headers.get("X-Slack-Request-Timestamp", "")
        slack_sig = request.headers.get("X-Slack-Signature", "")
        if timestamp and slack_sig:
            if not _verify_slack_signature(body, timestamp, slack_sig):
                raise HTTPException(status_code=403, detail="Invalid Slack signature")

    # Parse payload
    form_data = parse_qs(body.decode("utf-8"))
    payload_str = form_data.get("payload", [""])[0]
    if not payload_str:
        raise HTTPException(status_code=400, detail="No payload")

    payload = json.loads(payload_str)
    actions = payload.get("actions", [])
    if not actions:
        return JSONResponse({"ok": True})

    action = actions[0]
    action_id = action.get("action_id", "")
    invoice_doc_number = action.get("value", "")
    user = payload.get("user", {})
    approver_name = user.get("real_name", user.get("username", "Unknown"))
    channel_id = payload.get("channel", {}).get("id", "")
    message_ts = payload.get("message", {}).get("ts", "")

    if action_id == "approve_invoice":
        # Approve → set status to Passed
        header = at.get_invoice_header(invoice_doc_number)
        if header:
            at.update_invoice_status(header.record_id, InvoiceStatus.PASSED)
            audit.log_event(
                invoice_doc_number, "APPROVER_ACTION", "Passed",
                approver_name, {"action": "approve", "channel": channel_id}
            )
            slack.send_approval_confirmation(
                channel_id, message_ts, invoice_doc_number, "approve", approver_name
            )

    elif action_id == "reject_invoice":
        # Reject → set status to Stopped
        header = at.get_invoice_header(invoice_doc_number)
        if header:
            at.update_invoice_status(header.record_id, InvoiceStatus.STOPPED)
            audit.log_event(
                invoice_doc_number, "APPROVER_ACTION", "Stopped",
                approver_name, {"action": "reject", "channel": channel_id}
            )
            slack.send_approval_confirmation(
                channel_id, message_ts, invoice_doc_number, "reject", approver_name
            )

    elif action_id == "release_stopped_invoice":
        # Financial Controller Release under Policy APR-1
        header = at.get_invoice_header(invoice_doc_number)
        if header:
            at.update_invoice_status(header.record_id, InvoiceStatus.PASSED)
            audit.log_event(
                invoice_doc_number, "FINANCIAL_CONTROLLER_RELEASE", "Passed",
                approver_name, {
                    "action": "release_stop",
                    "policy": "APR-1",
                    "reason": "Authorized release under clause APR-1 by Financial Controller",
                    "channel": channel_id
                }
            )
            slack.send_approval_confirmation(
                channel_id, message_ts, invoice_doc_number, "release (APR-1 Override)", approver_name
            )

    return JSONResponse({"ok": True})


def _verify_slack_signature(body: bytes, timestamp: str, signature: str) -> bool:
    """Verify the Slack request signature (HMAC-SHA256)."""
    try:
        if abs(time.time() - float(timestamp)) > 300:
            return False
        sig_basestring = f"v0:{timestamp}:{body.decode('utf-8')}"
        my_sig = "v0=" + hmac.new(
            config.SLACK_SIGNING_SECRET.encode("utf-8"),
            sig_basestring.encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        return hmac.compare_digest(my_sig, signature)
    except Exception:
        return False


# ═══════════════════════════════════════════════════════════════════════════
# GET /api/audit-logs
# ═══════════════════════════════════════════════════════════════════════════

@app.get("/api/audit-logs")
async def get_audit_logs(
    invoice_doc_number: Optional[str] = None,
    limit: int = 100,
    offset: int = 0,
    x_tenant_id: Optional[str] = Header(default=None, alias="X-Tenant-ID"),
):
    """Return timestamped audit execution logs (optionally scoped by X-Tenant-ID)."""
    logs = audit.get_logs(
        invoice_doc_number=invoice_doc_number,
        limit=limit,
        offset=offset,
        tenant_id=x_tenant_id,
    )
    total = audit.get_log_count(
        invoice_doc_number=invoice_doc_number,
        tenant_id=x_tenant_id,
    )
    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "logs": [log.model_dump() for log in logs],
    }


# ═══════════════════════════════════════════════════════════════════════════
# GET /api/invoices — list invoices (with optional status & tenant filter)
# ═══════════════════════════════════════════════════════════════════════════

@app.get("/api/invoices")
async def list_invoices(
    status: Optional[str] = None,
    x_tenant_id: Optional[str] = Header(default=None, alias="X-Tenant-ID"),
):
    """List invoices with optional status and X-Tenant-ID isolation filter."""
    try:
        invoices = at.get_all_invoices(status=status, tenant_id=x_tenant_id)
        return {
            "count": len(invoices),
            "tenant_id": x_tenant_id or "all",
            "invoices": [inv.model_dump() for inv in invoices],
        }
    except Exception as e:
        logger.exception("Error fetching invoices")
        raise HTTPException(status_code=500, detail=str(e))


# ═══════════════════════════════════════════════════════════════════════════
# PATCH /api/invoices/{invoice_doc_number}/status — manual status reset/update
# ═══════════════════════════════════════════════════════════════════════════

class UpdateStatusRequest(BaseModel):
    status: str


@app.patch("/api/invoices/{invoice_doc_number}/status")
async def update_invoice_status(invoice_doc_number: str, req: UpdateStatusRequest):
    """Manually update or reset an invoice's status (e.g. back to Parked)."""
    header = at.get_invoice_header(invoice_doc_number)
    if not header:
        raise HTTPException(status_code=404, detail=f"Invoice {invoice_doc_number} not found")
    
    status_val = req.status.strip().capitalize()
    # Normalize standard statuses
    valid_map = {"parked": InvoiceStatus.PARKED, "processing": InvoiceStatus.PROCESSING,
                 "passed": InvoiceStatus.PASSED, "escalated": InvoiceStatus.ESCALATED,
                 "stopped": InvoiceStatus.STOPPED}
    
    matched_status = valid_map.get(status_val.lower())
    if not matched_status:
        raise HTTPException(status_code=400, detail=f"Invalid status '{req.status}'. Must be one of: Parked, Processing, Passed, Escalated, Stopped")
    
    at.update_invoice_status(invoice_doc_number, matched_status)
    audit.log_event(invoice_doc_number, "STATUS_RESET", matched_status.value, "user", f"Status manually updated to {matched_status.value}")
    return {"success": True, "invoice_doc_number": invoice_doc_number, "status": matched_status.value}


@app.post("/api/invoices/reset-all")
async def reset_all_invoices_endpoint(
    x_tenant_id: Optional[str] = Header(default=None, alias="X-Tenant-ID"),
):
    """Reset invoice statuses back to Parked (scoped to X-Tenant-ID if provided)."""
    try:
        count = at.reset_all_invoices(InvoiceStatus.PARKED, tenant_id=x_tenant_id)
        audit.log_event(
            "ALL", "STATUS_RESET_ALL", "Parked", "user",
            f"Reset {count} invoices to Parked",
            tenant_id=x_tenant_id or "sandbox",
        )
        return {"success": True, "message": f"Successfully reset {count} invoices to Parked", "count": count}
    except Exception as e:
        logger.exception("Error resetting all invoices")
        raise HTTPException(status_code=500, detail=str(e))


class ReleaseStopRequest(BaseModel):
    reason: str = "Authorized release under clause APR-1 by Financial Controller"
    controller_name: str = "Kruti Jadeja (Financial Controller, CFO Office)"


@app.post("/api/invoices/{invoice_doc_number}/release")
async def release_stopped_invoice(invoice_doc_number: str, req: ReleaseStopRequest):
    """Release a stopped invoice under Policy APR-1 (Financial Controller Override)."""
    header = at.get_invoice_header(invoice_doc_number)
    if not header:
        raise HTTPException(status_code=404, detail=f"Invoice {invoice_doc_number} not found")

    at.update_invoice_status(invoice_doc_number, InvoiceStatus.PASSED)
    audit.log_event(
        invoice_doc_number,
        "FINANCIAL_CONTROLLER_RELEASE",
        "Passed",
        req.controller_name,
        {"policy": "APR-1", "reason": req.reason, "prior_status": header.status}
    )
    return {
        "success": True,
        "invoice_doc_number": invoice_doc_number,
        "status": "Passed",
        "message": f"Invoice {invoice_doc_number} released by {req.controller_name} under policy APR-1."
    }


# ═══════════════════════════════════════════════════════════════════════════
# Multi-Tenant & Onboarding Endpoints
# ═══════════════════════════════════════════════════════════════════════════

class LoginRequest(BaseModel):
    email: str
    password: str


class RegisterRequest(BaseModel):
    email: str
    password: str
    company_name: Optional[str] = "My Enterprise Corp"
    full_name: Optional[str] = None
    role: Optional[str] = "ap_manager"
    plan: Optional[str] = "Starter Free"


class GoogleAuthRequest(BaseModel):
    email: str
    full_name: Optional[str] = "Google User"
    google_id: Optional[str] = "google_oauth_verified"
    credential: Optional[str] = None
    mode: Optional[str] = "signup"


class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str


class OnboardingPayload(BaseModel):
    company_name: str
    industry: Optional[str] = "Infrastructure & Heavy Manufacturing"
    erp_system: Optional[str] = "SAP S/4HANA"
    currency: Optional[str] = "INR (₹)"
    data_source: Optional[str] = "mock"
    slack_channel: Optional[str] = "#supervity_proj_1"
    policy_type: Optional[str] = "fin_ap_07"
    email: Optional[str] = None
    full_name: Optional[str] = None
    role: Optional[str] = "ap_manager"
    plan: Optional[str] = "Starter Free"


@app.post("/api/auth/login")
async def login_user(req: LoginRequest):
    """Authenticate user with email and password."""
    try:
        success, code, profile = at.authenticate_user(req.email, req.password)
        if not success:
            if code == "USER_NOT_FOUND":
                raise HTTPException(
                    status_code=404,
                    detail="USER_NOT_FOUND"
                )
            raise HTTPException(
                status_code=401,
                detail="INVALID_CREDENTIALS"
            )
        
        audit.log_event(
            "AUTH",
            "USER_LOGIN",
            "Success",
            req.email,
            {"company": profile.get("company_name"), "role": profile.get("role")}
        )
        return {
            "success": True,
            "message": "Login successful",
            "user": profile,
            "tenant": profile
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Error during login")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/auth/register")
async def register_new_user(req: RegisterRequest):
    """Register a new enterprise user and organization."""
    try:
        user_profile = at.register_user(req.dict())
        audit.log_event(
            "AUTH",
            "USER_REGISTERED",
            "Success",
            req.email,
            {"company": user_profile.get("company_name"), "role": user_profile.get("role")}
        )
        return {
            "success": True,
            "message": "Account created successfully",
            "user": user_profile,
            "tenant": user_profile
        }
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        logger.exception("Error during user registration")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/auth/google")
async def google_auth(req: GoogleAuthRequest):
    """Authenticate or register user via Google identity."""
    try:
        # If real Google ID token (JWT) is provided, verify it directly with Google
        if req.credential:
            try:
                async with httpx.AsyncClient(timeout=6.0) as client:
                    resp = await client.get(f"https://oauth2.googleapis.com/tokeninfo?id_token={req.credential}")
                    if resp.status_code == 200:
                        token_info = resp.json()
                        req.email = token_info.get("email", req.email)
                        req.full_name = token_info.get("name", req.full_name)
                        req.google_id = token_info.get("sub", req.google_id)
                        logger.info(f"Verified Google OAuth token for {req.email} (sub: {req.google_id})")
                    else:
                        logger.warning(f"Google tokeninfo response {resp.status_code}: {resp.text}")
            except Exception as e:
                logger.warning(f"Could not verify Google tokeninfo: {e}")

        if (req.mode or "signup").lower() == "signin":
            existing_user = at.get_user_by_email(req.email)
            if not existing_user:
                raise HTTPException(
                    status_code=404,
                    detail={
                        "code": "USER_NOT_FOUND",
                        "email": req.email.strip().lower(),
                        "full_name": req.full_name,
                    },
                )

        success, is_new, profile = at.authenticate_google_user(
            email=req.email,
            full_name=req.full_name or "Google User",
            google_id=req.google_id or "google_default"
        )
        audit.log_event(
            "AUTH",
            "GOOGLE_SIGN_IN",
            "Success",
            req.email,
            {"is_new": is_new, "company": profile.get("company_name")}
        )
        return {
            "success": True,
            "is_new": is_new,
            "user": profile,
            "tenant": profile
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Error during Google authentication")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/auth/forgot-password")
async def forgot_password(req: ForgotPasswordRequest):
    """Generate password reset token and dispatch reset email."""
    try:
        clean_email = req.email.strip().lower()
        reset_data = at.create_password_reset(clean_email)
        if not reset_data:
            raise HTTPException(status_code=404, detail="USER_NOT_FOUND")

        email_result = email_service.send_password_reset_email(
            to_email=clean_email,
            recipient_name=reset_data.get("full_name", "Enterprise User"),
            reset_token=reset_data["token"]
        )

        if not email_result.get("sent"):
            raise HTTPException(
                status_code=503,
                detail=email_result.get("message") or "Email delivery failed. Please check SMTP configuration.",
            )

        audit.log_event(
            "AUTH",
            "PASSWORD_RESET_REQUEST",
            "Success",
            clean_email,
            {"provider": email_result.get("provider")}
        )

        return {
            "success": True,
            "message": f"Password reset email sent to {clean_email}. Please check your inbox (and spam folder).",
            "email_status": True,
            "provider": email_result.get("provider"),
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Error in forgot_password")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/auth/reset-password")
async def reset_password(req: ResetPasswordRequest):
    """Verify reset token and update user password."""
    try:
        if len(req.new_password.strip()) < 6:
            raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")

        success, code = at.reset_password_with_token(req.token, req.new_password)
        if not success:
            if code == "TOKEN_EXPIRED":
                raise HTTPException(status_code=400, detail="Password reset link has expired. Please request a new one.")
            raise HTTPException(status_code=400, detail="Invalid or already used password reset link.")

        audit.log_event(
            "AUTH",
            "PASSWORD_RESET_SUCCESS",
            "Success",
            "user",
            {"code": code}
        )

        return {
            "success": True,
            "message": "Password updated successfully. You can now sign in with your new password."
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Error in reset_password")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/auth/profile")
async def get_profile(email: Optional[str] = None):
    """Fetch user profile and tenant configuration."""
    try:
        if email:
            profile = at.get_user_by_email(email)
            if profile:
                profile.pop("password_hash", None)
                return {"success": True, "profile": profile}
        tenant = at.get_current_tenant()
        return {"success": True, "profile": tenant}
    except Exception as e:
        logger.exception("Error retrieving profile")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/auth/onboard")
async def onboard_organization(req: OnboardingPayload):
    """Save onboarded organization and user profile into database."""
    try:
        saved = at.save_tenant_and_user(req.dict())
        audit.log_event(
            "ONBOARDING",
            "TENANT_ONBOARDED",
            "Success",
            saved.get("email") or "user",
            {"company": saved.get("company_name"), "role": saved.get("role")}
        )
        return {"success": True, "tenant": saved}
    except Exception as e:
        logger.exception("Error during tenant onboarding")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/tenants/current")
async def get_current_tenant_info():
    """Get active organization profile from database."""
    try:
        return at.get_current_tenant()
    except Exception as e:
        logger.exception("Error retrieving current tenant")
        raise HTTPException(status_code=500, detail=str(e))


# ═══════════════════════════════════════════════════════════════════════════
# POST /api/invoices/process-all — batch process all parked invoices
# ═══════════════════════════════════════════════════════════════════════════

@app.post("/api/invoices/process-all")
async def process_all_parked(
    x_tenant_id: Optional[str] = Header(default=None, alias="X-Tenant-ID"),
):
    """Process all parked invoices in document number order (GEN-2), scoped by X-Tenant-ID."""
    try:
        invoices = at.get_all_parked_invoices(tenant_id=x_tenant_id)
        # GEN-2: Sort by document number, lowest first
        invoices.sort(key=lambda x: x.invoice_doc_number)

        results = []
        for inv in invoices:
            try:
                result = engine.process_invoice(inv.invoice_doc_number)
                # Send Slack notifications
                if result.overall_outcome == MatchOutcome.ESCALATE:
                    slack.send_escalation_card(result)
                elif result.overall_outcome == MatchOutcome.STOP:
                    slack.send_stop_alert(result)
                results.append({
                    "invoice_doc_number": inv.invoice_doc_number,
                    "outcome": result.overall_outcome.value,
                    "lines": len(result.line_results),
                })
            except Exception as e:
                results.append({
                    "invoice_doc_number": inv.invoice_doc_number,
                    "outcome": "Error",
                    "error": str(e),
                })

        return {
            "processed": len(results),
            "results": results,
        }
    except Exception as e:
        logger.exception("Error in batch processing")
        raise HTTPException(status_code=500, detail=str(e))


# ═══════════════════════════════════════════════════════════════════════════
# Startup
# ═══════════════════════════════════════════════════════════════════════════

@app.on_event("startup")
async def startup():
    logger.info("╔══════════════════════════════════════════════════════╗")
    logger.info("║   PolicyGuard AP — Three-Way Match Engine v1.0      ║")
    logger.info(f"║   Business Date: {config.BUSINESS_DATE.strftime('%Y-%m-%d %H:%M %Z')}         ║")
    logger.info("╚══════════════════════════════════════════════════════╝")
