from rest_framework import serializers
from .models import Column


class ColumnSerializer(serializers.ModelSerializer):
    task_count = serializers.SerializerMethodField()
    wip_status = serializers.SerializerMethodField()

    class Meta:
        model = Column
        fields = ['id', 'name', 'position', 'color', 'wip_limit', 'task_count', 'wip_status', 'created_at']
        read_only_fields = ['id', 'created_at']

    def get_task_count(self, obj):
        return obj.task_count

    def get_wip_status(self, obj):
        return obj.wip_status
