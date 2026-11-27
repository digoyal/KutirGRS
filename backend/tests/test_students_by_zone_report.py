"""Run: cd backend && ./venv/bin/python -m pytest tests/test_students_by_zone_report.py -v"""

from app.schemas.reports import students_by_zone_slices


def test_students_by_zone_route_registered():
    from app.routers import reports

    assert callable(reports.students_by_zone)
    assert reports.students_by_zone.__name__ == "students_by_zone"


def test_students_by_zone_full_list_sorted_desc():
    rows = [
        (2, "East", 40),
        (1, "West", 100),
        (3, "North", 60),
    ]
    out = students_by_zone_slices(rows)
    assert out.total == 200
    assert len(out.slices) == 3
    assert [s.zone_name for s in out.slices] == ["West", "North", "East"]
    assert out.slices[0].zone_id == 1
    assert out.slices[0].percent == 50.0
    assert sum(s.count for s in out.slices) == out.total


def test_students_by_zone_empty():
    out = students_by_zone_slices([])
    assert out.total == 0
    assert out.slices == []


def test_students_by_zone_uses_effective_district_zone():
    import inspect

    from app.routers import reports

    src = inspect.getsource(reports.students_by_zone)
    filter_pos = src.index("_apply_student_report_filters")
    district_join_pos = src.index("join(District")
    assert filter_pos < district_join_pos
    assert "District.zone_id" in src
    assert ").select_from(Student)," in src.replace(" ", "")
    filter_src = inspect.getsource(reports._apply_student_report_filters)
    assert "join(Kutir" in filter_src.replace(" ", "")