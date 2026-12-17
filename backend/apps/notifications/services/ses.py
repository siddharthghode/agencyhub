"""Amazon SES email delivery and signed unsubscribe token service."""

import html
import logging

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from django.conf import settings
from django.core import signing

logger = logging.getLogger(__name__)

UNSUBSCRIBE_SALT = "cloudnotify.unsubscribe.v1"

PERMANENT_SES_ERROR_CODES = {
    "MessageRejected",
    "MailFromDomainNotVerifiedException",
    "NotFoundException",
    "BadRequestException",
    "AccountSuspendedException",
    "SendingPausedException",
    "InvalidParameterValue",
    "InvalidClientTokenId",
    "AccessDeniedException",
}

TRANSIENT_SES_ERROR_CODES = {
    "TooManyRequestsException",
    "LimitExceededException",
    "Throttling",
    "ThrottlingException",
    "ServiceUnavailable",
    "InternalFailure",
    "InternalServiceError",
}


class EmailDeliveryError(Exception):
    """Base error for Amazon SES email delivery failures."""

    def __init__(self, code: str, message: str) -> None:
        self.code = code
        self.message = message
        super().__init__(f"{code}: {message}")


class PermanentEmailError(EmailDeliveryError):
    """Non-retryable SES failure (rejected message, invalid/unverified identity, etc.)."""


class TransientEmailError(EmailDeliveryError):
    """Retryable SES or network error (throttling, timeout, 5xx)."""


def create_unsubscribe_token(email: str) -> str:
    """Return a cryptographically signed unsubscribe token for a recipient email."""
    return signing.dumps({"email": email.strip().lower()}, salt=UNSUBSCRIBE_SALT)


def verify_unsubscribe_token(token: str, max_age_seconds: int = 60 * 60 * 24 * 90) -> str:
    """Validate and return the normalized email encoded in an unsubscribe token."""
    payload = signing.loads(token, salt=UNSUBSCRIBE_SALT, max_age=max_age_seconds)
    email = str(payload.get("email", "")).strip().lower()
    if not email:
        raise signing.BadSignature("Token does not contain an email address.")
    return email


def _get_sesv2_client():
    """Construct boto3 SESv2 client using IAM role / default AWS credential chain."""
    return boto3.client(
        "sesv2",
        region_name=settings.AWS_REGION,
        config=Config(connect_timeout=5, read_timeout=15, retries={"max_attempts": 1}),
    )


def send_email_via_ses(
    *,
    recipient_email: str,
    subject: str,
    message: str,
    event_id: int,
    application_name: str,
    event_type: str,
) -> str:
    """Send an email via Amazon SESv2 and return the SES MessageId."""
    from_email = settings.AWS_SES_FROM_EMAIL
    if not from_email:
        raise PermanentEmailError(
            "MISSING_SENDER_EMAIL",
            "AWS_SES_FROM_EMAIL is not configured.",
        )

    text_body = message
    escaped_body = html.escape(message).replace("\n", "<br />")
    html_footer = ""
    headers: list[dict[str, str]] = []

    public_base = getattr(settings, "CLOUDNOTIFY_PUBLIC_BASE_URL", "")
    if public_base:
        token = create_unsubscribe_token(recipient_email)
        unsubscribe_url = f"{public_base}/api/unsubscribe/?token={token}"
        text_body = f"{message}\n\n---\nUnsubscribe: {unsubscribe_url}"
        html_footer = (
            f'<hr style="border:none;border-top:1px solid #e2e8f0;margin:24px 0;" />'
            f'<p style="font-size:12px;color:#64748b;">'
            f"Sent via CloudNotify ({html.escape(application_name)}). "
            f'<a href="{html.escape(unsubscribe_url)}">Unsubscribe</a></p>'
        )
        headers.append({"Name": "List-Unsubscribe", "Value": f"<{unsubscribe_url}>"})

    html_body = (
        '<!doctype html><html><body style="font-family:Inter,Arial,sans-serif;color:#0f172a;">'
        f'<div style="max-width:600px;margin:0 auto;padding:16px;">'
        f'<p style="font-size:14px;line-height:1.6;">{escaped_body}</p>'
        f"{html_footer}</div></body></html>"
    )

    simple_message: dict = {
        "Subject": {"Data": subject, "Charset": "UTF-8"},
        "Body": {
            "Text": {"Data": text_body, "Charset": "UTF-8"},
            "Html": {"Data": html_body, "Charset": "UTF-8"},
        },
    }
    if headers:
        simple_message["Headers"] = headers

    kwargs: dict = {
        "FromEmailAddress": from_email,
        "Destination": {"ToAddresses": [recipient_email]},
        "Content": {"Simple": simple_message},
        "EmailTags": [
            {"Name": "service", "Value": "cloudnotify"},
            {"Name": "event_type", "Value": event_type[:256]},
        ],
    }

    config_set = getattr(settings, "AWS_SES_CONFIGURATION_SET", "")
    if config_set:
        kwargs["ConfigurationSetName"] = config_set

    client = _get_sesv2_client()
    try:
        response = client.send_email(**kwargs)
        message_id = str(response.get("MessageId", ""))
        logger.info(
            "SES accepted email for event_id=%s message_id=%s",
            event_id,
            message_id,
        )
        return message_id
    except ClientError as exc:
        err = exc.response.get("Error", {})
        code = str(err.get("Code", "SESClientError"))
        msg = str(err.get("Message", "Amazon SES rejected the request."))[:500]
        http_status = int(exc.response.get("ResponseMetadata", {}).get("HTTPStatusCode", 0))

        if code in PERMANENT_SES_ERROR_CODES:
            raise PermanentEmailError(code, msg) from exc
        if code in TRANSIENT_SES_ERROR_CODES or http_status == 429 or http_status >= 500:
            raise TransientEmailError(code, msg) from exc
        if 400 <= http_status < 500:
            raise PermanentEmailError(code, msg) from exc
        raise TransientEmailError(code, msg) from exc
    except BotoCoreError as exc:
        raise TransientEmailError(
            exc.__class__.__name__,
            "Transient AWS SDK transport error during SES delivery.",
        ) from exc
