import asyncio
import io

import pytest
from fastapi import HTTPException
from starlette.datastructures import Headers, UploadFile

from app.media_upload import (
    SCAN_MAX_BYTES,
    read_bounded_scan_upload,
    resolve_scan_extension,
)


def test_resolve_scan_extension_from_content_type_when_filename_has_no_ext():
    assert resolve_scan_extension("IMG_1234", "image/jpeg") == ".jpg"
    assert resolve_scan_extension("scan", "image/png") == ".png"
    assert resolve_scan_extension("doc", "application/pdf") == ".pdf"


def test_resolve_scan_extension_prefers_filename():
    assert resolve_scan_extension("photo.png", "image/jpeg") == ".png"


def test_read_bounded_scan_upload_accepts_jpeg_without_filename_ext():
    body = b"x" * 1024

    async def run() -> None:
        upload = UploadFile(
            filename="camera_capture",
            file=io.BytesIO(body),
            headers=Headers({"content-type": "image/jpeg"}),
        )
        data, ext, content_type = await read_bounded_scan_upload(upload)
        assert ext == ".jpg"
        assert len(data) == 1024
        assert content_type == "image/jpeg"

    asyncio.run(run())


def test_read_bounded_scan_upload_rejects_over_limit():
    body = b"x" * (SCAN_MAX_BYTES + 1)

    async def run() -> None:
        upload = UploadFile(
            filename="big.jpg",
            file=io.BytesIO(body),
            headers=Headers({"content-type": "image/jpeg"}),
        )
        with pytest.raises(HTTPException) as exc:
            await read_bounded_scan_upload(upload)
        assert exc.value.status_code == 400
        assert "10 MB" in exc.value.detail

    asyncio.run(run())