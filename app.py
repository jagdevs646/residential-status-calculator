from flask import Flask, render_template, request, jsonify
from datetime import datetime

app = Flask(__name__)


def to_number(value, default=0):
    """Safely convert a value to number (int or float). Handles string inputs from forms."""
    if value is None or value == '':
        return default
    try:
        # Try int first for whole numbers
        if isinstance(value, str) and '.' not in value:
            return int(value)
        return float(value)
    except (ValueError, TypeError):
        return default


class ResidentialStatusCalculator:
    """Calculates residential status according to Indian Income Tax Act, 1961."""

    def __init__(self, previous_year_start):
        self.py = previous_year_start
        self.previous_year = f"{self.py}-{self.py - 2000 + 1}"
        self.assessment_year = f"{self.py + 1}-{self.py - 2000 + 2}"
        self.four_years_preceding_py = f"from {self.py - 4}-{(self.py - 3) - 2000} to {self.py - 1}-{(self.py - 2000)}"
        self.ten_years_preceding_py = f"from {self.py - 10}-{(self.py - 9) - 2000} to {self.py - 1}-{(self.py - 2000)}"
        self.seven_years_preceding_py = f"from {self.py - 7}-{(self.py - 6) - 2000} to {self.py - 1}-{(self.py - 2000)}"

    def calculate_additional_condition(self, years_resident_10y, days_stay_7y):
        """Determine ROR vs RNOR based on additional conditions."""
        years_resident_10y = to_number(years_resident_10y)
        days_stay_7y = to_number(days_stay_7y)
        if years_resident_10y >= 2:
            if days_stay_7y >= 730:
                return f"Resident and Ordinarily Resident (ROR) for the Assessment Year {self.assessment_year}."
        return f"Resident but Not Ordinarily Resident (RNOR) for the Assessment Year {self.assessment_year}."

    def calculate_individual(self, data):
        """Calculate residential status for Individual."""
        days_in_py = to_number(data.get('days_in_previous_year', 0))

        # Basic Condition 1: Stay in India during PY >= 182 days
        if days_in_py >= 182:
            return self.calculate_additional_condition(
                data.get('years_resident_10y', 0),
                data.get('days_stay_7y', 0)
            )

        # If stay < 182 days, check other conditions
        total_income = to_number(data.get('total_income_lakhs', 0))
        deemed_resident = str(data.get('deemed_resident', 'no')).lower() == 'yes'
        ec1 = str(data.get('crew_employment_abroad', 'no')).lower() == 'yes'
        ec2 = str(data.get('visit_india', 'no')).lower() == 'yes'

        # Deemed resident (Section 6(1A))
        if total_income >= 15 and deemed_resident:
            return f"Deemed to be Resident but Not Ordinarily Resident (RNOR) for the Assessment Year {self.assessment_year}."

        # Exception for crew/employment abroad OR Indian citizen/PIO visiting India
        if ec1 or ec2:
            if ec2 and total_income > 15:
                # For Indian citizen/PIO visiting India with income > 15L
                days_4y = to_number(data.get('days_in_4y_preceding', 0))
                if days_in_py >= 120 and days_4y >= 365:
                    return self.calculate_additional_condition(
                        data.get('years_resident_10y', 0),
                        data.get('days_stay_7y', 0)
                    )
                else:
                    return f"Non-Resident (NR) for the Assessment Year {self.assessment_year}."
            else:
                # Crew/employment abroad OR visiting with income <= 15L
                return f"Non-Resident (NR) for the Assessment Year {self.assessment_year}."

        # Neither crew/employment abroad nor visiting
        if not ec1 and not ec2:
            days_4y = to_number(data.get('days_in_4y_preceding', 0))
            if days_in_py >= 60 and days_4y >= 365:
                return self.calculate_additional_condition(
                    data.get('years_resident_10y', 0),
                    data.get('days_stay_7y', 0)
                )
            else:
                return f"Non-Resident (NR) for the Assessment Year {self.assessment_year}."

    def calculate_huf(self, data):
        """Calculate residential status for HUF."""
        control_in_india = str(data.get('control_in_india', 'no')).lower() == 'yes'
        if control_in_india:
            return self.calculate_additional_condition(
                data.get('years_resident_10y', 0),
                data.get('days_stay_7y', 0)
            )
        else:
            return f"Non-Resident (NR) for the Assessment Year {self.assessment_year}."

    def calculate_firm(self, data):
        """Calculate residential status for Firm."""
        control_in_india = str(data.get('control_in_india', 'no')).lower() == 'yes'
        if control_in_india:
            return f"Resident in India for the Assessment Year {self.assessment_year}."
        else:
            return f"Non-Resident (NR) in India for the Assessment Year {self.assessment_year}."

    def calculate_company(self, data):
        """Calculate residential status for Company."""
        poem_in_india = str(data.get('poem_in_india', 'no')).lower() == 'yes'
        if poem_in_india:
            return f"Resident in India for the Assessment Year {self.assessment_year}."
        else:
            return f"Non-Resident (NR) in India for the Assessment Year {self.assessment_year}."


@app.route('/')
def index():
    current_year = datetime.now().year
    # Cache-busting version for static files
    import time
    version = int(time.time())
    return render_template('index.html', current_year=current_year, version=version)


@app.route('/api/calculate', methods=['POST'])
def calculate():
    data = request.json
    person_type = data.get('person_type')
    previous_year = int(data.get('previous_year', datetime.now().year - 1))

    calculator = ResidentialStatusCalculator(previous_year)

    if person_type == 'individual':
        result = calculator.calculate_individual(data)
    elif person_type == 'huf':
        result = calculator.calculate_huf(data)
    elif person_type == 'firm':
        result = calculator.calculate_firm(data)
    elif person_type == 'company':
        result = calculator.calculate_company(data)
    else:
        return jsonify({'error': 'Invalid person type'}), 400

    return jsonify({
        'result': result,
        'assessment_year': calculator.assessment_year,
        'previous_year': calculator.previous_year
    })


@app.route('/api/questions', methods=['POST'])
def get_questions():
    """Return the questions needed based on person type and previous answers."""
    data = request.json
    person_type = data.get('person_type')
    previous_year = int(data.get('previous_year', datetime.now().year - 1))

    calculator = ResidentialStatusCalculator(previous_year)

    questions = []

    if person_type == 'individual':
        questions = [
            {
                'id': 'days_in_previous_year',
                'label': f'Number of days stay in India during the previous year ({calculator.previous_year})',
                'type': 'number',
                'min': 0,
                'max': 366,
                'required': True
            }
        ]
    elif person_type == 'huf':
        questions = [
            {
                'id': 'control_in_india',
                'label': 'Whether the control and management of affairs of HUF is situated wholly or partly in India',
                'type': 'select',
                'options': ['Yes', 'No'],
                'required': True
            }
        ]
    elif person_type == 'firm':
        questions = [
            {
                'id': 'control_in_india',
                'label': 'Whether the control and management of affairs of Firm is situated wholly or partly in India',
                'type': 'select',
                'options': ['Yes', 'No'],
                'required': True
            }
        ]
    elif person_type == 'company':
        questions = [
            {
                'id': 'poem_in_india',
                'label': f'Is the Company an Indian company or its Place of Effective Management (POEM) in the previous year ({calculator.previous_year}) in India?',
                'type': 'select',
                'options': ['Yes', 'No'],
                'required': True
            }
        ]

    return jsonify({'questions': questions})


@app.route('/api/followup_questions', methods=['POST'])
def get_followup_questions():
    """Return follow-up questions based on previous answers."""
    data = request.json
    person_type = data.get('person_type')
    answers = data.get('answers', {})
    previous_year = int(data.get('previous_year', datetime.now().year - 1))

    calculator = ResidentialStatusCalculator(previous_year)
    questions = []

    def not_answered(qid):
        """Check if a question hasn't been answered yet."""
        return qid not in answers or answers[qid] in (None, '', [])

    if person_type == 'individual':
        days_in_py = to_number(answers.get('days_in_previous_year', 0))

        if days_in_py < 182:
            # First set of questions: income, deemed resident, crew/employment, visit
            for q in [
                ('total_income_lakhs', f'What is your Total income in lakhs during the previous year ({calculator.previous_year}), other than income from foreign sources?', 'number', {'min': 0, 'step': 0.1, 'help': 'Income from foreign sources means income which accrues or arises outside India (except income derived from a business controlled in or a profession set up in India)'}),
                ('deemed_resident', 'Are you an Indian citizen not liable to tax in any country or jurisdiction by reason of domicile or residence or any other criteria of similar nature?', 'select', {'options': ['Yes', 'No']}),
                ('crew_employment_abroad', 'Are you an Indian citizen who leaves India during the previous year as a member of the crew of an Indian Ship or for the purpose of employment outside India?', 'select', {'options': ['Yes', 'No']}),
                ('visit_india', 'Are you an Indian citizen or a person of Indian origin who, being outside India, comes on a visit to India during the previous year?', 'select', {'options': ['Yes', 'No']}),
            ]:
                if not_answered(q[0]):
                    questions.append({'id': q[0], 'label': q[1], 'type': q[2], 'required': True, **q[3]})

            # Check if we have answers to determine next questions
            visit_india = str(answers.get('visit_india', '')).lower()
            total_income = to_number(answers.get('total_income_lakhs', 0))
            ec1 = str(answers.get('crew_employment_abroad', '')).lower()

            # Only ask days_in_4y_preceding if we know visit_india AND ec1, and conditions are met
            if visit_india and ec1 and not_answered('days_in_4y_preceding'):
                if (visit_india == 'yes' and total_income > 15) or (ec1 == 'no' and visit_india == 'no') or (visit_india == 'yes' and total_income <= 15):
                    questions.append({
                        'id': 'days_in_4y_preceding',
                        'label': f'Number of days stay in India during 4 previous years ({calculator.four_years_preceding_py}) immediately preceding the relevant previous year ({calculator.previous_year})',
                        'type': 'number', 'min': 0, 'max': 1460, 'required': True
                    })

        # Additional condition questions (ROR vs RNOR) - only if not answered
        days_4y = to_number(answers.get('days_in_4y_preceding', 0))
        visit_india = str(answers.get('visit_india', '')).lower()
        total_income = to_number(answers.get('total_income_lakhs', 0))
        
        needs_additional = (
            days_in_py >= 182 or
            (days_4y >= 365 and days_in_py >= 60) or
            (visit_india == 'yes' and total_income > 15 and days_in_py >= 120 and days_4y >= 365)
        )
        
        if needs_additional:
            for qid, label in [
                ('years_resident_10y', f'Number of years resident in India during 10 previous years ({calculator.ten_years_preceding_py}) immediately preceding the relevant previous year'),
                ('days_stay_7y', f'Number of days stay in India during the last 7 years preceding the relevant previous year ({calculator.seven_years_preceding_py})'),
            ]:
                if not_answered(qid):
                    questions.append({'id': qid, 'label': label, 'type': 'number', 'min': 0, 'max': 10 if qid == 'years_resident_10y' else 2555, 'required': True})

    elif person_type == 'huf':
        if str(answers.get('control_in_india', '')).lower() == 'yes':
            for qid, label in [
                ('years_resident_10y', f'Number of years resident in India during 10 previous years ({calculator.ten_years_preceding_py}) immediately preceding the relevant previous year (for Karta)'),
                ('days_stay_7y', f'Number of days stay in India during the last 7 years preceding the relevant previous year ({calculator.seven_years_preceding_py}) (for Karta)'),
            ]:
                if not_answered(qid):
                    questions.append({'id': qid, 'label': label, 'type': 'number', 'min': 0, 'max': 10 if qid == 'years_resident_10y' else 2555, 'required': True})

    return jsonify({'questions': questions})


if __name__ == '__main__':
    app.run(debug=True, port=5000)