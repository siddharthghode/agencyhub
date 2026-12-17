"""Permission classes enforcing application-level isolation and admin access."""

from rest_framework.permissions import BasePermission

from .authentication import ApplicationPrincipal


def is_admin_user(user) -> bool:
    """Return True for authenticated active staff/ADMIN users."""
    if not user or not getattr(user, "is_authenticated", False):
        return False
    if isinstance(user, ApplicationPrincipal):
        return False
    if not getattr(user, "is_active", False):
        return False
    return bool(
        getattr(user, "is_superuser", False)
        or getattr(user, "is_staff", False)
        or getattr(user, "role", None) == "ADMIN"
    )


class IsApplicationAuthenticated(BasePermission):
    """Allow only requests authenticated via an active Application API key."""

    message = "Valid application API key credentials are required."

    def has_permission(self, request, view) -> bool:
        return isinstance(request.user, ApplicationPrincipal) and request.user.is_active


class IsApplicationOrAdmin(BasePermission):
    """Allow authenticated Application API key principals or Admin dashboard users."""

    message = "Valid API key or administrator credentials are required."

    def has_permission(self, request, view) -> bool:
        if isinstance(request.user, ApplicationPrincipal):
            return request.user.is_active
        return is_admin_user(request.user)
