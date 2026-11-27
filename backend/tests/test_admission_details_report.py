"""Run: cd backend && ./venv/bin/python -m pytest tests/test_admission_details_report.py -v"""

from app.schemas.reports import (
    admission_details_gender_row,
    admission_details_row,
    admission_details_rows,
)


def test_admission_details_route_registered():
    from app.routers import reports

    assert callable(reports.admission_details)
    assert reports.admission_details.__name__ == "admission_details"


def test_admission_details_row_pct_appeared():
    row = admission_details_row(1, "Alpha", 10, 8, 5, 2)
    assert row.total_applied == 15
    assert row.total_appeared == 10
    assert row.pct_appeared == round(10 / 15 * 100, 1)


def test_admission_details_row_zero_applied_pct_none():
    row = admission_details_row(2, "Beta", 0, 0, 0, 0)
    assert row.total_applied == 0
    assert row.pct_appeared is None


def test_admission_details_rows_sorted_by_name():
    raw = [
        (3, "Gamma", 1, 1, 0, 0),
        (1, "alpha", 2, 1, 1, 0),
        (2, "Beta", 0, 0, 3, 2),
    ]
    rows = admission_details_rows(raw)
    assert [r.district_name for r in rows] == ["alpha", "Beta", "Gamma"]


def test_admission_details_gender_row_totals():
    row = admission_details_gender_row(
        1,
        "Alpha",
        kutir_boys_applied=3,
        kutir_boys_appeared=2,
        kutir_girls_applied=1,
        kutir_girls_appeared=1,
        non_kutir_boys_applied=4,
        non_kutir_boys_appeared=3,
        non_kutir_girls_applied=2,
        non_kutir_girls_appeared=1,
    )
    assert row.kutir_applied == 4
    assert row.kutir_appeared == 3
    assert row.non_kutir_applied == 6
    assert row.total_boys_applied == 7
    assert row.total_girls_applied == 3
    assert row.total_applied == 10
    assert row.pct_appeared == 70.0


def test_admission_details_joins_district_after_exam_geo_filters():
    import inspect

    from app.routers import reports

    src = inspect.getsource(reports.admission_details)
    filter_pos = src.index("_apply_exam_report_filters")
    district_join_pos = src.index("join(District")
    assert filter_pos < district_join_pos