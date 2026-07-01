export type Profile = {
  id: string;
  display_name: string;
  email?: string | null;
  age: number | null;
  bio: string | null;
  photo_url: string | null;
  location_label?: string | null;
  location_enabled?: boolean;
  latitude?: number | null;
  longitude?: number | null;
  radius_km?: number | null;
};

export type Book = {
  id: string;
  external_source: 'open_library' | 'google_books';
  external_id: string;
  title: string;
  author: string | null;
  cover_url: string | null;
};

export type ActiveBookStatus = 'starting' | 'underway' | 'halfway' | 'final_stretch' | 'finished';

export type ActiveBookProfile = {
  active_book_id: string | null;
  active_book_status: ActiveBookStatus;
  active_book_note: string | null;
  books: Book | null;
};

export type LibraryBook = {
  user_id: string;
  book_id: string;
  is_read: boolean;
  top_shelf_position: number | null;
  created_at: string;
  updated_at: string;
  books: Book | null;
};

export type LibraryBookRow = Omit<LibraryBook, 'books'> & {
  books: Book | Book[] | null;
};

export type TopBook = LibraryBook & {
  top_shelf_position: number;
};

export type BookArticle = {
  id: string;
  author_id: string;
  book_id: string;
  body_markdown: string;
  created_at: string;
  updated_at: string;
  books: Book | null;
};

export type BookArticleRow = Omit<BookArticle, 'books'> & {
  books: Book | Book[] | null;
};

export type BookArticleSection = 'top' | 'library' | 'archive';

export type ClassifiedBookArticles = Record<BookArticleSection, BookArticle[]>;

export type DiscoverableReader = {
  user_id: string;
  active_book_status: ActiveBookStatus | null;
  active_book_note: string | null;
  distance_km: number | null;
  result_section: 'all' | 'nearby' | 'location_unknown';
  profiles: Profile | null;
  top_books: TopBook[];
};

export type DiscoverableReaderRow = {
  user_id: string;
  active_book_status: ActiveBookStatus | null;
  active_book_note: string | null;
  profile_id: string;
  display_name: string;
  age: number | null;
  bio: string | null;
  photo_url: string | null;
  location_enabled: boolean;
  distance_km: number | null;
  result_section: 'all' | 'nearby' | 'location_unknown';
  top_books: unknown;
};

export type ConnectionRequest = {
  id: string;
  from_user_id: string;
  to_user_id: string;
  anchor_book_id: string | null;
  intro_message: string | null;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
  profiles: Profile | null;
  books: Book | null;
};

export type ConnectionRequestRow = Omit<ConnectionRequest, 'profiles' | 'books'> & {
  profiles: Profile | Profile[] | null;
  books: Book | Book[] | null;
};

export type Match = {
  id: string;
  user_a_id: string;
  user_b_id: string;
  origin_book_id: string | null;
  created_at: string;
  userA: Profile | null;
  userB: Profile | null;
  books: Book | null;
};

export type MatchRow = Omit<Match, 'userA' | 'userB' | 'books'> & {
  userA: Profile | Profile[] | null;
  userB: Profile | Profile[] | null;
  books: Book | Book[] | null;
};

export type Message = {
  id: string;
  match_id: string;
  sender_id: string;
  message_type: 'text' | 'image' | 'gif';
  body: string | null;
  media_path: string | null;
  media_mime_type: string | null;
  media_size_bytes: number | null;
  media_width: number | null;
  media_height: number | null;
  media_url?: string | null;
  created_at: string;
};

export type ChatListMatch = Match & {
  latest_activity_at: string;
  latest_message_id: string | null;
  latest_message_sender_id: string | null;
  latest_message_type: Message['message_type'] | null;
  latest_message_body: string | null;
  latest_message_media_path: string | null;
  latest_message_media_mime_type: string | null;
  latest_message_created_at: string | null;
  unread_count: number;
};

export type ChatListRow = {
  id: string;
  user_a_id: string;
  user_b_id: string;
  origin_book_id: string | null;
  created_at: string;
  latest_activity_at: string;
  latest_message_id: string | null;
  latest_message_sender_id: string | null;
  latest_message_type: Message['message_type'] | null;
  latest_message_body: string | null;
  latest_message_media_path: string | null;
  latest_message_media_mime_type: string | null;
  latest_message_created_at: string | null;
  unread_count: number;
  user_a_display_name: string;
  user_a_email: string | null;
  user_a_age: number | null;
  user_a_bio: string | null;
  user_a_photo_url: string | null;
  user_b_display_name: string;
  user_b_email: string | null;
  user_b_age: number | null;
  user_b_bio: string | null;
  user_b_photo_url: string | null;
  book_external_source: Book['external_source'] | null;
  book_external_id: string | null;
  book_title: string | null;
  book_author: string | null;
  book_cover_url: string | null;
};

export type ProfileSearchResultRow = {
  profile_id: string;
  display_name: string;
  email: string | null;
  age: number | null;
  bio: string | null;
  photo_url: string | null;
  location_enabled: boolean;
  active_book_id: string | null;
  active_book_status: ActiveBookStatus | null;
  active_book_note: string | null;
  book_external_source: Book['external_source'] | null;
  book_external_id: string | null;
  book_title: string | null;
  book_author: string | null;
  book_cover_url: string | null;
};

export type ProfileSearchResult = {
  activeBook: Book | null;
  activeBookNote: string | null;
  activeBookStatus: ActiveBookStatus | null;
  profile: Profile;
};

export type SeedBook = Omit<Book, 'id'>;
