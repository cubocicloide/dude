"""Tests for routers/health.py."""

import pytest
from httpx import AsyncClient


@pytest.mark.anyio
async def test_get_health(client: AsyncClient) -> None:
    response = await client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
