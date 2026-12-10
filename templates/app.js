// --- NAVIGASI & INISIALISASI ---
const daysIndo = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

document.addEventListener('DOMContentLoaded', () => {
    renderHeaderDate();
    renderMiniCalendar();
    loadAllData();
    loadQuiz();
});

function navigate(sectionId) {
    document.querySelectorAll('.page-section').forEach(sec => sec.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(btn => btn.classList.remove('active'));

    document.getElementById(`sec-${sectionId}`).classList.add('active');
    document.querySelector(`.nav-item[data-target="${sectionId}"]`).classList.add('active');

    // Tutup sidebar di mobile setelah memilih menu
    document.getElementById('sidebar').classList.remove('open');
}

function toggleSidebar() {
    document.getElementById('sidebar').classList.toggle('open');
}

function renderHeaderDate() {
    const now = new Date();
    const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    document.getElementById('today-date').textContent = now.toLocaleDateString('id-ID', options);
}

function renderMiniCalendar() {
    const strip = document.getElementById('calendar-strip');
    const today = new Date();
    const currentDay = today.getDay();
    const diffToMonday = currentDay === 0 ? -6 : 1 - currentDay;

    strip.innerHTML = '';
    for (let i = 0; i < 7; i++) {
        const d = new Date(today);
        d.setDate(today.getDate() + diffToMonday + i);
        const isToday = d.toDateString() === today.toDateString();
        strip.innerHTML += `
            <div class="cal-day ${isToday ? 'today' : ''}">
                <div style="font-size:0.75rem">${daysIndo[d.getDay()].slice(0, 3)}</div>
                <div style="font-size:1.1rem; font-weight:700">${d.getDate()}</div>
            </div>
        `;
    }
}

async function loadAllData() {
    await Promise.all([fetchTasks(), fetchSchedules(), fetchNotes()]);
}

// --- 1. TUGAS (TO-DO LIST) ---
async function fetchTasks() {
    const res = await fetch('/api/tasks');
    const tasks = await res.json();

    const activeCount = tasks.filter(t => !t.completed).length;
    document.getElementById('stat-tasks').textContent = activeCount;

    const fullList = document.getElementById('full-task-list');
    const dashList = document.getElementById('dash-task-list');
    fullList.innerHTML = '';
    dashList.innerHTML = '';

    if (tasks.length === 0) {
        fullList.innerHTML = '<p style="color:var(--text-muted)">Belum ada tugas. Tambahkan tugas pertamamu di atas!</p>';
        dashList.innerHTML = '<li style="color:var(--text-muted)">Tidak ada tugas tertunda.</li>';
        return;
    }

    tasks.forEach(task => {
        const li = document.createElement('li');
        li.className = 'task-item';
        li.innerHTML = `
            <div class="task-left">
                <input type="checkbox" ${task.completed ? 'checked' : ''} onchange="toggleTask(${task.id}, this.checked)">
                <div>
                    <strong class="${task.completed ? 'task-done' : ''}">${escapeHTML(task.title)}</strong>
                    <div><span class="pill">${escapeHTML(task.subject)}</span> <small>${task.due_date || ''}</small></div>
                </div>
            </div>
            <button class="btn-delete" onclick="deleteTask(${task.id})">Hapus</button>
        `;
        fullList.appendChild(li);
    });

    tasks.filter(t => !t.completed).slice(0, 4).forEach(t => {
        dashList.innerHTML += `<li class="task-item"><span>${escapeHTML(t.title)}</span><span class="pill">${escapeHTML(t.subject)}</span></li>`;
    });
}

async function addTask(e) {
    e.preventDefault();
    await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            title: document.getElementById('task-title').value,
            subject: document.getElementById('task-subject').value,
            due_date: document.getElementById('task-due').value
        })
    });
    e.target.reset();
    fetchTasks();
}

async function toggleTask(id, completed) {
    await fetch(`/api/tasks/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed })
    });
    fetchTasks();
}

async function deleteTask(id) {
    await fetch(`/api/tasks/${id}`, { method: 'DELETE' });
    fetchTasks();
}

// --- 2. JADWAL PELAJARAN ---
async function fetchSchedules() {
    const res = await fetch('/api/schedules');
    const schedules = await res.json();

    const todayName = daysIndo[new Date().getDay()];
    const todayClasses = schedules.filter(s => s.day === todayName);
    document.getElementById('stat-schedules').textContent = todayClasses.length;

    const dashSched = document.getElementById('dash-sched-list');
    dashSched.innerHTML = todayClasses.length
        ? todayClasses.map(s => `<li class="task-item"><strong>${escapeHTML(s.subject)}</strong><span>${escapeHTML(s.time_slot)}</span></li>`).join('')
        : `<li style="color:var(--text-muted)">Tidak ada jadwal tercatat untuk hari ${todayName}.</li>`;

    const grid = document.getElementById('schedule-grid');
    grid.innerHTML = '';
    const orderDays = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

    orderDays.forEach(day => {
        const items = schedules.filter(s => s.day === day);
        if (items.length > 0) {
            const card = document.createElement('div');
            card.className = 'card';
            card.innerHTML = `<h3>${day}</h3>` + items.map(item => `
                <div class="task-item">
                    <div>
                        <strong>${escapeHTML(item.subject)}</strong>
                        <div style="font-size:0.8rem; color:var(--text-muted)">${escapeHTML(item.time_slot)} ${item.room ? '• ' + escapeHTML(item.room) : ''}</div>
                    </div>
                    <button class="btn-delete" onclick="deleteSchedule(${item.id})">✕</button>
                </div>
            `).join('');
            grid.appendChild(card);
        }
    });
}

async function addSchedule(e) {
    e.preventDefault();
    await fetch('/api/schedules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            day: document.getElementById('sched-day').value,
            time_slot: document.getElementById('sched-time').value,
            subject: document.getElementById('sched-subject').value,
            room: document.getElementById('sched-room').value
        })
    });
    e.target.reset();
    fetchSchedules();
}

async function deleteSchedule(id) {
    await fetch(`/api/schedules/${id}`, { method: 'DELETE' });
    fetchSchedules();
}

// --- 3. CATATAN DIGITAL ---
async function fetchNotes() {
    const res = await fetch('/api/notes');
    const notes = await res.json();
    document.getElementById('stat-notes').textContent = notes.length;

    const grid = document.getElementById('notes-grid');
    grid.innerHTML = notes.length ? '' : '<p style="color:var(--text-muted)">Belum ada catatan materi.</p>';

    notes.forEach(note => {
        grid.innerHTML += `
            <div class="card note-card">
                <span class="pill">${escapeHTML(note.subject)}</span>
                <h3 style="margin-top:0.5rem">${escapeHTML(note.title)}</h3>
                <p>${escapeHTML(note.content)}</p>
                <div class="note-meta">
                    <span>${note.updated_at}</span>
                    <button class="btn-delete" onclick="deleteNote(${note.id})">Hapus</button>
                </div>
            </div>
        `;
    });
}

async function addNote(e) {
    e.preventDefault();
    await fetch('/api/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            title: document.getElementById('note-title').value,
            subject: document.getElementById('note-subject').value,
            content: document.getElementById('note-content').value
        })
    });
    e.target.reset();
    fetchNotes();
}

async function deleteNote(id) {
    await fetch(`/api/notes/${id}`, { method: 'DELETE' });
    fetchNotes();
}

// --- 4. KUIS INTERAKTIF ---
const quizBank = {
    matematika: [
        { q: "Jika 3x + 5 = 20, berapakah nilai x?", opts: ["3", "5", "15", "25"], ans: 1, exp: "3x = 20 - 5 → 3x = 15 → x = 5." },
        { q: "Luas segitiga dengan alas 12 cm dan tinggi 8 cm adalah...", opts: ["96 cm²", "48 cm²", "20 cm²", "40 cm²"], ans: 1, exp: "Luas = ½ × alas × tinggi = ½ × 12 × 8 = 48 cm²." }
    ],
    ipa: [
        { q: "Organel sel yang berfungsi sebagai tempat respirasi sel dan penghasil energi (ATP) adalah...", opts: ["Ribosom", "Mitokondria", "Lisosom", "Badan Golgi"], ans: 1, exp: "Mitokondria menghasilkan energi melalui respirasi seluler." },
        { q: "Satuan Internasional (SI) untuk gaya adalah...", opts: ["Joule", "Watt", "Newton", "Pascal"], ans: 2, exp: "Gaya diukur dalam satuan Newton (N)." }
    ],
    bahasa: [
        { q: "Penulisan kata baku yang tepat sesuai KBBI adalah...", opts: ["Aktifitas", "Aktivitas", "Analisa", "Apotik"], ans: 1, exp: "Bentuk baku yang benar adalah 'aktivitas', 'analisis', dan 'apotek'." },
        { q: "Majas yang membandingkan benda mati seolah-olah memiliki sifat manusia disebut...", opts: ["Hiperbola", "Personifikasi", "Metafora", "Litotes"], ans: 1, exp: "Personifikasi memberikan sifat insani pada benda mati." }
    ],
    inggris: [
        { q: "She ____ to the library every Saturday.", opts: ["go", "goes", "going", "gone"], ans: 1, exp: "Simple Present Tense dengan subjek tunggal 'She' menggunakan verb + s/es (goes)." },
        { q: "Sinonim dari kata 'Essential' adalah...", opts: ["Optional", "Crucial", "Minor", "Rare"], ans: 1, exp: "'Essential' dan 'Crucial' sama-sama berarti sangat penting." }
    ]
};

let currentQuizIndex = 0;
let quizScore = 0;

function loadQuiz() {
    currentQuizIndex = 0;
    quizScore = 0;
    renderQuestion();
}

function renderQuestion() {
    const cat = document.getElementById('quiz-category').value;
    const list = quizBank[cat];
    const container = document.getElementById('quiz-container');

    if (currentQuizIndex >= list.length) {
        container.innerHTML = `
            <h3>🎉 Kuis Selesai!</h3>
            <p style="margin:0.75rem 0">Skor kamu: <strong>${quizScore} dari ${list.length}</strong> soal benar.</p>
            <button class="btn-primary" onclick="loadQuiz()">Ulangi Kuis</button>
        `;
        return;
    }

    const item = list[currentQuizIndex];
    container.innerHTML = `
        <p style="color:var(--text-muted); font-size:0.85rem">Soal ${currentQuizIndex + 1} dari ${list.length}</p>
        <h3 style="margin:0.5rem 0 1rem">${item.q}</h3>
        <div id="quiz-options">
            ${item.opts.map((opt, idx) => `<button class="quiz-option" onclick="checkAnswer(${idx})">${opt}</button>`).join('')}
        </div>
        <div id="quiz-feedback" style="margin-top:1rem"></div>
    `;
}

function checkAnswer(selected) {
    const cat = document.getElementById('quiz-category').value;
    const item = quizBank[cat][currentQuizIndex];
    const fb = document.getElementById('quiz-feedback');
    document.querySelectorAll('.quiz-option').forEach(b => b.disabled = true);

    if (selected === item.ans) {
        quizScore++;
        fb.innerHTML = `<p style="color:#059669; font-weight:600">✓ Benar! ${item.exp}</p>`;
    } else {
        fb.innerHTML = `<p style="color:#DC2626; font-weight:600">✕ Kurang tepat. ${item.exp}</p>`;
    }
    fb.innerHTML += `<button class="btn-primary" style="margin-top:0.75rem" onclick="nextQuestion()">Soal Berikutnya →</button>`;
}

function nextQuestion() {
    currentQuizIndex++;
    renderQuestion();
}

// --- 5. STUDY TIMER (POMODORO) ---
let timerSeconds = 25 * 60;
let defaultSeconds = 25 * 60;
let timerInterval = null;

function setTimerMode(minutes, label, btn) {
    clearInterval(timerInterval);
    timerInterval = null;
    defaultSeconds = minutes * 60;
    timerSeconds = defaultSeconds;
    document.getElementById('pomo-status').textContent = `Mode: ${label}`;
    document.getElementById('btn-start-timer').textContent = 'Mulai';
    document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    updateTimerDisplay();
}

function toggleTimer() {
    const btn = document.getElementById('btn-start-timer');
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
        btn.textContent = 'Lanjutkan';
    } else {
        btn.textContent = 'Jeda';
        timerInterval = setInterval(() => {
            if (timerSeconds > 0) {
                timerSeconds--;
                updateTimerDisplay();
            } else {
                clearInterval(timerInterval);
                timerInterval = null;
                btn.textContent = 'Mulai';
                alert('Waktu selesai! Bagus sekali, waktunya istirahat sejenak atau lanjut sesi berikutnya.');
            }
        }, 1000);
    }
}

function resetTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
    timerSeconds = defaultSeconds;
    document.getElementById('btn-start-timer').textContent = 'Mulai';
    updateTimerDisplay();
}

function updateTimerDisplay() {
    const mins = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
    const secs = String(timerSeconds % 60).padStart(2, '0');
    document.getElementById('timer-display').textContent = `${mins}:${secs}`;
}

// --- 6. PROFIL & PENGATURAN ---
async function saveProfile(e) {
    e.preventDefault();
    const display_name = document.getElementById('set-name').value;
    const level = document.getElementById('set-level').value;
    const theme = document.getElementById('set-theme').value;

    const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ display_name, level, theme })
    });

    if (res.ok) {
        document.documentElement.setAttribute('data-theme', theme);
        document.getElementById('user-greeting-name').textContent = display_name;
        document.querySelector('.badge-level').textContent = level;
        const fb = document.getElementById('settings-feedback');
        fb.classList.remove('hidden');
        setTimeout(() => fb.classList.add('hidden'), 3000);
    }
}

// Sanitasi teks mencegah XSS
function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}
