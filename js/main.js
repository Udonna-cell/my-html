const btn = document.getElementById('btn');
const resetBtn = document.getElementById('reset-btn');
const fabBtn = document.getElementById('fab-btn');
const out = document.getElementById('out');
const countEl = document.getElementById('count');
const timestampEl = document.getElementById('timestamp');

let count = 0;

function updateDisplay() {
  countEl.textContent = count;
  countEl.style.transform = 'scale(1.15)';
  setTimeout(() => {
    countEl.style.transform = 'scale(1)';
  }, 150);
}

btn.addEventListener('click', () => {
  count++;
  updateDisplay();
  out.textContent = `Action successful! Counter incremented to ${count}.`;
});

resetBtn.addEventListener('click', () => {
  count = 0;
  updateDisplay();
  out.textContent = 'Counter reset to 0.';
});

if (fabBtn) {
  fabBtn.addEventListener('click', () => {
    count += 5;
    updateDisplay();
    out.textContent = `Quick Action (FAB) triggered! Added +5 (Total: ${count}).`;
  });
}

// Set initial timestamp
const now = new Date();
timestampEl.textContent = `Initialized at ${now.toLocaleTimeString()}`;
