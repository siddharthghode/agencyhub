"""Role-based permissions for WordPress integration and content management."""

from rest_framework.permissions import SAFE_METHODS, BasePermission

from common.permissions import ROLE_ADMIN, ROLE_DEVELOPER, ROLE_MANAGER


class WordPressIntegrationPermission(BasePermission):
    """
    WordPress RBAC matrix:
    - ADMIN: Full integration & content management.
    - MANAGER: Full integration & content management.
    - DEVELOPER: Read-only integration & content inspection (SAFE_METHODS only).
    - SUPPORT: No WordPress credential or publishing access.
    """

    def has_permission(self, request, view) -> bool:
        user = request.user
        if not user or not user.is_authenticated or not user.is_active:
            return False
        if user.is_superuser or user.role in {ROLE_ADMIN, ROLE_MANAGER}:
            return True
        if user.role == ROLE_DEVELOPER:
            return request.method in SAFE_METHODS
        return False
