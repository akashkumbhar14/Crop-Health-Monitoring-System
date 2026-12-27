"""Run the local UI against disposable data with python preview.py."""

import os
import secrets
from contextlib import contextmanager
from unittest.mock import patch

import mongomock
import uvicorn


class PreviewCursor:
    """Adapt the cursor operations used by the list and pagination routes."""

    def __init__(self, cursor):
        self.cursor = cursor

    def sort(self, *args):
        self.cursor.sort(*args)
        return self

    def limit(self, size):
        self.cursor.limit(size)
        return self

    async def __aiter__(self):
        for row in self.cursor:
            yield row


class PreviewCollection:
    def __init__(self, collection):
        self.collection = collection

    def find(self, *args, **kwargs):
        return PreviewCursor(self.collection.find(*args, **kwargs))

    def __getattr__(self, name):
        # Motor awaits individual operations, while mongomock runs them synchronously.
        operation = getattr(self.collection, name)

        async def call(*args, **kwargs):
            return operation(*args, **kwargs)

        return call


class PreviewDatabase:
    def __init__(self):
        self.data = mongomock.MongoClient().preview

    def __getitem__(self, name):
        return PreviewCollection(self.data[name])

    __getattr__ = __getitem__


@contextmanager
def preview_app():
    from app import main
    from app.db import mongodb

    from app.schemas.farmer_schema import OTPSentResponse

    def preview_response(**values):
        return OTPSentResponse(**{**values, "delivery": "preview"})

    # Replace startup as well as get_db's backing store. No MongoDB client is opened.
    with (
        patch.multiple(main.settings, APP_ENV="local", OTP_PROVIDER="console", SECRET_KEY=secrets.token_urlsafe(48),
                       EXPERT_FARMER_IDS=""),
        patch.object(mongodb, "_db", PreviewDatabase()),
        patch.object(main, "connect_db", mongodb._create_indexes),
        patch.object(main, "close_db"),
        patch("app.core.otp.secrets") as phone_random,
        patch("app.core.email_otp.secrets") as email_random,
        patch("app.api.v1.routes.auth_routes.OTPSentResponse", side_effect=preview_response),
    ):
        phone_random.randbelow.return_value = email_random.randbelow.return_value = 123456
        yield main.app


if __name__ == "__main__":
    os.environ.update(APP_ENV="local", ALLOWED_ORIGINS="http://localhost:8081,http://localhost:8083")
    print("AgroAssist preview: use test details only. Local OTPs appear here. Data resets on exit.")
    with preview_app() as app:
        uvicorn.run(app, host="127.0.0.1", port=8000)
