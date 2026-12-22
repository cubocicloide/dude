"""Integration test for the `create_note` tool."""

import asyncio

import pytest

from app.features.notes import server as notes_server


@pytest.mark.asyncio
async def test_create_note(make_client) -> None:
    async with make_client(notes_server) as client:
        result = await client.call_tool("create_note", {"title": "T", "body": "B"})
    assert result.data.title == "T"
    assert result.data.id  # an id was assigned


@pytest.mark.asyncio
async def test_create_note_reports_progress(make_client) -> None:
    messages: list[str | None] = []
    received = asyncio.Event()

    async def on_progress(progress: float, total: float | None, message: str | None) -> None:
        messages.append(message)
        received.set()

    async with make_client(notes_server) as client:
        result = await client.call_tool(
            "create_note", {"title": "T", "body": "B"}, progress_handler=on_progress
        )
        # The client hands progress to the handler in a task of its own, which
        # may still be pending when call_tool returns: wait for it.
        await asyncio.wait_for(received.wait(), timeout=1)
    assert messages == [f"created note {result.data.id}: 'T'"]
