import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from app.config import resolve_env_file


class EnvFileTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.local = self.root / ".env"
        self.reference = self.root / ".env.path"
        self.external = self.root / "other checkout" / ".env"
        self.external.parent.mkdir()
        self.external.write_text("APP_ENV=development", encoding="utf-8")

    def test_default_is_local(self):
        self.assertEqual(resolve_env_file(self.root), self.local)

    def test_empty_local_can_use_external_file(self):
        self.local.touch()
        self.reference.write_text(str(self.external), encoding="utf-8-sig")
        self.assertEqual(resolve_env_file(self.root), self.external)

    def test_local_settings_take_priority(self):
        self.local.write_text("OTP_PROVIDER=console", encoding="utf-8")
        self.reference.write_text(str(self.external), encoding="utf-8")
        self.assertEqual(resolve_env_file(self.root), self.local)

    def test_broken_reference_fails_with_setup_guidance(self):
        for path in ("", "../.env", str(self.root / "missing" / ".env"), str(self.reference)):
            with self.subTest(path=path):
                self.reference.write_text(path, encoding="utf-8")
                with self.assertRaisesRegex(RuntimeError, "env.path"):
                    resolve_env_file(self.root)
