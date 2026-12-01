"""
PolicyGuard AP — Transactional Email Service
Handles password reset emails and system notifications.
Supports SMTP (Gmail, SendGrid, Resend, Amazon SES, custom SMTP)
Falls back gracefully to development simulation mode when SMTP credentials are not set.
"""

from __future__ import annotations

import logging
import os
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

import httpx
import config  # Ensures backend/.env is loaded into os.environ

logger = logging.getLogger("policyguard.email")


def send_password_reset_email(to_email: str, recipient_name: str, reset_token: str) -> dict:
    """Send password reset email via Resend HTTPS API (recommended for cloud) or SMTP."""
    resend_api_key = os.environ.get("RESEND_API_KEY", "").strip()
    resend_from = os.environ.get("RESEND_FROM_EMAIL", "PolicyGuard AP <onboarding@resend.dev>").strip()

    smtp_host = os.environ.get("SMTP_HOST", "")
    smtp_port = int(os.environ.get("SMTP_PORT", 587))
    smtp_user = os.environ.get("SMTP_USER", "")
    smtp_password = os.environ.get("SMTP_PASSWORD", "")
    smtp_from_email = os.environ.get("SMTP_FROM_EMAIL", smtp_user or "no-reply@policyguard.app")
    frontend_url = os.environ.get("FRONTEND_URL", "http://localhost:5173").rstrip("/")

    reset_link = f"{frontend_url}/auth?reset_token={reset_token}&email={to_email}"

    subject = "Reset your PolicyGuard AP password"
    html_content = f"""
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <style>
        body {{ font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f8fafc; color: #1e293b; padding: 24px; margin: 0; }}
        .card {{ max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; padding: 32px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }}
        .logo {{ font-size: 28px; margin-bottom: 12px; }}
        h1 {{ font-size: 20px; font-weight: 700; color: #0f172a; margin: 0 0 12px; }}
        p {{ font-size: 14px; line-height: 1.6; color: #475569; margin: 0 0 16px; }}
        .btn {{ display: inline-block; background: #2563eb; color: #ffffff !important; padding: 12px 24px; font-weight: 600; font-size: 14px; border-radius: 10px; text-decoration: none; margin: 8px 0 20px; }}
        .footer {{ font-size: 12px; color: #94a3b8; border-top: 1px solid #f1f5f9; padding-top: 16px; margin-top: 24px; }}
        .link-text {{ word-break: break-all; font-size: 12px; color: #64748b; background: #f1f5f9; padding: 8px; border-radius: 8px; }}
      </style>
    </head>
    <body>
      <div class="card">
        <div class="logo">🛡️</div>
        <h1>Reset Your Password</h1>
        <p>Hello {recipient_name},</p>
        <p>We received a request to reset the password for your PolicyGuard AP workspace account (<strong>{to_email}</strong>). Click the button below to choose a new password:</p>
        <div style="text-align: center;">
          <a href="{reset_link}" class="btn" target="_blank">Reset Password →</a>
        </div>
        <p>If the button above does not work, copy and paste this link into your browser:</p>
        <p class="link-text">{reset_link}</p>
        <p>This password reset link will expire in <strong>1 hour</strong>. If you did not request this, you can safely ignore this email.</p>
        <div class="footer">
          PolicyGuard AP • Three-Way Match Engine<br>
          Automated Security Notification
        </div>
      </div>
    </body>
    </html>
    """

    # 1. Preferred: Resend HTTPS API (Port 443 — works on Render Free Tier & zero personal email needed)
    if resend_api_key:
        try:
            with httpx.Client(timeout=15.0) as client:
                resp = client.post(
                    "https://api.resend.com/emails",
                    headers={
                        "Authorization": f"Bearer {resend_api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "from": resend_from,
                        "to": [to_email],
                        "subject": subject,
                        "html": html_content,
                    },
                )
            if resp.status_code in (200, 201):
                logger.info(f"Password reset email sent via Resend API to {to_email}")
                return {
                    "sent": True,
                    "provider": "resend",
                    "message": f"Password reset email dispatched to {to_email}",
                }
            err_msg = resp.text
            try:
                err_msg = resp.json().get("message") or resp.text
            except Exception:
                pass
            logger.error(f"Resend API error ({resp.status_code}): {err_msg}")
            return {
                "sent": False,
                "provider": "resend_error",
                "error": err_msg,
                "message": f"Resend delivery failed: {err_msg}",
            }
        except Exception as e:
            logger.error(f"Failed to call Resend API: {e}")
            return {
                "sent": False,
                "provider": "resend_error",
                "error": str(e),
                "message": f"Resend delivery failed: {e}",
            }

    # 2. Fallback: SMTP (Local dev / paid VMs where port 587/465 is open)
    if smtp_host and smtp_user and smtp_password:
        try:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = subject
            msg["From"] = smtp_from_email
            msg["To"] = to_email
            msg.attach(MIMEText(html_content, "html"))

            if smtp_port == 465:
                with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=30) as server:
                    server.login(smtp_user, smtp_password)
                    server.sendmail(smtp_from_email, [to_email], msg.as_string())
            else:
                with smtplib.SMTP(smtp_host, smtp_port, timeout=30) as server:
                    server.starttls()
                    server.login(smtp_user, smtp_password)
                    server.sendmail(smtp_from_email, [to_email], msg.as_string())

            logger.info(f"Password reset email sent via SMTP ({smtp_host}) to {to_email}")
            return {
                "sent": True,
                "provider": "smtp",
                "message": f"Password reset email dispatched to {to_email}",
            }
        except Exception as e:
            logger.error(f"Failed to send email via SMTP: {e}")
            return {
                "sent": False,
                "provider": "smtp_error",
                "error": str(e),
                "message": f"SMTP delivery failed: {e}",
            }

    logger.warning(f"SMTP not configured — cannot send reset email to {to_email}")
    return {
        "sent": False,
        "provider": "not_configured",
        "message": "Email service (SMTP) is not configured on the server yet.",
    }
