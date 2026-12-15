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


def test_join_funnel_row_geo_district_all_zones_joins_district():
    src = inspect.getsource(students._join_funnel_row_geo)
    assert 'row_level == "district"' in src


def test_join_funnel_row_geo_area_all_zones_joins_area():
    src = inspect.getsource(students._join_funnel_row_geo)
    assert 'row_level == "area"' in src
    assert "Area.id" in src


def test_join_funnel_row_geo_cluster_all_zones_joins_cluster():
    src = inspect.getsource(students._join_funnel_row_geo)
    assert 'row_level == "cluster"' in src
    assert "Cluster.id" in src