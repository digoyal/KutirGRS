"""Allowed student document type keys (aligned with BNV admissions document chips)."""

DOC_TYPES: tuple[str, ...] = (
    "student_photo",
    "parent_photo",
    "parent_affidavit",
    "parent_affidevit",  # legacy spelling
    "samagra_cert",
    "aadhar_card",
    "father_aadhar_card",
    "mother_aadhar_card",
    "ayushman_card",
    "sambal_card",
    "bpl_card",
    "caste_cert",
    "income_cert",
    "domicile_certificate",
    "mptaas_profile",
    "bank_passbook",
)

DOC_TYPE_SET = frozenset(DOC_TYPES)


def validate_doc_type(doc_type: str):
    if doc_type in DOC_TYPE_SET:
        return None
    return f"Invalid doc_type. Valid values: {', '.join(sorted(d for d in DOC_TYPES if d != 'parent_affidevit'))}"