export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          email: string | null
          display_name: string | null
          avatar_url: string | null
          bio: string | null
          website: string | null
          card_bg: string | null
          is_admin: boolean
          alipay_qr: string | null
          wechat_qr: string | null
          enable_tipping: boolean
          last_sign_in_at: string | null
          created_at: string
          updated_at: string | null
        }
        Insert: {
          id: string
          email?: string | null
          display_name?: string | null
          avatar_url?: string | null
          bio?: string | null
          website?: string | null
          card_bg?: string | null
          is_admin?: boolean
          alipay_qr?: string | null
          wechat_qr?: string | null
          enable_tipping?: boolean
          last_sign_in_at?: string | null
          created_at?: string
          updated_at?: string | null
        }
        Update: {
          email?: string | null
          display_name?: string | null
          avatar_url?: string | null
          bio?: string | null
          website?: string | null
          card_bg?: string | null
          is_admin?: boolean
          alipay_qr?: string | null
          wechat_qr?: string | null
          enable_tipping?: boolean
          last_sign_in_at?: string | null
          created_at?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      posts: {
        Row: {
          id: string
          public_id: number
          title: string
          slug: string
          content: string | null
          excerpt: string | null
          cover_image: string | null
          published: boolean
          published_at: string | null
          featured: boolean
          archived: boolean
          created_at: string
          updated_at: string
          author_id: string | null
          category: string | null
          view_count: number
        }
        Insert: {
          id?: string
          public_id?: never
          title: string
          slug: string
          content?: string | null
          excerpt?: string | null
          cover_image?: string | null
          published?: boolean
          published_at?: string | null
          featured?: boolean
          archived?: boolean
          created_at?: string
          updated_at?: string
          author_id?: string | null
          category?: string | null
          view_count?: number
        }
        Update: {
          public_id?: never
          title?: string
          slug?: string
          content?: string | null
          excerpt?: string | null
          cover_image?: string | null
          published?: boolean
          published_at?: string | null
          featured?: boolean
          archived?: boolean
          created_at?: string
          updated_at?: string
          author_id?: string | null
          category?: string | null
          view_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_autosaves: {
        Row: {
          id: string
          author_id: string
          post_id: string | null
          title: string
          slug: string | null
          content: string
          cover_image: string | null
          tags: string[]
          base_post_updated_at: string | null
          version: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          author_id: string
          post_id?: string | null
          title?: string
          slug?: string | null
          content?: string
          cover_image?: string | null
          tags?: string[]
          base_post_updated_at?: string | null
          version?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          author_id?: string
          post_id?: string | null
          title?: string
          slug?: string | null
          content?: string
          cover_image?: string | null
          tags?: string[]
          base_post_updated_at?: string | null
          version?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_autosaves_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_autosaves_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      tags: {
        Row: {
          id: string
          name: string
          slug: string
          post_count: number
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          slug: string
          post_count?: number
          created_at?: string
        }
        Update: {
          name?: string
          slug?: string
          post_count?: number
          created_at?: string
        }
        Relationships: []
      }
      post_tags: {
        Row: {
          post_id: string
          tag_id: string
          created_at: string
        }
        Insert: {
          post_id: string
          tag_id: string
          created_at?: string
        }
        Update: {
          post_id?: string
          tag_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_tags_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id"]
          },
        ]
      }
      reader_settings: {
        Row: { id: boolean; draft: Json; published: Json | null; updated_at: string }
        Insert: { id?: boolean; draft: Json; published?: Json | null; updated_at?: string }
        Update: { draft?: Json; published?: Json | null; updated_at?: string }
        Relationships: []
      }
      reader_sections: {
        Row: {
          id: string
          draft: Json
          published: Json | null
          updated_at: string
          published_at: string | null
        }
        Insert: {
          id?: string
          draft: Json
          published?: Json | null
          updated_at?: string
          published_at?: string | null
        }
        Update: {
          draft?: Json
          published?: Json | null
          updated_at?: string
          published_at?: string | null
        }
        Relationships: []
      }
      comments: {
        Row: {
          id: string
          post_id: string | null
          is_guestbook: boolean
          user_id: string
          content: string
          approved: boolean
          parent_id: string | null
          reply_count: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          post_id: string | null
          is_guestbook?: boolean
          user_id: string
          content: string
          approved?: boolean
          parent_id?: string | null
          reply_count?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          post_id?: string | null
          is_guestbook?: boolean
          user_id?: string
          content?: string
          approved?: boolean
          parent_id?: string | null
          reply_count?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: [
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
          {
            foreignKeyName: "comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "comments"
            referencedColumns: ["id"]
          },
        ]
      }
      reader_daily: {
        Row: { day: string; page: string; counts: Record<string, number> }
        Insert: never
        Update: never
        Relationships: []
      }
      stats_snapshots: {
        Row: {
          id: string
          date: string
          total_posts: number
          total_views: number
          total_comments: number
          total_users: number
          new_posts_today: number
          new_views_today: number
          new_comments_today: number
          new_users_today: number
          active_users_today: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          date: string
          total_posts?: number
          total_views?: number
          total_comments?: number
          total_users?: number
          new_posts_today?: number
          new_views_today?: number
          new_comments_today?: number
          new_users_today?: number
          active_users_today?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          date?: string
          total_posts?: number
          total_views?: number
          total_comments?: number
          total_users?: number
          new_posts_today?: number
          new_views_today?: number
          new_comments_today?: number
          new_users_today?: number
          active_users_today?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      public_profiles: {
        Row: {
          id: string
          display_name: string | null
          avatar_url: string | null
          bio: string | null
          website: string | null
          card_bg: string | null
          created_at: string
          alipay_qr: string | null
          wechat_qr: string | null
          enable_tipping: boolean
        }
        Relationships: []
      }
    }
    Functions: {
      read_published_settings: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      list_published_sections: {
        Args: Record<PropertyKey, never>
        Returns: { id: string; content: Json; published_at: string }[]
      }
      calculate_daily_stats: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      create_post_with_tags: {
        Args: {
          p_title: string
          p_slug: string
          p_content: string
          p_excerpt: string
          p_cover_image: string | null
          p_tag_names: string[]
          p_tag_slugs: string[]
          p_category: string | null
          p_published: boolean
        }
        Returns: Database["public"]["Tables"]["posts"]["Row"][]
      }
      record_reader_activity: {
        Args: { p_page: string; p_keys: string[]; p_read_day: string | null }
        Returns: { total: number | null; day: string }[]
      }
      increment_post_view: {
        Args: { post_slug: string }
        Returns: number | null
      }
      is_current_user_admin: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      set_user_admin: {
        Args: { target_user_id: string; enabled: boolean }
        Returns: undefined
      }
      sync_post_tag_relations: {
        Args: {
          target_post_id: string
          tag_names: string[]
          tag_slugs: string[]
        }
        Returns: undefined
      }
      set_post_archive: {
        Args: { p_ids: string[]; p_archived: boolean }
        Returns: undefined
      }
      update_reviewed_post: {
        Args: Database["public"]["Functions"]["update_post_with_tags"]["Args"] & {
          p_post_id: string
          p_expected_updated_at: string
        }
        Returns: Database["public"]["Tables"]["posts"]["Row"][]
      }
      update_post_with_tags: {
        Args: {
          p_current_slug: string
          p_title: string
          p_new_slug: string
          p_content: string
          p_excerpt: string
          p_cover_image: string | null
          p_tag_names: string[]
          p_tag_slugs: string[]
          p_category: string | null
          p_published: boolean
        }
        Returns: Database["public"]["Tables"]["posts"]["Row"][]
      }
    }
    Enums: Record<PropertyKey, never>
    CompositeTypes: Record<PropertyKey, never>
  }
}

export type Profile = Database["public"]["Tables"]["profiles"]["Row"]
export type PublicProfile = Database["public"]["Views"]["public_profiles"]["Row"]
export type Post = Database["public"]["Tables"]["posts"]["Row"]
export type PostAutosave = Database["public"]["Tables"]["post_autosaves"]["Row"]
export type Tag = Database["public"]["Tables"]["tags"]["Row"]
export type CommentRow = Database["public"]["Tables"]["comments"]["Row"]
