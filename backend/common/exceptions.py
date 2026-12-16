"""Consistent DRF exception handling without leaking internal tracebacks."""

import logging

from django.db.models import ProtectedError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger(__name__)


def custom_exception_handler(exc: Exception, context: dict) -> Response:
    """Wrap DRF and database integrity errors in a uniform JSON error envelope."""
    if isinstance(exc, ProtectedError):
        return Response(
            {
                "error": {
                    "code": "protected_resource",
                    "message": (
                        "Cannot delete this record because other active records depend on it. "
                        "Archive it or remove dependent records first."
                    ),
                    "details": {},
                }
            },
            status=status.HTTP_409_CONFLICT,
        )

    response = exception_handler(exc, context)
    if response is None:
        logger.exception("Unhandled API exception in %s", context.get("view"))
        return Response(
            {
                "error": {
                    "code": "internal_server_error",
                    "message": "An unexpected error occurred.",
                    "details": {},
                }
            },
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    data = response.data
    if isinstance(data, dict) and "detail" in data and len(data) == 1:
        message = str(data["detail"])
        details = {}
    else:
        message = "Validation or request error."
        details = data

    response.data = {
        "error": {
            "code": getattr(exc, "default_code", "error"),
            "message": message,
            "details": details,
        }
    }
    return response
