export type UserRole = 'admin' | 'editor' | 'viewer'

export interface Organization {
  id: string
  name: string
  created_at: string
}

export interface Profile {
  id: string
  organization_id: string
  full_name: string
  role: UserRole
  avatar_url: string | null
  created_at: string
}

export interface Project {
  id: string
  organization_id: string
  name: string
  address: string | null
  description: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface Floor {
  id: string
  project_id: string
  name: string
  order_index: number
  plan_file_path: string | null
  plan_file_type: 'image' | 'pdf' | null
  plan_width: number | null
  plan_height: number | null
  created_at: string
}

export interface ColorLegendEntry {
  id: string
  project_id: string
  color: string
  label: string
  order_index: number
}

export interface Marker {
  id: string
  floor_id: string
  legend_entry_id: string | null
  x_pct: number
  y_pct: number
  comment: string | null
  created_by: string | null
  created_at: string
  updated_at: string
  legend_entry?: ColorLegendEntry
}

export interface MarkerPhoto {
  id: string
  marker_id: string
  file_path: string
  file_name: string
  order_index: number
  uploaded_by: string | null
  created_at: string
}
