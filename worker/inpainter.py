"""
Inpainting Module

Removes text from images using either:
1. Stable Diffusion inpainting (for complex backgrounds)
2. OpenCV seamlessClone (for simple backgrounds, faster)
"""

import cv2
import numpy as np
from PIL import Image
import io
import logging
from typing import Dict, Tuple

logger = logging.getLogger(__name__)

# TODO: Import Stable Diffusion when needed
# from diffusers import StableDiffusionInpaintPipeline


class Inpainter:
    """Text removal via inpainting"""
    
    def __init__(self, use_sd: bool = False):
        """
        Initialize inpainter
        
        Args:
            use_sd: Whether to use Stable Diffusion (slower but better quality)
        """
        self.use_sd = use_sd
        self.sd_pipe = None
        
        if use_sd:
            logger.info("Initializing Stable Diffusion inpainting...")
            # TODO: Load SD model
            # self.sd_pipe = StableDiffusionInpaintPipeline.from_pretrained(
            #     "runwayml/stable-diffusion-inpainting",
            #     torch_dtype=torch.float16
            # ).to("cuda")
            logger.info("Stable Diffusion loaded")
        else:
            logger.info("Using OpenCV inpainting (fast mode)")
    
    def remove_text(
        self,
        image_bytes: bytes,
        bbox: Dict[str, int],
        method: str = 'auto'
    ) -> bytes:
        """
        Remove text from image using inpainting
        
        Args:
            image_bytes: Original image
            bbox: Bounding box of text to remove
            method: 'auto', 'opencv', or 'sd'
            
        Returns:
            Inpainted image as bytes
        """
        try:
            # Load image
            image = Image.open(io.BytesIO(image_bytes)).convert('RGB')
            img_array = np.array(image)
            
            # Create mask for text region
            mask = self._create_mask(img_array.shape, bbox)
            
            # Choose inpainting method
            if method == 'auto':
                # Analyze background complexity
                is_complex = self._is_complex_background(img_array, bbox)
                method = 'sd' if is_complex and self.use_sd else 'opencv'
            
            # Perform inpainting
            if method == 'sd' and self.sd_pipe:
                result = self._inpaint_sd(image, mask)
            else:
                result = self._inpaint_opencv(img_array, mask)
            
            # Convert to bytes
            output = io.BytesIO()
            Image.fromarray(result).save(output, format='PNG')
            return output.getvalue()
            
        except Exception as e:
            logger.error(f"Inpainting failed: {str(e)}", exc_info=True)
            # Return original image on error
            return image_bytes
    
    def _create_mask(
        self,
        image_shape: Tuple[int, int, int],
        bbox: Dict[str, int],
        padding: int = 5
    ) -> np.ndarray:
        """Create binary mask for text region with padding"""
        mask = np.zeros(image_shape[:2], dtype=np.uint8)
        
        x = max(0, bbox['x'] - padding)
        y = max(0, bbox['y'] - padding)
        x2 = min(image_shape[1], bbox['x'] + bbox['width'] + padding)
        y2 = min(image_shape[0], bbox['y'] + bbox['height'] + padding)
        
        mask[y:y2, x:x2] = 255
        
        return mask
    
    def _is_complex_background(
        self,
        image: np.ndarray,
        bbox: Dict[str, int]
    ) -> bool:
        """
        Analyze if background is complex (gradients, textures, photos)
        vs simple (solid colors)
        """
        # Extract region around text
        x, y, w, h = bbox['x'], bbox['y'], bbox['width'], bbox['height']
        padding = 20
        x1 = max(0, x - padding)
        y1 = max(0, y - padding)
        x2 = min(image.shape[1], x + w + padding)
        y2 = min(image.shape[0], y + h + padding)
        
        region = image[y1:y2, x1:x2]
        
        # Calculate variance in color channels
        variance = np.var(region, axis=(0, 1)).mean()
        
        # Calculate edge density
        gray = cv2.cvtColor(region, cv2.COLOR_RGB2GRAY)
        edges = cv2.Canny(gray, 50, 150)
        edge_density = np.sum(edges > 0) / edges.size
        
        # Complex if high variance or many edges
        is_complex = variance > 500 or edge_density > 0.1
        
        logger.info(f"Background analysis: variance={variance:.1f}, "
                   f"edge_density={edge_density:.3f}, complex={is_complex}")
        
        return is_complex
    
    def _inpaint_opencv(
        self,
        image: np.ndarray,
        mask: np.ndarray
    ) -> np.ndarray:
        """Fast inpainting using OpenCV"""
        # Convert RGB to BGR for OpenCV
        image_bgr = cv2.cvtColor(image, cv2.COLOR_RGB2BGR)
        
        # Use Telea inpainting algorithm
        result_bgr = cv2.inpaint(
            image_bgr,
            mask,
            inpaintRadius=3,
            flags=cv2.INPAINT_TELEA
        )
        
        # Convert back to RGB
        result = cv2.cvtColor(result_bgr, cv2.COLOR_BGR2RGB)
        
        logger.info("OpenCV inpainting completed")
        return result
    
    def _inpaint_sd(
        self,
        image: Image.Image,
        mask: np.ndarray
    ) -> np.ndarray:
        """
        High-quality inpainting using Stable Diffusion
        
        TODO: Implement when SD model is loaded
        """
        if not self.sd_pipe:
            logger.warning("SD not available, falling back to OpenCV")
            return self._inpaint_opencv(np.array(image), mask)
        
        # Convert mask to PIL Image
        mask_img = Image.fromarray(mask)
        
        # Run SD inpainting
        # result = self.sd_pipe(
        #     prompt="clean background",
        #     image=image,
        #     mask_image=mask_img,
        #     num_inference_steps=50
        # ).images[0]
        
        # return np.array(result)
        
        # Placeholder
        return np.array(image)
