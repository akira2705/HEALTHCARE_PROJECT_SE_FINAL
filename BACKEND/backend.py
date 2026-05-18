from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import sqlite3
import threading
import time
import random
import hashlib
import re

from logic import (
    calculate_complexity,
    predict_risk,
    generate_diff,
    get_timestamp,
    update_complexity_formula,
    get_current_formula
)

app = FastAPI()

# ---------------- CORS ---------------- #

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------- DATABASE ---------------- #

conn = sqlite3.connect("healthcare.db", check_same_thread=False)
cursor = conn.cursor()
db_lock = threading.Lock()

cursor.execute("""
CREATE TABLE IF NOT EXISTS modules (
    name TEXT PRIMARY KEY,
    criticality INTEGER
)
""")

cursor.execute("""
CREATE TABLE IF NOT EXISTS dependencies (
    module TEXT,
    depends_on TEXT
)
""")

cursor.execute("""
CREATE TABLE IF NOT EXISTS history (
    module TEXT,
    impacted TEXT,
    risk TEXT,
    decision TEXT,
    probability REAL,
    timestamp TEXT,
    complexity REAL
)
""")

cursor.execute("""
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT,
    role TEXT
)
""")

conn.commit()


def seed_startup_data():
    with db_lock:
        cursor.execute(
            """
            INSERT INTO users (username, password, role)
            VALUES (?, ?, ?)
            ON CONFLICT(username) DO UPDATE SET
                password=excluded.password,
                role=excluded.role
            """,
            ("admin", hash_password("admin"), "admin")
        )

        existing_modules = cursor.execute(
            "SELECT COUNT(*) FROM modules"
        ).fetchone()[0]

        if existing_modules == 0:
            cursor.executemany(
                "INSERT OR REPLACE INTO modules VALUES (?, ?)",
                [
                    ("EMR", 5),
                    ("Billing", 3),
                    ("PatientPortal", 4),
                    ("Pharmacy", 4),
                    ("LabSystem", 5),
                    ("Claims", 3),
                ]
            )
            cursor.executemany(
                "INSERT INTO dependencies VALUES (?, ?)",
                [
                    ("Billing", "EMR"),
                    ("PatientPortal", "EMR"),
                    ("Pharmacy", "EMR"),
                    ("LabSystem", "EMR"),
                    ("Claims", "Billing"),
                    ("PatientPortal", "LabSystem"),
                ]
            )

        conn.commit()

# ---------------- AUTH ---------------- #

def hash_password(password):
    return hashlib.sha256(password.encode()).hexdigest()


seed_startup_data()


@app.post("/register")
def register(username: str, password: str, role: str):
    try:
        with db_lock:
            cursor.execute(
                "INSERT INTO users (username, password, role) VALUES (?, ?, ?)",
                (username, hash_password(password), role)
            )
            conn.commit()
        return {"status": "success"}
    except:
        return {"status": "exists"}


@app.post("/login")
def login(username: str, password: str):
    with db_lock:
        row = cursor.execute(
            "SELECT role FROM users WHERE username=? AND password=?",
            (username, hash_password(password))
        ).fetchone()

    return {"role": row[0]} if row else {"error": "invalid"}


# ---------------- DEPENDENCY ENGINE ---------------- #

def get_all_impacts(module):
    visited = set()
    stack = [module]

    with db_lock:
        while stack:
            m = stack.pop()

            rows = cursor.execute(
                "SELECT module FROM dependencies WHERE depends_on=?",
                (m.strip(),)
            ).fetchall()

            for r in rows:
                dep = r[0]

                if dep not in visited:
                    visited.add(dep)
                    stack.append(dep)

    return list(visited)


def get_criticality(module):
    with db_lock:
        row = cursor.execute(
            "SELECT criticality FROM modules WHERE name=?",
            (module.strip(),)
        ).fetchone()

    return row[0] if row else 1


# ---------------- IMPACT ENGINE ---------------- #

def run_impact_analysis(module, impact_count=None, criticality=None):

    module = module.strip()

    impacted = get_all_impacts(module)

    if impact_count is None:
        impact_count = len(impacted)

    if criticality is None:
        criticality = get_criticality(module)

    complexity = calculate_complexity(
        impact_count,
        criticality
    )

    risk, prob, decision = predict_risk(
        impact_count,
        criticality
    )

    timestamp = get_timestamp()

    with db_lock:
        prev = cursor.execute(
            """
            SELECT risk, probability, complexity
            FROM history
            WHERE module=?
            ORDER BY rowid DESC
            LIMIT 1
            """,
            (module,)
        ).fetchone()

    diff = generate_diff(
        prev,
        risk,
        prob,
        complexity
    )

    with db_lock:
        cursor.execute(
            "INSERT INTO history VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                module,
                ",".join(impacted),
                risk,
                decision,
                prob,
                timestamp,
                complexity,
            ),
        )

        conn.commit()

    return impacted, risk, prob, decision, complexity, diff


# ---------------- REAL-TIME SIMULATION ---------------- #

def simulate_events():

    while True:

        with db_lock:
            modules = [
                m[0]
                for m in cursor.execute(
                    "SELECT name FROM modules"
                )
            ]

        if modules:

            module = random.choice(modules)

            impacted = get_all_impacts(module)

            base_impact = len(impacted)

            # CONTROLLED RANDOMIZATION
            impact_count = base_impact + random.randint(0, 2)

            base_crit = get_criticality(module)

            criticality = max(
                1,
                min(
                    5,
                    base_crit + random.choice([-1, 0, 1])
                )
            )

            run_impact_analysis(
                module,
                impact_count,
                criticality
            )

        time.sleep(3)


threading.Thread(
    target=simulate_events,
    daemon=True
).start()


# ---------------- API ROUTES ---------------- #

@app.post("/add_module")
def add_module(name: str, criticality: int):

    with db_lock:
        cursor.execute(
            "INSERT OR REPLACE INTO modules VALUES (?, ?)",
            (name.strip(), criticality)
        )

        conn.commit()

    return {"status": "Module added"}


@app.post("/add_dependency")
def add_dependency(module: str, depends_on: str):

    with db_lock:
        cursor.execute(
            "INSERT INTO dependencies VALUES (?, ?)",
            (module.strip(), depends_on.strip())
        )

        conn.commit()

    return {"status": "Dependency added"}


@app.delete("/delete_module/{name}")
def delete_module(name: str):

    module_name = name.strip()

    with db_lock:
        cursor.execute(
            "DELETE FROM dependencies WHERE module=? OR depends_on=?",
            (module_name, module_name)
        )

        cursor.execute(
            "DELETE FROM modules WHERE name=?",
            (module_name,)
        )

        conn.commit()

    return {"status": "Module deleted"}


@app.delete("/delete_dependency")
def delete_dependency(module: str, depends_on: str):

    with db_lock:
        cursor.execute(
            "DELETE FROM dependencies WHERE module=? AND depends_on=?",
            (module.strip(), depends_on.strip())
        )

        conn.commit()

    return {"status": "Dependency deleted"}


@app.get("/impact/{module}")
def impact_api(module: str):

    impacted, risk, prob, decision, complexity, diff = run_impact_analysis(module)

    return {
        "impacted": impacted,
        "risk": risk,
        "probability": prob,
        "decision": decision,
        "complexity": complexity,
        "diff": diff
    }


@app.get("/history")
def get_history():

    with db_lock:
        rows = cursor.execute(
            "SELECT * FROM history"
        ).fetchall()

    return {"history": rows}


@app.get("/modules")
def get_modules():

    with db_lock:
        rows = cursor.execute(
            "SELECT * FROM modules"
        ).fetchall()

    return {"modules": rows}


@app.get("/dependencies")
def get_dependencies():

    with db_lock:
        rows = cursor.execute(
            "SELECT * FROM dependencies"
        ).fetchall()

    return {"dependencies": rows}


@app.post("/update_logic")
def update_logic_endpoint(formula: str):

    success = update_complexity_formula(formula)

    if success:
        return {
            "status": "Logic updated",
            "formula": get_current_formula()
        }

    else:
        return {
            "status": "Invalid formula"
        }


@app.get("/current_logic")
def current_logic():
    return {"formula": get_current_formula()}


@app.post("/analyze_code")
def analyze_code(module: str, code: str):
    """
    Scan pasted source code for references to registered modules.
    Auto-creates dependencies: `module` depends_on each detected module.
    Returns detected references, newly created deps, and impact analysis.
    """
    module = module.strip()

    with db_lock:
        all_modules = [
            row[0] for row in cursor.execute("SELECT name FROM modules").fetchall()
        ]

    detected = []
    for m in all_modules:
        if m == module:
            continue
        # match module name as a word boundary so "EMR" doesn't hit "EMRS"
        if re.search(rf"\b{re.escape(m)}\b", code, re.IGNORECASE):
            detected.append(m)

    newly_created = []
    with db_lock:
        for dep in detected:
            exists = cursor.execute(
                "SELECT 1 FROM dependencies WHERE module=? AND depends_on=?",
                (module, dep)
            ).fetchone()
            if not exists:
                cursor.execute(
                    "INSERT INTO dependencies VALUES (?, ?)",
                    (module, dep)
                )
                newly_created.append(dep)
        conn.commit()

    # run impact analysis so dashboard picks up the new deps immediately
    if cursor.execute("SELECT 1 FROM modules WHERE name=?", (module,)).fetchone():
        impacted, risk, prob, decision, complexity, diff = run_impact_analysis(module)
    else:
        impacted, risk, prob, decision, complexity, diff = [], "LOW", 0.0, "N/A", 0.0, {}

    return {
        "module": module,
        "detected_references": detected,
        "newly_created_dependencies": newly_created,
        "already_existed": [d for d in detected if d not in newly_created],
        "impact": {
            "impacted": impacted,
            "risk": risk,
            "probability": prob,
            "decision": decision,
            "complexity": complexity,
        }
    }


@app.post("/simulate_logic_change")
def simulate_logic_change(module: str, new_formula: str):

    module = module.strip()
    impacted = get_all_impacts(module)
    impact_count = len(impacted)
    criticality = get_criticality(module)

    old_complexity = calculate_complexity(impact_count, criticality)
    old_risk, old_prob, old_decision = predict_risk(impact_count, criticality)

    current_formula = get_current_formula()

    if not update_complexity_formula(new_formula):
        return {"error": "Invalid formula"}

    new_complexity = calculate_complexity(impact_count, criticality)
    new_risk, new_prob, new_decision = predict_risk(impact_count, criticality)

    update_complexity_formula(current_formula)

    return {
        "old": {
            "complexity": old_complexity,
            "risk": old_risk,
            "probability": old_prob,
            "decision": old_decision
        },
        "new": {
            "complexity": new_complexity,
            "risk": new_risk,
            "probability": new_prob,
            "decision": new_decision
        }
    }
