from rest_framework import serializers
from apps.users.serializers import UserSerializer
from .models import Comment, CommentReaction


class CommentReactionSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)

    class Meta:
        model = CommentReaction
        fields = ['id', 'user', 'emoji']


class CommentSerializer(serializers.ModelSerializer):
    author = UserSerializer(read_only=True)
    reactions = serializers.SerializerMethodField()
    reply_count = serializers.SerializerMethodField()
    replies = serializers.SerializerMethodField()

    class Meta:
        model = Comment
        fields = ['id', 'body', 'is_edited', 'is_deleted', 'author', 'parent', 'reactions', 'reply_count', 'replies', 'created_at', 'updated_at']
        read_only_fields = ['id', 'is_edited', 'is_deleted', 'created_at', 'updated_at']

    def get_reactions(self, obj):
        grouped = {}
        for r in obj.reactions.select_related('user').all():
            if r.emoji not in grouped:
                grouped[r.emoji] = {'emoji': r.emoji, 'count': 0, 'users': []}
            grouped[r.emoji]['count'] += 1
            grouped[r.emoji]['users'].append(r.user.full_name)
        return list(grouped.values())

    def get_reply_count(self, obj):
        if obj.parent_id:
            return 0
        return obj.replies.filter(is_deleted=False).count()

    def get_replies(self, obj):
        if obj.parent_id:
            return []
        replies = obj.replies.filter(is_deleted=False).select_related('author').prefetch_related('reactions__user')[:20]
        return CommentSerializer(replies, many=True, context=self.context).data
