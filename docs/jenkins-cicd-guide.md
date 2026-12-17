# AgencyHub — Jenkins CI/CD Pipeline & Deployment Guide (Phase 8)

Comprehensive guide for the containerized Jenkins CI/CD pipeline (`Jenkinsfile`), credential configuration, EC2 deployment, rollback strategy, GitHub integration, and troubleshooting.

---

## 1. Pipeline Architecture

```mermaid
flowchart LR
    Push["GitHub Push (main / test branch)"] -->|"PollSCM H/5 or Webhook"| Checkout["1. Checkout"]
    Checkout --> BeDeps["2. Backend Deps (python:3.12-slim)"]
    BeDeps --> BeLint["3. Backend Lint (ruff check + format)"]
    BeLint --> BeTest["4. Backend Tests (pytest + ephemeral postgres:16-alpine)"]
    BeTest --> FeDeps["5. Frontend Deps (node:22-alpine npm ci)"]
    FeDeps --> FeLint["6. Frontend Lint (eslint)"]
    FeLint --> FeTest["7. Frontend Tests (vitest)"]
    FeTest --> FeBuild["8. Frontend Prod Build (tsc -b && vite build)"]
    FeBuild --> ImgBuild["9. Docker Image Build (tag: short Git SHA)"]
    ImgBuild --> Gate{"10. Deployment Approval Gate"}
    Gate -->|"Approved"| Deploy["11. Deploy to EC2 (SSH as agencyhub)"]
    Deploy --> Health["12. Post-Deploy Health Check"]
```

### Key Architectural Guarantees
- **CI/CD Separation:** Stages 1–9 run inside isolated, ephemeral Docker containers (`python:3.12-slim`, `postgres:16-alpine`, `node:22-alpine`). Any lint, test, build, or image error aborts the pipeline before Stage 10 (`Deployment Approval`) is reached.
- **No Production Data Contamination:** Backend tests run against a per-build `postgres:16-alpine` container (`agencyhub_test`) on an isolated Docker bridge network with an ephemeral random password generated at runtime (`set +x`, never printed in logs).
- **Deterministic Image Tagging & Registry Evaluation:**
  - `docker-compose.prod.yml` parameterizes `backend`, `frontend`, and `nginx` images via `${IMAGE_TAG:-latest}` (using `git rev-parse --short=7 HEAD`).
  - **Container Registry Evaluation (GHCR):** GitHub Container Registry (`ghcr.io`) is evaluated as the preferred registry if scaling to multiple EC2 hosts or stateless CI runners. Because the current deployment runs on a single `x86_64` EC2 instance (`t3.small`) without external registry credentials required, the default path builds/tags deterministic `<short-sha>` images directly on EC2 from the checked-out commit with Docker layer caching. Optional GHCR push/pull is supported via `PUSH_TO_GHCR=true` once `agencyhub-ghcr-creds` (`write:packages`) is configured.

---

## 2. Jenkins Setup Guide (Local Docker Controller)

Jenkins runs locally in Docker (`infrawatch-jenkins`, image `infrawatch-jenkins:lts`, Jenkins `2.580.3`) on `http://localhost:8081/` with `/var/run/docker.sock` mounted and volume `jenkins_jenkins_home` at `/var/jenkins_home`.

- **Existing Jobs Preserved:** `infrawatch-pipeline` and its `infrawatch-*` credentials remain untouched.
- **Required Plugins (verified installed):** `git`, `github`, `credentials-binding`, `ssh-credentials`, `pipeline-model-definition`, `pipeline-input-step`, `build-timeout`, `timestamper`, `ws-cleanup`.
- **Workspace Sharing Pattern:** Because Jenkins runs inside Docker, `Jenkinsfile` detects `/.dockerenv` and passes `--volumes-from <jenkins-container-id>` to sibling CI containers (`python:3.12-slim`, `node:22-alpine`) so `${WORKSPACE}` resolves identically without host path translation errors.

### Create the Pipeline Job (`agencyhub-pipeline`)
1. Open `http://localhost:8081/` → **New Item** → Name: `agencyhub-pipeline` → **Pipeline** → **OK**.
2. Under **Triggers**, enable **Poll SCM** with schedule `H/5 * * * *` (matching `Jenkinsfile`).
3. Under **Pipeline**:
   - **Definition:** `Pipeline script from SCM`
   - **SCM:** `Git`
   - **Repository URL:** `https://github.com/siddharthghode/agencyhub.git`
   - **Branch Specifier:** `*/main` (or `*/<branch>` when testing feature branches)
   - **Script Path:** `Jenkinsfile`
4. Click **Save**.

---

## 3. Jenkins Credentials Guide

Never store SSH keys, passwords, or webhook secrets in Git. Configure dedicated least-privilege credentials in **Manage Jenkins → Credentials → System → Global credentials**:

| Credential ID | Kind | Value / Purpose |
| --- | --- | --- |
| `agencyhub-ec2-ssh` | **SSH Username with private key** | Username: `agencyhub` (non-root user in `docker` group; no `sudo`). Private key: dedicated `ed25519` deploy key generated for Jenkins only (public key installed in `/home/agencyhub/.ssh/authorized_keys` on EC2). |
| `agencyhub-ec2-host` | **Secret text** | EC2 public IPv4 (`15.206.68.162`). |
| `agencyhub-ghcr-creds` *(optional)* | **Username with password** | Only required if enabling `PUSH_TO_GHCR=true`; GitHub username + PAT scoped to `write:packages`. |

### Provisioning the Dedicated Non-Root EC2 Deploy Key
```bash
# On local controller (outside the repo, e.g. ~/.ssh/)
ssh-keygen -t ed25519 -C "jenkins-agencyhub-deploy" -f ~/.ssh/agencyhub_jenkins_ed25519 -N ""

# Install ONLY the public key onto EC2 for the non-root 'agencyhub' user
PUB_KEY=$(cat ~/.ssh/agencyhub_jenkins_ed25519.pub)
ssh -i ~/Downloads/filevault/projects.pem ubuntu@15.206.68.162 "
  sudo mkdir -p /home/agencyhub/.ssh &&
  echo '${PUB_KEY}' | sudo tee -a /home/agencyhub/.ssh/authorized_keys >/dev/null &&
  sudo chown -R agencyhub:agencyhub /home/agencyhub/.ssh &&
  sudo chmod 700 /home/agencyhub/.ssh &&
  sudo chmod 600 /home/agencyhub/.ssh/authorized_keys
"
```
Upload the contents of `~/.ssh/agencyhub_jenkins_ed25519` into Jenkins credential `agencyhub-ec2-ssh`.

---

## 4. Deployment Workflow (`scripts/deploy.sh`)

When Stage 10 (`Deployment Approval`) is approved by an authorized submitter (`DEPLOY_APPROVERS`), Stage 11 connects over SSH as `agencyhub@${EC2_HOST}` and runs `scripts/deploy.sh "${GIT_COMMIT}"`:

1. Navigates to `/opt/agencyhub` and verifies `.env` exists (never modified or printed).
2. Runs `git fetch --prune origin` and `git checkout --detach "${GIT_COMMIT}"`.
3. Computes `IMAGE_TAG=$(git rev-parse --short=7 HEAD)`.
4. Validates `docker-compose.prod.yml` (`docker compose -f docker-compose.prod.yml config --quiet`).
5. Builds/tags `agencyhub-backend:${IMAGE_TAG}`, `agencyhub-frontend:${IMAGE_TAG}`, and `agencyhub-nginx:${IMAGE_TAG}` with Docker layer caching (or pulls from GHCR when `USE_GHCR=true`).
6. Updates `IMAGE_TAG=${IMAGE_TAG}` in `/opt/agencyhub/.env` safely without altering or logging secrets.
7. Ensures `db` is running without recreating or removing `postgres_data`.
8. Runs `docker compose -f docker-compose.prod.yml run --rm --no-deps -e DJANGO_COLLECTSTATIC=false backend python manage.py migrate --noinput`.
9. Recreates only `backend`, `frontend`, and `nginx` (`up -d --no-deps --no-build backend frontend nginx`) and runs `collectstatic --noinput`.
10. Verifies container health (`db`, `backend`, `frontend`, `nginx`), `/nginx-health`, `/api/v1/health/`, and `/`.
11. Appends the release entry to `/opt/agencyhub/.deploy_history` and retains the last 3 release image sets.

### Disabling or Adjusting the Approval Gate Later
Stage 10 enforces manual approval via `input(..., submitter: "${env.DEPLOY_APPROVERS}")`. To auto-deploy `main` without manual approval later, either:
- Wrap Stage 10 in `when { not { branch 'main' } }`, or remove Stage 10 after establishing branch protection + required PR reviews on GitHub.

---

## 5. Rollback Guide (`scripts/rollback.sh`)

Every successful deployment records `<timestamp> <full_sha> <short_sha> deploy` in `/opt/agencyhub/.deploy_history` and retains the previous 3 tagged image sets on EC2 (`agencyhub-{backend,frontend,nginx}:<short_sha>`).

### Roll Back to the Immediately Preceding Release
```bash
ssh -i ~/.ssh/agencyhub_jenkins_ed25519 agencyhub@15.206.68.162 \
  "cd /opt/agencyhub && bash scripts/rollback.sh"
```

### Roll Back to a Specific Known-Good Commit SHA
```bash
# Inspect retained releases
ssh -i ~/.ssh/agencyhub_jenkins_ed25519 agencyhub@15.206.68.162 \
  "cat /opt/agencyhub/.deploy_history && docker images 'agencyhub-*'"

# Roll back using retained images (no rebuild, no volume removal)
ssh -i ~/.ssh/agencyhub_jenkins_ed25519 agencyhub@15.206.68.162 \
  "cd /opt/agencyhub && bash scripts/rollback.sh <short_or_full_sha>"
```

### Database Migration Policy During Rollback
- `scripts/rollback.sh` **never** runs `migrate <app> zero` or automated schema downgrades to avoid data loss.
- Only roll back schema changes manually (`python manage.py migrate <app> <migration>`) if you have verified the migration reversal is non-destructive and backward compatible.

---

## 6. GitHub Integration (Polling vs. Webhook)

- **Default Safe Mode (Local Laptop Controller — Active):** Jenkins runs at `http://localhost:8081/` behind residential/ISP NAT and is **not** exposed to the public internet. `Jenkinsfile` configures `pollSCM('H/5 * * * *')` so Jenkins polls `github.com/siddharthghode/agencyhub.git` every ~5 minutes over outbound HTTPS without opening inbound router/firewall ports.
- **Optional Webhook Mode (Only Behind Authenticated TLS Reverse Proxy):**
  1. Expose Jenkins **only** through a TLS reverse proxy (Nginx/Caddy/Cloudflare Tunnel) with Jenkins CSRF protection and authentication enabled (`useSecurity=true`).
  2. In GitHub (`Settings → Webhooks → Add webhook`):
     - **Payload URL:** `https://<jenkins-domain>/github-webhook/`
     - **Content type:** `application/json`
     - **Secret:** Store a strong random webhook secret in GitHub and in Jenkins **Manage Jenkins → System → GitHub → Advanced → Shared secret** (never commit the secret to Git).
     - **Events:** Just the `push` event.
  3. Add `githubPush()` alongside `pollSCM('H/5 * * * *')` in `Jenkinsfile`.

---

## 7. Troubleshooting Guide

| Symptom | Cause | Resolution |
| --- | --- | --- |
| `Could not resolve host: github.com` inside `infrawatch-jenkins` | Container started at boot before host network/DNS was active (stale `ExtServers: [host(127.0.0.1)]`) | Run `docker restart infrawatch-jenkins` to refresh container DNS from host `/etc/resolv.conf`. |
| `Permission denied (publickey)` in Stage 11 | EC2 Security Group `sg-06676e92db33f2cea` does not allow your current ISP IP on port `22`, or key mismatch | Check `curl -s https://checkip.amazonaws.com`, update `admin_ssh_cidr` in Terraform if rotated, and verify `/home/agencyhub/.ssh/authorized_keys` matches `agencyhub-ec2-ssh`. |
| Backend CI fails on `ruff format --check .` | Unformatted Python code pushed | Run `cd backend && .venv/bin/ruff format .` locally, commit, and push. |
| Stage 4 fails connecting to PostgreSQL | `postgres:16-alpine` container failed startup or network conflict | Inspect `post { always }` cleanup; verify no stale `agencyhub-ci-*` containers remain on host Docker. |
| Stage 10 hangs | Waiting for operator approval | Open `http://localhost:8081/job/agencyhub-pipeline/`, log in as `siddharthghode`, and approve or abort (30-minute timeout). |
| Rollback reports `Retained image ... not found` | Target SHA is older than `RETAIN_RELEASES=3` | Run `bash scripts/deploy.sh <target_sha>` to check out and rebuild that commit instead of `rollback.sh`. |
