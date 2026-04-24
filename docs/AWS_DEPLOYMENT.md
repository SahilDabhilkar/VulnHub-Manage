# AWS Deployment Guide

Complete guide to deploy VulnHub Manage on AWS infrastructure.

---

## AWS Services Used

| Service | Purpose | Estimated Cost (Monthly) |
|---------|---------|-------------------------|
| RDS PostgreSQL (db.t3.medium) | Primary database | ~$50-70 |
| EC2 (t3.medium) or ECS Fargate | Backend API | ~$30-60 |
| S3 | Report storage, frontend hosting | ~$5-10 |
| CloudFront | CDN for frontend | ~$10-20 |
| SES | Email notifications | ~$1-5 |
| EventBridge | Cron jobs | ~$1 |
| Secrets Manager | Credentials storage | ~$5 |
| Route 53 | DNS management | ~$1 |
| ACM | SSL certificates | Free |

**Total estimated: ~$100-170/month** for a small-medium team.

---

## Step 1: Set Up VPC and Networking

```bash
# Create VPC with public and private subnets
aws ec2 create-vpc --cidr-block 10.0.0.0/16 --tag-specifications 'ResourceType=vpc,Tags=[{Key=Name,Value=vulnhub-vpc}]'

# Create subnets
# Public subnet (for EC2/ALB)
aws ec2 create-subnet --vpc-id <vpc-id> --cidr-block 10.0.1.0/24 --availability-zone ap-south-1a
# Private subnet (for RDS)
aws ec2 create-subnet --vpc-id <vpc-id> --cidr-block 10.0.2.0/24 --availability-zone ap-south-1a
aws ec2 create-subnet --vpc-id <vpc-id> --cidr-block 10.0.3.0/24 --availability-zone ap-south-1b
```

Or use the AWS Console → VPC → Create VPC with "VPC and more" option (creates subnets, IGW, route tables automatically).

---

## Step 2: Set Up RDS PostgreSQL

### Via AWS Console:
1. Go to **RDS → Create Database**
2. Choose **PostgreSQL** (version 15+)
3. Template: **Production** (or Free Tier for testing)
4. Settings:
   - DB instance identifier: `vulnhub-manage-db`
   - Master username: `vulnhub_admin`
   - Master password: (generate a strong one)
5. Instance: `db.t3.medium` (production) or `db.t3.micro` (dev)
6. Storage: 20 GB gp3, enable auto-scaling
7. Connectivity:
   - VPC: your VPC
   - Subnet group: private subnets
   - Public access: **No**
   - Security group: create new (allow port 5432 from EC2 security group only)
8. Database name: `vulnhub_manage`
9. Enable automated backups (7 days retention)
10. Enable encryption at rest

### Via CLI:
```bash
aws rds create-db-instance \
  --db-instance-identifier vulnhub-manage-db \
  --db-instance-class db.t3.medium \
  --engine postgres \
  --engine-version 15.4 \
  --master-username vulnhub_admin \
  --master-user-password YOUR_STRONG_PASSWORD \
  --allocated-storage 20 \
  --storage-type gp3 \
  --db-name vulnhub_manage \
  --vpc-security-group-ids sg-xxxxx \
  --db-subnet-group-name vulnhub-db-subnet-group \
  --backup-retention-period 7 \
  --storage-encrypted \
  --no-publicly-accessible
```

### Get Connection String:
After creation, your DATABASE_URL will be:
```
postgresql://vulnhub_admin:YOUR_PASSWORD@vulnhub-manage-db.xxxxxx.ap-south-1.rds.amazonaws.com:5432/vulnhub_manage?schema=public
```

---

## Step 3: Set Up S3 Bucket

```bash
# Create bucket for reports
aws s3 mb s3://vulnhub-manage-reports --region ap-south-1

# Enable versioning
aws s3api put-bucket-versioning \
  --bucket vulnhub-manage-reports \
  --versioning-configuration Status=Enabled

# Block public access
aws s3api put-public-access-block \
  --bucket vulnhub-manage-reports \
  --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

# Enable server-side encryption
aws s3api put-bucket-encryption \
  --bucket vulnhub-manage-reports \
  --server-side-encryption-configuration '{
    "Rules": [{"ApplyServerSideEncryptionByDefault": {"SSEAlgorithm": "AES256"}}]
  }'
```

### Create S3 bucket for frontend hosting:
```bash
aws s3 mb s3://vulnhub-manage-frontend --region ap-south-1

aws s3 website s3://vulnhub-manage-frontend \
  --index-document index.html \
  --error-document index.html
```

---

## Step 4: Set Up SES (Email)

```bash
# Verify your domain
aws ses verify-domain-identity --domain yourcompany.com --region ap-south-1

# Verify sender email (for sandbox mode)
aws ses verify-email-identity --email-address security@yourcompany.com

# Request production access (removes sandbox limits)
# Go to AWS Console → SES → Account dashboard → Request production access
```

Add the DNS records SES provides to your domain's DNS (Route 53 or your DNS provider).

---

## Step 5: Store Secrets in AWS Secrets Manager

```bash
aws secretsmanager create-secret \
  --name vulnhub-manage/production \
  --secret-string '{
    "DATABASE_URL": "postgresql://vulnhub_admin:PASSWORD@your-rds-endpoint:5432/vulnhub_manage",
    "JWT_SECRET": "your-strong-random-secret-here",
    "GOOGLE_CLIENT_ID": "your-google-client-id",
    "DEVREV_PAT": "your-devrev-pat",
    "DEVREV_ORG_ID": "your-devrev-org-id"
  }'
```

---

## Step 6: Deploy Backend (Option A — EC2)

### Launch EC2 Instance:
1. AMI: Amazon Linux 2023
2. Instance type: `t3.medium`
3. VPC: your VPC, public subnet
4. Security group: allow ports 22 (SSH), 443 (HTTPS), 4000 (API)
5. Key pair: create or use existing
6. IAM role: attach role with S3, SES, Secrets Manager access

### SSH and Set Up:
```bash
ssh -i your-key.pem ec2-user@<ec2-public-ip>

# Install Node.js
curl -fsSL https://rpm.nodesource.com/setup_20.x | sudo bash -
sudo yum install -y nodejs git

# Clone your repo
git clone <your-repo-url> /home/ec2-user/vulnhub-manage
cd /home/ec2-user/vulnhub-manage

# Install dependencies
npm install

# Set up environment (pull from Secrets Manager or create .env)
cat > .env << 'EOF'
PORT=4000
NODE_ENV=production
DATABASE_URL=postgresql://vulnhub_admin:PASSWORD@your-rds-endpoint:5432/vulnhub_manage
JWT_SECRET=your-jwt-secret
GOOGLE_CLIENT_ID=your-google-client-id
ALLOWED_DOMAINS=yourcompany.com
DEVREV_API_BASE=https://api.devrev.ai
DEVREV_PAT=your-devrev-pat
AWS_REGION=ap-south-1
AWS_S3_BUCKET=vulnhub-manage-reports
AWS_SES_FROM_EMAIL=security@yourcompany.com
CLIENT_URL=https://vulnhub.yourcompany.com
EOF

# Run Prisma migration
npx prisma migrate deploy --schema=server/prisma/schema.prisma

# Seed database (first time only)
node server/prisma/seed.js

# Install PM2 for process management
sudo npm install -g pm2

# Start the server
pm2 start server/index.js --name vulnhub-api
pm2 save
pm2 startup
```

### Set Up Nginx as Reverse Proxy:
```bash
sudo yum install -y nginx

sudo cat > /etc/nginx/conf.d/vulnhub.conf << 'EOF'
server {
    listen 80;
    server_name api.vulnhub.yourcompany.com;

    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
EOF

sudo systemctl start nginx
sudo systemctl enable nginx
```

### Set Up SSL with Certbot:
```bash
sudo yum install -y certbot python3-certbot-nginx
sudo certbot --nginx -d api.vulnhub.yourcompany.com
```

---

## Step 6: Deploy Backend (Option B — ECS Fargate)

### Create Dockerfile:
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY server/ ./server/
EXPOSE 4000
CMD ["node", "server/index.js"]
```

### Push to ECR:
```bash
# Create ECR repository
aws ecr create-repository --repository-name vulnhub-manage-api

# Build and push
aws ecr get-login-password --region ap-south-1 | docker login --username AWS --password-stdin <account-id>.dkr.ecr.ap-south-1.amazonaws.com

docker build -t vulnhub-manage-api .
docker tag vulnhub-manage-api:latest <account-id>.dkr.ecr.ap-south-1.amazonaws.com/vulnhub-manage-api:latest
docker push <account-id>.dkr.ecr.ap-south-1.amazonaws.com/vulnhub-manage-api:latest
```

### Create ECS Service:
1. Create ECS Cluster (Fargate)
2. Create Task Definition with the ECR image
3. Set environment variables from Secrets Manager
4. Create Service with ALB target group
5. Configure auto-scaling (min 1, max 4 tasks)

---

## Step 7: Deploy Frontend

### Build the React app:
```bash
cd client
npm run build
```

### Upload to S3:
```bash
aws s3 sync client/dist/ s3://vulnhub-manage-frontend/ --delete
```

### Set Up CloudFront:
1. Go to **CloudFront → Create Distribution**
2. Origin: your S3 bucket (use S3 website endpoint or OAI)
3. Default root object: `index.html`
4. Custom error responses: 403 and 404 → redirect to `/index.html` (for SPA routing)
5. Alternate domain: `vulnhub.yourcompany.com`
6. SSL certificate: request from ACM (us-east-1 for CloudFront)
7. Cache policy: CachingOptimized for static assets

### DNS (Route 53):
```
vulnhub.yourcompany.com      → CloudFront distribution (A record, alias)
api.vulnhub.yourcompany.com  → EC2 Elastic IP or ALB (A record)
```

---

## Step 8: Set Up EventBridge (Cron Jobs)

Create a scheduled rule to check for overdue VAPTs and send reminders daily:

```bash
# Create the rule (runs daily at 9 AM IST = 3:30 AM UTC)
aws events put-rule \
  --name vulnhub-daily-overdue-check \
  --schedule-expression "cron(30 3 * * ? *)" \
  --state ENABLED

# Create a Lambda function or use EventBridge to call your API
# Option: Use EventBridge → API Destination to call POST /api/v1/vapt/check-overdue
```

Or create a simple Lambda:
```javascript
// lambda/overdue-check.js
const https = require('https');

exports.handler = async () => {
  const options = {
    hostname: 'api.vulnhub.yourcompany.com',
    path: '/api/v1/vapt/check-overdue',
    method: 'POST',
    headers: {
      'Authorization': 'Bearer <admin-service-token>',
      'Content-Type': 'application/json',
    },
  };
  // Make the request...
};
```

---

## Step 9: IAM Roles and Policies

### EC2/ECS Task Role:
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:PutObject", "s3:GetObject", "s3:ListBucket"],
      "Resource": ["arn:aws:s3:::vulnhub-manage-reports/*", "arn:aws:s3:::vulnhub-manage-reports"]
    },
    {
      "Effect": "Allow",
      "Action": ["ses:SendEmail", "ses:SendRawEmail"],
      "Resource": "*"
    },
    {
      "Effect": "Allow",
      "Action": ["secretsmanager:GetSecretValue"],
      "Resource": "arn:aws:secretsmanager:ap-south-1:*:secret:vulnhub-manage/*"
    }
  ]
}
```

---

## Step 10: Post-Deployment Checklist

- [ ] RDS is in private subnet, not publicly accessible
- [ ] EC2/ECS security group only allows 443 from ALB/CloudFront
- [ ] S3 buckets have public access blocked
- [ ] SSL certificates configured for both frontend and API domains
- [ ] Secrets stored in Secrets Manager (not in .env on server)
- [ ] Automated backups enabled on RDS (7+ days retention)
- [ ] CloudWatch alarms set for CPU, memory, error rates
- [ ] EventBridge cron job running daily for overdue checks
- [ ] Google OAuth redirect URIs updated with production domain
- [ ] DevRev webhook URL registered with production API endpoint
- [ ] SES moved out of sandbox mode (production access approved)
- [ ] DNS records pointing correctly
- [ ] First admin user created and role assigned

---

## Monitoring & Alerts

### CloudWatch Alarms to Set:
- RDS CPU > 80% for 5 minutes
- RDS free storage < 5 GB
- EC2/ECS CPU > 70% for 10 minutes
- API 5xx error rate > 1% for 5 minutes
- API response time p95 > 2 seconds

### Logs:
- Application logs: CloudWatch Logs (via PM2 or ECS log driver)
- Access logs: ALB access logs → S3
- Audit trail: stored in PostgreSQL `audit_logs` table
