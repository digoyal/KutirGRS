"""Run: cd backend && ./venv/bin/python -m pytest tests/test_admission_funnel_by_entity.py -v"""

import inspect

from app.routers import students


def test_funnel_row_level_zone_maps_to_zone_rows():
    assert students._FUNNEL_ROW_LEVEL["zone"] == "zone"


def test_funnel_row_level_district_maps_to_district_rows():
    assert students._FUNNEL_ROW_LEVEL["district"] == "district"


def test_funnel_row_level_area_maps_to_area_rows():
    assert students._FUNNEL_ROW_LEVEL["area"] == "area"


def test_funnel_row_level_cluster_maps_to_cluster_rows():
    assert students._FUNNEL_ROW_LEVEL["cluster"] == "cluster"


def test_admission_funnel_by_entity_zone_level_no_leaf_geo_requirement():
    src = inspect.getsource(students.admission_funnel_by_entity)
    assert 'entity_level not in ("zone", "district", "area", "cluster")' in src
    assert "_join_funnel_row_geo" in src
    assert "Zone.id" in src
    assert "District.id" in src


def test_apply_funnel_geo_filters_applies_zone_and_district_together():
    src = inspect.getsource(students._apply_funnel_geo_filters)
    assert "if zone_id is not None:" in src
    assert "if district_id is not None:" in src
    assert "elif district_id is not None:" not in src


def test_funnel_by_entity_cluster_rows_use_district_name_not_zone_name():
    src = inspect.getsource(students.admission_funnel_by_entity)
    assert 'District.name.label("district_name")' in src
    assert 'Zone.name.label("zone_name")' in src
    assert "district_name=getattr" in src


def test_join_funnel_row_geo_cluster_with_geo_filter_joins_zone_for_labels():
    src = inspect.getsource(students._join_funnel_row_geo)
    assert "geo_filter_applied" in src
    assert 'row_level in ("area", "cluster", "kutir")' in src
    assert "District.zone_id == Zone.id" in src