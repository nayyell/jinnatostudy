import os
from datetime import datetime
from functools import wraps
from flask import Flask, render_template, request, redirect, url_for, session, jsonify
from werkzeug.security import generate_password_hash, check_password_hash
from database import get_db, init_db

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "studyspace-secret-key-2026")

# Inisialisasi database saat server berjalan
init_db()

def login_required(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if "user_id" not in session:
            if request.path.startswith("/api/"):
                return jsonify({"error": "Unauthorized"}), 401
            return redirect(url_for("auth_page"))
        return f(*args, **kwargs)
    return decorated

# --- HALAMAN UTAMA & AUTENTIKASI ---

@app.route("/")
def index():
    if "user_id" not in session:
        return redirect(url_for("auth_page"))
    db = get_db()
    user = db.execute("SELECT id, username, display_name, level, theme FROM users WHERE id = ?", (session["user_id"],)).fetchone()
    db.close()
    if not user:
        session.clear()
        return redirect(url_for("auth_page"))
    return render_template("index.html", user=dict(user))

@app.route("/auth")
def auth_page():
    if "user_id" in session:
        return redirect(url_for("index"))
    return render_template("auth.html")

@app.route("/api/register", methods=["POST"])
def register():
    data = request.get_json()
    username = data.get("username", "").strip().lower()
    display_name = data.get("display_name", "").strip()
    level = data.get("level", "SMA").strip()
    password = data.get("password", "")

    if not username or not display_name or len(password) < 6:
        return jsonify({"error": "Username, nama panggilan wajib diisi, dan password minimal 6 karakter."}), 400

    db = get_db()
    existing = db.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()
    if existing:
        db.close()
        return jsonify({"error": "Username sudah digunakan. Pilih username lain."}), 409

    pw_hash = generate_password_hash(password)
    cursor = db.execute(
        "INSERT INTO users (username, display_name, level, password_hash) VALUES (?, ?, ?, ?)",
        (username, display_name, level, pw_hash)
    )
    db.commit()
    user_id = cursor.lastrowid
    db.close()

    session["user_id"] = user_id
    return jsonify({"message": "Akun berhasil dibuat!"})

@app.route("/api/login", methods=["POST"])
def login():
    data = request.get_json()
    username = data.get("username", "").strip().lower()
    password = data.get("password", "")

    db = get_db()
    user = db.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
    db.close()

    if not user or not check_password_hash(user["password_hash"], password):
        return jsonify({"error": "Username atau password salah."}), 401

    session["user_id"] = user["id"]
    return jsonify({"message": "Login berhasil!"})

@app.route("/logout")
def logout():
    session.clear()
    return redirect(url_for("auth_page"))

# --- API PROFIL & PENGATURAN ---

@app.route("/api/profile", methods=["PUT"])
@login_required
def update_profile():
    data = request.get_json()
    display_name = data.get("display_name", "").strip()
    level = data.get("level", "SMA")
    theme = data.get("theme", "lavender")

    if not display_name:
        return jsonify({"error": "Nama panggilan tidak boleh kosong."}), 400

    db = get_db()
    db.execute(
        "UPDATE users SET display_name = ?, level = ?, theme = ? WHERE id = ?",
        (display_name, level, theme, session["user_id"])
    )
    db.commit()
    db.close()
    return jsonify({"message": "Profil diperbarui."})

# --- API TUGAS (TO-DO LIST) ---

@app.route("/api/tasks", methods=["GET", "POST"])
@login_required
def handle_tasks():
    db = get_db()
    uid = session["user_id"]
    if request.method == "POST":
        data = request.get_json()
        title = data.get("title", "").strip()
        subject = data.get("subject", "Umum").strip()
        due_date = data.get("due_date", "")
        if not title:
            db.close()
            return jsonify({"error": "Judul tugas wajib diisi."}), 400
        db.execute(
            "INSERT INTO tasks (user_id, title, subject, due_date) VALUES (?, ?, ?, ?)",
            (uid, title, subject, due_date)
        )
        db.commit()
        db.close()
        return jsonify({"message": "Tugas ditambahkan."})

    tasks = db.execute("SELECT * FROM tasks WHERE user_id = ? ORDER BY completed ASC, id DESC", (uid,)).fetchall()
    db.close()
    return jsonify([dict(t) for t in tasks])

@app.route("/api/tasks/<int:task_id>", methods=["PATCH", "DELETE"])
@login_required
def modify_task(task_id):
    db = get_db()
    uid = session["user_id"]
    if request.method == "PATCH":
        data = request.get_json()
        completed = 1 if data.get("completed") else 0
        db.execute("UPDATE tasks SET completed = ? WHERE id = ? AND user_id = ?", (completed, task_id, uid))
    else:
        db.execute("DELETE FROM tasks WHERE id = ? AND user_id = ?", (task_id, uid))
    db.commit()
    db.close()
    return jsonify({"message": "Berhasil diperbarui."})

# --- API JADWAL PELAJARAN ---

@app.route("/api/schedules", methods=["GET", "POST"])
@login_required
def handle_schedules():
    db = get_db()
    uid = session["user_id"]
    if request.method == "POST":
        data = request.get_json()
        day = data.get("day", "Senin")
        time_slot = data.get("time_slot", "").strip()
        subject = data.get("subject", "").strip()
        room = data.get("room", "").strip()
        if not time_slot or not subject:
            db.close()
            return jsonify({"error": "Jam dan mata pelajaran wajib diisi."}), 400
        db.execute(
            "INSERT INTO schedules (user_id, day, time_slot, subject, room) VALUES (?, ?, ?, ?, ?)",
            (uid, day, time_slot, subject, room)
        )
        db.commit()
        db.close()
        return jsonify({"message": "Jadwal ditambahkan."})

    schedules = db.execute("SELECT * FROM schedules WHERE user_id = ? ORDER BY time_slot ASC", (uid,)).fetchall()
    db.close()
    return jsonify([dict(s) for s in schedules])

@app.route("/api/schedules/<int:sched_id>", methods=["DELETE"])
@login_required
def delete_schedule(sched_id):
    db = get_db()
    db.execute("DELETE FROM schedules WHERE id = ? AND user_id = ?", (sched_id, session["user_id"]))
    db.commit()
    db.close()
    return jsonify({"message": "Jadwal dihapus."})

# --- API CATATAN DIGITAL ---

@app.route("/api/notes", methods=["GET", "POST"])
@login_required
def handle_notes():
    db = get_db()
    uid = session["user_id"]
    if request.method == "POST":
        data = request.get_json()
        title = data.get("title", "").strip()
        subject = data.get("subject", "Umum").strip()
        content = data.get("content", "").strip()
        if not title or not content:
            db.close()
            return jsonify({"error": "Judul dan isi catatan wajib diisi."}), 400
        now = datetime.now().strftime("%d %b %Y, %H:%M")
        db.execute(
            "INSERT INTO notes (user_id, title, subject, content, updated_at) VALUES (?, ?, ?, ?, ?)",
            (uid, title, subject, content, now)
        )
        db.commit()
        db.close()
        return jsonify({"message": "Catatan disimpan."})

    notes = db.execute("SELECT * FROM notes WHERE user_id = ? ORDER BY id DESC", (uid,)).fetchall()
    db.close()
    return jsonify([dict(n) for n in notes])

@app.route("/api/notes/<int:note_id>", methods=["DELETE"])
@login_required
def delete_note(note_id):
    db = get_db()
    db.execute("DELETE FROM notes WHERE id = ? AND user_id = ?", (note_id, session["user_id"]))
    db.commit()
    db.close()
    return jsonify({"message": "Catatan dihapus."})

if __name__ == "__main__":
    app.run(debug=True)
