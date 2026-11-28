-- Todo ids are now client-generated UUIDs. The API accepts any UUID-shaped id
-- (case-insensitive, same pattern as app/api/todo/route.ts); give every other
-- legacy id (e.g. 'draft-todo-1') a fresh UUID.
UPDATE global_todo_items
SET id = gen_random_uuid()::text
WHERE id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
