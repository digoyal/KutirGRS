"""Bounded image/PDF uploads (admission scans, student documents)."""
from __future__ import annotations

import os

from fastapi import HTTPException, UploadFile

SCAN_MAX_BYTES = 10 * 1024 * 1024
SCAN_ALLOWED_EXT = frozenset({".jpg", ".jpeg", ".png", ".webp", ".pdf"})

SCAN_TYPE_ERROR = "File must be a JPEG, PNG, WebP, or PDF."
SCAN_SIZE_ERROR = "File must be under 10 MB."

_CONTENT_TYPE_EXT: dict[str, str] = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "application/pdf": ".pdf",
}


def resolve_scan_extension(
    filename: str | None,
    content_type: str | None,
    *,
    allowed: frozenset[str] = SCAN_ALLOWED_EXT,
) -> str | None:
    ext = ""
    if filename:
        _, dot_ext = os.path.splitext(filename)
        ext = dot_ext.lower()
    if ext == ".jpe":
        ext = ".jpeg"
    if ext in allowed:
        return ext
    ct = (content_type or "").split(";")[0].strip().lower()
    mapped = _CONTENT_TYPE_EXT.get(ct)
    if mapped and mapped in allowed:
        return mapped
    if ct == "image/jpeg" and ".jpg" in allowed:
        return ".jpg"
    return None


async def read_bounded_scan_upload(
    file: UploadFile,
    *,
    allowed_ext: frozenset[str] = SCAN_ALLOWED_EXT,
    max_bytes: int = SCAN_MAX_BYTES,
) -> tuple[bytes, str, str]:
    ext = resolve_scan_extension(file.filename, file.content_type, allowed=allowed_ext)
    if not ext:
        raise HTTPException(400, SCAN_TYPE_ERROR)
    data = await file.read()
    if len(data) > max_bytes:
        raise HTTPException(400, SCAN_SIZE_ERROR)
    content_type = file.content_type or (
        "application/pdf" if ext == ".pdf" else "image/jpeg"
    )
    return data, ext, content_type