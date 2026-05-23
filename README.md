# Taskflow — Project Management Tool

A full-stack collaborative project management platform built with Django, Django REST Framework, Django Channels (WebSockets), and vanilla JavaScript.

---

## 🚀 Quick Start

### 1. Install dependencies
```bash
python -m pip install -r requirements.txt
```

### 2. Configure environment
Copy `.env` and adjust if needed (defaults work out of the box for local dev with SQLite).

### 3. Run migrations
```bash
python manage.py migrate
```

### 4. Create admin account
```bash
python manage.py createsuperuser --email you@example.com --full_name "Your Name" --noinput
```
Then set the password:
```bash
python manage.py shell -c "from apps.users.models import User; u=User.objects.get(email='you@example.com'); u.set_password('Admin123'); u.save()"
```

### 5. Start the server
```bash
# Development (Daphne ASGI — supports WebSockets)
python -m daphne -p 8000 taskflow.asgi:application

# Or standard Django (no WebSocket support)
python manage.py runserver
```

### 6. Open the app
Visit: **http://localhost:8000**

---

## 🏗️ Architecture

```
taskflow/
├── manage.py
├── .env                     ← Environment config
├── requirements.txt
├── taskflow/                ← Django project settings & ASGI config
│   ├── settings.py
│   ├── urls.py
│   ├── asgi.py              ← Django Channels routing
│   └── exceptions.py        ← Custom JSON error handler
├── apps/
│   ├── users/               ← Custom User model, JWT auth
│   ├── workspaces/          ← Workspace & member management
│   ├── projects/            ← Projects, roles, invites
│   ├── boards/              ← Kanban columns
│   ├── tasks/               ← Tasks, checklists, attachments, labels
│   ├── comments/            ← Comments, reactions, @mentions
│   ├── notifications/       ← Notification center
│   └── realtime/            ← Django Channels WebSocket consumer
├── api/
│   └── v1/urls.py           ← All REST API routes under /api/v1/
├── static/
│   ├── css/
│   │   ├── index.css        ← Design system (dark theme, all tokens)
│   │   └── board.css        ← Board, task cards, modal, timeline styles
│   └── js/
│       ├── api.js           ← Fetch wrapper with JWT auth + refresh
│       ├── state.js         ← Observable global state store
│       ├── socket.js        ← WebSocket client + exponential backoff
│       ├── router.js        ← Client-side SPA router (History API)
│       ├── auth.js          ← Login + Register pages
│       ├── app.js           ← App bootstrap, home, project views
│       ├── board/
│       │   ├── board.js     ← Kanban board rendering
│       │   ├── drag.js      ← Drag-and-drop engine (Pointer Events)
│       │   ├── card.js      ← Task card renderer
│       │   └── task-modal.js← Full task detail modal
│       ├── list/list.js     ← List view (sortable table)
│       ├── timeline/timeline.js ← Gantt/timeline view
│       └── notifications/notifications.js ← Notification center
└── templates/
    └── index.html           ← SPA shell
```

---

## 🔌 API Reference

Base URL: `/api/v1/`  
Authentication: `Authorization: Bearer <access_token>`

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/auth/register/` | Create account |
| POST | `/auth/login/` | Get JWT tokens |
| POST | `/auth/logout/` | Blacklist refresh token |
| POST | `/auth/refresh/` | Refresh access token |
| GET/PATCH | `/auth/profile/` | Get/update profile |
| GET | `/auth/check-email/` | Check email availability |

### Projects
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/projects/` | List user's projects |
| POST | `/projects/` | Create project |
| GET | `/projects/<slug>/` | Project detail |
| PATCH | `/projects/<slug>/` | Update project |
| DELETE | `/projects/<slug>/` | Delete project |
| POST | `/projects/<slug>/archive/` | Toggle archive |
| GET/POST | `/projects/<slug>/members/` | List / invite members |

### Board & Tasks
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/projects/<slug>/board/` | Full board with columns + tasks |
| POST | `/projects/<slug>/columns/` | Create column |
| PATCH | `/boards/columns/<id>/` | Update column |
| DELETE | `/boards/columns/<id>/` | Delete column |
| GET/POST | `/projects/<slug>/tasks/` | List / create tasks |
| GET/PATCH/DELETE | `/tasks/<id>/` | Task detail |
| POST | `/tasks/<id>/move/` | Move to column |
| POST | `/tasks/<id>/assignees/` | Add assignee |
| POST | `/tasks/<id>/checklists/` | Add checklist |
| POST | `/tasks/<id>/attachments/` | Upload attachment |

### Comments & Notifications
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET/POST | `/tasks/<id>/comments/` | List / add comments |
| PATCH/DELETE | `/comments/<id>/` | Edit / delete comment |
| POST | `/comments/<id>/reactions/` | Toggle emoji reaction |
| GET | `/notifications/` | Get notifications + unread count |
| POST | `/notifications/read-all/` | Mark all read |

---

## 🔄 WebSocket

Connect: `ws://localhost:8000/ws/projects/<slug>/board/?token=<jwt_access_token>`

Event types broadcast to all board viewers:
- `task.created`, `task.updated`, `task.deleted`, `task.moved`
- `column.created`, `column.updated`, `column.reordered`
- `comment.added`
- `user.presence` (join/leave)

---

## 🗄️ Database

Uses **SQLite** by default (zero setup). Switch to PostgreSQL by updating `.env`:
```env
DATABASE_URL=postgresql://user:pass@localhost:5432/taskflow
```
(requires `psycopg2-binary` in requirements.txt)

---

## 🔑 Default Admin

After running setup:
- Email: `admin@taskflow.local`  
- Set your password via the shell command above

Access Django admin at: **http://localhost:8000/admin/**

---

## 🎨 Design System

Dark theme with:
- **Primary**: Indigo `#6366f1`
- **Font**: Inter (Google Fonts)
- **Components**: Glassmorphism cards, animated modals, smooth transitions
- **Full responsive** with mobile-friendly modals

---

## 📋 Features Implemented (v1.0)

- ✅ JWT authentication (register, login, logout, password reset)
- ✅ Workspace & project management
- ✅ Role-based access (Owner / Admin / Member / Viewer)
- ✅ Kanban board with drag-and-drop (Pointer Events API)
- ✅ Column management with WIP limits
- ✅ Task detail modal (two-panel layout)
- ✅ Checklists with progress bars
- ✅ File attachments (25MB max)
- ✅ Comment threads with @mentions and emoji reactions
- ✅ Labels (workspace-level, multi-color)
- ✅ List view (sortable table)
- ✅ Timeline / Gantt view
- ✅ Real-time WebSocket collaboration
- ✅ Presence indicators
- ✅ Notification center (bell dropdown + toast)
- ✅ Activity log per task
- ✅ Markdown support in descriptions + comments
