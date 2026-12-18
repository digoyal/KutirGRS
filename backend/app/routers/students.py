"""
Students, StudentExams, StudentExamScores, StudentProgress
"""
from typing import Literal, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Response, UploadFile, File
from fastapi.responses import Response as StarletteResponse
from sqlalchemy import select, delete, func, Integer, cast, text, or_
from sqlalchemy.orm import selectinload
from sqlalchemy.exc import IntegrityError, ProgrammingError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.auth import get_scope, require_kutir_in_scope
from app.models.students import (
    Student, StudentExam, StudentExamScore, StudentProgress,
)
from app.models.kutirs import Kutir
from app.models.geo import Cluster, Area, District, Zone
from app.models.lookups import Subject, ExamType, ExamCategory, Category
from app.models.geo import ExamCenter
from app.admission_admit_card_pdf import build_admission_admit_card_pdf
from app.admission_application_form_pdf import build_admission_application_pdf
from app.media_upload import read_bounded_scan_upload
from app.schemas.students import (
    StudentCreate, StudentUpdate, StudentOut,
    StudentExamCreate, StudentExamUpdate, StudentExamOut, AdmissionFunnelOut,
    AdmissionFunnelKutirRowOut, AdmissionFunnelEntityRowOut,
    StudentProgressCreate, StudentProgressUpdate, StudentProgressOut,
    ExamScoreCreate,
)
import os, uuid, shutil
from app.config import settings
from app.admission_uniqueness import assert_admission_uniqueness, admission_duplicate_detail
from app.exam_type_school_types import school_type_names_for_exam_type
from app.db_integrity import raise_http_for_integrity, raise_http_for_programming
from app.student_validation import (
    normalize_student_phones,
    validate_student_write,
    student_merged_for_update,
)
from app.admission_pipeline_validation import (
    STAGE_KEYS,
    parse_pipeline_stage_filter,
    validate_student_exam_write,
    validate_school_type_for_exam_type,
    student_exam_merged_for_update,
    merged_pipeline_admitted,
    normalize_pipeline_stages,
)
from app.progress_logic import (
    apply_graduated_status,
    apply_promoted_status,
    classes_for_track,
    delete_progress_on_unadmit,
    ensure_progress_from_admitted_exam,
    snapshot_marks,
    sync_class_year_from_marks,
    infer_track_for_student,
    merge_progress_payload,
    sync_progress_grs_fields_from_school_id,
    validate_status_write,
    validate_marks_write,
)

router = APIRouter()


# ── helpers ──────────────────────────────────────────────────────────────────
def _media(sub: str) -> str:
    path = os.path.join(settings.MEDIA_DIR, sub)
    os.makedirs(path, exist_ok=True)
    return path


async def _require_student_in_scope(
    db: AsyncSession,
    student_id: int,
    scope: Optional[set[int]],
    *,
    detail: str,
) -> Student:
    """Load student; 404 if missing or student's kutir is out of scope."""
    student = await db.get(Student, student_id)
    if not student:
        raise HTTPException(404, detail)
    require_kutir_in_scope(student.kutir_id, scope, detail=detail)
    return student


async def _student_exam_count(db: AsyncSession, student_id: int) -> int:
    return (
        await db.execute(
            select(func.count())
            .select_from(StudentExam)
            .where(StudentExam.student_id == student_id)
        )
    ).scalar_one()


async def _exam_count_by_student_ids(db: AsyncSession, student_ids: list[int]) -> dict[int, int]:
    if not student_ids:
        return {}
    rows = await db.execute(
        select(StudentExam.student_id, func.count())
        .where(StudentExam.student_id.in_(student_ids))
        .group_by(StudentExam.student_id)
    )
    return dict(rows.all())


def _student_out(student: Student, *, exam_count: int) -> StudentOut:
    return StudentOut.model_validate(student).model_copy(update={"exam_count": exam_count})


_STUDENT_DELETE_BLOCKED_MSG = (
    "Cannot delete this student while an admission record exists. "
    "Delete or change admissions first."
)


# ════════════════════════════════════════════════════════════════════════════
# STUDENTS
# ════════════════════════════════════════════════════════════════════════════

@router.get("/students", response_model=list[StudentOut], tags=["Students"])
async def list_students(
    response: Response,
    kutir_id: Optional[int] = Query(None),
    district_id: Optional[int] = Query(None),
    cluster_id: Optional[int] = Query(None),
    gender: Optional[str] = Query(None),
    exam_year: Optional[int] = Query(None),
    exclude_admitted_for_year: Optional[int] = Query(
        None,
        description="Omit students who already have an admitted student_exam for this school_start_year.",
    ),
    search: Optional[str] = Query(None),
    name_only: Optional[bool] = Query(False),
    limit: Optional[int] = Query(25),
    offset: Optional[int] = Query(0),
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    # ── Build base WHERE (shared by count + data queries) ──
    def _apply_filters(q):
        needs_geo = district_id is not None or cluster_id is not None
        if needs_geo:
            q = (q
                 .join(Kutir, Student.kutir_id == Kutir.id)
                 .join(Cluster, Kutir.cluster_id == Cluster.id)
                 .join(Area, Cluster.area_id == Area.id))
        if scope is not None:
            q = q.where(Student.kutir_id.in_(scope))
        if kutir_id:
            q = q.where(Student.kutir_id == kutir_id)
        if cluster_id:
            q = q.where(Kutir.cluster_id == cluster_id)
        elif district_id:
            q = q.where(
                or_(Kutir.district_id == district_id, Area.district_id == district_id)
            )
        if gender:
            q = q.where(Student.gender == gender)
        if exam_year is not None:
            q = q.where(Student.exam_year == exam_year)
        if exclude_admitted_for_year is not None:
            admitted_ids = (
                select(StudentExam.student_id)
                .where(
                    StudentExam.school_start_year == exclude_admitted_for_year,
                    StudentExam.admitted.is_(True),
                )
                .distinct()
            )
            q = q.where(Student.id.not_in(admitted_ids))
        if search:
            term = f"%{search}%"
            if name_only:
                q = q.where(
                    (Student.first_name.ilike(term)) |
                    (Student.last_name.ilike(term))
                )
            else:
                q = q.where(
                    (Student.first_name.ilike(term)) |
                    (Student.last_name.ilike(term)) |
                    (Student.phone.ilike(term)) |
                    (Student.father_name.ilike(term))
                )
        return q

    # ── Total count (always) ──
    count_q = _apply_filters(select(func.count()).select_from(Student))
    total = (await db.execute(count_q)).scalar_one()
    response.headers["X-Total-Count"] = str(total)
    response.headers["Access-Control-Expose-Headers"] = "X-Total-Count"

    # ── Data ──
    data_q = _apply_filters(select(Student)).order_by(Student.last_name, Student.first_name)
    if not name_only:
        data_q = data_q.limit(limit).offset(offset)
    result = await db.execute(data_q)
    students = result.scalars().all()
    counts = await _exam_count_by_student_ids(db, [s.id for s in students])
    return [_student_out(s, exam_count=counts.get(s.id, 0)) for s in students]


@router.post("/students", response_model=StudentOut, status_code=201, tags=["Students"])
async def create_student(
    data: StudentCreate,
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    require_kutir_in_scope(data.kutir_id, scope, detail="Student not found")
    payload = data.model_dump()
    validate_student_write(payload)
    normalize_student_phones(payload)
    student = Student(**payload)
    db.add(student)
    await db.commit()
    await db.refresh(student)
    return _student_out(student, exam_count=0)


@router.get("/students/{id}", response_model=StudentOut, tags=["Students"])
async def get_student(
    id: int,
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    obj = await db.get(Student, id)
    if not obj:
        raise HTTPException(404, "Student not found")
    require_kutir_in_scope(obj.kutir_id, scope, detail="Student not found")
    exam_count = await _student_exam_count(db, id)
    return _student_out(obj, exam_count=exam_count)


@router.patch("/students/{id}", response_model=StudentOut, tags=["Students"])
async def update_student(
    id: int, data: StudentUpdate,
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    obj = await db.get(Student, id)
    if not obj:
        raise HTTPException(404, "Student not found")
    require_kutir_in_scope(obj.kutir_id, scope, detail="Student not found")
    update = data.model_dump(exclude_unset=True)
    if "kutir_id" in update:
        require_kutir_in_scope(update["kutir_id"], scope, detail="Student not found")
    merged = student_merged_for_update(obj, update)
    validate_student_write(merged)
    normalize_student_phones(merged)
    for k in list(update.keys()):
        if k in ("phone", "alt_contact_phone"):
            update[k] = merged[k]
    for k, v in update.items():
        setattr(obj, k, v)
    await db.commit()
    await db.refresh(obj)
    exam_count = await _student_exam_count(db, id)
    return _student_out(obj, exam_count=exam_count)


@router.delete("/students/{id}", status_code=204, tags=["Students"])
async def delete_student(
    id: int,
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    obj = await db.get(Student, id)
    if not obj:
        raise HTTPException(404, "Student not found")
    require_kutir_in_scope(obj.kutir_id, scope, detail="Student not found")
    if await _student_exam_count(db, id) > 0:
        raise HTTPException(409, _STUDENT_DELETE_BLOCKED_MSG)
    await db.delete(obj)
    await db.commit()


@router.post("/students/{id}/photo", response_model=StudentOut, tags=["Students"])
async def upload_student_photo(
    id: int,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    obj = await db.get(Student, id)
    if not obj:
        raise HTTPException(404, "Student not found")
    require_kutir_in_scope(obj.kutir_id, scope, detail="Student not found")
    ext = os.path.splitext(file.filename or "")[1].lower() or ".jpg"
    filename = f"{uuid.uuid4()}{ext}"
    dest = os.path.join(_media("student_photos"), filename)
    with open(dest, "wb") as f:
        shutil.copyfileobj(file.file, f)
    obj.photo = f"student_photos/{filename}"
    await db.commit()
    await db.refresh(obj)
    return obj


# ════════════════════════════════════════════════════════════════════════════
# STUDENT EXAMS
# ════════════════════════════════════════════════════════════════════════════

@router.get("/student-exams", response_model=list[StudentExamOut], tags=["Student Exams"])
async def list_exams(
    response: Response,
    student_id: Optional[int] = Query(None),
    school_id: Optional[int] = Query(None),
    school_start_year: Optional[int] = Query(None),
    kutir_id: Optional[int] = Query(None),
    cluster_id: Optional[int] = Query(None),
    district_id: Optional[int] = Query(None),
    admitted: Optional[bool] = Query(None),
    pipeline_stage: Optional[str] = Query(
        None,
        description="Current pipeline stage: eligible, applied, admit_card, appeared, result_declared, selected, admitted",
    ),
    search: Optional[str] = Query(None),
    exam_type_id: Optional[int] = Query(None, description="Filter by exam type (lookup id)"),
    limit: Optional[int] = Query(25),
    offset: Optional[int] = Query(0),
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    stage_filter: Optional[str] = None
    if pipeline_stage is not None and pipeline_stage.strip():
        stage_filter = parse_pipeline_stage_filter(pipeline_stage)

    def _apply_filters(q):
        needs_student = (
            scope is not None or kutir_id is not None or
            cluster_id is not None or district_id is not None or
            (search is not None and search.strip() != "")
        )
        if needs_student:
            q = q.join(Student, StudentExam.student_id == Student.id)
        if scope is not None:
            q = q.where(Student.kutir_id.in_(scope))
        if kutir_id:
            q = q.where(Student.kutir_id == kutir_id)
        if cluster_id is not None or district_id is not None:
            q = (q.join(Kutir, Student.kutir_id == Kutir.id)
                  .join(Cluster, Kutir.cluster_id == Cluster.id)
                  .join(Area, Cluster.area_id == Area.id))
            if cluster_id:
                q = q.where(Kutir.cluster_id == cluster_id)
            elif district_id:
                q = q.where(Area.district_id == district_id)
        if student_id:
            q = q.where(StudentExam.student_id == student_id)
        if school_id:
            q = q.where(StudentExam.school_id == school_id)
        if school_start_year:
            q = q.where(StudentExam.school_start_year == school_start_year)
        if admitted is not None:
            q = q.where(StudentExam.admitted == admitted)
        if stage_filter is not None:
            idx = STAGE_KEYS.index(stage_filter)
            q = q.where(getattr(StudentExam, STAGE_KEYS[idx]).is_(True))
            for key in STAGE_KEYS[idx + 1 :]:
                q = q.where(getattr(StudentExam, key).is_(False))
        if search and search.strip():
            term = f"%{search.strip()}%"
            q = q.where(
                (Student.first_name.ilike(term)) |
                (Student.last_name.ilike(term)) |
                (Student.phone.ilike(term)) |
                (Student.father_name.ilike(term))
            )
        if exam_type_id is not None:
            q = q.where(StudentExam.exam_type_id == exam_type_id)
        return q

    count_q = _apply_filters(select(func.count()).select_from(StudentExam))
    total = (await db.execute(count_q)).scalar_one()
    response.headers["X-Total-Count"] = str(total)
    response.headers["Access-Control-Expose-Headers"] = "X-Total-Count"

    data_q = _apply_filters(
        select(StudentExam).options(*_exam_out_options())
    ).order_by(StudentExam.school_start_year.desc())
    if student_id is None and admitted is not True:
        data_q = data_q.limit(limit).offset(offset)
    result = await db.execute(data_q)
    return result.scalars().all()


@router.get(
    "/student-exams/funnel",
    response_model=AdmissionFunnelOut,
    tags=["Student Exams"],
)
async def admission_funnel(
    school_start_year: int = Query(..., description="School start year to aggregate"),
    kutir_id: Optional[int] = Query(None),
    cluster_id: Optional[int] = Query(None),
    area_id: Optional[int] = Query(None),
    district_id: Optional[int] = Query(None),
    zone_id: Optional[int] = Query(None),
    exam_type_id: Optional[int] = Query(None, description="Filter by exam type (lookup id)"),
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    """Return pipeline stage counts in SQL (Eligible→…→Admitted). Respects get_scope."""
    q = select(
        func.count().label("total"),
        func.coalesce(func.sum(cast(StudentExam.eligible, Integer)), 0).label("eligible"),
        func.coalesce(func.sum(cast(StudentExam.applied, Integer)), 0).label("applied"),
        func.coalesce(func.sum(cast(StudentExam.admit_card, Integer)), 0).label("admit_card"),
        func.coalesce(func.sum(cast(StudentExam.appeared, Integer)), 0).label("appeared"),
        func.coalesce(func.sum(cast(StudentExam.result_declared, Integer)), 0).label("result_declared"),
        func.coalesce(func.sum(cast(StudentExam.selected, Integer)), 0).label("selected"),
        func.coalesce(func.sum(cast(StudentExam.admitted, Integer)), 0).label("admitted"),
    ).select_from(StudentExam)

    geo_filter = any(
        v is not None for v in (kutir_id, cluster_id, area_id, district_id, zone_id)
    )
    needs_student = scope is not None or geo_filter
    if needs_student:
        q = q.join(Student, StudentExam.student_id == Student.id)
    if scope is not None:
        q = q.where(Student.kutir_id.in_(scope))
    if kutir_id:
        q = q.where(Student.kutir_id == kutir_id)
    elif geo_filter:
        q = q.join(Kutir, Student.kutir_id == Kutir.id)
        if cluster_id is not None or area_id is not None or district_id is not None or zone_id is not None:
            q = (
                q.join(Cluster, Kutir.cluster_id == Cluster.id)
                .join(Area, Cluster.area_id == Area.id)
            )
            if district_id is not None or zone_id is not None:
                q = q.join(District, Area.district_id == District.id)
                if zone_id:
                    q = q.where(District.zone_id == zone_id)
                elif district_id:
                    q = q.where(Area.district_id == district_id)
            elif area_id:
                q = q.where(Cluster.area_id == area_id)
            elif cluster_id:
                q = q.where(Kutir.cluster_id == cluster_id)

    q = q.where(StudentExam.school_start_year == school_start_year)
    if exam_type_id is not None:
        q = q.where(StudentExam.exam_type_id == exam_type_id)
    row = (await db.execute(q)).one()
    return AdmissionFunnelOut(
        school_start_year=school_start_year,
        registered=0,
        total=int(row.total),
        eligible=int(row.eligible),
        applied=int(row.applied),
        admit_card=int(row.admit_card),
        appeared=int(row.appeared),
        result_declared=int(row.result_declared),
        selected=int(row.selected),
        admitted=int(row.admitted),
    )


def _funnel_stage_aggs():
    return (
        func.count().label("total"),
        func.coalesce(func.sum(cast(StudentExam.eligible, Integer)), 0).label("eligible"),
        func.coalesce(func.sum(cast(StudentExam.applied, Integer)), 0).label("applied"),
        func.coalesce(func.sum(cast(StudentExam.admit_card, Integer)), 0).label("admit_card"),
        func.coalesce(func.sum(cast(StudentExam.appeared, Integer)), 0).label("appeared"),
        func.coalesce(func.sum(cast(StudentExam.result_declared, Integer)), 0).label("result_declared"),
        func.coalesce(func.sum(cast(StudentExam.selected, Integer)), 0).label("selected"),
        func.coalesce(func.sum(cast(StudentExam.admitted, Integer)), 0).label("admitted"),
    )


@router.get(
    "/student-exams/funnel-by-kutir",
    response_model=list[AdmissionFunnelKutirRowOut],
    tags=["Student Exams"],
)
async def admission_funnel_by_kutir(
    school_start_year: int = Query(..., description="School start year to aggregate"),
    kutir_id: Optional[int] = Query(None),
    cluster_id: Optional[int] = Query(None),
    area_id: Optional[int] = Query(None),
    district_id: Optional[int] = Query(None),
    zone_id: Optional[int] = Query(None),
    exam_type_id: Optional[int] = Query(None, description="Filter by exam type (lookup id)"),
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    """Per-kutir pipeline stage counts for the admission funnel report."""
    q = select(Kutir.id.label("kutir_id"), Kutir.name.label("kutir_name"), *_funnel_stage_aggs()).select_from(
        StudentExam
    )
    q = q.join(Student, StudentExam.student_id == Student.id)
    q = q.join(Kutir, Student.kutir_id == Kutir.id)
    if scope is not None:
        q = q.where(Student.kutir_id.in_(scope))
    if kutir_id:
        q = q.where(Student.kutir_id == kutir_id)
    else:
        geo_filter = any(
            v is not None for v in (cluster_id, area_id, district_id, zone_id)
        )
        if geo_filter:
            q = (
                q.join(Cluster, Kutir.cluster_id == Cluster.id)
                .join(Area, Cluster.area_id == Area.id)
            )
            if district_id is not None or zone_id is not None:
                q = q.join(District, Area.district_id == District.id)
                if zone_id:
                    q = q.where(District.zone_id == zone_id)
                elif district_id:
                    q = q.where(Area.district_id == district_id)
            elif area_id:
                q = q.where(Cluster.area_id == area_id)
            elif cluster_id:
                q = q.where(Kutir.cluster_id == cluster_id)
    q = q.where(StudentExam.school_start_year == school_start_year)
    if exam_type_id is not None:
        q = q.where(StudentExam.exam_type_id == exam_type_id)
    q = q.group_by(Kutir.id, Kutir.name)
    eligible_sum = func.coalesce(func.sum(cast(StudentExam.eligible, Integer)), 0)
    admitted_sum = func.coalesce(func.sum(cast(StudentExam.admitted, Integer)), 0)
    selected_sum = func.coalesce(func.sum(cast(StudentExam.selected, Integer)), 0)
    q = q.having(eligible_sum > 0)
    q = q.order_by(admitted_sum.desc(), selected_sum.desc(), eligible_sum.desc(), Kutir.name)
    rows = (await db.execute(q)).all()
    return [
        AdmissionFunnelKutirRowOut(
            school_start_year=school_start_year,
            registered=0,
            kutir_id=int(r.kutir_id),
            kutir_name=r.kutir_name,
            total=int(r.total),
            eligible=int(r.eligible),
            applied=int(r.applied),
            admit_card=int(r.admit_card),
            appeared=int(r.appeared),
            result_declared=int(r.result_declared),
            selected=int(r.selected),
            admitted=int(r.admitted),
        )
        for r in rows
    ]


_FUNNEL_ROW_LEVEL: dict[str, str] = {
    "zone": "zone",
    "district": "district",
    "area": "area",
    "cluster": "cluster",
    "kutir": "kutir",
}


def _join_funnel_row_geo(q, *, row_level: str, zone_id: Optional[int], district_id: Optional[int], geo_filter_applied: bool):
    """Ensure joins through kutir→zone so group_by and parent geo labels use District.name vs Zone.name."""
    if row_level == "zone":
        return (
            q.join(Cluster, Kutir.cluster_id == Cluster.id)
            .join(Area, Cluster.area_id == Area.id)
            .join(District, Area.district_id == District.id)
            .join(Zone, District.zone_id == Zone.id)
        )
    if row_level == "district":
        if geo_filter_applied:
            return q.join(Zone, District.zone_id == Zone.id)
        return (
            q.join(Cluster, Kutir.cluster_id == Cluster.id)
            .join(Area, Cluster.area_id == Area.id)
            .join(District, Area.district_id == District.id)
            .join(Zone, District.zone_id == Zone.id)
        )
    if row_level in ("area", "cluster", "kutir"):
        if geo_filter_applied:
            return q.join(Zone, District.zone_id == Zone.id)
        return (
            q.join(Cluster, Kutir.cluster_id == Cluster.id)
            .join(Area, Cluster.area_id == Area.id)
            .join(District, Area.district_id == District.id)
            .join(Zone, District.zone_id == Zone.id)
        )
    return q


def _apply_funnel_geo_filters(
    q,
    *,
    kutir_id: Optional[int],
    cluster_id: Optional[int],
    area_id: Optional[int],
    district_id: Optional[int],
    zone_id: Optional[int],
    scope: Optional[set[int]],
):
    q = q.join(Student, StudentExam.student_id == Student.id)
    q = q.join(Kutir, Student.kutir_id == Kutir.id)
    if scope is not None:
        q = q.where(Student.kutir_id.in_(scope))
    if kutir_id:
        q = q.where(Student.kutir_id == kutir_id)
        return q
    geo_filter = any(v is not None for v in (cluster_id, area_id, district_id, zone_id))
    if not geo_filter:
        return q
    q = (
        q.join(Cluster, Kutir.cluster_id == Cluster.id)
        .join(Area, Cluster.area_id == Area.id)
        .join(District, Area.district_id == District.id)
    )
    if zone_id is not None:
        q = q.where(District.zone_id == zone_id)
    if district_id is not None:
        q = q.where(Area.district_id == district_id)
    if area_id is not None:
        q = q.where(Cluster.area_id == area_id)
    elif cluster_id is not None:
        q = q.where(Kutir.cluster_id == cluster_id)
    return q


def _apply_student_geo_filters(
    q,
    *,
    kutir_id: Optional[int],
    cluster_id: Optional[int],
    area_id: Optional[int],
    district_id: Optional[int],
    zone_id: Optional[int],
    scope: Optional[set[int]],
):
    q = q.join(Kutir, Student.kutir_id == Kutir.id)
    if scope is not None:
        q = q.where(Student.kutir_id.in_(scope))
    if kutir_id:
        q = q.where(Student.kutir_id == kutir_id)
        return q
    geo_filter = any(v is not None for v in (cluster_id, area_id, district_id, zone_id))
    if not geo_filter:
        return q
    q = (
        q.join(Cluster, Kutir.cluster_id == Cluster.id)
        .join(Area, Cluster.area_id == Area.id)
        .join(District, Area.district_id == District.id)
    )
    if zone_id is not None:
        q = q.where(District.zone_id == zone_id)
    if district_id is not None:
        q = q.where(Area.district_id == district_id)
    if area_id is not None:
        q = q.where(Cluster.area_id == area_id)
    elif cluster_id is not None:
        q = q.where(Kutir.cluster_id == cluster_id)
    return q


async def _registered_counts_by_entity(
    db: AsyncSession,
    *,
    school_start_year: int,
    row_level: str,
    id_col,
    name_col,
    kutir_id: Optional[int],
    cluster_id: Optional[int],
    area_id: Optional[int],
    district_id: Optional[int],
    zone_id: Optional[int],
    scope: Optional[set[int]],
    admission_class: Optional[int],
    exam_type_id: Optional[int],
) -> dict[int, int]:
    """Distinct students with exam_year = school year, grouped by child geo entity."""
    q = select(
        id_col.label("entity_id"),
        func.count(func.distinct(Student.id)).label("registered"),
    ).select_from(Student)
    q = _apply_student_geo_filters(
        q,
        kutir_id=kutir_id,
        cluster_id=cluster_id,
        area_id=area_id,
        district_id=district_id,
        zone_id=zone_id,
        scope=scope,
    )
    q = _join_funnel_row_geo(
        q,
        row_level=row_level,
        zone_id=zone_id,
        district_id=district_id,
        geo_filter_applied=any(
            v is not None for v in (cluster_id, area_id, district_id, zone_id)
        ),
    )
    q = q.where(Student.exam_year == school_start_year)
    if admission_class is not None or exam_type_id is not None:
        exam_conditions = [
            StudentExam.student_id == Student.id,
            StudentExam.school_start_year == school_start_year,
        ]
        if admission_class is not None:
            exam_conditions.append(StudentExam.admission_class == admission_class)
        if exam_type_id is not None:
            exam_conditions.append(StudentExam.exam_type_id == exam_type_id)
        exam_match = (
            select(StudentExam.student_id)
            .where(*exam_conditions)
            .correlate(Student)
            .exists()
        )
        q = q.where(exam_match)
    q = q.group_by(id_col)
    rows = (await db.execute(q)).all()
    return {int(r.entity_id): int(r.registered) for r in rows}


@router.get(
    "/student-exams/funnel-by-entity",
    response_model=list[AdmissionFunnelEntityRowOut],
    tags=["Student Exams"],
)
async def admission_funnel_by_entity(
    school_start_year: int = Query(..., description="School start year to aggregate"),
    entity_level: Literal["zone", "district", "area", "cluster", "kutir"] = Query(
        ...,
        description="Report entity level; table rows are the child geo level",
    ),
    kutir_id: Optional[int] = Query(None),
    cluster_id: Optional[int] = Query(None),
    area_id: Optional[int] = Query(None),
    district_id: Optional[int] = Query(None),
    zone_id: Optional[int] = Query(None),
    admission_class: Optional[int] = Query(
        None,
        description="When 5 or 8, filter exam stages and registered to that admission class",
    ),
    exam_type_id: Optional[int] = Query(None, description="Filter by exam type (lookup id)"),
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    """Pipeline stage counts grouped by the child geo entity for the selected report level."""
    if admission_class is not None and admission_class not in (5, 8):
        raise HTTPException(400, "admission_class must be 5, 8, or omitted")
    if entity_level not in ("zone", "district", "area", "cluster"):
        leaf_id = {
            "kutir": kutir_id,
        }[entity_level]
        if leaf_id is None:
            raise HTTPException(
                400,
                f"Select a {entity_level} (pass {entity_level}_id) when entity_level is {entity_level}.",
            )
    row_level = _FUNNEL_ROW_LEVEL[entity_level]
    id_col, name_col = {
        "zone": (Zone.id, Zone.name),
        "district": (District.id, District.name),
        "area": (Area.id, Area.name),
        "cluster": (Cluster.id, Cluster.name),
        "kutir": (Kutir.id, Kutir.name),
    }[row_level]

    parent_geo_cols: tuple = ()
    group_parent_cols: tuple = ()
    if row_level == "district":
        parent_geo_cols = (Zone.name.label("zone_name"),)
        group_parent_cols = (Zone.name,)
    elif row_level in ("area", "cluster", "kutir"):
        parent_geo_cols = (
            District.name.label("district_name"),
            Zone.name.label("zone_name"),
        )
        group_parent_cols = (District.name, Zone.name)

    q = select(
        id_col.label("entity_id"),
        name_col.label("entity_name"),
        *parent_geo_cols,
        *_funnel_stage_aggs(),
    ).select_from(StudentExam)
    q = _apply_funnel_geo_filters(
        q,
        kutir_id=kutir_id,
        cluster_id=cluster_id,
        area_id=area_id,
        district_id=district_id,
        zone_id=zone_id,
        scope=scope,
    )
    q = _join_funnel_row_geo(
        q,
        row_level=row_level,
        zone_id=zone_id,
        district_id=district_id,
        geo_filter_applied=any(
            v is not None for v in (cluster_id, area_id, district_id, zone_id)
        ),
    )
    q = q.where(StudentExam.school_start_year == school_start_year)
    if admission_class is not None:
        q = q.where(StudentExam.admission_class == admission_class)
    if exam_type_id is not None:
        q = q.where(StudentExam.exam_type_id == exam_type_id)
    q = q.group_by(id_col, name_col, *group_parent_cols)
    eligible_sum = func.coalesce(func.sum(cast(StudentExam.eligible, Integer)), 0)
    admitted_sum = func.coalesce(func.sum(cast(StudentExam.admitted, Integer)), 0)
    selected_sum = func.coalesce(func.sum(cast(StudentExam.selected, Integer)), 0)
    q = q.having(eligible_sum > 0)
    q = q.order_by(admitted_sum.desc(), selected_sum.desc(), eligible_sum.desc(), name_col)
    rows = (await db.execute(q)).all()
    registered_by_entity = await _registered_counts_by_entity(
        db,
        school_start_year=school_start_year,
        row_level=row_level,
        id_col=id_col,
        name_col=name_col,
        kutir_id=kutir_id,
        cluster_id=cluster_id,
        area_id=area_id,
        district_id=district_id,
        zone_id=zone_id,
        scope=scope,
        admission_class=admission_class,
        exam_type_id=exam_type_id,
    )
    return [
        AdmissionFunnelEntityRowOut(
            school_start_year=school_start_year,
            entity_id=int(r.entity_id),
            entity_name=r.entity_name,
            row_level=row_level,
            zone_name=getattr(r, "zone_name", None),
            district_name=getattr(r, "district_name", None),
            registered=registered_by_entity.get(int(r.entity_id), 0),
            total=int(r.total),
            eligible=int(r.eligible),
            applied=int(r.applied),
            admit_card=int(r.admit_card),
            appeared=int(r.appeared),
            result_declared=int(r.result_declared),
            selected=int(r.selected),
            admitted=int(r.admitted),
        )
        for r in rows
    ]


def _require_admission_class_when_admitted(admitted: bool, admission_class) -> None:
    """Class (5 or 8) is required whenever admitted is true — FE and Bulk Progress rely on it."""
    if not admitted:
        return
    if admission_class not in (5, 8):
        raise HTTPException(
            400,
            "Class is required when admitting (must be 5 or 8).",
        )


async def _subject_ids_for_exam_type(db: AsyncSession, exam_type_id: int | None) -> list[int]:
    if not exam_type_id:
        return []
    rows = await db.execute(
        text("SELECT subject_id FROM exam_type_subjects WHERE exam_type_id = :eid ORDER BY subject_id"),
        {"eid": exam_type_id},
    )
    return [int(r[0]) for r in rows]


def _scores_by_subject_from_payload(scores: list) -> dict[int, float | None]:
    out: dict[int, float | None] = {}
    for s in scores:
        if isinstance(s, dict):
            sid = s.get("subject_id")
            out[int(sid)] = s.get("score")
        else:
            out[int(s.subject_id)] = s.score
    return out


async def _scores_by_subject_for_exam(db: AsyncSession, exam_id: int) -> dict[int, float | None]:
    rows = (
        await db.execute(
            select(StudentExamScore.subject_id, StudentExamScore.score).where(
                StudentExamScore.exam_id == exam_id
            )
        )
    ).all()
    return {int(sid): score for sid, score in rows}


def _exam_out_options():
    """Eager loads for StudentExamOut (scores.subject + student)."""
    return (
        selectinload(StudentExam.scores).selectinload(StudentExamScore.subject),
        selectinload(StudentExam.student),
    )


async def _load_student_exam(db: AsyncSession, exam_id: int) -> Optional[StudentExam]:
    """Load exam with relations needed for StudentExamOut (same as list_exams)."""
    result = await db.execute(
        select(StudentExam)
        .where(StudentExam.id == exam_id)
        .options(*_exam_out_options())
    )
    return result.scalar_one_or_none()


@router.post("/student-exams", response_model=StudentExamOut, status_code=201, tags=["Student Exams"])
async def create_exam(
    data: StudentExamCreate,
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    await _require_student_in_scope(db, data.student_id, scope, detail="StudentExam not found")
    scores = data.scores
    exam_data = data.model_dump(exclude={"scores"})
    if exam_data.get("admitted"):
        _require_admission_class_when_admitted(True, exam_data.get("admission_class"))

    subject_ids = await _subject_ids_for_exam_type(db, exam_data.get("exam_type_id"))
    validate_student_exam_write(
        exam_data,
        is_create=True,
        subject_ids=subject_ids,
        scores_by_subject=_scores_by_subject_from_payload(scores),
    )
    allowed_school_types = await school_type_names_for_exam_type(db, exam_data.get("exam_type_id"))
    validate_school_type_for_exam_type(exam_data, allowed_school_type_names=allowed_school_types)

    await assert_admission_uniqueness(
        db,
        student_id=exam_data["student_id"],
        school_start_year=exam_data["school_start_year"],
        admitted=bool(exam_data.get("admitted")),
        exam_type_id=exam_data.get("exam_type_id"),
        admission_class=exam_data.get("admission_class"),
    )

    exam = StudentExam(**exam_data)
    db.add(exam)
    try:
        await db.flush()  # get exam.id
    except IntegrityError as e:
        await db.rollback()
        raise_http_for_integrity(e, school_start_year=exam_data["school_start_year"])

    for s in scores:
        db.add(StudentExamScore(exam_id=exam.id, subject_id=s.subject_id, score=s.score))

    try:
        if exam.admitted:
            await ensure_progress_from_admitted_exam(db, exam)
        await db.commit()
    except IntegrityError as e:
        await db.rollback()
        raise_http_for_integrity(e, school_start_year=exam_data["school_start_year"])
    except ProgrammingError as e:
        await db.rollback()
        raise_http_for_programming(e)
    loaded = await _load_student_exam(db, exam.id)
    if not loaded:
        raise HTTPException(500, "StudentExam not found after create")
    return loaded


@router.get("/student-exams/{id}", response_model=StudentExamOut, tags=["Student Exams"])
async def get_exam(
    id: int,
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    obj = await _load_student_exam(db, id)
    if not obj:
        raise HTTPException(404, "StudentExam not found")
    await _require_student_in_scope(db, obj.student_id, scope, detail="StudentExam not found")
    return obj


@router.patch("/student-exams/{id}", response_model=StudentExamOut, tags=["Student Exams"])
async def update_exam(
    id: int, data: StudentExamUpdate,
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    obj = await db.get(StudentExam, id)
    if not obj:
        raise HTTPException(404, "StudentExam not found")
    await _require_student_in_scope(db, obj.student_id, scope, detail="StudentExam not found")
    was_admitted = bool(obj.admitted)
    update = data.model_dump(exclude_unset=True)
    scores = update.pop("scores", None)

    merged = student_exam_merged_for_update(obj, update)

    final_admitted = merged_pipeline_admitted(merged)
    final_class = update["admission_class"] if "admission_class" in update else obj.admission_class
    _require_admission_class_when_admitted(bool(final_admitted), final_class)

    final_exam_type = merged.get("exam_type_id")
    if scores is not None:
        scores_map = _scores_by_subject_from_payload(scores)
    else:
        scores_map = await _scores_by_subject_for_exam(db, id)
    subject_ids = await _subject_ids_for_exam_type(db, final_exam_type)
    validate_student_exam_write(
        merged,
        is_create=False,
        subject_ids=subject_ids,
        scores_by_subject=scores_map,
        prior_applied=bool(obj.applied),
        prior_admit_card=bool(obj.admit_card),
    )
    allowed_school_types = await school_type_names_for_exam_type(db, final_exam_type)
    validate_school_type_for_exam_type(merged, allowed_school_type_names=allowed_school_types)

    final_exam_type = merged.get("exam_type_id")
    final_admission_class = merged.get("admission_class")

    await assert_admission_uniqueness(
        db,
        student_id=obj.student_id,
        school_start_year=obj.school_start_year,
        admitted=bool(final_admitted),
        exam_type_id=final_exam_type,
        admission_class=final_admission_class,
        exclude_exam_id=id,
    )

    stage_flags = normalize_pipeline_stages({k: bool(merged.get(k)) for k in STAGE_KEYS})
    for k, v in update.items():
        if k not in STAGE_KEYS:
            setattr(obj, k, v)
    for k in STAGE_KEYS:
        setattr(obj, k, stage_flags[k])
    if scores is not None:
        # replace scores
        await db.execute(
            delete(StudentExamScore).where(StudentExamScore.exam_id == id)
        )
        for s in scores:
            db.add(StudentExamScore(exam_id=id, subject_id=s["subject_id"], score=s.get("score")))
    try:
        await delete_progress_on_unadmit(
            db, obj, was_admitted=was_admitted, final_admitted=bool(final_admitted)
        )
        if final_admitted:
            await ensure_progress_from_admitted_exam(db, obj)
        await db.commit()
    except IntegrityError as e:
        await db.rollback()
        raise_http_for_integrity(e, school_start_year=obj.school_start_year)
    except ProgrammingError as e:
        await db.rollback()
        raise_http_for_programming(e)
    loaded = await _load_student_exam(db, id)
    if not loaded:
        raise HTTPException(500, "StudentExam not found after update")
    return loaded


def _academic_year_label(school_start_year: int) -> str:
    end = school_start_year + 1
    return f"{school_start_year}-{str(end)[-2:]}"


def _require_exam_applied(exam: StudentExam) -> None:
    if not exam.applied:
        raise HTTPException(
            400,
            "Application form actions require the Applied pipeline stage.",
        )


def _require_exam_admit_card(exam: StudentExam) -> None:
    if not exam.admit_card:
        raise HTTPException(
            400,
            "Admit card actions require the Admit Card Downloaded pipeline stage.",
        )


async def _exam_application_form_context(
    db: AsyncSession, exam: StudentExam
) -> tuple[Student, dict]:
    student = await db.get(Student, exam.student_id)
    if not student:
        raise HTTPException(404, "Student not found")
    kutir_name = None
    if student.kutir_id:
        kutir = await db.get(Kutir, student.kutir_id)
        kutir_name = kutir.name if kutir else None
    exam_type_name = None
    if exam.exam_type_id:
        et = await db.get(ExamType, exam.exam_type_id)
        exam_type_name = et.name if et else None
    exam_category_name = None
    if exam.exam_category_id:
        ec = await db.get(ExamCategory, exam.exam_category_id)
        exam_category_name = ec.name if ec else None
    exam_center_name = None
    if exam.exam_center_id:
        center = await db.get(ExamCenter, exam.exam_center_id)
        exam_center_name = center.name if center else None
    category_name = None
    if student.category_id:
        cat = await db.get(Category, student.category_id)
        category_name = cat.name if cat else None
    return student, {
        "kutir_name": kutir_name,
        "exam_type_name": exam_type_name,
        "exam_category_name": exam_category_name,
        "exam_center_name": exam_center_name,
        "category_name": category_name,
    }


@router.get(
    "/student-exams/{id}/application-form.pdf",
    tags=["Student Exams"],
)
async def download_admission_application_form(
    id: int,
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    obj = await _load_student_exam(db, id)
    if not obj:
        raise HTTPException(404, "StudentExam not found")
    await _require_student_in_scope(db, obj.student_id, scope, detail="StudentExam not found")
    _require_exam_applied(obj)
    student, ctx = await _exam_application_form_context(db, obj)
    pdf_bytes = build_admission_application_pdf(
        obj,
        student,
        kutir_name=ctx["kutir_name"],
        exam_type_name=ctx["exam_type_name"],
        exam_category_name=ctx["exam_category_name"],
        exam_center_name=ctx["exam_center_name"],
        category_name=ctx["category_name"],
        academic_year_label=_academic_year_label(obj.school_start_year),
    )
    filename = f"admission-application-{id}.pdf"
    return StarletteResponse(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post(
    "/student-exams/{id}/application-form-scan",
    response_model=StudentExamOut,
    tags=["Student Exams"],
)
async def upload_admission_application_scan(
    id: int,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    obj = await db.get(StudentExam, id)
    if not obj:
        raise HTTPException(404, "StudentExam not found")
    await _require_student_in_scope(db, obj.student_id, scope, detail="StudentExam not found")
    _require_exam_applied(obj)
    data, ext, _content_type = await read_bounded_scan_upload(file)
    storage_name = f"{uuid.uuid4()}{ext}"
    dest = os.path.join(_media("admission_form_scans"), storage_name)
    with open(dest, "wb") as f:
        f.write(data)
    filename = storage_name
    obj.application_form_scan = f"admission_form_scans/{filename}"
    await db.commit()
    loaded = await _load_student_exam(db, id)
    if not loaded:
        raise HTTPException(500, "StudentExam not found after upload")
    return loaded


@router.get(
    "/student-exams/{id}/admit-card.pdf",
    tags=["Student Exams"],
)
async def download_admission_admit_card(
    id: int,
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    obj = await _load_student_exam(db, id)
    if not obj:
        raise HTTPException(404, "StudentExam not found")
    await _require_student_in_scope(db, obj.student_id, scope, detail="StudentExam not found")
    _require_exam_admit_card(obj)
    student, ctx = await _exam_application_form_context(db, obj)
    pdf_bytes = build_admission_admit_card_pdf(
        obj,
        student,
        kutir_name=ctx["kutir_name"],
        exam_type_name=ctx["exam_type_name"],
        exam_category_name=ctx["exam_category_name"],
        exam_center_name=ctx["exam_center_name"],
        category_name=ctx["category_name"],
        academic_year_label=_academic_year_label(obj.school_start_year),
    )
    filename = f"admission-admit-card-{id}.pdf"
    return StarletteResponse(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post(
    "/student-exams/{id}/admit-card-scan",
    response_model=StudentExamOut,
    tags=["Student Exams"],
)
async def upload_admission_admit_card_scan(
    id: int,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    obj = await db.get(StudentExam, id)
    if not obj:
        raise HTTPException(404, "StudentExam not found")
    await _require_student_in_scope(db, obj.student_id, scope, detail="StudentExam not found")
    _require_exam_admit_card(obj)
    data, ext, _content_type = await read_bounded_scan_upload(file)
    storage_name = f"{uuid.uuid4()}{ext}"
    dest = os.path.join(_media("admit_card_scans"), storage_name)
    with open(dest, "wb") as f:
        f.write(data)
    filename = storage_name
    obj.admit_card_scan = f"admit_card_scans/{filename}"
    await db.commit()
    loaded = await _load_student_exam(db, id)
    if not loaded:
        raise HTTPException(500, "StudentExam not found after upload")
    return loaded


@router.delete("/student-exams/{id}", status_code=204, tags=["Student Exams"])
async def delete_exam(
    id: int,
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    obj = await db.get(StudentExam, id)
    if not obj:
        raise HTTPException(404, "StudentExam not found")
    await _require_student_in_scope(db, obj.student_id, scope, detail="StudentExam not found")
    await db.delete(obj)
    await db.commit()


# ════════════════════════════════════════════════════════════════════════════
# STUDENT PROGRESS
# ════════════════════════════════════════════════════════════════════════════

@router.get("/student-progress", response_model=list[StudentProgressOut], tags=["Student Progress"])
async def list_progress(
    response: Response,
    student_id: Optional[int] = Query(None),
    school_id: Optional[int] = Query(None),
    academic_year: Optional[int] = Query(None),
    kutir_id: Optional[int] = Query(None),
    cluster_id: Optional[int] = Query(None),
    district_id: Optional[int] = Query(None),
    admitted: Optional[bool] = Query(None),
    search: Optional[str] = Query(None),
    limit: Optional[int] = Query(25),
    offset: Optional[int] = Query(0),
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    def _apply_filters(q):
        needs_student = (
            scope is not None or kutir_id is not None or
            cluster_id is not None or district_id is not None or
            (search is not None and search.strip() != "")
        )
        if needs_student:
            q = q.join(Student, StudentProgress.student_id == Student.id)
        if scope is not None:
            q = q.where(Student.kutir_id.in_(scope))
        if kutir_id:
            q = q.where(Student.kutir_id == kutir_id)
        if cluster_id is not None or district_id is not None:
            q = (q.join(Kutir, Student.kutir_id == Kutir.id)
                  .join(Cluster, Kutir.cluster_id == Cluster.id)
                  .join(Area, Cluster.area_id == Area.id))
            if cluster_id:
                q = q.where(Kutir.cluster_id == cluster_id)
            elif district_id:
                q = q.where(Area.district_id == district_id)
        if student_id:
            q = q.where(StudentProgress.student_id == student_id)
        if school_id:
            q = q.where(StudentProgress.school_id == school_id)
        if academic_year:
            q = q.where(StudentProgress.academic_year == academic_year)
        if search and search.strip():
            term = f"%{search.strip()}%"
            q = q.where(
                (Student.first_name.ilike(term)) |
                (Student.last_name.ilike(term)) |
                (Student.phone.ilike(term)) |
                (Student.father_name.ilike(term))
            )
        return q

    count_q = _apply_filters(select(func.count()).select_from(StudentProgress))
    total = (await db.execute(count_q)).scalar_one()
    response.headers["X-Total-Count"] = str(total)
    response.headers["Access-Control-Expose-Headers"] = "X-Total-Count"

    data_q = _apply_filters(select(StudentProgress)).order_by(StudentProgress.academic_year.desc())
    if student_id is None:
        data_q = data_q.limit(limit).offset(offset)
    result = await db.execute(data_q)
    return result.scalars().all()


@router.post("/student-progress", response_model=StudentProgressOut, status_code=201, tags=["Student Progress"])
async def create_progress(
    data: StudentProgressCreate,
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    await _require_student_in_scope(db, data.student_id, scope, detail="StudentProgress not found")
    payload = data.model_dump()
    if not payload.get("track"):
        payload["track"] = await infer_track_for_student(db, data.student_id)
    obj = StudentProgress(**payload)
    await sync_progress_grs_fields_from_school_id(db, obj, obj.school_id)
    validate_marks_write(obj, payload)
    obj.status = validate_status_write(obj, obj.status, payload)
    marks_before = {c: None for c in classes_for_track(obj.track)}
    sync_class_year_from_marks(obj, marks_before)
    apply_promoted_status(obj)
    apply_graduated_status(obj)
    db.add(obj)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(409, "This student already has a progress record.")
    await db.refresh(obj)
    return obj


@router.get("/student-progress/{id}", response_model=StudentProgressOut, tags=["Student Progress"])
async def get_progress(
    id: int,
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    obj = await db.get(StudentProgress, id)
    if not obj:
        raise HTTPException(404, "StudentProgress not found")
    await _require_student_in_scope(db, obj.student_id, scope, detail="StudentProgress not found")
    return obj


@router.patch("/student-progress/{id}", response_model=StudentProgressOut, tags=["Student Progress"])
async def update_progress(
    id: int, data: StudentProgressUpdate,
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    obj = await db.get(StudentProgress, id)
    if not obj:
        raise HTTPException(404, "StudentProgress not found")
    await _require_student_in_scope(db, obj.student_id, scope, detail="StudentProgress not found")
    marks_before = snapshot_marks(obj)
    raw = data.model_dump(exclude_unset=True)
    update = merge_progress_payload(obj, raw)
    for k, v in update.items():
        setattr(obj, k, v)
    sync_class_year_from_marks(obj, marks_before)
    apply_promoted_status(obj)
    apply_graduated_status(obj)
    await db.commit()
    await db.refresh(obj)
    return obj


@router.delete("/student-progress/{id}", status_code=204, tags=["Student Progress"])
async def delete_progress(
    id: int,
    db: AsyncSession = Depends(get_db),
    scope: Optional[set[int]] = Depends(get_scope),
):
    obj = await db.get(StudentProgress, id)
    if not obj:
        raise HTTPException(404, "StudentProgress not found")
    await _require_student_in_scope(db, obj.student_id, scope, detail="StudentProgress not found")
    await db.delete(obj)
    await db.commit()


