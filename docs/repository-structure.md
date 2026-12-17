# Repository Structure — CloudNotify

```text
cloudnotify/
├── backend/                  # Django + DRF + Channels + Celery API & worker
│   ├── apps/
│   │   ├── accounts/         # Admin/operator JWT users
│   │   ├── applications/     # Registered apps, SHA-256 API keys, throttling, suppressions
│   │   └── notifications/    # Events, Notifications, Celery SES tasks, WebSocket consumers
│   ├── common/               # Exception envelope & pagination
│   └── config/               # Settings, ASGI/WSGI, Celery, URLs, Health & Dashboard views
├── frontend/                 # Minimal React Bits Developer Console
├── nginx/                    # Edge Nginx reverse proxy (HTTP + /ws/ WebSocket upgrade)
├── terraform/                # Preserved AWS IaC & state (VPC, EC2, SG, IAM, S3)
├── ansible/                  # Server configuration, Vault secrets & deployment playbooks
├── scripts/                  # deploy.sh, rollback.sh, manage.sh, _deploy_common.sh
├── docs/                     # Architecture, AWS inventory, CI/CD & deployment reports
├── Jenkinsfile               # Declarative Jenkins CI/CD pipeline
├── docker-compose.yml        # Local full-stack Docker Compose
├── docker-compose.prod.yml   # Single-EC2 production Docker Compose
└── README.md                 # CloudNotify project documentation
```
