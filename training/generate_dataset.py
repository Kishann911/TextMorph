"""
Font Dataset Generator

Downloads Google Fonts and generates synthetic training data with:
- Multiple sizes, weights, styles
- Various backgrounds (solid, gradients, textures, photos)
- Augmentations (noise, blur, rotation, lighting)

Output: Image dataset with metadata for training font detection model
"""

import os
import requests
import json
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np
from pathlib import Path
import logging
from typing import List, Dict, Tuple
import random

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class FontDatasetGenerator:
    """Generate synthetic font training dataset"""
    
    def __init__(
        self,
        output_dir: str = './dataset',
        fonts_dir: str = './fonts',
        google_fonts_api_key: str = None
    ):
        self.output_dir = Path(output_dir)
        self.fonts_dir = Path(fonts_dir)
        self.api_key = google_fonts_api_key
        
        # Create directories
        self.output_dir.mkdir(parents=True, exist_ok=True)
        self.fonts_dir.mkdir(parents=True, exist_ok=True)
        (self.output_dir / 'images').mkdir(exist_ok=True)
        
        self.sample_texts = [
            'The quick brown fox',
            'ABCDEFGHIJKLM',
            'abcdefghijklm',
            '0123456789',
            'Hello World',
            'Typography',
            'Design',
        ]
        
        logger.info(f"Dataset generator initialized. Output: {self.output_dir}")
    
    def download_google_fonts(self, limit: int = 100) -> List[Dict]:
        """
        Download Google Fonts
        
        Args:
            limit: Maximum number of fonts to download
            
        Returns:
            List of font metadata
        """
        logger.info(f"Downloading up to {limit} Google Fonts...")
        
        # Get font list from Google Fonts API
        if self.api_key:
            url = f"https://www.googleapis.com/webfonts/v1/webfonts?key={self.api_key}"
            response = requests.get(url)
            fonts_data = response.json()
            fonts = fonts_data.get('items', [])[:limit]
        else:
            # Use a curated list of popular fonts
            fonts = self._get_popular_fonts()[:limit]
        
        downloaded_fonts = []
        
        for i, font in enumerate(fonts):
            try:
                font_family = font['family']
                logger.info(f"[{i+1}/{len(fonts)}] Downloading {font_family}...")
                
                # Download regular variant
                if 'files' in font and 'regular' in font['files']:
                    font_url = font['files']['regular']
                    font_path = self.fonts_dir / f"{font_family.replace(' ', '_')}.ttf"
                    
                    if not font_path.exists():
                        font_response = requests.get(font_url)
                        with open(font_path, 'wb') as f:
                            f.write(font_response.content)
                    
                    downloaded_fonts.append({
                        'family': font_family,
                        'path': str(font_path),
                        'variants': font.get('variants', ['regular'])
                    })
                
            except Exception as e:
                logger.error(f"Failed to download {font.get('family', 'unknown')}: {e}")
        
        logger.info(f"Downloaded {len(downloaded_fonts)} fonts")
        return downloaded_fonts
    
    def _get_popular_fonts(self) -> List[Dict]:
        """Fallback list of popular Google Fonts"""
        popular = [
            'Roboto', 'Open Sans', 'Lato', 'Montserrat', 'Oswald',
            'Source Sans Pro', 'Raleway', 'PT Sans', 'Merriweather', 'Ubuntu',
            'Playfair Display', 'Poppins', 'Nunito', 'Mukta', 'Rubik',
            'Work Sans', 'Noto Sans', 'Fira Sans', 'Quicksand', 'Karla'
        ]
        
        return [
            {
                'family': name,
                'files': {
                    'regular': f'https://github.com/google/fonts/raw/main/ofl/{name.lower().replace(" ", "")}/{name.replace(" ", "")}-Regular.ttf'
                }
            }
            for name in popular
        ]
    
    def generate_dataset(
        self,
        fonts: List[Dict],
        samples_per_font: int = 50,
        image_size: Tuple[int, int] = (224, 224)
    ):
        """
        Generate synthetic training images
        
        Args:
            fonts: List of font metadata
            samples_per_font: Number of variations per font
            image_size: Output image size
        """
        logger.info(f"Generating {samples_per_font} samples for {len(fonts)} fonts...")
        
        metadata = []
        total_samples = len(fonts) * samples_per_font
        count = 0
        
        for font_idx, font in enumerate(fonts):
            font_path = font['path']
            
            if not os.path.exists(font_path):
                logger.warning(f"Font file not found: {font_path}")
                continue
            
            for sample_idx in range(samples_per_font):
                try:
                    # Generate sample
                    image, params = self._generate_sample(
                        font_path,
                        font['family'],
                        image_size
                    )
                    
                    # Save image
                    image_filename = f"font_{font_idx:04d}_sample_{sample_idx:04d}.png"
                    image_path = self.output_dir / 'images' / image_filename
                    image.save(image_path)
                    
                    # Save metadata
                    metadata.append({
                        'image': image_filename,
                        'font_id': font_idx,
                        'font_family': font['family'],
                        **params
                    })
                    
                    count += 1
                    if count % 100 == 0:
                        logger.info(f"Generated {count}/{total_samples} samples")
                
                except Exception as e:
                    logger.error(f"Failed to generate sample for {font['family']}: {e}")
        
        # Save metadata
        metadata_path = self.output_dir / 'metadata.json'
        with open(metadata_path, 'w') as f:
            json.dump(metadata, f, indent=2)
        
        logger.info(f"Dataset generation complete! {count} samples saved to {self.output_dir}")
    
    def _generate_sample(
        self,
        font_path: str,
        font_family: str,
        image_size: Tuple[int, int]
    ) -> Tuple[Image.Image, Dict]:
        """Generate a single training sample with augmentations"""
        
        # Random parameters
        font_size = random.randint(20, 72)
        text = random.choice(self.sample_texts)
        
        # Create background
        bg_type = random.choice(['solid', 'gradient', 'noise', 'texture'])
        background = self._create_background(image_size, bg_type)
        
        # Load font
        try:
            font = ImageFont.truetype(font_path, font_size)
        except:
            logger.warning(f"Failed to load font {font_path}, using default")
            font = ImageFont.load_default()
        
        # Create image
        image = Image.new('RGB', image_size, (255, 255, 255))
        image.paste(background, (0, 0))
        draw = ImageDraw.Draw(image)
        
        # Random text color
        text_color = self._random_color()
        
        # Draw text (centered)
        bbox = draw.textbbox((0, 0), text, font=font)
        text_width = bbox[2] - bbox[0]
        text_height = bbox[3] - bbox[1]
        x = (image_size[0] - text_width) // 2
        y = (image_size[1] - text_height) // 2
        
        draw.text((x, y), text, font=font, fill=text_color)
        
        # Apply augmentations
        image, aug_params = self._apply_augmentations(image)
        
        params = {
            'font_size': font_size,
            'text': text,
            'background_type': bg_type,
            'text_color': text_color,
            **aug_params
        }
        
        return image, params
    
    def _create_background(
        self,
        size: Tuple[int, int],
        bg_type: str
    ) -> Image.Image:
        """Create background image"""
        
        if bg_type == 'solid':
            color = self._random_color()
            return Image.new('RGB', size, color)
        
        elif bg_type == 'gradient':
            return self._create_gradient(size)
        
        elif bg_type == 'noise':
            noise = np.random.randint(0, 256, (*size[::-1], 3), dtype=np.uint8)
            return Image.fromarray(noise)
        
        elif bg_type == 'texture':
            # Simple texture pattern
            base_color = self._random_color()
            img = Image.new('RGB', size, base_color)
            draw = ImageDraw.Draw(img)
            for _ in range(100):
                x = random.randint(0, size[0])
                y = random.randint(0, size[1])
                color = tuple(min(255, c + random.randint(-30, 30)) for c in base_color)
                draw.point((x, y), fill=color)
            return img.filter(ImageFilter.GaussianBlur(2))
        
        return Image.new('RGB', size, (255, 255, 255))
    
    def _create_gradient(self, size: Tuple[int, int]) -> Image.Image:
        """Create gradient background"""
        color1 = self._random_color()
        color2 = self._random_color()
        
        gradient = np.zeros((*size[::-1], 3), dtype=np.uint8)
        
        for i in range(size[1]):
            ratio = i / size[1]
            color = tuple(
                int(c1 * (1 - ratio) + c2 * ratio)
                for c1, c2 in zip(color1, color2)
            )
            gradient[i, :] = color
        
        return Image.fromarray(gradient)
    
    def _random_color(self) -> Tuple[int, int, int]:
        """Generate random RGB color"""
        return (
            random.randint(0, 255),
            random.randint(0, 255),
            random.randint(0, 255)
        )
    
    def _apply_augmentations(
        self,
        image: Image.Image
    ) -> Tuple[Image.Image, Dict]:
        """Apply random augmentations"""
        params = {}
        
        # Gaussian blur
        if random.random() < 0.3:
            blur_radius = random.uniform(0.5, 2.0)
            image = image.filter(ImageFilter.GaussianBlur(blur_radius))
            params['blur'] = blur_radius
        
        # Noise
        if random.random() < 0.4:
            noise_level = random.randint(5, 25)
            img_array = np.array(image)
            noise = np.random.normal(0, noise_level, img_array.shape)
            img_array = np.clip(img_array + noise, 0, 255).astype(np.uint8)
            image = Image.fromarray(img_array)
            params['noise'] = noise_level
        
        # Brightness adjustment
        if random.random() < 0.5:
            brightness = random.uniform(0.7, 1.3)
            img_array = np.array(image)
            img_array = np.clip(img_array * brightness, 0, 255).astype(np.uint8)
            image = Image.fromarray(img_array)
            params['brightness'] = brightness
        
        return image, params


if __name__ == "__main__":
    # Example usage
    generator = FontDatasetGenerator(
        output_dir='./training/dataset',
        fonts_dir='./training/fonts',
        google_fonts_api_key=os.getenv('GOOGLE_FONTS_API_KEY')
    )
    
    # Download fonts
    fonts = generator.download_google_fonts(limit=50)
    
    # Generate dataset
    generator.generate_dataset(fonts, samples_per_font=100)
