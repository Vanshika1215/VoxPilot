# ⚡ VoxPilot — AI-Powered Voice & Browser Automation Assistant

<p align="center">
  <strong>Your browser. Your voice. Your command.</strong>
</p>

<p align="center">
  A JARVIS-inspired, multilingual AI assistant that transforms natural language into real browser actions.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.12-blue?logo=python" />
  <img src="https://img.shields.io/badge/FastAPI-Backend-009688?logo=fastapi" />
  <img src="https://img.shields.io/badge/React-Frontend-61DAFB?logo=react" />
  <img src="https://img.shields.io/badge/Playwright-Browser%20Automation-2EAD33?logo=playwright" />
  <img src="https://img.shields.io/badge/Groq-AI%20Powered-orange" />
  <img src="https://img.shields.io/badge/Status-Under%20Development-yellow" />
</p>

---

## 🚀 Overview

**VoxPilot** is a full-stack AI-powered voice and browser automation assistant designed to make browser interactions feel natural and effortless.

Instead of manually navigating websites, users can simply speak or type commands in **English, Hindi, or Hinglish**. VoxPilot interprets the intent, generates a structured execution plan, and performs actions inside a real Chromium browser using Playwright.

From searching the web and navigating websites to extracting information and summarizing content, VoxPilot acts as a personal browser assistant.

It also includes a safety confirmation mechanism that requires user approval before executing sensitive or irreversible actions.

## ✨ Key Features

### 🎙️ Multilingual Voice Interaction

- Supports English, Hindi and Hinglish commands.
- Voice input through the browser Web Speech API.
- Groq Whisper-based speech-to-text transcription.
- Text-based command input as an alternative.
- Spoken responses using browser Speech Synthesis.

### 🧠 AI-Powered Command Understanding

- Uses Groq LLM (`llama-3.3-70b-versatile`) for natural-language command interpretation.
- Converts user instructions into structured action plans.
- Includes a built-in multilingual fallback planner.
- Extractive summarization for basic workflows without an API key.

### 🌐 Real Browser Automation

- Launches and controls a Chromium browser using Playwright.
- Opens URLs and navigates between websites.
- Performs Google, YouTube, GitHub and LinkedIn searches.
- Extracts search results and webpage content.
- Supports clicking, typing and scrolling.
- Handles multiple browser tabs.

### 🛡️ Safety & Confirmation Layer

- Detects sensitive or potentially irreversible actions.
- Requests user confirmation before actions such as:
  - Sending emails or messages.
  - Submitting forms.
  - Applying for jobs.
  - Making purchases.
  - Deleting information.
  - Entering credentials.

### 💻 JARVIS-Inspired Interface

- Dark-themed React interface.
- Animated interactive voice orb.
- Live execution updates through WebSockets.
- Browser context and tab management.
- Confirmation modal for sensitive actions.
- Command history and execution results.

## 🏗️ System Architecture

```mermaid
flowchart TD
    A[User Voice / Text Command] --> B[React Frontend]
    B --> C[FastAPI Backend]
    C --> D[Speech-to-Text]
    D --> E[AI Command Planner]
    E --> F[Safety Validation]
    F --> G{Confirmation Required?}
    G -->|Yes| H[User Approval]
    H --> I[Playwright Executor]
    G -->|No| I
    I --> J[Chromium Browser]
    J --> K[Extract Results]
    K --> L[Backend Response]
    L --> B
    B --> M[Voice Output]
```

## 🛠️ Tech Stack

| Layer                   | Technologies                 |
| ----------------------- | ---------------------------- |
| Frontend                | React.js, Vite, Tailwind CSS |
| Backend                 | Python, FastAPI              |
| AI & LLM                | Groq API, Llama 3.3 70B      |
| Speech Recognition      | Groq Whisper, Web Speech API |
| Browser Automation      | Playwright, Chromium         |
| Real-Time Communication | WebSockets                   |
| Voice Output            | Browser Speech Synthesis     |

## 📁 Project Structure

```text
VoxPilot/
│
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── browser.py
│   │   ├── planner.py
│   │   ├── executor.py
│   │   ├── safety.py
│   │   ├── stt.py
│   │   ├── config.py
│   │   └── models.py
│   │
│   ├── tests/
│   │   └── test_voxpilot.py
│   │
│   ├── requirements.txt
│   └── .env.example
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── api/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   │
│   ├── package.json
│   └── vite.config.js
│
├── docs/
│   └── ARCHITECTURE.md
│
├── .gitignore
└── README.md
```

## ⚙️ Installation & Setup

### Prerequisites

Make sure you have installed:

- Python 3.12+
- Node.js and npm
- Git
- Google Chrome or Chromium-compatible browser

### 1. Clone the Repository

```bash
git clone https://github.com/Vanshika1215/VoxPilot.git
cd VoxPilot
```

### 2. Set Up the Backend

Create and activate a virtual environment:

**Windows (PowerShell):**

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
```

Install dependencies:

```powershell
python -m pip install -r backend/requirements.txt
```

Install Playwright Chromium:

```powershell
python -m playwright install chromium
```

### 3. Configure Environment Variables

Create a `.env` file inside the `backend/` directory.

Copy the example configuration:

```powershell
Copy-Item backend/.env.example backend/.env
```

Add your Groq API key:

```env
GROQ_API_KEY=your_groq_api_key
```

Get your API key from [Groq Console](https://console.groq.com/).

**Note:** Keep your actual `.env` file private. Never commit API keys or credentials to GitHub.

### 4. Set Up the Frontend

```bash
npm --prefix frontend install
```

### 5. Run the Application

Open two terminals from the project root.

**Terminal 1 — Backend:**

```powershell
cd backend
..\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

**Terminal 2 — Frontend:**

```bash
npm --prefix frontend run dev
```

Open the application:

**http://localhost:5173**

## 🧪 Running Tests

Run backend tests from the project root:

```powershell
.\.venv\Scripts\python.exe -m pytest backend/tests/test_voxpilot.py
```

## 🔌 Backend API

The FastAPI backend exposes endpoints for interacting with VoxPilot.

| Endpoint              | Method | Purpose                  |
| --------------------- | ------ | ------------------------ |
| `/health`             | GET    | Backend health check     |
| `/api/command`        | POST   | Process user commands    |
| `/api/transcribe`     | POST   | Convert audio into text  |
| `/api/tabs`           | GET    | Retrieve browser tabs    |
| `/api/history`        | GET    | Retrieve command history |
| `/api/browser/launch` | POST   | Launch browser           |

Interactive API documentation is available at:

`http://127.0.0.1:8000/docs`

_Endpoint list reflects the documented application routes; verify against the current backend implementation._

## 🔐 Security Considerations

VoxPilot is designed with user-controlled execution in mind.

- Sensitive actions require explicit confirmation.
- API keys are stored in environment variables.
- Browser automation runs locally.
- User approval is required before potentially destructive operations.

Never expose API keys, passwords, authentication tokens or private browser data.

## 🗺️ Roadmap

- [x] React-based JARVIS-inspired interface
- [x] FastAPI backend integration
- [x] Multilingual voice and text commands
- [x] AI-powered command planning
- [x] Playwright browser automation
- [x] Safety confirmation mechanism
- [x] Browser tab management
- [x] Real-time execution updates
- [ ] Enhanced intent recognition and context retention
- [ ] Expanded website automation support
- [ ] Improved error recovery and execution reliability
- [ ] End-to-end testing and deployment

## 👩‍💻 Author

**Vanshika Verma**

B.Tech Computer Science & Engineering

- GitHub: [@Vanshika1215](https://github.com/Vanshika1215)
- LinkedIn: [Vanshika Verma](https://www.linkedin.com/in/vanshikaverma1251/)

---

<p align="center">
  <strong>VoxPilot — Turning Natural Language into Browser Actions.</strong>
  <br />
  Built with curiosity, code, and a little inspiration from JARVIS.
</p>
