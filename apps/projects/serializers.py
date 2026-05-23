from rest_framework import serializers
from apps.users.serializers import UserSerializer
from .models import Project, ProjectMember, ProjectInvite


class ProjectMemberSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)

    class Meta:
        model = ProjectMember
        fields = ['id', 'user', 'role', 'joined_at']
        read_only_fields = ['id', 'joined_at']


class ProjectSerializer(serializers.ModelSerializer):
    created_by = UserSerializer(read_only=True)
    completion_percentage = serializers.SerializerMethodField()
    member_count = serializers.SerializerMethodField()
    my_role = serializers.SerializerMethodField()
    member_avatars = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = [
            'id', 'name', 'slug', 'description', 'color', 'start_date', 'due_date',
            'is_archived', 'visibility', 'created_by', 'completion_percentage',
            'member_count', 'my_role', 'member_avatars', 'created_at'
        ]
        read_only_fields = ['id', 'slug', 'created_at', 'created_by']

    def get_completion_percentage(self, obj):
        return obj.task_completion_percentage

    def get_member_count(self, obj):
        return obj.members.count()

    def get_my_role(self, obj):
        request = self.context.get('request')
        if request and request.user.is_authenticated:
            try:
                member = obj.members.get(user=request.user)
                return member.role
            except ProjectMember.DoesNotExist:
                return None
        return None

    def get_member_avatars(self, obj):
        request = self.context.get('request')
        members = obj.members.select_related('user').all()[:5]
        avatars = []
        for m in members:
            avatars.append({
                'id': str(m.user.id),
                'name': m.user.full_name,
                'initials': m.user.get_initials(),
                'avatar_url': request.build_absolute_uri(m.user.avatar.url) if m.user.avatar and request else None
            })
        return avatars


class ProjectCreateSerializer(serializers.ModelSerializer):
    workspace_slug = serializers.CharField(write_only=True)

    class Meta:
        model = Project
        fields = ['name', 'description', 'color', 'start_date', 'due_date', 'visibility', 'workspace_slug']
