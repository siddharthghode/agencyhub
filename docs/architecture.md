# CloudNotify — System Architecture

## Overview

**CloudNotify** is a multi-tenant email notification delivery platform running on an existing AWS EC2 (`t3.small`) deployment in `ap-south-1`.

```mermaid
flowchart LR
    Ext["External Applications"] -->|"POST /api/events/ (X-API-Key)"| Nginx["Nginx Reverse Proxy (:80 -> :8080)"]
    Dev["Developer Browser"] -->|"HTTP & WS /ws/notifications/"| Nginx
    Nginx -->|"/api/*, /admin/*, /ws/*"| Backend["Django + DRF + Daphne ASGI (:8000)"]
    Nginx -->|"/*"| Frontend["React Bits Developer Console (:8080)"]
    Backend -->|"SQL"| DB[("PostgreSQL 16 (Internal)")]
    Backend -->|"Queue / Cache / PubSub"| Redis[("Redis 7 (Internal)")]
    Redis -->|"Consume Tasks"| Celery["Celery Worker"]
    Celery -->|"Pub/Sub Status"| Redis
    Celery -->|"Update Delivery Records"| DB
    Celery -->|"IAM Role (IMDSv2 hop=2)"| SES["Amazon SESv2 (ap-south-1)"]
    SES -->|"Email"| Inbox["Recipient Inbox"]
```

## Key Components
- **API & ASGI Layer (`backend`):** Django 5.2 + DRF + Django Channels (`daphne`) serving REST endpoints and WebSocket streams (`/ws/notifications/`).
- **Queue & Pub/Sub (`redis`, `celery-worker`):** Redis 7 handles Celery task queuing (`db 0/1`), API rate-limiting cache (`db 2`), and Channels WebSocket Pub/Sub (`db 3`).
- **Database (`db`):** PostgreSQL 16 on an internal-only Docker network with persistent volume storage.
- **Email Delivery (`services/ses.py`):** Amazon SESv2 via `boto3` using the EC2 IAM instance role (`agencyhub-dev-ec2-role` with `cloudnotify-dev-ses-send-policy`), exponential backoff retries, idempotency, and recipient suppression.
- **Developer Console (`frontend`):** Minimal React 19 + TypeScript + Tailwind CSS v4 + React Bits dashboard.
