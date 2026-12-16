"""Low-level HTTP client for the official WordPress REST API."""

import logging
from typing import Any

import requests
from django.conf import settings

from .authentication import build_basic_auth_header

logger = logging.getLogger(__name__)


class WordPressAPIError(Exception):
    """Base error raised when interacting with a remote WordPress site."""

    status_code: int = 502
    code: str = "wordpress_error"

    def __init__(self, message: str, status_code: int | None = None, code: str | None = None):
        super().__init__(message)
        if status_code is not None:
            self.status_code = status_code
        if code is not None:
            self.code = code


class WordPressAuthError(WordPressAPIError):
    status_code = 401
    code = "wordpress_auth_failed"


class WordPressPermissionError(WordPressAPIError):
    status_code = 403
    code = "wordpress_permission_denied"


class WordPressRestDisabledError(WordPressAPIError):
    status_code = 422
    code = "wordpress_rest_disabled"


class WordPressTimeoutError(WordPressAPIError):
    status_code = 504
    code = "wordpress_timeout"


class WordPressSSLError(WordPressAPIError):
    status_code = 502
    code = "wordpress_ssl_error"


class WordPressUnavailableError(WordPressAPIError):
    status_code = 502
    code = "wordpress_unavailable"


class WordPressRestClient:
    """Thin, credential-safe wrapper around WordPress REST API endpoints."""

    def __init__(
        self,
        site_url: str,
        username: str | None = None,
        application_password: str | None = None,
        timeout: int | None = None,
    ) -> None:
        self.base_url = site_url.rstrip("/")
        self.username = username
        self.application_password = application_password
        self.timeout = timeout or getattr(settings, "WORDPRESS_REQUEST_TIMEOUT", 10)
        self.session = requests.Session()
        self.session.headers.update({"Accept": "application/json"})

    def _headers(self, authenticated: bool = True) -> dict[str, str]:
        headers: dict[str, str] = {"Accept": "application/json"}
        if authenticated and self.username and self.application_password:
            headers["Authorization"] = build_basic_auth_header(
                self.username, self.application_password
            )
        return headers

    def request(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, Any] | None = None,
        json_body: dict[str, Any] | None = None,
        authenticated: bool = True,
    ) -> tuple[Any, dict[str, str]]:
        url = f"{self.base_url}{path}"
        logger.debug("WordPress REST request: %s %s", method, url)
        try:
            response = self.session.request(
                method=method,
                url=url,
                params=params,
                json=json_body,
                headers=self._headers(authenticated=authenticated),
                timeout=self.timeout,
                verify=True,
                allow_redirects=False,
            )
        except requests.exceptions.SSLError as exc:
            raise WordPressSSLError(
                "SSL certificate verification failed for the WordPress site."
            ) from exc
        except requests.exceptions.Timeout as exc:
            raise WordPressTimeoutError("Connection to the WordPress site timed out.") from exc
        except requests.exceptions.RequestException as exc:
            raise WordPressUnavailableError("Unable to reach the WordPress site.") from exc

        if 300 <= response.status_code < 400:
            raise WordPressUnavailableError(
                "WordPress site returned an unexpected redirect. "
                "Verify the exact canonical site URL."
            )

        if response.status_code == 401:
            raise WordPressAuthError("Invalid WordPress username or Application Password.")

        if response.status_code == 403:
            raise WordPressPermissionError(
                "The connected WordPress user does not have permission for this action."
            )

        if response.status_code == 404:
            raise WordPressRestDisabledError(
                "WordPress REST API endpoint was not found "
                "(REST API may be disabled or unsupported)."
            )

        if response.status_code >= 400:
            detail = self._extract_wp_error(response)
            raise WordPressAPIError(
                detail or f"WordPress returned HTTP {response.status_code}.",
                status_code=502 if response.status_code >= 500 else 400,
            )

        try:
            payload = response.json()
        except ValueError as exc:
            raise WordPressRestDisabledError(
                "WordPress endpoint did not return valid JSON (REST API may be disabled)."
            ) from exc

        return payload, dict(response.headers)

    @staticmethod
    def _extract_wp_error(response: requests.Response) -> str:
        try:
            data = response.json()
            if isinstance(data, dict) and data.get("message"):
                return str(data["message"])
        except ValueError:
            pass
        return ""
