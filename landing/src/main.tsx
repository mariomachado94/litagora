import { FormEvent, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { PRODUCT_NAME } from './config';
import { isSupabaseConfigured, supabase } from './supabase';
import './styles.css';

type PhoneType = 'iphone' | 'android' | '';

type LaunchRegion = 'bali_indonesia' | 'canada' | 'united_states' | 'other' | '';

type ReadingPattern = 'occasional' | 'burst' | 'steady' | 'daily' | 'multiple_books' | '';

type SubmissionState = 'idle' | 'submitting' | 'success' | 'duplicate' | 'error';

const readingPatternOptions: Array<{ label: string; value: Exclude<ReadingPattern, ''> }> = [
  { label: 'Occasional reader', value: 'occasional' },
  { label: 'Burst reader', value: 'burst' },
  { label: 'Steady reader', value: 'steady' },
  { label: 'Daily reader', value: 'daily' },
  { label: 'Multiple-books-at-once reader', value: 'multiple_books' },
];

const launchRegionOptions: Array<{ label: string; value: Exclude<LaunchRegion, ''> }> = [
  { label: 'Bali / Indonesia', value: 'bali_indonesia' },
  { label: 'Canada', value: 'canada' },
  { label: 'United States', value: 'united_states' },
  { label: 'Other', value: 'other' },
];

function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function App() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [launchRegion, setLaunchRegion] = useState<LaunchRegion>('');
  const [phoneType, setPhoneType] = useState<PhoneType>('');
  const [plannedBookTitle, setPlannedBookTitle] = useState('');
  const [plannedBookAuthor, setPlannedBookAuthor] = useState('');
  const [readingPattern, setReadingPattern] = useState<ReadingPattern>('');
  const [notes, setNotes] = useState('');
  const [status, setStatus] = useState<SubmissionState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const normalizedEmail = useMemo(() => normalizeEmail(email), [email]);
  const isSubmitting = status === 'submitting';

  async function submitWaitlist(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!fullName.trim()) {
      setStatus('idle');
      setErrorMessage('Enter your name.');
      return;
    }

    if (!isValidEmail(normalizedEmail)) {
      setStatus('idle');
      setErrorMessage('Enter a valid email address.');
      return;
    }

    if (!launchRegion) {
      setStatus('idle');
      setErrorMessage('Choose where you would test Litagora from.');
      return;
    }

    if (!phoneType) {
      setStatus('idle');
      setErrorMessage('Choose iPhone or Android.');
      return;
    }

    if (!plannedBookTitle.trim()) {
      setStatus('idle');
      setErrorMessage('Add the book you would want to use the app with.');
      return;
    }

    if (!readingPattern) {
      setStatus('idle');
      setErrorMessage('Choose the kind of reader you are.');
      return;
    }

    if (!supabase) {
      setStatus('error');
      setErrorMessage('Waitlist signup is not configured yet.');
      return;
    }

    setStatus('submitting');

    const { error } = await supabase.from('launch_waitlist').insert({
      full_name: fullName.trim(),
      email: normalizedEmail,
      launch_region: launchRegion,
      phone_type: phoneType,
      planned_book_title: plannedBookTitle.trim(),
      planned_book_author: plannedBookAuthor.trim() || null,
      reading_pattern: readingPattern,
      notes: notes.trim() || null,
      source: 'landing',
      marketing_consent_at: new Date().toISOString(),
    });

    if (!error) {
      setStatus('success');
      return;
    }

    if (error.code === '23505') {
      setStatus('duplicate');
      return;
    }

    setStatus('error');
    setErrorMessage(error.message);
  }

  return (
    <main>
      <section className="hero">
        <div className="hero__copy">
          <p className="hero__brand">{PRODUCT_NAME}</p>
          <h1>Why Read Alone? Read Together.</h1>
          <p className="lede">
            Match with people reading the same book as you.
          </p>
          <a className="hero__cta" href="#early-access">
            Get early access
          </a>
        </div>

        <div className="phone-stack" aria-label={`${PRODUCT_NAME} app preview`}>
          <div className="phone phone--screenshot phone--back">
            <div className="phone__bar" />
            <img alt={`${PRODUCT_NAME} chat screen`} src="/screenshots/chat.png" />
          </div>
          <div className="phone phone--screenshot phone--front">
            <div className="phone__bar" />
            <img
              alt={`${PRODUCT_NAME} discovery screen showing readers on the same book`}
              src="/screenshots/discovery-page.png"
            />
          </div>
        </div>
      </section>

      <section className="screenshots" aria-labelledby="screenshots-title">
        <div>
          <p className="eyebrow">Product preview</p>
          <h2 id="screenshots-title">Make connections.</h2>
        </div>
        <div className="screenshot-grid">
          <article>
            <img
              alt={`${PRODUCT_NAME} discover screen`}
              className="screenshot-image"
              src="/screenshots/discovery-page.png"
            />
            <h3>Discover</h3>
            <p>Find others reading the same book, nearby or global.</p>
          </article>
          <article>
            <img
              alt={`${PRODUCT_NAME} request screen`}
              className="screenshot-image"
              src="/screenshots/request.png"
            />
            <h3>Request</h3>
            <p>Send a connection request with an optional first message.</p>
          </article>
          <article>
            <img
              alt={`${PRODUCT_NAME} chat screen`}
              className="screenshot-image"
              src="/screenshots/chat.png"
            />
            <h3>Chat</h3>
            <p>Connect on the book you're both reading</p>
          </article>
        </div>
        <h2 className="screenshots__subheading">Showcase your taste.</h2>
        <div className="screenshot-grid screenshot-grid--secondary">
          <article>
            <img
              alt={`${PRODUCT_NAME} library screen`}
              className="screenshot-image"
              src="/screenshots/library.png"
            />
            <h3>Build your library</h3>
            <p>Create a profile around the books that shape your reading life.</p>
          </article>
          <article>
            <img
              alt={`${PRODUCT_NAME} top book shelf screen`}
              className="screenshot-image"
              src="/screenshots/top-books.png"
            />
            <h3>Set your top book shelf</h3>
            <p>Decide which books others will see in Discover.</p>
          </article>
          <article>
            <img
              alt={`${PRODUCT_NAME} article screen`}
              className="screenshot-image"
              src="/screenshots/article-page.png"
            />
            <h3>Showcase book articles</h3>
            <p>Share longer reflections that give other readers something real to connect with.</p>
          </article>
        </div>
      </section>

      <section className="signup" id="early-access">
        <div className="signup__intro">
          <p className="eyebrow">Beta testing</p>
          <h2>Apply for early access.</h2>
          <p>
            Share your phone and the book you'd want to try with {PRODUCT_NAME}. We will
            use this to curate early groups of compatible testers.
          </p>
        </div>

        <form className="form" onSubmit={submitWaitlist}>
          <label>
            Full name
            <input
              autoComplete="name"
              name="fullName"
              onChange={(event) => {
                setFullName(event.target.value);
                setStatus('idle');
                setErrorMessage(null);
              }}
              placeholder="Jane Reader"
              type="text"
              value={fullName}
            />
          </label>

          <label>
            Email
            <input
              autoComplete="email"
              inputMode="email"
              name="email"
              onChange={(event) => {
                setEmail(event.target.value);
                setStatus('idle');
                setErrorMessage(null);
              }}
              placeholder="you@example.com"
              type="email"
              value={email}
            />
          </label>

          <label>
            Where would you test Litagora from?
            <select
              name="launchRegion"
              onChange={(event) => {
                setLaunchRegion(event.target.value as LaunchRegion);
                setStatus('idle');
                setErrorMessage(null);
              }}
              value={launchRegion}>
              <option value="">Choose a location</option>
              {launchRegionOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <fieldset>
            <legend>Phone type</legend>
            <div className="segmented">
              <label>
                <input
                  checked={phoneType === 'iphone'}
                  name="phoneType"
                  onChange={() => setPhoneType('iphone')}
                  type="radio"
                  value="iphone"
                />
                iPhone
              </label>
              <label>
                <input
                  checked={phoneType === 'android'}
                  name="phoneType"
                  onChange={() => setPhoneType('android')}
                  type="radio"
                  value="android"
                />
                Android
              </label>
            </div>
          </fieldset>

          <label>
            First book you would want to use Litagora with
            <input
              name="plannedBookTitle"
              onChange={(event) => {
                setPlannedBookTitle(event.target.value);
                setStatus('idle');
                setErrorMessage(null);
              }}
              placeholder="Book title"
              type="text"
              value={plannedBookTitle}
            />
          </label>

          <label>
            Author <span>optional</span>
            <input
              name="plannedBookAuthor"
              onChange={(event) => setPlannedBookAuthor(event.target.value)}
              placeholder="Author name"
              type="text"
              value={plannedBookAuthor}
            />
          </label>

          <fieldset>
            <legend>What kind of reader are you?</legend>
            <div className="segmented segmented--reader-pattern">
              {readingPatternOptions.map((option) => (
                <label key={option.value}>
                  <input
                    checked={readingPattern === option.value}
                    name="readingPattern"
                    onChange={() => {
                      setReadingPattern(option.value);
                      setStatus('idle');
                      setErrorMessage(null);
                    }}
                    type="radio"
                    value={option.value}
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>

          <label>
            What do you think of Litagora? <span>optional</span>
            <textarea
              name="notes"
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Tell us what you like, what feels unclear, or what would make you excited to use it."
              rows={4}
              value={notes}
            />
          </label>

          {errorMessage ? <p className="form-message form-message--error">{errorMessage}</p> : null}
          {status === 'success' ? (
            <p className="form-message form-message--success">
              You are on the early access list. We may email again to confirm your book before beta
              invites go out.
            </p>
          ) : null}
          {status === 'duplicate' ? (
            <p className="form-message form-message--success">
              You are already on the list. We will reach out when early access opens.
            </p>
          ) : null}

          <p className="form-disclosure">
            By joining, you agree to receive emails about early access, beta testing, and launch
            updates.
          </p>

          <button disabled={isSubmitting} type="submit">
            {isSubmitting ? 'Joining...' : 'Join the early access list'}
          </button>

          {!isSupabaseConfigured ? (
            <p className="setup-note">Supabase env vars are required before signups can be saved.</p>
          ) : null}
        </form>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
