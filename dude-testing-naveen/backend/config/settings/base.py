"""Base Django settings shared by every environment.

Environment-specific settings live in ``local.py`` (development) and
``production.py`` (deployed). Pick one with ``DJANGO_SETTINGS_MODULE``
(default: ``config.settings.local``).

Note: ``SECRET_KEY`` and ``DEBUG`` are intentionally **not** defined here —
``local.py`` provides safe development values, ``production.py`` requires them
from the environment.
"""

from pathlib import Path

import environ

from config.api_docs import API_DESCRIPTION, API_TAGS

env = environ.Env()

# backend/ directory (contains manage.py) — /app inside the container
BASE_DIR = Path(__file__).resolve().parent.parent.parent

# ── Application definition ────────────────────────────────────────────────────

# django-unfold — the admin theme. Every entry MUST precede
# "django.contrib.admin": Unfold works by overriding the admin's templates, and
# Django resolves templates in INSTALLED_APPS order, so listing it later silently
# gives you the stock admin back.
#
# The three contrib modules below pull in no extra packages. The remaining ones
# each need their own dependency, so add both together if you want them:
# unfold.contrib.import_export (django-import-export),
# unfold.contrib.guardian (django-guardian),
# unfold.contrib.simple_history (django-simple-history).
ADMIN_APPS = [
    "unfold",
    "unfold.contrib.filters",
    "unfold.contrib.forms",
    "unfold.contrib.inlines",
]

DJANGO_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
]

THIRD_PARTY_APPS = [
    "rest_framework",
    "drf_spectacular",
    "corsheaders",
    "django_tasks_db",
]

LOCAL_APPS = [
    "apps.core",
    "apps.users",
]

INSTALLED_APPS = ADMIN_APPS + DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        # backend/templates/ — holds api-docs.html (the API reference page).
        "DIRS": [BASE_DIR / "templates"],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

# ── Database ──────────────────────────────────────────────────────────────────
# SQLite by default; set DATABASE_URL (e.g. postgres://…) to override.

DATABASES = {"default": env.db("DATABASE_URL", default=f"sqlite:///{BASE_DIR / 'db.sqlite3'}")}

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# ── Authentication ────────────────────────────────────────────────────────────

AUTH_USER_MODEL = "users.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# ── Internationalisation ──────────────────────────────────────────────────────

LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

# ── Static & media files ──────────────────────────────────────────────────────
# STATIC_URL is namespaced so an edge router (e.g. an ALB) can path-route
# /django-static/* to the backend without colliding with the frontend assets.

STATIC_URL = "/django-static/"
STATIC_ROOT = BASE_DIR / "staticfiles"

MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

STORAGES = {
    "default": {
        "BACKEND": "django.core.files.storage.FileSystemStorage",
    },
    # production.py switches this to whitenoise's compressed manifest storage.
    "staticfiles": {
        "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage",
    },
}

# ── Admin theme (django-unfold) ───────────────────────────────────────────────
# Needs no URL wiring — Unfold themes the stock admin site at /admin/ by
# overriding its templates. ModelAdmin classes must subclass
# `unfold.admin.ModelAdmin` to pick up the styling (see apps/users/admin.py).
#
# Full option list: https://unfoldadmin.com/docs/configuration/settings/
UNFOLD = {
    "SITE_TITLE": env("APP_TITLE", default="dude-testing-naveen") + " admin",
    "SITE_HEADER": env("APP_TITLE", default="dude-testing-naveen"),
    # Link the header back to the frontend.
    "SITE_URL": "/",
    "SHOW_HISTORY": True,
    "SHOW_VIEW_ON_SITE": True,
    "SIDEBAR": {
        "show_search": True,
        # No "navigation" key → Unfold renders the standard app/model list.
        # Add one to hand-order the sidebar as the project grows.
    },
    # To match the frontend's accent, add a "COLORS" ramp here — Unfold wants
    # space-separated RGB channels per Tailwind shade, e.g.
    # "COLORS": {"primary": {"500": "22 119 255", …}}. Omitted so the scaffold
    # ships Unfold's own tested palette rather than a half-filled one.
}

# ── Django REST Framework ─────────────────────────────────────────────────────

REST_FRAMEWORK = {
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    "DEFAULT_PAGINATION_CLASS": "rest_framework.pagination.PageNumberPagination",
    "PAGE_SIZE": 50,
    # Secure by default — individual views opt out with an explicit
    # `permission_classes` declaration (required by lint rule BE003).
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
}

# ── OpenAPI schema (drf-spectacular) ──────────────────────────────────────────
# The reference is served at /api/docs/ by Scalar; the prose lives in
# config/api_docs.py. Regenerate the frontend client with `dude api sync`.

SPECTACULAR_SETTINGS = {
    "TITLE": env("APP_TITLE", default="dude-testing-naveen") + " API",
    "DESCRIPTION": API_DESCRIPTION,
    "VERSION": "1.0.0",
    # The schema endpoint is not itself an operation.
    "SERVE_INCLUDE_SCHEMA": False,
    # Keep the author-chosen order — TAGS drives the sidebar, not the alphabet.
    "SORT_OPERATIONS": False,
    "TAGS": API_TAGS,
    # Add deployed environments here so the "Test Request" panel can target them.
    "SERVERS": [{"url": "http://localhost:8000", "description": "Local development"}],
}

# ── Background tasks (django.tasks) ───────────────────────────────────────────
# Tasks are rows in the project database; `manage.py db_worker` (the
# task_worker service) runs them. Prune finished ones with
# `manage.py prune_db_task_results` — there is no built-in scheduler.

TASKS = {
    "default": {
        "BACKEND": "django_tasks_db.DatabaseBackend",
        "QUEUES": ["default"],
    }
}

# ── Logging ───────────────────────────────────────────────────────────────────
# Console logging only — containers forward stdout/stderr. Use
# `logging.getLogger(__name__)` in application code (never `print`, BE012).

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "verbose": {
            "format": "{levelname} {asctime} {name} {message}",
            "style": "{",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "verbose",
        },
    },
    "root": {
        "handlers": ["console"],
        "level": "INFO",
    },
}
