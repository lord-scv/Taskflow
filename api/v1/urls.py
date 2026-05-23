from django.urls import path, include
from apps.boards.views import board_detail, create_column
from apps.tasks.views import task_list
from apps.comments.views import comment_list

urlpatterns = [
    path('auth/', include('apps.users.urls')),
    path('workspaces/', include('apps.workspaces.urls')),
    path('projects/', include('apps.projects.urls')),
    path('projects/<slug:project_slug>/board/', board_detail, name='board-detail'),
    path('projects/<slug:project_slug>/columns/', create_column, name='create-column'),
    path('projects/<slug:project_slug>/tasks/', task_list, name='task-list'),
    path('tasks/', include('apps.tasks.urls')),
    path('boards/', include('apps.boards.urls')),
    path('comments/', include('apps.comments.urls')),
    path('tasks/<uuid:task_id>/comments/', comment_list, name='comment-list'),
    path('notifications/', include('apps.notifications.urls')),
]
