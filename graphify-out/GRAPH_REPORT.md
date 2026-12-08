# Graph Report - LapTrinh-aNenTang  (2026-12-01)

## Corpus Check
- Corpus is ~40,248 words - fits in a single context window. You may not need a graph.

## Summary
- 545 nodes · 1198 edges · 51 communities (35 shown, 16 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 12 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- React Native screens
- Account forms
- Database designs
- Express API
- Expo configuration
- Shared icons and dialogs
- Server dependencies
- Home and activities
- Music DNA charts
- Discovery and settings
- Navigation dependencies
- Journey and track views
- Application data access
- Listening statistics
- Expo client packages
- Journey orchestration
- Mood and journey templates
- Lint configuration
- Workspace scripts
- Mood feedback
- Sidebar and ambient styling
- Library playback
- AI Mood Assistant
- Community interactions
- Player controls
- Music library view
- Frontend scripts
- TypeScript configuration
- Tab home screen
- User persistence
- App icon artwork
- Mobile navigation
- React logo artwork
- iOS symbol rendering
- Server scripts
- Track metadata
- Expo runtime
- Expo constants
- Expo fonts
- Expo haptics
- Expo images
- Expo linking
- Expo web browser
- Async storage
- Native screens
- Native worklets
- Navigation elements
- Native navigation
- Supabase client
- Shell setup
- Splash artwork

## God Nodes (most connected - your core abstractions)
1. `react-native` - 58 edges
2. `react` - 52 edges
3. `Icon()` - 39 edges
4. `COLORS` - 38 edges
5. `MoodFlowMain()` - 30 edges
6. `moodById()` - 25 edges
7. `expo-linear-gradient` - 25 edges
8. `Mood` - 19 edges
9. `CommunityPage()` - 16 edges
10. `SectionTitle()` - 15 edges

## Surprising Connections (you probably didn't know these)
- `GeneratingModalProps` --references--> `Mood`  [EXTRACTED]
  frontend/components/moodflow/ai-assistant/GeneratingModal.tsx → frontend/constants/moodflow.ts
- `BottomPlayerProps` --references--> `Track`  [EXTRACTED]
  frontend/components/moodflow/player/BottomPlayer.tsx → frontend/constants/moodflow.ts
- `AI Mood Assistant` --semantically_similar_to--> `AI Mood Assistant`  [INFERRED] [semantically similar]
  SCHEMA.md → README.md
- `app_users` --semantically_similar_to--> `users`  [INFERRED] [semantically similar]
  SCHEMA.md → DATABASE_SCHEMA.md
- `journey_tracks` --semantically_similar_to--> `journey_tracks`  [INFERRED] [semantically similar]
  SCHEMA.md → DATABASE_SCHEMA.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Journey stages and track order** — database_schema_journeys, database_schema_journey_stages, database_schema_journey_tracks [EXTRACTED 1.00]

## Communities (51 total, 16 thin omitted)

### Community 0 - "React Native screens"
Cohesion: 0.10
Nodes (29): unstable_settings, ModalScreen(), styles, styles, TabTwoScreen(), TabLayout(), ExternalLink(), Props (+21 more)

### Community 1 - "Account forms"
Cohesion: 0.09
Nodes (32): AuthScreen(), AuthScreenProps, styles, AuthSuccess(), Props, styles, BrandPanel(), Props (+24 more)

### Community 2 - "Database designs"
Cohesion: 0.11
Nodes (37): activities, community_interactions, journey_stages, journey_tracks, journeys, listening_history, moods, Thiết Kế Cơ Sở Dữ Liệu MoodFlow (Database Schema Specification) (+29 more)

### Community 3 - "Express API"
Cohesion: 0.07
Nodes (17): app, bcrypt, communityFile, cors, { createClient }, crypto, dataDir, evaluationsFile (+9 more)

### Community 4 - "Expo configuration"
Cohesion: 0.07
Nodes (26): backgroundColor, backgroundImage, foregroundImage, monochromeImage, adaptiveIcon, edgeToEdgeEnabled, predictiveBackGestureEnabled, reactCompiler (+18 more)

### Community 5 - "Shared icons and dialogs"
Cohesion: 0.13
Nodes (16): GeneratingModal(), GeneratingModalProps, STEPS, styles, CommunityComment, CommunityPageProps, CommunityPost, styles (+8 more)

### Community 6 - "Server dependencies"
Cohesion: 0.13
Nodes (20): dependencies, bcryptjs@^3.0.3, cors@^2.8.5, dotenv@^16.4.5, express@^4.21.2, jsonwebtoken@^9.0.3, @supabase/supabase-js@^2.117.2, description (+12 more)

### Community 7 - "Home and activities"
Cohesion: 0.17
Nodes (15): ActivityCard(), ActivityCardProps, styles, HomePage(), HomePageProps, styles, JourneyLine(), renderSvgCurve() (+7 more)

### Community 8 - "Music DNA charts"
Cohesion: 0.17
Nodes (14): DnaSlider(), DnaSliderProps, styles, DonutChart(), DonutChartProps, styles, DONUT_COLORS, GENRE_DATA (+6 more)

### Community 9 - "Discovery and settings"
Cohesion: 0.16
Nodes (13): DiscoverCard(), DiscoverCardProps, styles, DISCOVER_SECTIONS, DiscoverPage(), styles, SETTINGS_ROWS, SettingsPage() (+5 more)

### Community 10 - "Navigation dependencies"
Cohesion: 0.12
Nodes (16): dependencies, expo-linear-gradient@~15.0.8, expo-router@~6.0.24, expo-splash-screen@~31.0.13, @expo/vector-icons@^15.0.3, react@19.1.0, react-native@0.81.5, react-native-gesture-handler@~2.28.0 (+8 more)

### Community 11 - "Journey and track views"
Cohesion: 0.22
Nodes (11): JourneyPageProps, styles, MusicCardProps, styles, MyMusicPageProps, SavedJourney, NowPlayingModalProps, styles (+3 more)

### Community 12 - "Application data access"
Cohesion: 0.22
Nodes (7): styles, ACTIVITIES, crossPlatformStorage, supabase, audioSynth, WebAudioSynth, getCurrentUserProfile()

### Community 13 - "Listening statistics"
Cohesion: 0.21
Nodes (9): HourlyAreaChart(), HourlyAreaChartProps, styles, StatisticsPage(), StatisticsPageProps, styles, styles, WeeklyBarChart() (+1 more)

### Community 14 - "Expo client packages"
Cohesion: 0.15
Nodes (12): expo-status-bar@~3.0.9, expo-system-ui@~6.0.9, react-dom@19.1.0, react-native-web@~0.21.0, main, name, private, version (+4 more)

### Community 15 - "Journey orchestration"
Cohesion: 0.23
Nodes (9): MoodFlowMain(), applyFromAI(), handleNextTrack(), handlePlayTrack(), handlePrevTrack(), triggerGenerateJourney(), NowPlayingModal(), generateJourney() (+1 more)

### Community 16 - "Mood and journey templates"
Cohesion: 0.23
Nodes (9): DurationOption, DURATIONS, GENRES, JOURNEY_4_STAGES, MOODS, NavItem, STAGE_TEMPLATES, StageTemplate (+1 more)

### Community 17 - "Lint configuration"
Cohesion: 0.18
Nodes (11): { defineConfig }, expoConfig, devDependencies, eslint@^9.25.0, eslint-config-expo@~10.0.0, @types/react@~19.1.0, typescript@~5.9.2, eslint (+3 more)

### Community 18 - "Workspace scripts"
Cohesion: 0.17
Nodes (11): description, name, private, scripts, backend, dev, frontend, install:all (+3 more)

### Community 19 - "Mood feedback"
Cohesion: 0.22
Nodes (8): CommunityCard(), CommunityCardProps, CommunityJourneyItem, styles, SessionFeedbackModal(), SessionFeedbackModalProps, styles, moodById()

### Community 20 - "Sidebar and ambient styling"
Cohesion: 0.22
Nodes (9): JourneyLineProps, MoodCardProps, AmbientGlow(), AmbientGlowProps, styles, Sidebar(), SidebarProps, styles (+1 more)

### Community 21 - "Library playback"
Cohesion: 0.20
Nodes (3): JourneyPage(), MusicCard(), MyMusicPage()

### Community 22 - "AI Mood Assistant"
Cohesion: 0.36
Nodes (7): AIAssistantModal(), handleSend(), AIAssistantModalProps, styles, AIParsedResult, parsePrompt(), fmtMin()

### Community 23 - "Community interactions"
Cohesion: 0.25
Nodes (3): CommunityPage(), fetchPosts(), handleToggleLike()

### Community 24 - "Player controls"
Cohesion: 0.32
Nodes (6): BottomPlayer(), BottomPlayerProps, styles, SoundWave(), SoundWaveProps, styles

### Community 25 - "Music library view"
Cohesion: 0.33
Nodes (5): styles, TABS, GhostButton(), GhostButtonProps, styles

### Community 26 - "Frontend scripts"
Cohesion: 0.29
Nodes (7): scripts, android, dev, ios, lint, start, web

### Community 27 - "TypeScript configuration"
Cohesion: 0.29
Nodes (6): compilerOptions, paths, strict, extends, include, expo/tsconfig.base

### Community 28 - "Tab home screen"
Cohesion: 0.33
Nodes (4): ACTIVITIES_DATA, HomeScreen(), LESSONS_DATA, styles

### Community 29 - "User persistence"
Cohesion: 0.50
Nodes (5): createUser(), findUserByEmail(), getLocalUsers(), initDefaultAccounts(), saveLocalUsers()

### Community 30 - "App icon artwork"
Cohesion: 0.40
Nodes (5): Blue construction grid and concentric circles, Glossy blue chevron foreground, Monochrome chevron silhouette, Small blue chevron favicon, Blue chevron on geometric construction guides

### Community 31 - "Mobile navigation"
Cohesion: 0.40
Nodes (4): MobileNav(), MobileNavProps, styles, NAV_ITEMS

### Community 32 - "React logo artwork"
Cohesion: 0.50
Nodes (4): Cropped teal React emblem, Cyan React emblem at 2x, Cyan React emblem at 3x, Cyan React emblem

### Community 34 - "Server scripts"
Cohesion: 0.67
Nodes (3): scripts, dev, start

### Community 35 - "Track metadata"
Cohesion: 0.67
Nodes (3): artists, track_features, tracks

## Knowledge Gaps
- **14 isolated node(s):** `expo/tsconfig.base`, `Four-stage Music Journey`, `Supabase PostgreSQL`, `Workspace setup scripts`, `artists` (+9 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 221 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **16 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react-native` connect `React Native screens` to `Account forms`, `iOS symbol rendering`, `Shared icons and dialogs`, `Home and activities`, `Music DNA charts`, `Discovery and settings`, `Navigation dependencies`, `Journey and track views`, `Application data access`, `Listening statistics`, `Expo client packages`, `Mood feedback`, `Sidebar and ambient styling`, `AI Mood Assistant`, `Player controls`, `Music library view`, `Tab home screen`, `Mobile navigation`?**
  _High betweenness centrality (0.226) - this node is a cross-community bridge._
- **What connects `expo/tsconfig.base`, `Four-stage Music Journey`, `Supabase PostgreSQL` to the rest of the system?**
  _14 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `React Native screens` be split into smaller, more focused modules?**
  _Cohesion score 0.0977891156462585 - nodes in this community are weakly interconnected._
- **Why does `react` connect `Home and activities` to `React Native screens`, `Account forms`, `Shared icons and dialogs`, `Music DNA charts`, `Discovery and settings`, `Navigation dependencies`, `Journey and track views`, `Application data access`, `Listening statistics`, `Expo client packages`, `Mood and journey templates`, `Mood feedback`, `Sidebar and ambient styling`, `AI Mood Assistant`, `Player controls`, `Music library view`, `Tab home screen`, `Mobile navigation`?**
  _High betweenness centrality (0.113) - this node is a cross-community bridge._
- **Should `Account forms` be split into smaller, more focused modules?**
  _Cohesion score 0.08748615725359911 - nodes in this community are weakly interconnected._
- **Why does `dependencies` connect `Navigation dependencies` to `iOS symbol rendering`, `Expo runtime`, `Expo constants`, `Expo fonts`, `Expo haptics`, `Expo images`, `Expo linking`, `Expo web browser`, `Async storage`, `Native screens`, `Native worklets`, `Expo client packages`, `Navigation elements`, `Native navigation`, `Supabase client`?**
  _High betweenness centrality (0.045) - this node is a cross-community bridge._
- **Should `Database designs` be split into smaller, more focused modules?**
  _Cohesion score 0.1066066066066066 - nodes in this community are weakly interconnected._
Semantic extraction token usage was unavailable from the host. Zero recorded tokens does not measure actual consumption.
