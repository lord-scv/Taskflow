from rest_framework import serializers
from apps.users.serializers import UserSerializer
from .models import Task, Label, Checklist, ChecklistItem, Attachment, TaskActivity


class LabelSerializer(serializers.ModelSerializer):
    class Meta:
        model = Label
        fields = ['id', 'name', 'color']


class ChecklistItemSerializer(serializers.ModelSerializer):
    assigned_to = UserSerializer(read_only=True)

    class Meta:
        model = ChecklistItem
        fields = ['id', 'text', 'is_checked', 'position', 'assigned_to', 'due_date']


class ChecklistSerializer(serializers.ModelSerializer):
    items = ChecklistItemSerializer(many=True, read_only=True)
    progress = serializers.SerializerMethodField()

    class Meta:
        model = Checklist
        fields = ['id', 'title', 'position', 'items', 'progress']

    def get_progress(self, obj):
        return obj.progress


class AttachmentSerializer(serializers.ModelSerializer):
    uploaded_by = UserSerializer(read_only=True)
    is_image = serializers.SerializerMethodField()
    url = serializers.SerializerMethodField()

    class Meta:
        model = Attachment
        fields = ['id', 'filename', 'file_size', 'mime_type', 'is_image', 'url', 'uploaded_by', 'uploaded_at']

    def get_is_image(self, obj):
        return obj.is_image

    def get_url(self, obj):
        request = self.context.get('request')
        if obj.file and request:
            return request.build_absolute_uri(obj.file.url)
        return None


class TaskActivitySerializer(serializers.ModelSerializer):
    actor = UserSerializer(read_only=True)

    class Meta:
        model = TaskActivity
        fields = ['id', 'actor', 'action', 'old_value', 'new_value', 'created_at']


class TaskCardSerializer(serializers.ModelSerializer):
    """Lightweight serializer for board card display."""
    assignees = UserSerializer(many=True, read_only=True)
    labels = LabelSerializer(many=True, read_only=True)
    comment_count = serializers.SerializerMethodField()
    attachment_count = serializers.SerializerMethodField()
    checklist_progress = serializers.SerializerMethodField()
    is_overdue = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = [
            'id', 'title', 'priority', 'position', 'due_date', 'is_completed',
            'assignees', 'labels', 'comment_count', 'attachment_count', 'checklist_progress', 'is_overdue'
        ]

    def get_comment_count(self, obj):
        return obj.comments.filter(is_deleted=False).count()

    def get_attachment_count(self, obj):
        return obj.attachments.count()

    def get_checklist_progress(self, obj):
        checklists = obj.checklists.all()
        total = sum(c.items.count() for c in checklists)
        checked = sum(c.items.filter(is_checked=True).count() for c in checklists)
        return {'checked': checked, 'total': total}

    def get_is_overdue(self, obj):
        if obj.due_date and not obj.is_completed:
            from django.utils import timezone
            return obj.due_date < timezone.now()
        return False


class TaskDetailSerializer(serializers.ModelSerializer):
    """Full serializer for task detail modal."""
    assignees = UserSerializer(many=True, read_only=True)
    labels = LabelSerializer(many=True, read_only=True)
    checklists = ChecklistSerializer(many=True, read_only=True)
    attachments = AttachmentSerializer(many=True, read_only=True)
    activities = TaskActivitySerializer(many=True, read_only=True)
    created_by = UserSerializer(read_only=True)
    subtasks = serializers.SerializerMethodField()
    column_name = serializers.SerializerMethodField()
    is_overdue = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = [
            'id', 'title', 'description', 'priority', 'position', 'due_date', 'start_date',
            'estimated_hours', 'logged_hours', 'is_completed', 'column', 'column_name',
            'assignees', 'labels', 'checklists', 'attachments', 'activities',
            'created_by', 'created_at', 'updated_at', 'parent_task', 'subtasks', 'is_overdue'
        ]

    def get_subtasks(self, obj):
        return TaskCardSerializer(obj.subtasks.all(), many=True, context=self.context).data

    def get_column_name(self, obj):
        return obj.column.name if obj.column else None

    def get_is_overdue(self, obj):
        if obj.due_date and not obj.is_completed:
            from django.utils import timezone
            return obj.due_date < timezone.now()
        return False
