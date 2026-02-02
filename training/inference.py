"""
Font Model Inference

Load trained model and perform font detection on image crops.
"""

import torch
import torch.nn as nn
from torchvision import transforms
from PIL import Image
import json
import os
from pathlib import Path
import logging
from typing import List, Dict
import sys

# Import model architecture
from train_font_model import FontEmbeddingModel

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class FontInference:
    """Font detection inference"""
    
    def __init__(
        self,
        model_path: str,
        font_index_path: str = None
    ):
        self.device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
        logger.info(f"Using device: {self.device}")
        
        # Load model
        checkpoint = torch.load(model_path, map_location=self.device)
        num_classes = checkpoint['num_classes']
        
        self.model = FontEmbeddingModel(num_classes=num_classes)
        self.model.load_state_dict(checkpoint['model_state_dict'])
        self.model = self.model.to(self.device)
        self.model.eval()
        
        logger.info(f"Model loaded from {model_path}")
        logger.info(f"Val Accuracy: {checkpoint.get('val_acc', 'N/A'):.2f}%")
        
        # Load font index
        self.font_index = self._load_font_index(font_index_path)
        
        # Image preprocessing
        self.transform = transforms.Compose([
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize(
                mean=[0.485, 0.456, 0.406],
                std=[0.229, 0.224, 0.225]
            )
        ])
    
    def _load_font_index(self, index_path: str = None) -> Dict:
        """Load font ID to metadata mapping"""
        if index_path and os.path.exists(index_path):
            with open(index_path, 'r') as f:
                return json.load(f)
        
        # If no index, create placeholder
        logger.warning("No font index provided, using placeholder")
        return {}
    
    def predict(
        self,
        image_path: str,
        top_k: int = 5
    ) -> List[Dict]:
        """
        Predict font from image
        
        Args:
            image_path: Path to image crop
            top_k: Number of top predictions to return
            
        Returns:
            List of predictions with confidence scores
        """
        # Load and preprocess image
        image = Image.open(image_path).convert('RGB')
        input_tensor = self.transform(image).unsqueeze(0).to(self.device)
        
        # Inference
        with torch.no_grad():
            logits = self.model(input_tensor)
            probabilities = torch.softmax(logits, dim=1)
        
        # Get top-k predictions
        top_probs, top_indices = probabilities.topk(top_k, dim=1)
        
        predictions = []
        for prob, idx in zip(top_probs[0], top_indices[0]):
            font_id = idx.item()
            confidence = prob.item()
            
            # Get font metadata
            font_info = self.font_index.get(str(font_id), {
                'family': f'Font_{font_id}',
                'weight': 400,
                'style': 'normal'
            })
            
            predictions.append({
                'font_id': font_id,
                'family': font_info.get('family', f'Font_{font_id}'),
                'weight': font_info.get('weight', 400),
                'style': font_info.get('style', 'normal'),
                'confidence': confidence
            })
        
        return predictions


def test_inference(model_path: str, test_image: str):
    """Test inference on a single image"""
    
    inference = FontInference(model_path)
    
    logger.info(f"\nTesting on: {test_image}")
    predictions = inference.predict(test_image, top_k=5)
    
    logger.info("\nTop 5 Predictions:")
    for i, pred in enumerate(predictions, 1):
        logger.info(
            f"{i}. {pred['family']} (weight: {pred['weight']}, "
            f"style: {pred['style']}) - Confidence: {pred['confidence']:.2%}"
        )


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("Usage: python inference.py <model_path> <test_image>")
        sys.exit(1)
    
    model_path = sys.argv[1]
    test_image = sys.argv[2]
    
    test_inference(model_path, test_image)
