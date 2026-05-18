import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { BookCover } from '@/src/components/BookCover';
import { LibraryCard } from '@/src/components/LibraryCard';
import { MIN_BOOK_SEARCH_QUERY_LENGTH } from '@/src/lib/bookSearch';
import {
  addLibraryBook,
  loadLibraryBooks,
  removeLibraryBook,
  updateLibraryBookState,
} from '@/src/lib/libraryBooks';
import { useBookSearch } from '@/src/lib/useBookSearch';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { LibraryBook, SeedBook } from '@/src/types/domain';

type LibraryEditScreenProps = {
  userId: string;
};

export function LibraryEditScreen({ userId }: LibraryEditScreenProps) {
  const [libraryBooks, setLibraryBooks] = useState<LibraryBook[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [newBookIsRead, setNewBookIsRead] = useState(false);
  const [newBookHasWrittenAbout, setNewBookHasWrittenAbout] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [pendingExternalId, setPendingExternalId] = useState<string | null>(null);
  const [pendingBookId, setPendingBookId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const selectedExternalIds = useMemo(
    () => new Set(libraryBooks.map((libraryBook) => libraryBook.books?.external_id).filter(Boolean)),
    [libraryBooks],
  );
  const additionalBooks = libraryBooks.filter(
    (libraryBook) => libraryBook.top_shelf_position === null,
  );
  const canAddBooks = additionalBooks.length < 10;
  const {
    books: searchResults,
    errorMessage: searchErrorMessage,
    isSearching,
  } = useBookSearch(searchQuery, canAddBooks);
  const visibleBooks = searchResults.filter((book) => !selectedExternalIds.has(book.external_id));

  useEffect(() => {
    let isMounted = true;

    async function loadBooks() {
      setIsLoading(true);
      setErrorMessage(null);

      const { libraryBooks: nextLibraryBooks, errorMessage: loadError } =
        await loadLibraryBooks(userId);

      if (!isMounted) {
        return;
      }

      if (loadError) {
        setErrorMessage(loadError);
      } else {
        setLibraryBooks(nextLibraryBooks);
      }

      setIsLoading(false);
    }

    loadBooks();

    return () => {
      isMounted = false;
    };
  }, [userId]);

  async function selectLibraryBook(seedBook: SeedBook) {
    setPendingExternalId(seedBook.external_id);
    setErrorMessage(null);

    const { libraryBook, errorMessage: addError } = await addLibraryBook({
      currentLibraryBooks: libraryBooks,
      seedBook,
      userId,
      isRead: newBookIsRead,
      hasWrittenAbout: newBookHasWrittenAbout,
    });

    setPendingExternalId(null);

    if (addError) {
      setErrorMessage(addError);
      return;
    }

    if (libraryBook) {
      setLibraryBooks((currentLibraryBooks) => [...currentLibraryBooks, libraryBook]);
      setSearchQuery('');
      setNewBookIsRead(false);
      setNewBookHasWrittenAbout(false);
    }
  }

  async function deleteLibraryBook(bookId: string) {
    setPendingBookId(bookId);
    setErrorMessage(null);

    const { errorMessage: removeError } = await removeLibraryBook({ bookId, userId });

    setPendingBookId(null);

    if (removeError) {
      setErrorMessage(removeError);
      return;
    }

    setLibraryBooks((currentLibraryBooks) =>
      currentLibraryBooks.filter((libraryBook) => libraryBook.book_id !== bookId),
    );
  }

  async function toggleLibraryBookState({
    hasWrittenAbout,
    isRead,
    libraryBook,
  }: {
    hasWrittenAbout: boolean;
    isRead: boolean;
    libraryBook: LibraryBook;
  }) {
    setPendingBookId(libraryBook.book_id);
    setErrorMessage(null);

    const { errorMessage: updateError } = await updateLibraryBookState({
      bookId: libraryBook.book_id,
      hasWrittenAbout,
      isRead,
      userId,
    });

    setPendingBookId(null);

    if (updateError) {
      setErrorMessage(updateError);
      return;
    }

    setLibraryBooks((currentLibraryBooks) =>
      currentLibraryBooks.map((currentLibraryBook) =>
        currentLibraryBook.book_id === libraryBook.book_id
          ? { ...currentLibraryBook, has_written_about: hasWrittenAbout, is_read: isRead }
          : currentLibraryBook,
      ),
    );
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.shellBody}>
      <ScrollView
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        contentContainerStyle={styles.insetScrollContentWithTopSpacing}
        keyboardShouldPersistTaps="handled"
        style={styles.shellBody}>
        {isLoading ? (
          <View style={styles.centeredPanel}>
            <ActivityIndicator color={palette.accent} />
            <Text style={styles.mutedText}>Loading library</Text>
          </View>
        ) : (
          <LibraryCard libraryBooks={libraryBooks} />
        )}

        <View style={styles.form}>
          <View style={styles.bookStateActions}>
            <Pressable
              onPress={() => setNewBookIsRead((currentValue) => !currentValue)}
              style={[styles.bookStateToggle, newBookIsRead && styles.bookStateToggleSelected]}>
              <Text
                style={[
                  styles.bookStateToggleText,
                  newBookIsRead && styles.bookStateToggleTextSelected,
                ]}>
                Read
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setNewBookHasWrittenAbout((currentValue) => !currentValue)}
              style={[
                styles.bookStateToggle,
                newBookHasWrittenAbout && styles.bookStateToggleSelected,
              ]}>
              <Text
                style={[
                  styles.bookStateToggleText,
                  newBookHasWrittenAbout && styles.bookStateToggleTextSelected,
                ]}>
                Written
              </Text>
            </Pressable>
          </View>

          <View style={styles.searchInputShell}>
            <TextInput
              autoCapitalize="words"
              editable={canAddBooks}
              onChangeText={(value) => {
                setSearchQuery(value);
                setErrorMessage(null);
              }}
              placeholder={canAddBooks ? 'Search' : 'Library is full'}
              placeholderTextColor={palette.mutedInk}
              returnKeyType="search"
              style={[styles.input, styles.searchInput]}
              value={searchQuery}
            />
            {searchQuery ? (
              <Pressable
                accessibilityLabel="Clear search"
                hitSlop={8}
                onPress={() => {
                  setSearchQuery('');
                  setErrorMessage(null);
                }}
                style={styles.searchClearButton}>
                <Text style={styles.searchClearButtonText}>×</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {searchQuery.trim() && canAddBooks ? (
          <View style={styles.dropdown}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              nestedScrollEnabled
              style={styles.bookSearchResults}>
              {visibleBooks.map((book, index) => {
                const isSelecting = pendingExternalId === book.external_id;

                return (
                  <Pressable
                    disabled={pendingExternalId !== null || pendingBookId !== null}
                    key={book.external_id}
                    onPress={() => selectLibraryBook(book)}
                    style={[
                      styles.dropdownOption,
                      index < visibleBooks.length - 1 && styles.dropdownOptionBorder,
                      (pendingExternalId !== null || pendingBookId !== null) && styles.disabled,
                    ]}>
                    <BookCover coverUrl={book.cover_url} title={book.title} variant="searchResult" />
                    <View style={styles.bookOptionText}>
                      <Text style={styles.bookTitle}>{book.title}</Text>
                      <Text style={styles.bookAuthor}>{book.author}</Text>
                    </View>
                    {isSelecting ? <ActivityIndicator color={palette.accent} size="small" /> : null}
                  </Pressable>
                );
              })}
              {isSearching ? (
                <View style={styles.emptyDropdown}>
                  <ActivityIndicator color={palette.accent} size="small" />
                </View>
              ) : null}
              {!isSearching && visibleBooks.length === 0 ? (
                <View style={styles.emptyDropdown}>
                  <Text style={styles.emptyStateText}>
                    {normalizedSearchQuery.length < MIN_BOOK_SEARCH_QUERY_LENGTH
                      ? `Type at least ${MIN_BOOK_SEARCH_QUERY_LENGTH} characters.`
                      : searchErrorMessage ?? 'No Open Library books match that search.'}
                  </Text>
                </View>
              ) : null}
            </ScrollView>
          </View>
        ) : null}

        {libraryBooks.length > 0 ? (
          <View style={styles.selectedTopBooksList}>
            {libraryBooks.map((libraryBook) => (
              <View key={libraryBook.book_id} style={styles.selectedTopBookRow}>
                <BookCover
                  coverUrl={libraryBook.books?.cover_url}
                  fallback={libraryBook.top_shelf_position ?? null}
                  title={libraryBook.books?.title}
                  variant="topList"
                />
                <View style={styles.bookOptionText}>
                  <Text style={styles.bookTitle}>{libraryBook.books?.title}</Text>
                  <Text style={styles.bookAuthor}>
                    {libraryBook.books?.author ?? 'Unknown author'}
                  </Text>
                  <View style={styles.bookStateActions}>
                    <Pressable
                      disabled={pendingBookId !== null || pendingExternalId !== null}
                      onPress={() =>
                        toggleLibraryBookState({
                          libraryBook,
                          isRead: !libraryBook.is_read,
                          hasWrittenAbout: libraryBook.has_written_about,
                        })
                      }
                      style={[
                        styles.bookStateToggle,
                        libraryBook.is_read && styles.bookStateToggleSelected,
                      ]}>
                      <Text
                        style={[
                          styles.bookStateToggleText,
                          libraryBook.is_read && styles.bookStateToggleTextSelected,
                        ]}>
                        Read
                      </Text>
                    </Pressable>
                    <Pressable
                      disabled={pendingBookId !== null || pendingExternalId !== null}
                      onPress={() =>
                        toggleLibraryBookState({
                          libraryBook,
                          isRead: libraryBook.is_read,
                          hasWrittenAbout: !libraryBook.has_written_about,
                        })
                      }
                      style={[
                        styles.bookStateToggle,
                        libraryBook.has_written_about && styles.bookStateToggleSelected,
                      ]}>
                      <Text
                        style={[
                          styles.bookStateToggleText,
                          libraryBook.has_written_about && styles.bookStateToggleTextSelected,
                        ]}>
                        Written
                      </Text>
                    </Pressable>
                  </View>
                </View>
                {libraryBook.top_shelf_position === null ? (
                  <Pressable
                    disabled={pendingBookId !== null || pendingExternalId !== null}
                    onPress={() => deleteLibraryBook(libraryBook.book_id)}
                    style={styles.activeBookChangeButton}>
                    {pendingBookId === libraryBook.book_id ? (
                      <ActivityIndicator color={palette.accent} size="small" />
                    ) : (
                      <Text style={styles.activeBookChangeButtonText}>Remove</Text>
                    )}
                  </Pressable>
                ) : (
                  <View style={styles.libraryTopShelfLabel}>
                    <Text style={styles.libraryTopShelfLabelText}>Top shelf</Text>
                  </View>
                )}
              </View>
            ))}
          </View>
        ) : null}

        {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
