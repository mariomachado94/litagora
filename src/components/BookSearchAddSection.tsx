import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';

import { BookCover } from '@/src/components/BookCover';
import { MIN_BOOK_SEARCH_QUERY_LENGTH } from '@/src/lib/bookSearch';
import { useBookSearch } from '@/src/lib/useBookSearch';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { SeedBook } from '@/src/types/domain';

type BookSearchAddSectionProps = {
  disabled?: boolean;
  fullPlaceholder: string;
  canAddBooks: boolean;
  selectedExternalIds: Set<string>;
  onAddBook: (seedBook: SeedBook, isRead: boolean) => Promise<boolean>;
  onSearchChange?: () => void;
  onPendingChange?: (isPending: boolean) => void;
};

export function BookSearchAddSection({
  disabled = false,
  fullPlaceholder,
  canAddBooks,
  selectedExternalIds,
  onAddBook,
  onSearchChange,
  onPendingChange,
}: BookSearchAddSectionProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBook, setSelectedBook] = useState<SeedBook | null>(null);
  const [newBookIsRead, setNewBookIsRead] = useState(false);
  const [shouldShowResults, setShouldShowResults] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const isDisabled = disabled || isAdding;
  const {
    books: searchResults,
    errorMessage: searchErrorMessage,
    isSearching,
  } = useBookSearch(searchQuery, canAddBooks && shouldShowResults && !isDisabled);
  const visibleBooks = searchResults.filter((book) => !selectedExternalIds.has(book.external_id));

  function clearDraft() {
    setSearchQuery('');
    setSelectedBook(null);
    setShouldShowResults(false);
  }

  function handleSearchChange(value: string) {
    setSearchQuery(value);
    setSelectedBook(null);
    setShouldShowResults(true);
    onSearchChange?.();
  }

  function selectDraftBook(seedBook: SeedBook) {
    setSelectedBook(seedBook);
    setSearchQuery(seedBook.title);
    setShouldShowResults(false);
    onSearchChange?.();
  }

  async function addSelectedBook() {
    if (!selectedBook) {
      return;
    }

    setIsAdding(true);
    onPendingChange?.(true);

    const didAdd = await onAddBook(selectedBook, newBookIsRead).finally(() => {
      setIsAdding(false);
      onPendingChange?.(false);
    });

    if (didAdd) {
      clearDraft();
      setNewBookIsRead(false);
    }
  }

  return (
    <View style={styles.content}>
      <View style={styles.form}>
        <View style={styles.searchInputShell}>
          <TextInput
            autoCapitalize="words"
            editable={canAddBooks && !isDisabled}
            onChangeText={handleSearchChange}
            onFocus={() => setShouldShowResults(true)}
            placeholder={canAddBooks ? 'Search' : fullPlaceholder}
            placeholderTextColor={palette.mutedInk}
            returnKeyType="search"
            style={[styles.input, styles.searchInput]}
            value={searchQuery}
          />
          {searchQuery ? (
            <Pressable
              accessibilityLabel="Clear search"
              disabled={isDisabled}
              hitSlop={8}
              onPress={() => {
                clearDraft();
                onSearchChange?.();
              }}
              style={styles.searchClearButton}>
              <Text style={styles.searchClearButtonText}>×</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {shouldShowResults && searchQuery.trim() && canAddBooks ? (
        <View style={styles.dropdown}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
            style={styles.bookSearchResults}>
            {visibleBooks.map((book, index) => (
              <Pressable
                disabled={isDisabled}
                key={book.external_id}
                onPress={() => selectDraftBook(book)}
                style={[
                  styles.dropdownOption,
                  index < visibleBooks.length - 1 && styles.dropdownOptionBorder,
                  isDisabled && styles.disabled,
                ]}>
                <BookCover coverUrl={book.cover_url} title={book.title} variant="searchResult" />
                <View style={styles.bookOptionText}>
                  <Text style={styles.bookTitle}>{book.title}</Text>
                  <Text style={styles.bookAuthor}>{book.author}</Text>
                </View>
              </Pressable>
            ))}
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

      {selectedBook ? (
        <View style={styles.selectedBookPreview}>
          <View style={styles.selectedBookPreviewRow}>
            <BookCover
              coverUrl={selectedBook.cover_url}
              title={selectedBook.title}
              variant="active"
            />
            <View style={styles.activeBookFilterText}>
              <Text style={styles.cardLabel}>Selected book</Text>
              <Text style={styles.cardTitle}>{selectedBook.title}</Text>
              <Text style={styles.cardMeta}>{selectedBook.author ?? 'Unknown author'}</Text>
              <View style={styles.bookStateActions}>
                <Pressable
                  disabled={isDisabled}
                  onPress={() => setNewBookIsRead((currentValue) => !currentValue)}
                  style={[
                    styles.bookStateToggle,
                    newBookIsRead && styles.bookStateToggleSelected,
                    isDisabled && styles.disabled,
                  ]}>
                  <Text
                    style={[
                      styles.bookStateToggleText,
                      newBookIsRead && styles.bookStateToggleTextSelected,
                    ]}>
                    Read
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
          <Pressable
            disabled={isDisabled}
            onPress={addSelectedBook}
            style={[styles.button, styles.selectedBookAddButton, isDisabled && styles.disabled]}>
            <View style={styles.buttonContent}>
              {isAdding ? <ActivityIndicator color="#ffffff" size="small" /> : null}
              <Text style={styles.buttonText}>Add</Text>
            </View>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
