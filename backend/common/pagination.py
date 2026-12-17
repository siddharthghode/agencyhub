"""Reusable pagination classes for CloudNotify."""

from rest_framework.pagination import PageNumberPagination


class StandardResultsSetPagination(PageNumberPagination):
    """Standard page-number pagination with client-configurable page size."""

    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100
