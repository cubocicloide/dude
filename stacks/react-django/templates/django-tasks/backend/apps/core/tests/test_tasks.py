import pytest
from django.tasks import TaskResultStatus

from apps.core.tasks import ping


def test_ping_returns_pong():
    # .call() runs the task function in-process — no worker required.
    assert ping.call() == "pong"


@pytest.mark.django_db
def test_ping_enqueues_on_the_database_queue():
    # The DatabaseBackend stores the task; the task_worker service runs it later.
    result = ping.enqueue()
    assert result.status == TaskResultStatus.READY
