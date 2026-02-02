# Multi-stage build for Python worker service
FROM python:3.11.6-slim-bullseye AS base

# Install system dependencies
RUN apt-get update && apt-get install -y \
    libgl1-mesa-glx \
    libglib2.0-0 \
    libsm6 \
    libxext6 \
    libxrender-dev \
    libgomp1 \
    wget \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy requirements first for better caching
COPY requirements.txt .

# Install Python dependencies with pinned versions
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY . .

# Create fonts directory
RUN mkdir -p /app/fonts

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD python -c "import requests; requests.get('http://localhost:8000/health')" || exit 1

# Expose port
EXPOSE 8000

# Run with proper signal handling
CMD ["python", "-u", "main.py"]
