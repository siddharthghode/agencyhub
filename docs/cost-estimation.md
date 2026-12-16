# AWS Cost Estimation — AgencyHub (`ap-south-1` Mumbai)

> **Important:** Do **not** assume the deployment is free. AWS Free Tier (750 hrs/month of eligible `t3.micro` or `t3.small` in `ap-south-1` for accounts in their first 12 months, plus 30 GB EBS & 5 GB S3) only applies if your AWS account is still within its 12-month Free Tier window **and** total usage across **all** running instances in the account stays within 750 hrs/month. Because this account already runs 3 other EC2 instances continuously, any additional EC2 instance is billed at standard On-Demand rates unless existing instances are stopped.

---

## 1. Unit Rates Used (`ap-south-1` Mumbai Reference Pricing)

| Resource | Approximate On-Demand Rate (`ap-south-1`) | Notes |
| --- | --- | --- |
| **EC2 `t3.small`** (2 vCPU, 2 GiB RAM) | ~$0.0216 / hr (~$15.77 / 730-hr mo) | Marked `FreeTierEligible: True` in `ap-south-1` `DescribeInstanceTypes`, subject to 750 hr/mo shared account quota |
| **EC2 `t3.micro`** (2 vCPU, 1 GiB RAM) | ~$0.0108 / hr (~$7.88 / 730-hr mo) | Lower cost, tight RAM for full Docker stack |
| **Public IPv4 Address** | $0.005 / hr (~$3.65 / 730-hr mo) | Charged for all public IPv4 addresses while attached/running (and for EIPs even when stopped) |
| **EBS `gp3` Storage (20 GiB, encrypted)** | ~$0.0912 / GB-mo (~$1.82 / mo) | Billed continuously whether EC2 is running or stopped |
| **S3 Standard (`backups/`, ~5–10 GB)** | ~$0.025 / GB-mo (~$0.13–$0.25 / mo) | Plus negligible PUT/LIST request costs (~<$0.05/mo) |
| **Data Transfer Out (Internet)** | $0.00 for first 100 GB/mo (AWS free tier allowance), ~$0.109 / GB thereafter | Inbound traffic is $0.00 |
| **NAT Gateway / ALB / RDS** | **$0.00** (Excluded) | Deliberately omitted in Phase 6 |

---

## 2. Monthly Cost Scenarios (`t3.small`, 20 GB `gp3`, 5 GB S3)

| Scenario | EC2 Compute | Public IPv4 / EIP | EBS (20 GB `gp3`) | S3 (5 GB + Requests) | Est. Monthly Total |
| --- | --- | --- | --- | --- | --- |
| **A. Running 24/7 (No Elastic IP)** — *Recommended active dev* | $15.77 | $3.65 | $1.82 | ~$0.15 | **~$21.39 / mo** |
| **B. Running 4 hrs/day (~120 hrs/mo), Stopped Otherwise (No EIP)** | $2.59 | $0.60 | $1.82 | ~$0.15 | **~$5.16 / mo** |
| **C. Running 24/7 WITH Elastic IP** | $15.77 | $3.65 | $1.82 | ~$0.15 | **~$21.39 / mo** |
| **D. Stopped 100% of Month (No EIP)** | $0.00 | $0.00 | $1.82 | ~$0.15 | **~$1.97 / mo** |
| **E. Stopped 100% of Month WITH Elastic IP** | $0.00 | **$3.65** (idle EIP) | $1.82 | ~$0.15 | **~$5.62 / mo** |

### Key Takeaways
1. **Stopping EC2 when idle saves ~75–90%** of monthly compute + IPv4 costs when no Elastic IP is attached.
2. **Omitting an Elastic IP saves $3.65/mo** while stopped and avoids idle EIP charges.
3. **Current Account Spend Context:** With 3 other EC2 instances (`1 × t3.small`, `2 × t3.micro`) and 3 Elastic IPs already running, consider stopping unused instances before deploying AgencyHub continuously.
