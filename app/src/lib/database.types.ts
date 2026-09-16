// Generated via `mcp__Supabase__generate_typescript_types` against the
// `dnd-vtt` Supabase project. Regenerate after schema changes instead of
// hand-editing.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: '14.5';
  };
  public: {
    Tables: {
      campaign_members: {
        Row: {
          campaign_id: string;
          joined_at: string;
          role: string;
          user_id: string;
        };
        Insert: {
          campaign_id: string;
          joined_at?: string;
          role?: string;
          user_id: string;
        };
        Update: {
          campaign_id?: string;
          joined_at?: string;
          role?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'campaign_members_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'campaign_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      campaigns: {
        Row: {
          created_at: string;
          dm_user_id: string;
          id: string;
          name: string;
        };
        Insert: {
          created_at?: string;
          dm_user_id: string;
          id?: string;
          name: string;
        };
        Update: {
          created_at?: string;
          dm_user_id?: string;
          id?: string;
          name?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'campaigns_dm_user_id_fkey';
            columns: ['dm_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      characters: {
        Row: {
          alignment: string | null;
          armor_class: number | null;
          attacks: Json;
          background: string | null;
          bonds: string;
          campaign_id: string;
          cha_score: number;
          class: string | null;
          con_score: number;
          created_at: string;
          created_by: string;
          death_save_failures: number;
          death_save_successes: number;
          dex_score: number;
          equipment: string;
          features_traits: string;
          flaws: string;
          hit_dice: string;
          hit_points_current: number;
          hit_points_max: number;
          hit_points_temp: number;
          id: string;
          ideals: string;
          initiative_bonus: number;
          int_score: number;
          level: number;
          name: string;
          owner_user_id: string | null;
          personality_traits: string;
          proficiencies_languages: string;
          proficiency_bonus: number;
          race: string | null;
          saving_throw_proficiencies: Json;
          skill_proficiencies: Json;
          speed: number;
          spell_attack_bonus: number | null;
          spell_save_dc: number | null;
          spellcasting_ability: string | null;
          spells: string;
          str_score: number;
          updated_at: string;
          wis_score: number;
        };
        Insert: {
          alignment?: string | null;
          armor_class?: number | null;
          attacks?: Json;
          background?: string | null;
          bonds?: string;
          campaign_id: string;
          cha_score?: number;
          class?: string | null;
          con_score?: number;
          created_at?: string;
          created_by: string;
          death_save_failures?: number;
          death_save_successes?: number;
          dex_score?: number;
          equipment?: string;
          features_traits?: string;
          flaws?: string;
          hit_dice?: string;
          hit_points_current?: number;
          hit_points_max?: number;
          hit_points_temp?: number;
          id?: string;
          ideals?: string;
          initiative_bonus?: number;
          int_score?: number;
          level?: number;
          name: string;
          owner_user_id?: string | null;
          personality_traits?: string;
          proficiencies_languages?: string;
          proficiency_bonus?: number;
          race?: string | null;
          saving_throw_proficiencies?: Json;
          skill_proficiencies?: Json;
          speed?: number;
          spell_attack_bonus?: number | null;
          spell_save_dc?: number | null;
          spellcasting_ability?: string | null;
          spells?: string;
          str_score?: number;
          updated_at?: string;
          wis_score?: number;
        };
        Update: {
          alignment?: string | null;
          armor_class?: number | null;
          attacks?: Json;
          background?: string | null;
          bonds?: string;
          campaign_id?: string;
          cha_score?: number;
          class?: string | null;
          con_score?: number;
          created_at?: string;
          created_by?: string;
          death_save_failures?: number;
          death_save_successes?: number;
          dex_score?: number;
          equipment?: string;
          features_traits?: string;
          flaws?: string;
          hit_dice?: string;
          hit_points_current?: number;
          hit_points_max?: number;
          hit_points_temp?: number;
          id?: string;
          ideals?: string;
          initiative_bonus?: number;
          int_score?: number;
          level?: number;
          name?: string;
          owner_user_id?: string | null;
          personality_traits?: string;
          proficiencies_languages?: string;
          proficiency_bonus?: number;
          race?: string | null;
          saving_throw_proficiencies?: Json;
          skill_proficiencies?: Json;
          speed?: number;
          spell_attack_bonus?: number | null;
          spell_save_dc?: number | null;
          spellcasting_ability?: string | null;
          spells?: string;
          str_score?: number;
          updated_at?: string;
          wis_score?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'characters_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'characters_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'characters_owner_user_id_fkey';
            columns: ['owner_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      maps: {
        Row: {
          campaign_id: string;
          created_at: string;
          created_by: string;
          fog_enabled: boolean;
          fog_revealed_cells: Json;
          grid_cell_size_px: number;
          grid_cols: number;
          grid_offset_x_px: number;
          grid_offset_y_px: number;
          grid_rows: number;
          id: string;
          image_path: string;
          name: string;
          updated_at: string;
        };
        Insert: {
          campaign_id: string;
          created_at?: string;
          created_by: string;
          fog_enabled?: boolean;
          fog_revealed_cells?: Json;
          grid_cell_size_px?: number;
          grid_cols?: number;
          grid_offset_x_px?: number;
          grid_offset_y_px?: number;
          grid_rows?: number;
          id?: string;
          image_path: string;
          name: string;
          updated_at?: string;
        };
        Update: {
          campaign_id?: string;
          created_at?: string;
          created_by?: string;
          fog_enabled?: boolean;
          fog_revealed_cells?: Json;
          grid_cell_size_px?: number;
          grid_cols?: number;
          grid_offset_x_px?: number;
          grid_offset_y_px?: number;
          grid_rows?: number;
          id?: string;
          image_path?: string;
          name?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'maps_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'maps_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string;
          email: string;
          id: string;
          is_site_admin: boolean;
        };
        Insert: {
          created_at?: string;
          display_name: string;
          email: string;
          id: string;
          is_site_admin?: boolean;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          email?: string;
          id?: string;
          is_site_admin?: boolean;
        };
        Relationships: [];
      };
      compendium_sources: {
        Row: {
          created_at: string;
          file_path: string;
          id: string;
          kind: string;
          name: string;
          updated_at: string;
          uploaded_by: string;
        };
        Insert: {
          created_at?: string;
          file_path: string;
          id?: string;
          kind?: string;
          name: string;
          updated_at?: string;
          uploaded_by: string;
        };
        Update: {
          created_at?: string;
          file_path?: string;
          id?: string;
          kind?: string;
          name?: string;
          updated_at?: string;
          uploaded_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'compendium_sources_uploaded_by_fkey';
            columns: ['uploaded_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      tokens: {
        Row: {
          campaign_id: string;
          color: string;
          created_at: string;
          created_by: string;
          grid_col: number;
          grid_row: number;
          id: string;
          image_path: string | null;
          kind: string;
          label: string;
          locked: boolean;
          map_id: string;
          owner_user_id: string | null;
          size_cells: number;
          updated_at: string;
          visible_to_players: boolean;
        };
        Insert: {
          campaign_id: string;
          color?: string;
          created_at?: string;
          created_by: string;
          grid_col?: number;
          grid_row?: number;
          id?: string;
          image_path?: string | null;
          kind?: string;
          label: string;
          locked?: boolean;
          map_id: string;
          owner_user_id?: string | null;
          size_cells?: number;
          updated_at?: string;
          visible_to_players?: boolean;
        };
        Update: {
          campaign_id?: string;
          color?: string;
          created_at?: string;
          created_by?: string;
          grid_col?: number;
          grid_row?: number;
          id?: string;
          image_path?: string | null;
          kind?: string;
          label?: string;
          locked?: boolean;
          map_id?: string;
          owner_user_id?: string | null;
          size_cells?: number;
          updated_at?: string;
          visible_to_players?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'tokens_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tokens_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tokens_map_id_fkey';
            columns: ['map_id'];
            isOneToOne: false;
            referencedRelation: 'maps';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'tokens_owner_user_id_fkey';
            columns: ['owner_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      is_campaign_dm: { Args: { p_campaign_id: string }; Returns: boolean };
      is_campaign_member: { Args: { p_campaign_id: string }; Returns: boolean };
      is_site_admin: { Args: Record<string, never>; Returns: boolean };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
