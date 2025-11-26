// ===================================
// SOUND MANAGER
// ===================================
const SoundManager = {
    ctx: null,

    init() {
        window.addEventListener('click', () => {
            if (!this.ctx) {
                this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            }
        }, { once: true });
    },

    play(type) {
        if (!this.ctx) return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        const now = this.ctx.currentTime;

        switch (type) {
            case 'add':
                // Pleasant pop
                osc.type = 'sine';
                osc.frequency.setValueAtTime(440, now);
                osc.frequency.exponentialRampToValueAtTime(880, now + 0.1);
                gain.gain.setValueAtTime(0.1, now);
                gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
                osc.start(now);
                osc.stop(now + 0.1);
                break;

            case 'resolve':
                // Success chord
                this.playTone(523.25, 'sine', 0.2, 0); // C5
                this.playTone(659.25, 'sine', 0.2, 0.05); // E5
                this.playTone(783.99, 'sine', 0.3, 0.1); // G5
                break;

            case 'defer':
                // Slide down
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(440, now);
                osc.frequency.linearRampToValueAtTime(220, now + 0.2);
                gain.gain.setValueAtTime(0.1, now);
                gain.gain.linearRampToValueAtTime(0.01, now + 0.2);
                osc.start(now);
                osc.stop(now + 0.2);
                break;

            case 'delete':
                // Quick noise
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(100, now);
                osc.frequency.exponentialRampToValueAtTime(50, now + 0.1);
                gain.gain.setValueAtTime(0.05, now);
                gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
                osc.start(now);
                osc.stop(now + 0.1);
                break;

            case 'open':
                // Rising slide
                osc.type = 'sine';
                osc.frequency.setValueAtTime(220, now);
                osc.frequency.linearRampToValueAtTime(440, now + 0.2);
                gain.gain.setValueAtTime(0.1, now);
                gain.gain.linearRampToValueAtTime(0.01, now + 0.2);
                osc.start(now);
                osc.stop(now + 0.2);
                break;
        }
    },

    playTone(freq, type, duration, delay) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.ctx.destination);

        const now = this.ctx.currentTime + delay;

        osc.type = type;
        osc.frequency.value = freq;

        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        osc.start(now);
        osc.stop(now + duration);
    }
};

// ===================================
// STATE MANAGEMENT
// ===================================
let loops = [];
let settings = {
    dailyReviewTime: '09:00',
    notificationsEnabled: false
};

// ===================================
// UTILITY FUNCTIONS
// ===================================

// Generate unique ID
function generateId() {
    return `loop-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

// Format timestamp (HH:MM)
function formatTime(timestamp) {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function isToday(timestamp) {
    if (!timestamp) return false;
    const date = new Date(timestamp);
    const now = new Date();
    return date.getDate() === now.getDate() &&
        date.getMonth() === now.getMonth() &&
        date.getFullYear() === now.getFullYear();
}

// ===================================
// LOCAL STORAGE
// ===================================

function saveToLocalStorage() {
    try {
        localStorage.setItem('closeloops-data', JSON.stringify({ loops, settings }));
    } catch (error) {
        console.error('Failed to save to localStorage:', error);
    }
}

function loadFromLocalStorage() {
    try {
        const data = localStorage.getItem('closeloops-data');
        if (data) {
            const parsed = JSON.parse(data);
            loops = parsed.loops || [];
            settings = parsed.settings || settings;
            return true;
        }
    } catch (error) {
        console.error('Failed to load from localStorage:', error);
    }
    return false;
}

// ===================================
// LOOP CRUD OPERATIONS
// ===================================

function addLoop(text, tag = null) {
    const loop = {
        id: generateId(),
        text: text.trim(),
        state: 'open',
        tag: tag,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        resolvedAt: null,
        deferredAt: null
    };

    loops.unshift(loop);
    saveToLocalStorage();
    renderLoops();
    updateDashboard();
    updateCompactMode();
    SoundManager.play('add');

    return loop;
}

function updateLoopState(id, newState) {
    const loop = loops.find(l => l.id === id);
    if (loop) {
        loop.state = newState;
        loop.updatedAt = Date.now();

        if (newState === 'resolved') {
            loop.resolvedAt = Date.now();
            SoundManager.play('resolve');
        } else if (newState === 'deferred') {
            loop.deferredAt = Date.now();
            SoundManager.play('defer');
        } else if (newState === 'open') {
            // Reset resolved/deferred timestamps if moved back to open?
            // User request says "when its moved it has the Resovled time or deferred time"
            // So we keep the latest move time.
            SoundManager.play('open');
        }

        saveToLocalStorage();
        renderLoops();
        updateDashboard();
        updateCompactMode();
    }
}

function deleteLoop(id) {
    loops = loops.filter(l => l.id !== id);
    saveToLocalStorage();
    renderLoops();
    updateDashboard();
    updateCompactMode();
    SoundManager.play('delete');
}

function getLoopsByState(state) {
    return loops.filter(l => l.state === state);
}

// ===================================
// RENDERING
// ===================================

function createLoopCard(loop) {
    const card = document.createElement('div');
    card.className = 'loop-card';
    card.draggable = true;
    card.dataset.loopId = loop.id;

    // Drag Events
    card.addEventListener('dragstart', handleDragStart);
    card.addEventListener('dragend', handleDragEnd);

    const content = document.createElement('div');
    content.className = 'loop-content';

    const text = document.createElement('p');
    text.className = 'loop-text';
    text.textContent = loop.text;
    content.appendChild(text);

    const meta = document.createElement('div');
    meta.className = 'loop-meta';

    if (loop.tag) {
        const tag = document.createElement('span');
        tag.className = 'loop-tag';
        tag.textContent = loop.tag;
        content.appendChild(tag); // Tag before meta
    }

    // Timestamps
    const createdRow = document.createElement('div');
    createdRow.className = 'meta-row';
    createdRow.innerHTML = `<span class="meta-icon">🌱</span> Created ${formatTime(loop.createdAt)}`;
    meta.appendChild(createdRow);

    if (loop.state === 'resolved' && loop.resolvedAt) {
        const resolvedRow = document.createElement('div');
        resolvedRow.className = 'meta-row';
        resolvedRow.innerHTML = `<span class="meta-icon">✅</span> Resolved ${formatTime(loop.resolvedAt)}`;
        meta.appendChild(resolvedRow);
    } else if (loop.state === 'deferred' && loop.deferredAt) {
        const deferredRow = document.createElement('div');
        deferredRow.className = 'meta-row';
        deferredRow.innerHTML = `<span class="meta-icon">⏳</span> Deferred ${formatTime(loop.deferredAt)}`;
        meta.appendChild(deferredRow);
    }

    content.appendChild(meta);
    card.appendChild(content);

    // Actions (Hover)
    const actions = document.createElement('div');
    actions.className = 'loop-actions';

    if (loop.state !== 'resolved') {
        const resolveBtn = document.createElement('button');
        resolveBtn.className = 'loop-btn btn-resolve';
        resolveBtn.textContent = 'Resolve';
        resolveBtn.onclick = (e) => { e.stopPropagation(); updateLoopState(loop.id, 'resolved'); };
        actions.appendChild(resolveBtn);
    }

    if (loop.state !== 'deferred') {
        const deferBtn = document.createElement('button');
        deferBtn.className = 'loop-btn btn-defer';
        deferBtn.textContent = 'Defer';
        deferBtn.onclick = (e) => { e.stopPropagation(); updateLoopState(loop.id, 'deferred'); };
        actions.appendChild(deferBtn);
    }

    if (loop.state !== 'open') {
        const openBtn = document.createElement('button');
        openBtn.className = 'loop-btn btn-open';
        openBtn.textContent = 'Open';
        openBtn.onclick = (e) => { e.stopPropagation(); updateLoopState(loop.id, 'open'); };
        actions.appendChild(openBtn);
    }

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'loop-btn btn-delete';
    deleteBtn.textContent = '×';
    deleteBtn.onclick = (e) => { e.stopPropagation(); deleteLoop(loop.id); };
    actions.appendChild(deleteBtn);

    card.appendChild(actions);

    return card;
}

function renderLoops() {
    const openLoopsList = document.getElementById('openLoopsList');
    const resolvedLoopsList = document.getElementById('resolvedLoopsList');
    const deferredLoopsList = document.getElementById('deferredLoopsList');

    const openCount = document.getElementById('openCount');
    const resolvedCount = document.getElementById('resolvedCount');
    const deferredCount = document.getElementById('deferredCount');

    // Clear lists
    openLoopsList.innerHTML = '';
    resolvedLoopsList.innerHTML = '';
    deferredLoopsList.innerHTML = '';

    // Get loops by state
    const openLoops = getLoopsByState('open');
    const resolvedLoops = getLoopsByState('resolved');
    const deferredLoops = getLoopsByState('deferred');

    // Update counts
    openCount.textContent = openLoops.length;
    resolvedCount.textContent = resolvedLoops.length;
    deferredCount.textContent = deferredLoops.length;

    // Render loops
    openLoops.forEach(loop => openLoopsList.appendChild(createLoopCard(loop)));
    resolvedLoops.forEach(loop => resolvedLoopsList.appendChild(createLoopCard(loop)));
    deferredLoops.forEach(loop => deferredLoopsList.appendChild(createLoopCard(loop)));
}

function updateDashboard() {
    const createdToday = loops.filter(l => isToday(l.createdAt)).length;
    const openNow = loops.filter(l => l.state === 'open').length;
    const resolvedToday = loops.filter(l => l.state === 'resolved' && isToday(l.resolvedAt)).length;
    const deferredToday = loops.filter(l => l.state === 'deferred' && isToday(l.deferredAt)).length;

    document.getElementById('dashCreated').textContent = createdToday;
    document.getElementById('dashOpen').textContent = openNow;
    document.getElementById('dashResolved').textContent = resolvedToday;
    document.getElementById('dashDeferred').textContent = deferredToday;
}

function updateCompactMode() {
    const body = document.body;

    if (loops.length > 0) {
        body.classList.add('compact-mode');
    } else {
        body.classList.remove('compact-mode');
    }
}

// ===================================
// DRAG AND DROP
// ===================================

let draggedItem = null;

function handleDragStart(e) {
    draggedItem = this;
    this.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', this.dataset.loopId);
}

function handleDragEnd(e) {
    this.classList.remove('dragging');
    draggedItem = null;

    // Remove drag-over class from all columns
    document.querySelectorAll('.loops-column').forEach(col => {
        col.classList.remove('drag-over');
    });
}

function initDragAndDrop() {
    const columns = document.querySelectorAll('.loops-column');

    columns.forEach(column => {
        column.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            column.classList.add('drag-over');
        });

        column.addEventListener('dragleave', (e) => {
            column.classList.remove('drag-over');
        });

        column.addEventListener('drop', (e) => {
            e.preventDefault();
            column.classList.remove('drag-over');

            const loopId = e.dataTransfer.getData('text/plain');
            const targetState = column.dataset.status;

            if (loopId && targetState) {
                updateLoopState(loopId, targetState);
            }
        });
    });
}

// ===================================
// BRAIN DUMP INPUT
// ===================================

function initBrainDump() {
    const form = document.getElementById('brainDumpForm');
    const input = document.getElementById('brainDumpInput');

    form.addEventListener('submit', (e) => {
        e.preventDefault();

        const text = input.value.trim();
        if (text) {
            addLoop(text);
            input.value = '';
            input.focus();
        }
    });

    // Auto-focus on page load
    input.focus();
}

// ===================================
// DAILY REVIEW MODAL
// ===================================

function showDailyReview() {
    const modal = document.getElementById('reviewModal');
    const reviewLoopsList = document.getElementById('reviewLoopsList');
    const progressFill = document.getElementById('reviewProgressFill');
    const progressText = document.getElementById('reviewProgressText');

    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');

    // Get all open and deferred loops
    const reviewLoops = loops.filter(l => l.state === 'open' || l.state === 'deferred');

    if (reviewLoops.length === 0) {
        reviewLoopsList.innerHTML = `
            <div class="review-complete">
                <div class="review-complete-icon">🎉</div>
                <h3 class="review-complete-title">All caught up!</h3>
                <p class="review-complete-text">You have no open loops to review.</p>
            </div>
        `;
        progressFill.style.width = '100%';
        progressText.textContent = '0 / 0';
        return;
    }

    // Clear list
    reviewLoopsList.innerHTML = '';

    let reviewedCount = 0;

    function updateProgress() {
        const percentage = (reviewedCount / reviewLoops.length) * 100;
        progressFill.style.width = `${percentage}%`;
        progressText.textContent = `${reviewedCount} / ${reviewLoops.length}`;

        if (reviewedCount === reviewLoops.length) {
            setTimeout(() => {
                reviewLoopsList.innerHTML = `
                    <div class="review-complete">
                        <div class="review-complete-icon">✨</div>
                        <h3 class="review-complete-title">Review complete!</h3>
                        <p class="review-complete-text">Great job staying on top of your mental loops.</p>
                    </div>
                `;
                SoundManager.play('resolve'); // Celebration sound
            }, 300);
        }
    }

    // Render review loops
    reviewLoops.forEach((loop, index) => {
        const card = createLoopCard(loop);
        card.style.animationDelay = `${index * 0.05}s`;
        card.draggable = false; // Disable drag in review

        // Override actions for review
        const actions = card.querySelector('.loop-actions');
        actions.innerHTML = '';
        actions.style.opacity = '1'; // Always visible in review

        const resolveBtn = document.createElement('button');
        resolveBtn.className = 'loop-btn btn-resolve';
        resolveBtn.textContent = 'Resolve';
        resolveBtn.onclick = () => {
            updateLoopState(loop.id, 'resolved');
            card.style.opacity = '0';
            card.style.transform = 'scale(0.8)';
            setTimeout(() => card.remove(), 300);
            reviewedCount++;
            updateProgress();
        };
        actions.appendChild(resolveBtn);

        const deferBtn = document.createElement('button');
        deferBtn.className = 'loop-btn btn-defer';
        deferBtn.textContent = 'Defer';
        deferBtn.onclick = () => {
            updateLoopState(loop.id, 'deferred');
            card.style.opacity = '0';
            card.style.transform = 'scale(0.8)';
            setTimeout(() => card.remove(), 300);
            reviewedCount++;
            updateProgress();
        };
        actions.appendChild(deferBtn);

        const keepBtn = document.createElement('button');
        keepBtn.className = 'loop-btn btn-open';
        keepBtn.textContent = 'Keep Open';
        keepBtn.onclick = () => {
            card.style.opacity = '0';
            card.style.transform = 'scale(0.8)';
            setTimeout(() => card.remove(), 300);
            reviewedCount++;
            updateProgress();
        };
        actions.appendChild(keepBtn);

        reviewLoopsList.appendChild(card);
    });

    updateProgress();
}

function closeDailyReview() {
    const modal = document.getElementById('reviewModal');
    modal.classList.remove('active');
    modal.setAttribute('aria-hidden', 'true');
}

// ===================================
// SETTINGS MODAL
// ===================================

function showSettings() {
    const modal = document.getElementById('settingsModal');
    const dailyReviewTime = document.getElementById('dailyReviewTime');
    const notificationsEnabled = document.getElementById('notificationsEnabled');

    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');

    // Populate current settings
    dailyReviewTime.value = settings.dailyReviewTime;
    notificationsEnabled.checked = settings.notificationsEnabled;
}

function closeSettings() {
    const modal = document.getElementById('settingsModal');
    modal.classList.remove('active');
    modal.setAttribute('aria-hidden', 'true');
}

function saveSettings() {
    const dailyReviewTime = document.getElementById('dailyReviewTime');
    const notificationsEnabled = document.getElementById('notificationsEnabled');

    settings.dailyReviewTime = dailyReviewTime.value;
    settings.notificationsEnabled = notificationsEnabled.checked;

    saveToLocalStorage();

    if (settings.notificationsEnabled) {
        requestNotificationPermission();
    }

    scheduleReminder();
    closeSettings();
}

// ===================================
// NOTIFICATIONS & REMINDERS
// ===================================

function requestNotificationPermission() {
    if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
    }
}

function scheduleReminder() {
    // Clear existing reminder
    if (window.reminderTimeout) {
        clearTimeout(window.reminderTimeout);
    }

    if (!settings.notificationsEnabled) {
        return;
    }

    const now = new Date();
    const [hours, minutes] = settings.dailyReviewTime.split(':');
    const reminderTime = new Date();
    reminderTime.setHours(parseInt(hours), parseInt(minutes), 0, 0);

    // If time has passed today, schedule for tomorrow
    if (reminderTime <= now) {
        reminderTime.setDate(reminderTime.getDate() + 1);
    }

    const timeUntilReminder = reminderTime - now;

    window.reminderTimeout = setTimeout(() => {
        showNotification();
        // Reschedule for next day
        scheduleReminder();
    }, timeUntilReminder);
}

function showNotification() {
    if ('Notification' in window && Notification.permission === 'granted') {
        const openLoops = getLoopsByState('open');
        const deferredLoops = getLoopsByState('deferred');
        const totalLoops = openLoops.length + deferredLoops.length;

        if (totalLoops > 0) {
            new Notification('CloseLoops Daily Review', {
                body: `You have ${totalLoops} loop${totalLoops > 1 ? 's' : ''} to review. Take a moment to clear your mind.`,
                icon: '/favicon.ico',
                tag: 'daily-review'
            });
        }
    }
}

// ===================================
// EVENT LISTENERS
// ===================================

function initEventListeners() {
    // Review button
    document.getElementById('reviewBtn').addEventListener('click', showDailyReview);

    // Settings button
    document.getElementById('settingsBtn').addEventListener('click', showSettings);

    // Review modal close
    document.getElementById('reviewModalClose').addEventListener('click', closeDailyReview);
    document.getElementById('reviewModalOverlay').addEventListener('click', closeDailyReview);

    // Settings modal close
    document.getElementById('settingsModalClose').addEventListener('click', closeSettings);
    document.getElementById('settingsModalOverlay').addEventListener('click', closeSettings);

    // Save settings
    document.getElementById('saveSettings').addEventListener('click', saveSettings);

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        // ESC to close modals
        if (e.key === 'Escape') {
            closeDailyReview();
            closeSettings();
        }

        // Cmd/Ctrl + K to focus brain dump
        if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
            e.preventDefault();
            document.getElementById('brainDumpInput').focus();
        }

        // Cmd/Ctrl + R to open daily review
        if ((e.metaKey || e.ctrlKey) && e.key === 'r') {
            e.preventDefault();
            showDailyReview();
        }
    });
}

// ===================================
// INITIALIZATION
// ===================================

function init() {
    // Load data from localStorage
    loadFromLocalStorage();

    // Initialize components
    initBrainDump();
    initEventListeners();
    initDragAndDrop();
    SoundManager.init(); // Initialize audio context on first click

    // Render initial state
    renderLoops();
    updateDashboard();
    updateCompactMode();

    // Schedule reminder
    scheduleReminder();

    console.log('CloseLoops initialized ✨');
}

// Start the app when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
