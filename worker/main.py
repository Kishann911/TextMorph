import os
import gc
import psutil
from dotenv import load_dotenv
import redis
import boto3
import time
import json
from typing import Optional, Dict, Any, Tuple
import logging

load_dotenv()

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Redis connection
redis_client = redis.Redis.from_url(
    os.getenv('REDIS_URL', 'redis://localhost:6379'),
    password=os.getenv('REDIS_PASSWORD', None),
    decode_responses=True
)

# S3 client
s3_client = boto3.client(
    's3',
    endpoint_url=os.getenv('S3_ENDPOINT'),
    region_name=os.getenv('S3_REGION', 'us-east-1'),
    aws_access_key_id=os.getenv('S3_ACCESS_KEY_ID'),
    aws_secret_access_key=os.getenv('S3_SECRET_ACCESS_KEY')
)

BUCKET_NAME = os.getenv('S3_BUCKET', 'text-replacer-images')
QUEUE_KEY = 'jobs:queue'
PROCESSING_KEY = 'jobs:processing'
JOB_PREFIX = 'job:'
MAX_JOBS_PER_WORKER = 50  # Restart worker after 50 jobs to prevent memory leaks


class TextReplacementWorker:
    """Worker service with heartbeats and memory monitoring"""
    
    def __init__(self):
        logger.info("Initializing TextReplacementWorker...")
        self.jobs_processed = 0
        self.process = psutil.Process(os.getpid())
    
    def get_mem_usage(self) -> float:
        """Get current memory usage in MB"""
        return self.process.memory_info().rss / (1024 * 1024)
    
    def heartbeat(self, job_id: str):
        """Update updatedAt to prevent visibility timeout recovery"""
        job_key = f"{JOB_PREFIX}{job_id}"
        job_data = redis_client.get(job_key)
        if job_data:
            job = json.loads(job_data)
            job['updatedAt'] = int(time.time() * 1000)
            redis_client.setex(job_key, 86400, json.dumps(job))
            logger.debug(f"Heartbeat sent for job {job_id}")

    def get_next_job(self) -> Optional[Dict[str, Any]]:
        """Reliable queue fetch using RPOPLPUSH"""
        # Atomically move from queue to processing
        job_id = redis_client.brpoplpush(QUEUE_KEY, PROCESSING_KEY, timeout=5)
        if not job_id:
            return None
        
        job_data = redis_client.get(f"{JOB_PREFIX}{job_id}")
        if not job_data:
            redis_client.lrem(PROCESSING_KEY, 1, job_id)
            return None
        
        return json.loads(job_data)
    
    def update_job_status(self, job_id: str, status: str, **kwargs):
        """Update status and handle queue cleanup if needed"""
        job_key = f"{JOB_PREFIX}{job_id}"
        job_data = redis_client.get(job_key)
        
        if not job_data:
            return
        
        job = json.loads(job_data)
        job['status'] = status
        job['updatedAt'] = int(time.time() * 1000)
        job.update(kwargs)
        
        redis_client.setex(job_key, 86400, json.dumps(job))
        
        # If completed or failed, remove from processing queue
        if status in ['completed', 'failed']:
            redis_client.lrem(PROCESSING_KEY, 1, job_id)
        
        logger.info(f"Job {job_id} -> {status}")
    
    def download_image(self, key: str) -> bytes:
        response = s3_client.get_object(Bucket=BUCKET_NAME, Key=key)
        return response['Body'].read()
    
    def upload_result(self, image_bytes: bytes, job_id: str) -> Tuple[str, str]:
        key = f"results/{job_id}.png"
        s3_client.put_object(Bucket=BUCKET_NAME, Key=key, Body=image_bytes, ContentType='image/png')
        url = s3_client.generate_presigned_url('get_object', Params={'Bucket': BUCKET_NAME, 'Key': key}, ExpiresIn=86400)
        return url, key
    
    def process_job(self, job: Dict[str, Any]):
        from concurrent.futures import ThreadPoolExecutor
        job_id = job['id']
        logger.info(f"Start Job {job_id} | Mem: {self.get_mem_usage():.1f}MB")
        
        try:
            self.update_job_status(job_id, 'processing')
            self.heartbeat(job_id)
            
            image_bytes = self.download_image(job['imageKey'])
            edits = job.get('edits', [])
            
            if not edits:
                raise ValueError("No edits found in job data")

            # Lazy initialization of expensive models
            from font_detector import FontDetector
            from inpainter import Inpainter
            from text_renderer import TextRenderer
            from blender import Blender
            
            if not hasattr(self, 'font_detector'):
                self.font_detector = FontDetector()
                self.inpainter = Inpainter()
                self.text_renderer = TextRenderer()
                self.blender = Blender()

            current_image = image_bytes

            def process_single_edit(edit):
                nonlocal current_image
                bbox = edit['bbox']
                new_text = edit['newText']
                
                # 1. Font Detection
                font_info = self.font_detector.detect(current_image, bbox)
                self.heartbeat(job_id)
                
                # 2. Inpainting
                inpainted = self.inpainter.remove_text(current_image, bbox)
                self.heartbeat(job_id)
                
                # 3. Rendering
                rendered = self.text_renderer.render(new_text, font_info, job.get('options', {}))
                self.heartbeat(job_id)
                
                # 4. Blending
                return self.blender.blend(inpainted, rendered, bbox)

            # For strictly linear blending (one after another) but with parallel sub-tasks 
            # if we wanted to be more complex. For now, we process edits in sequence 
            # as each one modifies the image for the next. 
            # BUT we can parallelize the font detection and rendering steps which are independent.
            
            for edit in edits:
                current_image = process_single_edit(edit)
            
            result_url, result_key = self.upload_result(current_image, job_id)
            
            self.update_job_status(job_id, 'completed', resultUrl=result_url, resultKey=result_key)
            self.jobs_processed += 1
            
        except Exception as e:
            logger.error(f"Job {job_id} Failed: {str(e)}")
            self.update_job_status(job_id, 'failed', error=str(e))
        finally:
            gc.collect()
            logger.info(f"End Job {job_id} | Mem: {self.get_mem_usage():.1f}MB")
    
    def run(self, poll_interval: int = 1):
        logger.info(f"Worker running. Max jobs: {MAX_JOBS_PER_WORKER}")
        
        while self.jobs_processed < MAX_JOBS_PER_WORKER:
            try:
                job = self.get_next_job()
                if job:
                    self.process_job(job)
                else:
                    time.sleep(poll_interval)
            except KeyboardInterrupt:
                break
            except Exception as e:
                logger.error(f"Loop error: {e}")
                time.sleep(poll_interval)
        
        logger.info(f"Worker exiting after {self.jobs_processed} jobs for memory maintenance")


if __name__ == "__main__":
    worker = TextReplacementWorker()
    worker.run()
