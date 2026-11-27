"""Run: cd backend && ./venv/bin/python -m pytest tests/test_kutir_type_report.py -v"""

from app.schemas.kutirs import KUTIR_TYPES
from app.schemas.reports import kutir_type_slices_from_counts


def test_kutir_type_route_registered():
    from app.routers import reports

    assert callable(reports.kutir_type_breakdown)
    assert reports.kutir_type_breakdown.__name__ == "kutir_type_breakdown"


def test_kutir_type_slices_include_non_kutir():
    """Non-Kutir is a first-class kutir type (Admission Details non-kutir side)."""
    out = kutir_type_slices_from_counts(
        {"Seva Kutir": 10, "Shiksha Kutir": 20, "Non-Kutir": 5}
    )
    assert out.total == 35
    assert [s.kutir_type for s in out.slices[:3]] == list(KUTIR_TYPES)
    non_kutir = next(s for s in out.slices if s.kutir_type == "Non-Kutir")
    assert non_kutir.count == 5
    assert non_kutir.percent == round(5 / 35 * 100, 1)


def test_kutir_type_slices_zero_non_kutir_still_listed():
    out = kutir_type_slices_from_counts({"Seva Kutir": 8, "Shiksha Kutir": 2})
    non_kutir = next(s for s in out.slices if s.kutir_type == "Non-Kutir")
    assert non_kutir.count == 0
    assert non_kutir.percent == 0.0


def test_kutir_type_breakdown_counts_kutirs_not_students():
    """Summary kutirs pie counts Kutir rows by kutir_type, not students."""
    import inspect

    from app.routers import reports

    src = inspect.getsource(reports.kutir_type_breakdown)
    assert "_apply_kutir_report_filters" in src
    assert ").select_from(Kutir)," in src.replace(" ", "")
    assert ").select_from(Student)," not in src.replace(" ", "")