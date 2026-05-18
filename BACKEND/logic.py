from datetime import datetime
from database import get_connection

DEFAULT_FORMULA = "impact_count + criticality * 2"
LIVE_COMPLEXITY_FORMULA = DEFAULT_FORMULA

def load_formula_from_db():
    global LIVE_COMPLEXITY_FORMULA
    try:
        conn = get_connection()
        cursor = conn.cursor()

        cursor.execute(
            "SELECT formula FROM logic ORDER BY id DESC LIMIT 1"
        )
        row = cursor.fetchone()

        if row:
            LIVE_COMPLEXITY_FORMULA = row[0]

        conn.close()
    except:
        LIVE_COMPLEXITY_FORMULA = DEFAULT_FORMULA

def save_formula_to_db(formula: str):
    try:
        conn = get_connection()
        cursor = conn.cursor()

        cursor.execute(
            "INSERT INTO logic (formula) VALUES (?)",
            (formula,)
        )

        conn.commit()
        conn.close()
    except:
        pass


def update_complexity_formula(new_formula: str):
    global LIVE_COMPLEXITY_FORMULA

    cleaned = new_formula.strip()

    try:
        eval(
            cleaned,
            {"__builtins__": {}},
            {"impact_count": 1, "criticality": 1}
        )

        LIVE_COMPLEXITY_FORMULA = cleaned
        save_formula_to_db(cleaned)

        return True

    except:
        return False

def get_current_formula():
    return LIVE_COMPLEXITY_FORMULA

def calculate_complexity(impact_count: int, criticality: int) -> float:
    try:
        return float(eval(
            LIVE_COMPLEXITY_FORMULA,
            {"__builtins__": {}},
            {
                "impact_count": impact_count,
                "criticality": criticality
            }
        ))
    except:
        return float(impact_count + criticality * 2)

def predict_risk(impact_count: int, criticality: int):
    complexity = calculate_complexity(impact_count, criticality)

    if complexity > 8:
        return "HIGH", 0.9, "BLOCK DEPLOYMENT"
    elif complexity > 4:
        return "MEDIUM", 0.6, "REVIEW REQUIRED"
    else:
        return "LOW", 0.8, "SAFE TO DEPLOY"

def generate_diff(prev, risk, prob, complexity):
    if not prev:
        return {
            "risk_change": "N/A",
            "prob_change": 0.0,
            "complexity_change": 0.0
        }

    prev_risk, prev_prob, prev_complex = prev

    return {
        "risk_change": f"{prev_risk} → {risk}",
        "prob_change": round(prob - float(prev_prob), 4),
        "complexity_change": round(
            float(complexity) - float(prev_complex), 4
        ),
    }

def get_timestamp():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")

# 🔥 load at startup
load_formula_from_db()