# TextMorph Troubleshooting & Ops Guide

## 🛠 Common Issues

### 1. "No text detected" on large images
- **Cause**: Image resolution might be too high for the standard OCR worker memory, or the image format is unsupported.
- **Solution**: Ensure image is under 4k resolution and in JPG/PNG/WebP format. Check worker logs for `Memory Limit Exceeded`.

### 2. "Redis connection failed"
- **Cause**: Redis instance is down or `REDIS_URL` in `.env` is incorrect.
- **Solution**: Run `docker-compose ps` to verify the `redis` container state. Test with `redis-cli ping`.

### 3. Worker Crash / Job Stuck in Processing
- **Cause**: Python process termination or unhandled ML exception.
- **Solution**: The system will automatically recover the job after 5 minutes (Visibility Timeout). Manual recovery: `npm run queue:verify`.

## 📈 Monitoring Strategy
- **Logs**: View terminal or `docker logs -f worker`.
- **Metrics**: Access `/api/health` for real-time memory and CPU utilization.
- **Tracing**: Use the `x-request-id` header to trace a single request from the Frontend Gateway to the ML Worker.
