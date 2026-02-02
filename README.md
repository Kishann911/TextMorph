# TextMorph

TextMorph is a powerful web application designed to automatically detect and replace text within images. Leveraging advanced OCR (Optical Character Recognition) and generative AI, it provides a seamless workflow for translating, correcting, or anonymizing text in visual content.

![Application Interface](./public/screenshot.png)

## Features

- **Smart Text Detection**: Uses Google Cloud Vision and Tesseract.js for high-accuracy text identification.
- **In-Context Replacement**: Generates new text that matches the style, font, and background of the original image using generative in-painting.
- **Real-time Updates**: Server-Sent Events (SSE) provide live progress updates for long-running processing jobs.
- **Batch Processing**: Handle multiple images efficiently.
- **Docker Ready**: Fully containerized for easy deployment.

## Tech Stack

- **Frontend**: Next.js 14, React, Tailwind CSS, Framer Motion
- **Backend**: Next.js API Routes, Node.js
- **Services**: Google Cloud Vision API, Tesseract.js, Sharp
- **Infrastructure**: Redis (Queue), AWS S3 (Storage), Docker

## Getting Started

### Prerequisites

- Node.js >= 20.11.0
- Docker & Docker Compose (optional, for local services)
- Google Cloud Project with Vision API enabled
- AWS S3 Bucket (or MinIO for local dev)

### Local Development

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/text-replacer.git
   cd text-replacer
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure Environment Variables**
   Copy the example environment file:
   ```bash
   cp env.example .env
   ```
   Edit `.env` with your credentials. See [Configuration](#configuration) for details.

4. **Start Local Services (Redis)**
   ```bash
   docker-compose up -d redis
   # If using local python worker:
   # docker-compose up -d worker
   ```

5. **Run Development Server**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) to view the app.

## Configuration

The application requires the following environment variables.

| Variable | Description | Required |
|----------|-------------|----------|
| `GOOGLE_CLOUD_PROJECT_ID` | GCP Project ID | Yes |
| `GOOGLE_APPLICATION_CREDENTIALS` | Path to GCP JSON key | Yes |
| `S3_BUCKET` | AWS S3 Bucket Name | Yes (if not local) |
| `S3_REGION` | AWS Region (e.g., us-east-1) | Yes (if not local) |
| `S3_ACCESS_KEY_ID` | AWS Access Key | Yes (if not local) |
| `S3_SECRET_ACCESS_KEY` | AWS Secret Key | Yes (if not local) |
| `REDIS_URL` | Redis Connection URL | Yes |
| `USE_LOCAL_STORAGE` | Set to `true` to store images locally | No (Default: false) |

**Note**: For production, ensure `USE_LOCAL_STORAGE` is `false` and proper S3 credentials are provided.

## API Documentation

### 1. Health Check
- **Endpoint**: `GET /api/health`
- **Description**: Checks if the API and dependencies are running.

### 2. Upload Image
- **Endpoint**: `POST /api/upload`
- **Body**: `FormData` with `image` file.
- **Response**: `{ success: true, id: "uuid", url: "..." }`

### 3. Detect Text
- **Endpoint**: `POST /api/detect`
- **Body**: `{ imageId: "uuid" }`
- **Response**: `{ jobId: "uuid", status: "processing" }`

### 4. Edit Text
- **Endpoint**: `POST /api/edit`
- **Body**: `{ imageId: "uuid", replacements: [{ box: [x,y,w,h], text: "New Text" }] }`
- **Response**: `{ jobId: "uuid" }`

### 5. Job Status (SSE)
- **Endpoint**: `GET /api/events/[jobId]`
- **Description**: Connect to this endpoint to receive real-time updates on processing jobs.

## Deployment

### Docker Deployment
1. Build the image:
   ```bash
   docker build -t textmorph .
   ```
2. Run the container:
   ```bash
   docker run -p 3000:3000 --env-file .env textmorph
   ```

### Vercel Deployment
1. Push to GitHub/GitLab/Bitbucket.
2. Import project into Vercel.
3. Add Environment Variables in Vercel project settings.
4. Deploy.

**Note**: Vercel Serverless Functions have execution time limits. For long-running OCR/Generation tasks, consider using the Docker deployment or offloading processing to a separate worker service via a queue (configured via `REDIS_URL`).

## Troubleshooting

- **Upload Failed**: Check `MAX_FILE_SIZE` in `app/api/upload/route.ts` and your S3 credentials.
- **Redis Connection Error**: Ensure Redis is running and reachable from the container. Use `REDIS_URL` to configure.
- **OCR Accuracy Low**: Ensure high-resolution input images.
