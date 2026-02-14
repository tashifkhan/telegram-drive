# AGENTS.md

This document provides guidelines for AI agents and developers working on the Telegram Drive codebase. It covers build commands, code style, and architectural decisions.

## Project Overview

Telegram Drive is a full-stack application consisting of:
- **Frontend**: Next.js 14+ (App Router), React, TypeScript, Tailwind CSS v4, Bun.
- **Backend**: Python 3.12+, FastAPI (planned).

## 1. Build, Lint, and Test Commands

### Frontend (`/frontend`)

The frontend uses **Bun** as the package manager.
do not ever run the dev server rather run `bun run build`  

| Command | Description |
| :--- | :--- |
| `bun install` | Install dependencies. |
| `bun run build` | Build the application for production. |
| `bun run start` | Start the production server. |
| `bun run lint` | Run ESLint to check for code quality issues. |

**Note for Agents:** Always run `bun run build` to verify type safety and build integrity after making significant changes.

### Backend (`/backend`)

The backend uses standard Python tooling with `pyproject.toml`. Recommended setup involves a virtual environment.
Use `uv` to manage the virtual environment & as a package manager.

| Command | Description |
| :--- | :--- |
| `uv sync` | Install the project in editable mode with dependencies. |
| `uv run main.py` | Start the development server (once FastAPI is set up). |
| `ruff check .` | Run linting (recommended). |
| `ruff format .` | Run formatting (recommended). |


## 2. Code Style & Guidelines

### Frontend (Next.js & React)

- **Framework**: Use Next.js App Router conventions (`app/page.tsx`, `app/layout.tsx`, `app/api/`).
- **Language**: TypeScript (`.ts`, `.tsx`). Enable `strict` mode in `tsconfig.json`.
- **Components**:
  - Use Functional Components with Hooks.
  - Place reusable components in `components/` (e.g., `components/TelegramDrive.tsx`).
  - Use `lucide-react` for icons.
- **Styling**:
  - Use **Tailwind CSS** utility classes.
  - Use semantic color variables defined in `app/globals.css` (e.g., `bg-background`, `text-foreground`, `border-border`) to support theming (Dark/Light mode).
  - Avoid hardcoded hex values; use the CSS variables.
- **State Management**: Use React generic `useState`, `useReducer`, or Context API for local state.
- **Imports**:
  - Use absolute imports if configured (`@/components/...`), otherwise relative paths are acceptable but consistent.
  - Group imports: External (React, Next.js, libs) -> Internal (Components, Utils) -> Styles.

### Backend (Python & FastAPI)

- **Framework**: FastAPI for API endpoints.
- **Language**: Python 3.12+.
- **Typing**:
  - Enforce type hints on **all** function arguments and return values.
  - Use `pydantic` models for request/response schemas.
- **Async/Await**: Use `async def` for route handlers and I/O-bound functions (DB, API calls).
- **Structure**:
  - `main.py`: Entry point and app initialization.
  - `routers/`: Route handlers (e.g., `routers/v1/endpoints/`).
  - `core/`: Configuration (Settings), security, database connections.
  - `models/`: Database models (SQLAlchemy/Tortoise/etc.).
  - `schemas/`: Pydantic schemas (DTOs).
  - `services/`: Business logic.
  - `clients/`: External API clients.
  - `utils/`: Utility functions.
- **Error Handling**: Use `HTTPException` for API errors.

### General Guidelines

- **Paths**: Always use **absolute paths** when using tools to read/write files (e.g., `/Users/taf/Projects/telegram-drive/...`).
- **Testing**:
  - Write unit tests for utility functions and complex logic.
  - Write integration tests for API endpoints.
- **Documentation**:
  - Add JSDoc/Docstrings for complex functions/components.
  - Keep `README.md` updated with setup instructions.
- **Git**:
  - Write semantic commit messages (e.g., `feat: add file browser`, `fix: correct typo in layout`).
