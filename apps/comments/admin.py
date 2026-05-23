from django.contrib import admin
from .models import Comment, CommentReaction

@admin.register(Comment)
class CommentAdmin(admin.ModelAdmin):
    list_display = ['author', 'task', 'is_edited', 'is_deleted', 'created_at']
    list_filter = ['is_deleted', 'is_edited']
