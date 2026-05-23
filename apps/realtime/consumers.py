import json
from channels.generic.websocket import AsyncWebsocketConsumer
from channels.db import database_sync_to_async
from django.utils import timezone


class BoardConsumer(AsyncWebsocketConsumer):
    async def connect(self):
        self.project_slug = self.scope['url_route']['kwargs']['project_slug']
        self.room_group_name = f'board_{self.project_slug}'
        self.user = self.scope.get('user')

        if not self.user or not self.user.is_authenticated:
            await self.close(code=4001)
            return

        # Check membership
        is_member = await self.check_membership()
        if not is_member:
            await self.close(code=4003)
            return

        await self.channel_layer.group_add(self.room_group_name, self.channel_name)
        await self.accept()

        # Broadcast presence
        await self.channel_layer.group_send(
            self.room_group_name,
            {
                'type': 'user_presence',
                'payload': {
                    'event': 'join',
                    'user': {
                        'id': str(self.user.id),
                        'name': self.user.full_name,
                        'initials': self.user.get_initials(),
                    }
                },
                'timestamp': timezone.now().isoformat()
            }
        )

    async def disconnect(self, close_code):
        if hasattr(self, 'room_group_name'):
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    'type': 'user_presence',
                    'payload': {
                        'event': 'leave',
                        'user': {'id': str(self.user.id) if self.user else None}
                    },
                    'timestamp': timezone.now().isoformat()
                }
            )
            await self.channel_layer.group_discard(self.room_group_name, self.channel_name)

    async def receive(self, text_data):
        try:
            data = json.loads(text_data)
            event_type = data.get('type')
            payload = data.get('payload', {})

            # Broadcast to entire group
            await self.channel_layer.group_send(
                self.room_group_name,
                {
                    'type': event_type.replace('.', '_'),
                    'payload': payload,
                    'actor': {
                        'id': str(self.user.id),
                        'name': self.user.full_name,
                    },
                    'timestamp': timezone.now().isoformat()
                }
            )
        except (json.JSONDecodeError, AttributeError):
            pass

    # ---- Event Handlers ----

    async def task_moved(self, event):
        await self.send(text_data=json.dumps({'type': 'task.moved', **event}))

    async def task_created(self, event):
        await self.send(text_data=json.dumps({'type': 'task.created', **event}))

    async def task_updated(self, event):
        await self.send(text_data=json.dumps({'type': 'task.updated', **event}))

    async def task_deleted(self, event):
        await self.send(text_data=json.dumps({'type': 'task.deleted', **event}))

    async def column_created(self, event):
        await self.send(text_data=json.dumps({'type': 'column.created', **event}))

    async def column_updated(self, event):
        await self.send(text_data=json.dumps({'type': 'column.updated', **event}))

    async def column_reordered(self, event):
        await self.send(text_data=json.dumps({'type': 'column.reordered', **event}))

    async def comment_added(self, event):
        await self.send(text_data=json.dumps({'type': 'comment.added', **event}))

    async def user_presence(self, event):
        await self.send(text_data=json.dumps({'type': 'user.presence', **event}))

    # ---- DB Helpers ----

    @database_sync_to_async
    def check_membership(self):
        from apps.projects.models import Project, ProjectMember
        try:
            project = Project.objects.get(slug=self.project_slug)
            return ProjectMember.objects.filter(project=project, user=self.user).exists()
        except Project.DoesNotExist:
            return False
