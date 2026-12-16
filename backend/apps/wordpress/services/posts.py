"""WordPress content management service (posts, pages, categories)."""

from typing import Any

from .authentication import decrypt_application_password
from .client import WordPressRestClient


def _client_for_site(wp_site) -> WordPressRestClient:
    password = decrypt_application_password(wp_site.encrypted_application_password)
    return WordPressRestClient(
        site_url=wp_site.site_url,
        username=wp_site.username,
        application_password=password,
    )


def _normalize_rendered(field: Any) -> str:
    if isinstance(field, dict):
        return str(field.get("rendered") or field.get("raw") or "")
    return str(field or "")


def _normalize_post(item: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": item.get("id"),
        "title": _normalize_rendered(item.get("title")),
        "slug": item.get("slug", ""),
        "status": item.get("status", "draft"),
        "link": item.get("link", ""),
        "excerpt": _normalize_rendered(item.get("excerpt")),
        "content": _normalize_rendered(item.get("content")),
        "categories": item.get("categories", []),
        "author": item.get("author"),
        "date": item.get("date"),
        "modified": item.get("modified"),
    }


def list_posts(
    wp_site,
    *,
    page: int = 1,
    per_page: int = 10,
    search: str | None = None,
    status_filter: str | None = None,
    category: int | None = None,
) -> dict[str, Any]:
    """Fetch paginated WordPress posts."""
    client = _client_for_site(wp_site)
    params: dict[str, Any] = {
        "page": page,
        "per_page": per_page,
        "context": "edit",
    }
    if search:
        params["search"] = search
    if status_filter:
        params["status"] = status_filter
    else:
        params["status"] = "any"
    if category:
        params["categories"] = category

    payload, headers = client.request("GET", "/wp-json/wp/v2/posts", params=params)
    items = payload if isinstance(payload, list) else []
    total = int(headers.get("X-WP-Total") or len(items))
    total_pages = int(headers.get("X-WP-TotalPages") or 1)
    return {
        "count": total,
        "total_pages": total_pages,
        "page": page,
        "per_page": per_page,
        "results": [_normalize_post(item) for item in items],
    }


def get_post(wp_site, post_id: int) -> dict[str, Any]:
    """Fetch a single WordPress post."""
    client = _client_for_site(wp_site)
    payload, _ = client.request(
        "GET",
        f"/wp-json/wp/v2/posts/{post_id}",
        params={"context": "edit"},
    )
    return _normalize_post(payload)


def create_post(wp_site, data: dict[str, Any]) -> dict[str, Any]:
    """Create a WordPress post (draft or published, respecting WordPress user capabilities)."""
    client = _client_for_site(wp_site)
    body: dict[str, Any] = {
        "title": data["title"],
        "content": data.get("content", ""),
        "status": data.get("status", "draft"),
    }
    if data.get("excerpt"):
        body["excerpt"] = data["excerpt"]
    if data.get("categories") is not None:
        body["categories"] = data["categories"]

    payload, _ = client.request("POST", "/wp-json/wp/v2/posts", json_body=body)
    return _normalize_post(payload)


def update_post(wp_site, post_id: int, data: dict[str, Any]) -> dict[str, Any]:
    """Update or publish an existing WordPress post."""
    client = _client_for_site(wp_site)
    body: dict[str, Any] = {}
    for key in ("title", "content", "excerpt", "status", "categories"):
        if key in data:
            body[key] = data[key]

    payload, _ = client.request("POST", f"/wp-json/wp/v2/posts/{post_id}", json_body=body)
    return _normalize_post(payload)


def list_pages(wp_site, *, page: int = 1, per_page: int = 20) -> dict[str, Any]:
    """List WordPress pages."""
    client = _client_for_site(wp_site)
    payload, headers = client.request(
        "GET",
        "/wp-json/wp/v2/pages",
        params={"page": page, "per_page": per_page, "status": "any", "context": "edit"},
    )
    items = payload if isinstance(payload, list) else []
    total = int(headers.get("X-WP-Total") or len(items))
    return {
        "count": total,
        "results": [
            {
                "id": item.get("id"),
                "title": _normalize_rendered(item.get("title")),
                "slug": item.get("slug", ""),
                "status": item.get("status", "publish"),
                "link": item.get("link", ""),
                "modified": item.get("modified"),
            }
            for item in items
        ],
    }


def list_categories(wp_site) -> list[dict[str, Any]]:
    """List WordPress categories."""
    client = _client_for_site(wp_site)
    payload, _ = client.request(
        "GET",
        "/wp-json/wp/v2/categories",
        params={"per_page": 100},
    )
    items = payload if isinstance(payload, list) else []
    return [
        {
            "id": item.get("id"),
            "name": item.get("name", ""),
            "slug": item.get("slug", ""),
            "count": item.get("count", 0),
        }
        for item in items
    ]
