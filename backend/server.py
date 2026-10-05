from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).parent / ".env")

import os  # noqa: E402
import logging  # noqa: E402
from fastapi import FastAPI, APIRouter  # noqa: E402
from starlette.middleware.cors import CORSMiddleware  # noqa: E402

from core import client  # noqa: E402
from seed import create_indexes, seed_masters, apply_migrations  # noqa: E402
from routes import (auth, masters, student, teacher, admin, learning, events, forum, records,  # noqa: E402
                    teacher_insights, teacher_ops, admin_content, admin_data)
from storage import init_storage  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")

app = FastAPI(title="i-academy LMS API")
api = APIRouter(prefix="/api")


@api.get("/health")
async def health():
    return {"status": "ok"}


for r in (auth.router, masters.router, student.router, learning.router, events.router, forum.router, records.router,
          teacher.router, teacher_insights.router, teacher_ops.router, admin.router, admin_content.router, admin_data.router):
    api.include_router(r)
app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ["CORS_ORIGINS"].split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup():
    await create_indexes()
    await seed_masters()
    await apply_migrations()
    try:
        init_storage()
    except Exception:
        logging.getLogger(__name__).exception("Storage init failed")


@app.on_event("shutdown")
async def shutdown():
    client.close()
