"""
Blending Module

Seamlessly blend rendered text onto inpainted image using:
- Poisson blending
- Color transfer
- Edge smoothing
- Noise matching
"""

import cv2
import numpy as np
from PIL import Image
import io
import logging
from typing import Dict, Tuple

logger = logging.getLogger(__name__)


class Blender:
    """Seamless image blending"""
    
    def __init__(self):
        logger.info("Blender initialized")
    
    def blend(
        self,
        background_bytes: bytes,
        foreground_bytes: bytes,
        bbox: Dict[str, int],
        method: str = 'poisson'
    ) -> bytes:
        """
        Blend rendered text onto inpainted background
        
        Args:
            background_bytes: Inpainted image (background)
            foreground_bytes: Rendered text (foreground, with transparency)
            bbox: Position to place text
            method: 'poisson', 'alpha', or 'seamless'
            
        Returns:
            Blended image as bytes
        """
        try:
            # Load images
            bg_image = Image.open(io.BytesIO(background_bytes)).convert('RGB')
            fg_image = Image.open(io.BytesIO(foreground_bytes)).convert('RGBA')
            
            bg_array = np.array(bg_image)
            fg_array = np.array(fg_image)
            
            # Resize foreground to match bbox if needed
            if fg_array.shape[:2] != (bbox['height'], bbox['width']):
                fg_image_resized = fg_image.resize(
                    (bbox['width'], bbox['height']),
                    Image.Resampling.LANCZOS
                )
                fg_array = np.array(fg_image_resized)
            
            # Choose blending method
            if method == 'poisson':
                result = self._blend_poisson(bg_array, fg_array, bbox)
            elif method == 'seamless':
                result = self._blend_seamless(bg_array, fg_array, bbox)
            else:
                result = self._blend_alpha(bg_array, fg_array, bbox)
            
            # Apply post-processing
            result = self._post_process(result, bg_array, bbox)
            
            # Convert to bytes
            output = io.BytesIO()
            Image.fromarray(result).save(output, format='PNG')
            
            logger.info(f"Blending completed using {method} method")
            return output.getvalue()
            
        except Exception as e:
            logger.error(f"Blending failed: {str(e)}", exc_info=True)
            # Return background on error
            return background_bytes
    
    def _blend_alpha(
        self,
        background: np.ndarray,
        foreground: np.ndarray,
        bbox: Dict[str, int]
    ) -> np.ndarray:
        """Simple alpha blending"""
        result = background.copy()
        
        x, y = bbox['x'], bbox['y']
        h, w = foreground.shape[:2]
        
        # Extract alpha channel
        if foreground.shape[2] == 4:
            alpha = foreground[:, :, 3] / 255.0
            fg_rgb = foreground[:, :, :3]
        else:
            alpha = np.ones((h, w))
            fg_rgb = foreground
        
        # Blend
        for c in range(3):
            result[y:y+h, x:x+w, c] = (
                alpha * fg_rgb[:, :, c] +
                (1 - alpha) * background[y:y+h, x:x+w, c]
            )
        
        return result.astype(np.uint8)
    
    def _blend_poisson(
        self,
        background: np.ndarray,
        foreground: np.ndarray,
        bbox: Dict[str, int]
    ) -> np.ndarray:
        """
        Poisson blending for seamless integration
        
        Uses OpenCV's seamlessClone with MIXED_CLONE mode
        """
        try:
            # Convert to BGR for OpenCV
            bg_bgr = cv2.cvtColor(background, cv2.COLOR_RGB2BGR)
            
            # Extract RGB from RGBA foreground
            if foreground.shape[2] == 4:
                fg_rgb = foreground[:, :, :3]
                alpha = foreground[:, :, 3]
            else:
                fg_rgb = foreground
                alpha = np.ones(foreground.shape[:2]) * 255
            
            fg_bgr = cv2.cvtColor(fg_rgb, cv2.COLOR_RGB2BGR)
            
            # Create mask from alpha channel
            mask = alpha.astype(np.uint8)
            
            # Calculate center point for seamlessClone
            center_x = bbox['x'] + bbox['width'] // 2
            center_y = bbox['y'] + bbox['height'] // 2
            center = (center_x, center_y)
            
            # Perform Poisson blending
            result_bgr = cv2.seamlessClone(
                fg_bgr,
                bg_bgr,
                mask,
                center,
                cv2.MIXED_CLONE
            )
            
            # Convert back to RGB
            result = cv2.cvtColor(result_bgr, cv2.COLOR_BGR2RGB)
            
            return result
            
        except Exception as e:
            logger.warning(f"Poisson blending failed, using alpha blend: {str(e)}")
            return self._blend_alpha(background, foreground, bbox)
    
    def _blend_seamless(
        self,
        background: np.ndarray,
        foreground: np.ndarray,
        bbox: Dict[str, int]
    ) -> np.ndarray:
        """
        Seamless blending with edge feathering
        """
        # Start with alpha blend
        result = self._blend_alpha(background, foreground, bbox)
        
        # Apply Gaussian blur to edges
        x, y, w, h = bbox['x'], bbox['y'], bbox['width'], bbox['height']
        
        # Create edge mask
        edge_mask = np.zeros(background.shape[:2], dtype=np.uint8)
        edge_width = 3
        
        # Mark edges
        edge_mask[y:y+edge_width, x:x+w] = 255
        edge_mask[y+h-edge_width:y+h, x:x+w] = 255
        edge_mask[y:y+h, x:x+edge_width] = 255
        edge_mask[y:y+h, x+w-edge_width:x+w] = 255
        
        # Blur edges
        blurred = cv2.GaussianBlur(result, (5, 5), 0)
        
        # Blend edges
        edge_mask_3ch = cv2.cvtColor(edge_mask, cv2.COLOR_GRAY2RGB) / 255.0
        result = (
            edge_mask_3ch * blurred +
            (1 - edge_mask_3ch) * result
        ).astype(np.uint8)
        
        return result
    
    def _post_process(
        self,
        result: np.ndarray,
        background: np.ndarray,
        bbox: Dict[str, int]
    ) -> np.ndarray:
        """
        Post-processing: noise matching, color adjustment
        """
        # Match noise level
        result = self._match_noise(result, background, bbox)
        
        # Subtle sharpening
        result = self._sharpen(result, bbox)
        
        return result
    
    def _match_noise(
        self,
        result: np.ndarray,
        background: np.ndarray,
        bbox: Dict[str, int]
    ) -> np.ndarray:
        """Add subtle noise to match background texture"""
        x, y, w, h = bbox['x'], bbox['y'], bbox['width'], bbox['height']
        
        # Estimate noise level from background
        bg_region = background[max(0, y-20):y+h+20, max(0, x-20):x+w+20]
        noise_std = np.std(bg_region) * 0.3  # Reduced factor
        
        # Add noise to text region
        noise = np.random.normal(0, noise_std, (h, w, 3))
        result[y:y+h, x:x+w] = np.clip(
            result[y:y+h, x:x+w] + noise,
            0,
            255
        )
        
        return result.astype(np.uint8)
    
    def _sharpen(
        self,
        image: np.ndarray,
        bbox: Dict[str, int],
        amount: float = 0.3
    ) -> np.ndarray:
        """Apply subtle sharpening to text region"""
        x, y, w, h = bbox['x'], bbox['y'], bbox['width'], bbox['height']
        
        # Sharpening kernel
        kernel = np.array([
            [0, -1, 0],
            [-1, 5, -1],
            [0, -1, 0]
        ]) * amount + np.array([
            [0, 0, 0],
            [0, 1, 0],
            [0, 0, 0]
        ]) * (1 - amount)
        
        # Apply only to text region
        region = image[y:y+h, x:x+w]
        sharpened = cv2.filter2D(region, -1, kernel)
        image[y:y+h, x:x+w] = sharpened
        
        return image
