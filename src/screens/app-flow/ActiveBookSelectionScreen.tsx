import { useState } from 'react';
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

import { ActiveBookStatusPill } from '@/src/components/ActiveBookStatusPill';
import { Screen } from '@/src/components/Screen';
import { seedBooks } from '@/src/data/seedBooks';
import { activeBookStatuses, defaultActiveBookStatus } from '@/src/lib/activeBookStatus';
import { supabase } from '@/src/lib/supabase';
import { styles } from '@/src/styles/appStyles';
import { palette } from '@/src/theme/palette';
import { ActiveBookProfile, ActiveBookStatus, Book, SeedBook } from '@/src/types/domain';

type ActiveBookPickerProps = {
  bodyText: string;
  initialActiveBookProfile?: ActiveBookProfile & { books: Book };
  userId: string;
  onCancel: () => void;
  onActiveBookSelected: (activeBookProfile: ActiveBookProfile) => void;
};

function ActiveBookPicker({
  bodyText,
  initialActiveBookProfile,
  userId,
  onCancel,
  onActiveBookSelected,
}: ActiveBookPickerProps) {
  const [selectedBook, setSelectedBook] = useState<SeedBook | null>(
    initialActiveBookProfile?.books
      ? {
          external_source: initialActiveBookProfile.books.external_source,
          external_id: initialActiveBookProfile.books.external_id,
          title: initialActiveBookProfile.books.title,
          author: initialActiveBookProfile.books.author,
          cover_url: initialActiveBookProfile.books.cover_url,
        }
      : null,
  );
  const [isSaving, setIsSaving] = useState(false);
  const [shouldShowResults, setShouldShowResults] = useState(false);
  const [searchQuery, setSearchQuery] = useState(initialActiveBookProfile?.books.title ?? '');
  const [activeBookStatus, setActiveBookStatus] = useState<ActiveBookStatus>(
    initialActiveBookProfile?.active_book_status ?? defaultActiveBookStatus,
  );
  const [activeBookNote, setActiveBookNote] = useState(
    initialActiveBookProfile?.active_book_note ?? '',
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const normalizedSearchQuery = searchQuery.trim().toLowerCase();
  const visibleBooks =
    normalizedSearchQuery.length >= 1
      ? seedBooks.filter((book) =>
          [book.title, book.author].some((value) =>
            value?.toLowerCase().includes(normalizedSearchQuery),
          ),
        )
      : [];

  function selectDraftBook(seedBook: SeedBook) {
    setSelectedBook(seedBook);
    setSearchQuery(seedBook.title);
    setShouldShowResults(false);
    setErrorMessage(null);
  }

  async function saveActiveBook() {
    if (!supabase) {
      return;
    }

    if (!selectedBook) {
      setErrorMessage('Choose a book first.');
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);
    const normalizedNote = activeBookNote.trim();

    const { data: book, error: bookError } = await supabase
      .from('books')
      .upsert(selectedBook, { onConflict: 'external_source,external_id' })
      .select('id, external_source, external_id, title, author, cover_url')
      .single();

    if (bookError) {
      setIsSaving(false);
      setErrorMessage(bookError.message);
      return;
    }

    const { error: profileError } = await supabase.from('user_book_profiles').upsert(
      {
        user_id: userId,
        active_book_id: book.id,
        active_book_status: activeBookStatus,
        active_book_note: normalizedNote || null,
        active_book_updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' },
    );

    setIsSaving(false);

    if (profileError) {
      setErrorMessage(profileError.message);
      return;
    }

    onActiveBookSelected({
      active_book_id: book.id,
      active_book_status: activeBookStatus,
      active_book_note: normalizedNote || null,
      books: book as Book,
    });
  }

  return (
    <View style={styles.content}>
      <Text style={styles.body}>{bodyText}</Text>

      <View style={styles.searchBox}>
        <TextInput
          autoCapitalize="words"
          onChangeText={(value) => {
            setSearchQuery(value);
            setSelectedBook(null);
            setShouldShowResults(true);
            setErrorMessage(null);
          }}
          onFocus={() => setShouldShowResults(true)}
          placeholder="Search"
          placeholderTextColor={palette.mutedInk}
          returnKeyType="search"
          style={styles.input}
          value={searchQuery}
        />
      </View>

      {shouldShowResults && searchQuery.trim() ? (
        <View style={styles.dropdown}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            nestedScrollEnabled
            style={styles.bookSearchResults}>
            {visibleBooks.map((book, index) => {
              const isSelected = selectedBook?.external_id === book.external_id;

              return (
                <Pressable
                  disabled={isSaving}
                  key={book.external_id}
                  onPress={() => selectDraftBook(book)}
                  style={[
                    styles.dropdownOption,
                    index < visibleBooks.length - 1 && styles.dropdownOptionBorder,
                    isSaving && styles.disabled,
                  ]}>
                  <View style={styles.bookOptionText}>
                    <Text style={styles.bookTitle}>{book.title}</Text>
                    <Text style={styles.bookAuthor}>{book.author}</Text>
                  </View>
                  {isSelected ? (
                    <Text style={styles.activeBookChangeButtonText}>Selected</Text>
                  ) : null}
                </Pressable>
              );
            })}
            {visibleBooks.length === 0 ? (
              <View style={styles.emptyDropdown}>
                <Text style={styles.emptyStateText}>No placeholder books match that search yet.</Text>
              </View>
            ) : null}
          </ScrollView>
        </View>
      ) : null}

      <View style={styles.activeBookStatusSection}>
        <Text style={styles.cardLabel}>Reading status</Text>
        <View style={styles.activeBookStatusOptions}>
          {activeBookStatuses.map((statusOption) => {
            const isSelected = statusOption.value === activeBookStatus;

            return (
              <Pressable
                key={statusOption.value}
                onPress={() => setActiveBookStatus(statusOption.value)}
                style={[
                  styles.activeBookStatusOption,
                  isSelected && styles.activeBookStatusOptionSelected,
                ]}>
                <ActiveBookStatusPill status={statusOption.value} />
              </Pressable>
            );
          })}
        </View>
      </View>

      <TextInput
        maxLength={160}
        multiline
        onChangeText={(value) => {
          setActiveBookNote(value);
          setErrorMessage(null);
        }}
        placeholder="Optional status line"
        placeholderTextColor={palette.mutedInk}
        style={[styles.input, styles.activeBookNoteInput]}
        value={activeBookNote}
      />

      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

      <View style={styles.actions}>
        <Pressable
          disabled={isSaving || !selectedBook}
          onPress={saveActiveBook}
          style={[styles.button, (isSaving || !selectedBook) && styles.disabled]}>
          <View style={styles.buttonContent}>
            {isSaving ? <ActivityIndicator color="#ffffff" size="small" /> : null}
            <Text style={styles.buttonText}>Save</Text>
          </View>
        </Pressable>
        <Pressable disabled={isSaving} onPress={onCancel} style={styles.secondaryButton}>
          <Text style={styles.secondaryButtonText}>Cancel</Text>
        </Pressable>
      </View>
    </View>
  );
}

type ActiveBookSelectionScreenProps = {
  displayName: string;
  userId: string;
  onActiveBookSelected: (activeBookProfile: ActiveBookProfile) => void;
  onSignOut: () => void;
};

export function ActiveBookSelectionScreen({
  displayName,
  userId,
  onActiveBookSelected,
  onSignOut,
}: ActiveBookSelectionScreenProps) {
  return (
    <Screen style={styles.onboardingFlowContainer}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.shellBody}>
        <ScrollView
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          contentContainerStyle={styles.insetScrollContentWithTopSpacing}
          keyboardShouldPersistTaps="handled"
          style={styles.shellBody}>
          <ActiveBookPicker
            bodyText={`Hi ${displayName}. This book controls who you can discover first.`}
            userId={userId}
            onActiveBookSelected={onActiveBookSelected}
            onCancel={onSignOut}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

type ActiveBookChangeScreenProps = {
  activeBookProfile: ActiveBookProfile & { books: Book };
  userId: string;
  onCancel: () => void;
  onActiveBookSelected: (activeBookProfile: ActiveBookProfile) => void;
};

export function ActiveBookChangeScreen({
  activeBookProfile,
  userId,
  onCancel,
  onActiveBookSelected,
}: ActiveBookChangeScreenProps) {
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.shellBody}>
      <ScrollView
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        contentContainerStyle={styles.insetScrollContentWithTopSpacing}
        keyboardShouldPersistTaps="handled"
        style={styles.shellBody}>
        <ActiveBookPicker
          bodyText="This book will be used to find other readers in Discovery"
          initialActiveBookProfile={activeBookProfile}
          userId={userId}
          onActiveBookSelected={onActiveBookSelected}
          onCancel={onCancel}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
