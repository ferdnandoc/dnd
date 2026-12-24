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
      adventure_encounters: {
        Row: {
          book_section: string | null;
          campaign_id: string;
          difficulty: string | null;
          id: string;
          install_id: string;
          key: string;
          map_id: string;
          name: string;
          notes_md: string | null;
          reinforcements: Json;
          sound_theme: string | null;
          token_keys: string[];
        };
        Insert: {
          book_section?: string | null;
          campaign_id: string;
          difficulty?: string | null;
          id?: string;
          install_id: string;
          key: string;
          map_id: string;
          name: string;
          notes_md?: string | null;
          reinforcements?: Json;
          sound_theme?: string | null;
          token_keys?: string[];
        };
        Update: {
          book_section?: string | null;
          campaign_id?: string;
          difficulty?: string | null;
          id?: string;
          install_id?: string;
          key?: string;
          map_id?: string;
          name?: string;
          notes_md?: string | null;
          reinforcements?: Json;
          sound_theme?: string | null;
          token_keys?: string[];
        };
        Relationships: [];
      };
      adventure_installs: {
        Row: {
          adventure_slug: string;
          assets: Json;
          attribution: string;
          campaign_id: string;
          edition: string;
          id: string;
          installed_at: string;
          installed_by: string | null;
          last_report: Json;
          license: string;
          schema_version: number;
          source: string;
          starting_map_id: string | null;
          title: string;
          updated_at: string;
          version: string;
        };
        Insert: {
          adventure_slug: string;
          assets?: Json;
          attribution: string;
          campaign_id: string;
          edition: string;
          id?: string;
          installed_at?: string;
          installed_by?: string | null;
          last_report?: Json;
          license: string;
          schema_version: number;
          source: string;
          starting_map_id?: string | null;
          title: string;
          updated_at?: string;
          version: string;
        };
        Update: {
          adventure_slug?: string;
          assets?: Json;
          attribution?: string;
          campaign_id?: string;
          edition?: string;
          id?: string;
          installed_at?: string;
          installed_by?: string | null;
          last_report?: Json;
          license?: string;
          schema_version?: number;
          source?: string;
          starting_map_id?: string | null;
          title?: string;
          updated_at?: string;
          version?: string;
        };
        Relationships: [];
      };
      adventure_library: {
        Row: {
          attribution: string;
          book_section_count: number;
          book_title: string | null;
          created_at: string;
          edition: string;
          id: string;
          level_max: number;
          level_min: number;
          license: string;
          monster_count: number;
          outline: Json;
          package_bytes: number;
          package_path: string;
          package_sha256: string;
          scene_count: number;
          slug: string;
          source: string;
          summary: string | null;
          title: string;
          updated_at: string;
          uploaded_by: string | null;
          version: string;
        };
        Insert: {
          attribution?: string;
          book_section_count?: number;
          book_title?: string | null;
          created_at?: string;
          edition: string;
          id?: string;
          level_max: number;
          level_min: number;
          license: string;
          monster_count?: number;
          outline?: Json;
          package_bytes: number;
          package_path: string;
          package_sha256: string;
          scene_count: number;
          slug: string;
          source: string;
          summary?: string | null;
          title: string;
          updated_at?: string;
          uploaded_by?: string | null;
          version: string;
        };
        Update: {
          attribution?: string;
          book_section_count?: number;
          book_title?: string | null;
          created_at?: string;
          edition?: string;
          id?: string;
          level_max?: number;
          level_min?: number;
          license?: string;
          monster_count?: number;
          outline?: Json;
          package_bytes?: number;
          package_path?: string;
          package_sha256?: string;
          scene_count?: number;
          slug?: string;
          source?: string;
          summary?: string | null;
          title?: string;
          updated_at?: string;
          uploaded_by?: string | null;
          version?: string;
        };
        Relationships: [];
      };
      adventure_objects: {
        Row: {
          campaign_id: string;
          gm_data: Json;
          install_id: string;
          object_type: string;
          source_key: string;
          target_id: string;
        };
        Insert: {
          campaign_id: string;
          gm_data?: Json;
          install_id: string;
          object_type: string;
          source_key: string;
          target_id: string;
        };
        Update: {
          campaign_id?: string;
          gm_data?: Json;
          install_id?: string;
          object_type?: string;
          source_key?: string;
          target_id?: string;
        };
        Relationships: [];
      };
      book_sections: {
        Row: {
          blocks: Json;
          book_id: string;
          campaign_id: string;
          id: string;
          level: number;
          position: number;
          scene_key: string | null;
          search: unknown;
          section_key: string;
          title: string;
        };
        Insert: {
          blocks: Json;
          book_id: string;
          campaign_id: string;
          id?: string;
          level: number;
          position: number;
          scene_key?: string | null;
          section_key: string;
          title: string;
        };
        Update: {
          blocks?: Json;
          book_id?: string;
          campaign_id?: string;
          id?: string;
          level?: number;
          position?: number;
          scene_key?: string | null;
          section_key?: string;
          title?: string;
        };
        Relationships: [];
      };
      books: {
        Row: {
          attribution: string;
          campaign_id: string;
          edition: string;
          id: string;
          install_id: string;
          license: string;
          slug: string;
          source: string;
          title: string;
          version: string;
        };
        Insert: {
          attribution: string;
          campaign_id: string;
          edition: string;
          id?: string;
          install_id: string;
          license: string;
          slug: string;
          source: string;
          title: string;
          version: string;
        };
        Update: {
          attribution?: string;
          campaign_id?: string;
          edition?: string;
          id?: string;
          install_id?: string;
          license?: string;
          slug?: string;
          source?: string;
          title?: string;
          version?: string;
        };
        Relationships: [];
      };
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
          active_map_id: string | null;
          created_at: string;
          dm_user_id: string;
          id: string;
          name: string;
          safety_lines: string;
          safety_paused_at: string | null;
          safety_veils: string;
        };
        Insert: {
          active_map_id?: string | null;
          created_at?: string;
          dm_user_id: string;
          id?: string;
          name: string;
          safety_lines?: string;
          safety_paused_at?: string | null;
          safety_veils?: string;
        };
        Update: {
          active_map_id?: string | null;
          created_at?: string;
          dm_user_id?: string;
          id?: string;
          name?: string;
          safety_lines?: string;
          safety_paused_at?: string | null;
          safety_veils?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'campaigns_active_map_id_fkey';
            columns: ['active_map_id'];
            isOneToOne: false;
            referencedRelation: 'maps';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'campaigns_dm_user_id_fkey';
            columns: ['dm_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      character_items: {
        Row: {
          attuned: boolean;
          bonus: number;
          character_id: string;
          created_at: string;
          custom_name: string | null;
          custom_notes: string;
          equipped: boolean;
          id: string;
          item_slug: string | null;
          proficient: boolean;
          quantity: number;
        };
        Insert: {
          attuned?: boolean;
          bonus?: number;
          character_id: string;
          created_at?: string;
          custom_name?: string | null;
          custom_notes?: string;
          equipped?: boolean;
          id?: string;
          item_slug?: string | null;
          proficient?: boolean;
          quantity?: number;
        };
        Update: {
          attuned?: boolean;
          bonus?: number;
          character_id?: string;
          created_at?: string;
          custom_name?: string | null;
          custom_notes?: string;
          equipped?: boolean;
          id?: string;
          item_slug?: string | null;
          proficient?: boolean;
          quantity?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'character_items_character_id_fkey';
            columns: ['character_id'];
            isOneToOne: false;
            referencedRelation: 'characters';
            referencedColumns: ['id'];
          },
        ];
      };
      character_macros: {
        Row: {
          body: string;
          character_id: string;
          created_at: string;
          id: string;
          name: string;
        };
        Insert: {
          body: string;
          character_id: string;
          created_at?: string;
          id?: string;
          name: string;
        };
        Update: {
          body?: string;
          character_id?: string;
          created_at?: string;
          id?: string;
          name?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'character_macros_character_id_fkey';
            columns: ['character_id'];
            isOneToOne: false;
            referencedRelation: 'characters';
            referencedColumns: ['id'];
          },
        ];
      };
      character_spell_slots: {
        Row: {
          character_id: string;
          level: number;
          max: number;
          used: number;
        };
        Insert: {
          character_id: string;
          level: number;
          max?: number;
          used?: number;
        };
        Update: {
          character_id?: string;
          level?: number;
          max?: number;
          used?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'character_spell_slots_character_id_fkey';
            columns: ['character_id'];
            isOneToOne: false;
            referencedRelation: 'characters';
            referencedColumns: ['id'];
          },
        ];
      };
      character_spells: {
        Row: {
          character_id: string;
          created_at: string;
          id: string;
          prepared: boolean;
          roll_config: Json;
          spell_slug: string;
        };
        Insert: {
          character_id: string;
          created_at?: string;
          id?: string;
          prepared?: boolean;
          roll_config?: Json;
          spell_slug: string;
        };
        Update: {
          character_id?: string;
          created_at?: string;
          id?: string;
          prepared?: boolean;
          roll_config?: Json;
          spell_slug?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'character_spells_character_id_fkey';
            columns: ['character_id'];
            isOneToOne: false;
            referencedRelation: 'characters';
            referencedColumns: ['id'];
          },
        ];
      };
      campaign_journal: {
        Row: {
          body: string;
          campaign_id: string;
          created_at: string;
          created_by: string;
          id: string;
          kind: string;
          title: string;
          updated_at: string;
          visible_to_players: boolean;
        };
        Insert: {
          body?: string;
          campaign_id: string;
          created_at?: string;
          created_by: string;
          id?: string;
          kind: string;
          title: string;
          updated_at?: string;
          visible_to_players?: boolean;
        };
        Update: {
          body?: string;
          campaign_id?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          kind?: string;
          title?: string;
          updated_at?: string;
          visible_to_players?: boolean;
        };
        Relationships: [];
      };
      campaign_roll_tables: {
        Row: {
          campaign_id: string;
          created_at: string;
          created_by: string;
          entries: Json;
          id: string;
          name: string;
        };
        Insert: {
          campaign_id: string;
          created_at?: string;
          created_by: string;
          entries?: Json;
          id?: string;
          name: string;
        };
        Update: {
          campaign_id?: string;
          created_at?: string;
          created_by?: string;
          entries?: Json;
          id?: string;
          name?: string;
        };
        Relationships: [];
      };
      characters: {
        Row: {
          alignment: string | null;
          armor_class_adjust: number;
          attacks: Json;
          background: string | null;
          bonds: string;
          campaign_id: string;
          cha_score: number;
          class: string | null;
          concentrating_on: string | null;
          conditions: string[];
          defenses: string;
          heroic_inspiration: boolean;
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
          hit_dice_used: number;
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
          proficiency_bonus_adjust: number;
          race: string | null;
          resources: Json;
          roll_adjustments: Json;
          saving_throw_proficiencies: Json;
          senses: Json;
          skill_proficiencies: Json;
          speed: number;
          spell_attack_adjust: number;
          spell_save_dc_adjust: number;
          spellcasting_ability: string | null;
          spells: string;
          str_score: number;
          updated_at: string;
          wis_score: number;
        };
        Insert: {
          alignment?: string | null;
          armor_class_adjust?: number;
          attacks?: Json;
          background?: string | null;
          bonds?: string;
          campaign_id: string;
          cha_score?: number;
          class?: string | null;
          concentrating_on?: string | null;
          conditions?: string[];
          defenses?: string;
          heroic_inspiration?: boolean;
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
          hit_dice_used?: number;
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
          proficiency_bonus_adjust?: number;
          race?: string | null;
          resources?: Json;
          roll_adjustments?: Json;
          saving_throw_proficiencies?: Json;
          senses?: Json;
          skill_proficiencies?: Json;
          speed?: number;
          spell_attack_adjust?: number;
          spell_save_dc_adjust?: number;
          spellcasting_ability?: string | null;
          spells?: string;
          str_score?: number;
          updated_at?: string;
          wis_score?: number;
        };
        Update: {
          alignment?: string | null;
          armor_class_adjust?: number;
          attacks?: Json;
          background?: string | null;
          bonds?: string;
          campaign_id?: string;
          cha_score?: number;
          class?: string | null;
          concentrating_on?: string | null;
          conditions?: string[];
          defenses?: string;
          heroic_inspiration?: boolean;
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
          hit_dice_used?: number;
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
          proficiency_bonus_adjust?: number;
          race?: string | null;
          resources?: Json;
          roll_adjustments?: Json;
          saving_throw_proficiencies?: Json;
          senses?: Json;
          skill_proficiencies?: Json;
          speed?: number;
          spell_attack_adjust?: number;
          spell_save_dc_adjust?: number;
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
      chat_messages: {
        Row: {
          author_user_id: string;
          body: string;
          campaign_id: string;
          created_at: string;
          id: string;
          kind: string;
          recipient_user_id: string | null;
          roll: Json | null;
          visibility: string;
        };
        Insert: {
          author_user_id: string;
          body?: string;
          campaign_id: string;
          created_at?: string;
          id?: string;
          kind: string;
          recipient_user_id?: string | null;
          roll?: Json | null;
          visibility?: string;
        };
        Update: {
          author_user_id?: string;
          body?: string;
          campaign_id?: string;
          created_at?: string;
          id?: string;
          kind?: string;
          recipient_user_id?: string | null;
          roll?: Json | null;
          visibility?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'chat_messages_author_user_id_fkey';
            columns: ['author_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chat_messages_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'chat_messages_recipient_user_id_fkey';
            columns: ['recipient_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      combat_attack_resolutions: {
        Row: {
          amount_applied: number;
          attack_id: string;
          breakdown: Json;
          campaign_id: string;
          created_at: string;
          hp_after: number | null;
          hp_max: number | null;
          hp_temp_after: number | null;
          mode: string;
          resolved_by: string;
        };
        Insert: {
          amount_applied: number;
          attack_id: string;
          breakdown?: Json;
          campaign_id: string;
          created_at?: string;
          hp_after?: number | null;
          hp_max?: number | null;
          hp_temp_after?: number | null;
          mode: string;
          resolved_by?: string;
        };
        Update: {
          amount_applied?: number;
          attack_id?: string;
          breakdown?: Json;
          campaign_id?: string;
          created_at?: string;
          hp_after?: number | null;
          hp_max?: number | null;
          hp_temp_after?: number | null;
          mode?: string;
          resolved_by?: string;
        };
        Relationships: [];
      };
      combat_attacks: {
        Row: {
          attack_message_id: string | null;
          attack_total: number | null;
          attacker_character_id: string | null;
          attacker_combatant_id: string | null;
          attacker_label: string;
          attacker_user_id: string;
          auto_mode: string;
          campaign_id: string;
          condition: string | null;
          condition_applied_at: string | null;
          condition_rounds: number | null;
          created_at: string;
          crit: boolean;
          damage: Json;
          damage_total: number;
          encounter_id: string;
          half_on_save: boolean;
          hit: boolean | null;
          id: string;
          kind: string;
          label: string;
          mode: string;
          natural_roll: number | null;
          range_kind: string;
          reasons: string[];
          recurring_effect_id: string | null;
          recurring_round: number | null;
          resolved_at: string | null;
          save_ability: string | null;
          save_dc: number | null;
          save_natural: number | null;
          save_success: boolean | null;
          shown_amount: number | null;
          shown_kind: string | null;
          slot_level: number | null;
          target_character_id: string | null;
          target_combatant_id: string | null;
          target_label: string;
          visibility: string;
        };
        Insert: never;
        Update: {
          resolved_at?: string | null;
          shown_amount?: number | null;
          shown_kind?: string | null;
        };
        Relationships: [];
      };
      combat_recurring_effects: {
        Row: {
          campaign_id: string;
          created_at: string;
          damage: Json;
          encounter_id: string;
          ends_round: number;
          half_on_save: boolean;
          id: string;
          label: string;
          save_ability: string | null;
          save_dc: number | null;
          save_ends: boolean;
          source_combatant_id: string | null;
          target_combatant_id: string;
          trigger: string;
          turn_owner: string;
          uses_left: number | null;
        };
        Insert: {
          damage: Json;
          ends_round: number;
          half_on_save?: boolean;
          label: string;
          save_ability?: string | null;
          save_dc?: number | null;
          save_ends?: boolean;
          source_combatant_id?: string | null;
          target_combatant_id: string;
          trigger: string;
          turn_owner?: string;
          uses_left?: number | null;
        };
        Update: {
          ends_round?: number;
          uses_left?: number | null;
        };
        Relationships: [];
      };
      combat_attack_save_rolls: {
        Row: {
          attack_id: string;
          auto_fail: boolean;
          bonus: number;
          campaign_id: string;
          created_at: string;
          mode: string;
          total: number | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      compendium_entries: {
        Row: {
          category: string;
          created_at: string;
          created_by: string | null;
          data: Json;
          description_md: string;
          edition: string;
          id: string;
          level: number | null;
          name: string;
          name_pt: string | null;
          pack_id: string;
          parent_slug: string | null;
          rarity: string | null;
          relations: Json;
          schema_version: number;
          search: unknown;
          slug: string;
          source: string;
          subtype: string | null;
          summary: string;
          tags: string[];
          updated_at: string;
        };
        Insert: {
          category: string;
          created_at?: string;
          created_by?: string | null;
          data?: Json;
          description_md?: string;
          edition?: string;
          id?: string;
          level?: number | null;
          name: string;
          name_pt?: string | null;
          pack_id: string;
          parent_slug?: string | null;
          rarity?: string | null;
          relations?: Json;
          schema_version?: number;
          slug: string;
          source?: string;
          subtype?: string | null;
          summary?: string;
          tags?: string[];
          updated_at?: string;
        };
        Update: {
          category?: string;
          created_at?: string;
          created_by?: string | null;
          data?: Json;
          description_md?: string;
          edition?: string;
          id?: string;
          level?: number | null;
          name?: string;
          name_pt?: string | null;
          pack_id?: string;
          parent_slug?: string | null;
          rarity?: string | null;
          relations?: Json;
          schema_version?: number;
          slug?: string;
          source?: string;
          subtype?: string | null;
          summary?: string;
          tags?: string[];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'compendium_entries_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'compendium_entries_pack_id_fkey';
            columns: ['pack_id'];
            isOneToOne: false;
            referencedRelation: 'compendium_packs';
            referencedColumns: ['id'];
          },
        ];
      };
      compendium_items: {
        Row: {
          armor_detail: Json | null;
          category: string | null;
          cost_gp: number | null;
          created_at: string;
          created_by: string | null;
          data: Json;
          description: string | null;
          edition: string;
          id: string;
          name: string;
          name_pt: string | null;
          pack_id: string;
          rarity: string | null;
          relations: Json;
          requires_attunement: boolean;
          schema_version: number;
          search: unknown;
          slug: string;
          source: string;
          summary: string;
          tags: string[];
          updated_at: string;
          weapon_detail: Json | null;
          weight_lb: number | null;
        };
        Insert: {
          armor_detail?: Json | null;
          category?: string | null;
          cost_gp?: number | null;
          created_at?: string;
          created_by?: string | null;
          data?: Json;
          description?: string | null;
          edition?: string;
          id?: string;
          name: string;
          name_pt?: string | null;
          pack_id?: string;
          rarity?: string | null;
          relations?: Json;
          requires_attunement?: boolean;
          schema_version?: number;
          slug: string;
          source?: string;
          summary?: string;
          tags?: string[];
          updated_at?: string;
          weapon_detail?: Json | null;
          weight_lb?: number | null;
        };
        Update: {
          armor_detail?: Json | null;
          category?: string | null;
          cost_gp?: number | null;
          created_at?: string;
          created_by?: string | null;
          data?: Json;
          description?: string | null;
          edition?: string;
          id?: string;
          name?: string;
          name_pt?: string | null;
          pack_id?: string;
          rarity?: string | null;
          relations?: Json;
          requires_attunement?: boolean;
          schema_version?: number;
          slug?: string;
          source?: string;
          summary?: string;
          tags?: string[];
          updated_at?: string;
          weapon_detail?: Json | null;
          weight_lb?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'compendium_items_pack_id_fkey';
            columns: ['pack_id'];
            isOneToOne: false;
            referencedRelation: 'compendium_packs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'compendium_items_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      compendium_monsters: {
        Row: {
          actions: Json;
          alignment: string | null;
          armor_class: number | null;
          armor_detail: string | null;
          bonus_actions: Json;
          cha_score: number | null;
          challenge_rating: string | null;
          challenge_rating_decimal: number | null;
          con_score: number | null;
          condition_immunities: string[];
          created_at: string;
          created_by: string | null;
          creature_subtype: string | null;
          creature_type: string | null;
          damage_immunities: string[];
          damage_resistances: string[];
          damage_vulnerabilities: string[];
          data: Json;
          description: string | null;
          dex_score: number | null;
          edition: string;
          hit_dice: string | null;
          hit_points: number | null;
          id: string;
          int_score: number | null;
          languages: string | null;
          legendary_actions: Json;
          name: string;
          name_pt: string | null;
          pack_id: string;
          proficiency_bonus: number | null;
          reactions: Json;
          relations: Json;
          saving_throws: Json;
          schema_version: number;
          search: unknown;
          senses: Json;
          size: string;
          skills: Json;
          slug: string;
          source: string;
          speed: Json;
          str_score: number | null;
          summary: string;
          tags: string[];
          traits: Json;
          updated_at: string;
          wis_score: number | null;
          xp: number | null;
        };
        Insert: {
          actions?: Json;
          alignment?: string | null;
          armor_class?: number | null;
          armor_detail?: string | null;
          bonus_actions?: Json;
          cha_score?: number | null;
          challenge_rating?: string | null;
          challenge_rating_decimal?: number | null;
          con_score?: number | null;
          condition_immunities?: string[];
          created_at?: string;
          created_by?: string | null;
          creature_subtype?: string | null;
          creature_type?: string | null;
          damage_immunities?: string[];
          damage_resistances?: string[];
          damage_vulnerabilities?: string[];
          data?: Json;
          description?: string | null;
          dex_score?: number | null;
          edition?: string;
          hit_dice?: string | null;
          hit_points?: number | null;
          id?: string;
          int_score?: number | null;
          languages?: string | null;
          legendary_actions?: Json;
          name: string;
          name_pt?: string | null;
          pack_id?: string;
          proficiency_bonus?: number | null;
          reactions?: Json;
          relations?: Json;
          saving_throws?: Json;
          schema_version?: number;
          senses?: Json;
          size?: string;
          skills?: Json;
          slug: string;
          source?: string;
          speed?: Json;
          str_score?: number | null;
          summary?: string;
          tags?: string[];
          traits?: Json;
          updated_at?: string;
          wis_score?: number | null;
          xp?: number | null;
        };
        Update: {
          actions?: Json;
          alignment?: string | null;
          armor_class?: number | null;
          armor_detail?: string | null;
          bonus_actions?: Json;
          cha_score?: number | null;
          challenge_rating?: string | null;
          challenge_rating_decimal?: number | null;
          con_score?: number | null;
          condition_immunities?: string[];
          created_at?: string;
          created_by?: string | null;
          creature_subtype?: string | null;
          creature_type?: string | null;
          damage_immunities?: string[];
          damage_resistances?: string[];
          damage_vulnerabilities?: string[];
          data?: Json;
          description?: string | null;
          dex_score?: number | null;
          edition?: string;
          hit_dice?: string | null;
          hit_points?: number | null;
          id?: string;
          int_score?: number | null;
          languages?: string | null;
          legendary_actions?: Json;
          name?: string;
          name_pt?: string | null;
          pack_id?: string;
          proficiency_bonus?: number | null;
          reactions?: Json;
          relations?: Json;
          saving_throws?: Json;
          schema_version?: number;
          senses?: Json;
          size?: string;
          skills?: Json;
          slug?: string;
          source?: string;
          speed?: Json;
          str_score?: number | null;
          summary?: string;
          tags?: string[];
          traits?: Json;
          updated_at?: string;
          wis_score?: number | null;
          xp?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'compendium_monsters_pack_id_fkey';
            columns: ['pack_id'];
            isOneToOne: false;
            referencedRelation: 'compendium_packs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'compendium_monsters_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      compendium_pack_campaigns: {
        Row: {
          campaign_id: string;
          pack_id: string;
        };
        Insert: {
          campaign_id: string;
          pack_id: string;
        };
        Update: {
          campaign_id?: string;
          pack_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'compendium_pack_campaigns_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'compendium_pack_campaigns_pack_id_fkey';
            columns: ['pack_id'];
            isOneToOne: false;
            referencedRelation: 'compendium_packs';
            referencedColumns: ['id'];
          },
        ];
      };
      compendium_packs: {
        Row: {
          attribution: string;
          created_at: string;
          created_by: string | null;
          edition: string;
          id: string;
          in_repo: boolean;
          license: string;
          name: string;
          notes: string;
          slug: string;
          slug_prefix: string;
          updated_at: string;
          visibility: string;
        };
        Insert: {
          attribution?: string;
          created_at?: string;
          created_by?: string | null;
          edition?: string;
          id?: string;
          in_repo?: boolean;
          license: string;
          name: string;
          notes?: string;
          slug: string;
          slug_prefix?: string;
          updated_at?: string;
          visibility?: string;
        };
        Update: {
          attribution?: string;
          created_at?: string;
          created_by?: string | null;
          edition?: string;
          id?: string;
          in_repo?: boolean;
          license?: string;
          name?: string;
          notes?: string;
          slug?: string;
          slug_prefix?: string;
          updated_at?: string;
          visibility?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'compendium_packs_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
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
      compendium_spells: {
        Row: {
          casting_time: string | null;
          classes: string[];
          concentration: boolean;
          created_at: string;
          created_by: string | null;
          damage_types: string[];
          data: Json;
          description: string | null;
          duration: string | null;
          edition: string;
          higher_levels: string | null;
          id: string;
          level: number;
          material: boolean;
          material_note: string | null;
          name: string;
          name_pt: string | null;
          pack_id: string;
          range_text: string | null;
          relations: Json;
          ritual: boolean;
          schema_version: number;
          school: string | null;
          search: unknown;
          slug: string;
          somatic: boolean;
          source: string;
          summary: string;
          tags: string[];
          updated_at: string;
          verbal: boolean;
        };
        Insert: {
          casting_time?: string | null;
          classes?: string[];
          concentration?: boolean;
          created_at?: string;
          created_by?: string | null;
          damage_types?: string[];
          data?: Json;
          description?: string | null;
          duration?: string | null;
          edition?: string;
          higher_levels?: string | null;
          id?: string;
          level?: number;
          material?: boolean;
          material_note?: string | null;
          name: string;
          name_pt?: string | null;
          pack_id?: string;
          range_text?: string | null;
          relations?: Json;
          ritual?: boolean;
          schema_version?: number;
          school?: string | null;
          slug: string;
          somatic?: boolean;
          source?: string;
          summary?: string;
          tags?: string[];
          updated_at?: string;
          verbal?: boolean;
        };
        Update: {
          casting_time?: string | null;
          classes?: string[];
          concentration?: boolean;
          created_at?: string;
          created_by?: string | null;
          damage_types?: string[];
          data?: Json;
          description?: string | null;
          duration?: string | null;
          edition?: string;
          higher_levels?: string | null;
          id?: string;
          level?: number;
          material?: boolean;
          material_note?: string | null;
          name?: string;
          name_pt?: string | null;
          pack_id?: string;
          range_text?: string | null;
          relations?: Json;
          ritual?: boolean;
          schema_version?: number;
          school?: string | null;
          slug?: string;
          somatic?: boolean;
          source?: string;
          summary?: string;
          tags?: string[];
          updated_at?: string;
          verbal?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: 'compendium_spells_pack_id_fkey';
            columns: ['pack_id'];
            isOneToOne: false;
            referencedRelation: 'compendium_packs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'compendium_spells_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      encounter_combatant_stats: {
        Row: {
          ac: number | null;
          campaign_id: string;
          combatant_id: string;
          hp: number;
          hp_max: number;
          hp_temp: number;
          map_id: string;
          save_bonuses: Json | null;
        };
        Insert: {
          ac?: number | null;
          save_bonuses?: Json | null;
          campaign_id: string;
          combatant_id: string;
          hp: number;
          hp_max: number;
          hp_temp?: number;
          map_id: string;
        };
        Update: {
          ac?: number | null;
          campaign_id?: string;
          combatant_id?: string;
          hp?: number;
          hp_max?: number;
          hp_temp?: number;
          map_id?: string;
          save_bonuses?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: 'encounter_combatant_stats_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'encounter_combatant_stats_combatant_id_fkey';
            columns: ['combatant_id'];
            isOneToOne: true;
            referencedRelation: 'encounter_combatants';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'encounter_combatant_stats_map_id_fkey';
            columns: ['map_id'];
            isOneToOne: false;
            referencedRelation: 'maps';
            referencedColumns: ['id'];
          },
        ];
      };
      encounter_combatants: {
        Row: {
          campaign_id: string;
          character_id: string | null;
          concentrating_on: string | null;
          condition_expires: Json;
          conditions: string[];
          created_at: string;
          encounter_id: string;
          exhaustion: number;
          health_band: string | null;
          id: string;
          initiative: number | null;
          initiative_bonus: number;
          map_id: string;
          monster_slug: string | null;
          token_id: string;
          turn_order: number;
        };
        Insert: {
          campaign_id: string;
          character_id?: string | null;
          concentrating_on?: string | null;
          condition_expires?: Json;
          conditions?: string[];
          created_at?: string;
          encounter_id: string;
          exhaustion?: number;
          health_band?: string | null;
          id?: string;
          initiative?: number | null;
          initiative_bonus?: number;
          map_id: string;
          monster_slug?: string | null;
          token_id: string;
          turn_order?: number;
        };
        Update: {
          campaign_id?: string;
          character_id?: string | null;
          concentrating_on?: string | null;
          condition_expires?: Json;
          conditions?: string[];
          created_at?: string;
          encounter_id?: string;
          exhaustion?: number;
          health_band?: string | null;
          id?: string;
          initiative?: number | null;
          initiative_bonus?: number;
          map_id?: string;
          monster_slug?: string | null;
          token_id?: string;
          turn_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'encounter_combatants_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'encounter_combatants_character_id_fkey';
            columns: ['character_id'];
            isOneToOne: false;
            referencedRelation: 'characters';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'encounter_combatants_encounter_id_fkey';
            columns: ['encounter_id'];
            isOneToOne: false;
            referencedRelation: 'encounters';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'encounter_combatants_map_id_fkey';
            columns: ['map_id'];
            isOneToOne: false;
            referencedRelation: 'maps';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'encounter_combatants_token_id_fkey';
            columns: ['token_id'];
            isOneToOne: false;
            referencedRelation: 'tokens';
            referencedColumns: ['id'];
          },
        ];
      };
      encounters: {
        Row: {
          campaign_id: string;
          created_at: string;
          created_by: string;
          current_combatant_id: string | null;
          ended_at: string | null;
          id: string;
          map_id: string;
          round: number;
          status: string;
          sound_theme: string | null;
        };
        Insert: {
          campaign_id: string;
          created_at?: string;
          created_by?: string;
          current_combatant_id?: string | null;
          ended_at?: string | null;
          id?: string;
          map_id: string;
          round?: number;
          status?: string;
          sound_theme?: string | null;
        };
        Update: {
          campaign_id?: string;
          created_at?: string;
          created_by?: string;
          current_combatant_id?: string | null;
          ended_at?: string | null;
          id?: string;
          map_id?: string;
          round?: number;
          status?: string;
          sound_theme?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'encounters_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'encounters_created_by_fkey';
            columns: ['created_by'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'encounters_current_combatant_fk';
            columns: ['current_combatant_id', 'id'];
            isOneToOne: false;
            referencedRelation: 'encounter_combatants';
            referencedColumns: ['id', 'encounter_id'];
          },
          {
            foreignKeyName: 'encounters_map_id_fkey';
            columns: ['map_id'];
            isOneToOne: false;
            referencedRelation: 'maps';
            referencedColumns: ['id'];
          },
        ];
      };
      library_characters: {
        Row: {
          id: string;
          owner_user_id: string;
          name: string;
          race: string | null;
          class: string | null;
          background: string | null;
          alignment: string | null;
          level: number;
          str_score: number;
          dex_score: number;
          con_score: number;
          int_score: number;
          wis_score: number;
          cha_score: number;
          hit_points_max: number;
          speed: number;
          hit_dice: string;
          saving_throw_proficiencies: Json;
          skill_proficiencies: Json;
          proficiencies_languages: string;
          personality_traits: string;
          ideals: string;
          bonds: string;
          flaws: string;
          equipment: string;
          features_traits: string;
          spellcasting_ability: string | null;
          items: Json;
          spells: Json;
          spell_slots: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_user_id: string;
          name: string;
          race?: string | null;
          class?: string | null;
          background?: string | null;
          alignment?: string | null;
          level?: number;
          str_score?: number;
          dex_score?: number;
          con_score?: number;
          int_score?: number;
          wis_score?: number;
          cha_score?: number;
          hit_points_max?: number;
          speed?: number;
          hit_dice?: string;
          saving_throw_proficiencies?: Json;
          skill_proficiencies?: Json;
          proficiencies_languages?: string;
          personality_traits?: string;
          ideals?: string;
          bonds?: string;
          flaws?: string;
          equipment?: string;
          features_traits?: string;
          spellcasting_ability?: string | null;
          items?: Json;
          spells?: Json;
          spell_slots?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          owner_user_id?: string;
          name?: string;
          race?: string | null;
          class?: string | null;
          background?: string | null;
          alignment?: string | null;
          level?: number;
          str_score?: number;
          dex_score?: number;
          con_score?: number;
          int_score?: number;
          wis_score?: number;
          cha_score?: number;
          hit_points_max?: number;
          speed?: number;
          hit_dice?: string;
          saving_throw_proficiencies?: Json;
          skill_proficiencies?: Json;
          proficiencies_languages?: string;
          personality_traits?: string;
          ideals?: string;
          bonds?: string;
          flaws?: string;
          equipment?: string;
          features_traits?: string;
          spellcasting_ability?: string | null;
          items?: Json;
          spells?: Json;
          spell_slots?: Json;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'library_characters_owner_user_id_fkey';
            columns: ['owner_user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      map_light_notes: {
        Row: {
          campaign_id: string;
          label: string;
          light_id: string;
        };
        Insert: {
          campaign_id: string;
          label?: string;
          light_id: string;
        };
        Update: {
          campaign_id?: string;
          label?: string;
          light_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'map_light_notes_light_fkey';
            columns: ['light_id', 'campaign_id'];
            isOneToOne: true;
            referencedRelation: 'map_lights';
            referencedColumns: ['id', 'campaign_id'];
          },
        ];
      };
      map_drawings: {
        Row: {
          author_user_id: string;
          campaign_id: string;
          color: string;
          created_at: string;
          id: string;
          map_id: string;
          points: number[];
          visible_to_players: boolean;
          width: number;
        };
        Insert: {
          author_user_id?: string;
          campaign_id?: string;
          color: string;
          created_at?: string;
          id?: string;
          map_id: string;
          points: number[];
          visible_to_players?: boolean;
          width: number;
        };
        Update: {
          author_user_id?: string;
          campaign_id?: string;
          color?: string;
          created_at?: string;
          id?: string;
          map_id?: string;
          points?: number[];
          visible_to_players?: boolean;
          width?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'map_drawings_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'map_drawings_map_id_fkey';
            columns: ['map_id'];
            isOneToOne: false;
            referencedRelation: 'maps';
            referencedColumns: ['id'];
          },
        ];
      };
      soundtrack_state: {
        Row: {
          auto: boolean;
          before_track_id: string | null;
          campaign_id: string;
          in_combat: boolean;
          playing: boolean;
          position_s: number;
          repeats: boolean;
          started_at: string;
          track_id: string | null;
          volume: number;
        };
        Insert: {
          auto?: boolean;
          before_track_id?: string | null;
          campaign_id: string;
          in_combat?: boolean;
          playing?: boolean;
          position_s?: number;
          repeats?: boolean;
          started_at?: string;
          track_id?: string | null;
          volume?: number;
        };
        Update: {
          auto?: boolean;
          before_track_id?: string | null;
          campaign_id?: string;
          in_combat?: boolean;
          playing?: boolean;
          position_s?: number;
          repeats?: boolean;
          started_at?: string;
          track_id?: string | null;
          volume?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'soundtrack_state_before_track_id_fkey';
            columns: ['before_track_id'];
            isOneToOne: false;
            referencedRelation: 'soundtrack_tracks';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'soundtrack_state_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: true;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'soundtrack_state_track_id_fkey';
            columns: ['track_id'];
            isOneToOne: false;
            referencedRelation: 'soundtrack_tracks';
            referencedColumns: ['id'];
          },
        ];
      };
      soundtrack_tracks: {
        Row: {
          audio_path: string;
          campaign_id: string | null;
          created_at: string;
          duration_s: number;
          id: string;
          mood: string;
          name: string;
          theme: string | null;
        };
        Insert: {
          audio_path: string;
          campaign_id?: string | null;
          created_at?: string;
          duration_s: number;
          id?: string;
          mood?: string;
          name: string;
          theme?: string | null;
        };
        Update: {
          audio_path?: string;
          campaign_id?: string | null;
          created_at?: string;
          duration_s?: number;
          id?: string;
          mood?: string;
          name?: string;
          theme?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'soundtrack_tracks_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
        ];
      };
      map_folders: {
        Row: {
          campaign_id: string;
          created_at: string;
          id: string;
          name: string;
          sort_order: number;
        };
        Insert: {
          campaign_id: string;
          created_at?: string;
          id?: string;
          name: string;
          sort_order?: number;
        };
        Update: {
          campaign_id?: string;
          created_at?: string;
          id?: string;
          name?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'map_folders_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
        ];
      };
      map_lights: {
        Row: {
          bright_ft: number;
          campaign_id: string;
          col: number;
          created_at: string;
          dim_ft: number;
          id: string;
          kind: string;
          light_angle: number;
          light_rotation: number;
          light_sharpness: number;
          map_id: string;
          row: number;
        };
        Insert: {
          bright_ft?: number;
          campaign_id?: string;
          col: number;
          created_at?: string;
          dim_ft?: number;
          id?: string;
          kind?: string;
          light_angle?: number;
          light_rotation?: number;
          light_sharpness?: number;
          map_id: string;
          row: number;
        };
        Update: {
          bright_ft?: number;
          campaign_id?: string;
          col?: number;
          created_at?: string;
          dim_ft?: number;
          id?: string;
          kind?: string;
          light_angle?: number;
          light_rotation?: number;
          light_sharpness?: number;
          map_id?: string;
          row?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'map_lights_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'map_lights_map_id_fkey';
            columns: ['map_id'];
            isOneToOne: false;
            referencedRelation: 'maps';
            referencedColumns: ['id'];
          },
        ];
      };
      map_overlays: {
        Row: {
          campaign_id: string;
          color: string;
          created_at: string;
          expires_at: string | null;
          h: number;
          id: string;
          image_path: string | null;
          layer: string;
          map_id: string;
          name: string;
          opacity: number;
          rotation: number;
          shape: string;
          visible_to_players: boolean;
          w: number;
          x: number;
          y: number;
        };
        Insert: {
          campaign_id?: string;
          color?: string;
          created_at?: string;
          expires_at?: string | null;
          h?: number;
          id?: string;
          image_path?: string | null;
          layer?: string;
          map_id: string;
          name?: string;
          opacity?: number;
          rotation?: number;
          shape: string;
          visible_to_players?: boolean;
          w?: number;
          x?: number;
          y?: number;
        };
        Update: {
          campaign_id?: string;
          color?: string;
          created_at?: string;
          expires_at?: string | null;
          h?: number;
          id?: string;
          image_path?: string | null;
          layer?: string;
          map_id?: string;
          name?: string;
          opacity?: number;
          rotation?: number;
          shape?: string;
          visible_to_players?: boolean;
          w?: number;
          x?: number;
          y?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'map_overlays_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'map_overlays_map_id_fkey';
            columns: ['map_id'];
            isOneToOne: false;
            referencedRelation: 'maps';
            referencedColumns: ['id'];
          },
        ];
      };
      campaign_removals: {
        Row: { campaign_id: string; user_id: string; removed_at: string };
        Insert: { campaign_id: string; user_id: string; removed_at?: string };
        Update: { campaign_id?: string; user_id?: string; removed_at?: string };
        Relationships: [];
      };
      map_secret_doors: {
        Row: { wall_id: string };
        Insert: { wall_id: string };
        Update: { wall_id?: string };
        Relationships: [];
      };
      site_admin_emails: {
        Row: { email: string };
        Insert: { email: string };
        Update: { email?: string };
        Relationships: [];
      };
      map_walls: {
        Row: {
          campaign_id: string;
          created_at: string;
          door_open: boolean;
          id: string;
          kind: string;
          map_id: string;
          x1: number;
          x2: number;
          y1: number;
          y2: number;
        };
        Insert: {
          campaign_id?: string;
          created_at?: string;
          door_open?: boolean;
          id?: string;
          kind?: string;
          map_id: string;
          x1: number;
          x2: number;
          y1: number;
          y2: number;
        };
        Update: {
          campaign_id?: string;
          created_at?: string;
          door_open?: boolean;
          id?: string;
          kind?: string;
          map_id?: string;
          x1?: number;
          x2?: number;
          y1?: number;
          y2?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'map_walls_campaign_id_fkey';
            columns: ['campaign_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'map_walls_map_id_fkey';
            columns: ['map_id'];
            isOneToOne: false;
            referencedRelation: 'maps';
            referencedColumns: ['id'];
          },
        ];
      };
      maps: {
        Row: {
          ambient_light: string;
          campaign_id: string;
          created_at: string;
          created_by: string;
          fog_enabled: boolean;
          fog_revealed_cells: Json;
          folder_id: string | null;
          grid_cell_size_px: number;
          grid_cols: number;
          grid_offset_x_px: number;
          grid_offset_y_px: number;
          grid_rows: number;
          id: string;
          image_bucket: string;
          image_path: string;
          name: string;
          require_move_approval: boolean;
          updated_at: string;
          sound_theme: string | null;
          vision_mode: string;
          visible_to_players: boolean;
        };
        Insert: {
          ambient_light?: string;
          campaign_id: string;
          created_at?: string;
          created_by: string;
          fog_enabled?: boolean;
          fog_revealed_cells?: Json;
          folder_id?: string | null;
          grid_cell_size_px?: number;
          grid_cols?: number;
          grid_offset_x_px?: number;
          grid_offset_y_px?: number;
          grid_rows?: number;
          id?: string;
          image_bucket?: string;
          image_path: string;
          name: string;
          require_move_approval?: boolean;
          updated_at?: string;
          sound_theme?: string | null;
          vision_mode?: string;
          visible_to_players?: boolean;
        };
        Update: {
          ambient_light?: string;
          campaign_id?: string;
          created_at?: string;
          created_by?: string;
          fog_enabled?: boolean;
          fog_revealed_cells?: Json;
          folder_id?: string | null;
          grid_cell_size_px?: number;
          grid_cols?: number;
          grid_offset_x_px?: number;
          grid_offset_y_px?: number;
          grid_rows?: number;
          id?: string;
          image_bucket?: string;
          image_path?: string;
          name?: string;
          require_move_approval?: boolean;
          updated_at?: string;
          sound_theme?: string | null;
          vision_mode?: string;
          visible_to_players?: boolean;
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
            foreignKeyName: 'maps_folder_id_fkey';
            columns: ['folder_id'];
            isOneToOne: false;
            referencedRelation: 'map_folders';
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
      prepared_encounter_tokens: {
        Row: {
          prepared_encounter_id: string;
          token_id: string;
        };
        Insert: {
          prepared_encounter_id: string;
          token_id: string;
        };
        Update: {
          prepared_encounter_id?: string;
          token_id?: string;
        };
        Relationships: [];
      };
      prepared_encounters: {
        Row: {
          campaign_id: string;
          created_at: string;
          created_by: string | null;
          hp_mode: string;
          id: string;
          last_started_at: string | null;
          map_id: string | null;
          monsters: Json;
          name: string;
          notes: string;
          sort_order: number;
          started_encounter_id: string | null;
          updated_at: string;
        };
        Insert: {
          campaign_id: string;
          created_at?: string;
          created_by?: string | null;
          hp_mode?: string;
          id?: string;
          last_started_at?: string | null;
          map_id?: string | null;
          monsters?: Json;
          name: string;
          notes?: string;
          sort_order?: number;
          started_encounter_id?: string | null;
          updated_at?: string;
        };
        Update: {
          campaign_id?: string;
          created_at?: string;
          created_by?: string | null;
          hp_mode?: string;
          id?: string;
          last_started_at?: string | null;
          map_id?: string | null;
          monsters?: Json;
          name?: string;
          notes?: string;
          sort_order?: number;
          started_encounter_id?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string;
          display_name: string;
          email: string;
          id: string;
          is_site_admin: boolean;
          username_set: boolean;
        };
        Insert: {
          created_at?: string;
          display_name: string;
          email: string;
          id: string;
          is_site_admin?: boolean;
          username_set?: boolean;
        };
        Update: {
          created_at?: string;
          display_name?: string;
          email?: string;
          id?: string;
          is_site_admin?: boolean;
          username_set?: boolean;
        };
        Relationships: [];
      };
      site_invites: {
        Row: {
          created_at: string;
          created_by: string | null;
          email: string;
        };
        Insert: {
          created_at?: string;
          created_by?: string | null;
          email: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          email?: string;
        };
        Relationships: [];
      };
      token_move_requests: {
        Row: {
          campaign_id: string;
          created_at: string;
          expires_at: string;
          from_col: number;
          from_row: number;
          id: string;
          map_id: string;
          requested_by: string;
          resolved_at: string | null;
          resolved_by: string | null;
          status: string;
          to_col: number;
          to_row: number;
          token_id: string;
        };
        Insert: {
          campaign_id: string;
          from_col: number;
          from_row: number;
          map_id: string;
          to_col: number;
          to_row: number;
          token_id: string;
        };
        Update: {
          status?: string;
        };
        Relationships: [];
      };
      tokens: {
        Row: {
          campaign_id: string;
          character_id: string | null;
          color: string;
          created_at: string;
          created_by: string;
          creature_size: string | null;
          ethereal: boolean;
          flying: boolean;
          invisible: boolean;
          grid_col: number;
          grid_row: number;
          id: string;
          image_bucket: string;
          image_path: string | null;
          kind: string;
          label: string;
          light_bright_ft: number;
          light_dim_ft: number;
          locked: boolean;
          rotation: number;
          vision_angle: number;
          light_angle: number;
          night_tint: string | null;
          vision_sharpness: number;
          map_id: string;
          monster_slug: string | null;
          owner_user_id: string | null;
          senses: Json;
          size_cells: number;
          updated_at: string;
          visible_to_players: boolean;
        };
        Insert: {
          campaign_id: string;
          character_id?: string | null;
          color?: string;
          created_at?: string;
          created_by: string;
          creature_size?: string | null;
          ethereal?: boolean;
          flying?: boolean;
          invisible?: boolean;
          grid_col?: number;
          grid_row?: number;
          id?: string;
          image_bucket?: string;
          image_path?: string | null;
          kind?: string;
          label: string;
          light_bright_ft?: number;
          light_dim_ft?: number;
          locked?: boolean;
          rotation?: number;
          vision_angle?: number;
          light_angle?: number;
          night_tint?: string | null;
          vision_sharpness?: number;
          map_id: string;
          monster_slug?: string | null;
          owner_user_id?: string | null;
          senses?: Json;
          size_cells?: number;
          updated_at?: string;
          visible_to_players?: boolean;
        };
        Update: {
          campaign_id?: string;
          character_id?: string | null;
          color?: string;
          created_at?: string;
          created_by?: string;
          creature_size?: string | null;
          ethereal?: boolean;
          flying?: boolean;
          invisible?: boolean;
          grid_col?: number;
          grid_row?: number;
          id?: string;
          image_bucket?: string;
          image_path?: string | null;
          kind?: string;
          label?: string;
          light_bright_ft?: number;
          light_dim_ft?: number;
          locked?: boolean;
          rotation?: number;
          vision_angle?: number;
          light_angle?: number;
          night_tint?: string | null;
          vision_sharpness?: number;
          map_id?: string;
          monster_slug?: string | null;
          owner_user_id?: string | null;
          senses?: Json;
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
            foreignKeyName: 'tokens_character_id_fkey';
            columns: ['character_id'];
            isOneToOne: false;
            referencedRelation: 'characters';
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
    Views: {
      compendium_index: {
        Row: {
          edition: string | null;
          kind: string | null;
          level: number | null;
          name: string | null;
          name_pt: string | null;
          pack_id: string | null;
          search: unknown;
          slug: string | null;
          subtype: string | null;
          summary: string | null;
          tags: string[] | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      request_token_move: { Args: { p_col: number; p_row: number; p_token_id: string }; Returns: Database['public']['Tables']['token_move_requests']['Row'] };
      approve_token_move: { Args: { p_request_id: string }; Returns: Database['public']['Tables']['token_move_requests']['Row'] };
      token_move_blocked_by_wall: { Args: { p_from_col: number; p_from_row: number; p_map_id: string; p_size: number; p_to_col: number; p_to_row: number }; Returns: boolean };
      wall_segments_intersect: { Args: { ax: number; ay: number; bx: number; by_: number; cx: number; cy: number; dx: number; dy: number }; Returns: boolean };
      decline_token_move: { Args: { p_request_id: string }; Returns: Database['public']['Tables']['token_move_requests']['Row'] };
      copy_character_to_campaign: { Args: { p_campaign_id: string; p_character_id: string }; Returns: string };
      import_library_character: { Args: { p_campaign_id: string; p_library_id: string }; Returns: string };
      install_adventure: { Args: { p_adventure: Json; p_assets: Json; p_book: Json; p_campaign_id: string }; Returns: Json };
      add_encounter_monsters: { Args: { p_map_id: string; p_monsters: Json }; Returns: string[] };
      clear_chat_log: { Args: { p_campaign_id: string }; Returns: undefined };
      combat_attack_publish: { Args: { p_attack_id: string }; Returns: undefined };
      combat_attack_show_result: { Args: { p_amount?: number; p_attack_id: string; p_kind: string }; Returns: undefined };
      combat_declare_attack: {
        Args: {
          p_attacker: string;
          p_auto_mode: string;
          p_crit_min?: number;
          p_damage: Json;
          p_label: string;
          p_mode: string;
          p_range: string;
          p_reasons: string[];
          p_secret?: boolean;
          p_target: string;
          p_target_ac?: number;
          p_to_hit: number;
        };
        Returns: Database['public']['Tables']['combat_attacks']['Row'];
      };
      pause_game: { Args: { p_campaign_id: string }; Returns: undefined };
      soundtrack_control: { Args: { p_campaign_id: string; p_action: string; p_track_id?: string }; Returns: undefined };
      soundtrack_now: {
        Args: { p_campaign_id: string };
        Returns: { track_id: string | null; audio_path: string | null; playing: boolean; position_s: number; repeats: boolean; volume: number; auto: boolean }[];
      };
      set_active_map: { Args: { p_map_id: string }; Returns: undefined };
      combat_declare_cast: {
        Args: {
          p_caster: string;
          p_condition?: string;
          p_condition_rounds?: number;
          p_damage?: Json;
          p_half_on_save?: boolean;
          p_kind: string;
          p_label: string;
          p_save_ability?: string;
          p_save_dc?: number;
          p_secret?: boolean;
          p_slot_level?: number;
          p_targets: string[];
        };
        Returns: Database['public']['Tables']['combat_attacks']['Row'][];
      };
      combat_declare_spell: {
        Args: {
          p_auto_mode?: string;
          p_caster: string;
          p_condition?: string;
          p_condition_rounds?: number;
          p_damage?: Json;
          p_half_on_save?: boolean;
          p_kind: string;
          p_label: string;
          p_mode?: string;
          p_range?: string;
          p_reasons?: string[];
          p_save_ability?: string;
          p_save_dc?: number;
          p_secret?: boolean;
          p_slot_level?: number;
          p_target: string;
          p_target_ac?: number;
          p_to_hit?: number;
        };
        Returns: Database['public']['Tables']['combat_attacks']['Row'];
      };
      combat_roll_recurring: {
        Args: { p_effect_id: string };
        Returns: Database['public']['Tables']['combat_attacks']['Row'];
      };
      combat_roll_save: { Args: { p_attack_id: string; p_bonus?: number; p_mode?: string }; Returns: Json };
      combat_apply_spell_condition: { Args: { p_attack_id: string }; Returns: undefined };
      combat_monster_save_bonuses: { Args: { p_slug: string }; Returns: Json };
      combat_spell_damage_ok: { Args: { p_damage: Json }; Returns: boolean };
      combat_resolve_attack: {
        Args: { p_amount: number; p_attack_id: string; p_breakdown?: Json; p_mode: string; p_show?: string };
        Returns: Json;
      };
      combat_apply_damage: { Args: { p_amount: number; p_combatant_id: string }; Returns: Json };
      combat_apply_healing: { Args: { p_amount: number; p_combatant_id: string }; Returns: Json };
      combat_health_band: { Args: { p_hp: number; p_hp_max: number; p_is_pc?: boolean }; Returns: string };
      combat_roll_own_initiative: {
        Args: { p_combatant_id: string };
        Returns: Database['public']['Tables']['encounter_combatants']['Row'];
      };
      can_use_realtime_topic: {
        Args: { p_topic: string };
        Returns: boolean;
      };
      map_wall_set_secret: {
        Args: { p_wall: string; p_secret: boolean };
        Returns: Database['public']['Tables']['map_walls']['Row'];
      };
      was_removed_from_campaign: {
        Args: { p_campaign_id: string };
        Returns: boolean;
      };
      combat_set_initiatives: { Args: { p_encounter_id: string; p_entries: Json }; Returns: undefined };
      combat_set_temp_hp: { Args: { p_combatant_id: string; p_value: number }; Returns: Json };
      combat_heal_combatant: {
        Args: { p_amount: number; p_combatant_id: string; p_revive?: boolean; p_temp?: boolean };
        Returns: Json;
      };
      is_campaign_dm: { Args: { p_campaign_id: string }; Returns: boolean };
      is_campaign_member: { Args: { p_campaign_id: string }; Returns: boolean };
      admin_list_profiles: {
        Args: Record<string, never>;
        Returns: { display_name: string; email: string; id: string; is_site_admin: boolean }[];
      };
      choose_username: { Args: { p_name: string }; Returns: string };
      has_site_invite: { Args: Record<string, never>; Returns: boolean };
      is_username_available: { Args: { p_name: string }; Returns: boolean };
      session_state: { Args: Record<string, never>; Returns: Json };
      is_site_admin: { Args: Record<string, never>; Returns: boolean };
      start_adventure_encounter: {
        Args: { p_adventure_encounter_id: string };
        Returns: { out_encounter_id: string; out_skipped_tokens: number }[];
      };
      open_encounter: { Args: { p_map_id: string }; Returns: string };
      start_prepared_encounter: {
        Args: { p_prepared_encounter_id: string };
        Returns: { out_encounter_id: string }[];
      };
      sync_prepared_encounter_tokens: { Args: { p_id: string }; Returns: string[] };
      restore_spell_slots: { Args: { p_character_id: string }; Returns: undefined };
      roll_dice: {
        Args: { p_campaign_id: string; p_label?: string; p_terms: Json; p_visibility?: string };
        Returns: {
          author_user_id: string;
          body: string;
          campaign_id: string;
          created_at: string;
          id: string;
          kind: string;
          recipient_user_id: string | null;
          roll: Json | null;
          visibility: string;
        };
        SetofOptions: {
          from: '*';
          to: 'chat_messages';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      senses_from_monster: { Args: { p: Json }; Returns: Json };
      senses_is_valid: { Args: { p: Json }; Returns: boolean };
      set_spell_slot_max: { Args: { p_character_id: string; p_level: number; p_max: number }; Returns: undefined };
      spend_spell_slot: { Args: { p_character_id: string; p_level: number }; Returns: undefined };
      token_cells_for_size: { Args: { p_size: string }; Returns: number };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
