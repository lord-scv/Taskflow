from django.contrib import admin
from .models import Column

@admin.register(Column)
class ColumnAdmin(admin.ModelAdmin):
    list_display = ['name', 'project', 'position', 'wip_limit']
    list_filter = ['project']
