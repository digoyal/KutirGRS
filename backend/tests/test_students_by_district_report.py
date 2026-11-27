"""Run: cd backend && ./venv/bin/python -m pytest tests/test_students_by_district_report.py -v"""

from app.schemas.reports import students_by_district_slices


def test_students_by_district_route_registered():
    from app.routers import reports

    assert callable(reports.students_by_district)
    assert reports.students_by_district.__name__ == "students_by_district"


def test_students_by_district_full_list_sorted_desc():
    rows = [
        (3, "Gamma", 30),
        (1, "Alpha", 100),
        (2, "Beta", 50),
        (4, "Delta", 50),
    ]
    out = students_by_district_slices(rows)
    assert out.total == 230
    assert len(out.slices) == 4
    assert [s.district_name for s in out.slices] == ["Alpha", "Beta", "Delta", "Gamma"]
    assert out.slices[0].count == 100
    assert out.slices[0].percent == round(100 / 230 * 100, 1)
    assert all(s.district_name != "Others" for s in out.slices)
    assert sum(s.count for s in out.slices) == out.total


def test_students_by_district_empty():
    out = students_by_district_slices([])
    assert out.total == 0
    assert out.slices == []


def test_students_by_district_joins_district_after_student_geo_filters():
    """Regression: districts join on coalesce must run after kutir/area joins."""
    import inspect

    from app.routers import reports

    src = inspect.getsource(reports.students_by_district)
    filter_pos = src.index("_apply_student_report_filters")
    district_join_pos = src.index("join(District")
    assert filter_pos < district_join_pos
    assert ").select_from(Student)," in src.replace(" ", "")