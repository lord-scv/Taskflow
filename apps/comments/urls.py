from django.urls import path
from . import views

urlpatterns = [
    path('<uuid:comment_id>/', views.comment_detail, name='comment-detail'),
    path('<uuid:comment_id>/reactions/', views.add_reaction, name='comment-reactions'),
]
