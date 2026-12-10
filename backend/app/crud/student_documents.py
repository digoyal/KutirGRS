import os
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.student_documents import StudentDocument
from app.models.students import Student
from app.student_document_types import validate_doc_type


async def list_document_meta(db: AsyncSession, student_id: int) -> list[dict] | None:
    student = await db.get(Student, student_id)
    if not student:
        return None
    rows = (
        await db.execute(
            select(StudentDocument).where(StudentDocument.student_id == student_id)
        )
    ).scalars().all()
    return [
        {
            "doc_type": r.doc_type,
            "filename": r.filename,
            "storage_path": r.storage_path,
            "uploaded_at": r.uploaded_at.isoformat() if r.uploaded_at else None,
        }
        for r in rows
    ]


async def get_document(
    db: AsyncSession, student_id: int, doc_type: str
) -> StudentDocument | None:
    return (
        await db.execute(
            select(StudentDocument).where(
                StudentDocument.student_id == student_id,
                StudentDocument.doc_type == doc_type,
            )
        )
    ).scalar_one_or_none()


async def upsert_document(
    db: AsyncSession,
    student_id: int,
    doc_type: str,
    *,
    filename: str,
    content_type: str,
    storage_path: str,
):
    """Returns error code or None on success."""
    student = await db.get(Student, student_id)
    if not student:
        return "not_found"
    existing = await get_document(db, student_id, doc_type)
    if existing:
        if existing.storage_path != storage_path:
            _unlink_storage(existing.storage_path)
        existing.filename = filename
        existing.content_type = content_type
        existing.storage_path = storage_path
        existing.uploaded_at = datetime.now(timezone.utc)
    else:
        db.add(
            StudentDocument(
                student_id=student_id,
                doc_type=doc_type,
                filename=filename,
                content_type=content_type,
                storage_path=storage_path,
            )
        )
    await db.commit()
    return None


async def delete_document(db: AsyncSession, student_id: int, doc_type: str):
    doc = await get_document(db, student_id, doc_type)
    if not doc:
        return "not_found"
    path = doc.storage_path
    await db.execute(
        delete(StudentDocument).where(
            StudentDocument.student_id == student_id,
            StudentDocument.doc_type == doc_type,
        )
    )
    await db.commit()
    _unlink_storage(path)
    return None


def _unlink_storage(relative_path: str) -> None:
    from app.config import settings

    full = os.path.join(settings.MEDIA_DIR, relative_path)
    if os.path.isfile(full):
        try:
            os.remove(full)
        except OSError:
            pass