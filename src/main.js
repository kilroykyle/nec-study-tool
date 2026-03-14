import './style.css';
import { questions, categories } from './questions.js';

// ===== State =====
const STORAGE_KEY = 'nec_study_data';

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* ignore */ }
  return {
    answered: {},     // { questionId: { correct: bool, count: number, lastAnswer: index } }
    categoryStats: {}, // { category: { correct: 0, total: 0 } }
    streak: 0,
    bestStreak: 0,
    totalAnswered: 0,
    totalCorrect: 0,
    missedIds: []      // question IDs currently missed
  };
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

let state = loadState();

// ===== Quiz State =====
let quizQuestions = [];
let quizIndex = 0;
let quizCorrect = 0;
let quizAnswered = false;
let selectedCategories = new Set(Object.keys(categories));

// ===== DOM Refs =====
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

// ===== Navigation =====
function showView(viewName) {
  $$('.view').forEach(v => v.classList.remove('active'));
  $$('.nav-btn').forEach(b => b.classList.remove('active'));
  $(`#view-${viewName}`).classList.add('active');
  $(`#nav-${viewName}`).classList.add('active');

  if (viewName === 'dashboard') renderDashboard();
  if (viewName === 'review') renderReview();
}

$$('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => showView(btn.dataset.view));
});

// ===== Dashboard =====
function renderDashboard() {
  // Stats
  $('#stat-total').textContent = state.totalAnswered;
  const pct = state.totalAnswered > 0
    ? Math.round((state.totalCorrect / state.totalAnswered) * 100)
    : 0;
  $('#stat-correct').textContent = pct + '%';
  $('#stat-streak').textContent = state.streak;
  $('#stat-missed').textContent = state.missedIds.length;

  // Category grid
  const grid = $('#category-grid');
  grid.innerHTML = '';
  for (const [key, cat] of Object.entries(categories)) {
    const stats = state.categoryStats[key] || { correct: 0, total: 0 };
    const catPct = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : -1;
    const catQuestionCount = questions.filter(q => q.category === key).length;

    const pctClass = catPct < 0 ? 'pct-none' : catPct >= 75 ? 'pct-good' : catPct >= 50 ? 'pct-ok' : 'pct-bad';
    const fillClass = catPct < 0 ? 'fill-none' : catPct >= 75 ? 'fill-good' : catPct >= 50 ? 'fill-ok' : 'fill-bad';
    const fillWidth = catPct < 0 ? 0 : catPct;

    const card = document.createElement('div');
    card.className = 'category-card';
    card.innerHTML = `
      <div class="category-card-header">
        <span class="category-card-name">${cat.icon} ${cat.name}</span>
        <span class="category-card-pct ${pctClass}">${catPct < 0 ? '--' : catPct + '%'}</span>
      </div>
      <div class="category-card-bar">
        <div class="category-card-fill ${fillClass}" style="width: ${fillWidth}%"></div>
      </div>
      <div class="category-card-stats">${stats.total} answered of ${catQuestionCount} questions</div>
    `;
    card.addEventListener('click', () => {
      selectedCategories = new Set([key]);
      showView('quiz');
      renderCategorySelect();
    });
    grid.appendChild(card);
  }
}

// ===== Quiz Setup =====
function renderCategorySelect() {
  const container = $('#category-select');
  container.innerHTML = '';
  for (const [key, cat] of Object.entries(categories)) {
    const btn = document.createElement('button');
    btn.className = 'cat-toggle' + (selectedCategories.has(key) ? ' selected' : '');
    btn.innerHTML = `
      <span class="cat-toggle-check">${selectedCategories.has(key) ? '✓' : ''}</span>
      <span>${cat.icon} ${cat.name}</span>
    `;
    btn.addEventListener('click', () => {
      if (selectedCategories.has(key)) {
        selectedCategories.delete(key);
      } else {
        selectedCategories.add(key);
      }
      renderCategorySelect();
    });
    container.appendChild(btn);
  }
}

// ===== Start Quiz =====
function startQuiz(questionPool) {
  if (!questionPool) {
    const pool = questions.filter(q => selectedCategories.has(q.category));
    if (pool.length === 0) return;
    questionPool = shuffle([...pool]);
  }

  quizQuestions = questionPool;
  quizIndex = 0;
  quizCorrect = 0;

  $('#quiz-setup').classList.add('hidden');
  $('#quiz-complete').classList.add('hidden');
  $('#quiz-active').classList.remove('hidden');

  renderQuestion();
}

function renderQuestion() {
  quizAnswered = false;
  const q = quizQuestions[quizIndex];

  // Progress
  const pct = ((quizIndex) / quizQuestions.length) * 100;
  $('#progress-fill').style.width = pct + '%';
  $('#progress-text').textContent = `${quizIndex + 1} / ${quizQuestions.length}`;

  // Question meta
  const cat = categories[q.category];
  $('#q-category').textContent = cat ? `${cat.icon} ${cat.name}` : q.category;
  $('#q-reference').textContent = q.reference;

  // Question text
  $('#q-text').textContent = q.question;

  // Options
  const optContainer = $('#q-options');
  optContainer.innerHTML = '';
  q.options.forEach((opt, idx) => {
    const btn = document.createElement('button');
    btn.className = 'option-btn';
    btn.textContent = opt;
    btn.addEventListener('click', () => handleAnswer(idx));
    optContainer.appendChild(btn);
  });

  // Hide explanation
  $('#explanation-card').classList.add('hidden');

  // Scroll to top of quiz
  $('#view-quiz').scrollTop = 0;
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function handleAnswer(selectedIdx) {
  if (quizAnswered) return;
  quizAnswered = true;

  const q = quizQuestions[quizIndex];
  const isCorrect = selectedIdx === q.correct;

  // Update state
  state.totalAnswered++;
  if (isCorrect) {
    state.totalCorrect++;
    quizCorrect++;
    state.streak++;
    if (state.streak > state.bestStreak) state.bestStreak = state.streak;
    // Remove from missed if previously missed
    state.missedIds = state.missedIds.filter(id => id !== q.id);
  } else {
    state.streak = 0;
    // Add to missed if not already there
    if (!state.missedIds.includes(q.id)) {
      state.missedIds.push(q.id);
    }
  }

  // Category stats
  if (!state.categoryStats[q.category]) {
    state.categoryStats[q.category] = { correct: 0, total: 0 };
  }
  state.categoryStats[q.category].total++;
  if (isCorrect) state.categoryStats[q.category].correct++;

  // Per-question tracking
  if (!state.answered[q.id]) {
    state.answered[q.id] = { correct: isCorrect, count: 1, lastAnswer: selectedIdx };
  } else {
    state.answered[q.id].count++;
    state.answered[q.id].correct = isCorrect;
    state.answered[q.id].lastAnswer = selectedIdx;
  }

  saveState();

  // Highlight options
  const optBtns = $$('#q-options .option-btn');
  optBtns.forEach((btn, idx) => {
    btn.classList.add('disabled');
    if (idx === q.correct) btn.classList.add('correct');
    if (idx === selectedIdx && !isCorrect) btn.classList.add('incorrect');
  });

  // Show explanation
  const expCard = $('#explanation-card');
  expCard.classList.remove('hidden');

  const indicator = $('#result-indicator');
  indicator.textContent = isCorrect ? 'CORRECT' : 'INCORRECT';
  indicator.className = 'result-indicator ' + (isCorrect ? 'result-correct' : 'result-incorrect');

  $('#explanation-text').textContent = q.explanation;
  $('#explanation-ref').textContent = 'Reference: ' + q.reference;

  // Scroll to explanation
  expCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function nextQuestion() {
  quizIndex++;
  if (quizIndex >= quizQuestions.length) {
    showQuizComplete();
  } else {
    renderQuestion();
  }
}

function showQuizComplete() {
  $('#quiz-active').classList.add('hidden');
  $('#quiz-complete').classList.remove('hidden');

  const total = quizQuestions.length;
  const pct = Math.round((quizCorrect / total) * 100);
  $('#result-score').textContent = `${quizCorrect}/${total}`;
  $('#result-percent').textContent = pct + '%';
  $('#result-percent').style.color = pct >= 75 ? 'var(--green)' : pct >= 50 ? 'var(--yellow)' : 'var(--red)';
}

function resetQuizView() {
  $('#quiz-setup').classList.remove('hidden');
  $('#quiz-active').classList.add('hidden');
  $('#quiz-complete').classList.add('hidden');
}

// ===== Review Missed =====
function renderReview() {
  const container = $('#missed-list');
  container.innerHTML = '';

  const missedQuestions = state.missedIds
    .map(id => questions.find(q => q.id === id))
    .filter(Boolean);

  if (missedQuestions.length === 0) {
    container.innerHTML = '<div class="no-missed">No missed questions yet. Keep studying!</div>';
    $('#btn-requiz-missed').classList.add('hidden');
    return;
  }

  $('#btn-requiz-missed').classList.remove('hidden');
  $('#review-desc').textContent = `You have ${missedQuestions.length} missed question${missedQuestions.length !== 1 ? 's' : ''} to review.`;

  missedQuestions.forEach(q => {
    const cat = categories[q.category];
    const userAnswer = state.answered[q.id];
    const card = document.createElement('div');
    card.className = 'missed-card';
    card.innerHTML = `
      <div class="missed-card-header">
        <span class="category-badge">${cat ? cat.icon + ' ' + cat.name : q.category}</span>
        <span class="reference-badge">${q.reference}</span>
      </div>
      <div class="missed-card-question">${q.question}</div>
      ${userAnswer ? `<div class="missed-card-your-answer">Your answer: ${q.options[userAnswer.lastAnswer]}</div>` : ''}
      <div class="missed-card-answer">Correct: ${q.options[q.correct]}</div>
      <div class="missed-card-explanation">${q.explanation}</div>
    `;
    container.appendChild(card);
  });
}

// ===== Utility =====
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getWeakCategories() {
  const weak = [];
  for (const key of Object.keys(categories)) {
    const stats = state.categoryStats[key];
    if (!stats || stats.total === 0 || (stats.correct / stats.total) < 0.75) {
      weak.push(key);
    }
  }
  return weak.length > 0 ? weak : Object.keys(categories);
}

// ===== Event Listeners =====
$('#btn-start-quiz').addEventListener('click', () => {
  if (selectedCategories.size === 0) {
    selectedCategories = new Set(Object.keys(categories));
    renderCategorySelect();
  }
  startQuiz();
});

$('#btn-next').addEventListener('click', nextQuestion);

$('#btn-new-quiz').addEventListener('click', () => {
  resetQuizView();
  renderCategorySelect();
});

$('#btn-review-missed').addEventListener('click', () => {
  showView('review');
});

$('#btn-back-dash').addEventListener('click', () => {
  resetQuizView();
  showView('dashboard');
});

$('#btn-all-categories').addEventListener('click', () => {
  selectedCategories = new Set(Object.keys(categories));
  showView('quiz');
  renderCategorySelect();
  startQuiz();
});

$('#btn-weak-areas').addEventListener('click', () => {
  const weak = getWeakCategories();
  selectedCategories = new Set(weak);
  showView('quiz');
  renderCategorySelect();
  startQuiz();
});

$('#btn-requiz-missed').addEventListener('click', () => {
  const missedQuestions = state.missedIds
    .map(id => questions.find(q => q.id === id))
    .filter(Boolean);
  if (missedQuestions.length === 0) return;

  showView('quiz');
  startQuiz(shuffle([...missedQuestions]));
});

// Keyboard support: press 1-4 or A-D to select option, Enter/Space for next
document.addEventListener('keydown', (e) => {
  // Only handle keys when quiz is active
  if (!$('#quiz-active') || $('#quiz-active').classList.contains('hidden')) return;

  if (!quizAnswered) {
    const keyMap = { '1': 0, '2': 1, '3': 2, '4': 3, 'a': 0, 'b': 1, 'c': 2, 'd': 3 };
    const idx = keyMap[e.key.toLowerCase()];
    if (idx !== undefined) {
      handleAnswer(idx);
    }
  } else {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      nextQuestion();
    }
  }
});

// ===== Init =====
renderDashboard();
renderCategorySelect();
