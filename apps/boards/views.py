from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, NotFound
from apps.projects.models import Project, ProjectMember
from apps.tasks.serializers import TaskCardSerializer
from .models import Column
from .serializers import ColumnSerializer


def get_project_and_check_access(slug, user):
    try:
        project = Project.objects.get(slug=slug, members__user=user)
        return project
    except Project.DoesNotExist:
        raise NotFound('Project not found.')


def get_user_role(project, user):
    try:
        return project.members.get(user=user).role
    except ProjectMember.DoesNotExist:
        return None


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def board_detail(request, project_slug):
    project = get_project_and_check_access(project_slug, request.user)
    columns = Column.objects.filter(project=project).prefetch_related('tasks__assignees', 'tasks__labels').order_by('position')
    data = []
    for col in columns:
        tasks = col.tasks.filter(parent_task__isnull=True).order_by('position')
        data.append({
            **ColumnSerializer(col).data,
            'tasks': TaskCardSerializer(tasks, many=True, context={'request': request}).data
        })
    return Response({'columns': data, 'project': {'id': str(project.id), 'name': project.name, 'slug': project.slug, 'color': project.color}})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def create_column(request, project_slug):
    project = get_project_and_check_access(project_slug, request.user)
    role = get_user_role(project, request.user)
    if role not in ['OWNER', 'ADMIN']:
        raise PermissionDenied('Only owners and admins can manage columns.')
    max_pos = Column.objects.filter(project=project).count()
    serializer = ColumnSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    column = serializer.save(project=project, position=max_pos)
    return Response(ColumnSerializer(column).data, status=201)


@api_view(['PATCH', 'DELETE'])
@permission_classes([IsAuthenticated])
def column_detail(request, column_id):
    try:
        column = Column.objects.select_related('project').get(id=column_id)
    except Column.DoesNotExist:
        raise NotFound('Column not found.')
    project = column.project
    if not project.members.filter(user=request.user).exists():
        raise PermissionDenied('Access denied.')
    role = get_user_role(project, request.user)
    if role not in ['OWNER', 'ADMIN']:
        raise PermissionDenied('Only owners and admins can manage columns.')
    if request.method == 'PATCH':
        serializer = ColumnSerializer(column, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(ColumnSerializer(column).data)
    if column.tasks.exists():
        force = request.query_params.get('force', 'false')
        if force != 'true':
            return Response({'error': 'Column has tasks. Use ?force=true to delete anyway.'}, status=400)
    column.delete()
    return Response(status=204)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def reorder_columns(request):
    order = request.data.get('order', [])  # list of {id, position}
    for item in order:
        Column.objects.filter(id=item['id']).update(position=item['position'])
    return Response({'success': True})
