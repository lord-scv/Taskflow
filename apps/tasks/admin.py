from django.contrib import admin
from .models import Task, Label, Checklist, ChecklistItem, Attachment, TaskActivity

@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ['title', 'project', 'column', 'priority', 'is_completed', 'created_at']
    list_filter = ['priority', 'is_completed']
    search_fields = ['title']

@admin.register(Label)
class LabelAdmin(admin.ModelAdmin):
    list_display = ['name', 'workspace', 'color']
