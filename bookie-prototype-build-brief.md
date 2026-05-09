# Bookie Prototype Build Brief

## Goal
Build a mobile-first prototype of **Bookie** overnight.

Bookie helps users find a reading buddy for the **book they are actively reading right now**.

## Product thesis
Books are the first-class identity layer.
Shared reading context creates immediate permission to connect.

## Core loop
1. User sets 1 active book
2. App shows other users reading that same book
3. User views profile
4. User sends connection request
5. Other user accepts
6. Persistent 1:1 chat opens

## Prototype scope
### Profile
- 1 profile photo
- display name
- short bio
- 1 active book
- up to 5 top books
- optional short note per top book
- active book can be changed anytime

### Discovery
- default home view: people reading your active book
- mobile-first list/card view
- tap card to open full profile
- no swipe UX in v1

### Connection
- send connection request from profile
- mutual acceptance required before chat opens
- requests remain valid even if active book changes later
- matches remain valid even if active book changes later

### Chat
- persistent 1:1 chat after match
- optional cosmetic label at top like: "You both are reading <book>"

## Product rules
- exactly 1 active book at a time
- active book controls current discoverability
- changing active book must not delete old requests, matches, or chats
- top books max = 5, but fewer is allowed
- use a real book catalog API if possible

## Book catalog
Preferred order:
1. Open Library
2. Google Books

Store enough metadata for display:
- external id
- title
- author
- cover url

Avoid custom freeform user-created books unless absolutely necessary.

## Screens
1. Local/fake auth shell or seeded-user switcher
2. Profile editor
3. Discovery home
4. Profile detail
5. Requests / matches
6. Chat list
7. Chat thread

## Suggested data model
### User
- id
- displayName
- bio
- photoUrl
- locationEnabled? (optional only if simple)
- radiusSetting? (optional only if simple)

### Book
- id
- externalSource
- externalId
- title
- author
- coverUrl

### UserBookProfile
- userId
- activeBookId
- activeBookNote? (optional)
- topBooks[]
  - bookId
  - note?

### ConnectionRequest
- id
- fromUserId
- toUserId
- anchorBookId
- status: pending | accepted | declined

### Match
- id
- userA
- userB
- originBookId
- createdAt

### Message
- id
- matchId
- senderId
- body
- createdAt

## Non-goals
Do not build these:
- full library
- overlap %
- group chat
- book clubs
- swipe deck
- premium/free tier logic
- robust moderation
- production auth
- push notifications
- long-form markdown book essays

## Build priorities
### Phase 1: working skeleton
- app scaffold
- local data/auth approach
- core navigation
- book search integration

### Phase 2: profile flow
- edit profile
- choose active book
- add top books
- add short notes

### Phase 3: discovery + connection
- show users with same active book
- profile detail
- request/accept flow

### Phase 4: chat
- match list
- 1:1 chat thread
- preserve chat after active book changes

### Phase 5: polish if time remains
- nicer cards
- top banner label in chat
- location/radius only if trivial

## Done-by-morning success criteria
The prototype is successful if 2 local/seeded users can:
- create/edit profiles
- set the same active book
- discover each other
- send and accept a request
- open a persistent chat
- keep that request/match/chat intact after one user changes active book

## Decision guidance
If tradeoffs appear, prefer:
- working flow over completeness
- local fake auth over real auth
- simple clean UI over extra features
- stable persistence over clever ranking

## Portability guidance
This prototype should preserve an easy path to a future cross-platform mobile app.

That does **not** mean building React Native tonight.
It means avoiding unnecessary coupling to browser-only assumptions where possible.

Prefer:
- clean separation between UI and domain logic
- clean data models
- a thin API/client layer
- portable state/business logic where practical
- mobile-oriented interaction patterns

Avoid overengineering for shared web/native UI right now.
Just keep the architecture from becoming unnecessarily web-trapped.

## Notes for builder
This is a **prototype**, not a production MVP.
Bias toward something Mario can inspect, click through, and react to in the morning.
The main thing to prove is whether the active-book-to-conversation loop feels alive.