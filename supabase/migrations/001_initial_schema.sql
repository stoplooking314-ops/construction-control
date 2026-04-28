-- =====================================================
-- Construction Control App — Initial Schema
-- =====================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =====================================================
-- TABLES
-- =====================================================

CREATE TABLE organizations (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  created_at  timestamptz DEFAULT now()
);

CREATE TABLE profiles (
  id              uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES organizations(id) ON DELETE SET NULL,
  full_name       text NOT NULL DEFAULT '',
  role            text NOT NULL DEFAULT 'editor' CHECK (role IN ('admin', 'editor', 'viewer')),
  avatar_url      text,
  created_at      timestamptz DEFAULT now()
);

CREATE TABLE projects (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES organizations(id) ON DELETE CASCADE NOT NULL,
  name            text NOT NULL,
  address         text,
  description     text,
  created_by      uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now()
);

CREATE TABLE floors (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id      uuid REFERENCES projects(id) ON DELETE CASCADE NOT NULL,
  name            text NOT NULL,
  order_index     integer NOT NULL DEFAULT 0,
  plan_file_path  text,
  plan_file_type  text CHECK (plan_file_type IN ('image', 'pdf')),
  plan_width      integer,
  plan_height     integer,
  created_at      timestamptz DEFAULT now()
);

CREATE TABLE color_legend_entries (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  uuid REFERENCES projects(id) ON DELETE CASCADE NOT NULL,
  color       text NOT NULL DEFAULT '#ef4444',
  label       text NOT NULL,
  order_index integer NOT NULL DEFAULT 0
);

CREATE TABLE markers (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  floor_id        uuid REFERENCES floors(id) ON DELETE CASCADE NOT NULL,
  legend_entry_id uuid REFERENCES color_legend_entries(id) ON DELETE SET NULL,
  x_pct           numeric(6,4) NOT NULL,
  y_pct           numeric(6,4) NOT NULL,
  comment         text,
  created_by      uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now()
);

CREATE TABLE marker_photos (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  marker_id   uuid REFERENCES markers(id) ON DELETE CASCADE NOT NULL,
  file_path   text NOT NULL,
  file_name   text NOT NULL,
  order_index integer NOT NULL DEFAULT 0,
  uploaded_by uuid REFERENCES profiles(id) ON DELETE SET NULL,
  created_at  timestamptz DEFAULT now()
);

-- =====================================================
-- INDEXES
-- =====================================================

CREATE INDEX idx_profiles_org ON profiles(organization_id);
CREATE INDEX idx_projects_org ON projects(organization_id);
CREATE INDEX idx_floors_project ON floors(project_id);
CREATE INDEX idx_legend_project ON color_legend_entries(project_id);
CREATE INDEX idx_markers_floor ON markers(floor_id);
CREATE INDEX idx_marker_photos_marker ON marker_photos(marker_id);

-- =====================================================
-- UPDATED_AT TRIGGER
-- =====================================================

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER projects_updated_at
  BEFORE UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER markers_updated_at
  BEFORE UPDATE ON markers
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- =====================================================
-- AUTO-CREATE PROFILE ON SIGNUP
-- =====================================================

CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  new_org_id uuid;
BEGIN
  -- Create a personal organization for first signup
  INSERT INTO organizations (name)
  VALUES (COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email, 'My Organization'))
  RETURNING id INTO new_org_id;

  INSERT INTO profiles (id, organization_id, full_name, role)
  VALUES (
    NEW.id,
    new_org_id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    'admin'
  );

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- =====================================================
-- ROW LEVEL SECURITY
-- =====================================================

ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE floors ENABLE ROW LEVEL SECURITY;
ALTER TABLE color_legend_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE markers ENABLE ROW LEVEL SECURITY;
ALTER TABLE marker_photos ENABLE ROW LEVEL SECURITY;

-- Helper function: get current user's organization_id
CREATE OR REPLACE FUNCTION my_org_id()
RETURNS uuid AS $$
  SELECT organization_id FROM profiles WHERE id = auth.uid()
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- Helper function: get current user's role
CREATE OR REPLACE FUNCTION my_role()
RETURNS text AS $$
  SELECT role FROM profiles WHERE id = auth.uid()
$$ LANGUAGE sql STABLE SECURITY DEFINER;

-- ORGANIZATIONS
CREATE POLICY "members can view own org"
  ON organizations FOR SELECT
  USING (id = my_org_id());

-- PROFILES
CREATE POLICY "members can view org profiles"
  ON profiles FOR SELECT
  USING (organization_id = my_org_id());

CREATE POLICY "users can update own profile"
  ON profiles FOR UPDATE
  USING (id = auth.uid());

-- PROJECTS
CREATE POLICY "members can view projects"
  ON projects FOR SELECT
  USING (organization_id = my_org_id());

CREATE POLICY "editors and admins can insert projects"
  ON projects FOR INSERT
  WITH CHECK (organization_id = my_org_id() AND my_role() IN ('admin', 'editor'));

CREATE POLICY "editors and admins can update projects"
  ON projects FOR UPDATE
  USING (organization_id = my_org_id() AND my_role() IN ('admin', 'editor'));

CREATE POLICY "admins can delete projects"
  ON projects FOR DELETE
  USING (organization_id = my_org_id() AND my_role() = 'admin');

-- FLOORS
CREATE POLICY "members can view floors"
  ON floors FOR SELECT
  USING (
    project_id IN (SELECT id FROM projects WHERE organization_id = my_org_id())
  );

CREATE POLICY "editors and admins can manage floors"
  ON floors FOR INSERT
  WITH CHECK (
    project_id IN (SELECT id FROM projects WHERE organization_id = my_org_id())
    AND my_role() IN ('admin', 'editor')
  );

CREATE POLICY "editors and admins can update floors"
  ON floors FOR UPDATE
  USING (
    project_id IN (SELECT id FROM projects WHERE organization_id = my_org_id())
    AND my_role() IN ('admin', 'editor')
  );

CREATE POLICY "admins can delete floors"
  ON floors FOR DELETE
  USING (
    project_id IN (SELECT id FROM projects WHERE organization_id = my_org_id())
    AND my_role() = 'admin'
  );

-- COLOR LEGEND ENTRIES
CREATE POLICY "members can view legend"
  ON color_legend_entries FOR SELECT
  USING (
    project_id IN (SELECT id FROM projects WHERE organization_id = my_org_id())
  );

CREATE POLICY "editors and admins can manage legend"
  ON color_legend_entries FOR ALL
  USING (
    project_id IN (SELECT id FROM projects WHERE organization_id = my_org_id())
    AND my_role() IN ('admin', 'editor')
  );

-- MARKERS
CREATE POLICY "members can view markers"
  ON markers FOR SELECT
  USING (
    floor_id IN (
      SELECT f.id FROM floors f
      JOIN projects p ON p.id = f.project_id
      WHERE p.organization_id = my_org_id()
    )
  );

CREATE POLICY "editors and admins can insert markers"
  ON markers FOR INSERT
  WITH CHECK (
    floor_id IN (
      SELECT f.id FROM floors f
      JOIN projects p ON p.id = f.project_id
      WHERE p.organization_id = my_org_id()
    )
    AND my_role() IN ('admin', 'editor')
  );

CREATE POLICY "editors and admins can update markers"
  ON markers FOR UPDATE
  USING (
    floor_id IN (
      SELECT f.id FROM floors f
      JOIN projects p ON p.id = f.project_id
      WHERE p.organization_id = my_org_id()
    )
    AND my_role() IN ('admin', 'editor')
  );

CREATE POLICY "admins can delete markers"
  ON markers FOR DELETE
  USING (
    floor_id IN (
      SELECT f.id FROM floors f
      JOIN projects p ON p.id = f.project_id
      WHERE p.organization_id = my_org_id()
    )
    AND my_role() IN ('admin', 'editor')
  );

-- MARKER PHOTOS
CREATE POLICY "members can view marker photos"
  ON marker_photos FOR SELECT
  USING (
    marker_id IN (
      SELECT m.id FROM markers m
      JOIN floors f ON f.id = m.floor_id
      JOIN projects p ON p.id = f.project_id
      WHERE p.organization_id = my_org_id()
    )
  );

CREATE POLICY "editors and admins can manage marker photos"
  ON marker_photos FOR ALL
  USING (
    marker_id IN (
      SELECT m.id FROM markers m
      JOIN floors f ON f.id = m.floor_id
      JOIN projects p ON p.id = f.project_id
      WHERE p.organization_id = my_org_id()
    )
    AND my_role() IN ('admin', 'editor')
  );
