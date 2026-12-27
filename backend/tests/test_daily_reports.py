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
            {"date": "2026-01-02", "ndvi": .5}, {"date": "2026-01-01", "ndvi": .8}]}])
        self.assertTrue(rows[0]["declined"])
        for language in ("english", "marathi", "hindi", "telugu", "kannada", "punjabi"):
            self.assertIn("123456", sms_code("123456", language))
