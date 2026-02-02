# TextMorph

TextMorph is an advanced, AI-powered web application designed to seamlessly detect and replace text within images while preserving the original visual style. Whether for translation, anonymization, or content correction, TextMorph leverages state-of-the-art OCR (Optical Character Recognition) and generative in-painting technologies to deliver high-quality results.

![Application Interface](./public/screenshot.png)

## 🚀 Key Features

-   **Multi-Engine OCR**: Utilizes **Google Cloud Vision API** for high-precision detection and **Tesseract.js** for reliable local fallback.
-   **Smart In-Painting**: Generates context-aware background replacements to seamlessly blend new text into the image.
-   **Real-Time Processing**: Built on an event-driven architecture using **Server-Sent Events (SSE)** for live progress tracking.
-   **Batch Operations**: Efficiently handle multiple images and text regions simultaneously.
-   **Production Ready**: Fully containerized with **Docker**, scalable via **Redis** queues, and optimized for cloud deployment.
-   **Interactive UI**: A modern, responsive interface built with **React**, **Tailwind CSS**, and **Framer Motion**.

## 🛠️ Technology Stack

### Frontend
-   **Framework**: Next.js 14 (App Router)
-   **Language**: TypeScript
-   **Styling**: Tailwind CSS
-   **Animations**: Framer Motion
-   **State Management**: React Hooks & Context

### Backend
-   **Runtime**: Node.js (Next.js API Routes)
-   **Queue System**: Redis (Bull/Custom implementation)
-   **Storage**: AWS S3 / MinIO
-   **Image Processing**: Sharp, Canvas

### Worker Service
-   **Runtime**: Python 3.11
-   **ML/AI Libraries**: OpenCV, PyTorch (for advanced in-painting checks)

## 📋 Prerequisites

Before you begin, ensure you have the following installed:
-   **Node.js** (v20.11.0 or higher)
-   **Docker** & **Docker Compose**
-   **Redis** (for local development without Docker, though Docker is recommended)

External Services (Optional for full functionality):
-   **Google Cloud Project** with Vision API enabled
-   **AWS Account** with S3 bucket access

## 🏁 Getting Started

### 1. Clone the Repository
```bash
git clone https://github.com/Kishann911/TextMorph.git
cd TextMorph
```

### 2. Environment Configuration
Create a `.env` file in the root directory:
```bash
cp env.example .env
```

Update `.env` with your credentials:
```properties
# Google Vision API (Optional - falls back to Tesseract)
GOOGLE_CLOUD_PROJECT_ID=your-project-id
GOOGLE_APPLICATION_CREDENTIALS=path/to/key.json

# Storage (S3 Compatible)
# Set USE_LOCAL_STORAGE=true to skip S3 setup for dev
USE_LOCAL_STORAGE=false
S3_REGION=us-east-1
S3_BUCKET=your-bucket-name
S3_ACCESS_KEY_ID=your-access-key
S3_SECRET_ACCESS_KEY=your-secret-key

# Infrastructure
REDIS_URL=redis://localhost:6379
```

### 3. Install Dependencies
```bash
npm install
```

### 4. Run Locally
Start the infrastructure services (Redis):
```bash
docker-compose up -d redis
```

Start the development server:
```bash
npm run dev
```
Visit `http://localhost:3000` to access the application.

## 🐳 Docker Deployment

TextMorph is designed to be fully containerized.

### Build and Run
```bash
# Build the image
docker build -t textmorph .

# Run the container
docker run -p 3000:3000 --env-file .env textmorph
```

### Using Docker Compose
For a full stack startup (App + Redis + Worker):
```bash
docker-compose up --build
```

## 📚 API Documentation

### `POST /api/upload`
Uploads an image for processing.
-   **Body**: `FormData` with `image` file.
-   **Returns**: `{ success: true, id: "uuid", url: "..." }`

### `POST /api/detect`
Initiates text detection on an uploaded image.
-   **Body**: `{ imageId: "uuid", useTesseract: true }`
-   **Returns**: `{ success: true, boxes: [...], detectTime: 120ms }`

### `POST /api/edit`
Submit text replacement requests.
-   **Body**: 
    ```json
    {
      "imageId": "uuid",
      "edits": [
        { "id": "box-1", "newText": "Hello World" }
      ]
    }
    ```
-   **Returns**: `{ success: true, jobId: "uuid" }`

### `GET /api/events/[jobId]`
Subscribe to real-time updates for a specific processing job (SSE).

### `GET /api/health`
System health check endpoint.
-   **Returns**: `{ status: "healthy", services: { redis: "connected", ... } }`

## 🔧 Configuration Reference

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `REDIS_URL` | Connection string for Redis queue | `redis://localhost:6379` | Yes |
| `USE_LOCAL_STORAGE` | Store files in `/public/uploads` instead of S3 | `false` | No |
| `S3_BUCKET` | AWS S3 Bucket name | - | If `USE_LOCAL_STORAGE=false` |
| `S3_REGION` | AWS Region | `us-east-1` | If `USE_LOCAL_STORAGE=false` |
| `GOOGLE_APPLICATION_CREDENTIALS` | Path to GCP Service Account Key | - | No (Optional) |

## 🤝 Contributing

We welcome contributions! Please follow these steps:

1.  Fork the repository.
2.  Create a feature branch (`git checkout -b feature/AmazingFeature`).
3.  Commit your changes (`git commit -m 'Add some AmazingFeature'`).
4.  Push to the branch (`git push origin feature/AmazingFeature`).
5.  Open a Pull Request.

## 📄 License

Distributed under the MIT License. See `LICENSE` for more information.

## 🆘 Troubleshooting

**Redis Connection Error:**
-   Ensure Docker container is running: `docker ps`
-   Check connection string in `.env`.

**OCR Low Accuracy:**
-   Ensure input images are high resolution (at least 300 DPI recommended).
-   If using Tesseract, ensure the language model is loaded appropriately.

**Upload Failures:**
-   Check `MAX_FILE_SIZE` limit in `app/api/upload/route.ts`.
-   Verify S3 permissions or local write permissions for `public/uploads`.
