"""Views for WordPress site connections, verification, and REST content management."""

from drf_spectacular.utils import extend_schema
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import WordPressSite
from .permissions import WordPressIntegrationPermission
from .serializers import (
    WordPressCategoryListSerializer,
    WordPressPageListSerializer,
    WordPressPostListSerializer,
    WordPressPostSerializer,
    WordPressPostWriteSerializer,
    WordPressSiteSerializer,
)
from .services.client import WordPressAPIError
from .services.connection import verify_and_update_site
from .services.posts import (
    create_post,
    get_post,
    list_categories,
    list_pages,
    list_posts,
    update_post,
)


def _wp_error_response(exc: WordPressAPIError) -> Response:
    return Response(
        {
            "error": {
                "code": exc.code,
                "message": str(exc),
                "details": {},
            }
        },
        status=exc.status_code,
    )


@extend_schema(tags=["WordPress Integration"])
class WordPressSiteViewSet(viewsets.ModelViewSet):
    """Manage WordPress site connections, connectivity verification, and disconnect actions."""

    queryset = WordPressSite.objects.select_related("website").order_by("-created_at")
    serializer_class = WordPressSiteSerializer
    permission_classes = (WordPressIntegrationPermission,)
    filterset_fields = ("website", "connection_status")
    search_fields = ("website__domain", "website__name", "site_url", "site_title")
    ordering_fields = ("created_at", "last_verified_at", "connection_status")

    @extend_schema(summary="Verify connectivity and Application Password", request=None)
    @action(detail=True, methods=["post"], url_path="verify")
    def verify(self, request, pk=None) -> Response:
        wp_site = self.get_object()
        try:
            result = verify_and_update_site(wp_site)
        except WordPressAPIError as exc:
            return _wp_error_response(exc)

        data = self.get_serializer(wp_site).data
        data["authenticated_user"] = result.authenticated_user
        return Response(data, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Disconnect WordPress integration and delete stored credentials", request=None
    )
    @action(detail=True, methods=["post"], url_path="disconnect")
    def disconnect(self, request, pk=None) -> Response:
        wp_site = self.get_object()
        wp_site.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class BaseWordPressContentView(APIView):
    """Base APIView resolving WordPressSite and enforcing RBAC."""

    permission_classes = (WordPressIntegrationPermission,)

    def get_wp_site(self, site_id) -> WordPressSite:
        return WordPressSite.objects.select_related("website").get(pk=site_id)


@extend_schema(tags=["WordPress Content"])
class WordPressPostListCreateView(BaseWordPressContentView):
    """List or create WordPress posts for a connected site."""

    @extend_schema(summary="List WordPress posts", responses={200: WordPressPostListSerializer})
    def get(self, request, site_id) -> Response:
        try:
            wp_site = self.get_wp_site(site_id)
        except WordPressSite.DoesNotExist:
            return Response(
                {"detail": "WordPress site not found."}, status=status.HTTP_404_NOT_FOUND
            )

        page = max(1, int(request.query_params.get("page", "1") or "1"))
        per_page = min(50, max(1, int(request.query_params.get("per_page", "10") or "10")))
        search = request.query_params.get("search") or None
        status_filter = request.query_params.get("status") or None
        raw_cat = request.query_params.get("category")
        category = int(raw_cat) if raw_cat and raw_cat.isdigit() else None

        try:
            data = list_posts(
                wp_site,
                page=page,
                per_page=per_page,
                search=search,
                status_filter=status_filter,
                category=category,
            )
            return Response(data, status=status.HTTP_200_OK)
        except WordPressAPIError as exc:
            return _wp_error_response(exc)

    @extend_schema(
        summary="Create a WordPress post",
        request=WordPressPostWriteSerializer,
        responses={201: WordPressPostSerializer},
    )
    def post(self, request, site_id) -> Response:
        try:
            wp_site = self.get_wp_site(site_id)
        except WordPressSite.DoesNotExist:
            return Response(
                {"detail": "WordPress site not found."}, status=status.HTTP_404_NOT_FOUND
            )

        serializer = WordPressPostWriteSerializer(
            data=request.data,
            context={"is_create": True},
        )
        serializer.is_valid(raise_exception=True)
        try:
            post = create_post(wp_site, serializer.validated_data)
            return Response(post, status=status.HTTP_201_CREATED)
        except WordPressAPIError as exc:
            return _wp_error_response(exc)


@extend_schema(tags=["WordPress Content"])
class WordPressPostDetailUpdateView(BaseWordPressContentView):
    """Retrieve or update/publish a single WordPress post."""

    @extend_schema(
        operation_id="v1_wordpress_sites_posts_detail",
        summary="Retrieve a WordPress post",
        responses={200: WordPressPostSerializer},
    )
    def get(self, request, site_id, post_id: int) -> Response:
        try:
            wp_site = self.get_wp_site(site_id)
        except WordPressSite.DoesNotExist:
            return Response(
                {"detail": "WordPress site not found."}, status=status.HTTP_404_NOT_FOUND
            )

        try:
            post = get_post(wp_site, post_id)
            return Response(post, status=status.HTTP_200_OK)
        except WordPressAPIError as exc:
            return _wp_error_response(exc)

    @extend_schema(
        summary="Update or publish a WordPress post",
        request=WordPressPostWriteSerializer,
        responses={200: WordPressPostSerializer},
    )
    def patch(self, request, site_id, post_id: int) -> Response:
        try:
            wp_site = self.get_wp_site(site_id)
        except WordPressSite.DoesNotExist:
            return Response(
                {"detail": "WordPress site not found."}, status=status.HTTP_404_NOT_FOUND
            )

        serializer = WordPressPostWriteSerializer(
            data=request.data,
            partial=True,
            context={"is_create": False},
        )
        serializer.is_valid(raise_exception=True)
        try:
            post = update_post(wp_site, post_id, serializer.validated_data)
            return Response(post, status=status.HTTP_200_OK)
        except WordPressAPIError as exc:
            return _wp_error_response(exc)


@extend_schema(tags=["WordPress Content"])
class WordPressPageListView(BaseWordPressContentView):
    """List WordPress pages for a connected site."""

    @extend_schema(summary="List WordPress pages", responses={200: WordPressPageListSerializer})
    def get(self, request, site_id) -> Response:
        try:
            wp_site = self.get_wp_site(site_id)
        except WordPressSite.DoesNotExist:
            return Response(
                {"detail": "WordPress site not found."}, status=status.HTTP_404_NOT_FOUND
            )

        page = max(1, int(request.query_params.get("page", "1") or "1"))
        per_page = min(50, max(1, int(request.query_params.get("per_page", "20") or "20")))
        try:
            data = list_pages(wp_site, page=page, per_page=per_page)
            return Response(data, status=status.HTTP_200_OK)
        except WordPressAPIError as exc:
            return _wp_error_response(exc)


@extend_schema(tags=["WordPress Content"])
class WordPressCategoryListView(BaseWordPressContentView):
    """List WordPress categories for a connected site."""

    @extend_schema(
        summary="List WordPress categories",
        responses={200: WordPressCategoryListSerializer},
    )
    def get(self, request, site_id) -> Response:
        try:
            wp_site = self.get_wp_site(site_id)
        except WordPressSite.DoesNotExist:
            return Response(
                {"detail": "WordPress site not found."}, status=status.HTTP_404_NOT_FOUND
            )

        try:
            categories = list_categories(wp_site)
            return Response({"results": categories}, status=status.HTTP_200_OK)
        except WordPressAPIError as exc:
            return _wp_error_response(exc)
