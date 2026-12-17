"""Django Channels WebSocket consumers for live CloudNotify delivery updates."""

import hmac
from urllib.parse import parse_qs

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from django.contrib.auth import get_user_model
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import AccessToken

from apps.applications.models import Application, hash_api_key

from .realtime import ADMIN_WS_GROUP, app_ws_group

User = get_user_model()


@database_sync_to_async
def _resolve_jwt_admin(raw_token: str):
    """Validate a SimpleJWT access token and return an active ADMIN/staff user or None."""
    try:
        token = AccessToken(raw_token)
        user_id = token.get("user_id")
        if not user_id:
            return None
        user = User.objects.filter(id=user_id, is_active=True).first()
        if user and (user.is_superuser or user.is_staff or user.role == "ADMIN"):
            return user
    except TokenError:
        return None
    return None


@database_sync_to_async
def _resolve_api_key_app(raw_key: str) -> Application | None:
    """Validate an application API key via SHA-256 digest and return active Application."""
    if not raw_key:
        return None
    digest = hash_api_key(raw_key)
    app = Application.objects.filter(api_key_hash=digest, is_active=True).first()
    if app and hmac.compare_digest(app.api_key_hash, digest):
        return app
    return None


class NotificationStreamConsumer(AsyncJsonWebsocketConsumer):
    """Authenticated, tenant-isolated WebSocket stream for live delivery events."""

    groups_joined: list[str]

    async def connect(self) -> None:
        self.groups_joined = []
        query_params = parse_qs(self.scope.get("query_string", b"").decode("utf-8"))
        headers = dict(self.scope.get("headers", []))

        token = (query_params.get("token") or [""])[0].strip()
        api_key = (query_params.get("api_key") or [""])[0].strip()

        if not api_key and b"x-api-key" in headers:
            api_key = headers[b"x-api-key"].decode("utf-8").strip()

        if not token and b"authorization" in headers:
            auth_val = headers[b"authorization"].decode("utf-8").strip()
            parts = auth_val.split(None, 1)
            if len(parts) == 2:
                scheme, val = parts[0].lower(), parts[1].strip()
                if scheme == "bearer" and not val.startswith("cn_live_"):
                    token = val
                elif scheme in ("apikey", "api-key") or val.startswith("cn_live_"):
                    api_key = val

        scope_label = ""
        if token:
            user = await _resolve_jwt_admin(token)
            if user is None:
                await self.close(code=4001)
                return
            self.groups_joined.append(ADMIN_WS_GROUP)
            scope_label = "admin"
        elif api_key:
            app = await _resolve_api_key_app(api_key)
            if app is None:
                await self.close(code=4001)
                return
            self.groups_joined.append(app_ws_group(app.id))
            scope_label = f"application:{app.id}"
        else:
            await self.close(code=4001)
            return

        for group in self.groups_joined:
            await self.channel_layer.group_add(group, self.channel_name)

        await self.accept()
        await self.send_json({"type": "connection.ready", "scope": scope_label})

    async def disconnect(self, close_code: int) -> None:
        for group in getattr(self, "groups_joined", []):
            await self.channel_layer.group_discard(group, self.channel_name)

    async def receive_json(self, content: dict, **kwargs) -> None:
        if content.get("action") == "ping":
            await self.send_json({"type": "pong"})

    async def delivery_update(self, event: dict) -> None:
        """Forward delivery status updates from Redis Pub/Sub to WebSocket client."""
        await self.send_json(event["payload"])
