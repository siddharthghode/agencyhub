"""Role-based and object-level permission classes for CloudNotify."""

from rest_framework.permissions import SAFE_METHODS, BasePermission

ROLE_ADMIN = "ADMIN"
ROLE_MANAGER = "MANAGER"
ROLE_DEVELOPER = "DEVELOPER"
ROLE_SUPPORT = "SUPPORT"

ALL_ROLES = {ROLE_ADMIN, ROLE_MANAGER, ROLE_DEVELOPER, ROLE_SUPPORT}


def _has_role(user, allowed_roles: set[str]) -> bool:
    if not user or not user.is_authenticated or not user.is_active:
        return False
    if user.is_superuser:
        return True
    return getattr(user, "role", None) in allowed_roles


class IsAdminRole(BasePermission):
    """Allow access only to active ADMIN users."""

    def has_permission(self, request, view) -> bool:
        return _has_role(request.user, {ROLE_ADMIN})


class IsAdminOrManager(BasePermission):
    """Allow access to active ADMIN or MANAGER users."""

    def has_permission(self, request, view) -> bool:
        return _has_role(request.user, {ROLE_ADMIN, ROLE_MANAGER})


class RolePermission(BasePermission):
    """
    Declarative role permission driven by view attributes:
    - read_roles: roles allowed for SAFE_METHODS (defaults to all roles)
    - write_roles: roles allowed for POST/PUT/PATCH (defaults to ADMIN, MANAGER)
    - delete_roles: roles allowed for DELETE (defaults to ADMIN)
    """

    default_read_roles = ALL_ROLES
    default_write_roles = {ROLE_ADMIN, ROLE_MANAGER}
    default_delete_roles = {ROLE_ADMIN}

    def has_permission(self, request, view) -> bool:
        if request.method in SAFE_METHODS:
            roles = getattr(view, "read_roles", self.default_read_roles)
            return _has_role(request.user, set(roles))
        if request.method == "DELETE":
            roles = getattr(view, "delete_roles", self.default_delete_roles)
            return _has_role(request.user, set(roles))
        roles = getattr(view, "write_roles", self.default_write_roles)
        return _has_role(request.user, set(roles))


class TicketPermission(BasePermission):
    """
    Role + object-level permissions for support tickets:
    - Any active authenticated role can list, view, and create tickets.
    - ADMIN and MANAGER can update, assign, change priority, or delete any ticket.
    - SUPPORT and DEVELOPER can update only tickets they created or are assigned to.
    - Only ADMIN and MANAGER can delete tickets.
    """

    def has_permission(self, request, view) -> bool:
        if not _has_role(request.user, ALL_ROLES):
            return False
        if request.method == "DELETE":
            return _has_role(request.user, {ROLE_ADMIN, ROLE_MANAGER})
        return True

    def has_object_permission(self, request, view, obj) -> bool:
        if request.method in SAFE_METHODS:
            return True
        if _has_role(request.user, {ROLE_ADMIN, ROLE_MANAGER}):
            return True
        if request.method == "DELETE":
            return False
        return obj.created_by_id == request.user.id or obj.assigned_to_id == request.user.id
