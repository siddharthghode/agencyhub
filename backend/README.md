# AgencyHub Backend

Django 5.2 LTS + Django REST Framework backend for **AgencyHub**, backed by PostgreSQL and authenticated via SimpleJWT.

---

## Requirements

- Python 3.12+
- PostgreSQL 15+

---

## Local Setup

### 1. Create and Activate Virtual Environment

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
```

### 2. Install Dependencies

```bash
pip install --upgrade pip
pip install -r requirements/development.txt
```

### 3. Configure PostgreSQL

Create a PostgreSQL role and database (grant `CREATEDB` so `pytest-django` can create a test database):

```sql
CREATE USER agencyhub_user WITH PASSWORD 'your-strong-db-password' CREATEDB;
CREATE DATABASE agencyhub OWNER agencyhub_user;
```

### 4. Configure Environment Variables

Copy `.env.example` to `.env` (never commit `.env`):

```bash
cp .env.example .env
```

Update `DJANGO_SECRET_KEY` and `POSTGRES_PASSWORD` in `.env`.

### 5. Run Migrations & Create Superuser

```bash
python manage.py migrate
python manage.py createsuperuser
```

### 6. Start Development Server

```bash
python manage.py runserver
```

---

## Testing & Linting

### Run Pytest Suite (with Coverage against PostgreSQL)

```bash
pytest --cov=apps --cov=common --cov=config --cov-report=term-missing
```

### Run Ruff Linting & Formatting Check

```bash
ruff check .
ruff format --check .
```

---

## API Documentation

When the server is running:
- **OpenAPI Schema (YAML/JSON):** `http://localhost:8000/api/schema/`
- **Swagger UI:** `http://localhost:8000/api/docs/`
- **ReDoc:** `http://localhost:8000/api/redoc/`

---

## Key Endpoint Groups (`/api/v1/`)

- `POST /api/v1/auth/login/` — Obtain JWT access & refresh tokens (`email`, `password`)
- `POST /api/v1/auth/refresh/` — Refresh JWT access token
- `POST /api/v1/auth/logout/` — Blacklist refresh token
- `GET, PATCH /api/v1/auth/me/` — Current user profile
- `POST /api/v1/auth/change-password/` — Update current user password
- `/api/v1/auth/users/` — Admin-only staff user management (`activate`, `deactivate`)
- `/api/v1/auth/staff/` — Active staff directory for `ADMIN` and `MANAGER` ticket assignment
- `/api/v1/clients/` — Client CRUD & `archive`
- `/api/v1/websites/` — Website CRUD, domain validation & SSL/domain expiry tracking
- `/api/v1/wordpress/sites/` — WordPress REST API connections (`verify`, `disconnect`, `posts`, `pages`, `categories`)
- `/api/v1/servers/` & `/api/v1/services/` — Infrastructure metadata
- `/api/v1/tickets/` — Support ticket lifecycle (`assign`, `update-status`, `update-priority`, `history`)
- `/api/v1/backups/` — Backup metadata management
- `GET /api/v1/dashboard/` — Aggregated dashboard KPIs & chart series
- `GET /api/v1/health/` — Liveness & PostgreSQL readiness probe

---

## WordPress Integration Security

WordPress Application Passwords are encrypted at rest with Fernet (`cryptography`).
Generate a key for `.env` (`WORDPRESS_ENCRYPTION_KEY`):

```bash
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
```

- `DEBUG=False` requires `WORDPRESS_ENCRYPTION_KEY` to be explicitly configured.
- Remote connections require `HTTPS` and validate against private/loopback/metadata IP ranges (SSRF protection).
- Credentials are never returned by API serializers or written to logs.
