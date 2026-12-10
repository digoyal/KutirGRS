-- Signed / scanned admission application (image) after Applied stage.
ALTER TABLE student_exams
  ADD COLUMN IF NOT EXISTS application_form_scan VARCHAR(300);