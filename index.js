const board = document.getElementById('board');
const issueForm = document.getElementById('issue-form');
const categoryFilter = document.getElementById('category-filter');
const totalCount = document.getElementById('total-count');
const statsTotal = document.getElementById('stats-total');
const statsResolved = document.getElementById('stats-resolved');
const statsTop = document.getElementById('stats-top');
const searchInput = document.getElementById('search-input');
const sortSelect = document.getElementById('sort-select');
const filterChips = document.querySelectorAll('.chip');

const STORAGE_KEY = 'campus-issues-v1';
const USER_VOTES_KEY = 'campus-user-votes';

function loadUserVotes() {
  const saved = localStorage.getItem(USER_VOTES_KEY);
  return saved ? new Set(JSON.parse(saved)) : new Set();
}

function saveUserVotes(set) {
  try {
    localStorage.setItem(USER_VOTES_KEY, JSON.stringify(Array.from(set)));
  } catch (e) {
    console.error('Failed saving user votes', e);
  }
}

let userVotes = loadUserVotes();

function loadIssues() {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved ? JSON.parse(saved) : [];
}

function saveIssues(issues) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(issues));
}

function updateSummary(issues) {
  totalCount.textContent = `${issues.length} issue${issues.length === 1 ? '' : 's'} reported`;
}

function updateStats(issues) {
  const total = issues.length;
  const resolved = issues.filter((issue) => issue.status === 'Resolved').length;
  const topIssue = issues.reduce((winner, issue) => {
    if (!winner || issue.upvotes > winner.upvotes) return issue;
    return winner;
  }, null);

  statsTotal.textContent = total;
  statsResolved.textContent = resolved;
  statsTop.textContent = topIssue ? `${topIssue.title} · ${topIssue.upvotes} 👍` : 'No issues yet';
}

function getNewestIssueId(issues) {
  if (!issues.length) return null;
  return issues.reduce((recent, issue) => {
    if (!recent || new Date(issue.createdAt) > new Date(recent.createdAt)) return issue;
    return recent;
  }, null).id;
}

function setFilter(value) {
  categoryFilter.value = value;
  filterChips.forEach((chip) => chip.classList.toggle('active', chip.dataset.filter === value));
  renderIssues();
}

function attachChipEvents() {
  filterChips.forEach((chip) => {
    chip.addEventListener('click', () => setFilter(chip.dataset.filter));
  });
}

function updateChipCounts(issues) {
  const counts = {
    All: issues.length,
    Water: issues.filter((issue) => issue.category === 'Water').length,
    Electricity: issues.filter((issue) => issue.category === 'Electricity').length,
    Infrastructure: issues.filter((issue) => issue.category === 'Infrastructure').length,
    Cleanliness: issues.filter((issue) => issue.category === 'Cleanliness').length,
  };

  filterChips.forEach((chip) => {
    const category = chip.dataset.filter;
    chip.textContent = `${category} (${counts[category]})`;
  });
}

function renderIssues() {
  const allIssues = loadIssues();
  const filterValue = categoryFilter.value || 'All';
  const searchValue = searchInput.value.trim().toLowerCase();
  const newestIssueId = getNewestIssueId(allIssues);

  const visibleIssues = allIssues
    .filter((issue) => {
      const matchesCategory = filterValue === 'All' || issue.category === filterValue;
      const searchTarget = `${issue.title} ${issue.description} ${issue.category}`.toLowerCase();
      const matchesSearch = searchValue === '' || searchTarget.includes(searchValue);
      return matchesCategory && matchesSearch;
    })
    .sort((a, b) => {
      if (sortSelect.value === 'newest') {
        return new Date(b.createdAt) - new Date(a.createdAt);
      }
      if (sortSelect.value === 'resolved') {
        if (a.status === b.status) return new Date(b.createdAt) - new Date(a.createdAt);
        return a.status === 'Resolved' ? -1 : 1;
      }
      return b.upvotes - a.upvotes || new Date(b.createdAt) - new Date(a.createdAt);
    });

  board.innerHTML = visibleIssues.length
    ? visibleIssues.map((issue) => createCardHtml(issue, newestIssueId)).join('')
    : '<div class="empty-state"><p>No issues yet. Be the first to report one.</p></div>';

  updateSummary(allIssues);
  updateStats(allIssues);
  updateChipCounts(allIssues);
  attachCardEvents();
}

function createCardHtml(issue, newestIssueId) {
  const categoryClass = issue.category.toLowerCase();
  const isFresh = issue.id === newestIssueId;
  return `
    <article class="issue-card ${issue.status === 'Resolved' ? 'resolved' : ''}" data-id="${issue.id}">
      <div class="issue-top">
        <div>
          <div class="issue-badge-row">
            <h3 class="issue-title">${escapeHtml(issue.title)}</h3>
            ${isFresh ? '<span class="issue-badge">Fresh</span>' : ''}
          </div>
          <div class="tag-row">
            <span class="tag category ${categoryClass}">${escapeHtml(issue.category)}</span>
            <span class="tag status ${issue.status.toLowerCase()}">${issue.status}</span>
          </div>
        </div>
        <div class="issue-meta">
          <span class="upvotes">👍 ${issue.upvotes}</span>
        </div>
      </div>

      <p class="issue-description">${escapeHtml(issue.description)}</p>
      ${issue.image ? `<img class="issue-image" src="${issue.image}" alt="Issue image" />` : ''}

          <div class="issue-actions">
            <button class="btn primary upvote-button" type="button">${userVotes.has(issue.id) ? 'Supported ✓' : 'Support this issue'}</button>
            <button class="btn action-secondary status-button" type="button">${issue.status === 'Resolved' ? 'Mark Pending' : 'Mark Resolved'}</button>
            <button class="btn danger delete-button" type="button">Delete</button>
          </div>
    </article>
  `;
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function attachCardEvents() {
  const upvoteButtons = document.querySelectorAll('.upvote-button');
  const statusButtons = document.querySelectorAll('.status-button');

  upvoteButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const card = button.closest('.issue-card');
      if (!card) return;
      const id = card.dataset.id;
      // toggle upvote for this user
      const issues = loadIssues();
      const index = issues.findIndex((issue) => issue.id === id);
      if (index === -1) return;
      if (userVotes.has(id)) {
        // already voted -> remove vote
        issues[index].upvotes = Math.max(0, issues[index].upvotes - 1);
        userVotes.delete(id);
      } else {
        issues[index].upvotes = (issues[index].upvotes || 0) + 1;
        userVotes.add(id);
      }
      saveIssues(issues);
      saveUserVotes(userVotes);
      renderIssues();
    });
  });

  statusButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const card = button.closest('.issue-card');
      if (!card) return;
      const id = card.dataset.id;
      toggleStatus(id);
    });
  });

  const deleteButtons = document.querySelectorAll('.delete-button');
  deleteButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const card = button.closest('.issue-card');
      if (!card) return;
      const id = card.dataset.id;
      if (!confirm('Delete this issue? This cannot be undone.')) return;
      const issues = loadIssues().filter((issue) => issue.id !== id);
      // remove vote record for this issue as well
      if (userVotes.has(id)) {
        userVotes.delete(id);
        saveUserVotes(userVotes);
      }
      saveIssues(issues);
      renderIssues();
    });
  });
}

function changeUpvotes(id, amount) {
  const issues = loadIssues();
  const index = issues.findIndex((issue) => issue.id === id);
  if (index === -1) return;
  issues[index].upvotes += amount;
  saveIssues(issues);
  renderIssues();
}

function toggleStatus(id) {
  const issues = loadIssues();
  const index = issues.findIndex((issue) => issue.id === id);
  if (index === -1) return;
  issues[index].status = issues[index].status === 'Resolved' ? 'Pending' : 'Resolved';
  saveIssues(issues);
  renderIssues();
}

function resetForm() {
  issueForm.reset();
}

function createIssue(data) {
  const issues = loadIssues();
  issues.push(data);
  saveIssues(issues);
  renderIssues();
}

function handleFormSubmit(event) {
  event.preventDefault();

  const title = document.getElementById('issue-title').value.trim();
  const category = document.getElementById('issue-category').value;
  const description = document.getElementById('issue-description').value.trim();
  const imageInput = document.getElementById('issue-image');
  const file = imageInput.files[0];

  if (!title || !category || !description) {
    return;
  }

  const newIssue = {
    id: crypto.randomUUID(),
    title,
    category,
    description,
    status: 'Pending',
    upvotes: 0,
    createdAt: new Date().toISOString(),
    image: null,
  };

  if (file) {
    const reader = new FileReader();
    reader.onload = () => {
      newIssue.image = reader.result;
      createIssue(newIssue);
      resetForm();
    };
    reader.readAsDataURL(file);
  } else {
    createIssue(newIssue);
    resetForm();
  }
}

issueForm.addEventListener('submit', handleFormSubmit);
categoryFilter.addEventListener('change', () => setFilter(categoryFilter.value));
searchInput.addEventListener('input', renderIssues);
sortSelect.addEventListener('change', renderIssues);
attachChipEvents();
renderIssues();
