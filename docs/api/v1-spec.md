# TextMorph API Specification (v1)

## Base URL
`/api/v1` (Current version routed via Gateway)

## Endpoints

### 1. Detect Text
`POST /api/detect`

**Parameters:**
- `id`: (Optional) Upload UUID
- `key`: (Optional) S3 object key
- `useTesseract`: (Boolean) Fallback toggle

**Response:**
- `boxes`: Array of grouped text blocks
- `previewUrl`: Base64 WebP with bounding box overlays
- `fromCache`: Boolean indicating Redis hit

---

### 2. Edit Text (Batch)
`POST /api/edit`

**Parameters:**
- `imageId`: UUID of source image
- `edits`: Array of `{ bbox: BBox, newText: string }`
- `options`: Styling overrides

**Response:**
- `jobId`: UUID for tracking background ML process
- `success`: Boolean

---

### 3. Events (Real-time)
`GET /api/events/[jobId]`

**Method:** Server-Sent Events (SSE)
**Events**: `processing`, `completed`, `failed`
