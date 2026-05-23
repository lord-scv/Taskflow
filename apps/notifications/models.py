import uuid
from django.db import models


class Notification(models.Model):
    TYPE_CHOICES = [
        ('task_assigned', 'Task Assigned'),
        ('task_due_soon', 'Task Due Soon'),
        ('task_overdue', 'Task Overdue'),
        ('comment_added', 'Comment Added'),
        ('mention', 'Mentioned'),
        ('added_to_project', 'Added to Project'),
        ('task_moved', 'Task Moved'),
        ('invite_accepted', 'Invite Accepted'),
    ]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    recipient = models.ForeignKey('users.User', on_delete=models.CASCADE, related_name='notifications')
    actor = models.ForeignKey('users.User', on_delete=models.SET_NULL, null=True, related_name='sent_notifications')
    type = models.CharField(max_length=30, choices=TYPE_CHOICES)
    project = models.ForeignKey('projects.Project', on_delete=models.CASCADE, null=True, blank=True)
    task = models.ForeignKey('tasks.Task', on_delete=models.CASCADE, null=True, blank=True)
    comment = models.ForeignKey('comments.Comment', on_delete=models.CASCADE, null=True, blank=True)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'notifications'
        ordering = ['-created_at']

    def __str__(self):
        return f'Notification for {self.recipient} ({self.type})'

    def get_message(self):
        messages = {
            'task_assigned': f'{self.actor.full_name if self.actor else "Someone"} assigned you a task',
            'task_due_soon': f'Task is due soon',
            'task_overdue': f'Task is overdue',
            'comment_added': f'{self.actor.full_name if self.actor else "Someone"} commented on a task',
            'mention': f'{self.actor.full_name if self.actor else "Someone"} mentioned you in a comment',
            'added_to_project': f'{self.actor.full_name if self.actor else "Someone"} added you to {self.project.name if self.project else "a project"}',
            'task_moved': f'A task was moved to a new column',
            'invite_accepted': f'{self.actor.full_name if self.actor else "Someone"} accepted your project invite',
        }
        return messages.get(self.type, 'New notification')
