from datetime import datetime, timezone
import unittest
from app.jobs.daily_reports import contact, report_rows
from app.core.sms_messages import sms_code


class ReportsTests(unittest.TestCase):
    def test_contact(self):
        self.assertEqual(contact({"email": "a@example.org", "email_verified": True}), ("email", "a@example.org"))
        self.assertEqual(contact({"phone": "+919876543210"}), ("sms", "+919876543210"))
        self.assertIsNone(contact({"email": "a@example.org"}))

    def test_report_and_language(self):
        rows = report_rows([{"name": "North", "readings": [
            {"date": "2026-01-02", "ndvi": .5}, {"date": "2026-01-01", "ndvi": .8}]}], datetime(2026, 1, 3, tzinfo=timezone.utc))
        self.assertTrue(rows[0]["declined"])
        for language in ("english", "marathi", "hindi", "telugu", "kannada", "punjabi"):
            self.assertIn("123456", sms_code("123456", language))

    def test_comparison_window_and_thousandths(self):
        now = datetime(2026, 2, 1, tzinfo=timezone.utc)

        def report(*pairs):
            readings = [{"date": date, "ndvi": score} for date, score in pairs]
            return report_rows([{"name": "West", "readings": readings}], now)[0]

        old = ("2026-01-01", .9)
        today = ("2026-02-01", .1)
        first = ("2026-01-02", .7)
        latest = ("2026-01-31", .55)
        self.assertIsNone(report(old, today)["reading"])
        self.assertEqual(report(old, latest, today)["trend"], "unknown")
        self.assertEqual(report(first, today, latest)["trend"], "declining")
        self.assertEqual(report(first, ("2026-01-31", .551))["trend"], "stable")
        self.assertEqual(report(first, ("2026-01-31", .85))["trend"], "improving")
