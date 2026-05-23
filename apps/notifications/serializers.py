from rest_framework import serializers
from apps.users.serializers import UserSerializer
from .models import Notification


class NotificationSerializer(serializers.ModelSerializer):
    actor = UserSerializer(read_only=True)
    message = serializers.SerializerMethodField()
    project_slug = serializers.SerializerMethodField()
    task_id = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = ['id', 'type', 'message', 'actor', 'project_slug', 'task_id', 'is_read', 'created_at']

    def get_message(self, obj):
        return obj.get_message()

    def get_project_slug(self, obj):
        return obj.project.slug if obj.project else None

    def get_task_id(self, obj):
        return str(obj.task.id) if obj.task else None
