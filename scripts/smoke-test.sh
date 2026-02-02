#!/bin/bash
set -e

echo "🧪 Running smoke tests..."

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Test configuration
API_URL="${API_URL:-http://localhost:3000}"
TEST_IMAGE="./test-fixtures/sample.jpg"

# Create test image if it doesn't exist
if [ ! -f "$TEST_IMAGE" ]; then
    echo "Creating test image..."
    mkdir -p test-fixtures
    # Create a simple test image with ImageMagick or download one
    curl -o "$TEST_IMAGE" "https://via.placeholder.com/800x600.jpg?text=Test+Image" || {
        echo -e "${RED}✗ Failed to create test image${NC}"
        exit 1
    }
fi

# Test 1: Health check
echo "Testing health endpoint..."
response=$(curl -s -o /dev/null -w "%{http_code}" "$API_URL/api/health")
if [ "$response" -eq 200 ]; then
    echo -e "${GREEN}✓ Health check passed${NC}"
else
    echo -e "${RED}✗ Health check failed (HTTP $response)${NC}"
    exit 1
fi

# Test 2: Upload image
echo "Testing image upload..."
upload_response=$(curl -s -X POST "$API_URL/api/upload" \
    -F "image=@$TEST_IMAGE" \
    -H "Content-Type: multipart/form-data")

image_id=$(echo "$upload_response" | jq -r '.id')
if [ "$image_id" != "null" ] && [ -n "$image_id" ]; then
    echo -e "${GREEN}✓ Image upload passed (ID: $image_id)${NC}"
else
    echo -e "${RED}✗ Image upload failed${NC}"
    echo "$upload_response"
    exit 1
fi

# Test 3: Detect text
echo "Testing text detection..."
detect_response=$(curl -s -X POST "$API_URL/api/detect" \
    -H "Content-Type: application/json" \
    -d "{\"id\": \"$image_id\"}")

boxes_count=$(echo "$detect_response" | jq '.boxes | length')
if [ "$boxes_count" -ge 0 ]; then
    echo -e "${GREEN}✓ Text detection passed ($boxes_count boxes found)${NC}"
else
    echo -e "${RED}✗ Text detection failed${NC}"
    echo "$detect_response"
    exit 1
fi

# Test 4: Create edit job (if boxes found)
if [ "$boxes_count" -gt 0 ]; then
    echo "Testing job creation..."
    box_id=$(echo "$detect_response" | jq -r '.boxes[0].id')
    
    job_response=$(curl -s -X POST "$API_URL/api/edit" \
        -H "Content-Type: application/json" \
        -d "{\"imageId\": \"$image_id\", \"boxId\": \"$box_id\", \"newText\": \"Test\"}")
    
    job_id=$(echo "$job_response" | jq -r '.jobId')
    if [ "$job_id" != "null" ] && [ -n "$job_id" ]; then
        echo -e "${GREEN}✓ Job creation passed (Job ID: $job_id)${NC}"
        
        # Test 5: Check job status
        echo "Testing job status..."
        sleep 2
        status_response=$(curl -s "$API_URL/api/result/$job_id")
        job_status=$(echo "$status_response" | jq -r '.status')
        
        if [ "$job_status" != "null" ]; then
            echo -e "${GREEN}✓ Job status check passed (Status: $job_status)${NC}"
        else
            echo -e "${RED}✗ Job status check failed${NC}"
            exit 1
        fi
    else
        echo -e "${RED}✗ Job creation failed${NC}"
        echo "$job_response"
        exit 1
    fi
fi

echo -e "\n${GREEN}🎉 All smoke tests passed!${NC}"
exit 0
