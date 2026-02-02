"""
Font Detection Model Training

Trains a ResNet-based model to classify fonts from image crops.
Uses contrastive learning or classification depending on configuration.
"""

import torch
import torch.nn as nn
import torch.optim as optim
from torch.utils.data import Dataset, DataLoader
from torchvision import models, transforms
from PIL import Image
import json
import os
from pathlib import Path
import logging
from typing import Dict, Tuple
from tqdm import tqdm

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class FontDataset(Dataset):
    """Dataset for font images"""
    
    def __init__(self, dataset_dir: str, transform=None):
        self.dataset_dir = Path(dataset_dir)
        self.transform = transform
        
        # Load metadata
        metadata_path = self.dataset_dir / 'metadata.json'
        with open(metadata_path, 'r') as f:
            self.metadata = json.load(f)
        
        logger.info(f"Loaded {len(self.metadata)} samples")
    
    def __len__(self):
        return len(self.metadata)
    
    def __getitem__(self, idx) -> Tuple[torch.Tensor, int]:
        item = self.metadata[idx]
        
        # Load image
        image_path = self.dataset_dir / 'images' / item['image']
        image = Image.open(image_path).convert('RGB')
        
        if self.transform:
            image = self.transform(image)
        
        # Return image and font class ID
        font_id = item['font_id']
        
        return image, font_id


class FontEmbeddingModel(nn.Module):
    """ResNet50-based font embedding model"""
    
    def __init__(self, num_classes: int, embedding_dim: int = 512):
        super().__init__()
        
        # Load pretrained ResNet50
        self.backbone = models.resnet50(weights=models.ResNet50_Weights.IMAGENET1K_V1)
        
        # Replace final layer
        in_features = self.backbone.fc.in_features
        self.backbone.fc = nn.Linear(in_features, embedding_dim)
        
        # Classification head
        self.classifier = nn.Linear(embedding_dim, num_classes)
        
        logger.info(f"Model initialized: {num_classes} classes, {embedding_dim}-d embeddings")
    
    def forward(self, x, return_embedding=False):
        # Get embedding
        embedding = self.backbone(x)
        
        if return_embedding:
            return embedding
        
        # Classification
        logits = self.classifier(embedding)
        return logits


class FontModelTrainer:
    """Trainer for font detection model"""
    
    def __init__(
        self,
        dataset_dir: str,
        output_dir: str = './training/models',
        batch_size: int = 32,
        num_epochs: int = 50,
        learning_rate: float = 0.001
    ):
        self.dataset_dir = dataset_dir
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(parents=True, exist_ok=True)
        
        self.batch_size = batch_size
        self.num_epochs = num_epochs
        self.learning_rate = learning_rate
        
        self.device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
        logger.info(f"Using device: {self.device}")
        
        # Data transforms
        self.transform = transforms.Compose([
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize(
                mean=[0.485, 0.456, 0.406],
                std=[0.229, 0.224, 0.225]
            )
        ])
    
    def prepare_data(self, train_split: float = 0.8):
        """Prepare train/val datasets"""
        
        # Load full dataset
        full_dataset = FontDataset(self.dataset_dir, transform=self.transform)
        
        # Split into train/val
        train_size = int(train_split * len(full_dataset))
        val_size = len(full_dataset) - train_size
        
        train_dataset, val_dataset = torch.utils.data.random_split(
            full_dataset,
            [train_size, val_size]
        )
        
        # Create dataloaders
        self.train_loader = DataLoader(
            train_dataset,
            batch_size=self.batch_size,
            shuffle=True,
            num_workers=4
        )
        
        self.val_loader = DataLoader(
            val_dataset,
            batch_size=self.batch_size,
            shuffle=False,
            num_workers=4
        )
        
        # Get number of classes
        self.num_classes = len(set(item['font_id'] for item in full_dataset.metadata))
        
        logger.info(f"Train: {train_size}, Val: {val_size}, Classes: {self.num_classes}")
    
    def train(self):
        """Train the model"""
        
        # Initialize model
        model = FontEmbeddingModel(num_classes=self.num_classes)
        model = model.to(self.device)
        
        # Loss and optimizer
        criterion = nn.CrossEntropyLoss()
        optimizer = optim.Adam(model.parameters(), lr=self.learning_rate)
        scheduler = optim.lr_scheduler.StepLR(optimizer, step_size=10, gamma=0.1)
        
        best_val_acc = 0.0
        
        for epoch in range(self.num_epochs):
            logger.info(f"\nEpoch {epoch+1}/{self.num_epochs}")
            
            # Train
            train_loss, train_acc = self._train_epoch(model, criterion, optimizer)
            
            # Validate
            val_loss, val_acc = self._validate(model, criterion)
            
            # Learning rate schedule
            scheduler.step()
            
            logger.info(
                f"Train Loss: {train_loss:.4f}, Train Acc: {train_acc:.2f}% | "
                f"Val Loss: {val_loss:.4f}, Val Acc: {val_acc:.2f}%"
            )
            
            # Save best model
            if val_acc > best_val_acc:
                best_val_acc = val_acc
                self._save_model(model, epoch, val_acc)
                logger.info(f"✓ New best model saved (Val Acc: {val_acc:.2f}%)")
        
        logger.info(f"\nTraining complete! Best Val Acc: {best_val_acc:.2f}%")
    
    def _train_epoch(self, model, criterion, optimizer):
        """Train for one epoch"""
        model.train()
        
        total_loss = 0.0
        correct = 0
        total = 0
        
        pbar = tqdm(self.train_loader, desc="Training")
        
        for images, labels in pbar:
            images = images.to(self.device)
            labels = labels.to(self.device)
            
            # Forward
            optimizer.zero_grad()
            outputs = model(images)
            loss = criterion(outputs, labels)
            
            # Backward
            loss.backward()
            optimizer.step()
            
            # Metrics
            total_loss += loss.item()
            _, predicted = outputs.max(1)
            total += labels.size(0)
            correct += predicted.eq(labels).sum().item()
            
            pbar.set_postfix({'loss': loss.item(), 'acc': 100. * correct / total})
        
        return total_loss / len(self.train_loader), 100. * correct / total
    
    def _validate(self, model, criterion):
        """Validate the model"""
        model.eval()
        
        total_loss = 0.0
        correct = 0
        total = 0
        
        with torch.no_grad():
            for images, labels in tqdm(self.val_loader, desc="Validation"):
                images = images.to(self.device)
                labels = labels.to(self.device)
                
                outputs = model(images)
                loss = criterion(outputs, labels)
                
                total_loss += loss.item()
                _, predicted = outputs.max(1)
                total += labels.size(0)
                correct += predicted.eq(labels).sum().item()
        
        return total_loss / len(self.val_loader), 100. * correct / total
    
    def _save_model(self, model, epoch, val_acc):
        """Save model checkpoint"""
        checkpoint = {
            'epoch': epoch,
            'model_state_dict': model.state_dict(),
            'val_acc': val_acc,
            'num_classes': self.num_classes,
        }
        
        path = self.output_dir / f'font_model_best.pth'
        torch.save(checkpoint, path)


if __name__ == "__main__":
    trainer = FontModelTrainer(
        dataset_dir='./training/dataset',
        output_dir='./training/models',
        batch_size=32,
        num_epochs=50
    )
    
    trainer.prepare_data()
    trainer.train()
