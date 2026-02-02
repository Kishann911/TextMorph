#!/bin/bash
set -e

echo "🚀 Running post-deploy smoke test on production..."

PRODUCTION_URL="${PRODUCTION_URL:-https://your-app.vercel.app}"

# Test health endpoint
response=$(curl -s -o /dev/null -w "%{http_code}" "$PRODUCTION_URL/api/health")

if [ "$response" -eq 200 ]; then
    echo "✅ Production health check passed"
    exit 0
else
    echo "❌ Production health check failed (HTTP $response)"
    # Trigger rollback or alert
    curl -X POST "$SLACK_WEBHOOK_URL" \
        -H 'Content-Type: application/json' \
        -d "{\"text\":\"🚨 Production deployment failed health check!\"}"
    exit 1
fi
