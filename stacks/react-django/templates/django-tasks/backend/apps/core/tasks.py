"""Example background task (django.tasks) — replace with real background work."""

import logging

from django.tasks import task

logger = logging.getLogger(__name__)


@task
def ping() -> str:
    """Trivial round-trip task, useful to verify the worker is alive.

    Enqueue it with ``ping.enqueue()``; the ``task_worker`` service runs it.
    """
    logger.info("ping task executed")
    return "pong"
