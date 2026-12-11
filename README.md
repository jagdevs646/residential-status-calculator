# Residential Status Calculator - Web Interface

A modern, minimalist web application to determine residential status under the Indian Income Tax Act, 1961.

## Features

- **Person Types Supported**: Individual, HUF (Hindu Undivided Family), Firm, Company
- **Interactive Step-by-Step Flow**: Clean, guided questionnaire
- **Real-time Validation**: Instant feedback on required fields
- **Responsive Design**: Works on desktop, tablet, and mobile
- **Accessible**: Keyboard navigation, ARIA labels, focus management
- **Modern UI**: Smooth animations, progress indicators, visual feedback

## Residential Status Categories

- **ROR** - Resident and Ordinarily Resident
- **RNOR** - Resident but Not Ordinarily Resident
- **NR** - Non-Resident
- **Deemed Resident** - Special category for certain individuals

## Getting Started

### Prerequisites

- **Python 3.8+** (for Flask backend)
- **Node.js 14+** (for npm scripts)
- pip

### Installation

**Using npm (recommended):**
```bash
cd web_interface
npm install
npm run install:python
```

**Using pip directly:**
```bash
cd web_interface
pip install -r requirements.txt
```

### Running the Application

**Using npm:**
```bash
# Development (with auto-reload)
npm run dev

# Or simply
npm start
```

**Using Python directly:**
```bash
python app.py
```

**Production (with Gunicorn):**
```bash
npm run start:prod
```

The application will start on `http://127.0.0.1:5000`

### Usage

1. **Select Person Type** - Choose Individual, HUF, Firm, or Company
2. **Enter Previous Year** - Input the financial year (e.g., 2023 for FY 2023-24)
3. **Answer Questions** - Follow the guided questionnaire based on your person type
4. **View Result** - Get your residential status with assessment year details

## Project Structure

```
web_interface/
├── app.py                 # Flask application with API endpoints
├── package.json           # npm scripts and metadata
├── requirements.txt       # Python dependencies
├── README.md             # This file
├── static/
│   ├── style.css         # Modern, responsive stylesheet
│   └── script.js         # Frontend logic and interactions
└── templates/
    └── index.html        # Main HTML template
```

## npm Scripts

| Command | Description |
|---------|-------------|
| `npm install` | Install npm dependencies (if any) |
| `npm run install:python` | Install Python dependencies from requirements.txt |
| `npm start` | Start development server (python app.py) |
| `npm run dev` | Alias for npm start |
| `npm run start:prod` | Start production server with Gunicorn (4 workers) |
| `npm test` | Run tests (when test files exist) |
| `npm run lint` | Lint Python code with flake8 |
| `npm run format` | Format Python code with black |

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/` | GET | Main application page |
| `/api/questions` | POST | Get initial questions for person type |
| `/api/followup_questions` | POST | Get follow-up questions based on answers |
| `/api/calculate` | POST | Calculate residential status |

## Logic Reference

Based on the **Income Tax Act, 1961**:
- **Individual**: Section 6(1) - Basic conditions + Additional conditions
- **HUF**: Section 6(2) - Control & management + Karta's status
- **Firm**: Section 6(2) - Control & management in India
- **Company**: Section 6(3) - Indian company or POEM in India

## Screenshots

The interface features:
- Clean card-based design with subtle shadows
- Progress step indicator showing current stage
- Animated transitions between steps
- Color-coded result badges (Green=ROR, Amber=RNOR, Red=NR, Blue=Deemed)
- Responsive grid layout for person type selection

## License

For educational purposes. Consult a qualified tax professional for advice specific to your situation.