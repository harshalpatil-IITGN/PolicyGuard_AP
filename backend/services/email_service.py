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

logger = logging.getLogger("policyguard.email")

SMTP_HOST = os.environ.get("SMTP_HOST", "")
SMTP_PORT = int(os.environ.get("SMTP_PORT", 587))
SMTP_USER = os.environ.get("SMTP_USER", "")
SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "")
SMTP_FROM_EMAIL = os.environ.get("SMTP_FROM_EMAIL", SMTP_USER or "no-reply@policyguard.app")
FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:5173").rstrip("/")


def send_password_reset_email(to_email: str, recipient_name: str, reset_token: str) -> dict:
    """Send password reset email to recipient."""
    reset_link = f"{FRONTEND_URL}/auth?reset_token={reset_token}&email={to_email}"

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
        .link-text {{ word-break: break-all; font-size: 12px; color: #64748b; background: #f1f5f9; padding: 8px; rounded: 8px; }}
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

    # If SMTP is configured with real credentials, send the real email
    if SMTP_HOST and SMTP_USER and SMTP_PASSWORD:
        try:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = subject
            msg["From"] = SMTP_FROM_EMAIL
            msg["To"] = to_email
            msg.attach(MIMEText(html_content, "html"))

            if SMTP_PORT == 465:
                with smtplib.SMTP_SSL(SMTP_HOST, SMTP_PORT, timeout=10) as server:
                    server.login(SMTP_USER, SMTP_PASSWORD)
                    server.sendmail(SMTP_FROM_EMAIL, [to_email], msg.as_string())
            else:
                with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=10) as server:
                    server.starttls()
                    server.login(SMTP_USER, SMTP_PASSWORD)
                    server.sendmail(SMTP_FROM_EMAIL, [to_email], msg.as_string())

            logger.info(f"Password reset email sent via SMTP ({SMTP_HOST}) to {to_email}")
            return {
                "sent": True,
                "provider": "smtp",
                "message": f"Password reset email dispatched to {to_email}",
                "reset_link": reset_link
            }
        except Exception as e:
            logger.error(f"Failed to send email via SMTP: {e}")
            return {
                "sent": False,
                "provider": "smtp_error",
                "error": str(e),
                "reset_link": reset_link,
                "message": f"SMTP delivery encountered an issue: {e}. You can use the reset link directly."
            }

    # Development simulation mode
    logger.info(f"[DEV EMAIL] Generated reset link for {to_email}: {reset_link}")
    return {
        "sent": True,
        "provider": "simulated",
        "message": f"Reset link generated for {to_email}",
        "reset_link": reset_link
    }
