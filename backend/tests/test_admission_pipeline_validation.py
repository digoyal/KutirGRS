"""Run: cd backend && ./venv/bin/python -m pytest tests/test_admission_pipeline_validation.py -v"""
import pytest
from fastapi import HTTPException

from app.admission_pipeline_validation import (
    STAGE_KEYS,
    merged_pipeline_admitted,
    normalize_pipeline_stages,
    pipeline_field_visible,
    pipeline_stage_matches,
    parse_pipeline_stage_filter,
    validate_school_type_for_exam_type,
    validate_student_exam_write,
)


def _base(**overrides):
    data = {
        "student_id": 1,
        "school_start_year": 2026,
        "admission_class": 5,
        "eligible": False,
        "applied": False,
        "admit_card": False,
        "appeared": False,
        "result_declared": False,
        "selected": False,
        "admitted": False,
        "exam_type_id": 1,
        "exam_category_id": 1,
    }
    data.update(overrides)
    return data


def test_parse_pipeline_stage_filter():
    assert parse_pipeline_stage_filter("Eligible") == "eligible"
    with pytest.raises(HTTPException):
        parse_pipeline_stage_filter("invalid")
    with pytest.raises(HTTPException):
        parse_pipeline_stage_filter("registered")


@pytest.mark.parametrize(
    "flags,stage,expected",
    [
        ({"eligible": True}, "eligible", True),
        ({"eligible": True, "applied": True}, "eligible", False),
        ({"eligible": True, "applied": True}, "applied", True),
        ({"eligible": True, "applied": False, "admit_card": True}, "admit_card", True),
    ],
)
def test_pipeline_stage_matches(flags, stage, expected):
    assert pipeline_stage_matches(flags, stage) is expected


def test_pipeline_field_visible_applied_application_number():
    flags = normalize_pipeline_stages({"eligible": True, "applied": True})
    assert pipeline_field_visible(flags, "application_number") is True
    assert pipeline_field_visible(flags, "roll_number") is False


def test_pipeline_field_visible_result_declared_scores_not_school():
    flags = normalize_pipeline_stages(
        {
            "eligible": True,
            "applied": True,
            "admit_card": True,
            "appeared": True,
            "result_declared": True,
        }
    )
    assert pipeline_field_visible(flags, "school_type") is False
    assert pipeline_field_visible(flags, "school_name") is False
    assert pipeline_field_visible(flags, "scores") is True
    assert pipeline_field_visible(flags, "reason_not_admitted") is False


def test_pipeline_field_visible_selected_school_block():
    flags = normalize_pipeline_stages(
        {
            "eligible": True,
            "applied": True,
            "admit_card": True,
            "appeared": True,
            "result_declared": True,
            "selected": True,
        }
    )
    assert pipeline_field_visible(flags, "school_type") is True
    assert pipeline_field_visible(flags, "school_name") is True


def test_create_requires_pipeline_stage():
    with pytest.raises(HTTPException) as exc:
        validate_student_exam_write(
            _base(),
            is_create=True,
            subject_ids=[],
            scores_by_subject={},
        )
    assert exc.value.status_code == 422
    assert exc.value.detail == "Pipeline stage is required (select at least Eligible)."


def test_sparse_eligible_create_allows_missing_exam_type():
    validate_student_exam_write(
        _base(eligible=True, exam_type_id=None, exam_category_id=None),
        is_create=True,
        subject_ids=[],
        scores_by_subject={},
    )


def test_admit_card_allows_missing_no_exam_reason():
    validate_student_exam_write(
        _base(
            eligible=True,
            applied=True,
            admit_card=True,
            application_number="APP1",
            roll_number="R1",
            exam_center_id=1,
            no_exam_reason_id=None,
        ),
        is_create=True,
        subject_ids=[],
        scores_by_subject={},
    )


def test_applied_stage_requires_application_number():
    with pytest.raises(HTTPException) as exc:
        validate_student_exam_write(
            _base(
                eligible=True,
                applied=True,
                application_number=None,
            ),
            is_create=True,
            subject_ids=[],
            scores_by_subject={},
        )
    assert exc.value.status_code == 422
    assert exc.value.detail == "Application number is required."


def test_applied_stage_allows_missing_application_form_scan_on_create():
    validate_student_exam_write(
        _base(
            eligible=True,
            applied=True,
            application_number="APP1",
            application_form_scan=None,
        ),
        is_create=True,
        subject_ids=[],
        scores_by_subject={},
    )


def test_applied_stage_requires_application_form_scan_on_update():
    with pytest.raises(HTTPException) as exc:
        validate_student_exam_write(
            _base(
                eligible=True,
                applied=True,
                application_number="APP1",
                application_form_scan=None,
            ),
            is_create=False,
            subject_ids=[],
            scores_by_subject={},
            prior_applied=True,
        )
    assert exc.value.status_code == 422
    assert exc.value.detail == "Application form scan is required."


def test_applied_stage_allows_missing_application_form_scan_when_newly_enabled():
    validate_student_exam_write(
        _base(
            eligible=True,
            applied=True,
            application_number="APP1",
            application_form_scan=None,
        ),
        is_create=False,
        subject_ids=[],
        scores_by_subject={},
        prior_applied=False,
    )


def test_admit_card_stage_allows_missing_admit_card_scan_on_create():
    validate_student_exam_write(
        _base(
            eligible=True,
            applied=True,
            admit_card=True,
            application_number="APP1",
            roll_number="R1",
            exam_center_id=1,
            application_form_scan="admission_form_scans/x.jpg",
            admit_card_scan=None,
        ),
        is_create=True,
        subject_ids=[],
        scores_by_subject={},
    )


def test_admit_card_stage_requires_admit_card_scan_on_update():
    with pytest.raises(HTTPException) as exc:
        validate_student_exam_write(
            _base(
                eligible=True,
                applied=True,
                admit_card=True,
                application_number="APP1",
                roll_number="R1",
                exam_center_id=1,
                application_form_scan="admission_form_scans/x.jpg",
                admit_card_scan=None,
            ),
            is_create=False,
            subject_ids=[],
            scores_by_subject={},
            prior_applied=True,
            prior_admit_card=True,
        )
    assert exc.value.status_code == 422
    assert exc.value.detail == "Admit card scan is required."


def test_admit_card_stage_allows_missing_admit_card_scan_when_newly_enabled():
    validate_student_exam_write(
        _base(
            eligible=True,
            applied=True,
            admit_card=True,
            application_number="APP1",
            roll_number="R1",
            exam_center_id=1,
            application_form_scan="admission_form_scans/x.jpg",
            admit_card_scan=None,
        ),
        is_create=False,
        subject_ids=[],
        scores_by_subject={},
        prior_applied=True,
        prior_admit_card=False,
    )


def test_result_declared_requires_scores_only():
    with pytest.raises(HTTPException) as exc:
        validate_student_exam_write(
            _base(
                eligible=True,
                applied=True,
                admit_card=True,
                appeared=True,
                result_declared=True,
                application_number="APP1",
                roll_number="R1",
                exam_center_id=1,
                school_type="",
                admitted_school_id=None,
            ),
            is_create=True,
            subject_ids=[10, 11],
            scores_by_subject={10: 80.0},
        )
    assert exc.value.status_code == 422
    assert "score" in exc.value.detail.lower()

    validate_student_exam_write(
        _base(
            eligible=True,
            applied=True,
            admit_card=True,
            appeared=True,
            result_declared=True,
            application_number="APP1",
            roll_number="R1",
            exam_center_id=1,
            school_type="",
            admitted_school_id=None,
        ),
        is_create=True,
        subject_ids=[10],
        scores_by_subject={10: 90.0},
    )


def test_selected_requires_school_name():
    with pytest.raises(HTTPException) as exc:
        validate_student_exam_write(
            _base(
                eligible=True,
                applied=True,
                admit_card=True,
                appeared=True,
                result_declared=True,
                selected=True,
                application_number="APP1",
                roll_number="R1",
                exam_center_id=1,
                school_type="GRS",
                admitted_school_id=None,
            ),
            is_create=True,
            subject_ids=[10],
            scores_by_subject={10: 90.0},
        )
    assert exc.value.detail == "School name is required."


def test_selected_allows_missing_no_admit_reason():
    """Reason not admitted visible at Selected but optional (same as no-exam reason at admit card)."""
    validate_student_exam_write(
        _base(
            eligible=True,
            applied=True,
            admit_card=True,
            appeared=True,
            result_declared=True,
            selected=True,
            application_number="APP1",
            roll_number="R1",
            exam_center_id=1,
            school_type="GRS",
            admitted_school_id=99,
            no_admit_reason_id=None,
        ),
        is_create=True,
        subject_ids=[10],
        scores_by_subject={10: 90.0},
    )


def test_selected_with_school_name_skips_blank_school_type():
    """School name selected ⇒ no separate school_type required (matches exam category pattern)."""
    validate_student_exam_write(
        _base(
            eligible=True,
            applied=True,
            admit_card=True,
            appeared=True,
            result_declared=True,
            selected=True,
            application_number="APP1",
            roll_number="R1",
            exam_center_id=1,
            school_type="",
            admitted_school_id=99,
            no_admit_reason_id=None,
        ),
        is_create=True,
        subject_ids=[10],
        scores_by_subject={10: 90.0},
    )


def test_selected_without_school_or_reason_still_requires_school():
    with pytest.raises(HTTPException) as exc:
        validate_student_exam_write(
            _base(
                eligible=True,
                applied=True,
                admit_card=True,
                appeared=True,
                result_declared=True,
                selected=True,
                application_number="APP1",
                roll_number="R1",
                exam_center_id=1,
                school_type="",
                admitted_school_id=None,
                no_admit_reason_id=None,
            ),
            is_create=True,
            subject_ids=[10],
            scores_by_subject={10: 90.0},
        )
    assert "school" in exc.value.detail.lower()
    assert "reason not admitted" not in exc.value.detail.lower()


def test_school_type_must_match_exam_type_linkage():
    flags_data = _base(
        eligible=True,
        applied=True,
        admit_card=True,
        appeared=True,
        result_declared=True,
        selected=True,
        application_number="APP1",
        roll_number="R1",
        exam_center_id=1,
        school_type="OTHER",
        admitted_school_id=1,
    )
    with pytest.raises(HTTPException) as exc:
        validate_school_type_for_exam_type(
            flags_data,
            allowed_school_type_names=frozenset({"GRS"}),
        )
    assert exc.value.status_code == 422
    assert "not allowed" in exc.value.detail.lower()

    validate_school_type_for_exam_type(
        flags_data,
        allowed_school_type_names=frozenset({"GRS", "OTHER"}),
    )


def test_merged_pipeline_admitted_normalizes_stages():
    admitted = _base(
        eligible=True,
        applied=True,
        admit_card=True,
        appeared=True,
        result_declared=True,
        selected=True,
        admitted=True,
    )
    assert merged_pipeline_admitted(admitted) is True
    selected_only = _base(
        eligible=True,
        applied=True,
        admit_card=True,
        appeared=True,
        result_declared=True,
        selected=True,
        admitted=False,
    )
    assert merged_pipeline_admitted(selected_only) is False
