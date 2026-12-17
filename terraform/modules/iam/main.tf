data "aws_iam_policy_document" "ec2_assume_role" {
  statement {
    sid     = "EC2AssumeRole"
    effect  = "Allow"
    actions = ["sts:AssumeRole"]

    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "ec2" {
  name               = "${var.name_prefix}-ec2-role"
  assume_role_policy = data.aws_iam_policy_document.ec2_assume_role.json
  description        = "Least-privilege IAM role for the AgencyHub EC2 host."

  tags = {
    Name = "${var.name_prefix}-ec2-role"
  }
}

data "aws_iam_policy_document" "s3_backup_access" {
  statement {
    sid       = "ListBackupPrefixes"
    effect    = "Allow"
    actions   = ["s3:ListBucket"]
    resources = [var.backup_bucket_arn]

    condition {
      test     = "StringLike"
      variable = "s3:prefix"
      values   = ["backups/*", "backups"]
    }
  }

  statement {
    sid    = "ReadWriteBackupObjects"
    effect = "Allow"
    actions = [
      "s3:PutObject",
      "s3:GetObject",
      "s3:AbortMultipartUpload",
      "s3:ListMultipartUploadParts",
    ]
    resources = ["${var.backup_bucket_arn}/backups/*"]
  }
}

resource "aws_iam_role_policy" "s3_backup_access" {
  name   = "${var.name_prefix}-s3-backup-policy"
  role   = aws_iam_role.ec2.id
  policy = data.aws_iam_policy_document.s3_backup_access.json
}

data "aws_iam_policy_document" "ses_send_access" {
  statement {
    sid       = "AllowCloudNotifySESSend"
    effect    = "Allow"
    actions   = ["ses:SendEmail", "ses:SendRawEmail"]
    resources = ["*"]

    condition {
      test     = "StringEquals"
      variable = "aws:RequestedRegion"
      values   = ["ap-south-1"]
    }
  }
}

resource "aws_iam_role_policy" "ses_send_access" {
  name   = "cloudnotify-dev-ses-send-policy"
  role   = aws_iam_role.ec2.id
  policy = data.aws_iam_policy_document.ses_send_access.json
}

resource "aws_iam_instance_profile" "ec2" {
  name = "${var.name_prefix}-ec2-profile"
  role = aws_iam_role.ec2.name
}
