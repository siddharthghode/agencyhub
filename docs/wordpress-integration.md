# WordPress CMS Integration Guide — AgencyHub

## 1. Architecture Overview

AgencyHub integrates with client WordPress sites via the **official WordPress REST API (`/wp-json/wp/v2/`)** using **WordPress Application Passwords** (HTTP Basic Auth over HTTPS).

All outbound HTTP calls run server-side from Django (`backend/apps/wordpress/`) so WordPress credentials are **never** exposed to the React frontend, browser storage, or API responses.

### Backend Service Structure

```text
backend/apps/wordpress/
├── models.py            # WordPressSite connection metadata + encrypted Application Password
├── permissions.py       # Role-based access (ADMIN/MANAGER full, DEVELOPER read-only, SUPPORT denied)
├── serializers.py       # Write-only Application Password handling & URL validation
├── views.py             # Site CRUD, verify, disconnect, posts, pages, categories
├── urls.py              # Mounted at /api/v1/wordpress/
└── services/
    ├── authentication.py  # Fernet symmetric encryption & Basic Auth header builder
    ├── client.py          # Timeout-enforced requests wrapper + typed error mapping
    ├── connection.py      # HTTPS/SSRF URL validation & /wp-json/ + /users/me verification
    └── posts.py           # Normalized posts, pages, and categories operations
```

---

## 2. Security & Encryption Design

1. **Encryption at Rest:** Application Passwords are encrypted using `cryptography.fernet.Fernet` before persisting to PostgreSQL.
2. **External Key Management:** Set `WORDPRESS_ENCRYPTION_KEY` in `backend/.env` (excluded from Git). Generate a key with:
   ```bash
   python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
   ```
   Production settings (`DEBUG=False`) refuse to boot without `WORDPRESS_ENCRYPTION_KEY`.
3. **SSRF & Transport Hardening:**
   - Production requires `https://` (`WORDPRESS_ALLOW_HTTP=False`).
   - Private, loopback, link-local, and cloud metadata IPs (`127.0.0.1`, `10.0.0.0/8`, `169.254.169.254`, `.local`, `.internal`) are blocked unless explicitly enabled for local dev (`DEBUG=True` + `WORDPRESS_ALLOW_LOCAL_URLS=True`).
   - Embedded URL credentials (`https://user:pass@...`) and redirects are rejected.
   - Explicit request timeouts (`WORDPRESS_REQUEST_TIMEOUT=10`) prevent worker thread exhaustion.
4. **RBAC Enforcement:**
   - `ADMIN` & `MANAGER`: Connect, verify, disconnect, list/create/edit/publish posts, view pages & categories.
   - `DEVELOPER`: Read-only access to connection status, posts, pages, and categories.
   - `SUPPORT`: Blocked (`403 Forbidden`) from all WordPress endpoints.

---

## 3. API Endpoints (`/api/v1/wordpress/`)

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET, POST` | `/api/v1/wordpress/sites/` | List connections (filter by `?website=<uuid>`) or connect a site |
| `GET, PATCH, DELETE` | `/api/v1/wordpress/sites/{id}/` | Retrieve, update, or delete a site connection |
| `POST` | `/api/v1/wordpress/sites/{id}/verify/` | Verify `/wp-json/` namespace and `/wp/v2/users/me` credentials |
| `POST` | `/api/v1/wordpress/sites/{id}/disconnect/` | Disconnect integration and remove encrypted credentials |
| `GET, POST` | `/api/v1/wordpress/sites/{id}/posts/` | List (paginated/filtered) or create WordPress posts |
| `GET, PATCH` | `/api/v1/wordpress/sites/{id}/posts/{post_id}/` | Retrieve, edit, or publish a WordPress post |
| `GET` | `/api/v1/wordpress/sites/{id}/pages/` | List WordPress pages |
| `GET` | `/api/v1/wordpress/sites/{id}/categories/` | List WordPress categories |

---

## 4. Creating a WordPress Application Password

1. Log in to your target WordPress admin dashboard (`/wp-admin/`).
2. Create or select a dedicated WordPress user (for example, `agencyhub-bot`) with the appropriate role (`Editor` or `Author`, rather than full Administrator unless required).
3. Navigate to **Users → Profile** and scroll to **Application Passwords**.
4. Enter an application name (e.g., `AgencyHub Integration`) and click **Add New Application Password**.
5. Copy the generated 24-character Application Password immediately (WordPress displays it once).

> **Note:** WordPress disables Application Passwords on plain HTTP sites unless running in a local WordPress development environment (`WP_ENVIRONMENT_TYPE=local`). For production/staging WordPress sites, valid HTTPS is required.

---

## 5. Connecting a Test WordPress Site to AgencyHub

1. In AgencyHub, create or open a **Website** record with `cms_type = WORDPRESS` (`/websites/:id`).
2. In the **WordPress CMS Integration** panel:
   - Enter the canonical WordPress **Site URL** (e.g., `https://cms.example.com`).
   - Enter the **WordPress Username** (e.g., `agencyhub-bot`).
   - Paste the **Application Password** and click **Connect WordPress**.
3. AgencyHub encrypts and stores the credential on the backend, clears the browser form field, and calls `/verify/` to confirm `wp/v2` availability and user authentication.
4. Once `CONNECTED`, manage drafts/published posts, inspect pages, and view categories directly from the website detail page.
