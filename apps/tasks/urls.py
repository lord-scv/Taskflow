from django.urls import path
from . import views

urlpatterns = [
    path('reorder/', views.reorder_tasks, name='tasks-reorder'),
    path('<uuid:task_id>/', views.task_detail, name='task-detail'),
    path('<uuid:task_id>/move/', views.move_task, name='task-move'),
    path('<uuid:task_id>/assignees/', views.task_assignees, name='task-assignees'),
    path('<uuid:task_id>/checklists/', views.task_checklists, name='task-checklists'),
    path('<uuid:task_id>/attachments/', views.upload_attachment, name='task-attachments'),
    path('checklists/<uuid:checklist_id>/items/', views.add_checklist_item, name='checklist-items'),
    path('checklist-items/<uuid:item_id>/', views.update_checklist_item, name='checklist-item-update'),
    path('labels/', views.labels_list, name='labels-list'),
]
