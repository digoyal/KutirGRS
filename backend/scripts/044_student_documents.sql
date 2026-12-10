-- Per-student admission document uploads (filesystem paths under MEDIA_DIR).
CREATE TABLE IF NOT EXISTS student_documents (
    id SERIAL PRIMARY KEY,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    doc_type VARCHAR(50) NOT NULL,
    filename VARCHAR(255),
    content_type VARCHAR(100) DEFAULT 'image/jpeg',
    storage_path VARCHAR(300) NOT NULL,
    uploaded_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_student_doc_type UNIQUE (student_id, doc_type)
);

CREATE INDEX IF NOT EXISTS ix_student_documents_student_id ON student_documents (student_id);