// ─────────────────────────────────────────────────
// NAVIGATION
// ─────────────────────────────────────────────────
const contentDiv = document.getElementById('content');

function navigate(view) {
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById('btn-' + view).classList.add('active');
    contentDiv.classList.remove('fade-in');
    void contentDiv.offsetWidth;
    contentDiv.innerHTML = '';
    contentDiv.classList.add('fade-in');
    if (view === 'register')  renderRegister();
    if (view === 'dashboard') renderDashboard();
    if (view === 'doctor')    renderDoctor();
    // Close notification dropdown on nav
    document.getElementById('notif-dropdown').classList.remove('open');
}

// ─────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────
function riskBadge(level) {
    const map = { 'High Risk': 'risk-high', 'Medium Risk': 'risk-medium', 'Low Risk': 'risk-low' };
    const cls = map[level] || 'risk-pending';
    return '<span class="risk-badge ' + cls + '">' + (level || 'Pending') + '</span>';
}

function notifIcon(type) {
    if (type === 'medication')  return '💊';
    if (type === 'appointment') return '🏥';
    if (type === 'alert')       return '🚨';
    return '🔔';
}

function timeAgo(dateStr) {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    const now = new Date();
    const secs = Math.floor((now - d) / 1000);
    if (secs < 60)    return 'just now';
    if (secs < 3600)  return Math.floor(secs / 60) + 'm ago';
    if (secs < 86400) return Math.floor(secs / 3600) + 'h ago';
    return Math.floor(secs / 86400) + 'd ago';
}

// ─────────────────────────────────────────────────
// NOTIFICATIONS
// ─────────────────────────────────────────────────
async function loadNotifications() {
    try {
        const res = await fetch('/api/notifications');
        const notifs = await res.json();
        const unread = notifs.filter(n => !n.is_read);

        // Bell badge
        const badge = document.getElementById('notif-count');
        if (unread.length > 0) {
            badge.textContent = unread.length;
            badge.style.display = 'flex';
        } else {
            badge.style.display = 'none';
        }

        // Dropdown list
        const list = document.getElementById('notif-list');
        if (notifs.length === 0) {
            list.innerHTML = '<div class="notif-empty">No notifications yet.</div>';
            return;
        }
        list.innerHTML = notifs.map(n =>
            '<div class="notif-item ' + (n.is_read ? '' : 'unread') + '" onclick="markRead(' + n.id + ', this)">' +
                '<div class="notif-icon">' + notifIcon(n.notification_type) + '</div>' +
                '<div class="notif-content">' +
                    '<p>' + n.message + '</p>' +
                    '<div class="notif-time">' + (n.patient_name || '') + ' &middot; ' + timeAgo(n.created_at) + '</div>' +
                '</div>' +
            '</div>'
        ).join('');
    } catch (e) {
        console.error('Failed to load notifications', e);
    }
}

function toggleNotifDropdown() {
    const dropdown = document.getElementById('notif-dropdown');
    dropdown.classList.toggle('open');
    if (dropdown.classList.contains('open')) {
        loadNotifications();
    }
}

// Close dropdown if clicking outside
document.addEventListener('click', function(e) {
    const bell = document.getElementById('notif-bell');
    const dropdown = document.getElementById('notif-dropdown');
    if (!bell.contains(e.target) && !dropdown.contains(e.target)) {
        dropdown.classList.remove('open');
    }
});

async function markRead(id, el) {
    await fetch('/api/notifications/' + id + '/read', { method: 'PUT' });
    el.classList.remove('unread');
    loadNotifications();
}

async function markAllRead() {
    await fetch('/api/notifications/read-all', { method: 'PUT' });
    loadNotifications();
}

// Poll notifications every 15 seconds
loadNotifications();
setInterval(loadNotifications, 15000);


// ─────────────────────────────────────────────────
// REGISTER VIEW
// ─────────────────────────────────────────────────
function renderRegister() {
    contentDiv.innerHTML =
        '<div class="card">' +
            '<h2>Patient Registration</h2>' +
            '<p>Enter patient details. The AI will automatically assess the risk level after registration.</p>' +
            '<form id="register-form" onsubmit="submitRegistration(event)">' +
                '<div class="form-group">' +
                    '<label for="name">Full Name</label>' +
                    '<input type="text" id="name" placeholder="e.g. John Smith" required>' +
                '</div>' +
                '<div style="display:grid;grid-template-columns:1fr 1fr;gap:1rem">' +
                    '<div class="form-group">' +
                        '<label for="age">Age</label>' +
                        '<input type="number" id="age" placeholder="e.g. 35" min="1" max="120" required>' +
                    '</div>' +
                    '<div class="form-group">' +
                        '<label for="contact">Contact</label>' +
                        '<input type="text" id="contact" placeholder="e.g. +91-9876543210" required>' +
                    '</div>' +
                '</div>' +
                '<div class="form-group">' +
                    '<label for="symptoms">Symptoms</label>' +
                    '<textarea id="symptoms" rows="3" placeholder="Describe symptoms in detail..." required></textarea>' +
                '</div>' +
                '<div class="form-group">' +
                    '<label for="medical_history">Medical History</label>' +
                    '<textarea id="medical_history" rows="3" placeholder="Prior conditions, allergies, medications..." required></textarea>' +
                '</div>' +
                '<button type="submit" class="btn-primary" id="reg-btn">Register &amp; Assess with AI</button>' +
            '</form>' +
        '</div>';
}

async function submitRegistration(e) {
    e.preventDefault();
    const btn = document.getElementById('reg-btn');
    btn.textContent = 'AI is assessing...';
    btn.disabled = true;

    const data = {
        name:            document.getElementById('name').value,
        age:             parseInt(document.getElementById('age').value),
        contact:         document.getElementById('contact').value,
        symptoms:        document.getElementById('symptoms').value,
        medical_history: document.getElementById('medical_history').value
    };

    try {
        const res = await fetch('/api/patients', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });
        if (res.ok) {
            const patient = await res.json();
            loadNotifications();
            alert('Patient registered! AI Risk Level: ' + patient.risk_level);
            navigate('dashboard');
        } else {
            const err = await res.json();
            alert('Error: ' + (err.detail || 'Unknown error'));
        }
    } catch (err) {
        alert('Could not reach the server. Make sure the backend is running.');
    } finally {
        btn.textContent = 'Register & Assess with AI';
        btn.disabled = false;
    }
}


// ─────────────────────────────────────────────────
// PATIENT DASHBOARD VIEW
// ─────────────────────────────────────────────────
async function renderDashboard() {
    contentDiv.innerHTML =
        '<div class="card">' +
            '<h2>Patient Dashboard</h2>' +
            '<p>All registered patients with AI risk levels, assigned doctors, and prescribed medications.</p>' +
            '<div id="patient-list" class="patient-list"><p style="color:var(--text-muted)">Loading...</p></div>' +
        '</div>';
    await loadPatientList();
}

async function loadPatientList() {
    const listDiv = document.getElementById('patient-list');
    try {
        const res = await fetch('/api/patients');
        const patients = await res.json();
        if (patients.length === 0) {
            listDiv.innerHTML = '<p style="color:var(--text-muted)">No patients registered yet.</p>';
            return;
        }

        const cards = await Promise.all(patients.map(async function(p) {
            const medRes = await fetch('/api/patients/' + p.id + '/medications');
            const meds = await medRes.json();
            const medHTML = meds.length > 0
                ? meds.map(function(m) {
                    return '<div class="med-item"><strong>' + m.medicine_name + '</strong> &mdash; ' + m.dosage + ' &middot; ' + m.schedule + '</div>';
                  }).join('')
                : '<p style="font-size:0.8rem;color:var(--text-muted)">No medications prescribed yet.</p>';

            return '<div class="patient-card">' +
                '<h3>' + p.name + '</h3>' +
                '<p>Age: ' + p.age + ' &nbsp;|&nbsp; Contact: ' + p.contact + '</p>' +
                '<p>Symptoms: ' + p.symptoms + '</p>' +
                riskBadge(p.risk_level) +
                '<div class="section-divider"></div>' +
                '<p><strong style="color:var(--text-light)">Doctor:</strong> ' + (p.assigned_doctor || 'Unassigned') + '</p>' +
                '<div class="section-divider"></div>' +
                '<p style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.4rem;font-weight:600;letter-spacing:0.05em">MEDICATIONS</p>' +
                '<div class="med-list">' + medHTML + '</div>' +
            '</div>';
        }));
        listDiv.innerHTML = cards.join('');
    } catch (err) {
        listDiv.innerHTML = '<p style="color:var(--text-muted)">Error loading patients.</p>';
    }
}


// ─────────────────────────────────────────────────
// DOCTOR DASHBOARD VIEW
// ─────────────────────────────────────────────────
async function renderDoctor() {
    contentDiv.innerHTML =
        '<div class="card">' +
            '<h2>Doctor Dashboard</h2>' +
            '<p>Review AI triage results. Only <strong style="color:#f87171">High Risk</strong> patients can have a doctor assigned. Prescribe medications to generate patient notifications.</p>' +
            '<div id="doctor-list" class="patient-list"><p style="color:var(--text-muted)">Loading...</p></div>' +
        '</div>';
    await loadDoctorList();
}

async function loadDoctorList() {
    const listDiv = document.getElementById('doctor-list');
    try {
        const res = await fetch('/api/patients');
        const patients = await res.json();
        if (patients.length === 0) {
            listDiv.innerHTML = '<p style="color:var(--text-muted)">No patients in queue.</p>';
            return;
        }

        listDiv.innerHTML = patients.map(function(p) {
            const isHighRisk = p.risk_level === 'High Risk';

            // Doctor assignment section — only for High Risk
            const doctorSection = isHighRisk
                ? '<div class="form-group">' +
                      '<label>Assign Doctor</label>' +
                      '<div class="doc-form-row">' +
                          '<input type="text" id="doc-' + p.id + '" placeholder="Doctor name..." value="' + (p.assigned_doctor !== 'Unassigned' ? p.assigned_doctor : '') + '">' +
                          '<button class="btn-primary btn-sm" onclick="assignDoctor(' + p.id + ')">Assign</button>' +
                      '</div>' +
                  '</div>'
                : '<div class="info-banner">Doctor assignment is only available for <strong>High Risk</strong> patients. Current risk: ' + (p.risk_level || 'Pending') + '</div>';

            return '<div class="patient-card" id="pc-' + p.id + '">' +
                '<h3>' + p.name + ' <span style="font-size:0.8rem;color:var(--text-muted)">#' + p.id + '</span></h3>' +
                '<p>Age: ' + p.age + ' &nbsp;|&nbsp; Contact: ' + p.contact + '</p>' +
                '<p style="margin-bottom:0.25rem">Symptoms: ' + p.symptoms + '</p>' +
                '<p>History: ' + p.medical_history + '</p>' +
                riskBadge(p.risk_level) +

                '<div class="section-divider"></div>' +

                // Risk override
                '<div class="form-group">' +
                    '<label>Override AI Risk Level</label>' +
                    '<div style="display:flex;gap:0.5rem;align-items:center">' +
                        '<select id="risk-' + p.id + '">' +
                            '<option value="Low Risk"'    + (p.risk_level === 'Low Risk'    ? ' selected' : '') + '>Low Risk</option>' +
                            '<option value="Medium Risk"' + (p.risk_level === 'Medium Risk' ? ' selected' : '') + '>Medium Risk</option>' +
                            '<option value="High Risk"'   + (p.risk_level === 'High Risk'   ? ' selected' : '') + '>High Risk</option>' +
                        '</select>' +
                        '<button class="btn-primary btn-sm" onclick="updateRisk(' + p.id + ')">Save</button>' +
                    '</div>' +
                '</div>' +

                doctorSection +

                '<div class="section-divider"></div>' +

                // Medication prescription
                '<p style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.75rem;font-weight:600;letter-spacing:0.05em">PRESCRIBE MEDICATION</p>' +
                '<div class="med-form-grid">' +
                    '<div class="form-group" style="margin-bottom:0">' +
                        '<label>Medicine Name</label>' +
                        '<input type="text" id="med-name-' + p.id + '" placeholder="e.g. Paracetamol">' +
                    '</div>' +
                    '<div class="form-group" style="margin-bottom:0">' +
                        '<label>Dosage</label>' +
                        '<input type="text" id="med-dose-' + p.id + '" placeholder="e.g. 500mg">' +
                    '</div>' +
                '</div>' +
                '<div class="form-group">' +
                    '<label>Schedule</label>' +
                    '<input type="text" id="med-sched-' + p.id + '" placeholder="e.g. 8 AM, 2 PM, 8 PM">' +
                '</div>' +
                '<button class="btn-primary btn-sm" onclick="prescribeMed(' + p.id + ')">Add Medication &amp; Notify Patient</button>' +

                '<div id="meds-' + p.id + '" style="margin-top:1rem"></div>' +
            '</div>';
        }).join('');

        // Load existing meds for each patient
        patients.forEach(function(p) { loadMedsInDoctor(p.id); });
    } catch (err) {
        listDiv.innerHTML = '<p style="color:var(--text-muted)">Error loading patients.</p>';
    }
}

async function loadMedsInDoctor(patientId) {
    const div = document.getElementById('meds-' + patientId);
    if (!div) return;
    try {
        const res = await fetch('/api/patients/' + patientId + '/medications');
        const meds = await res.json();
        if (meds.length === 0) {
            div.innerHTML = '<p style="font-size:0.8rem;color:var(--text-muted)">No medications yet.</p>';
            return;
        }
        div.innerHTML =
            '<p style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.4rem;font-weight:600">CURRENT MEDICATIONS</p>' +
            meds.map(function(m) {
                return '<div class="med-item"><strong>' + m.medicine_name + '</strong> &mdash; ' + m.dosage + ' &middot; ' + m.schedule + '</div>';
            }).join('');
    } catch (e) { /* silent */ }
}

async function updateRisk(id) {
    const riskLevel = document.getElementById('risk-' + id).value;
    try {
        const res = await fetch('/api/patients/' + id, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ risk_level: riskLevel })
        });
        if (res.ok) {
            alert('Risk level updated to: ' + riskLevel + '. Reload the Doctor Dashboard to see updated assignment options.');
        } else {
            alert('Error updating risk level.');
        }
    } catch (e) { alert('Server error.'); }
}

async function assignDoctor(id) {
    const doctorName = document.getElementById('doc-' + id).value.trim();
    if (!doctorName) { alert('Please enter a doctor name.'); return; }
    try {
        const res = await fetch('/api/patients/' + id + '/doctor', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ doctor_name: doctorName })
        });
        if (res.ok) {
            loadNotifications();
            alert('Dr. ' + doctorName + ' assigned to patient #' + id + '. Patient notified about appointment.');
        } else {
            const err = await res.json();
            alert('Error: ' + (err.detail || 'Could not assign doctor.'));
        }
    } catch (e) { alert('Server error.'); }
}

async function prescribeMed(id) {
    const name  = document.getElementById('med-name-'  + id).value.trim();
    const dose  = document.getElementById('med-dose-'  + id).value.trim();
    const sched = document.getElementById('med-sched-' + id).value.trim();
    if (!name || !dose || !sched) { alert('Please fill in all medication fields.'); return; }

    try {
        const res = await fetch('/api/patients/' + id + '/medications', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ medicine_name: name, dosage: dose, schedule: sched })
        });
        if (res.ok) {
            document.getElementById('med-name-'  + id).value = '';
            document.getElementById('med-dose-'  + id).value = '';
            document.getElementById('med-sched-' + id).value = '';
            loadMedsInDoctor(id);
            loadNotifications();
            alert('Medication added! Patient has been notified to take ' + name + ' (' + dose + ') at ' + sched + '.');
        } else {
            alert('Error prescribing medication.');
        }
    } catch (e) { alert('Server error.'); }
}


// ─────────────────────────────────────────────────
// CHATBOT (floating, bottom-right)
// ─────────────────────────────────────────────────
var chatOpen = false;
var chatInitialized = false;

function toggleChatbot() {
    chatOpen = !chatOpen;
    const win = document.getElementById('chatbot-window');
    const fab = document.getElementById('chatbot-fab');
    if (chatOpen) {
        win.classList.add('open');
        fab.textContent = '✕';
        if (!chatInitialized) {
            appendBotMessage("Hello! I'm your AI Health Assistant powered by OpenAI. I can answer questions about symptoms, medications, and general health advice. How can I help?");
            chatInitialized = true;
        }
        document.getElementById('chat-input').focus();
    } else {
        win.classList.remove('open');
        fab.textContent = '💬';
    }
}

function appendUserMessage(text) {
    const div = document.createElement('div');
    div.className = 'chat-bubble user';
    div.textContent = text;
    document.getElementById('chat-messages').appendChild(div);
    scrollChat();
}

function appendBotMessage(text) {
    const div = document.createElement('div');
    div.className = 'chat-bubble bot';
    div.textContent = text;
    document.getElementById('chat-messages').appendChild(div);
    scrollChat();
    return div;
}

function scrollChat() {
    const msgs = document.getElementById('chat-messages');
    msgs.scrollTop = msgs.scrollHeight;
}

async function sendChat() {
    const input   = document.getElementById('chat-input');
    const sendBtn = document.getElementById('chat-send-btn');
    const message = input.value.trim();
    if (!message) return;

    input.value = '';
    sendBtn.disabled = true;
    appendUserMessage(message);

    const typingDiv = document.createElement('div');
    typingDiv.className = 'chat-bubble bot typing';
    typingDiv.textContent = 'AI is thinking...';
    document.getElementById('chat-messages').appendChild(typingDiv);
    scrollChat();

    try {
        const res = await fetch('/api/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: message })
        });
        const data = await res.json();
        typingDiv.remove();
        appendBotMessage(data.response || 'Sorry, I could not generate a response.');
    } catch (err) {
        typingDiv.remove();
        appendBotMessage('Error: Could not reach the AI service. Please check the server.');
    } finally {
        sendBtn.disabled = false;
        input.focus();
    }
}


// ─────────────────────────────────────────────────
// INIT
// ─────────────────────────────────────────────────
navigate('register');
