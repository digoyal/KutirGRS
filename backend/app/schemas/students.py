from datetime import date, datetime
from decimal import Decimal
from typing import Optional
from pydantic import BaseModel, EmailStr, Field, computed_field, field_validator
from app.progress_logic import enabled_mark_classes as compute_enabled_marks
from app.schemas.lookups import SubjectRef  # noqa: F401  (re-exported for ExamScoreOut)


# ── Student ──────────────────────────────────────────────────────────────────
class StudentBase(BaseModel):
    kutir_id: Optional[int] = None
    first_name: str = Field(..., max_length=100)
    last_name: Optional[str] = Field(None, max_length=100)

    @field_validator("last_name", mode="before")
    @classmethod
    def blank_last_name_none(cls, v: object) -> Optional[str]:
        if v is None:
            return None
        if isinstance(v, str):
            s = v.strip()
            return s if s else None
        return v  # type: ignore[return-value]
    gender: str                           # Boy / Girl
    dob: Optional[date] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    father_name: Optional[str] = None
    mother_name: Optional[str] = None
    category_id: Optional[int] = None
    sub_category_id: Optional[int] = None
    alt_contact_name: Optional[str] = None
    alt_contact_phone: Optional[str] = None
    exam_year: Optional[int] = None
    aadhaar: bool = False
    category_cert: bool = False
    birth_cert: bool = False
    residence_proof: bool = False
    medical: bool = False

class StudentCreate(StudentBase):
    pass

class StudentUpdate(BaseModel):
    kutir_id: Optional[int] = None
    first_name: Optional[str] = None
    last_name: Optional[str] = None

    @field_validator("last_name", mode="before")
    @classmethod
    def blank_last_name_none(cls, v: object) -> Optional[str]:
        if v is None:
            return None
        if isinstance(v, str):
            s = v.strip()
            return s if s else None
        return v  # type: ignore[return-value]
    gender: Optional[str] = None
    dob: Optional[date] = None
    phone: Optional[str] = None
    email: Optional[str] = None
    father_name: Optional[str] = None
    mother_name: Optional[str] = None
    category_id: Optional[int] = None
    sub_category_id: Optional[int] = None
    alt_contact_name: Optional[str] = None
    alt_contact_phone: Optional[str] = None
    exam_year: Optional[int] = None
    aadhaar: Optional[bool] = None
    category_cert: Optional[bool] = None
    birth_cert: Optional[bool] = None
    residence_proof: Optional[bool] = None
    medical: Optional[bool] = None

class StudentOut(StudentBase):
    id: int
    photo: Optional[str] = None
    exam_count: int = 0
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}


class StudentExamStudentRef(BaseModel):
    """Minimal student fields on student_exams list responses."""
    id: int
    dob: Optional[date] = None
    model_config = {"from_attributes": True}


# ── StudentExamScore ─────────────────────────────────────────────────────────
class ExamScoreBase(BaseModel):
    subject_id: int
    score: Optional[float] = None

class ExamScoreCreate(ExamScoreBase):
    pass

class ExamScoreOut(BaseModel):
    id: int
    subject_id: int
    subject: SubjectRef
    score: Optional[float] = None
    model_config = {"from_attributes": True}


# ── StudentExam ──────────────────────────────────────────────────────────────
class StudentExamBase(BaseModel):
    student_id: int
    school_id: Optional[int] = None
    school_type: Optional[str] = None
    exam_type_id: Optional[int] = None
    school_start_year: int
    eligible: bool = True
    applied: bool = False
    admit_card: bool = False
    appeared: bool = False
    result_declared: bool = False
    selected: bool = False
    admitted: bool = False
    admitted_school_id: Optional[int] = None
    no_admit_reason_id: Optional[int] = None
    exam_type_id: Optional[int] = None
    exam_category_id: Optional[int] = None
    application_number: Optional[str] = None
    exam_center_id: Optional[int] = None
    roll_number: Optional[str] = None
    no_exam_reason_id: Optional[int] = None
    admission_class: Optional[int] = None  # 5 or 8
    application_form_scan: Optional[str] = None
    admit_card_scan: Optional[str] = None

class StudentExamCreate(StudentExamBase):
    scores: list[ExamScoreCreate] = []

class StudentExamUpdate(BaseModel):
    eligible: Optional[bool] = None
    applied: Optional[bool] = None
    admit_card: Optional[bool] = None
    appeared: Optional[bool] = None
    result_declared: Optional[bool] = None
    selected: Optional[bool] = None
    admitted: Optional[bool] = None
    admitted_school_id: Optional[int] = None
    no_admit_reason_id: Optional[int] = None
    exam_type_id: Optional[int] = None
    exam_category_id: Optional[int] = None
    application_number: Optional[str] = None
    exam_center_id: Optional[int] = None
    roll_number: Optional[str] = None
    no_exam_reason_id: Optional[int] = None
    admission_class: Optional[int] = None
    scores: Optional[list[ExamScoreCreate]] = None

class StudentExamOut(StudentExamBase):
    id: int
    school_id: Optional[int] = None
    school_type: Optional[str] = None
    scores: list[ExamScoreOut] = []
    student: Optional[StudentExamStudentRef] = None
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}


class AdmissionFunnelOut(BaseModel):
    """Scoped SQL aggregates for the home admission funnel (§5.2 stages)."""
    school_start_year: int
    registered: int = 0
    total: int
    eligible: int
    applied: int
    admit_card: int
    appeared: int
    result_declared: int
    selected: int
    admitted: int


class AdmissionFunnelKutirRowOut(AdmissionFunnelOut):
    """Per-kutir funnel row (same stage fields as AdmissionFunnelOut)."""
    kutir_id: int
    kutir_name: str


class AdmissionFunnelEntityRowOut(AdmissionFunnelOut):
    """Per-geo-entity funnel row for the admission funnel report."""
    entity_id: int
    entity_name: str
    row_level: str  # zone | district | area | cluster | kutir
    zone_name: Optional[str] = None
    district_name: Optional[str] = None


# ── StudentProgress ──────────────────────────────────────────────────────────
class StudentProgressBase(BaseModel):
    student_id: int
    school_id: int
    school_type: Optional[str] = None
    district_id: Optional[int] = None
    academic_year: int
    class_in_year: Optional[int] = None
    track: str  # six_twelve | nine_twelve
    status: str = "enrolled"
    marks_6: Optional[Decimal] = None
    marks_7: Optional[Decimal] = None
    marks_8: Optional[Decimal] = None
    marks_9: Optional[Decimal] = None
    marks_10: Optional[Decimal] = None
    marks_11: Optional[Decimal] = None
    marks_12: Optional[Decimal] = None
    remarks: Optional[str] = None

class StudentProgressCreate(StudentProgressBase):
    track: Optional[str] = None  # inferred from admitted exam when omitted

class StudentProgressUpdate(BaseModel):
    academic_year: Optional[int] = None
    class_in_year: Optional[int] = None
    track: Optional[str] = None
    status: Optional[str] = None
    marks_6: Optional[Decimal] = None
    marks_7: Optional[Decimal] = None
    marks_8: Optional[Decimal] = None
    marks_9: Optional[Decimal] = None
    marks_10: Optional[Decimal] = None
    marks_11: Optional[Decimal] = None
    marks_12: Optional[Decimal] = None
    remarks: Optional[str] = None

class StudentProgressOut(StudentProgressBase):
    id: int
    created_at: datetime
    updated_at: datetime
    model_config = {"from_attributes": True}

    @computed_field  # type: ignore[prop-decorator]
    @property
    def enabled_mark_classes(self) -> list[int]:
        return compute_enabled_marks(self)
