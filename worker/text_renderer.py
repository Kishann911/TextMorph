"""
Text Rendering Module

Renders text with matched font, size, color, and style using PIL/Pillow.
For production, consider HarfBuzz + FreeType for advanced typography.
"""

from PIL import Image, ImageDraw, ImageFont
import io
import logging
from typing import Dict, Tuple, Optional
import os

logger = logging.getLogger(__name__)


class TextRenderer:
    """Render text with matched styling"""
    
    def __init__(self, fonts_dir: str = './fonts'):
        """
        Initialize text renderer
        
        Args:
            fonts_dir: Directory containing font files
        """
        self.fonts_dir = fonts_dir
        os.makedirs(fonts_dir, exist_ok=True)
        
        # Font mapping: font_id -> file path
        self.font_files = self._discover_fonts()
        
        logger.info(f"TextRenderer initialized with {len(self.font_files)} fonts")
    
    def _discover_fonts(self) -> Dict[str, str]:
        """Discover available font files"""
        fonts = {}
        
        if os.path.exists(self.fonts_dir):
            for filename in os.listdir(self.fonts_dir):
                if filename.endswith(('.ttf', '.otf')):
                    font_id = filename.rsplit('.', 1)[0].lower()
                    fonts[font_id] = os.path.join(self.fonts_dir, filename)
        
        # Add system fonts as fallback
        # TODO: Add platform-specific system font paths
        
        return fonts
    
    def render(
        self,
        text: str,
        font_info: Dict,
        bbox: Dict[str, int],
        color: Tuple[int, int, int] = (0, 0, 0),
        background_size: Optional[Tuple[int, int]] = None
    ) -> bytes:
        """
        Render text with specified styling
        
        Args:
            text: Text to render
            font_info: Font metadata (family, weight, style, size)
            bbox: Target bounding box
            color: RGB color tuple
            background_size: Optional canvas size (width, height)
            
        Returns:
            Rendered text as PNG bytes with transparency
        """
        try:
            # Determine canvas size
            if background_size:
                width, height = background_size
            else:
                width = bbox['width'] + 20  # Add padding
                height = bbox['height'] + 20
            
            # Create transparent canvas
            image = Image.new('RGBA', (width, height), (0, 0, 0, 0))
            draw = ImageDraw.Draw(image)
            
            # Load font
            font = self._load_font(font_info, bbox['height'])
            
            # Calculate text position (centered in bbox)
            # Get text bounding box
            text_bbox = draw.textbbox((0, 0), text, font=font)
            text_width = text_bbox[2] - text_bbox[0]
            text_height = text_bbox[3] - text_bbox[1]
            
            # Center text
            x = (width - text_width) // 2
            y = (height - text_height) // 2
            
            # Draw text
            draw.text(
                (x, y),
                text,
                font=font,
                fill=(*color, 255)  # Add alpha channel
            )
            
            # Convert to bytes
            output = io.BytesIO()
            image.save(output, format='PNG')
            
            logger.info(f"Rendered text: '{text}' with font {font_info.get('family', 'default')}")
            
            return output.getvalue()
            
        except Exception as e:
            logger.error(f"Text rendering failed: {str(e)}", exc_info=True)
            # Return empty transparent image on error
            empty = Image.new('RGBA', (100, 100), (0, 0, 0, 0))
            output = io.BytesIO()
            empty.save(output, format='PNG')
            return output.getvalue()
    
    def _load_font(
        self,
        font_info: Dict,
        target_height: int
    ) -> ImageFont.FreeTypeFont:
        """
        Load font file and determine appropriate size
        
        Args:
            font_info: Font metadata
            target_height: Target text height in pixels
            
        Returns:
            PIL Font object
        """
        # Find font file
        font_id = font_info.get('font_id', 'roboto').lower()
        font_path = self.font_files.get(font_id)
        
        if not font_path or not os.path.exists(font_path):
            logger.warning(f"Font {font_id} not found, using default")
            # Try to use default font
            try:
                return ImageFont.load_default()
            except:
                return ImageFont.truetype("/System/Library/Fonts/Helvetica.ttc", size=target_height)
        
        # Estimate font size from target height
        # This is approximate; proper sizing requires iterative fitting
        font_size = int(target_height * 0.8)  # Heuristic
        
        try:
            font = ImageFont.truetype(font_path, size=font_size)
            return font
        except Exception as e:
            logger.error(f"Failed to load font {font_path}: {str(e)}")
            return ImageFont.load_default()
    
    def extract_text_color(
        self,
        image_bytes: bytes,
        bbox: Dict[str, int]
    ) -> Tuple[int, int, int]:
        """
        Extract dominant text color from original image region
        
        Args:
            image_bytes: Original image
            bbox: Text bounding box
            
        Returns:
            RGB color tuple
        """
        try:
            image = Image.open(io.BytesIO(image_bytes)).convert('RGB')
            
            # Crop text region
            crop = image.crop((
                bbox['x'],
                bbox['y'],
                bbox['x'] + bbox['width'],
                bbox['y'] + bbox['height']
            ))
            
            # Get most common color (simple approach)
            # TODO: Use more sophisticated color extraction
            colors = crop.getcolors(maxcolors=1000000)
            if colors:
                # Sort by frequency
                colors.sort(key=lambda x: x[0], reverse=True)
                # Return most common color
                return colors[0][1]
            
            return (0, 0, 0)  # Default to black
            
        except Exception as e:
            logger.error(f"Color extraction failed: {str(e)}")
            return (0, 0, 0)
