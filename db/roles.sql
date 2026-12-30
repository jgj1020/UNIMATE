-- Execute separately as a trusted database administrator. NOLOGIN groups, not end-user credentials.
-- Do not reuse these role names for another application. Provision login roles separately.
DO $$
DECLARE role_name text;
BEGIN
    FOREACH role_name IN ARRAY ARRAY['unimate_app','unimate_auth'] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=role_name) THEN
            EXECUTE format('CREATE ROLE %I NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS',role_name);
        ELSIF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=role_name
            AND (rolcanlogin OR rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)) THEN
            RAISE EXCEPTION 'Unsafe existing role: %', role_name;
        END IF;
        IF EXISTS (SELECT 1 FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.member WHERE r.rolname=role_name) THEN
            RAISE EXCEPTION 'Unexpected inherited role: %', role_name;
        END IF;
    END LOOP;
END $$;
GRANT USAGE ON SCHEMA unimate TO unimate_app,unimate_auth;
GRANT EXECUTE ON FUNCTION unimate.current_user_id() TO unimate_app;
GRANT SELECT ON unimate.universities,unimate.departments TO unimate_app;
GRANT SELECT,INSERT ON unimate.study_contexts,unimate.campus_contexts TO unimate_app;
GRANT SELECT,INSERT,UPDATE ON unimate.user_profiles TO unimate_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON unimate.events,unimate.notes,unimate.study_cards,unimate.meals,unimate.favorites,unimate.expenses TO unimate_app;
GRANT SELECT,INSERT ON unimate.quiz_attempts,unimate.ai_request_metrics TO unimate_app;
GRANT SELECT ON unimate.note_card_counts,unimate.quiz_progress,unimate.weekly_expenses TO unimate_app;
-- Authentication service may see credential hashes and sessions, but has no access to private content.
GRANT SELECT,INSERT ON unimate.users TO unimate_auth;
GRANT UPDATE (name,password_scheme,password_salt,password_hash) ON unimate.users TO unimate_auth;
GRANT SELECT,INSERT,DELETE ON unimate.sessions TO unimate_auth;
-- Deliberately no TRUNCATE, DDL, account deletion, shared catalogue writes or migration metadata access.
