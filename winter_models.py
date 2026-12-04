"""Winter event storage. Imported without opening database connections."""
from sqlalchemy import BigInteger, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from database import Base

class WinterSeason(Base):
    __tablename__ = 'winter_seasons'
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    energy: Mapped[int] = mapped_column(BigInteger, default=0)
    at_ms: Mapped[int] = mapped_column(BigInteger)
    unlocked: Mapped[int] = mapped_column(default=0)

class WinterPerson(Base):
    __tablename__ = 'winter_people'
    season: Mapped[str] = mapped_column(String(32), primary_key=True)
    user_id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    taps: Mapped[int] = mapped_column(default=0)

class WinterRequest(Base):
    __tablename__ = 'winter_requests'
    season: Mapped[str] = mapped_column(String(32), primary_key=True)
    user_id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    request_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    kind: Mapped[str] = mapped_column(String(20))

class WinterCard(Base):
    __tablename__ = 'winter_cards'
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    season: Mapped[str] = mapped_column(String(32), index=True)
    author_id: Mapped[int] = mapped_column(BigInteger, index=True)
    recipient_id: Mapped[int] = mapped_column(BigInteger)
    message: Mapped[str] = mapped_column(Text)
    __table_args__ = (UniqueConstraint('season', 'author_id', 'recipient_id'),)

class WinterPhoto(Base):
    __tablename__ = 'winter_photos'
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    season: Mapped[str] = mapped_column(String(32), index=True)
    owner_id: Mapped[int] = mapped_column(BigInteger, index=True)
    card_id: Mapped[str] = mapped_column(String(36), nullable=True, unique=True)
    created_ms: Mapped[int] = mapped_column(BigInteger)
    size: Mapped[int] = mapped_column(Integer)

class WinterCloudPhoto(Base):
    __tablename__ = 'winter_cloud_photos'
    photo_id: Mapped[str] = mapped_column(String(36), primary_key=True)
    cloud_name: Mapped[str] = mapped_column(String(100))
    public_id: Mapped[str] = mapped_column(String(200))

class WinterBonus(Base):
    __tablename__ = 'winter_bonuses'
    season: Mapped[str] = mapped_column(String(32), primary_key=True)
    user_id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    verified_ms: Mapped[int] = mapped_column(BigInteger, default=0)
    prize: Mapped[str] = mapped_column(String(16), nullable=True)
    drawn_ms: Mapped[int] = mapped_column(BigInteger, nullable=True)
    status: Mapped[str] = mapped_column(String(16), default='unopened')
    sent_ms: Mapped[int] = mapped_column(BigInteger, nullable=True)
    updated_by: Mapped[int] = mapped_column(BigInteger, nullable=True)
