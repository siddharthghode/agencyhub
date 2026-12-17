"""Authentication, profile, and user management views."""

from drf_spectacular.utils import OpenApiExample, extend_schema
from rest_framework import generics, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from common.permissions import IsAdminOrManager, IsAdminRole

from .models import User
from .serializers import (
    ChangePasswordSerializer,
    CloudNotifyTokenObtainPairSerializer,
    LogoutSerializer,
    UserAdminSerializer,
    UserProfileSerializer,
    UserSummarySerializer,
)


@extend_schema(
    tags=["Authentication"],
    summary="Login with email and password",
    description="Authenticates an active user and returns JWT access and refresh tokens.",
    examples=[
        OpenApiExample(
            "Login Request",
            value={"email": "admin@cloudnotify.local", "password": "StrongPassword123!"},
            request_only=True,
        )
    ],
)
class LoginView(TokenObtainPairView):
    permission_classes = (permissions.AllowAny,)
    serializer_class = CloudNotifyTokenObtainPairSerializer


@extend_schema(
    tags=["Authentication"],
    summary="Refresh JWT access token",
    description="Exchanges a valid refresh token for a new access (and rotated refresh) token.",
)
class RefreshTokenView(TokenRefreshView):
    permission_classes = (permissions.AllowAny,)


@extend_schema(
    tags=["Authentication"],
    summary="Logout and blacklist refresh token",
    request=LogoutSerializer,
    responses={200: {"type": "object", "properties": {"detail": {"type": "string"}}}},
)
class LogoutView(APIView):
    permission_classes = (permissions.IsAuthenticated,)

    def post(self, request) -> Response:
        serializer = LogoutSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({"detail": "Successfully logged out."}, status=status.HTTP_200_OK)


@extend_schema(
    tags=["Authentication"],
    summary="Retrieve or update current user profile",
)
class MeView(generics.RetrieveUpdateAPIView):
    permission_classes = (permissions.IsAuthenticated,)
    serializer_class = UserProfileSerializer
    http_method_names = ["get", "patch", "head", "options"]

    def get_object(self) -> User:
        return self.request.user


@extend_schema(
    tags=["Authentication"],
    summary="Change current user password",
    request=ChangePasswordSerializer,
    responses={200: {"type": "object", "properties": {"detail": {"type": "string"}}}},
)
class ChangePasswordView(APIView):
    permission_classes = (permissions.IsAuthenticated,)

    def post(self, request) -> Response:
        serializer = ChangePasswordSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({"detail": "Password updated successfully."}, status=status.HTTP_200_OK)


@extend_schema(tags=["User Management"])
class UserManagementViewSet(viewsets.ModelViewSet):
    """ADMIN-only management of CloudNotify staff accounts."""

    queryset = User.objects.all().order_by("-created_at")
    serializer_class = UserAdminSerializer
    permission_classes = (IsAdminRole,)
    filterset_fields = ("role", "is_active")
    search_fields = ("email", "first_name", "last_name")
    ordering_fields = ("created_at", "email", "role")

    @extend_schema(summary="Activate a user account", request=None)
    @action(detail=True, methods=["post"], url_path="activate")
    def activate(self, request, pk=None) -> Response:
        user = self.get_object()
        user.is_active = True
        user.save(update_fields=["is_active", "updated_at"])
        return Response(self.get_serializer(user).data, status=status.HTTP_200_OK)

    @extend_schema(summary="Deactivate a user account", request=None)
    @action(detail=True, methods=["post"], url_path="deactivate")
    def deactivate(self, request, pk=None) -> Response:
        user = self.get_object()
        if user.id == request.user.id:
            return Response(
                {"detail": "You cannot deactivate your own active admin account."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        user.is_active = False
        user.save(update_fields=["is_active", "updated_at"])
        return Response(self.get_serializer(user).data, status=status.HTTP_200_OK)


@extend_schema(
    tags=["User Management"],
    summary="List active staff users for ticket assignment",
    description=(
        "Restricted read-only list of active staff members accessible to ADMIN and MANAGER roles."
    ),
)
class StaffListView(generics.ListAPIView):
    """Restricted read-only active staff directory for ADMIN and MANAGER."""

    queryset = User.objects.filter(is_active=True).order_by("first_name", "last_name", "email")
    serializer_class = UserSummarySerializer
    permission_classes = (IsAdminOrManager,)
    filterset_fields = ("role",)
    search_fields = ("email", "first_name", "last_name")
    ordering_fields = ("first_name", "last_name", "email", "role")
