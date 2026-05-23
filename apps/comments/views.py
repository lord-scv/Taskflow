import re
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, NotFound
from apps.tasks.models import Task
from apps.projects.models import ProjectMember
from .models import Comment, CommentReaction
from .serializers import CommentSerializer


def extract_mentions(body, project):
    """Extract @mentioned usernames and return user objects."""
    mentioned = []
    pattern = r'@([\w.]+)'
    names = re.findall(pattern, body)
    for name in names:
        try:
            user = project.members.select_related('user').get(
                user__full_name__icontains=name.replace('.', ' ')
            ).user
            mentioned.append(user)
        except Exception:
            pass
    return mentioned


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def comment_list(request, task_id):
    try:
        task = Task.objects.select_related('project').get(id=task_id)
    except Task.DoesNotExist:
        raise NotFound('Task not found.')
    if not task.project.members.filter(user=request.user).exists():
        raise PermissionDenied('Access denied.')
    if request.method == 'GET':
        comments = task.comments.filter(parent__isnull=True, is_deleted=False).select_related('author').prefetch_related('reactions__user', 'replies__author', 'replies__reactions__user')
        return Response(CommentSerializer(comments, many=True, context={'request': request}).data)
    # POST
    role_qs = task.project.members.filter(user=request.user)
    if not role_qs.exists():
        raise PermissionDenied('Access denied.')
    body = request.data.get('body', '').strip()
    parent_id = request.data.get('parent_id')
    if not body:
        return Response({'error': 'Comment body is required.'}, status=400)
    parent = None
    if parent_id:
        try:
            parent = Comment.objects.get(id=parent_id, task=task)
        except Comment.DoesNotExist:
            raise NotFound('Parent comment not found.')
    comment = Comment.objects.create(
        task=task, author=request.user, body=body, parent=parent
    )
    # Handle @mentions
    mentioned_users = extract_mentions(body, task.project)
    for user in mentioned_users:
        if user != request.user:
            from apps.notifications.models import Notification
            Notification.objects.create(
                recipient=user, actor=request.user,
                type='mention', project=task.project, task=task, comment=comment
            )
    return Response(CommentSerializer(comment, context={'request': request}).data, status=201)


@api_view(['PATCH', 'DELETE'])
@permission_classes([IsAuthenticated])
def comment_detail(request, comment_id):
    try:
        comment = Comment.objects.select_related('task__project', 'author').get(id=comment_id)
    except Comment.DoesNotExist:
        raise NotFound('Comment not found.')
    project = comment.task.project
    if not project.members.filter(user=request.user).exists():
        raise PermissionDenied('Access denied.')
    is_author = comment.author == request.user
    try:
        my_role = project.members.get(user=request.user).role
    except ProjectMember.DoesNotExist:
        my_role = None
    if request.method == 'DELETE':
        if not is_author and my_role not in ['OWNER', 'ADMIN']:
            raise PermissionDenied('You cannot delete this comment.')
        comment.is_deleted = True
        comment.body = '[deleted]'
        comment.save()
        return Response(status=204)
    if not is_author:
        raise PermissionDenied('You can only edit your own comments.')
    body = request.data.get('body', '').strip()
    if body:
        comment.body = body
        comment.is_edited = True
        comment.save()
    return Response(CommentSerializer(comment, context={'request': request}).data)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def add_reaction(request, comment_id):
    try:
        comment = Comment.objects.select_related('task__project').get(id=comment_id)
    except Comment.DoesNotExist:
        raise NotFound('Comment not found.')
    if not comment.task.project.members.filter(user=request.user).exists():
        raise PermissionDenied('Access denied.')
    emoji = request.data.get('emoji', '')
    if not emoji:
        return Response({'error': 'Emoji is required.'}, status=400)
    reaction, created = CommentReaction.objects.get_or_create(
        comment=comment, user=request.user, emoji=emoji
    )
    if not created:
        reaction.delete()
        return Response({'toggled': 'off'})
    return Response({'toggled': 'on'})
