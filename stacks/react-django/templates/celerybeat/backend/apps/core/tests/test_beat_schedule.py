"""Every task in the beat schedule is registered when the worker starts.

The check runs in a fresh interpreter, loading tasks the way the worker does:
importing a task module in this test process would register the task and hide
a module the worker never imports.
"""

import subprocess
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[3]

UNREGISTERED_SCHEDULED_TASKS = """
# config.celery sets the default DJANGO_SETTINGS_MODULE, so it is imported first.
from config.celery import app

import django

django.setup()
app.loader.import_default_modules()
schedule = app.conf.beat_schedule.values()
print(" ".join(sorted(entry["task"] for entry in schedule if entry["task"] not in app.tasks)))
"""


def test_every_scheduled_task_is_registered():
    result = subprocess.run(  # noqa: S603 — runs this interpreter on a fixed script
        [sys.executable, "-c", UNREGISTERED_SCHEDULED_TASKS],
        cwd=BACKEND_DIR,
        capture_output=True,
        text=True,
        check=True,
    )
    assert result.stdout.strip() == "", (
        f"The worker would reject these scheduled tasks as unregistered: {result.stdout.strip()}"
    )
