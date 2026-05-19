import { supabase } from '@/src/lib/supabase';
import {
  BookArticle,
  BookArticleRow,
  ClassifiedBookArticles,
  LibraryBook,
} from '@/src/types/domain';
import { loadLibraryBooks } from '@/src/lib/libraryBooks';

const bookArticlesSelect = `
  id,
  author_id,
  book_id,
  body_markdown,
  created_at,
  updated_at,
  books:book_id (
    id,
    external_source,
    external_id,
    title,
    author,
    cover_url
  )
`;

function normalizeBookArticles(rows: BookArticleRow[] | null): BookArticle[] {
  return (rows ?? [])
    .map((row) => ({
      ...row,
      books: Array.isArray(row.books) ? row.books[0] ?? null : row.books,
    }))
    .filter((article) => article.books !== null)
    .sort((left, right) => Date.parse(right.updated_at) - Date.parse(left.updated_at));
}

export function emptyClassifiedBookArticles(): ClassifiedBookArticles {
  return {
    archive: [],
    library: [],
    top: [],
  };
}

export function plainTextFromMarkdown(markdown: string) {
  return markdown
    .replace(/^#{1,6}\s+.*$/gm, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`~-]/g, '')
    .replace(/\[(.*?)\]\((.*?)\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function classifyBookArticles({
  articles,
  libraryBooks,
}: {
  articles: BookArticle[];
  libraryBooks: LibraryBook[];
}): ClassifiedBookArticles {
  const libraryByBookId = new Map(
    libraryBooks.map((libraryBook) => [libraryBook.book_id, libraryBook]),
  );
  const classifiedArticles = emptyClassifiedBookArticles();

  for (const article of articles) {
    const libraryBook = libraryByBookId.get(article.book_id);

    if (!libraryBook) {
      classifiedArticles.archive.push(article);
    } else if (libraryBook.top_shelf_position !== null) {
      classifiedArticles.top.push(article);
    } else {
      classifiedArticles.library.push(article);
    }
  }

  return classifiedArticles;
}

export async function loadBookArticles(authorId: string) {
  if (!supabase) {
    return { articles: [], errorMessage: null };
  }

  const { data, error } = await supabase
    .from('book_articles')
    .select(bookArticlesSelect)
    .eq('author_id', authorId);

  if (error) {
    return { articles: [], errorMessage: error.message };
  }

  return {
    articles: normalizeBookArticles(data as BookArticleRow[]),
    errorMessage: null,
  };
}

export async function loadProfileBookContent(userId: string) {
  const [{ libraryBooks, errorMessage: libraryBooksError }, articleResult] = await Promise.all([
    loadLibraryBooks(userId),
    loadBookArticles(userId),
  ]);

  return {
    articles: classifyBookArticles({
      articles: articleResult.articles,
      libraryBooks,
    }),
    articlesErrorMessage: articleResult.errorMessage,
    libraryBooks,
    libraryBooksErrorMessage: libraryBooksError,
  };
}

export async function saveBookArticle({
  articleId,
  authorId,
  bodyMarkdown,
  bookId,
}: {
  articleId?: string | null;
  authorId: string;
  bodyMarkdown: string;
  bookId: string;
}) {
  if (!supabase) {
    return { article: null, errorMessage: null };
  }

  const normalizedBody = bodyMarkdown.trim();

  if (!normalizedBody) {
    return { article: null, errorMessage: 'Write something before saving.' };
  }

  const query = articleId
    ? supabase
        .from('book_articles')
        .update({ body_markdown: normalizedBody })
        .eq('id', articleId)
        .eq('author_id', authorId)
    : supabase.from('book_articles').insert({
        author_id: authorId,
        book_id: bookId,
        body_markdown: normalizedBody,
      });

  const { data, error } = await query.select(bookArticlesSelect).single();

  if (error) {
    return { article: null, errorMessage: error.message };
  }

  return {
    article: normalizeBookArticles([data as BookArticleRow])[0],
    errorMessage: null,
  };
}

export async function deleteBookArticle({
  articleId,
  authorId,
}: {
  articleId: string;
  authorId: string;
}) {
  if (!supabase) {
    return { errorMessage: null };
  }

  const { error } = await supabase
    .from('book_articles')
    .delete()
    .eq('id', articleId)
    .eq('author_id', authorId);

  return { errorMessage: error?.message ?? null };
}
