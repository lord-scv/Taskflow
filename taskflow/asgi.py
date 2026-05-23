"""
Taskflow ASGI config with Django Channels for WebSocket support.
"""
import os
from django.core.asgi import get_asgi_application
from channels.routing import ProtocolTypeRouter, URLRouter
from channels.security.websocket import AllowedHostsOriginValidator

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'taskflow.settings')

django_asgi_app = get_asgi_application()

from apps.realtime.middleware import JWTAuthMiddlewareStack
from apps.realtime import routing as realtime_routing

application = ProtocolTypeRouter({
    "http": django_asgi_app,
    "websocket": AllowedHostsOriginValidator(
        JWTAuthMiddlewareStack(
            URLRouter(realtime_routing.websocket_urlpatterns)
        )
    ),
})
