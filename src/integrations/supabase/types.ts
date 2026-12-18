export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      cab_types: {
        Row: {
          ac: boolean
          active: boolean
          cost: number
          created_at: string
          features: string
          id: string
          model: string
          name: string
          seats: number
        }
        ComputedFields: never
        Insert: {
          ac?: boolean
          active?: boolean
          cost?: number
          created_at?: string
          features?: string
          id?: string
          model?: string
          name: string
          seats?: number
        }
        Update: {
          ac?: boolean
          active?: boolean
          cost?: number
          created_at?: string
          features?: string
          id?: string
          model?: string
          name?: string
          seats?: number
        }
        Relationships: []
      }
      charge_items: {
        Row: {
          active: boolean
          amount: number
          created_at: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          amount?: number
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          active?: boolean
          amount?: number
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      driver_bata_bills: {
        Row: {
          amount: number
          bill_code: string
          created_at: string
          created_by: string | null
          driver_id: string
          driver_name: string
          driver_phone: string
          id: string
          note: string
          paid_at: string | null
          status: string
          trip_ids: string[]
        }
        ComputedFields: never
        Insert: {
          amount?: number
          bill_code?: string
          created_at?: string
          created_by?: string | null
          driver_id: string
          driver_name?: string
          driver_phone?: string
          id?: string
          note?: string
          paid_at?: string | null
          status?: string
          trip_ids?: string[]
        }
        Update: {
          amount?: number
          bill_code?: string
          created_at?: string
          created_by?: string | null
          driver_id?: string
          driver_name?: string
          driver_phone?: string
          id?: string
          note?: string
          paid_at?: string | null
          status?: string
          trip_ids?: string[]
        }
        Relationships: []
      }
      profiles: {
        Row: {
          address: string | null
          created_at: string
          dob: string | null
          email: string
          emergency_contact: string | null
          full_name: string
          id: string
          license_no: string | null
          phone: string
          status: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          dob?: string | null
          email?: string
          emergency_contact?: string | null
          full_name?: string
          id: string
          license_no?: string | null
          phone?: string
          status?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          dob?: string | null
          email?: string
          emergency_contact?: string | null
          full_name?: string
          id?: string
          license_no?: string | null
          phone?: string
          status?: string
        }
        Relationships: []
      }
      settings: {
        Row: {
          default_payment_link: string
          driver_bata: number
          id: number
          include_driver_bata_in_invoice: boolean
          minimum_fare: number
          minimum_km: number
          rate_per_km: number
          trip_type_configs: NonNullable<Json>
          up_down: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          default_payment_link?: string
          driver_bata?: number
          id?: number
          include_driver_bata_in_invoice?: boolean
          minimum_fare?: number
          minimum_km?: number
          rate_per_km?: number
          trip_type_configs?: NonNullable<Json>
          up_down?: boolean
          updated_at?: string
        }
        Update: {
          default_payment_link?: string
          driver_bata?: number
          id?: number
          include_driver_bata_in_invoice?: boolean
          minimum_fare?: number
          minimum_km?: number
          rate_per_km?: number
          trip_type_configs?: NonNullable<Json>
          up_down?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      trips: {
        Row: {
          admin_charges: NonNullable<Json>
          advance_amount: number | null
          cab_charge: number
          cab_details: string | null
          cab_type: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          closed_at: string | null
          created_at: string
          customer_email: string
          customer_name: string
          customer_phone: string
          distance_km: number
          driver_bata: number
          driver_bata_enabled: boolean
          driver_bata_included: boolean
          driver_bata_mode: string
          driver_bata_settled: boolean
          driver_bata_settled_at: string | null
          driver_bata_value: number
          driver_id: string
          driver_name: string
          duration_min: number
          end_address: string
          end_lat: number | null
          end_lng: number | null
          end_odometer: number | null
          end_time: string | null
          extra_charges: NonNullable<Json>
          guests: number
          id: string
          invoiced_at: string | null
          km_charge: number
          minimum_fare: number
          minimum_km: number
          paid_at: string | null
          payment_link: string
          rate_per_km: number
          start_address: string
          start_lat: number | null
          start_lng: number | null
          start_odometer: number | null
          start_odometer_photo: string | null
          end_odometer_photo: string | null
          odometer_verified: boolean
          odometer_verified_at: string | null
          start_time: string | null
          status: string
          total_amount: number
          trip_code: string
          trip_type: string
          up_down: boolean
          vehicle_no: string
        }
        ComputedFields: never
        Insert: {
          admin_charges?: NonNullable<Json>
          advance_amount?: number | null
          cab_charge?: number
          cab_details?: string | null
          cab_type?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          closed_at?: string | null
          created_at?: string
          customer_email?: string
          customer_name: string
          customer_phone: string
          distance_km?: number
          driver_bata?: number
          driver_bata_enabled?: boolean
          driver_bata_included?: boolean
          driver_bata_mode?: string
          driver_bata_settled?: boolean
          driver_bata_settled_at?: string | null
          driver_bata_value?: number
          driver_id: string
          driver_name?: string
          duration_min?: number
          end_address?: string
          end_lat?: number | null
          end_lng?: number | null
          end_odometer?: number | null
          end_time?: string | null
          extra_charges?: NonNullable<Json>
          guests?: number
          id?: string
          invoiced_at?: string | null
          km_charge?: number
          minimum_fare?: number
          minimum_km?: number
          paid_at?: string | null
          payment_link?: string
          rate_per_km?: number
          start_address?: string
          start_lat?: number | null
          start_lng?: number | null
          start_odometer?: number | null
          start_odometer_photo?: string | null
          end_odometer_photo?: string | null
          odometer_verified?: boolean
          odometer_verified_at?: string | null
          start_time?: string | null
          status?: string
          total_amount?: number
          trip_code?: string
          trip_type?: string
          up_down?: boolean
          vehicle_no?: string
        }
        Update: {
          admin_charges?: NonNullable<Json>
          advance_amount?: number | null
          cab_charge?: number
          cab_details?: string | null
          cab_type?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          closed_at?: string | null
          created_at?: string
          customer_email?: string
          customer_name?: string
          customer_phone?: string
          distance_km?: number
          driver_bata?: number
          driver_bata_enabled?: boolean
          driver_bata_included?: boolean
          driver_bata_mode?: string
          driver_bata_settled?: boolean
          driver_bata_settled_at?: string | null
          driver_bata_value?: number
          driver_id?: string
          driver_name?: string
          duration_min?: number
          end_address?: string
          end_lat?: number | null
          end_lng?: number | null
          end_odometer?: number | null
          end_time?: string | null
          extra_charges?: NonNullable<Json>
          guests?: number
          id?: string
          invoiced_at?: string | null
          km_charge?: number
          minimum_fare?: number
          minimum_km?: number
          paid_at?: string | null
          payment_link?: string
          rate_per_km?: number
          start_address?: string
          start_lat?: number | null
          start_lng?: number | null
          start_odometer?: number | null
          start_odometer_photo?: string | null
          end_odometer_photo?: string | null
          odometer_verified?: boolean
          odometer_verified_at?: string | null
          start_time?: string | null
          status?: string
          total_amount?: number
          trip_code?: string
          trip_type?: string
          up_down?: boolean
          vehicle_no?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_approved_driver: { Args: { _user_id: string }; Returns: boolean }
      mark_driver_bata_bill_paid: {
        Args: { _bill_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "driver"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "driver"],
    },
  },
} as const
