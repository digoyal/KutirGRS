from app.student_document_types import validate_doc_type


def test_validate_doc_type_known():
    assert validate_doc_type("student_photo") is None
    assert validate_doc_type("bank_passbook") is None


def test_validate_doc_type_unknown():
    assert validate_doc_type("not_a_doc") is not None