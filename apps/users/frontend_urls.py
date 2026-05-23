from django.urls import path
from django.shortcuts import render


def index(request, path=''):
    """SPA shell — serves index.html for all frontend routes."""
    return render(request, 'index.html')


urlpatterns = [
    path('', index, name='index'),
    path('<path:path>', index, name='spa-catchall'),
]
