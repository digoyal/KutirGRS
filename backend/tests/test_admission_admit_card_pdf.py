"""Admission admit card PDF generation."""
from datetime import date
from types import SimpleNamespace

from app.admission_admit_card_pdf import build_admission_admit_card_pdf


def _exam(**kw):
    base = dict(
        id=1,
        student_id=1,
        school_start_year=2026,
        admit_card=True,
        applied=True,
        eligible=True,
        admission_class=5,
        application_number="APP-42",
        roll_number="ROLL-99",
    )
    base.update(kw)
    return SimpleNamespace(**base)


def _student():
    return SimpleNamespace(
        id=1,
        first_name="Ravi",
        last_name="Kumar",
        gender="Boy",
        dob=date(2014, 5, 1),
        father_name="Father",
        mother_name="Mother",
        phone="9876543210",
    )


def test_build_admission_admit_card_pdf_returns_pdf_bytes():
    pdf = build_admission_admit_card_pdf(
        _exam(),
        _student(),
        kutir_name="Test Kutir",
        exam_type_name="Navodaya",
        exam_category_name="General",
        exam_center_name="Centre A",
        category_name="OBC",
        academic_year_label="2026-27",
    )
    assert pdf[:4] == b"%PDF"