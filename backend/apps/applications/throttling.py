"""Per-application and registration rate limiting for CloudNotify."""

from rest_framework.throttling import AnonRateThrottle, SimpleRateThrottle

from .authentication import ApplicationPrincipal


class ApplicationRegistrationThrottle(AnonRateThrottle):
    """Rate limit public application registration requests."""

    scope = "application_register"


class ApplicationEventThrottle(SimpleRateThrottle):
    """Enforce per-application per-minute throttling on event ingestion."""

    scope = "application_events"

    def get_cache_key(self, request, view):
        if isinstance(request.user, ApplicationPrincipal):
            return self.cache_format % {
                "scope": self.scope,
                "ident": f"app:{request.user.application.id}",
            }
        return self.cache_format % {
            "scope": self.scope,
            "ident": self.get_ident(request),
        }

    def allow_request(self, request, view):
        if isinstance(request.user, ApplicationPrincipal):
            limit = max(1, int(request.user.application.rate_limit_per_minute or 60))
            self.rate = f"{limit}/min"
            self.num_requests, self.duration = self.parse_rate(self.rate)
        return super().allow_request(request, view)
