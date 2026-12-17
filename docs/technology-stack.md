# Technology Stack — CloudNotify

| Layer | Technology | Purpose |
| --- | --- | --- |
| **Backend API & ASGI** | Python 3.12, Django 5.2, DRF 3.16, Daphne 4.1, Django Channels 4.2 | REST API, SHA-256 API key auth, OpenAPI/Swagger (`/api/docs/`), WebSockets (`/ws/notifications/`) |
| **Async Workers & Broker** | Celery 5.5, Redis 7, `channels-redis` | Asynchronous SES delivery, exponential retries, throttling cache, WebSocket Pub/Sub |
| **Database** | PostgreSQL 16 (`psycopg`) | Multi-tenant applications, events, delivery records, suppressions, admin users |
| **Email Provider** | Amazon SES (`boto3` `sesv2`) | Transactional email delivery via EC2 IAM instance profile |
| **Frontend** | React 19, Vite, TypeScript, Tailwind CSS v4, React Bits, TanStack Query | Minimal Developer Console with live WebSocket delivery updates |
| **Edge Proxy** | Nginx (`nginx-unprivileged:1.27-alpine`) | HTTP reverse proxy, static serving, WebSocket upgrade routing |
| **Containers** | Docker, Docker Compose | Isolated internal networks, non-root containers, healthchecks |
| **Infrastructure & CI/CD** | AWS (`ap-south-1`), Terraform, Ansible, Jenkins | Reused VPC/EC2/S3/IAM state, Vault-managed `.env`, automated CI/CD rollout |
