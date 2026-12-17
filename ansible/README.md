# CloudNotify Ansible Automation

Idempotent server configuration and Dockerized deployment for the Terraform-provisioned Ubuntu 24.04 LTS EC2 instance (`i-0d6a65ca13c2f4e7f`).

---

## 1. Inventory & SSH Configuration

Target host in `inventory/dev/hosts.yml`:
- **Host IP:** `16.4.65.113` (Elastic IP `eipalloc-0cdbf51ce18635b12`)
- **SSH User:** `ubuntu`
- **Private Key:** Defaults to `~/Downloads/filevault/projects.pem` (override via `CLOUDNOTIFY_SSH_KEY=/path/to/key.pem`; never copy `.pem` files into Git)

```bash
cd ansible
ansible-inventory --list
ansible all -m ping
```

---

## 2. Secrets & Ansible Vault

Required variables in encrypted `inventory/dev/group_vars/vault.yml`:
- `vault_django_secret_key`
- `vault_postgres_password`
- `vault_aws_ses_from_email` (optional Vault override; defaults to `aws_ses_from_email` in `group_vars/all.yml`)

```bash
cp inventory/dev/group_vars/vault.yml.example inventory/dev/group_vars/vault.yml
ansible-vault encrypt inventory/dev/group_vars/vault.yml
```

---

## 3. Playbook Execution

```bash
cd ansible
ansible-playbook playbooks/site.yml
```

Or run individual modular playbooks:

```bash
ansible-playbook playbooks/configure_server.yml
ansible-playbook playbooks/install_docker.yml
ansible-playbook playbooks/deploy_cloudnotify.yml
ansible-playbook playbooks/verify_deployment.yml
```

`verify_deployment.yml` verifies all 6 containers (`db`, `redis`, `backend`, `celery-worker`, `frontend`, `nginx`), PostgreSQL, Redis, Nginx `/`, `/api/health/`, `/ws/notifications/` ASGI routing, and EC2 IAM STS identity.
