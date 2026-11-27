"""Run: cd backend && ./venv/bin/python -m pytest tests/test_students_by_gender_report.py -v"""

from app.schemas.reports import students_by_gender_slices


def test_students_by_gender_route_registered():
    from app.routers import reports

    assert callable(reports.students_by_gender)
    assert reports.students_by_gender.__name__ == "students_by_gender"


def test_students_by_gender_slices_boy_girl_order():
    out = students_by_gender_slices({"Girl": 40, "Boy": 60})
    assert out.total == 100
    assert len(out.slices) == 2
    assert out.slices[0].gender == "Boy"
    assert out.slices[0].count == 60
    assert out.slices[0].percent == 60.0
    assert out.slices[1].gender == "Girl"
    assert out.slices[1].count == 40


def test_students_by_gender_includes_zero_gender():
    out = students_by_gender_slices({"Boy": 10})
    assert out.total == 10
    assert out.slices[0].gender == "Boy"
    girl = next(s for s in out.slices if s.gender == "Girl")
    assert girl.count == 0
    assert girl.percent == 0.0


def test_students_by_gender_counts_kutir_linked_only():
    """Summary gender pie counts students joined to Kutir, not all Student rows."""
    import inspect

    from app.routers import reports

    src = inspect.getsource(reports.students_by_gender)
    assert "_apply_student_report_filters" in src
    assert ").select_from(Student)," in src.replace(" ", "")
    filter_src = inspect.getsource(reports._apply_student_report_filters)
    assert "join(Kutir" in filter_src.replace(" ", "")