export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      chart_datasets: {
        Row: {
          chart_id: string
          dataset_id: string
        }
        Insert: {
          chart_id: string
          dataset_id: string
        }
        Update: {
          chart_id?: string
          dataset_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chart_datasets_chart_id_fkey"
            columns: ["chart_id"]
            isOneToOne: false
            referencedRelation: "charts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chart_datasets_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      charts: {
        Row: {
          bindings: Json
          caption: string | null
          created_at: string
          id: string
          interactive: boolean
          slug: string
          spec: Json
          status: Database["public"]["Enums"]["content_status"]
          title: string
          updated_at: string
        }
        Insert: {
          bindings?: Json
          caption?: string | null
          created_at?: string
          id?: string
          interactive?: boolean
          slug: string
          spec: Json
          status?: Database["public"]["Enums"]["content_status"]
          title: string
          updated_at?: string
        }
        Update: {
          bindings?: Json
          caption?: string | null
          created_at?: string
          id?: string
          interactive?: boolean
          slug?: string
          spec?: Json
          status?: Database["public"]["Enums"]["content_status"]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      chat_questions: {
        Row: {
          answer: string | null
          answered_at: string | null
          asked_at: string
          asker: string
          conversation_id: string
          cost: number
          country: string | null
          device: string | null
          doubted: boolean
          id: string
          mine: boolean
          model: string
          opened: string[]
          outcome: string
          over_limit: string | null
          page: string
          question: string
          ref_code: string | null
          referrer: string | null
          tokens_in: number
          tokens_out: number
          unsure: boolean
          visitor: string | null
        }
        Insert: {
          answer?: string | null
          answered_at?: string | null
          asked_at?: string
          asker: string
          conversation_id: string
          cost: number
          country?: string | null
          device?: string | null
          doubted?: boolean
          id?: string
          mine?: boolean
          model: string
          opened?: string[]
          outcome?: string
          over_limit?: string | null
          page?: string
          question: string
          ref_code?: string | null
          referrer?: string | null
          tokens_in?: number
          tokens_out?: number
          unsure?: never
          visitor?: string | null
        }
        Update: {
          answer?: string | null
          answered_at?: string | null
          asked_at?: string
          asker?: string
          conversation_id?: string
          cost?: number
          country?: string | null
          device?: string | null
          doubted?: boolean
          id?: string
          mine?: boolean
          model?: string
          opened?: string[]
          outcome?: string
          over_limit?: string | null
          page?: string
          question?: string
          ref_code?: string | null
          referrer?: string | null
          tokens_in?: number
          tokens_out?: number
          unsure?: never
          visitor?: string | null
        }
        Relationships: []
      }
      comments: {
        Row: {
          body: string
          created_at: string
          deleted_at: string | null
          id: string
          parent_id: string | null
          post_id: string
          status: Database["public"]["Enums"]["comment_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          body: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          parent_id?: string | null
          post_id: string
          status?: Database["public"]["Enums"]["comment_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          parent_id?: string | null
          post_id?: string
          status?: Database["public"]["Enums"]["comment_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      dataset_versions: {
        Row: {
          checksum: string
          columns: Json
          created_at: string
          created_by: string | null
          data: Json
          dataset_id: string
          id: string
          note: string | null
          row_count: number
          source_name: string | null
          version: number
        }
        Insert: {
          checksum: string
          columns: Json
          created_at?: string
          created_by?: string | null
          data: Json
          dataset_id: string
          id?: string
          note?: string | null
          row_count: number
          source_name?: string | null
          version: number
        }
        Update: {
          checksum?: string
          columns?: Json
          created_at?: string
          created_by?: string | null
          data?: Json
          dataset_id?: string
          id?: string
          note?: string | null
          row_count?: number
          source_name?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "dataset_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dataset_versions_dataset_id_fkey"
            columns: ["dataset_id"]
            isOneToOne: false
            referencedRelation: "datasets"
            referencedColumns: ["id"]
          },
        ]
      }
      datasets: {
        Row: {
          created_at: string
          current_version_id: string | null
          description: string | null
          id: string
          name: string
          slug: string
          source: string | null
          status: Database["public"]["Enums"]["content_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          current_version_id?: string | null
          description?: string | null
          id?: string
          name: string
          slug: string
          source?: string | null
          status?: Database["public"]["Enums"]["content_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_version_id?: string | null
          description?: string | null
          id?: string
          name?: string
          slug?: string
          source?: string | null
          status?: Database["public"]["Enums"]["content_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "datasets_current_version_id_fkey"
            columns: ["current_version_id"]
            isOneToOne: false
            referencedRelation: "dataset_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      experience: {
        Row: {
          branch_id: string | null
          created_at: string
          date: string
          ended: string | null
          highlights: Json
          id: string
          keywords: string[]
          kind: string
          organisation: string | null
          paper_id: string | null
          parent_id: string | null
          post_id: string | null
          project_id: string | null
          slug: string
          status: Database["public"]["Enums"]["content_status"]
          story: Json
          summary: string
          team_size: number | null
          tech_stack: string[]
          title: string
          topics: string[]
          updated_at: string
        }
        Insert: {
          branch_id?: string | null
          created_at?: string
          date: string
          ended?: string | null
          highlights?: Json
          id?: string
          keywords?: string[]
          kind: string
          organisation?: string | null
          paper_id?: string | null
          parent_id?: string | null
          post_id?: string | null
          project_id?: string | null
          slug: string
          status?: Database["public"]["Enums"]["content_status"]
          story?: Json
          summary: string
          team_size?: number | null
          tech_stack?: string[]
          title: string
          topics?: string[]
          updated_at?: string
        }
        Update: {
          branch_id?: string | null
          created_at?: string
          date?: string
          ended?: string | null
          highlights?: Json
          id?: string
          keywords?: string[]
          kind?: string
          organisation?: string | null
          paper_id?: string | null
          parent_id?: string | null
          post_id?: string | null
          project_id?: string | null
          slug?: string
          status?: Database["public"]["Enums"]["content_status"]
          story?: Json
          summary?: string
          team_size?: number | null
          tech_stack?: string[]
          title?: string
          topics?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "experience_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "experience_branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "experience_kind_fkey"
            columns: ["kind"]
            isOneToOne: false
            referencedRelation: "experience_kinds"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "experience_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "research_papers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "experience_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "experience"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "experience_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "experience_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      experience_branches: {
        Row: {
          created_at: string
          id: string
          merged_into: string | null
          name: string
          split_from: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          merged_into?: string | null
          name: string
          split_from?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          merged_into?: string | null
          name?: string
          split_from?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "experience_branches_merged_into_fkey"
            columns: ["merged_into"]
            isOneToOne: false
            referencedRelation: "experience"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "experience_branches_split_from_fkey"
            columns: ["split_from"]
            isOneToOne: false
            referencedRelation: "experience_branches"
            referencedColumns: ["id"]
          },
        ]
      }
      experience_evidence: {
        Row: {
          created_at: string
          experience_id: string
          id: string
          label: string
          sort_order: number
          url: string
        }
        Insert: {
          created_at?: string
          experience_id: string
          id?: string
          label: string
          sort_order?: number
          url: string
        }
        Update: {
          created_at?: string
          experience_id?: string
          id?: string
          label?: string
          sort_order?: number
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "experience_evidence_experience_id_fkey"
            columns: ["experience_id"]
            isOneToOne: false
            referencedRelation: "experience"
            referencedColumns: ["id"]
          },
        ]
      }
      experience_kinds: {
        Row: {
          career: boolean
          created_at: string
          id: string
          name: string
          parts: Json
          slug: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          career?: boolean
          created_at?: string
          id?: string
          name: string
          parts?: Json
          slug: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          career?: boolean
          created_at?: string
          id?: string
          name?: string
          parts?: Json
          slug?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      mcp_approvals: {
        Row: {
          approved_at: string | null
          client_id: string | null
          created_at: string
          declined_at: string | null
          expires_at: string
          id: string
          input: Json
          operation: string
          request_hash: string
          used_at: string | null
          user_id: string
        }
        Insert: {
          approved_at?: string | null
          client_id?: string | null
          created_at?: string
          declined_at?: string | null
          expires_at: string
          id?: string
          input: Json
          operation: string
          request_hash: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          approved_at?: string | null
          client_id?: string | null
          created_at?: string
          declined_at?: string | null
          expires_at?: string
          id?: string
          input?: Json
          operation?: string
          request_hash?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      paper_downloads: {
        Row: {
          country: string | null
          downloaded_at: string
          flag: string | null
          id: number
          paper_id: string
          referrer: string | null
          user_id: string | null
        }
        Insert: {
          country?: string | null
          downloaded_at?: string
          flag?: string | null
          id?: never
          paper_id: string
          referrer?: string | null
          user_id?: string | null
        }
        Update: {
          country?: string | null
          downloaded_at?: string
          flag?: string | null
          id?: never
          paper_id?: string
          referrer?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "paper_downloads_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "research_papers"
            referencedColumns: ["id"]
          },
        ]
      }
      post_papers: {
        Row: {
          paper_id: string
          post_id: string
        }
        Insert: {
          paper_id: string
          post_id: string
        }
        Update: {
          paper_id?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_papers_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "research_papers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_papers_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          content: string
          cover_image_url: string | null
          created_at: string
          excerpt: string | null
          id: string
          published_at: string | null
          reading_minutes: number | null
          slug: string
          status: Database["public"]["Enums"]["content_status"]
          tags: string[]
          tech_stack: string[]
          title: string
          updated_at: string
          view_count: number
        }
        Insert: {
          content?: string
          cover_image_url?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          published_at?: string | null
          reading_minutes?: number | null
          slug: string
          status?: Database["public"]["Enums"]["content_status"]
          tags?: string[]
          tech_stack?: string[]
          title: string
          updated_at?: string
          view_count?: number
        }
        Update: {
          content?: string
          cover_image_url?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          published_at?: string | null
          reading_minutes?: number | null
          slug?: string
          status?: Database["public"]["Enums"]["content_status"]
          tags?: string[]
          tech_stack?: string[]
          title?: string
          updated_at?: string
          view_count?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
          is_admin: boolean
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id: string
          is_admin?: boolean
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          is_admin?: boolean
        }
        Relationships: []
      }
      projects: {
        Row: {
          content: string | null
          cover_image_url: string | null
          created_at: string
          description: string | null
          featured: boolean
          github_url: string | null
          id: string
          live_url: string | null
          page_image_url: string | null
          slug: string
          sort_order: number
          status: Database["public"]["Enums"]["content_status"]
          summary: string
          tech_stack: string[]
          topics: string[]
          title: string
          updated_at: string
          year: number | null
        }
        Insert: {
          content?: string | null
          cover_image_url?: string | null
          created_at?: string
          description?: string | null
          featured?: boolean
          github_url?: string | null
          id?: string
          live_url?: string | null
          page_image_url?: string | null
          slug: string
          sort_order?: number
          status?: Database["public"]["Enums"]["content_status"]
          summary: string
          tech_stack?: string[]
          topics?: string[]
          title: string
          updated_at?: string
          year?: number | null
        }
        Update: {
          content?: string | null
          cover_image_url?: string | null
          created_at?: string
          description?: string | null
          featured?: boolean
          github_url?: string | null
          id?: string
          live_url?: string | null
          page_image_url?: string | null
          slug?: string
          sort_order?: number
          status?: Database["public"]["Enums"]["content_status"]
          summary?: string
          tech_stack?: string[]
          topics?: string[]
          title?: string
          updated_at?: string
          year?: number | null
        }
        Relationships: []
      }
      research_papers: {
        Row: {
          abstract: string
          content: string | null
          created_at: string
          download_count: number
          highlights: Json
          id: string
          pdf_path: string
          pdf_size_bytes: number | null
          published_at: string | null
          slug: string
          status: Database["public"]["Enums"]["content_status"]
          title: string
          topics: string[]
          updated_at: string
        }
        Insert: {
          abstract: string
          content?: string | null
          created_at?: string
          download_count?: number
          highlights?: Json
          id?: string
          pdf_path: string
          pdf_size_bytes?: number | null
          published_at?: string | null
          slug: string
          status?: Database["public"]["Enums"]["content_status"]
          title: string
          topics?: string[]
          updated_at?: string
        }
        Update: {
          abstract?: string
          content?: string | null
          created_at?: string
          download_count?: number
          highlights?: Json
          id?: string
          pdf_path?: string
          pdf_size_bytes?: number | null
          published_at?: string | null
          slug?: string
          status?: Database["public"]["Enums"]["content_status"]
          title?: string
          topics?: string[]
          updated_at?: string
        }
        Relationships: []
      }
      resume_downloads: {
        Row: {
          country: string | null
          downloaded_at: string
          flag: string | null
          id: number
          referrer: string | null
          user_id: string | null
        }
        Insert: {
          country?: string | null
          downloaded_at?: string
          flag?: string | null
          id?: never
          referrer?: string | null
          user_id?: string | null
        }
        Update: {
          country?: string | null
          downloaded_at?: string
          flag?: string | null
          id?: never
          referrer?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      github_repos: {
        Row: {
          archived: boolean
          commit_sha: string
          commits: Json | null
          copied_at: string
          created_at: string
          description: string
          files: string[]
          full_name: string
          language: string | null
          layout: string
          linked: boolean
          pushed_at: string
          readme: string
          topics: string[]
        }
        Insert: {
          archived?: boolean
          commit_sha: string
          commits?: Json | null
          copied_at?: string
          created_at: string
          description?: string
          files?: string[]
          full_name: string
          language?: string | null
          layout?: string
          linked?: boolean
          pushed_at: string
          readme?: string
          topics?: string[]
        }
        Update: {
          archived?: boolean
          commit_sha?: string
          commits?: Json | null
          copied_at?: string
          created_at?: string
          description?: string
          files?: string[]
          full_name?: string
          language?: string | null
          layout?: string
          linked?: boolean
          pushed_at?: string
          readme?: string
          topics?: string[]
        }
        Relationships: []
      }
      github_sync: {
        Row: {
          finished_at: string | null
          id: boolean
          problem: string | null
          started_at: string
        }
        Insert: {
          finished_at?: string | null
          id?: boolean
          problem?: string | null
          started_at?: string
        }
        Update: {
          finished_at?: string | null
          id?: boolean
          problem?: string | null
          started_at?: string
        }
        Relationships: []
      }
      link_check_days: {
        Row: { day: string }
        Insert: { day?: string }
        Update: { day?: string }
        Relationships: []
      }
      link_checks: {
        Row: {
          broken: boolean
          checked_at: string
          failing_since: string | null
          status: number | null
          url: string
        }
        Insert: {
          broken?: never
          checked_at?: string
          failing_since?: string | null
          status?: number | null
          url: string
        }
        Update: {
          broken?: never
          checked_at?: string
          failing_since?: string | null
          status?: number | null
          url?: string
        }
        Relationships: []
      }
      page_views: {
        Row: {
          country: string | null
          created_at: string
          device: string | null
          id: number
          path: string
          ref_code: string | null
          referrer: string | null
          visitor: string
        }
        Insert: {
          country?: string | null
          created_at?: string
          device?: string | null
          id?: never
          path: string
          ref_code?: string | null
          referrer?: string | null
          visitor: string
        }
        Update: {
          country?: string | null
          created_at?: string
          device?: string | null
          id?: never
          path?: string
          ref_code?: string | null
          referrer?: string | null
          visitor?: string
        }
        Relationships: []
      }
      share_links: {
        Row: {
          clicks: number
          code: string
          created_at: string
          id: string
          label: string
          last_clicked_at: string | null
          target_path: string
        }
        Insert: {
          clicks?: number
          code: string
          created_at?: string
          id?: string
          label: string
          last_clicked_at?: string | null
          target_path: string
        }
        Update: {
          clicks?: number
          code?: string
          created_at?: string
          id?: string
          label?: string
          last_clicked_at?: string | null
          target_path?: string
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      tag_kinds: {
        Row: {
          aliases: string[]
          created_at: string
          icon_url: string
          id: string
          mono: boolean
          name: string
          updated_at: string
        }
        Insert: {
          aliases?: string[]
          created_at?: string
          icon_url: string
          id?: string
          mono?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          aliases?: string[]
          created_at?: string
          icon_url?: string
          id?: string
          mono?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      answer_doubted: {
        Args: {
          p_day_spend: number
          p_id: string
          p_per_asker: number
          p_per_day: number
        }
        Returns: boolean
      }
      ask_chat: {
        Args: {
          p_asker: string
          p_conversation: string
          p_country?: string
          p_day_spend: number
          p_device?: string
          p_mine?: boolean
          p_model: string
          p_month_spend: number
          p_page: string
          p_per_asker: number
          p_per_conversation: number
          p_per_day: number
          p_per_minute?: number
          p_question: string
          p_reserve: number
          p_visitor?: string
        }
        Returns: {
          over_limit: string
          question_id: string
        }[]
      }
      connect_experience: {
        Args: { p_branches: Json; p_records: Json }
        Returns: undefined
      }
      increment_post_views: { Args: { post_slug: string }; Returns: undefined }
      is_admin: { Args: never; Returns: boolean }
      is_valid_parent: {
        Args: { p_parent_id: string; p_post_id: string }
        Returns: boolean
      }
      log_paper_download: {
        Args: {
          p_country?: string
          p_flag?: string
          p_referrer?: string
          p_user_id?: string
          paper_slug: string
        }
        Returns: undefined
      }
      log_resume_download: {
        Args: {
          p_country?: string
          p_flag?: string
          p_referrer?: string
          p_user_id?: string
        }
        Returns: undefined
      }
      open_share_link: { Args: { p_code: string }; Returns: string }
      moderate_comment: {
        Args: {
          comment_id: string
          new_status: Database["public"]["Enums"]["comment_status"]
        }
        Returns: undefined
      }
      tag_key: { Args: { tag: string }; Returns: string }
    }
    Enums: {
      comment_status: "visible" | "hidden"
      content_status: "draft" | "published" | "archived"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      comment_status: ["visible", "hidden"],
      content_status: ["draft", "published", "archived"],
    },
  },
} as const

