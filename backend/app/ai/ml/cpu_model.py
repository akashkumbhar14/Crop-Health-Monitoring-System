"""Inference for the bundled DenseNet201 classifier, using NumPy and HDF5."""
import h5py
import numpy as np
from numpy.lib.stride_tricks import sliding_window_view
from threadpoolctl import threadpool_limits


def windows(image, size, stride):
    patches = sliding_window_view(image, (size, size), axis=(0, 1))
    return patches[::stride, ::stride].transpose(0, 1, 3, 4, 2)


def convolution(x, kernel, stride=1):
    size = kernel.shape[0]
    if size == 1:
        return x @ kernel[0, 0]
    pad = size // 2
    patches = windows(np.pad(x, ((pad, pad), (pad, pad), (0, 0))), size, stride)
    return patches.reshape(*patches.shape[:2], -1) @ kernel.reshape(-1, kernel.shape[-1])


class CpuDenseNet:
    def __init__(self, path):
        self.weights = {}
        with h5py.File(path, "r") as model:
            for group in ("densenet201", "dense", "dense_1", "dense_2"):
                for layer, params in model["model_weights"][group].items():
                    self.weights[layer] = {name: value[()] for name, value in params.items()}

    def normalize(self, x, layer):
        params = self.weights[layer]
        scale = params["gamma"] / np.sqrt(params["moving_variance"] + 1.001e-5)
        return np.maximum(0, (x - params["moving_mean"]) * scale + params["beta"])

    def conv(self, x, layer, stride=1):
        return convolution(x, self.weights[layer]["kernel"], stride)

    def predict(self, image, verbose=0):
        with threadpool_limits(limits=1, user_api="blas"):
            return self.forward(image[0].astype(np.float32))[None, :]

    def forward(self, image):
        x = self.normalize(self.conv(image, "conv1_conv", 2), "conv1_bn")
        x = windows(np.pad(x, ((1, 1), (1, 1), (0, 0))), 3, 2).max(axis=(2, 3))
        for stage, blocks in enumerate((6, 12, 48, 32), start=2):
            for index in range(1, blocks + 1):
                name = f"conv{stage}_block{index}_"
                y = self.conv(self.normalize(x, name + "0_bn"), name + "1_conv")
                y = self.conv(self.normalize(y, name + "1_bn"), name + "2_conv")
                x = np.concatenate((x, y), axis=-1)
            if stage < 5:
                name = f"pool{stage}_"
                x = self.conv(self.normalize(x, name + "bn"), name + "conv")
                x = windows(x, 2, 2).mean(axis=(2, 3))
        x = self.normalize(x, "bn").mean(axis=(0, 1))
        for layer in ("dense", "dense_1", "dense_2"):
            params = self.weights[layer]
            x = x @ params["kernel"] + params["bias"]
            if layer != "dense_2":
                x = np.maximum(0, x)
        scores = np.exp(x - x.max())
        return scores / scores.sum()
