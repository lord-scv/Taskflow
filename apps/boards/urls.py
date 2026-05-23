from django.urls import path
from . import views

urlpatterns = [
    path('columns/<uuid:column_id>/', views.column_detail, name='column-detail'),
    path('columns/reorder/', views.reorder_columns, name='columns-reorder'),
]
