import type { PopIconName } from '../ui/pop-icon';
export interface AgendaItem {
  id: string;
  author_id: string;
  title: string;
  place: string;
  note: string;
  starts_at: string;
  ends_at: string;
  kind: PopIconName;
  created_by: string;
}
export interface GalleryItem {
  id: string;
  author: string;
  caption: string;
  album: string;
  place: string;
  created_at: string;
  raw_path: string;
  likes: number;
  liked: boolean;
}
export interface Design {
  title: string;
  dates: string;
  host: string;
  message: string;
  theme: 'aventura' | 'postal' | 'atardecer' | 'minimal';
}
export interface StudioData {
  agenda: AgendaItem[];
  checklist: { id: string; label: string; done: boolean }[];
  chat: {
    id: string;
    name: string;
    text: string;
    created_at: string;
    author_id: string;
    client_id?: string;
  }[];
  presence: {
    id: string;
    author_id: string;
    status: 'aqui' | 'camino' | 'por_unirse';
    note: string;
    lat?: number | null;
    lng?: number | null;
    updated_at?: string;
  }[];
  gallery: GalleryItem[];
  polls: {
    id: string;
    question: string;
    options: string[];
    counts: number[];
    total: number;
    closed: boolean;
  }[];
  invitation: Design | null;
  invitation_cover: string | null;
  memory: { quote: string } | null;
}
export const STUDIO_EMPTY: StudioData = {
  agenda: [],
  checklist: [],
  chat: [],
  presence: [],
  gallery: [],
  polls: [],
  invitation: null,
  invitation_cover: null,
  memory: null,
};
