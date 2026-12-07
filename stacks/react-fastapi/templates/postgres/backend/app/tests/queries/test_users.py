"""Tests for queries/users.py."""

import pytest
from sqlmodel import Session

from app.queries.users import UsersQueries


@pytest.mark.anyio
async def test_get_all_returns_list(db: Session) -> None:
    queries = UsersQueries()
    result = queries.get_all(db)
    assert isinstance(result, list)
