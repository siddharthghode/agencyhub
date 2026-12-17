# CloudNotify Backend

Django 5.2 LTS + Django REST Framework + Django Channels (Daphne ASGI) + Celery + Redis backend for **CloudNotify**, backed by PostgreSQL and Amazon SESv2.

---

## Requirements

- Python 3.12+
- PostgreSQL 16+
- Redis 7+ (for Celery broker, rate-limiting cache, and Channels Pub/Sub in production)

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

### 3. Configure Environment Variables

Copy `.env.example` to `.env` (never commit `.env`):

```bash
cp .env.example .env
```

Update `DJANGO_SECRET_KEY`, `POSTGRES_*`, and `AWS_SES_FROM_EMAIL` in `.env`.

### 4. Run Migrations & Start ASGI Server

```bash
python manage.py migrate
python manage.py createsuperuser
daphne -b 0.0.0.0 -p 8000 config.asgi:application
```

And in a separate terminal (with Redis running):

```bash
celery -A config worker --loglevel=INFO
```

---

## Testing & Linting

```bash
pytest --cov=apps --cov=common --cov=config --cov-report=term-missing
ruff check .
ruff format --check .
```

---

## API & WebSocket Endpoints

- **OpenAPI Schema:** `/api/schema/`
- **Swagger UI:** `/api/docs/`
- **ReDoc:** `/api/redoc/`
- `POST /api/applications/register/` — Register application and receive one-time API key
- `GET /api/applications/` & `GET /api/applications/<id>/` — Tenant-isolated application metadata
- `POST /api/events/` & `GET /api/events/` & `GET /api/events/<id>/` — Queue and inspect notification events
- `GET /api/notifications/` & `GET /api/notifications/<id>/` — Inspect email delivery records
- `GET / POST /api/unsubscribe/` & `GET / POST /api/suppressions/` — Suppression & opt-out management
- `GET /api/dashboard/` — Developer Console metrics and recent delivery logs
- `GET /api/health/` — PostgreSQL & Redis readiness probe
- `WS /ws/notifications/?token=<jwt>` or `?api_key=<key>` — Live `delivery.update` WebSocket stream
