"""URL routes for WordPress CMS integration."""

from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    WordPressCategoryListView,
    WordPressPageListView,
    WordPressPostDetailUpdateView,
    WordPressPostListCreateView,
    WordPressSiteViewSet,
)

router = DefaultRouter()
router.register(r"sites", WordPressSiteViewSet, basename="wordpress-site")

urlpatterns = [
    path("", include(router.urls)),
    path(
        "sites/<uuid:site_id>/posts/",
        WordPressPostListCreateView.as_view(),
        name="wordpress-post-list",
    ),
    path(
        "sites/<uuid:site_id>/posts/<int:post_id>/",
        WordPressPostDetailUpdateView.as_view(),
        name="wordpress-post-detail",
    ),
    path(
        "sites/<uuid:site_id>/pages/",
        WordPressPageListView.as_view(),
        name="wordpress-page-list",
    ),
    path(
        "sites/<uuid:site_id>/categories/",
        WordPressCategoryListView.as_view(),
        name="wordpress-category-list",
    ),
]
