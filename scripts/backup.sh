#!/bin/bash
# TextMorph Production Backup Script

# 1. Database (Redis Snapshots)
echo "📦 Backing up Redis data..."
docker exec $(docker ps -q -f name=redis) redis-cli save
cp ./redis-data/dump.rdb ./backups/redis-$(date +%F-%H%M).rdb

# 2. S3 Images (assuming AWS CLI is configured)
echo "☁️  Ensuring S3 versioning is enabled..."
if [ ! -z "$S3_BUCKET" ]; then
    aws s3api put-bucket-versioning --bucket $S3_BUCKET --versioning-configuration Status=Enabled
fi

# 3. Environment Config
echo "🔐 Backing up configuration..."
gpg --symmetric --cipher-algo AES256 .env

echo "✅ Backup complete. Files saved to ./backups/"
