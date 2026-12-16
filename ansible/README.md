# AgencyHub Ansible Automation

Idempotent server configuration and Dockerized application deployment for the Terraform-provisioned Ubuntu 24.04 LTS EC2 instance, executed from a local Arch Linux controller.

---

## 1. Install Ansible on Arch Linux (Controller)

```bash
sudo pacman -Syu ansible
ansible --version
```

If any Galaxy collection is missing:

```bash
cd ansible
ansible-galaxy collection install -r requirements.yml
```

---

## 2. Inventory & SSH Configuration

Target host is configured in `inventory/dev/hosts.yml`:
- **Host IP:** `15.206.68.162` (update if EC2 is stopped/started without an Elastic IP)
- **SSH User:** `ubuntu`
- **Private Key:** Defaults to `~/Downloads/filevault/projects.pem` (override via `AGENCYHUB_SSH_KEY=/path/to/key.pem` or load into `ssh-agent`; never copy `.pem` files into the repository)

### Verify SSH & Inventory

```bash
cd ansible
ansible-inventory --list
ansible all -m ping
```

> **Note:** If `ansible all -m ping` times out, verify your current public IP (`curl -s https://checkip.amazonaws.com`) matches the `admin_ssh_cidr` rule in Terraform Security Group `sg-06676e92db33f2cea`.

---

## 3. Secrets & Ansible Vault Configuration

Never commit real secrets. Create and encrypt `inventory/dev/group_vars/vault.yml` (gitignored):

```bash
cp inventory/dev/group_vars/vault.yml.example inventory/dev/group_vars/vault.yml
# Generate strong values:
#   DJANGO_SECRET_KEY:        python -c "import secrets; print(secrets.token_urlsafe(50))"
#   POSTGRES_PASSWORD:        python -c "import secrets; print(secrets.token_urlsafe(24))"
#   WORDPRESS_ENCRYPTION_KEY: python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
ansible-vault encrypt inventory/dev/group_vars/vault.yml
```

Review non-sensitive settings in `inventory/dev/group_vars/all.yml` (`app_repo_url`, `app_repo_version`, `s3_backup_bucket`, `app_domain`).

---

## 4. Playbook Execution

Run the full site playbook (prompts for Vault password):

```bash
cd ansible
ansible-playbook playbooks/site.yml --ask-vault-pass
```

Or run individual modular playbooks:

```bash
ansible-playbook playbooks/configure_server.yml
ansible-playbook playbooks/install_docker.yml
ansible-playbook playbooks/deploy_agencyhub.yml --ask-vault-pass
ansible-playbook playbooks/verify_deployment.yml
```

### Idempotency Check
Running `ansible-playbook playbooks/site.yml --ask-vault-pass` a second time preserves `postgres_data`, `static_volume`, and `media_volume`, skips unchanged tasks, and triggers restarts only if `.env` or Nginx domain config changes.

---

## 5. Deployment Verification & Application Updates

### Create Initial Django Superuser (First Deploy)
```bash
ssh -i ~/Downloads/filevault/projects.pem ubuntu@15.206.68.162
sudo -iu agencyhub bash -c "cd /opt/agencyhub && docker compose -f docker-compose.prod.yml exec backend python manage.py createsuperuser"
```

### Update Application After New Git Push
```bash
cd ansible
ansible-playbook playbooks/deploy_agencyhub.yml --ask-vault-pass
ansible-playbook playbooks/verify_deployment.yml
```

### Troubleshooting
- **SSH Connection Timed Out:** Check your ISP public IP (`curl -s https://checkip.amazonaws.com`) and update `admin_ssh_cidr` in Terraform if it rotated.
- **Vault Error:** Ensure `inventory/dev/group_vars/vault.yml` exists, is encrypted with `ansible-vault`, and contains non-placeholder values for `vault_django_secret_key`, `vault_postgres_password`, and `vault_wordpress_encryption_key`.
- **Container Health Inspection:** On EC2 run `sudo -iu agencyhub bash -c "cd /opt/agencyhub && docker compose -f docker-compose.prod.yml logs --tail=100"`.
