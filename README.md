# Taskflow — Desktop Productivity System

> A productivity workspace designed to help you manage tasks, maintain consistency, track progress, and stay focused — all from one desktop application.

Taskflow is an Electron-based productivity application that combines task management, AI-powered task analysis, Pomodoro sessions, productivity analytics, and music integrations into a unified desktop experience.

It features a full productivity dashboard alongside a lightweight floating widget, allowing users to manage their daily workflow without constantly switching applications.

## Features

### 1. Task Management
- Create, edit, and delete tasks.
- Set task priorities: Low, Medium, and High.
- Organize tasks into categories:
  - Inbox
  - Work
  - Personal
  - Health
  - Learning
  - Code
- Mark tasks as completed.
- Filter tasks by All, Active, and Done.
- Clear completed tasks.

### 2. AI-Powered Task Analysis
Taskflow includes an AI task-review system that analyzes individual tasks.

- Task complexity assessment.
- Estimated completion time.
- Task clarity and quality scoring.
- Actionable productivity suggestions.
- Automatic subtask generation.
- Local analysis fallback when Gemini API access is unavailable.

The application uses Google's Gemini API for AI-powered reviews when configured.

### 3. Pomodoro Focus Timer
A built-in focus management system featuring:

- Work sessions.
- Short breaks.
- Long breaks.
- Customizable timer durations.
- Automatic session tracking.
- Optional automatic session starting.
- Desktop notifications and audio alerts.
- Global keyboard shortcut: `Alt + P`.

### 4. Productivity Analytics
Track your productivity through:

- Total tasks.
- Completed tasks.
- Active tasks.
- Completion percentage.
- Current productivity streak.
- Best productivity streak.
- Weekly activity.
- Daily task creation statistics.
- Productivity percentile estimates.

### 5. Floating Desktop Widget
Taskflow includes a compact floating widget for quick access to productivity features.

- Always-on-top window.
- Quick task management.
- Task filtering and completion.
- Pomodoro controls.
- Productivity streak information.
- Google and Spotify integration access.

### 6. Spotify Integration
Connect your Spotify account to manage music without leaving Taskflow.

- Spotify authentication using OAuth PKCE.
- Search for tracks.
- Play and pause music.
- Skip to next or previous tracks.
- Volume control.
- Playback device selection.
- Transfer playback between devices.
- Currently playing information.
- Recently played track information.

### 7. Google Integration
Connect your Google account to access:

- Google account profile information.
- Upcoming Google Calendar events.
- YouTube music search.
- YouTube video results for focus and productivity.

### 8. System Monitoring
View information about your computer directly from the dashboard:

- CPU model.
- CPU core count.
- Memory usage.
- Total system memory.
- Operating system.
- System architecture.
- System uptime.
- Node.js version.

### 9. Productivity Motivation
- Daily motivational quotes.
- Activity-based streak tracking.
- Productivity-focused dashboard.

---

## Technology Stack

| Component | Technology |
|---|---|
| Desktop Framework | Electron 28 |
| Backend | Node.js |
| Server Framework | Express.js |
| Frontend | HTML5, CSS3, JavaScript |
| AI Integration | Google Gemini API |
| Authentication | Google OAuth 2.0 / Spotify OAuth PKCE |
| Music Integration | Spotify Web API and Web Playback SDK |
| Calendar Integration | Google Calendar API |
| Video Integration | YouTube Data API |
| Data Storage | Local JSON files |
| Environment Configuration | dotenv |
| Application Packaging | Electron Builder |

## Application Architecture

Taskflow uses Electron for its desktop interface and an integrated Express server for application functionality and API communication.

```mermaid
flowchart TD
    A[Taskflow Desktop Application] --> B[Electron Main Process]
    B --> C[Express Backend]
    B --> D[Dashboard Window]
    B --> E[Floating Widget]

    D --> C
    E --> C

    C --> F[Task Management]
    C --> G[Pomodoro System]
    C --> H[Productivity Analytics]
    C --> I[AI Task Analysis]

    C --> J[Google APIs]
    C --> K[Spotify APIs]
    C --> L[(Local JSON Storage)]
```

## Project Structure

```text
TO-DO-LIST-SYSTEM/
│
├── main.js                 # Electron main process
├── preload.js              # Secure IPC bridge
├── server.js               # Express backend and API routes
│
├── public/
│   ├── index.html          # Main productivity dashboard
│   └── widget.html         # Floating productivity widget
│
├── package.json            # Project configuration and scripts
├── package-lock.json       # Dependency lockfile
├── .gitignore
│
└── data/                   # Runtime JSON data (generated)
    ├── tasks.json
    ├── streaks.json
    ├── user.json
    ├── spotify.json
    └── pomodoro.json
```

The application stores its data locally. When running through Electron, its data directory is placed inside Electron's user-data directory.

---

## Installation and Setup

### Prerequisites

Make sure you have installed:

- Node.js 18 or later.
- npm.
- A Windows, Linux, or macOS environment supported by Electron.

### 1. Clone the Repository

```bash
git clone https://github.com/STROKE-MODS/TO-DO-LIST-SYSTEM.git

cd TO-DO-LIST-SYSTEM
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env` file in the project root.

```env
# Application
PORT=3456

# Google OAuth
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret

# Spotify
SPOTIFY_CLIENT_ID=your_spotify_client_id

# Google Gemini AI
GEMINI_API_KEY=your_gemini_api_key
```

**Note:** Integration credentials are optional for basic task management. Google integration requires its OAuth credentials, Spotify requires a Spotify Client ID, and Gemini API access is optional because Taskflow includes a local AI-analysis fallback.

### 4. Configure Google OAuth

1. Open the Google Cloud Console.
2. Create or select a project.
3. Enable Google Calendar API and YouTube Data API.
4. Configure the OAuth consent screen.
5. Create OAuth 2.0 credentials.
6. Add the following authorized redirect URI:

```text
http://localhost:3456/google/callback
```

7. Add your Client ID and Client Secret to `.env`.

### 5. Configure Spotify

1. Visit the Spotify Developer Dashboard.
2. Create a Spotify application.
3. Copy its Client ID.
4. Add the following redirect URI:

```text
http://127.0.0.1:3456/spotify/callback
```

5. Save the configuration.
6. Enter the Client ID in Taskflow or configure it through `.env`.

Taskflow uses Spotify's PKCE authorization flow.

### 6. Configure Gemini AI (Optional)

Obtain a Gemini API key from Google AI Studio:

https://aistudio.google.com/

Add it to your `.env` file:

```env
GEMINI_API_KEY=your_gemini_api_key
```

Without this key, Taskflow uses its built-in local task-analysis system.

---

## Running the Application

### Launch the Desktop Application

```bash
npm start
```

This launches the Electron application, starts the integrated Express server, and opens the productivity dashboard.

### Run the Backend Independently

```bash
npm run server
```

The backend will run at:

```text
http://localhost:3456
```

### Access the Dashboard

```text
http://localhost:3456
```

### Access the Floating Widget

```text
http://localhost:3456/widget
```

The floating widget is also accessible through the desktop application's Widget control.

---

## Available API Endpoints

The Express backend exposes endpoints for the application's different modules.

### Task Management

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/tasks` | Retrieve tasks |
| POST | `/api/tasks` | Create a task |
| PUT | `/api/tasks/:id` | Update a task |
| PATCH | `/api/tasks/:id/toggle` | Toggle task completion |
| DELETE | `/api/tasks/:id` | Delete a task |
| DELETE | `/api/tasks/completed` | Clear completed tasks |
| POST | `/api/tasks/:id/review` | Generate AI task review |

### Productivity

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/stats` | Retrieve productivity statistics |
| GET | `/api/streaks` | Retrieve streak information |
| GET | `/api/pomodoro` | Retrieve Pomodoro settings and history |
| POST | `/api/pomodoro/settings` | Update timer settings |
| GET | `/api/pomodoro/timer` | Retrieve timer state |
| POST | `/api/pomodoro/timer/control` | Control the timer |
| POST | `/api/pomodoro/complete` | Record a completed session |

### Integrations

The backend also provides dedicated routes for:

- Google OAuth authentication.
- Google Calendar events.
- YouTube search.
- Spotify authentication.
- Spotify playback.
- Spotify track search.
- Spotify device management.

---

## Building the Desktop Application

Taskflow uses Electron Builder for packaging.

### Generate an Unpacked Build

```bash
npm run pack
```

### Generate an Installer

```bash
npm run dist
```

The configured Windows build target is NSIS, allowing users to select their installation directory.

Build output is configured to be generated inside:

```text
release/
```

**Packaging note:** The current build configuration references `logo.png`, which is not included in the tracked repository files. Add the required application icon before packaging. Also remove `.env` from the Electron Builder `files` configuration before distributing the application, so API credentials are not bundled into the installer.

---

## Data Storage

Taskflow uses local JSON-based persistence instead of an external database.

| File | Purpose |
|---|---|
| `tasks.json` | Tasks and AI-generated reviews |
| `streaks.json` | Productivity streak dates |
| `user.json` | Google account and OAuth session information |
| `spotify.json` | Spotify connection and playback credentials |
| `pomodoro.json` | Timer settings and session history |

This makes the application straightforward to run without configuring a database server.

## Security Considerations

- Electron uses context isolation.
- Node.js integration is disabled in renderer windows.
- Desktop functionality is exposed through a preload IPC bridge.
- External links are restricted to HTTP and HTTPS protocols.
- Google and Spotify authentication use OAuth-based flows.

**Current limitations:** The backend does not implement application-level user authentication or authorization for its API routes. OAuth tokens are stored in local JSON files rather than an encrypted credential store. The application should remain a local desktop application and should not be exposed as a public server without additional security controls.

## Future Development

Potential improvements include:

- Encrypted local credential storage.
- More advanced AI task planning.
- Calendar-based task scheduling.
- Recurring tasks and reminders.
- Task synchronization across devices.
- Advanced productivity reports.
- Better offline support.
- Automated testing.
- Database-backed persistence as an optional deployment mode.

---

## Authors

**Chiranshi & Himanshu**

GitHub: https://github.com/STROKE-MODS

Project Repository:

https://github.com/STROKE-MODS/TO-DO-LIST-SYSTEM

---

*Taskflow — Plan better. Focus deeper. Get things done.*
