from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import Integer, and_, case, cast, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import get_scope
from app.database import get_db
from app.models.geo import Area, Cluster, District, Zone
from app.models.kutirs import Kutir
from app.models.students import Student, StudentExam
from app.schemas.reports import (
    AdmissionDetailsOut,
    KutirTypeBreakdownOut,
    StudentsByDistrictOut,
    StudentsByGenderOut,
    StudentsByZoneOut,
    admission_details_gender_rows,
    admission_details_rows,
    kutir_type_slices_from_counts,
    students_by_district_slices,
    students_by_gender_slices,
    students_by_zone_slices,
)

router = APIRouter(prefix="/reports", tags=["Reports"])


def _apply_student_report_filters(
    q,
    *,
    scope: Optional[set[int]],
    cluster_id: Optional[int],
    district_id: Optional[int],
    zone_id: Optional[int],
    effective_district_id,
    require_geo_chain: bool = False,
):
    q = q.join(Kutir, Student.kutir_id == Kutir.id)
    if require_geo_chain or cluster_id or district_id or zone_id:
        q = (
            q.join(Cluster, Kutir.cluster_id == Cluster.id)
            .join(Area, Cluster.area_id == Area.id)
        )
    if scope is not None:
        q = q.where(Student.kutir_id.in_(scope))
    if cluster_id:
        q = q.where(Kutir.cluster_id == cluster_id)
    elif district_id:
        q = q.where(
            or_(Kutir.district_id == district_id, Area.district_id == district_id)
        )
    elif zone_id:
        zone_districts = select(District.id).where(District.zone_id == zone_id)
        q = q.where(effective_district_id.in_(zone_districts))
    return q


def _apply_kutir_report_filters(
    q,
    *,
    scope: Optional[set[int]],
    cluster_id: Optional[int],
    district_id: Optional[int],
    zone_id: Optional[int],
    effective_district_id,
    require_geo_chain: bool = False,
):
    if require_geo_chain or cluster_id or district_id or zone_id:
        q = (
            q.join(Cluster, Kutir.cluster_id == Cluster.id)
            .join(Area, Cluster.area_id == Area.id)
        )
    if scope is not None:
        q = q.where(Kutir.id.in_(scope))
    if cluster_id:
        q = q.where(Kutir.cluster_id == cluster_id)
    elif district_id:
        q = q.where(
            or_(Kutir.district_id == district_id, Area.district_id == district_id)
        )
    elif zone_id:
        zone_districts = select(District.id).where(District.zone_id == zone_id)
        q = q.where(effective_district_id.in_(zone_districts))
    return q


def _apply_exam_report_filters(
    q,
    *,
    scope: Optional[set[int]],
    cluster_id: Optional[int],
    district_id: Optional[int],
    zone_id: Optional[int],
    effective_district_id,
    require_geo_chain: bool = False,
):
    q = q.join(Student, StudentExam.student_id == Student.id)
    q = q.join(Kutir, Student.kutir_id == Kutir.id)
    if require_geo_chain or cluster_id or district_id or zone_id:
        q = (
            q.join(Cluster, Kutir.cluster_id == Cluster.id)
            .join(Area, Cluster.area_id == Area.id)
        )
    if scope is not None:
        q = q.where(Student.kutir_id.in_(scope))
    if cluster_id:
        q = q.where(Kutir.cluster_id == cluster_id)
    elif district_id:
        q = q.where(
            or_(Kutir.district_id == district_id, Area.district_id == district_id)
        )
    elif zone_id:
        zone_districts = select(District.id).where(District.zone_id == zone_id)
        q = q.where(effective_district_id.in_(zone_districts))
    return q


@router.get("/kutir-types", response_model=KutirTypeBreakdownOut)
async def kutir_type_breakdown(
    cluster_id: Optional[int] = Query(None),
    district_id: Optional[int] = Query(None),
    zone_id: Optional[int] = Query(None),
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    """Count kutirs by ``kutir_type`` (Seva / Shiksha / Non-Kutir).

    One row per Kutir in scope and optional geo filters; types align with ``KUTIR_TYPES``.
    """
    effective_district_id = func.coalesce(Kutir.district_id, Area.district_id)

    q = _apply_kutir_report_filters(
        select(Kutir.kutir_type, func.count(Kutir.id).label("cnt")).select_from(Kutir),
        scope=scope,
        cluster_id=cluster_id,
        district_id=district_id,
        zone_id=zone_id,
        effective_district_id=effective_district_id,
    ).group_by(Kutir.kutir_type)
    result = await db.execute(q)
    counts = {row.kutir_type: int(row.cnt) for row in result.all()}
    return kutir_type_slices_from_counts(counts)


@router.get("/students-by-district", response_model=StudentsByDistrictOut)
async def students_by_district(
    cluster_id: Optional[int] = Query(None),
    district_id: Optional[int] = Query(None),
    zone_id: Optional[int] = Query(None),
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    """Count students by kutir district; respects kutir scope and optional geo filters."""
    effective_district_id = func.coalesce(Kutir.district_id, Area.district_id)

    q = _apply_student_report_filters(
        select(
            effective_district_id.label("district_id"),
            District.name.label("district_name"),
            func.count().label("cnt"),
        ).select_from(Student),
        scope=scope,
        cluster_id=cluster_id,
        district_id=district_id,
        zone_id=zone_id,
        effective_district_id=effective_district_id,
        require_geo_chain=True,
    )
    q = q.join(District, District.id == effective_district_id).group_by(
        effective_district_id,
        District.name,
    )
    result = await db.execute(q)
    rows = [
        (int(row.district_id), str(row.district_name), int(row.cnt))
        for row in result.all()
    ]
    return students_by_district_slices(rows)


@router.get("/students-by-gender", response_model=StudentsByGenderOut)
async def students_by_gender(
    cluster_id: Optional[int] = Query(None),
    district_id: Optional[int] = Query(None),
    zone_id: Optional[int] = Query(None),
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    """Count kutir-linked students by ``Student.gender`` (Boy / Girl).

    Inner-joins ``Kutir`` (all kutir types including Non-Kutir); students without a
    kutir are excluded. Respects kutir scope and optional zone/district/cluster filters.
    """
    effective_district_id = func.coalesce(Kutir.district_id, Area.district_id)

    q = _apply_student_report_filters(
        select(Student.gender, func.count().label("cnt")).select_from(Student),
        scope=scope,
        cluster_id=cluster_id,
        district_id=district_id,
        zone_id=zone_id,
        effective_district_id=effective_district_id,
    ).group_by(Student.gender)
    result = await db.execute(q)
    counts = {str(row.gender): int(row.cnt) for row in result.all()}
    return students_by_gender_slices(counts)


@router.get("/students-by-zone", response_model=StudentsByZoneOut)
async def students_by_zone(
    cluster_id: Optional[int] = Query(None),
    district_id: Optional[int] = Query(None),
    zone_id: Optional[int] = Query(None),
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    """Count kutir-linked students by zone (via kutir effective district).

    Inner-joins ``Kutir``; students without a kutir are excluded. Zone comes from
    ``coalesce(Kutir.district_id, Area.district_id)`` → ``District.zone_id``.
    """
    effective_district_id = func.coalesce(Kutir.district_id, Area.district_id)

    q = _apply_student_report_filters(
        select(
            District.zone_id.label("zone_id"),
            Zone.name.label("zone_name"),
            func.count().label("cnt"),
        ).select_from(Student),
        scope=scope,
        cluster_id=cluster_id,
        district_id=district_id,
        zone_id=zone_id,
        effective_district_id=effective_district_id,
        require_geo_chain=True,
    )
    q = (
        q.join(District, District.id == effective_district_id)
        .join(Zone, Zone.id == District.zone_id)
        .group_by(District.zone_id, Zone.name)
    )
    result = await db.execute(q)
    rows = [
        (int(row.zone_id), str(row.zone_name), int(row.cnt))
        for row in result.all()
    ]
    return students_by_zone_slices(rows)


def _admission_details_gender_sum(is_kutir, is_boy, metric):
    """Sum exam metric for kutir/non-kutir × boy/girl (Student.gender Boy/Girl only)."""
    return func.coalesce(
        func.sum(case((and_(is_kutir, is_boy), metric), else_=0)),
        0,
    )


@router.get("/admission-details", response_model=AdmissionDetailsOut)
async def admission_details(
    school_start_year: int = Query(..., description="School start year to aggregate"),
    cluster_id: Optional[int] = Query(None),
    district_id: Optional[int] = Query(None),
    zone_id: Optional[int] = Query(None),
    exam_type_id: Optional[int] = Query(None, description="Filter by exam type (lookup id)"),
    by_gender: bool = Query(
        False,
        description="When true, split applied/appeared into Boy and Girl per kutir group",
    ),
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    """Applied/appeared exam counts by kutir district, split kutir vs non-kutir."""
    effective_district_id = func.coalesce(Kutir.district_id, Area.district_id)
    applied_int = cast(StudentExam.applied, Integer)
    appeared_int = cast(StudentExam.appeared, Integer)
    is_kutir = Kutir.kutir_type != "Non-Kutir"
    is_boy = Student.gender == "Boy"
    is_girl = Student.gender == "Girl"

    if by_gender:
        select_cols = (
            effective_district_id.label("district_id"),
            District.name.label("district_name"),
            _admission_details_gender_sum(is_kutir, is_boy, applied_int).label(
                "kutir_boys_applied"
            ),
            _admission_details_gender_sum(is_kutir, is_boy, appeared_int).label(
                "kutir_boys_appeared"
            ),
            _admission_details_gender_sum(is_kutir, is_girl, applied_int).label(
                "kutir_girls_applied"
            ),
            _admission_details_gender_sum(is_kutir, is_girl, appeared_int).label(
                "kutir_girls_appeared"
            ),
            _admission_details_gender_sum(~is_kutir, is_boy, applied_int).label(
                "non_kutir_boys_applied"
            ),
            _admission_details_gender_sum(~is_kutir, is_boy, appeared_int).label(
                "non_kutir_boys_appeared"
            ),
            _admission_details_gender_sum(~is_kutir, is_girl, applied_int).label(
                "non_kutir_girls_applied"
            ),
            _admission_details_gender_sum(~is_kutir, is_girl, appeared_int).label(
                "non_kutir_girls_appeared"
            ),
        )
    else:
        select_cols = (
            effective_district_id.label("district_id"),
            District.name.label("district_name"),
            func.coalesce(
                func.sum(case((is_kutir, applied_int), else_=0)),
                0,
            ).label("kutir_applied"),
            func.coalesce(
                func.sum(case((is_kutir, appeared_int), else_=0)),
                0,
            ).label("kutir_appeared"),
            func.coalesce(
                func.sum(case((~is_kutir, applied_int), else_=0)),
                0,
            ).label("non_kutir_applied"),
            func.coalesce(
                func.sum(case((~is_kutir, appeared_int), else_=0)),
                0,
            ).label("non_kutir_appeared"),
        )

    q = _apply_exam_report_filters(
        select(*select_cols).select_from(StudentExam),
        scope=scope,
        cluster_id=cluster_id,
        district_id=district_id,
        zone_id=zone_id,
        effective_district_id=effective_district_id,
        require_geo_chain=True,
    )
    q = q.join(District, District.id == effective_district_id)
    q = q.where(StudentExam.school_start_year == school_start_year)
    if exam_type_id is not None:
        q = q.where(StudentExam.exam_type_id == exam_type_id)
    q = q.group_by(effective_district_id, District.name)
    result = await db.execute(q)
    if by_gender:
        raw = [
            (
                int(row.district_id),
                str(row.district_name),
                int(row.kutir_boys_applied),
                int(row.kutir_boys_appeared),
                int(row.kutir_girls_applied),
                int(row.kutir_girls_appeared),
                int(row.non_kutir_boys_applied),
                int(row.non_kutir_boys_appeared),
                int(row.non_kutir_girls_applied),
                int(row.non_kutir_girls_appeared),
            )
            for row in result.all()
        ]
        rows = admission_details_gender_rows(raw)
    else:
        raw = [
            (
                int(row.district_id),
                str(row.district_name),
                int(row.kutir_applied),
                int(row.kutir_appeared),
                int(row.non_kutir_applied),
                int(row.non_kutir_appeared),
            )
            for row in result.all()
        ]
        rows = admission_details_rows(raw)
    return AdmissionDetailsOut(
        school_start_year=school_start_year,
        by_gender=by_gender,
        rows=rows,
    )