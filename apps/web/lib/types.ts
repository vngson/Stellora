export type Profile = {
  id: string;
  name: string;
  email: string;
  role: "admin" | "user";
  status: "active" | "blocked";
  must_change_password: boolean;
  created_at: string;
  last_sign_in_at?: string;
  device_count?: number;
};
export type Family = { id: string; name: string; owner_id: string };
export type Member = {
  family_id: string;
  user_id: string;
  share_location: boolean;
  share_history: boolean;
};
export type Device = {
  id: string;
  user_id: string;
  name: string;
  sharing: boolean;
  revoked_at: string | null;
  last_seen_at: string | null;
  battery_level: number | null;
};
export type Point = {
  id?: string;
  device_id: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  address?: string | null;
  battery_level: number | null;
  recorded_at: string;
};
export type Invitation = {
  id: string;
  family_id: string;
  user_id: string;
  expires_at: string;
};
export type Audit = {
  id: number;
  actor_name?: string | null;
  target_name?: string | null;
  target_email?: string | null;
  actor_id: string;
  target_user_id: string;
  action: string;
  created_at: string;
};
