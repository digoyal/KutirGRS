"""
Student document photos for admissions (BNV-aligned doc types, GRS media on disk).
"""
import os
import shutil
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_scope
from app.config import settings
from app.crud import student_documents as doc_crud
from app.database import get_db
from app.routers.students import _require_student_in_scope
from app.student_document_types import validate_doc_type

router = APIRouter(prefix="/students", tags=["Student Documents"])

_MAX_BYTES = 10 * 1024 * 1024
_ALLOWED_EXT = {".jpg", ".jpeg", ".png", ".webp", ".pdf"}


def _media(sub: str) -> str:
    path = os.path.join(settings.MEDIA_DIR, sub)
    os.makedirs(path, exist_ok=True)
    return path


async def _read_upload(file: UploadFile) -> tuple[bytes, str, str]:
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in _ALLOWED_EXT:
        raise HTTPException(400, "File must be a JPEG, PNG, WebP, or PDF under 10 MB.")
    data = await file.read()
    if len(data) > _MAX_BYTES:
        raise HTTPException(400, "File must be a JPEG, PNG, WebP, or PDF under 10 MB.")
    content_type = file.content_type or (
        "application/pdf" if ext == ".pdf" else "image/jpeg"
    )
    return data, ext, content_type


@router.get("/{student_id}/documents")
async def list_documents(
    student_id: int,
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    await _require_student_in_scope(db, student_id, scope, detail="Student not found")
    rows = await doc_crud.list_document_meta(db, student_id)
    if rows is None:
        raise HTTPException(404, "Student not found")
    return rows


@router.post("/{student_id}/documents/{doc_type}")
async def upload_document(
    student_id: int,
    doc_type: str,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    await _require_student_in_scope(db, student_id, scope, detail="Student not found")
    type_err = validate_doc_type(doc_type)
    if type_err:
        raise HTTPException(400, type_err)
    data, ext, content_type = await _read_upload(file)
    filename = file.filename or f"{doc_type}{ext}"
    storage_name = f"{uuid.uuid4()}{ext}"
    relative = f"student_documents/{storage_name}"
    dest = os.path.join(_media("student_documents"), storage_name)
    with open(dest, "wb") as out:
        out.write(data)
    err = await doc_crud.upsert_document(
        db,
        student_id,
        doc_type,
        filename=filename,
        content_type=content_type,
        storage_path=relative,
    )
    if err == "not_found":
        raise HTTPException(404, "Student not found")
    return {"doc_type": doc_type, "filename": filename, "bytes": len(data)}


@router.get("/{student_id}/documents/{doc_type}")
async def get_document(
    student_id: int,
    doc_type: str,
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    await _require_student_in_scope(db, student_id, scope, detail="Student not found")
    type_err = validate_doc_type(doc_type)
    if type_err:
        raise HTTPException(400, type_err)
    doc = await doc_crud.get_document(db, student_id, doc_type)
    if not doc:
        raise HTTPException(404, "Document not found")
    full = os.path.join(settings.MEDIA_DIR, doc.storage_path)
    if not os.path.isfile(full):
        raise HTTPException(404, "Document file missing on server")
    return FileResponse(
        full,
        media_type=doc.content_type or "image/jpeg",
        filename=doc.filename or doc.doc_type,
    )


@router.delete("/{student_id}/documents/{doc_type}", status_code=204)
async def delete_document_route(
    student_id: int,
    doc_type: str,
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    await _require_student_in_scope(db, student_id, scope, detail="Student not found")
    type_err = validate_doc_type(doc_type)
    if type_err:
        raise HTTPException(400, type_err)
    err = await doc_crud.delete_document(db, student_id, doc_type)
    if err == "not_found":
        raise HTTPException(404, "Document not found")