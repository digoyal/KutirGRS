"""Generate a minimal GRS admission application PDF for a student exam row."""
from __future__ import annotations

from datetime import date
from html import escape
from typing import Any, Optional

from pathlib import Path

import fpdf
from fpdf import FPDF

from app.models.students import Student, StudentExam

_DEJAVU = Path(fpdf.__file__).resolve().parent / "font" / "DejaVuSans.ttf"


def _fmt_date(d: Optional[date]) -> str:
    if d is None:
        return "-"
    return d.strftime("%d-%m-%Y")


def _student_display_name(student: Student) -> str:
    parts = [student.first_name]
    if student.last_name:
        parts.append(student.last_name)
    return " ".join(parts).strip() or f"Student #{student.id}"


def _field_rows(ctx: dict[str, str]) -> str:
    rows = []
    for label, value in ctx.items():
        rows.append(
            f"<tr><td width='40%' style='font-weight:bold;padding:4px 8px;'>{escape(label)}</td>"
            f"<td style='padding:4px 8px;'>{escape(value or '-')}</td></tr>"
        )
    return "".join(rows)


def build_admission_application_pdf(
    exam: StudentExam,
    student: Student,
    *,
    kutir_name: Optional[str],
    exam_type_name: Optional[str],
    exam_category_name: Optional[str],
    exam_center_name: Optional[str],
    category_name: Optional[str],
    academic_year_label: str,
) -> bytes:
    fields: dict[str, str] = {
        "Academic year": academic_year_label,
        "Student name": _student_display_name(student),
        "Gender": student.gender or "-",
        "Date of birth": _fmt_date(student.dob),
        "Father's name": student.father_name or "-",
        "Mother's name": student.mother_name or "-",
        "Kutir": kutir_name or "-",
        "Category": category_name or "-",
        "Phone": student.phone or "-",
        "Admission class": str(exam.admission_class) if exam.admission_class is not None else "-",
        "Exam type": exam_type_name or "-",
        "Exam category": exam_category_name or "-",
        "Application number": exam.application_number or "-",
        "Exam centre": exam_center_name or "-",
    }

    html = f"""
    <h1 align="center">GRS Admission Application</h1>
    <p align="center">Parivaar - Generated from KutirGRS</p>
    <table border="1" cellspacing="0" cellpadding="0" width="100%">
    {_field_rows(fields)}
    </table>
     <br/>
    <p><b>Declaration</b></p>
    <p>
    I confirm that the information above is correct to the best of my knowledge
    and that this application is submitted for GRS admission processing.
    </p>
    <br/><br/>
    <table width="100%">
    <tr>
    <td width="50%">Applicant / parent signature</td>
    <td width="50%">Date</td>
    </tr>
    </table>
    """

    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    if _DEJAVU.is_file():
        pdf.add_font("DejaVu", "", str(_DEJAVU))
        pdf.set_font("DejaVu", size=11)
    pdf.add_page()
    pdf.write_html(html)
    # fpdf2 returns str when dest is not specified in older API; use output() → bytes
    out: Any = pdf.output()
    if isinstance(out, (bytes, bytearray)):
        return bytes(out)
    return out.encode("latin-1", errors="replace")