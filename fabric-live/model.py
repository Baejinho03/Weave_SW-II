import torch
from torch import nn
from torchvision.models import EfficientNet_B0_Weights, efficientnet_b0
from torchvision.transforms import Compose, Normalize, Resize, ToTensor


IMAGE_SIZE = 160
CLASSES = {
    "cotton": "면",
    "cotton mixed": "면 혼방",
    "denim": "데님",
    "polyester": "폴리에스터",
    "silk": "실크",
    "viscose": "비스코스",
    "wool": "울",
}
COTTON_FAMILY = "cotton family"
CLASS_LABELS = {**CLASSES, COTTON_FAMILY: "면 계열"}

def build_transform(image_size=IMAGE_SIZE):
    return Compose([
        Resize((image_size, image_size)),
        ToTensor(),
        Normalize((0.485, 0.456, 0.406), (0.229, 0.224, 0.225)),
    ])


TRANSFORM = build_transform()


def build_backbone(pretrained=False):
    weights = EfficientNet_B0_Weights.DEFAULT if pretrained else None
    backbone = efficientnet_b0(weights=weights)
    backbone.classifier = nn.Identity()
    return backbone.eval().requires_grad_(False)


class FabricModel(nn.Module):
    def __init__(self, pretrained=False, classes=tuple(CLASSES)):
        super().__init__()
        self.backbone = build_backbone(pretrained)
        self.head = nn.Sequential(nn.Dropout(0.2), nn.Linear(1280, len(classes)))

    def forward(self, images):
        return self.head(self.backbone(images))
