import unittest
import numpy as np
from app.ai.ml.preprocessing import normalize_input


class InputTests(unittest.TestCase):
    def test_legacy_weights_keep_their_scale(self):
        np.testing.assert_allclose(normalize_input([0, 1, 0], "legacy"), [0, 1/255, 0])

    def test_new_training_uses_imagenet_normalization(self):
        np.testing.assert_allclose(normalize_input([0.485, 0.456, 0.406], "densenet"), [0, 0, 0])
