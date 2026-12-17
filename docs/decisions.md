# Architecture Decision Records (ADRs) — CloudNotify

## ADR-001: Preserve Existing AWS Infrastructure & Terraform State
- **Decision:** Reuse existing `ap-south-1` VPC (`vpc-0063ca50ea4c31b42`), EC2 (`i-0d6a65ca13c2f4e7f`), S3 bucket, and IAM role (`agencyhub-dev-ec2-role`), adding only `cloudnotify-dev-ses-send-policy` and setting `HttpPutResponseHopLimit = 2` for Dockerized SES access.
- **Reason:** Avoids destroying stateful AWS resources or incurring duplicate costs.

## ADR-002: SHA-256 Hashed Application API Keys + Tenant Isolation
- **Decision:** Store only `api_key_prefix` and `SHA-256(api_key)` in PostgreSQL; reveal the raw `cn_live_...` key once at registration.
- **Reason:** Fast O(1) verification per API request without storing plaintext secrets.

## ADR-003: Daphne ASGI + Redis Pub/Sub for HTTP & WebSockets
- **Decision:** Run `daphne` ASGI as the single `backend` process with `channels-redis` instead of adding a separate WebSocket microservice.
- **Reason:** Keeps memory usage lean on the `t3.small` (2 GB RAM) host while supporting real-time `/ws/notifications/` updates from Celery workers.
