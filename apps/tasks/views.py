from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, NotFound
from django.utils import timezone
from apps.projects.models import Project, ProjectMember
from apps.boards.models import Column
from .models import Task, TaskActivity, Checklist, ChecklistItem, Attachment, Label, TaskAssignee
from .serializers import TaskDetailSerializer, TaskCardSerializer, ChecklistSerializer, AttachmentSerializer, LabelSerializer


def get_project(slug, user):
    try:
        return Project.objects.get(slug=slug, members__user=user)
    except Project.DoesNotExist:
        raise NotFound('Project not found.')


def get_user_role(project, user):
    try:
        return project.members.get(user=user).role
    except ProjectMember.DoesNotExist:
        return None


def log_activity(task, actor, action, old_value='', new_value=''):
    TaskActivity.objects.create(
        task=task, actor=actor, action=action,
        old_value=str(old_value), new_value=str(new_value)
    )


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def task_list(request, project_slug):
    project = get_project(project_slug, request.user)
    if request.method == 'GET':
        qs = Task.objects.filter(project=project, parent_task__isnull=True).select_related('column', 'created_by').prefetch_related('assignees', 'labels')
        # Filtering
        priority = request.query_params.get('priority')
        if priority:
            qs = qs.filter(priority=priority.upper())
        assignee = request.query_params.get('assignee')
        if assignee:
            qs = qs.filter(assignees__id=assignee)
        column_id = request.query_params.get('column')
        if column_id:
            qs = qs.filter(column_id=column_id)
        completed = request.query_params.get('completed')
        if completed is not None:
            qs = qs.filter(is_completed=completed == 'true')
        return Response(TaskCardSerializer(qs.order_by('column__position', 'position'), many=True, context={'request': request}).data)
    # Create task
    role = get_user_role(project, request.user)
    if role == 'VIEWER':
        raise PermissionDenied('Viewers cannot create tasks.')
    column_id = request.data.get('column_id')
    try:
        column = Column.objects.get(id=column_id, project=project)
    except Column.DoesNotExist:
        # Use first column
        column = Column.objects.filter(project=project).first()
    max_pos = Task.objects.filter(column=column).count()
    task = Task.objects.create(
        project=project,
        column=column,
        title=request.data.get('title', 'New Task'),
        description=request.data.get('description', ''),
        priority=request.data.get('priority', 'NONE'),
        position=max_pos,
        created_by=request.user
    )
    log_activity(task, request.user, 'created', new_value=task.title)
    return Response(TaskDetailSerializer(task, context={'request': request}).data, status=201)


@api_view(['GET', 'PATCH', 'DELETE'])
@permission_classes([IsAuthenticated])
def task_detail(request, task_id):
    try:
        task = Task.objects.select_related('project', 'column', 'created_by', 'parent_task').prefetch_related('assignees', 'labels', 'checklists__items', 'attachments', 'activities__actor').get(id=task_id)
    except Task.DoesNotExist:
        raise NotFound('Task not found.')
    project = task.project
    if not project.members.filter(user=request.user).exists():
        raise PermissionDenied('Access denied.')
    role = get_user_role(project, request.user)
    if request.method == 'GET':
        return Response(TaskDetailSerializer(task, context={'request': request}).data)
    if request.method == 'DELETE':
        if role not in ['OWNER', 'ADMIN'] and task.created_by != request.user:
            raise PermissionDenied('You cannot delete this task.')
        task.delete()
        return Response(status=204)
    # PATCH
    can_edit = role in ['OWNER', 'ADMIN'] or task.created_by == request.user
    if not can_edit:
        raise PermissionDenied('You cannot edit this task.')
    updatable = ['title', 'description', 'priority', 'due_date', 'start_date', 'estimated_hours', 'logged_hours', 'is_completed', 'parent_task']
    for field in updatable:
        if field in request.data:
            old = getattr(task, field)
            setattr(task, field, request.data[field])
            log_activity(task, request.user, f'updated_{field}', old_value=old, new_value=request.data[field])
    task.save()
    return Response(TaskDetailSerializer(task, context={'request': request}).data)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def move_task(request, task_id):
    try:
        task = Task.objects.select_related('project', 'column').get(id=task_id)
    except Task.DoesNotExist:
        raise NotFound('Task not found.')
    project = task.project
    if not project.members.filter(user=request.user).exists():
        raise PermissionDenied('Access denied.')
    to_column_id = request.data.get('column_id')
    position = request.data.get('position', 0)
    try:
        new_column = Column.objects.get(id=to_column_id, project=project)
    except Column.DoesNotExist:
        raise NotFound('Column not found.')
    old_column = task.column
    log_activity(task, request.user, 'moved_column', old_value=old_column.name if old_column else '', new_value=new_column.name)
    task.column = new_column
    task.position = position
    if new_column.name.lower() in ['done', 'completed', 'complete']:
        task.is_completed = True
    task.save()
    return Response(TaskDetailSerializer(task, context={'request': request}).data)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def reorder_tasks(request):
    order = request.data.get('order', [])  # [{id, position, column_id}]
    for item in order:
        Task.objects.filter(id=item['id']).update(position=item['position'], column_id=item.get('column_id'))
    return Response({'success': True})


@api_view(['POST', 'DELETE'])
@permission_classes([IsAuthenticated])
def task_assignees(request, task_id):
    try:
        task = Task.objects.select_related('project').get(id=task_id)
    except Task.DoesNotExist:
        raise NotFound('Task not found.')
    if not task.project.members.filter(user=request.user).exists():
        raise PermissionDenied('Access denied.')
    if request.method == 'POST':
        user_id = request.data.get('user_id')
        from apps.users.models import User
        try:
            user = User.objects.get(id=user_id)
            TaskAssignee.objects.get_or_create(task=task, user=user)
            log_activity(task, request.user, 'assigned', new_value=user.full_name)
            # Notify assignee
            from apps.notifications.models import Notification
            Notification.objects.create(recipient=user, actor=request.user, type='task_assigned', project=task.project, task=task)
        except User.DoesNotExist:
            raise NotFound('User not found.')
    else:
        user_id = request.data.get('user_id')
        TaskAssignee.objects.filter(task=task, user_id=user_id).delete()
    return Response(TaskDetailSerializer(task, context={'request': request}).data)


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def task_checklists(request, task_id):
    try:
        task = Task.objects.select_related('project').get(id=task_id)
    except Task.DoesNotExist:
        raise NotFound('Task not found.')
    if not task.project.members.filter(user=request.user).exists():
        raise PermissionDenied('Access denied.')
    if request.method == 'GET':
        return Response(ChecklistSerializer(task.checklists.all(), many=True).data)
    max_pos = task.checklists.count()
    checklist = Checklist.objects.create(task=task, title=request.data.get('title', 'Checklist'), position=max_pos)
    return Response(ChecklistSerializer(checklist).data, status=201)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def add_checklist_item(request, checklist_id):
    try:
        checklist = Checklist.objects.select_related('task__project').get(id=checklist_id)
    except Checklist.DoesNotExist:
        raise NotFound('Checklist not found.')
    if not checklist.task.project.members.filter(user=request.user).exists():
        raise PermissionDenied('Access denied.')
    max_pos = checklist.items.count()
    item = ChecklistItem.objects.create(
        checklist=checklist,
        text=request.data.get('text', ''),
        position=max_pos
    )
    return Response({'id': str(item.id), 'text': item.text, 'is_checked': item.is_checked, 'position': item.position}, status=201)


@api_view(['PATCH'])
@permission_classes([IsAuthenticated])
def update_checklist_item(request, item_id):
    try:
        item = ChecklistItem.objects.select_related('checklist__task__project').get(id=item_id)
    except ChecklistItem.DoesNotExist:
        raise NotFound('Item not found.')
    if not item.checklist.task.project.members.filter(user=request.user).exists():
        raise PermissionDenied('Access denied.')
    if 'text' in request.data:
        item.text = request.data['text']
    if 'is_checked' in request.data:
        item.is_checked = request.data['is_checked']
    item.save()
    return Response({'id': str(item.id), 'text': item.text, 'is_checked': item.is_checked})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def upload_attachment(request, task_id):
    try:
        task = Task.objects.select_related('project').get(id=task_id)
    except Task.DoesNotExist:
        raise NotFound('Task not found.')
    if not task.project.members.filter(user=request.user).exists():
        raise PermissionDenied('Access denied.')
    file = request.FILES.get('file')
    if not file:
        return Response({'error': 'No file provided.'}, status=400)
    if file.size > 25 * 1024 * 1024:  # 25MB
        return Response({'error': 'File too large. Max 25MB.'}, status=400)
    attachment = Attachment.objects.create(
        task=task,
        uploaded_by=request.user,
        file=file,
        filename=file.name,
        file_size=file.size,
        mime_type=file.content_type or ''
    )
    return Response(AttachmentSerializer(attachment, context={'request': request}).data, status=201)


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def labels_list(request):
    from apps.workspaces.models import Workspace
    workspace_slug = request.query_params.get('workspace') or request.data.get('workspace')
    if request.method == 'GET':
        try:
            workspace = Workspace.objects.get(slug=workspace_slug, members__user=request.user)
        except Workspace.DoesNotExist:
            raise NotFound('Workspace not found.')
        return Response(LabelSerializer(workspace.labels.all(), many=True).data)
    # POST - create label
    try:
        workspace = Workspace.objects.get(slug=workspace_slug, members__user=request.user)
    except Workspace.DoesNotExist:
        raise NotFound('Workspace not found.')
    label = Label.objects.create(
        workspace=workspace,
        name=request.data.get('name', ''),
        color=request.data.get('color', '#6366f1')
    )
    return Response(LabelSerializer(label).data, status=201)
