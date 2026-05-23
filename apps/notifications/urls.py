from django.urls import path
from . import views

urlpatterns = [
    path('', views.notification_list, name='notification-list'),
    path('read-all/', views.mark_all_read, name='notifications-read-all'),
    path('<uuid:notification_id>/', views.mark_read, name='notification-read'),
]
