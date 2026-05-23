import secrets
from rest_framework import status, viewsets
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.exceptions import PermissionDenied, NotFound
from apps.workspaces.models import Workspace
from .models import Project, ProjectMember, ProjectInvite
from .serializers import ProjectSerializer, ProjectCreateSerializer, ProjectMemberSerializer


class ProjectViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = Project.objects.filter(members__user=self.request.user).select_related('created_by', 'workspace').distinct()
        archived = self.request.query_params.get('archived', 'false')
        if archived == 'true':
            qs = qs.filter(is_archived=True)
        else:
            qs = qs.filter(is_archived=False)
        return qs

    def get_serializer_class(self):
        if self.action in ['create']:
            return ProjectCreateSerializer
        return ProjectSerializer

    def get_object(self):
        slug = self.kwargs.get('pk')
        try:
            project = Project.objects.get(slug=slug, members__user=self.request.user)
            return project
        except Project.DoesNotExist:
            raise NotFound('Project not found.')

    def perform_create(self, serializer):
        workspace_slug = serializer.validated_data.pop('workspace_slug')
        try:
            workspace = Workspace.objects.get(slug=workspace_slug, members__user=self.request.user)
        except Workspace.DoesNotExist:
            raise NotFound('Workspace not found.')
        project = serializer.save(workspace=workspace, created_by=self.request.user)
        # Auto-create owner membership
        ProjectMember.objects.create(project=project, user=self.request.user, role='OWNER')
        # Auto-create default columns
        from apps.boards.models import Column
        for i, name in enumerate(['To Do', 'In Progress', 'Done']):
            Column.objects.create(project=project, name=name, position=i, color='#6366f1' if i == 0 else '#f59e0b' if i == 1 else '#10b981')
        return project

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        return Response(ProjectSerializer(instance, context={'request': request}).data)

    @action(detail=True, methods=['post'])
    def archive(self, request, pk=None):
        project = self.get_object()
        self._require_role(request, project, ['OWNER', 'ADMIN'])
        project.is_archived = not project.is_archived
        project.save(update_fields=['is_archived'])
        return Response({'is_archived': project.is_archived})

    @action(detail=True, methods=['get', 'post'], url_path='members')
    def members(self, request, pk=None):
        project = self.get_object()
        if request.method == 'GET':
            members = project.members.select_related('user').all()
            return Response(ProjectMemberSerializer(members, many=True).data)
        self._require_role(request, project, ['OWNER', 'ADMIN'])
        email = request.data.get('email', '').lower()
        role = request.data.get('role', 'MEMBER')
        try:
            from apps.users.models import User
            user = User.objects.get(email=email)
            member, created = ProjectMember.objects.get_or_create(
                project=project, user=user, defaults={'role': role}
            )
            if not created:
                return Response({'error': 'User is already a member.'}, status=400)
            # Create notification
            from apps.notifications.models import Notification
            Notification.objects.create(
                recipient=user, actor=request.user,
                type='added_to_project', project=project
            )
            return Response(ProjectMemberSerializer(member).data, status=201)
        except Exception:
            # Create pending invite
            token = secrets.token_urlsafe(32)
            invite, created = ProjectInvite.objects.get_or_create(
                project=project, email=email,
                defaults={'role': role, 'invited_by': request.user, 'token': token}
            )
            return Response({'invited': True, 'email': email, 'pending': True}, status=201)

    @action(detail=True, methods=['patch', 'delete'], url_path='members/(?P<member_id>[^/.]+)')
    def member_detail(self, request, pk=None, member_id=None):
        project = self.get_object()
        self._require_role(request, project, ['OWNER', 'ADMIN'])
        try:
            member = project.members.get(id=member_id)
        except ProjectMember.DoesNotExist:
            return Response({'error': 'Member not found.'}, status=404)
        if request.method == 'DELETE':
            if member.role == 'OWNER':
                return Response({'error': 'Cannot remove the project owner.'}, status=400)
            member.delete()
            return Response(status=204)
        new_role = request.data.get('role')
        if new_role:
            if new_role == 'OWNER':
                # Transfer ownership
                my_membership = project.members.get(user=request.user)
                if my_membership.role != 'OWNER':
                    raise PermissionDenied('Only the owner can transfer ownership.')
                my_membership.role = 'ADMIN'
                my_membership.save()
            member.role = new_role
            member.save()
        return Response(ProjectMemberSerializer(member).data)

    def _require_role(self, request, project, roles):
        try:
            member = project.members.get(user=request.user)
            if member.role not in roles:
                raise PermissionDenied('Insufficient permissions.')
        except ProjectMember.DoesNotExist:
            raise PermissionDenied('You are not a member of this project.')
