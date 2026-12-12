export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      appointments: {
        Row: {
          created_at: string
          doctor_id: string
          doctor_notes: string | null
          id: string
          is_room_unlocked: boolean
          patient_id: string
          prescription: string | null
          room_id: string
          scheduled_end: string
          scheduled_start: string
          status: 'pending' | 'accepted' | 'rejected' | 'completed' | 'cancelled'
          symptoms_description: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          doctor_id: string
          doctor_notes?: string | null
          id?: string
          is_room_unlocked?: boolean
          patient_id: string
          prescription?: string | null
          room_id: string
          scheduled_end: string
          scheduled_start: string
          status?: 'pending' | 'accepted' | 'rejected' | 'completed' | 'cancelled'
          symptoms_description: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          doctor_id?: string
          doctor_notes?: string | null
          id?: string
          is_room_unlocked?: boolean
          patient_id?: string
          prescription?: string | null
          room_id?: string
          scheduled_end?: string
          scheduled_start?: string
          status?: 'pending' | 'accepted' | 'rejected' | 'completed' | 'cancelled'
          symptoms_description?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_doctor_id_fkey"
            columns: ["doctor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_patient_id_fkey"
            columns: ["patient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      departments: {
        Row: {
          created_at: string
          description: string | null
          head_doctor_id: string | null
          icon: string | null
          id: string
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          head_doctor_id?: string | null
          icon?: string | null
          id?: string
          name: string
          slug: string
        }
        Update: {
          created_at?: string
          description?: string | null
          head_doctor_id?: string | null
          icon?: string | null
          id?: string
          name?: string
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "departments_head_doctor_id_fkey"
            columns: ["head_doctor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hospital_info: {
        Row: {
          author_id: string | null
          category: 'announcement' | 'service' | 'facility' | 'contact_emergency'
          content: string
          created_at: string
          id: string
          is_published: boolean
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          category: 'announcement' | 'service' | 'facility' | 'contact_emergency'
          content: string
          created_at?: string
          id?: string
          is_published?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          category?: 'announcement' | 'service' | 'facility' | 'contact_emergency'
          content?: string
          created_at?: string
          id?: string
          is_published?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "hospital_info_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          consultation_fee: number | null
          created_at: string
          department: string | null
          full_name: string
          id: string
          license_number: string | null
          phone: string | null
          role: 'doctor' | 'user'
          specialization: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          consultation_fee?: number | null
          created_at?: string
          department?: string | null
          full_name: string
          id: string
          license_number?: string | null
          phone?: string | null
          role: 'doctor' | 'user'
          specialization?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          consultation_fee?: number | null
          created_at?: string
          department?: string | null
          full_name?: string
          id?: string
          license_number?: string | null
          phone?: string | null
          role?: 'doctor' | 'user'
          specialization?: string | null
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
