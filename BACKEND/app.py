import streamlit as st
import requests
import pandas as pd
import time
import json
import os

API = "http://127.0.0.1:8000"
SESSION_FILE = "session.json"

st.set_page_config(
    page_title="Healthcare Impact Platform",
    layout="wide"
)

# ================= UI STYLING ================= #

st.markdown("""
<style>
@import url('https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;600&display=swap');

html, body, [class*="css"] {
    font-family: 'Poppins', sans-serif;
}

.stApp {
    background: linear-gradient(
        135deg,
        #0f2027 0%,
        #203a43 30%,
        #2c5364 60%,
        #3a7bd5 100%
    );
}

.glass {
    background: rgba(255,255,255,0.05);
    padding: 30px;
    border-radius: 15px;
    backdrop-filter: blur(10px);
    box-shadow: 0 0 20px rgba(0,0,0,0.3);
}

.stButton>button {
    background: linear-gradient(90deg, #00c6ff, #0072ff);
    color: white;
    border-radius: 8px;
    height: 45px;
    font-weight: 600;
}

.stTextInput>div>div>input {
    background-color: rgba(255,255,255,0.1);
    color: white;
}

div[role="radiogroup"] > label {
    font-size: 18px !important;
    font-weight: 500;
}
</style>
""", unsafe_allow_html=True)

# ================= SESSION PERSIST ================= #

def save_session():
    with open(SESSION_FILE, "w") as f:
        json.dump({
            "authenticated": st.session_state.authenticated,
            "role": st.session_state.role
        }, f)

def load_session():
    if os.path.exists(SESSION_FILE):
        with open(SESSION_FILE, "r") as f:
            data = json.load(f)
            st.session_state.authenticated = data.get("authenticated", False)
            st.session_state.role = data.get("role")

# ================= AUTH ================= #

if "authenticated" not in st.session_state:
    st.session_state.authenticated = False
    st.session_state.role = None

load_session()

# ================= FIXED AUTH UI ================= #

if not st.session_state.authenticated:

    col1, col2, col3 = st.columns([1, 2, 1])

    with col2:

        # ✅ FIXED HEADER + INTERNAL SPACING
        st.markdown(
            "<div class='glass'><h2 style='margin-top:0;margin-bottom:25px;'>🔐 Healthcare Access Portal</h2>",
            unsafe_allow_html=True
        )

        choice = st.radio(
            "Select Option",
            ["Login", "Register"],
            key="auth_radio",
            label_visibility="collapsed"
        )

        if choice == "Login":
            st.markdown("### Login")

            username = st.text_input("Username")
            password = st.text_input("Password", type="password")

            if st.button("Login"):
                try:
                    res = requests.post(
                        f"{API}/login",
                        params={"username": username, "password": password}
                    )
                    data = res.json()

                    if "role" in data:
                        st.session_state.authenticated = True
                        st.session_state.role = data["role"]
                        save_session()
                        st.rerun()
                    else:
                        st.error("Invalid credentials")
                except:
                    st.error("Backend not running")

        else:
            st.markdown("### Register")

            username = st.text_input("New Username")
            password = st.text_input("New Password", type="password")
            role = st.selectbox("Role", ["admin", "patient"])

            if st.button("Register"):
                try:
                    res = requests.post(
                        f"{API}/register",
                        params={
                            "username": username,
                            "password": password,
                            "role": role
                        }
                    )

                    if res.json()["status"] == "success":
                        st.success("Registered successfully")
                    else:
                        st.error("User already exists")
                except:
                    st.error("Backend not running")

        # ✅ CLOSE BOTH DIVS
        st.markdown("</div></div>", unsafe_allow_html=True)

    st.stop()

# ============================================================
# 🔽 EVERYTHING BELOW IS UNCHANGED
# ============================================================

st.markdown("""
<h1 style='text-align:center;color:#4CAF50;font-size:40px'>
🏥 Healthcare Change Impact Intelligence Platform
</h1>
""", unsafe_allow_html=True)

st.sidebar.markdown(f"👤 Logged in as: **{st.session_state.role}**")

if st.sidebar.button("Logout"):
    st.session_state.authenticated = False
    st.session_state.role = None
    if os.path.exists(SESSION_FILE):
        os.remove(SESSION_FILE)
    st.rerun()

st.sidebar.title("Navigation")

page = st.sidebar.radio(
    "Go to",
    ["Dashboard", "Live Impact Analysis", "Modify System"]
)

refresh_rate = st.sidebar.slider(
    "Auto Refresh (seconds)",
    2, 15, 4
)

auto_refresh = st.sidebar.checkbox("Auto Refresh ON", True)

if page == "Dashboard":

    st.subheader("📡 Real-Time Risk Monitoring")

    try:
        r = requests.get(f"{API}/history")
        data = r.json()["history"]

        df = pd.DataFrame(
            data,
            columns=[
                "Module",
                "Impacted",
                "Risk",
                "Decision",
                "Probability",
                "Timestamp",
                "Complexity"
            ]
        )

        if not df.empty:
            df["Timestamp"] = pd.to_datetime(df["Timestamp"])
            df = df.sort_values("Timestamp", ascending=False)

            col1, col2, col3 = st.columns(3)

            col1.metric("Total Events", len(df))
            col2.metric("High Risk", (df["Risk"] == "HIGH").sum())
            col3.metric("Safe Deploy", (df["Decision"] == "SAFE TO DEPLOY").sum())

            st.subheader("Recent Events (Newest First)")
            st.dataframe(df.head(20), use_container_width=True)

            st.subheader("Risk Probability Trend")
            st.line_chart(df["Probability"])
        else:
            st.info("No events yet.")

    except Exception as e:
        st.error("Backend not reachable")
        st.write(e)

    if auto_refresh:
        time.sleep(refresh_rate)
        st.rerun()

elif page == "Live Impact Analysis":

    st.subheader("⚡ Instant Impact Analysis")

    module = st.text_input("Module Name")

    if st.button("Analyze Live Impact"):
        try:
            r = requests.get(f"{API}/impact/{module}")
            data = r.json()

            st.success("Analysis Complete")

            st.write("Impacted Modules:", data["impacted"])

            col1, col2, col3 = st.columns(3)
            col1.metric("Risk Level", data["risk"])
            col2.metric("Confidence", data["probability"])
            col3.metric("Complexity", data["complexity"])

            st.info(data["decision"])

            if "diff" in data:
                st.subheader("Change From Previous Event")
                diff = data["diff"]
                st.write("Risk Change:", diff.get("risk_change"))
                st.write("Probability Change:", diff.get("prob_change"))
                st.write("Complexity Change:", diff.get("complexity_change"))

        except Exception as e:
            st.error("Backend connection failed")
            st.write(e)

elif page == "Modify System":

    st.subheader("⚙️ Modify System While Running")

    tabs = st.tabs([
        "Add Module",
        "Delete Module",
        "Add Dependency",
        "Modify Logic"
    ])

    with tabs[0]:
        name = st.text_input("Module Name")
        crit = st.slider("Criticality", 1, 5, 2)

        if st.button("Add Module"):
            try:
                requests.post(
                    f"{API}/add_module",
                    params={"name": name, "criticality": crit}
                )
                st.success("Module Added")
            except:
                st.error("Failed to add module")

    try:
        mod_list = [
            m[0] for m in requests.get(f"{API}/modules").json()["modules"]
        ]
    except:
        mod_list = []

    with tabs[1]:
        if mod_list:
            m = st.selectbox("Module", mod_list)
            if st.button("Delete"):
                try:
                    requests.delete(f"{API}/delete_module/{m}")
                    st.success("Deleted")
                except:
                    st.error("Delete failed")
        else:
            st.info("No modules available")

    with tabs[2]:
        if mod_list:
            m1 = st.selectbox("Module", mod_list, key="dep_mod1")
            m2 = st.selectbox("Depends On", mod_list, key="dep_mod2")

            if st.button("Add Dependency"):
                try:
                    requests.post(
                        f"{API}/add_dependency",
                        params={"module": m1, "depends_on": m2}
                    )
                    st.success("Dependency Added")
                except:
                    st.error("Dependency failed")
        else:
            st.info("No modules available")

    with tabs[3]:

        st.subheader("🧪 Modify & Simulate Risk Policy")

        try:
            current_formula = requests.get(f"{API}/current_logic").json()["formula"]
        except:
            current_formula = "impact_count + criticality * 2"

        if not mod_list:
            st.warning("Add at least one module to simulate logic.")
        else:

            selected_module = st.selectbox(
                "Select Module to Simulate",
                mod_list
            )

            formula = st.text_area(
                "Edit Complexity Formula",
                value=current_formula,
                height=120
            )

            st.caption("Available variables: impact_count, criticality")

            if st.button("🔍 Preview Risk Impact"):

                response = requests.post(
                    f"{API}/simulate_logic_change",
                    params={
                        "module": selected_module,
                        "new_formula": formula
                    }
                )

                data = response.json()

                if "error" in data:
                    st.error(data["error"])
                else:
                    st.subheader("📊 Risk Model Comparison")

                    col1, col2 = st.columns(2)

                    with col1:
                        st.markdown("### Current Policy")
                        st.write("Complexity:", data["old"]["complexity"])
                        st.write("Risk:", data["old"]["risk"])
                        st.write("Decision:", data["old"]["decision"])

                    with col2:
                        st.markdown("### Proposed Policy")
                        st.write("Complexity:", data["new"]["complexity"])
                        st.write("Risk:", data["new"]["risk"])
                        st.write("Decision:", data["new"]["decision"])

                    delta = data["new"]["complexity"] - data["old"]["complexity"]

                    st.markdown("### 📈 Change Summary")
                    st.write("Complexity Change:", delta)

                    if data["old"]["risk"] != data["new"]["risk"]:
                        st.warning(
                            f"Risk Escalation: {data['old']['risk']} → {data['new']['risk']}"
                        )
                    else:
                        st.info("Risk level unchanged.")

            if st.button("✅ Apply Logic Change"):
                try:
                    res = requests.post(
                        f"{API}/update_logic",
                        params={"formula": formula}
                    )

                    if res.status_code == 200:
                        st.success("Logic Updated Live (No Restart Required)")
                    else:
                        st.error("Update failed")

                except Exception as e:
                    st.error("Backend error")
                    st.write(e)