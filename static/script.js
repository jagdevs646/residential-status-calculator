// Residential Status Calculator - Frontend Logic

class ResidentialStatusApp {
    constructor() {
        this.currentStep = 'person-type';
        this.personType = null;
        this.previousYear = null;
        this.answers = {};
        this.questionHistory = [];
        this.currentQuestionIndex = 0;

        this.initElements();
        this.bindEvents();
    }

    initElements() {
        // Steps
        this.steps = {
            'person-type': document.getElementById('step-person-type'),
            'year': document.getElementById('step-year'),
            'questions': document.getElementById('step-questions'),
            'result': document.getElementById('step-result')
        };

        // Progress steps
        this.progressSteps = document.querySelectorAll('.progress-step');

        // Person type cards
        this.personCards = document.querySelectorAll('.person-card');

        // Year input
        this.previousYearInput = document.getElementById('previousYear');
        this.btnNextYear = document.getElementById('btnNextYear');
        this.assessmentYearDisplay = document.getElementById('assessmentYearDisplay');
        this.previousYearDisplay = document.getElementById('previousYearDisplay');

        // Questions
        this.questionsContainer = document.getElementById('questionsContainer');
        this.questionTitle = document.getElementById('questions-title');
        this.currentQuestionEl = document.getElementById('currentQuestion');
        this.totalQuestionsEl = document.getElementById('totalQuestions');
        this.btnPrevious = document.getElementById('btnPrevious');
        this.btnNext = document.getElementById('btnNext');

        // Result
        this.resultBadge = document.getElementById('resultBadge');
        this.resultText = document.getElementById('resultText');
        this.detailPreviousYear = document.getElementById('detailPreviousYear');
        this.detailAssessmentYear = document.getElementById('detailAssessmentYear');
        this.detailPersonType = document.getElementById('detailPersonType');
        this.btnNewCalculation = document.getElementById('btnNewCalculation');
    }

    bindEvents() {
        // Person type selection - click
        this.personCards.forEach(card => {
            card.addEventListener('click', () => this.selectPersonType(card.dataset.type));
            // Keyboard support
            card.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    this.selectPersonType(card.dataset.type);
                }
            });
        });

        // Year input
        this.previousYearInput.addEventListener('input', () => this.validateYear());
        this.btnNextYear.addEventListener('click', () => this.goToQuestions());

        // Question navigation
        this.btnPrevious.addEventListener('click', () => this.previousQuestion());
        this.btnNext.addEventListener('click', () => this.nextQuestion());

        // New calculation
        this.btnNewCalculation.addEventListener('click', () => this.reset());
    }

    selectPersonType(type) {
        this.personType = type;
        this.personCards.forEach(card => {
            const isSelected = card.dataset.type === type;
            card.classList.toggle('selected', isSelected);
            card.setAttribute('aria-checked', isSelected);
        });

        // Update progress steps
        this.updateProgressSteps(1);

        // Update UI after short delay for visual feedback
        setTimeout(() => this.showStep('year'), 150);
    }

    validateYear() {
        const year = parseInt(this.previousYearInput.value);
        const currentYear = new Date().getFullYear();
        const isValid = year >= 1961 && year <= currentYear + 1;
        this.btnNextYear.disabled = !isValid;

        // Update preview displays
        if (isValid) {
            const py = year;
            const ay = `${py + 1}-${String(py - 2000 + 2).padStart(2, '0')}`;
            this.assessmentYearDisplay.textContent = ay;
            this.previousYearDisplay.textContent = `${py}-${String(py - 2000 + 1).padStart(2, '0')}`;
        } else {
            this.assessmentYearDisplay.textContent = '—';
            this.previousYearDisplay.textContent = '—';
        }
    }

    goToQuestions() {
        this.previousYear = parseInt(this.previousYearInput.value, 10);
        if (!Number.isFinite(this.previousYear)) {
            this.showError('Please enter a valid previous year (e.g., 2023).');
            return;
        }
        this.answers = { previous_year: this.previousYear, person_type: this.personType };
        this.questionHistory = [];
        this.currentQuestionIndex = 0;
        this.updateProgressSteps(2);
        this.loadInitialQuestions();
    }

    async loadInitialQuestions() {
        try {
            this.setButtonLoading(this.btnNextYear, true);
            const payload = {
                person_type: this.personType,
                previous_year: Number.isFinite(this.previousYear) ? this.previousYear : new Date().getFullYear()
            };
            const response = await fetch('/api/questions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`Server responded ${response.status}: ${errText.slice(0, 200)}`);
            }
            const data = await response.json();
            if (!data || !Array.isArray(data.questions)) {
                throw new Error('Server returned an unexpected response shape');
            }
            this.questionHistory = [{ questions: data.questions, answers: {} }];
            this.currentQuestionIndex = 0;
            this.renderQuestions();
            this.showStep('questions');
        } catch (error) {
            console.error('Error loading questions:', error);
            const detail = error && error.message ? ` (${error.message})` : '';
            this.showError(`Failed to load questions${detail}. Please check browser console (F12) for details.`);
        } finally {
            this.setButtonLoading(this.btnNextYear, false);
        }
    }

    async loadFollowupQuestions() {
        try {
            this.setButtonLoading(this.btnNext, true);
            const response = await fetch('/api/followup_questions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    person_type: this.personType,
                    previous_year: this.previousYear,
                    answers: this.answers
                })
            });
            const data = await response.json();

            // If there are follow-up questions, add to history
            if (data.questions && data.questions.length > 0) {
                this.questionHistory.push({ questions: data.questions, answers: {} });
                this.currentQuestionIndex = this.questionHistory.length - 1;
                this.renderQuestions();
            } else {
                // No more questions, calculate result
                this.calculateResult();
            }
        } catch (error) {
            console.error('Error loading follow-up questions:', error);
            this.showError('Failed to load follow-up questions. Please try again.');
        } finally {
            this.setButtonLoading(this.btnNext, false);
        }
    }

    renderQuestions() {
        const currentSet = this.questionHistory[this.currentQuestionIndex];
        const questions = currentSet.questions;

        this.totalQuestionsEl.textContent = this.questionHistory.length;
        this.currentQuestionEl.textContent = this.currentQuestionIndex + 1;

        // Update title based on person type
        const typeLabels = {
            'individual': 'Individual',
            'huf': 'HUF',
            'firm': 'Firm',
            'company': 'Company'
        };
        this.questionTitle.textContent = `${typeLabels[this.personType]} - Questions`;

        this.questionsContainer.innerHTML = '';

        questions.forEach((question, index) => {
            const questionDiv = document.createElement('div');
            questionDiv.className = 'question-item';
            questionDiv.dataset.questionId = question.id;
            questionDiv.style.animationDelay = `${index * 50}ms`;

            // Pre-fill answer if exists
            const savedAnswer = currentSet.answers[question.id];

            let inputHtml = '';
            if (question.type === 'number') {
                inputHtml = `
                    <input type="number"
                           id="${question.id}"
                           class="form-input"
                           min="${question.min || 0}"
                           max="${question.max || ''}"
                           step="${question.step || 1}"
                           placeholder="Enter value"
                           value="${savedAnswer !== undefined ? savedAnswer : ''}"
                           ${question.required ? 'required' : ''}
                           aria-describedby="${question.id}-help"
                           autocomplete="off">
                `;
            } else if (question.type === 'select') {
                inputHtml = `
                    <div class="select-wrapper">
                        <select id="${question.id}" class="form-input form-select" ${question.required ? 'required' : ''} aria-describedby="${question.id}-help">
                            <option value="">Select...</option>
                            ${question.options.map(opt => `
                                <option value="${opt.toLowerCase()}" ${savedAnswer === opt.toLowerCase() ? 'selected' : ''}>${opt}</option>
                            `).join('')}
                        </select>
                    </div>
                `;
            }

            let helpHtml = '';
            if (question.help) {
                helpHtml = `<p id="${question.id}-help" class="form-help">${question.help}</p>`;
            }

            const requiredMark = question.required ? '<span class="required-mark" aria-hidden="true">*</span>' : '';

            questionDiv.innerHTML = `
                <label class="question-label" for="${question.id}">${question.label}${requiredMark}</label>
                ${inputHtml}
                ${helpHtml}
            `;

            this.questionsContainer.appendChild(questionDiv);

            // Add event listeners for inputs
            const input = questionDiv.querySelector('input, select');
            if (input) {
                input.addEventListener('change', () => this.saveAnswer(question.id, input.value));
                input.addEventListener('input', () => this.saveAnswer(question.id, input.value));
                // Clear error styling on input
                input.addEventListener('input', () => {
                    input.classList.remove('error');
                    const errorMsg = input.parentNode.querySelector('.error-message');
                    if (errorMsg) errorMsg.remove();
                });
            }
        });

        // Update navigation buttons
        this.btnPrevious.style.display = this.currentQuestionIndex > 0 ? 'inline-flex' : 'none';
        const isLastSet = this.currentQuestionIndex === this.questionHistory.length - 1;
        this.btnNext.textContent = isLastSet ? 'Get Result' : 'Next →';
        this.btnNext.setAttribute('aria-label', isLastSet ? 'Get your residential status result' : 'Go to next question');
    }

    saveAnswer(questionId, value) {
        const currentSet = this.questionHistory[this.currentQuestionIndex];
        currentSet.answers[questionId] = value;
        this.answers[questionId] = value;
    }

    previousQuestion() {
        if (this.currentQuestionIndex > 0) {
            this.currentQuestionIndex--;
            this.renderQuestions();
        }
    }

    nextQuestion() {
        const currentSet = this.questionHistory[this.currentQuestionIndex];
        const questions = currentSet.questions;

        // Validate required fields
        let allValid = true;
        let firstInvalidInput = null;

        questions.forEach(q => {
            const value = currentSet.answers[q.id];
            if (q.required && (value === undefined || value === '' || value === null)) {
                allValid = false;
                const input = document.getElementById(q.id);
                if (input && !firstInvalidInput) {
                    firstInvalidInput = input;
                }
                if (input) {
                    this.showInputError(input, 'This field is required');
                }
            }
        });

        if (!allValid) {
            if (firstInvalidInput) {
                firstInvalidInput.focus();
                firstInvalidInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            return;
        }

        const isLastSet = this.currentQuestionIndex === this.questionHistory.length - 1;

        if (isLastSet) {
            this.loadFollowupQuestions();
        } else {
            this.currentQuestionIndex++;
            this.renderQuestions();
        }
    }

    showInputError(input, message) {
        input.classList.add('error');
        // Remove existing error message
        const existingError = input.parentNode.querySelector('.error-message');
        if (existingError) existingError.remove();

        const errorDiv = document.createElement('p');
        errorDiv.className = 'error-message';
        errorDiv.textContent = message;
        errorDiv.setAttribute('role', 'alert');
        input.parentNode.appendChild(errorDiv);
    }

    async calculateResult() {
        try {
            this.setButtonLoading(this.btnNext, true);
            const response = await fetch('/api/calculate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(this.answers)
            });
            const data = await response.json();

            if (data.error) {
                this.showError(data.error);
                return;
            }

            this.showResult(data);
        } catch (error) {
            console.error('Error calculating result:', error);
            this.showError('Failed to calculate result. Please try again.');
        } finally {
            this.setButtonLoading(this.btnNext, false);
        }
    }

    showResult(data) {
        const result = data.result;

        // Determine badge class
        let badgeClass = 'nr';
        if (result.includes('ROR') || result.includes('Resident and Ordinarily Resident')) {
            badgeClass = 'ror';
        } else if (result.includes('RNOR') || result.includes('Resident but Not Ordinarily Resident')) {
            badgeClass = 'rnor';
        } else if (result.includes('Deemed')) {
            badgeClass = 'deemed';
        }

        this.resultBadge.textContent = this.getBadgeText(badgeClass);
        this.resultBadge.className = `result-badge ${badgeClass}`;
        this.resultText.innerHTML = this.formatResultText(result);
        this.detailPreviousYear.textContent = data.previous_year;
        this.detailAssessmentYear.textContent = data.assessment_year;
        this.detailPersonType.textContent = this.personType.charAt(0).toUpperCase() + this.personType.slice(1);

        this.updateProgressSteps(4);
        this.showStep('result');
    }

    formatResultText(text) {
        // Highlight key terms
        return text
            .replace(/(ROR|RNOR|NR|Non-Resident|Resident and Ordinarily Resident|Resident but Not Ordinarily Resident|Deemed)/g, '<strong>$1</strong>')
            .replace(/(Assessment Year \d{4}-\d{2})/g, '<strong>$1</strong>');
    }

    getBadgeText(badgeClass) {
        const labels = {
            'ror': 'ROR — Resident and Ordinarily Resident',
            'rnor': 'RNOR — Resident but Not Ordinarily Resident',
            'nr': 'NR — Non-Resident',
            'deemed': 'Deemed Resident (RNOR)'
        };
        return labels[badgeClass] || 'Result';
    }

    showStep(stepName) {
        Object.values(this.steps).forEach(step => step.classList.remove('active'));
        this.steps[stepName].classList.add('active');
        this.currentStep = stepName;

        // Scroll to top of main content
        document.querySelector('.main-content').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    updateProgressSteps(activeStep) {
        this.progressSteps.forEach((step, index) => {
            const stepNum = index + 1;
            step.classList.remove('active', 'completed');
            if (stepNum < activeStep) {
                step.classList.add('completed');
            } else if (stepNum === activeStep) {
                step.classList.add('active');
            }
        });
    }

    setButtonLoading(button, loading) {
        if (loading) {
            button.classList.add('btn-loading');
            button.disabled = true;
            button.dataset.originalText = button.textContent;
        } else {
            button.classList.remove('btn-loading');
            button.disabled = false;
            if (button.dataset.originalText) {
                button.textContent = button.dataset.originalText;
            }
        }
    }

    showError(message) {
        // Create a temporary toast notification
        const toast = document.createElement('div');
        toast.className = 'toast-error';
        toast.textContent = message;
        toast.style.cssText = `
            position: fixed;
            bottom: 24px;
            left: 50%;
            transform: translateX(-50%) translateY(100px);
            background: var(--error);
            color: white;
            padding: 14px 24px;
            border-radius: var(--radius);
            box-shadow: var(--shadow-lg);
            z-index: 1000;
            animation: slideUp 0.3s var(--transition) forwards;
        `;
        document.body.appendChild(toast);

        setTimeout(() => {
            toast.style.animation = 'slideUp 0.3s var(--transition) reverse forwards';
            setTimeout(() => toast.remove(), 300);
        }, 4000);
    }

    reset() {
        this.currentStep = 'person-type';
        this.personType = null;
        this.previousYear = null;
        this.answers = {};
        this.questionHistory = [];
        this.currentQuestionIndex = 0;

        this.personCards.forEach(card => {
            card.classList.remove('selected');
            card.setAttribute('aria-checked', 'false');
        });
        this.previousYearInput.value = '';
        this.btnNextYear.disabled = true;
        this.assessmentYearDisplay.textContent = '—';
        this.previousYearDisplay.textContent = '—';

        this.updateProgressSteps(0);
        this.showStep('person-type');
    }
}

// Add toast animation styles dynamically
const style = document.createElement('style');
style.textContent = `
    @keyframes slideUp {
        from { opacity: 0; transform: translateX(-50%) translateY(100px); }
        to { opacity: 1; transform: translateX(-50%) translateY(0); }
    }
`;
document.head.appendChild(style);

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    new ResidentialStatusApp();
});