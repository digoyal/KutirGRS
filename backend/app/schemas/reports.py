from pydantic import BaseModel

from app.schemas.kutirs import KUTIR_TYPES


class KutirTypeSlice(BaseModel):
    kutir_type: str
    count: int
    percent: float


class KutirTypeBreakdownOut(BaseModel):
    total: int
    slices: list[KutirTypeSlice]


def kutir_type_slices_from_counts(counts: dict[str, int]) -> KutirTypeBreakdownOut:
    """Build ordered slices for all known kutir types (includes zero counts)."""
    total = sum(counts.values())
    slices: list[KutirTypeSlice] = []
    for kt in KUTIR_TYPES:
        c = counts.get(kt, 0)
        pct = round((c / total * 100) if total else 0.0, 1)
        slices.append(KutirTypeSlice(kutir_type=kt, count=c, percent=pct))
    for kt, c in counts.items():
        if kt not in KUTIR_TYPES:
            pct = round((c / total * 100) if total else 0.0, 1)
            slices.append(KutirTypeSlice(kutir_type=kt, count=c, percent=pct))
    return KutirTypeBreakdownOut(total=total, slices=slices)


class DistrictStudentSlice(BaseModel):
    district_id: int
    district_name: str
    count: int
    percent: float


class StudentsByDistrictOut(BaseModel):
    total: int
    slices: list[DistrictStudentSlice]


def students_by_district_slices(
    rows: list[tuple[int, str, int]],
) -> StudentsByDistrictOut:
    total = sum(cnt for _, _, cnt in rows)
    if total == 0:
        return StudentsByDistrictOut(total=0, slices=[])

    ordered = sorted(rows, key=lambda r: (-r[2], r[1]))
    slices: list[DistrictStudentSlice] = []
    for district_id, district_name, cnt in ordered:
        pct = round(cnt / total * 100, 1)
        slices.append(
            DistrictStudentSlice(
                district_id=district_id,
                district_name=district_name,
                count=cnt,
                percent=pct,
            )
        )

    return StudentsByDistrictOut(total=total, slices=slices)


STUDENT_GENDERS = ("Boy", "Girl")


class GenderStudentSlice(BaseModel):
    gender: str
    count: int
    percent: float


class StudentsByGenderOut(BaseModel):
    total: int
    slices: list[GenderStudentSlice]


class ZoneStudentSlice(BaseModel):
    zone_id: int
    zone_name: str
    count: int
    percent: float


class StudentsByZoneOut(BaseModel):
    total: int
    slices: list[ZoneStudentSlice]


def students_by_zone_slices(
    rows: list[tuple[int, str, int]],
) -> StudentsByZoneOut:
    total = sum(cnt for _, _, cnt in rows)
    if total == 0:
        return StudentsByZoneOut(total=0, slices=[])

    ordered = sorted(rows, key=lambda r: (-r[2], r[1]))
    slices: list[ZoneStudentSlice] = []
    for zone_id, zone_name, cnt in ordered:
        pct = round(cnt / total * 100, 1)
        slices.append(
            ZoneStudentSlice(
                zone_id=zone_id,
                zone_name=zone_name,
                count=cnt,
                percent=pct,
            )
        )

    return StudentsByZoneOut(total=total, slices=slices)


class AdmissionDetailsDistrictRow(BaseModel):
    district_id: int
    district_name: str
    kutir_applied: int
    kutir_appeared: int
    non_kutir_applied: int
    non_kutir_appeared: int
    total_applied: int
    total_appeared: int
    pct_appeared: float | None
    kutir_boys_applied: int | None = None
    kutir_boys_appeared: int | None = None
    kutir_girls_applied: int | None = None
    kutir_girls_appeared: int | None = None
    non_kutir_boys_applied: int | None = None
    non_kutir_boys_appeared: int | None = None
    non_kutir_girls_applied: int | None = None
    non_kutir_girls_appeared: int | None = None
    total_boys_applied: int | None = None
    total_boys_appeared: int | None = None
    total_girls_applied: int | None = None
    total_girls_appeared: int | None = None


class AdmissionDetailsOut(BaseModel):
    school_start_year: int
    by_gender: bool = False
    rows: list[AdmissionDetailsDistrictRow]


def admission_details_row(
    district_id: int,
    district_name: str,
    kutir_applied: int,
    kutir_appeared: int,
    non_kutir_applied: int,
    non_kutir_appeared: int,
) -> AdmissionDetailsDistrictRow:
    total_applied = kutir_applied + non_kutir_applied
    total_appeared = kutir_appeared + non_kutir_appeared
    pct = (
        round(total_appeared / total_applied * 100, 1)
        if total_applied
        else None
    )
    return AdmissionDetailsDistrictRow(
        district_id=district_id,
        district_name=district_name,
        kutir_applied=kutir_applied,
        kutir_appeared=kutir_appeared,
        non_kutir_applied=non_kutir_applied,
        non_kutir_appeared=non_kutir_appeared,
        total_applied=total_applied,
        total_appeared=total_appeared,
        pct_appeared=pct,
    )


def admission_details_rows(
    rows: list[tuple[int, str, int, int, int, int]],
) -> list[AdmissionDetailsDistrictRow]:
    """Sort districts by name; build totals and % appeared per row."""
    ordered = sorted(rows, key=lambda r: r[1].casefold())
    return [
        admission_details_row(did, name, ka, kap, nka, nkap)
        for did, name, ka, kap, nka, nkap in ordered
    ]


def admission_details_gender_row(
    district_id: int,
    district_name: str,
    kutir_boys_applied: int,
    kutir_boys_appeared: int,
    kutir_girls_applied: int,
    kutir_girls_appeared: int,
    non_kutir_boys_applied: int,
    non_kutir_boys_appeared: int,
    non_kutir_girls_applied: int,
    non_kutir_girls_appeared: int,
) -> AdmissionDetailsDistrictRow:
    kutir_applied = kutir_boys_applied + kutir_girls_applied
    kutir_appeared = kutir_boys_appeared + kutir_girls_appeared
    non_kutir_applied = non_kutir_boys_applied + non_kutir_girls_applied
    non_kutir_appeared = non_kutir_boys_appeared + non_kutir_girls_appeared
    total_boys_applied = kutir_boys_applied + non_kutir_boys_applied
    total_boys_appeared = kutir_boys_appeared + non_kutir_boys_appeared
    total_girls_applied = kutir_girls_applied + non_kutir_girls_applied
    total_girls_appeared = kutir_girls_appeared + non_kutir_girls_appeared
    base = admission_details_row(
        district_id,
        district_name,
        kutir_applied,
        kutir_appeared,
        non_kutir_applied,
        non_kutir_appeared,
    )
    return base.model_copy(
        update={
            "kutir_boys_applied": kutir_boys_applied,
            "kutir_boys_appeared": kutir_boys_appeared,
            "kutir_girls_applied": kutir_girls_applied,
            "kutir_girls_appeared": kutir_girls_appeared,
            "non_kutir_boys_applied": non_kutir_boys_applied,
            "non_kutir_boys_appeared": non_kutir_boys_appeared,
            "non_kutir_girls_applied": non_kutir_girls_applied,
            "non_kutir_girls_appeared": non_kutir_girls_appeared,
            "total_boys_applied": total_boys_applied,
            "total_boys_appeared": total_boys_appeared,
            "total_girls_applied": total_girls_applied,
            "total_girls_appeared": total_girls_appeared,
        }
    )


def admission_details_gender_rows(
    rows: list[tuple[int, str, int, int, int, int, int, int, int, int]],
) -> list[AdmissionDetailsDistrictRow]:
    ordered = sorted(rows, key=lambda r: r[1].casefold())
    return [
        admission_details_gender_row(did, name, kba, kbp, kga, kgp, nkba, nkbp, nkga, nkgp)
        for did, name, kba, kbp, kga, kgp, nkba, nkbp, nkga, nkgp in ordered
    ]


def students_by_gender_slices(counts: dict[str, int]) -> StudentsByGenderOut:
    """Build slices for Boy / Girl (includes zero counts)."""
    total = sum(counts.values())
    slices: list[GenderStudentSlice] = []
    for gender in STUDENT_GENDERS:
        c = counts.get(gender, 0)
        pct = round((c / total * 100) if total else 0.0, 1)
        slices.append(GenderStudentSlice(gender=gender, count=c, percent=pct))
    for gender, c in counts.items():
        if gender not in STUDENT_GENDERS:
            pct = round((c / total * 100) if total else 0.0, 1)
            slices.append(GenderStudentSlice(gender=gender, count=c, percent=pct))
    return StudentsByGenderOut(total=total, slices=slices)