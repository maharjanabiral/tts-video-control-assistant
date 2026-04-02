from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import asyncio

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

command_queue: asyncio.Queue = asyncio.Queue()

class Command(BaseModel):
    action: str

@app.post("/command")
async def receive_command(cmd: Command):
    print(f"[API] Received command: {cmd.action}")
    await command_queue.put(cmd.action)
    return {"status": "queued", "action": cmd.action}

@app.get("/events")
async def sse_stream():
    """Browser extension connects here and listens for commands."""
    async def event_generator():
        while True:
            action = await command_queue.get()
            print(f"[SSE] Sending to browser: {action}")
            yield f"data: {action}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")

@app.get("/health")
async def health():
    return {"status": "ok"}