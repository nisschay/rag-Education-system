import re

from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

from app.config import settings
from app.models import Base

# Hosts hand out postgres:// or postgresql://. Naming the driver keeps SQLAlchemy from picking
# one that is not installed.
url = re.sub(r"^postgres(ql)?://", "postgresql+psycopg2://", settings.DATABASE_URL)
is_sqlite = url.startswith("sqlite")

engine = create_engine(
    url,
    pool_pre_ping=True,
    connect_args={"check_same_thread": False} if is_sqlite else {"connect_timeout": 10},
)

if is_sqlite:

    @event.listens_for(engine, "connect")
    def _enforce_foreign_keys(connection, _record):
        connection.execute("PRAGMA foreign_keys=ON")


SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def init_db() -> None:
    Base.metadata.create_all(engine)


def get_db():
    with SessionLocal() as db:
        yield db
