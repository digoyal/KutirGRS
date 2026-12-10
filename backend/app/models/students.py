from datetime import date as date_type
from decimal import Decimal
from typing import Optional

from sqlalchemy import (
    Boolean, Column, Date, ForeignKey, Integer, Numeric,
    SmallInteger, String, Text, UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.base import TimestampMixin

# ── Student ──────────────────────────────────────────────────────────────────
class Student(Base, TimestampMixin):
    __tablename__ = "students"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    kutir_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("kutirs.id", ondelete="SET NULL"), nullable=True
    )
    first_name: Mapped[str] = mapped_column(String(100), nullable=False)
    last_name: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    photo: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    gender: Mapped[str] = mapped_column(String(10), nullable=False)   # Boy / Girl
    dob: Mapped[Optional[date_type]] = mapped_column(Date, nullable=True)
    phone: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    email: Mapped[Optional[str]] = mapped_column(String(254), nullable=True)
    father_name: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    mother_name: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    category_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("categories.id", ondelete="SET NULL"), nullable=True
    )
    sub_category_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("sub_categories.id", ondelete="SET NULL"), nullable=True
    )
    alt_contact_name: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    alt_contact_phone: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    exam_year: Mapped[Optional[int]] = mapped_column(SmallInteger, nullable=True)

    # Document flags
    aadhaar: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    category_cert: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    birth_cert: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    residence_proof: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    medical: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    # Relationships
    kutir: Mapped[Optional[object]] = relationship("Kutir", lazy="selectin")
    category: Mapped[Optional[object]] = relationship(
        "Category", foreign_keys=[category_id], lazy="selectin"
    )
    sub_category: Mapped[Optional[object]] = relationship(
        "SubCategory", foreign_keys=[sub_category_id], lazy="selectin"
    )
    exams: Mapped[list["StudentExam"]] = relationship(
        "StudentExam", back_populates="student", cascade="all, delete-orphan"
    )
    progress_records: Mapped[list["StudentProgress"]] = relationship(
        "StudentProgress", back_populates="student", cascade="all, delete-orphan"
    )
    documents: Mapped[list["StudentDocument"]] = relationship(
        "StudentDocument", back_populates="student", cascade="all, delete-orphan"
    )


# ── StudentExam ──────────────────────────────────────────────────────────────
class StudentExam(Base, TimestampMixin):
    __tablename__ = "student_exams"
    __table_args__ = (
        UniqueConstraint("student_id", "school_type", "school_start_year",
                         name="uq_student_school_type_year"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("students.id", ondelete="CASCADE"), nullable=False
    )
    school_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("schools.id", ondelete="SET NULL"), nullable=True
    )
    school_type: Mapped[Optional[str]] = mapped_column(String(20), nullable=True, index=True)
    school_start_year: Mapped[int] = mapped_column(SmallInteger, nullable=False)

    # Admission pipeline flags
    eligible: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    applied: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    admit_card: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    appeared: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    result_declared: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    selected: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    admitted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    admitted_school_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("schools.id", ondelete="SET NULL"), nullable=True
    )
    no_admit_reason_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("no_admit_reasons.id", ondelete="SET NULL"), nullable=True
    )
    exam_type_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("exam_types.id", ondelete="SET NULL"), nullable=True
    )
    exam_category_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("exam_categories.id", ondelete="SET NULL"), nullable=True
    )
    application_number: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    exam_center_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("exam_centers.id", ondelete="SET NULL"), nullable=True
    )
    roll_number: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    no_exam_reason_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("no_exam_reasons.id", ondelete="SET NULL"), nullable=True
    )

    admission_class: Mapped[Optional[int]] = mapped_column(SmallInteger, nullable=True)  # 5 or 8
    application_form_scan: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    admit_card_scan: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)

    # Relationships
    student: Mapped[object] = relationship("Student", back_populates="exams")
    school: Mapped[object] = relationship(
        "GovtResidentialSchool", foreign_keys=[school_id], lazy="selectin"
    )
    admitted_school: Mapped[Optional[object]] = relationship(
        "GovtResidentialSchool", foreign_keys=[admitted_school_id], lazy="selectin"
    )
    scores: Mapped[list["StudentExamScore"]] = relationship(
        "StudentExamScore", back_populates="exam",
        cascade="all, delete-orphan", lazy="selectin"
    )


# ── StudentExamScore ─────────────────────────────────────────────────────────
class StudentExamScore(Base):
    __tablename__ = "student_exam_scores"
    __table_args__ = (
        UniqueConstraint("exam_id", "subject_id", name="uq_exam_subject"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    exam_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("student_exams.id", ondelete="CASCADE"), nullable=False
    )
    subject_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("subjects.id", ondelete="CASCADE"), nullable=False
    )
    score: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 2), nullable=True)

    exam: Mapped[object] = relationship("StudentExam", back_populates="scores")
    subject: Mapped[object] = relationship("Subject", lazy="selectin")


# ── StudentProgress ──────────────────────────────────────────────────────────
class StudentProgress(Base, TimestampMixin):
    __tablename__ = "student_progress"
    __table_args__ = (
        UniqueConstraint("student_id", name="uq_student_progress_student"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    student_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("students.id", ondelete="CASCADE"), nullable=False
    )
    school_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("schools.id", ondelete="CASCADE"), nullable=False
    )
    school_type: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    district_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("districts.id", ondelete="SET NULL"), nullable=True
    )
    academic_year: Mapped[int] = mapped_column(Integer, nullable=False)
    class_in_year: Mapped[Optional[int]] = mapped_column(SmallInteger, nullable=True)  # current class in journey
    track: Mapped[str] = mapped_column(String(20), nullable=False)  # six_twelve | nine_twelve
    status: Mapped[str] = mapped_column(
        String(20), nullable=False, default="enrolled",
    )  # enrolled|promoted|transferred_to_local|dropped_out|graduated|admitted_to_college
    marks_6: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 2), nullable=True)
    marks_7: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 2), nullable=True)
    marks_8: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 2), nullable=True)
    marks_9: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 2), nullable=True)
    marks_10: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 2), nullable=True)
    marks_11: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 2), nullable=True)
    marks_12: Mapped[Optional[Decimal]] = mapped_column(Numeric(5, 2), nullable=True)
    remarks: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    student: Mapped[object] = relationship("Student", back_populates="progress_records")
    school: Mapped[object] = relationship(
        "GovtResidentialSchool", foreign_keys=[school_id], lazy="selectin"
    )
