-- Signed / scanned admit card (image or PDF) after Admin Card Downloaded stage.
ALTER TABLE student_exams
  ADD COLUMN IF NOT EXISTS admit_card_scan VARCHAR(300);