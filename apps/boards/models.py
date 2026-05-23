import uuid
from django.db import models


class Column(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    project = models.ForeignKey('projects.Project', on_delete=models.CASCADE, related_name='columns')
    name = models.CharField(max_length=100)
    position = models.IntegerField(default=0)
    color = models.CharField(max_length=7, default='#6366f1')
    wip_limit = models.IntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = 'columns'
        ordering = ['position']

    def __str__(self):
        return f'{self.project.name} / {self.name}'

    @property
    def task_count(self):
        return self.tasks.count()

    @property
    def wip_status(self):
        if not self.wip_limit:
            return 'ok'
        count = self.task_count
        if count >= self.wip_limit:
            return 'over'
        if count >= self.wip_limit * 0.8:
            return 'near'
        return 'ok'
