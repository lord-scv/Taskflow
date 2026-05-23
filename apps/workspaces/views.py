from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from .models import Workspace, WorkspaceMember
from .serializers import WorkspaceSerializer, WorkspaceCreateSerializer, WorkspaceMemberSerializer


class WorkspaceViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    serializer_class = WorkspaceSerializer

    def get_queryset(self):
        return Workspace.objects.filter(members__user=self.request.user).distinct()

    def get_serializer_class(self):
        if self.action in ['create', 'update', 'partial_update']:
            return WorkspaceCreateSerializer
        return WorkspaceSerializer

    def perform_create(self, serializer):
        workspace = serializer.save(owner=self.request.user)
        WorkspaceMember.objects.create(
            workspace=workspace,
            user=self.request.user,
            role='OWNER'
        )

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        serializer = WorkspaceSerializer(instance, context={'request': request})
        return Response(serializer.data)

    @action(detail=True, methods=['get', 'post'], url_path='members')
    def members(self, request, pk=None):
        workspace = self.get_object()
        if request.method == 'GET':
            members = workspace.members.select_related('user').all()
            return Response(WorkspaceMemberSerializer(members, many=True).data)
        # Add member
        self._check_admin(request, workspace)
        email = request.data.get('email')
        role = request.data.get('role', 'MEMBER')
        try:
            from apps.users.models import User
            user = User.objects.get(email=email)
            member, created = WorkspaceMember.objects.get_or_create(
                workspace=workspace, user=user,
                defaults={'role': role}
            )
            if not created:
                return Response({'error': 'User is already a member.'}, status=400)
            return Response(WorkspaceMemberSerializer(member).data, status=201)
        except Exception:
            return Response({'error': 'User not found.'}, status=404)

    @action(detail=True, methods=['patch', 'delete'], url_path='members/(?P<member_id>[^/.]+)')
    def member_detail(self, request, pk=None, member_id=None):
        workspace = self.get_object()
        self._check_admin(request, workspace)
        try:
            member = workspace.members.get(id=member_id)
        except WorkspaceMember.DoesNotExist:
            return Response({'error': 'Member not found.'}, status=404)
        if request.method == 'PATCH':
            member.role = request.data.get('role', member.role)
            member.save()
            return Response(WorkspaceMemberSerializer(member).data)
        member.delete()
        return Response(status=204)

    def _check_admin(self, request, workspace):
        try:
            member = workspace.members.get(user=request.user)
            if member.role not in ['OWNER', 'ADMIN']:
                from rest_framework.exceptions import PermissionDenied
                raise PermissionDenied('You do not have permission to manage members.')
        except WorkspaceMember.DoesNotExist:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('You are not a member of this workspace.')
