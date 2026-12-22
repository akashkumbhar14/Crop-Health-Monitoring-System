import numpy as np


def normalize_input(sharpened, mode):
    """The original classifier was trained with an extra division by 255."""
    rgb = np.asarray(sharpened, dtype=np.float32)
    if mode == "legacy":
        return rgb / 255.0
    if mode != "densenet":
        raise ValueError("Unknown input normalization")
    mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
    return (np.clip(rgb, 0, 1) - mean) / std
