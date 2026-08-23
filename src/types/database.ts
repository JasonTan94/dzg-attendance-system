/** Hand-written row types (schema v2); replace with `supabase gen types typescript` later. */

export interface Family {
  family_id: number; // 家庭編號
  address: string | null;
  phone: string | null;
  car_plate: string | null;
  introducer: string | null;
  introducer_contact: string | null;
  remark: string | null;
}

export interface Profile {
  id: string; // uuid → auth.users
  member_id: number | null; // 學員編號
  family_id: number | null;
  name_en: string | null;
  name_zh: string | null;
  ic: string;
  dob: string | null;
  relationship: string | null;
  occupation: string | null;
  marriage: 'S' | 'M' | 'D' | null;
  phone: string | null;
  phone_country: string | null; // default '+60'
  rights: number;
  group_id: number | null;
  status: 'pending' | 'approved' | 'rejected';
  active: boolean;
  year_joined: number | null;
  remark: string | null;
  shirt_size: string | null; // 衣服號碼
  school: string | null;
  grade: string | null;
  must_change_password: boolean;
  info_verified_at: string | null;
}

export interface Group {
  id: number;
  name: string;
}

export interface Course {
  id: number;
  name: string; // 弟子規／太上感應篇／了凡四訓／十善業道經／無量壽經／朱子治家格言
}

export interface ClassRow {
  id: number;
  name: string; // 愛班…啟志班 (14 fixed)
  category: '家長班' | '孩子班';
  course_id: number;
  path_order: number | null; // 1-5 parents' course path
  active: boolean;
}

export interface Assignment {
  profile_id: string;
  class_id: number;
  year: number; // one class per member per year
}

export interface ClassSession {
  id: number;
  session_date: string; // Saturdays, shared by all classes
  status: 'scheduled' | 'cancelled' | 'done';
  meal_cutoff: string | null; // Wednesday 23:59 of class week
  note: string | null;
}

export interface AttendanceRecord {
  session_id: number;
  profile_id: string;
  status: '出席' | '缺席' | '請假';
  marked_by: string | null;
  marked_at: string;
}

export interface MealBooking {
  session_id: number;
  family_id: number;
  qty: number;
  booked_by: string | null;
  distributed_qty: number | null;
  distributed_by: string | null;
  distributed_at: string | null;
}

export interface ContainerReturn {
  session_id: number;
  family_id: number;
  returned_qty: number;
  recorded_by: string | null;
  recorded_at: string;
}

export interface AppSetting {
  key: string;
  value: unknown;
}
