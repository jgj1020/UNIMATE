-- UNIMATE PostgreSQL 17+, migration 001. Executed transactionally by server/db/migrate.mjs.
-- No example users, schools, menus or personal data are inserted.
CREATE TABLE unimate.users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email varchar(254) NOT NULL UNIQUE CHECK (email = lower(btrim(email)) AND email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
    name varchar(24) NOT NULL CHECK (btrim(name) <> ''),
    password_scheme varchar(32) NOT NULL DEFAULT 'scrypt-node-v1' CHECK (password_scheme = 'scrypt-node-v1'),
    password_salt char(32) NOT NULL CHECK (password_salt ~ '^[0-9a-f]{32}$'),
    password_hash char(128) NOT NULL CHECK (password_hash ~ '^[0-9a-f]{128}$'),
    legacy_revision integer NOT NULL DEFAULT 0 CHECK (legacy_revision >= 0),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE unimate.sessions (
    token_hash char(64) PRIMARY KEY CHECK (token_hash ~ '^[0-9a-f]{64}$'),
    user_id uuid NOT NULL REFERENCES unimate.users(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL CHECK (expires_at > created_at)
);
CREATE INDEX sessions_user_idx ON unimate.sessions(user_id);
CREATE INDEX sessions_expiry_idx ON unimate.sessions(expires_at);

-- Shared catalogue: intentionally empty. Private user-entered schools never create public catalogue entries.
CREATE TABLE unimate.universities (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name varchar(100) NOT NULL CHECK (btrim(name) <> ''),
    campus_name varchar(100) NOT NULL DEFAULT '',
    region varchar(100) NOT NULL DEFAULT '',
    source_url text,
    verified_at timestamptz,
    UNIQUE (name, campus_name, region),
    CHECK (verified_at IS NULL OR source_url IS NOT NULL)
);
CREATE TABLE unimate.departments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    university_id uuid NOT NULL REFERENCES unimate.universities(id),
    name varchar(100) NOT NULL CHECK (btrim(name) <> ''),
    source_url text,
    verified_at timestamptz,
    UNIQUE (university_id, id),
    UNIQUE (university_id, name),
    CHECK (verified_at IS NULL OR source_url IS NOT NULL)
);

CREATE TABLE unimate.study_contexts (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES unimate.users(id) ON DELETE CASCADE,
    legacy_scope varchar(500) NOT NULL CHECK (btrim(legacy_scope) <> ''),
    school_key varchar(100) NOT NULL CHECK (btrim(school_key) <> ''),
    school_name varchar(70) NOT NULL CHECK (btrim(school_name) <> ''),
    department_name varchar(60) NOT NULL CHECK (btrim(department_name) <> ''),
    grade varchar(2) NOT NULL CHECK (grade IN ('1','2','3','4','5+')),
    university_id uuid REFERENCES unimate.universities(id),
    department_id uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, id),
    UNIQUE (user_id, legacy_scope),
    UNIQUE (user_id, id, school_key, school_name),
    FOREIGN KEY (university_id, department_id) REFERENCES unimate.departments(university_id, id),
    CHECK (department_id IS NULL OR university_id IS NOT NULL),
    CHECK (legacy_scope::jsonb = jsonb_build_array(school_key,school_name,department_name,grade))
);
CREATE TABLE unimate.campus_contexts (
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES unimate.users(id) ON DELETE CASCADE,
    legacy_scope varchar(500) NOT NULL CHECK (btrim(legacy_scope) <> ''),
    school_key varchar(100) NOT NULL CHECK (btrim(school_key) <> ''),
    school_name varchar(70) NOT NULL CHECK (btrim(school_name) <> ''),
    campus_area varchar(80) NOT NULL DEFAULT '',
    university_id uuid REFERENCES unimate.universities(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, id),
    UNIQUE (user_id, legacy_scope),
    UNIQUE (user_id, id, school_key, school_name),
    CHECK (legacy_scope::jsonb = jsonb_build_array(school_key,school_name,campus_area))
);

-- Create this row at onboarding or import. Null selection represents an account that has not onboarded.
CREATE TABLE unimate.user_profiles (
    user_id uuid PRIMARY KEY REFERENCES unimate.users(id) ON DELETE CASCADE,
    nickname varchar(24) CHECK (nickname IS NULL OR btrim(nickname) <> ''),
    assistant_name varchar(20) CHECK (assistant_name IS NULL OR btrim(assistant_name) <> ''),
    current_study_context_id uuid,
    current_campus_context_id uuid,
    school_key varchar(100),
    school_name varchar(70),
    weekly_budget integer NOT NULL DEFAULT 0 CHECK (weekly_budget BETWEEN 0 AND 100000000),
    meal_taste varchar(12) CHECK (meal_taste IN ('any','hearty','spicy','light','noodles','budget')),
    revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
    updated_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (user_id,current_study_context_id,school_key,school_name) REFERENCES unimate.study_contexts(user_id,id,school_key,school_name),
    FOREIGN KEY (user_id,current_campus_context_id,school_key,school_name) REFERENCES unimate.campus_contexts(user_id,id,school_key,school_name),
    CHECK (
        (nickname IS NULL AND assistant_name IS NULL AND current_study_context_id IS NULL AND current_campus_context_id IS NULL AND school_key IS NULL AND school_name IS NULL)
        OR
        (nickname IS NOT NULL AND assistant_name IS NOT NULL AND current_study_context_id IS NOT NULL AND current_campus_context_id IS NOT NULL AND school_key IS NOT NULL AND school_name IS NOT NULL)
    )
);

-- Existing UI IDs were strings, not necessarily UUIDs. Preserve them exactly and scope uniqueness by owner.
CREATE TABLE unimate.events (
    user_id uuid NOT NULL,
    id varchar(100) NOT NULL DEFAULT gen_random_uuid()::text CHECK (btrim(id) <> ''),
    study_context_id uuid NOT NULL,
    title varchar(100) NOT NULL CHECK (btrim(title) <> ''),
    detail varchar(500) NOT NULL DEFAULT '',
    kind varchar(12) NOT NULL CHECK (kind IN ('class','break','personal','assignment')),
    day smallint NOT NULL CHECK (day BETWEEN 0 AND 6),
    start_time time(0) NOT NULL CHECK (start_time < time '24:00' AND extract(second from start_time) = 0),
    duration_minutes integer NOT NULL CHECK (duration_minutes BETWEEN 1 AND 1440),
    event_date date,
    due_date date,
    sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
    revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id,id),
    FOREIGN KEY (user_id,study_context_id) REFERENCES unimate.study_contexts(user_id,id),
    CHECK ((kind='assignment' AND due_date IS NOT NULL AND event_date IS NULL) OR (kind<>'assignment' AND due_date IS NULL)),
    CHECK (event_date IS NULL OR day = extract(isodow from event_date)::int - 1),
    CHECK (due_date IS NULL OR day = extract(isodow from due_date)::int - 1)
);
CREATE INDEX events_week_idx ON unimate.events(user_id,study_context_id,day,start_time) WHERE event_date IS NULL AND kind<>'assignment';
CREATE INDEX events_date_idx ON unimate.events(user_id,study_context_id,event_date,start_time) WHERE event_date IS NOT NULL;
CREATE INDEX events_due_idx ON unimate.events(user_id,study_context_id,due_date) WHERE kind='assignment';
CREATE INDEX events_context_idx ON unimate.events(user_id,study_context_id);

CREATE TABLE unimate.notes (
    user_id uuid NOT NULL,
    id varchar(100) NOT NULL DEFAULT gen_random_uuid()::text CHECK (btrim(id) <> ''),
    study_context_id uuid NOT NULL,
    title varchar(120) NOT NULL CHECK (btrim(title) <> ''),
    subject varchar(100) NOT NULL DEFAULT '',
    content varchar(20000) NOT NULL DEFAULT '',
    summary varchar(3000),
    generation_source varchar(5) CHECK (generation_source IN ('ai','local')),
    sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
    revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id,id),
    FOREIGN KEY (user_id,study_context_id) REFERENCES unimate.study_contexts(user_id,id)
);
CREATE INDEX notes_context_idx ON unimate.notes(user_id,study_context_id,sort_order,id);

CREATE TABLE unimate.study_cards (
    user_id uuid NOT NULL,
    note_id varchar(100) NOT NULL,
    id varchar(100) NOT NULL DEFAULT gen_random_uuid()::text CHECK (btrim(id) <> ''),
    question varchar(500) NOT NULL CHECK (btrim(question) <> ''),
    answer varchar(500) NOT NULL CHECK (btrim(answer) <> ''),
    evidence varchar(1000),
    position integer NOT NULL CHECK (position >= 0),
    PRIMARY KEY (user_id,note_id,id),
    UNIQUE (user_id,note_id,position),
    FOREIGN KEY (user_id,note_id) REFERENCES unimate.notes(user_id,id) ON DELETE CASCADE
);

CREATE TABLE unimate.quiz_attempts (
    user_id uuid NOT NULL,
    id varchar(100) NOT NULL DEFAULT gen_random_uuid()::text CHECK (btrim(id) <> ''),
    study_context_id uuid NOT NULL,
    finished_at timestamptz NOT NULL,
    total integer NOT NULL CHECK (total BETWEEN 1 AND 500),
    correct integer NOT NULL CHECK (correct BETWEEN 0 AND total),
    points integer NOT NULL CHECK (points BETWEEN 0 AND 1000000),
    best_streak integer NOT NULL CHECK (best_streak BETWEEN 0 AND correct),
    sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
    PRIMARY KEY (user_id,id),
    FOREIGN KEY (user_id,study_context_id) REFERENCES unimate.study_contexts(user_id,id)
);
CREATE INDEX attempts_context_idx ON unimate.quiz_attempts(user_id,study_context_id,finished_at DESC);

CREATE TABLE unimate.meals (
    user_id uuid NOT NULL,
    id varchar(100) NOT NULL DEFAULT gen_random_uuid()::text CHECK (btrim(id) <> ''),
    campus_context_id uuid NOT NULL,
    name varchar(100) NOT NULL CHECK (btrim(name) <> ''),
    price integer NOT NULL CHECK (price BETWEEN 0 AND 100000000),
    category varchar(8) NOT NULL CHECK (category IN ('rice','noodles','other')),
    location_type varchar(8) NOT NULL CHECK (location_type IN ('campus','nearby')),
    venue varchar(120) NOT NULL CHECK (btrim(venue) <> ''),
    address varchar(200) NOT NULL DEFAULT '',
    detail varchar(500) NOT NULL DEFAULT '',
    sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
    revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id,id),
    FOREIGN KEY (user_id,campus_context_id) REFERENCES unimate.campus_contexts(user_id,id)
);
CREATE INDEX meals_context_idx ON unimate.meals(user_id,campus_context_id,location_type,price);

CREATE TABLE unimate.favorites (
    user_id uuid NOT NULL,
    meal_id varchar(100) NOT NULL,
    sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
    PRIMARY KEY (user_id,meal_id),
    FOREIGN KEY (user_id,meal_id) REFERENCES unimate.meals(user_id,id) ON DELETE CASCADE
);

CREATE TABLE unimate.expenses (
    user_id uuid NOT NULL,
    id varchar(100) NOT NULL DEFAULT gen_random_uuid()::text CHECK (btrim(id) <> ''),
    campus_context_id uuid NOT NULL,
    name varchar(100) NOT NULL CHECK (btrim(name) <> ''),
    amount integer NOT NULL CHECK (amount BETWEEN 0 AND 100000000),
    expense_date date NOT NULL,
    sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
    revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id,id),
    FOREIGN KEY (user_id,campus_context_id) REFERENCES unimate.campus_contexts(user_id,id)
);
CREATE INDEX expenses_user_date_idx ON unimate.expenses(user_id,expense_date);
CREATE INDEX expenses_context_idx ON unimate.expenses(user_id,campus_context_id,expense_date);

CREATE TABLE unimate.ai_request_metrics (
    user_id uuid NOT NULL REFERENCES unimate.users(id) ON DELETE CASCADE,
    id uuid NOT NULL DEFAULT gen_random_uuid(),
    provider varchar(32) NOT NULL CHECK (provider IN ('gemini','openai','local')),
    model varchar(128),
    operation varchar(16) NOT NULL CHECK (operation IN ('lecture','assistant')),
    http_status smallint CHECK (http_status BETWEEN 100 AND 599),
    duration_ms integer NOT NULL CHECK (duration_ms >= 0),
    input_tokens integer CHECK (input_tokens >= 0),
    output_tokens integer CHECK (output_tokens >= 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id,id)
);
CREATE INDEX ai_usage_idx ON unimate.ai_request_metrics(user_id,created_at DESC);

-- Operational metadata, accessible to migration owner only; no source path, credential or user content.
CREATE TABLE unimate.import_runs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    source_digest char(64) NOT NULL UNIQUE CHECK (source_digest ~ '^[0-9a-f]{64}$'),
    account_count integer NOT NULL CHECK (account_count >= 0),
    counts jsonb NOT NULL CHECK (jsonb_typeof(counts)='object'),
    imported_at timestamptz NOT NULL DEFAULT now()
);

-- Trusted server sets the authenticated account id locally inside an explicit transaction.
-- Missing/empty context is denial by default; never grant these roles to browsers or end users.
CREATE FUNCTION unimate.current_user_id() RETURNS uuid LANGUAGE sql STABLE
SET search_path = pg_catalog
AS $$ SELECT nullif(current_setting('unimate.user_id',true),'')::uuid $$;
CREATE FUNCTION unimate.advance_revision() RETURNS trigger LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
    NEW.revision := OLD.revision + 1;
    NEW.updated_at := clock_timestamp();
    RETURN NEW;
END
$$;
DO $$
DECLARE table_name text;
BEGIN
    FOREACH table_name IN ARRAY ARRAY['user_profiles','events','notes','meals','expenses'] LOOP
        EXECUTE format('CREATE TRIGGER advance_revision BEFORE UPDATE ON unimate.%I FOR EACH ROW EXECUTE FUNCTION unimate.advance_revision()',table_name);
    END LOOP;
    FOREACH table_name IN ARRAY ARRAY['study_contexts','campus_contexts','user_profiles','events','notes','study_cards','quiz_attempts','meals','favorites','expenses','ai_request_metrics'] LOOP
        EXECUTE format('ALTER TABLE unimate.%I ENABLE ROW LEVEL SECURITY',table_name);
        EXECUTE format('ALTER TABLE unimate.%I FORCE ROW LEVEL SECURITY',table_name);
        EXECUTE format('CREATE POLICY own_rows ON unimate.%I USING (user_id = unimate.current_user_id()) WITH CHECK (user_id = unimate.current_user_id())',table_name);
    END LOOP;
END $$;

-- Invoker views respect underlying row policies when the application role queries them.
CREATE VIEW unimate.note_card_counts WITH (security_invoker=true) AS
SELECT n.user_id,n.id,n.study_context_id,n.title,n.updated_at,count(c.id)::integer AS card_count
FROM unimate.notes n LEFT JOIN unimate.study_cards c ON c.user_id=n.user_id AND c.note_id=n.id
GROUP BY n.user_id,n.id;

CREATE VIEW unimate.quiz_progress WITH (security_invoker=true) AS
SELECT user_id,study_context_id,count(*)::integer AS attempts,sum(total) AS questions,sum(correct) AS correct,
       sum(points) AS xp,max(best_streak) AS best_streak
FROM unimate.quiz_attempts GROUP BY user_id,study_context_id;

CREATE VIEW unimate.weekly_expenses WITH (security_invoker=true) AS
SELECT user_id,(expense_date - (extract(isodow from expense_date)::integer - 1)) AS week_start,
       sum(amount) AS spent
FROM unimate.expenses GROUP BY 1,2;

REVOKE ALL ON ALL TABLES IN SCHEMA unimate FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA unimate FROM PUBLIC;
REVOKE ALL ON SCHEMA unimate FROM PUBLIC;
