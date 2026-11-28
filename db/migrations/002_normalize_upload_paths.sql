-- Files are now located by stored_name under uploads/. Normalise relative_path
-- (records written on Windows used backslashes) so the column stays truthful.
UPDATE uploaded_files
SET relative_path = 'uploads/' || stored_name
WHERE relative_path <> 'uploads/' || stored_name;
